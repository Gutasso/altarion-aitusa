/**
 * CoriaWorkshopVfx Domain Slice: VfxPlaybackAndLoopsMixin
 */

import { isIgnoredBackupActor } from "../sync-guard.js";
import { ArcaneWardVfxController } from "./arcane-ward-vfx.js";
import {
  MODULE_ID,
  SOCKET_NAME,
  normalizeKey,
  resolveCharacterKey,
  hexToPixiInt,
  brightenHexInt,
  darkenHexInt,
  variantHasConfiguredVfx,
  normalizeLegacyTrailAreaToClips,
  pickPlayableClipsForVariant,
  isMeleeLungeVideoClip,
  resolveDirectionalFallbackTargetPoint
} from "./vfx-shaders-and-geometry.js";

import {
  vfxBurstScheduler,
  centralVfxTicker,
  sharedLoopVideoPool,
  vfxAssetPrewarmer,
  isPointInViewportBounds
} from "./vfx-performance.js";

function emitWorkshopVfxPayloads(payloads) {
  if (!game?.socket || !Array.isArray(payloads) || payloads.length === 0) return;
  if (payloads.length === 1) {
    game.socket.emit(SOCKET_NAME, { type: "coriaPlayWorkshopVfx", params: payloads[0] });
  } else {
    game.socket.emit(SOCKET_NAME, { type: "coriaPlayWorkshopVfxBatch", params: { payloads } });
  }
}

export class VfxPlaybackAndLoopsMixin {
  static playPayloadLocally(payload) {
    if (!payload || !canvas?.ready) return;
    if (payload.sceneId && canvas.scene?.id && payload.sceneId !== canvas.scene.id) return;

    const loopKey = payload.loopGroupKey || null;
    const hasClipsArr = Array.isArray(payload.clips);

    // Receiver-side 800ms dedupe for `applyToAffectedTokens` payloads so simultaneous caster picker +
    // GM `createActiveEffect` socket broadcasts never restart a loop or double-play a one-shot on the same token.
    if (hasClipsArr && payload.targetTokenId && payload.clips.some(c => Boolean(c?.applyToAffectedTokens))) {
      this._recentPlayedPayloads ??= new Map();
      const clipSig = payload.clips.map(c => c?.id || c?.animationId || "").join(",");
      const rxKey = `${payload.actorId || ""}:${payload.itemSlug || ""}:${payload.targetTokenId}:${payload.variantKey || ""}:${clipSig}`;
      const nowRx = Date.now();
      if (nowRx - (this._recentPlayedPayloads.get(rxKey) || 0) < 800) return;
      this._recentPlayedPayloads.set(rxKey, nowRx);
    }

    const anyLoop = hasClipsArr
      ? payload.clips.some(c => Boolean(c?.loop))
      : Boolean(payload.trail?.loop || payload.area?.loop);
    if (loopKey && anyLoop) {
      this.stopLoopsByKey(loopKey);
    }

    // Remember sanitized loop-only / custom-aura payloads so Concentration Undo can cleanly restart them
    const persistKey =
      loopKey || (payload.actorId && (payload.itemSlug || payload.itemName)
        ? `${payload.actorId}:${payload.itemSlug || normalizeKey(payload.itemName || "")}`
        : "");
    if (persistKey && (anyLoop || payload.aura?.enabled)) {
      const loopClips = hasClipsArr ? payload.clips.filter(c => Boolean(c?.loop && c?.animationId)) : null;
      const stored = {
        sceneId: payload.sceneId || canvas.scene?.id || "",
        loopGroupKey: persistKey,
        actorId: payload.actorId || "",
        targetTokenId: payload.targetTokenId || "",
        targetActorId: payload.targetActorId || "",
        itemSlug: payload.itemSlug || normalizeKey(payload.itemName || ""),
        itemName: payload.itemName || "",
        variantKey: payload.variantKey || "default",
        clips: hasClipsArr ? foundry.utils.deepClone(loopClips) : null,
        trail: !hasClipsArr && payload.trail?.loop ? foundry.utils.deepClone(payload.trail) : null,
        area: !hasClipsArr && payload.area?.loop ? foundry.utils.deepClone(payload.area) : null,
        aura: payload.aura?.enabled ? foundry.utils.deepClone(payload.aura) : null,
        from: payload.from ? { x: Number(payload.from.x || 0), y: Number(payload.from.y || 0) } : null,
        to: payload.to ? { x: Number(payload.to.x || 0), y: Number(payload.to.y || 0) } : null,
        fromSize: payload.fromSize || null,
        toSize: payload.toSize || null,
        fromRotationDeg: Number(payload.fromRotationDeg || 0) || 0
      };
      if ((Array.isArray(stored.clips) && stored.clips.length > 0) || stored.trail || stored.area || stored.aura) {
        this._activeLoopPayloads.set(persistKey, stored);
      }
    }

    const fromSize = payload.fromSize || this._getTokenSizePx(null, payload.from);
    const toSize = payload.toSize || this._getTokenSizePx(null, payload.to);
    const fromRotationDeg = Number(payload.fromRotationDeg || 0) || 0;

    const scheduleChannel = (channel, cfg, delayMs, clipIndex = 0) => {
      const cleanDelay = Math.max(0, Math.round(Number(delayMs || 0)));
      const clipSig = cfg.id || cfg.animationId || channel;
      const burstDedupeKey = cfg.loop
        ? ""
        : `${payload.actorId || ""}:${payload.itemSlug || ""}:${payload.targetTokenId || ""}:${clipSig}:${clipIndex}:${Math.round(payload.to?.x || 0)},${Math.round(payload.to?.y || 0)}`;
      const run = () => {
        if (!canvas?.ready) return;
        if (payload.sceneId && canvas.scene?.id && payload.sceneId !== canvas.scene.id) return;
        this.renderLocalChannel({
          channel,
          config: cfg,
          from: payload.from,
          to: payload.to,
          fromSize,
          toSize,
          fromRotationDeg,
          loopGroupKey: cfg.loop ? loopKey : null,
          actorId: payload.actorId || "",
          targetTokenId: payload.targetTokenId || "",
          targetActorId: payload.targetActorId || "",
          itemSlug: payload.itemSlug || normalizeKey(payload.itemName || "")
        });
      };
      const admit = () => {
        vfxBurstScheduler.enqueue({
          dedupeKey: burstDedupeKey,
          isLoop: Boolean(cfg.loop),
          run
        });
      };
      if (cleanDelay <= 0) {
        admit();
      } else {
        const tid = setTimeout(() => {
          this._pendingVfxTimers.delete(tid);
          admit();
        }, cleanDelay);
        this._pendingVfxTimers.add(tid);
      }
    };

    if (hasClipsArr) {
      let cumulativeDelayMs = 0;
      let clipIdx = 0;
      for (const clip of payload.clips) {
        if (!clip?.animationId) continue;
        cumulativeDelayMs += Math.max(0, Math.round(Number(clip.delay ?? 0) || 0));
        const hint = clip.startAnchor === "caster" && clip.endAnchor === "target" ? "trail" : "area";
        scheduleChannel(hint, clip, cumulativeDelayMs, clipIdx++);
      }
    } else {
      const trailDelayMs = Math.max(0, Math.round(Number(payload.trail?.delay ?? 0) || 0));
      if (payload.trail?.animationId) {
        scheduleChannel("trail", payload.trail, trailDelayMs, 0);
      }
      if (payload.area?.animationId) {
        const hasExplicitAreaDelay = payload.area.delay !== undefined && payload.area.delay !== null;
        const areaDelayMs = hasExplicitAreaDelay
          ? Math.max(0, Math.round(Number(payload.area.delay) || 0))
          : payload.trail?.animationId && !payload.trail.loop
            ? trailDelayMs + Math.round(300 / Math.max(0.4, Number(payload.trail.speed || 1)))
            : 0;
        scheduleChannel("area", payload.area, areaDelayMs, 1);
      }
    }

    // If this cast carries a custom Workshop Aura (for spells without a dedicated ActiveEffect aura),
    // register it cleanly on CoriaAuraEngine so it tracks the caster at 60 FPS!
    if (payload.aura?.enabled && payload.actorId) {
      const normItem = normalizeKey(payload.itemName || "");
      const hasNativeAuraEffect = normItem === "spirit-guardians" || normItem === "spirit-shroud";
      if (!hasNativeAuraEffect && typeof globalThis.CoriaAuraEngine?.registerAura === "function") {
        const auraId = `workshop-${normItem || "custom"}`;
        globalThis.CoriaAuraEngine.registerAura(
          { id: payload.actorId },
          {
            auraId,
            label: payload.itemName || "Aura",
            radiusFt: payload.aura.radiusFt,
            visualStyle: payload.aura.visualStyle,
            color: payload.aura.color,
            opacity: payload.aura.opacity,
            showCircularBorder: payload.aura.showCircularBorder,
            showGridHighlight: payload.aura.showGridHighlight,
            gridHighlightColor: payload.aura.gridHighlightColor,
            gridHighlightOpacity: payload.aura.gridHighlightOpacity
          }
        );
      }
    }
  }

  static stopLoopsByKey(loopGroupKey, { fadeOutMs = 0 } = {}) {
    if (!loopGroupKey) return;
    const handles = this._activeLoops.get(loopGroupKey);
    if (handles) {
      const reqFade = Math.max(0, Number(fadeOutMs || 0) || 0);
      for (const h of Array.from(handles)) {
        if (reqFade > 0) h.stop({ fadeOutMs: reqFade });
        else h.stop();
      }
      this._activeLoops.delete(loopGroupKey);
    }
    this._activeLoopPayloads.delete(loopGroupKey);
  }

  static _doesEffectSlugMatchItem(itemSlug, normEff) {
    if (!normEff) return true;
    if (!itemSlug) return false;
    return (
      normEff === itemSlug ||
      normEff.startsWith(`${itemSlug}-`) ||
      itemSlug.startsWith(`${normEff}-`)
    );
  }

  static _isIgnoredCasterOnlyEffect(effect) {
    if (!effect) return true;
    const rawName = String(effect.name || "").trim();
    if (/^concentrating:\s*/i.test(rawName)) return true;
    const fl = effect.flags?.[MODULE_ID] || {};
    if (
      fl.isSpiritGuardiansImmune ||
      fl.isSpiritGuardiansCaster ||
      fl.statusId === "spirit-guardians-immune" ||
      fl.statusId === "spirit-guardians-caster"
    ) {
      return true;
    }
    if (effect.statuses?.has?.("spirit-guardians-immune") || effect.statuses?.has?.("spirit-guardians-caster")) {
      return true;
    }
    const norm = normalizeKey(rawName);
    if (norm.endsWith("-immune")) return true;
    return false;
  }

  static _isAffectedEffectMatchingSlug(itemSlug, effect, expectedCasterActorId = "") {
    if (!itemSlug || !effect || effect.disabled) return false;
    if (this._isIgnoredCasterOnlyEffect(effect)) return false;
    const fl = effect.flags?.[MODULE_ID] || {};
    const effCasterId = fl.casterActorId || fl.casterId || "";
    if (expectedCasterActorId && effCasterId && effCasterId !== expectedCasterActorId) {
      return false;
    }
    const normEff = normalizeKey(effect.name || "");
    if (normEff && this._doesEffectSlugMatchItem(itemSlug, normEff)) return true;
    if (fl.statusId && this._doesEffectSlugMatchItem(itemSlug, normalizeKey(fl.statusId))) return true;
    if (effect.statuses) {
      for (const st of effect.statuses) {
        if (this._doesEffectSlugMatchItem(itemSlug, normalizeKey(st))) return true;
      }
    }
    if (effect.origin && typeof fromUuidSync === "function") {
      try {
        const src = fromUuidSync(effect.origin);
        const srcItem = src?.documentName === "Item" ? src : src?.item || null;
        if (srcItem?.name && this._doesEffectSlugMatchItem(itemSlug, normalizeKey(srcItem.name))) return true;
      } catch (_e) {}
    }
    return false;
  }

  static _findAffectedTokensForItem(casterActor, itemName) {
    if (!canvas?.ready || !canvas?.tokens?.placeables || !itemName) return [];
    const itemSlug = normalizeKey(itemName);
    if (!itemSlug) return [];
    const casterId = casterActor?.id || "";
    const out = [];
    const seenTokIds = new Set();
    for (const tok of canvas.tokens.placeables) {
      if (!tok || tok.destroyed || !tok.center || !tok.actor?.effects) continue;
      if (seenTokIds.has(tok.id)) continue;
      const hasMatch = tok.actor.effects.some(eff => this._isAffectedEffectMatchingSlug(itemSlug, eff, casterId));
      if (hasMatch) {
        seenTokIds.add(tok.id);
        out.push({ x: tok.center.x, y: tok.center.y, token: tok });
      }
    }
    return out;
  }

  static _findConfiguredAffectedClipsForEffect(casterActorOpt, effect) {
    if (!this._cache?.characters || !effect || effect.disabled) return null;
    if (this._isIgnoredCasterOnlyEffect(effect)) return null;

    const fl = effect.flags?.[MODULE_ID] || {};
    let originItem = null;
    let originActor = null;
    if (effect.origin && typeof fromUuidSync === "function") {
      try {
        const src = fromUuidSync(effect.origin);
        if (src?.documentName === "Item") {
          originItem = src;
          originActor = src.actor || null;
        } else if (src?.item) {
          originItem = src.item;
          originActor = src.item.actor || src.actor || null;
        }
      } catch (_e) {}
    }

    const effCasterId = fl.casterActorId || fl.casterId || "";
    const casterActor =
      casterActorOpt ||
      (effCasterId ? game.actors?.get(effCasterId) : null) ||
      originActor ||
      null;

    const variantHint = fl.damageType || fl.spiritGuardiansDamageType || fl.spiritShroudDamageType || fl.elementType || "";

    const extractFromRecord = (rec, ownerActor) => {
      if (!rec?.variants) return null;
      const vHint = normalizeKey(variantHint || (ownerActor ? this.detectRuntimeVariant(ownerActor, { name: rec.itemName }) : "default"));
      const chosen =
        (vHint && rec.variants[vHint]) ||
        rec.variants.default ||
        Object.values(rec.variants).find(v => variantHasConfiguredVfx(v)) ||
        null;
      if (!chosen || !variantHasConfiguredVfx(chosen)) return null;
      const resolved = {
        animations: Array.isArray(chosen.animations) ? chosen.animations : normalizeLegacyTrailAreaToClips(chosen),
        randomEnabled: Boolean(chosen.randomEnabled),
        randomPool: Array.isArray(chosen.randomPool) ? chosen.randomPool : [],
        trail: chosen.trail || null,
        area: chosen.area || null
      };
      const clips = pickPlayableClipsForVariant(resolved).filter(c => Boolean(c?.applyToAffectedTokens));
      if (clips.length === 0) return null;
      const itemName = String(rec.itemName || originItem?.name || effect.name || "").trim();
      return {
        casterActor: ownerActor,
        itemName,
        itemSlug: normalizeKey(itemName),
        variantKey: chosen.variantKey || vHint || "default",
        clips
      };
    };

    // 1. Direct lookup if we know caster & originItem
    if (casterActor && originItem) {
      const charKey = resolveCharacterKey(casterActor);
      const bucket = charKey ? this._cache.characters[charKey] : null;
      if (bucket) {
        const normOrigin = normalizeKey(originItem.name);
        const rec =
          (originItem.id && bucket[normalizeKey(`${originItem.name}-${originItem.id}`)]) ||
          bucket[normOrigin] ||
          Object.values(bucket).find(r => r?.foundryId === originItem.id || normalizeKey(r?.itemName) === normOrigin);
        const hit = extractFromRecord(rec, casterActor);
        if (hit) return hit;
      }
    }

    // 2. Match by effect slug / statusId inside caster's Workshop bucket (or all buckets if manually applied)
    const candidateKeys = [];
    if (casterActor) {
      const ck = resolveCharacterKey(casterActor);
      if (ck && this._cache.characters[ck]) candidateKeys.push(ck);
    } else {
      candidateKeys.push(...Object.keys(this._cache.characters));
    }

    for (const ck of candidateKeys) {
      const bucket = this._cache.characters[ck];
      if (!bucket || typeof bucket !== "object") continue;
      for (const rec of Object.values(bucket)) {
        const recName = rec?.itemName || rec?.normalizedNameKey || "";
        const recSlug = normalizeKey(recName);
        if (!recSlug) continue;
        if (!this._isAffectedEffectMatchingSlug(recSlug, effect, "")) continue;
        const ownerActor =
          casterActor ||
          game.actors?.find(a => !isIgnoredBackupActor(a) && resolveCharacterKey(a) === ck) ||
          null;
        const hit = extractFromRecord(rec, ownerActor);
        if (hit) return hit;
      }
    }
    return null;
  }

  static _triggerAffectedEffectVfx(effect) {
    if (!effect || effect.disabled || !canvas?.ready) return;
    const targetActor = effect.parent;
    if (!targetActor || targetActor.documentName !== "Actor") return;

    const match = this._findConfiguredAffectedClipsForEffect(null, effect);
    if (!match || !match.clips?.length) return;

    const targetTokens = targetActor.token?.object
      ? [targetActor.token.object].filter(t => !t.destroyed && t.center)
      : (canvas.tokens?.placeables || []).filter(t => t && !t.destroyed && t.center && t.actor?.id === targetActor.id);
    if (targetTokens.length === 0) return;

    const casterActor = match.casterActor || targetActor;
    const casterId = match.casterActor?.id || effect.flags?.[MODULE_ID]?.casterActorId || effect.flags?.[MODULE_ID]?.casterId || targetActor.id;
    const casterCenter = this._getActorTokenCenter(casterActor);
    this._recentEffectTokenTriggers ??= new Map();
    const now = Date.now();

    const batchPayloads = [];
    for (const tok of targetTokens) {
      const loopGroupKey = `${casterId}:${match.itemSlug}:${tok.id}`;
      const tokDedupeKey = loopGroupKey;
      if (now - (this._recentEffectTokenTriggers.get(tokDedupeKey) || 0) < 1200) continue;
      const allLoops = match.clips.every(c => Boolean(c?.loop));
      if (allLoops && (this._activeLoops.get(loopGroupKey)?.length || 0) > 0) continue;
      this._recentEffectTokenTriggers.set(tokDedupeKey, now);

      const fromPt = casterCenter || { x: tok.center.x, y: tok.center.y, token: tok };
      const fromSize = this._getTokenSizePx(fromPt?.token, fromPt);
      const fromRotationDeg = this._getTokenRotationDeg(fromPt?.token);
      const toSize = this._getTokenSizePx(tok, tok.center);

      const payload = {
        sceneId: canvas.scene?.id || "",
        loopGroupKey,
        actorId: casterId,
        targetTokenId: tok.id,
        targetActorId: targetActor.id,
        itemSlug: match.itemSlug,
        itemName: match.itemName,
        variantKey: match.variantKey,
        clips: match.clips,
        trail: null,
        area: null,
        aura: null,
        from: { x: fromPt.x, y: fromPt.y },
        to: { x: tok.center.x, y: tok.center.y },
        fromSize,
        toSize,
        fromRotationDeg
      };
      this.playPayloadLocally(payload);
      batchPayloads.push(payload);
    }
    emitWorkshopVfxPayloads(batchPayloads);
  }

  static stopLoopsForActorEffect(actorId, effectNameLower, tokenId = "", { isCasterWide = false } = {}) {
    if (!actorId && !tokenId) return;
    const rawName = String(effectNameLower || "");
    const effectiveCasterWide = isCasterWide || /^concentrating:\s*/i.test(rawName);
    const normEff = normalizeKey(rawName.replace(/^concentrating:\s*/i, ""));
    for (const [key, handles] of Array.from(this._activeLoops.entries())) {
      const keyParts = key.split(":");
      const keyCasterId = keyParts[0] || "";
      const keySlug = keyParts[1] || "";
      for (const h of Array.from(handles || [])) {
        const hCaster = h.casterActorId || keyCasterId;
        const hTargetActor = h.targetActorId || "";
        const hTargetTok = h.targetTokenId || "";
        const hSlug = h.itemSlug || keySlug;
        const isCasterMatch = Boolean(actorId && hCaster === actorId);
        const isTargetMatch = Boolean(
          (tokenId && hTargetTok && hTargetTok === tokenId) ||
            (!tokenId && actorId && hTargetActor && hTargetActor === actorId) ||
            (tokenId && !hTargetTok && actorId && hTargetActor && hTargetActor === actorId)
        );
        // For per-target loops (e.g. Bless on 3 allies), removing the buff from 1 token (even the caster!)
        // stops ONLY that token's loop; dropping Concentration / caster aura stops ALL targets' loops!
        const ownerMatches = h.isPerTarget
          ? isTargetMatch || (effectiveCasterWide && isCasterMatch)
          : isCasterMatch || isTargetMatch;
        if (ownerMatches && this._doesEffectSlugMatchItem(hSlug, normEff)) {
          h.stop();
        }
      }
    }
    if (actorId && normEff && typeof globalThis.CoriaAuraEngine?.unregisterAura === "function") {
      globalThis.CoriaAuraEngine.unregisterAura({ id: actorId }, `workshop-${normEff}`);
    }
    for (const [pKey, p] of Array.from(this._activeLoopPayloads.entries())) {
      const pCaster = p?.actorId || "";
      const pTargetActor = p?.targetActorId || "";
      const pTargetTok = p?.targetTokenId || "";
      const pSlug = p?.itemSlug || "";
      const isCasterMatch = Boolean(actorId && pCaster === actorId);
      const isTargetMatch = Boolean(
        (tokenId && pTargetTok && pTargetTok === tokenId) ||
          (!tokenId && actorId && pTargetActor && pTargetActor === actorId)
      );
      const isPerTarget = Array.isArray(p?.clips)
        ? p.clips.some(c => Boolean(c?.followTarget || c?.applyToAffectedTokens))
        : false;
      const ownerMatches = isPerTarget
        ? isTargetMatch || (effectiveCasterWide && isCasterMatch)
        : isCasterMatch || isTargetMatch;
      if (ownerMatches && this._doesEffectSlugMatchItem(pSlug, normEff)) {
        this._activeLoopPayloads.delete(pKey);
      }
    }
  }

  static stopLoopsForDeletedToken(tokenDoc) {
    const tokenId = tokenDoc?.id || "";
    if (!tokenId) return;
    for (const [, handles] of Array.from(this._activeLoops.entries())) {
      for (const h of Array.from(handles || [])) {
        if (h.targetTokenId === tokenId) {
          h.stop();
        }
      }
    }
    for (const [pKey, p] of Array.from(this._activeLoopPayloads.entries())) {
      if (p?.targetTokenId === tokenId) {
        this._activeLoopPayloads.delete(pKey);
      }
    }
  }

  /**
   * Capture active persistent loop/aura VFX payloads belonging to `actorId` for any of `effectNames`
   * so they can be cleanly restarted if Concentration is restored via Undo.
   */
  static captureActiveLoopsForActor(actorId, effectNames = []) {
    if (!actorId) return [];
    const slugs = Array.isArray(effectNames)
      ? effectNames.map(n => normalizeKey(String(n || "").replace(/^concentrating:\s*/i, ""))).filter(Boolean)
      : [];
    if (slugs.length === 0) return [];
    const out = [];
    for (const p of this._activeLoopPayloads.values()) {
      if (!p || p.actorId !== actorId) continue;
      const pSlug = p.itemSlug || normalizeKey(p.itemName || "");
      if (!slugs.some(s => this._doesEffectSlugMatchItem(pSlug, s))) continue;
      // Only include if either the loop still has live handles or it carries a custom Workshop aura
      const hasLive = (this._activeLoops.get(p.loopGroupKey)?.length || 0) > 0;
      const hasAura = Boolean(p.aura?.enabled);
      if (!hasLive && !hasAura) continue;
      out.push(foundry.utils.deepClone(p));
    }
    return out;
  }

  /**
   * Re-start previously captured loop/aura VFX payloads (refreshing token coordinates from the Scene
   * in case tokens moved between break and Undo, and skipping loops already restarted by createActiveEffect).
   */
  static restoreCapturedLoops(payloads = []) {
    if (!Array.isArray(payloads) || payloads.length === 0) return;
    const now = Date.now();
    const restoredPayloads = [];
    for (const raw of payloads) {
      if (!raw || !raw.loopGroupKey) continue;
      const existingHandles = this._activeLoops.get(raw.loopGroupKey);
      if (existingHandles && existingHandles.length > 0 && !raw.aura?.enabled) continue;
      if (
        raw.targetTokenId &&
        this._recentEffectTokenTriggers &&
        now - (this._recentEffectTokenTriggers.get(raw.loopGroupKey) || 0) < 1500 &&
        !raw.aura?.enabled
      ) {
        continue;
      }
      const p = foundry.utils.deepClone(raw);
      // Drop any non-loop clips as a safety guard so Undo never replays one-shot cast bursts
      if (Array.isArray(p.clips)) {
        p.clips = p.clips.filter(c => Boolean(c?.loop && c?.animationId));
      }
      const hasAnyLoop = Array.isArray(p.clips) ? p.clips.length > 0 : Boolean(p.trail?.loop || p.area?.loop);
      if (!hasAnyLoop && !p.aura?.enabled) continue;

      const sc = (p.sceneId ? game.scenes?.get(p.sceneId) : null) || canvas?.scene || game.scenes?.active;
      const gridSize = Number(sc?.grid?.size || canvas?.scene?.grid?.size || 100);
      const docCenter = tokDoc => {
        if (!tokDoc) return null;
        if (tokDoc.object?.center) return { x: tokDoc.object.center.x, y: tokDoc.object.center.y };
        return {
          x: Number(tokDoc.x || 0) + (Number(tokDoc.width || 1) * gridSize) / 2,
          y: Number(tokDoc.y || 0) + (Number(tokDoc.height || 1) * gridSize) / 2
        };
      };
      if (sc && p.actorId) {
        const casterTok = Array.from(sc.tokens || []).find(t => t.actor?.id === p.actorId || t.actorId === p.actorId);
        const cPos = docCenter(casterTok);
        if (cPos) p.from = cPos;
      }
      if (sc && p.targetTokenId) {
        const tTok = sc.tokens?.get(p.targetTokenId);
        const tPos = docCenter(tTok);
        if (tPos) p.to = tPos;
      } else if (sc && p.targetActorId) {
        const tTok = Array.from(sc.tokens || []).find(t => t.actor?.id === p.targetActorId || t.actorId === p.targetActorId);
        const tPos = docCenter(tTok);
        if (tPos) p.to = tPos;
      }

      if (canvas?.ready && (!p.sceneId || canvas.scene?.id === p.sceneId)) {
        this.playPayloadLocally(p);
      }
      restoredPayloads.push(p);
    }
    emitWorkshopVfxPayloads(restoredPayloads);
  }

  static getDefaultArcaneBladeConfigs() {
    return {
      default: {
        trail: {
          animationId: "custom:arcane-blade-slash-hd",
          animationName: "Arcane Blade — Espada Arcana & Corte Horizontal (HD)",
          mediaType: "image",
          mediaUrl: "/custom-animations/arcane-blade/arcane-blade-slash-hd.png",
          secondaryMediaUrl: "/custom-animations/arcane-blade/arcane-blade-greatsword-hd.png",
          foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-blade/arcane-blade-slash-hd.png",
          secondaryFoundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-blade/arcane-blade-greatsword-hd.png",
          animationMode: "horizontal-slash",
          proceduralStyle: "horizontal-slash",
          scale: 1.15,
          speed: 1.0,
          delay: 0,
          startAnchor: "caster",
          endAnchor: "target",
          anchorMode: "stretch",
          tint: "",
          opacity: 0.96,
          rotation: 0,
          offsetX: 0,
          offsetY: 0,
          loop: false
        },
        area: {
          animationId: "custom:arcane-blade-impact-hd",
          animationName: "Arcane Blade — Impacto de Energia Arcana (HD)",
          mediaType: "image",
          mediaUrl: "/custom-animations/arcane-blade/arcane-blade-impact-hd.png",
          foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-blade/arcane-blade-impact-hd.png",
          animationMode: "arcane-impact",
          proceduralStyle: "arcane-impact",
          scale: 0.9,
          speed: 1.0,
          delay: 250,
          startAnchor: "target",
          endAnchor: "target",
          anchorMode: "stretch",
          tint: "",
          opacity: 0.96,
          rotation: 0,
          offsetX: 0,
          offsetY: 0,
          loop: false
        }
      },
      movement: {
        trail: null,
        area: {
          animationId: "custom:arcane-blade-explosion-hd",
          animationName: "Arcane Blade — Explosão de Movimentação (HD)",
          mediaType: "image",
          mediaUrl: "/custom-animations/arcane-blade/arcane-blade-explosion-hd.png",
          foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-blade/arcane-blade-explosion-hd.png",
          animationMode: "arcane-explosion",
          proceduralStyle: "arcane-explosion",
          scale: 1.15,
          speed: 1.0,
          delay: 0,
          startAnchor: "target",
          endAnchor: "target",
          anchorMode: "stretch",
          tint: "",
          opacity: 0.96,
          rotation: 0,
          offsetX: 0,
          offsetY: 0,
          loop: false
        }
      }
    };
  }

  static getDefaultDarkBladeConfigs() {
    return {
      default: {
        trail: null,
        area: {
          animationId: "custom:dark-blade-impact-hd",
          animationName: "Dark Blade — Explosão de Chamas Sombrias (HD)",
          mediaType: "image",
          mediaUrl: "/custom-animations/dark-blade/dark-blade-impact-hd.png",
          foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/dark-blade/dark-blade-impact-hd.png",
          animationMode: "dark-impact",
          proceduralStyle: "dark-impact",
          scale: 0.95,
          speed: 1.0,
          delay: 0,
          startAnchor: "target",
          endAnchor: "target",
          anchorMode: "stretch",
          tint: "",
          opacity: 0.96,
          rotation: 0,
          offsetX: 0,
          offsetY: 0,
          loop: false
        }
      },
      movement: {
        trail: null,
        area: {
          animationId: "custom:dark-blade-explosion-hd",
          animationName: "Dark Blade — Detonação de Sombras Flamejantes (HD)",
          mediaType: "image",
          mediaUrl: "/custom-animations/dark-blade/dark-blade-explosion-hd.png",
          foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/dark-blade/dark-blade-explosion-hd.png",
          animationMode: "dark-explosion",
          proceduralStyle: "dark-explosion",
          scale: 1.15,
          speed: 1.0,
          delay: 0,
          startAnchor: "target",
          endAnchor: "target",
          anchorMode: "stretch",
          tint: "",
          opacity: 0.96,
          rotation: 0,
          offsetX: 0,
          offsetY: 0,
          loop: false
        }
      }
    };
  }

  /**
   * Play & broadcast Arcane Blade (Altarion) or Dark Blade (Kyrion) Hit VFX.
   * Uses the live Workshop configuration if customized, or falls back seamlessly to the bundled HD preset.
   */
  static broadcastAndPlayArcaneBladeHit(casterActor, item, { targetPoints = null, bladeName = "", isDarkBlade = false } = {}) {
    if (!casterActor || !canvas?.ready) return;
    const dark =
      Boolean(isDarkBlade) ||
      String(bladeName || item?.name || "").toLowerCase().includes("dark");
    const resolvedName = bladeName || (dark ? "Dark Blade" : "Arcane Blade");
    const slug = dark ? "dark-blade" : "arcane-blade";
    const itemRef = item || { name: resolvedName, id: slug };
    const resolved = this.resolveItemVfxConfig(casterActor, itemRef, "default");
    const fallback = (dark ? this.getDefaultDarkBladeConfigs() : this.getDefaultArcaneBladeConfigs()).default;
    // Honor explicitly saved Workshop animations (including random pool or intentionally empty clip lists!)
    const clips = resolved ? pickPlayableClipsForVariant(resolved) : pickPlayableClipsForVariant(fallback);

    const dedupeKey = `${casterActor.id}:${slug}:default`;
    const now = Date.now();
    if (now - (this._recentTriggers.get(dedupeKey) || 0) < 700) return;
    this._recentTriggers.set(dedupeKey, now);

    const casterCenter = this._getActorTokenCenter(casterActor);
    const destinations = Array.isArray(targetPoints) && targetPoints.length > 0
      ? targetPoints
      : this._resolveTargetCenters(casterCenter);
    if (!destinations.length) return;

    const fromPt = casterCenter || destinations[0];
    const fromSize = this._getTokenSizePx(casterCenter?.token, fromPt);
    const fromRotationDeg = this._getTokenRotationDeg(casterCenter?.token);

    const hasBladeFollowLoop = clips.some(c => Boolean(c?.loop && c?.followTarget));
    const bladePayloads = [];
    for (const dest of destinations) {
      const toSize = this._getTokenSizePx(dest?.token, dest);
      const targetTokenId = dest?.token?.id || "";
      const targetActorId = dest?.token?.actor?.id || "";
      const payload = {
        sceneId: canvas.scene?.id || "",
        loopGroupKey:
          hasBladeFollowLoop && targetTokenId
            ? `${casterActor.id}:${slug}:${targetTokenId}`
            : `${casterActor.id}:${slug}`,
        actorId: casterActor.id,
        targetTokenId,
        targetActorId,
        itemSlug: slug,
        itemName: resolvedName,
        variantKey: "default",
        clips,
        trail: null,
        area: null,
        from: { x: fromPt.x, y: fromPt.y },
        to: { x: dest.x, y: dest.y },
        fromSize,
        toSize,
        fromRotationDeg
      };
      this.playPayloadLocally(payload);
      bladePayloads.push(payload);
    }
    emitWorkshopVfxPayloads(bladePayloads);
  }

  /**
   * Play & broadcast Arcane Blade or Dark Blade Movement Detonation Explosion VFX on the moved token.
   */
  static broadcastAndPlayArcaneBladeMovement(casterActor, destCenter, { bladeName = "", isDarkBlade = false } = {}) {
    if (!destCenter || !canvas?.ready) return;
    const dark =
      Boolean(isDarkBlade) ||
      String(bladeName || "").toLowerCase().includes("dark");
    const resolvedName = bladeName || (dark ? "Dark Blade" : "Arcane Blade");
    const slug = dark ? "dark-blade" : "arcane-blade";
    const itemRef = { name: resolvedName, id: slug };
    const resolved = casterActor ? this.resolveItemVfxConfig(casterActor, itemRef, "movement") : null;
    const fallback = (dark ? this.getDefaultDarkBladeConfigs() : this.getDefaultArcaneBladeConfigs()).movement;
    const resolvedClips = resolved?.variantKey === "movement" ? pickPlayableClipsForVariant(resolved) : [];
    const clips = resolvedClips.length > 0 ? resolvedClips : pickPlayableClipsForVariant(fallback);
    const destSize = this._getTokenSizePx(destCenter?.token, destCenter);

    const payload = {
      sceneId: canvas.scene?.id || "",
      loopGroupKey: `${casterActor?.id || (dark ? "kyrion" : "altarion")}:${slug}:movement`,
      actorId: casterActor?.id || "",
      itemName: resolvedName,
      variantKey: "movement",
      clips,
      trail: null,
      area: null,
      from: { x: destCenter.x, y: destCenter.y },
      to: { x: destCenter.x, y: destCenter.y },
      fromSize: destSize,
      toSize: destSize,
      fromRotationDeg: 0
    };
    this.playPayloadLocally(payload);
    if (game.socket) {
      game.socket.emit(SOCKET_NAME, { type: "coriaPlayWorkshopVfx", params: payload });
    }
  }

  static hasConfiguredAnimationForItem(actor, item, variantHint = "") {
    const resolved = this.resolveItemVfxConfig(actor, item, variantHint);
    if (!resolved) return false;
    const clips = pickPlayableClipsForVariant(resolved);
    return clips.length > 0 || Boolean(resolved.aura?.enabled);
  }

  static playForItem({ actor, item, sourceToken = null, targetTokens = null, targetPoint = null, variantHint = "" } = {}) {
    if (!actor || !item || !canvas?.ready) return false;
    const fromPoint = sourceToken?.center
      ? { x: sourceToken.center.x, y: sourceToken.center.y, token: sourceToken }
      : null;
    let targetPoints = null;
    if (Array.isArray(targetTokens) && targetTokens.length > 0) {
      targetPoints = targetTokens
        .filter(t => t?.center)
        .map(t => ({ x: t.center.x, y: t.center.y, token: t }));
    } else if (targetPoint && Number.isFinite(targetPoint.x) && Number.isFinite(targetPoint.y)) {
      targetPoints = [{ x: targetPoint.x, y: targetPoint.y }];
    }
    this.broadcastAndPlay(actor, item, { fromPoint, targetPoints, variantHint });
    return this.hasConfiguredAnimationForItem(actor, item, variantHint);
  }

  static broadcastAndPlay(actor, item, { fromPoint = null, targetPoints = null, variantHint = "" } = {}) {
    if (!actor || !item || !canvas?.ready) return;
    const resolved = this.resolveItemVfxConfig(actor, item, variantHint);
    if (!resolved) return;

    const clips = pickPlayableClipsForVariant(resolved);
    if (clips.length === 0 && !resolved.aura?.enabled) return;

    // Short debounce so Attack + PostUse hooks on the same activation never double-fire
    const dedupeKey = `${actor.id}:${item.id || item.name}:${resolved.variantKey}`;
    const now = Date.now();
    if (now - (this._recentTriggers.get(dedupeKey) || 0) < 900) return;
    this._recentTriggers.set(dedupeKey, now);

    const actorCenter = this._getActorTokenCenter(actor);
    const casterCenter = fromPoint || actorCenter;
    if (!casterCenter) return;
    let destinations = Array.isArray(targetPoints) && targetPoints.length > 0
      ? targetPoints
      : this._resolveTargetCenters(casterCenter);

    const fromSize = this._getTokenSizePx(casterCenter?.token || actorCenter?.token, casterCenter);
    const fromRotationDeg = this._getTokenRotationDeg(casterCenter?.token || actorCenter?.token);

    const itemSlug = normalizeKey(item.name);
    const affectedClips = clips.filter(c => Boolean(c?.applyToAffectedTokens));
    const standardClips = clips.filter(c => !c?.applyToAffectedTokens);
    const hasExplicitTargets = Array.isArray(targetPoints) && targetPoints.length > 0;

    // Clean directional fallback when a melee lunge attack (e.g. Osiris's Shadow Strike) is rolled without a selected target
    const hasDirectionalMeleeLunge = standardClips.some(
      c => isMeleeLungeVideoClip(c) && (c.startAnchor || "caster") === "caster" && (c.endAnchor || "target") === "target"
    );
    if (
      hasDirectionalMeleeLunge &&
      destinations.length === 1 &&
      Math.hypot((destinations[0]?.x ?? 0) - casterCenter.x, (destinations[0]?.y ?? 0) - casterCenter.y) < 4
    ) {
      const gridSz = Math.max(20, Number(canvas?.scene?.grid?.size || 100));
      const fallbackPt = resolveDirectionalFallbackTargetPoint(casterCenter, fromRotationDeg, gridSz);
      if (fallbackPt) {
        destinations = [fallbackPt];
      }
    }
    this._recentEffectTokenTriggers ??= new Map();

    const emitBatch = (batchClips, batchDests, { includeAura = false, forcePerTokenKey = false } = {}) => {
      if (batchClips.length === 0 && !includeAura) return;
      const hasPerTokenLoop =
        forcePerTokenKey || batchClips.some(c => Boolean(c?.loop && (c?.followTarget || c?.applyToAffectedTokens)));
      let auraSent = false;
      const payloadsToEmit = [];
      for (const dest of batchDests) {
        const toSize = this._getTokenSizePx(dest?.token, dest);
        const targetTokenId = dest?.token?.id || "";
        const targetActorId = dest?.token?.actor?.id || "";
        if (forcePerTokenKey && targetTokenId) {
          const tKey = `${actor.id}:${itemSlug}:${targetTokenId}`;
          if (Date.now() - (this._recentEffectTokenTriggers.get(tKey) || 0) < 1200) continue;
          this._recentEffectTokenTriggers.set(tKey, Date.now());
        }
        const payload = {
          sceneId: canvas.scene?.id || "",
          loopGroupKey:
            hasPerTokenLoop && targetTokenId
              ? `${actor.id}:${itemSlug}:${targetTokenId}`
              : `${actor.id}:${itemSlug}`,
          actorId: actor.id,
          targetTokenId,
          targetActorId,
          itemSlug,
          itemName: item.name,
          variantKey: resolved.variantKey,
          clips: batchClips,
          trail: null,
          area: null,
          aura: includeAura && !auraSent ? resolved.aura || null : null,
          from: { x: casterCenter.x, y: casterCenter.y },
          to: { x: dest.x, y: dest.y },
          fromSize,
          toSize,
          fromRotationDeg
        };
        auraSent = true;
        this.playPayloadLocally(payload);
        payloadsToEmit.push(payload);
      }
      emitWorkshopVfxPayloads(payloadsToEmit);
    };

    if (standardClips.length > 0 || (resolved.aura?.enabled && affectedClips.length === 0)) {
      emitBatch(standardClips, destinations, { includeAura: Boolean(resolved.aura?.enabled) });
    }

    if (affectedClips.length > 0) {
      const affectedFromEffects = this._findAffectedTokensForItem(actor, item.name);
      const mergedDests = [];
      const seenIds = new Set();
      const pushDest = d => {
        if (!d) return;
        const tid = d.token?.id || "";
        if (tid) {
          if (seenIds.has(tid)) return;
          seenIds.add(tid);
        }
        mergedDests.push(d);
      };
      if (hasExplicitTargets) {
        for (const d of targetPoints) pushDest(d);
      }
      for (const d of affectedFromEffects) pushDest(d);
      // If no token has the matching ActiveEffect yet (e.g. a target picker dialog is open),
      // `createActiveEffect` will trigger `affectedClips` on each recipient the instant it is applied.
      if (mergedDests.length > 0) {
        emitBatch(affectedClips, mergedDests, {
          includeAura: Boolean(resolved.aura?.enabled) && standardClips.length === 0,
          forcePerTokenKey: true
        });
      } else if (resolved.aura?.enabled && standardClips.length === 0) {
        emitBatch([], [casterCenter], { includeAura: true });
      }
    }
  }

  /* ======================================================================== */
  /*  ANIMATED SUMMON TOKENS (SPIRITUAL WEAPON TOP HAT & TENTACLE OF DEEPS)   */
  /* ======================================================================== */

  static getDefaultSummonConfigs(summonType) {
    if (summonType === "spiritual-weapon") {
      return {
        token: {
          enabled: true,
          summonType: "spiritual-weapon",
          scale: 1.15,
          opacity: 0.96,
          speed: 1.0,
          tint: "",
          attackSyncDelayMs: 260
        },
        trail: {
          animationId: "custom:spectral-tophat-ray-hd",
          animationName: "Spiritual Weapon — Raio Espectral Carregado (HD)",
          mediaType: "image",
          mediaUrl: "/custom-animations/summons/spectral-tophat-ray-hd.png",
          foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/summons/spectral-tophat-ray-hd.png",
          animationMode: "spectral-ray",
          proceduralStyle: "spectral-ray",
          scale: 1.1,
          speed: 1.0,
          delay: 0,
          startAnchor: "caster",
          endAnchor: "target",
          anchorMode: "stretch",
          tint: "",
          opacity: 0.96,
          rotation: 0,
          offsetX: 0,
          offsetY: 0,
          loop: false
        },
        area: null
      };
    }
    return {
      token: {
        enabled: true,
        summonType: "tentacle-of-the-deeps",
        scale: 1.15,
        opacity: 0.96,
        speed: 1.0,
        tint: "",
        attackSyncDelayMs: 420
      },
      trail: null,
      area: {
        animationId: "custom:tentacle-abyssal-smash-hd",
        animationName: "Tentacle of the Deeps — Explosão Aquosa Espectral (HD)",
        mediaType: "image",
        mediaUrl: "/custom-animations/summons/tentacle-abyssal-smash-hd.png",
        foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/summons/tentacle-abyssal-smash-hd.png",
        animationMode: "abyssal-smash",
        proceduralStyle: "abyssal-smash",
        scale: 1.15,
        speed: 1.0,
        delay: 0,
        startAnchor: "target",
        endAnchor: "target",
        anchorMode: "stretch",
        tint: "",
        opacity: 0.96,
        rotation: 0,
        offsetX: 0,
        offsetY: 0,
        loop: false
      }
    };
  }

  static _ensureSummonLayer() {
    if (!canvas?.ready || !canvas?.stage) return null;
    const host =
      (canvas.interface && typeof canvas.interface.addChild === "function" && canvas.interface) ||
      (canvas.effects && typeof canvas.effects.addChild === "function" && canvas.effects) ||
      canvas.primary ||
      canvas.stage;

    if (this._summonLayer && !this._summonLayer.destroyed && this._summonLayer.parent === host) {
      return this._summonLayer;
    }

    if (this._summonLayer && !this._summonLayer.destroyed && this._summonLayer.parent) {
      try {
        this._summonLayer.parent.removeChild(this._summonLayer);
      } catch (_e) {}
    }

    const layer = new PIXI.Container();
    layer.name = "CoriaAnimatedSummonLayer";
    layer.eventMode = "none";
    layer.interactiveChildren = false;
    layer.zIndex = 9500;
    layer.sortLayer = 9500;
    layer.elevation = 95000;
    host.addChild(layer);
    this._summonLayer = layer;
    return layer;
  }

  static _getTokenSummonInfo(token) {
    if (!token) return null;
    const sd =
      token.document?.flags?.[MODULE_ID]?.summonData ||
      token.actor?.flags?.[MODULE_ID]?.summonData ||
      null;
    if (!sd?.isCoriaSummonToken) return null;
    if (sd.summonType !== "spiritual-weapon" && sd.summonType !== "tentacle-of-the-deeps") return null;
    return sd;
  }

  static syncAllSummonTokens() {
    try {
      if (!canvas?.ready || !canvas?.tokens?.placeables) return;
      const layer = this._ensureSummonLayer();
      if (!layer) return;

      const activeIds = new Set();
      for (const token of canvas.tokens.placeables) {
        if (!token || token.destroyed) continue;
        const sd = this._getTokenSummonInfo(token);
        if (!sd) continue;

        activeIds.add(token.id);

        // Hide static token mesh if a legacy pre-patch token still carries a jpg texture so ONLY the 60 FPS animated summon renders!
        if (token.mesh && !token.mesh.destroyed) {
          const src = String(token.document?.texture?.src || "");
          if (!src.includes("transparent-token.png")) {
            token.mesh.alpha = 0;
          }
        }

        const casterActor = (sd.casterActorId && game.actors?.get(sd.casterActorId)) || null;
        const tokCfg = this.resolveSummonTokenConfig(casterActor, sd.summonType);
        const gridPx = Number(canvas.scene?.grid?.size || 100) * Math.max(0.5, Number(token.document?.width || 1));
        const sig = JSON.stringify({
          t: sd.summonType,
          g: Math.round(gridPx)
        });

        let rec = this._summonRigs.get(token.id);
        if (rec && rec.signature !== sig) {
          rec.stop();
          this._summonRigs.delete(token.id);
          rec = null;
        }
        if (!rec) {
          rec = this._createSummonRigForToken(token, sd.summonType, tokCfg, gridPx, sig, layer);
          if (rec) this._summonRigs.set(token.id, rec);
        } else {
          rec.updateConfig(tokCfg);
        }
      }

      for (const [tokenId, rec] of Array.from(this._summonRigs.entries())) {
        if (!activeIds.has(tokenId)) {
          rec.stop();
          this._summonRigs.delete(tokenId);
        }
      }
    } catch (err) {
      console.warn("[CoriaWorkshopVfx] Error in syncAllSummonTokens:", err);
    }
  }

  static _createSummonRigForToken(token, summonType, initialCfg, cellPx, signature, parentLayer) {
    const ticker = canvas.app?.ticker;
    if (!ticker || !parentLayer) return null;

    const isTopHat = summonType === "spiritual-weapon";
    const spriteUrl = isTopHat
      ? "modules/altarion-aitusa/assets/vfx/summons/spectral-tophat-hd.png"
      : "modules/altarion-aitusa/assets/vfx/summons/tentacle-rope-hd.png";

    let liveCfg = { ...initialCfg };
    const root = new PIXI.Container();
    root.name = `CoriaSummonRig_${token.id}`;
    root.eventMode = "none";
    parentLayer.addChild(root);

    const makeSp = (texObj, useAdd = false) => {
      const sp = new PIXI.Sprite(texObj);
      sp.anchor.set(0.5, 0.5);
      if (useAdd && PIXI.BLEND_MODES?.ADD !== undefined) sp.blendMode = PIXI.BLEND_MODES.ADD;
      return sp;
    };

    const motes = [];
    for (let i = 0; i < 16; i++) {
      const s1 = Math.sin(i * 12.9898 + 3.1415) * 43758.5453;
      const s2 = Math.sin(i * 78.233 + 2.7182) * 43758.5453;
      const s3 = Math.sin(i * 39.425 + 1.618) * 43758.5453;
      motes.push({
        f1: s1 - Math.floor(s1),
        f2: s2 - Math.floor(s2),
        f3: s3 - Math.floor(s3),
        alt: i % 2 === 0
      });
    }

    // --- TOP HAT RIG NODES ---
    let haloWrap = null;
    let haloOuter = null;
    let haloInner = null;
    let backParticlesWrap = null;
    let backParticlesFilter = null;
    let hatOccluderSp = null;
    let spriteRig = null;
    let glowSp = null;
    let mainSp = null;
    let chargeWrap = null;
    let chargeRingOuter = null;
    let chargeRingInner = null;
    let chargeCoreSp = null;

    // --- 28-BONE SKELETAL TENTACLE RIG NODES ---
    const BONE_COUNT = 28;
    const ROPE_LEN = 1024;
    const SEG_LEN = ROPE_LEN / (BONE_COUNT - 1);
    let puddleWrap = null;
    let puddleMain = null;
    let puddleGlow = null;
    let smashPuddleWrap = null;
    let smashPuddleSp = null;
    let ropeHolder = null;
    let spinePts = null;
    let trailPts = null;
    let mainRope = null;
    let glowRope = null;
    let trailRope = null;

    const particleSprites = [];

    if (isTopHat) {
      const ringTex = PIXI.Texture.from(this._stampLocalAssetUrl("modules/altarion-aitusa/assets/vfx/summons/spectral-magic-ring-hd.png"));
      const sparkTex = PIXI.Texture.from(this._stampLocalAssetUrl("modules/altarion-aitusa/assets/vfx/summons/spectral-spark-mote-hd.png"));
      const hatMaskTex = PIXI.Texture.from(this._stampLocalAssetUrl("modules/altarion-aitusa/assets/vfx/summons/spectral-tophat-mask-hd.png"));

      haloWrap = new PIXI.Container();
      haloOuter = makeSp(ringTex, true);
      haloInner = makeSp(ringTex, true);
      haloWrap.addChild(haloOuter, haloInner);
      root.addChild(haloWrap);

      // Floating celestial particle motes sit on an isolated layer BELOW the Top Hat sprite
      // with a pixel-exact solid ERASE silhouette occluder matching the Top Hat's live pose.
      // This guarantees ZERO particles ever bleed through the translucent crown/brim even at opacity < 1.0!
      backParticlesWrap = new PIXI.Container();
      for (let i = 0; i < 16; i++) {
        const sp = makeSp(sparkTex, true);
        sp.alpha = 0;
        particleSprites.push(sp);
        backParticlesWrap.addChild(sp);
      }

      const eraseMode =
        PIXI.BLEND_MODES?.ERASE !== undefined
          ? PIXI.BLEND_MODES.ERASE
          : PIXI.BLEND_MODES?.DST_OUT;
      if (typeof PIXI.AlphaFilter === "function" && eraseMode !== undefined) {
        hatOccluderSp = new PIXI.Sprite(hatMaskTex);
        hatOccluderSp.anchor.set(0.5, 0.56);
        hatOccluderSp.alpha = 1;
        hatOccluderSp.blendMode = eraseMode;
        backParticlesWrap.addChild(hatOccluderSp);

        backParticlesFilter = new PIXI.AlphaFilter(1);
        backParticlesFilter.padding = 8;
        if (typeof window !== "undefined") {
          backParticlesFilter.resolution = Math.min(2, window.devicePixelRatio || 1);
        }
        if (PIXI.BLEND_MODES?.ADD !== undefined) {
          backParticlesFilter.blendMode = PIXI.BLEND_MODES.ADD;
        }
        backParticlesWrap.filters = [backParticlesFilter];
      }
      root.addChild(backParticlesWrap);

      spriteRig = new PIXI.Container();
      root.addChild(spriteRig);

      const hatTex = PIXI.Texture.from(this._stampLocalAssetUrl(spriteUrl));
      glowSp = makeSp(hatTex, true);
      mainSp = makeSp(hatTex, false);
      glowSp.anchor.set(0.5, 0.56);
      mainSp.anchor.set(0.5, 0.56);
      spriteRig.addChild(glowSp, mainSp);

      chargeWrap = new PIXI.Container();
      chargeRingOuter = makeSp(ringTex, true);
      chargeRingInner = makeSp(ringTex, true);
      chargeCoreSp = makeSp(sparkTex, true);
      chargeRingOuter.alpha = 0;
      chargeRingInner.alpha = 0;
      chargeCoreSp.alpha = 0;
      chargeWrap.addChild(chargeRingOuter, chargeRingInner, chargeCoreSp);
      root.addChild(chargeWrap);
    } else {
      const puddleTex = PIXI.Texture.from(this._stampLocalAssetUrl("modules/altarion-aitusa/assets/vfx/summons/tentacle-water-puddle-hd.png"));
      const dropTex = PIXI.Texture.from(this._stampLocalAssetUrl("modules/altarion-aitusa/assets/vfx/summons/tentacle-particle-hd.png"));
      const ropeTex = PIXI.Texture.from(this._stampLocalAssetUrl("modules/altarion-aitusa/assets/vfx/summons/tentacle-rope-hd.png"));

      puddleWrap = new PIXI.Container();
      puddleMain = makeSp(puddleTex, false);
      puddleGlow = makeSp(puddleTex, true);
      puddleWrap.addChild(puddleMain, puddleGlow);
      root.addChild(puddleWrap);

      smashPuddleWrap = new PIXI.Container();
      smashPuddleSp = makeSp(puddleTex, true);
      smashPuddleSp.alpha = 0;
      smashPuddleWrap.addChild(smashPuddleSp);
      root.addChild(smashPuddleWrap);

      ropeHolder = new PIXI.Container();
      root.addChild(ropeHolder);

      const RopeClass = PIXI.SimpleRope || PIXI.MeshRope;
      if (RopeClass) {
        spinePts = [];
        trailPts = [];
        for (let i = 0; i < BONE_COUNT; i++) {
          spinePts.push(new PIXI.Point(0, -i * SEG_LEN));
          trailPts.push(new PIXI.Point(0, -i * SEG_LEN));
        }
        trailRope = new RopeClass(ropeTex, trailPts);
        if (PIXI.BLEND_MODES?.ADD !== undefined) trailRope.blendMode = PIXI.BLEND_MODES.ADD;
        trailRope.alpha = 0;

        mainRope = new RopeClass(ropeTex, spinePts);
        glowRope = new RopeClass(ropeTex, spinePts);
        if (PIXI.BLEND_MODES?.ADD !== undefined) glowRope.blendMode = PIXI.BLEND_MODES.ADD;
        ropeHolder.addChild(trailRope, mainRope, glowRope);
      } else {
        spriteRig = new PIXI.Container();
        const fallbackTex = PIXI.Texture.from(this._stampLocalAssetUrl("modules/altarion-aitusa/assets/vfx/summons/spectral-tentacle-hd.png"));
        glowSp = makeSp(fallbackTex, true);
        mainSp = makeSp(fallbackTex, false);
        glowSp.anchor.set(0.5, 0.9);
        mainSp.anchor.set(0.5, 0.9);
        spriteRig.addChild(glowSp, mainSp);
        ropeHolder.addChild(spriteRig);
      }

      for (let i = 0; i < 16; i++) {
        const sp = makeSp(dropTex, true);
        sp.alpha = 0;
        particleSprites.push(sp);
        root.addChild(sp);
      }
    }

    let destroyed = false;
    let idleSec = 0;
    let state = "idle";
    let attackSec = 0;
    let attackAngle = 0;
    const attackDurationSec = isTopHat ? 1.06 : 1.22;

    const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
    const smoothstep = (e0, e1, x) => {
      const t = clamp01((x - e0) / Math.max(1e-5, e1 - e0));
      return t * t * (3 - 2 * t);
    };

    const computeTentacleIdleAngle = (s, tSec) => {
      const rootDamp = smoothstep(0.0, 0.16, s);
      const sway1 = Math.sin(tSec * 1.9 - s * 3.15) * (0.44 * Math.pow(s, 0.82));
      const sway2 = Math.sin(tSec * 3.25 - s * 5.3 + 1.05) * (0.17 * Math.pow(s, 1.25));
      const curlCycle = 0.52 + 0.48 * Math.sin(tSec * 1.35 + 0.65);
      const tipMask = s <= 0.56 ? 0 : Math.pow((s - 0.56) / 0.44, 1.5);
      const tipCurl = curlCycle * tipMask * 1.52;
      return -Math.PI / 2 + (sway1 + sway2 + tipCurl) * rootDamp;
    };

    const computeTentacleAttackAngle = (s, pAttack, tSec, dirX) => {
      const idleAng = computeTentacleIdleAngle(s, tSec);
      const d = dirX >= 0 ? 1 : -1;
      const rootDamp = smoothstep(0.0, 0.12, s);

      const tremor = Math.sin(pAttack * 62 - s * 4.5) * 0.055 * s;
      const coilAng =
        -Math.PI / 2 +
        (-d * (0.28 * s + 0.55 * Math.pow(s, 1.15) + 2.38 * Math.pow(s, 1.68)) + tremor) * rootDamp;

      const tipLag = Math.pow(Math.max(0, s - 0.22) / 0.78, 1.48);
      const rearAng = -Math.PI / 2 + d * (0.24 * Math.pow(s, 0.55) - 1.58 * tipLag) * rootDamp;

      const flatCurve = 0.52 * smoothstep(0.0, 0.25, s) + 1.12 * smoothstep(0.12, 0.5, s);
      const smashAng = -Math.PI / 2 + d * flatCurve;

      if (pAttack < 0.28) {
        const k = smoothstep(0.0, 0.28, pAttack);
        return idleAng + (coilAng - idleAng) * k;
      }
      if (pAttack < 0.45) {
        const k = smoothstep(0.28, 0.45, pAttack);
        return coilAng + (rearAng - coilAng) * k;
      }
      if (pAttack < 0.64) {
        const strikeNorm = (pAttack - 0.45) / 0.19;
        const boneK = clamp01(strikeNorm * 1.44 - s * 0.44);
        const whipEase = boneK < 0.5 ? 4 * boneK * boneK * boneK : 1 - Math.pow(-2 * boneK + 2, 3) / 2;
        return rearAng + (smashAng - rearAng) * whipEase;
      }
      if (pAttack < 0.78) {
        const qt = pAttack - 0.64;
        const quiver = Math.sin(qt * 58 - s * 2.8) * Math.exp(-qt * 15) * 0.24 * Math.pow(s, 0.9);
        return smashAng + d * quiver;
      }
      const recNorm = (pAttack - 0.78) / 0.22;
      const recBoneK = smoothstep(0.0, 1.0, clamp01(recNorm * 1.32 - s * 0.32));
      return smashAng + (idleAng - smashAng) * recBoneK;
    };

    const writeTentacleSpine = (pts, useAttack, pVal, tSec, dirX) => {
      let cx = 0;
      let cy = 0;
      pts[0].set(0, 0);
      for (let i = 1; i < BONE_COUNT; i++) {
        const s = i / (BONE_COUNT - 1);
        const ang = useAttack ? computeTentacleAttackAngle(s, pVal, tSec, dirX) : computeTentacleIdleAngle(s, tSec);
        cx += Math.cos(ang) * SEG_LEN;
        cy += Math.sin(ang) * SEG_LEN;
        pts[i].set(cx, cy);
      }
      return { tipX: cx, tipY: cy };
    };

    const getHatBaseScale = () => {
      if (!mainSp) return 1;
      const tw = mainSp.texture?.baseTexture?.valid && mainSp.texture.width >= 64 ? mainSp.texture.width : 1024;
      return (cellPx * 1.18 * (Number(liveCfg.scale || 1.15))) / tw;
    };

    const onTick = (delta, viewportBounds = null) => {
      try {
        if (destroyed || !canvas?.ready) return;
        if (!token || token.destroyed || token.document?.hidden || !token.visible) {
          root.visible = false;
          return;
        }
        root.visible = true;

        // Track token's exact visual frame center at 60 FPS (zero drag/animation lag!)
        const gridSz = Number(canvas.scene?.grid?.size || 100);
        const cx = Number(token.x || 0) + Number(token.w || gridSz) / 2;
        const cy = Number(token.y || 0) + Number(token.h || gridSz) / 2;
        root.position.set(cx, cy);

        // Viewport culling: skip expensive 28-bone rope / particle updates when off-screen!
        if (viewportBounds && !isPointInViewportBounds(viewportBounds, cx, cy, cellPx * 2.5)) {
          return;
        }

        // Enforce hidden legacy mesh if Foundry redraws the token
        if (token.mesh && !token.mesh.destroyed) {
          const src = String(token.document?.texture?.src || "");
          if (!src.includes("transparent-token.png") && token.mesh.alpha !== 0) {
            token.mesh.alpha = 0;
          }
        }

        const spd = Math.min(2.5, Math.max(0.3, Number(liveCfg.speed || 1)));
        const dt = (delta / 60) * spd;
        idleSec += dt;

        const customTint = liveCfg.tint ? hexToPixiInt(liveCfg.tint, 0xffffff) : null;
        const uScale = Number(liveCfg.scale || 1.15);
        const kGrid = cellPx / 70;
        const baseAlpha = Math.min(1, Math.max(0.2, Number(liveCfg.opacity ?? 0.96)));
        root.alpha = isTopHat ? 1 : baseAlpha;

        let p = 0;
        if (state === "attack") {
          attackSec += dt;
          p = attackSec / attackDurationSec;
          if (p >= 1) {
            state = "idle";
            attackSec = 0;
            p = 0;
          }
        }

        if (isTopHat) {
          const cCyan = customTint || 0x38bdf8;
          const cGold = customTint ? brightenHexInt(customTint, 0.35) : 0xfde047;
          const baseSc = getHatBaseScale();
          const ringW =
            haloOuter?.texture?.baseTexture?.valid && haloOuter.texture.width >= 64 ? haloOuter.texture.width : 1024;
          const sparkW =
            chargeCoreSp?.texture?.baseTexture?.valid && chargeCoreSp.texture.width >= 64
              ? chargeCoreSp.texture.width
              : 1024;

          haloWrap.alpha = baseAlpha;
          spriteRig.alpha = baseAlpha;
          if (chargeWrap) chargeWrap.alpha = baseAlpha;
          if (backParticlesFilter) {
            backParticlesFilter.alpha = baseAlpha;
          } else if (backParticlesWrap) {
            backParticlesWrap.alpha = baseAlpha;
          }
          if (backParticlesWrap && hatOccluderSp) {
            backParticlesWrap.visible = Boolean(hatOccluderSp.texture?.baseTexture?.valid);
          }

          const haloPulse = 0.92 + 0.08 * Math.sin(idleSec * 2.5);
          const haloPx = cellPx * 1.16 * uScale * haloPulse;
          haloWrap.position.set(0, cellPx * 0.32);
          haloWrap.scale.set(1, 0.42);
          haloOuter.scale.set(haloPx / ringW);
          haloOuter.rotation = idleSec * 0.55;
          haloOuter.alpha = 0.72 + 0.14 * Math.sin(idleSec * 2.8);
          haloOuter.tint = customTint || 0xffffff;
          haloInner.scale.set((haloPx * 0.68) / ringW);
          haloInner.rotation = -idleSec * 0.92;
          haloInner.alpha = 0.55;
          haloInner.tint = cGold;

          const idleBobY = -cellPx * 0.08 + Math.sin(idleSec * 2.5) * (cellPx * 0.09);
          const idleRot = Math.sin(idleSec * 1.55) * 0.085;
          let hatScX = 1;
          let hatScY = 1;

          if (state === "idle") {
            spriteRig.position.set(0, idleBobY);
            spriteRig.rotation = idleRot;
            spriteRig.skew.set(0, 0);
            mainSp.scale.set(baseSc);
            mainSp.tint = customTint || 0xffffff;
            glowSp.scale.set(baseSc * 1.07);
            glowSp.tint = cCyan;
            glowSp.alpha = 0.34 + 0.18 * Math.sin(idleSec * 3.2);

            chargeRingOuter.alpha = 0;
            chargeRingInner.alpha = 0;
            chargeCoreSp.alpha = 0;

            for (let i = 0; i < particleSprites.length; i++) {
              const sp = particleSprites[i];
              if (i >= 12) {
                sp.alpha = 0;
                continue;
              }
              const m = motes[i];
              const phase = (idleSec * (0.26 + m.f2 * 0.2) + m.f1) % 1;
              const ang = m.f3 * Math.PI * 2 + idleSec * (m.alt ? 0.72 : -0.58);
              const mx = Math.cos(ang) * cellPx * (0.3 + m.f2 * 0.28) * uScale;
              const my = cellPx * 0.28 - phase * cellPx * 0.92 * uScale;
              const spPx = (11 + m.f3 * 12) * kGrid * uScale * (0.65 + 0.45 * Math.sin(phase * Math.PI));
              sp.position.set(mx, my);
              sp.scale.set(spPx / sparkW);
              sp.rotation = idleSec * (m.alt ? 1.8 : -1.5) + m.f1 * 6;
              sp.alpha = Math.sin(phase * Math.PI) * 0.9;
              sp.tint = m.alt ? cGold : cCyan;
            }
          } else {
            const ux = Math.cos(attackAngle);
            const uy = Math.sin(attackAngle);
            const dirX = ux >= 0 ? 1 : -1;
            let tilt = 0;
            let ox = 0;
            let oy = idleBobY;
            let scX = 1;
            let scY = 1;
            let glowA = 0.55;

            if (p < 0.42) {
              const c = p / 0.42;
              const ease = 1 - Math.pow(1 - c, 2.5);
              const vib = Math.sin(c * Math.PI * 16) * (0.03 + 0.045 * c);
              tilt = dirX * 0.52 * ease + vib;
              ox = -ux * (cellPx * 0.08 * ease) + Math.sin(c * 42) * 1.8 * kGrid;
              oy = idleBobY - cellPx * 0.05 * ease + uy * (cellPx * 0.06 * ease);
              scX = 1 + 0.07 * ease;
              scY = 1 - 0.06 * ease;
              glowA = 0.45 + 0.55 * ease;

              const chX = ox + ux * cellPx * 0.34 * uScale;
              const chY = oy + uy * cellPx * 0.34 * uScale;
              const ringPx = (74 - 30 * Math.pow(c, 0.85)) * kGrid * uScale;
              chargeRingOuter.position.set(chX, chY);
              chargeRingOuter.scale.set(ringPx / ringW);
              chargeRingOuter.rotation = c * 2.8;
              chargeRingOuter.alpha = Math.min(1, c * 1.4) * 0.95;
              chargeRingOuter.tint = customTint || 0xffffff;

              chargeRingInner.position.set(chX, chY);
              chargeRingInner.scale.set((ringPx * 0.62) / ringW);
              chargeRingInner.rotation = -c * 4.2;
              chargeRingInner.alpha = Math.min(1, c * 1.35) * 0.9;
              chargeRingInner.tint = cGold;

              const corePx = (14 + 34 * Math.pow(c, 0.72)) * kGrid * uScale;
              chargeCoreSp.position.set(chX, chY);
              chargeCoreSp.scale.set(corePx / sparkW);
              chargeCoreSp.rotation = c * 1.8;
              chargeCoreSp.alpha = Math.min(1, c * 1.4);
              chargeCoreSp.tint = 0xffffff;

              for (let i = 0; i < particleSprites.length; i++) {
                const sp = particleSprites[i];
                const m = motes[i];
                const a = m.f1 * Math.PI * 2 + c * 2.5;
                const rr = (46 * (1 - c) + 5) * (0.65 + m.f2 * 0.55) * kGrid * uScale;
                const spPx = (12 + m.f3 * 13) * kGrid * uScale;
                sp.position.set(chX + Math.cos(a) * rr, chY + Math.sin(a) * rr);
                sp.scale.set(spPx / sparkW);
                sp.rotation = a + c * 3.5;
                sp.alpha = Math.min(1, c * 1.35) * 0.94;
                sp.tint = m.alt ? cGold : cCyan;
              }
            } else if (p < 0.7) {
              const b = (p - 0.42) / 0.28;
              const snap = Math.sin(b * Math.PI);
              tilt = dirX * (0.52 * (1 - b * 1.35));
              ox = -ux * (cellPx * 0.2 * snap);
              oy = idleBobY - uy * (cellPx * 0.14 * snap);
              scX = 1 - 0.08 * snap;
              scY = 1 + 0.1 * snap;
              glowA = 0.95 * (1 - b * 0.4);

              const mX = ux * cellPx * 0.36 * uScale;
              const mY = idleBobY + uy * cellPx * 0.36 * uScale;
              const flashFade = Math.max(0, 1 - b * 1.25);

              const ringPx = (44 + 62 * Math.pow(b, 0.55)) * kGrid * uScale;
              chargeRingOuter.position.set(mX, mY);
              chargeRingOuter.scale.set(ringPx / ringW);
              chargeRingOuter.rotation = 2.8 + b * 2.4;
              chargeRingOuter.alpha = flashFade * 0.95;
              chargeRingOuter.tint = customTint || 0xffffff;

              chargeRingInner.position.set(mX, mY);
              chargeRingInner.scale.set((ringPx * 0.65) / ringW);
              chargeRingInner.rotation = -4.2 - b * 3.2;
              chargeRingInner.alpha = flashFade * 0.85;
              chargeRingInner.tint = cGold;

              chargeCoreSp.position.set(mX, mY);
              chargeCoreSp.scale.set((52 * kGrid * uScale * (0.6 + 0.5 * flashFade)) / sparkW);
              chargeCoreSp.rotation = b * 3.5;
              chargeCoreSp.alpha = flashFade;
              chargeCoreSp.tint = 0xffffff;

              for (let i = 0; i < particleSprites.length; i++) {
                const sp = particleSprites[i];
                const m = motes[i];
                const a = m.f1 * Math.PI * 2 + b * 1.1;
                const rr = (10 + Math.pow(b, 0.5) * (38 + m.f2 * 26)) * kGrid * uScale;
                const spPx = (13 + m.f3 * 14) * kGrid * uScale * flashFade;
                sp.position.set(mX + Math.cos(a) * rr, mY + Math.sin(a) * rr);
                sp.scale.set(spPx / sparkW);
                sp.rotation = a + b * 4;
                sp.alpha = flashFade * 0.92;
                sp.tint = m.alt ? cGold : cCyan;
              }
            } else {
              const r = (p - 0.7) / 0.3;
              const ease = r * r * (3 - 2 * r);
              tilt = dirX * -0.18 * (1 - ease) + idleRot * ease;
              glowA = 0.55 * (1 - ease) + 0.38 * ease;
              chargeRingOuter.alpha = 0;
              chargeRingInner.alpha = 0;
              chargeCoreSp.alpha = 0;
              for (const sp of particleSprites) sp.alpha = 0;
            }

            hatScX = scX;
            hatScY = scY;
            spriteRig.position.set(ox, oy);
            spriteRig.rotation = tilt;
            spriteRig.skew.set(0, 0);
            mainSp.scale.set(baseSc * scX, baseSc * scY);
            mainSp.tint = customTint || 0xffffff;
            glowSp.scale.set(baseSc * scX * 1.1, baseSc * scY * 1.1);
            glowSp.tint = cGold;
            glowSp.alpha = glowA;
          }

          // Sync pixel-exact ERASE silhouette occluder to match the Top Hat's live floating/attacking pose 1:1
          if (hatOccluderSp) {
            const maskW =
              hatOccluderSp.texture?.baseTexture?.valid && hatOccluderSp.texture.width >= 64
                ? hatOccluderSp.texture.width
                : 512;
            const maskBaseSc = (cellPx * 1.18 * uScale) / maskW;
            hatOccluderSp.position.set(spriteRig.x, spriteRig.y);
            hatOccluderSp.rotation = spriteRig.rotation;
            hatOccluderSp.scale.set(maskBaseSc * hatScX, maskBaseSc * hatScY);
            hatOccluderSp.alpha = 1;
          }
        } else {
          // --- PARVA'S TENTACLE OF THE DEEPS (28-BONE SKELETAL ROPE + HD WATER PUDDLE + HD DROPLET PARTICLES) ---
          const cAqua = customTint || 0x2dd4bf;
          const cViolet = customTint ? darkenHexInt(customTint, 0.72) : 0x9333ea;
          const cCyan = customTint ? brightenHexInt(customTint, 0.45) : 0x67e8f9;
          const baseY = cellPx * 0.32;
          const dirX = Math.cos(attackAngle) >= 0 ? 1 : -1;

          const puddleW =
            puddleMain?.texture?.baseTexture?.valid && puddleMain.texture.width >= 64 ? puddleMain.texture.width : 1024;
          const dropW =
            particleSprites[0]?.texture?.baseTexture?.valid && particleSprites[0].texture.width >= 32
              ? particleSprites[0].texture.width
              : 256;

          const pPulse = 0.94 + 0.06 * Math.sin(idleSec * 2.4);
          const puddlePx = cellPx * 1.24 * uScale * pPulse;
          puddleWrap.position.set(0, baseY);
          puddleWrap.scale.set(1, 0.48);
          puddleMain.scale.set(puddlePx / puddleW);
          puddleMain.rotation = idleSec * 0.44;
          puddleMain.alpha = 0.92;
          puddleMain.tint = customTint || 0xffffff;

          puddleGlow.scale.set((puddlePx * 1.05) / puddleW);
          puddleGlow.rotation = -idleSec * 0.31;
          puddleGlow.alpha = state === "attack" ? 0.56 : 0.36 + 0.14 * Math.sin(idleSec * 3.1);
          puddleGlow.tint = cCyan;

          const ropeUniformScale = (cellPx * 1.48 * uScale) / ROPE_LEN;
          ropeHolder.position.set(0, baseY);
          ropeHolder.scale.set(ropeUniformScale);

          let tipWorldX = 0;
          let tipWorldY = baseY - cellPx * 0.85 * uScale;

          if (mainRope && glowRope && spinePts) {
            const isAtk = state === "attack";
            const { tipX, tipY } = writeTentacleSpine(spinePts, isAtk, p, idleSec, dirX);
            tipWorldX = tipX * ropeUniformScale;
            tipWorldY = baseY + tipY * ropeUniformScale;

            mainRope.tint = customTint || 0xffffff;
            mainRope.alpha = 0.98;
            glowRope.tint = isAtk && p >= 0.42 && p < 0.78 ? cCyan : cAqua;
            glowRope.alpha = isAtk
              ? (p < 0.45 ? 0.38 + 0.48 * (p / 0.45) : p < 0.78 ? 0.86 * (1 - (p - 0.45) * 0.7) : 0.32)
              : 0.28 + 0.16 * Math.sin(idleSec * 2.8);

            if (trailRope && trailPts) {
              if (isAtk && p >= 0.45 && p <= 0.7) {
                writeTentacleSpine(trailPts, true, Math.max(0.42, p - 0.048), idleSec, dirX);
                const smearEnv = Math.sin(clamp01((p - 0.45) / 0.25) * Math.PI);
                trailRope.alpha = smearEnv * 0.52;
                trailRope.tint = cViolet;
              } else {
                trailRope.alpha = 0;
              }
            }
          }

          if (state === "idle") {
            smashPuddleSp.alpha = 0;
            for (let i = 0; i < particleSprites.length; i++) {
              const sp = particleSprites[i];
              if (i >= 12) {
                sp.alpha = 0;
                continue;
              }
              const m = motes[i];
              const phase = (idleSec * (0.24 + m.f2 * 0.2) + m.f1) % 1;
              const orbitA = m.f3 * Math.PI * 2 + idleSec * (m.alt ? 0.85 : -0.7);
              const bx = Math.cos(orbitA) * cellPx * (0.18 + m.f2 * 0.3) * uScale;
              const by = baseY - phase * cellPx * 1.05 * uScale;
              const spPx = (9 + m.f2 * 10) * kGrid * uScale * (0.6 + 0.5 * Math.sin(phase * Math.PI));
              sp.position.set(bx, by);
              sp.scale.set(spPx / dropW);
              sp.alpha = Math.sin(phase * Math.PI) * 0.88;
              sp.tint = m.alt ? 0xffffff : cViolet;
            }
          } else if (p < 0.6) {
            smashPuddleSp.alpha = 0;
            const c = p / 0.6;
            for (let i = 0; i < particleSprites.length; i++) {
              const sp = particleSprites[i];
              const m = motes[i];
              const boneIdx = Math.min(BONE_COUNT - 1, Math.max(4, Math.floor(m.f1 * (BONE_COUNT - 5)) + 4));
              const anchorX = spinePts ? spinePts[boneIdx].x * ropeUniformScale : 0;
              const anchorY = baseY + (spinePts ? spinePts[boneIdx].y * ropeUniformScale : -cellPx * 0.4);
              const a = m.f3 * Math.PI * 2 + c * 3.8;
              const dr = (8 + c * 26 * (0.55 + m.f2 * 0.65)) * kGrid * uScale;
              const spPx = (9 + m.f2 * 11) * kGrid * uScale * (0.65 + 0.35 * c);
              sp.position.set(anchorX + Math.cos(a) * dr, anchorY + Math.sin(a) * dr);
              sp.scale.set(spPx / dropW);
              sp.alpha = (0.55 + 0.4 * Math.sin(c * Math.PI)) * 0.9;
              sp.tint = m.alt ? 0xffffff : cViolet;
            }
          } else {
            const impP = clamp01((p - 0.6) / 0.34);
            const impFade = Math.max(0, 1 - impP);
            const smX = tipWorldX * 0.88;
            const smY = Math.max(baseY - cellPx * 0.12, tipWorldY);

            const smPx = cellPx * (0.45 + 1.35 * Math.pow(impP, 0.5)) * uScale;
            smashPuddleWrap.position.set(smX, smY);
            smashPuddleWrap.scale.set(1, 0.5);
            smashPuddleSp.scale.set(smPx / puddleW);
            smashPuddleSp.rotation = impP * 1.4;
            smashPuddleSp.alpha = impFade * 0.92;
            smashPuddleSp.tint = cCyan;

            for (let i = 0; i < particleSprites.length; i++) {
              const sp = particleSprites[i];
              const m = motes[i];
              const a = m.f1 * Math.PI * 2;
              const distR = (10 + Math.pow(impP, 0.55) * (40 + m.f2 * 34)) * kGrid * uScale;
              const arcLift = Math.sin(impP * Math.PI) * (14 + m.f3 * 18) * kGrid * uScale;
              const spPx = (11 + m.f3 * 12) * kGrid * uScale * (0.5 + 0.5 * impFade);
              sp.position.set(smX + Math.cos(a) * distR, smY + Math.sin(a) * distR * 0.52 - arcLift);
              sp.scale.set(spPx / dropW);
              sp.alpha = impFade * 0.95;
              sp.tint = m.alt ? 0xffffff : cViolet;
            }
          }
        }
      } catch (_e) {}
    };

    centralVfxTicker.add(onTick);
    onTick(1);

    const stop = () => {
      if (destroyed) return;
      destroyed = true;
      centralVfxTicker.remove(onTick);
      try {
        ticker.remove(onTick);
      } catch (_e) {}
      if (backParticlesWrap) backParticlesWrap.filters = null;
      if (root.parent) root.parent.removeChild(root);
      try {
        root.destroy({ children: true });
      } catch (_e) {}
    };

    return {
      token,
      summonType,
      signature,
      container: root,
      triggerAttack(angleRad = 0) {
        if (destroyed) return;
        state = "attack";
        attackSec = 0;
        attackAngle = Number.isFinite(angleRad) ? angleRad : 0;
      },
      updateConfig(nextCfg) {
        if (destroyed || !nextCfg) return;
        liveCfg = { ...liveCfg, ...nextCfg };
      },
      stop
    };
  }

  static playSummonAttackLocally(params) {
    if (!params || !canvas?.ready) return;
    if (params.sceneId && canvas.scene?.id && params.sceneId !== canvas.scene.id) return;

    this.syncAllSummonTokens();
    const rig = params.summonTokenId ? this._summonRigs.get(params.summonTokenId) : null;
    const fromPt = params.from || (rig?.token?.center ? { x: rig.token.center.x, y: rig.token.center.y } : null);
    const toPt = params.to || fromPt;
    if (!fromPt || !toPt) return;

    const angle = Math.atan2(toPt.y - fromPt.y, toPt.x - fromPt.x);
    if (rig) {
      if (params.tokenConfig) rig.updateConfig(params.tokenConfig);
      rig.triggerAttack(angle);
    }

    const syncDelay = Math.max(0, Math.round(Number(params.tokenConfig?.attackSyncDelayMs ?? 320) || 0));
    const hasClips = Array.isArray(params.clips) && params.clips.some(c => Boolean(c?.animationId));
    if (hasClips || params.trail?.animationId || params.area?.animationId) {
      const fireFollowup = () => {
        this.playPayloadLocally({
          sceneId: params.sceneId,
          loopGroupKey: params.loopGroupKey || null,
          actorId: params.actorId || "",
          itemName: params.itemName || "",
          variantKey: "default",
          clips: hasClips ? params.clips : undefined,
          trail: hasClips ? null : (params.trail || null),
          area: hasClips ? null : (params.area || null),
          from: fromPt,
          to: toPt,
          fromSize: params.fromSize || this._getTokenSizePx(rig?.token, fromPt),
          toSize: params.toSize || this._getTokenSizePx(null, toPt),
          fromRotationDeg: Number(params.fromRotationDeg || 0) || 0
        });
      };
      if (syncDelay <= 0) {
        fireFollowup();
      } else {
        const tid = setTimeout(() => {
          this._pendingVfxTimers.delete(tid);
          fireFollowup();
        }, syncDelay);
        this._pendingVfxTimers.add(tid);
      }
    }
  }

  static broadcastAndPlaySummonAttack({
    caster,
    summonToken,
    summonType,
    tokenName = "",
    targetToken = null,
    targetPoint = null
  }) {
    if (!canvas?.ready || !summonToken) return;
    const itemName = tokenName || (summonType === "spiritual-weapon" ? "Spiritual Weapon" : "Tentacle of the Deeps");
    const resolved = caster ? this.resolveItemVfxConfig(caster, { name: itemName }, "default") : null;
    const defaults = this.getDefaultSummonConfigs(summonType);
    const tokenConfig = this.resolveSummonTokenConfig(caster, summonType);

    const resolvedClips = resolved ? pickPlayableClipsForVariant(resolved) : [];
    const hasCustomClips = Boolean(
      resolved &&
        (resolvedClips.length > 0 ||
          resolved.randomEnabled ||
          (Array.isArray(resolved.animations) && resolved.animations.length > 0) ||
          resolved.trail ||
          resolved.area)
    );
    const clips = hasCustomClips ? resolvedClips : pickPlayableClipsForVariant(defaults);

    const fromPt = summonToken.center
      ? { x: summonToken.center.x, y: summonToken.center.y }
      : { x: Number(summonToken.x || 0), y: Number(summonToken.y || 0) };
    const toPt =
      targetPoint ||
      (targetToken?.center ? { x: targetToken.center.x, y: targetToken.center.y } : { x: fromPt.x + 100, y: fromPt.y });
    const fromSize = this._getTokenSizePx(summonToken, fromPt);
    const toSize = this._getTokenSizePx(targetToken, toPt);
    const fromRotationDeg = this._getTokenRotationDeg(summonToken);

    const params = {
      sceneId: canvas.scene?.id || "",
      summonTokenId: summonToken.id,
      summonType,
      actorId: caster?.id || "",
      itemName,
      loopGroupKey: `${caster?.id || "summon"}:${summonType}`,
      tokenConfig,
      clips,
      trail: null,
      area: null,
      from: fromPt,
      to: toPt,
      fromSize,
      toSize,
      fromRotationDeg
    };

    this.playSummonAttackLocally(params);
    if (game.socket) {
      game.socket.emit(SOCKET_NAME, {
        type: "coriaPlaySummonAttack",
        params
      });
    }
  }

  static _registerHooks() {
    Hooks.once("ready", () => {
      // Hydrate last known VFX instantly from localStorage (0ms!), then refresh silently in background
      this._hydrateCacheFromLocalStorage();
      setTimeout(() => this.refreshCache({ notify: false }), 3500);
      setTimeout(() => this.syncAllSummonTokens(), 600);
      setTimeout(() => ArcaneWardVfxController.syncAllSceneTokens(this), 750);
      // Pre-compile WebGL shaders & pre-decode scene VFX textures during idle startup so first attack has ZERO ~3s freeze!
      vfxAssetPrewarmer.warmUpScene(this, { delayMs: 1100 });

      // Listen for multi-client VFX broadcast on existing module socket
      if (game.socket) {
        game.socket.on(SOCKET_NAME, payload => {
          try {
            if (payload?.type === "coriaPlayWorkshopVfx" && payload.params) {
              this.playPayloadLocally(payload.params);
            } else if (payload?.type === "coriaPlayWorkshopVfxBatch" && Array.isArray(payload.params?.payloads)) {
              for (const itemPayload of payload.params.payloads) {
                this.playPayloadLocally(itemPayload);
              }
            } else if (payload?.type === "coriaPlaySummonAttack" && payload.params) {
              this.playSummonAttackLocally(payload.params);
            } else if (payload?.type === "coriaStopWorkshopVfx" && (payload.params?.actorId || payload.params?.tokenId)) {
              this.stopLoopsForActorEffect(
                payload.params.actorId || "",
                payload.params.effectName || "",
                payload.params.tokenId || "",
                { isCasterWide: Boolean(payload.params.isCasterWide) }
              );
            }
          } catch (_e) {
            // ignore
          }
        });
      }
    });

    ArcaneWardVfxController.registerHooks(this);

    Hooks.on("canvasReady", () => {
      this._summonLayer = null;
      for (const rec of this._summonRigs.values()) rec.stop();
      this._summonRigs.clear();
      this.syncAllSummonTokens();
      vfxAssetPrewarmer.warmUpScene(this, { delayMs: 1100 });
    });

    Hooks.on("createToken", () => this.syncAllSummonTokens());
    Hooks.on("updateToken", (_doc, changed) => {
      if ("hidden" in changed || "width" in changed || "height" in changed || "flags" in changed) {
        this.syncAllSummonTokens();
      }
    });
    Hooks.on("deleteToken", tokenDoc => {
      this.stopLoopsForDeletedToken(tokenDoc);
      const rec = this._summonRigs.get(tokenDoc?.id);
      if (rec) {
        rec.stop();
        this._summonRigs.delete(tokenDoc.id);
      }
    });
    Hooks.on("refreshToken", token => {
      if (!token) return;
      if (this._summonRigs.has(token.id)) {
        const src = String(token.document?.texture?.src || "");
        if (token.mesh && !token.mesh.destroyed && !src.includes("transparent-token.png")) {
          token.mesh.alpha = 0;
        }
      } else if (this._getTokenSummonInfo(token)) {
        this.syncAllSummonTokens();
      }
    });

    Hooks.on("canvasTearDown", () => {
      vfxAssetPrewarmer.cancel();
      vfxBurstScheduler.clear();
      for (const tid of Array.from(this._pendingVfxTimers || [])) {
        clearTimeout(tid);
      }
      this._pendingVfxTimers?.clear?.();
      for (const handles of this._activeLoops.values()) {
        for (const h of handles) h.stop();
      }
      this._activeLoops.clear();
      this._activeLoopPayloads.clear();
      for (const holder of Array.from(this._belowVfxHolders || [])) {
        try {
          if (holder.parent) holder.parent.removeChild(holder);
          if (!holder.destroyed) holder.destroy({ children: true });
        } catch (_e) {}
      }
      this._belowVfxHolders?.clear?.();
      for (const rec of this._summonRigs.values()) rec.stop();
      this._summonRigs.clear();
      sharedLoopVideoPool.clear();
      centralVfxTicker.clear();
      this._summonLayer = null;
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
        // Skip summon-token features on initial summon placement (their attack animation + Trail/Area fire when the summon token attacks!)
        // Also skip Mass Healing Word here because `handleMassHealingWordSpellCast` triggers VFX strictly on the targets chosen in its picker dialog!
        const normItemName = normalizeKey(item.name);
        if (
          normItemName === "spiritual-weapon" ||
          normItemName === "spectral-weapon" ||
          normItemName === "tentacle-of-the-deeps" ||
          normItemName === "shadow-summoning" ||
          normItemName === "mass-healing-word" ||
          normItemName === "palavra-curativa-em-massa" ||
          normItemName === "hex" ||
          normItemName === "bruxaria" ||
          normItemName === "hexblade-s-curse" ||
          normItemName === "hexblades-curse" ||
          normItemName === "bless" ||
          normItemName === "heroism" ||
          normItemName === "aid" ||
          normItemName === "longstrider"
        ) {
          return;
        }
        // Skip attack activities (e.g. Ancestral Weapon, spell attacks): their VFX plays strictly ONCE
        // when the actual attack roll is rolled (`dnd5e.rollAttackV2`), preventing double playback!
        const isAttackActivity = Boolean(
          activity?.type === "attack" ||
            activity?.attack ||
            typeof activity?.rollAttack === "function"
        );
        if (isAttackActivity) return;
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

        // Directional templates (Cone / Ray — e.g., Kyrion's 15-ft Shadow Hands):
        // (doc.x, doc.y) is the origin apex, while `direction` (deg) + `distance` (ft) define the exact far endpoint!
        const tplType = String(doc.t || doc.shapes?.[0]?.type || "").toLowerCase();
        if (tplType === "cone" || tplType === "ray") {
          const dirDeg = Number(doc.direction ?? doc.shapes?.[0]?.direction ?? 0) || 0;
          const distUnits = Number(doc.distance ?? doc.shapes?.[0]?.radius ?? 15) || 15;
          const gridDist = Math.max(1, Number(canvas.scene?.grid?.distance || 5));
          const gridSize = Number(canvas.scene?.grid?.size || 100);
          const distPx = (distUnits / gridDist) * gridSize;
          const rad = (dirDeg * Math.PI) / 180;
          this.broadcastAndPlay(actor, item, {
            fromPoint: { x: tx, y: ty },
            targetPoints: [{ x: tx + Math.cos(rad) * distPx, y: ty + Math.sin(rad) * distPx }]
          });
          return;
        }

        this.broadcastAndPlay(actor, item, { targetPoints: [{ x: tx, y: ty }] });
      } catch (_e) {}
    };

    Hooks.on("createMeasuredTemplate", handleTemplateOrRegion);
    Hooks.on("createRegion", handleTemplateOrRegion);

    // Trigger `applyToAffectedTokens` VFX whenever a matching ActiveEffect is created or re-enabled on any token
    Hooks.on("createActiveEffect", (effect, _options, userId) => {
      try {
        if (game.user?.id !== userId) return;
        this._triggerAffectedEffectVfx(effect);
      } catch (_e) {}
    });
    Hooks.on("updateActiveEffect", (effect, changed, _options, userId) => {
      try {
        if (game.user?.id !== userId) return;
        if (changed?.disabled === false) {
          this._triggerAffectedEffectVfx(effect);
        } else if (changed?.disabled === true) {
          const actor = effect?.parent;
          if (!actor || actor.documentName !== "Actor") return;
          const effName = String(effect.name || "").trim();
          const tokenId = actor.token?.id || "";
          const fl = effect.flags?.[MODULE_ID] || {};
          const isCasterWide =
            /^concentrating:\s*/i.test(effName) ||
            Boolean(fl.isSpiritGuardiansCaster || effect.statuses?.has?.("spirit-guardians-caster"));
          this.stopLoopsForActorEffect(actor.id, effName, tokenId, { isCasterWide });
          if (game.socket) {
            game.socket.emit(SOCKET_NAME, {
              type: "coriaStopWorkshopVfx",
              params: { actorId: actor.id, effectName: effName, tokenId, isCasterWide }
            });
          }
        }
      } catch (_e) {}
    });

    // Clean up persistent `loop: true` VFX when corresponding ActiveEffect or Concentration ends
    Hooks.on("deleteActiveEffect", (effect, _options, userId) => {
      try {
        if (game.user?.id !== userId) return;
        const actor = effect?.parent;
        if (!actor || actor.documentName !== "Actor") return;
        const effName = String(effect.name || "").trim();
        const tokenId = actor.token?.id || "";
        const fl = effect.flags?.[MODULE_ID] || {};
        const isCasterWide =
          /^concentrating:\s*/i.test(effName) ||
          Boolean(fl.isSpiritGuardiansCaster || effect.statuses?.has?.("spirit-guardians-caster"));
        this.stopLoopsForActorEffect(actor.id, effName, tokenId, { isCasterWide });
        if (game.socket) {
          game.socket.emit(SOCKET_NAME, {
            type: "coriaStopWorkshopVfx",
            params: { actorId: actor.id, effectName: effName, tokenId, isCasterWide }
          });
        }
      } catch (_e) {}
    });
  }
}
