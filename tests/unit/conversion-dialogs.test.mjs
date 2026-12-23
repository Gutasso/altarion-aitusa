import test from "node:test";
import assert from "node:assert/strict";
import { installFoundryStubs } from "../helpers/foundry-stubs.mjs";

installFoundryStubs();
const { CoriaWindowThemeManager } = await import("../../scripts/dialog-v2.js");
const {
  CoriaSheetEnhancer,
  SORCERY_POINTS_SLOT_COSTS,
  ANCESTRAL_ATTACKS_SWORD_SVG,
  getParvaBlockedPactSlots,
  computeOwnedSpellSlots,
  computeParvaSpToSlotConversion,
  computeParvaSlotToSpConversion,
  computeAltarionAncestralRecharge
} = await import("../../scripts/sheet-spellbook-enhancer.js");

function makeParva({
  name = "Parva",
  sorcererLevel = 5,
  warlockLevel = 6,
  spSpent = 2,
  blockedPactSlots = 0,
  spells = {}
} = {}) {
  const sorcCls = {
    id: "cls-sorc",
    name: "Sorcerer",
    type: "class",
    system: { identifier: "sorcerer", levels: sorcererLevel },
    flags: { "altarion-aitusa": { isSecondaryClass: true } }
  };
  const warlockCls = {
    id: "cls-wl",
    name: "Warlock",
    type: "class",
    system: { identifier: "warlock", levels: warlockLevel },
    flags: { "altarion-aitusa": { isPrimaryClass: true } }
  };
  const fontItem = {
    id: "feat-fom",
    name: "Font of Magic",
    type: "feat",
    system: { uses: { max: String(sorcererLevel), spent: spSpent } }
  };
  return {
    id: "actor-parva",
    name,
    type: "character",
    isOwner: true,
    items: [warlockCls, sorcCls, fontItem],
    flags: {
      "altarion-aitusa": {
        plague: { parvaBlockedPactSlots: blockedPactSlots }
      }
    },
    system: {
      spells: {
        spell1: { value: 4, max: 4 },
        spell2: { value: 3, max: 3 },
        spell3: { value: 2, max: 2 },
        spell4: { value: 0, max: 0 },
        spell5: { value: 0, max: 0 },
        spell6: { value: 1, max: 1 },
        pact: { level: 3, value: 2, max: 2 },
        ...spells
      }
    }
  };
}

function makeAltarion({
  name = "Altarion Talendris",
  intMod = 4,
  ancestralSpent = 2,
  spells = {}
} = {}) {
  const ancestral = {
    id: "feat-anc",
    name: "Ancestral Attacks",
    type: "feat",
    system: { uses: { max: String(intMod), spent: ancestralSpent } }
  };
  return {
    id: "actor-altarion",
    name,
    type: "character",
    isOwner: true,
    items: [ancestral],
    system: {
      abilities: { int: { mod: intMod } },
      spells: {
        spell1: { value: 5, max: 4 },
        spell2: { value: 3, max: 3 },
        spell3: { value: 0, max: 2 },
        spell4: { value: 0, max: 0 },
        ...spells
      }
    }
  };
}

test("SORCERY_POINTS_SLOT_COSTS matches official 5e PHB Flexible Casting table", () => {
  assert.deepEqual(SORCERY_POINTS_SLOT_COSTS, { 1: 2, 2: 3, 3: 5, 4: 6, 5: 7 });
});

test("computeParvaSpToSlotConversion handles valid conversion, over-max slot creation, insufficient SP, and invalid levels", () => {
  const ok = computeParvaSpToSlotConversion({
    currentSp: 5,
    maxSp: 6,
    slotLevel: 3,
    currentSlotValue: 2,
    currentSlotMax: 2
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.cost, 5);
  assert.equal(ok.nextSp, 0);
  assert.equal(ok.nextSlotValue, 3, "Must allow creating temporary slot above max (disponível > max)");

  const low = computeParvaSpToSlotConversion({
    currentSp: 4,
    maxSp: 6,
    slotLevel: 3,
    currentSlotValue: 1,
    currentSlotMax: 2
  });
  assert.equal(low.valid, false);
  assert.equal(low.reason, "insufficient-sp");
  assert.equal(low.cost, 5);

  const badLvl = computeParvaSpToSlotConversion({
    currentSp: 10,
    maxSp: 10,
    slotLevel: 6,
    currentSlotValue: 0,
    currentSlotMax: 1
  });
  assert.equal(badLvl.valid, false);
  assert.equal(badLvl.reason, "invalid-level");
});

test("computeOwnedSpellSlots returns only owned 1st–9th levels, preserves disponível > max, and enforces Arcane Plague Pact blocking", () => {
  const parva = makeParva({
    blockedPactSlots: 1,
    spells: {
      spell1: { value: 6, max: 4 }, // > max
      spell2: { value: 0, max: 3 }, // owned but depleted
      spell3: { value: 0, max: 0 }, // unowned -> hidden
      spell6: { value: 1, max: 1 }, // high level owned -> included
      pact: { level: 3, value: 2, max: 2 } // 1 blocked -> usable = 1
    }
  });

  assert.equal(getParvaBlockedPactSlots(parva), 1);
  const owned = computeOwnedSpellSlots(parva, { minLevel: 1, maxLevel: 9, includePact: true });
  const keys = owned.map(s => s.key);
  assert.deepEqual(keys, ["spell1", "spell2", "spell6", "pact"]);

  const s1 = owned.find(s => s.key === "spell1");
  assert.equal(s1.value, 6);
  assert.equal(s1.max, 4);
  assert.equal(s1.usable, 6);

  const pact = owned.find(s => s.key === "pact");
  assert.equal(pact.blocked, 1);
  assert.equal(pact.usable, 1);

  // Full Arcane Plague block (2 of 2 blocked -> 0 usable)
  const fullyBlocked = makeParva({
    blockedPactSlots: 2,
    spells: { pact: { level: 3, value: 2, max: 2 } }
  });
  const blockedPact = computeOwnedSpellSlots(fullyBlocked).find(s => s.key === "pact");
  assert.equal(blockedPact.usable, 0);
  assert.equal(blockedPact.blocked, 2);

  const calcBlocked = computeParvaSlotToSpConversion({
    currentSp: 1,
    maxSp: 5,
    slotLevel: blockedPact.level,
    usableSlots: blockedPact.usable,
    isPact: true,
    blockedSlots: blockedPact.blocked,
    slotMax: blockedPact.max
  });
  assert.equal(calcBlocked.valid, false);
  assert.equal(calcBlocked.reason, "pact-blocked");
});

test("computeParvaSlotToSpConversion supports levels 1–9 + Pact with non-blocking overflow warning and ceiling clamp", () => {
  const overflow = computeParvaSlotToSpConversion({
    currentSp: 3,
    maxSp: 5,
    slotLevel: 6,
    usableSlots: 1,
    isPact: false,
    slotMax: 1
  });
  assert.equal(overflow.valid, true, "Overflow must be non-blocking");
  assert.equal(overflow.rawGain, 6);
  assert.equal(overflow.nextSp, 5, "Result must clamp at Sorcerer max SP");
  assert.equal(overflow.effectiveGain, 2);
  assert.equal(overflow.lostSp, 4, "Must report exact lost SP");
  assert.equal(overflow.hasOverflow, true);
  assert.equal(overflow.nextSlotValue, 0);

  // Already at max SP: still non-blocking, all gained SP reported as lost
  const full = computeParvaSlotToSpConversion({
    currentSp: 5,
    maxSp: 5,
    slotLevel: 2,
    usableSlots: 3,
    slotMax: 3
  });
  assert.equal(full.valid, true);
  assert.equal(full.nextSp, 5);
  assert.equal(full.effectiveGain, 0);
  assert.equal(full.lostSp, 2);
  assert.equal(full.hasOverflow, true);

  // Depleted slot -> blocked
  const empty = computeParvaSlotToSpConversion({
    currentSp: 1,
    maxSp: 5,
    slotLevel: 2,
    usableSlots: 0,
    slotMax: 3
  });
  assert.equal(empty.valid, false);
  assert.equal(empty.reason, "no-slots");
});

test("Secondary Class Isolation: Parva max SP derives exclusively from Sorcerer level, never combined class level", () => {
  const parva = makeParva({ sorcererLevel: 4, warlockLevel: 7, spSpent: 1 });
  const st = CoriaSheetEnhancer.getSorceryPointsState(parva);
  assert.equal(st.eligible, true);
  assert.equal(st.sorcererLevel, 4);
  assert.equal(st.max, 4, "Max SP must equal Sorcerer level (4), not Warlock+Sorcerer (11)");
  assert.equal(st.current, 3);
});

test("computeAltarionAncestralRecharge and getAltarionAncestralState calculate INT-based cap and non-blocking overflow", () => {
  const altarion = makeAltarion({ intMod: 4, ancestralSpent: 1 });
  const state = CoriaSheetEnhancer.getAltarionAncestralState(altarion);
  assert.equal(state.eligible, true);
  assert.equal(state.max, 4);
  assert.equal(state.current, 3);

  const calc = computeAltarionAncestralRecharge({
    currentUses: state.current,
    maxUses: state.max,
    slotLevel: 3,
    usableSlots: 2,
    slotMax: 2
  });
  assert.equal(calc.valid, true);
  assert.equal(calc.nextSlotValue, 1);
  assert.equal(calc.nextUses, 4);
  assert.equal(calc.effectiveGain, 1);
  assert.equal(calc.lostUses, 2);
  assert.equal(calc.hasOverflow, true);

  const noSlot = computeAltarionAncestralRecharge({
    currentUses: 1,
    maxUses: 4,
    slotLevel: 3,
    usableSlots: 0,
    slotMax: 2
  });
  assert.equal(noSlot.valid, false);
  assert.equal(noSlot.reason, "no-slots");
});

test("Backup sheets (_Backup / _Bakcup) are strictly excluded from conversion helpers and theme manager", () => {
  const parvaBackup = makeParva({ name: "Parva_Backup", blockedPactSlots: 1 });
  const altarionBakcup = makeAltarion({ name: "Altarion_Bakcup" });

  assert.equal(getParvaBlockedPactSlots(parvaBackup), 0);
  assert.deepEqual(computeOwnedSpellSlots(parvaBackup), []);
  assert.equal(CoriaSheetEnhancer.getSorceryPointsState(parvaBackup).eligible, false);
  assert.equal(CoriaSheetEnhancer.getAltarionAncestralState(altarionBakcup).eligible, false);

  parvaBackup.flags["altarion-aitusa"].windowThemes = {
    "parva-sp-converter": { borderColor: "#00ff00" }
  };
  const saved = CoriaWindowThemeManager.getSavedSchemaTheme(
    parvaBackup,
    "parva-sp-converter",
    "parva-sp-converter"
  );
  assert.equal(saved.hasSaved, false);
});

test("Custom SVG and CoriaWindowThemeManager presets expose all required palette variables", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

  assert.match(ANCESTRAL_ATTACKS_SWORD_SVG, /<svg[^>]*coria-ancestral-sword-svg/);
  assert.match(ANCESTRAL_ATTACKS_SWORD_SVG, /currentColor/);
  assert.equal(
    fs.existsSync(path.join(repoRoot, "assets", "icons", "ancestral-attacks-sword.svg")),
    true,
    "Standalone ancestral-attacks-sword.svg asset must exist"
  );

  // Sheet badge must use ANCESTRAL_ATTACKS_SWORD_SVG instead of fa-bolt
  const mainSrc = fs.readFileSync(path.join(repoRoot, "scripts", "main.js"), "utf8");
  const badgeIdx = mainSrc.indexOf('data-coria-color-key="res-ancestral-attacks"');
  assert.ok(badgeIdx !== -1, "Expected Ancestral Attacks sheet badge in main.js");
  const badgeSnippet = mainSrc.slice(badgeIdx, badgeIdx + 600);
  assert.ok(badgeSnippet.includes("ANCESTRAL_ATTACKS_SWORD_SVG"), "Sheet badge must render ANCESTRAL_ATTACKS_SWORD_SVG");
  assert.ok(!badgeSnippet.includes("fa-bolt"), "Sheet badge must no longer use fa-bolt");

  // Conversion dialogs must omit redundant rate bar & duplicate inner palette button, keeping top header palette via bindCustomTheme
  const enhancerSrc = fs.readFileSync(path.join(repoRoot, "scripts", "sheet-spellbook-enhancer.js"), "utf8");
  assert.ok(!enhancerSrc.includes("coria-conv-rate-bar"), "Redundant conversion rate bar must be removed");
  assert.ok(!enhancerSrc.includes("coria-conv-palette-btn"), "Duplicate inner palette button must be removed from both dialogs");
  assert.ok(enhancerSrc.includes("coria-chat-ancestral-icon"), "Chat card must use DOMPurify-safe Ancestral Attacks icon");

  for (const profileKey of ["parva-sp-converter", "altarion-ancestral-recharge"]) {
    const preset = CoriaWindowThemeManager.PRESETS[profileKey];
    assert.ok(preset, `Preset ${profileKey} must exist`);
    const cssVars = new Set(preset.fields.map(f => f.cssVar));
    for (const reqVar of [
      "--cwt-window-bg",
      "--cwt-header-bg",
      "--cwt-indicator-bg",
      "--cwt-toggle-bg",
      "--cwt-toggle-active-bg",
      "--cwt-confirm-btn-bg",
      "--cwt-border",
      "--cwt-accent",
      "--cwt-icon-color",
      "--cwt-text",
      "--cwt-text-muted"
    ]) {
      assert.equal(cssVars.has(reqVar), true, `Preset ${profileKey} missing CSS var ${reqVar}`);
    }
  }
});
