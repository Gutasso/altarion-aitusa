/**
 * Osiris — Shadow Strike (Doberman de Sombra) Automatic VFX Preset & Selector
 *
 * Provides zero-config automatic directional lunge VFX playback whenever Kyrion's
 * Shadow Horde hound (Osiris / Shadow Hound) uses "Shadow Strike" via sheet,
 * Shadow Horde menu, or double-click token action dialog, while always letting
 * any explicit Coria Workshop customization take precedence.
 */

import { isIgnoredBackupActor } from "../sync-guard.js";
import { MODULE_ID, normalizeKey, resolveCharacterKey } from "./vfx-shaders-and-geometry.js";

export const OSIRIS_SHADOW_STRIKE_SETTING_KEY = "osirisShadowStrikeVariant";
export const OSIRIS_SHADOW_STRIKE_FLAG_KEY = "osirisShadowStrikeVariant";
export const DEFAULT_OSIRIS_SHADOW_STRIKE_VARIANT = "nanobanana-omni";

export const OSIRIS_SHADOW_STRIKE_VARIANTS = Object.freeze({
  "nanobanana-omni": Object.freeze({
    id: "nanobanana-omni",
    shortLabel: "Nano Banana 3 + Omni",
    label: "Nano Banana 3 + Omni (Padrão)",
    animationId: "custom:osiris-shadow-strike-nanobanana-omni",
    animationName: "Osiris — Shadow Strike (Doberman de Sombra) (Versão Nano Banana 3 + Omni)",
    mediaUrl: "/custom-animations/shadow-summoning/osiris-shadow-strike-nanobanana-omni.webm",
    foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/shadow-summoning/osiris-shadow-strike-nanobanana-omni.webm"
  }),
  "sunburst-omni": Object.freeze({
    id: "sunburst-omni",
    shortLabel: "Sunburst + Omni",
    label: "Sunburst + Omni",
    animationId: "custom:osiris-shadow-strike-sunburst-omni",
    animationName: "Osiris — Shadow Strike (Doberman de Sombra) (Versão Sunburst + Omni)",
    mediaUrl: "/custom-animations/shadow-summoning/osiris-shadow-strike-sunburst-omni.webm",
    foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/shadow-summoning/osiris-shadow-strike-sunburst-omni.webm"
  }),
  "omni-t2v": Object.freeze({
    id: "omni-t2v",
    shortLabel: "Gemini Omni Direto",
    label: "Gemini Omni Direto",
    animationId: "custom:osiris-shadow-strike-omni-t2v",
    animationName: "Osiris — Shadow Strike (Doberman de Sombra) (Versão Gemini Omni Direto)",
    mediaUrl: "/custom-animations/shadow-summoning/osiris-shadow-strike-omni-t2v.webm",
    foundryFallbackUrl: "modules/altarion-aitusa/assets/vfx/shadow-summoning/osiris-shadow-strike-omni-t2v.webm"
  })
});

export const OSIRIS_SHADOW_STRIKE_VARIANT_LIST = Object.freeze(Object.values(OSIRIS_SHADOW_STRIKE_VARIANTS));

function stripDiacritics(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function normalizeOsirisShadowStrikeVariantId(raw) {
  const clean = String(raw || "").trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(OSIRIS_SHADOW_STRIKE_VARIANTS, clean)) {
    return clean;
  }
  return DEFAULT_OSIRIS_SHADOW_STRIKE_VARIANT;
}

export function isShadowStrikeItemName(itemName) {
  const norm = normalizeKey(stripDiacritics(itemName));
  if (!norm) return false;
  return (
    norm === "shadow-strike" ||
    norm.startsWith("shadow-strike-") ||
    norm === "osiris-shadow-strike" ||
    norm === "golpe-sombrio" ||
    norm === "investida-sombria"
  );
}

export function isOsirisOrShadowHoundActor(actor, { token = null } = {}) {
  if (!actor || isIgnoredBackupActor(actor)) return false;

  const tokDoc = token?.document || token || actor.token || null;
  if (tokDoc?.flags?.[MODULE_ID]?.shadowHordeToken?.isShadowHordeToken) return true;
  if (actor.flags?.[MODULE_ID]?.isShadowHordeExclusive) return true;

  const charKey = resolveCharacterKey(actor);
  if (charKey && charKey.startsWith("shadow:")) return true;

  try {
    if (tokDoc && globalThis.CoriaShadowHorde?.isShadowHordeToken?.(tokDoc)) return true;
  } catch (_e) {}

  const candidateNames = [
    actor.name,
    tokDoc?.name,
    actor.prototypeToken?.name
  ]
    .filter(Boolean)
    .map(n => stripDiacritics(n).trim().toLowerCase());

  return candidateNames.some(
    n =>
      n === "osiris" ||
      n.includes("osiris") ||
      n.includes("shadow hound") ||
      n.includes("doberman")
  );
}

export function isOsirisShadowStrikeAttack(actor, item, { token = null } = {}) {
  if (!actor || !item || isIgnoredBackupActor(actor)) return false;
  const itemName = typeof item === "string" ? item : item?.name;
  if (!isShadowStrikeItemName(itemName)) return false;
  return isOsirisOrShadowHoundActor(actor, { token });
}

export function registerOsirisShadowStrikeSetting() {
  try {
    if (!game?.settings?.register) return;
    if (game.settings.settings?.has?.(`${MODULE_ID}.${OSIRIS_SHADOW_STRIKE_SETTING_KEY}`)) return;
    const choices = {};
    for (const v of OSIRIS_SHADOW_STRIKE_VARIANT_LIST) {
      choices[v.id] = v.label;
    }
    game.settings.register(MODULE_ID, OSIRIS_SHADOW_STRIKE_SETTING_KEY, {
      name: "Osiris — Versão Padrão do VFX Shadow Strike",
      hint: "Escolhe qual das 3 animações em vídeo do Osiris (Doberman de Sombra) dispara automaticamente quando ele usa Shadow Strike (se nenhuma animação customizada tiver sido salva na Coria Workshop).",
      scope: "client",
      config: true,
      type: String,
      choices,
      default: DEFAULT_OSIRIS_SHADOW_STRIKE_VARIANT
    });
  } catch (_e) {}
}

export function getSelectedOsirisShadowStrikeVariant({ kyrionActor = null } = {}) {
  try {
    const kActor = kyrionActor || globalThis.CoriaShadowHorde?.getKyrionActor?.() || null;
    const flagVal = kActor?.flags?.[MODULE_ID]?.[OSIRIS_SHADOW_STRIKE_FLAG_KEY];
    if (flagVal && Object.prototype.hasOwnProperty.call(OSIRIS_SHADOW_STRIKE_VARIANTS, String(flagVal).toLowerCase())) {
      return String(flagVal).toLowerCase();
    }
  } catch (_e) {}
  try {
    const settingVal = game?.settings?.get?.(MODULE_ID, OSIRIS_SHADOW_STRIKE_SETTING_KEY);
    if (settingVal && Object.prototype.hasOwnProperty.call(OSIRIS_SHADOW_STRIKE_VARIANTS, String(settingVal).toLowerCase())) {
      return String(settingVal).toLowerCase();
    }
  } catch (_e) {}
  return DEFAULT_OSIRIS_SHADOW_STRIKE_VARIANT;
}

export async function setSelectedOsirisShadowStrikeVariant(variantId, { kyrionActor = null } = {}) {
  const cleanId = normalizeOsirisShadowStrikeVariantId(variantId);
  try {
    if (game?.settings?.settings?.has?.(`${MODULE_ID}.${OSIRIS_SHADOW_STRIKE_SETTING_KEY}`)) {
      await game.settings.set(MODULE_ID, OSIRIS_SHADOW_STRIKE_SETTING_KEY, cleanId);
    }
  } catch (_e) {}
  try {
    const kActor = kyrionActor || globalThis.CoriaShadowHorde?.getKyrionActor?.() || null;
    if (kActor?.isOwner && typeof kActor.setFlag === "function") {
      await kActor.setFlag(MODULE_ID, OSIRIS_SHADOW_STRIKE_FLAG_KEY, cleanId);
    }
  } catch (_e) {}
  return cleanId;
}

export function buildOsirisShadowStrikeClip(variantId = DEFAULT_OSIRIS_SHADOW_STRIKE_VARIANT) {
  const id = normalizeOsirisShadowStrikeVariantId(variantId);
  const spec = OSIRIS_SHADOW_STRIKE_VARIANTS[id];
  return {
    id: `osiris-shadow-strike-${spec.id}`,
    name: spec.animationName,
    animationId: spec.animationId,
    animationName: spec.animationName,
    mediaType: "video",
    mediaUrl: spec.mediaUrl,
    foundryFallbackUrl: spec.foundryFallbackUrl,
    animationMode: "melee-lunge",
    preserveAspectLunge: true,
    proceduralStyle: "beam-shadow",
    scale: 1.0,
    speed: 1.0,
    delay: 0,
    startAnchor: "caster",
    startSnapX: "center",
    startOffsetX: 0,
    startSnapY: "center",
    startOffsetY: 0,
    endAnchor: "target",
    endSnapX: "center",
    endOffsetX: 0,
    endSnapY: "center",
    endOffsetY: 0,
    anchorMode: "stretch",
    tint: "",
    opacity: 0.98,
    rotation: 0,
    offsetX: 0,
    offsetY: 0,
    loop: false,
    belowTokens: false
  };
}

export function buildDefaultOsirisShadowStrikeVfxConfig(actor, item, { variantId = null, kyrionActor = null } = {}) {
  const chosenId = variantId
    ? normalizeOsirisShadowStrikeVariantId(variantId)
    : getSelectedOsirisShadowStrikeVariant({ kyrionActor });
  const clip = buildOsirisShadowStrikeClip(chosenId);
  const itemName = String(item?.name || "Shadow Strike").trim();
  return {
    charKey: resolveCharacterKey(actor) || "shadow:osiris",
    itemKey: normalizeKey(itemName) || "shadow-strike",
    itemName,
    variantKey: "default",
    isBuiltinOsirisShadowStrike: true,
    osirisVariantId: chosenId,
    animations: [clip],
    randomEnabled: false,
    randomPool: [],
    trail: clip,
    area: null,
    aura: null,
    token: null
  };
}
