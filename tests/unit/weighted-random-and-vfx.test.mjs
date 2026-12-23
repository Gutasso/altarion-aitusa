import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  pickWeightedRandomEntry,
  pickPlayableClipsForVariant,
  resolveCharacterKey
} from "../../scripts/vfx/vfx-shaders-and-geometry.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");

test("pickWeightedRandomEntry selects proportionally using normalized weights", () => {
  const entries = [
    { id: "opt_a", name: "Estocada", weight: 3, animations: [{ mediaUrl: "/a.png" }] },
    { id: "opt_b", name: "Corte Vertical", weight: 1, animations: [{ mediaUrl: "/b.png" }] }
  ];
  // Total weight = 4 -> [0, 0.75) picks opt_a, [0.75, 1) picks opt_b
  assert.equal(pickWeightedRandomEntry(entries, () => 0.0).id, "opt_a");
  assert.equal(pickWeightedRandomEntry(entries, () => 0.749).id, "opt_a");
  assert.equal(pickWeightedRandomEntry(entries, () => 0.751).id, "opt_b");
  assert.equal(pickWeightedRandomEntry(entries, () => 0.999).id, "opt_b");
});

test("pickWeightedRandomEntry skips weight=0 entries when positive weights exist and falls back to uniform if all 0", () => {
  const withZero = [
    { id: "disabled", weight: 0, animations: [{ mediaUrl: "/0.png" }] },
    { id: "active", weight: 5, animations: [{ mediaUrl: "/1.png" }] }
  ];
  assert.equal(pickWeightedRandomEntry(withZero, () => 0.0).id, "active");
  assert.equal(pickWeightedRandomEntry(withZero, () => 0.99).id, "active");

  const allZero = [
    { id: "z1", weight: 0, animations: [{ mediaUrl: "/z1.png" }] },
    { id: "z2", weight: 0, animations: [{ mediaUrl: "/z2.png" }] }
  ];
  assert.equal(pickWeightedRandomEntry(allZero, () => 0.1).id, "z1");
  assert.equal(pickWeightedRandomEntry(allZero, () => 0.8).id, "z2");
});

test("pickPlayableClipsForVariant defaults omitted weights to 1 and respects weighted probabilities", () => {
  const variant = {
    randomEnabled: true,
    randomPool: [
      { id: "a", weight: 9, animations: [{ animationId: "anim_a", mediaUrl: "/a.png" }] },
      { id: "b", animations: [{ animationId: "anim_b", mediaUrl: "/b.png" }] } // omitted weight -> 1 (10%)
    ]
  };
  assert.equal(pickPlayableClipsForVariant(variant, () => 0.85)[0].mediaUrl, "/a.png");
  assert.equal(pickPlayableClipsForVariant(variant, () => 0.95)[0].mediaUrl, "/b.png");
});

test("resolveCharacterKey maps party, shadows, linked NPCs, and unlinked tokens while excluding backups and groups", () => {
  assert.equal(resolveCharacterKey({ id: "P1", name: "Altarion Talendris", type: "character" }), "altarion");
  assert.equal(
    resolveCharacterKey({
      id: "S1",
      name: "Igris",
      type: "npc",
      token: { flags: { "altarion-aitusa": { shadowHordeToken: { isShadowHordeToken: true, shadowActorId: "S1" } } } }
    }),
    "shadow:s1"
  );
  assert.equal(resolveCharacterKey({ id: "Boss123", name: "Dragão Carmesim", type: "npc" }), "npc:boss123");
  assert.equal(
    resolveCharacterKey({
      id: "Synth999",
      isToken: true,
      token: { actorId: "Boss123" },
      name: "Dragão Carmesim (Token)",
      type: "npc"
    }),
    "npc:boss123"
  );
  assert.equal(resolveCharacterKey({ id: "B1", name: "Dragão_Backup", type: "npc" }), null);
  assert.equal(resolveCharacterKey({ id: "B2", name: "Boss_Bakcup", type: "npc" }), null);
  assert.equal(resolveCharacterKey({ id: "G1", name: "Grupo de Coria", type: "group" }), null);
});

test("arcane-thrust VFX in workshop-vfx.js renders pure HD sprites without flat geometric spear/ellipse overlays", () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, "scripts", "workshop-vfx.js"), "utf8");
  const idx = src.indexOf('cMode === "arcane-thrust"');
  assert.ok(idx !== -1, "Expected arcane-thrust branch in workshop-vfx.js");
  const slice = src.slice(idx, idx + 4200);
  assert.ok(!slice.includes("drawSpearBand"), "arcane-thrust must not draw flat geometric drawSpearBand diamonds");
  assert.ok(!slice.includes("drawEllipse"), "arcane-thrust must not draw flat geometric impact ellipses");
});

test("workshop-bridge.js exposes read-only Foundry visual index and creatures sync without mutating coria-hub", () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, "scripts", "workshop-bridge.js"), "utf8");
  assert.ok(src.includes("static async buildFoundryVisualIndex"), "Missing buildFoundryVisualIndex");
  assert.ok(src.includes("static async syncFoundryVisualIndex"), "Missing syncFoundryVisualIndex");
  assert.ok(src.includes("static buildWorkshopCreaturesPayload"), "Missing buildWorkshopCreaturesPayload");
  assert.ok(src.includes("static async syncCreaturesToWorkshop"), "Missing syncCreaturesToWorkshop");
  assert.ok(src.includes("scheduleAutoCreaturesSync"), "Missing scheduleAutoCreaturesSync");
  assert.ok(src.includes("/visual-index"), "Missing /visual-index sync endpoint call");
  assert.ok(src.includes("/creatures"), "Missing /creatures sync endpoint call");
  assert.ok(src.includes("isIgnoredBackupActor(actor)"), "Sync scanners must exclude backup actors");
  assert.ok(!src.includes('game.settings.set("coria-hub"'), "Must NEVER mutate coria-hub settings");
});

test("Ancestral Attacks sword SVG asset and inline sheet markup stay synchronized with lengthened blade and lowered crossguard", () => {
  const svgAsset = fs.readFileSync(
    path.join(REPO_ROOT, "assets", "icons", "ancestral-attacks-sword.svg"),
    "utf8"
  );
  const sheetSrc = fs.readFileSync(
    path.join(REPO_ROOT, "scripts", "sheet-spellbook-enhancer.js"),
    "utf8"
  );
  const expectedBlade = "M21 3 15.1 4.6 5.9 13.8l4.3 4.3 9.2-9.2L21 3Z";
  const expectedGuard = "M4.5 13.1 10.9 19.5";
  assert.ok(svgAsset.includes(expectedBlade), "SVG asset missing lengthened blade path");
  assert.ok(svgAsset.includes(expectedGuard), "SVG asset missing lowered crossguard path");
  assert.ok(sheetSrc.includes(expectedBlade), "Inline sheet SVG missing lengthened blade path");
  assert.ok(sheetSrc.includes(expectedGuard), "Inline sheet SVG missing lowered crossguard path");
});
