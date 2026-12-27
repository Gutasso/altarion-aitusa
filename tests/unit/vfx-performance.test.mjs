import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  PERFORMANCE_PROFILES,
  resolvePerformanceProfile,
  computeCanvasWorldViewportBounds,
  isPointInViewportBounds,
  VfxBurstScheduler,
  SharedLoopVideoPool,
  CentralVfxTicker,
  VfxAssetPrewarmer
} from "../../scripts/vfx/vfx-performance.js";
import {
  CORIA_VFX_GRADING_FAST_FRAG,
  CORIA_VFX_GRADING_FRAG,
  hasHeavyFxPass,
  createVfxGradingFilter
} from "../../scripts/vfx/vfx-shaders-and-geometry.js";
import { installFoundryStubs } from "../helpers/foundry-stubs.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

test("resolvePerformanceProfile adapts automatically to hardware hints and respects explicit overrides", () => {
  assert.equal(resolvePerformanceProfile("auto", { hardwareConcurrency: 2, deviceMemory: 4 }).tier, "low");
  assert.equal(resolvePerformanceProfile("auto", { hardwareConcurrency: 4, deviceMemory: 8 }).tier, "low");
  assert.equal(resolvePerformanceProfile("auto", { hardwareConcurrency: 8, deviceMemory: 4 }).tier, "low");
  assert.equal(
    resolvePerformanceProfile("auto", { hardwareConcurrency: 12, deviceMemory: 32, reducedMotion: true }).tier,
    "low"
  );
  assert.equal(resolvePerformanceProfile("auto", { hardwareConcurrency: 6, deviceMemory: 16 }).tier, "balanced");
  assert.equal(resolvePerformanceProfile("auto", { hardwareConcurrency: 8, deviceMemory: 8 }).tier, "balanced");
  assert.equal(resolvePerformanceProfile("auto", { hardwareConcurrency: 12, deviceMemory: 32 }).tier, "high");

  assert.equal(resolvePerformanceProfile("low", { hardwareConcurrency: 16, deviceMemory: 64 }).tier, "low");
  assert.equal(resolvePerformanceProfile("balanced", { hardwareConcurrency: 2, deviceMemory: 2 }).tier, "balanced");
  assert.equal(resolvePerformanceProfile("high", { hardwareConcurrency: 2, deviceMemory: 2 }).tier, "high");
});

test("VfxBurstScheduler paces simultaneous bursts across frames, deduplicates bursts, prioritizes loops, and caps one-shots", () => {
  const scheduler = new VfxBurstScheduler({ getProfile: () => PERFORMANCE_PROFILES.low });
  const executed = [];

  // Enqueue 10 simultaneous one-shot triggers in one event (low profile budget = 2/frame)
  for (let i = 0; i < 10; i++) {
    scheduler.enqueue({
      dedupeKey: `spell-hit-${i}`,
      isLoop: false,
      run: () => executed.push(`one-${i}`)
    });
  }
  assert.deepEqual(executed, ["one-0", "one-1"], "Only maxSpawnsPerFrame (2) should execute immediately");
  assert.equal(scheduler.getStats().queued, 8, "Remaining 8 spawns should be queued smoothly");

  // Duplicate trigger within 220ms window must be dropped
  const dupAdmitted = scheduler.enqueue({
    dedupeKey: "spell-hit-0",
    isLoop: false,
    run: () => executed.push("dup-0")
  });
  assert.equal(dupAdmitted, false, "Duplicate burst key within dedupe window must be skipped");

  // Enqueue a persistent loop: must be prioritized ahead of queued one-shot backlog
  scheduler.enqueue({
    dedupeKey: "",
    isLoop: true,
    run: () => executed.push("loop-priority")
  });

  scheduler.flushFrame();
  assert.equal(executed[2], "loop-priority", "Loop VFX should be prioritized ahead of queued one-shots");
  assert.equal(executed.length, 4);

  // Drain remaining queue cleanly
  let guard = 0;
  while (scheduler.getStats().queued > 0 && guard++ < 10) {
    scheduler.flushFrame();
  }
  assert.equal(scheduler.getStats().queued, 0);
  assert.equal(executed.length, 11);

  // One-shot concurrency cap (low = 8) evicts oldest one-shots cleanly without crashing
  const stoppedIds = [];
  for (let i = 0; i < 11; i++) {
    scheduler.registerActiveOneshot({ id: i, stop: () => stoppedIds.push(i) });
  }
  assert.deepEqual(stoppedIds, [0, 1, 2], "Oldest 3 one-shots should be evicted once cap (8) is exceeded");
  assert.equal(scheduler.getStats().activeOneshots, 8);

  scheduler.clear();
  assert.equal(scheduler.getStats().activeOneshots, 0);
});

test("SharedLoopVideoPool shares 1 video decoder & BaseTexture across N tokens, skips uploads when culled/hidden, and releases cleanly", () => {
  const prevDoc = globalThis.document;
  const prevPixi = globalThis.PIXI;

  const createdVideos = [];
  let baseTexUpdates = 0;
  let texDestroys = 0;

  const fakeDoc = {
    hidden: false,
    _listeners: new Map(),
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push(fn);
    },
    createElement(tag) {
      assert.equal(tag, "video");
      const listeners = new Map();
      const vid = {
        crossOrigin: "",
        muted: false,
        playsInline: false,
        preload: "",
        loop: false,
        playbackRate: 1,
        readyState: 4,
        videoWidth: 512,
        videoHeight: 512,
        currentTime: 0.1,
        paused: false,
        ended: false,
        src: "",
        addEventListener(t, fn) {
          if (!listeners.has(t)) listeners.set(t, []);
          listeners.get(t).push(fn);
        },
        emit(t) {
          for (const fn of listeners.get(t) || []) fn();
        },
        load() {},
        play() {
          this.paused = false;
          return Promise.resolve();
        },
        pause() {
          this.paused = true;
        },
        removeAttribute(attr) {
          if (attr === "src") this.src = "";
        }
      };
      createdVideos.push(vid);
      return vid;
    }
  };

  class FakeVideoResource {
    constructor(el, opts) {
      this.source = el;
      this.opts = opts;
    }
  }
  class FakeBaseTexture {
    constructor(res, opts) {
      this.resource = res;
      this.width = opts?.width || 512;
      this.height = opts?.height || 512;
    }
    setRealSize(w, h) {
      this.width = w;
      this.height = h;
    }
    update() {
      baseTexUpdates += 1;
    }
  }
  class FakeRectangle {
    constructor(x, y, w, h) {
      this.x = x;
      this.y = y;
      this.width = w;
      this.height = h;
    }
  }
  class FakeTexture {
    constructor(bt, rect) {
      this.baseTexture = bt;
      this.frame = rect;
    }
    updateUvs() {}
    destroy() {
      texDestroys += 1;
    }
  }

  globalThis.document = fakeDoc;
  globalThis.PIXI = {
    VideoResource: FakeVideoResource,
    BaseTexture: FakeBaseTexture,
    Texture: FakeTexture,
    Rectangle: FakeRectangle,
    SCALE_MODES: { LINEAR: 1 }
  };

  try {
    const pool = new SharedLoopVideoPool({ getProfile: () => PERFORMANCE_PROFILES.high });
    let culledAll = false;
    const readyHits = [];
    const leases = [];

    for (let i = 0; i < 5; i++) {
      leases.push(
        pool.acquire("https://coriaworkshop.com/assets/ward-loop.webm", 1.0, {
          isCulled: () => culledAll,
          onReady: entry => readyHits.push(entry.key)
        })
      );
    }

    assert.equal(createdVideos.length, 1, "All 5 tokens must share a single <video> decoder");
    assert.equal(pool.getActiveCount(), 1);

    // Fire loadeddata to bind the single shared BaseTexture
    createdVideos[0].emit("loadeddata");
    assert.equal(readyHits.length, 5, "All 5 subscribers should receive onReady");
    assert.equal(baseTexUpdates, 1, "Initial frame upload runs once");

    // Advance video time & tick: 1 upload total for all 5 tokens
    createdVideos[0].currentTime = 0.25;
    pool.tickAll(performance.now() + 100);
    assert.equal(baseTexUpdates, 2, "Advancing frame uploads ONCE across all 5 subscribers");

    // Same currentTime without new decoded frame -> 0 uploads
    pool.tickAll(performance.now() + 200);
    assert.equal(baseTexUpdates, 2, "Unchanged video frame must skip redundant WebGL upload");

    // All subscribers culled off-screen -> 0 uploads even when video time changes
    culledAll = true;
    createdVideos[0].currentTime = 0.4;
    pool.tickAll(performance.now() + 300);
    assert.equal(baseTexUpdates, 2, "Off-screen culled loops must skip WebGL uploads");

    // Background tab (visibilitychange -> hidden) pauses video and skips uploads
    culledAll = false;
    fakeDoc.hidden = true;
    for (const fn of fakeDoc._listeners.get("visibilitychange") || []) fn();
    assert.equal(createdVideos[0].paused, true, "Shared video must pause when browser tab is hidden");
    createdVideos[0].currentTime = 0.55;
    pool.tickAll(performance.now() + 400);
    assert.equal(baseTexUpdates, 2, "Hidden tab must skip WebGL uploads");

    // Release 4 of 5 leases: entry stays alive
    for (let i = 0; i < 4; i++) leases[i].release();
    assert.equal(pool.getActiveCount(), 1);
    assert.equal(texDestroys, 0);

    // Release last lease: destroys shared texture and unloads video
    leases[4].release();
    assert.equal(pool.getActiveCount(), 0);
    assert.equal(texDestroys, 1);
    assert.equal(createdVideos[0].src, "");
  } finally {
    globalThis.document = prevDoc;
    globalThis.PIXI = prevPixi;
  }
});

test("CentralVfxTicker registers a single PIXI ticker listener, computes viewport culling, and pauses when hidden", () => {
  const prevCanvas = globalThis.canvas;
  const prevDoc = globalThis.document;

  const tickerListeners = new Set();
  globalThis.canvas = {
    ready: true,
    stage: { worldTransform: { a: 1, d: 1, tx: -100, ty: -200 } },
    app: {
      screen: { width: 1000, height: 800 },
      ticker: {
        add(fn) {
          tickerListeners.add(fn);
        },
        remove(fn) {
          tickerListeners.delete(fn);
        }
      }
    }
  };
  globalThis.document = { hidden: false };

  try {
    const bounds = computeCanvasWorldViewportBounds(100);
    assert.deepEqual(bounds, { left: 0, right: 1200, top: 100, bottom: 1100 });
    assert.equal(isPointInViewportBounds(bounds, 500, 500, 0), true);
    assert.equal(isPointInViewportBounds(bounds, 2500, 500, 50), false);

    let poolTicks = 0;
    const fakePool = { tickAll: () => (poolTicks += 1) };
    const central = new CentralVfxTicker({ sharedVideoPool: fakePool });

    let calls = 0;
    let lastDelta = 0;
    const fns = Array.from({ length: 12 }, () => (delta, vp) => {
      calls += 1;
      lastDelta = delta;
      assert.ok(vp && Number.isFinite(vp.left));
    });
    for (const fn of fns) central.add(fn);

    assert.equal(tickerListeners.size, 1, "CentralVfxTicker must attach strictly 1 PIXI ticker callback");

    // Fire frame with giant delta (e.g. tab wake): delta must be clamped to <= 3.0
    const step = Array.from(tickerListeners)[0];
    step(25);
    assert.equal(calls, 12);
    assert.equal(lastDelta, 3.0);
    assert.equal(poolTicks, 1);

    // Hidden tab skips all callbacks and pool uploads
    globalThis.document.hidden = true;
    step(1);
    assert.equal(calls, 12, "Hidden document must pause all VFX ticks");
    assert.equal(poolTicks, 1);

    // Removing all callbacks auto-detaches from PIXI ticker
    for (const fn of fns) central.remove(fn);
    assert.equal(tickerListeners.size, 0);
  } finally {
    globalThis.canvas = prevCanvas;
    globalThis.document = prevDoc;
  }
});

test("createVfxGradingFilter selects fast single-sample shader unless heavy FX is active on capable hardware", () => {
  const prevPixi = globalThis.PIXI;
  const createdFilters = [];

  class FakeFilter {
    constructor(vert, frag, uniforms) {
      this.vert = vert;
      this.frag = frag;
      this.uniforms = uniforms;
      createdFilters.push(this);
    }
  }
  globalThis.PIXI = { Filter: FakeFilter };

  try {
    // Neutral grading -> null (0 shader passes)
    assert.equal(createVfxGradingFilter({}), null);

    // Tint + saturation only -> fast single-sample shader!
    assert.equal(hasHeavyFxPass({ tint: "#a855f7", saturation: 1.3 }), false);
    const fastFilter = createVfxGradingFilter({ tint: "#a855f7", saturation: 1.3 });
    assert.ok(fastFilter);
    assert.equal(fastFilter.frag, CORIA_VFX_GRADING_FAST_FRAG);

    // Blur/glare active on high-end -> full multi-tap shader
    assert.equal(hasHeavyFxPass({ glare: 0.4, blur: 0.2 }), true);
    const heavyFilter = createVfxGradingFilter({ glare: 0.4, blur: 0.2 }, 1, { lowPower: false });
    assert.ok(heavyFilter);
    assert.equal(heavyFilter.frag, CORIA_VFX_GRADING_FRAG);

    // Blur/glare active with lowPower: true -> skips heavy multi-tap shader when no other grading is needed
    assert.equal(createVfxGradingFilter({ glare: 0.4, blur: 0.2 }, 1, { lowPower: true }), null);

    // Tint + glare with lowPower: true -> preserves tint via fast single-sample shader!
    const lowPowerTint = createVfxGradingFilter({ tint: "#38bdf8", glare: 0.5 }, 1, { lowPower: true });
    assert.ok(lowPowerTint);
    assert.equal(lowPowerTint.frag, CORIA_VFX_GRADING_FAST_FRAG);
  } finally {
    globalThis.PIXI = prevPixi;
  }
});

test("VfxAssetPrewarmer collects core melee presets and active scene token animations", () => {
  const stubs = installFoundryStubs();
  globalThis.canvas = {
    ready: true,
    tokens: {
      placeables: [{ id: "tok1", destroyed: false, actor: { id: "act1", name: "Altarion" } }]
    }
  };
  try {
    const prewarmer = new VfxAssetPrewarmer();
    const fakeVfx = {
      _cache: {
        characters: {
          altarion: {
            fireball: {
              variants: {
                default: {
                  animations: [
                    {
                      mediaType: "image",
                      mediaUrl: "/custom-animations/fireball.png",
                      glare: 0.3
                    },
                    {
                      mediaType: "video",
                      mediaUrl: "/custom-animations/ward-loop.webm"
                    }
                  ]
                }
              }
            }
          }
        }
      },
      resolveMediaUrl: (url, fallback) => fallback || url || "",
      getDefaultArcaneBladeConfigs: () => ({
        default: {
          trail: {
            animationId: "custom:arcane-blade-slash-hd",
            mediaType: "image",
            foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-blade/arcane-blade-slash-hd.png"
          }
        },
        movement: null
      }),
      getDefaultDarkBladeConfigs: () => ({ default: null, movement: null })
    };

    const collected = prewarmer.collectSceneWarmupAssets(fakeVfx);
    assert.equal(collected.needsHeavyShader, true);
    assert.ok(collected.imageUrls.includes("/custom-animations/fireball.png"));
    assert.ok(collected.imageUrls.some(u => u.includes("arcane-blade-slash-hd.png")));
    assert.ok(collected.videoUrls.includes("/custom-animations/ward-loop.webm"));
  } finally {
    stubs.restore?.();
  }
});

test("Performance architecture invariants stay wired across playback, bridge, auras, Roll Ledger, and compiled CSS", () => {
  const playbackSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts/vfx/vfx-playback-and-loops.js"), "utf8");
  assert.match(playbackSrc, /coriaPlayWorkshopVfxBatch/, "Multi-target VFX socket emissions must be batched");
  assert.match(playbackSrc, /vfxAssetPrewarmer\.warmUpScene/, "Scene VFX pre-warming must run on ready/canvasReady");
  assert.match(playbackSrc, /vfxBurstScheduler\.enqueue/, "Playback must route through VfxBurstScheduler");

  const bridgeSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts/workshop-bridge.js"), "utf8");
  assert.match(bridgeSrc, /workshopPerformanceMode/, "Client performance mode setting must be registered");
  assert.match(bridgeSrc, /await yieldToMain\(\)/, "Recursive FilePicker browse must yield to main thread");
  assert.match(bridgeSrc, /scheduleIdleSlice/, "Boot Workshop syncs must be deferred to idle slices");

  const auraSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts/aura-engine.js"), "utf8");
  assert.match(auraSrc, /_sharedAuraTickerStep/, "AuraEngine must share a single centralized ticker");
  assert.match(auraSrc, /const steps = 4;/, "Aura glow overdraw must stay capped at 4 bands");
  assert.match(auraSrc, /maxReachSq/, "Aura grid cell measurement must Euclidean pre-filter before measurePath");
  assert.match(auraSrc, /_isAuraRelevantEffect/, "ActiveEffect hooks must filter non-aura effects");

  const dmgSrc = fs.readFileSync(path.join(REPO_ROOT, "scripts/roll-ledger/damage-reactions.js"), "utf8");
  assert.match(dmgSrc, /ELEMENTAL_KEYWORD_REGEXES/, "Elemental damage regexes must be pre-compiled");
  assert.match(dmgSrc, /_capturingDamageLedgerIds/, "Damage snapshot capture must use an in-flight lock");

  const compiledCss = fs.readFileSync(path.join(REPO_ROOT, "css/altarion-aitusa.css"), "utf8");
  assert.match(
    compiledCss,
    /#coria-gm-dock-tray\s*\{[^}]*backdrop-filter:\s*none;/,
    "Collapsed GM dock tray must disable backdrop-filter over WebGL canvas"
  );
  assert.match(
    compiledCss,
    /#coria-gm-dock-wrapper\.is-open #coria-gm-dock-tray\s*\{[^}]*backdrop-filter:\s*blur\(10px\);/,
    "Open GM dock tray must restore frosted backdrop-filter"
  );
});
