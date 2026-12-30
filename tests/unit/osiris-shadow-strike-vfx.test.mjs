import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  isMeleeLungeVideoClip,
  computeMeleeLungeSpriteTransform,
  resolveDirectionalFallbackTargetPoint
} from "../../scripts/vfx/vfx-shaders-and-geometry.js";
import {
  OSIRIS_SHADOW_STRIKE_VARIANTS,
  OSIRIS_SHADOW_STRIKE_VARIANT_LIST,
  DEFAULT_OSIRIS_SHADOW_STRIKE_VARIANT,
  isShadowStrikeItemName,
  isOsirisOrShadowHoundActor,
  isOsirisShadowStrikeAttack,
  buildOsirisShadowStrikeClip,
  buildDefaultOsirisShadowStrikeVfxConfig,
  getSelectedOsirisShadowStrikeVariant,
  setSelectedOsirisShadowStrikeVariant
} from "../../scripts/vfx/shadow-strike-vfx.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");

test("OSIRIS_SHADOW_STRIKE_VARIANTS defines all 3 additive tri-version WebM assets under shadow-summoning", () => {
  assert.equal(OSIRIS_SHADOW_STRIKE_VARIANT_LIST.length, 3);
  const ids = OSIRIS_SHADOW_STRIKE_VARIANT_LIST.map(v => v.id);
  assert.deepEqual(ids, ["nanobanana-omni", "sunburst-omni", "omni-t2v"]);
  assert.ok(OSIRIS_SHADOW_STRIKE_VARIANTS[DEFAULT_OSIRIS_SHADOW_STRIKE_VARIANT]);

  for (const v of OSIRIS_SHADOW_STRIKE_VARIANT_LIST) {
    assert.ok(v.animationId.startsWith("custom:osiris-shadow-strike-"), `Bad animationId: ${v.animationId}`);
    assert.ok(v.mediaUrl.startsWith("/custom-animations/shadow-summoning/osiris-shadow-strike-"));
    assert.ok(v.mediaUrl.endsWith(".webm"));
    assert.ok(v.foundryFallbackUrl.startsWith("modules/altarion-aitusa/assets/vfx/shadow-summoning/osiris-shadow-strike-"));
    assert.ok(v.foundryFallbackUrl.endsWith(".webm"));
    const localRel = v.foundryFallbackUrl.replace(/^modules\/altarion-aitusa\//, "");
    assert.ok(fs.existsSync(path.join(REPO_ROOT, localRel)), `Missing mirrored Foundry asset: ${localRel}`);
  }
  assert.ok(
    fs.existsSync(path.join(REPO_ROOT, "assets", "vfx", "shadow-summoning", "shadow-portal-hd.png")),
    "Original shadow-portal-hd.png must remain preserved"
  );
});

test("isOsirisShadowStrikeAttack detects Osiris / Shadow Hound Shadow Strike and excludes backups and unrelated NPCs", () => {
  const shadowHoundActor = {
    id: "tPqgFT8kwNTChFib",
    name: "Shadow Hound (Kyrion)",
    type: "npc",
    flags: { "altarion-aitusa": { isShadowHordeExclusive: true } }
  };
  const osirisNamedActor = {
    id: "osirisActor01",
    name: "Osiris",
    type: "npc"
  };
  const osirisTokenActor = {
    id: "synthToken01",
    name: "Sombra",
    type: "npc",
    token: {
      name: "Osiris",
      flags: { "altarion-aitusa": { shadowHordeToken: { isShadowHordeToken: true, shadowActorId: "tPqgFT8kwNTChFib" } } }
    }
  };
  const backupOsiris = {
    id: "bak1",
    name: "Osiris_Backup",
    type: "npc",
    flags: { "altarion-aitusa": { isShadowHordeExclusive: true } }
  };
  const unrelatedGoblin = {
    id: "gob1",
    name: "Goblin Scout",
    type: "npc"
  };

  assert.equal(isShadowStrikeItemName("Shadow Strike"), true);
  assert.equal(isShadowStrikeItemName("  shadow strike "), true);
  assert.equal(isShadowStrikeItemName("Shadow Bite"), false);

  assert.equal(isOsirisOrShadowHoundActor(shadowHoundActor), true);
  assert.equal(isOsirisOrShadowHoundActor(osirisNamedActor), true);
  assert.equal(isOsirisOrShadowHoundActor(osirisTokenActor), true);
  assert.equal(isOsirisOrShadowHoundActor(backupOsiris), false);
  assert.equal(isOsirisOrShadowHoundActor(unrelatedGoblin), false);

  assert.equal(isOsirisShadowStrikeAttack(shadowHoundActor, { name: "Shadow Strike" }), true);
  assert.equal(isOsirisShadowStrikeAttack(osirisNamedActor, { name: "Shadow Strike" }), true);
  assert.equal(isOsirisShadowStrikeAttack(osirisTokenActor, { name: "Shadow Strike" }), true);
  assert.equal(isOsirisShadowStrikeAttack(shadowHoundActor, { name: "Shadow Form" }), false);
  assert.equal(isOsirisShadowStrikeAttack(backupOsiris, { name: "Shadow Strike" }), false);
  assert.equal(isOsirisShadowStrikeAttack(unrelatedGoblin, { name: "Shadow Strike" }), false);
});

test("buildOsirisShadowStrikeClip & buildDefaultOsirisShadowStrikeVfxConfig create directional West->East video clip", () => {
  const clip = buildOsirisShadowStrikeClip("nanobanana-omni");
  assert.equal(clip.mediaType, "video");
  assert.equal(clip.animationMode, "melee-lunge");
  assert.equal(clip.startAnchor, "caster");
  assert.equal(clip.endAnchor, "target");
  assert.equal(clip.anchorMode, "stretch");
  assert.equal(clip.loop, false);
  assert.equal(isMeleeLungeVideoClip(clip), true);

  const actor = {
    id: "tPqgFT8kwNTChFib",
    name: "Osiris",
    type: "npc",
    flags: { "altarion-aitusa": { isShadowHordeExclusive: true } }
  };
  const cfg = buildDefaultOsirisShadowStrikeVfxConfig(actor, { name: "Shadow Strike" }, { variantId: "omni-t2v" });
  assert.equal(cfg.isBuiltinOsirisShadowStrike, true);
  assert.equal(cfg.osirisVariantId, "omni-t2v");
  assert.equal(cfg.animations.length, 1);
  assert.equal(cfg.animations[0].animationId, "custom:osiris-shadow-strike-omni-t2v");
});

test("computeMeleeLungeSpriteTransform keeps 1:1 aspect ratio on adjacent 5-ft and short 10-ft lunges without squashing", () => {
  // Adjacent 5 ft attack (dist = 100px on 100px grid) with 960x540 16:9 WebM
  const adj = computeMeleeLungeSpriteTransform({ tw: 960, th: 540, dist: 100, gridSize: 100, userScale: 1 });
  assert.ok(Math.abs(adj.sx - adj.sy) < 1e-6, "5-ft lunge must preserve 1:1 aspect ratio (no horizontal squash)");
  assert.ok(adj.spanW >= 200, "5-ft lunge must remain readable and never collapse to tiny 100px width");
  assert.ok(adj.anchorX > 0.15 && adj.anchorX < 0.34, `Unexpected adjacent anchorX: ${adj.anchorX}`);

  // Short lunge 10 ft (dist = 200px)
  const shortLunge = computeMeleeLungeSpriteTransform({ tw: 960, th: 540, dist: 200, gridSize: 100, userScale: 1 });
  assert.ok(Math.abs(shortLunge.sx - shortLunge.sy) < 1e-6, "10-ft lunge must preserve 1:1 aspect ratio");
  assert.ok(shortLunge.spanW > adj.spanW, "10-ft lunge should span wider than 5-ft strike");
  assert.ok(shortLunge.anchorX < adj.anchorX, "10-ft lunge anchor shifts closer to tail so both tokens fit inside span");

  // No-target fallback (dist = 0)
  const noTarget = computeMeleeLungeSpriteTransform({ tw: 960, th: 540, dist: 0, gridSize: 100, userScale: 1 });
  assert.ok(Math.abs(noTarget.sx - noTarget.sy) < 1e-6);
  assert.equal(noTarget.anchorX, 0.16);
});

test("resolveDirectionalFallbackTargetPoint projects cleanly forward when no target is marked", () => {
  const unrotated = resolveDirectionalFallbackTargetPoint({ x: 500, y: 400 }, 0, 100);
  assert.ok(unrotated.x > 600 && Math.abs(unrotated.y - 400) < 0.01, "Unrotated fallback should lunge East");

  // Rotation 90 deg in Foundry faces West (90 + 90 = 180 deg)
  const facingWest = resolveDirectionalFallbackTargetPoint({ x: 500, y: 400 }, 90, 100);
  assert.ok(facingWest.x < 400 && Math.abs(facingWest.y - 400) < 0.01, "Rotated token fallback should follow facing");
});

test("Osiris Shadow Strike variant preference persists cleanly via Kyrion actor flag and falls back safely", async () => {
  const fakeFlags = {};
  const kyrionActor = {
    isOwner: true,
    flags: { "altarion-aitusa": fakeFlags },
    async setFlag(scope, key, val) {
      this.flags[scope][key] = val;
    }
  };
  assert.equal(getSelectedOsirisShadowStrikeVariant({ kyrionActor }), DEFAULT_OSIRIS_SHADOW_STRIKE_VARIANT);
  await setSelectedOsirisShadowStrikeVariant("nanobanana-omni", { kyrionActor });
  assert.equal(getSelectedOsirisShadowStrikeVariant({ kyrionActor }), "nanobanana-omni");
  await setSelectedOsirisShadowStrikeVariant("omni-t2v", { kyrionActor });
  assert.equal(getSelectedOsirisShadowStrikeVariant({ kyrionActor }), "omni-t2v");
});

test("workshop-vfx.js, vfx-playback-and-loops.js, and shadow-horde.js wire automatic Osiris Shadow Strike playback without cluttering the dialog", () => {
  const vfxSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts", "workshop-vfx.js"), "utf8");
  const playSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts", "vfx", "vfx-playback-and-loops.js"), "utf8");
  const hordeSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts", "shadow-horde.js"), "utf8");

  assert.ok(vfxSrc.includes("isOsirisShadowStrikeAttack"), "workshop-vfx.js must detect Osiris Shadow Strike fallback");
  assert.ok(vfxSrc.includes("hasExplicitWorkshopOverride"), "workshop-vfx.js must expose Workshop override check");
  assert.ok(vfxSrc.includes("computeMeleeLungeSpriteTransform"), "workshop-vfx.js must preserve melee lunge aspect ratio");
  assert.ok(vfxSrc.includes("actor.token?.object"), "_getActorTokenCenter must prioritize unlinked token object");
  assert.ok(playSrc.includes("resolveDirectionalFallbackTargetPoint"), "broadcastAndPlay must have clean no-target fallback");
  assert.ok(!hordeSrc.includes("coria-sh-vfx-variant-select"), "shadow-horde.js must not inject redundant VFX selector into the shadow action dialog");
  assert.ok(hordeSrc.includes("CoriaWorkshopVfx?.playForItem"), "shadow-horde.js must still trigger Workshop VFX playback on attack");
  assert.ok(hordeSrc.includes("collectInheritedCasterAttackBonuses"), "Shadow Horde inherited attack buffs must stay intact");
  assert.ok(hordeSrc.includes("collectInheritedCasterDamageBonuses"), "Shadow Horde inherited damage buffs must stay intact");
});
