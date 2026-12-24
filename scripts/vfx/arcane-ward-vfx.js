/**
 * ArcaneWardVfxController — Reactive Foundry VTT v13 VFX Lifecycle for Altarion's Arcane Ward
 *
 * Connects the 3 coordinated Dual VFX sprites in `assets/vfx/arcane-ward/`:
 *  1. `arcane-ward-activate` (one-shot materialization -> seamlessly hands off to Loop Base)
 *  2. `arcane-ward-loop`     (continuous protective barrier following Altarion's token(s))
 *  3. `arcane-ward-break`    (one-shot shatter/dissipation when Ward HP drops from >0 to 0)
 *
 * Guarantees:
 *  - Idempotent on >0 -> >0 transitions (Abjuration recharge or partial damage never restarts Activate
 *    and never duplicates loop instances).
 *  - Restores Loop Base directly on `canvasReady` / `createToken` when Ward HP > 0 without Activate.
 *  - Fully compatible with Roll Ledger Undo & Re-apply (`options.coriaLayeredUndo`).
 *  - Synchronized across all connected multiplayer clients via Foundry's native `updateActor`
 *    replication without duplicate socket broadcasts.
 *  - Strictly ignores `*_Backup` and `*_Bakcup` actors.
 */

import { isIgnoredBackupActor } from "../sync-guard.js";
import { MODULE_ID, normalizeKey, resolveCharacterKey } from "./vfx-shaders-and-geometry.js";

export const ARCANE_WARD_PROVIDERS = ["openai", "gemini"];

export const DEFAULT_ARCANE_WARD_ASSETS = Object.freeze({
  activate: {
    openai: {
      animationId: "custom:arcane-ward-activate-openai",
      animationName: "Arcane Ward — Ativação do Escudo Arcano (Versão OpenAI)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-activate-openai.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-activate-openai.png",
      animationMode: "arcane-ward-activate",
      loop: false
    },
    gemini: {
      animationId: "custom:arcane-ward-activate-gemini",
      animationName: "Arcane Ward — Ativação do Escudo Arcano (Versão Gemini)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-activate-gemini.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-activate-gemini.png",
      animationMode: "arcane-ward-activate",
      loop: false
    }
  },
  loop: {
    openai: {
      animationId: "custom:arcane-ward-loop-openai",
      animationName: "Arcane Ward — Escudo Arcano (Loop Base) (Versão OpenAI)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-loop-openai.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-loop-openai.png",
      animationMode: "arcane-ward-loop",
      loop: true
    },
    gemini: {
      animationId: "custom:arcane-ward-loop-gemini",
      animationName: "Arcane Ward — Escudo Arcano (Loop Base) (Versão Gemini)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-loop-gemini.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-loop-gemini.png",
      animationMode: "arcane-ward-loop",
      loop: true
    }
  },
  break: {
    openai: {
      animationId: "custom:arcane-ward-break-openai",
      animationName: "Arcane Ward — Ruptura do Escudo Arcano (Versão OpenAI)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-break-openai.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-break-openai.png",
      animationMode: "arcane-ward-break",
      loop: false
    },
    gemini: {
      animationId: "custom:arcane-ward-break-gemini",
      animationName: "Arcane Ward — Ruptura do Escudo Arcano (Versão Gemini)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-break-gemini.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-break-gemini.png",
      animationMode: "arcane-ward-break",
      loop: false
    }
  }
});

/**
 * Pure deterministic transition state machine for Arcane Ward HP changes.
 *
 * @param {number} prevHp
 * @param {number} nextHp
 * @param {{ isUndo?: boolean, isSceneRestore?: boolean }} [opts]
 * @returns {{ action: "none" | "activate_then_loop" | "ensure_loop" | "break_and_stop" | "stop_only", prevHp: number, nextHp: number }}
 */
export function computeArcaneWardVfxTransition(prevHp, nextHp, { isUndo = false, isSceneRestore = false } = {}) {
  const prev = Math.max(0, Number(prevHp || 0) || 0);
  const next = Math.max(0, Number(nextHp || 0) || 0);

  if (isSceneRestore) {
    return { action: next > 0 ? "ensure_loop" : "stop_only", prevHp: prev, nextHp: next };
  }

  if (prev <= 0 && next > 0) {
    return {
      action: isUndo ? "ensure_loop" : "activate_then_loop",
      prevHp: prev,
      nextHp: next
    };
  }

  if (prev > 0 && next > 0) {
    return { action: "ensure_loop", prevHp: prev, nextHp: next };
  }

  if (prev > 0 && next <= 0) {
    return {
      action: isUndo ? "stop_only" : "break_and_stop",
      prevHp: prev,
      nextHp: next
    };
  }

  return { action: "stop_only", prevHp: prev, nextHp: next };
}

/**
 * Resolve clip config for `activate`, `loop`, or `break`, respecting any user-customized
 * Arcane Ward animations saved in the Coria Workshop cache (e.g. choosing Gemini vs OpenAI version,
 * custom scale, opacity, speed, or tint), with zero-config offline fallback to bundled module assets.
 */
export function resolveArcaneWardClipConfig(phase, { workshopCache = null, actor = null, preferredProvider = "openai" } = {}) {
  const safePhase = phase === "activate" || phase === "break" ? phase : "loop";
  const prov = preferredProvider === "gemini" ? "gemini" : "openai";
  const fallback = DEFAULT_ARCANE_WARD_ASSETS[safePhase][prov];

  let customClip = null;
  try {
    const charKey = actor ? resolveCharacterKey(actor) : "altarion";
    const bucket = workshopCache?.characters?.[charKey || "altarion"];
    if (bucket && typeof bucket === "object") {
      const wardRec =
        bucket["arcane-ward"] ||
        Object.values(bucket).find(rec => normalizeKey(rec?.itemName || rec?.itemKey || "") === "arcane-ward") ||
        null;
      if (wardRec?.variants && typeof wardRec.variants === "object") {
        // Check dedicated phase variant (`activate` / `loop` / `break`) first, then clip matching mode in `default`
        const phaseKeys =
          safePhase === "activate"
            ? ["activate", "ativacao", "activation"]
            : safePhase === "break"
              ? ["break", "ruptura", "shatter"]
              : ["loop", "base", "default"];

        for (const vk of phaseKeys) {
          const v = wardRec.variants[vk];
          if (!v) continue;
          const clips = Array.isArray(v.animations) ? v.animations : [v.area, v.trail].filter(Boolean);
          const matched =
            clips.find(c => c?.animationId && c.animationMode === `arcane-ward-${safePhase}`) ||
            (vk !== "default" ? clips.find(c => Boolean(c?.animationId)) : null);
          if (matched) {
            customClip = matched;
            break;
          }
        }
        if (!customClip && wardRec.variants.default) {
          const defClips = Array.isArray(wardRec.variants.default.animations)
            ? wardRec.variants.default.animations
            : [wardRec.variants.default.area, wardRec.variants.default.trail].filter(Boolean);
          customClip = defClips.find(c => c?.animationId && c.animationMode === `arcane-ward-${safePhase}`) || null;
        }
      }
    }
  } catch (_e) {
    // fallback cleanly
  }

  const base = customClip || fallback;
  return {
    id: `arcane-ward-${safePhase}`,
    animationId: base.animationId || fallback.animationId,
    animationName: base.animationName || fallback.animationName,
    mediaType: base.mediaType || "image",
    mediaUrl: base.mediaUrl || fallback.mediaUrl,
    foundryFallbackUrl: base.foundryFallbackUrl || fallback.foundryFallbackUrl,
    animationMode: base.animationMode || `arcane-ward-${safePhase}`,
    startAnchor: "target",
    endAnchor: "target",
    anchorMode: "point",
    followToken: true,
    scale: Number.isFinite(Number(base.scale)) ? Number(base.scale) : 1.0,
    opacity: Number.isFinite(Number(base.opacity)) ? Number(base.opacity) : safePhase === "loop" ? 0.92 : 0.96,
    speed: Number.isFinite(Number(base.speed)) ? Math.max(0.35, Number(base.speed)) : 1.0,
    tint: String(base.tint || "").trim(),
    tintBlendMode: String(base.tintBlendMode || "multiply").trim() || "multiply",
    rotation: Number(base.rotation || 0) || 0,
    offsetX: Number(base.offsetX || 0) || 0,
    offsetY: Number(base.offsetY || 0) || 0,
    loop: safePhase === "loop",
    delay: 0
  };
}

export function getArcaneWardLoopKey(actorId, tokenId) {
  return `arcane-ward:${String(actorId || "")}:${String(tokenId || "")}`;
}

export class ArcaneWardVfxController {
  static _lastKnownHp = new Map(); // actorId -> number
  static _pendingLoopTimers = new Map(); // loopKey -> timeoutId

  static isEligibleActor(actor) {
    if (!actor || isIgnoredBackupActor(actor)) return false;
    const AM = globalThis.AltarionAutomationManager;
    if (typeof AM?.isAltarion === "function" && typeof AM?.hasArcaneWardFeature === "function") {
      return Boolean(AM.isAltarion(actor) && AM.hasArcaneWardFeature(actor));
    }
    const nameLow = String(actor.name || "").trim().toLowerCase();
    return nameLow.includes("altarion");
  }

  static readCurrentWardHp(actor) {
    if (!actor) return 0;
    const AM = globalThis.AltarionAutomationManager;
    if (typeof AM?.getArcaneWardState === "function") {
      const st = AM.getArcaneWardState(actor);
      return Math.max(0, Number(st?.current || 0) || 0);
    }
    return Math.max(0, Number(actor.system?.resources?.tertiary?.value ?? 0) || 0);
  }

  static _getActiveTokensForActor(actor) {
    if (!actor || !canvas?.ready || !canvas?.tokens?.placeables) return [];
    return canvas.tokens.placeables.filter(
      tok => tok && !tok.destroyed && tok.actor?.id === actor.id && !isIgnoredBackupActor(tok.actor)
    );
  }

  static _cancelPendingLoop(loopKey) {
    const tid = this._pendingLoopTimers.get(loopKey);
    if (tid) {
      clearTimeout(tid);
      this._pendingLoopTimers.delete(loopKey);
    }
  }

  static _playPhaseOnToken(vfxEngine, actor, token, phase) {
    if (!vfxEngine || !actor || !token || token.destroyed || !canvas?.ready) return;
    if (typeof vfxEngine.isVfxEnabled === "function" && !vfxEngine.isVfxEnabled()) return;

    const loopKey = getArcaneWardLoopKey(actor.id, token.id);
    const clip = resolveArcaneWardClipConfig(phase, {
      workshopCache: vfxEngine._cache || null,
      actor
    });

    const center = token.center || { x: Number(token.x || 0), y: Number(token.y || 0) };
    const size =
      typeof vfxEngine._getTokenSizePx === "function"
        ? vfxEngine._getTokenSizePx(token, center)
        : Math.max(Number(token.w || 100), Number(token.h || 100));

    vfxEngine.renderLocalChannel({
      channel: "area",
      config: clip,
      from: center,
      to: center,
      fromSize: size,
      toSize: size,
      fromRotationDeg: 0,
      loopGroupKey: phase === "loop" ? loopKey : null,
      actorId: actor.id,
      targetTokenId: token.id,
      targetActorId: actor.id,
      itemSlug: "arcane-ward"
    });
  }

  static applyTransitionForActor(vfxEngine, actor, prevHp, nextHp, { isUndo = false, isSceneRestore = false, onlyToken = null } = {}) {
    if (!vfxEngine || !this.isEligibleActor(actor)) return { action: "none", tokensAffected: 0 };

    const transition = computeArcaneWardVfxTransition(prevHp, nextHp, { isUndo, isSceneRestore });
    this._lastKnownHp.set(actor.id, transition.nextHp);

    if (!canvas?.ready) return { ...transition, tokensAffected: 0 };
    const tokens = onlyToken ? [onlyToken] : this._getActiveTokensForActor(actor);
    if (!tokens.length) return { ...transition, tokensAffected: 0 };

    for (const tok of tokens) {
      if (!tok || tok.destroyed) continue;
      const loopKey = getArcaneWardLoopKey(actor.id, tok.id);
      const hasLoopRunning = Boolean(vfxEngine._activeLoops?.get?.(loopKey)?.length);
      const hasPendingLoop = this._pendingLoopTimers.has(loopKey);

      if (transition.action === "activate_then_loop") {
        this._cancelPendingLoop(loopKey);
        if (hasLoopRunning) {
          vfxEngine.stopLoopsByKey(loopKey);
        }
        const actClip = resolveArcaneWardClipConfig("activate", {
          workshopCache: vfxEngine._cache || null,
          actor
        });
        this._playPhaseOnToken(vfxEngine, actor, tok, "activate");
        const handoffMs = Math.max(240, Math.round(840 / Math.max(0.35, Number(actClip.speed || 1))));
        const tid = setTimeout(() => {
          this._pendingLoopTimers.delete(loopKey);
          if (!canvas?.ready || tok.destroyed) return;
          if (this.readCurrentWardHp(actor) <= 0) return;
          if (vfxEngine._activeLoops?.get?.(loopKey)?.length) return;
          this._playPhaseOnToken(vfxEngine, actor, tok, "loop");
        }, handoffMs);
        this._pendingLoopTimers.set(loopKey, tid);
      } else if (transition.action === "ensure_loop") {
        // Strictly idempotent: never duplicate loop instances and never interrupt an ongoing activate->loop handoff!
        if (!hasLoopRunning && !hasPendingLoop) {
          this._playPhaseOnToken(vfxEngine, actor, tok, "loop");
        }
      } else if (transition.action === "break_and_stop") {
        this._cancelPendingLoop(loopKey);
        vfxEngine.stopLoopsByKey(loopKey);
        this._playPhaseOnToken(vfxEngine, actor, tok, "break");
      } else if (transition.action === "stop_only") {
        this._cancelPendingLoop(loopKey);
        vfxEngine.stopLoopsByKey(loopKey);
      }
    }

    return { ...transition, tokensAffected: tokens.length };
  }

  static syncAllSceneTokens(vfxEngine) {
    if (!canvas?.ready || !canvas?.tokens?.placeables) return;
    const seenActorIds = new Set();
    for (const tok of canvas.tokens.placeables) {
      const actor = tok?.actor;
      if (!actor || seenActorIds.has(actor.id) || !this.isEligibleActor(actor)) continue;
      seenActorIds.add(actor.id);
      const hp = this.readCurrentWardHp(actor);
      this.applyTransitionForActor(vfxEngine, actor, hp, hp, { isSceneRestore: true });
    }
  }

  static handleTokenCreated(vfxEngine, tokenDoc) {
    const actor = tokenDoc?.actor;
    if (!actor || !this.isEligibleActor(actor)) return;
    const tok = tokenDoc.object || canvas?.tokens?.get?.(tokenDoc.id);
    const hp = this.readCurrentWardHp(actor);
    this._lastKnownHp.set(actor.id, hp);
    if (hp > 0 && tok) {
      this.applyTransitionForActor(vfxEngine, actor, hp, hp, { isSceneRestore: true, onlyToken: tok });
    }
  }

  static handleTokenDeleted(vfxEngine, tokenDoc) {
    const actorId = tokenDoc?.actorId || tokenDoc?.actor?.id || "";
    const tokId = tokenDoc?.id || "";
    if (!tokId) return;
    if (actorId) {
      const loopKey = getArcaneWardLoopKey(actorId, tokId);
      this._cancelPendingLoop(loopKey);
      vfxEngine?.stopLoopsByKey?.(loopKey);
    }
    for (const key of Array.from(this._pendingLoopTimers.keys())) {
      if (key.endsWith(`:${tokId}`)) this._cancelPendingLoop(key);
    }
  }

  static clearAllPendingTimers() {
    for (const tid of this._pendingLoopTimers.values()) {
      clearTimeout(tid);
    }
    this._pendingLoopTimers.clear();
  }

  static registerHooks(vfxEngine) {
    // Capture pre-update Ward HP on the initiating client so exact 0 -> >0 / >0 -> 0 transitions are always known
    Hooks.on("preUpdateActor", (actor, changed, options) => {
      if (!this.isEligibleActor(actor)) return;
      const touchesWard =
        foundry?.utils?.hasProperty?.(changed, "system.resources.tertiary.value") ||
        foundry?.utils?.hasProperty?.(changed, `flags.${MODULE_ID}.arcaneWardActive`);
      if (!touchesWard) return;
      const prevHp = this.readCurrentWardHp(actor);
      if (options && typeof options === "object") {
        options._coriaPrevArcaneWardHp = prevHp;
      }
      this._lastKnownHp.set(actor.id, prevHp);
    });

    // React on EVERY connected client when Foundry replicates Altarion's Arcane Ward HP update!
    Hooks.on("updateActor", (actor, changed, options) => {
      if (!this.isEligibleActor(actor)) return;
      const touchesWard =
        foundry?.utils?.hasProperty?.(changed, "system.resources.tertiary.value") ||
        foundry?.utils?.hasProperty?.(changed, `flags.${MODULE_ID}.arcaneWardActive`);
      if (!touchesWard) return;

      const prevHp = Number.isFinite(Number(options?._coriaPrevArcaneWardHp))
        ? Number(options._coriaPrevArcaneWardHp)
        : this._lastKnownHp.has(actor.id)
          ? Number(this._lastKnownHp.get(actor.id))
          : 0;
      const nextHp = this.readCurrentWardHp(actor);
      const isUndo = Boolean(options?.coriaLayeredUndo || options?.coriaRollLedgerUndo || options?.altarionUndo);

      this.applyTransitionForActor(vfxEngine, actor, prevHp, nextHp, { isUndo });
    });

    Hooks.on("canvasReady", () => {
      this.clearAllPendingTimers();
      // Slight defer lets Foundry finish mounting token objects cleanly
      setTimeout(() => this.syncAllSceneTokens(vfxEngine), 250);
    });

    Hooks.on("createToken", tokenDoc => {
      setTimeout(() => this.handleTokenCreated(vfxEngine, tokenDoc), 180);
    });

    Hooks.on("deleteToken", tokenDoc => {
      this.handleTokenDeleted(vfxEngine, tokenDoc);
    });

    Hooks.on("canvasTearDown", () => {
      this.clearAllPendingTimers();
    });
  }
}
