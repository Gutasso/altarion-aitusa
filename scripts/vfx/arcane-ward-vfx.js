/**
 * ArcaneWardVfxController — Reactive Foundry VTT v13 VFX Lifecycle for Altarion's Arcane Ward
 *
 * Connects the 3 coordinated Continuous Dual VFX sprites in `assets/vfx/arcane-ward/`
 * (while preserving the 6 legacy sprites intact and supporting ANY arbitrary Workshop animation
 * — including JB2A `.webm` videos, custom PNGs, procedural VFX, and weighted random pools!):
 *  1. `arcane-ward-activate` (one-shot materialization -> seamlessly crossfades/hands off to Loop Base)
 *  2. `arcane-ward-loop`     (continuous protective barrier following Altarion's token(s) live)
 *  3. `arcane-ward-break`    (one-shot shatter/dissipation when Ward HP drops from >0 to 0)
 *
 * Guarantees:
 *  - Pixel-accurate phase & angular continuity across Activate -> Loop -> Break via `onNearEnd`,
 *    `onReady`, `fadeInMs`, `stop({ fadeOutMs })`, and `initialRotationRad` handoff.
 *  - Preloads textures & warms `<video>` elements for all 3 phases on scene load, cache refresh,
 *    and active ward transitions to prevent frame-drop / black-frame gaps.
 *  - Idempotent on >0 -> >0 transitions (Abjuration recharge or partial damage never restarts Activate
 *    and never duplicates loop instances).
 *  - Hardened per-token session state machine with monotonic generation tokens (`gen`) so rapid
 *    Break-during-Activate or Reactivation-during-Break never spawns ghost loops or orphans handles.
 *  - Restores Loop Base directly on `canvasReady` / `createToken` when Ward HP > 0 without Activate.
 *  - Fully compatible with Roll Ledger Undo & Re-apply (`options.coriaLayeredUndo`).
 *  - Synchronized across all connected multiplayer clients via Foundry's native `updateActor`
 *    replication without duplicate socket broadcasts.
 *  - Strictly ignores `*_Backup` and `*_Bakcup` actors.
 */

import { isIgnoredBackupActor } from "../sync-guard.js";
import {
  MODULE_ID,
  normalizeKey,
  resolveCharacterKey,
  pickPlayableClipsForVariant
} from "./vfx-shaders-and-geometry.js";

export const ARCANE_WARD_PROVIDERS = ["openai", "gemini"];

export const LEGACY_ARCANE_WARD_ASSETS = Object.freeze({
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

export const DEFAULT_ARCANE_WARD_ASSETS = Object.freeze({
  activate: {
    gemini: {
      animationId: "custom:arcane-ward-continuo-activate-gemini",
      animationName: "Arcane Ward — Ativação Contínua (Versão Gemini)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-continuo-activate-gemini.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-continuo-activate-gemini.png",
      secondaryMediaUrl: "/custom-animations/arcane-ward/arcane-ward-continuo-loop-gemini.png",
      secondaryFoundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-continuo-loop-gemini.png",
      animationMode: "arcane-ward-activate",
      loop: false
    },
    openai: {
      animationId: "custom:arcane-ward-continuo-activate-openai",
      animationName: "Arcane Ward — Ativação Contínua (Versão OpenAI)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-continuo-activate-openai.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-continuo-activate-openai.png",
      secondaryMediaUrl: "/custom-animations/arcane-ward/arcane-ward-continuo-loop-openai.png",
      secondaryFoundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-continuo-loop-openai.png",
      animationMode: "arcane-ward-activate",
      loop: false
    }
  },
  loop: {
    gemini: {
      animationId: "custom:arcane-ward-continuo-loop-gemini",
      animationName: "Arcane Ward — Escudo Contínuo (Loop) (Versão Gemini)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-continuo-loop-gemini.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-continuo-loop-gemini.png",
      animationMode: "arcane-ward-loop",
      loop: true
    },
    openai: {
      animationId: "custom:arcane-ward-continuo-loop-openai",
      animationName: "Arcane Ward — Escudo Contínuo (Loop) (Versão OpenAI)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-continuo-loop-openai.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-continuo-loop-openai.png",
      animationMode: "arcane-ward-loop",
      loop: true
    }
  },
  break: {
    gemini: {
      animationId: "custom:arcane-ward-continuo-break-gemini",
      animationName: "Arcane Ward — Ruptura Contínua (Versão Gemini)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-continuo-break-gemini.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-continuo-break-gemini.png",
      secondaryMediaUrl: "/custom-animations/arcane-ward/arcane-ward-continuo-loop-gemini.png",
      secondaryFoundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-continuo-loop-gemini.png",
      animationMode: "arcane-ward-break",
      loop: false
    },
    openai: {
      animationId: "custom:arcane-ward-continuo-break-openai",
      animationName: "Arcane Ward — Ruptura Contínua (Versão OpenAI)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-continuo-break-openai.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-continuo-break-openai.png",
      secondaryMediaUrl: "/custom-animations/arcane-ward/arcane-ward-continuo-loop-openai.png",
      secondaryFoundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-continuo-loop-openai.png",
      animationMode: "arcane-ward-break",
      loop: false
    }
  }
});

export const DALARAN_ARCANE_WARD_ASSETS = Object.freeze({
  activate: {
    gemini: {
      animationId: "custom:arcane-ward-dalaran-activate-gemini",
      animationName: "Arcane Ward — Domo Arcano Dalaran (Início) (Versão Gemini)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-dalaran-activate-gemini.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-dalaran-activate-gemini.png",
      secondaryMediaUrl: "/custom-animations/arcane-ward/arcane-ward-dalaran-loop-gemini.png",
      secondaryFoundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-dalaran-loop-gemini.png",
      animationMode: "arcane-ward-activate",
      loop: false
    },
    openai: {
      animationId: "custom:arcane-ward-dalaran-activate-openai",
      animationName: "Arcane Ward — Domo Arcano Dalaran (Início) (Versão OpenAI)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-dalaran-activate-openai.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-dalaran-activate-openai.png",
      secondaryMediaUrl: "/custom-animations/arcane-ward/arcane-ward-dalaran-loop-openai.png",
      secondaryFoundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-dalaran-loop-openai.png",
      animationMode: "arcane-ward-activate",
      loop: false
    }
  },
  loop: {
    gemini: {
      animationId: "custom:arcane-ward-dalaran-loop-gemini",
      animationName: "Arcane Ward — Domo Arcano Dalaran (Loop Base) (Versão Gemini)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-dalaran-loop-gemini.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-dalaran-loop-gemini.png",
      animationMode: "arcane-ward-loop",
      loop: true
    },
    openai: {
      animationId: "custom:arcane-ward-dalaran-loop-openai",
      animationName: "Arcane Ward — Domo Arcano Dalaran (Loop Base) (Versão OpenAI)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-dalaran-loop-openai.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-dalaran-loop-openai.png",
      animationMode: "arcane-ward-loop",
      loop: true
    }
  },
  break: {
    gemini: {
      animationId: "custom:arcane-ward-dalaran-break-gemini",
      animationName: "Arcane Ward — Domo Arcano Dalaran (Ruptura) (Versão Gemini)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-dalaran-break-gemini.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-dalaran-break-gemini.png",
      secondaryMediaUrl: "/custom-animations/arcane-ward/arcane-ward-dalaran-loop-gemini.png",
      secondaryFoundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-dalaran-loop-gemini.png",
      animationMode: "arcane-ward-break",
      loop: false
    },
    openai: {
      animationId: "custom:arcane-ward-dalaran-break-openai",
      animationName: "Arcane Ward — Domo Arcano Dalaran (Ruptura) (Versão OpenAI)",
      mediaType: "image",
      mediaUrl: "/custom-animations/arcane-ward/arcane-ward-dalaran-break-openai.png",
      foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-dalaran-break-openai.png",
      secondaryMediaUrl: "/custom-animations/arcane-ward/arcane-ward-dalaran-loop-openai.png",
      secondaryFoundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/arcane-ward/arcane-ward-dalaran-loop-openai.png",
      animationMode: "arcane-ward-break",
      loop: false
    }
  }
});

const KNOWN_BUNDLED_WARD_ASSETS = (() => {
  const byId = new Map();
  const byMediaUrl = new Map();
  for (const table of [DALARAN_ARCANE_WARD_ASSETS, DEFAULT_ARCANE_WARD_ASSETS, LEGACY_ARCANE_WARD_ASSETS]) {
    for (const phase of ["activate", "loop", "break"]) {
      for (const prov of ARCANE_WARD_PROVIDERS) {
        const entry = table[phase]?.[prov];
        if (!entry) continue;
        byId.set(entry.animationId, entry);
        byMediaUrl.set(entry.mediaUrl, entry);
      }
    }
  }
  return { byId, byMediaUrl };
})();

function finiteNumOr(val, fallback) {
  if (val === undefined || val === null || val === "") return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function inferClipMediaType(clip) {
  if (clip?.mediaType) return String(clip.mediaType).trim();
  const u = String(clip?.mediaUrl || clip?.foundryFallbackUrl || "").trim();
  if (/\.(webm|mp4|ogv)(\?|$)/i.test(u)) return "video";
  if (u) return "image";
  return clip?.proceduralStyle ? "procedural" : "image";
}

function isArcaneWardChoreoMode(mode) {
  return mode === "arcane-ward-activate" || mode === "arcane-ward-loop" || mode === "arcane-ward-break";
}

function getWardClipFamily(clip) {
  if (!clip) return "legacy";
  const id = String(clip.animationId || "").toLowerCase();
  const url = String(clip.mediaUrl || clip.foundryFallbackUrl || "").toLowerCase();
  if (id.includes("dalaran") || url.includes("dalaran") || id.includes("energia-pura") || url.includes("energia-pura")) {
    return "dalaran";
  }
  if (
    id.includes("continuo") ||
    url.includes("continuo") ||
    Boolean(clip.secondaryMediaUrl || clip.secondaryFoundryFallbackUrl)
  ) {
    return "continuo";
  }
  return "legacy";
}

/**
 * Pure helper computing optimal crossfade & near-end handoff lead timings between any two
 * Arcane Ward phase clips (coordinated continuous choreo pairs vs arbitrary/mixed Workshop clips).
 *
 * @param {object|null} fromClip
 * @param {object|null} toClip
 * @returns {{ leadMs: number, fadeInMs: number, fadeOutMs: number, isCoordinatedChoreo: boolean }}
 */
export function computeTransitionCrossfadeTiming(fromClip, toClip) {
  const fromMode = String(fromClip?.animationMode || "").trim();
  const toMode = String(toClip?.animationMode || "").trim();
  const bothWardChoreo = isArcaneWardChoreoMode(fromMode) && isArcaneWardChoreoMode(toMode);

  if (bothWardChoreo) {
    const hasFamilyIds = Boolean((fromClip?.animationId || fromClip?.mediaUrl) && (toClip?.animationId || toClip?.mediaUrl));
    const sameFamily = !hasFamilyIds || getWardClipFamily(fromClip) === getWardClipFamily(toClip);
    if (sameFamily) {
      if (
        fromMode === "arcane-ward-loop" &&
        toMode === "arcane-ward-break" &&
        Boolean(toClip?.secondaryMediaUrl || toClip?.secondaryFoundryFallbackUrl)
      ) {
        return { leadMs: 0, fadeInMs: 55, fadeOutMs: 85, isCoordinatedChoreo: true };
      }
      return { leadMs: 120, fadeInMs: 110, fadeOutMs: 120, isCoordinatedChoreo: true };
    }
  }

  return { leadMs: 180, fadeInMs: 160, fadeOutMs: 180, isCoordinatedChoreo: false };
}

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
 * Resolve clip config for `activate`, `loop`, or `break`, respecting ANY user-customized
 * Arcane Ward animation saved in the Coria Workshop cache (Continuous Gemini/OpenAI, Legacy,
 * JB2A `.webm` video, custom PNG, procedural VFX, or weighted `randomPool`), with zero-config
 * offline fallback to bundled Continuous Dual VFX module assets.
 */
export function resolveArcaneWardClipConfig(
  phase,
  { workshopCache = null, actor = null, preferredProvider = "gemini", rng = Math.random } = {}
) {
  const safePhase = phase === "activate" || phase === "break" ? phase : "loop";
  const prov = preferredProvider === "openai" ? "openai" : "gemini";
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
        const phaseKeys =
          safePhase === "activate"
            ? ["activate", "ativacao", "activation"]
            : safePhase === "break"
              ? ["break", "ruptura", "shatter"]
              : ["loop", "base", "default"];

        for (const vk of phaseKeys) {
          const v = wardRec.variants[vk];
          if (!v) continue;
          const clips = pickPlayableClipsForVariant(v, rng);
          if (!clips.length) continue;

          let matched = null;
          if (safePhase === "loop" && vk === "default") {
            matched =
              clips.find(c => c?.animationId && c.animationMode === "arcane-ward-loop") ||
              clips.find(
                c =>
                  Boolean(c?.animationId) &&
                  c.animationMode !== "arcane-ward-activate" &&
                  c.animationMode !== "arcane-ward-break"
              ) ||
              null;
          } else {
            matched =
              clips.find(c => c?.animationId && c.animationMode === `arcane-ward-${safePhase}`) ||
              clips.find(c => Boolean(c?.animationId)) ||
              null;
          }
          if (matched) {
            customClip = matched;
            break;
          }
        }

        if (!customClip && (safePhase === "activate" || safePhase === "break") && wardRec.variants.default) {
          const defClips = pickPlayableClipsForVariant(wardRec.variants.default, rng);
          customClip =
            defClips.find(c => c?.animationId && c.animationMode === `arcane-ward-${safePhase}`) || null;
        }
      }
    }
  } catch (_e) {
    // fallback cleanly
  }

  const matchedKnown = customClip
    ? KNOWN_BUNDLED_WARD_ASSETS.byId.get(customClip.animationId) ||
      KNOWN_BUNDLED_WARD_ASSETS.byMediaUrl.get(customClip.mediaUrl) ||
      null
    : null;
  const base = customClip || fallback;

  const mediaType = customClip ? inferClipMediaType(customClip) : fallback.mediaType;
  const mediaUrl = customClip ? String(customClip.mediaUrl || "").trim() : fallback.mediaUrl;
  const foundryFallbackUrl = customClip
    ? String(customClip.foundryFallbackUrl || matchedKnown?.foundryFallbackUrl || "").trim()
    : fallback.foundryFallbackUrl;
  const secondaryMediaUrl = customClip
    ? String(customClip.secondaryMediaUrl || matchedKnown?.secondaryMediaUrl || "").trim()
    : String(fallback.secondaryMediaUrl || "").trim();
  const secondaryFoundryFallbackUrl = customClip
    ? String(customClip.secondaryFoundryFallbackUrl || matchedKnown?.secondaryFoundryFallbackUrl || "").trim()
    : String(fallback.secondaryFoundryFallbackUrl || "").trim();
  const animationMode = customClip
    ? (customClip.animationMode || matchedKnown?.animationMode || null)
    : fallback.animationMode;

  const offX = finiteNumOr(base.offsetX, 0);
  const offY = finiteNumOr(base.offsetY, 0);

  return {
    id: customClip?.id || `arcane-ward-${safePhase}`,
    animationId: customClip ? customClip.animationId : fallback.animationId,
    animationName: customClip ? (customClip.animationName || fallback.animationName) : fallback.animationName,
    mediaType,
    mediaUrl,
    foundryFallbackUrl,
    secondaryMediaUrl,
    secondaryFoundryFallbackUrl,
    animationMode,
    proceduralStyle: customClip ? String(customClip.proceduralStyle || "").trim() : "",
    startAnchor: "target",
    endAnchor: "target",
    anchorMode: "translate",
    followTarget: true,
    followToken: true,
    scaleByTokenSize: Boolean(customClip?.scaleByTokenSize),
    belowTokens: Boolean(customClip?.belowTokens),
    scale: finiteNumOr(base.scale, 1.0),
    opacity: finiteNumOr(base.opacity, safePhase === "loop" ? 0.92 : 0.96),
    speed: Math.max(0.2, finiteNumOr(base.speed, 1.0)),
    rotation: finiteNumOr(base.rotation, 0),
    offsetX: offX,
    offsetY: offY,
    startSnapX: String(base.startSnapX || "center").trim() || "center",
    startSnapY: String(base.startSnapY || "center").trim() || "center",
    startOffsetX: finiteNumOr(base.startOffsetX, offX),
    startOffsetY: finiteNumOr(base.startOffsetY, offY),
    endSnapX: String(base.endSnapX || "center").trim() || "center",
    endSnapY: String(base.endSnapY || "center").trim() || "center",
    endOffsetX: finiteNumOr(base.endOffsetX, 0),
    endOffsetY: finiteNumOr(base.endOffsetY, 0),
    hue: finiteNumOr(base.hue, 0),
    saturation: finiteNumOr(base.saturation, 1),
    value: finiteNumOr(base.value, 1),
    brightness: finiteNumOr(base.brightness, 0),
    contrast: finiteNumOr(base.contrast, 1),
    blur: finiteNumOr(base.blur, 0),
    sharpness: finiteNumOr(base.sharpness, 0),
    glare: finiteNumOr(base.glare, 0),
    tint: String(base.tint || "").trim(),
    tintBlendMode: String(base.tintBlendMode || "multiply").trim() || "multiply",
    tintFactor: finiteNumOr(base.tintFactor, 1),
    loop: safePhase === "loop",
    delay: 0
  };
}

export function getArcaneWardLoopKey(actorId, tokenId) {
  return `arcane-ward:${String(actorId || "")}:${String(tokenId || "")}`;
}

export class ArcaneWardVfxController {
  static _lastKnownHp = new Map(); // actorId -> number
  static _pendingLoopTimers = new Map(); // loopKey -> timeoutId (synced with session.handoffTimer)
  static _tokenSessions = new Map(); // loopKey -> { gen, phase, activateHandle, loopHandle, breakHandle, loopClipSig, handoffTimer, readyFallbackTimer }
  static _preloadedImageUrls = new Map(); // url -> { img, promise }
  static _preloadedVideoEls = new Map(); // url -> HTMLVideoElement
  static _MAX_PRELOAD_IMAGES = 24;
  static _MAX_PRELOAD_VIDEOS = 8;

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

  static _getOrCreateSession(loopKey) {
    let s = this._tokenSessions.get(loopKey);
    if (!s) {
      s = {
        gen: 0,
        phase: "idle",
        activateHandle: null,
        loopHandle: null,
        breakHandle: null,
        loopClipSig: "",
        handoffTimer: null,
        readyFallbackTimer: null
      };
      this._tokenSessions.set(loopKey, s);
    }
    return s;
  }

  static _computeClipSignature(clip) {
    if (!clip) return "";
    return [
      clip.animationId || "",
      clip.mediaType || "",
      clip.mediaUrl || "",
      clip.foundryFallbackUrl || "",
      clip.secondaryMediaUrl || "",
      clip.secondaryFoundryFallbackUrl || "",
      clip.animationMode || "",
      clip.proceduralStyle || "",
      clip.scale ?? 1,
      clip.opacity ?? 0.92,
      clip.speed ?? 1,
      clip.rotation ?? 0,
      clip.startSnapX || "center",
      clip.startSnapY || "center",
      clip.startOffsetX ?? 0,
      clip.startOffsetY ?? 0,
      clip.belowTokens ? 1 : 0,
      clip.scaleByTokenSize ? 1 : 0,
      clip.hue ?? 0,
      clip.saturation ?? 1,
      clip.value ?? 1,
      clip.brightness ?? 0,
      clip.contrast ?? 1,
      clip.blur ?? 0,
      clip.sharpness ?? 0,
      clip.glare ?? 0,
      clip.tint || "",
      clip.tintBlendMode || "multiply",
      clip.tintFactor ?? 1
    ].join("|");
  }

  static _stopHandleSafe(handle, fadeOutMs = 0) {
    if (!handle || typeof handle.stop !== "function") return;
    try {
      const reqFade = Math.max(0, Number(fadeOutMs || 0) || 0);
      if (reqFade > 0) handle.stop({ fadeOutMs: reqFade });
      else handle.stop();
    } catch (_e) {}
  }

  static _clearSessionTimers(loopKey, session = null) {
    const s = session || this._tokenSessions.get(loopKey);
    if (s?.handoffTimer) {
      clearTimeout(s.handoffTimer);
      s.handoffTimer = null;
    }
    if (s?.readyFallbackTimer) {
      clearTimeout(s.readyFallbackTimer);
      s.readyFallbackTimer = null;
    }
    const tid = this._pendingLoopTimers.get(loopKey);
    if (tid) {
      clearTimeout(tid);
      this._pendingLoopTimers.delete(loopKey);
    }
  }

  static _cancelPendingLoop(loopKey) {
    this._clearSessionTimers(loopKey);
  }

  static _preloadImageUrl(url) {
    const u = String(url || "").trim();
    if (!u || this._preloadedImageUrls.has(u)) return;
    if (this._preloadedImageUrls.size >= this._MAX_PRELOAD_IMAGES) {
      const oldestKey = this._preloadedImageUrls.keys().next().value;
      if (oldestKey) this._preloadedImageUrls.delete(oldestKey);
    }
    try {
      if (typeof PIXI !== "undefined" && typeof PIXI.Texture?.from === "function") {
        PIXI.Texture.from(u);
      }
    } catch (_e) {}
    if (typeof Image !== "undefined") {
      try {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.src = u;
        const promise = typeof img.decode === "function" ? img.decode().catch(() => {}) : Promise.resolve();
        this._preloadedImageUrls.set(u, { img, promise });
        return;
      } catch (_e) {}
    }
    this._preloadedImageUrls.set(u, { img: null, promise: Promise.resolve() });
  }

  static _preloadVideoUrl(url) {
    const u = String(url || "").trim();
    if (!u || this._preloadedVideoEls.has(u) || typeof document === "undefined") return;
    if (this._preloadedVideoEls.size >= this._MAX_PRELOAD_VIDEOS) {
      const oldestKey = this._preloadedVideoEls.keys().next().value;
      if (oldestKey) {
        const oldEl = this._preloadedVideoEls.get(oldestKey);
        this._preloadedVideoEls.delete(oldestKey);
        if (oldEl) {
          try {
            oldEl.pause();
            oldEl.removeAttribute("src");
            oldEl.load();
          } catch (_e) {}
        }
      }
    }
    try {
      const vid = document.createElement("video");
      vid.crossOrigin = "anonymous";
      vid.muted = true;
      vid.playsInline = true;
      vid.preload = "auto";
      vid.src = u;
      vid.load();
      this._preloadedVideoEls.set(u, vid);
    } catch (_e) {}
  }

  static preloadPhaseAssets(vfxEngine, clip) {
    if (!vfxEngine || !clip) return;
    const resolve = (raw, fb) =>
      typeof vfxEngine.resolveMediaUrl === "function"
        ? vfxEngine.resolveMediaUrl(raw, fb)
        : String(fb || raw || "").trim() || null;

    const primaryUrl = resolve(clip.mediaUrl, clip.foundryFallbackUrl);
    const secondaryUrl =
      clip.secondaryMediaUrl || clip.secondaryFoundryFallbackUrl
        ? resolve(clip.secondaryMediaUrl, clip.secondaryFoundryFallbackUrl)
        : null;

    if (clip.mediaType === "video") {
      if (primaryUrl) this._preloadVideoUrl(primaryUrl);
    } else if (clip.mediaType !== "procedural") {
      if (primaryUrl) this._preloadImageUrl(primaryUrl);
    }
    if (secondaryUrl) {
      this._preloadImageUrl(secondaryUrl);
    }
  }

  static preloadAllPhasesForActor(vfxEngine, actor) {
    if (!vfxEngine || !actor || !this.isEligibleActor(actor)) return;
    for (const phase of ["activate", "loop", "break"]) {
      const clip = resolveArcaneWardClipConfig(phase, {
        workshopCache: vfxEngine._cache || null,
        actor
      });
      this.preloadPhaseAssets(vfxEngine, clip);
    }
  }

  static clearPreloadCache() {
    for (const vid of this._preloadedVideoEls.values()) {
      try {
        vid.pause();
        vid.removeAttribute("src");
        vid.load();
      } catch (_e) {}
    }
    this._preloadedVideoEls.clear();
    this._preloadedImageUrls.clear();
  }

  static _playPhaseOnToken(
    vfxEngine,
    actor,
    token,
    phase,
    {
      clipOverride = null,
      fadeInMs = 0,
      initialRotationRad = null,
      initialEcho1RotRad = null,
      initialEcho2RotRad = null,
      nearEndLeadMs = 0,
      onNearEnd = null,
      onReady = null,
      onComplete = null
    } = {}
  ) {
    if (!vfxEngine || !actor || !token || token.destroyed || !canvas?.ready) return { handle: null, clip: null };
    if (typeof vfxEngine.isVfxEnabled === "function" && !vfxEngine.isVfxEnabled()) return { handle: null, clip: null };

    const loopKey = getArcaneWardLoopKey(actor.id, token.id);
    const clip =
      clipOverride ||
      resolveArcaneWardClipConfig(phase, {
        workshopCache: vfxEngine._cache || null,
        actor
      });

    const center = token.center || { x: Number(token.x || 0), y: Number(token.y || 0) };
    const size =
      typeof vfxEngine._getTokenSizePx === "function"
        ? vfxEngine._getTokenSizePx(token, center)
        : Math.max(Number(token.w || 100), Number(token.h || 100));

    const handle = vfxEngine.renderLocalChannel({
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
      itemSlug: "arcane-ward",
      fadeInMs,
      initialRotationRad,
      initialEcho1RotRad,
      initialEcho2RotRad,
      nearEndLeadMs,
      onNearEnd,
      onReady,
      onComplete
    });

    return { handle: handle || null, clip };
  }

  static applyTransitionForActor(
    vfxEngine,
    actor,
    prevHp,
    nextHp,
    { isUndo = false, isSceneRestore = false, onlyToken = null } = {}
  ) {
    if (!vfxEngine || !this.isEligibleActor(actor)) return { action: "none", tokensAffected: 0 };

    const transition = computeArcaneWardVfxTransition(prevHp, nextHp, { isUndo, isSceneRestore });
    this._lastKnownHp.set(actor.id, transition.nextHp);

    if (!canvas?.ready) return { ...transition, tokensAffected: 0 };
    const tokens = onlyToken ? [onlyToken] : this._getActiveTokensForActor(actor);
    if (!tokens.length) return { ...transition, tokensAffected: 0 };

    for (const tok of tokens) {
      if (!tok || tok.destroyed) continue;
      const loopKey = getArcaneWardLoopKey(actor.id, tok.id);
      const session = this._getOrCreateSession(loopKey);
      const hasLoopRunning = Boolean(vfxEngine._activeLoops?.get?.(loopKey)?.length);
      const hasPendingLoop = this._pendingLoopTimers.has(loopKey) || Boolean(session.handoffTimer);

      if (transition.action === "activate_then_loop") {
        session.gen += 1;
        const myGen = session.gen;
        this._clearSessionTimers(loopKey, session);

        if (session.breakHandle) {
          this._stopHandleSafe(session.breakHandle, 90);
          session.breakHandle = null;
        }
        if (session.activateHandle) {
          this._stopHandleSafe(session.activateHandle, 0);
          session.activateHandle = null;
        }
        if (hasLoopRunning || session.loopHandle) {
          const oldLoop = session.loopHandle;
          const inActive = Boolean(oldLoop && vfxEngine._activeLoops?.get?.(loopKey)?.includes?.(oldLoop));
          vfxEngine.stopLoopsByKey(loopKey);
          if (oldLoop && !inActive) this._stopHandleSafe(oldLoop, 0);
          session.loopHandle = null;
          session.loopClipSig = "";
        }

        const actClip = resolveArcaneWardClipConfig("activate", {
          workshopCache: vfxEngine._cache || null,
          actor
        });
        const loopClip = resolveArcaneWardClipConfig("loop", {
          workshopCache: vfxEngine._cache || null,
          actor
        });
        const breakClip = resolveArcaneWardClipConfig("break", {
          workshopCache: vfxEngine._cache || null,
          actor
        });
        this.preloadPhaseAssets(vfxEngine, loopClip);
        this.preloadPhaseAssets(vfxEngine, breakClip);
        const timing = computeTransitionCrossfadeTiming(actClip, loopClip);

        let handedOff = false;
        let activateHandle = null;
        const handoffToLoop = () => {
          if (handedOff) return;
          handedOff = true;
          this._clearSessionTimers(loopKey, session);
          if (session.gen !== myGen) return;
          if (!canvas?.ready || tok.destroyed) return;
          if (this.readCurrentWardHp(actor) <= 0) return;

          const freshLoopClip = resolveArcaneWardClipConfig("loop", {
            workshopCache: vfxEngine._cache || null,
            actor
          });
          const freshTiming = computeTransitionCrossfadeTiming(actClip, freshLoopClip);
          const vis = activateHandle?.getVisualState?.() || null;
          const outgoingActivate = activateHandle;

          let loopMarkedReady = false;
          const stopOutgoingActivate = () => {
            if (session.readyFallbackTimer) {
              clearTimeout(session.readyFallbackTimer);
              session.readyFallbackTimer = null;
            }
            if (outgoingActivate) {
              this._stopHandleSafe(outgoingActivate, freshTiming.fadeOutMs);
              if (session.activateHandle === outgoingActivate) {
                session.activateHandle = null;
              }
            }
          };

          session.phase = "loop";
          const { handle: newLoopHandle } = this._playPhaseOnToken(vfxEngine, actor, tok, "loop", {
            clipOverride: freshLoopClip,
            fadeInMs: freshTiming.fadeInMs,
            initialRotationRad: Number.isFinite(Number(vis?.rotationRad)) ? Number(vis.rotationRad) : 0,
            initialEcho1RotRad: Number.isFinite(Number(vis?.echo1RotRad)) ? Number(vis.echo1RotRad) : 0,
            initialEcho2RotRad: Number.isFinite(Number(vis?.echo2RotRad)) ? Number(vis.echo2RotRad) : 0,
            onReady: () => {
              loopMarkedReady = true;
              stopOutgoingActivate();
            }
          });
          session.loopHandle = newLoopHandle;
          session.loopClipSig = this._computeClipSignature(freshLoopClip);

          if (!loopMarkedReady && outgoingActivate) {
            if (typeof newLoopHandle?.getVisualState === "function") {
              session.readyFallbackTimer = setTimeout(() => {
                session.readyFallbackTimer = null;
                if (session.gen === myGen) stopOutgoingActivate();
              }, 250);
            } else {
              stopOutgoingActivate();
            }
          }
        };

        session.phase = "activate";
        const { handle: actH } = this._playPhaseOnToken(vfxEngine, actor, tok, "activate", {
          clipOverride: actClip,
          fadeInMs: 60,
          nearEndLeadMs: timing.leadMs,
          onNearEnd: () => handoffToLoop(),
          onComplete: () => handoffToLoop()
        });
        activateHandle = actH;

        if (session.gen === myGen && !handedOff) {
          session.activateHandle = actH;
          const estDurationMs =
            typeof actH?.getDurationMs === "function"
              ? Number(actH.getDurationMs() || 960)
              : Math.round(960 / Math.max(0.2, Number(actClip.speed || 1)));
          const fallbackMs = Math.max(400, estDurationMs + 150);
          const tid = setTimeout(() => {
            this._pendingLoopTimers.delete(loopKey);
            if (session.handoffTimer === tid) session.handoffTimer = null;
            handoffToLoop();
          }, fallbackMs);
          session.handoffTimer = tid;
          this._pendingLoopTimers.set(loopKey, tid);
        }
      } else if (transition.action === "ensure_loop") {
        // Strictly idempotent: never duplicate loop instances and never interrupt an ongoing activate->loop handoff!
        const activateAlive = Boolean(
          session.phase === "activate" &&
            (hasPendingLoop || (session.activateHandle && !session.activateHandle.getVisualState?.()?.destroyed))
        );
        const loopAlive = Boolean(
          hasLoopRunning || (session.loopHandle && !session.loopHandle.getVisualState?.()?.destroyed)
        );
        if (!activateAlive && !loopAlive) {
          session.gen += 1;
          this._clearSessionTimers(loopKey, session);
          if (session.breakHandle) {
            this._stopHandleSafe(session.breakHandle, 90);
            session.breakHandle = null;
          }
          const loopClip = resolveArcaneWardClipConfig("loop", {
            workshopCache: vfxEngine._cache || null,
            actor
          });
          const breakClip = resolveArcaneWardClipConfig("break", {
            workshopCache: vfxEngine._cache || null,
            actor
          });
          this.preloadPhaseAssets(vfxEngine, breakClip);
          session.phase = "loop";
          const { handle: newLoopHandle } = this._playPhaseOnToken(vfxEngine, actor, tok, "loop", {
            clipOverride: loopClip,
            fadeInMs: 140
          });
          session.loopHandle = newLoopHandle;
          session.loopClipSig = this._computeClipSignature(loopClip);
        }
      } else if (transition.action === "break_and_stop") {
        session.gen += 1;
        const myGen = session.gen;
        this._clearSessionTimers(loopKey, session);

        if (session.breakHandle) {
          this._stopHandleSafe(session.breakHandle, 0);
          session.breakHandle = null;
        }

        const wasActivate = session.phase === "activate" && Boolean(session.activateHandle);
        const outgoingActivate = session.activateHandle;
        const outgoingLoop = session.loopHandle || vfxEngine._activeLoops?.get?.(loopKey)?.[0] || null;
        const primaryOutgoing = outgoingLoop || outgoingActivate;
        const vis = primaryOutgoing?.getVisualState?.() || null;

        session.activateHandle = null;
        session.loopHandle = null;
        session.loopClipSig = "";

        const fromClip = resolveArcaneWardClipConfig(wasActivate ? "activate" : "loop", {
          workshopCache: vfxEngine._cache || null,
          actor
        });
        const breakClip = resolveArcaneWardClipConfig("break", {
          workshopCache: vfxEngine._cache || null,
          actor
        });
        const timing = computeTransitionCrossfadeTiming(fromClip, breakClip);

        let outgoingStopped = false;
        const stopOutgoing = (fadeMs = timing.fadeOutMs) => {
          if (outgoingStopped) return;
          outgoingStopped = true;
          if (session.readyFallbackTimer) {
            clearTimeout(session.readyFallbackTimer);
            session.readyFallbackTimer = null;
          }
          const inActiveLoops = Boolean(outgoingLoop && vfxEngine._activeLoops?.get?.(loopKey)?.includes?.(outgoingLoop));
          if (fadeMs > 0) {
            vfxEngine.stopLoopsByKey(loopKey, { fadeOutMs: fadeMs });
          } else {
            vfxEngine.stopLoopsByKey(loopKey);
          }
          if (outgoingLoop && !inActiveLoops) {
            this._stopHandleSafe(outgoingLoop, fadeMs);
          }
          if (outgoingActivate) {
            this._stopHandleSafe(outgoingActivate, fadeMs);
          }
        };

        let breakMarkedReady = false;
        session.phase = "break";
        const { handle: breakH } = this._playPhaseOnToken(vfxEngine, actor, tok, "break", {
          clipOverride: breakClip,
          fadeInMs: timing.fadeInMs,
          initialRotationRad: Number.isFinite(Number(vis?.rotationRad)) ? Number(vis.rotationRad) : 0,
          initialEcho1RotRad: Number.isFinite(Number(vis?.echo1RotRad)) ? Number(vis.echo1RotRad) : 0,
          initialEcho2RotRad: Number.isFinite(Number(vis?.echo2RotRad)) ? Number(vis.echo2RotRad) : 0,
          onReady: () => {
            breakMarkedReady = true;
            stopOutgoing(timing.fadeOutMs);
          },
          onComplete: () => {
            if (session.gen === myGen) {
              session.breakHandle = null;
              session.phase = "idle";
            }
          }
        });
        session.breakHandle = breakH;

        if (!breakMarkedReady) {
          if (typeof breakH?.getVisualState === "function") {
            session.readyFallbackTimer = setTimeout(() => {
              session.readyFallbackTimer = null;
              stopOutgoing(timing.fadeOutMs);
            }, 220);
          } else {
            stopOutgoing(0);
          }
        }
      } else if (transition.action === "stop_only") {
        session.gen += 1;
        this._clearSessionTimers(loopKey, session);
        const fadeOutMs = isUndo ? 120 : 0;
        if (session.activateHandle) {
          this._stopHandleSafe(session.activateHandle, fadeOutMs);
          session.activateHandle = null;
        }
        if (session.breakHandle) {
          this._stopHandleSafe(session.breakHandle, 0);
          session.breakHandle = null;
        }
        const oldLoop = session.loopHandle;
        const inActiveLoops = Boolean(oldLoop && vfxEngine._activeLoops?.get?.(loopKey)?.includes?.(oldLoop));
        session.loopHandle = null;
        session.loopClipSig = "";
        session.phase = "idle";
        if (fadeOutMs > 0) {
          vfxEngine.stopLoopsByKey(loopKey, { fadeOutMs });
        } else {
          vfxEngine.stopLoopsByKey(loopKey);
        }
        if (oldLoop && !inActiveLoops) {
          this._stopHandleSafe(oldLoop, fadeOutMs);
        }
      }
    }

    return { ...transition, tokensAffected: tokens.length };
  }

  static handleCacheRefreshed(vfxEngine) {
    if (!vfxEngine || !canvas?.ready || !canvas?.tokens?.placeables) return;
    const seenActorIds = new Set();
    for (const tok of canvas.tokens.placeables) {
      if (!tok || tok.destroyed) continue;
      const actor = tok.actor;
      if (!actor || !this.isEligibleActor(actor)) continue;
      if (!seenActorIds.has(actor.id)) {
        seenActorIds.add(actor.id);
        this.preloadAllPhasesForActor(vfxEngine, actor);
      }

      const loopKey = getArcaneWardLoopKey(actor.id, tok.id);
      const session = this._tokenSessions.get(loopKey);
      const hasLoopRunning = Boolean(vfxEngine._activeLoops?.get?.(loopKey)?.length);
      if (!hasLoopRunning && !session?.loopHandle) continue;
      if (this.readCurrentWardHp(actor) <= 0) continue;

      const freshLoopClip = resolveArcaneWardClipConfig("loop", {
        workshopCache: vfxEngine._cache || null,
        actor
      });
      const nextSig = this._computeClipSignature(freshLoopClip);
      if (session && session.loopClipSig === nextSig) continue;

      const s = session || this._getOrCreateSession(loopKey);
      s.gen += 1;
      const myGen = s.gen;
      this._clearSessionTimers(loopKey, s);

      const oldHandle = s.loopHandle || vfxEngine._activeLoops?.get?.(loopKey)?.[0] || null;
      const vis = oldHandle?.getVisualState?.() || null;

      if (oldHandle && vfxEngine._activeLoops?.has?.(loopKey)) {
        const list = vfxEngine._activeLoops.get(loopKey);
        if (Array.isArray(list)) {
          const rest = list.filter(h => h !== oldHandle);
          if (rest.length > 0) vfxEngine._activeLoops.set(loopKey, rest);
          else vfxEngine._activeLoops.delete(loopKey);
        }
      }

      let ready = false;
      const stopOld = () => {
        if (s.readyFallbackTimer) {
          clearTimeout(s.readyFallbackTimer);
          s.readyFallbackTimer = null;
        }
        if (oldHandle) {
          this._stopHandleSafe(oldHandle, 160);
        }
      };

      s.phase = "loop";
      const { handle: newHandle } = this._playPhaseOnToken(vfxEngine, actor, tok, "loop", {
        clipOverride: freshLoopClip,
        fadeInMs: 160,
        initialRotationRad: Number.isFinite(Number(vis?.rotationRad)) ? Number(vis.rotationRad) : 0,
        initialEcho1RotRad: Number.isFinite(Number(vis?.echo1RotRad)) ? Number(vis.echo1RotRad) : 0,
        initialEcho2RotRad: Number.isFinite(Number(vis?.echo2RotRad)) ? Number(vis.echo2RotRad) : 0,
        onReady: () => {
          ready = true;
          stopOld();
        }
      });
      s.loopHandle = newHandle;
      s.loopClipSig = nextSig;

      if (!ready && oldHandle) {
        if (typeof newHandle?.getVisualState === "function") {
          s.readyFallbackTimer = setTimeout(() => {
            s.readyFallbackTimer = null;
            if (s.gen === myGen) stopOld();
          }, 250);
        } else {
          stopOld();
        }
      }
    }
  }

  static syncAllSceneTokens(vfxEngine) {
    if (!canvas?.ready || !canvas?.tokens?.placeables) return;
    const seenActorIds = new Set();
    for (const tok of canvas.tokens.placeables) {
      const actor = tok?.actor;
      if (!actor || seenActorIds.has(actor.id) || !this.isEligibleActor(actor)) continue;
      seenActorIds.add(actor.id);
      this.preloadAllPhasesForActor(vfxEngine, actor);
      const hp = this.readCurrentWardHp(actor);
      this.applyTransitionForActor(vfxEngine, actor, hp, hp, { isSceneRestore: true });
    }
  }

  static handleTokenCreated(vfxEngine, tokenDoc) {
    const actor = tokenDoc?.actor;
    if (!actor || !this.isEligibleActor(actor)) return;
    this.preloadAllPhasesForActor(vfxEngine, actor);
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

    const matchingKeys = new Set();
    if (actorId) matchingKeys.add(getArcaneWardLoopKey(actorId, tokId));
    for (const key of this._pendingLoopTimers.keys()) {
      if (key.endsWith(`:${tokId}`)) matchingKeys.add(key);
    }
    for (const key of this._tokenSessions.keys()) {
      if (key.endsWith(`:${tokId}`)) matchingKeys.add(key);
    }

    for (const key of matchingKeys) {
      const s = this._tokenSessions.get(key);
      if (s) {
        s.gen += 1;
        this._clearSessionTimers(key, s);
        this._stopHandleSafe(s.activateHandle, 0);
        this._stopHandleSafe(s.breakHandle, 0);
        const oldLoop = s.loopHandle;
        const inActive = Boolean(oldLoop && vfxEngine?._activeLoops?.get?.(key)?.includes?.(oldLoop));
        s.activateHandle = null;
        s.loopHandle = null;
        s.breakHandle = null;
        s.phase = "idle";
        this._tokenSessions.delete(key);
        vfxEngine?.stopLoopsByKey?.(key);
        if (oldLoop && !inActive) this._stopHandleSafe(oldLoop, 0);
      } else {
        this._clearSessionTimers(key);
        vfxEngine?.stopLoopsByKey?.(key);
      }
    }
  }

  static clearAllPendingTimers() {
    for (const tid of this._pendingLoopTimers.values()) {
      clearTimeout(tid);
    }
    this._pendingLoopTimers.clear();

    for (const [key, s] of Array.from(this._tokenSessions.entries())) {
      s.gen += 1;
      if (s.handoffTimer) clearTimeout(s.handoffTimer);
      if (s.readyFallbackTimer) clearTimeout(s.readyFallbackTimer);
      this._stopHandleSafe(s.activateHandle, 0);
      this._stopHandleSafe(s.loopHandle, 0);
      this._stopHandleSafe(s.breakHandle, 0);
      this._tokenSessions.delete(key);
    }
    this.clearPreloadCache();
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
