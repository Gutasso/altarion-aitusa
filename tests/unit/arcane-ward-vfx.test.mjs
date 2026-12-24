import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_ARCANE_WARD_ASSETS,
  computeArcaneWardVfxTransition,
  resolveArcaneWardClipConfig,
  getArcaneWardLoopKey,
  ArcaneWardVfxController
} from "../../scripts/vfx/arcane-ward-vfx.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

test("All 6 bundled Dual VFX Arcane Ward sprites (Gemini + OpenAI) exist locally in altarion-aitusa", () => {
  for (const phase of ["activate", "loop", "break"]) {
    for (const provider of ["openai", "gemini"]) {
      const entry = DEFAULT_ARCANE_WARD_ASSETS[phase][provider];
      assert.ok(entry?.foundryFallbackUrl, `Missing fallback URL for ${phase}/${provider}`);
      const rel = entry.foundryFallbackUrl.replace(/^modules\/altarion-aitusa\//, "");
      const abs = path.join(REPO_ROOT, rel);
      assert.ok(fs.existsSync(abs), `Bundled sprite missing: ${rel}`);
      assert.ok(fs.statSync(abs).size > 1024, `Bundled sprite unexpectedly empty: ${rel}`);
    }
  }
});

test("computeArcaneWardVfxTransition handles 0->N, N->M idempotency, N->0 break, scene restore, and Roll Ledger Undo", () => {
  // 0 -> >0 (normal activation) => Activate one-shot then Loop Base
  assert.equal(computeArcaneWardVfxTransition(0, 14).action, "activate_then_loop");
  // >0 -> >0 (Abjuration recharge or partial absorption) => Idempotent ensure_loop (NO activate restart!)
  assert.equal(computeArcaneWardVfxTransition(14, 18).action, "ensure_loop");
  assert.equal(computeArcaneWardVfxTransition(18, 6).action, "ensure_loop");
  // >0 -> 0 (damage broke ward or Long Rest) => Break shatter + stop Loop Base
  assert.equal(computeArcaneWardVfxTransition(6, 0).action, "break_and_stop");
  // 0 -> 0 => stop_only
  assert.equal(computeArcaneWardVfxTransition(0, 0).action, "stop_only");

  // Scene restore / createToken when Ward already >0 => ensure_loop directly (NO Activate!)
  assert.equal(computeArcaneWardVfxTransition(12, 12, { isSceneRestore: true }).action, "ensure_loop");
  assert.equal(computeArcaneWardVfxTransition(0, 0, { isSceneRestore: true }).action, "stop_only");

  // Roll Ledger Undo: undoing damage that broke Ward (0 -> >0) restores Loop Base directly without Activate
  assert.equal(computeArcaneWardVfxTransition(0, 8, { isUndo: true }).action, "ensure_loop");
  // Roll Ledger Undo: undoing activation that created Ward (>0 -> 0) stops Loop Base cleanly without shatter
  assert.equal(computeArcaneWardVfxTransition(14, 0, { isUndo: true }).action, "stop_only");
});

test("resolveArcaneWardClipConfig respects custom Workshop selection (Gemini vs OpenAI) and falls back cleanly", () => {
  const defaultLoop = resolveArcaneWardClipConfig("loop");
  assert.equal(defaultLoop.animationMode, "arcane-ward-loop");
  assert.equal(defaultLoop.loop, true);
  assert.equal(defaultLoop.followToken, true);

  const customCache = {
    characters: {
      altarion: {
        "arcane-ward": {
          itemName: "Arcane Ward",
          variants: {
            default: {
              animations: [
                {
                  animationId: "custom:arcane-ward-loop-gemini",
                  animationMode: "arcane-ward-loop",
                  mediaUrl: "/custom-animations/arcane-ward/arcane-ward-loop-gemini.png",
                  foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-loop-gemini.png",
                  scale: 1.25,
                  opacity: 0.85,
                  speed: 1.1
                }
              ]
            }
          }
        }
      }
    }
  };

  const resolved = resolveArcaneWardClipConfig("loop", {
    workshopCache: customCache,
    actor: { name: "Altarion Talendris" }
  });
  assert.equal(resolved.animationId, "custom:arcane-ward-loop-gemini");
  assert.equal(resolved.scale, 1.25);
  assert.equal(resolved.opacity, 0.85);
  assert.equal(resolved.loop, true);
});

test("ArcaneWardVfxController enforces idempotency across >0->M updates, restores loop on scene load, and ignores Backup actors", async () => {
  const prevCanvas = globalThis.canvas;
  const prevAM = globalThis.AltarionAutomationManager;

  const renderedCalls = [];
  const stoppedKeys = [];
  const activeLoops = new Map();

  const mockVfxEngine = {
    _cache: null,
    _activeLoops: activeLoops,
    isVfxEnabled: () => true,
    _getTokenSizePx: () => 100,
    renderLocalChannel(call) {
      renderedCalls.push(call);
      if (call.loopGroupKey) {
        activeLoops.set(call.loopGroupKey, [{ stop() {} }]);
      }
    },
    stopLoopsByKey(key) {
      stoppedKeys.push(key);
      activeLoops.delete(key);
    }
  };

  const altarionActor = {
    id: "actor_altarion",
    name: "Altarion Talendris",
    system: { resources: { tertiary: { value: 14, max: 18 } } }
  };
  const backupActor = {
    id: "actor_altarion_bak",
    name: "Altarion_Backup",
    system: { resources: { tertiary: { value: 14, max: 18 } } }
  };
  const altToken = {
    id: "tok_alt_1",
    destroyed: false,
    center: { x: 400, y: 400 },
    w: 100,
    h: 100,
    actor: altarionActor
  };
  const bakToken = {
    id: "tok_bak_1",
    destroyed: false,
    center: { x: 600, y: 400 },
    w: 100,
    h: 100,
    actor: backupActor
  };

  globalThis.canvas = {
    ready: true,
    tokens: { placeables: [altToken, bakToken] }
  };
  globalThis.AltarionAutomationManager = {
    isAltarion: a => /altarion/i.test(a?.name || ""),
    hasArcaneWardFeature: () => true,
    getArcaneWardState: a => ({ current: Number(a?.system?.resources?.tertiary?.value || 0), max: 18, eligible: true })
  };

  try {
    ArcaneWardVfxController.clearAllPendingTimers();
    const loopKey = getArcaneWardLoopKey(altarionActor.id, altToken.id);

    // 1. Backup actor is strictly ignored
    const bakRes = ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, backupActor, 0, 14);
    assert.equal(bakRes.action, "none");
    assert.equal(renderedCalls.length, 0);

    // 2. Scene restore while Ward HP > 0 starts Loop Base directly without Activate
    ArcaneWardVfxController.syncAllSceneTokens(mockVfxEngine);
    assert.equal(renderedCalls.length, 1);
    assert.equal(renderedCalls[0].config.animationMode, "arcane-ward-loop");
    assert.equal(activeLoops.has(loopKey), true);

    // 3. Partial damage (14 -> 6) and recharge (6 -> 10) stay idempotent — ZERO new renders!
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 14, 6);
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 6, 10);
    assert.equal(renderedCalls.length, 1, "Loop Base must NOT restart or duplicate while HP stays > 0");

    // 4. Break (10 -> 0) stops Loop Base and plays Break one-shot
    altarionActor.system.resources.tertiary.value = 0;
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 10, 0);
    assert.ok(stoppedKeys.includes(loopKey));
    assert.equal(renderedCalls.length, 2);
    assert.equal(renderedCalls[1].config.animationMode, "arcane-ward-break");

    // 5. Roll Ledger Undo (0 -> 10 with isUndo: true) restores Loop Base directly without Activate
    altarionActor.system.resources.tertiary.value = 10;
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 0, 10, { isUndo: true });
    assert.equal(renderedCalls.length, 3);
    assert.equal(renderedCalls[2].config.animationMode, "arcane-ward-loop");

    // 6. Roll Ledger Undo of Activation (10 -> 0 with isUndo: true) stops Loop Base cleanly WITHOUT Break shatter
    altarionActor.system.resources.tertiary.value = 0;
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 10, 0, { isUndo: true });
    assert.equal(renderedCalls.length, 3, "Undo of activation should stop loop cleanly without shatter");
    assert.equal(activeLoops.has(loopKey), false);

    // 7. Normal activation (0 -> 14) plays Activate one-shot and schedules Loop Base handoff
    altarionActor.system.resources.tertiary.value = 14;
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 0, 14);
    assert.equal(renderedCalls.length, 4);
    assert.equal(renderedCalls[3].config.animationMode, "arcane-ward-activate");
    assert.equal(ArcaneWardVfxController._pendingLoopTimers.has(loopKey), true);
  } finally {
    ArcaneWardVfxController.clearAllPendingTimers();
    globalThis.canvas = prevCanvas;
    globalThis.AltarionAutomationManager = prevAM;
  }
});
