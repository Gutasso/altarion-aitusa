/**
 * CoriaWorkshopVfx — Foundry VTT v13 Native PixiJS VFX Playback Engine for `altarion-aitusa`
 *
 * Inspired by `autoanimations-main/src/system-support/aa-dnd5e.js` and `dnd5e-animations-master`,
 * built natively on Foundry V13's PixiJS canvas + existing `module.altarion-aitusa` socket channel
 * (zero dependency on Sequencer or JB2A, while natively supporting real `.webm`/`.webp`/`.png` media!).
 *
 * Features:
 * - Reads per-item, per-variant Trail & Area animations saved in the Coria Campaign Skill Workshop
 *   (`GET /api/animations/export/:worldId`, with graceful offline fallback).
 * - Resolves runtime item variants automatically (e.g., Spirit Guardians Radiant/Necrotic,
 *   Spirit Shroud Radiant/Necrotic/Cold, Absorb Elements element type, Arcane Step Echoes).
 * - Plays `trail` (caster -> target/template) and `area` (target/template, with optional persistent `loop`
 *   auto-cleaned when the corresponding ActiveEffect or Concentration ends!).
 * - Broadcasts VFX to all connected clients via `module.altarion-aitusa` socket without interfering with
 *   `CoriaAuraEngine`, `CoriaRollLedger`, or any existing automation hooks.
 */

import { isIgnoredBackupActor } from "./sync-guard.js";
import { ArcaneWardVfxController } from "./vfx/arcane-ward-vfx.js";
import {
  MODULE_ID,
  DEFAULT_WORKSHOP_URL,
  normalizeKey,
  resolveCharacterKey,
  hexToPixiInt,
  brightenHexInt,
  darkenHexInt,
  getDefaultStyleColor,
  createVfxGradingFilter,
  variantHasConfiguredVfx,
  normalizeLegacyTrailAreaToClips,
  resolveClipPositioningConfig,
  computeDualAnchorGeometry,
  isMeleeLungeVideoClip,
  computeMeleeLungeSpriteTransform
} from "./vfx/vfx-shaders-and-geometry.js";
import {
  isOsirisShadowStrikeAttack,
  buildDefaultOsirisShadowStrikeVfxConfig,
  registerOsirisShadowStrikeSetting
} from "./vfx/shadow-strike-vfx.js";
import { VfxPlaybackAndLoopsMixin } from "./vfx/vfx-playback-and-loops.js";
import {
  resolvePerformanceProfile,
  isPointInViewportBounds,
  getSharedGlowDotTexture,
  sharedLoopVideoPool,
  centralVfxTicker,
  vfxBurstScheduler,
  vfxAssetPrewarmer
} from "./vfx/vfx-performance.js";

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const WARD_LOOP_DUR = 3.2;
const WARD_OMEGA_MAIN = (Math.PI / 4) / WARD_LOOP_DUR;
const WARD_OMEGA_E1 = -(Math.PI / 2) / WARD_LOOP_DUR;
const WARD_OMEGA_E2 = (Math.PI / 4) / WARD_LOOP_DUR;

function isPureEnergyWardAsset(url = "", id = "") {
  return /(?:^|[\/_-])(dalaran|energia-pura|pure-energy)(?:$|[\/_.-])/i.test(`${url || ""} ${id || ""}`);
}

function applyStaticMixins(targetClass, mixins) {
  for (const mixin of mixins) {
    const descriptors = Object.getOwnPropertyDescriptors(mixin);
    for (const [key, desc] of Object.entries(descriptors)) {
      if (key === "length" || key === "name" || key === "prototype") continue;
      if (Object.prototype.hasOwnProperty.call(targetClass, key)) {
        throw new Error(`[${targetClass.name}] Duplicate static mixin member detected: ${key}`);
      }
      Object.defineProperty(targetClass, key, desc);
    }
  }
}

export class CoriaWorkshopVfx {
  static _initialized = false;
  static _cache = null; // { worldId, characters: { [charKey]: { [itemKey]: config } } }
  static _vfxLayer = null;
  static _belowVfxHolders = new Set();
  static _summonLayer = null;
  static _summonRigs = new Map(); // tokenId -> { token, summonType, signature, container, triggerAttack, updateConfig, stop }
  static _activeLoops = new Map(); // key -> Array<handle>
  static _activeLoopPayloads = new Map(); // key -> sanitized loop-only payload for Undo/restore
  static _pendingVfxTimers = new Set();
  static _recentTriggers = new Map(); // dedupe key -> timestamp
  static _recentActivityByActor = new Map(); // actorId -> { item, activity, ts }

  static init() {
    if (this._initialized) return;
    this._initialized = true;
    globalThis.CoriaWorkshopVfx = this;
    registerOsirisShadowStrikeSetting();

    this._registerHooks();
    console.log("[Altarion & Aitusa] CoriaWorkshopVfx engine initialized.");
  }

  static isVfxEnabled() {
    try {
      if (game.settings.settings?.has(`${MODULE_ID}.workshopEnableVfx`)) {
        return Boolean(game.settings.get(MODULE_ID, "workshopEnableVfx"));
      }
    } catch (_e) {}
    return true;
  }

  static getWorkshopBaseUrl() {
    if (typeof globalThis.CoriaWorkshopBridge?.getEffectiveBaseUrl === "function") {
      return globalThis.CoriaWorkshopBridge.getEffectiveBaseUrl();
    }
    try {
      const val = String(game.settings.get(MODULE_ID, "workshopUrl") || "").trim();
      return (val || DEFAULT_WORKSHOP_URL).replace(/\/+$/, "");
    } catch (_e) {
      return DEFAULT_WORKSHOP_URL;
    }
  }

  static _stampLocalAssetUrl(assetPath) {
    const s = String(assetPath || "").trim();
    if (!s || !s.startsWith(`modules/${MODULE_ID}/assets/vfx/`)) return s;
    const base = s.split("?")[0];
    const modVer = String(game.modules?.get?.(MODULE_ID)?.version || "1").trim();
    return `${base}?v=${encodeURIComponent(modVer)}`;
  }

  static resolveMediaUrl(rawUrl, fallbackUrl = null) {
    // Prefer bundled local Foundry module asset whenever available for instant 0ms zero-CORS playback!
    const fb = String(fallbackUrl || "").trim();
    if (fb && fb.startsWith("modules/")) return this._stampLocalAssetUrl(fb);
    const s = String(rawUrl || "").trim();
    if (!s) return fb ? this._stampLocalAssetUrl(fb) : null;
    if (/^https?:\/\//i.test(s)) return s;
    if (s.startsWith("/foundry-assets/altarion-aitusa/")) {
      return `modules/altarion-aitusa/${s.slice("/foundry-assets/altarion-aitusa/".length)}`;
    }
    if (s.startsWith("/foundry-assets/dnd5e-animations/")) {
      return `modules/dnd5e-animations-master/${s.slice("/foundry-assets/dnd5e-animations/".length)}`;
    }
    if (s.startsWith("/foundry-assets/jb2a/")) {
      const subPath = s.slice("/foundry-assets/jb2a/".length);
      if (game.modules?.has("JB2A_DnD5e")) return `modules/JB2A_DnD5e/${subPath}`;
      if (game.modules?.has("jb2a_patreon")) return `modules/jb2a_patreon/${subPath}`;
      // Stream directly from Workshop server when a player doesn't have JB2A installed locally!
      return `${this.getWorkshopBaseUrl()}${s}`;
    }
    if (s.startsWith("/")) {
      return `${this.getWorkshopBaseUrl()}${s}`;
    }
    return this._stampLocalAssetUrl(s);
  }

  static _getEffectiveWorkshopWorldId() {
    const rawId = String(game.world?.id || "").trim().toLowerCase();
    if (!rawId || rawId === "gutaum-hub" || rawId === "campanha-sla-um-nome-ai") {
      return "campanha-sla-um-nome-ai";
    }
    return game.world.id;
  }

  static _getVfxStorageKey(worldId) {
    return `coria-workshop-vfx-cache-v1:${worldId || "campanha-sla-um-nome-ai"}`;
  }

  static _hydrateCacheFromLocalStorage() {
    try {
      const worldId = this._getEffectiveWorkshopWorldId();
      const raw = localStorage.getItem(this._getVfxStorageKey(worldId));
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (parsed?.characters && !this._cache) {
        this._cache = parsed;
        return true;
      }
    } catch (_e) {}
    return false;
  }

  static async refreshCache({ notify = false } = {}) {
    const worldId = this._getEffectiveWorkshopWorldId();
    if (typeof globalThis.CoriaWorkshopBridge?.resolveReachableBaseUrl === "function") {
      await globalThis.CoriaWorkshopBridge.resolveReachableBaseUrl({ force: false }).catch(() => {});
    }
    const baseUrl = this.getWorkshopBaseUrl();
    const syncToken = (() => {
      try {
        return String(game.settings.get(MODULE_ID, "workshopSyncToken") || "").trim();
      } catch (_e) {
        return "";
      }
    })();

    try {
      const headers = { Accept: "application/json" };
      if (syncToken) headers["X-Workshop-Sync-Token"] = syncToken;
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
      try {
        const res = await fetch(
          `${baseUrl}/api/animations/export/${encodeURIComponent(worldId)}?t=${Date.now()}`,
          {
            method: "GET",
            headers,
            cache: "no-store",
            ...(controller ? { signal: controller.signal } : {})
          }
        );
        if (res.ok) {
          const data = await res.json();
          if (data?.characters) {
            const sameExport =
              Boolean(this._cache?.exportedAt && data.exportedAt && this._cache.exportedAt === data.exportedAt);
            const prevJson = !sameExport && this._cache ? JSON.stringify(this._cache) : "";
            const nextJson = sameExport ? prevJson : JSON.stringify(data);
            this._cache = data;
            if (!sameExport) {
              try {
                localStorage.setItem(this._getVfxStorageKey(worldId), nextJson);
              } catch (_lsErr) {}
            }
            if (!sameExport && prevJson !== nextJson) {
              try {
                globalThis.CoriaAuraEngine?.syncAllSceneAuras?.();
                this.syncAllSummonTokens();
                ArcaneWardVfxController.handleCacheRefreshed?.(this);
              } catch (_e) {}
            }
            vfxAssetPrewarmer.warmUpScene(this, { delayMs: 500 });
            if (notify) {
              ui.notifications?.info?.(
                `[Coria Workshop VFX] Animações, Auras e Tokens atualizados para o world "${worldId}"!`
              );
            }
            return data;
          }
        }
      } finally {
        if (timer) clearTimeout(timer);
      }
    } catch (_err) {
      // Graceful fallback: try local bundled JSON snapshot if Workshop server is offline
      try {
        const res = await fetch(`modules/${MODULE_ID}/data/workshop-animations.json`, { cache: "no-store" });
        if (res.ok) {
          const fallbackData = await res.json();
          if (fallbackData?.characters) {
            const prevJson = this._cache ? JSON.stringify(this._cache) : "";
            const nextJson = JSON.stringify(fallbackData);
            this._cache = fallbackData;
            if (prevJson !== nextJson) {
              try {
                ArcaneWardVfxController.handleCacheRefreshed?.(this);
              } catch (_e3) {}
            }
          }
        }
      } catch (_e2) {
        // silent offline fallback
      }
    }

    if (notify) {
      ui.notifications?.warn?.(
        `[Coria Workshop VFX] Servidor da Workshop indisponível em ${baseUrl} (modo offline mantido).`
      );
    }
    return this._cache;
  }

  /**
   * Returns true if the live Workshop cache has an explicit saved VFX configuration for this actor + item.
   */
  static hasExplicitWorkshopOverride(actor, item, variantHint = "") {
    if (!this._cache?.characters || !actor || !item) return false;
    const charKey = resolveCharacterKey(actor);
    if (!charKey) return false;

    const charBucket = this._cache.characters[charKey];
    if (!charBucket || typeof charBucket !== "object") return false;

    const itemName = String(item.name || "").trim();
    const normName = normalizeKey(itemName);
    const idBoundKey = item.id ? normalizeKey(`${itemName}-${item.id}`) : "";

    const itemRecord =
      (idBoundKey && charBucket[idBoundKey]) ||
      charBucket[normName] ||
      Object.values(charBucket).find(
        rec =>
          (item.id && rec?.foundryId === item.id) ||
          rec?.normalizedNameKey === normName ||
          normalizeKey(rec?.itemName) === normName
      ) ||
      null;

    if (!itemRecord?.variants) return false;

    const vHint = normalizeKey(variantHint || this.detectRuntimeVariant(actor, item));
    const chosenVariant =
      (vHint && itemRecord.variants[vHint]) ||
      itemRecord.variants.default ||
      Object.values(itemRecord.variants).find(v => variantHasConfiguredVfx(v)) ||
      null;

    return Boolean(chosenVariant && variantHasConfiguredVfx(chosenVariant));
  }

  /**
   * Lookup configured `{ trail, area, variantKey }` for a specific character's item instance & optional runtime variant.
   */
  static resolveItemVfxConfig(actor, item, variantHint = "") {
    if (!actor || !item) return null;
    const charKey = resolveCharacterKey(actor);
    const charBucket = charKey && this._cache?.characters ? this._cache.characters[charKey] : null;

    if (charBucket && typeof charBucket === "object") {
      const itemName = String(item.name || "").trim();
      const normName = normalizeKey(itemName);
      const idBoundKey = item.id ? normalizeKey(`${itemName}-${item.id}`) : "";

      const itemRecord =
        (idBoundKey && charBucket[idBoundKey]) ||
        charBucket[normName] ||
        Object.values(charBucket).find(
          rec =>
            (item.id && rec?.foundryId === item.id) ||
            rec?.normalizedNameKey === normName ||
            normalizeKey(rec?.itemName) === normName
        ) ||
        null;

      if (itemRecord?.variants) {
        const vHint = normalizeKey(variantHint || this.detectRuntimeVariant(actor, item));
        const chosenVariant =
          (vHint && itemRecord.variants[vHint]) ||
          itemRecord.variants.default ||
          Object.values(itemRecord.variants).find(v => variantHasConfiguredVfx(v)) ||
          null;

        if (chosenVariant && variantHasConfiguredVfx(chosenVariant)) {
          return {
            charKey,
            itemKey: itemRecord.itemKey || normName,
            itemName,
            variantKey: chosenVariant.variantKey || vHint || "default",
            animations: Array.isArray(chosenVariant.animations)
              ? chosenVariant.animations
              : normalizeLegacyTrailAreaToClips(chosenVariant),
            randomEnabled: Boolean(chosenVariant.randomEnabled),
            randomPool: Array.isArray(chosenVariant.randomPool) ? chosenVariant.randomPool : [],
            trail: chosenVariant.trail || null,
            area: chosenVariant.area || null,
            aura: chosenVariant.aura || null,
            token: chosenVariant.token || null
          };
        }
      }
    }

    // Zero-config built-in fallback for Osiris (Kyrion's Shadow Hound) — Shadow Strike
    if (isOsirisShadowStrikeAttack(actor, item)) {
      return buildDefaultOsirisShadowStrikeVfxConfig(actor, item);
    }

    return null;
  }

  /**
   * Resolve saved Workshop `token` customization (scale, opacity, speed, tint, attackSyncDelayMs)
   * for `spiritual-weapon` (Flinn) or `tentacle-of-the-deeps` (Parva).
   */
  static resolveSummonTokenConfig(casterActor, summonType) {
    const itemName = summonType === "spiritual-weapon" ? "Spiritual Weapon" : "Tentacle of the Deeps";
    const resolved = casterActor ? this.resolveItemVfxConfig(casterActor, { name: itemName }, "default") : null;
    const defSync = summonType === "spiritual-weapon" ? 260 : 420;
    const tok = resolved?.token || null;
    return {
      enabled: true,
      summonType,
      scale: Number(tok?.scale ?? 1.15) || 1.15,
      opacity: Number(tok?.opacity ?? 0.96) || 0.96,
      speed: Number(tok?.speed ?? 1.0) || 1.0,
      tint: String(tok?.tint || "").trim(),
      attackSyncDelayMs: Math.max(0, Math.round(Number(tok?.attackSyncDelayMs ?? defSync) || 0))
    };
  }

  /**
   * Look up a saved Workshop Aura configuration override (`aura-engine.js`) for a given Actor + auraId/itemName + variant.
   */
  static resolveAuraOverride(actor, auraIdOrName, variantHint = "") {
    if (!this._cache?.characters || !actor || !auraIdOrName) return null;
    const charKey = resolveCharacterKey(actor);
    if (!charKey) return null;

    const charBucket = this._cache.characters[charKey];
    if (!charBucket || typeof charBucket !== "object") return null;

    const normTarget = normalizeKey(auraIdOrName);
    const itemRecord =
      charBucket[normTarget] ||
      Object.values(charBucket).find(
        rec => rec?.normalizedNameKey === normTarget || normalizeKey(rec?.itemName) === normTarget
      ) ||
      null;

    if (!itemRecord?.variants) return null;

    const vHint = normalizeKey(variantHint);
    const chosen =
      (vHint && itemRecord.variants[vHint]?.aura?.enabled ? itemRecord.variants[vHint] : null) ||
      (itemRecord.variants.default?.aura?.enabled ? itemRecord.variants.default : null) ||
      Object.values(itemRecord.variants).find(v => v?.aura?.enabled) ||
      null;

    return chosen?.aura?.enabled ? chosen.aura : null;
  }

  static detectRuntimeVariant(actor, item) {
    const lowName = String(item?.name || "").trim().toLowerCase().replace(/’/g, "'");
    if (lowName === "spirit guardians") {
      const sgEff = actor?.effects?.find(e => !e.disabled && (e.statuses?.has?.("spirit-guardians") || e.flags?.[MODULE_ID]?.isSpiritGuardiansEffect));
      const dmgType = sgEff?.flags?.[MODULE_ID]?.damageType || sgEff?.flags?.[MODULE_ID]?.spiritGuardiansDamageType;
      if (dmgType) return String(dmgType).toLowerCase();
    }
    if (lowName === "spirit shroud") {
      const ssEff = actor?.effects?.find(e => !e.disabled && (e.statuses?.has?.("spirit-shroud") || e.flags?.[MODULE_ID]?.isSpiritShroudEffect));
      const dmgType = ssEff?.flags?.[MODULE_ID]?.damageType || ssEff?.flags?.[MODULE_ID]?.spiritShroudDamageType;
      if (dmgType) return String(dmgType).toLowerCase();
    }
    if (lowName === "absorb elements") {
      const aeEff = actor?.effects?.find(e => !e.disabled && (e.statuses?.has?.("absorb-elements") || e.flags?.[MODULE_ID]?.isAbsorbElementsEffect));
      if (aeEff?.flags?.[MODULE_ID]?.elementType) return String(aeEff.flags[MODULE_ID].elementType).toLowerCase();
    }
    return "default";
  }

  static _ensureVfxLayer() {
    if (!canvas?.ready || !canvas?.stage) return null;
    // Always mount on `canvas.interface` (world-space layer ABOVE ALL tokens, tiles, lighting, and weather in Foundry V13!)
    const host =
      (canvas.interface && typeof canvas.interface.addChild === "function" && canvas.interface) ||
      (canvas.effects && typeof canvas.effects.addChild === "function" && canvas.effects) ||
      canvas.primary ||
      canvas.stage;

    if (this._vfxLayer && !this._vfxLayer.destroyed && this._vfxLayer.parent === host) {
      try {
        if (host.children?.length > 1) {
          host.setChildIndex(this._vfxLayer, host.children.length - 1);
        }
      } catch (_e) {}
      return this._vfxLayer;
    }

    if (this._vfxLayer && !this._vfxLayer.destroyed && this._vfxLayer.parent) {
      try {
        this._vfxLayer.parent.removeChild(this._vfxLayer);
      } catch (_e) {}
    }

    const layer = new PIXI.Container();
    layer.name = "CoriaWorkshopVfxLayer";
    layer.eventMode = "none";
    layer.zIndex = 9999;
    layer.sortLayer = 9999;
    layer.elevation = 99999;
    if ("sortableChildren" in host) {
      try {
        host.sortableChildren = true;
      } catch (_e) {}
    }
    host.addChild(layer);
    this._vfxLayer = layer;
    return layer;
  }

  static _mountVfxHolder(holder, { belowTokens = false, anchorToken = null } = {}) {
    holder.eventMode = "none";
    holder.interactiveChildren = false;

    if (belowTokens && canvas?.primary && typeof canvas.primary.addChild === "function") {
      try {
        const tokensSortLayer =
          foundry?.canvas?.groups?.PrimaryCanvasGroup?.SORT_LAYERS?.TOKENS ??
          globalThis.PrimaryCanvasGroup?.SORT_LAYERS?.TOKENS ??
          700;
        holder.elevation = Number(anchorToken?.document?.elevation ?? 0) || 0;
        holder.sortLayer = tokensSortLayer - 50; // 650: strictly ABOVE scene/tiles/drawings, strictly BELOW tokens (700)!
        holder.sort = 0;
        holder.zIndex = 0;
        canvas.primary.addChild(holder);
        if ("sortDirty" in canvas.primary) canvas.primary.sortDirty = true;
        this._belowVfxHolders.add(holder);
        return canvas.primary;
      } catch (err) {
        console.warn("[CoriaWorkshopVfx] Failed mounting below-tokens VFX on canvas.primary, falling back:", err);
      }
    }

    const parentLayer = this._ensureVfxLayer();
    if (!parentLayer) return null;
    parentLayer.addChild(holder);
    return parentLayer;
  }

  static _findLiveTokenForActorId(actorId) {
    if (!actorId || !canvas?.tokens?.placeables) return null;
    return (
      canvas.tokens.placeables.find(t => t && !t.destroyed && t.actor?.id === actorId) ||
      null
    );
  }

  static _getActorTokenCenter(actor) {
    if (!actor || !canvas?.tokens?.placeables) return null;
    const directTok = actor.token?.object;
    if (directTok && !directTok.destroyed && directTok.center) {
      return { x: directTok.center.x, y: directTok.center.y, token: directTok };
    }
    const tok =
      canvas.tokens.controlled?.find(t => t && !t.destroyed && (t.actor?.id === actor.id || t.document?.actorId === actor.id)) ||
      canvas.tokens.placeables.find(t => t && !t.destroyed && (t.actor?.id === actor.id || t.document?.actorId === actor.id)) ||
      null;
    return tok ? { x: tok.center.x, y: tok.center.y, token: tok } : null;
  }

  static _resolveTargetCenters(casterCenter) {
    const targets = Array.from(game.user?.targets || [])
      .filter(t => t?.center)
      .map(t => ({ x: t.center.x, y: t.center.y, token: t }));
    if (targets.length > 0) return targets;
    return casterCenter ? [casterCenter] : [];
  }

  static _computeTokenScaleFactor(token, wPx = 0, hPx = 0) {
    const gridSz = Math.max(20, Number(canvas?.scene?.grid?.size || 100));
    const actorSizeKey = String(token?.actor?.system?.traits?.size || "").toLowerCase();
    const docW = Number(token?.document?.width || 0);
    const docH = Number(token?.document?.height || 0);
    const gridCells = Math.max(docW, docH, wPx > 0 ? wPx / gridSz : 0, hPx > 0 ? hPx / gridSz : 0);
    if (gridCells > 1.05) return gridCells; // Large=2, Huge=3, Gargantuan=4 (or custom footprint)
    if (actorSizeKey === "tiny" || (gridCells > 0 && gridCells <= 0.6)) return 0.5;
    if (actorSizeKey === "sm") return 0.71;
    if (actorSizeKey === "lg") return 2.0;
    if (actorSizeKey === "huge") return 3.0;
    if (actorSizeKey === "grg") return 4.0;
    return Math.max(0.25, gridCells || 1);
  }

  static _getTokenSizePx(token, fallbackPt = null) {
    const gridSz = Math.max(20, Number(canvas?.scene?.grid?.size || 100));
    if (token && !token.destroyed && Number(token.w) > 0 && Number(token.h) > 0) {
      const w = Number(token.w);
      const h = Number(token.h);
      return { w, h, scaleFactor: this._computeTokenScaleFactor(token, w, h) };
    }
    if (fallbackPt && Number.isFinite(fallbackPt.x) && Number.isFinite(fallbackPt.y) && canvas?.tokens?.placeables) {
      const matched = canvas.tokens.placeables.find(
        t => t && !t.destroyed && t.center && Math.hypot(t.center.x - fallbackPt.x, t.center.y - fallbackPt.y) < gridSz * 0.45
      );
      if (matched && Number(matched.w) > 0 && Number(matched.h) > 0) {
        const w = Number(matched.w);
        const h = Number(matched.h);
        return { w, h, scaleFactor: this._computeTokenScaleFactor(matched, w, h) };
      }
    }
    return { w: gridSz, h: gridSz, scaleFactor: 1 };
  }

  static _getTokenRotationDeg(token) {
    return Number(token?.document?.rotation ?? 0) || 0;
  }

  /**
   * Render a single VFX clip locally on Foundry's PixiJS canvas (1:1 parity with Workshop `vfx-engine.js`).
   */
  static renderLocalChannel({
    channel = "area",
    config,
    from,
    to,
    fromSize = null,
    toSize = null,
    fromRotationDeg = 0,
    loopGroupKey = null,
    actorId = "",
    targetTokenId = "",
    targetActorId = "",
    itemSlug = "",
    fadeInMs = 0,
    initialRotationRad = null,
    initialEcho1RotRad = null,
    initialEcho2RotRad = null,
    nearEndLeadMs = 0,
    onNearEnd = null,
    onReady = null,
    onComplete = null
  }) {
    if (!this.isVfxEnabled() || !canvas?.ready || !config) return null;
    const ticker = canvas.app?.ticker;
    if (!ticker) return null;

    const gridSz = Math.max(20, Number(canvas.scene?.grid?.size || 100));
    const scaleGridFactor = gridSz / 70;
    const posCfg = resolveClipPositioningConfig(config, channel);
    const casterSz = {
      w: Math.max(10, Number(fromSize?.w || gridSz)),
      h: Math.max(10, Number(fromSize?.h || gridSz))
    };
    const targetSz = {
      w: Math.max(10, Number(toSize?.w || gridSz)),
      h: Math.max(10, Number(toSize?.h || gridSz))
    };
    const dynamicTokenScale = config.scaleByTokenSize
      ? Math.max(
          0.25,
          Number(
            posCfg.startAnchor === "caster"
              ? fromSize?.scaleFactor ?? Math.max(casterSz.w, casterSz.h) / gridSz
              : toSize?.scaleFactor ?? Math.max(targetSz.w, targetSz.h) / gridSz
          ) || 1
        )
      : 1;
    const userScale = (Number(config.scale ?? 1) || 1) * dynamicTokenScale;
    const effScale = userScale * scaleGridFactor;
    const effSpeed = Math.min(3, Math.max(0.2, Number(config.speed ?? 1) || 1));
    const effOpacity = Math.min(1, Math.max(0.05, Number(config.opacity ?? 0.92)));
    const effRot = Number(config.rotation ?? 0) || 0;
    const isLoop = Boolean(config.loop);
    const belowTokens = Boolean(config.belowTokens);
    const style = config.proceduralStyle || (channel === "trail" ? "bolt" : "nova");
    const mode = String(config.animationMode || "").trim();
    const mediaUrl = this.resolveMediaUrl(config.mediaUrl, config.foundryFallbackUrl);

    const casterPt = { x: Number(from?.x ?? 0), y: Number(from?.y ?? 0) };
    const targetPt = { x: Number(to?.x ?? 0), y: Number(to?.y ?? 0) };
    let liveRotDeg = Number(fromRotationDeg || 0) || 0;

    const initialGeom = computeDualAnchorGeometry({
      cfg: posCfg,
      casterPt,
      targetPt,
      casterSize: casterSz,
      targetSize: targetSz,
      casterRotationDeg: liveRotDeg,
      offsetScaleFactor: scaleGridFactor
    });

    const isStationary = initialGeom.isStationary;
    const isTranslate = initialGeom.isTranslate;
    const isStretch = initialGeom.isStretch;
    let dx = initialGeom.dx;
    let dy = initialGeom.dy;
    let dist = initialGeom.dist;
    let baseAngle = initialGeom.baseAngle;
    const followTargetLive = Boolean(config.followTarget && (targetTokenId || targetActorId));
    const followCasterLive = Boolean(
      actorId &&
        ((isLoop && isStationary && posCfg.startAnchor === "caster") ||
          (followTargetLive && (posCfg.startAnchor === "caster" || posCfg.endAnchor === "caster")))
    );
    const trackAnyLive = followCasterLive || followTargetLive;

    const resolveLiveTargetToken = () => {
      if (targetTokenId) {
        const byId = canvas.tokens?.get?.(targetTokenId);
        if (byId && !byId.destroyed) return byId;
      }
      if (targetActorId) {
        return this._findLiveTokenForActorId(targetActorId);
      }
      return null;
    };

    const initialCasterToken = actorId ? this._findLiveTokenForActorId(actorId) : null;
    const initialTargetToken = followTargetLive ? resolveLiveTargetToken() : null;
    let cachedCasterToken = initialCasterToken;
    let cachedTargetToken = initialTargetToken;
    const primaryMountToken =
      (posCfg.startAnchor === "target" ? initialTargetToken : initialCasterToken) ||
      initialCasterToken ||
      initialTargetToken;
    let trackedElevation = Number(primaryMountToken?.document?.elevation ?? 0) || 0;
    let targetTokenSeen = Boolean(initialTargetToken);
    let targetTokenMissingFrames = 0;

    const getGeom = () => {
      if (trackAnyLive) {
        let visToken = null;
        if (followCasterLive) {
          if (!cachedCasterToken || cachedCasterToken.destroyed) {
            cachedCasterToken = this._findLiveTokenForActorId(actorId);
          }
          const liveTok = cachedCasterToken;
          if (liveTok && !liveTok.destroyed) {
            casterPt.x = Number(liveTok.x || 0) + Number(liveTok.w || gridSz) / 2;
            casterPt.y = Number(liveTok.y || 0) + Number(liveTok.h || gridSz) / 2;
            casterSz.w = Math.max(10, Number(liveTok.w || gridSz));
            casterSz.h = Math.max(10, Number(liveTok.h || gridSz));
            liveRotDeg = this._getTokenRotationDeg(liveTok);
            if (posCfg.startAnchor === "caster" || !followTargetLive) visToken = liveTok;
          }
        }
        if (followTargetLive) {
          if (!cachedTargetToken || cachedTargetToken.destroyed) {
            cachedTargetToken = resolveLiveTargetToken();
          }
          const liveTarget = cachedTargetToken;
          if (liveTarget && !liveTarget.destroyed) {
            targetTokenSeen = true;
            targetTokenMissingFrames = 0;
            targetPt.x = Number(liveTarget.x || 0) + Number(liveTarget.w || gridSz) / 2;
            targetPt.y = Number(liveTarget.y || 0) + Number(liveTarget.h || gridSz) / 2;
            targetSz.w = Math.max(10, Number(liveTarget.w || gridSz));
            targetSz.h = Math.max(10, Number(liveTarget.h || gridSz));
            if (posCfg.startAnchor === "target" || !visToken) visToken = liveTarget;
          } else if (isLoop && targetTokenSeen) {
            targetTokenMissingFrames++;
          }
        }
        if (visToken) {
          holder.visible = !visToken.document?.hidden && Boolean(visToken.visible);
          if (belowTokens && holder.parent === canvas.primary) {
            const nextElev = Number(visToken.document?.elevation ?? 0) || 0;
            if (nextElev !== trackedElevation) {
              trackedElevation = nextElev;
              holder.elevation = nextElev;
              if ("sortDirty" in canvas.primary) canvas.primary.sortDirty = true;
            }
          }
        }
        return computeDualAnchorGeometry({
          cfg: posCfg,
          casterPt,
          targetPt,
          casterSize: casterSz,
          targetSize: targetSz,
          casterRotationDeg: liveRotDeg,
          offsetScaleFactor: scaleGridFactor
        });
      }
      return initialGeom;
    };

    const perfProfile = resolvePerformanceProfile();
    const videoMinIntervalMs = 1000 / Math.max(15, Number(perfProfile.videoUpdateFps || 30));
    const cullRadiusPx = Math.max(240, 220 * effScale + dist);

    const holder = new PIXI.Container();
    const gradingFilter = createVfxGradingFilter(config, scaleGridFactor, {
      lowPower: !perfProfile.allowHeavyShaderFx
    });
    if (gradingFilter) {
      holder.filters = [gradingFilter];
    }
    const mountedParent = this._mountVfxHolder(holder, { belowTokens, anchorToken: primaryMountToken });
    if (!mountedParent) return null;

    const safeFadeInMs = Math.max(0, Number(fadeInMs || 0) || 0);
    const safeNearEndLeadMs = Math.max(0, Number(nearEndLeadMs || 0) || 0);
    const initRotVal =
      initialRotationRad !== null && initialRotationRad !== undefined && Number.isFinite(Number(initialRotationRad))
        ? Number(initialRotationRad)
        : 0;
    const initE1Val =
      initialEcho1RotRad !== null && initialEcho1RotRad !== undefined && Number.isFinite(Number(initialEcho1RotRad))
        ? Number(initialEcho1RotRad)
        : 0;
    const initE2Val =
      initialEcho2RotRad !== null && initialEcho2RotRad !== undefined && Number.isFinite(Number(initialEcho2RotRad))
        ? Number(initialEcho2RotRad)
        : 0;

    let destroyed = false;
    let videoEl = null;
    let videoBaseTex = null;
    let videoTex = null;
    let videoReady = false;
    let sharedVideoLease = null;
    let sharedVideoActive = false;
    let videoHasNewFrame = false;
    let lastUploadedVideoTime = -1;
    let lastVideoUploadMs = 0;
    let videoRvfcHandle = null;
    let isViewportCulled = false;
    let sprite = null;
    let graphics = null;
    let choreo = null;
    let elapsedSec = 0;
    let realElapsedMs = 0;
    let fadingOut = false;
    let fadeOutTotalMs = 0;
    let fadeOutElapsedMs = 0;
    let isReady = false;
    let nearEndFired = false;
    let completeFired = false;
    const visualState = {
      rotationRad: initRotVal,
      echo1RotRad: initE1Val,
      echo2RotRad: initE2Val,
      scale: 1,
      alpha: safeFadeInMs > 0 ? 0 : effOpacity,
      elapsedSec: 0
    };

    const computeEnvelopeAlpha = () => {
      let fadeInMult = 1;
      if (safeFadeInMs > 0) {
        const tIn = Math.min(1, Math.max(0, realElapsedMs / safeFadeInMs));
        fadeInMult = 1 - (1 - tIn) * (1 - tIn);
      }
      let fadeOutMult = 1;
      if (fadingOut && fadeOutTotalMs > 0) {
        const tOut = Math.min(1, Math.max(0, fadeOutElapsedMs / fadeOutTotalMs));
        fadeOutMult = (1 - tOut) * (1 - tOut);
      }
      const nextAlpha = effOpacity * fadeInMult * fadeOutMult;
      visualState.alpha = nextAlpha;
      return nextAlpha;
    };

    const applyHolderPos = (moveT = 0) => {
      const geom = getGeom();
      dx = geom.dx;
      dy = geom.dy;
      dist = geom.dist;
      baseAngle = geom.baseAngle;
      if (isTranslate) {
        const ct = Math.min(1, Math.max(0, moveT));
        holder.x = geom.pStart.x + dx * ct;
        holder.y = geom.pStart.y + dy * ct;
      } else {
        holder.x = geom.pStart.x;
        holder.y = geom.pStart.y;
      }
      holder.rotation = baseAngle + (effRot * Math.PI) / 180;
      holder.alpha = computeEnvelopeAlpha();
    };
    applyHolderPos(0);

    let handle = null;
    const markReadyOnce = () => {
      if (isReady || destroyed) return;
      isReady = true;
      if (typeof onReady === "function") {
        try {
          onReady(handle);
        } catch (_e) {}
      }
    };

    const fireNearEndOnce = () => {
      if (nearEndFired || destroyed || fadingOut || isLoop) return;
      nearEndFired = true;
      if (typeof onNearEnd === "function") {
        try {
          onNearEnd(handle);
        } catch (_e) {}
      }
    };

    const fireCompleteOnce = () => {
      if (completeFired || destroyed || fadingOut || isLoop) return;
      completeFired = true;
      if (typeof onComplete === "function") {
        try {
          onComplete(handle);
        } catch (_e) {}
      }
    };

    const isChoreoImage = Boolean(
      config.mediaType === "image" &&
        mediaUrl &&
        [
          "horizontal-slash",
          "arcane-thrust",
          "vertical-slash",
          "arcane-impact",
          "arcane-explosion",
          "dark-impact",
          "dark-explosion",
          "shadow-portal",
          "shadow-hands",
          "shadow-claw",
          "spectral-ray",
          "abyssal-smash",
          "arcane-ward-activate",
          "arcane-ward-loop",
          "arcane-ward-break"
        ].includes(mode)
    );
    const baseDurationSec =
      mode === "horizontal-slash" || mode === "arcane-thrust" || mode === "vertical-slash"
        ? 1.0
        : mode === "arcane-impact"
          ? 0.66
          : mode === "dark-impact"
            ? 0.72
            : mode === "arcane-explosion"
              ? 1.15
              : mode === "dark-explosion"
                ? 1.18
                : mode === "shadow-portal"
                  ? 1.35
                  : mode === "shadow-hands"
                  ? 1.25
                  : mode === "shadow-claw"
                    ? 0.88
                    : mode === "spectral-ray"
                      ? 0.98
                      : mode === "abyssal-smash"
                        ? 0.92
                        : mode === "arcane-ward-activate"
                          ? 0.96
                          : mode === "arcane-ward-loop"
                            ? WARD_LOOP_DUR
                            : mode === "arcane-ward-break"
                              ? 0.92
                              : channel === "trail"
                                ? 0.85
                                : 1.35;

    const syncLocalSpriteScale = () => {
      if (!sprite) return;
      const tw = videoEl ? (videoEl.videoWidth || sprite.texture?.width || 0) : (sprite.texture?.width || 0);
      const th = videoEl ? (videoEl.videoHeight || sprite.texture?.height || 0) : (sprite.texture?.height || 0);
      const isMeleeLunge = isStretch && isMeleeLungeVideoClip(config);
      if (!isMeleeLunge) {
        sprite.anchor.set(isStretch ? 0 : 0.5, 0.5);
      }
      if (tw > 1 && th > 1) {
        if (!videoEl && !sprite.visible) sprite.visible = true;
        if (isMeleeLunge) {
          const tr = computeMeleeLungeSpriteTransform({
            tw,
            th,
            dist,
            gridSize: gridSz,
            userScale
          });
          sprite.anchor.set(tr.anchorX, tr.anchorY);
          sprite.scale.set(tr.sx, tr.sy);
        } else if (isStretch) {
          const targetLen = Math.max(55 * scaleGridFactor, dist > 10 ? dist : 160 * scaleGridFactor);
          const aspect = tw / th;
          const sx = targetLen / tw;
          if (aspect >= 1.45) {
            const naturalH = Math.min(195 * scaleGridFactor, Math.max(95 * scaleGridFactor, th * sx));
            const sy = (naturalH / th) * userScale;
            sprite.scale.set(sx, sy);
          } else {
            const sy = ((150 * scaleGridFactor) / th) * userScale;
            sprite.scale.set(sx, sy);
          }
        } else {
          const baseNorm = 165 / Math.max(tw, th);
          sprite.scale.set(baseNorm * effScale);
        }
      }
    };

    const bindVideoTexture = () => {
      if (destroyed || videoReady || !videoEl || !sprite) return;
      const vw = videoEl.videoWidth || 0;
      const vh = videoEl.videoHeight || 0;
      if (vw <= 0 || vh <= 0) return;
      videoReady = true;
      try {
        let baseTex = null;
        if (typeof PIXI.VideoResource === "function") {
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
        } else {
          baseTex = new PIXI.BaseTexture(videoEl, { width: vw, height: vh });
        }
        if (typeof baseTex.setRealSize === "function") {
          baseTex.setRealSize(vw, vh, 1);
        }
        const tex = new PIXI.Texture(baseTex, new PIXI.Rectangle(0, 0, vw, vh));
        if (typeof tex.updateUvs === "function") tex.updateUvs();
        videoBaseTex = baseTex;
        videoTex = tex;
        sprite.texture = tex;
        sprite.visible = true;
        if (videoEl.readyState >= 2) baseTex.update();
        syncLocalSpriteScale();
        markReadyOnce();
      } catch (_err) {
        try {
          const fallbackTex = PIXI.Texture.from(videoEl);
          videoTex = fallbackTex;
          videoBaseTex = fallbackTex.baseTexture;
          sprite.texture = fallbackTex;
          sprite.visible = true;
          syncLocalSpriteScale();
          markReadyOnce();
        } catch (_e2) {}
      }
    };

    if (isChoreoImage) {
      const tex = PIXI.Texture.from(mediaUrl);
      const rig = new PIXI.Container();
      holder.addChild(rig);

      const makeLayerSprite = (sourceTex, tintHex = null, useAdd = true) => {
        const sp = new PIXI.Sprite(sourceTex);
        sp.anchor.set(0.5, 0.5);
        if (useAdd && PIXI.BLEND_MODES?.ADD !== undefined) sp.blendMode = PIXI.BLEND_MODES.ADD;
        if (tintHex) sp.tint = tintHex;
        return sp;
      };

      let trailWrap = null;
      let trailMask = null;
      let swordSp = null;
      let swordGlowSp = null;
      let spectralHd = null;
      let shadowHandsRig = null;
      let loopRefSp = null;
      const isDarkShadowFlame =
        mode === "dark-impact" || mode === "dark-explosion" || mode === "shadow-portal" || mode === "shadow-hands" || mode === "shadow-claw";
      const isArcaneWard =
        mode === "arcane-ward-activate" || mode === "arcane-ward-loop" || mode === "arcane-ward-break";
      const mainSp = makeLayerSprite(tex, null, !isDarkShadowFlame && !isArcaneWard);
      const echo1 = makeLayerSprite(
        tex,
        mode === "horizontal-slash" || mode === "arcane-thrust" || mode === "vertical-slash" || isArcaneWard
          ? 0xf472b6
          : mode === "spectral-ray"
            ? 0x38bdf8
            : mode === "abyssal-smash"
              ? 0x2dd4bf
              : isDarkShadowFlame
                ? 0xa855f7
                : 0xe879f9
      );
      const echo2 =
        mode === "horizontal-slash" || mode === "arcane-thrust" || mode === "vertical-slash"
          ? makeLayerSprite(tex, 0x9333ea)
          : isArcaneWard
            ? makeLayerSprite(tex, 0xa855f7)
            : mode === "spectral-ray"
              ? makeLayerSprite(tex, 0xfde047)
              : isDarkShadowFlame
                ? makeLayerSprite(tex, 0xc026d3)
                : null;
      if (
        (mode === "arcane-ward-activate" || mode === "arcane-ward-break") &&
        (config.secondaryMediaUrl || config.secondaryFoundryFallbackUrl)
      ) {
        const loopRefUrl = this.resolveMediaUrl(config.secondaryMediaUrl, config.secondaryFoundryFallbackUrl);
        if (loopRefUrl) {
          const loopRefTex = PIXI.Texture.from(loopRefUrl);
          loopRefSp = makeLayerSprite(loopRefTex, null, false);
          loopRefSp.alpha = 0;
        }
      }
      const fxG = new PIXI.Graphics();
      if (PIXI.BLEND_MODES?.ADD !== undefined) fxG.blendMode = PIXI.BLEND_MODES.ADD;

      if (mode === "shadow-hands") {
        mainSp.anchor.set(0.125, 0.5);
        echo1.anchor.set(0.125, 0.5);
        if (echo2) echo2.anchor.set(0.125, 0.5);

        const clawUrl = this.resolveMediaUrl(
          config.secondaryMediaUrl || "/custom-animations/shadow-hands/shadow-hands-claw-hd.png",
          config.secondaryFoundryFallbackUrl || "modules/altarion-aitusa/assets/vfx/shadow-hands/shadow-hands-claw-hd.png"
        );
        const clawTex = PIXI.Texture.from(clawUrl);
        const fanSpecs = [
          { ang: -0.44, delay: 0.12, reach: 0.94, scaleMult: 0.86, flipY: -1, phase: 0.4 },
          { ang: -0.21, delay: 0.05, reach: 1.03, scaleMult: 0.96, flipY: 1, phase: 1.7 },
          { ang: 0.0, delay: 0.0, reach: 1.1, scaleMult: 1.08, flipY: 1, phase: 2.9 },
          { ang: 0.21, delay: 0.06, reach: 1.03, scaleMult: 0.96, flipY: -1, phase: 4.1 },
          { ang: 0.44, delay: 0.13, reach: 0.94, scaleMult: 0.86, flipY: 1, phase: 5.3 }
        ];
        shadowHandsRig = fanSpecs.map(spec => {
          const glowSp = makeLayerSprite(clawTex, 0xc026d3, true);
          glowSp.anchor.set(0.14, 0.5);
          glowSp.alpha = 0;
          const clawSp = makeLayerSprite(clawTex, null, false);
          clawSp.anchor.set(0.14, 0.5);
          clawSp.alpha = 0;
          return { ...spec, glowSp, clawSp };
        });
      } else if (mode === "shadow-claw") {
        mainSp.anchor.set(0.14, 0.5);
        echo1.anchor.set(0.14, 0.5);
        if (echo2) echo2.anchor.set(0.14, 0.5);
      }

      if (mode === "spectral-ray") {
        mainSp.anchor.set(0, 0.5);
        echo1.anchor.set(0, 0.5);
        if (echo2) echo2.anchor.set(0, 0.5);

        const ringTex = PIXI.Texture.from(this._stampLocalAssetUrl("modules/altarion-aitusa/assets/vfx/summons/spectral-magic-ring-hd.png"));
        const sparkTex = PIXI.Texture.from(this._stampLocalAssetUrl("modules/altarion-aitusa/assets/vfx/summons/spectral-spark-mote-hd.png"));
        const originRingOuter = makeLayerSprite(ringTex, null, true);
        const originRingInner = makeLayerSprite(ringTex, 0xfde047, true);
        const impactRingOuter = makeLayerSprite(ringTex, null, true);
        const impactRingInner = makeLayerSprite(ringTex, 0x38bdf8, true);
        const originCoreSp = makeLayerSprite(sparkTex, 0xffffff, true);
        const impactCoreSp = makeLayerSprite(sparkTex, 0xffffff, true);
        const sparkSprites = [];
        for (let i = 0; i < 18; i++) {
          const sp = makeLayerSprite(sparkTex, i % 2 === 0 ? 0xfde047 : 0x38bdf8, true);
          sp.alpha = 0;
          sparkSprites.push(sp);
        }
        spectralHd = {
          originRingOuter,
          originRingInner,
          impactRingOuter,
          impactRingInner,
          originCoreSp,
          impactCoreSp,
          sparkSprites
        };
      }

      if (mode === "horizontal-slash" || mode === "arcane-thrust" || mode === "vertical-slash") {
        if (mode === "horizontal-slash") {
          mainSp.anchor.set(0.5, 0.25);
          echo1.anchor.set(0.5, 0.25);
          if (echo2) echo2.anchor.set(0.5, 0.25);
        } else if (mode === "arcane-thrust") {
          mainSp.anchor.set(0.18, 0.5);
          echo1.anchor.set(0.18, 0.5);
          if (echo2) echo2.anchor.set(0.18, 0.5);
        } else {
          mainSp.anchor.set(0.5, 0.5);
          echo1.anchor.set(0.5, 0.5);
          if (echo2) echo2.anchor.set(0.5, 0.5);
        }

        trailWrap = new PIXI.Container();
        trailMask = new PIXI.Graphics();
        trailWrap.mask = trailMask;
        if (echo2) trailWrap.addChild(echo2);
        trailWrap.addChild(echo1);
        trailWrap.addChild(mainSp);
        rig.addChild(trailWrap);
        rig.addChild(trailMask);
        rig.addChild(fxG);

        const swordUrl = this.resolveMediaUrl(
          config.secondaryMediaUrl || "/custom-animations/arcane-blade/arcane-blade-greatsword-hd.png",
          config.secondaryFoundryFallbackUrl || "modules/altarion-aitusa/assets/vfx/arcane-blade/arcane-blade-greatsword-hd.png"
        );
        const swordTex = PIXI.Texture.from(swordUrl);
        swordGlowSp = makeLayerSprite(swordTex, 0xf472b6, true);
        swordGlowSp.anchor.set(0.5, 0.88);
        swordSp = makeLayerSprite(swordTex, null, false);
        swordSp.anchor.set(0.5, 0.88);
        rig.addChild(swordGlowSp);
        rig.addChild(swordSp);
      } else if (isArcaneWard) {
        if (echo2) rig.addChild(echo2);
        rig.addChild(mainSp);
        if (loopRefSp) rig.addChild(loopRefSp);
        rig.addChild(echo1);
        rig.addChild(fxG);
      } else if (isDarkShadowFlame) {
        if (echo2) rig.addChild(echo2);
        rig.addChild(mainSp);
        rig.addChild(echo1);
        if (shadowHandsRig) {
          for (const h of shadowHandsRig) {
            rig.addChild(h.glowSp, h.clawSp);
          }
        }
        rig.addChild(fxG);
      } else {
        if (echo2) rig.addChild(echo2);
        rig.addChild(echo1);
        rig.addChild(mainSp);
        rig.addChild(fxG);
        if (spectralHd) {
          rig.addChild(
            spectralHd.originRingOuter,
            spectralHd.originRingInner,
            spectralHd.impactRingOuter,
            spectralHd.impactRingInner,
            spectralHd.originCoreSp,
            spectralHd.impactCoreSp,
            ...spectralHd.sparkSprites
          );
        }
      }

      const rawSparkCount = mode === "arcane-impact" || mode === "dark-impact" ? 16 : 26;
      const sparkCount = Math.max(6, Math.round(rawSparkCount * (perfProfile.sparkScale || 1)));
      const sparks = [];
      for (let i = 0; i < sparkCount; i++) {
        const s1 = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
        const s2 = Math.sin(i * 78.233 + 1.618) * 43758.5453;
        const s3 = Math.sin(i * 39.425 + 9.21) * 43758.5453;
        sparks.push({
          f1: s1 - Math.floor(s1),
          f2: s2 - Math.floor(s2),
          f3: s3 - Math.floor(s3),
          isPink: i % 2 === 0
        });
      }

      // For continuous arcane-ward-loop, replace per-frame fxG.drawCircle() CPU triangulation with lightweight GPU glow sprites!
      let wardMoteSprites = null;
      if (mode === "arcane-ward-loop") {
        const dotTex = getSharedGlowDotTexture();
        if (dotTex) {
          const moteCount = Math.min(10, sparks.length);
          wardMoteSprites = [];
          for (let i = 0; i < moteCount; i++) {
            const sp = makeLayerSprite(dotTex, null, true);
            sp.alpha = 0;
            rig.addChild(sp);
            wardMoteSprites.push(sp);
          }
        }
      }

      choreo = {
        rig,
        mainSp,
        loopRefSp,
        echo1,
        echo2,
        fxG,
        sparks,
        wardMoteSprites,
        mode,
        isArcaneWard,
        trailWrap,
        trailMask,
        swordSp,
        swordGlowSp,
        spectralHd,
        shadowHandsRig
      };
    } else if ((config.mediaType === "image" || config.mediaType === "video") && mediaUrl) {
      if (config.mediaType === "video") {
        sprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
        sprite.visible = false;

        if (isLoop) {
          // Shared ref-counted decoder & BaseTexture pool: N tokens with the same loop share 1 <video> + 1 GPU texture!
          const lease = sharedLoopVideoPool.acquire(mediaUrl, effSpeed, {
            isCulled: () => destroyed || isViewportCulled || !holder.visible,
            onReady: entry => {
              if (destroyed || !sprite || !entry?.texture) return;
              videoEl = entry.videoEl;
              videoBaseTex = entry.baseTex;
              videoTex = entry.texture;
              videoReady = true;
              sprite.texture = entry.texture;
              sprite.visible = true;
              syncLocalSpriteScale();
              markReadyOnce();
            },
            onError: () => {
              if (!destroyed) stop();
            }
          });
          if (lease) {
            sharedVideoLease = lease;
            sharedVideoActive = true;
            videoEl = lease.entry.videoEl;
          }
        }

        if (!sharedVideoActive) {
          videoEl = document.createElement("video");
          // CRITICAL: set crossOrigin BEFORE assigning src so WebGL never taints the video texture!
          videoEl.crossOrigin = "anonymous";
          videoEl.muted = true;
          videoEl.playsInline = true;
          videoEl.preload = "auto";
          videoEl.loop = isLoop;
          videoEl.playbackRate = effSpeed;
          const scheduleOneShotRvfc = () => {
            if (destroyed || !videoEl || typeof videoEl.requestVideoFrameCallback !== "function") return;
            videoRvfcHandle = videoEl.requestVideoFrameCallback(() => {
              videoHasNewFrame = true;
              scheduleOneShotRvfc();
            });
          };
          videoEl.addEventListener("loadeddata", () => {
            videoHasNewFrame = true;
            bindVideoTexture();
          });
          videoEl.addEventListener("canplay", () => {
            videoHasNewFrame = true;
            bindVideoTexture();
            if (!destroyed && videoEl && videoEl.paused && !videoEl.ended) {
              videoEl.play().catch(() => {});
            }
          });
          videoEl.addEventListener("playing", () => {
            videoHasNewFrame = true;
            bindVideoTexture();
          });
          videoEl.addEventListener("error", () => {
            if (!destroyed) stop();
          });
          scheduleOneShotRvfc();
          videoEl.src = mediaUrl;
          videoEl.load();
          videoEl.play().catch(() => {});
        }
      } else {
        sprite = PIXI.Sprite.from(mediaUrl);
      }
      sprite.anchor.set(isStretch ? 0 : 0.5, 0.5);
      if (!gradingFilter && config.tint) sprite.tint = hexToPixiInt(config.tint, 0xffffff);
      holder.addChild(sprite);
    } else {
      graphics = new PIXI.Graphics();
      if (PIXI.BLEND_MODES?.ADD !== undefined) graphics.blendMode = PIXI.BLEND_MODES.ADD;
      holder.addChild(graphics);
    }

    const detachLoopRegistration = () => {
      if (isLoop && loopGroupKey && handle) {
        const list = this._activeLoops.get(loopGroupKey);
        if (Array.isArray(list)) {
          const next = list.filter(h => h !== handle);
          if (next.length > 0) this._activeLoops.set(loopGroupKey, next);
          else this._activeLoops.delete(loopGroupKey);
        }
      }
    };

    const destroyNow = () => {
      if (destroyed) return;
      destroyed = true;
      fadingOut = false;
      centralVfxTicker.remove(onTick);
      try {
        ticker.remove(onTick);
      } catch (_e) {}
      if (!isLoop && handle) {
        vfxBurstScheduler.unregisterActiveOneshot(handle);
      }
      detachLoopRegistration();
      if (sharedVideoLease) {
        try {
          if (sprite && !sprite.destroyed) sprite.texture = PIXI.Texture.EMPTY;
        } catch (_e) {}
        sharedVideoLease.release();
        sharedVideoLease = null;
        sharedVideoActive = false;
        videoEl = null;
        videoTex = null;
        videoBaseTex = null;
      } else {
        if (videoEl) {
          try {
            if (videoRvfcHandle !== null && typeof videoEl.cancelVideoFrameCallback === "function") {
              videoEl.cancelVideoFrameCallback(videoRvfcHandle);
            }
          } catch (_e) {}
          videoRvfcHandle = null;
          try {
            videoEl.pause();
            videoEl.removeAttribute("src");
            videoEl.load();
          } catch (_e) {}
        }
        if (videoTex) {
          try {
            videoTex.destroy(true);
          } catch (_e) {}
          videoTex = null;
          videoBaseTex = null;
        }
      }
      holder.filters = null;
      this._belowVfxHolders.delete(holder);
      if (holder.parent) holder.parent.removeChild(holder);
      if (!holder.destroyed) holder.destroy({ children: true });
    };

    const stop = ({ fadeOutMs = 0 } = {}) => {
      if (destroyed) return;
      detachLoopRegistration();
      const reqFade = Math.max(0, Number(fadeOutMs || 0) || 0);
      if (reqFade > 0) {
        if (!fadingOut) {
          fadingOut = true;
          fadeOutTotalMs = reqFade;
          fadeOutElapsedMs = 0;
        } else {
          const remaining = Math.max(0, fadeOutTotalMs - fadeOutElapsedMs);
          if (reqFade < remaining) {
            fadeOutTotalMs = fadeOutElapsedMs + reqFade;
          }
        }
        return;
      }
      destroyNow();
    };

    const customTint = !gradingFilter && config.tint ? hexToPixiInt(config.tint, 0xffffff) : null;
    const colorInt =
      !gradingFilter && config.tint
        ? hexToPixiInt(config.tint, getDefaultStyleColor(style))
        : getDefaultStyleColor(style);
    const coreColor = brightenHexInt(colorInt, 0.72);
    const darkColor = darkenHexInt(colorInt, 0.45);

    const checkChoreoNearEnd = () => {
      if (!isLoop && !fadingOut && safeNearEndLeadMs > 0) {
        const remMs = ((baseDurationSec - elapsedSec) / effSpeed) * 1000;
        if (remMs <= safeNearEndLeadMs) fireNearEndOnce();
      }
    };

    const onTick = (delta, viewportBounds = null, nowMs = performance.now()) => {
      if (destroyed) return;
      if (!canvas?.ready || holder.destroyed) {
        destroyNow();
        return;
      }
      if (followTargetLive && isLoop && !fadingOut && targetTokenMissingFrames > 15) {
        destroyNow();
        return;
      }
      const dtMs = (delta / 60) * 1000;
      realElapsedMs += dtMs;
      if (fadingOut) {
        fadeOutElapsedMs += dtMs;
        if (fadeOutElapsedMs >= fadeOutTotalMs) {
          destroyNow();
          return;
        }
      }
      elapsedSec += (delta / 60) * effSpeed;
      visualState.elapsedSec = elapsedSec;

      // Viewport culling for persistent loops: keep tracking position cheaply, skip GPU redraws & uploads when off-screen!
      if (isLoop && viewportBounds) {
        if (trackAnyLive) applyHolderPos(0);
        isViewportCulled = !isPointInViewportBounds(viewportBounds, holder.x, holder.y, cullRadiusPx);
        if (isViewportCulled || !holder.visible) {
          return;
        }
      } else {
        isViewportCulled = false;
      }

      if (choreo) {
        const normT = elapsedSec / baseDurationSec;
        if (!isLoop && !fadingOut && normT >= 1) {
          fireNearEndOnce();
          if (!destroyed && !fadingOut) {
            fireCompleteOnce();
            destroyNow();
          }
          return;
        }
        const moveT = isLoop ? normT % 1 : Math.min(1, normT);
        applyHolderPos(moveT);
        const {
          rig,
          mainSp,
          loopRefSp,
          echo1,
          echo2,
          fxG,
          sparks,
          wardMoteSprites,
          mode: cMode,
          isArcaneWard: isWardMode,
          trailMask,
          swordSp,
          swordGlowSp,
          spectralHd,
          shadowHandsRig
        } = choreo;
        const texW =
          mainSp.texture?.baseTexture?.valid && mainSp.texture.width >= 256 ? mainSp.texture.width : 1024;
        const p = isLoop ? normT % 1 : Math.min(1, Math.max(0, normT));
        if (!wardMoteSprites) {
          fxG.clear();
        }
        if (!isWardMode) {
          checkChoreoNearEnd();
        }

        if (cMode === "horizontal-slash") {
          const slashDist = isStretch ? dist : 0;
          const bladeLen = Math.max(120 * scaleGridFactor, Math.min(200 * scaleGridFactor, slashDist > 12 ? slashDist * 1.08 : 140 * scaleGridFactor)) * userScale;
          rig.x = slashDist > 12 ? Math.max(0, slashDist - bladeLen * 0.72) : 0;
          rig.y = 0;

          const startAng = 1.32;
          const endAng = -1.32;
          const matP = Math.min(1, p / 0.1);
          const swingRaw = p <= 0.08 ? 0 : Math.min(1, (p - 0.08) / 0.42);
          const swingEase =
            swingRaw < 0.5
              ? 2 * swingRaw * swingRaw
              : 1 - Math.pow(-2 * swingRaw + 2, 2) / 2;
          const followExtra = p > 0.5 ? Math.min(1, (p - 0.5) / 0.25) * -0.14 : 0;
          const curAng = startAng + (endAng - startAng) * swingEase + followExtra;
          const sweptSpan = Math.max(0, startAng - curAng);
          const growFrac = Math.min(1, sweptSpan / (startAng - endAng));

          const trailFade = p < 0.52 ? 1 : Math.pow(Math.max(0, 1 - (p - 0.52) / 0.48), 1.4);
          const swordFade =
            p < 0.1
              ? matP
              : p < 0.6
                ? 1
                : Math.pow(Math.max(0, 1 - (p - 0.6) / 0.4), 1.35);

          if (trailMask) {
            trailMask.clear();
            if (sweptSpan > 0.03) {
              const maskR = bladeLen * 1.65;
              trailMask.beginFill(0xffffff, 1);
              trailMask.moveTo(0, 0);
              const steps = 22;
              for (let i = 0; i <= steps; i++) {
                const a = startAng - (sweptSpan * i) / steps;
                trailMask.lineTo(Math.cos(a) * maskR, Math.sin(a) * maskR);
              }
              trailMask.closePath();
              trailMask.endFill();
            }
          }

          const slashDiameter = bladeLen * (1.85 + 0.35 * growFrac);
          const baseSlashScale = slashDiameter / texW;
          const growthOpacity = Math.pow(growFrac, 0.72);

          mainSp.rotation = -Math.PI / 2;
          mainSp.scale.set(baseSlashScale);
          mainSp.alpha = growthOpacity * trailFade * 0.96;
          mainSp.tint = customTint || 0xffffff;

          echo1.rotation = -Math.PI / 2 + 0.08;
          echo1.scale.set(baseSlashScale * 1.06);
          echo1.alpha = growthOpacity * trailFade * 0.62;
          echo1.tint = customTint ? brightenHexInt(customTint, 0.2) : 0xf472b6;

          if (echo2) {
            echo2.rotation = -Math.PI / 2 - 0.06;
            echo2.scale.set(baseSlashScale * 1.12);
            echo2.alpha = growthOpacity * trailFade * 0.48;
            echo2.tint = customTint ? darkenHexInt(customTint, 0.85) : 0x9333ea;
          }

          const cPink = customTint || 0xf472b6;
          const cViolet = customTint ? darkenHexInt(customTint, 0.78) : 0xa855f7;
          const cCore = customTint ? brightenHexInt(customTint, 0.75) : 0xfdf2f8;

          if (sweptSpan > 0.04 && trailFade > 0.01) {
            const segs = 26;
            const outerR = bladeLen * 0.97;
            const drawTaperedBand = (maxThickRatio, colorHex, alphaMult) => {
              const outerPts = [];
              const innerPts = [];
              for (let i = 0; i <= segs; i++) {
                const frac = i / segs;
                const ang = startAng - sweptSpan * frac;
                const thickness = Math.pow(frac, 1.35) * growFrac * bladeLen * maxThickRatio;
                const rOut = outerR * (0.94 + 0.06 * frac);
                const rIn = Math.max(bladeLen * 0.14, rOut - thickness);
                outerPts.push([Math.cos(ang) * rOut, Math.sin(ang) * rOut]);
                innerPts.push([Math.cos(ang) * rIn, Math.sin(ang) * rIn]);
              }
              fxG.lineStyle(0);
              fxG.beginFill(colorHex, Math.min(1, alphaMult * trailFade * (0.35 + 0.65 * growFrac)));
              fxG.moveTo(outerPts[0][0], outerPts[0][1]);
              for (let i = 1; i <= segs; i++) fxG.lineTo(outerPts[i][0], outerPts[i][1]);
              for (let i = segs; i >= 0; i--) fxG.lineTo(innerPts[i][0], innerPts[i][1]);
              fxG.closePath();
              fxG.endFill();
            };

            drawTaperedBand(0.56, cViolet, 0.42);
            drawTaperedBand(0.34, cPink, 0.62);
            drawTaperedBand(0.11, cCore, 0.82);

            fxG.lineStyle(Math.max(1.5, 3.2 * effScale * growFrac), cCore, 0.92 * trailFade * growFrac);
            for (let i = 0; i <= segs; i++) {
              const frac = i / segs;
              const ang = startAng - sweptSpan * frac;
              const r = outerR * (0.94 + 0.06 * frac);
              const px = Math.cos(ang) * r;
              const py = Math.sin(ang) * r;
              if (i === 0) fxG.moveTo(px, py);
              else fxG.lineTo(px, py);
            }
            fxG.lineStyle(0);
          }

          for (const s of sparks) {
            const spawnSwing = 0.05 + s.f1 * 0.92;
            if (swingEase < spawnSwing) continue;
            const age = Math.min(1, Math.max(0, (p - (0.08 + spawnSwing * 0.42)) / (0.42 + s.f2 * 0.28)));
            if (age >= 1) continue;
            const ang = startAng + (endAng - startAng) * spawnSwing;
            const rad = bladeLen * (0.58 + s.f2 * 0.42) + age * (14 + s.f3 * 22) * effScale;
            const sx = Math.cos(ang) * rad;
            const sy = Math.sin(ang) * rad;
            const sa = (1 - age) * (0.65 + 0.35 * Math.sin(age * 16 + s.f3 * 6)) * (0.35 + 0.65 * spawnSwing);
            const sr = Math.max(1.2, (1.8 + s.f3 * 2.6) * effScale * (0.5 + 0.6 * spawnSwing) * (1 - age * 0.45));
            fxG.beginFill(s.isPink ? cPink : cViolet, sa * 0.92);
            fxG.drawCircle(sx, sy, sr);
            fxG.endFill();
            if (s.f2 > 0.55) {
              fxG.beginFill(0xffffff, sa * 0.85);
              fxG.drawCircle(sx, sy, sr * 0.45);
              fxG.endFill();
            }
          }

          if (swordSp && swordGlowSp) {
            const swTexH =
              swordSp.texture?.baseTexture?.valid && swordSp.texture.height >= 256 ? swordSp.texture.height : 1024;
            const swordScale = (bladeLen * 1.24 / swTexH) * (0.78 + 0.22 * matP);
            swordSp.rotation = curAng + Math.PI / 2;
            swordSp.scale.set(swordScale);
            swordSp.alpha = swordFade;
            swordSp.tint = customTint || 0xffffff;

            swordGlowSp.rotation = curAng + Math.PI / 2;
            swordGlowSp.scale.set(swordScale * 1.08);
            swordGlowSp.alpha = swordFade * (0.48 + 0.35 * growFrac);
            swordGlowSp.tint = customTint ? brightenHexInt(customTint, 0.25) : 0xf472b6;
          }
          return;
        }

        if (cMode === "arcane-thrust") {
          const slashDist = isStretch ? dist : 0;
          const bladeLen =
            Math.max(120 * scaleGridFactor, Math.min(200 * scaleGridFactor, slashDist > 12 ? slashDist * 1.08 : 140 * scaleGridFactor)) *
            userScale;
          rig.x = slashDist > 12 ? Math.max(0, slashDist - bladeLen * 0.92) : -bladeLen * 0.35;
          rig.y = 0;

          const matP = Math.min(1, p / 0.1);
          const antipP = p < 0.14 ? p / 0.14 : 1;
          const antipEase = 1 - Math.pow(1 - antipP, 2);
          const thrustRaw = p <= 0.14 ? 0 : Math.min(1, (p - 0.14) / 0.3);
          const thrustEase = 1 - Math.pow(1 - thrustRaw, 3);
          const followX = p > 0.44 ? Math.min(1, (p - 0.44) / 0.22) * bladeLen * 0.06 : 0;

          const swordStartX = -bladeLen * 0.18 * antipEase;
          const swordEndX = bladeLen * 0.32;
          const swordX = p < 0.14 ? swordStartX : swordStartX + (swordEndX - swordStartX) * thrustEase + followX;
          const tipX = swordX + bladeLen * 0.96;
          const originX = -bladeLen * 0.16;
          const growFrac = thrustEase;

          const trailFade = p < 0.48 ? 1 : Math.pow(Math.max(0, 1 - (p - 0.48) / 0.52), 1.4);
          const swordFade =
            p < 0.1
              ? matP
              : p < 0.56
                ? 1
                : Math.pow(Math.max(0, 1 - (p - 0.56) / 0.44), 1.35);

          if (trailMask) {
            trailMask.clear();
            const revealW = Math.max(4, tipX - originX);
            const halfH = bladeLen * 0.58;
            trailMask.beginFill(0xffffff, 1);
            trailMask.drawRect(originX, -halfH, revealW, halfH * 2);
            trailMask.endFill();
          }

          const thrustLen = bladeLen * (1.52 + 0.24 * growFrac);
          const baseThrustScale = thrustLen / texW;
          const growthOpacity = Math.pow(Math.max(0.02, growFrac), 0.6);

          mainSp.x = originX;
          mainSp.y = 0;
          mainSp.rotation = 0;
          mainSp.scale.set(baseThrustScale, baseThrustScale * 0.92);
          mainSp.alpha = growthOpacity * trailFade * 1.0;
          mainSp.tint = customTint || 0xffffff;

          echo1.x = originX + bladeLen * 0.03;
          echo1.y = 0;
          echo1.rotation = 0.02;
          echo1.scale.set(baseThrustScale * 1.04, baseThrustScale * 0.96);
          echo1.alpha = growthOpacity * trailFade * 0.56;
          echo1.tint = customTint ? brightenHexInt(customTint, 0.2) : 0xf472b6;

          if (echo2) {
            echo2.x = originX - bladeLen * 0.02;
            echo2.y = 0;
            echo2.rotation = -0.02;
            echo2.scale.set(baseThrustScale * 1.08, baseThrustScale * 1.0);
            echo2.alpha = growthOpacity * trailFade * 0.42;
            echo2.tint = customTint ? darkenHexInt(customTint, 0.85) : 0x9333ea;
          }

          const cPink = customTint || 0xf472b6;
          const cViolet = customTint ? darkenHexInt(customTint, 0.78) : 0xa855f7;

          for (const s of sparks) {
            const spawnT = 0.05 + s.f1 * 0.88;
            if (thrustEase < spawnT) continue;
            const age = Math.min(1, Math.max(0, (p - (0.14 + spawnT * 0.3)) / (0.38 + s.f2 * 0.26)));
            if (age >= 1) continue;
            const sx = originX + (tipX - originX) * spawnT + age * (18 + s.f3 * 28) * effScale;
            const sy = (s.f2 - 0.5) * bladeLen * 0.46 * (1 + age * 0.45);
            const sa = (1 - age) * (0.65 + 0.35 * Math.sin(age * 16 + s.f3 * 6));
            const sr = Math.max(1.2, (1.8 + s.f3 * 2.5) * effScale * (1 - age * 0.45));
            fxG.beginFill(s.isPink ? cPink : cViolet, sa * 0.92);
            fxG.drawCircle(sx, sy, sr);
            fxG.endFill();
          }

          if (swordSp && swordGlowSp) {
            const swTexH =
              swordSp.texture?.baseTexture?.valid && swordSp.texture.height >= 256 ? swordSp.texture.height : 1024;
            const swordScale = ((bladeLen * 1.2) / swTexH) * (0.8 + 0.2 * matP);
            swordSp.x = swordX;
            swordSp.y = 0;
            swordSp.rotation = Math.PI / 2;
            swordSp.scale.set(swordScale);
            swordSp.alpha = swordFade;
            swordSp.tint = customTint || 0xffffff;

            swordGlowSp.x = swordX;
            swordGlowSp.y = 0;
            swordGlowSp.rotation = Math.PI / 2;
            swordGlowSp.scale.set(swordScale * 1.08);
            swordGlowSp.alpha = swordFade * (0.48 + 0.38 * growFrac);
            swordGlowSp.tint = customTint ? brightenHexInt(customTint, 0.25) : 0xf472b6;
          }
          return;
        }

        if (cMode === "vertical-slash") {
          const slashDist = isStretch ? dist : 0;
          const bladeLen =
            Math.max(120 * scaleGridFactor, Math.min(200 * scaleGridFactor, slashDist > 12 ? slashDist * 1.08 : 140 * scaleGridFactor)) *
            userScale;
          rig.x = slashDist > 12 ? Math.max(0, slashDist - bladeLen * 0.62) : 0;
          rig.y = 0;

          const startAng = -1.34;
          const endAng = 1.34;
          const matP = Math.min(1, p / 0.1);
          const swingRaw = p <= 0.08 ? 0 : Math.min(1, (p - 0.08) / 0.42);
          const swingEase =
            swingRaw < 0.5
              ? 2 * swingRaw * swingRaw
              : 1 - Math.pow(-2 * swingRaw + 2, 2) / 2;
          const followExtra = p > 0.5 ? Math.min(1, (p - 0.5) / 0.25) * 0.14 : 0;
          const curAng = startAng + (endAng - startAng) * swingEase + followExtra;
          const sweptSpan = Math.max(0, curAng - startAng);
          const growFrac = Math.min(1, sweptSpan / (endAng - startAng));

          const trailFade = p < 0.52 ? 1 : Math.pow(Math.max(0, 1 - (p - 0.52) / 0.48), 1.4);
          const swordFade =
            p < 0.1
              ? matP
              : p < 0.6
                ? 1
                : Math.pow(Math.max(0, 1 - (p - 0.6) / 0.4), 1.35);

          if (trailMask) {
            trailMask.clear();
            if (sweptSpan > 0.03) {
              const maskR = bladeLen * 1.6;
              trailMask.beginFill(0xffffff, 1);
              trailMask.moveTo(0, 0);
              const steps = 22;
              for (let i = 0; i <= steps; i++) {
                const a = startAng + (sweptSpan * i) / steps;
                trailMask.lineTo(Math.cos(a) * maskR, Math.sin(a) * maskR);
              }
              trailMask.closePath();
              trailMask.endFill();
            }
          }

          const slashDiameter = bladeLen * (1.72 + 0.3 * growFrac);
          const baseSlashScale = slashDiameter / texW;
          const growthOpacity = Math.pow(growFrac, 0.7);

          mainSp.x = bladeLen * 0.36;
          mainSp.y = 0;
          mainSp.rotation = 0;
          mainSp.scale.set(baseSlashScale * 0.8, baseSlashScale);
          mainSp.alpha = growthOpacity * trailFade * 0.96;
          mainSp.tint = customTint || 0xffffff;

          echo1.x = bladeLen * 0.38;
          echo1.y = 0;
          echo1.rotation = 0.06;
          echo1.scale.set(baseSlashScale * 0.85, baseSlashScale * 1.06);
          echo1.alpha = growthOpacity * trailFade * 0.62;
          echo1.tint = customTint ? brightenHexInt(customTint, 0.2) : 0xf472b6;

          if (echo2) {
            echo2.x = bladeLen * 0.34;
            echo2.y = 0;
            echo2.rotation = -0.06;
            echo2.scale.set(baseSlashScale * 0.9, baseSlashScale * 1.12);
            echo2.alpha = growthOpacity * trailFade * 0.48;
            echo2.tint = customTint ? darkenHexInt(customTint, 0.85) : 0x9333ea;
          }

          const cPink = customTint || 0xf472b6;
          const cViolet = customTint ? darkenHexInt(customTint, 0.78) : 0xa855f7;
          const cCore = customTint ? brightenHexInt(customTint, 0.75) : 0xfdf2f8;

          if (sweptSpan > 0.04 && trailFade > 0.01) {
            const segs = 26;
            const outerR = bladeLen * 0.97;
            const drawVertBand = (maxThickRatio, colorHex, alphaMult) => {
              const outerPts = [];
              const innerPts = [];
              for (let i = 0; i <= segs; i++) {
                const frac = i / segs;
                const ang = startAng + sweptSpan * frac;
                const thickness = Math.pow(frac, 1.35) * growFrac * bladeLen * maxThickRatio;
                const rOut = outerR * (0.94 + 0.06 * frac);
                const rIn = Math.max(bladeLen * 0.14, rOut - thickness);
                outerPts.push([Math.cos(ang) * rOut, Math.sin(ang) * rOut]);
                innerPts.push([Math.cos(ang) * rIn, Math.sin(ang) * rIn]);
              }
              fxG.lineStyle(0);
              fxG.beginFill(colorHex, Math.min(1, alphaMult * trailFade * (0.35 + 0.65 * growFrac)));
              fxG.moveTo(outerPts[0][0], outerPts[0][1]);
              for (let i = 1; i <= segs; i++) fxG.lineTo(outerPts[i][0], outerPts[i][1]);
              for (let i = segs; i >= 0; i--) fxG.lineTo(innerPts[i][0], innerPts[i][1]);
              fxG.closePath();
              fxG.endFill();
            };

            drawVertBand(0.56, cViolet, 0.42);
            drawVertBand(0.34, cPink, 0.62);
            drawVertBand(0.11, cCore, 0.82);

            fxG.lineStyle(Math.max(1.5, 3.2 * effScale * growFrac), cCore, 0.92 * trailFade * growFrac);
            for (let i = 0; i <= segs; i++) {
              const frac = i / segs;
              const ang = startAng + sweptSpan * frac;
              const r = outerR * (0.94 + 0.06 * frac);
              const px = Math.cos(ang) * r;
              const py = Math.sin(ang) * r;
              if (i === 0) fxG.moveTo(px, py);
              else fxG.lineTo(px, py);
            }
            fxG.lineStyle(0);
          }

          for (const s of sparks) {
            const spawnSwing = 0.05 + s.f1 * 0.92;
            if (swingEase < spawnSwing) continue;
            const age = Math.min(1, Math.max(0, (p - (0.08 + spawnSwing * 0.42)) / (0.42 + s.f2 * 0.28)));
            if (age >= 1) continue;
            const ang = startAng + (endAng - startAng) * spawnSwing;
            const rad = bladeLen * (0.58 + s.f2 * 0.42) + age * (14 + s.f3 * 22) * effScale;
            const sx = Math.cos(ang) * rad;
            const sy = Math.sin(ang) * rad;
            const sa = (1 - age) * (0.65 + 0.35 * Math.sin(age * 16 + s.f3 * 6)) * (0.35 + 0.65 * spawnSwing);
            const sr = Math.max(1.2, (1.8 + s.f3 * 2.6) * effScale * (0.5 + 0.6 * spawnSwing) * (1 - age * 0.45));
            fxG.beginFill(s.isPink ? cPink : cViolet, sa * 0.92);
            fxG.drawCircle(sx, sy, sr);
            fxG.endFill();
          }

          if (swordSp && swordGlowSp) {
            const swTexH =
              swordSp.texture?.baseTexture?.valid && swordSp.texture.height >= 256 ? swordSp.texture.height : 1024;
            const swordScale = ((bladeLen * 1.24) / swTexH) * (0.78 + 0.22 * matP);
            const persp = 0.86 + 0.14 * Math.cos(curAng * 0.65);
            swordSp.x = 0;
            swordSp.y = 0;
            swordSp.rotation = curAng + Math.PI / 2;
            swordSp.scale.set(swordScale, swordScale * persp);
            swordSp.alpha = swordFade;
            swordSp.tint = customTint || 0xffffff;

            swordGlowSp.x = 0;
            swordGlowSp.y = 0;
            swordGlowSp.rotation = curAng + Math.PI / 2;
            swordGlowSp.scale.set(swordScale * 1.08, swordScale * 1.08 * persp);
            swordGlowSp.alpha = swordFade * (0.48 + 0.35 * growFrac);
            swordGlowSp.tint = customTint ? brightenHexInt(customTint, 0.25) : 0xf472b6;
          }
          return;
        }

        if (cMode === "arcane-impact") {
          const targetPx = 122 * effScale;
          const baseScale = targetPx / texW;
          rig.x = 0;
          rig.y = 0;

          const snap = p < 0.16 ? 1 - Math.pow(1 - p / 0.16, 3) : 1;
          const decay = p < 0.16 ? 1 : Math.pow(Math.max(0, 1 - (p - 0.16) / 0.84), 1.6);
          const curSc = baseScale * (0.18 + 0.96 * snap + (p > 0.16 ? (p - 0.16) * 0.18 : 0));

          mainSp.scale.set(curSc);
          mainSp.rotation = p * 0.42;
          mainSp.alpha = (p < 0.05 ? p / 0.05 : 1) * decay;
          mainSp.tint = customTint || 0xffffff;

          echo1.scale.set(curSc * 0.78);
          echo1.rotation = -0.62 - p * 0.55;
          echo1.alpha = decay * 0.65;
          echo1.tint = customTint ? brightenHexInt(customTint, 0.35) : 0xf472b6;

          const ringR = 56 * effScale * Math.pow(p, 0.48);
          fxG.lineStyle(Math.max(1.5, 3.2 * effScale * (1 - p * 0.65)), customTint || 0xf9a8d4, decay * 0.9);
          fxG.drawCircle(0, 0, ringR);
          fxG.lineStyle(0);

          const cPink = customTint || 0xf472b6;
          const cViolet = customTint ? darkenHexInt(customTint, 0.8) : 0xa855f7;
          for (const s of sparks) {
            const ang = s.f1 * Math.PI * 2;
            const distR = (10 + Math.pow(p, 0.55) * (46 + s.f2 * 26)) * effScale;
            const sx = Math.cos(ang) * distR;
            const sy = Math.sin(ang) * distR;
            const sr = Math.max(1.2, (1.8 + s.f3 * 2.2) * effScale * (1 - p * 0.6));
            fxG.beginFill(s.isPink ? cPink : cViolet, decay * 0.92);
            fxG.drawCircle(sx, sy, sr);
            fxG.endFill();
          }
          return;
        }

        if (cMode === "arcane-explosion") {
          const targetPx = 178 * effScale;
          const baseScale = targetPx / texW;
          rig.x = 0;
          rig.y = 0;

          const cPink = customTint || 0xf472b6;
          const cViolet = customTint ? darkenHexInt(customTint, 0.8) : 0xa855f7;

          if (p < 0.08) {
            const ip = p / 0.08;
            mainSp.scale.set(baseScale * (0.48 - 0.24 * ip));
            mainSp.rotation = -ip * 0.35;
            mainSp.alpha = 0.45 + 0.55 * ip;
            mainSp.tint = customTint || 0xffffff;
            echo1.alpha = 0;
            fxG.lineStyle(Math.max(2, 3 * effScale), 0xffffff, 0.85 * ip);
            fxG.drawCircle(0, 0, (42 - 24 * ip) * effScale);
            return;
          }

          const e = (p - 0.08) / 0.92;
          const expand = Math.pow(e, 0.42);
          const blastFade = e < 0.26 ? 1 : Math.pow(Math.max(0, 1 - (e - 0.26) / 0.74), 1.48);

          mainSp.scale.set(baseScale * (0.28 + 1.08 * expand));
          mainSp.rotation = e * 0.48;
          mainSp.alpha = blastFade;
          mainSp.tint = customTint || 0xffffff;

          const e2 = Math.max(0, (e - 0.045) / 0.955);
          const echoFade = e2 < 0.25 ? 0.62 : Math.pow(Math.max(0, 1 - (e2 - 0.25) / 0.75), 1.35) * 0.62;
          echo1.scale.set(baseScale * (0.35 + 1.12 * Math.pow(e2, 0.45)));
          echo1.rotation = -0.75 - e2 * 0.52;
          echo1.alpha = echoFade;
          echo1.tint = customTint ? brightenHexInt(customTint, 0.25) : 0xe879f9;

          const r1 = 88 * effScale * Math.pow(e, 0.46);
          const r2 = 74 * effScale * Math.pow(e2, 0.52);
          fxG.lineStyle(Math.max(1.5, 4 * effScale * (1 - e * 0.65)), cPink, blastFade * 0.92);
          fxG.drawCircle(0, 0, r1);
          fxG.lineStyle(Math.max(1.2, 2.6 * effScale * (1 - e2 * 0.65)), cViolet, echoFade * 0.95);
          fxG.drawCircle(0, 0, r2);
          fxG.lineStyle(0);

          for (const s of sparks) {
            const ang = s.f1 * Math.PI * 2 + e * (s.isPink ? 0.22 : -0.18);
            const distR = (16 + Math.pow(e, 0.52) * (66 + s.f2 * 44)) * effScale;
            const sx = Math.cos(ang) * distR;
            const sy = Math.sin(ang) * distR;
            const sa = blastFade * (0.65 + 0.35 * Math.sin(e * 18 + s.f3 * 6));
            const sr = Math.max(1.2, (2.2 + s.f3 * 3.0) * effScale * (1 - e * 0.48));
            fxG.beginFill(s.isPink ? cPink : cViolet, sa);
            fxG.drawCircle(sx, sy, sr);
            fxG.endFill();
            if (s.f2 > 0.6) {
              fxG.beginFill(0xffffff, sa * 0.85);
              fxG.drawCircle(sx, sy, sr * 0.42);
              fxG.endFill();
            }
          }
          return;
        }

        if (cMode === "dark-impact") {
          const targetPx = 128 * effScale;
          const baseScale = targetPx / texW;
          rig.x = 0;
          rig.y = 0;

          const cPurple = customTint || 0x9333ea;
          const cMagenta = customTint ? brightenHexInt(customTint, 0.25) : 0xd946ef;
          const snap = p < 0.16 ? Math.pow(p / 0.16, 0.52) : 1;
          const decay = p < 0.26 ? 1 : Math.pow(Math.max(0, 1 - (p - 0.26) / 0.74), 1.45);

          mainSp.scale.set(baseScale * (0.3 + 0.84 * snap + p * 0.16));
          mainSp.rotation = p * 0.65;
          mainSp.alpha = (p < 0.08 ? p / 0.08 : 1) * decay;
          mainSp.tint = customTint || 0xffffff;

          echo1.scale.set(baseScale * (0.38 + 0.88 * snap + p * 0.22));
          echo1.rotation = -p * 0.55;
          echo1.alpha = decay * 0.58;
          echo1.tint = cPurple;

          if (echo2) {
            echo2.scale.set(baseScale * (0.28 + 0.96 * Math.pow(p, 0.45)));
            echo2.rotation = p * 0.42 + 0.6;
            echo2.alpha = decay * 0.42;
            echo2.tint = cMagenta;
          }

          const ringR = 54 * effScale * Math.pow(p, 0.48);
          fxG.lineStyle(Math.max(1.5, 3.2 * effScale * (1 - p * 0.6)), cMagenta, decay * 0.85);
          fxG.drawCircle(0, 0, ringR);
          fxG.lineStyle(0);

          for (const s of sparks) {
            const ang = s.f1 * Math.PI * 2 + p * (s.isPink ? 0.45 : -0.35);
            const distR = (8 + Math.pow(p, 0.52) * (44 + s.f2 * 28)) * effScale;
            const sx = Math.cos(ang) * distR;
            const sy = Math.sin(ang) * distR;
            const sr = Math.max(1.3, (1.9 + s.f3 * 2.4) * effScale * (1 - p * 0.55));
            fxG.beginFill(s.isPink ? cMagenta : cPurple, decay * 0.92);
            fxG.drawCircle(sx, sy, sr);
            fxG.endFill();
            if (s.f2 > 0.65) {
              fxG.beginFill(0xf5d0fe, decay * 0.85);
              fxG.drawCircle(sx, sy, sr * 0.42);
              fxG.endFill();
            }
          }
          return;
        }

        if (cMode === "shadow-portal") {
          const targetPx = 178 * effScale;
          const baseScale = targetPx / texW;
          rig.x = 0;
          rig.y = 0;

          const cDeep = customTint || 0x381f4d;
          const cMuted = customTint ? brightenHexInt(customTint, 0.28) : 0x7d589b;

          const openEase = p < 0.24 ? 1 - Math.pow(1 - p / 0.24, 3) : 1;
          const closeFade = p < 0.68 ? 1 : Math.pow(Math.max(0, 1 - (p - 0.68) / 0.32), 1.35);
          const pulse = 1 + 0.04 * Math.sin(p * Math.PI * 5);

          // Pure high-resolution painted vortex sprite layers (no flat untextured circles or vector particle dots)
          mainSp.scale.set(baseScale * (0.18 + 0.88 * openEase) * pulse);
          mainSp.rotation = p * 1.15;
          mainSp.alpha = (p < 0.1 ? p / 0.1 : 1) * closeFade;
          mainSp.tint = customTint || 0xffffff;

          echo1.scale.set(baseScale * (0.24 + 0.94 * openEase));
          echo1.rotation = -p * 0.82 + 0.4;
          echo1.alpha = closeFade * 0.42;
          echo1.tint = cMuted;

          if (echo2) {
            echo2.scale.set(baseScale * (0.14 + 0.68 * openEase));
            echo2.rotation = p * 1.65;
            echo2.alpha = closeFade * 0.3;
            echo2.tint = cDeep;
          }
          return;
        }

        if (cMode === "arcane-ward-activate") {
          // Continuous Arcane Ward materialization -> locks seamlessly into exact Loop Base diameter (148px), rotation velocity & alpha
          // Dalaran Pure Energy emanates OUTWARD from Altarion (0.42x -> 1.00x); Standard/Crystalline converges inward (1.24x -> 1.00x).
          const isPureEnergyWard = isPureEnergyWardAsset(
            config.mediaUrl || config.foundryFallbackUrl,
            config.animationId
          );
          const targetPx = 148 * effScale;
          const baseScale = targetPx / texW;
          rig.x = 0;
          rig.y = 0;

          const settleT = Math.min(1, p / 0.72);
          const settleEase = 1 - Math.pow(1 - settleT, 3);
          const fadeIn = Math.min(1, p / 0.16);
          const pulseCenter = isPureEnergyWard ? 0.64 : 0.66;
          const pulseSpan = isPureEnergyWard ? 0.18 : 0.16;
          const lockDist = Math.abs(p - pulseCenter) / pulseSpan;
          const lockPulse = lockDist < 1 ? Math.pow(Math.cos((lockDist * Math.PI) / 2), 2) : 0;
          const tailMask = 1 - smoothstep(0.74, 0.92, p);
          const echoTailMask = 1 - smoothstep(0.76, 0.96, p);
          const scaleMult = isPureEnergyWard
            ? 0.42 + 0.58 * settleEase + lockPulse * 0.042 * tailMask
            : 1.24 - 0.24 * settleEase + lockPulse * 0.038 * tailMask;

          const coastSec = Math.max(0, elapsedSec - 0.72 * baseDurationSec);
          const curRot = initRotVal - (isPureEnergyWard ? 0.42 : 0.52) * (1 - settleEase) + coastSec * WARD_OMEGA_MAIN;
          const e1Rot = initE1Val + (isPureEnergyWard ? 0.48 : 0.64) * (1 - settleEase) + coastSec * WARD_OMEGA_E1;
          const e2Rot = initE2Val - (isPureEnergyWard ? 0.36 : 0.38) * (1 - settleEase) + coastSec * WARD_OMEGA_E2;

          mainSp.scale.set(baseScale * scaleMult);
          mainSp.rotation = curRot;
          mainSp.tint = customTint || 0xffffff;

          if (loopRefSp) {
            const loopTexW =
              loopRefSp.texture?.baseTexture?.valid && loopRefSp.texture.width >= 256 ? loopRefSp.texture.width : 1024;
            const loopBaseScale = targetPx / loopTexW;
            const morphT = smoothstep(0.54, 0.94, p);
            mainSp.alpha = (0.2 + 0.72 * fadeIn + lockPulse * 0.08) * (1 - morphT);
            loopRefSp.scale.set(loopBaseScale * scaleMult);
            loopRefSp.rotation = curRot;
            loopRefSp.alpha = 0.92 * morphT;
            loopRefSp.tint = customTint || 0xffffff;
          } else {
            mainSp.alpha = 0.2 + 0.72 * fadeIn + lockPulse * 0.08;
          }

          const cPink = customTint ? brightenHexInt(customTint, 0.22) : 0xf472b6;
          const cViolet = customTint ? darkenHexInt(customTint, 0.82) : 0xa855f7;

          echo1.scale.set(baseScale * (1.025 * scaleMult + lockPulse * 0.04 * echoTailMask));
          echo1.rotation = e1Rot;
          echo1.alpha = fadeIn * (0.28 + lockPulse * 0.28 * echoTailMask);
          echo1.tint = cPink;

          if (echo2) {
            echo2.scale.set(baseScale * (1.06 * scaleMult + lockPulse * 0.03 * echoTailMask));
            echo2.rotation = e2Rot;
            echo2.alpha = fadeIn * (0.24 + lockPulse * 0.20 * echoTailMask);
            echo2.tint = cViolet;
          }

          if (isPureEnergyWard) {
            // Pure arcane energy ripples expanding smoothly outward from Altarion
            if (p < 0.86) {
              const waveT = Math.min(1, p / 0.82);
              const waveEase = 1 - Math.pow(1 - waveT, 2.4);
              const rippleFade = fadeIn * (1 - smoothstep(0.56, 0.86, p));
              if (rippleFade > 0.01) {
                const rippleR = (18 + 52 * waveEase) * effScale;
                fxG.lineStyle(Math.max(1.2, (3.2 - 1.5 * waveEase) * effScale), cPink, rippleFade * 0.54);
                fxG.drawCircle(0, 0, rippleR);
                fxG.lineStyle(0);
              }
            }
            if (lockPulse > 0.01 && echoTailMask > 0.01) {
              const haloR = (66 + (1 - lockPulse) * 6) * effScale;
              fxG.lineStyle(Math.max(1.2, 2.2 * effScale), cViolet, lockPulse * 0.5 * echoTailMask);
              fxG.drawCircle(0, 0, haloR);
              fxG.lineStyle(0);
            }
            const moteCount = Math.min(12, sparks.length);
            for (let i = 0; i < moteCount; i++) {
              const s = sparks[i];
              const orbitDir = s.isPink ? 1 : -1;
              const a = s.f1 * Math.PI * 2 + elapsedSec * orbitDir * (0.35 + s.f3 * 0.25) + settleEase * orbitDir * 0.6;
              const r = (14 + (48 + s.f2 * 10) * settleEase) * effScale;
              const sa = fadeIn * (0.36 + lockPulse * 0.34 * echoTailMask) * (0.62 + 0.38 * Math.sin(elapsedSec * 2.4 + s.f3 * 12));
              const sr = Math.max(1.1, (1.2 + s.f3 * 1.4) * effScale);
              fxG.beginFill(s.isPink ? cPink : cViolet, sa);
              fxG.drawCircle(Math.cos(a) * r, Math.sin(a) * r, sr);
              fxG.endFill();
            }
          } else {
            // Subtle perimeter runic lock halo & converging outer motes strictly on outer ring (r >= 58*effScale, 100% hollow center)
            if (lockPulse > 0.01 && echoTailMask > 0.01) {
              const haloR = Math.max(58, 66 + (1 - lockPulse) * 9) * effScale;
              fxG.lineStyle(Math.max(1.2, 2.2 * effScale), cPink, lockPulse * 0.55 * echoTailMask);
              fxG.drawCircle(0, 0, haloR);
              fxG.lineStyle(0);
            }
            const moteCount = Math.min(10, sparks.length);
            for (let i = 0; i < moteCount; i++) {
              const s = sparks[i];
              const orbitDir = s.isPink ? 1 : -1;
              const a = s.f1 * Math.PI * 2 + elapsedSec * orbitDir * (0.35 + s.f3 * 0.25) - (1 - settleEase) * orbitDir * 0.45;
              const r = Math.max(58, 62 + s.f2 * 10 + (1 - settleEase) * (18 + s.f3 * 16)) * effScale;
              const sa = fadeIn * (0.34 + lockPulse * 0.34 * echoTailMask) * (0.62 + 0.38 * Math.sin(elapsedSec * 2.4 + s.f3 * 12));
              const sr = Math.max(1.1, (1.2 + s.f3 * 1.4) * effScale);
              fxG.beginFill(s.isPink ? cPink : cViolet, sa);
              fxG.drawCircle(Math.cos(a) * r, Math.sin(a) * r, sr);
              fxG.endFill();
            }
          }

          visualState.rotationRad = curRot;
          visualState.echo1RotRad = e1Rot;
          visualState.echo2RotRad = e2Rot;
          visualState.scale = scaleMult;
          checkChoreoNearEnd();
          return;
        }

        if (cMode === "arcane-ward-loop") {
          // Continuous Arcane Ward persistent loop (monotonic rotation — zero wrap jump, 100% hollow center)
          const targetPx = 148 * effScale;
          const baseScale = targetPx / texW;
          rig.x = 0;
          rig.y = 0;

          const curRot = initRotVal + elapsedSec * WARD_OMEGA_MAIN;
          const e1Rot = initE1Val + elapsedSec * WARD_OMEGA_E1;
          const e2Rot = initE2Val + elapsedSec * WARD_OMEGA_E2;
          const angle = p * Math.PI * 2;
          const breath = 1 + 0.024 * Math.sin(angle);

          mainSp.scale.set(baseScale * breath);
          mainSp.rotation = curRot;
          mainSp.alpha = 0.92;
          mainSp.tint = customTint || 0xffffff;

          const cPink = customTint ? brightenHexInt(customTint, 0.22) : 0xf472b6;
          const cViolet = customTint ? darkenHexInt(customTint, 0.82) : 0xa855f7;

          echo1.scale.set(baseScale * (1.025 + 0.02 * Math.sin(angle)));
          echo1.rotation = e1Rot;
          echo1.alpha = 0.28 + 0.07 * Math.sin(angle);
          echo1.tint = cPink;

          if (echo2) {
            echo2.scale.set(baseScale * (1.04 + 0.02 * Math.cos(angle)));
            echo2.rotation = e2Rot;
            echo2.alpha = 0.24 + 0.06 * Math.sin(angle);
            echo2.tint = cViolet;
          }

          // Gentle orbiting perimeter sparks strictly on outer ring (r = 62..72 * effScale, hollow center)
          const moteCount = Math.min(10, sparks.length);
          if (Array.isArray(wardMoteSprites) && wardMoteSprites.length > 0) {
            const count = Math.min(moteCount, wardMoteSprites.length);
            for (let i = 0; i < count; i++) {
              const s = sparks[i];
              const sp = wardMoteSprites[i];
              const orbitDir = s.isPink ? 1 : -1;
              const a = s.f1 * Math.PI * 2 + elapsedSec * orbitDir * (0.35 + s.f3 * 0.25);
              const r = (62 + s.f2 * 10) * effScale;
              const sa = 0.36 + 0.34 * (0.5 + 0.5 * Math.sin(elapsedSec * 2.4 + s.f3 * 12));
              const sr = Math.max(1.3, (1.4 + s.f3 * 1.5) * effScale);
              sp.position.set(Math.cos(a) * r, Math.sin(a) * r);
              sp.scale.set((sr * 2.4) / 24);
              sp.alpha = sa;
              sp.tint = s.isPink ? cPink : cViolet;
            }
          } else {
            for (let i = 0; i < moteCount; i++) {
              const s = sparks[i];
              const orbitDir = s.isPink ? 1 : -1;
              const a = s.f1 * Math.PI * 2 + elapsedSec * orbitDir * (0.35 + s.f3 * 0.25);
              const r = (62 + s.f2 * 10) * effScale;
              const sa = 0.32 + 0.3 * (0.5 + 0.5 * Math.sin(elapsedSec * 2.4 + s.f3 * 12));
              const sr = Math.max(1.1, (1.2 + s.f3 * 1.4) * effScale);
              const sx = Math.cos(a) * r;
              const sy = Math.sin(a) * r;
              fxG.beginFill(s.isPink ? cPink : cViolet, sa);
              fxG.drawCircle(sx, sy, sr);
              fxG.endFill();
              if (s.f2 > 0.6) {
                fxG.beginFill(0xffffff, sa * 0.72);
                fxG.drawCircle(sx, sy, sr * 0.42);
                fxG.endFill();
              }
            }
          }

          visualState.rotationRad = curRot;
          visualState.echo1RotRad = e1Rot;
          visualState.echo2RotRad = e2Rot;
          visualState.scale = breath;
          return;
        }

        if (cMode === "arcane-ward-break") {
          // Continuous Arcane Ward rupture: starts pixel-identical to Loop at p=0.
          // Dalaran Pure Energy dissolves in undulating energy waves, mana mist & round sparks (ZERO crystal shards!).
          const isPureEnergyWard = isPureEnergyWardAsset(
            config.mediaUrl || config.foundryFallbackUrl,
            config.animationId
          );
          const targetPx = 148 * effScale;
          const baseScale = targetPx / texW;

          const inFlash = p < 0.14;
          const flash = inFlash ? Math.sin((p / 0.14) * Math.PI) : Math.max(0, 1 - (p - 0.14) / 0.16) * 0.5;
          const shP = inFlash ? 0 : Math.min(1, (p - 0.14) / 0.86);
          const shEase = Math.pow(shP, 0.52);
          const fade = inFlash ? 1 : Math.pow(Math.max(0, 1 - shP), 1.38);

          if (p < 0.15) {
            const tremEnv = Math.sin((p / 0.15) * Math.PI);
            const tremAmp = (isPureEnergyWard ? 1.7 : 3.2) * effScale * tremEnv;
            rig.x = Math.sin(p * 190) * tremAmp;
            rig.y = Math.cos(p * 230) * tremAmp;
          } else {
            rig.x = 0;
            rig.y = 0;
          }

          const curRot = initRotVal + shEase * 0.34;
          const e1Rot = initE1Val - shEase * 0.58;
          const e2Rot = initE2Val + shEase * 0.72;

          const cWhite = 0xffffff;
          const cPink = customTint ? brightenHexInt(customTint, 0.25) : 0xf472b6;
          const cViolet = customTint ? darkenHexInt(customTint, 0.82) : 0xa855f7;

          if (loopRefSp) {
            const loopTexW =
              loopRefSp.texture?.baseTexture?.valid && loopRefSp.texture.width >= 256 ? loopRefSp.texture.width : 1024;
            const loopBaseScale = targetPx / loopTexW;
            const fractureT = smoothstep(0.06, isPureEnergyWard ? 0.22 : 0.20, p);
            loopRefSp.scale.set(loopBaseScale * (1.0 + 0.12 * shEase));
            loopRefSp.rotation = curRot;
            loopRefSp.alpha = (0.92 + flash * 0.08) * (1 - fractureT) * fade;
            loopRefSp.tint = inFlash && flash > 0.45 ? cWhite : (customTint || 0xffffff);

            mainSp.scale.set(baseScale * (1.0 + (isPureEnergyWard ? 0.48 : 0.44) * shEase));
            mainSp.rotation = curRot;
            mainSp.alpha = (0.92 + flash * 0.08) * fractureT * fade;
            mainSp.tint = inFlash && flash > 0.55 ? cWhite : (customTint || 0xffffff);
          } else {
            mainSp.scale.set(baseScale * (1.0 + (isPureEnergyWard ? 0.48 : 0.44) * shEase));
            mainSp.rotation = curRot;
            mainSp.alpha = (0.92 + flash * 0.08) * fade;
            mainSp.tint = inFlash && flash > 0.55 ? cWhite : (customTint || 0xffffff);
          }

          echo1.scale.set(baseScale * (1.025 + 0.52 * shEase));
          echo1.rotation = e1Rot;
          echo1.alpha = (0.28 + flash * 0.34) * fade;
          echo1.tint = inFlash && flash > 0.5 ? cWhite : cPink;

          if (echo2) {
            echo2.scale.set(baseScale * (1.04 + 0.62 * shEase));
            echo2.rotation = e2Rot;
            echo2.alpha = (0.24 + flash * 0.24) * fade;
            echo2.tint = cViolet;
          }

          // Outward shockwave ring(s) strictly radiating from outer ring
          if (p > 0.08 && fade > 0.01) {
            const ringP = Math.min(1, (p - 0.08) / 0.72);
            const ringR = Math.max(62, 66 + Math.pow(ringP, 0.5) * (isPureEnergyWard ? 50 : 44)) * effScale;
            fxG.lineStyle(Math.max(1.2, 2.8 * effScale * (1 - ringP * 0.65)), cPink, (1 - ringP) * 0.72 * fade);
            fxG.drawCircle(0, 0, ringR);
            if (isPureEnergyWard) {
              const ring2R = Math.max(60, 64 + Math.pow(ringP, 0.68) * 36) * effScale;
              fxG.lineStyle(Math.max(1.0, 2.0 * effScale * (1 - ringP * 0.55)), cViolet, (1 - ringP) * 0.54 * fade);
              fxG.drawCircle(0, 0, ring2R);
            }
            fxG.lineStyle(0);
          }
          const partCount = Math.min(14, sparks.length);
          if (isPureEnergyWard) {
            // Pure ethereal mana mist puffs, flowing wisps & glowing round stardust sparks (ZERO solid shards!)
            for (let i = 0; i < partCount; i++) {
              const s = sparks[i];
              const ang = s.f1 * Math.PI * 2 + shEase * (s.isPink ? 0.38 : -0.34);
              const distR = Math.max(60, 62 + s.f2 * 10 + shEase * (24 + s.f3 * 36)) * effScale;
              const sx = Math.cos(ang) * distR;
              const sy = Math.sin(ang) * distR;
              if (i % 2 === 0) {
                const mistR = Math.max(3.0, (5.0 + s.f3 * 5.8) * effScale * (0.65 + shEase * 0.8));
                fxG.beginFill(s.isPink ? cPink : cViolet, fade * 0.22);
                fxG.drawCircle(sx, sy, mistR);
                fxG.endFill();
              }
              const sr = Math.max(1.1, (1.5 + s.f3 * 1.9) * effScale * (1 - shP * 0.4));
              fxG.beginFill(s.isPink ? cPink : cViolet, fade * 0.86);
              fxG.drawCircle(sx, sy, sr);
              fxG.endFill();
              if (s.f2 > 0.38) {
                fxG.beginFill(cWhite, fade * 0.88);
                fxG.drawCircle(sx, sy, sr * 0.46);
                fxG.endFill();
              }
            }
          } else {
            for (let i = 0; i < partCount; i++) {
              const s = sparks[i];
              const ang = s.f1 * Math.PI * 2 + shEase * (s.isPink ? 0.18 : -0.16);
              const distR = Math.max(62, 62 + s.f2 * 10 + shEase * (26 + s.f3 * 36)) * effScale;
              const sx = Math.cos(ang) * distR;
              const sy = Math.sin(ang) * distR;
              const len = Math.max(1.8, (3.0 + s.f3 * 3.8) * effScale * (1 - shP * 0.45));
              const wid = len * 0.44;
              const ca = Math.cos(ang);
              const sa = Math.sin(ang);
              fxG.beginFill(s.isPink ? cPink : cViolet, fade * 0.88);
              fxG.moveTo(sx + ca * len, sy + sa * len);
              fxG.lineTo(sx - sa * wid, sy + ca * wid);
              fxG.lineTo(sx - ca * len * 0.75, sy - sa * len * 0.75);
              fxG.lineTo(sx + sa * wid, sy - ca * wid);
              fxG.closePath();
              fxG.endFill();
            }
          }

          visualState.rotationRad = curRot;
          visualState.echo1RotRad = e1Rot;
          visualState.echo2RotRad = e2Rot;
          visualState.scale = 1.0 + 0.44 * shEase;
          checkChoreoNearEnd();
          return;
        }

        if (cMode === "dark-explosion") {
          const targetPx = 184 * effScale;
          const baseScale = targetPx / texW;
          rig.x = 0;
          rig.y = 0;

          const cPurple = customTint || 0x9333ea;
          const cMagenta = customTint ? brightenHexInt(customTint, 0.25) : 0xd946ef;

          if (p < 0.09) {
            const ip = p / 0.09;
            mainSp.scale.set(baseScale * (0.46 - 0.2 * ip));
            mainSp.rotation = -ip * 0.32;
            mainSp.alpha = 0.5 + 0.5 * ip;
            mainSp.tint = customTint || 0xffffff;
            echo1.alpha = 0;
            if (echo2) echo2.alpha = 0;
            fxG.lineStyle(Math.max(2, 3.2 * effScale), cMagenta, 0.88 * ip);
            fxG.drawCircle(0, 0, (44 - 24 * ip) * effScale);
            fxG.lineStyle(0);
            return;
          }

          const e = (p - 0.09) / 0.91;
          const expand = Math.pow(e, 0.42);
          const blastFade = e < 0.28 ? 1 : Math.pow(Math.max(0, 1 - (e - 0.28) / 0.72), 1.48);

          mainSp.scale.set(baseScale * (0.3 + 1.06 * expand));
          mainSp.rotation = e * 0.46;
          mainSp.alpha = blastFade;
          mainSp.tint = customTint || 0xffffff;

          const e2 = Math.max(0, (e - 0.05) / 0.95);
          const echoFade = e2 < 0.26 ? 0.62 : Math.pow(Math.max(0, 1 - (e2 - 0.26) / 0.74), 1.35) * 0.62;
          echo1.scale.set(baseScale * (0.36 + 1.12 * Math.pow(e2, 0.46)));
          echo1.rotation = -0.7 - e2 * 0.5;
          echo1.alpha = echoFade;
          echo1.tint = cPurple;

          if (echo2) {
            echo2.scale.set(baseScale * (0.28 + 1.16 * Math.pow(e2, 0.5)));
            echo2.rotation = 0.55 + e2 * 0.38;
            echo2.alpha = echoFade * 0.65;
            echo2.tint = cMagenta;
          }

          const r1 = 90 * effScale * Math.pow(e, 0.46);
          const r2 = 74 * effScale * Math.pow(e2, 0.52);
          fxG.lineStyle(Math.max(1.5, 4 * effScale * (1 - e * 0.65)), cMagenta, blastFade * 0.9);
          fxG.drawCircle(0, 0, r1);
          fxG.lineStyle(Math.max(1.2, 2.6 * effScale * (1 - e2 * 0.65)), cPurple, echoFade * 0.95);
          fxG.drawCircle(0, 0, r2);
          fxG.lineStyle(0);

          for (const s of sparks) {
            const ang = s.f1 * Math.PI * 2 + e * (s.isPink ? 0.24 : -0.2);
            const distR = (16 + Math.pow(e, 0.52) * (68 + s.f2 * 44)) * effScale;
            const sx = Math.cos(ang) * distR;
            const sy = Math.sin(ang) * distR;
            const sa = blastFade * (0.68 + 0.32 * Math.sin(e * 18 + s.f3 * 6));
            const sr = Math.max(1.3, (2.2 + s.f3 * 3.0) * effScale * (1 - e * 0.48));
            fxG.beginFill(s.isPink ? cMagenta : cPurple, sa);
            fxG.drawCircle(sx, sy, sr);
            fxG.endFill();
            if (s.f2 > 0.6) {
              fxG.beginFill(0xf5d0fe, sa * 0.88);
              fxG.drawCircle(sx, sy, sr * 0.42);
              fxG.endFill();
            }
          }
          return;
        }

        if (cMode === "shadow-hands") {
          const coneLen = Math.max(115 * scaleGridFactor, isStretch && dist > 12 ? dist : 210 * scaleGridFactor) * userScale;
          rig.x = 0;
          rig.y = 0;

          const cPurple = customTint || 0x9333ea;
          const cMagenta = customTint ? brightenHexInt(customTint, 0.28) : 0xd946ef;
          const cCore = customTint ? brightenHexInt(customTint, 0.65) : 0xf5d0fe;

          const surge = Math.min(1, p / 0.28);
          const surgeEase = 1 - Math.pow(1 - surge, 3);
          const fade = p < 0.65 ? 1 : Math.pow(Math.max(0, 1 - (p - 0.65) / 0.35), 1.45);
          const breathe = 0.96 + 0.05 * Math.sin(p * Math.PI * 7);

          const baseConeSc = coneLen / (texW * 0.785);
          const sx = baseConeSc * (0.16 + 0.84 * surgeEase);
          const sy = baseConeSc * (0.28 + 0.72 * surgeEase) * breathe;

          mainSp.position.set(0, 0);
          mainSp.rotation = 0;
          mainSp.scale.set(sx, sy);
          mainSp.alpha = (p < 0.06 ? p / 0.06 : 1) * fade * 0.94;
          mainSp.tint = customTint || 0xffffff;

          echo1.position.set(0, 0);
          echo1.rotation = Math.sin(p * 14) * 0.025;
          echo1.scale.set(sx * 1.04, sy * 1.08);
          echo1.alpha = fade * 0.56 * surgeEase;
          echo1.tint = cPurple;

          if (echo2) {
            echo2.position.set(0, 0);
            echo2.rotation = -Math.sin(p * 11) * 0.03;
            echo2.scale.set(sx * 0.96, sy * 1.14);
            echo2.alpha = fade * 0.38 * surgeEase;
            echo2.tint = cMagenta;
          }

          if (shadowHandsRig) {
            const clawTexW =
              shadowHandsRig[0]?.clawSp?.texture?.baseTexture?.valid && shadowHandsRig[0].clawSp.texture.width >= 64
                ? shadowHandsRig[0].clawSp.texture.width
                : 1024;
            for (const h of shadowHandsRig) {
              const hp = Math.max(0, Math.min(1, (p - h.delay) / Math.max(0.2, 0.88 - h.delay)));
              if (hp <= 0.001) {
                h.clawSp.alpha = 0;
                h.glowSp.alpha = 0;
                continue;
              }
              const lunge = hp < 0.34 ? 1 - Math.pow(1 - hp / 0.34, 3) : 1;
              const recoil = hp > 0.58 ? (hp - 0.58) / 0.42 : 0;
              const graspPulse = hp >= 0.34 && hp <= 0.68 ? Math.sin(((hp - 0.34) / 0.34) * Math.PI) : 0;
              const handFade = hp < 0.1 ? hp / 0.1 : hp < 0.62 ? 1 : Math.pow(Math.max(0, 1 - (hp - 0.62) / 0.38), 1.45);

              const sway = Math.sin(hp * Math.PI * 4.2 + h.phase) * 0.065;
              const curAng = h.ang + sway;
              const travelDist = coneLen * (0.06 + (0.48 * lunge - 0.08 * recoil) * h.reach);
              const handPx = coneLen * (0.58 + 0.16 * lunge + 0.08 * graspPulse) * h.scaleMult;
              const scX = (handPx / (clawTexW * 0.82)) * (1 + 0.08 * graspPulse);
              const scY = (handPx / (clawTexW * 0.82)) * (1 - 0.06 * graspPulse) * h.flipY;

              const hx = Math.cos(curAng) * travelDist;
              const hy = Math.sin(curAng) * travelDist;

              h.clawSp.position.set(hx, hy);
              h.clawSp.rotation = curAng;
              h.clawSp.scale.set(scX, scY);
              h.clawSp.alpha = handFade * 0.98;
              h.clawSp.tint = customTint || 0xffffff;

              h.glowSp.position.set(hx, hy);
              h.glowSp.rotation = curAng;
              h.glowSp.scale.set(scX * 1.07, scY * 1.09);
              h.glowSp.alpha = handFade * (0.46 + 0.32 * graspPulse);
              h.glowSp.tint = cMagenta;
            }
          }

          const muzzleR = (16 + 20 * surgeEase) * effScale;
          fxG.beginFill(cPurple, 0.32 * fade * (1 - p * 0.4));
          fxG.drawCircle(0, 0, muzzleR);
          fxG.endFill();
          fxG.beginFill(cCore, 0.72 * fade * (1 - p * 0.55));
          fxG.drawCircle(0, 0, muzzleR * 0.38);
          fxG.endFill();

          for (const s of sparks) {
            const ang = (s.f1 * 2 - 1) * 0.52 + Math.sin(p * 8 + s.f3 * 6) * 0.04;
            const frac = Math.min(1, s.f2 * 0.32 + Math.pow(p, 0.62) * (0.85 + s.f3 * 0.45));
            const rDist = coneLen * (0.08 + frac * 0.98);
            const sxPos = Math.cos(ang) * rDist;
            const syPos = Math.sin(ang) * rDist;
            const sa = fade * (0.55 + 0.45 * Math.sin(p * 18 + s.f3 * 8)) * (1 - frac * 0.35);
            const sr = Math.max(1.3, (1.8 + s.f3 * 2.6) * effScale * (1 - p * 0.35));
            fxG.beginFill(s.isPink ? cMagenta : cPurple, sa * 0.92);
            fxG.drawCircle(sxPos, syPos, sr);
            fxG.endFill();
            if (s.f2 > 0.62) {
              fxG.beginFill(cCore, sa * 0.88);
              fxG.drawCircle(sxPos, syPos, sr * 0.45);
              fxG.endFill();
            }
          }
          return;
        }

        if (cMode === "shadow-claw") {
          const reachLen = Math.max(115 * scaleGridFactor, isStretch && dist > 12 ? dist : 185 * scaleGridFactor) * userScale;
          rig.x = 0;
          rig.y = 0;

          const cPurple = customTint || 0x9333ea;
          const cMagenta = customTint ? brightenHexInt(customTint, 0.28) : 0xd946ef;
          const cCore = customTint ? brightenHexInt(customTint, 0.65) : 0xf5d0fe;

          const lunge = p < 0.34 ? 1 - Math.pow(1 - p / 0.34, 3) : 1;
          const grasp = p >= 0.34 && p <= 0.68 ? Math.sin(((p - 0.34) / 0.34) * Math.PI) : 0;
          const fade = p < 0.08 ? p / 0.08 : p < 0.64 ? 1 : Math.pow(Math.max(0, 1 - (p - 0.64) / 0.36), 1.45);

          const sx = (reachLen / (texW * 0.82)) * (0.25 + 0.78 * lunge + 0.07 * grasp);
          const sy = (Math.min(reachLen * 0.88, 175 * effScale) / (texW * 0.56)) * (0.65 + 0.35 * lunge) * (1 - 0.06 * grasp);

          mainSp.position.set(0, 0);
          mainSp.rotation = Math.sin(p * Math.PI * 3) * 0.04;
          mainSp.scale.set(sx, sy);
          mainSp.alpha = fade * 0.98;
          mainSp.tint = customTint || 0xffffff;

          echo1.position.set(-reachLen * 0.05 * (1 - lunge), 0);
          echo1.rotation = -Math.sin(p * Math.PI * 3) * 0.05;
          echo1.scale.set(sx * 1.06, sy * 1.12);
          echo1.alpha = fade * (0.52 + 0.28 * grasp);
          echo1.tint = cPurple;

          if (echo2) {
            echo2.position.set(reachLen * 0.03 * grasp, 0);
            echo2.rotation = 0;
            echo2.scale.set(sx * 1.02, sy * 1.16);
            echo2.alpha = fade * (0.35 + 0.3 * grasp);
            echo2.tint = cMagenta;
          }

          const tipX = reachLen * (0.25 + 0.75 * lunge);
          if (p > 0.24) {
            const impP = Math.min(1, (p - 0.24) / 0.76);
            const impFade = Math.pow(Math.max(0, 1 - impP), 1.4);
            fxG.lineStyle(Math.max(1.5, 3.2 * effScale * impFade), cMagenta, impFade * 0.88);
            fxG.drawCircle(tipX, 0, (18 + 46 * Math.pow(impP, 0.5)) * effScale);
            fxG.lineStyle(0);
          }

          for (const s of sparks) {
            const frac = (s.f1 * 0.5 + p * (0.7 + s.f2 * 0.5)) % 1;
            const sxPos = tipX * frac;
            const syPos = (s.f2 * 2 - 1) * (32 * effScale) * (0.4 + 0.6 * frac);
            const sr = Math.max(1.3, (1.8 + s.f3 * 2.4) * effScale * (1 - p * 0.4));
            fxG.beginFill(s.isPink ? cMagenta : cPurple, fade * 0.9);
            fxG.drawCircle(sxPos, syPos, sr);
            fxG.endFill();
            if (s.f2 > 0.65) {
              fxG.beginFill(cCore, fade * 0.85);
              fxG.drawCircle(sxPos, syPos, sr * 0.45);
              fxG.endFill();
            }
          }
          return;
        }

        if (cMode === "spectral-ray") {
          const beamLen = Math.max(85 * scaleGridFactor, isStretch ? dist : 185 * scaleGridFactor);
          rig.x = 0;
          rig.y = 0;

          const cCyan = customTint || 0x38bdf8;
          const cGold = customTint ? brightenHexInt(customTint, 0.4) : 0xfde047;
          const ringW =
            spectralHd?.originRingOuter?.texture?.baseTexture?.valid && spectralHd.originRingOuter.texture.width >= 64
              ? spectralHd.originRingOuter.texture.width
              : 1024;
          const sparkW =
            spectralHd?.originCoreSp?.texture?.baseTexture?.valid && spectralHd.originCoreSp.texture.width >= 64
              ? spectralHd.originCoreSp.texture.width
              : 1024;

          if (p < 0.32) {
            const cp = p / 0.32;
            mainSp.alpha = 0;
            echo1.alpha = 0;
            if (echo2) echo2.alpha = 0;

            if (spectralHd) {
              const {
                originRingOuter,
                originRingInner,
                impactRingOuter,
                impactRingInner,
                originCoreSp,
                impactCoreSp,
                sparkSprites
              } = spectralHd;
              const ringPx = (78 - 30 * Math.pow(cp, 0.85)) * effScale;
              originRingOuter.position.set(0, 0);
              originRingOuter.scale.set(ringPx / ringW);
              originRingOuter.rotation = cp * 2.1;
              originRingOuter.alpha = Math.min(1, cp * 1.4) * 0.92;
              originRingOuter.tint = customTint || 0xffffff;

              originRingInner.position.set(0, 0);
              originRingInner.scale.set((ringPx * 0.64) / ringW);
              originRingInner.rotation = -cp * 3.1;
              originRingInner.alpha = Math.min(1, cp * 1.3) * 0.85;
              originRingInner.tint = cGold;

              impactRingOuter.alpha = 0;
              impactRingInner.alpha = 0;
              impactCoreSp.alpha = 0;

              const corePx = (16 + 38 * Math.pow(cp, 0.72)) * effScale;
              originCoreSp.position.set(0, 0);
              originCoreSp.scale.set(corePx / sparkW);
              originCoreSp.rotation = cp * 1.25;
              originCoreSp.alpha = Math.min(1, cp * 1.35);
              originCoreSp.tint = customTint ? brightenHexInt(customTint, 0.5) : 0xffffff;

              for (let i = 0; i < sparkSprites.length; i++) {
                const sp = sparkSprites[i];
                const s = sparks[i % sparks.length];
                const ang = s.f1 * Math.PI * 2 + cp * 2.1;
                const rad = (58 * (1 - cp) + 6) * (0.65 + s.f2 * 0.55) * effScale;
                const spPx = (14 + s.f3 * 16) * effScale * (0.55 + 0.55 * cp);
                sp.position.set(Math.cos(ang) * rad, Math.sin(ang) * rad);
                sp.scale.set(spPx / sparkW);
                sp.rotation = ang + cp * 3.0;
                sp.alpha = Math.min(1, cp * 1.35) * 0.92;
                sp.tint = s.isPink ? cGold : cCyan;
              }
            }
            return;
          }

          const bp = (p - 0.32) / 0.68;
          const shootFrac = Math.min(1, bp / 0.22);
          const curLen = beamLen * Math.pow(shootFrac, 0.55);
          const fade = bp < 0.45 ? 1 : Math.pow(Math.max(0, 1 - (bp - 0.45) / 0.55), 1.45);
          const pulse = 0.88 + 0.14 * Math.sin(bp * Math.PI * 10);

          const sx = curLen / texW;
          const sy = ((118 * effScale) / texW) * pulse;
          mainSp.position.set(0, 0);
          mainSp.scale.set(sx, sy);
          mainSp.alpha = fade;
          mainSp.tint = customTint || 0xffffff;

          echo1.position.set(0, 0);
          echo1.scale.set(sx * 1.02, sy * 1.25);
          echo1.alpha = fade * 0.62;
          echo1.tint = cCyan;

          if (echo2) {
            echo2.position.set(0, 0);
            echo2.scale.set(sx * 0.98, sy * 0.72);
            echo2.alpha = fade * 0.72;
            echo2.tint = cGold;
          }

          if (spectralHd) {
            const {
              originRingOuter,
              originRingInner,
              impactRingOuter,
              impactRingInner,
              originCoreSp,
              impactCoreSp,
              sparkSprites
            } = spectralHd;
            const origPx = (58 + 26 * Math.pow(bp, 0.55)) * effScale;
            originRingOuter.position.set(0, 0);
            originRingOuter.scale.set(origPx / ringW);
            originRingOuter.rotation = 2.1 + bp * 2.2;
            originRingOuter.alpha = fade * 0.88;
            originRingOuter.tint = customTint || 0xffffff;

            originRingInner.position.set(0, 0);
            originRingInner.scale.set((origPx * 0.62) / ringW);
            originRingInner.rotation = -3.1 - bp * 3.0;
            originRingInner.alpha = fade * 0.8;
            originRingInner.tint = cGold;

            const impExpand = Math.pow(shootFrac, 0.45) * (0.55 + 0.68 * Math.pow(bp, 0.5));
            const impPx = 92 * effScale * impExpand;
            impactRingOuter.position.set(curLen, 0);
            impactRingOuter.scale.set(impPx / ringW);
            impactRingOuter.rotation = -bp * 2.4;
            impactRingOuter.alpha = shootFrac * fade * 0.94;
            impactRingOuter.tint = customTint || 0xffffff;

            impactRingInner.position.set(curLen, 0);
            impactRingInner.scale.set((impPx * 0.65) / ringW);
            impactRingInner.rotation = bp * 3.4;
            impactRingInner.alpha = shootFrac * fade * 0.85;
            impactRingInner.tint = cCyan;

            originCoreSp.position.set(0, 0);
            originCoreSp.scale.set((44 * effScale * pulse) / sparkW);
            originCoreSp.rotation = bp * 2.6;
            originCoreSp.alpha = fade * 0.95;
            originCoreSp.tint = 0xffffff;

            impactCoreSp.position.set(curLen, 0);
            impactCoreSp.scale.set((58 * effScale * pulse * shootFrac) / sparkW);
            impactCoreSp.rotation = -bp * 3.1;
            impactCoreSp.alpha = shootFrac * fade;
            impactCoreSp.tint = 0xffffff;

            for (let i = 0; i < sparkSprites.length; i++) {
              const sp = sparkSprites[i];
              const s = sparks[i % sparks.length];
              const spPx = (14 + s.f3 * 16) * effScale * (0.65 + 0.35 * fade);
              if (i < 10) {
                const frac = (s.f1 + bp * (0.95 + s.f2 * 0.7)) % 1;
                const px = curLen * frac;
                const py = Math.sin(frac * 14 + s.f3 * 8) * (18 * effScale);
                sp.position.set(px, py);
                sp.scale.set(spPx / sparkW);
                sp.rotation = bp * 5 + s.f1 * 6;
                sp.alpha = fade * 0.92;
                sp.tint = s.isPink ? cGold : cCyan;
              } else if (i < 14) {
                const ang = s.f1 * Math.PI * 2 + bp * 1.4;
                const rr = (12 + Math.pow(bp, 0.55) * (34 + s.f2 * 22)) * effScale;
                sp.position.set(Math.cos(ang) * rr, Math.sin(ang) * rr);
                sp.scale.set((spPx * 0.92) / sparkW);
                sp.rotation = ang + bp * 3;
                sp.alpha = fade * 0.88;
                sp.tint = s.isPink ? cGold : cCyan;
              } else {
                const ang = s.f1 * Math.PI * 2 - bp * 1.6;
                const rr = (10 + Math.pow(bp, 0.5) * (44 + s.f2 * 28)) * effScale;
                sp.position.set(curLen + Math.cos(ang) * rr, Math.sin(ang) * rr);
                sp.scale.set((spPx * 1.1) / sparkW);
                sp.rotation = ang - bp * 3.5;
                sp.alpha = shootFrac * fade * 0.94;
                sp.tint = s.isPink ? cGold : cCyan;
              }
            }
          }
          return;
        }

        if (cMode === "abyssal-smash") {
          const targetPx = 175 * effScale;
          const baseScale = targetPx / texW;
          rig.x = 0;
          rig.y = 0;

          const cAqua = customTint || 0x2dd4bf;
          const cViolet = customTint ? darkenHexInt(customTint, 0.7) : 0x7c3aed;
          const cCyan = customTint ? brightenHexInt(customTint, 0.45) : 0x67e8f9;

          const expand = Math.pow(p, 0.42);
          const fade = p < 0.28 ? 1 : Math.pow(Math.max(0, 1 - (p - 0.28) / 0.72), 1.45);

          mainSp.scale.set(baseScale * (0.24 + 1.02 * expand));
          mainSp.rotation = p * 0.35;
          mainSp.alpha = (p < 0.06 ? p / 0.06 : 1) * fade;
          mainSp.tint = customTint || 0xffffff;

          const p2 = Math.max(0, (p - 0.05) / 0.95);
          echo1.scale.set(baseScale * (0.3 + 1.08 * Math.pow(p2, 0.48)));
          echo1.rotation = -0.55 - p2 * 0.42;
          echo1.alpha = fade * 0.6;
          echo1.tint = cAqua;

          const r1 = 84 * effScale * Math.pow(p, 0.48);
          const r2 = 64 * effScale * Math.pow(p2, 0.55);
          fxG.lineStyle(Math.max(1.6, 3.8 * effScale * (1 - p * 0.6)), cCyan, fade * 0.9);
          fxG.drawCircle(0, 0, r1);
          fxG.lineStyle(Math.max(1.2, 2.4 * effScale * (1 - p2 * 0.6)), cViolet, fade * 0.75);
          fxG.drawCircle(0, 0, r2);
          fxG.lineStyle(0);

          for (const s of sparks) {
            const ang = s.f1 * Math.PI * 2 + p * (s.isPink ? 0.16 : -0.14);
            const distR = (12 + Math.pow(p, 0.52) * (62 + s.f2 * 44)) * effScale;
            const sx = Math.cos(ang) * distR;
            const sy = Math.sin(ang) * distR;
            const sr = Math.max(1.5, (2.4 + s.f3 * 3.4) * effScale * (1 - p * 0.42));
            fxG.beginFill(s.isPink ? cAqua : cViolet, fade * 0.9);
            fxG.drawCircle(sx, sy, sr);
            fxG.endFill();
            if (s.f2 > 0.5) {
              fxG.beginFill(0xe0f2fe, fade * 0.85);
              fxG.drawCircle(sx - sr * 0.22, sy - sr * 0.22, sr * 0.36);
              fxG.endFill();
            }
          }
          return;
        }
      }

      if (sprite) {
        if (videoEl) {
          if (!sharedVideoActive) {
            if (!videoReady && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
              bindVideoTexture();
            }
            if (videoReady && videoBaseTex && videoEl.readyState >= 2) {
              const curT = videoEl.currentTime;
              const elapsedUpload = nowMs - lastVideoUploadMs;
              const frameChanged = videoHasNewFrame || Math.abs(curT - lastUploadedVideoTime) > 0.001;
              if (frameChanged && (lastUploadedVideoTime < 0 || elapsedUpload >= videoMinIntervalMs * 0.85)) {
                videoHasNewFrame = false;
                lastUploadedVideoTime = curT;
                lastVideoUploadMs = nowMs;
                videoBaseTex.update();
              }
            }
          }
          const moveT =
            videoEl.duration > 0 && Number.isFinite(videoEl.duration)
              ? Math.min(1, Math.max(0, videoEl.currentTime / videoEl.duration))
              : 0;
          applyHolderPos(moveT);
          syncLocalSpriteScale();
          if (!isLoop && !fadingOut && safeNearEndLeadMs > 0 && videoEl.duration > 0 && Number.isFinite(videoEl.duration)) {
            const rate = Math.max(0.2, Number(videoEl.playbackRate || effSpeed) || effSpeed);
            const remMs = ((videoEl.duration - videoEl.currentTime) / rate) * 1000;
            if (remMs <= safeNearEndLeadMs) fireNearEndOnce();
          }
          if (!isLoop && !fadingOut && videoEl.ended) {
            fireNearEndOnce();
            if (!destroyed && !fadingOut) {
              fireCompleteOnce();
              destroyNow();
            }
          } else if (!videoReady && !fadingOut && elapsedSec > 12) {
            destroyNow();
          }
        } else {
          const imgDur = baseDurationSec * 1.4;
          const normT = elapsedSec / imgDur;
          if (!isLoop && !fadingOut && normT >= 1) {
            fireNearEndOnce();
            if (!destroyed && !fadingOut) {
              fireCompleteOnce();
              destroyNow();
            }
            return;
          }
          const moveT = isLoop ? normT % 1 : Math.min(1, normT);
          applyHolderPos(moveT);
          syncLocalSpriteScale();
          if (isLoop) {
            const pulse = 0.96 + 0.04 * Math.sin(elapsedSec * 3.2);
            sprite.scale.x *= pulse;
            sprite.scale.y *= pulse;
          } else if (!fadingOut && safeNearEndLeadMs > 0) {
            const remMs = ((imgDur - elapsedSec) / effSpeed) * 1000;
            if (remMs <= safeNearEndLeadMs) fireNearEndOnce();
          }
        }
        return;
      }

      if (graphics) {
        const normT = elapsedSec / baseDurationSec;
        if (!isLoop && !fadingOut && normT >= 1) {
          fireNearEndOnce();
          if (!destroyed && !fadingOut) {
            fireCompleteOnce();
            destroyNow();
          }
          return;
        }
        const cycleT = isLoop ? normT % 1 : Math.min(1, normT);
        applyHolderPos(cycleT);
        const t = isLoop ? (normT * 0.65) % 1 : Math.min(1, normT);
        this._drawProceduralFrame(
          graphics,
          isStretch ? "trail" : "area",
          style,
          t,
          Math.max(dist, 90),
          effScale,
          colorInt,
          coreColor,
          darkColor,
          isLoop
        );
        if (!isLoop && !fadingOut && safeNearEndLeadMs > 0) {
          const remMs = ((baseDurationSec - elapsedSec) / effSpeed) * 1000;
          if (remMs <= safeNearEndLeadMs) fireNearEndOnce();
        }
      }
    };

    const getDurationMs = () => {
      if (videoEl && videoEl.duration > 0 && Number.isFinite(videoEl.duration)) {
        const rate = Math.max(0.2, Number(videoEl.playbackRate || effSpeed) || effSpeed);
        return Math.round((videoEl.duration / rate) * 1000);
      }
      if (sprite && !videoEl) {
        return Math.round(((baseDurationSec * 1.4) / effSpeed) * 1000);
      }
      return Math.round((baseDurationSec / effSpeed) * 1000);
    };

    centralVfxTicker.add(onTick);
    handle = {
      stop,
      loopGroupKey,
      casterActorId: actorId || "",
      targetActorId: targetActorId || "",
      targetTokenId: targetTokenId || "",
      itemSlug: itemSlug || "",
      isPerTarget: Boolean(config.followTarget || config.applyToAffectedTokens),
      getVisualState: () => ({ ...visualState, isReady, destroyed }),
      getDurationMs,
      isFadingOut: () => fadingOut
    };
    if (isLoop && loopGroupKey) {
      const list = this._activeLoops.get(loopGroupKey) || [];
      list.push(handle);
      this._activeLoops.set(loopGroupKey, list);
    } else if (!isLoop) {
      vfxBurstScheduler.registerActiveOneshot(handle);
    }
    onTick(1, null, typeof performance !== "undefined" ? performance.now() : Date.now());
    if (!destroyed) {
      if (choreo) {
        const bt = choreo.mainSp?.texture?.baseTexture;
        if (bt?.valid || typeof bt?.once !== "function") {
          markReadyOnce();
        } else {
          bt.once("loaded", markReadyOnce);
          bt.once("error", markReadyOnce);
        }
      } else if (sprite && !videoEl) {
        const bt = sprite.texture?.baseTexture;
        if (bt?.valid || typeof bt?.once !== "function") {
          markReadyOnce();
        } else {
          bt.once("loaded", markReadyOnce);
          bt.once("error", markReadyOnce);
        }
      } else if (graphics) {
        markReadyOnce();
      }
    }
    return handle;
  }

  static _drawProceduralFrame(g, channel, style, t, dist, scale, colorInt, coreColor, darkColor, isLoop) {
    g.clear();
    const fade = isLoop ? 1 : t < 0.78 ? 1 : Math.max(0, (1 - t) / 0.22);
    const w = Math.max(10, 18 * scale);

    if (channel === "trail") {
      if (style === "lightning") {
        const segs = Math.max(8, Math.round(dist / 26));
        const seed = Math.floor(t * 18);
        for (let p = 0; p < 2; p++) {
          g.lineStyle(p === 0 ? w * 0.55 : w * 0.2, p === 0 ? colorInt : coreColor, (p === 0 ? 0.45 : 0.95) * fade);
          g.moveTo(0, 0);
          for (let i = 1; i < segs; i++) {
            const hash = Math.sin(i * 12.9898 + seed * 78.233 + p * 19.1) * 43758.5453;
            g.lineTo((dist * i) / segs, ((hash - Math.floor(hash)) * 2 - 1) * 18 * scale);
          }
          g.lineTo(dist, 0);
        }
        return;
      }
      if (style === "cone") {
        const coneLen = Math.max(dist, 120 * scale) * Math.min(1, t * 1.45);
        const halfA = Math.PI / 6.2;
        g.beginFill(colorInt, 0.24 * fade);
        g.moveTo(0, 0);
        g.lineTo(Math.cos(-halfA) * coneLen, Math.sin(-halfA) * coneLen);
        g.arc(0, 0, coneLen, -halfA, halfA);
        g.lineTo(0, 0);
        g.endFill();
        return;
      }
      if (style === "beam" || style === "beam-shadow" || style === "beam-frost" || style === "thread") {
        const beamLen = dist * Math.min(1, t * 3.2);
        const pulse = 0.8 + 0.2 * Math.sin(t * Math.PI * 6);
        g.lineStyle(w * 1.1 * pulse, colorInt, 0.28 * fade);
        g.moveTo(0, 0);
        g.lineTo(beamLen, 0);
        g.lineStyle(w * 0.48 * pulse, style === "beam-shadow" ? darkColor : colorInt, 0.75 * fade);
        g.moveTo(0, 0);
        g.lineTo(beamLen, 0);
        g.lineStyle(w * 0.2, coreColor, 0.95 * fade);
        g.moveTo(0, 0);
        g.lineTo(beamLen, 0);
        return;
      }
      if (style === "slash" || style === "claw") {
        const count = style === "claw" ? 3 : 1;
        for (let i = 0; i < count; i++) {
          const off = (i - (count - 1) / 2) * 11 * scale;
          g.lineStyle(w * (style === "claw" ? 0.3 : 0.65), colorInt, 0.8 * fade);
          g.arc(dist * 0.85, off, 42 * scale, -1.5 + t * 0.5, 1.3);
        }
        return;
      }
      // Bolt / Firebolt / Missile / Tentacle
      const headX = dist * Math.min(1, t * 1.15);
      const tailX = Math.max(0, headX - Math.min(headX, Math.max(46, dist * 0.38) * scale));
      g.lineStyle(w * 0.85, colorInt, 0.35 * fade);
      g.moveTo(tailX, 0);
      g.lineTo(headX, 0);
      g.lineStyle(w * 0.38, coreColor, 0.9 * fade);
      g.moveTo(tailX + (headX - tailX) * 0.3, 0);
      g.lineTo(headX, 0);
      g.lineStyle(0);
      g.beginFill(coreColor, 0.95 * fade);
      g.drawCircle(headX, 0, w * 0.42);
      g.endFill();
      return;
    }

    // Area / On-Token / Aura procedural rendering
    const baseR = 46 * scale;
    const angle = t * Math.PI * 2;
    const expand = isLoop ? 0.94 + 0.06 * Math.sin(angle * 2) : Math.pow(Math.min(1, t), 0.55);
    const R = baseR * expand;

    g.beginFill(colorInt, (isLoop ? 0.16 : 0.24) * fade);
    g.drawCircle(0, 0, R);
    g.endFill();

    g.lineStyle(Math.max(2, 3.2 * scale), coreColor, 0.88 * fade);
    g.drawCircle(0, 0, R);
    g.lineStyle(Math.max(1.4, 2.2 * scale), colorInt, 0.62 * fade);
    g.drawCircle(0, 0, R * 0.72);

    const orbs = style === "mirror-shards" ? 3 : style === "shield-dome" ? 6 : 8;
    for (let i = 0; i < orbs; i++) {
      const a = angle + (i / orbs) * Math.PI * 2;
      g.lineStyle(0);
      g.beginFill(i % 2 === 0 ? coreColor : colorInt, 0.86 * fade);
      g.drawCircle(Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.78, Math.max(3, 4.5 * scale));
      g.endFill();
    }
  }
}

applyStaticMixins(CoriaWorkshopVfx, [
  VfxPlaybackAndLoopsMixin
]);

globalThis.CoriaWorkshopVfx = CoriaWorkshopVfx;
