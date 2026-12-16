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
  // Support Kyrion's Shadow Horde summoned tokens & stored shadow actors (`shadow:<baseActorId>`)
  const shadowTokFlag = actor.token?.flags?.[MODULE_ID]?.shadowHordeToken;
  if (shadowTokFlag?.isShadowHordeToken && shadowTokFlag.shadowActorId) {
    return `shadow:${shadowTokFlag.shadowActorId}`;
  }
  const baseActorId = actor.isToken ? actor.token?.actorId || actor.id : actor.id;
  if (baseActorId) {
    try {
      const shEntries = globalThis.CoriaShadowHorde?.getRawEntries?.() || [];
      if (shEntries.some(e => e.actorId === baseActorId)) {
        return `shadow:${baseActorId}`;
      }
    } catch (_e) {}
  }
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

const VALID_SNAP_X = new Set(["center", "left", "right"]);
const VALID_SNAP_Y = new Set(["center", "top", "bottom"]);
const TINT_BLEND_INDEX_MAP = new Map([
  ["multiply", 0],
  ["mix", 1],
  ["overlay", 2],
  ["screen", 3],
  ["add", 4],
  ["lighten", 5],
  ["darken", 6],
  ["soft-light", 7],
  ["hard-light", 8],
  ["linear-light", 9],
  ["color-dodge", 10],
  ["color-burn", 11],
  ["difference", 12],
  ["exclusion", 13],
  ["subtract", 14],
  ["divide", 15],
  ["hue", 16],
  ["saturation", 17],
  ["color", 18],
  ["value", 19]
]);

const CORIA_VFX_GRADING_FRAG = `
  precision highp float;
  varying vec2 vTextureCoord;
  uniform sampler2D uSampler;
  uniform vec4 inputSize;

  uniform float uHue;
  uniform float uSaturation;
  uniform float uValue;
  uniform float uBrightness;
  uniform float uContrast;
  uniform float uBlur;
  uniform float uSharpness;
  uniform float uGlare;
  uniform vec3 uTintColor;
  uniform float uTintMode;
  uniform float uTintFactor;

  vec3 rgb2hsv(vec3 c) {
    vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
    float d = q.x - min(q.w, q.y);
    float e = 1.0e-10;
    return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
  }

  vec3 hsv2rgb(vec3 c) {
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
  }

  float blendOverlayCh(float a, float b) {
    return a < 0.5 ? (2.0 * a * b) : (1.0 - 2.0 * (1.0 - a) * (1.0 - b));
  }

  float blendSoftLightCh(float a, float b) {
    if (b <= 0.5) {
      return a - (1.0 - 2.0 * b) * a * (1.0 - a);
    }
    float d = a <= 0.25 ? ((16.0 * a - 12.0) * a + 4.0) * a : sqrt(max(0.0, a));
    return a + (2.0 * b - 1.0) * (d - a);
  }

  float blendDodgeCh(float a, float b) {
    return b >= 0.999 ? 1.0 : min(1.0, a / max(0.001, 1.0 - b));
  }

  float blendBurnCh(float a, float b) {
    return b <= 0.001 ? 0.0 : 1.0 - min(1.0, (1.0 - a) / max(0.001, b));
  }

  vec3 applyTintBlend(vec3 a, vec3 b, float mode) {
    if (mode < 0.5) {
      return a * b;
    } else if (mode < 1.5) {
      return b;
    } else if (mode < 2.5) {
      return vec3(blendOverlayCh(a.r, b.r), blendOverlayCh(a.g, b.g), blendOverlayCh(a.b, b.b));
    } else if (mode < 3.5) {
      return 1.0 - (1.0 - a) * (1.0 - b);
    } else if (mode < 4.5) {
      return min(vec3(1.0), a + b);
    } else if (mode < 5.5) {
      return max(a, b);
    } else if (mode < 6.5) {
      return min(a, b);
    } else if (mode < 7.5) {
      return vec3(blendSoftLightCh(a.r, b.r), blendSoftLightCh(a.g, b.g), blendSoftLightCh(a.b, b.b));
    } else if (mode < 8.5) {
      return vec3(blendOverlayCh(b.r, a.r), blendOverlayCh(b.g, a.g), blendOverlayCh(b.b, a.b));
    } else if (mode < 9.5) {
      return clamp(a + 2.0 * b - 1.0, 0.0, 1.0);
    } else if (mode < 10.5) {
      return vec3(blendDodgeCh(a.r, b.r), blendDodgeCh(a.g, b.g), blendDodgeCh(a.b, b.b));
    } else if (mode < 11.5) {
      return vec3(blendBurnCh(a.r, b.r), blendBurnCh(a.g, b.g), blendBurnCh(a.b, b.b));
    } else if (mode < 12.5) {
      return abs(a - b);
    } else if (mode < 13.5) {
      return a + b - 2.0 * a * b;
    } else if (mode < 14.5) {
      return max(vec3(0.0), a - b);
    } else if (mode < 15.5) {
      return vec3(
        b.r <= 0.001 ? 1.0 : min(1.0, a.r / b.r),
        b.g <= 0.001 ? 1.0 : min(1.0, a.g / b.g),
        b.b <= 0.001 ? 1.0 : min(1.0, a.b / b.b)
      );
    } else {
      vec3 ha = rgb2hsv(a);
      vec3 hb = rgb2hsv(b);
      if (mode < 16.5) {
        return hsv2rgb(vec3(hb.x, ha.y, ha.z));
      } else if (mode < 17.5) {
        return hsv2rgb(vec3(ha.x, hb.y, ha.z));
      } else if (mode < 18.5) {
        return hsv2rgb(vec3(hb.x, hb.y, ha.z));
      } else {
        return hsv2rgb(vec3(ha.x, ha.y, hb.z));
      }
    }
  }

  vec3 gradeAndTint(vec3 straightRgb) {
    vec3 hsv = rgb2hsv(clamp(straightRgb, 0.0, 1.0));
    hsv.x = fract(hsv.x + uHue);
    hsv.y = clamp(hsv.y * uSaturation, 0.0, 1.0);
    hsv.z = clamp(hsv.z * uValue, 0.0, 2.5);
    vec3 rgb = hsv2rgb(hsv);
    rgb = (rgb - 0.5) * uContrast + 0.5 + uBrightness;
    rgb = clamp(rgb, 0.0, 1.0);
    if (uTintFactor > 0.001) {
      vec3 blended = applyTintBlend(rgb, uTintColor, uTintMode);
      rgb = mix(rgb, clamp(blended, 0.0, 1.0), uTintFactor);
    }
    return clamp(rgb, 0.0, 1.0);
  }

  void main(void) {
    vec2 texel = inputSize.zw;
    vec4 basePremul = texture2D(uSampler, vTextureCoord);

    if (uBlur > 0.01) {
      vec4 acc = basePremul * 0.22;
      vec2 r1 = texel * uBlur;
      vec2 r2 = texel * (uBlur * 2.0);
      acc += texture2D(uSampler, vTextureCoord + vec2( r1.x,  0.0)) * 0.095;
      acc += texture2D(uSampler, vTextureCoord + vec2(-r1.x,  0.0)) * 0.095;
      acc += texture2D(uSampler, vTextureCoord + vec2( 0.0,  r1.y)) * 0.095;
      acc += texture2D(uSampler, vTextureCoord + vec2( 0.0, -r1.y)) * 0.095;
      acc += texture2D(uSampler, vTextureCoord + vec2( r1.x,  r1.y) * 0.707) * 0.065;
      acc += texture2D(uSampler, vTextureCoord + vec2(-r1.x,  r1.y) * 0.707) * 0.065;
      acc += texture2D(uSampler, vTextureCoord + vec2( r1.x, -r1.y) * 0.707) * 0.065;
      acc += texture2D(uSampler, vTextureCoord + vec2(-r1.x, -r1.y) * 0.707) * 0.065;
      acc += texture2D(uSampler, vTextureCoord + vec2( r2.x,  0.0)) * 0.035;
      acc += texture2D(uSampler, vTextureCoord + vec2(-r2.x,  0.0)) * 0.035;
      acc += texture2D(uSampler, vTextureCoord + vec2( 0.0,  r2.y)) * 0.035;
      acc += texture2D(uSampler, vTextureCoord + vec2( 0.0, -r2.y)) * 0.035;
      basePremul = acc;
    }

    float outAlpha = clamp(basePremul.a, 0.0, 1.0);
    vec3 rgb = outAlpha > 0.0005 ? (basePremul.rgb / outAlpha) : vec3(0.0);

    if (uSharpness > 0.01 && outAlpha > 0.001) {
      vec4 n1 = texture2D(uSampler, vTextureCoord + vec2( texel.x,  0.0));
      vec4 n2 = texture2D(uSampler, vTextureCoord + vec2(-texel.x,  0.0));
      vec4 n3 = texture2D(uSampler, vTextureCoord + vec2( 0.0,  texel.y));
      vec4 n4 = texture2D(uSampler, vTextureCoord + vec2( 0.0, -texel.y));
      vec3 s1 = n1.a > 0.001 ? n1.rgb / n1.a : rgb;
      vec3 s2 = n2.a > 0.001 ? n2.rgb / n2.a : rgb;
      vec3 s3 = n3.a > 0.001 ? n3.rgb / n3.a : rgb;
      vec3 s4 = n4.a > 0.001 ? n4.rgb / n4.a : rgb;
      vec3 avgN = (s1 + s2 + s3 + s4) * 0.25;
      rgb = clamp(rgb + (rgb - avgN) * (uSharpness * 1.45), 0.0, 1.0);
    }

    if (outAlpha > 0.0005) {
      rgb = gradeAndTint(rgb);
    }

    if (uGlare > 0.01) {
      vec3 bloomPremul = vec3(0.0);
      float bloomWeight = 0.0;
      vec2 g1 = texel * (3.5 + uGlare * 3.0);
      vec2 g2 = texel * (7.5 + uGlare * 6.5);
      for (int i = 0; i < 8; i++) {
        float ang = float(i) * 0.785398163;
        vec2 dir = vec2(cos(ang), sin(ang));
        vec4 sp1 = texture2D(uSampler, vTextureCoord + dir * g1);
        if (sp1.a > 0.01) {
          vec3 c1 = gradeAndTint(sp1.rgb / sp1.a);
          float lum1 = dot(c1, vec3(0.299, 0.587, 0.114));
          float hi1 = smoothstep(0.28, 0.92, lum1);
          bloomPremul += c1 * (sp1.a * hi1 * 0.65);
        }
        vec4 sp2 = texture2D(uSampler, vTextureCoord + dir * g2);
        if (sp2.a > 0.01) {
          vec3 c2 = gradeAndTint(sp2.rgb / sp2.a);
          float lum2 = dot(c2, vec3(0.299, 0.587, 0.114));
          float hi2 = smoothstep(0.32, 0.95, lum2);
          bloomPremul += c2 * (sp2.a * hi2 * 0.35);
        }
        bloomWeight += 1.0;
      }
      vec3 bloomAvg = (bloomPremul / max(1.0, bloomWeight)) * (uGlare * 1.65);
      float bloomEnergy = max(bloomAvg.r, max(bloomAvg.g, bloomAvg.b));
      vec3 premulOut = rgb * outAlpha + bloomAvg;
      float finalAlpha = clamp(max(outAlpha, clamp(bloomEnergy * 0.85, 0.0, 1.0)), 0.0, 1.0);
      gl_FragColor = vec4(clamp(premulOut, 0.0, 1.0), finalAlpha);
      return;
    }

    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0) * outAlpha, outAlpha);
  }
`;

function hexToRgbFloatTuple(hexStr) {
  const clean = String(hexStr || "").trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [1, 1, 1];
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function hasActiveGradingOrFx(cfg) {
  if (!cfg) return false;
  const hasTint = Boolean(cfg.tint && Number(cfg.tintFactor ?? 1) > 0.001);
  return (
    hasTint ||
    Math.abs(Number(cfg.hue ?? 0)) > 0.01 ||
    Math.abs(Number(cfg.saturation ?? 1) - 1) > 0.005 ||
    Math.abs(Number(cfg.value ?? 1) - 1) > 0.005 ||
    Math.abs(Number(cfg.brightness ?? 0)) > 0.005 ||
    Math.abs(Number(cfg.contrast ?? 1) - 1) > 0.005 ||
    Number(cfg.blur ?? 0) > 0.01 ||
    Number(cfg.sharpness ?? 0) > 0.01 ||
    Number(cfg.glare ?? 0) > 0.01
  );
}

function createVfxGradingFilter(cfg, scaleGridFactor = 1) {
  if (typeof PIXI === "undefined" || !PIXI?.Filter || !hasActiveGradingOrFx(cfg)) return null;
  const tintRgb = hexToRgbFloatTuple(cfg.tint);
  const blendKey = String(cfg.tintBlendMode || "multiply").trim().toLowerCase();
  const blendIdx = TINT_BLEND_INDEX_MAP.has(blendKey) ? TINT_BLEND_INDEX_MAP.get(blendKey) : 0;
  const tintFactor = cfg.tint ? Math.min(1, Math.max(0, Number(cfg.tintFactor ?? 1))) : 0;
  const blur = Math.min(18, Math.max(0, (Number(cfg.blur ?? 0) || 0) * scaleGridFactor));
  const glare = Math.min(2, Math.max(0, Number(cfg.glare ?? 0) || 0));
  try {
    const filter = new PIXI.Filter(undefined, CORIA_VFX_GRADING_FRAG, {
      uHue: (Number(cfg.hue ?? 0) || 0) / 360,
      uSaturation: Math.min(2.5, Math.max(0, Number(cfg.saturation ?? 1))),
      uValue: Math.min(2.5, Math.max(0, Number(cfg.value ?? 1))),
      uBrightness: Math.min(1, Math.max(-1, Number(cfg.brightness ?? 0) || 0)),
      uContrast: Math.min(2.5, Math.max(0, Number(cfg.contrast ?? 1))),
      uBlur: blur,
      uSharpness: Math.min(2, Math.max(0, Number(cfg.sharpness ?? 0) || 0)),
      uGlare: glare,
      uTintColor: tintRgb,
      uTintMode: blendIdx,
      uTintFactor: tintFactor
    });
    filter.padding = Math.ceil(blur * 2.5 + glare * 18 * scaleGridFactor + 4);
    return filter;
  } catch (_e) {
    return null;
  }
}

function variantHasConfiguredVfx(v) {
  if (!v || typeof v !== "object") return false;
  if (v.aura?.enabled || v.token?.enabled) return true;
  if (v.trail?.animationId || v.area?.animationId) return true;
  if (Array.isArray(v.animations) && v.animations.some(c => Boolean(c?.animationId))) return true;
  if (
    Array.isArray(v.randomPool) &&
    v.randomPool.some(entry => Array.isArray(entry?.animations) && entry.animations.some(c => Boolean(c?.animationId)))
  ) {
    return true;
  }
  return false;
}

function normalizeLegacyTrailAreaToClips(v) {
  if (!v || typeof v !== "object") return [];
  const clips = [];
  const trail = v.trail?.animationId ? v.trail : null;
  const area = v.area?.animationId ? v.area : null;
  const trailDelay = Math.max(0, Math.round(Number(trail?.delay ?? 0) || 0));
  if (trail) {
    clips.push({
      ...trail,
      startAnchor: trail.startAnchor === "caster" || trail.startAnchor === "target" ? trail.startAnchor : "caster",
      endAnchor: trail.endAnchor === "caster" || trail.endAnchor === "target" ? trail.endAnchor : "target",
      delay: trailDelay
    });
  }
  if (area) {
    const hasExplicitAreaDelay = area.delay !== undefined && area.delay !== null;
    let relDelay = 0;
    if (trail) {
      const areaAbsDelay = hasExplicitAreaDelay
        ? Math.max(0, Math.round(Number(area.delay) || 0))
        : !trail.loop
          ? trailDelay + Math.round(300 / Math.max(0.4, Number(trail.speed || 1)))
          : 0;
      relDelay = Math.max(0, areaAbsDelay - trailDelay);
    } else {
      relDelay = Math.max(0, Math.round(Number(area.delay ?? 0) || 0));
    }
    clips.push({
      ...area,
      startAnchor: area.startAnchor === "caster" || area.startAnchor === "target" ? area.startAnchor : "target",
      endAnchor: area.endAnchor === "caster" || area.endAnchor === "target" ? area.endAnchor : "target",
      delay: relDelay
    });
  }
  return clips;
}

function pickPlayableClipsForVariant(v) {
  if (!v || typeof v !== "object") return [];
  if (v.randomEnabled && Array.isArray(v.randomPool)) {
    const nonEmpty = v.randomPool.filter(
      entry => Array.isArray(entry?.animations) && entry.animations.some(c => Boolean(c?.animationId))
    );
    if (nonEmpty.length > 0) {
      const chosen = nonEmpty[Math.floor(Math.random() * nonEmpty.length)];
      return chosen.animations.filter(c => Boolean(c?.animationId));
    }
    return [];
  }
  if (Array.isArray(v.animations)) {
    return v.animations.filter(c => Boolean(c?.animationId));
  }
  return normalizeLegacyTrailAreaToClips(v);
}

function resolveClipPositioningConfig(config, channel = "area") {
  const defaultStart = channel === "trail" ? "caster" : "target";
  const hasStartOffX = config?.startOffsetX !== undefined && config?.startOffsetX !== null;
  const hasStartOffY = config?.startOffsetY !== undefined && config?.startOffsetY !== null;
  return {
    startAnchor:
      config?.startAnchor === "caster" || config?.startAnchor === "target" ? config.startAnchor : defaultStart,
    startSnapX: VALID_SNAP_X.has(config?.startSnapX) ? config.startSnapX : "center",
    startOffsetX: Number(hasStartOffX ? config.startOffsetX : (config?.offsetX ?? 0)) || 0,
    startSnapY: VALID_SNAP_Y.has(config?.startSnapY) ? config.startSnapY : "center",
    startOffsetY: Number(hasStartOffY ? config.startOffsetY : (config?.offsetY ?? 0)) || 0,
    endAnchor: config?.endAnchor === "caster" || config?.endAnchor === "target" ? config.endAnchor : "target",
    endSnapX: VALID_SNAP_X.has(config?.endSnapX) ? config.endSnapX : "center",
    endOffsetX: Number(config?.endOffsetX ?? 0) || 0,
    endSnapY: VALID_SNAP_Y.has(config?.endSnapY) ? config.endSnapY : "center",
    endOffsetY: Number(config?.endOffsetY ?? 0) || 0,
    anchorMode:
      config?.anchorMode === "translate" || config?.anchorMode === "stretch" ? config.anchorMode : "stretch"
  };
}

function computeDualAnchorGeometry({
  cfg,
  casterPt,
  targetPt,
  casterSize = { w: 100, h: 100 },
  targetSize = { w: 100, h: 100 },
  offsetScaleFactor = 1
}) {
  const rawStart = cfg.startAnchor === "caster" ? casterPt : targetPt;
  const rawEnd = cfg.endAnchor === "caster" ? casterPt : targetPt;
  const startSize = cfg.startAnchor === "caster" ? casterSize : targetSize;
  const endSize = cfg.endAnchor === "caster" ? casterSize : targetSize;

  const isStationary = cfg.startAnchor === cfg.endAnchor;
  const startHalfW = Math.max(10, Number(startSize?.w || 100)) / 2;
  const startHalfH = Math.max(10, Number(startSize?.h || 100)) / 2;
  const startLocalX =
    (cfg.startSnapX === "right" ? startHalfW : cfg.startSnapX === "left" ? -startHalfW : 0) +
    (Number(cfg.startOffsetX) || 0) * offsetScaleFactor;
  const startLocalY =
    (cfg.startSnapY === "bottom" ? startHalfH : cfg.startSnapY === "top" ? -startHalfH : 0) +
    (Number(cfg.startOffsetY) || 0) * offsetScaleFactor;

  if (isStationary) {
    const pStart = { x: rawStart.x + startLocalX, y: rawStart.y + startLocalY };
    return {
      pStart,
      pEnd: { x: pStart.x, y: pStart.y },
      refAngle: 0,
      isStationary: true,
      isStretch: false,
      isTranslate: false,
      dx: 0,
      dy: 0,
      dist: 0,
      baseAngle: 0
    };
  }

  const rawDx = rawEnd.x - rawStart.x;
  const rawDy = rawEnd.y - rawStart.y;
  const rawDist = Math.hypot(rawDx, rawDy);
  const refAngle = rawDist > 1 ? Math.atan2(rawDy, rawDx) : 0;
  const cosA = Math.cos(refAngle);
  const sinA = Math.sin(refAngle);

  const endHalfW = Math.max(10, Number(endSize?.w || 100)) / 2;
  const endHalfH = Math.max(10, Number(endSize?.h || 100)) / 2;
  const endLocalX =
    (cfg.endSnapX === "right" ? endHalfW : cfg.endSnapX === "left" ? -endHalfW : 0) +
    (Number(cfg.endOffsetX) || 0) * offsetScaleFactor;
  const endLocalY =
    (cfg.endSnapY === "bottom" ? endHalfH : cfg.endSnapY === "top" ? -endHalfH : 0) +
    (Number(cfg.endOffsetY) || 0) * offsetScaleFactor;

  const pStart = {
    x: rawStart.x + (startLocalX * cosA - startLocalY * sinA),
    y: rawStart.y + (startLocalX * sinA + startLocalY * cosA)
  };
  const pEnd = {
    x: rawEnd.x + (endLocalX * cosA - endLocalY * sinA),
    y: rawEnd.y + (endLocalX * sinA + endLocalY * cosA)
  };

  const gdx = pEnd.x - pStart.x;
  const gdy = pEnd.y - pStart.y;
  const gdist = Math.hypot(gdx, gdy);
  const baseAngle = gdist > 1 ? Math.atan2(gdy, gdx) : refAngle;
  const isTranslate = cfg.anchorMode === "translate";
  const isStretch = !isTranslate;

  return {
    pStart,
    pEnd,
    refAngle,
    isStationary: false,
    isStretch,
    isTranslate,
    dx: gdx,
    dy: gdy,
    dist: gdist,
    baseAngle
  };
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
            const prevJson = this._cache ? JSON.stringify(this._cache) : "";
            const nextJson = JSON.stringify(data);
            this._cache = data;
            try {
              localStorage.setItem(this._getVfxStorageKey(worldId), nextJson);
            } catch (_lsErr) {}
            if (prevJson !== nextJson) {
              try {
                globalThis.CoriaAuraEngine?.syncAllSceneAuras?.();
                this.syncAllSummonTokens();
              } catch (_e) {}
            }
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
      Object.values(itemRecord.variants).find(v => variantHasConfiguredVfx(v)) ||
      null;

    if (!chosenVariant || !variantHasConfiguredVfx(chosenVariant)) {
      return null;
    }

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
    itemSlug = ""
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
          const liveTok = this._findLiveTokenForActorId(actorId);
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
          const liveTarget = resolveLiveTargetToken();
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

    const holder = new PIXI.Container();
    const gradingFilter = createVfxGradingFilter(config, scaleGridFactor);
    if (gradingFilter) {
      holder.filters = [gradingFilter];
    }
    const mountedParent = this._mountVfxHolder(holder, { belowTokens, anchorToken: primaryMountToken });
    if (!mountedParent) return null;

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
      holder.alpha = effOpacity;
    };
    applyHolderPos(0);

    let destroyed = false;
    let videoEl = null;
    let videoBaseTex = null;
    let videoTex = null;
    let videoReady = false;
    let sprite = null;
    let graphics = null;
    let choreo = null;
    let elapsedSec = 0;

    const isChoreoImage = Boolean(
      config.mediaType === "image" &&
        mediaUrl &&
        [
          "horizontal-slash",
          "arcane-impact",
          "arcane-explosion",
          "dark-impact",
          "dark-explosion",
          "shadow-portal",
          "shadow-hands",
          "shadow-claw",
          "spectral-ray",
          "abyssal-smash"
        ].includes(mode)
    );
    const baseDurationSec =
      mode === "horizontal-slash"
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
                        : channel === "trail"
                          ? 0.85
                          : 1.35;

    const syncLocalSpriteScale = () => {
      if (!sprite) return;
      const tw = videoEl ? (videoEl.videoWidth || sprite.texture?.width || 0) : (sprite.texture?.width || 0);
      const th = videoEl ? (videoEl.videoHeight || sprite.texture?.height || 0) : (sprite.texture?.height || 0);
      sprite.anchor.set(isStretch ? 0 : 0.5, 0.5);
      if (tw > 1 && th > 1) {
        if (!videoEl && !sprite.visible) sprite.visible = true;
        if (isStretch) {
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
      } catch (_err) {
        try {
          const fallbackTex = PIXI.Texture.from(videoEl);
          videoTex = fallbackTex;
          videoBaseTex = fallbackTex.baseTexture;
          sprite.texture = fallbackTex;
          sprite.visible = true;
          syncLocalSpriteScale();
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
      const isDarkShadowFlame =
        mode === "dark-impact" || mode === "dark-explosion" || mode === "shadow-portal" || mode === "shadow-hands" || mode === "shadow-claw";
      const mainSp = makeLayerSprite(tex, null, !isDarkShadowFlame);
      const echo1 = makeLayerSprite(
        tex,
        mode === "horizontal-slash"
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
        mode === "horizontal-slash"
          ? makeLayerSprite(tex, 0x9333ea)
          : mode === "spectral-ray"
            ? makeLayerSprite(tex, 0xfde047)
            : isDarkShadowFlame
              ? makeLayerSprite(tex, 0xc026d3)
              : null;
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

      if (mode === "horizontal-slash") {
        mainSp.anchor.set(0.5, 0.25);
        echo1.anchor.set(0.5, 0.25);
        if (echo2) echo2.anchor.set(0.5, 0.25);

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

      const sparkCount = mode === "arcane-impact" || mode === "dark-impact" ? 16 : 26;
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
      choreo = { rig, mainSp, echo1, echo2, fxG, sparks, mode, trailWrap, trailMask, swordSp, swordGlowSp, spectralHd, shadowHandsRig };
    } else if ((config.mediaType === "image" || config.mediaType === "video") && mediaUrl) {
      if (config.mediaType === "video") {
        sprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
        sprite.visible = false;
        videoEl = document.createElement("video");
        // CRITICAL: set crossOrigin BEFORE assigning src so WebGL never taints the video texture!
        videoEl.crossOrigin = "anonymous";
        videoEl.muted = true;
        videoEl.playsInline = true;
        videoEl.preload = "auto";
        videoEl.loop = isLoop;
        videoEl.playbackRate = effSpeed;
        videoEl.addEventListener("loadeddata", bindVideoTexture);
        videoEl.addEventListener("canplay", () => {
          bindVideoTexture();
          if (!destroyed && videoEl && videoEl.paused && !videoEl.ended) {
            videoEl.play().catch(() => {});
          }
        });
        videoEl.addEventListener("playing", bindVideoTexture);
        videoEl.addEventListener("error", () => {
          if (!destroyed) stop();
        });
        videoEl.src = mediaUrl;
        videoEl.load();
        videoEl.play().catch(() => {});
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

    let handle = null;
    const stop = () => {
      if (destroyed) return;
      destroyed = true;
      ticker.remove(onTick);
      if (isLoop && loopGroupKey && handle) {
        const list = this._activeLoops.get(loopGroupKey);
        if (Array.isArray(list)) {
          const next = list.filter(h => h !== handle);
          if (next.length > 0) this._activeLoops.set(loopGroupKey, next);
          else this._activeLoops.delete(loopGroupKey);
        }
      }
      if (videoEl) {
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
      holder.filters = null;
      this._belowVfxHolders.delete(holder);
      if (holder.parent) holder.parent.removeChild(holder);
      holder.destroy({ children: true });
    };

    const customTint = !gradingFilter && config.tint ? hexToPixiInt(config.tint, 0xffffff) : null;
    const colorInt =
      !gradingFilter && config.tint
        ? hexToPixiInt(config.tint, getDefaultStyleColor(style))
        : getDefaultStyleColor(style);
    const coreColor = brightenHexInt(colorInt, 0.72);
    const darkColor = darkenHexInt(colorInt, 0.45);

    const onTick = (delta) => {
      if (destroyed) return;
      if (followTargetLive && isLoop && targetTokenMissingFrames > 15) {
        stop();
        return;
      }
      elapsedSec += (delta / 60) * effSpeed;

      if (choreo) {
        const normT = elapsedSec / baseDurationSec;
        if (!isLoop && normT >= 1) {
          stop();
          return;
        }
        const moveT = isLoop ? normT % 1 : Math.min(1, normT);
        applyHolderPos(moveT);
        const { rig, mainSp, echo1, echo2, fxG, sparks, mode: cMode, trailMask, swordSp, swordGlowSp, spectralHd, shadowHandsRig } = choreo;
        const texW =
          mainSp.texture?.baseTexture?.valid && mainSp.texture.width >= 256 ? mainSp.texture.width : 1024;
        const p = isLoop ? normT % 1 : Math.min(1, Math.max(0, normT));
        fxG.clear();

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
          if (!videoReady && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
            bindVideoTexture();
          }
          if (videoReady && videoBaseTex && videoEl.readyState >= 2) {
            videoBaseTex.update();
          }
          const moveT =
            videoEl.duration > 0 && Number.isFinite(videoEl.duration)
              ? Math.min(1, Math.max(0, videoEl.currentTime / videoEl.duration))
              : 0;
          applyHolderPos(moveT);
          syncLocalSpriteScale();
          if (!isLoop && videoEl.ended) stop();
          else if (!videoReady && elapsedSec > 12) stop();
        } else {
          const imgDur = baseDurationSec * 1.4;
          const normT = elapsedSec / imgDur;
          if (!isLoop && normT >= 1) {
            stop();
            return;
          }
          const moveT = isLoop ? normT % 1 : Math.min(1, normT);
          applyHolderPos(moveT);
          syncLocalSpriteScale();
          if (isLoop) {
            const pulse = 0.96 + 0.04 * Math.sin(elapsedSec * 3.2);
            sprite.scale.x *= pulse;
            sprite.scale.y *= pulse;
          }
        }
        return;
      }

      if (graphics) {
        const normT = elapsedSec / baseDurationSec;
        if (!isLoop && normT >= 1) {
          stop();
          return;
        }
        const cycleT = isLoop ? normT % 1 : normT;
        applyHolderPos(cycleT);
        const t = isLoop ? (normT * 0.65) % 1 : normT;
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
      }
    };

    ticker.add(onTick);
    handle = {
      stop,
      loopGroupKey,
      casterActorId: actorId || "",
      targetActorId: targetActorId || "",
      targetTokenId: targetTokenId || "",
      itemSlug: itemSlug || "",
      isPerTarget: Boolean(config.followTarget || config.applyToAffectedTokens)
    };
    if (isLoop && loopGroupKey) {
      const list = this._activeLoops.get(loopGroupKey) || [];
      list.push(handle);
      this._activeLoops.set(loopGroupKey, list);
    }
    onTick(1);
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

    const scheduleChannel = (channel, cfg, delayMs) => {
      const cleanDelay = Math.max(0, Math.round(Number(delayMs || 0)));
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
      if (cleanDelay <= 0) {
        run();
      } else {
        const tid = setTimeout(() => {
          this._pendingVfxTimers.delete(tid);
          run();
        }, cleanDelay);
        this._pendingVfxTimers.add(tid);
      }
    };

    if (hasClipsArr) {
      let cumulativeDelayMs = 0;
      for (const clip of payload.clips) {
        if (!clip?.animationId) continue;
        cumulativeDelayMs += Math.max(0, Math.round(Number(clip.delay ?? 0) || 0));
        const hint = clip.startAnchor === "caster" && clip.endAnchor === "target" ? "trail" : "area";
        scheduleChannel(hint, clip, cumulativeDelayMs);
      }
    } else {
      const trailDelayMs = Math.max(0, Math.round(Number(payload.trail?.delay ?? 0) || 0));
      if (payload.trail?.animationId) {
        scheduleChannel("trail", payload.trail, trailDelayMs);
      }
      if (payload.area?.animationId) {
        const hasExplicitAreaDelay = payload.area.delay !== undefined && payload.area.delay !== null;
        const areaDelayMs = hasExplicitAreaDelay
          ? Math.max(0, Math.round(Number(payload.area.delay) || 0))
          : payload.trail?.animationId && !payload.trail.loop
            ? trailDelayMs + Math.round(300 / Math.max(0.4, Number(payload.trail.speed || 1)))
            : 0;
        scheduleChannel("area", payload.area, areaDelayMs);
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

  static stopLoopsByKey(loopGroupKey) {
    if (!loopGroupKey) return;
    const handles = this._activeLoops.get(loopGroupKey);
    if (handles) {
      for (const h of Array.from(handles)) h.stop();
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
      if (game.socket) {
        game.socket.emit(SOCKET_NAME, { type: "coriaPlayWorkshopVfx", params: payload });
      }
    }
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
      if (game.socket) {
        game.socket.emit(SOCKET_NAME, { type: "coriaPlayWorkshopVfx", params: p });
      }
    }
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
      if (game.socket) {
        game.socket.emit(SOCKET_NAME, { type: "coriaPlayWorkshopVfx", params: payload });
      }
    }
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
    const destinations = Array.isArray(targetPoints) && targetPoints.length > 0
      ? targetPoints
      : this._resolveTargetCenters(casterCenter);

    const fromSize = this._getTokenSizePx(casterCenter?.token || actorCenter?.token, casterCenter);
    const fromRotationDeg = this._getTokenRotationDeg(casterCenter?.token || actorCenter?.token);

    const itemSlug = normalizeKey(item.name);
    const affectedClips = clips.filter(c => Boolean(c?.applyToAffectedTokens));
    const standardClips = clips.filter(c => !c?.applyToAffectedTokens);
    const hasExplicitTargets = Array.isArray(targetPoints) && targetPoints.length > 0;
    this._recentEffectTokenTriggers ??= new Map();

    const emitBatch = (batchClips, batchDests, { includeAura = false, forcePerTokenKey = false } = {}) => {
      if (batchClips.length === 0 && !includeAura) return;
      const hasPerTokenLoop =
        forcePerTokenKey || batchClips.some(c => Boolean(c?.loop && (c?.followTarget || c?.applyToAffectedTokens)));
      let auraSent = false;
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
        if (game.socket) {
          game.socket.emit(SOCKET_NAME, {
            type: "coriaPlayWorkshopVfx",
            params: payload
          });
        }
      }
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

    const onTick = (delta) => {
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

    ticker.add(onTick);
    onTick(1);

    const stop = () => {
      if (destroyed) return;
      destroyed = true;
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

      // Listen for multi-client VFX broadcast on existing module socket
      if (game.socket) {
        game.socket.on(SOCKET_NAME, payload => {
          try {
            if (payload?.type === "coriaPlayWorkshopVfx" && payload.params) {
              this.playPayloadLocally(payload.params);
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

    Hooks.on("canvasReady", () => {
      this._summonLayer = null;
      for (const rec of this._summonRigs.values()) rec.stop();
      this._summonRigs.clear();
      this.syncAllSummonTokens();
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

globalThis.CoriaWorkshopVfx = CoriaWorkshopVfx;
