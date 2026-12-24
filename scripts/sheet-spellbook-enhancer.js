/**
 * CoriaSheetEnhancer — Spellbook & Features Sheet Overhaul, Innate Casting Prompt,
 * Parva Sorcery Points Converter & Altarion Ancestral Attacks Recharge.
 *
 * Strictly contained inside `altarion-aitusa` (zero modifications to Tidy5e or dnd5e).
 */

import { createV2Dialog, CoriaHeaderColorManager, CoriaWindowThemeManager } from "./dialog-v2.js";
import { SecondaryClassManager } from "./secondary-class.js";
import { isIgnoredBackupActor } from "./sync-guard.js";

const MODULE_ID = "altarion-aitusa";
const SCALE_SETTING = "spellbookScale";
const HEADER_SCALE_SETTING = "spellbookHeaderScale";
const HEADER_BUTTONS_SCALE_SETTING = "spellbookHeaderButtonsScale";
const SLOTS_SCALE_SETTING = "spellbookSlotsScale";

export const SPELLBOOK_SCALE_MIN = 0.7;
export const SPELLBOOK_SCALE_MAX = 1.5;
export const SPELLBOOK_SCALE_STEP = 0.1;
export const SPELLBOOK_HEADER_BASE_MULTIPLIER = 1.2;

const SCALE_MIN = SPELLBOOK_SCALE_MIN;
const SCALE_MAX = SPELLBOOK_SCALE_MAX;
const SCALE_STEP = SPELLBOOK_SCALE_STEP;

export function clampSpellbookScale(value, fallback = 1.0) {
  if (value === null || value === undefined || value === "" || typeof value === "boolean") {
    return Math.round(Math.min(SPELLBOOK_SCALE_MAX, Math.max(SPELLBOOK_SCALE_MIN, fallback)) * 100) / 100;
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return Math.round(Math.min(SPELLBOOK_SCALE_MAX, Math.max(SPELLBOOK_SCALE_MIN, fallback)) * 100) / 100;
  }
  return Math.round(Math.min(SPELLBOOK_SCALE_MAX, Math.max(SPELLBOOK_SCALE_MIN, numeric)) * 100) / 100;
}

export function computeEffectiveHeaderScale(headerScale = 1.0) {
  const clamped = clampSpellbookScale(headerScale, 1.0);
  return Math.round(SPELLBOOK_HEADER_BASE_MULTIPLIER * clamped * 1000) / 1000;
}

function _parsePositiveFiniteScale(value) {
  if (value === null || value === undefined || value === "" || typeof value === "boolean") {
    return null;
  }
  if (typeof value === "string" && value.trim() === "") {
    return null;
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

export function resolveInheritedScale(explicitValue, legacyValue, fallback = 1.0) {
  const safeFallback = clampSpellbookScale(fallback, 1.0);
  const explicit = _parsePositiveFiniteScale(explicitValue);
  if (explicit !== null) {
    return clampSpellbookScale(explicit, safeFallback);
  }
  const legacy = _parsePositiveFiniteScale(legacyValue);
  if (legacy !== null) {
    return clampSpellbookScale(legacy, safeFallback);
  }
  return safeFallback;
}

/** Official 5e PHB Flexible Casting table: Creating Spell Slots (1st–5th level only). */
export const SORCERY_POINTS_SLOT_COSTS = Object.freeze({
  1: 2,
  2: 3,
  3: 5,
  4: 6,
  5: 7
});

/** Clean inline SVG of an arcane sword with sparkling 4-point stars (inherits `currentColor`). */
export const ANCESTRAL_ATTACKS_SWORD_SVG = `
<svg class="coria-ancestral-sword-svg" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M21 3 15.1 4.6 5.9 13.8l4.3 4.3 9.2-9.2L21 3Z"/>
  <path d="M17.3 6.7 8.1 15.9" stroke-width="1.45"/>
  <path d="M4.5 13.1 10.9 19.5" stroke-width="2.1"/>
  <path d="M6.8 17.2 4.6 19.4" stroke-width="2.15"/>
  <circle cx="3.8" cy="20.2" r="1.45" fill="currentColor" stroke="none"/>
  <path d="M5.5 3.1 6.2 5 8.1 5.7 6.2 6.4 5.5 8.3 4.8 6.4 2.9 5.7 4.8 5Z" fill="currentColor" stroke="none"/>
  <path d="M10.6 3.1 11 4.2 12.1 4.6 11 5 10.6 6.1 10.2 5 9.1 4.6 10.2 4.2Z" fill="currentColor" stroke="none"/>
  <path d="M18.8 13.3 19.4 14.9 21 15.5 19.4 16.1 18.8 17.7 18.2 16.1 16.6 15.5 18.2 14.9Z" fill="currentColor" stroke="none"/>
</svg>`.trim();

function resolveSlotMax(entry) {
  if (!entry || typeof entry !== "object") return 0;
  const ov = entry.override;
  if (ov !== null && ov !== undefined && ov !== "" && Number.isFinite(Number(ov))) {
    return Math.max(0, Math.floor(Number(ov)));
  }
  const mx = Number(entry.max ?? 0);
  return Number.isFinite(mx) ? Math.max(0, Math.floor(mx)) : 0;
}

export function getParvaBlockedPactSlots(actor) {
  if (!actor || isIgnoredBackupActor(actor)) return 0;
  const raw = Number(actor.flags?.[MODULE_ID]?.plague?.parvaBlockedPactSlots ?? 0);
  return Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
}

export function computeOwnedSpellSlots(actor, { minLevel = 1, maxLevel = 9, includePact = true } = {}) {
  if (!actor || isIgnoredBackupActor(actor)) return [];
  const spells = actor.system?.spells || {};
  const lo = Math.max(1, Number(minLevel) || 1);
  const hi = Math.min(9, Number(maxLevel) || 9);
  const slots = [];

  for (let lvl = lo; lvl <= hi; lvl++) {
    const key = `spell${lvl}`;
    const entry = spells[key] || {};
    const max = resolveSlotMax(entry);
    const rawVal = Number(entry.value ?? 0);
    const value = Number.isFinite(rawVal) ? Math.max(0, Math.floor(rawVal)) : 0;
    if (max > 0 || value > 0) {
      slots.push({
        key,
        level: lvl,
        value,
        max,
        usable: value,
        blocked: 0,
        isPact: false,
        label: `${lvl}º Nível`
      });
    }
  }

  if (includePact) {
    const pact = spells.pact || {};
    const pactLvl = Math.max(0, Math.floor(Number(pact.level ?? 0) || 0));
    const pactMax = resolveSlotMax(pact);
    const pactVal = Math.max(0, Math.floor(Number(pact.value ?? 0) || 0));
    if (pactLvl >= lo && pactLvl <= hi && (pactMax > 0 || pactVal > 0)) {
      const blocked = getParvaBlockedPactSlots(actor);
      const effectiveCap = blocked > 0 ? Math.max(0, pactMax - blocked) : pactVal;
      const usable = blocked > 0 ? Math.min(pactVal, effectiveCap) : pactVal;
      slots.push({
        key: "pact",
        level: pactLvl,
        value: pactVal,
        max: pactMax,
        usable,
        blocked,
        isPact: true,
        label: `Pact Magic (${pactLvl}º Nv.)`
      });
    }
  }

  return slots;
}

export function computeParvaSpToSlotConversion({
  currentSp = 0,
  maxSp = 0,
  slotLevel = 1,
  currentSlotValue = 0,
  currentSlotMax = 0
} = {}) {
  const lvl = Math.floor(Number(slotLevel) || 0);
  const cost = SORCERY_POINTS_SLOT_COSTS[lvl] || 0;
  const sp = Math.max(0, Math.floor(Number(currentSp) || 0));
  const max = Math.max(0, Math.floor(Number(maxSp) || 0));
  const slotVal = Math.max(0, Math.floor(Number(currentSlotValue) || 0));
  const slotMax = Math.max(0, Math.floor(Number(currentSlotMax) || 0));

  if (!cost || lvl < 1 || lvl > 5) {
    return {
      valid: false,
      reason: "invalid-level",
      cost: 0,
      currentSp: sp,
      maxSp: max,
      nextSp: sp,
      slotLevel: lvl,
      currentSlotValue: slotVal,
      nextSlotValue: slotVal,
      currentSlotMax: slotMax
    };
  }

  if (sp < cost) {
    return {
      valid: false,
      reason: "insufficient-sp",
      cost,
      currentSp: sp,
      maxSp: max,
      nextSp: sp,
      slotLevel: lvl,
      currentSlotValue: slotVal,
      nextSlotValue: slotVal,
      currentSlotMax: slotMax
    };
  }

  return {
    valid: true,
    reason: null,
    cost,
    currentSp: sp,
    maxSp: max,
    nextSp: sp - cost,
    slotLevel: lvl,
    currentSlotValue: slotVal,
    nextSlotValue: slotVal + 1,
    currentSlotMax: slotMax
  };
}

export function computeParvaSlotToSpConversion({
  currentSp = 0,
  maxSp = 0,
  slotLevel = 1,
  usableSlots = 0,
  isPact = false,
  blockedSlots = 0,
  slotMax = 0
} = {}) {
  const lvl = Math.floor(Number(slotLevel) || 0);
  const sp = Math.max(0, Math.floor(Number(currentSp) || 0));
  const max = Math.max(0, Math.floor(Number(maxSp) || 0));
  const usable = Math.max(0, Math.floor(Number(usableSlots) || 0));
  const blocked = Math.max(0, Math.floor(Number(blockedSlots) || 0));
  const sMax = Math.max(0, Math.floor(Number(slotMax) || 0));

  if (lvl < 1 || lvl > 9) {
    return {
      valid: false,
      reason: "invalid-level",
      slotLevel: lvl,
      usableSlots: usable,
      nextSlotValue: usable,
      slotMax: sMax,
      isPact: Boolean(isPact),
      blockedSlots: blocked,
      currentSp: sp,
      maxSp: max,
      rawGain: 0,
      effectiveGain: 0,
      nextSp: sp,
      lostSp: 0,
      hasOverflow: false
    };
  }

  if (usable <= 0) {
    return {
      valid: false,
      reason: isPact && blocked > 0 ? "pact-blocked" : "no-slots",
      slotLevel: lvl,
      usableSlots: 0,
      nextSlotValue: 0,
      slotMax: sMax,
      isPact: Boolean(isPact),
      blockedSlots: blocked,
      currentSp: sp,
      maxSp: max,
      rawGain: lvl,
      effectiveGain: 0,
      nextSp: sp,
      lostSp: 0,
      hasOverflow: false
    };
  }

  const rawGain = lvl;
  const uncapped = sp + rawGain;
  const nextSp = Math.min(max, uncapped);
  const effectiveGain = Math.max(0, nextSp - sp);
  const lostSp = Math.max(0, uncapped - max);

  return {
    valid: true,
    reason: null,
    slotLevel: lvl,
    usableSlots: usable,
    nextSlotValue: usable - 1,
    slotMax: sMax,
    isPact: Boolean(isPact),
    blockedSlots: blocked,
    currentSp: sp,
    maxSp: max,
    rawGain,
    effectiveGain,
    nextSp,
    lostSp,
    hasOverflow: lostSp > 0
  };
}

export function computeAltarionAncestralRecharge({
  currentUses = 0,
  maxUses = 1,
  slotLevel = 1,
  usableSlots = 0,
  isPact = false,
  slotMax = 0
} = {}) {
  const lvl = Math.floor(Number(slotLevel) || 0);
  const cur = Math.max(0, Math.floor(Number(currentUses) || 0));
  const max = Math.max(1, Math.floor(Number(maxUses) || 1));
  const usable = Math.max(0, Math.floor(Number(usableSlots) || 0));
  const sMax = Math.max(0, Math.floor(Number(slotMax) || 0));

  if (lvl < 1 || lvl > 9) {
    return {
      valid: false,
      reason: "invalid-level",
      slotLevel: lvl,
      usableSlots: usable,
      nextSlotValue: usable,
      slotMax: sMax,
      isPact: Boolean(isPact),
      currentUses: cur,
      maxUses: max,
      rawGain: 0,
      effectiveGain: 0,
      nextUses: cur,
      lostUses: 0,
      hasOverflow: false
    };
  }

  if (usable <= 0) {
    return {
      valid: false,
      reason: "no-slots",
      slotLevel: lvl,
      usableSlots: 0,
      nextSlotValue: 0,
      slotMax: sMax,
      isPact: Boolean(isPact),
      currentUses: cur,
      maxUses: max,
      rawGain: lvl,
      effectiveGain: 0,
      nextUses: cur,
      lostUses: 0,
      hasOverflow: false
    };
  }

  const rawGain = lvl;
  const uncapped = cur + rawGain;
  const nextUses = Math.min(max, uncapped);
  const effectiveGain = Math.max(0, nextUses - cur);
  const lostUses = Math.max(0, uncapped - max);

  return {
    valid: true,
    reason: null,
    slotLevel: lvl,
    usableSlots: usable,
    nextSlotValue: usable - 1,
    slotMax: sMax,
    isPact: Boolean(isPact),
    currentUses: cur,
    maxUses: max,
    rawGain,
    effectiveGain,
    nextUses,
    lostUses,
    hasOverflow: lostUses > 0
  };
}

const ALTARION_HOMEBREW_KEYS = new Set([
  "essence-harvest",
  "abjurers-echo",
  "conjurers-echo",
  "diviners-echo",
  "enchanters-echo",
  "evokers-echo",
  "illusionists-echo",
  "necromancers-echo",
  "transmuters-echo"
]);

const ALTARION_IVARIAN_RACE_FEATS = new Set([
  "keen senses",
  "fey ancestry",
  "arcane knowledge",
  "ancestral trance",
  "ivarian high magic",
  "arcane step"
]);

const KYRION_SHADOW_PATRON_FEATS = new Set([
  "dark vitality",
  "shadow essence",
  "shadow extraction",
  "shadow summoning"
]);

function escapeHtml(str) {
  if (globalThis.foundry?.utils?.escapeHTML) {
    return globalThis.foundry.utils.escapeHTML(String(str ?? ""));
  }
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function slugifyTag(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "default";
}

function getCharacterFirstName(actor) {
  const charKey = CoriaHeaderColorManager.getCharacterKey(actor);
  if (charKey === "altarion") return "Altarion";
  if (charKey === "aitusa") return "Aitusa";
  if (charKey === "flinn") return "Flinn";
  if (charKey === "kyrion") return "Kyrion";
  if (charKey === "parva") return "Parva";
  return String(actor?.name || "Personagem").trim().split(/\s+/)[0] || "Personagem";
}

function getSpellLevelLabel(level) {
  const lvl = Math.max(0, Math.min(9, Number(level) || 0));
  if (lvl === 0) return "Cantrip";
  const fromConfig = globalThis.CONFIG?.DND5E?.spellLevels?.[lvl];
  if (fromConfig) return String(fromConfig);
  const ordinals = ["Cantrip", "1st Level", "2nd Level", "3rd Level", "4th Level", "5th Level", "6th Level", "7th Level", "8th Level", "9th Level"];
  return ordinals[lvl] || `${lvl}th Level`;
}

function getOrdinalLevelPt(level) {
  const n = Number(level) || 0;
  return n === 0 ? "Truque" : `${n}º Nível`;
}

function getShortOrdinalPt(level) {
  const n = Number(level) || 0;
  return `${n}º`;
}

function getTotalCharacterLevel(actor) {
  const detLvl = Number(actor?.system?.details?.level ?? 0);
  if (Number.isFinite(detLvl) && detLvl > 0) return detLvl;
  let maxPrim = 0;
  for (const i of actor?.items || []) {
    if (i.type !== "class") continue;
    if (SecondaryClassManager.isSecondaryClass(i, actor)) continue;
    maxPrim += Number(i.system?.levels || 0);
  }
  return maxPrim || 1;
}

function getDefaultRaceColor(raceName) {
  const low = String(raceName || "").toLowerCase();
  if (low.includes("ivarian") || low.includes("elf")) {
    return { mode: "solid", color1: "#10b981", color2: "#34d399" };
  }
  if (low.includes("aasimar")) {
    return { mode: "solid", color1: "#eab308", color2: "#fde047" };
  }
  if (low.includes("halfling")) {
    return { mode: "solid", color1: "#22c55e", color2: "#86efac" };
  }
  if (low.includes("tiefling")) {
    return { mode: "solid", color1: "#ef4444", color2: "#f97316" };
  }
  if (low.includes("reborn")) {
    return { mode: "solid", color1: "#94a3b8", color2: "#cbd5e1" };
  }
  if (low.includes("human")) {
    return { mode: "solid", color1: "#0ea5e9", color2: "#38bdf8" };
  }
  if (low.includes("dragon")) {
    return { mode: "solid", color1: "#10b981", color2: "#059669" };
  }
  return { mode: "solid", color1: "#10b981", color2: "#34d399" };
}

function getDefaultHomebrewColor(actor) {
  const charKey = CoriaHeaderColorManager.getCharacterKey(actor);
  if (charKey === "flinn") return { mode: "gradient", color1: "#38bdf8", color2: "#facc15" };
  if (charKey === "altarion") return { mode: "gradient", color1: "#3b82f6", color2: "#c084fc" };
  if (charKey === "kyrion") return { mode: "solid", color1: "#7c3aed", color2: "#a855f7" };
  if (charKey === "parva") return { mode: "gradient", color1: "#0ea5e9", color2: "#a855f7" };
  return { mode: "solid", color1: "#8b5cf6", color2: "#c084fc" };
}

function buildPaletteVars(cfg) {
  const mode = cfg?.mode === "gradient" ? "gradient" : "solid";
  const c1 = cfg?.color1 || "#14b8a6";
  const c2 = mode === "gradient" ? cfg?.color2 || c1 : c1;
  const rgb1 = CoriaHeaderColorManager.hexToRgb(c1);
  const rgb2 = CoriaHeaderColorManager.hexToRgb(c2);
  const text1 = CoriaHeaderColorManager.brightenHex(c1, 0.58);
  const rowBg = `linear-gradient(90deg, rgba(${rgb1.r}, ${rgb1.g}, ${rgb1.b}, 0.30) 0%, rgba(${rgb2.r}, ${rgb2.g}, ${rgb2.b}, 0.14) 55%, rgba(${rgb2.r}, ${rgb2.g}, ${rgb2.b}, 0.04) 100%)`;
  const pillBg = `linear-gradient(135deg, rgba(${rgb1.r}, ${rgb1.g}, ${rgb1.b}, 0.44) 0%, rgba(${rgb2.r}, ${rgb2.g}, ${rgb2.b}, 0.30) 100%), rgba(10, 14, 24, 0.86)`;
  return { mode, c1, c2, text1, rowBg, pillBg, sig: `${mode}|${c1}|${c2}` };
}

function resolveColorConfig(actor, colorKey, defaultCfg) {
  const savedMap = CoriaHeaderColorManager.getSavedIndicatorColors(actor);
  if (savedMap && savedMap[colorKey]) {
    return { ...defaultCfg, ...savedMap[colorKey] };
  }
  return { ...defaultCfg };
}

export class CoriaSheetEnhancer {
  static _initialized = false;
  static _expandedScalePanels = new Set();
  static _globalScaleEscapeBound = false;

  static init() {
    if (this._initialized) return;
    this._initialized = true;
    globalThis.CoriaSheetEnhancer = this;

    // 1. Tidy5e Quadrone sheet context hook: consolidate Spellbook level sections (no slot trackers)
    //    and organize Features tab sections cleanly (Arcanum, Arcane Simulacrum, Shadow Patron, Ivarian High Elf, Feat Features).
    Hooks.on("tidy5e-sheet.prepareSheetContext", (actor, app, context) => {
      try {
        this.onPrepareTidySheetContext(actor, app, context);
      } catch (err) {
        console.warn("[Altarion & Aitusa] Error in tidy5e-sheet.prepareSheetContext:", err);
      }
    });

    // 2. Universal Innate Spellcasting vs Spell Slot cast prompt for ALL innate spells
    Hooks.on("dnd5e.preUseActivity", (activity, usageConfig, dialogConfig, messageConfig) => {
      try {
        return this.onPreUseActivity(activity, usageConfig, dialogConfig, messageConfig);
      } catch (err) {
        console.warn("[Altarion & Aitusa] Error in CoriaSheetEnhancer.onPreUseActivity:", err);
      }
    });

    // 3. Universal minimal section headers class (excluding Backup sheets) + fallback sheet decoration hook
    for (const hookName of [
      "renderTidy5eCharacterSheet",
      "renderTidy5eCharacterSheetQuadrone",
      "renderTidy5eNpcSheet",
      "renderActorSheetV2",
      "tidy5e-sheet.selectTab"
    ]) {
      Hooks.on(hookName, (sheet, html) => {
        const actor = sheet?.actor || sheet?.document;
        if (!actor || isIgnoredBackupActor(actor)) return;
        const rootEl =
          typeof HTMLElement !== "undefined" && html instanceof HTMLElement
            ? html
            : html?.classList
              ? html
              : html?.[0] || sheet?.element;
        if (!rootEl) return;
        // Synchronously apply minimal headers class on ALL non-backup sheets to avoid any red-bar flash
        rootEl.classList?.add?.("coria-minimal-headers");
        if (actor.type !== "character") return;
        const charKey = CoriaHeaderColorManager.getCharacterKey(actor);
        if (charKey !== "other") return; // Campaign PCs run via main.js / OtherPlayersBase.js guarded observers
        requestAnimationFrame(() => {
          if (rootEl.isConnected) this.decorateSheet(actor, rootEl);
        });
      });
    }

    console.log("[Altarion & Aitusa] CoriaSheetEnhancer initialized.");
  }

  /* -------------------------------------------------------------------------- */
  /*  Spellbook Scale Persistence (Spells, Header Buttons & Slots — Per User)   */
  /* -------------------------------------------------------------------------- */

  static _getLocalStorage() {
    try {
      return globalThis.window?.localStorage || globalThis.localStorage || null;
    } catch (_e) {
      return null;
    }
  }

  static _getCurrentUserId() {
    return String(globalThis.game?.user?.id || "anon");
  }

  static _getScaleStorageKey() {
    return `coria_spellbook_scale_v1:${this._getCurrentUserId()}`;
  }

  static _getHeaderScaleStorageKey() {
    return `coria_spellbook_header_scale_v1:${this._getCurrentUserId()}`;
  }

  static _getHeaderButtonsScaleStorageKey() {
    return `coria_spellbook_header_buttons_scale_v1:${this._getCurrentUserId()}`;
  }

  static _getSlotsScaleStorageKey() {
    return `coria_spellbook_slots_scale_v1:${this._getCurrentUserId()}`;
  }

  static _readRawPersistedScale({ storageKey, ownerKey, settingKey }) {
    const userId = this._getCurrentUserId();
    const storage = this._getLocalStorage();

    try {
      const raw = storage?.getItem?.(storageKey);
      const parsed = _parsePositiveFiniteScale(raw);
      if (parsed !== null) return parsed;
    } catch (_e) {
      // ignore
    }

    let settingsOwner = null;
    try {
      settingsOwner = storage?.getItem?.(ownerKey) || null;
    } catch (_e) {
      // ignore
    }
    if (!settingsOwner || settingsOwner === userId) {
      try {
        if (globalThis.game?.settings?.settings?.has(`${MODULE_ID}.${settingKey}`)) {
          const rawSetting = globalThis.game.settings.get(MODULE_ID, settingKey);
          const sVal = _parsePositiveFiniteScale(rawSetting);
          if (sVal !== null) return sVal;
        }
      } catch (_e) {
        // ignore
      }
    }

    return null;
  }

  static _readPersistedScale({ storageKey, ownerKey, settingKey }) {
    const val = this._readRawPersistedScale({ storageKey, ownerKey, settingKey });
    return clampSpellbookScale(val, 1.0);
  }

  static _writePersistedScale({ storageKey, ownerKey, settingKey, nextScale }) {
    const clamped = clampSpellbookScale(nextScale, 1.0);
    const userId = this._getCurrentUserId();
    const storage = this._getLocalStorage();

    try {
      storage?.setItem?.(storageKey, String(clamped));
      storage?.setItem?.(ownerKey, userId);
    } catch (_e) {
      // ignore
    }

    try {
      if (
        globalThis.game?.settings?.settings?.has(`${MODULE_ID}.${settingKey}`) &&
        typeof globalThis.game.settings.set === "function"
      ) {
        globalThis.game.settings.set(MODULE_ID, settingKey, clamped)?.catch?.(() => {});
      }
    } catch (_e) {
      // ignore
    }

    return clamped;
  }

  static getSpellbookScale() {
    return this._readPersistedScale({
      storageKey: this._getScaleStorageKey(),
      ownerKey: "coria_spellbook_scale_owner_v1",
      settingKey: SCALE_SETTING
    });
  }

  static setSpellbookScale(nextScale) {
    return this._writePersistedScale({
      storageKey: this._getScaleStorageKey(),
      ownerKey: "coria_spellbook_scale_owner_v1",
      settingKey: SCALE_SETTING,
      nextScale
    });
  }

  static getSpellbookHeaderScale() {
    return this._readPersistedScale({
      storageKey: this._getHeaderScaleStorageKey(),
      ownerKey: "coria_spellbook_header_scale_owner_v1",
      settingKey: HEADER_SCALE_SETTING
    });
  }

  static setSpellbookHeaderScale(nextScale) {
    return this._writePersistedScale({
      storageKey: this._getHeaderScaleStorageKey(),
      ownerKey: "coria_spellbook_header_scale_owner_v1",
      settingKey: HEADER_SCALE_SETTING,
      nextScale
    });
  }

  static getSpellbookHeaderButtonsScale() {
    const explicit = this._readRawPersistedScale({
      storageKey: this._getHeaderButtonsScaleStorageKey(),
      ownerKey: "coria_spellbook_header_buttons_scale_owner_v1",
      settingKey: HEADER_BUTTONS_SCALE_SETTING
    });
    const legacy =
      explicit === null
        ? this._readRawPersistedScale({
            storageKey: this._getHeaderScaleStorageKey(),
            ownerKey: "coria_spellbook_header_scale_owner_v1",
            settingKey: HEADER_SCALE_SETTING
          })
        : null;
    return resolveInheritedScale(explicit, legacy, 1.0);
  }

  static setSpellbookHeaderButtonsScale(nextScale) {
    return this._writePersistedScale({
      storageKey: this._getHeaderButtonsScaleStorageKey(),
      ownerKey: "coria_spellbook_header_buttons_scale_owner_v1",
      settingKey: HEADER_BUTTONS_SCALE_SETTING,
      nextScale
    });
  }

  static getSpellbookSlotsScale() {
    const explicit = this._readRawPersistedScale({
      storageKey: this._getSlotsScaleStorageKey(),
      ownerKey: "coria_spellbook_slots_scale_owner_v1",
      settingKey: SLOTS_SCALE_SETTING
    });
    const legacy =
      explicit === null
        ? this._readRawPersistedScale({
            storageKey: this._getHeaderScaleStorageKey(),
            ownerKey: "coria_spellbook_header_scale_owner_v1",
            settingKey: HEADER_SCALE_SETTING
          })
        : null;
    return resolveInheritedScale(explicit, legacy, 1.0);
  }

  static setSpellbookSlotsScale(nextScale) {
    return this._writePersistedScale({
      storageKey: this._getSlotsScaleStorageKey(),
      ownerKey: "coria_spellbook_slots_scale_owner_v1",
      settingKey: SLOTS_SCALE_SETTING,
      nextScale
    });
  }

  /* -------------------------------------------------------------------------- */
  /*  Innate Spellcasting Detection & Cast Choice Dialog                        */
  /* -------------------------------------------------------------------------- */

  static getInnateSpellInfo(actor, spellItem) {
    if (!actor || !spellItem || spellItem.type !== "spell") return null;
    const level = Number(spellItem.system?.level ?? 0);
    if (level <= 0) return null; // Cantrips never spend spell slots

    const flags = spellItem.flags?.[MODULE_ID] || {};
    const method = String(spellItem.system?.method || spellItem.system?.preparation?.mode || "spell").toLowerCase();
    const normName = String(spellItem.name || "").trim().toLowerCase().replace(/’/g, "'");
    const activities = Array.from(spellItem.system?.activities?.values?.() || Object.values(spellItem.system?.activities || {}));

    const freeActivities = activities.filter(act => {
      if (!act) return false;
      if (act.consumption?.spellSlot !== false) return false;
      const actName = String(act.name || "");
      const hasFreeLabel = /innate|free.*rest|1\/.*rest|no spell slot|sem slot/i.test(actName);
      const hasActUses = Number(act.uses?.max || 0) > 0;
      const hasItemUses = Number(spellItem.system?.uses?.max || 0) > 0;
      return hasFreeLabel || hasActUses || (hasItemUses && /cast/i.test(actName));
    });
    const slotActivities = activities.filter(act => act && act.consumption?.spellSlot !== false);
    const hasDualActivities = freeActivities.length > 0 && slotActivities.length > 0;

    // 1. Explicit dual-activity innate spell (Abjuration Bulwark, Paths of Destiny, Shadow Hands, Shadow Blade, etc.)
    if (hasDualActivities) {
      const freeAct = freeActivities[0];
      const actMax = Number(freeAct.uses?.max || 0);
      const itemMax = Number(spellItem.system?.uses?.max || 0);
      const max = actMax > 0 ? actMax : Math.max(1, itemMax || 1);
      const spent = actMax > 0 ? Number(freeAct.uses?.spent || 0) : Number(spellItem.system?.uses?.spent || 0);
      const remaining = Math.max(0, max - spent);
      return {
        isInnate: true,
        hasDualActivities: true,
        remaining,
        max,
        spent,
        usesTargetItem: spellItem,
        sourceLabel: "Innate Spellcasting"
      };
    }

    // Helper: detect known granting features on the actor
    const findFeat = (nameLow) =>
      actor.items?.find(i => i.type === "feat" && String(i.name || "").trim().toLowerCase() === nameLow) || null;

    // 2. Method === "innate" or explicit flag (e.g., Parva's Inflict Wounds / Invisibility from Shadow Touched;
    //    Flinn's Cure Wounds / Lesser Restoration from Healing Touch; any player-configured innate spell)
    if (method === "innate" || flags.isInnateSpell === true) {
      const rawMax = Number(spellItem.system?.uses?.max);
      const hasConfiguredMax = Number.isFinite(rawMax) && rawMax > 0;
      const max = hasConfiguredMax ? rawMax : 1;
      const spent = Math.max(0, Number(spellItem.system?.uses?.spent ?? 0));
      const remaining = Math.max(0, max - spent);

      let sourceLabel = "Innate Spellcasting";
      if ((normName === "inflict wounds" || normName === "invisibility") && findFeat("shadow touched")) {
        sourceLabel = "Shadow Touched";
      } else if ((normName === "cure wounds" || normName === "lesser restoration") && findFeat("healing touch")) {
        sourceLabel = "Healing Touch";
      } else if ((normName === "detect magic" || normName === "see invisibility") && findFeat("ivarian high magic")) {
        sourceLabel = "Ivarian High Magic";
      }

      return {
        isInnate: true,
        hasDualActivities: false,
        remaining,
        max,
        spent,
        needsUsesInit: !hasConfiguredMax,
        usesTargetItem: spellItem,
        sourceLabel
      };
    }

    // 3. Racial feature innate grants when spell method is still "spell":
    //    - Altarion's Ivarian High Magic (Lvl 3+: Detect Magic; Lvl 5+: See Invisibility; shared 1/LR use on Ivarian High Magic feat)
    const ihmFeat = findFeat("ivarian high magic");
    if (ihmFeat) {
      const charLvl = getTotalCharacterLevel(actor);
      const matchesIhm =
        (normName === "detect magic" && charLvl >= 3) ||
        (normName === "see invisibility" && charLvl >= 5);
      if (matchesIhm) {
        const rawMax = Number(ihmFeat.system?.uses?.max);
        const hasConfiguredMax = Number.isFinite(rawMax) && rawMax > 0;
        const max = hasConfiguredMax ? rawMax : 1;
        const spent = Math.max(0, Number(ihmFeat.system?.uses?.spent ?? 0));
        return {
          isInnate: true,
          hasDualActivities: false,
          remaining: Math.max(0, max - spent),
          max,
          spent,
          needsUsesInit: !hasConfiguredMax,
          usesTargetItem: ihmFeat,
          sourceLabel: "Ivarian High Magic"
        };
      }
    }

    //    - Halfling Mark of Healing: Healing Touch (Cure Wounds 1/LR; Lvl 3+: Lesser Restoration 1/LR)
    const htFeat = findFeat("healing touch");
    if (htFeat) {
      const charLvl = getTotalCharacterLevel(actor);
      const matchesHt =
        normName === "cure wounds" || (normName === "lesser restoration" && charLvl >= 3);
      if (matchesHt) {
        const rawMax = Number(spellItem.system?.uses?.max);
        const hasConfiguredMax = Number.isFinite(rawMax) && rawMax > 0;
        const max = hasConfiguredMax ? rawMax : 1;
        const spent = Math.max(0, Number(spellItem.system?.uses?.spent ?? 0));
        return {
          isInnate: true,
          hasDualActivities: false,
          remaining: Math.max(0, max - spent),
          max,
          spent,
          needsUsesInit: !hasConfiguredMax,
          usesTargetItem: spellItem,
          sourceLabel: "Healing Touch"
        };
      }
    }

    //    - Shadow Touched feat (Invisibility 1/LR even if method was changed to "spell")
    if (normName === "invisibility" && findFeat("shadow touched")) {
      const rawMax = Number(spellItem.system?.uses?.max);
      const hasConfiguredMax = Number.isFinite(rawMax) && rawMax > 0;
      const max = hasConfiguredMax ? rawMax : 1;
      const spent = Math.max(0, Number(spellItem.system?.uses?.spent ?? 0));
      return {
        isInnate: true,
        hasDualActivities: false,
        remaining: Math.max(0, max - spent),
        max,
        spent,
        needsUsesInit: !hasConfiguredMax,
        usesTargetItem: spellItem,
        sourceLabel: "Shadow Touched"
      };
    }

    return null;
  }

  static getAvailableSpellSlots(actor, { minLevel = 1, maxLevel = 9, includePact = true } = {}) {
    const spells = actor?.system?.spells || {};
    const options = [];
    for (let lvl = Math.max(1, minLevel); lvl <= Math.min(9, maxLevel); lvl++) {
      const key = `spell${lvl}`;
      const entry = spells[key];
      const max = Number(entry?.override ?? entry?.max ?? 0);
      const val = Number(entry?.value ?? 0);
      if (val > 0) {
        options.push({
          key,
          level: lvl,
          value: val,
          max: Math.max(max, val),
          isPact: false,
          label: `${getOrdinalLevelPt(lvl)} (${val}/${Math.max(max, val)} disponíveis)`
        });
      }
    }
    if (includePact) {
      const pact = spells.pact;
      const pactLvl = Number(pact?.level ?? 0);
      const pactMax = Number(pact?.override ?? pact?.max ?? 0);
      const pactVal = Number(pact?.value ?? 0);
      if (pactVal > 0 && pactLvl >= minLevel && pactLvl <= maxLevel) {
        options.push({
          key: "pact",
          level: pactLvl,
          value: pactVal,
          max: Math.max(pactMax, pactVal),
          isPact: true,
          label: `Pact Magic — ${getOrdinalLevelPt(pactLvl)} (${pactVal}/${Math.max(pactMax, pactVal)} disponíveis)`
        });
      }
    }
    return options;
  }

  static onPreUseActivity(activity, usageConfig, dialogConfig, messageConfig) {
    if (!activity || usageConfig?._coriaInnateChoiceResolved) return;
    const item = activity.item;
    const actor = item?.actor;
    if (!item || !actor || isIgnoredBackupActor(actor) || item.type !== "spell") return;
    if (!actor.isOwner && !globalThis.game?.user?.isGM) return;

    const spellLevel = Number(item.system?.level ?? 0);
    if (spellLevel <= 0) return;

    const info = this.getInnateSpellInfo(actor, item);
    if (!info || !info.isInnate || info.hasDualActivities) return;

    // Skip non-casting secondary rider activities (e.g. Heroism temp-HP trigger) if another activity consumes a slot
    const activities = Array.from(item.system?.activities?.values?.() || Object.values(item.system?.activities || {}));
    if (activities.length > 1 && activity.consumption?.spellSlot === false) {
      const hasOtherSlotAct = activities.some(a => a && a.id !== activity.id && a.consumption?.spellSlot !== false);
      if (hasOtherSlotAct) return;
    }

    // Intercept and present the Innate Spellcasting vs Spell Slot choice dialog!
    this.openInnateVsSlotCastDialog(actor, item, activity, info, usageConfig, messageConfig);
    return false;
  }

  static openInnateVsSlotCastDialog(actor, spellItem, activity, info, origUsageConfig = {}, origMessageConfig = {}) {
    const spellLevel = Math.max(1, Number(spellItem.system?.level ?? 1));
    const slots = this.getAvailableSpellSlots(actor, { minLevel: spellLevel, maxLevel: 9, includePact: true });
    const canUseInnate = info.remaining > 0;
    const canUseSlot = slots.length > 0;

    if (!canUseInnate && !canUseSlot) {
      globalThis.ui?.notifications?.warn?.(
        `${actor.name} não possui usos restantes de Innate Spellcasting nem espaços de magia de ${getOrdinalLevelPt(spellLevel)} ou superior para conjurar ${spellItem.name}!`
      );
      return;
    }

    const defaultMode = canUseInnate ? "innate" : "slot";
    const slotOptionsHtml = slots.length
      ? slots
          .map(s => {
            const upcastNote = s.level > spellLevel ? ` [Upcast ${getOrdinalLevelPt(s.level)}]` : "";
            return `<option value="${escapeHtml(s.key)}" data-level="${s.level}">${escapeHtml(s.label)}${escapeHtml(upcastNote)}</option>`;
          })
          .join("")
      : `<option value="">Nenhum espaço de magia disponível</option>`;

    const content = `
      <div class="coria-arcane-box coria-innate-choice-box" style="text-align:left; padding:12px 14px;">
        <div style="display:flex; align-items:center; gap:10px; margin-bottom:12px; padding-bottom:10px; border-bottom:1px solid rgba(148,163,184,0.25);">
          <img src="${escapeHtml(spellItem.img || "icons/magic/symbols/star-rising-purple.webp")}" style="width:40px; height:40px; border-radius:6px; object-fit:cover; border:1px solid rgba(45,212,191,0.55); flex-shrink:0;" />
          <div>
            <div style="font-size:1rem; font-weight:800; color:#f8fafc;">${escapeHtml(spellItem.name)}</div>
            <div style="font-size:0.78rem; color:#94a3b8;">
              Magia de ${escapeHtml(getOrdinalLevelPt(spellLevel))} &bull; <strong style="color:#5eead4;">${escapeHtml(info.sourceLabel)}</strong>
            </div>
          </div>
        </div>

        <p style="font-size:0.82rem; color:#cbd5e1; margin:0 0 10px 0;">
          Escolha como deseja conjurar esta magia:
        </p>

        <div style="display:flex; flex-direction:column; gap:8px;">
          <label class="coria-innate-option-card ${!canUseInnate ? "is-disabled" : ""}" style="display:flex; align-items:flex-start; gap:10px; padding:10px 12px; border-radius:8px; background:rgba(15,23,42,0.82); border:1px solid ${canUseInnate ? "rgba(45,212,191,0.55)" : "rgba(100,116,139,0.3)"}; cursor:${canUseInnate ? "pointer" : "not-allowed"}; opacity:${canUseInnate ? "1" : "0.55"};">
            <input type="radio" name="coriaInnateCastMode" value="innate" ${defaultMode === "innate" ? "checked" : ""} ${!canUseInnate ? "disabled" : ""} style="margin-top:3px;" />
            <div style="flex:1;">
              <div style="font-weight:800; color:#5eead4; font-size:0.88rem;">
                <i class="fas fa-sparkles"></i> Usar Innate Spellcasting (Sem Spell Slot)
              </div>
              <div style="font-size:0.77rem; color:#cbd5e1; margin-top:2px;">
                Usos restantes: <strong>${info.remaining} / ${info.max}</strong> (recupera em Descanso Longo) &bull; Nível base (${escapeHtml(getOrdinalLevelPt(spellLevel))}).
              </div>
            </div>
          </label>

          <label class="coria-innate-option-card ${!canUseSlot ? "is-disabled" : ""}" style="display:flex; align-items:flex-start; gap:10px; padding:10px 12px; border-radius:8px; background:rgba(15,23,42,0.82); border:1px solid ${canUseSlot ? "rgba(168,85,247,0.55)" : "rgba(100,116,139,0.3)"}; cursor:${canUseSlot ? "pointer" : "not-allowed"}; opacity:${canUseSlot ? "1" : "0.55"};">
            <input type="radio" name="coriaInnateCastMode" value="slot" ${defaultMode === "slot" ? "checked" : ""} ${!canUseSlot ? "disabled" : ""} style="margin-top:3px;" />
            <div style="flex:1;">
              <div style="font-weight:800; color:#c4b5fd; font-size:0.88rem;">
                <i class="fas fa-hat-wizard"></i> Usar Espaço de Magia (Spell Slot)
              </div>
              <div style="font-size:0.77rem; color:#cbd5e1; margin-top:2px;">
                Consome 1 espaço de magia (permite upcast) e preserva seu uso de Innate Spellcasting.
              </div>
              <div class="coria-innate-slot-select-wrap" style="margin-top:8px;">
                <select id="coria-innate-slot-select" ${!canUseSlot ? "disabled" : ""} style="width:100%; padding:5px 8px; border-radius:6px; background:#0f172a; color:#f8fafc; border:1px solid rgba(168,85,247,0.55); font-size:0.82rem;">
                  ${slotOptionsHtml}
                </select>
              </div>
            </div>
          </label>
        </div>
      </div>
    `;

    const d = createV2Dialog(
      {
        title: `${spellItem.name} — Innate Spellcasting ou Spell Slot`,
        content,
        buttons: {
          cast: {
            icon: '<i class="fas fa-magic"></i>',
            label: "Conjurar",
            callback: async (html) => {
              const root = html instanceof HTMLElement ? html : html?.[0];
              const chosenMode = root?.querySelector('input[name="coriaInnateCastMode"]:checked')?.value || defaultMode;

              // Resolve the live activity directly on the persisted item so cloned temporary items don't drift
              const liveItem = actor.items.get(spellItem.id) || spellItem;
              const liveActivity = liveItem.system?.activities?.get?.(activity.id) || activity;

              const baseUsage = {};
              if (origUsageConfig?.event) baseUsage.event = origUsageConfig.event;
              if (origUsageConfig?.create !== undefined) baseUsage.create = foundry.utils.deepClone(origUsageConfig.create);
              if (origUsageConfig?.concentration !== undefined) {
                baseUsage.concentration = foundry.utils.deepClone(origUsageConfig.concentration);
              }

              const baseMsgData = foundry.utils.deepClone(origMessageConfig?.data || {});
              const nextMsgConfig = {
                ...(origMessageConfig || {}),
                data: baseMsgData
              };

              if (chosenMode === "innate") {
                const targetUsesItem = actor.items.get(info.usesTargetItem?.id) || info.usesTargetItem || liveItem;
                const latestMax = info.needsUsesInit ? info.max : Math.max(1, Number(targetUsesItem.system?.uses?.max || info.max));
                const latestSpent = Math.max(0, Number(targetUsesItem.system?.uses?.spent ?? 0));
                if (latestSpent >= latestMax) {
                  globalThis.ui?.notifications?.warn?.(
                    `${actor.name} não possui mais usos de Innate Spellcasting disponíveis para ${spellItem.name}!`
                  );
                  return;
                }
                const usesPatch = { "system.uses.spent": Math.min(latestMax, latestSpent + 1) };
                if (info.needsUsesInit || !targetUsesItem.system?.uses?.max) {
                  usesPatch["system.uses.max"] = String(latestMax);
                  if (!Array.isArray(targetUsesItem.system?.uses?.recovery) || targetUsesItem.system.uses.recovery.length === 0) {
                    usesPatch["system.uses.recovery"] = [{ period: "lr", type: "recoverAll" }];
                  }
                }
                await targetUsesItem.update(usesPatch);

                foundry.utils.setProperty(nextMsgConfig.data, `flags.${MODULE_ID}.castViaInnate`, true);
                foundry.utils.setProperty(nextMsgConfig.data, `flags.${MODULE_ID}.castSlotLevel`, spellLevel);

                await liveActivity.use(
                  {
                    ...baseUsage,
                    _coriaInnateChoiceResolved: true,
                    scaling: false,
                    spell: { slot: null },
                    consume: false
                  },
                  { configure: false },
                  nextMsgConfig
                );
                return;
              }

              // Cast using selected Spell Slot / Pact Magic Slot
              const selEl = root?.querySelector("#coria-innate-slot-select");
              const slotKey = selEl?.value || slots[0]?.key;
              const slotEntry = actor.system?.spells?.[slotKey];
              const curVal = Number(slotEntry?.value ?? 0);
              if (!slotKey || curVal <= 0) {
                globalThis.ui?.notifications?.warn?.(`Espaço de magia selecionado não está mais disponível!`);
                return;
              }
              const slotLevel =
                slotKey === "pact"
                  ? Number(slotEntry?.level ?? spellLevel)
                  : Number(slotKey.replace("spell", "")) || spellLevel;
              const scaling = Math.max(0, slotLevel - spellLevel);

              await actor.update({ [`system.spells.${slotKey}.value`]: Math.max(0, curVal - 1) });

              foundry.utils.setProperty(nextMsgConfig.data, `flags.${MODULE_ID}.castViaInnate`, false);
              foundry.utils.setProperty(nextMsgConfig.data, `flags.${MODULE_ID}.castSlotLevel`, slotLevel);
              foundry.utils.setProperty(nextMsgConfig.data, `flags.${MODULE_ID}.castSlotKey`, slotKey);
              foundry.utils.setProperty(nextMsgConfig.data, "flags.dnd5e.use.spellLevel", slotLevel);

              await liveActivity.use(
                {
                  ...baseUsage,
                  _coriaInnateChoiceResolved: true,
                  scaling,
                  spell: { slot: slotKey },
                  consume: false
                },
                { configure: false },
                nextMsgConfig
              );
            }
          },
          cancel: {
            icon: '<i class="fas fa-times"></i>',
            label: "Cancelar"
          }
        },
        default: "cast",
        render: (html) => {
          const root = html instanceof HTMLElement ? html : html?.[0];
          if (!root) return;
          root.querySelector('button[data-button="cast"], button[data-action="cast"]')?.classList.add("btn-arcane");
          const sel = root.querySelector("#coria-innate-slot-select");
          if (sel) {
            sel.addEventListener("focus", () => {
              const slotRadio = root.querySelector('input[name="coriaInnateCastMode"][value="slot"]');
              if (slotRadio && !slotRadio.disabled) slotRadio.checked = true;
            });
          }
        }
      },
      { classes: ["coria-dialog", "coria-innate-choice-dialog"], width: 450 }
    );
    d.render(true);
  }

  /* -------------------------------------------------------------------------- */
  /*  Feature Classification (Homebrew / Feat / Race / Class)                   */
  /* -------------------------------------------------------------------------- */

  static resolveRaceName(actor, feat) {
    const flags = feat?.flags?.[MODULE_ID] || {};
    const advRaw = feat?.flags?.dnd5e?.advancementOrigin || feat?.flags?.dnd5e?.advancementRoot || "";
    const [originId] = String(advRaw).split(".");
    if (originId) {
      const originItem = actor?.items?.get?.(originId);
      if (originItem?.type === "race" && originItem.name) {
        return originItem.name.trim();
      }
    }

    const req = String(feat?.system?.requirements || "").trim();
    if (req) {
      // Match against actor's race items first for canonical casing
      for (const r of actor?.items || []) {
        if (r.type === "race" && r.name && req.toLowerCase().startsWith(r.name.trim().toLowerCase())) {
          return r.name.trim();
        }
      }
      const cleanReq = req.replace(/\s*\(.*?essence harvest.*?\)\s*/i, "").trim();
      if (cleanReq) return cleanReq;
    }

    if (typeof flags.parentRaceKey === "string" && flags.parentRaceKey.startsWith("race:")) {
      const parts = flags.parentRaceKey.split(":");
      if (parts[1]) {
        const raw = parts[1].trim();
        for (const r of actor?.items || []) {
          if (r.type === "race" && r.name?.trim().toLowerCase() === raw.toLowerCase()) {
            return r.name.trim();
          }
        }
        return raw.replace(/\b\w/g, c => c.toUpperCase());
      }
    }

    const srcCustom = String(feat?.system?.source?.custom || "").trim();
    if (srcCustom) return srcCustom;

    const firstRace = actor?.items?.find(i => i.type === "race");
    return firstRace?.name?.trim() || "Raça";
  }

  static classifyFeatureOrigin(actor, feat) {
    if (!actor || !feat || feat.type !== "feat") return null;

    const charKey = CoriaHeaderColorManager.getCharacterKey(actor);
    const firstName = getCharacterFirstName(actor);
    const flags = feat.flags?.[MODULE_ID] || {};
    const nameLow = String(feat.name || "").trim().toLowerCase().replace(/’/g, "'");
    const typeVal = String(feat.system?.type?.value || "").toLowerCase();
    const reqLow = String(feat.system?.requirements || "").toLowerCase();
    const srcCustom = String(feat.system?.source?.custom || "").trim();
    const srcCustomLow = srcCustom.toLowerCase();
    const featKeyLow = String(flags.featureKey || "").toLowerCase();

    // 1. HOMEBREW FEATURES (highest priority so Altarion Essence Harvest/Echoes & Flinn Intuitive Arcanum are separated cleanly!)
    //    - Flinn: Intuitive Arcanum & any Flinn homebrew -> "Arcanum Features" (tag: "Flinn")
    const isFlinnHomebrew =
      charKey === "flinn" &&
      (Boolean(flags.isIntuitiveArcanumFeature) ||
        Boolean(flags.isFlinnHomebrew) ||
        nameLow === "intuitive arcanum" ||
        srcCustomLow.startsWith("flinn —") ||
        srcCustomLow.startsWith("flinn -"));
    if (isFlinnHomebrew) {
      return {
        category: "homebrew",
        targetSectionTitle: "Arcanum Features",
        tagLabel: "Flinn",
        colorKey: "feat-homebrew",
        pickerLabel: "Features Homebrew (Flinn)",
        icon: "fa-sparkles",
        title: "Feature Homebrew de Flinn (Arcanum) | Clique direito para personalizar a cor de realce",
        defaultColor: getDefaultHomebrewColor(actor)
      };
    }

    //    - Altarion: Essence Harvest & all Arcane Echoes -> "Arcane Simulacrum Features" (tag: "Altarion")
    const isAltarionHomebrew =
      charKey === "altarion" &&
      (Boolean(flags.isArcaneEcho) ||
        ALTARION_HOMEBREW_KEYS.has(String(flags.echoKey || "").toLowerCase()) ||
        nameLow === "essence harvest" ||
        /'s\s+echo\b/i.test(nameLow) ||
        srcCustomLow.includes("essence harvest"));
    if (isAltarionHomebrew) {
      return {
        category: "homebrew",
        targetSectionTitle: "Arcane Simulacrum Features",
        tagLabel: "Altarion",
        colorKey: "feat-homebrew",
        pickerLabel: "Features Homebrew (Altarion)",
        icon: "fa-sparkles",
        title: "Feature Homebrew de Altarion (Arcane Simulacrum) | Clique direito para personalizar a cor de realce",
        defaultColor: getDefaultHomebrewColor(actor)
      };
    }

    //    - Kyrion: Shadow Patron features -> "Shadow Patron Features" (tag: "Kyrion")
    const isKyrionHomebrew =
      charKey === "kyrion" &&
      (Boolean(flags.isKyrionShadowFeature) ||
        flags.originCategory === "shadow-patron" ||
        KYRION_SHADOW_PATRON_FEATS.has(nameLow) ||
        reqLow.includes("shadow patron") ||
        srcCustomLow.includes("shadow patron"));
    if (isKyrionHomebrew) {
      return {
        category: "homebrew",
        targetSectionTitle: "Shadow Patron Features",
        tagLabel: "Kyrion",
        colorKey: "feat-homebrew",
        pickerLabel: "Features Homebrew (Kyrion)",
        icon: "fa-skull",
        title: "Feature Homebrew de Kyrion (Shadow Patron) | Clique direito para personalizar a cor de realce",
        defaultColor: getDefaultHomebrewColor(actor)
      };
    }

    //    - Generic character homebrew flag (future-proofing for Parva or new characters)
    if (flags.isCharacterHomebrew || flags.originCategory === "homebrew") {
      return {
        category: "homebrew",
        targetSectionTitle: feat.flags?.["tidy5e-sheet"]?.section || `${firstName} Features`,
        tagLabel: firstName,
        colorKey: "feat-homebrew",
        pickerLabel: `Features Homebrew (${firstName})`,
        icon: "fa-sparkles",
        title: `Feature Homebrew de ${firstName} | Clique direito para personalizar a cor de realce`,
        defaultColor: getDefaultHomebrewColor(actor)
      };
    }

    // 2. FEAT / TALENTO FEATURES -> "Feat Features" (tag: "Talento")
    //    Note: Explicitly exclude racial traits like Halfling's "Lucky" (`type.value === "race"`)
    const isTalentFeat =
      typeVal === "feat" ||
      (typeVal !== "race" && (flags.originCategory === "feat" || Boolean(flags.isOtherPlayerFeat) || featKeyLow.startsWith("feat:")));
    if (isTalentFeat) {
      return {
        category: "feat",
        targetSectionTitle: "Feat Features",
        tagLabel: "Talento",
        colorKey: "feat-talento",
        pickerLabel: "Talentos (Feat Features)",
        icon: "fa-award",
        title: "Talento (Feat) | Clique direito para personalizar a cor de realce dos Talentos",
        defaultColor: { mode: "solid", color1: "#f59e0b", color2: "#fbbf24" }
      };
    }

    // 3. RACE FEATURES -> Stay under `<Race> Features` (tag: `<Race Name>`)
    const isRaceFeature =
      typeVal === "race" ||
      flags.originCategory === "race" ||
      Boolean(flags.isRacialFeature || flags.isOtherPlayerRacialTrait) ||
      (charKey === "altarion" && ALTARION_IVARIAN_RACE_FEATS.has(nameLow));
    if (isRaceFeature) {
      const raceName =
        charKey === "altarion" && ALTARION_IVARIAN_RACE_FEATS.has(nameLow)
          ? "Ivarian High Elf"
          : this.resolveRaceName(actor, feat);
      const raceSlug = slugifyTag(raceName);
      return {
        category: "race",
        targetSectionTitle: charKey === "altarion" && ALTARION_IVARIAN_RACE_FEATS.has(nameLow) ? "Ivarian High Elf Features" : null,
        raceName,
        tagLabel: raceName,
        colorKey: `feat-race:${raceSlug}`,
        pickerLabel: `Raça — ${raceName}`,
        icon: "fa-dna",
        title: `Feature Racial (${raceName}) | Clique direito para personalizar a cor de realce desta raça`,
        defaultColor: getDefaultRaceColor(raceName)
      };
    }

    // 4. CLASS / SUBCLASS FEATURES -> Highlight with Primary / Secondary class color
    const isClassFeature =
      typeVal === "class" ||
      flags.originCategory === "class" ||
      flags.originCategory === "subclass" ||
      Boolean(flags.isPrimaryClassItem || flags.isSecondaryClassItem || flags.isCompanionItem);
    if (isClassFeature) {
      const tier = this.classifyFeatureClassTier(actor, feat);
      return {
        category: "class",
        targetSectionTitle: null,
        tier
      };
    }

    return null;
  }

  static classifyFeatureClassTier(actor, feat) {
    const flags = feat?.flags?.[MODULE_ID] || {};
    if (flags.isSecondaryClassItem === true || flags.isSecondaryClass === true) return "secondary";
    if (flags.isPrimaryClassItem === true || flags.isPrimaryClass === true || flags.isCompanionItem === true) return "primary";

    // Inspect advancementOrigin item (class or subclass)
    const advRaw = feat?.flags?.dnd5e?.advancementOrigin || feat?.flags?.dnd5e?.advancementRoot || "";
    const [originId] = String(advRaw).split(".");
    if (originId) {
      const originItem = actor?.items?.get?.(originId);
      if (originItem?.type === "class") {
        return SecondaryClassManager.isSecondaryClass(originItem, actor) ? "secondary" : "primary";
      }
      if (originItem?.type === "subclass") {
        const clsIdent = String(originItem.system?.classIdentifier || "").toLowerCase();
        const parentCls = actor?.items?.find(
          i => i.type === "class" && String(i.system?.identifier || i.name || "").toLowerCase() === clsIdent
        );
        if (parentCls) {
          return SecondaryClassManager.isSecondaryClass(parentCls, actor) ? "secondary" : "primary";
        }
      }
    }

    // Fallback: inspect requirements text against actor's classes
    const reqLow = String(feat?.system?.requirements || "").toLowerCase();
    if (reqLow) {
      for (const cls of actor?.items || []) {
        if (cls.type !== "class") continue;
        const cName = String(cls.name || "").toLowerCase();
        const cId = String(cls.system?.identifier || "").toLowerCase();
        if ((cName && reqLow.includes(cName)) || (cId && reqLow.includes(cId))) {
          return SecondaryClassManager.isSecondaryClass(cls, actor) ? "secondary" : "primary";
        }
      }
    }

    return "primary";
  }

  /* -------------------------------------------------------------------------- */
  /*  Tidy5e Quadrone Context Transformation (Spellbook + Features Sections)    */
  /* -------------------------------------------------------------------------- */

  static onPrepareTidySheetContext(actor, app, context) {
    if (!actor || isIgnoredBackupActor(actor)) return;
    if (actor.type !== "character" || !context) return;

    // A. Rework Spellbook sections: ONLY Cantrip + 1st..9th level, NO slot trackers in headers
    if (Array.isArray(context.spellbook)) {
      this.normalizeSpellbookSections(actor, context);
    }

    // B. Rework Features sections: Arcanum Features, Arcane Simulacrum Features, Shadow Patron Features,
    //    Ivarian High Elf Features, Feat Features (replacing Other Features for talents)
    if (Array.isArray(context.features)) {
      this.normalizeFeatureSections(actor, context);
    }
  }

  static normalizeSpellbookSections(actor, context) {
    const existingSections = context.spellbook || [];
    if (existingSections.length === 0) return;

    const sectionByLevel = new Map();
    const spellsByLevel = new Map();
    const seenSpellIds = new Set();
    let templateRowActions = [];
    let templateSectionActions = [];

    for (const sec of existingSections) {
      if (!sec) continue;
      if (templateRowActions.length === 0 && Array.isArray(sec.rowActions) && sec.rowActions.length > 0) {
        templateRowActions = sec.rowActions;
      }
      if (templateSectionActions.length === 0 && Array.isArray(sec.sectionActions) && sec.sectionActions.length > 0) {
        templateSectionActions = sec.sectionActions;
      }

      const keyMatch = /^spell(\d)$/.exec(String(sec.key || sec.slot || ""));
      if (keyMatch) {
        const lvl = Number(keyMatch[1]);
        if (!sectionByLevel.has(lvl)) sectionByLevel.set(lvl, sec);
      }

      for (const sp of sec.items || []) {
        if (!sp) continue;
        const idKey = sp.id || sp.uuid || sp.name;
        if (seenSpellIds.has(idKey)) continue;
        seenSpellIds.add(idKey);
        const lvl = Math.max(0, Math.min(9, Number(sp.system?.level ?? 0)));
        if (!spellsByLevel.has(lvl)) spellsByLevel.set(lvl, []);
        spellsByLevel.get(lvl).push(sp);
      }
    }

    if (seenSpellIds.size === 0) {
      context.spellbook = [];
      return;
    }

    const filterHeaderActions = (actions) =>
      (Array.isArray(actions) ? actions : []).filter(act => {
        const lbl = String(act?.label || "");
        const icon = String(act?.iconClass || "");
        if (lbl === "DND5E.SpellSlotsConfig" || icon.includes("fa-cog")) return false;
        return true;
      });

    const unified = [];
    for (let lvl = 0; lvl <= 9; lvl++) {
      const items = spellsByLevel.get(lvl);
      if (!items || items.length === 0) continue;
      const base = sectionByLevel.get(lvl) || {};
      const cleanedActions = filterHeaderActions(
        Array.isArray(base.sectionActions) && base.sectionActions.length > 0
          ? base.sectionActions
          : templateSectionActions
      );
      unified.push({
        ...base,
        type: base.type || "spellbook",
        key: `spell${lvl}`,
        slot: `spell${lvl}`,
        id: "spell",
        method: "spell",
        label: getSpellLevelLabel(lvl),
        order: lvl,
        usesSlots: false,
        uses: undefined,
        slots: undefined,
        canCreate: Boolean(actor.isOwner),
        canPrepare: lvl > 0,
        show: true,
        items,
        dataset: {
          type: "spell",
          "system.level": lvl,
          "system.method": "spell"
        },
        rowActions: Array.isArray(base.rowActions) && base.rowActions.length > 0 ? base.rowActions : templateRowActions,
        sectionActions: cleanedActions
      });
    }

    context.spellbook = unified;
  }

  static normalizeFeatureSections(actor, context) {
    const sections = context.features || [];
    if (sections.length === 0) return;

    const templateSec = sections.find(s => Array.isArray(s?.rowActions) && s.rowActions.length > 0) || sections[0] || {};
    const templateRowActions = Array.isArray(templateSec.rowActions) ? templateSec.rowActions : [];
    const templateSectionActions = Array.isArray(templateSec.sectionActions) ? templateSec.sectionActions : [];

    // Helper: find an existing section matching a title/key (case-insensitive)
    const findOrCreateCustomSection = (title) => {
      const targetLow = title.trim().toLowerCase();
      let existing = sections.find(
        s =>
          String(s?.key || "").trim().toLowerCase() === targetLow ||
          String(s?.label || "").trim().toLowerCase() === targetLow
      );
      if (existing) {
        existing.label = title;
        return existing;
      }
      const created = {
        type: templateSec.type || "feature",
        key: title,
        label: title,
        items: [],
        canCreate: Boolean(actor.isOwner),
        show: true,
        custom: {
          section: title,
          creationItemTypes: ["feat"]
        },
        dataset: {
          type: "feat",
          "flags.tidy5e-sheet.section": title
        },
        rowActions: templateRowActions,
        sectionActions: templateSectionActions
      };
      sections.push(created);
      return created;
    };

    // Collect items that must move to a specific canonical section
    const moves = [];
    for (const sec of sections) {
      if (!sec || !Array.isArray(sec.items)) continue;
      for (const feat of sec.items) {
        if (!feat || feat.type !== "feat") continue;
        const cls = this.classifyFeatureOrigin(actor, feat);
        if (!cls?.targetSectionTitle) continue;
        // If this is a race feature already inside its linked race origin section, keep it there regardless of locale
        if (cls.category === "race" && String(sec.key || "").startsWith("tidy-feature-section-origin-")) {
          const originId = String(sec.key).slice("tidy-feature-section-origin-".length);
          const originItem = actor.items?.get?.(originId);
          if (originItem?.type === "race") continue;
        }
        const curLabel = String(sec.label || sec.key || "").trim().toLowerCase();
        const wantLabel = cls.targetSectionTitle.trim().toLowerCase();
        if (curLabel !== wantLabel) {
          moves.push({ feat, fromSection: sec, targetTitle: cls.targetSectionTitle });
        }
      }
    }

    for (const mv of moves) {
      mv.fromSection.items = mv.fromSection.items.filter(i => i !== mv.feat && i?.id !== mv.feat.id);
      const dest = findOrCreateCustomSection(mv.targetTitle);
      if (!dest.items.some(i => i === mv.feat || i?.id === mv.feat.id)) {
        dest.items.push(mv.feat);
      }
    }

    // Remove empty sections (except when unlocked for editing)
    const unlocked = Boolean(context.unlocked);
    const filtered = sections.filter(s => unlocked || (Array.isArray(s?.items) && s.items.length > 0));

    // Order cleanly: Class/Subclass sections -> Homebrew -> Race -> Feat Features -> Other Features
    const getSectionBucketRank = (sec) => {
      const key = String(sec?.key || "");
      const lblLow = String(sec?.label || sec?.key || "").trim().toLowerCase();
      if (key === "tidy-feature-section-others" || lblLow === "other features" || lblLow === "dnd5e.featuresother") {
        return 50;
      }
      if (lblLow === "feat features") return 40;
      if (
        lblLow === "arcanum features" ||
        lblLow === "arcane simulacrum features" ||
        lblLow === "shadow patron features"
      ) {
        return 20;
      }
      // Check if section is an origin section tied to a race item
      const originMatch = /^tidy-feature-section-origin-(.+)$/.exec(key);
      if (originMatch) {
        const originItem = actor.items?.get?.(originMatch[1]);
        if (originItem?.type === "race") return 30;
        if (originItem?.type === "class") {
          return SecondaryClassManager.isSecondaryClass(originItem, actor) ? 12 : 10;
        }
        if (originItem?.type === "subclass") return 14;
      }
      if (lblLow.includes("high elf") || lblLow.includes("aasimar") || lblLow.includes("halfling") || lblLow.includes("tiefling") || lblLow.includes("reborn") || lblLow.includes("human")) {
        return 30;
      }
      return 15;
    };

    const indexed = filtered.map((sec, idx) => ({ sec, idx, rank: getSectionBucketRank(sec) }));
    indexed.sort((a, b) => a.rank - b.rank || a.idx - b.idx);
    context.features = indexed.map(x => x.sec);
  }

  /* -------------------------------------------------------------------------- */
  /*  Parva Sorcery Points State & Converter Dialog                             */
  /* -------------------------------------------------------------------------- */

  static getParvaBlockedPactSlots(actor) {
    return getParvaBlockedPactSlots(actor);
  }

  static computeOwnedSpellSlots(actor, opts = {}) {
    return computeOwnedSpellSlots(actor, opts);
  }

  static computeParvaSpToSlotConversion(opts = {}) {
    return computeParvaSpToSlotConversion(opts);
  }

  static computeParvaSlotToSpConversion(opts = {}) {
    return computeParvaSlotToSpConversion(opts);
  }

  static computeAltarionAncestralRecharge(opts = {}) {
    return computeAltarionAncestralRecharge(opts);
  }

  static getAltarionAncestralState(actor) {
    if (!actor || isIgnoredBackupActor(actor)) {
      return { eligible: false, current: 0, max: 0, spent: 0, item: null };
    }
    const item =
      actor.items?.find(
        i => i.type === "feat" && String(i.name || "").trim().toLowerCase() === "ancestral attacks"
      ) || null;
    if (!item) {
      return { eligible: false, current: 0, max: 0, spent: 0, item: null };
    }
    const rawIntMod = actor.system?.abilities?.int?.mod;
    const hasIntMod = rawIntMod !== null && rawIntMod !== undefined && rawIntMod !== "" && Number.isFinite(Number(rawIntMod));
    const max = Math.max(1, hasIntMod ? Math.floor(Number(rawIntMod)) : 3);
    const spent = Math.max(0, Number(item.system?.uses?.spent ?? 0));
    const current = Math.max(0, Math.min(max, max - spent));
    return { eligible: true, current, max, spent, item };
  }

  static getSorceryPointsState(actor) {
    if (!actor || isIgnoredBackupActor(actor)) {
      return { eligible: false, current: 0, max: 0, spent: 0, fontItem: null, sorcererLevel: 0 };
    }
    const sorcCls = actor.items?.find(
      i =>
        i.type === "class" &&
        (String(i.system?.identifier || "").toLowerCase() === "sorcerer" ||
          String(i.name || "").trim().toLowerCase() === "sorcerer")
    );
    const sorcererLevel = Math.max(0, Math.floor(Number(sorcCls?.system?.levels ?? 0) || 0));
    const fontItem =
      actor.items?.find(i => i.type === "feat" && String(i.name || "").trim().toLowerCase() === "font of magic") ||
      null;

    // Secondary Class Isolation: Sorcery Points ceiling derives exclusively from Sorcerer class level.
    const rawMax = Number(fontItem?.system?.uses?.max);
    const computedMax =
      sorcererLevel > 0
        ? sorcererLevel >= 2
          ? sorcererLevel
          : 0
        : Number.isFinite(rawMax) && rawMax > 0
          ? rawMax
          : 0;
    const eligible = Boolean(fontItem || sorcererLevel >= 2);
    const max = Math.max(0, computedMax);
    const spent = Math.max(0, Number(fontItem?.system?.uses?.spent ?? 0));
    const current = Math.max(0, Math.min(max, max - spent));
    return { eligible, current, max, spent, fontItem, sorcererLevel };
  }

  static async setParvaSorceryPoints(actor, nextCurrent) {
    const state = this.getSorceryPointsState(actor);
    if (!state.fontItem || state.max <= 0) return false;
    const clamped = Math.max(0, Math.min(state.max, Math.round(Number(nextCurrent) || 0)));
    const nextSpent = Math.max(0, state.max - clamped);
    const patch = { "system.uses.spent": nextSpent };
    if (!state.fontItem.system?.uses?.max) {
      patch["system.uses.max"] = "@classes.sorcerer.levels";
    }
    if (!Array.isArray(state.fontItem.system?.uses?.recovery) || state.fontItem.system.uses.recovery.length === 0) {
      patch["system.uses.recovery"] = [{ period: "lr", type: "recoverAll" }];
    }
    await state.fontItem.update(patch);
    return true;
  }

  static openParvaSorceryPointsConverterDialog(actor) {
    if (!actor || isIgnoredBackupActor(actor)) return;
    if (!actor.isOwner && !globalThis.game?.user?.isGM) {
      globalThis.ui?.notifications?.warn?.(`Apenas o jogador de ${actor.name} ou o Mestre pode usar o Conversor de Sorcery Points.`);
      return;
    }

    const initialSp = this.getSorceryPointsState(actor);
    if (!initialSp.eligible || !initialSp.fontItem) {
      globalThis.ui?.notifications?.warn?.(`${actor.name} precisa da feature Font of Magic (Feiticeiro Nível 2+) para converter Sorcery Points.`);
      return;
    }

    const initialOwnedSlots = computeOwnedSpellSlots(actor, { minLevel: 1, maxLevel: 9, includePact: true });
    const hasInitialAffordable = [1, 2, 3, 4, 5].some(lvl => initialSp.current >= SORCERY_POINTS_SLOT_COSTS[lvl]);
    const hasInitialUsableSlot = initialOwnedSlots.some(s => s.usable > 0);

    let currentMode = hasInitialAffordable ? "sp-to-slot" : hasInitialUsableSlot ? "slot-to-sp" : "sp-to-slot";
    let selectedCreateLvl = [1, 2, 3, 4, 5].find(lvl => initialSp.current >= SORCERY_POINTS_SLOT_COSTS[lvl]) || 1;
    let selectedSacrificeKey =
      initialOwnedSlots.find(s => s.usable > 0)?.key || initialOwnedSlots[0]?.key || "";
    let isSubmitting = false;

    let actorUpdateHookId = null;
    let itemUpdateHookId = null;

    const cleanupHooks = () => {
      if (actorUpdateHookId !== null) {
        try {
          Hooks.off("updateActor", actorUpdateHookId);
        } catch (_e) {}
        actorUpdateHookId = null;
      }
      if (itemUpdateHookId !== null) {
        try {
          Hooks.off("updateItem", itemUpdateHookId);
        } catch (_e) {}
        itemUpdateHookId = null;
      }
    };

    const content = `
      <div class="coria-conv-box coria-sp-converter-box">
        <div class="coria-conv-header" title="Clique no ícone de paleta no topo da janela ou com o botão direito para personalizar as cores">
          <div class="coria-conv-title-wrap">
            <span class="coria-conv-icon-box" aria-hidden="true">
              <i class="fas fa-fire-flame-curved"></i>
            </span>
            <span class="coria-conv-title">Sorcery Points</span>
          </div>
          <div class="coria-conv-header-right">
            <div class="coria-conv-stat-pill" data-coria-sp-counter>
              <span class="coria-conv-stat-lbl">SP</span>
              <strong class="coria-conv-stat-val">${initialSp.current}/${initialSp.max}</strong>
            </div>
          </div>
        </div>

        <div class="coria-conv-mode-bar" role="tablist" aria-label="Modo de conversão">
          <button type="button" class="coria-conv-mode-btn" data-mode="sp-to-slot" role="tab" aria-selected="${currentMode === "sp-to-slot" ? "true" : "false"}">
            <i class="fas fa-sparkles coria-conv-icon" aria-hidden="true"></i>
            <span>Spell Slots</span>
          </button>
          <button type="button" class="coria-conv-mode-btn" data-mode="slot-to-sp" role="tab" aria-selected="${currentMode === "slot-to-sp" ? "true" : "false"}">
            <i class="fas fa-fire-flame-curved coria-conv-icon" aria-hidden="true"></i>
            <span>Sorcery Points</span>
          </button>
        </div>

        <div class="coria-conv-selection-panel">
          <div class="coria-conv-lead" data-coria-lead></div>
          <div class="coria-conv-toggles" data-coria-toggles></div>
        </div>

        <div class="coria-conv-summary" data-coria-summary></div>
      </div>
    `;

    let dialogRootEl = null;

    const d = createV2Dialog(
      {
        title: `Conversor de Sorcery Points — ${actor.name}`,
        content,
        buttons: {
          confirm: {
            icon: '<i class="fas fa-check"></i>',
            label: "Confirmar Conversão",
            callback: async () => {
              if (isSubmitting || isIgnoredBackupActor(actor)) return;
              const liveState = this.getSorceryPointsState(actor);
              if (!liveState.eligible || !liveState.fontItem) return;

              const confirmBtn = dialogRootEl?.querySelector('button[data-button="confirm"], button[data-action="confirm"]');
              isSubmitting = true;
              if (confirmBtn) confirmBtn.disabled = true;

              try {
                if (currentMode === "sp-to-slot") {
                  const slotKey = `spell${selectedCreateLvl}`;
                  const entry = actor.system?.spells?.[slotKey] || {};
                  const curSlot = Math.max(0, Math.floor(Number(entry.value ?? 0) || 0));
                  const maxSlot = resolveSlotMax(entry);
                  const calc = computeParvaSpToSlotConversion({
                    currentSp: liveState.current,
                    maxSp: liveState.max,
                    slotLevel: selectedCreateLvl,
                    currentSlotValue: curSlot,
                    currentSlotMax: maxSlot
                  });

                  if (!calc.valid) {
                    globalThis.ui?.notifications?.warn?.(
                      calc.reason === "insufficient-sp"
                        ? `${actor.name} precisa de ${calc.cost} Sorcery Points (possui apenas ${calc.currentSp}).`
                        : "Apenas espaços de magia do 1º ao 5º nível podem ser criados/recuperados."
                    );
                    return;
                  }

                  await this.setParvaSorceryPoints(actor, calc.nextSp);
                  await actor.update({ [`system.spells.${slotKey}.value`]: calc.nextSlotValue });

                  const extraTag =
                    calc.nextSlotValue > calc.currentSlotMax && calc.currentSlotMax > 0
                      ? " <em>(slot extra até Descanso Longo)</em>"
                      : "";
                  await ChatMessage.create({
                    speaker: ChatMessage.getSpeaker({ actor }),
                    content: `
                      <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
                        <div class="altarion-ward-header"><i class="fas fa-fire-flame-curved"></i> <span>Font of Magic — Conversão de Sorcery Points</span></div>
                        <div class="altarion-ward-body">
                          <strong>${escapeHtml(actor.name)}</strong> gastou <strong>${calc.cost} Sorcery Points</strong> (${calc.currentSp} &rarr; ${calc.nextSp}/${calc.maxSp}) e criou/recuperou <strong>+1 Spell Slot de ${escapeHtml(getOrdinalLevelPt(calc.slotLevel))}</strong> (${calc.currentSlotValue} &rarr; ${calc.nextSlotValue}/${calc.currentSlotMax})${extraTag}.
                        </div>
                      </div>
                    `
                  });
                  return;
                }

                // Mode: slot-to-sp (1st–9th + Pact Magic with Arcane Plague block & non-blocking overflow clamp)
                const ownedSlots = computeOwnedSpellSlots(actor, { minLevel: 1, maxLevel: 9, includePact: true });
                const chosenSlot = ownedSlots.find(s => s.key === selectedSacrificeKey);
                if (!chosenSlot) {
                  globalThis.ui?.notifications?.warn?.("Selecione um espaço de magia válido para converter.");
                  return;
                }

                const calc = computeParvaSlotToSpConversion({
                  currentSp: liveState.current,
                  maxSp: liveState.max,
                  slotLevel: chosenSlot.level,
                  usableSlots: chosenSlot.usable,
                  isPact: chosenSlot.isPact,
                  blockedSlots: chosenSlot.blocked,
                  slotMax: chosenSlot.max
                });

                if (!calc.valid) {
                  globalThis.ui?.notifications?.warn?.(
                    calc.reason === "pact-blocked"
                      ? "Espaço de Pact Magic bloqueado pela Praga Arcana (O Dízimo Arcano)."
                      : "O nível de Spell Slot selecionado não possui espaços disponíveis."
                  );
                  return;
                }

                await actor.update({ [`system.spells.${chosenSlot.key}.value`]: calc.nextSlotValue });
                await this.setParvaSorceryPoints(actor, calc.nextSp);

                const slotDesc = chosenSlot.isPact
                  ? `Pact Magic (${getOrdinalLevelPt(chosenSlot.level)})`
                  : `Spell Slot de ${getOrdinalLevelPt(chosenSlot.level)}`;
                const overflowNote = calc.hasOverflow
                  ? ` <em>(${calc.lostSp} SP excedente${calc.lostSp > 1 ? "s" : ""} perdido${calc.lostSp > 1 ? "s" : ""} no teto de ${calc.maxSp} SP)</em>`
                  : "";
                await ChatMessage.create({
                  speaker: ChatMessage.getSpeaker({ actor }),
                  content: `
                    <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
                      <div class="altarion-ward-header"><i class="fas fa-fire-flame-curved"></i> <span>Font of Magic — Conversão de Espaço de Magia</span></div>
                      <div class="altarion-ward-body">
                        <strong>${escapeHtml(actor.name)}</strong> gastou <strong>1 ${escapeHtml(slotDesc)}</strong> (${chosenSlot.usable} &rarr; ${calc.nextSlotValue}/${chosenSlot.max}) e recuperou <strong>+${calc.effectiveGain} Sorcery Points</strong> (${calc.currentSp} &rarr; ${calc.nextSp}/${calc.maxSp})${overflowNote}.
                      </div>
                    </div>
                  `
                });
              } finally {
                isSubmitting = false;
              }
            }
          },
          cancel: {
            icon: '<i class="fas fa-times"></i>',
            label: "Cancelar"
          }
        },
        default: "confirm",
        render: (html) => {
          const root = html instanceof HTMLElement ? html : html?.[0];
          if (!root) return;
          dialogRootEl = root;

          const dialogEl = root.closest(".application, .dialog") || root;
          const confirmBtn = root.querySelector('button[data-button="confirm"], button[data-action="confirm"]');
          confirmBtn?.classList.add("btn-arcane", "coria-conv-confirm-btn");

          const themeOpts = {
            themeKey: "parva-sp-converter",
            profileKey: "parva-sp-converter",
            windowLabel: "Conversor de Sorcery Points"
          };
          CoriaWindowThemeManager.bindCustomTheme(actor, dialogEl, themeOpts);

          const openPalette = (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (!actor.isOwner && !globalThis.game?.user?.isGM) return;
            CoriaWindowThemeManager.openSchemaThemePicker({
              actor,
              ...themeOpts,
              targetDialogEl: dialogEl
            });
          };
          root.querySelector(".coria-conv-header")?.addEventListener("contextmenu", openPalette);

          const spCounterValEl = root.querySelector("[data-coria-sp-counter] .coria-conv-stat-val");
          const leadEl = root.querySelector("[data-coria-lead]");
          const togglesEl = root.querySelector("[data-coria-toggles]");
          const summaryEl = root.querySelector("[data-coria-summary]");
          const modeBtns = Array.from(root.querySelectorAll(".coria-conv-mode-btn"));

          const syncView = () => {
            if (!root.isConnected) return;
            const liveSp = this.getSorceryPointsState(actor);
            const spells = actor.system?.spells || {};
            const ownedSlots = computeOwnedSpellSlots(actor, { minLevel: 1, maxLevel: 9, includePact: true });

            if (spCounterValEl) {
              spCounterValEl.textContent = `${liveSp.current}/${liveSp.max}`;
            }

            // Update mode tab states
            for (const btn of modeBtns) {
              const isAct = btn.getAttribute("data-mode") === currentMode;
              btn.classList.toggle("is-active", isAct);
              btn.setAttribute("aria-selected", isAct ? "true" : "false");
            }

            if (currentMode === "sp-to-slot") {
              if (leadEl) leadEl.textContent = "Escolha o nível do Spell Slot para criar:";

              if (togglesEl) {
                togglesEl.className = "coria-conv-toggles is-grid-5";
                togglesEl.innerHTML = [1, 2, 3, 4, 5]
                  .map(lvl => {
                    const entry = spells[`spell${lvl}`] || {};
                    const cur = Math.max(0, Math.floor(Number(entry.value ?? 0) || 0));
                    const max = resolveSlotMax(entry);
                    const cost = SORCERY_POINTS_SLOT_COSTS[lvl];
                    const isAct = lvl === selectedCreateLvl;
                    const isInsuf = liveSp.current < cost;
                    const isOver = cur > max && max > 0;
                    return `
                      <button type="button" class="coria-conv-toggle${isAct ? " is-active" : ""}${isInsuf ? " is-insufficient" : ""}" data-create-lvl="${lvl}" aria-pressed="${isAct ? "true" : "false"}" title="${lvl}º Nível — Custo: ${cost} SP (Atual: ${cur}/${max})">
                        <span class="coria-conv-toggle-lvl">${lvl}º Nv.</span>
                        <strong class="coria-conv-toggle-count${isOver ? " is-over" : ""}">${cur}/${max}</strong>
                        <span class="coria-conv-toggle-sub">${cost} SP</span>
                      </button>
                    `;
                  })
                  .join("");

                for (const tBtn of togglesEl.querySelectorAll("[data-create-lvl]")) {
                  tBtn.addEventListener("click", (ev) => {
                    ev.preventDefault();
                    selectedCreateLvl = Number(tBtn.getAttribute("data-create-lvl") || 1);
                    syncView();
                  });
                }
              }

              const entry = spells[`spell${selectedCreateLvl}`] || {};
              const curSlot = Math.max(0, Math.floor(Number(entry.value ?? 0) || 0));
              const maxSlot = resolveSlotMax(entry);
              const calc = computeParvaSpToSlotConversion({
                currentSp: liveSp.current,
                maxSp: liveSp.max,
                slotLevel: selectedCreateLvl,
                currentSlotValue: curSlot,
                currentSlotMax: maxSlot
              });

              if (summaryEl) {
                const costRow = `<div class="coria-conv-sum-row"><span>Custo em Sorcery Points</span><strong>${calc.cost} SP (${calc.currentSp} &rarr; ${calc.valid ? calc.nextSp : calc.currentSp}/${calc.maxSp})</strong></div>`;
                const slotRow = `<div class="coria-conv-sum-row"><span>Spell Slot (${calc.slotLevel}º Nível)</span><strong>${calc.currentSlotValue}/${calc.currentSlotMax} &rarr; ${calc.valid ? calc.nextSlotValue : calc.currentSlotValue}/${calc.currentSlotMax}</strong></div>`;
                const extraAlert =
                  calc.valid && calc.nextSlotValue > calc.currentSlotMax
                    ? `<div class="coria-conv-alert is-info"><i class="fas fa-sparkles"></i> Cria slot extra temporário acima do máximo até o próximo Descanso Longo.</div>`
                    : "";
                const errAlert = !calc.valid
                  ? `<div class="coria-conv-alert is-error"><i class="fas fa-exclamation-triangle"></i> Sorcery Points insuficientes (${calc.currentSp}/${calc.maxSp}) — necessário ${calc.cost} SP para ${calc.slotLevel}º nível.</div>`
                  : "";
                summaryEl.innerHTML = `${costRow}${slotRow}${extraAlert}${errAlert}`;
              }

              if (confirmBtn) confirmBtn.disabled = isSubmitting || !calc.valid;
              return;
            }

            // Mode: slot-to-sp
            if (leadEl) leadEl.textContent = "Escolha o Spell Slot a gastar:";

            // Keep selectedSacrificeKey valid against live owned slots
            if (!ownedSlots.some(s => s.key === selectedSacrificeKey)) {
              selectedSacrificeKey =
                ownedSlots.find(s => s.usable > 0)?.key || ownedSlots[0]?.key || "";
            }

            if (togglesEl) {
              togglesEl.className = "coria-conv-toggles is-owned-flow";
              if (ownedSlots.length === 0) {
                togglesEl.innerHTML = `<div class="coria-conv-empty">Nenhum Spell Slot possuído.</div>`;
              } else {
                togglesEl.innerHTML = ownedSlots
                  .map(s => {
                    const isAct = s.key === selectedSacrificeKey;
                    const isOver = !s.isPact && s.value > s.max && s.max > 0;
                    const isEmpty = s.usable <= 0;
                    const lvlLabel = s.isPact
                      ? `<i class="fas fa-eye" aria-hidden="true"></i> Pact ${s.level}º`
                      : `${s.level}º Nv.`;
                    const countText = `${s.usable}/${s.max}`;
                    const subText =
                      s.isPact && s.blocked > 0
                        ? `<i class="fas fa-lock" aria-hidden="true"></i> ${s.blocked} bloq.`
                        : `+${s.level} SP`;
                    const titleNote = s.isPact && s.blocked > 0
                      ? `Pact Magic (${s.level}º Nível): ${s.usable}/${s.max} utilizáveis (${s.blocked} bloqueado pela Praga Arcana)`
                      : `${s.label}: ${s.usable}/${s.max} disponíveis (+${s.level} SP)`;
                    return `
                      <button type="button" class="coria-conv-toggle${isAct ? " is-active" : ""}${s.isPact ? " is-pact" : ""}${isEmpty ? " is-empty" : ""}" data-sac-key="${escapeHtml(s.key)}" aria-pressed="${isAct ? "true" : "false"}" title="${escapeHtml(titleNote)}">
                        <span class="coria-conv-toggle-lvl">${lvlLabel}</span>
                        <strong class="coria-conv-toggle-count${isOver ? " is-over" : ""}${isEmpty ? " is-empty" : ""}">${countText}</strong>
                        <span class="coria-conv-toggle-sub">${subText}</span>
                      </button>
                    `;
                  })
                  .join("");

                for (const tBtn of togglesEl.querySelectorAll("[data-sac-key]")) {
                  tBtn.addEventListener("click", (ev) => {
                    ev.preventDefault();
                    selectedSacrificeKey = tBtn.getAttribute("data-sac-key") || "";
                    syncView();
                  });
                }
              }
            }

            const chosen = ownedSlots.find(s => s.key === selectedSacrificeKey) || null;
            if (!chosen) {
              if (summaryEl) {
                summaryEl.innerHTML = `<div class="coria-conv-alert is-error"><i class="fas fa-exclamation-triangle"></i> Nenhum Spell Slot possuído para converter.</div>`;
              }
              if (confirmBtn) confirmBtn.disabled = true;
              return;
            }

            const calc = computeParvaSlotToSpConversion({
              currentSp: liveSp.current,
              maxSp: liveSp.max,
              slotLevel: chosen.level,
              usableSlots: chosen.usable,
              isPact: chosen.isPact,
              blockedSlots: chosen.blocked,
              slotMax: chosen.max
            });

            const slotDesc = chosen.isPact
              ? `Pact Magic (${chosen.level}º Nv.)`
              : `Spell Slot de ${chosen.level}º Nv.`;

            if (summaryEl) {
              if (!calc.valid) {
                const msg =
                  calc.reason === "pact-blocked"
                    ? `<i class="fas fa-lock"></i> Pact Slot bloqueado pela Praga Arcana (<strong>O Dízimo Arcano</strong>) — 0 utilizáveis (${chosen.blocked} bloqueado${chosen.blocked > 1 ? "s" : ""}).`
                    : `<i class="fas fa-exclamation-triangle"></i> Nenhum ${escapeHtml(slotDesc)} disponível (0/${chosen.max}).`;
                summaryEl.innerHTML = `<div class="coria-conv-alert is-error">${msg}</div>`;
              } else {
                const spendRow = `<div class="coria-conv-sum-row"><span>Spell Slot a gastar</span><strong>1x ${escapeHtml(slotDesc)} (${chosen.usable} &rarr; ${calc.nextSlotValue}/${chosen.max})</strong></div>`;
                const gainRow = `<div class="coria-conv-sum-row"><span>Sorcery Points ganhos</span><strong>+${calc.effectiveGain} SP (${calc.currentSp} &rarr; ${calc.nextSp}/${calc.maxSp})</strong></div>`;
                const overflowWarn = calc.hasOverflow
                  ? `<div class="coria-conv-alert is-warn"><i class="fas fa-exclamation-circle"></i> Excedente: <strong>${calc.lostSp} Sorcery Point${calc.lostSp > 1 ? "s" : ""}</strong> ${calc.lostSp > 1 ? "serão perdidos" : "será perdido"} (teto máximo: ${calc.maxSp} SP).</div>`
                  : "";
                summaryEl.innerHTML = `${spendRow}${gainRow}${overflowWarn}`;
              }
            }

            if (confirmBtn) confirmBtn.disabled = isSubmitting || !calc.valid;
          };

          for (const btn of modeBtns) {
            btn.addEventListener("click", (ev) => {
              ev.preventDefault();
              const nextMode = btn.getAttribute("data-mode");
              if (nextMode && nextMode !== currentMode) {
                currentMode = nextMode;
                syncView();
              }
            });
          }

          cleanupHooks();
          actorUpdateHookId = Hooks.on("updateActor", (updatedActor) => {
            if (updatedActor?.id === actor.id) syncView();
          });
          itemUpdateHookId = Hooks.on("updateItem", (updatedItem) => {
            if (updatedItem?.parent?.id === actor.id) syncView();
          });

          syncView();
        },
        close: () => {
          cleanupHooks();
          dialogRootEl = null;
        }
      },
      { classes: ["coria-dialog", "coria-conv-dialog", "coria-sp-converter-dialog"], width: 510 }
    );
    d.render(true);
  }

  /* -------------------------------------------------------------------------- */
  /*  Altarion Ancestral Attacks — Spend Spell Slot to Recover Uses Dialog      */
  /* -------------------------------------------------------------------------- */

  static openAltarionAncestralRechargeDialog(actor) {
    if (!actor || isIgnoredBackupActor(actor)) return;
    if (!actor.isOwner && !globalThis.game?.user?.isGM) {
      globalThis.ui?.notifications?.warn?.(`Apenas o jogador de ${actor.name} ou o Mestre pode recarregar Ancestral Attacks.`);
      return;
    }

    const initialAncestral = this.getAltarionAncestralState(actor);
    if (!initialAncestral.eligible || !initialAncestral.item) {
      globalThis.ui?.notifications?.warn?.(`Feature "Ancestral Attacks" não encontrada em ${actor.name}.`);
      return;
    }

    const initialOwnedSlots = computeOwnedSpellSlots(actor, { minLevel: 1, maxLevel: 9, includePact: true });
    let selectedSlotKey =
      initialOwnedSlots.find(s => s.usable > 0)?.key || initialOwnedSlots[0]?.key || "";
    let isSubmitting = false;

    let actorUpdateHookId = null;
    let itemUpdateHookId = null;

    const cleanupHooks = () => {
      if (actorUpdateHookId !== null) {
        try {
          Hooks.off("updateActor", actorUpdateHookId);
        } catch (_e) {}
        actorUpdateHookId = null;
      }
      if (itemUpdateHookId !== null) {
        try {
          Hooks.off("updateItem", itemUpdateHookId);
        } catch (_e) {}
        itemUpdateHookId = null;
      }
    };

    const content = `
      <div class="coria-conv-box coria-ancestral-recharge-box">
        <div class="coria-conv-header" title="Clique no ícone de paleta no topo da janela ou com o botão direito para personalizar as cores">
          <div class="coria-conv-title-wrap">
            <span class="coria-conv-icon-box is-svg" aria-hidden="true">
              ${ANCESTRAL_ATTACKS_SWORD_SVG}
            </span>
            <span class="coria-conv-title">Recarregar Ancestral Attacks</span>
          </div>
          <div class="coria-conv-header-right">
            <div class="coria-conv-stat-pill" data-coria-ancestral-counter>
              <span class="coria-conv-stat-lbl">Usos</span>
              <strong class="coria-conv-stat-val">${initialAncestral.current}/${initialAncestral.max}</strong>
            </div>
          </div>
        </div>

        <div class="coria-conv-selection-panel">
          <div class="coria-conv-lead">Escolha o Spell Slot a gastar (1 uso por nível):</div>
          <div class="coria-conv-toggles" data-coria-toggles></div>
        </div>

        <div class="coria-conv-summary" data-coria-summary></div>
      </div>
    `;

    let dialogRootEl = null;

    const d = createV2Dialog(
      {
        title: `Recarregar Ancestral Attacks — ${actor.name}`,
        content,
        buttons: {
          confirm: {
            icon: '<i class="fas fa-check"></i>',
            label: "Confirmar Recarga",
            callback: async () => {
              if (isSubmitting || isIgnoredBackupActor(actor)) return;
              const liveAnc = this.getAltarionAncestralState(actor);
              if (!liveAnc.eligible || !liveAnc.item) return;

              const ownedSlots = computeOwnedSpellSlots(actor, { minLevel: 1, maxLevel: 9, includePact: true });
              const chosenSlot = ownedSlots.find(s => s.key === selectedSlotKey);
              if (!chosenSlot) {
                globalThis.ui?.notifications?.warn?.("Selecione um Spell Slot válido para gastar.");
                return;
              }

              const calc = computeAltarionAncestralRecharge({
                currentUses: liveAnc.current,
                maxUses: liveAnc.max,
                slotLevel: chosenSlot.level,
                usableSlots: chosenSlot.usable,
                isPact: chosenSlot.isPact,
                slotMax: chosenSlot.max
              });

              if (!calc.valid) {
                globalThis.ui?.notifications?.warn?.("Nenhum Spell Slot disponível no nível selecionado.");
                return;
              }

              const confirmBtn = dialogRootEl?.querySelector('button[data-button="confirm"], button[data-action="confirm"]');
              isSubmitting = true;
              if (confirmBtn) confirmBtn.disabled = true;

              try {
                const nextSpent = Math.max(0, calc.maxUses - calc.nextUses);

                // Official actor.update path preserves Aitusa spell-slot mirroring hooks
                await actor.update({
                  [`system.spells.${chosenSlot.key}.value`]: calc.nextSlotValue,
                  "system.resources.primary.label": "Ancestral Attacks",
                  "system.resources.primary.value": calc.nextUses,
                  "system.resources.primary.max": calc.maxUses,
                  "system.resources.primary.lr": true
                });
                await liveAnc.item.update({ "system.uses.spent": nextSpent });

                const slotDesc = chosenSlot.isPact
                  ? `Pact Magic (${getOrdinalLevelPt(chosenSlot.level)})`
                  : `Spell Slot de ${getOrdinalLevelPt(chosenSlot.level)}`;
                const overflowNote = calc.hasOverflow
                  ? ` <em>(${calc.lostUses} uso${calc.lostUses > 1 ? "s" : ""} excedente${calc.lostUses > 1 ? "s" : ""} perdido${calc.lostUses > 1 ? "s" : ""} no teto de ${calc.maxUses})</em>`
                  : "";
                await ChatMessage.create({
                  speaker: ChatMessage.getSpeaker({ actor }),
                  content: `
                    <div class="altarion-aitusa-ward-chat-tag altarion-arcane-armor-chat-card">
                      <div class="altarion-ward-header"><span class="coria-chat-ancestral-icon" aria-hidden="true"></span> <span>Ancestral Attacks — Recarga Arcana</span></div>
                      <div class="altarion-ward-body">
                        <strong>${escapeHtml(actor.name)}</strong> gastou <strong>1 ${escapeHtml(slotDesc)}</strong> (${chosenSlot.usable} &rarr; ${calc.nextSlotValue}/${chosenSlot.max}) e recuperou <strong>+${calc.effectiveGain} uso${calc.effectiveGain === 1 ? "" : "s"} de Ancestral Attacks</strong> (${calc.currentUses} &rarr; ${calc.nextUses}/${calc.maxUses})${overflowNote}.
                      </div>
                    </div>
                  `
                });
              } finally {
                isSubmitting = false;
              }
            }
          },
          cancel: {
            icon: '<i class="fas fa-times"></i>',
            label: "Cancelar"
          }
        },
        default: "confirm",
        render: (html) => {
          const root = html instanceof HTMLElement ? html : html?.[0];
          if (!root) return;
          dialogRootEl = root;

          // Guarantee inline sword-with-stars SVG renders even if DialogV2 HTML parsing strips <svg> tags
          const iconBox = root.querySelector(".coria-conv-icon-box.is-svg");
          if (iconBox && !iconBox.querySelector("svg")) {
            iconBox.innerHTML = ANCESTRAL_ATTACKS_SWORD_SVG;
          }

          const dialogEl = root.closest(".application, .dialog") || root;
          const confirmBtn = root.querySelector('button[data-button="confirm"], button[data-action="confirm"]');
          confirmBtn?.classList.add("btn-arcane", "coria-conv-confirm-btn");

          const themeOpts = {
            themeKey: "altarion-ancestral-recharge",
            profileKey: "altarion-ancestral-recharge",
            windowLabel: "Recarregar Ancestral Attacks"
          };
          CoriaWindowThemeManager.bindCustomTheme(actor, dialogEl, themeOpts);

          const openPalette = (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (!actor.isOwner && !globalThis.game?.user?.isGM) return;
            CoriaWindowThemeManager.openSchemaThemePicker({
              actor,
              ...themeOpts,
              targetDialogEl: dialogEl
            });
          };
          root.querySelector(".coria-conv-header")?.addEventListener("contextmenu", openPalette);

          const counterValEl = root.querySelector("[data-coria-ancestral-counter] .coria-conv-stat-val");
          const togglesEl = root.querySelector("[data-coria-toggles]");
          const summaryEl = root.querySelector("[data-coria-summary]");

          const syncView = () => {
            if (!root.isConnected) return;
            const liveAnc = this.getAltarionAncestralState(actor);
            const ownedSlots = computeOwnedSpellSlots(actor, { minLevel: 1, maxLevel: 9, includePact: true });

            if (counterValEl) {
              counterValEl.textContent = `${liveAnc.current}/${liveAnc.max}`;
            }

            if (!ownedSlots.some(s => s.key === selectedSlotKey)) {
              selectedSlotKey =
                ownedSlots.find(s => s.usable > 0)?.key || ownedSlots[0]?.key || "";
            }

            if (togglesEl) {
              togglesEl.className = "coria-conv-toggles is-owned-flow";
              if (ownedSlots.length === 0) {
                togglesEl.innerHTML = `<div class="coria-conv-empty">Nenhum Spell Slot possuído.</div>`;
              } else {
                togglesEl.innerHTML = ownedSlots
                  .map(s => {
                    const isAct = s.key === selectedSlotKey;
                    const isOver = !s.isPact && s.value > s.max && s.max > 0;
                    const isEmpty = s.usable <= 0;
                    const lvlLabel = s.isPact ? `Pact ${s.level}º` : `${s.level}º Nv.`;
                    return `
                      <button type="button" class="coria-conv-toggle${isAct ? " is-active" : ""}${s.isPact ? " is-pact" : ""}${isEmpty ? " is-empty" : ""}" data-slot-key="${escapeHtml(s.key)}" aria-pressed="${isAct ? "true" : "false"}" title="${escapeHtml(s.label)}: ${s.usable}/${s.max} disponíveis (+${s.level} uso${s.level > 1 ? "s" : ""})">
                        <span class="coria-conv-toggle-lvl">${lvlLabel}</span>
                        <strong class="coria-conv-toggle-count${isOver ? " is-over" : ""}${isEmpty ? " is-empty" : ""}">${s.usable}/${s.max}</strong>
                        <span class="coria-conv-toggle-sub">+${s.level} uso${s.level > 1 ? "s" : ""}</span>
                      </button>
                    `;
                  })
                  .join("");

                for (const tBtn of togglesEl.querySelectorAll("[data-slot-key]")) {
                  tBtn.addEventListener("click", (ev) => {
                    ev.preventDefault();
                    selectedSlotKey = tBtn.getAttribute("data-slot-key") || "";
                    syncView();
                  });
                }
              }
            }

            const chosen = ownedSlots.find(s => s.key === selectedSlotKey) || null;
            if (!chosen) {
              if (summaryEl) {
                summaryEl.innerHTML = `<div class="coria-conv-alert is-error"><i class="fas fa-exclamation-triangle"></i> Nenhum Spell Slot possuído para gastar.</div>`;
              }
              if (confirmBtn) confirmBtn.disabled = true;
              return;
            }

            const calc = computeAltarionAncestralRecharge({
              currentUses: liveAnc.current,
              maxUses: liveAnc.max,
              slotLevel: chosen.level,
              usableSlots: chosen.usable,
              isPact: chosen.isPact,
              slotMax: chosen.max
            });

            const slotDesc = chosen.isPact
              ? `Pact Magic (${chosen.level}º Nv.)`
              : `Spell Slot de ${chosen.level}º Nv.`;

            if (summaryEl) {
              if (!calc.valid) {
                summaryEl.innerHTML = `<div class="coria-conv-alert is-error"><i class="fas fa-exclamation-triangle"></i> Nenhum ${escapeHtml(slotDesc)} disponível (0/${chosen.max}).</div>`;
              } else {
                const spendRow = `<div class="coria-conv-sum-row"><span>Spell Slot a gastar</span><strong>1x ${escapeHtml(slotDesc)} (${chosen.usable} &rarr; ${calc.nextSlotValue}/${chosen.max})</strong></div>`;
                const gainRow = `<div class="coria-conv-sum-row"><span>Ancestral Attacks recuperados</span><strong>+${calc.effectiveGain} uso${calc.effectiveGain === 1 ? "" : "s"} (${calc.currentUses} &rarr; ${calc.nextUses}/${calc.maxUses})</strong></div>`;
                const overflowWarn = calc.hasOverflow
                  ? `<div class="coria-conv-alert is-warn"><i class="fas fa-exclamation-circle"></i> Excedente: <strong>${calc.lostUses} uso${calc.lostUses > 1 ? "s" : ""}</strong> ${calc.lostUses > 1 ? "serão perdidos" : "será perdido"} (teto máximo: ${calc.maxUses}).</div>`
                  : "";
                summaryEl.innerHTML = `${spendRow}${gainRow}${overflowWarn}`;
              }
            }

            if (confirmBtn) confirmBtn.disabled = isSubmitting || !calc.valid;
          };

          cleanupHooks();
          actorUpdateHookId = Hooks.on("updateActor", (updatedActor) => {
            if (updatedActor?.id === actor.id) syncView();
          });
          itemUpdateHookId = Hooks.on("updateItem", (updatedItem) => {
            if (updatedItem?.parent?.id === actor.id) syncView();
          });

          syncView();
        },
        close: () => {
          cleanupHooks();
          dialogRootEl = null;
        }
      },
      { classes: ["coria-dialog", "coria-conv-dialog", "coria-ancestral-recharge-dialog"], width: 490 }
    );
    d.render(true);
  }

  /* -------------------------------------------------------------------------- */
  /*  Sheet DOM Decoration: Spell Slots Bar, Scale, Parva SP, Innate & Features */
  /* -------------------------------------------------------------------------- */

  static decorateSheet(actor, rootEl) {
    if (!actor || isIgnoredBackupActor(actor)) return;
    if (!rootEl) return;
    rootEl.classList?.add?.("coria-minimal-headers");
    CoriaHeaderColorManager.applyClassCssVarsToElement(actor, rootEl);
    this.decorateSpellbookTab(actor, rootEl);
    this.decorateFeaturesTab(actor, rootEl);
  }

  static _findTabRoot(rootEl, tabName) {
    return (
      rootEl.querySelector(`[data-tab-contents-for="${tabName}"]`) ||
      rootEl.querySelector(`.tidy-tab.${tabName}`) ||
      rootEl.querySelector(`.tab.${tabName}[data-tab="${tabName}"]`) ||
      (tabName === "spellbook" ? rootEl.querySelector(".spellbook-footer")?.parentElement : null)
    );
  }

  static decorateSpellbookTab(actor, rootEl) {
    if (!actor || isIgnoredBackupActor(actor)) return;
    if (!rootEl) return;
    const spellbookTab = this._findTabRoot(rootEl, "spellbook");
    if (!spellbookTab) return;

    // 1. Ensure toolbar container exists (holds Flinn buttons, Importar Magias, Parva SP Converter & Scale controls)
    let toolbar = spellbookTab.querySelector(".flinn-spellbook-toolbar");
    if (!toolbar) {
      toolbar = document.createElement("div");
      toolbar.className = "flinn-spellbook-toolbar";
      const utilBar =
        spellbookTab.querySelector(".action-bar") ||
        spellbookTab.querySelector(".utility-toolbar") ||
        spellbookTab.querySelector(".spellbook-filters") ||
        spellbookTab.querySelector(".filter-list");
      if (utilBar) {
        utilBar.insertAdjacentElement("afterend", toolbar);
      } else {
        spellbookTab.prepend(toolbar);
      }
    }

    // 2. Inject single-row Spell Slots + Pact Slots indicator bar ABOVE the toolbar ("Importar Magias")
    this.ensureSpellbookSlotsBar(actor, spellbookTab, toolbar);

    // 3. Inject Parva's "Conversor de Sorcery Points" button next to "Importar Magias"
    this.ensureParvaSorceryButton(actor, toolbar);

    // 4. Inject expandable Spellbook Scale controls (Spells + Header) in toolbar & apply CSS scale variables
    this.ensureSpellbookScaleControls(spellbookTab, toolbar, actor);

    // 5. Decorate Innate Spellcasting tags & editable row highlights across ALL spells
    this.decorateInnateSpellRows(actor, spellbookTab);

    CoriaHeaderColorManager.applyAndBind(actor, toolbar);
  }

  static ensureSpellbookSlotsBar(actor, spellbookTab, toolbar) {
    const spells = actor.system?.spells || {};
    const normalSlots = [];
    for (let lvl = 1; lvl <= 9; lvl++) {
      const entry = spells[`spell${lvl}`];
      const max = Number(entry?.override ?? entry?.max ?? 0);
      const val = Number(entry?.value ?? 0);
      if (max > 0 || val > 0) {
        normalSlots.push({ key: `spell${lvl}`, level: lvl, val, max: Math.max(max, 0) });
      }
    }
    const pactEntry = spells.pact || {};
    const pactMax = Number(pactEntry.override ?? pactEntry.max ?? 0);
    const pactVal = Number(pactEntry.value ?? 0);
    const pactLvl = Math.max(1, Number(pactEntry.level ?? 1));
    const hasPact = pactMax > 0 || pactVal > 0;

    let bar = spellbookTab.querySelector(".coria-spellbook-slots-bar");
    if (normalSlots.length === 0 && !hasPact) {
      if (bar) bar.remove();
      return;
    }

    if (!bar) {
      bar = document.createElement("div");
      bar.className = "coria-spellbook-slots-bar";
      toolbar.insertAdjacentElement("beforebegin", bar);
    } else if (bar.nextElementSibling !== toolbar) {
      toolbar.insertAdjacentElement("beforebegin", bar);
    }

    const isOwner = Boolean(actor.isOwner || globalThis.game?.user?.isGM);
    const sig = `${actor.id}|${isOwner ? 1 : 0}|N:${normalSlots.map(s => `${s.level}:${s.val}/${s.max}`).join(",")}|P:${hasPact ? `${pactLvl}:${pactVal}/${pactMax}` : "none"}`;
    if (bar.dataset.coriaSlotsSig === sig) return;
    bar.dataset.coriaSlotsSig = sig;

    const normalHtml = normalSlots.length
      ? `<div class="coria-slots-group coria-slots-group-normal">
          <span class="coria-slots-group-label"><i class="fas fa-sparkles"></i> Spell Slots</span>
          ${normalSlots
            .map(s => {
              const depleted = s.val <= 0 ? " is-depleted" : "";
              const over = s.val > s.max && s.max > 0 ? " is-over" : "";
              return `<span class="coria-slot-pill${depleted}${over}" data-slot-key="${s.key}" title="Espaços de Magia de ${escapeHtml(getOrdinalLevelPt(s.level))}: ${s.val} disponíveis de ${s.max}">
                <span class="coria-slot-lvl">${getShortOrdinalPt(s.level)}</span>
                ${isOwner ? `<button type="button" class="coria-slot-step" data-slot-key="${s.key}" data-delta="-1" title="Gastar 1 espaço de ${escapeHtml(getOrdinalLevelPt(s.level))}">−</button>` : ""}
                <strong class="coria-slot-val">${s.val}/${s.max}</strong>
                ${isOwner ? `<button type="button" class="coria-slot-step" data-slot-key="${s.key}" data-delta="1" title="Recuperar 1 espaço de ${escapeHtml(getOrdinalLevelPt(s.level))}">+</button>` : ""}
              </span>`;
            })
            .join("")}
        </div>`
      : "";

    const dividerHtml = normalSlots.length > 0 && hasPact ? `<span class="coria-slots-divider" aria-hidden="true"></span>` : "";

    const pactHtml = hasPact
      ? `<div class="coria-slots-group coria-slots-group-pact">
          <span class="coria-slots-group-label is-pact"><i class="fas fa-eye"></i> Pact Magic</span>
          <span class="coria-slot-pill is-pact${pactVal <= 0 ? " is-depleted" : ""}" data-slot-key="pact" title="Pact Slots (${escapeHtml(getOrdinalLevelPt(pactLvl))}): ${pactVal} disponíveis de ${pactMax} (recupera em Descanso Curto)">
            <span class="coria-slot-lvl">Nv. ${pactLvl}</span>
            ${isOwner ? `<button type="button" class="coria-slot-step" data-slot-key="pact" data-delta="-1" title="Gastar 1 Pact Slot">−</button>` : ""}
            <strong class="coria-slot-val">${pactVal}/${pactMax}</strong>
            ${isOwner ? `<button type="button" class="coria-slot-step" data-slot-key="pact" data-delta="1" title="Recuperar 1 Pact Slot">+</button>` : ""}
          </span>
        </div>`
      : "";

    bar.innerHTML = `${normalHtml}${dividerHtml}${pactHtml}`;

    if (isOwner) {
      for (const btn of bar.querySelectorAll(".coria-slot-step")) {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const key = btn.getAttribute("data-slot-key");
          const delta = Number(btn.getAttribute("data-delta") || 0);
          if (!key || !delta) return;
          const entry = actor.system?.spells?.[key];
          const cur = Number(entry?.value ?? 0);
          const max = Number(entry?.override ?? entry?.max ?? 0);
          const upperBound = Math.max(max + 5, 20);
          const nextVal = Math.max(0, Math.min(upperBound, cur + delta));
          if (nextVal === cur) return;
          await actor.update({ [`system.spells.${key}.value`]: nextVal });
        });
      }
    }
  }

  static ensureParvaSorceryButton(actor, toolbar) {
    const charKey = CoriaHeaderColorManager.getCharacterKey(actor);
    const existing = toolbar.querySelector(".coria-parva-sp-btn");
    if (charKey !== "parva") {
      if (existing) existing.remove();
      return;
    }

    const sp = this.getSorceryPointsState(actor);
    if (!sp.eligible) {
      if (existing) existing.remove();
      return;
    }

    let btn = existing;
    const labelHtml = `<i class="fas fa-fire-flame-curved"></i> Conversor de Sorcery Points <span class="coria-sp-count-chip">${sp.current}/${sp.max}</span>`;
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.className = "coria-parva-sp-btn";
      btn.setAttribute("data-coria-color-key", "coria-btn-sorcery-converter");
      btn.setAttribute("data-coria-color-label", "Conversor de Sorcery Points");
      btn.title = `Converter Sorcery Points em Spell Slots (1º–5º nível) ou vice-versa (${sp.current}/${sp.max} SP) | Clique direito para personalizar cor`;
      btn.innerHTML = labelHtml;
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.openParvaSorceryPointsConverterDialog(actor);
      });
      const importBtn = toolbar.querySelector(".coria-import-spells-btn");
      if (importBtn) {
        importBtn.insertAdjacentElement("afterend", btn);
      } else {
        toolbar.appendChild(btn);
      }
    } else if (btn.innerHTML !== labelHtml) {
      btn.innerHTML = labelHtml;
      btn.title = `Converter Sorcery Points em Spell Slots (1º–5º nível) ou vice-versa (${sp.current}/${sp.max} SP) | Clique direito para personalizar cor`;
      delete btn.dataset.coriaAppliedColorSig;
    }
  }

  static _getScalePanelKey(actor) {
    return String(actor?.id || "default");
  }

  static _ensureGlobalScaleEscapeHandler() {
    if (this._globalScaleEscapeBound) return;
    if (typeof globalThis.document?.addEventListener !== "function") return;
    this._globalScaleEscapeBound = true;
    globalThis.document.addEventListener("keydown", (ev) => {
      if (ev?.key !== "Escape") return;
      const openPanels = Array.from(globalThis.document.querySelectorAll?.(".coria-sb-scale-panel") || []).filter(
        p => p && !p.hidden
      );
      if (openPanels.length === 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      for (const panel of openPanels) {
        const key = panel.getAttribute("data-scale-panel-key") || "default";
        this._expandedScalePanels.delete(key);
        const tab = panel.closest?.(".coria-sb-scaled") || panel.parentElement;
        this._syncScalePanelVisibility(tab, key);
      }
    });
  }

  static _formatScaleBadgeText(spellsScale, headerButtonsScale, slotsScale = 1.0) {
    const parts = [];
    const spellsPct = Math.round(spellsScale * 100);
    const buttonsPct = Math.round(headerButtonsScale * 100);
    const slotsPct = Math.round(slotsScale * 100);
    if (spellsPct !== 100) parts.push(`M ${spellsPct}%`);
    if (buttonsPct !== 100) parts.push(`B ${buttonsPct}%`);
    if (slotsPct !== 100) parts.push(`S ${slotsPct}%`);
    return parts.join(" · ");
  }

  static _syncScalePanelVisibility(spellbookTab, panelKey) {
    if (!spellbookTab) return;
    const isExpanded = this._expandedScalePanels.has(panelKey);
    const toggleBtn = spellbookTab.querySelector(".coria-sb-scale-toggle-btn");
    const panel = spellbookTab.querySelector(".coria-sb-scale-panel");
    if (toggleBtn) {
      toggleBtn.setAttribute("aria-expanded", isExpanded ? "true" : "false");
      toggleBtn.classList.toggle("is-open", isExpanded);
    }
    if (panel) {
      panel.hidden = !isExpanded;
      panel.classList.toggle("is-open", isExpanded);
    }
  }

  static _syncScaleWidgetsInTab(spellbookTab, spellsScale, headerButtonsScale, slotsScale = 1.0) {
    if (!spellbookTab) return;
    const spellsPct = Math.round(spellsScale * 100);
    const buttonsPct = Math.round(headerButtonsScale * 100);
    const slotsPct = Math.round(slotsScale * 100);
    const anyCustom = spellsPct !== 100 || buttonsPct !== 100 || slotsPct !== 100;

    const toggleBtn = spellbookTab.querySelector(".coria-sb-scale-toggle-btn");
    if (toggleBtn) {
      toggleBtn.classList.toggle("has-custom-scale", anyCustom);
      toggleBtn.title = `Escala das Magias: ${spellsPct}% | Botões do Cabeçalho: ${buttonsPct}% (Base +20%) | Spell Slots / Pact Magic: ${slotsPct}% (Base +20%) — Clique para expandir ou recolher`;
      const badge = toggleBtn.querySelector(".coria-sb-scale-badge");
      if (badge) {
        const badgeText = this._formatScaleBadgeText(spellsScale, headerButtonsScale, slotsScale);
        badge.hidden = !badgeText;
        if (badge.textContent !== badgeText) badge.textContent = badgeText;
      }
    }

    const panel = spellbookTab.querySelector(".coria-sb-scale-panel");
    if (!panel) return;

    const resetAllBtn = panel.querySelector(".coria-sb-scale-reset-all-btn");
    if (resetAllBtn) resetAllBtn.disabled = !anyCustom;

    const syncRow = (target, value, pct) => {
      const row = panel.querySelector(`.coria-sb-scale-row[data-scale-target="${target}"]`);
      if (!row) return;
      const slider = row.querySelector(".coria-sb-scale-slider");
      if (slider && String(slider.value) !== String(pct)) slider.value = String(pct);
      const valBtn = row.querySelector(".coria-sb-scale-val");
      if (valBtn) {
        if (valBtn.textContent !== `${pct}%`) valBtn.textContent = `${pct}%`;
        valBtn.classList.toggle("is-modified", pct !== 100);
      }
      const minusBtn = row.querySelector('.coria-sb-scale-btn[data-delta="-1"]');
      const plusBtn = row.querySelector('.coria-sb-scale-btn[data-delta="1"]');
      if (minusBtn) minusBtn.disabled = value <= SCALE_MIN + 0.001;
      if (plusBtn) plusBtn.disabled = value >= SCALE_MAX - 0.001;
    };

    syncRow("spells", spellsScale, spellsPct);
    syncRow("header-buttons", headerButtonsScale, buttonsPct);
    syncRow("slots", slotsScale, slotsPct);
  }

  static _collectOpenSpellbookTabs(primaryTab) {
    const tabs = new Set();
    if (primaryTab) tabs.add(primaryTab);
    try {
      for (const el of globalThis.document?.querySelectorAll?.(".coria-sb-scaled") || []) {
        if (el) tabs.add(el);
      }
    } catch (_e) {
      // ignore
    }
    return Array.from(tabs);
  }

  static _applySpellsScaleAcrossSheets(primaryTab, nextScale) {
    const saved = this.setSpellbookScale(nextScale);
    const currentHeaderButtons = this.getSpellbookHeaderButtonsScale();
    const currentSlots = this.getSpellbookSlotsScale();
    for (const tab of this._collectOpenSpellbookTabs(primaryTab)) {
      tab.style.setProperty("--coria-sb-scale", String(saved));
      this._syncScaleWidgetsInTab(tab, saved, currentHeaderButtons, currentSlots);
    }
    return saved;
  }

  static _applyHeaderButtonsScaleAcrossSheets(primaryTab, nextScale) {
    const saved = this.setSpellbookHeaderButtonsScale(nextScale);
    const eff = computeEffectiveHeaderScale(saved);
    const currentSpells = this.getSpellbookScale();
    const currentSlots = this.getSpellbookSlotsScale();
    for (const tab of this._collectOpenSpellbookTabs(primaryTab)) {
      tab.style.setProperty("--coria-sb-header-buttons-scale", String(saved));
      tab.style.setProperty("--coria-sb-header-buttons-eff-scale", String(eff));
      this._syncScaleWidgetsInTab(tab, currentSpells, saved, currentSlots);
    }
    return saved;
  }

  static _applySlotsScaleAcrossSheets(primaryTab, nextScale) {
    const saved = this.setSpellbookSlotsScale(nextScale);
    const eff = computeEffectiveHeaderScale(saved);
    const currentSpells = this.getSpellbookScale();
    const currentHeaderButtons = this.getSpellbookHeaderButtonsScale();
    for (const tab of this._collectOpenSpellbookTabs(primaryTab)) {
      tab.style.setProperty("--coria-sb-slots-scale", String(saved));
      tab.style.setProperty("--coria-sb-slots-eff-scale", String(eff));
      this._syncScaleWidgetsInTab(tab, currentSpells, currentHeaderButtons, saved);
    }
    return saved;
  }

  static ensureSpellbookScaleControls(spellbookTab, toolbar, actor = null) {
    if (!spellbookTab || !toolbar) return;
    if (actor && isIgnoredBackupActor(actor)) return;

    this._ensureGlobalScaleEscapeHandler();

    const panelKey = this._getScalePanelKey(actor);
    const currentSpellsScale = this.getSpellbookScale();
    const currentHeaderButtonsScale = this.getSpellbookHeaderButtonsScale();
    const currentHeaderButtonsEffScale = computeEffectiveHeaderScale(currentHeaderButtonsScale);
    const currentSlotsScale = this.getSpellbookSlotsScale();
    const currentSlotsEffScale = computeEffectiveHeaderScale(currentSlotsScale);
    const spellsPct = Math.round(currentSpellsScale * 100);
    const buttonsPct = Math.round(currentHeaderButtonsScale * 100);
    const slotsPct = Math.round(currentSlotsScale * 100);

    spellbookTab.classList.add("coria-sb-scaled");
    if (spellbookTab.style.getPropertyValue("--coria-sb-scale") !== String(currentSpellsScale)) {
      spellbookTab.style.setProperty("--coria-sb-scale", String(currentSpellsScale));
    }
    if (spellbookTab.style.getPropertyValue("--coria-sb-header-buttons-scale") !== String(currentHeaderButtonsScale)) {
      spellbookTab.style.setProperty("--coria-sb-header-buttons-scale", String(currentHeaderButtonsScale));
    }
    if (
      spellbookTab.style.getPropertyValue("--coria-sb-header-buttons-eff-scale") !==
      String(currentHeaderButtonsEffScale)
    ) {
      spellbookTab.style.setProperty("--coria-sb-header-buttons-eff-scale", String(currentHeaderButtonsEffScale));
    }
    if (spellbookTab.style.getPropertyValue("--coria-sb-slots-scale") !== String(currentSlotsScale)) {
      spellbookTab.style.setProperty("--coria-sb-slots-scale", String(currentSlotsScale));
    }
    if (spellbookTab.style.getPropertyValue("--coria-sb-slots-eff-scale") !== String(currentSlotsEffScale)) {
      spellbookTab.style.setProperty("--coria-sb-slots-eff-scale", String(currentSlotsEffScale));
    }

    const getLivePanelKey = () =>
      spellbookTab.querySelector(".coria-sb-scale-panel")?.getAttribute("data-scale-panel-key") ||
      spellbookTab.querySelector(".coria-sb-scale-controls")?.getAttribute("data-scale-panel-key") ||
      panelKey;

    const closePanel = ({ restoreFocus = false } = {}) => {
      const key = getLivePanelKey();
      if (!this._expandedScalePanels.has(key)) return;
      this._expandedScalePanels.delete(key);
      this._syncScalePanelVisibility(spellbookTab, key);
      if (restoreFocus) {
        spellbookTab.querySelector(".coria-sb-scale-toggle-btn")?.focus?.();
      }
    };

    const togglePanel = () => {
      const key = getLivePanelKey();
      if (this._expandedScalePanels.has(key)) {
        this._expandedScalePanels.delete(key);
      } else {
        this._expandedScalePanels.add(key);
      }
      this._syncScalePanelVisibility(spellbookTab, key);
    };

    // 1. Toolbar wrapper (.coria-sb-scale-controls) with clickable "Escala" toggle button
    let ctrl = toolbar.querySelector(".coria-sb-scale-controls");
    if (!ctrl || !ctrl.querySelector(".coria-sb-scale-toggle-btn")) {
      if (!ctrl) {
        ctrl = document.createElement("div");
        ctrl.className = "coria-sb-scale-controls";
      }
      ctrl.setAttribute("data-scale-panel-key", panelKey);
      ctrl.innerHTML = `
        <button type="button"
                class="coria-sb-scale-toggle-btn"
                data-coria-color-key="coria-btn-spellbook-scale"
                data-coria-color-label="Botão Escala"
                aria-expanded="false"
                aria-haspopup="true"
                title="Ajustar escala das magias, dos botões do cabeçalho e dos Spell Slots / Pact Magic">
          <i class="fas fa-sliders-h coria-sb-scale-icon" aria-hidden="true"></i>
          <span class="coria-sb-scale-btn-label">Escala</span>
          <span class="coria-sb-scale-badge" hidden></span>
          <i class="fas fa-chevron-down coria-sb-scale-caret" aria-hidden="true"></i>
        </button>
      `;

      const toggleBtn = ctrl.querySelector(".coria-sb-scale-toggle-btn");
      toggleBtn?.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        togglePanel();
      });
      toggleBtn?.addEventListener("keydown", (ev) => {
        if (ev?.key === "Escape" && this._expandedScalePanels.has(getLivePanelKey())) {
          ev.preventDefault();
          ev.stopPropagation();
          closePanel();
        }
      });

      toolbar.appendChild(ctrl);
    } else {
      ctrl.setAttribute("data-scale-panel-key", panelKey);
      if (ctrl !== toolbar.lastElementChild) {
        toolbar.appendChild(ctrl);
      }
    }

    // 2. Inline collapsible panel (.coria-sb-scale-panel) positioned right below .flinn-spellbook-toolbar
    let panel = spellbookTab.querySelector(".coria-sb-scale-panel");
    if (!panel || !panel.querySelector('.coria-sb-scale-row[data-scale-target="slots"]')) {
      if (panel) panel.remove();
      panel = document.createElement("div");
      panel.className = "coria-sb-scale-panel";
      panel.setAttribute("role", "region");
      panel.setAttribute("aria-label", "Controles de Escala do Spellbook");
      panel.setAttribute("data-scale-panel-key", panelKey);
      panel.hidden = true;
      panel.innerHTML = `
        <div class="coria-sb-scale-panel-header">
          <span class="coria-sb-scale-panel-title">
            <i class="fas fa-sliders-h" aria-hidden="true"></i>
            <span>Ajuste de Escala</span>
          </span>
          <div class="coria-sb-scale-panel-header-actions">
            <button type="button" class="coria-sb-scale-reset-all-btn" title="Restaurar todas as escalas para 100%">
              <i class="fas fa-undo" aria-hidden="true"></i> 100%
            </button>
            <button type="button" class="coria-sb-scale-close-btn" aria-label="Fechar painel de escala" title="Fechar (Esc)">✕</button>
          </div>
        </div>
        <div class="coria-sb-scale-panel-body">
          <div class="coria-sb-scale-row" data-scale-target="spells">
            <div class="coria-sb-scale-row-info">
              <span class="coria-sb-scale-row-label">
                <i class="fas fa-sparkles" aria-hidden="true"></i> Escala das Magias
              </span>
              <span class="coria-sb-scale-row-hint">Lista de magias</span>
            </div>
            <div class="coria-sb-scale-row-controls">
              <button type="button" class="coria-sb-scale-btn" data-scale-target="spells" data-delta="-1" aria-label="Diminuir escala das magias" title="Diminuir escala das magias (−10%)">−</button>
              <input type="range" class="coria-sb-scale-slider" data-scale-target="spells" min="70" max="150" step="10" value="${spellsPct}" aria-label="Escala das Magias" />
              <button type="button" class="coria-sb-scale-val" data-scale-target="spells" title="Clique para restaurar 100%">${spellsPct}%</button>
              <button type="button" class="coria-sb-scale-btn" data-scale-target="spells" data-delta="1" aria-label="Aumentar escala das magias" title="Aumentar escala das magias (+10%)">+</button>
            </div>
          </div>

          <div class="coria-sb-scale-row" data-scale-target="header-buttons">
            <div class="coria-sb-scale-row-info">
              <span class="coria-sb-scale-row-label">
                <i class="fas fa-hat-wizard" aria-hidden="true"></i> Botões do Cabeçalho
              </span>
              <span class="coria-sb-scale-row-hint">Toolbar · Base +20%</span>
            </div>
            <div class="coria-sb-scale-row-controls">
              <button type="button" class="coria-sb-scale-btn" data-scale-target="header-buttons" data-delta="-1" aria-label="Diminuir escala dos botões do cabeçalho" title="Diminuir escala dos botões do cabeçalho (−10%)">−</button>
              <input type="range" class="coria-sb-scale-slider" data-scale-target="header-buttons" min="70" max="150" step="10" value="${buttonsPct}" aria-label="Botões do Cabeçalho" />
              <button type="button" class="coria-sb-scale-val" data-scale-target="header-buttons" title="Clique para restaurar 100% (Base +20%)">${buttonsPct}%</button>
              <button type="button" class="coria-sb-scale-btn" data-scale-target="header-buttons" data-delta="1" aria-label="Aumentar escala dos botões do cabeçalho" title="Aumentar escala dos botões do cabeçalho (+10%)">+</button>
            </div>
          </div>

          <div class="coria-sb-scale-row" data-scale-target="slots">
            <div class="coria-sb-scale-row-info">
              <span class="coria-sb-scale-row-label">
                <i class="fas fa-gem" aria-hidden="true"></i> Spell Slots / Pact Magic
              </span>
              <span class="coria-sb-scale-row-hint">Indicadores · Base +20%</span>
            </div>
            <div class="coria-sb-scale-row-controls">
              <button type="button" class="coria-sb-scale-btn" data-scale-target="slots" data-delta="-1" aria-label="Diminuir escala dos indicadores de Spell Slots e Pact Magic" title="Diminuir escala dos indicadores (−10%)">−</button>
              <input type="range" class="coria-sb-scale-slider" data-scale-target="slots" min="70" max="150" step="10" value="${slotsPct}" aria-label="Spell Slots / Pact Magic" />
              <button type="button" class="coria-sb-scale-val" data-scale-target="slots" title="Clique para restaurar 100% (Base +20%)">${slotsPct}%</button>
              <button type="button" class="coria-sb-scale-btn" data-scale-target="slots" data-delta="1" aria-label="Aumentar escala dos indicadores de Spell Slots e Pact Magic" title="Aumentar escala dos indicadores (+10%)">+</button>
            </div>
          </div>
        </div>
      `;

      const applyByTarget = (target, nextScale) => {
        if (target === "header-buttons") {
          this._applyHeaderButtonsScaleAcrossSheets(spellbookTab, nextScale);
        } else if (target === "slots") {
          this._applySlotsScaleAcrossSheets(spellbookTab, nextScale);
        } else {
          this._applySpellsScaleAcrossSheets(spellbookTab, nextScale);
        }
      };

      const stepByTarget = (target, dir) => {
        const cur =
          target === "header-buttons"
            ? this.getSpellbookHeaderButtonsScale()
            : target === "slots"
              ? this.getSpellbookSlotsScale()
              : this.getSpellbookScale();
        const next = Math.round((cur + dir * SCALE_STEP) * 10) / 10;
        applyByTarget(target, next);
      };

      for (const btn of panel.querySelectorAll(".coria-sb-scale-btn")) {
        btn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const target = btn.getAttribute("data-scale-target") || "spells";
          const dir = Number(btn.getAttribute("data-delta") || 0);
          if (!dir) return;
          stepByTarget(target, dir);
        });
      }

      for (const valBtn of panel.querySelectorAll(".coria-sb-scale-val")) {
        valBtn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const target = valBtn.getAttribute("data-scale-target") || "spells";
          applyByTarget(target, 1.0);
        });
      }

      for (const slider of panel.querySelectorAll(".coria-sb-scale-slider")) {
        const handleSlide = (ev) => {
          ev?.stopPropagation?.();
          const target = slider.getAttribute("data-scale-target") || "spells";
          const next = Number(slider.value) / 100;
          if (!Number.isFinite(next)) return;
          applyByTarget(target, next);
        };
        slider.addEventListener("input", handleSlide);
        slider.addEventListener("change", handleSlide);
      }

      panel.querySelector(".coria-sb-scale-reset-all-btn")?.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this._applySpellsScaleAcrossSheets(spellbookTab, 1.0);
        this._applyHeaderButtonsScaleAcrossSheets(spellbookTab, 1.0);
        this._applySlotsScaleAcrossSheets(spellbookTab, 1.0);
      });

      panel.querySelector(".coria-sb-scale-close-btn")?.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        closePanel({ restoreFocus: true });
      });

      panel.addEventListener("keydown", (ev) => {
        if (ev?.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          closePanel({ restoreFocus: true });
        }
      });

      toolbar.insertAdjacentElement("afterend", panel);
    } else {
      panel.setAttribute("data-scale-panel-key", panelKey);
      if (toolbar.nextElementSibling !== panel) {
        toolbar.insertAdjacentElement("afterend", panel);
      }
    }

    this._syncScaleWidgetsInTab(spellbookTab, currentSpellsScale, currentHeaderButtonsScale, currentSlotsScale);
    this._syncScalePanelVisibility(spellbookTab, panelKey);
  }

  static decorateInnateSpellRows(actor, spellbookTab) {
    const defaultInnateCfg = { mode: "solid", color1: "#14b8a6", color2: "#2dd4bf" };
    const innateCfg = resolveColorConfig(actor, "spell-innate", defaultInnateCfg);
    const pal = buildPaletteVars(innateCfg);

    for (const el of spellbookTab.querySelectorAll("[data-item-id]")) {
      const itemId = el.getAttribute("data-item-id");
      const item = actor.items.get(itemId);
      if (!item || item.type !== "spell") continue;

      const info = this.getInnateSpellInfo(actor, item);
      const innerRow = el.querySelector(".tidy-table-row, .item-table-row");
      const nameCell =
        el.querySelector(".cell-name, .item-name .title, .item-name .name-stacked .title, .item-name, .name") || el;

      if (!info?.isInnate) {
        if (el.hasAttribute("data-coria-spell-innate")) {
          el.removeAttribute("data-coria-spell-innate");
          innerRow?.removeAttribute?.("data-coria-spell-innate");
          nameCell?.querySelector(".coria-spell-innate-pill")?.remove();
        }
        continue;
      }

      const usesText = info.max > 0 ? ` (${info.remaining}/${info.max})` : "";
      const rowSig = `${pal.sig}|${info.remaining}/${info.max}|${info.sourceLabel}`;
      const existingPill = nameCell?.querySelector(".coria-spell-innate-pill");
      if (el.dataset.coriaInnateSig === rowSig && existingPill) continue;
      el.dataset.coriaInnateSig = rowSig;

      const applyVars = (node) => {
        if (!node) return;
        node.setAttribute("data-coria-spell-innate", "true");
        node.style.setProperty("--coria-innate-c1", pal.c1);
        node.style.setProperty("--coria-innate-c2", pal.c2);
        node.style.setProperty("--coria-innate-row-bg", pal.rowBg);
        node.style.setProperty("--coria-innate-text", pal.text1);
        node.style.setProperty("--coria-innate-pill-bg", pal.pillBg);
      };
      applyVars(el);
      applyVars(innerRow);

      if (nameCell) {
        let pill = existingPill;
        if (!pill) {
          pill = document.createElement("span");
          pill.className = "coria-spell-innate-pill";
          pill.setAttribute("data-coria-color-key", "spell-innate");
          pill.setAttribute("data-coria-color-label", "Innate Spellcasting");
          nameCell.appendChild(pill);
        }
        const targetHtml = `<i class="fas fa-sparkles"></i> Innate${escapeHtml(usesText)}`;
        if (pill.innerHTML !== targetHtml) pill.innerHTML = targetHtml;
        pill.title = `Innate Spellcasting (${info.sourceLabel}${usesText}) — Clique direito para personalizar a cor de realce das magias inatas`;
        pill.style.setProperty("--coria-innate-c1", pal.c1);
        pill.style.setProperty("--coria-innate-c2", pal.c2);
        pill.style.setProperty("--coria-innate-text", pal.text1);
        pill.style.setProperty("--coria-innate-pill-bg", pal.pillBg);

        if (pill.dataset.boundCoriaColorMenu !== "true") {
          pill.dataset.boundCoriaColorMenu = "true";
          pill.addEventListener("contextmenu", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (!actor.isOwner && !globalThis.game?.user?.isGM) return;
            CoriaHeaderColorManager.openIndicatorColorPicker(actor, "spell-innate", "Innate Spellcasting", pill);
          });
        }
      }
    }
  }

  static decorateFeaturesTab(actor, rootEl) {
    if (!actor || isIgnoredBackupActor(actor)) return;
    if (!rootEl) return;
    const featuresTab = this._findTabRoot(rootEl, "features");
    if (!featuresTab) return;

    for (const el of featuresTab.querySelectorAll("[data-item-id]")) {
      const itemId = el.getAttribute("data-item-id");
      const feat = actor.items.get(itemId);
      if (!feat || feat.type !== "feat") continue;

      const cls = this.classifyFeatureOrigin(actor, feat);
      const innerRow = el.querySelector(".tidy-table-row, .item-table-row");
      const nameCell =
        el.querySelector(".cell-name, .item-name .title, .item-name .name-stacked .title, .item-name, .name") || el;

      if (!cls) {
        if (el.hasAttribute("data-coria-feat-cat")) {
          el.removeAttribute("data-coria-feat-cat");
          el.removeAttribute("data-coria-feat-tier");
          innerRow?.removeAttribute?.("data-coria-feat-cat");
          innerRow?.removeAttribute?.("data-coria-feat-tier");
          nameCell?.querySelector(".coria-feat-tag-pill")?.remove();
        }
        continue;
      }

      if (cls.category === "class") {
        const sig = `class|${cls.tier}`;
        if (el.dataset.coriaFeatSig === sig) continue;
        el.dataset.coriaFeatSig = sig;
        el.setAttribute("data-coria-feat-cat", "class");
        el.setAttribute("data-coria-feat-tier", cls.tier);
        if (innerRow) {
          innerRow.setAttribute("data-coria-feat-cat", "class");
          innerRow.setAttribute("data-coria-feat-tier", cls.tier);
        }
        nameCell?.querySelector(".coria-feat-tag-pill")?.remove();
        continue;
      }

      // Race, Feat (Talento), or Homebrew feature -> tagged with editable custom highlight color
      const cfg = resolveColorConfig(actor, cls.colorKey, cls.defaultColor);
      const pal = buildPaletteVars(cfg);
      const sig = `${cls.category}|${cls.colorKey}|${cls.tagLabel}|${pal.sig}`;
      const existingPill = nameCell?.querySelector(".coria-feat-tag-pill");
      if (el.dataset.coriaFeatSig === sig && existingPill) continue;
      el.dataset.coriaFeatSig = sig;

      const applyFeatVars = (node) => {
        if (!node) return;
        node.setAttribute("data-coria-feat-cat", cls.category);
        node.removeAttribute("data-coria-feat-tier");
        node.style.setProperty("--coria-feat-c1", pal.c1);
        node.style.setProperty("--coria-feat-c2", pal.c2);
        node.style.setProperty("--coria-feat-row-bg", pal.rowBg);
        node.style.setProperty("--coria-feat-text", pal.text1);
        node.style.setProperty("--coria-feat-pill-bg", pal.pillBg);
      };
      applyFeatVars(el);
      applyFeatVars(innerRow);

      if (nameCell) {
        let pill = existingPill;
        if (!pill) {
          pill = document.createElement("span");
          nameCell.appendChild(pill);
        }
        const targetClass = `coria-feat-tag-pill is-${cls.category}`;
        if (pill.className !== targetClass) pill.className = targetClass;
        pill.setAttribute("data-coria-color-key", cls.colorKey);
        pill.setAttribute("data-coria-color-label", cls.pickerLabel);
        pill.title = cls.title;

        const targetHtml = `<i class="fas ${cls.icon}"></i> ${escapeHtml(cls.tagLabel)}`;
        if (pill.innerHTML !== targetHtml) pill.innerHTML = targetHtml;
        pill.style.setProperty("--coria-feat-c1", pal.c1);
        pill.style.setProperty("--coria-feat-c2", pal.c2);
        pill.style.setProperty("--coria-feat-text", pal.text1);
        pill.style.setProperty("--coria-feat-pill-bg", pal.pillBg);

        if (pill.dataset.boundCoriaColorMenu !== "true") {
          pill.dataset.boundCoriaColorMenu = "true";
          pill.addEventListener("contextmenu", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (!actor.isOwner && !globalThis.game?.user?.isGM) return;
            const latestKey = pill.getAttribute("data-coria-color-key") || cls.colorKey;
            const latestLabel = pill.getAttribute("data-coria-color-label") || cls.pickerLabel;
            CoriaHeaderColorManager.openIndicatorColorPicker(actor, latestKey, latestLabel, pill);
          });
        }
      }
    }
  }
}

globalThis.CoriaSheetEnhancer = CoriaSheetEnhancer;
