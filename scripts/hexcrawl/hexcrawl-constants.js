/**
 * Coria Hexcrawl — Constants, Eldalore Presets, Visual Palettes & Anti-Spoiler Sanitizers
 *
 * Canonical reference: `eldalore/regras-de-hexcrawl-e-sobrevivencia-eldalore.md`.
 * Pure ESM module with zero Foundry runtime side effects on import.
 */

export const MODULE_ID = "altarion-aitusa";
export const SOCKET_CHANNEL = `module.${MODULE_ID}`;
export const HEXCRAWL_SCENE_FLAG = "hexcrawl";

export const HEXCRAWL_FOLDER_NAME = "Hexcrawl";
export const ATLAS_ROLE = "gm-atlas";
export const NOTEBOOK_ROLE = "player-notebook";
export const ATLAS_TITLE_PREFIX = "Atlas Hexcrawl — ";
export const NOTEBOOK_TITLE_PREFIX = "Caderno do Cartógrafo — ";

export const HEX_STATUS = Object.freeze({
  UNEXPLORED: "unexplored",
  EXPLORED: "explored",
  CATALOGED: "cataloged"
});

export const VALID_HEX_STATUSES = Object.freeze(new Set(Object.values(HEX_STATUS)));

export const HEX_STATUS_LABELS_PT = Object.freeze({
  [HEX_STATUS.UNEXPLORED]: "Inexplorado",
  [HEX_STATUS.EXPLORED]: "Explorado (Amarelo)",
  [HEX_STATUS.CATALOGED]: "Catalogado (Verde)"
});

export const RAIO_X_MODES = Object.freeze({
  STATUS: "status",
  BIOME: "biome",
  LEY: "ley"
});

export const VALID_RAIO_X_MODES = Object.freeze(new Set(Object.values(RAIO_X_MODES)));

export const DANGER_LEVELS = Object.freeze([
  Object.freeze({ id: "normal", label: "Normal" }),
  Object.freeze({ id: "dangerous", label: "Perigoso" }),
  Object.freeze({ id: "extreme", label: "Extremo" })
]);

export const DANGER_LABELS_PT = Object.freeze({
  normal: "Normal",
  dangerous: "Perigoso",
  extreme: "Extremo"
});

/**
 * Official Eldalore Biome presets (Ato 2 — Regras de Hexcrawl e Sobrevivência).
 */
export const ELDALORE_BIOMES = Object.freeze([
  Object.freeze({
    id: "bosques-de-verao",
    label: "Bosques de Verão",
    shortLabel: "Verão",
    court: "Corte do Verão",
    pjCost: 2,
    exploreCost: 4,
    scoutMod: -1,
    noScoutTest: false,
    color: 0xeab308,
    cssColor: "#eab308",
    notes: "Calor acentuado em dias extremos (dobra consumo de água)."
  }),
  Object.freeze({
    id: "clareiras-da-primavera",
    label: "Clareiras da Primavera",
    shortLabel: "Primavera",
    court: "Corte da Primavera",
    pjCost: 2,
    exploreCost: 4,
    scoutMod: -2,
    noScoutTest: false,
    color: 0x4ade80,
    cssColor: "#4ade80",
    notes: "Vegetação densa e rápida encobre trilhas; farto para coleta de frutos e ervas."
  }),
  Object.freeze({
    id: "matas-de-outono",
    label: "Matas de Outono",
    shortLabel: "Outono",
    court: "Corte do Outono",
    pjCost: 3,
    exploreCost: 6,
    scoutMod: -2,
    noScoutTest: false,
    color: 0xf97316,
    cssColor: "#f97316",
    notes: "Névoas espessas e folhas secas (-1 em Camuflagem; bom para rastrear caça)."
  }),
  Object.freeze({
    id: "bosques-gelados",
    label: "Bosques Gelados",
    shortLabel: "Inverno",
    court: "Corte do Inverno",
    pjCost: 3,
    exploreCost: 6,
    scoutMod: -3,
    noScoutTest: false,
    color: 0x38bdf8,
    cssColor: "#38bdf8",
    notes: "Frio severo exige fogueira ou proteção mágica/térmica no acampamento sob risco de Exaustão."
  }),
  Object.freeze({
    id: "terras-queimadas",
    label: "Terras Queimadas",
    shortLabel: "Queimadas",
    court: "Rastro de Eldarion",
    pjCost: 3,
    exploreCost: 6,
    scoutMod: -2,
    noScoutTest: false,
    color: 0xef4444,
    cssColor: "#ef4444",
    notes: "Cinzas arcanas e Spell Marks de fogo; -4 em Coleta/Caça; +1 nível de Desordem Ley."
  }),
  Object.freeze({
    id: "charco-feerico",
    label: "Charco Feérico / Mata de Espinhos",
    shortLabel: "Charco",
    court: "Ermos Feéricos",
    pjCost: 4,
    exploreCost: 8,
    scoutMod: -3,
    noScoutTest: false,
    color: 0x14b8a6,
    cssColor: "#14b8a6",
    notes: "Terreno traiçoeiro, brejos bioluminescentes e alto perigo natural."
  }),
  Object.freeze({
    id: "coracao-das-raizes",
    label: "Coração das Raízes",
    shortLabel: "Raízes",
    court: "Árvore Anciã",
    pjCost: 4,
    exploreCost: 8,
    scoutMod: -4,
    noScoutTest: false,
    color: 0xa855f7,
    cssColor: "#a855f7",
    notes: "Domínio da Árvore Anciã; opera sob Desordem Ley Nível 5 (Confusão Extrema)."
  }),
  Object.freeze({
    id: "trilha-feerica",
    label: "Trilha Feérica",
    shortLabel: "Trilha",
    court: "Rotas Seguras",
    pjCost: 1,
    exploreCost: 2,
    scoutMod: 0,
    noScoutTest: true,
    color: 0x86efac,
    cssColor: "#86efac",
    notes: "Retorno rápido e seguro (sem teste de Batedor); ainda sujeito a Acalmar a Linha Ley se a zona estiver instável."
  }),
  Object.freeze({
    id: "personalizado",
    label: "Personalizado",
    shortLabel: "Custom",
    court: "",
    pjCost: 2,
    exploreCost: 4,
    scoutMod: -1,
    noScoutTest: false,
    color: 0x94a3b8,
    cssColor: "#94a3b8",
    notes: "Terreno personalizado editável pelo Mestre."
  })
]);

export const ELDALORE_BIOMES_BY_ID = Object.freeze(
  Object.fromEntries(ELDALORE_BIOMES.map(b => [b.id, b]))
);

/**
 * Official Eldalore Ley Disorder Zones (Levels 0 to 5).
 */
export const ELDALORE_LEY_LEVELS = Object.freeze([
  Object.freeze({
    level: 0,
    name: "Linha Serena",
    dc: null,
    dcLabel: "—",
    scoutMod: 0,
    wildMagicRange: "Nenhum",
    wildMagicPct: "0%",
    color: 0x38bdf8,
    cssColor: "#38bdf8",
    effects: "Magia flui em paz; descanso normal."
  }),
  Object.freeze({
    level: 1,
    name: "Sussurro Feérico",
    dc: 12,
    dcLabel: "CD 12",
    scoutMod: -1,
    wildMagicRange: "1",
    wildMagicPct: "5%",
    color: 0x4ade80,
    cssColor: "#4ade80",
    effects: "Flora agitada; Spell Marks visíveis por 1d4 dias. Descanso normal."
  }),
  Object.freeze({
    level: 2,
    name: "Corrente Turva",
    dc: 14,
    dcLabel: "CD 14",
    scoutMod: -2,
    wildMagicRange: "1–2",
    wildMagicPct: "10%",
    color: 0xfacc15,
    cssColor: "#facc15",
    effects: "Bússolas giram; sombras alongam errado; fauna agressiva/territorial. Descanso normal."
  }),
  Object.freeze({
    level: 3,
    name: "Fissura Arcana",
    dc: 16,
    dcLabel: "CD 16",
    scoutMod: -3,
    wildMagicRange: "1–4",
    wildMagicPct: "20%",
    color: 0xf97316,
    cssColor: "#f97316",
    effects: "Pesadelos Feéricos: TR SAB CD 13 ao dormir; falha = não remove Exaustão e sofre -1 nos testes da Manhã."
  }),
  Object.freeze({
    level: 4,
    name: "Tempestade Ley",
    dc: 18,
    dcLabel: "CD 18",
    scoutMod: -4,
    wildMagicRange: "1–6",
    wildMagicPct: "30%",
    color: 0xef4444,
    cssColor: "#ef4444",
    effects: "Drenagem & Distorção: TR SAB CD 15 ao dormir; falha = perde 1 slot do menor círculo disponível ou ganha +1 Exaustão."
  }),
  Object.freeze({
    level: 5,
    name: "Confusão Extrema",
    dc: 20,
    dcLabel: "CD 20",
    scoutMod: -5,
    wildMagicRange: "1–8 (truques 1–2)",
    wildMagicPct: "40%",
    color: 0xc026d3,
    cssColor: "#c026d3",
    effects: "Labirinto Vivo: impossível completar Descanso Longo sem Vigília Arcana. Árvores e raízes deslocam-se."
  })
]);

export const HEX_VISUAL_PALETTE = Object.freeze({
  explored: Object.freeze({
    fill: 0xf59e0b,
    fillAlpha: 0.24,
    stroke: 0xfbbf24,
    strokeAlpha: 0.9,
    strokeWidth: 2.5
  }),
  cataloged: Object.freeze({
    fill: 0x10b981,
    fillAlpha: 0.24,
    stroke: 0x34d399,
    strokeAlpha: 0.9,
    strokeWidth: 2.5
  }),
  hover: Object.freeze({
    fill: 0xfef08a,
    fillAlpha: 0.14,
    stroke: 0xfef08a,
    strokeAlpha: 0.95,
    strokeWidth: 3.0
  }),
  thoroughBadge: Object.freeze({
    outerRing: 0x1e1b18,
    fill: 0xfef3c7,
    border: 0xd97706,
    star: 0x92400e
  })
});

export const SOCKET_TYPES = Object.freeze({
  SAVE_NOTEBOOK: "coriaHexcrawlSaveNotebook",
  SAVE_NOTEBOOK_ACK: "coriaHexcrawlSaveNotebookAck"
});

export const MAX_NOTEBOOK_TITLE_LENGTH = 140;
export const MAX_NOTEBOOK_NOTES_LENGTH = 12000;
export const SUB_HEX_COUNT = 7;

export function getBiomePreset(biomeId) {
  const key = String(biomeId || "").trim().toLowerCase();
  return ELDALORE_BIOMES_BY_ID[key] || ELDALORE_BIOMES_BY_ID.personalizado;
}

export function getLeyLevelInfo(level) {
  const num = Number(level);
  const clamped = Number.isFinite(num) ? Math.min(5, Math.max(0, Math.round(num))) : 0;
  return ELDALORE_LEY_LEVELS[clamped] || ELDALORE_LEY_LEVELS[0];
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * STRICT ANTI-SPOILER ALLOWLIST:
 * Strips every property except `{ status, thoroughlyExplored }`.
 * No GM-only field (biome, Ley, danger, subHexes, notes, name) can EVER pass through.
 */
export function sanitizePublicHexState(raw) {
  const rawStatus = String(raw?.status || HEX_STATUS.UNEXPLORED).trim().toLowerCase();
  const status = VALID_HEX_STATUSES.has(rawStatus) ? rawStatus : HEX_STATUS.UNEXPLORED;
  const thoroughlyExplored = Boolean(raw?.thoroughlyExplored);
  return { status, thoroughlyExplored };
}

export function isDefaultPublicHexState(state) {
  if (!state) return true;
  return state.status === HEX_STATUS.UNEXPLORED && !state.thoroughlyExplored;
}

export function isPlayerAccessibleStatus(status) {
  return status === HEX_STATUS.EXPLORED || status === HEX_STATUS.CATALOGED;
}

/**
 * Strict sanitizer for `scene.flags["altarion-aitusa"].hexcrawl`.
 * Drops unexplored/default hex entries so players cannot even infer which unexplored
 * coordinates have secret GM preparation in the Atlas.
 */
export function sanitizePublicHexcrawlFlag(raw, normalizeCoordFn = null) {
  const enabled = Boolean(raw?.enabled);
  const cleanHexes = {};
  const srcHexes = raw?.hexes && typeof raw.hexes === "object" ? raw.hexes : {};
  for (const [rawKey, rawVal] of Object.entries(srcHexes)) {
    const coord = normalizeCoordFn
      ? normalizeCoordFn(rawKey)
      : String(rawKey || "").trim().toUpperCase();
    if (!coord || !/^[A-Z]+\d+$/.test(coord)) continue;
    const clean = sanitizePublicHexState(rawVal);
    if (isDefaultPublicHexState(clean)) continue;
    cleanHexes[coord] = clean;
  }
  return { enabled, hexes: cleanHexes };
}

export function normalizeSubHexes(rawSubHexes) {
  const arr = Array.isArray(rawSubHexes) ? rawSubHexes : [];
  const out = [];
  for (let idx = 0; idx < SUB_HEX_COUNT; idx++) {
    const item = arr[idx];
    if (typeof item === "string") {
      out.push({ index: idx + 1, label: item.trim().slice(0, 300), checked: false });
    } else if (item && typeof item === "object") {
      out.push({
        index: idx + 1,
        label: String(item.label ?? item.text ?? "").trim().slice(0, 300),
        checked: Boolean(item.checked ?? item.explored ?? false)
      });
    } else {
      out.push({ index: idx + 1, label: "", checked: false });
    }
  }
  return out;
}

export function sanitizeGmHexData(coord, raw = {}) {
  const cleanCoord = String(coord || raw?.coord || "").trim().toUpperCase();
  const rawBiomeId = String(raw?.biomeId || raw?.biome || "personalizado").trim().toLowerCase();
  const biome = ELDALORE_BIOMES_BY_ID[rawBiomeId] || ELDALORE_BIOMES_BY_ID.personalizado;

  const rawPj = raw?.pjCost;
  const pjCost =
    rawPj !== undefined && rawPj !== null && rawPj !== "" && Number.isFinite(Number(rawPj))
      ? Math.max(0.5, Math.min(20, Number(rawPj)))
      : biome.pjCost;

  const rawScout = raw?.scoutMod;
  const scoutMod =
    rawScout !== undefined && rawScout !== null && rawScout !== "" && Number.isFinite(Number(rawScout))
      ? Math.max(-20, Math.min(20, Math.round(Number(rawScout))))
      : biome.scoutMod;

  const leyInfo = getLeyLevelInfo(raw?.leyLevel ?? 0);

  const rawDanger = String(raw?.danger || "normal").trim().toLowerCase();
  const danger = Object.prototype.hasOwnProperty.call(DANGER_LABELS_PT, rawDanger)
    ? rawDanger
    : "normal";

  const court =
    raw?.court !== undefined && raw?.court !== null
      ? String(raw.court).trim().slice(0, 120)
      : biome.court;

  return {
    coord: cleanCoord,
    name: String(raw?.name || "").trim().slice(0, 160),
    biomeId: biome.id,
    biomeCustomName:
      biome.id === "personalizado"
        ? String(raw?.biomeCustomName || "").trim().slice(0, 120)
        : "",
    pjCost,
    scoutMod,
    leyLevel: leyInfo.level,
    danger,
    court,
    subHexes: normalizeSubHexes(raw?.subHexes),
    notes: String(raw?.notes ?? "").slice(0, 30000),
    updatedAt: String(raw?.updatedAt || new Date().toISOString())
  };
}

export function sanitizePlayerNotebookEntry(coord, raw = {}, { authorName = "", authorUserId = "" } = {}) {
  const cleanCoord = String(coord || raw?.coord || "").trim().toUpperCase();
  return {
    coord: cleanCoord,
    title: String(raw?.title ?? "").trim().slice(0, MAX_NOTEBOOK_TITLE_LENGTH),
    notes: String(raw?.notes ?? "").slice(0, MAX_NOTEBOOK_NOTES_LENGTH),
    updatedAt: String(raw?.updatedAt || new Date().toISOString()),
    updatedBy: String(authorName || raw?.updatedBy || "").trim().slice(0, 100),
    updatedById: String(authorUserId || raw?.updatedById || "").trim().slice(0, 64)
  };
}
