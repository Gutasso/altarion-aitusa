import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DALARAN_ARCANE_WARD_ASSETS,
  DEFAULT_ARCANE_WARD_ASSETS,
  LEGACY_ARCANE_WARD_ASSETS,
  computeArcaneWardVfxTransition,
  computeTransitionCrossfadeTiming,
  resolveArcaneWardClipConfig,
  getArcaneWardLoopKey,
  ArcaneWardVfxController
} from "../../scripts/vfx/arcane-ward-vfx.js";
import { installFoundryStubs } from "../helpers/foundry-stubs.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

test("All 6 legacy bundled Dual VFX Arcane Ward sprites (Gemini + OpenAI) remain preserved locally", () => {
  for (const phase of ["activate", "loop", "break"]) {
    for (const provider of ["openai", "gemini"]) {
      const entry = LEGACY_ARCANE_WARD_ASSETS[phase][provider];
      assert.ok(entry?.foundryFallbackUrl, `Missing legacy fallback URL for ${phase}/${provider}`);
      const rel = entry.foundryFallbackUrl.replace(/^modules\/altarion-aitusa\//, "");
      const abs = path.join(REPO_ROOT, rel);
      assert.ok(fs.existsSync(abs), `Legacy bundled sprite missing: ${rel}`);
      assert.ok(fs.statSync(abs).size > 1024, `Legacy bundled sprite unexpectedly empty: ${rel}`);
    }
  }
});

test("All 6 new Continuous bundled Dual VFX Arcane Ward sprites (Gemini + OpenAI) exist locally with loop seam references", () => {
  for (const phase of ["activate", "loop", "break"]) {
    for (const provider of ["openai", "gemini"]) {
      const entry = DEFAULT_ARCANE_WARD_ASSETS[phase][provider];
      assert.ok(entry?.foundryFallbackUrl, `Missing continuous fallback URL for ${phase}/${provider}`);
      assert.ok(
        entry.animationId.includes("continuo"),
        `Expected continuous animationId for ${phase}/${provider}, got ${entry.animationId}`
      );
      if (phase === "activate" || phase === "break") {
        assert.equal(
          entry.secondaryMediaUrl,
          DEFAULT_ARCANE_WARD_ASSETS.loop[provider].mediaUrl,
          `Expected ${phase}/${provider} secondaryMediaUrl to reference canonical loop`
        );
        assert.equal(
          entry.secondaryFoundryFallbackUrl,
          DEFAULT_ARCANE_WARD_ASSETS.loop[provider].foundryFallbackUrl,
          `Expected ${phase}/${provider} secondaryFoundryFallbackUrl to reference canonical loop`
        );
      }
      const rel = entry.foundryFallbackUrl.replace(/^modules\/altarion-aitusa\//, "");
      const abs = path.join(REPO_ROOT, rel);
      assert.ok(fs.existsSync(abs), `Continuous bundled sprite missing: ${rel}`);
      assert.ok(fs.statSync(abs).size > 1024, `Continuous bundled sprite unexpectedly empty: ${rel}`);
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

test("computeTransitionCrossfadeTiming returns tight coordinated timing for continuous choreo pairs and wider smooth timing for arbitrary/mixed clips", () => {
  const actCont = DEFAULT_ARCANE_WARD_ASSETS.activate.gemini;
  const loopCont = DEFAULT_ARCANE_WARD_ASSETS.loop.gemini;
  const breakCont = DEFAULT_ARCANE_WARD_ASSETS.break.gemini;
  const actLegacy = LEGACY_ARCANE_WARD_ASSETS.activate.gemini;

  // Continuous activate -> continuous loop
  assert.deepEqual(computeTransitionCrossfadeTiming(actCont, loopCont), {
    leadMs: 120,
    fadeInMs: 110,
    fadeOutMs: 120,
    isCoordinatedChoreo: true
  });

  // Continuous loop -> continuous break (with canonical secondaryMediaUrl seam)
  assert.deepEqual(computeTransitionCrossfadeTiming(loopCont, breakCont), {
    leadMs: 0,
    fadeInMs: 55,
    fadeOutMs: 85,
    isCoordinatedChoreo: true
  });

  // Arbitrary JB2A WebM -> PNG or WebM -> WebM
  const jb2aVideo = { animationId: "jb2a:shield_01_purple", mediaType: "video", animationMode: null };
  assert.deepEqual(computeTransitionCrossfadeTiming(jb2aVideo, loopCont), {
    leadMs: 180,
    fadeInMs: 160,
    fadeOutMs: 180,
    isCoordinatedChoreo: false
  });
  assert.deepEqual(computeTransitionCrossfadeTiming(jb2aVideo, jb2aVideo), {
    leadMs: 180,
    fadeInMs: 160,
    fadeOutMs: 180,
    isCoordinatedChoreo: false
  });

  // Mixed legacy -> continuous
  assert.deepEqual(computeTransitionCrossfadeTiming(actLegacy, loopCont), {
    leadMs: 180,
    fadeInMs: 160,
    fadeOutMs: 180,
    isCoordinatedChoreo: false
  });
});

test("resolveArcaneWardClipConfig defaults to Continuous Gemini with secondaryMediaUrl & live token tracking, and supports OpenAI/custom/JB2A WebM/randomPool", () => {
  // 1. Default Continuous Gemini fallback
  const defActivate = resolveArcaneWardClipConfig("activate");
  assert.equal(defActivate.animationId, "custom:arcane-ward-continuo-activate-gemini");
  assert.equal(defActivate.animationMode, "arcane-ward-activate");
  assert.equal(defActivate.secondaryMediaUrl, "/custom-animations/arcane-ward/arcane-ward-continuo-loop-gemini.png");
  assert.equal(
    defActivate.secondaryFoundryFallbackUrl,
    "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-continuo-loop-gemini.png"
  );
  assert.equal(defActivate.followTarget, true);
  assert.equal(defActivate.followToken, true);
  assert.equal(defActivate.startAnchor, "target");
  assert.equal(defActivate.endAnchor, "target");
  assert.equal(defActivate.anchorMode, "translate");
  assert.equal(defActivate.loop, false);

  const defLoop = resolveArcaneWardClipConfig("loop");
  assert.equal(defLoop.animationId, "custom:arcane-ward-continuo-loop-gemini");
  assert.equal(defLoop.animationMode, "arcane-ward-loop");
  assert.equal(defLoop.loop, true);
  assert.equal(defLoop.followTarget, true);
  assert.equal(defLoop.followToken, true);

  const defBreak = resolveArcaneWardClipConfig("break", { preferredProvider: "openai" });
  assert.equal(defBreak.animationId, "custom:arcane-ward-continuo-break-openai");
  assert.equal(defBreak.secondaryMediaUrl, "/custom-animations/arcane-ward/arcane-ward-continuo-loop-openai.png");

  // 2. Custom Gemini/OpenAI selection from Workshop (including enriching missing local fallback for known bundled IDs)
  const customDualCache = {
    characters: {
      altarion: {
        "arcane-ward": {
          itemName: "Arcane Ward",
          variants: {
            default: {
              animations: [
                {
                  animationId: "custom:arcane-ward-continuo-loop-openai",
                  animationMode: "arcane-ward-loop",
                  mediaUrl: "/custom-animations/arcane-ward/arcane-ward-continuo-loop-openai.png",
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
  const resolvedDual = resolveArcaneWardClipConfig("loop", {
    workshopCache: customDualCache,
    actor: { name: "Altarion Talendris" }
  });
  assert.equal(resolvedDual.animationId, "custom:arcane-ward-continuo-loop-openai");
  assert.equal(
    resolvedDual.foundryFallbackUrl,
    "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-continuo-loop-openai.png"
  );
  assert.equal(resolvedDual.scale, 1.25);
  assert.equal(resolvedDual.opacity, 0.85);
  assert.equal(resolvedDual.speed, 1.1);
  assert.equal(resolvedDual.loop, true);

  // 3. Arbitrary non-Arcane-Ward JB2A .webm videos chosen in Workshop across default (Loop), activate, and break!
  const jb2aCache = {
    characters: {
      altarion: {
        "arcane-ward": {
          itemName: "Arcane Ward",
          variants: {
            default: {
              animations: [
                {
                  animationId: "jb2a:shield_loop_purple",
                  animationName: "JB2A Arcane Shield Loop",
                  mediaUrl: "/foundry-assets/jb2a/Library/1st_Level/Shield/Shield_01_Regular_Purple_400x400.webm",
                  scale: 1.35,
                  opacity: 0.88,
                  speed: 0.9,
                  tint: "#c084fc",
                  tintBlendMode: "screen",
                  tintFactor: 0.7,
                  offsetX: 6,
                  offsetY: -4,
                  belowTokens: true,
                  scaleByTokenSize: true,
                  glare: 0.45,
                  hue: 15,
                  saturation: 1.2,
                  brightness: 0.08,
                  contrast: 1.1
                }
              ]
            },
            activate: {
              animations: [
                {
                  animationId: "jb2a:shield_intro_blue",
                  mediaUrl: "/foundry-assets/jb2a/Library/1st_Level/Shield/Shield_01_Intro_Blue_400x400.webm",
                  scale: 1.2,
                  tint: "#38bdf8"
                }
              ]
            },
            break: {
              animations: [
                {
                  animationId: "jb2a:shield_outro_pink",
                  mediaUrl: "/foundry-assets/jb2a/Library/1st_Level/Shield/Shield_01_Outro_Pink_400x400.webm",
                  scale: 1.4,
                  glare: 0.6
                }
              ]
            }
          }
        }
      }
    }
  };

  const jb2aLoop = resolveArcaneWardClipConfig("loop", {
    workshopCache: jb2aCache,
    actor: { name: "Altarion Talendris" }
  });
  assert.equal(jb2aLoop.animationId, "jb2a:shield_loop_purple");
  assert.equal(jb2aLoop.mediaType, "video");
  assert.equal(jb2aLoop.animationMode, null);
  assert.equal(jb2aLoop.foundryFallbackUrl, "", "Must NOT overwrite custom JB2A video with default PNG fallback");
  assert.equal(jb2aLoop.scale, 1.35);
  assert.equal(jb2aLoop.tint, "#c084fc");
  assert.equal(jb2aLoop.tintBlendMode, "screen");
  assert.equal(jb2aLoop.tintFactor, 0.7);
  assert.equal(jb2aLoop.offsetX, 6);
  assert.equal(jb2aLoop.offsetY, -4);
  assert.equal(jb2aLoop.startOffsetX, 6);
  assert.equal(jb2aLoop.startOffsetY, -4);
  assert.equal(jb2aLoop.belowTokens, true);
  assert.equal(jb2aLoop.scaleByTokenSize, true);
  assert.equal(jb2aLoop.glare, 0.45);
  assert.equal(jb2aLoop.hue, 15);
  assert.equal(jb2aLoop.saturation, 1.2);
  assert.equal(jb2aLoop.followTarget, true);
  assert.equal(jb2aLoop.loop, true);

  const jb2aAct = resolveArcaneWardClipConfig("activate", {
    workshopCache: jb2aCache,
    actor: { name: "Altarion Talendris" }
  });
  assert.equal(jb2aAct.animationId, "jb2a:shield_intro_blue");
  assert.equal(jb2aAct.mediaType, "video");
  assert.equal(jb2aAct.animationMode, null);
  assert.equal(jb2aAct.foundryFallbackUrl, "");
  assert.equal(jb2aAct.loop, false);

  const jb2aBrk = resolveArcaneWardClipConfig("break", {
    workshopCache: jb2aCache,
    actor: { name: "Altarion Talendris" }
  });
  assert.equal(jb2aBrk.animationId, "jb2a:shield_outro_pink");
  assert.equal(jb2aBrk.mediaType, "video");
  assert.equal(jb2aBrk.animationMode, null);
  assert.equal(jb2aBrk.glare, 0.6);

  // 4. randomEnabled / randomPool selection
  const randomCache = {
    characters: {
      altarion: {
        "arcane-ward": {
          itemName: "Arcane Ward",
          variants: {
            activate: {
              randomEnabled: true,
              randomPool: [
                { id: "r1", weight: 1, animations: [{ animationId: "pool:act-1", mediaUrl: "/a1.webm" }] },
                { id: "r2", weight: 3, animations: [{ animationId: "pool:act-2", mediaUrl: "/a2.webm" }] }
              ]
            }
          }
        }
      }
    }
  };
  const pick1 = resolveArcaneWardClipConfig("activate", {
    workshopCache: randomCache,
    actor: { name: "Altarion Talendris" },
    rng: () => 0.1
  });
  const pick2 = resolveArcaneWardClipConfig("activate", {
    workshopCache: randomCache,
    actor: { name: "Altarion Talendris" },
    rng: () => 0.8
  });
  assert.equal(pick1.animationId, "pool:act-1");
  assert.equal(pick1.mediaType, "video");
  assert.equal(pick2.animationId, "pool:act-2");
  assert.equal(pick2.mediaType, "video");
});

test("ArcaneWardVfxController lifecycle: backup ignore, restore, idempotency, seamless handoff, rapid Break-during-Activate, Reactivate-during-Break, Undo, deleteToken & canvasTearDown", () => {
  const prevCanvas = globalThis.canvas;
  const prevAM = globalThis.AltarionAutomationManager;

  const renderedCalls = [];
  const stoppedKeys = [];
  const activeLoops = new Map();
  let handleSeq = 0;

  const createMockEngine = ({ autoReady = true } = {}) => ({
    _cache: null,
    _activeLoops: activeLoops,
    isVfxEnabled: () => true,
    _getTokenSizePx: () => ({ w: 100, h: 100, scaleFactor: 1 }),
    resolveMediaUrl: (raw, fb) => fb || raw,
    renderLocalChannel(call) {
      const id = ++handleSeq;
      const state = {
        id,
        call,
        stopped: false,
        stopFadeMs: null,
        rotationRad: Number(call.initialRotationRad ?? 0) || 0,
        echo1RotRad: Number(call.initialEcho1RotRad ?? 0) || 0,
        echo2RotRad: Number(call.initialEcho2RotRad ?? 0) || 0,
        isReady: false
      };
      const handle = {
        id,
        _state: state,
        stop({ fadeOutMs = 0 } = {}) {
          state.stopped = true;
          state.stopFadeMs = fadeOutMs;
          if (call.loopGroupKey) {
            const list = activeLoops.get(call.loopGroupKey);
            if (Array.isArray(list)) {
              const next = list.filter(h => h !== handle);
              if (next.length) activeLoops.set(call.loopGroupKey, next);
              else activeLoops.delete(call.loopGroupKey);
            }
          }
        },
        getVisualState: () => ({
          rotationRad: state.rotationRad,
          echo1RotRad: state.echo1RotRad,
          echo2RotRad: state.echo2RotRad,
          scale: 1,
          alpha: 0.92,
          elapsedSec: 0.85,
          isReady: state.isReady,
          destroyed: state.stopped
        }),
        getDurationMs: () => 960,
        isFadingOut: () => state.stopped && (state.stopFadeMs || 0) > 0,
        simulateNearEnd(rotRad = 0.77, e1Rad = -1.2, e2Rad = 0.44) {
          state.rotationRad = rotRad;
          state.echo1RotRad = e1Rad;
          state.echo2RotRad = e2Rad;
          call.onNearEnd?.(handle);
        },
        simulateReady() {
          state.isReady = true;
          call.onReady?.(handle);
        },
        simulateComplete() {
          call.onComplete?.(handle);
        }
      };
      renderedCalls.push({ call, handle });
      if (call.loopGroupKey) {
        const list = activeLoops.get(call.loopGroupKey) || [];
        list.push(handle);
        activeLoops.set(call.loopGroupKey, list);
      }
      if (autoReady) {
        state.isReady = true;
        call.onReady?.(handle);
      }
      return handle;
    },
    stopLoopsByKey(key, { fadeOutMs = 0 } = {}) {
      stoppedKeys.push({ key, fadeOutMs });
      const list = activeLoops.get(key);
      if (Array.isArray(list)) {
        for (const h of Array.from(list)) h.stop({ fadeOutMs });
        activeLoops.delete(key);
      }
    }
  });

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

  const mockVfxEngine = createMockEngine({ autoReady: true });

  try {
    ArcaneWardVfxController.clearAllPendingTimers();
    const loopKey = getArcaneWardLoopKey(altarionActor.id, altToken.id);

    // 1. Backup actor strictly ignored
    const bakRes = ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, backupActor, 0, 14);
    assert.equal(bakRes.action, "none");
    assert.equal(renderedCalls.length, 0);

    // 2. Scene restore while Ward HP > 0 starts Loop Base directly without Activate
    ArcaneWardVfxController.syncAllSceneTokens(mockVfxEngine);
    assert.equal(renderedCalls.length, 1);
    assert.equal(renderedCalls[0].call.config.animationMode, "arcane-ward-loop");
    assert.equal(activeLoops.has(loopKey), true);

    // 3. Partial damage (14 -> 6) and recharge (6 -> 10) stay idempotent — ZERO new renders!
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 14, 6);
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 6, 10);
    assert.equal(renderedCalls.length, 1, "Loop Base must NOT restart or duplicate while HP stays > 0");

    // 4. Break (10 -> 0) stops Loop Base with smooth crossfade and plays Break inheriting Loop rotation
    renderedCalls[0].handle._state.rotationRad = 1.234;
    renderedCalls[0].handle._state.echo1RotRad = -2.1;
    renderedCalls[0].handle._state.echo2RotRad = 0.65;
    altarionActor.system.resources.tertiary.value = 0;
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 10, 0);
    assert.equal(renderedCalls.length, 2);
    assert.equal(renderedCalls[1].call.config.animationMode, "arcane-ward-break");
    assert.equal(renderedCalls[1].call.initialRotationRad, 1.234);
    assert.equal(renderedCalls[1].call.initialEcho1RotRad, -2.1);
    assert.equal(renderedCalls[1].call.initialEcho2RotRad, 0.65);
    assert.equal(renderedCalls[1].call.fadeInMs, 55);
    assert.equal(renderedCalls[0].handle._state.stopped, true);
    assert.equal(renderedCalls[0].handle._state.stopFadeMs, 85);
    assert.ok(stoppedKeys.some(s => s.key === loopKey && s.fadeOutMs === 85));

    // 5. Rapid Reactivation DURING Break (0 -> 14 while Break handle is still alive!)
    const breakHandle = renderedCalls[1].handle;
    assert.equal(breakHandle._state.stopped, false);
    altarionActor.system.resources.tertiary.value = 14;
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 0, 14);
    assert.equal(breakHandle._state.stopped, true, "Rapid reactivation during Break must stop Break cleanly");
    assert.equal(breakHandle._state.stopFadeMs, 90);
    assert.equal(renderedCalls.length, 3);
    const actEntry = renderedCalls[2];
    assert.equal(actEntry.call.config.animationMode, "arcane-ward-activate");
    assert.equal(actEntry.call.nearEndLeadMs, 120);
    assert.equal(ArcaneWardVfxController._pendingLoopTimers.has(loopKey), true);

    // 6. Normal Activate -> onNearEnd seamless handoff -> Loop inherits exact rotation & stops Activate smoothly!
    actEntry.handle.simulateNearEnd(0.415, -0.83, 0.21);
    assert.equal(renderedCalls.length, 4);
    const loopAfterAct = renderedCalls[3];
    assert.equal(loopAfterAct.call.config.animationMode, "arcane-ward-loop");
    assert.equal(loopAfterAct.call.initialRotationRad, 0.415);
    assert.equal(loopAfterAct.call.initialEcho1RotRad, -0.83);
    assert.equal(loopAfterAct.call.initialEcho2RotRad, 0.21);
    assert.equal(loopAfterAct.call.fadeInMs, 110);
    assert.equal(actEntry.handle._state.stopped, true, "Activate must fade out once Loop is ready");
    assert.equal(actEntry.handle._state.stopFadeMs, 120);
    assert.equal(ArcaneWardVfxController._pendingLoopTimers.has(loopKey), false);

    // 7. Roll Ledger Undo of Activation (14 -> 0 with isUndo: true) stops Loop cleanly WITHOUT Break shatter
    altarionActor.system.resources.tertiary.value = 0;
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 14, 0, { isUndo: true });
    assert.equal(renderedCalls.length, 4, "Undo of activation must NOT spawn Break shatter");
    assert.equal(loopAfterAct.handle._state.stopped, true);
    assert.equal(loopAfterAct.handle._state.stopFadeMs, 120);
    assert.equal(activeLoops.has(loopKey), false);

    // 8. Roll Ledger Undo of Break (0 -> 10 with isUndo: true) restores Loop directly WITHOUT Activate
    altarionActor.system.resources.tertiary.value = 10;
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 0, 10, { isUndo: true });
    assert.equal(renderedCalls.length, 5);
    assert.equal(renderedCalls[4].call.config.animationMode, "arcane-ward-loop");

    // 9. Rapid Break DURING Activate -> cancels pending handoff, stops Activate, plays Break inheriting Activate rotation, ZERO ghost loop!
    altarionActor.system.resources.tertiary.value = 0;
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 10, 0, { isUndo: true });
    altarionActor.system.resources.tertiary.value = 14;
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 0, 14);
    const rapidAct = renderedCalls[renderedCalls.length - 1];
    assert.equal(rapidAct.call.config.animationMode, "arcane-ward-activate");
    rapidAct.handle._state.rotationRad = -0.33;
    rapidAct.handle._state.echo1RotRad = 0.51;
    rapidAct.handle._state.echo2RotRad = -0.22;

    altarionActor.system.resources.tertiary.value = 0;
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 14, 0);
    const rapidBreak = renderedCalls[renderedCalls.length - 1];
    assert.equal(rapidBreak.call.config.animationMode, "arcane-ward-break");
    assert.equal(rapidBreak.call.initialRotationRad, -0.33);
    assert.equal(rapidBreak.call.initialEcho1RotRad, 0.51);
    assert.equal(rapidAct.handle._state.stopped, true);
    assert.equal(ArcaneWardVfxController._pendingLoopTimers.has(loopKey), false);

    // Even if stale Activate callback fires late, generation guard prevents any ghost loop!
    const countBeforeLate = renderedCalls.length;
    rapidAct.handle.simulateNearEnd(9.99, 0, 0);
    rapidAct.handle.simulateComplete();
    assert.equal(renderedCalls.length, countBeforeLate, "Stale Activate callback must NEVER spawn a ghost loop");
    assert.equal(activeLoops.has(loopKey), false);

    // 10. handleCacheRefreshed crossfades running Loop seamlessly when Workshop cache changes
    altarionActor.system.resources.tertiary.value = 14;
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 0, 14, { isUndo: true });
    const oldLoopForCache = renderedCalls[renderedCalls.length - 1].handle;
    oldLoopForCache._state.rotationRad = 2.5;
    mockVfxEngine._cache = {
      characters: {
        altarion: {
          "arcane-ward": {
            itemName: "Arcane Ward",
            variants: {
              default: {
                animations: [
                  {
                    animationId: "jb2a:shield_new_green",
                    mediaUrl: "/foundry-assets/jb2a/Shield_Green.webm",
                    scale: 1.3
                  }
                ]
              }
            }
          }
        }
      }
    };
    ArcaneWardVfxController.handleCacheRefreshed(mockVfxEngine);
    const refreshedLoop = renderedCalls[renderedCalls.length - 1];
    assert.equal(refreshedLoop.call.config.animationId, "jb2a:shield_new_green");
    assert.equal(refreshedLoop.call.config.mediaType, "video");
    assert.equal(refreshedLoop.call.initialRotationRad, 2.5);
    assert.equal(oldLoopForCache._state.stopped, true);

    // 11. Token deletion immediately stops ALL handles with ZERO orphans
    ArcaneWardVfxController.handleTokenDeleted(mockVfxEngine, { id: altToken.id, actorId: altarionActor.id });
    assert.equal(refreshedLoop.handle._state.stopped, true);
    assert.equal(refreshedLoop.handle._state.stopFadeMs, 0);
    assert.equal(activeLoops.has(loopKey), false);
    assert.equal(ArcaneWardVfxController._tokenSessions.has(loopKey), false);

    // 12. canvasTearDown (clearAllPendingTimers) stops active Activate/Loop/Break handles with ZERO orphans
    mockVfxEngine._cache = null;
    altarionActor.system.resources.tertiary.value = 14;
    ArcaneWardVfxController.applyTransitionForActor(mockVfxEngine, altarionActor, 0, 14);
    const tearAct = renderedCalls[renderedCalls.length - 1].handle;
    assert.equal(tearAct._state.stopped, false);
    ArcaneWardVfxController.clearAllPendingTimers();
    assert.equal(tearAct._state.stopped, true);
    assert.equal(tearAct._state.stopFadeMs, 0);
    assert.equal(ArcaneWardVfxController._pendingLoopTimers.size, 0);
    assert.equal(ArcaneWardVfxController._tokenSessions.size, 0);
  } finally {
    ArcaneWardVfxController.clearAllPendingTimers();
    globalThis.canvas = prevCanvas;
    globalThis.AltarionAutomationManager = prevAM;
  }
});

test("CoriaWorkshopVfx.renderLocalChannel enforces Arcane Ward NORMAL blend, loopRefSp seam, monotonic loop rotation (zero wrap jump), and fade/callback envelopes", async () => {
  installFoundryStubs();
  const prevPIXI = globalThis.PIXI;
  const prevCanvas = globalThis.canvas;

  const tickerCbs = [];
  class MockContainer {
    constructor() {
      this.children = [];
      this.parent = null;
      this.x = 0;
      this.y = 0;
      this.rotation = 0;
      this.alpha = 1;
      this.visible = true;
      this.destroyed = false;
      this.filters = null;
    }
    addChild(...kids) {
      for (const k of kids) {
        k.parent = this;
        this.children.push(k);
      }
      return kids[0];
    }
    removeChild(k) {
      const idx = this.children.indexOf(k);
      if (idx >= 0) this.children.splice(idx, 1);
      k.parent = null;
      return k;
    }
    setChildIndex() {}
    destroy() {
      this.destroyed = true;
      this.children = [];
    }
  }
  class MockSprite extends MockContainer {
    constructor(tex) {
      super();
      this.texture = tex;
      this.anchor = { x: 0, y: 0, set(ax, ay = ax) { this.x = ax; this.y = ay; } };
      this.scale = { x: 1, y: 1, set(sx, sy = sx) { this.x = sx; this.y = sy; } };
      this.blendMode = 0; // NORMAL
      this.tint = 0xffffff;
    }
  }
  class MockGraphics extends MockContainer {
    clear() {}
    lineStyle() {}
    beginFill() {}
    endFill() {}
    drawCircle() {}
    drawRect() {}
    moveTo() {}
    lineTo() {}
    closePath() {}
  }

  globalThis.PIXI = {
    Container: MockContainer,
    Sprite: MockSprite,
    Graphics: MockGraphics,
    BLEND_MODES: { NORMAL: 0, ADD: 1 },
    Texture: {
      EMPTY: { width: 0, height: 0, baseTexture: { valid: false } },
      from(url) {
        return { url, width: 1024, height: 1024, baseTexture: { valid: true } };
      }
    }
  };
  const ifaceLayer = new MockContainer();
  globalThis.canvas = {
    ready: true,
    stage: new MockContainer(),
    interface: ifaceLayer,
    scene: { grid: { size: 70 } },
    tokens: { placeables: [], get: () => null },
    app: {
      ticker: {
        add(fn) { tickerCbs.push(fn); },
        remove(fn) {
          const i = tickerCbs.indexOf(fn);
          if (i >= 0) tickerCbs.splice(i, 1);
        }
      }
    }
  };

  const { CoriaWorkshopVfx } = await import("../../scripts/workshop-vfx.js");
  CoriaWorkshopVfx._vfxLayer = null;

  try {
    // 1. Activate with secondary loop seam + onReady + onNearEnd -> hands off seamlessly to Loop!
    let actReady = false;
    let nearEndState = null;
    const actCfg = resolveArcaneWardClipConfig("activate");
    const actHandle = CoriaWorkshopVfx.renderLocalChannel({
      channel: "area",
      config: actCfg,
      from: { x: 100, y: 100 },
      to: { x: 100, y: 100 },
      fadeInMs: 60,
      nearEndLeadMs: 120,
      onReady: () => { actReady = true; },
      onNearEnd: h => { nearEndState = h.getVisualState(); }
    });
    assert.ok(actHandle);
    assert.equal(actReady, true);

    // Verify rig layer order & blend modes: [echo2 (ADD), mainSp (NORMAL), loopRefSp (NORMAL), echo1 (ADD), fxG (ADD)]
    const actHolder = CoriaWorkshopVfx._vfxLayer.children[0];
    const actRig = actHolder.children[0];
    assert.equal(actRig.children.length, 5, "Expected echo2, mainSp, loopRefSp, echo1, fxG");
    const [echo2Sp, mainSp, loopRefSp, echo1Sp] = actRig.children;
    assert.equal(echo2Sp.blendMode, 1, "echo2 must use ADD blend");
    assert.equal(mainSp.blendMode, 0, "mainSp must use NORMAL blend to avoid blowing out crystal details");
    assert.equal(loopRefSp.blendMode, 0, "loopRefSp must use NORMAL blend");
    assert.equal(echo1Sp.blendMode, 1, "echo1 must use ADD blend");

    // Step Activate forward to ~860ms (within 120ms of 960ms) -> triggers onNearEnd!
    for (let i = 0; i < 52; i++) {
      for (const fn of Array.from(tickerCbs)) fn(1);
    }
    assert.ok(nearEndState, "Expected onNearEnd to fire before Activate completes");
    assert.ok(Math.abs(nearEndState.scale - 1.0) < 0.005, `Activate should land at scale=1.0, got ${nearEndState.scale}`);
    assert.ok(loopRefSp.alpha > 0.75, "Canonical loopRefSp should be cross-morphed in near end of Activate");

    // Smooth fade-out on Activate
    actHandle.stop({ fadeOutMs: 120 });
    assert.equal(actHandle.isFadingOut(), true);
    assert.equal(actHandle.getVisualState().destroyed, false);

    // 2. Loop inherits Activate's exact rotation & rotates monotonically across wrap (3.2s boundary) with ZERO jump!
    const loopCfg = resolveArcaneWardClipConfig("loop");
    const loopHandle = CoriaWorkshopVfx.renderLocalChannel({
      channel: "area",
      config: loopCfg,
      from: { x: 100, y: 100 },
      to: { x: 100, y: 100 },
      loopGroupKey: "arcane-ward:test:tok1",
      fadeInMs: 110,
      initialRotationRad: nearEndState.rotationRad,
      initialEcho1RotRad: nearEndState.echo1RotRad,
      initialEcho2RotRad: nearEndState.echo2RotRad
    });
    assert.ok(loopHandle);
    const loopRotStart = loopHandle.getVisualState().rotationRad;
    assert.ok(
      Math.abs(loopRotStart - nearEndState.rotationRad) < 0.02,
      "Loop must start seamlessly from Activate's ending rotation"
    );

    // Advance past 3.2s loop wrap (200 frames @ 60fps = 3.33s) and verify monotonic increase (ZERO backward snap!)
    let prevRot = loopRotStart;
    for (let i = 0; i < 200; i++) {
      for (const fn of Array.from(tickerCbs)) fn(1);
      const curRot = loopHandle.getVisualState().rotationRad;
      assert.ok(curRot > prevRot, `Loop rotation must advance monotonically across wrap (${prevRot} -> ${curRot})`);
      prevRot = curRot;
    }
    // Activate's fade-out should have completed and destroyed cleanly during those frames
    assert.equal(actHandle.getVisualState().destroyed, true);

    // 3. Break starts pixel-identical to Loop at p=0 (loopRefSp at exact Loop rotation) and completes naturally
    let breakDone = false;
    const loopRotBeforeBreak = loopHandle.getVisualState().rotationRad;
    const breakCfg = resolveArcaneWardClipConfig("break");
    const breakHandle = CoriaWorkshopVfx.renderLocalChannel({
      channel: "area",
      config: breakCfg,
      from: { x: 100, y: 100 },
      to: { x: 100, y: 100 },
      initialRotationRad: loopRotBeforeBreak,
      onComplete: () => { breakDone = true; }
    });
    assert.ok(breakHandle);
    assert.ok(
      Math.abs(breakHandle.getVisualState().rotationRad - loopRotBeforeBreak) < 0.001,
      "Break must start at exact Loop rotation"
    );
    // Advance Break to completion (60 frames = 1.0s > 0.92s)
    for (let i = 0; i < 65; i++) {
      for (const fn of Array.from(tickerCbs)) fn(1);
    }
    assert.equal(breakDone, true);
    assert.equal(breakHandle.getVisualState().destroyed, true);

    // Cleanup Loop
    loopHandle.stop();
    assert.equal(loopHandle.getVisualState().destroyed, true);
    assert.equal(tickerCbs.length, 0, "Zero leaked PIXI ticker callbacks");
  } finally {
    CoriaWorkshopVfx._vfxLayer = null;
    CoriaWorkshopVfx._activeLoops.clear();
    globalThis.PIXI = prevPIXI;
    globalThis.canvas = prevCanvas;
  }
});

test("Dalaran Pure Energy Arcane Ward (3 stages x Gemini/OpenAI) resolves offline fallbacks, coordinates crossfade timing, and renders with zero crystal shards", async () => {
  for (const phase of ["activate", "loop", "break"]) {
    for (const provider of ["gemini", "openai"]) {
      const entry = DALARAN_ARCANE_WARD_ASSETS[phase][provider];
      assert.ok(entry?.foundryFallbackUrl, `Missing Dalaran fallback URL for ${phase}/${provider}`);
      const rel = entry.foundryFallbackUrl.replace(/^modules\/altarion-aitusa\//, "");
      const abs = path.join(REPO_ROOT, rel);
      assert.ok(fs.existsSync(abs), `Dalaran bundled sprite missing: ${rel}`);
      assert.ok(fs.statSync(abs).size > 1024, `Dalaran bundled sprite unexpectedly empty: ${rel}`);
      if (phase === "activate" || phase === "break") {
        assert.equal(entry.secondaryMediaUrl, DALARAN_ARCANE_WARD_ASSETS.loop[provider].mediaUrl);
        assert.equal(entry.secondaryFoundryFallbackUrl, DALARAN_ARCANE_WARD_ASSETS.loop[provider].foundryFallbackUrl);
      }
    }
  }

  // Coordinated family crossfade timing between Dalaran phases
  const actToLoop = computeTransitionCrossfadeTiming(
    DALARAN_ARCANE_WARD_ASSETS.activate.gemini,
    DALARAN_ARCANE_WARD_ASSETS.loop.gemini
  );
  assert.equal(actToLoop.isCoordinatedChoreo, true);
  assert.equal(actToLoop.leadMs, 120);

  const loopToBreak = computeTransitionCrossfadeTiming(
    DALARAN_ARCANE_WARD_ASSETS.loop.openai,
    DALARAN_ARCANE_WARD_ASSETS.break.openai
  );
  assert.equal(loopToBreak.isCoordinatedChoreo, true);
  assert.equal(loopToBreak.fadeInMs, 55);
  assert.equal(loopToBreak.fadeOutMs, 85);

  // Mixed Dalaran + Continuous family safely uses generic smooth crossfade
  const mixed = computeTransitionCrossfadeTiming(
    DALARAN_ARCANE_WARD_ASSETS.loop.gemini,
    DEFAULT_ARCANE_WARD_ASSETS.break.gemini
  );
  assert.equal(mixed.isCoordinatedChoreo, false);

  // Verify Foundry PIXI rendering for Dalaran Break emits ZERO closePath crystal shard polygons!
  const prevPIXI = globalThis.PIXI;
  const prevCanvas = globalThis.canvas;
  const tickerCbs = [];
  let polygonCloseCalls = 0;
  let circleCalls = 0;

  class MockContainer {
    constructor() {
      this.children = [];
      this.parent = null;
      this.x = 0;
      this.y = 0;
      this.rotation = 0;
      this.alpha = 1;
      this.visible = true;
      this.destroyed = false;
      this.filters = null;
    }
    addChild(...kids) {
      for (const k of kids) {
        k.parent = this;
        this.children.push(k);
      }
      return kids[0];
    }
    removeChild(k) {
      const idx = this.children.indexOf(k);
      if (idx >= 0) this.children.splice(idx, 1);
      k.parent = null;
      return k;
    }
    setChildIndex() {}
    destroy() {
      this.destroyed = true;
      this.children = [];
    }
  }
  class MockSprite extends MockContainer {
    constructor(tex) {
      super();
      this.texture = tex;
      this.anchor = { x: 0, y: 0, set(ax, ay = ax) { this.x = ax; this.y = ay; } };
      this.scale = { x: 1, y: 1, set(sx, sy = sx) { this.x = sx; this.y = sy; } };
      this.blendMode = 0;
      this.tint = 0xffffff;
    }
  }
  class MockGraphics extends MockContainer {
    clear() {}
    lineStyle() {}
    beginFill() {}
    endFill() {}
    drawCircle() { circleCalls++; }
    drawRect() {}
    moveTo() {}
    lineTo() {}
    closePath() { polygonCloseCalls++; }
  }

  globalThis.PIXI = {
    Container: MockContainer,
    Sprite: MockSprite,
    Graphics: MockGraphics,
    BLEND_MODES: { NORMAL: 0, ADD: 1 },
    Texture: {
      EMPTY: { width: 0, height: 0, baseTexture: { valid: false } },
      from(url) {
        return { url, width: 1024, height: 1024, baseTexture: { valid: true } };
      }
    }
  };
  globalThis.canvas = {
    ready: true,
    stage: new MockContainer(),
    interface: new MockContainer(),
    scene: { grid: { size: 70 } },
    tokens: { placeables: [], get: () => null },
    app: {
      ticker: {
        add(fn) { tickerCbs.push(fn); },
        remove(fn) {
          const i = tickerCbs.indexOf(fn);
          if (i >= 0) tickerCbs.splice(i, 1);
        }
      }
    }
  };

  const { CoriaWorkshopVfx } = await import("../../scripts/workshop-vfx.js");
  CoriaWorkshopVfx._vfxLayer = null;
  try {
    const brkHandle = CoriaWorkshopVfx.renderLocalChannel({
      channel: "area",
      config: { ...DALARAN_ARCANE_WARD_ASSETS.break.gemini, scale: 1, speed: 1, opacity: 0.96 },
      from: { x: 100, y: 100 },
      to: { x: 100, y: 100 }
    });
    assert.ok(brkHandle);
    for (let i = 0; i < 65; i++) {
      for (const fn of Array.from(tickerCbs)) fn(1);
    }
    assert.equal(polygonCloseCalls, 0, "Dalaran Pure Energy break must NEVER draw closed crystal shard polygons");
    assert.ok(circleCalls > 0, "Dalaran Pure Energy break must draw circular energy waves, mist & sparks");
    assert.equal(brkHandle.getVisualState().destroyed, true);
  } finally {
    CoriaWorkshopVfx._vfxLayer = null;
    CoriaWorkshopVfx._activeLoops.clear();
    globalThis.PIXI = prevPIXI;
    globalThis.canvas = prevCanvas;
  }
});
