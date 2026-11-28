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

const MODULE_ID = "altarion-aitusa";
const SOCKET_NAME = `module.${MODULE_ID}`;
const DEFAULT_WORKSHOP_URL = "https://coriaworkshop.com";

function normalizeKey(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function resolveCharacterKey(actor) {
  if (!actor || isIgnoredBackupActor(actor)) return null;
  const norm = String(actor.name || "").trim().toLowerCase();
  if (norm === "altarion" || norm === "altarion talendris" || norm.startsWith("altarion ")) return "altarion";
  if (norm === "aitusa" || norm.startsWith("aitusa ")) return "aitusa";
  if (norm === "flinn" || norm === "flinn encantor" || norm.startsWith("flinn ")) return "flinn";
  if (norm === "parva" || norm.startsWith("parva ")) return "parva";
  if (norm === "kyrion" || norm.startsWith("kyrion ")) return "kyrion";
  return null;
}

function hexToPixiInt(hexStr, fallback = 0x60a5fa) {
  const clean = String(hexStr || "").trim().replace(/^#/, "");
  return /^[0-9a-fA-F]{6}$/.test(clean) ? parseInt(clean, 16) : fallback;
}

function brightenHexInt(hexInt, factor = 0.45) {
  const r = Math.min(255, Math.round(((hexInt >> 16) & 255) + (255 - ((hexInt >> 16) & 255)) * factor));
  const g = Math.min(255, Math.round(((hexInt >> 8) & 255) + (255 - ((hexInt >> 8) & 255)) * factor));
  const b = Math.min(255, Math.round((hexInt & 255) + (255 - (hexInt & 255)) * factor));
  return (r << 16) | (g << 8) | b;
}

function darkenHexInt(hexInt, factor = 0.5) {
  const r = Math.max(0, Math.round(((hexInt >> 16) & 255) * factor));
  const g = Math.max(0, Math.round(((hexInt >> 8) & 255) * factor));
  const b = Math.max(0, Math.round((hexInt & 255) * factor));
  return (r << 16) | (g << 8) | b;
}

function getDefaultStyleColor(style) {
  switch (style) {
    case "firebolt":
    case "explosion":
      return 0xf97316;
    case "beam-shadow":
    case "spirits-necrotic":
    case "shadow-tendrils":
    case "runic-curse":
      return 0xa855f7;
    case "beam-frost":
    case "frost-wave":
      return 0x67e8f9;
    case "spirits-radiant":
    case "halo":
      return 0xfde047;
    case "healing":
    case "wind-rings":
      return 0x4ade80;
    case "tentacle":
      return 0x2dd4bf;
    case "smoke-blur":
      return 0x94a3b8;
    case "thread":
      return 0xe2e8f0;
    case "missile":
      return 0xc084fc;
    default:
      return 0x60a5fa;
  }
}

export class CoriaWorkshopVfx {
  static _initialized = false;
  static _cache = null; // { worldId, characters: { [charKey]: { [itemKey]: config } } }
  static _vfxLayer = null;
  static _activeLoops = new Map(); // key -> Array<handle>
  static _recentTriggers = new Map(); // dedupe key -> timestamp
  static _recentActivityByActor = new Map(); // actorId -> { item, activity, ts }

  static init() {
    if (this._initialized) return;
    this._initialized = true;
    globalThis.CoriaWorkshopVfx = this;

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
    try {
      const val = String(game.settings.get(MODULE_ID, "workshopUrl") || "").trim();
      return (val || DEFAULT_WORKSHOP_URL).replace(/\/+$/, "");
    } catch (_e) {
      return DEFAULT_WORKSHOP_URL;
    }
  }

  static resolveMediaUrl(rawUrl) {
    const s = String(rawUrl || "").trim();
    if (!s) return null;
    if (/^https?:\/\//i.test(s)) return s;
    if (s.startsWith("/foundry-assets/altarion-aitusa/")) {
      return `modules/altarion-aitusa/${s.slice("/foundry-assets/altarion-aitusa/".length)}`;
    }
    if (s.startsWith("/foundry-assets/dnd5e-animations/")) {
      return `modules/dnd5e-animations-master/${s.slice("/foundry-assets/dnd5e-animations/".length)}`;
    }
    if (s.startsWith("/foundry-assets/jb2a/")) {
      const modId = game.modules?.has("JB2A_DnD5e") ? "JB2A_DnD5e" : "jb2a_patreon";
      return `modules/${modId}/${s.slice("/foundry-assets/jb2a/".length)}`;
    }
    if (s.startsWith("/")) {
      return `${this.getWorkshopBaseUrl()}${s}`;
    }
    return s;
  }

  static async refreshCache({ notify = false } = {}) {
    const worldId = game.world?.id || "curated-default";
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
            this._cache = data;
            if (notify) {
              ui.notifications?.info?.(
                `[Coria Workshop VFX] Animações atualizadas para o world "${worldId}"!`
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
            this._cache = fallbackData;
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
   * Lookup configured `{ trail, area, variantKey }` for a specific character's item instance & optional runtime variant.
   */
  static resolveItemVfxConfig(actor, item, variantHint = "") {
    if (!this._cache?.characters || !actor || !item) return null;
    const charKey = resolveCharacterKey(actor);
    if (!charKey) return null;

    const charBucket = this._cache.characters[charKey];
    if (!charBucket || typeof charBucket !== "object") return null;

    const itemName = String(item.name || "").trim();
    const normName = normalizeKey(itemName);
    const idBoundKey = item.id ? normalizeKey(`${itemName}-${item.id}`) : "";

    let itemRecord =
      (idBoundKey && charBucket[idBoundKey]) ||
      charBucket[normName] ||
      Object.values(charBucket).find(
        rec =>
          (item.id && rec?.foundryId === item.id) ||
          rec?.normalizedNameKey === normName ||
          normalizeKey(rec?.itemName) === normName
      ) ||
      null;

    if (!itemRecord?.variants) return null;

    const vHint = normalizeKey(variantHint || this.detectRuntimeVariant(actor, item));
    let chosenVariant =
      (vHint && itemRecord.variants[vHint]) ||
      itemRecord.variants.default ||
      Object.values(itemRecord.variants).find(v => v?.trail?.animationId || v?.area?.animationId) ||
      null;

    if (!chosenVariant || (!chosenVariant.trail?.animationId && !chosenVariant.area?.animationId)) {
      return null;
    }

    return {
      charKey,
      itemKey: itemRecord.itemKey || normName,
      itemName,
      variantKey: chosenVariant.variantKey || vHint || "default",
      trail: chosenVariant.trail || null,
      area: chosenVariant.area || null
    };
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
    if (this._vfxLayer && !this._vfxLayer.destroyed && this._vfxLayer.parent) {
      return this._vfxLayer;
    }
    const layer = new PIXI.Container();
    layer.name = "CoriaWorkshopVfxLayer";
    layer.eventMode = "none";
    layer.zIndex = 950;
    const host = canvas.primary || canvas.effects || canvas.stage;
    host.addChild(layer);
    this._vfxLayer = layer;
    return layer;
  }

  static _getActorTokenCenter(actor) {
    if (!actor || !canvas?.tokens?.placeables) return null;
    const tok =
      canvas.tokens.controlled?.find(t => t.actor?.id === actor.id) ||
      canvas.tokens.placeables.find(t => t.actor?.id === actor.id) ||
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

  /**
   * Render a single VFX channel locally on Foundry's PixiJS canvas (1:1 parity with Workshop `vfx-engine.js`).
   */
  static renderLocalChannel({ channel, config, from, to, loopGroupKey = null }) {
    if (!this.isVfxEnabled() || !canvas?.ready || !config) return null;
    const parentLayer = this._ensureVfxLayer();
    const ticker = canvas.app?.ticker;
    if (!parentLayer || !ticker) return null;

    const scaleGridFactor = (Number(canvas.scene?.grid?.size || 100) / 70);
    const effScale = (Number(config.scale ?? 1) || 1) * scaleGridFactor;
    const effSpeed = Math.min(3, Math.max(0.2, Number(config.speed ?? 1) || 1));
    const effOpacity = Math.min(1, Math.max(0.05, Number(config.opacity ?? 0.92)));
    const effRot = Number(config.rotation ?? 0) || 0;
    const effOffX = (Number(config.offsetX ?? 0) || 0) * scaleGridFactor;
    const effOffY = (Number(config.offsetY ?? 0) || 0) * scaleGridFactor;
    const isLoop = Boolean(config.loop);
    const style = config.proceduralStyle || (channel === "trail" ? "bolt" : "nova");
    const mediaUrl = this.resolveMediaUrl(config.mediaUrl);

    const dx = (to?.x ?? 0) - (from?.x ?? 0);
    const dy = (to?.y ?? 0) - (from?.y ?? 0);
    const dist = Math.hypot(dx, dy);
    const baseAngle = channel === "trail" && dist > 1 ? Math.atan2(dy, dx) : 0;

    const holder = new PIXI.Container();
    holder.x = (channel === "trail" ? from.x : to.x) + effOffX;
    holder.y = (channel === "trail" ? from.y : to.y) + effOffY;
    holder.rotation = baseAngle + (effRot * Math.PI) / 180;
    holder.alpha = effOpacity;
    parentLayer.addChild(holder);

    let destroyed = false;
    let videoEl = null;
    let sprite = null;
    let graphics = null;
    let elapsedSec = 0;
    const baseDurationSec = channel === "trail" ? 0.85 : 1.35;

    if ((config.mediaType === "image" || config.mediaType === "video") && mediaUrl) {
      if (config.mediaType === "video") {
        videoEl = document.createElement("video");
        videoEl.src = mediaUrl;
        videoEl.crossOrigin = "anonymous";
        videoEl.muted = true;
        videoEl.playsInline = true;
        videoEl.loop = isLoop;
        videoEl.playbackRate = effSpeed;
        sprite = new PIXI.Sprite(PIXI.Texture.from(videoEl));
        videoEl.play().catch(() => {});
      } else {
        sprite = PIXI.Sprite.from(mediaUrl);
      }
      sprite.anchor.set(channel === "trail" ? 0 : 0.5, 0.5);
      if (config.tint) sprite.tint = hexToPixiInt(config.tint, 0xffffff);
      holder.addChild(sprite);
    } else {
      graphics = new PIXI.Graphics();
      if (PIXI.BLEND_MODES?.ADD !== undefined) graphics.blendMode = PIXI.BLEND_MODES.ADD;
      holder.addChild(graphics);
    }

    const stop = () => {
      if (destroyed) return;
      destroyed = true;
      ticker.remove(onTick);
      if (videoEl) {
        try {
          videoEl.pause();
          videoEl.src = "";
        } catch (_e) {}
      }
      if (holder.parent) holder.parent.removeChild(holder);
      holder.destroy({ children: true });
    };

    const colorInt = config.tint
      ? hexToPixiInt(config.tint, getDefaultStyleColor(style))
      : getDefaultStyleColor(style);
    const coreColor = brightenHexInt(colorInt, 0.72);
    const darkColor = darkenHexInt(colorInt, 0.45);

    const onTick = (delta) => {
      if (destroyed) return;
      elapsedSec += (delta / 60) * effSpeed;

      if (sprite) {
        if (channel === "trail" && dist > 10 && sprite.texture?.width > 0) {
          sprite.scale.set(dist / sprite.texture.width, effScale * 0.55);
        } else if (sprite.texture?.width > 0) {
          const baseNorm = 96 / sprite.texture.width;
          const pulse = isLoop ? 0.96 + 0.04 * Math.sin(elapsedSec * 3.2) : 1;
          sprite.scale.set(baseNorm * effScale * pulse);
        }
        if (videoEl && !isLoop && videoEl.ended) stop();
        else if (!videoEl && !isLoop && elapsedSec >= baseDurationSec * 1.4) stop();
        return;
      }

      if (graphics) {
        const normT = elapsedSec / baseDurationSec;
        if (!isLoop && normT >= 1) {
          stop();
          return;
        }
        const t = isLoop ? (normT * 0.65) % 1 : normT;
        this._drawProceduralFrame(graphics, channel, style, t, Math.max(dist, 90), effScale, colorInt, coreColor, darkColor, isLoop);
      }
    };

    ticker.add(onTick);
    onTick(1);

    const handle = { stop, loopGroupKey };
    if (isLoop && loopGroupKey) {
      const list = this._activeLoops.get(loopGroupKey) || [];
      list.push(handle);
      this._activeLoops.set(loopGroupKey, list);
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

  static playPayloadLocally(payload) {
    if (!payload || !canvas?.ready) return;
    if (payload.sceneId && canvas.scene?.id && payload.sceneId !== canvas.scene.id) return;

    const loopKey = payload.loopGroupKey || null;
    if (loopKey && (payload.trail?.loop || payload.area?.loop)) {
      this.stopLoopsByKey(loopKey);
    }

    if (payload.trail?.animationId) {
      this.renderLocalChannel({
        channel: "trail",
        config: payload.trail,
        from: payload.from,
        to: payload.to,
        loopGroupKey: payload.trail.loop ? loopKey : null
      });
    }
    if (payload.area?.animationId) {
      const delay = payload.trail?.animationId && !payload.trail.loop
        ? Math.round(300 / Math.max(0.4, Number(payload.trail.speed || 1)))
        : 0;
      const runArea = () =>
        this.renderLocalChannel({
          channel: "area",
          config: payload.area,
          from: payload.from,
          to: payload.to,
          loopGroupKey: payload.area.loop ? loopKey : null
        });
      if (delay > 0) setTimeout(runArea, delay);
      else runArea();
    }
  }

  static stopLoopsByKey(loopGroupKey) {
    if (!loopGroupKey) return;
    const handles = this._activeLoops.get(loopGroupKey);
    if (!handles) return;
    for (const h of handles) h.stop();
    this._activeLoops.delete(loopGroupKey);
  }

  static stopLoopsForActorEffect(actorId, effectNameLower) {
    if (!actorId) return;
    const normEff = normalizeKey(effectNameLower.replace(/^concentrating:\s*/i, ""));
    for (const [key, handles] of Array.from(this._activeLoops.entries())) {
      if (!key.startsWith(`${actorId}:`)) continue;
      if (!normEff || key.includes(normEff)) {
        for (const h of handles) h.stop();
        this._activeLoops.delete(key);
      }
    }
  }

  static broadcastAndPlay(actor, item, { targetPoints = null, variantHint = "" } = {}) {
    if (!actor || !item || !canvas?.ready) return;
    const resolved = this.resolveItemVfxConfig(actor, item, variantHint);
    if (!resolved) return;

    // Short debounce so Attack + PostUse hooks on the same activation never double-fire
    const dedupeKey = `${actor.id}:${item.id || item.name}:${resolved.variantKey}`;
    const now = Date.now();
    if (now - (this._recentTriggers.get(dedupeKey) || 0) < 900) return;
    this._recentTriggers.set(dedupeKey, now);

    const casterCenter = this._getActorTokenCenter(actor);
    if (!casterCenter) return;
    const destinations = Array.isArray(targetPoints) && targetPoints.length > 0
      ? targetPoints
      : this._resolveTargetCenters(casterCenter);

    for (const dest of destinations) {
      const payload = {
        sceneId: canvas.scene?.id || "",
        loopGroupKey: `${actor.id}:${normalizeKey(item.name)}`,
        actorId: actor.id,
        itemName: item.name,
        variantKey: resolved.variantKey,
        trail: resolved.trail,
        area: resolved.area,
        from: { x: casterCenter.x, y: casterCenter.y },
        to: { x: dest.x, y: dest.y }
      };

      this.playPayloadLocally(payload);
      if (game.socket) {
        game.socket.emit(SOCKET_NAME, {
          type: "coriaPlayWorkshopVfx",
          params: payload
        });
      }
    }
  }

  static _registerHooks() {
    Hooks.once("ready", () => {
      // Non-blocking background fetch of Workshop VFX configurations
      setTimeout(() => this.refreshCache({ notify: false }), 2200);

      // Listen for multi-client VFX broadcast on existing module socket
      if (game.socket) {
        game.socket.on(SOCKET_NAME, payload => {
          try {
            if (payload?.type === "coriaPlayWorkshopVfx" && payload.params) {
              this.playPayloadLocally(payload.params);
            } else if (payload?.type === "coriaStopWorkshopVfx" && payload.params?.actorId) {
              this.stopLoopsForActorEffect(payload.params.actorId, payload.params.effectName || "");
            }
          } catch (_e) {
            // ignore
          }
        });
      }
    });

    Hooks.on("canvasTearDown", () => {
      for (const handles of this._activeLoops.values()) {
        for (const h of handles) h.stop();
      }
      this._activeLoops.clear();
      this._vfxLayer = null;
    });

    // Inspired by `autoanimations-main/src/system-support/aa-dnd5e.js` (dnd5e 5.3.x hooks)
    Hooks.on("dnd5e.preUseActivity", activity => {
      const item = activity?.item;
      const actor = item?.actor;
      if (actor && item) {
        this._recentActivityByActor.set(actor.id, { item, activity, ts: Date.now() });
      }
    });

    Hooks.on("dnd5e.rollAttackV2", (_rolls, data) => {
      try {
        const activity = data?.subject;
        const item = activity?.item;
        const actor = item?.actor;
        if (!actor || !item || isIgnoredBackupActor(actor)) return;
        this.broadcastAndPlay(actor, item);
      } catch (_e) {}
    });

    Hooks.on("dnd5e.postUseActivity", (activity, _usageConfig, _results) => {
      try {
        const item = activity?.item;
        const actor = item?.actor;
        if (!actor || !item || isIgnoredBackupActor(actor)) return;
        // Skip template-based activities here because `createMeasuredTemplate` / `createRegion` handles exact placement
        const hasTemplate = Boolean(activity?.target?.template?.type || item.system?.target?.template?.type);
        if (hasTemplate) return;
        // Wait 120ms so any companion ActiveEffect (Spirit Guardians / Spirit Shroud damage choice) settles if applicable
        setTimeout(() => this.broadcastAndPlay(actor, item), 120);
      } catch (_e) {}
    });

    const handleTemplateOrRegion = (doc, _options, userId) => {
      try {
        if (game.user?.id !== userId) return;
        const originUuid = doc?.flags?.dnd5e?.origin || doc?.flags?.dnd5e?.activity || "";
        let item = null;
        let actor = null;
        if (originUuid && typeof fromUuidSync === "function") {
          const originDoc = fromUuidSync(originUuid);
          item = originDoc?.item || (originDoc?.documentName === "Item" ? originDoc : null);
          actor = item?.actor || null;
        }
        if (!actor || !item) {
          // Fallback to most recent activity on controlled actor within last 15s
          for (const [, rec] of this._recentActivityByActor.entries()) {
            if (Date.now() - rec.ts < 15000) {
              item = rec.item;
              actor = rec.item?.actor;
              break;
            }
          }
        }
        if (!actor || !item || isIgnoredBackupActor(actor)) return;
        const tx = Number(doc.x ?? doc.shapes?.[0]?.x ?? NaN);
        const ty = Number(doc.y ?? doc.shapes?.[0]?.y ?? NaN);
        if (!Number.isFinite(tx) || !Number.isFinite(ty)) return;
        this.broadcastAndPlay(actor, item, { targetPoints: [{ x: tx, y: ty }] });
      } catch (_e) {}
    };

    Hooks.on("createMeasuredTemplate", handleTemplateOrRegion);
    Hooks.on("createRegion", handleTemplateOrRegion);

    // Clean up persistent `loop: true` VFX when corresponding ActiveEffect or Concentration ends
    Hooks.on("deleteActiveEffect", (effect, _options, userId) => {
      try {
        if (game.user?.id !== userId) return;
        const actor = effect?.parent;
        if (!actor || actor.documentName !== "Actor") return;
        const effName = String(effect.name || "").trim();
        this.stopLoopsForActorEffect(actor.id, effName);
        if (game.socket) {
          game.socket.emit(SOCKET_NAME, {
            type: "coriaStopWorkshopVfx",
            params: { actorId: actor.id, effectName: effName }
          });
        }
      } catch (_e) {}
    });
  }
}

globalThis.CoriaWorkshopVfx = CoriaWorkshopVfx;
