/**
 * Pure VFX Shaders, Color Grading, Anchor Geometry & Variant Normalization Helpers
 * Extracted cleanly from scripts/workshop-vfx.js for testability and low-token VFX editing.
 */

import { isIgnoredBackupActor } from "../sync-guard.js";

export const MODULE_ID = "altarion-aitusa";
export const SOCKET_NAME = `module.${MODULE_ID}`;
export const DEFAULT_WORKSHOP_URL = "https://coriaworkshop.com";

export function normalizeKey(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function resolveCharacterKey(actor) {
  if (!actor || isIgnoredBackupActor(actor)) return null;
  // Support Kyrion's Shadow Horde summoned tokens & stored shadow actors (`shadow:<baseActorId>`)
  const shadowTokFlag = actor.token?.flags?.[MODULE_ID]?.shadowHordeToken;
  if (shadowTokFlag?.isShadowHordeToken && shadowTokFlag.shadowActorId) {
    return `shadow:${String(shadowTokFlag.shadowActorId).toLowerCase()}`;
  }
  const baseActorId = actor.isToken ? actor.token?.actorId || actor.id : actor.id;
  if (baseActorId) {
    try {
      const shEntries = globalThis.CoriaShadowHorde?.getRawEntries?.() || [];
      if (shEntries.some(e => e.actorId === baseActorId)) {
        return `shadow:${String(baseActorId).toLowerCase()}`;
      }
    } catch (_e) {}
  }
  const norm = String(actor.name || "").trim().toLowerCase();
  if (norm === "altarion" || norm === "altarion talendris" || norm.startsWith("altarion ")) return "altarion";
  if (norm === "aitusa" || norm.startsWith("aitusa ")) return "aitusa";
  if (norm === "flinn" || norm === "flinn encantor" || norm.startsWith("flinn ")) return "flinn";
  if (norm === "parva" || norm.startsWith("parva ")) return "parva";
  if (norm === "kyrion" || norm.startsWith("kyrion ")) return "kyrion";
  // Any other non-backup Foundry creature/enemy actor (including unlinked scene tokens via base prototype actorId)
  if (baseActorId && actor.type !== "group") {
    return `npc:${String(baseActorId).toLowerCase()}`;
  }
  return null;
}

export function hexToPixiInt(hexStr, fallback = 0x60a5fa) {
  const clean = String(hexStr || "").trim().replace(/^#/, "");
  return /^[0-9a-fA-F]{6}$/.test(clean) ? parseInt(clean, 16) : fallback;
}

export function brightenHexInt(hexInt, factor = 0.45) {
  const r = Math.min(255, Math.round(((hexInt >> 16) & 255) + (255 - ((hexInt >> 16) & 255)) * factor));
  const g = Math.min(255, Math.round(((hexInt >> 8) & 255) + (255 - ((hexInt >> 8) & 255)) * factor));
  const b = Math.min(255, Math.round((hexInt & 255) + (255 - (hexInt & 255)) * factor));
  return (r << 16) | (g << 8) | b;
}

export function darkenHexInt(hexInt, factor = 0.5) {
  const r = Math.max(0, Math.round(((hexInt >> 16) & 255) * factor));
  const g = Math.max(0, Math.round(((hexInt >> 8) & 255) * factor));
  const b = Math.max(0, Math.round((hexInt & 255) * factor));
  return (r << 16) | (g << 8) | b;
}

export function getDefaultStyleColor(style) {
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

export const VALID_SNAP_X = new Set(["center", "left", "right"]);
export const VALID_SNAP_Y = new Set(["center", "top", "bottom"]);
export const TINT_BLEND_INDEX_MAP = new Map([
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

export const CORIA_VFX_GRADING_FAST_FRAG = `
  precision mediump float;
  varying vec2 vTextureCoord;
  uniform sampler2D uSampler;

  uniform float uHue;
  uniform float uSaturation;
  uniform float uValue;
  uniform float uBrightness;
  uniform float uContrast;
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
    if (mode < 0.5) return a * b;
    if (mode < 1.5) return b;
    if (mode < 2.5) return vec3(blendOverlayCh(a.r, b.r), blendOverlayCh(a.g, b.g), blendOverlayCh(a.b, b.b));
    if (mode < 3.5) return 1.0 - (1.0 - a) * (1.0 - b);
    if (mode < 4.5) return min(vec3(1.0), a + b);
    if (mode < 5.5) return max(a, b);
    if (mode < 6.5) return min(a, b);
    if (mode < 7.5) return vec3(blendSoftLightCh(a.r, b.r), blendSoftLightCh(a.g, b.g), blendSoftLightCh(a.b, b.b));
    if (mode < 8.5) return vec3(blendOverlayCh(b.r, a.r), blendOverlayCh(b.g, a.g), blendOverlayCh(b.b, a.b));
    if (mode < 9.5) return clamp(a + 2.0 * b - 1.0, 0.0, 1.0);
    if (mode < 10.5) return vec3(blendDodgeCh(a.r, b.r), blendDodgeCh(a.g, b.g), blendDodgeCh(a.b, b.b));
    if (mode < 11.5) return vec3(blendBurnCh(a.r, b.r), blendBurnCh(a.g, b.g), blendBurnCh(a.b, b.b));
    if (mode < 12.5) return abs(a - b);
    if (mode < 13.5) return a + b - 2.0 * a * b;
    if (mode < 14.5) return max(vec3(0.0), a - b);
    if (mode < 15.5) {
      return vec3(
        b.r <= 0.001 ? 1.0 : min(1.0, a.r / b.r),
        b.g <= 0.001 ? 1.0 : min(1.0, a.g / b.g),
        b.b <= 0.001 ? 1.0 : min(1.0, a.b / b.b)
      );
    }
    vec3 ha = rgb2hsv(a);
    vec3 hb = rgb2hsv(b);
    if (mode < 16.5) return hsv2rgb(vec3(hb.x, ha.y, ha.z));
    if (mode < 17.5) return hsv2rgb(vec3(ha.x, hb.y, ha.z));
    if (mode < 18.5) return hsv2rgb(vec3(hb.x, hb.y, ha.z));
    return hsv2rgb(vec3(ha.x, ha.y, hb.z));
  }

  void main(void) {
    vec4 basePremul = texture2D(uSampler, vTextureCoord);
    float outAlpha = clamp(basePremul.a, 0.0, 1.0);
    if (outAlpha <= 0.0005) {
      gl_FragColor = vec4(0.0);
      return;
    }
    vec3 straightRgb = clamp(basePremul.rgb / outAlpha, 0.0, 1.0);
    vec3 hsv = rgb2hsv(straightRgb);
    hsv.x = fract(hsv.x + uHue);
    hsv.y = clamp(hsv.y * uSaturation, 0.0, 1.0);
    hsv.z = clamp(hsv.z * uValue, 0.0, 2.5);
    vec3 rgb = hsv2rgb(hsv);
    rgb = clamp((rgb - 0.5) * uContrast + 0.5 + uBrightness, 0.0, 1.0);
    if (uTintFactor > 0.001) {
      vec3 blended = applyTintBlend(rgb, uTintColor, uTintMode);
      rgb = mix(rgb, clamp(blended, 0.0, 1.0), uTintFactor);
    }
    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0) * outAlpha, outAlpha);
  }
`;

export const CORIA_VFX_GRADING_FRAG = `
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
      vec2 g1 = texel * (3.5 + uGlare * 3.0);
      vec2 g2 = texel * (7.5 + uGlare * 6.5);
      // 8-sample ring (cardinal + diagonal) with single grading pass per bright sample
      for (int i = 0; i < 8; i++) {
        float ang = float(i) * 0.785398163;
        vec2 dir = vec2(cos(ang), sin(ang));
        vec4 sp1 = texture2D(uSampler, vTextureCoord + dir * g1);
        if (sp1.a > 0.02) {
          vec3 c1 = sp1.rgb / sp1.a;
          float lum1 = dot(c1, vec3(0.299, 0.587, 0.114));
          float hi1 = smoothstep(0.28, 0.92, lum1);
          if (hi1 > 0.01) bloomPremul += c1 * (sp1.a * hi1 * 0.65);
        }
        vec4 sp2 = texture2D(uSampler, vTextureCoord + dir * g2);
        if (sp2.a > 0.02) {
          vec3 c2 = sp2.rgb / sp2.a;
          float lum2 = dot(c2, vec3(0.299, 0.587, 0.114));
          float hi2 = smoothstep(0.32, 0.95, lum2);
          if (hi2 > 0.01) bloomPremul += c2 * (sp2.a * hi2 * 0.35);
        }
      }
      vec3 bloomAvg = gradeAndTint(clamp((bloomPremul / 8.0) * (uGlare * 1.65), 0.0, 1.0));
      float bloomEnergy = max(bloomAvg.r, max(bloomAvg.g, bloomAvg.b));
      vec3 premulOut = rgb * outAlpha + bloomAvg * min(1.0, bloomEnergy * 1.15);
      float finalAlpha = clamp(max(outAlpha, clamp(bloomEnergy * 0.85, 0.0, 1.0)), 0.0, 1.0);
      gl_FragColor = vec4(clamp(premulOut, 0.0, 1.0), finalAlpha);
      return;
    }

    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0) * outAlpha, outAlpha);
  }
`;

export function hexToRgbFloatTuple(hexStr) {
  const clean = String(hexStr || "").trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [1, 1, 1];
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function hasHeavyFxPass(cfg) {
  if (!cfg) return false;
  return (
    Number(cfg.blur ?? 0) > 0.01 ||
    Number(cfg.sharpness ?? 0) > 0.01 ||
    Number(cfg.glare ?? 0) > 0.01
  );
}

export function hasActiveGradingOrFx(cfg, { lowPower = false } = {}) {
  if (!cfg) return false;
  const hasTint = Boolean(cfg.tint && Number(cfg.tintFactor ?? 1) > 0.001);
  const hasColorGrading =
    hasTint ||
    Math.abs(Number(cfg.hue ?? 0)) > 0.01 ||
    Math.abs(Number(cfg.saturation ?? 1) - 1) > 0.005 ||
    Math.abs(Number(cfg.value ?? 1) - 1) > 0.005 ||
    Math.abs(Number(cfg.brightness ?? 0)) > 0.005 ||
    Math.abs(Number(cfg.contrast ?? 1) - 1) > 0.005;
  if (lowPower) return hasColorGrading;
  return hasColorGrading || hasHeavyFxPass(cfg);
}

export function createVfxGradingFilter(cfg, scaleGridFactor = 1, { lowPower = false } = {}) {
  if (typeof PIXI === "undefined" || !PIXI?.Filter || !hasActiveGradingOrFx(cfg, { lowPower })) return null;
  const tintRgb = hexToRgbFloatTuple(cfg.tint);
  const blendKey = String(cfg.tintBlendMode || "multiply").trim().toLowerCase();
  const blendIdx = TINT_BLEND_INDEX_MAP.has(blendKey) ? TINT_BLEND_INDEX_MAP.get(blendKey) : 0;
  const tintFactor = cfg.tint ? Math.min(1, Math.max(0, Number(cfg.tintFactor ?? 1))) : 0;
  const useHeavy = !lowPower && hasHeavyFxPass(cfg);
  const blur = useHeavy ? Math.min(18, Math.max(0, (Number(cfg.blur ?? 0) || 0) * scaleGridFactor)) : 0;
  const sharpness = useHeavy ? Math.min(2, Math.max(0, Number(cfg.sharpness ?? 0) || 0)) : 0;
  const glare = useHeavy ? Math.min(2, Math.max(0, Number(cfg.glare ?? 0) || 0)) : 0;

  try {
    if (!useHeavy) {
      const fastFilter = new PIXI.Filter(undefined, CORIA_VFX_GRADING_FAST_FRAG, {
        uHue: (Number(cfg.hue ?? 0) || 0) / 360,
        uSaturation: Math.min(2.5, Math.max(0, Number(cfg.saturation ?? 1))),
        uValue: Math.min(2.5, Math.max(0, Number(cfg.value ?? 1))),
        uBrightness: Math.min(1, Math.max(-1, Number(cfg.brightness ?? 0) || 0)),
        uContrast: Math.min(2.5, Math.max(0, Number(cfg.contrast ?? 1))),
        uTintColor: tintRgb,
        uTintMode: blendIdx,
        uTintFactor: tintFactor
      });
      fastFilter.padding = 2;
      fastFilter._coriaFastGrading = true;
      return fastFilter;
    }

    const filter = new PIXI.Filter(undefined, CORIA_VFX_GRADING_FRAG, {
      uHue: (Number(cfg.hue ?? 0) || 0) / 360,
      uSaturation: Math.min(2.5, Math.max(0, Number(cfg.saturation ?? 1))),
      uValue: Math.min(2.5, Math.max(0, Number(cfg.value ?? 1))),
      uBrightness: Math.min(1, Math.max(-1, Number(cfg.brightness ?? 0) || 0)),
      uContrast: Math.min(2.5, Math.max(0, Number(cfg.contrast ?? 1))),
      uBlur: blur,
      uSharpness: sharpness,
      uGlare: glare,
      uTintColor: tintRgb,
      uTintMode: blendIdx,
      uTintFactor: tintFactor
    });
    filter.padding = Math.ceil(blur * 2.5 + glare * 18 * scaleGridFactor + 4);
    filter._coriaFastGrading = false;
    return filter;
  } catch (_e) {
    return null;
  }
}

const _warmedShaderRenderers = new WeakMap();

/**
 * Pre-compile VFX WebGL fragment shaders on a tiny 2x2 offscreen RenderTexture during idle startup
 * so ANGLE/Direct3D11 never freezes the main thread on a player's first attack roll.
 */
export function warmUpVfxShaders(renderer, { includeHeavy = false } = {}) {
  if (!renderer || typeof renderer.render !== "function" || typeof PIXI === "undefined" || !PIXI?.Filter) {
    return false;
  }
  const state = _warmedShaderRenderers.get(renderer) || { fast: false, heavy: false };
  const needFast = !state.fast;
  const needHeavy = Boolean(includeHeavy && !state.heavy);
  if (!needFast && !needHeavy) return true;

  let rt = null;
  let sp = null;
  try {
    rt = PIXI.RenderTexture?.create?.({ width: 2, height: 2 });
    if (!rt) return false;
    sp = new PIXI.Sprite(PIXI.Texture.WHITE);
    sp.width = 2;
    sp.height = 2;

    if (needFast) {
      const f = createVfxGradingFilter({ tint: "#ffffff", tintFactor: 0.1 }, 1, { lowPower: true });
      if (f) {
        sp.filters = [f];
        renderer.render(sp, { renderTexture: rt, clear: true });
        sp.filters = null;
      }
      state.fast = true;
    }

    if (needHeavy) {
      const hf = createVfxGradingFilter({ blur: 1, glare: 0.2 }, 1, { lowPower: false });
      if (hf) {
        sp.filters = [hf];
        renderer.render(sp, { renderTexture: rt, clear: true });
        sp.filters = null;
      }
      state.heavy = true;
    }

    _warmedShaderRenderers.set(renderer, state);
    return true;
  } catch (_e) {
    return false;
  } finally {
    try {
      if (sp) {
        sp.filters = null;
        sp.destroy();
      }
      if (rt) rt.destroy(true);
    } catch (_e) {}
  }
}

export function variantHasConfiguredVfx(v) {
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

export function normalizeLegacyTrailAreaToClips(v) {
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

export function pickWeightedRandomEntry(entries, rng = Math.random) {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  if (entries.length === 1) return entries[0];
  const weights = entries.map(e => {
    const raw = e?.weight === undefined || e?.weight === null || e?.weight === "" ? 1 : Number(e.weight);
    return Number.isFinite(raw) && raw >= 0 ? raw : 1;
  });
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  const roll = Math.max(0, Math.min(0.999999999, Number(typeof rng === "function" ? rng() : Math.random()) || 0));
  if (totalWeight <= 0) {
    return entries[Math.floor(roll * entries.length)];
  }
  const threshold = roll * totalWeight;
  let cumulative = 0;
  for (let i = 0; i < entries.length; i++) {
    cumulative += weights[i];
    if (threshold < cumulative) return entries[i];
  }
  return entries[entries.length - 1];
}

export function pickPlayableClipsForVariant(v, rng = Math.random) {
  if (!v || typeof v !== "object") return [];
  if (v.randomEnabled && Array.isArray(v.randomPool)) {
    const nonEmpty = v.randomPool.filter(
      entry => Array.isArray(entry?.animations) && entry.animations.some(c => Boolean(c?.animationId))
    );
    if (nonEmpty.length > 0) {
      const chosen = pickWeightedRandomEntry(nonEmpty, rng);
      return (chosen?.animations || []).filter(c => Boolean(c?.animationId));
    }
    return [];
  }
  if (Array.isArray(v.animations)) {
    return v.animations.filter(c => Boolean(c?.animationId));
  }
  return normalizeLegacyTrailAreaToClips(v);
}

export function resolveClipPositioningConfig(config, channel = "area") {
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

export function computeDualAnchorGeometry({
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

/**
 * Returns true when a video VFX clip represents a proportional directional melee lunge
 * (e.g. Osiris's Shadow Strike Doberman lunge) that must never be squashed horizontally
 * on adjacent 5-ft attacks.
 */
export function isMeleeLungeVideoClip(config) {
  if (!config || config.mediaType !== "video") return false;
  const mode = String(config.animationMode || "").trim().toLowerCase();
  const animId = String(config.animationId || "").trim().toLowerCase();
  const mediaUrl = String(config.mediaUrl || config.foundryFallbackUrl || "").trim().toLowerCase();
  return (
    mode === "melee-lunge" ||
    mode === "melee_lunge" ||
    mode === "melee_strike" ||
    Boolean(config.preserveAspectLunge) ||
    animId.includes("osiris-shadow-strike") ||
    mediaUrl.includes("osiris-shadow-strike")
  );
}

/**
 * Computes aspect-preserving scale & anchor for a West->East 16:9 directional melee lunge video
 * so it frames cleanly across adjacent 5-ft strikes, short lunges (10-15 ft), and no-target casts.
 */
export function computeMeleeLungeSpriteTransform({ tw, th, dist = 0, gridSize = 100, userScale = 1 } = {}) {
  const safeTw = Math.max(1, Number(tw) || 960);
  const safeTh = Math.max(1, Number(th) || 540);
  const safeGrid = Math.max(20, Number(gridSize) || 100);
  const safeUserScale = Math.max(0.25, Number(userScale) || 1);
  const rawDist = Math.max(0, Number(dist) || 0);
  const hasRealTarget = rawDist > 10;
  const effectiveDist = hasRealTarget ? rawDist : safeGrid * 1.45;

  const minSpan = safeGrid * 2.15;
  const spanW = Math.max(minSpan, effectiveDist * 1.42) * safeUserScale;
  const sx = spanW / safeTw;
  const maxHeightPx = safeGrid * 2.35 * safeUserScale;
  const sy = Math.min(sx, maxHeightPx / safeTh);

  const anchorX = hasRealTarget
    ? Math.max(0.06, Math.min(0.34, (spanW - rawDist) / (2 * spanW)))
    : 0.16;

  return {
    anchorX,
    anchorY: 0.5,
    sx,
    sy,
    spanW,
    spanH: safeTh * sy
  };
}

/**
 * Resolves a clean forward target point when a directional melee lunge is triggered
 * with no target selected on the canvas.
 */
export function resolveDirectionalFallbackTargetPoint(casterCenter, fromRotationDeg = 0, gridSize = 100) {
  if (!casterCenter || !Number.isFinite(Number(casterCenter.x)) || !Number.isFinite(Number(casterCenter.y))) {
    return null;
  }
  const safeGrid = Math.max(20, Number(gridSize) || 100);
  const rotDeg = Number(fromRotationDeg) || 0;
  // Foundry tokens face South (+90 deg) at rotation 0, but unrotated top-down tokens default to East (0 rad)
  // unless explicitly rotated by the user.
  const angleRad = Math.abs(rotDeg) > 0.5 ? ((rotDeg + 90) * Math.PI) / 180 : 0;
  const reachPx = safeGrid * 1.45;
  return {
    x: Number(casterCenter.x) + Math.cos(angleRad) * reachPx,
    y: Number(casterCenter.y) + Math.sin(angleRad) * reachPx
  };
}
