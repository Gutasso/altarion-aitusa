/**
 * Coria VFX Performance & Scheduling Engine (`vfx-performance.js`)
 *
 * Eliminates lag spikes and scales smoothly to dozens of concurrent animations on low-end PCs:
 *  1. Adaptive Performance Profiles (`auto` / `high` / `balanced` / `low`) — automatically lowers
 *     burst/shader/spark budgets on <=4-core or <=4GB-RAM devices while staying crisp everywhere.
 *  2. Frame-Budgeted Burst Scheduler (`VfxBurstScheduler`) — spreads simultaneous multi-target or
 *     multi-trigger VFX spawns across animation frames (2–4 spawns/frame) with burst deduplication
 *     and graceful one-shot concurrency caps (never evicting active persistent loops).
 *  3. Ref-Counted Shared Loop Video Pool (`SharedLoopVideoPool`) — N tokens playing the same looping
 *     `.webm` animation share 1 `<video>` decoder + 1 `PIXI.BaseTexture`, uploading to WebGL ONLY
 *     when a genuinely new decoded frame arrives (24–30Hz instead of 60Hz) and pausing automatically
 *     when tabbed out (`document.hidden`) or off-screen.
 *  4. Centralized Canvas Ticker + Viewport Frustum Culling (`CentralVfxTicker`) — 1 PIXI ticker
 *     callback drives all active VFX clips & shared videos, computing camera world bounds once per
 *     frame and skipping offscreen redraws/uploads.
 *  5. Idle Startup Asset & Shader Pre-Warmer (`VfxAssetPrewarmer`) — silently pre-compiles WebGL
 *     grading shaders and pre-decodes/uploads active scene textures during browser idle slices so
 *     the very first attack roll has ZERO ~3s shader/texture stall.
 */

import {
  MODULE_ID,
  resolveCharacterKey,
  hasHeavyFxPass,
  warmUpVfxShaders,
  normalizeLegacyTrailAreaToClips
} from "./vfx-shaders-and-geometry.js";

export const PERFORMANCE_PROFILES = Object.freeze({
  low: Object.freeze({
    tier: "low",
    maxSpawnsPerFrame: 2,
    maxConcurrentOneshots: 8,
    maxConcurrentVideos: 6,
    videoUpdateFps: 24,
    allowHeavyShaderFx: false,
    sparkScale: 0.5,
    prewarmMaxImages: 16,
    prewarmMaxVideos: 4
  }),
  balanced: Object.freeze({
    tier: "balanced",
    maxSpawnsPerFrame: 3,
    maxConcurrentOneshots: 14,
    maxConcurrentVideos: 10,
    videoUpdateFps: 30,
    allowHeavyShaderFx: true,
    sparkScale: 0.75,
    prewarmMaxImages: 28,
    prewarmMaxVideos: 8
  }),
  high: Object.freeze({
    tier: "high",
    maxSpawnsPerFrame: 4,
    maxConcurrentOneshots: 22,
    maxConcurrentVideos: 14,
    videoUpdateFps: 30,
    allowHeavyShaderFx: true,
    sparkScale: 1.0,
    prewarmMaxImages: 40,
    prewarmMaxVideos: 10
  })
});

/**
 * Yield cooperatively to the browser main thread (Modern Web Guidance: break-up-long-tasks).
 */
export function yieldToMain() {
  if (typeof globalThis.scheduler?.yield === "function") {
    return globalThis.scheduler.yield();
  }
  return new Promise(resolve => setTimeout(resolve, 0));
}

export function scheduleIdleSlice(fn, timeoutMs = 1500) {
  if (typeof globalThis.requestIdleCallback === "function") {
    return globalThis.requestIdleCallback(fn, { timeout: timeoutMs });
  }
  return setTimeout(() => fn({ didTimeout: false, timeRemaining: () => 8 }), 45);
}

/**
 * Resolve effective performance profile from user setting (`auto` / `high` / `balanced` / `low`)
 * and hardware heuristics (`hardwareConcurrency`, `deviceMemory`, `prefers-reduced-motion`).
 */
export function resolvePerformanceProfile(mode = null, env = null) {
  let rawMode = mode;
  if (!rawMode) {
    try {
      if (typeof game !== "undefined" && game.settings?.settings?.has(`${MODULE_ID}.workshopPerformanceMode`)) {
        rawMode = String(game.settings.get(MODULE_ID, "workshopPerformanceMode") || "auto").trim().toLowerCase();
      }
    } catch (_e) {}
  }
  const clean = String(rawMode || "auto").trim().toLowerCase();
  if (clean === "low" || clean === "balanced" || clean === "high") {
    return PERFORMANCE_PROFILES[clean];
  }

  const nav = env || (typeof navigator !== "undefined" ? navigator : {});
  const cores = Number(nav.hardwareConcurrency || 0);
  const memGb = Number(nav.deviceMemory || 0);
  let reducedMotion = false;
  try {
    reducedMotion = Boolean(
      env?.reducedMotion ??
        (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)
    );
  } catch (_e) {}

  if (reducedMotion || (cores > 0 && cores <= 4) || (memGb > 0 && memGb <= 4)) {
    return PERFORMANCE_PROFILES.low;
  }
  if ((cores > 0 && cores <= 6) || (memGb > 0 && memGb <= 8)) {
    return PERFORMANCE_PROFILES.balanced;
  }
  return PERFORMANCE_PROFILES.high;
}

/**
 * Compute world-space visible canvas bounds once per frame for O(1) viewport culling.
 */
export function computeCanvasWorldViewportBounds(marginPx = 320) {
  try {
    if (typeof canvas === "undefined" || !canvas?.ready || !canvas?.stage || !canvas?.app?.screen) {
      return null;
    }
    const wt = canvas.stage.worldTransform;
    if (!wt || !Number.isFinite(wt.a) || Math.abs(wt.a) < 1e-5 || !Number.isFinite(wt.d) || Math.abs(wt.d) < 1e-5) {
      return null;
    }
    const screen = canvas.app.screen;
    const x0 = (0 - wt.tx) / wt.a;
    const y0 = (0 - wt.ty) / wt.d;
    const x1 = (screen.width - wt.tx) / wt.a;
    const y1 = (screen.height - wt.ty) / wt.d;
    const pad = Math.max(0, Number(marginPx || 0)) / Math.max(0.15, Math.min(Math.abs(wt.a), Math.abs(wt.d)));
    return {
      left: Math.min(x0, x1) - pad,
      right: Math.max(x0, x1) + pad,
      top: Math.min(y0, y1) - pad,
      bottom: Math.max(y0, y1) + pad
    };
  } catch (_e) {
    return null;
  }
}

export function isPointInViewportBounds(bounds, x, y, extraRadiusPx = 0) {
  if (!bounds) return true;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return true;
  const r = Math.max(0, Number(extraRadiusPx || 0));
  return (
    x + r >= bounds.left &&
    x - r <= bounds.right &&
    y + r >= bounds.top &&
    y - r <= bounds.bottom
  );
}

/**
 * Cached 24x24 radial glow dot texture so looping aura/ward particles render as GPU sprites
 * instead of rebuilding PIXI.Graphics geometry every frame.
 */
let _sharedGlowDotTex = null;
export function getSharedGlowDotTexture() {
  if (_sharedGlowDotTex && !_sharedGlowDotTex.destroyed && _sharedGlowDotTex.baseTexture?.valid !== false) {
    return _sharedGlowDotTex;
  }
  if (typeof document === "undefined" || typeof PIXI === "undefined" || !PIXI?.Texture) return null;
  try {
    const size = 24;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0.5, half, half, half);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.45, "rgba(255,255,255,0.85)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    _sharedGlowDotTex = PIXI.Texture.from(c);
    return _sharedGlowDotTex;
  } catch (_e) {
    return null;
  }
}

/**
 * Frame-Budgeted Burst Scheduler & Concurrency Controller.
 * Prevents main-thread lag spikes when many animations trigger simultaneously on the same event.
 */
export class VfxBurstScheduler {
  constructor({ getProfile = () => resolvePerformanceProfile() } = {}) {
    this._getProfile = getProfile;
    this._queue = [];
    this._rafId = null;
    this._frameSpawns = 0;
    this._frameStamp = -1;
    this._recentKeys = new Map();
    this._activeOneshots = []; // FIFO handles of active non-loop VFX
  }

  _nowMs() {
    return typeof performance !== "undefined" && typeof performance.now === "function"
      ? performance.now()
      : Date.now();
  }

  _scheduleDrain() {
    if (this._rafId !== null || this._queue.length === 0) return;
    const runNextFrame = () => {
      this._rafId = null;
      this.flushFrame();
    };
    if (typeof requestAnimationFrame === "function") {
      this._rafId = requestAnimationFrame(runNextFrame);
    } else {
      this._rafId = setTimeout(runNextFrame, 16);
    }
  }

  /**
   * Admit a VFX render job. Executes immediately while within the current frame's spawn budget,
   * and smoothly staggers overflow bursts across consecutive frames (16ms apart).
   */
  enqueue({ dedupeKey = "", dedupeWindowMs = 220, isLoop = false, run }) {
    if (typeof run !== "function") return false;
    const now = this._nowMs();

    if (dedupeKey) {
      const prevTs = this._recentKeys.get(dedupeKey);
      if (prevTs !== undefined && now - prevTs < dedupeWindowMs) {
        return false;
      }
      this._recentKeys.set(dedupeKey, now);
      if (this._recentKeys.size > 160) {
        const cutoff = now - 2000;
        for (const [k, ts] of this._recentKeys.entries()) {
          if (ts < cutoff) this._recentKeys.delete(k);
        }
      }
    }

    const profile = this._getProfile();
    const maxPerFrame = Math.max(1, Number(profile?.maxSpawnsPerFrame || 3));

    // Reset per-frame spawn counter whenever a new frame boundary (>=12ms) has elapsed
    if (this._frameStamp < 0 || now - this._frameStamp >= 12) {
      this._frameStamp = now;
      this._frameSpawns = 0;
    }

    if (this._queue.length === 0 && this._frameSpawns < maxPerFrame) {
      this._frameSpawns += 1;
      try {
        run();
      } catch (_e) {}
      return true;
    }

    // Prioritize loops slightly ahead of huge one-shot floods so buffs/wards always appear promptly
    if (isLoop) {
      const firstNonLoopIdx = this._queue.findIndex(j => !j.isLoop);
      if (firstNonLoopIdx >= 0) this._queue.splice(firstNonLoopIdx, 0, { isLoop, run });
      else this._queue.push({ isLoop, run });
    } else {
      // Cap queued one-shots so a pathological 100-token event never builds multi-second backlog
      const maxQueued = Math.max(12, Number(profile?.maxConcurrentOneshots || 14) * 2);
      if (this._queue.length >= maxQueued) {
        const dropIdx = this._queue.findIndex(j => !j.isLoop);
        if (dropIdx >= 0) this._queue.splice(dropIdx, 1);
      }
      this._queue.push({ isLoop, run });
    }

    this._scheduleDrain();
    return true;
  }

  flushFrame() {
    if (this._queue.length === 0) return 0;
    const profile = this._getProfile();
    const budget = Math.max(1, Number(profile?.maxSpawnsPerFrame || 3));
    this._frameStamp = this._nowMs();
    this._frameSpawns = 0;

    let executed = 0;
    while (this._queue.length > 0 && executed < budget) {
      const job = this._queue.shift();
      executed += 1;
      this._frameSpawns += 1;
      try {
        job.run();
      } catch (_e) {}
    }

    if (this._queue.length > 0) {
      this._scheduleDrain();
    }
    return executed;
  }

  /**
   * Track an active one-shot VFX handle and evict the oldest active one-shot if over budget.
   */
  registerActiveOneshot(handle) {
    if (!handle) return;
    const profile = this._getProfile();
    const cap = Math.max(4, Number(profile?.maxConcurrentOneshots || 14));
    this._activeOneshots.push(handle);
    while (this._activeOneshots.length > cap) {
      const oldest = this._activeOneshots.shift();
      if (oldest && oldest !== handle && typeof oldest.stop === "function") {
        try {
          oldest.stop();
        } catch (_e) {}
      }
    }
  }

  unregisterActiveOneshot(handle) {
    if (!handle || this._activeOneshots.length === 0) return;
    const idx = this._activeOneshots.indexOf(handle);
    if (idx >= 0) this._activeOneshots.splice(idx, 1);
  }

  getStats() {
    return {
      queued: this._queue.length,
      activeOneshots: this._activeOneshots.length
    };
  }

  clear() {
    if (this._rafId !== null) {
      if (typeof cancelAnimationFrame === "function") {
        try {
          cancelAnimationFrame(this._rafId);
        } catch (_e) {}
      }
      clearTimeout(this._rafId);
      this._rafId = null;
    }
    this._queue.length = 0;
    this._activeOneshots.length = 0;
    this._recentKeys.clear();
    this._frameSpawns = 0;
    this._frameStamp = -1;
  }
}

/**
 * Ref-Counted Shared Looping Video Pool.
 * Multiple loop VFX playing the same URL + playback speed share ONE `<video>` decoder
 * and ONE `PIXI.BaseTexture`, uploading GPU frames only when a new decoded frame is available.
 */
export class SharedLoopVideoPool {
  constructor({ getProfile = () => resolvePerformanceProfile() } = {}) {
    this._getProfile = getProfile;
    this._entries = new Map(); // poolKey -> entry
    this._hidden = false;
    this._visibilityBound = false;
  }

  _ensureVisibilityListener() {
    if (this._visibilityBound || typeof document === "undefined") return;
    this._visibilityBound = true;
    document.addEventListener("visibilitychange", () => {
      this._hidden = Boolean(document.hidden);
      for (const entry of this._entries.values()) {
        try {
          if (this._hidden) {
            entry.videoEl.pause();
          } else if (entry.subscribers.size > 0 && entry.videoEl.paused) {
            entry.videoEl.play().catch(() => {});
          }
        } catch (_e) {}
      }
    });
  }

  acquire(mediaUrl, speed = 1, subscriber = {}) {
    this._ensureVisibilityListener();
    const cleanUrl = String(mediaUrl || "").trim();
    const effSpeed = Math.min(3, Math.max(0.2, Number(speed || 1) || 1));
    const key = `${cleanUrl}|${effSpeed.toFixed(2)}`;

    let entry = this._entries.get(key);
    if (!entry) {
      if (typeof document === "undefined") return null;
      const videoEl = document.createElement("video");
      videoEl.crossOrigin = "anonymous";
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.preload = "auto";
      videoEl.loop = true;
      videoEl.playbackRate = effSpeed;

      entry = {
        key,
        url: cleanUrl,
        speed: effSpeed,
        videoEl,
        baseTex: null,
        texture: null,
        ready: false,
        errored: false,
        hasNewVideoFrame: false,
        lastUploadedTime: -1,
        lastUploadWallMs: 0,
        rvfcHandle: null,
        subscribers: new Set()
      };

      const scheduleRvfc = () => {
        if (entry.errored || !this._entries.has(key)) return;
        if (typeof videoEl.requestVideoFrameCallback === "function") {
          entry.rvfcHandle = videoEl.requestVideoFrameCallback(() => {
            entry.hasNewVideoFrame = true;
            scheduleRvfc();
          });
        }
      };

      const bindTexture = () => {
        if (entry.ready || entry.errored || !this._entries.has(key)) return;
        const vw = videoEl.videoWidth || 0;
        const vh = videoEl.videoHeight || 0;
        if (vw <= 0 || vh <= 0) return;
        entry.ready = true;
        entry.hasNewVideoFrame = true;
        try {
          let baseTex = null;
          if (typeof PIXI !== "undefined" && typeof PIXI.VideoResource === "function") {
            const resource = new PIXI.VideoResource(videoEl, {
              autoLoad: false,
              autoPlay: false,
              updateFPS: 0
            });
            baseTex = new PIXI.BaseTexture(resource, {
              width: vw,
              height: vh,
              scaleMode: PIXI.SCALE_MODES?.LINEAR ?? 1
            });
          } else if (typeof PIXI !== "undefined" && PIXI.BaseTexture) {
            baseTex = new PIXI.BaseTexture(videoEl, { width: vw, height: vh });
          }
          if (baseTex && typeof baseTex.setRealSize === "function") {
            baseTex.setRealSize(vw, vh, 1);
          }
          const tex =
            baseTex && typeof PIXI !== "undefined" && PIXI.Texture
              ? new PIXI.Texture(baseTex, new PIXI.Rectangle(0, 0, vw, vh))
              : null;
          if (tex && typeof tex.updateUvs === "function") tex.updateUvs();
          entry.baseTex = baseTex;
          entry.texture = tex;
          if (baseTex && videoEl.readyState >= 2) {
            baseTex.update();
            entry.lastUploadedTime = videoEl.currentTime;
            entry.lastUploadWallMs = performance.now();
          }
        } catch (_err) {
          try {
            const fallbackTex = PIXI.Texture.from(videoEl);
            entry.texture = fallbackTex;
            entry.baseTex = fallbackTex.baseTexture;
          } catch (_e2) {}
        }
        for (const sub of Array.from(entry.subscribers)) {
          try {
            sub.onReady?.(entry);
          } catch (_e) {}
        }
      };

      videoEl.addEventListener("loadeddata", bindTexture);
      videoEl.addEventListener("canplay", () => {
        bindTexture();
        if (!this._hidden && entry.subscribers.size > 0 && videoEl.paused && !videoEl.ended) {
          videoEl.play().catch(() => {});
        }
      });
      videoEl.addEventListener("playing", bindTexture);
      videoEl.addEventListener("error", () => {
        entry.errored = true;
        for (const sub of Array.from(entry.subscribers)) {
          try {
            sub.onError?.();
          } catch (_e) {}
        }
        this._destroyEntry(key);
      });

      scheduleRvfc();
      videoEl.src = cleanUrl;
      videoEl.load();
      if (!this._hidden) {
        videoEl.play().catch(() => {});
      }
      this._entries.set(key, entry);
    }

    entry.subscribers.add(subscriber);
    if (entry.ready) {
      try {
        subscriber.onReady?.(entry);
      } catch (_e) {}
    }

    let released = false;
    return {
      entry,
      release: () => {
        if (released) return;
        released = true;
        entry.subscribers.delete(subscriber);
        if (entry.subscribers.size === 0) {
          this._destroyEntry(key);
        }
      }
    };
  }

  /**
   * Called ONCE per frame by CentralVfxTicker. Uploads each shared video BaseTexture
   * strictly when a new decoded frame arrived AND at least 1 subscriber is visible in viewport.
   */
  tickAll(nowMs = performance.now()) {
    if (this._hidden || this._entries.size === 0) return;
    const profile = this._getProfile();
    const minIntervalMs = 1000 / Math.max(15, Number(profile?.videoUpdateFps || 30));

    for (const entry of this._entries.values()) {
      if (!entry.ready || !entry.baseTex || entry.videoEl.readyState < 2) continue;
      if (entry.subscribers.size === 0) continue;

      let anyVisible = false;
      for (const sub of entry.subscribers) {
        if (!sub.isCulled || !sub.isCulled()) {
          anyVisible = true;
          break;
        }
      }
      if (!anyVisible) continue;

      const elapsed = nowMs - entry.lastUploadWallMs;
      if (elapsed < minIntervalMs * 0.85) continue;

      const curT = entry.videoEl.currentTime;
      const frameChanged = entry.hasNewVideoFrame || Math.abs(curT - entry.lastUploadedTime) > 0.001;
      if (!frameChanged) continue;

      entry.hasNewVideoFrame = false;
      entry.lastUploadedTime = curT;
      entry.lastUploadWallMs = nowMs;
      try {
        entry.baseTex.update();
      } catch (_e) {}
    }
  }

  _destroyEntry(key) {
    const entry = this._entries.get(key);
    if (!entry) return;
    this._entries.delete(key);
    try {
      if (entry.rvfcHandle !== null && typeof entry.videoEl.cancelVideoFrameCallback === "function") {
        entry.videoEl.cancelVideoFrameCallback(entry.rvfcHandle);
      }
    } catch (_e) {}
    try {
      entry.videoEl.pause();
      entry.videoEl.removeAttribute("src");
      entry.videoEl.load();
    } catch (_e) {}
    if (entry.texture) {
      try {
        entry.texture.destroy(true);
      } catch (_e) {}
      entry.texture = null;
      entry.baseTex = null;
    }
  }

  clear() {
    for (const key of Array.from(this._entries.keys())) {
      this._destroyEntry(key);
    }
  }

  getActiveCount() {
    return this._entries.size;
  }
}

/**
 * Single Centralized PIXI Ticker Manager driving all active VFX clips, summons, and shared videos.
 * Computes viewport bounds ONCE per frame and pauses automatically while tab is backgrounded.
 */
export class CentralVfxTicker {
  constructor({ sharedVideoPool = null } = {}) {
    this._callbacks = new Set();
    this._sharedVideoPool = sharedVideoPool;
    this._attachedTicker = null;
    this._viewportBounds = null;
    this._tickBound = delta => this._onFrame(delta);
  }

  _attachIfNeeded() {
    const ticker = typeof canvas !== "undefined" ? canvas.app?.ticker : null;
    if (!ticker) return false;
    if (this._attachedTicker === ticker) return true;
    this._detach();
    ticker.add(this._tickBound);
    this._attachedTicker = ticker;
    return true;
  }

  _detach() {
    if (this._attachedTicker) {
      try {
        this._attachedTicker.remove(this._tickBound);
      } catch (_e) {}
      this._attachedTicker = null;
    }
  }

  add(fn) {
    if (typeof fn !== "function") return;
    this._callbacks.add(fn);
    this._attachIfNeeded();
  }

  remove(fn) {
    this._callbacks.delete(fn);
    if (this._callbacks.size === 0) {
      this._detach();
    }
  }

  getViewportBounds() {
    return this._viewportBounds;
  }

  _onFrame(rawDelta) {
    if (this._callbacks.size === 0) {
      this._detach();
      return;
    }
    // Pause all canvas VFX animation work while browser tab is hidden (0% background GPU/CPU!)
    if (typeof document !== "undefined" && document.hidden) return;

    // Clamp delta to <=3 frames (~50ms) so tab-switches never jump animations erratically
    const delta = Math.min(3.0, Math.max(0.05, Number(rawDelta) || 1));
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    this._viewportBounds = computeCanvasWorldViewportBounds(320);

    for (const fn of Array.from(this._callbacks)) {
      try {
        fn(delta, this._viewportBounds, nowMs);
      } catch (_e) {}
    }

    if (this._sharedVideoPool) {
      this._sharedVideoPool.tickAll(nowMs);
    }
  }

  clear() {
    this._callbacks.clear();
    this._viewportBounds = null;
    this._detach();
  }
}

/**
 * Idle Startup Asset & Shader Pre-Warmer.
 * Silently pre-compiles grading shaders and pre-decodes/uploads active scene VFX textures
 * during browser idle windows so the first attack/spell has ZERO cold-start freeze.
 */
export class VfxAssetPrewarmer {
  constructor() {
    this._warmedImages = new Set();
    this._warmedVideos = new Set();
    this._runningGen = 0;
  }

  /**
   * Collect unique image & video URLs belonging to tokens currently placed on the scene
   * (plus bundled core party combat presets like Ancestral Weapon / Arcane Blade / Dark Blade).
   */
  collectSceneWarmupAssets(vfxEngine) {
    const imageUrls = new Set();
    const videoUrls = new Set();
    let needsHeavyShader = false;

    const addClipMedia = clip => {
      if (!clip || typeof clip !== "object") return;
      if (hasHeavyFxPass(clip)) needsHeavyShader = true;
      const primary = vfxEngine.resolveMediaUrl?.(clip.mediaUrl, clip.foundryFallbackUrl);
      const secondary =
        clip.secondaryMediaUrl || clip.secondaryFoundryFallbackUrl
          ? vfxEngine.resolveMediaUrl?.(clip.secondaryMediaUrl, clip.secondaryFoundryFallbackUrl)
          : null;
      const isVid =
        clip.mediaType === "video" ||
        (primary && /\.(webm|mp4|ogv)(\?|$)/i.test(primary));
      if (primary) {
        if (isVid) videoUrls.add(primary);
        else if (clip.mediaType !== "procedural") imageUrls.add(primary);
      }
      if (secondary && !/\.(webm|mp4|ogv)(\?|$)/i.test(secondary)) {
        imageUrls.add(secondary);
      }
    };

    const addVariantMedia = variant => {
      if (!variant || typeof variant !== "object") return;
      const clips = Array.isArray(variant.animations)
        ? variant.animations
        : normalizeLegacyTrailAreaToClips(variant);
      for (const c of clips) addClipMedia(c);
      if (Array.isArray(variant.randomPool)) {
        for (const entry of variant.randomPool) {
          for (const c of entry?.animations || []) addClipMedia(c);
        }
      }
    };

    // Always include bundled high-frequency melee presets (Ancestral Weapon / Arcane Blade / Dark Blade)
    const defArcane = vfxEngine.getDefaultArcaneBladeConfigs?.();
    if (defArcane) {
      addVariantMedia(defArcane.default);
      addVariantMedia(defArcane.movement);
    }
    const defDark = vfxEngine.getDefaultDarkBladeConfigs?.();
    if (defDark) {
      addVariantMedia(defDark.default);
      addVariantMedia(defDark.movement);
    }

    // Collect configured Workshop animations for characters/creatures present on the active scene
    const cacheChars = vfxEngine?._cache?.characters;
    if (cacheChars && typeof canvas !== "undefined" && canvas?.tokens?.placeables) {
      const sceneCharKeys = new Set();
      for (const tok of canvas.tokens.placeables) {
        if (!tok || tok.destroyed || !tok.actor) continue;
        const ck = resolveCharacterKey(tok.actor);
        if (ck) sceneCharKeys.add(ck);
      }
      for (const ck of sceneCharKeys) {
        const bucket = cacheChars[ck];
        if (!bucket || typeof bucket !== "object") continue;
        for (const itemRec of Object.values(bucket)) {
          if (!itemRec?.variants) continue;
          for (const v of Object.values(itemRec.variants)) {
            addVariantMedia(v);
          }
        }
      }
    }

    return {
      imageUrls: Array.from(imageUrls),
      videoUrls: Array.from(videoUrls),
      needsHeavyShader
    };
  }

  async warmUpScene(vfxEngine, { delayMs = 900 } = {}) {
    if (!vfxEngine || typeof canvas === "undefined" || !canvas?.ready) return;
    const myGen = ++this._runningGen;
    const profile = resolvePerformanceProfile();

    await new Promise(resolve => setTimeout(resolve, delayMs));
    if (myGen !== this._runningGen || !canvas?.ready) return;

    const { imageUrls, videoUrls, needsHeavyShader } = this.collectSceneWarmupAssets(vfxEngine);

    // 1. Pre-compile WebGL shaders silently during an idle slice so first attack NEVER freezes ANGLE!
    await new Promise(resolve =>
      scheduleIdleSlice(() => {
        if (myGen === this._runningGen && canvas?.ready && canvas.app?.renderer) {
          warmUpVfxShaders(canvas.app.renderer, {
            includeHeavy: Boolean(needsHeavyShader && profile.allowHeavyShaderFx)
          });
        }
        resolve();
      }, 1600)
    );
    if (myGen !== this._runningGen || !canvas?.ready) return;

    // 2. Pre-decode & upload scene image textures in gentle 2-per-slice idle chunks
    const targetImages = imageUrls
      .filter(u => !this._warmedImages.has(u))
      .slice(0, profile.prewarmMaxImages);

    const renderer = canvas.app?.renderer;
    const prepare = renderer?.prepare;

    for (let i = 0; i < targetImages.length; i++) {
      if (myGen !== this._runningGen || !canvas?.ready) return;
      if (typeof document !== "undefined" && document.hidden) {
        await new Promise(r => setTimeout(r, 800));
        continue;
      }
      const url = targetImages[i];
      this._warmedImages.add(url);
      try {
        if (typeof Image !== "undefined") {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.decoding = "async";
          img.src = url;
          if (typeof img.decode === "function") {
            await img.decode().catch(() => {});
          }
        }
        if (myGen !== this._runningGen || !canvas?.ready) return;
        if (typeof PIXI !== "undefined" && typeof PIXI.Texture?.from === "function") {
          const tex = PIXI.Texture.from(url);
          if (prepare && typeof prepare.upload === "function" && tex?.baseTexture?.valid) {
            try {
              await new Promise(res => {
                let done = false;
                const finish = () => {
                  if (!done) {
                    done = true;
                    res();
                  }
                };
                setTimeout(finish, 120);
                prepare.upload(tex, finish);
              });
            } catch (_e) {}
          }
        }
      } catch (_e) {}

      if (i % 2 === 1) {
        await yieldToMain();
      }
    }

    // 3. Gently warm HTTP cache for active scene `.webm` clips (low-priority fetch, zero idle decoder slots)
    const targetVideos = videoUrls
      .filter(u => !this._warmedVideos.has(u))
      .slice(0, profile.prewarmMaxVideos);
    for (const vUrl of targetVideos) {
      if (myGen !== this._runningGen || !canvas?.ready) return;
      this._warmedVideos.add(vUrl);
      try {
        if (typeof fetch === "function") {
          await fetch(vUrl, {
            method: "GET",
            mode: "cors",
            cache: "force-cache",
            priority: "low"
          })
            .then(r => (r.ok ? r.arrayBuffer().catch(() => {}) : null))
            .catch(() => {});
        }
      } catch (_e) {}
      await yieldToMain();
    }
  }

  cancel() {
    this._runningGen += 1;
  }
}

export const sharedLoopVideoPool = new SharedLoopVideoPool();
export const centralVfxTicker = new CentralVfxTicker({ sharedVideoPool: sharedLoopVideoPool });
export const vfxBurstScheduler = new VfxBurstScheduler();
export const vfxAssetPrewarmer = new VfxAssetPrewarmer();
