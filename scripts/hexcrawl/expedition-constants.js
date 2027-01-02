/**
 * Coria Hexcrawl Expedition — Canonical Constants, Eldalore Rules Metadata & Strict Anti-Spoiler Sanitizers
 *
 * Canonical reference: `eldalore/regras-de-hexcrawl-e-sobrevivencia-eldalore.md`.
 * Pure ESM module with zero Foundry runtime side effects on import.
 */

import {
  getBiomePreset,
  getLeyLevelInfo,
  HEX_STATUS,
  MODULE_ID,
  SOCKET_CHANNEL
} from "./hexcrawl-constants.js";
import { normalizeHexCoord } from "./hexcrawl-grid.js";

export { MODULE_ID, SOCKET_CHANNEL };

export const EXPEDITION_SCHEMA_VERSION = 1;
export const EXPEDITION_GM_FLAG_KEY = "coriaExpeditionGmState";
export const EXPEDITION_PUBLIC_FLAG_KEY = "coriaExpeditionPublicState";

export const DAILY_PJ_POOL = 9;
export const MORNING_TURNOVER_MIN_PJ = 4;
export const MORNING_TURNOVER_MAX_PJ = 5;
export const NIGHT_TRAVEL_BONUS_PJ = 4;
export const AITUSA_SUPPORT_BONUS = 2;
export const MAX_EXPEDITION_HISTORY = 25;

export const SECRET_ROLL_NOTICE_PT = "Rolagem enviada ao Mestre";

export const SCOUT_BASE_DC = 12;
export const MARCH_ROLE_PENALTY = -3;
export const MARCH_PASSIVE_PERCEPTION_PENALTY = -5;
export const MARCH_FORCED_CON_DC = 12;
export const NIGHT_SCOUT_PENALTY = -4;
export const NIGHT_OR_SEVERE_MAP_PENALTY = -2;
export const NO_CARTOGRAPHER_TOOLS_PENALTY = -2;
export const YELLOW_HEX_MAP_BONUS = 2;
export const BURNED_FOOD_PENALTY = -4;
export const HEAVY_ARMOR_CAMO_PENALTY = -2;
export const FIRE_LIGHT_CAMO_PENALTY = -2;
export const AITUSA_UNSHELTERED_CAMO_PENALTY = -2;
export const AUTUMN_CAMO_PENALTY = -1;
export const NO_DARKVISION_NO_LIGHT_PATROL_PENALTY = -4;
export const VIGIL_SPELL_SLOT_BONUS = 3;

export const SCOUT_DEVIATION_TABLE = Object.freeze({
  1: Object.freeze({ roll: 1, code: "left", label: "Esquerda", description: "Desvio de 1 hex para a esquerda da rota pretendida." }),
  2: Object.freeze({ roll: 2, code: "left", label: "Esquerda", description: "Desvio de 1 hex para a esquerda da rota pretendida." }),
  3: Object.freeze({ roll: 3, code: "right", label: "Direita", description: "Desvio de 1 hex para a direita da rota pretendida." }),
  4: Object.freeze({ roll: 4, code: "right", label: "Direita", description: "Desvio de 1 hex para a direita da rota pretendida." }),
  5: Object.freeze({ roll: 5, code: "circles", label: "Círculos", description: "Grupo andou em círculos (retornou/permaneceu no ponto de partida perdendo tempo e PJ)." }),
  6: Object.freeze({ roll: 6, code: "circles", label: "Círculos", description: "Grupo andou em círculos (retornou/permaneceu no ponto de partida perdendo tempo e PJ)." })
});

export const CAMP_OUTCOMES = Object.freeze({
  SAFE_NIGHT: "safe_night",
  DETECTED_ENCOUNTER: "detected_encounter",
  AMBUSH_SURPRISE: "ambush_surprise"
});

export const CAMP_OUTCOME_META = Object.freeze({
  [CAMP_OUTCOMES.SAFE_NIGHT]: Object.freeze({
    id: CAMP_OUTCOMES.SAFE_NIGHT,
    label: "Noite Segura",
    longRestPreserved: true,
    exhaustionPenalty: 0,
    summary: "Camuflagem bem-sucedida: nenhuma emboscada, Descanso Longo preservado."
  }),
  [CAMP_OUTCOMES.DETECTED_ENCOUNTER]: Object.freeze({
    id: CAMP_OUTCOMES.DETECTED_ENCOUNTER,
    label: "Encontro Detectado (Sem Surpresa)",
    longRestPreserved: true,
    exhaustionPenalty: 0,
    summary: "Camuflagem falhou, mas a Patrulha percebeu a ameaça a tempo! Sem Surpresa — Descanso Longo preservado após repelir o encontro."
  }),
  [CAMP_OUTCOMES.AMBUSH_SURPRISE]: Object.freeze({
    id: CAMP_OUTCOMES.AMBUSH_SURPRISE,
    label: "Emboscada com Surpresa!",
    longRestPreserved: false,
    exhaustionPenalty: 1,
    summary: "Camuflagem e Patrulha falharam: Emboscada com Surpresa! Descanso Longo cancelado e +1 ponto de Exaustão aplicado ao grupo."
  })
});

/**
 * Canonical Eldalore biome DCs for Cartographer (Escrever Mapa), Camouflage, Hunt, Gather & Thorough Explore.
 */
export const BIOME_RULE_DCS = Object.freeze({
  "bosques-de-verao": Object.freeze({
    category: "aberto",
    cartographerDc: 12,
    camouflageDc: 12,
    huntDc: 12,
    gatherDc: 11,
    exploreDc: 12,
    foodMod: 0,
    camoBiomeMod: 0
  }),
  "clareiras-da-primavera": Object.freeze({
    category: "aberto",
    cartographerDc: 12,
    camouflageDc: 12,
    huntDc: 12,
    gatherDc: 11,
    exploreDc: 12,
    foodMod: 0,
    camoBiomeMod: 0
  }),
  "trilha-feerica": Object.freeze({
    category: "aberto",
    cartographerDc: 12,
    camouflageDc: 12,
    huntDc: 12,
    gatherDc: 11,
    exploreDc: 12,
    foodMod: 0,
    camoBiomeMod: 0
  }),
  "matas-de-outono": Object.freeze({
    category: "denso",
    cartographerDc: 14,
    camouflageDc: 14,
    huntDc: 12,
    gatherDc: 13,
    exploreDc: 14,
    foodMod: 0,
    camoBiomeMod: AUTUMN_CAMO_PENALTY
  }),
  "bosques-gelados": Object.freeze({
    category: "denso",
    cartographerDc: 14,
    camouflageDc: 14,
    huntDc: 14,
    gatherDc: 15,
    exploreDc: 14,
    foodMod: 0,
    camoBiomeMod: 0
  }),
  "terras-queimadas": Object.freeze({
    category: "denso",
    cartographerDc: 14,
    camouflageDc: 14,
    huntDc: 16,
    gatherDc: 17,
    exploreDc: 14,
    foodMod: BURNED_FOOD_PENALTY,
    camoBiomeMod: 0
  }),
  "charco-feerico": Object.freeze({
    category: "extremo",
    cartographerDc: 16,
    camouflageDc: 14,
    huntDc: 14,
    gatherDc: 13,
    exploreDc: 16,
    foodMod: 0,
    camoBiomeMod: 0
  }),
  "coracao-das-raizes": Object.freeze({
    category: "extremo",
    cartographerDc: 16,
    camouflageDc: 16,
    huntDc: 16,
    gatherDc: 15,
    exploreDc: 16,
    foodMod: 0,
    camoBiomeMod: 0
  }),
  personalizado: Object.freeze({
    category: "denso",
    cartographerDc: 14,
    camouflageDc: 14,
    huntDc: 14,
    gatherDc: 13,
    exploreDc: 14,
    foodMod: 0,
    camoBiomeMod: 0
  })
});

export function getBiomeRuleDcs(biomeId, { danger = "normal" } = {}) {
  const key = String(biomeId || "personalizado").trim().toLowerCase();
  const base = BIOME_RULE_DCS[key] || BIOME_RULE_DCS.personalizado;
  const camouflageDc = String(danger || "").toLowerCase() === "extreme" ? Math.max(16, base.camouflageDc) : base.camouflageDc;
  return {
    ...base,
    camouflageDc,
    forageMoveDc: base.gatherDc + 2
  };
}

export function getScoutDeviationInfo(d6Roll) {
  const clamped = Math.max(1, Math.min(6, Math.round(Number(d6Roll) || 1)));
  return SCOUT_DEVIATION_TABLE[clamped];
}

export const EXPEDITION_PERIODS = Object.freeze({
  MORNING: "morning",
  AFTERNOON: "afternoon",
  NIGHT: "night",
  DAWN: "dawn"
});

export const VALID_EXPEDITION_PERIODS = Object.freeze(new Set(Object.values(EXPEDITION_PERIODS)));

export const EXPEDITION_PERIOD_META = Object.freeze({
  [EXPEDITION_PERIODS.MORNING]: Object.freeze({
    id: EXPEDITION_PERIODS.MORNING,
    label: "Manhã",
    icon: "fa-solid fa-sun",
    phase: "day",
    hoursLabel: "06h–12h"
  }),
  [EXPEDITION_PERIODS.AFTERNOON]: Object.freeze({
    id: EXPEDITION_PERIODS.AFTERNOON,
    label: "Tarde",
    icon: "fa-solid fa-cloud-sun",
    phase: "day",
    hoursLabel: "12h–18h"
  }),
  [EXPEDITION_PERIODS.NIGHT]: Object.freeze({
    id: EXPEDITION_PERIODS.NIGHT,
    label: "Noite",
    icon: "fa-solid fa-moon",
    phase: "night",
    hoursLabel: "18h–00h"
  }),
  [EXPEDITION_PERIODS.DAWN]: Object.freeze({
    id: EXPEDITION_PERIODS.DAWN,
    label: "Madrugada",
    icon: "fa-solid fa-star",
    phase: "night",
    hoursLabel: "00h–06h"
  })
});

export const EXPEDITION_ACTION_IDS = Object.freeze({
  TRAVEL: "travel",
  MARCH: "march",
  EXPLORE: "explore",
  SHORT_REST: "short_rest",
  REORIENT: "reorient",
  CAMP: "camp",
  NIGHT_TRAVEL: "night_travel"
});

export const EXPEDITION_ACTIONS = Object.freeze([
  Object.freeze({
    id: EXPEDITION_ACTION_IDS.TRAVEL,
    label: "Viajar",
    shortLabel: "Viajar",
    icon: "fa-solid fa-route",
    phase: "day",
    pjHint: "Custo do hex (1–4 PJ)",
    summary: "Avança para hexes adjacentes em ritmo normal, sem penalidade de ritmo."
  }),
  Object.freeze({
    id: EXPEDITION_ACTION_IDS.MARCH,
    label: "Marchar",
    shortLabel: "Marchar",
    icon: "fa-solid fa-person-running",
    phase: "day",
    pjHint: "Metade do hex (mín. 0,5 PJ)",
    summary: "Ritmo acelerado: -3 nas funções diurnas e -5 em Percepção Passiva."
  }),
  Object.freeze({
    id: EXPEDITION_ACTION_IDS.EXPLORE,
    label: "Explorar Minuciosamente",
    shortLabel: "Explorar",
    icon: "fa-solid fa-magnifying-glass-location",
    phase: "day",
    pjHint: "2× custo do hex",
    summary: "Vasculha os 7 sub-hexes de 2 km do hex atual com Investigação (INT/SAB)."
  }),
  Object.freeze({
    id: EXPEDITION_ACTION_IDS.SHORT_REST,
    label: "Descansar (Curto)",
    shortLabel: "Desc. Curto",
    icon: "fa-solid fa-mug-hot",
    phase: "day",
    pjHint: "1 PJ",
    summary: "Pausa de 1 hora (EC 1+ da Praga Arcana não recupera PV por Dados de Vida)."
  }),
  Object.freeze({
    id: EXPEDITION_ACTION_IDS.REORIENT,
    label: "Reorientar",
    shortLabel: "Reorientar",
    icon: "fa-solid fa-compass",
    phase: "day",
    pjHint: "1 PJ",
    summary: "Novo teste secreto de Batedor para confirmar o rumo e corrigir desvios."
  }),
  Object.freeze({
    id: EXPEDITION_ACTION_IDS.CAMP,
    label: "Acampar",
    shortLabel: "Acampar",
    icon: "fa-solid fa-campground",
    phase: "night",
    pjHint: "Encerra o dia (Noite + Madrugada)",
    summary: "Monta acampamento, executa funções noturnas, Descanso Longo e Praga Arcana."
  }),
  Object.freeze({
    id: EXPEDITION_ACTION_IDS.NIGHT_TRAVEL,
    label: "Viagem Noturna",
    shortLabel: "Viagem Noturna",
    icon: "fa-solid fa-moon",
    phase: "day",
    pjHint: "+4 PJ extras (-4 Batedor, +1 Exaustão)",
    summary: "Segue viagem à noite/madrugada: +4 PJ extras, -4 em Batedor e +1 Exaustão."
  })
]);

export const EXPEDITION_ACTIONS_BY_ID = Object.freeze(
  Object.fromEntries(EXPEDITION_ACTIONS.map(a => [a.id, a]))
);

export const VALID_EXPEDITION_ACTION_IDS = Object.freeze(new Set(Object.keys(EXPEDITION_ACTIONS_BY_ID)));

export const ROLE_VISIBILITY = Object.freeze({
  PUBLIC: "public",
  GM: "gm"
});

export const EXPEDITION_ROLE_IDS = Object.freeze({
  CALM_LEY: "calm_ley",
  SCOUT: "scout",
  CARTOGRAPHER: "cartographer",
  FORAGE_MOVE: "forage_move",
  EXPLORE_SEARCH: "explore_search",
  REORIENT_SCOUT: "reorient_scout",
  CAMOUFLAGE: "camouflage",
  PATROL_1: "patrol_1",
  PATROL_2: "patrol_2",
  HUNT: "hunt",
  GATHER: "gather",
  ARCANE_VIGIL: "arcane_vigil"
});

export const EXPEDITION_ROLES = Object.freeze([
  Object.freeze({
    id: EXPEDITION_ROLE_IDS.CALM_LEY,
    label: "Acalmar a Linha Ley",
    shortLabel: "Acalmar Ley",
    icon: "fa-solid fa-wand-magic-sparkles",
    skillKey: "arc",
    skillLabel: "Arcanismo",
    phase: "day",
    order: 1,
    optional: false,
    requiresUnlock: true,
    defaultVisibility: ROLE_VISIBILITY.PUBLIC,
    passifloraAllowed: true,
    aitusaCompatible: true,
    patrolGroup: false,
    supportsSpellSlotBoost: false,
    actions: Object.freeze([
      EXPEDITION_ACTION_IDS.TRAVEL,
      EXPEDITION_ACTION_IDS.MARCH,
      EXPEDITION_ACTION_IDS.NIGHT_TRAVEL,
      EXPEDITION_ACTION_IDS.EXPLORE,
      EXPEDITION_ACTION_IDS.REORIENT
    ]),
    ruleHint: "Anula penalidade Ley do Batedor e reduz Magia Selvagem em 2 níveis."
  }),
  Object.freeze({
    id: EXPEDITION_ROLE_IDS.SCOUT,
    label: "Batedor",
    shortLabel: "Batedor",
    icon: "fa-solid fa-binoculars",
    skillKey: "sur",
    skillLabel: "Sobrevivência (SAB)",
    phase: "day",
    order: 2,
    optional: false,
    requiresUnlock: false,
    defaultVisibility: ROLE_VISIBILITY.GM,
    passifloraAllowed: true,
    aitusaCompatible: true,
    patrolGroup: false,
    supportsSpellSlotBoost: false,
    actions: Object.freeze([
      EXPEDITION_ACTION_IDS.TRAVEL,
      EXPEDITION_ACTION_IDS.MARCH,
      EXPEDITION_ACTION_IDS.NIGHT_TRAVEL
    ]),
    ruleHint: "Mantém o rumo (dispensado em Hex Verde). Falha desvia em segredo."
  }),
  Object.freeze({
    id: EXPEDITION_ROLE_IDS.CARTOGRAPHER,
    label: "Escrever Mapa",
    shortLabel: "Escrever Mapa",
    icon: "fa-solid fa-map",
    skillKey: "cartographer",
    skillLabel: "DES/INT/SAB + Cartógrafo",
    phase: "day",
    order: 3,
    optional: false,
    requiresUnlock: false,
    defaultVisibility: ROLE_VISIBILITY.PUBLIC,
    passifloraAllowed: false,
    aitusaCompatible: true,
    patrolGroup: false,
    supportsSpellSlotBoost: false,
    actions: Object.freeze([
      EXPEDITION_ACTION_IDS.TRAVEL,
      EXPEDITION_ACTION_IDS.MARCH,
      EXPEDITION_ACTION_IDS.NIGHT_TRAVEL
    ]),
    ruleHint: "Sucesso cataloga hexes atravessados (Verde); falha marca Amarelo."
  }),
  Object.freeze({
    id: EXPEDITION_ROLE_IDS.FORAGE_MOVE,
    label: "Forragear em Movimento",
    shortLabel: "Forragear",
    icon: "fa-solid fa-seedling",
    skillKey: "nat_or_sur",
    skillLabel: "Natureza ou Sobrevivência",
    phase: "day",
    order: 4,
    optional: true,
    requiresUnlock: false,
    defaultVisibility: ROLE_VISIBILITY.PUBLIC,
    passifloraAllowed: true,
    aitusaCompatible: true,
    patrolGroup: false,
    supportsSpellSlotBoost: false,
    actions: Object.freeze([
      EXPEDITION_ACTION_IDS.TRAVEL,
      EXPEDITION_ACTION_IDS.MARCH,
      EXPEDITION_ACTION_IDS.NIGHT_TRAVEL
    ]),
    ruleHint: "Opcional. Coleta 1d3 rações vegetais durante o deslocamento."
  }),
  Object.freeze({
    id: EXPEDITION_ROLE_IDS.EXPLORE_SEARCH,
    label: "Explorar Sub-Hexes",
    shortLabel: "Investigação",
    icon: "fa-solid fa-magnifying-glass",
    skillKey: "inv",
    skillLabel: "Investigação (INT/SAB)",
    phase: "day",
    order: 2,
    optional: false,
    requiresUnlock: false,
    defaultVisibility: ROLE_VISIBILITY.PUBLIC,
    passifloraAllowed: true,
    aitusaCompatible: true,
    patrolGroup: false,
    supportsSpellSlotBoost: false,
    actions: Object.freeze([EXPEDITION_ACTION_IDS.EXPLORE]),
    ruleHint: "Vasculha os 7 sub-hexes de 2 km em busca de pontos de interesse ocultos."
  }),
  Object.freeze({
    id: EXPEDITION_ROLE_IDS.REORIENT_SCOUT,
    label: "Reorientar (Batedor)",
    shortLabel: "Reorientar",
    icon: "fa-solid fa-compass",
    skillKey: "sur",
    skillLabel: "Sobrevivência (SAB)",
    phase: "day",
    order: 2,
    optional: false,
    requiresUnlock: false,
    defaultVisibility: ROLE_VISIBILITY.GM,
    passifloraAllowed: true,
    aitusaCompatible: true,
    patrolGroup: false,
    supportsSpellSlotBoost: false,
    actions: Object.freeze([EXPEDITION_ACTION_IDS.REORIENT]),
    ruleHint: "Teste secreto de Batedor (1 PJ) para confirmar ou corrigir o rumo."
  }),
  Object.freeze({
    id: EXPEDITION_ROLE_IDS.CAMOUFLAGE,
    label: "Camuflar Acampamento",
    shortLabel: "Camuflagem",
    icon: "fa-solid fa-eye-slash",
    skillKey: "ste",
    skillLabel: "Furtividade (DES)",
    phase: "night",
    order: 1,
    optional: false,
    requiresUnlock: false,
    defaultVisibility: ROLE_VISIBILITY.GM,
    passifloraAllowed: false,
    aitusaCompatible: true,
    patrolGroup: false,
    supportsSpellSlotBoost: false,
    actions: Object.freeze([EXPEDITION_ACTION_IDS.CAMP]),
    ruleHint: "Sucesso garante noite sem emboscadas; falha transfere risco à Patrulha."
  }),
  Object.freeze({
    id: EXPEDITION_ROLE_IDS.PATROL_1,
    label: "Patrulha — Turno 1 (Noite)",
    shortLabel: "Patrulha 1",
    icon: "fa-solid fa-shield-halved",
    skillKey: "prc",
    skillLabel: "Percepção (SAB)",
    phase: "night",
    order: 2,
    optional: false,
    requiresUnlock: false,
    defaultVisibility: ROLE_VISIBILITY.GM,
    passifloraAllowed: true,
    aitusaCompatible: true,
    patrolGroup: true,
    supportsSpellSlotBoost: false,
    actions: Object.freeze([EXPEDITION_ACTION_IDS.CAMP]),
    ruleHint: "Guarda da Noite. Kyrion (Deathless Nature) pode cobrir os 2 turnos."
  }),
  Object.freeze({
    id: EXPEDITION_ROLE_IDS.PATROL_2,
    label: "Patrulha — Turno 2 (Madrugada)",
    shortLabel: "Patrulha 2",
    icon: "fa-solid fa-shield",
    skillKey: "prc",
    skillLabel: "Percepção (SAB)",
    phase: "night",
    order: 3,
    optional: false,
    requiresUnlock: false,
    defaultVisibility: ROLE_VISIBILITY.GM,
    passifloraAllowed: true,
    aitusaCompatible: true,
    patrolGroup: true,
    supportsSpellSlotBoost: false,
    actions: Object.freeze([EXPEDITION_ACTION_IDS.CAMP]),
    ruleHint: "Guarda da Madrugada. Passiflora pode cobrir apenas 1 turno."
  }),
  Object.freeze({
    id: EXPEDITION_ROLE_IDS.HUNT,
    label: "Procurar Alimentos: Caçar",
    shortLabel: "Caçar",
    icon: "fa-solid fa-bow-arrow",
    skillKey: "sur",
    skillLabel: "Sobrevivência (SAB)",
    phase: "night",
    order: 4,
    optional: true,
    requiresUnlock: false,
    defaultVisibility: ROLE_VISIBILITY.PUBLIC,
    passifloraAllowed: false,
    aitusaCompatible: true,
    patrolGroup: false,
    supportsSpellSlotBoost: false,
    actions: Object.freeze([EXPEDITION_ACTION_IDS.CAMP]),
    ruleHint: "Obtém carne fresca (nutre Aitusa). Risco de predador em falha grave."
  }),
  Object.freeze({
    id: EXPEDITION_ROLE_IDS.GATHER,
    label: "Procurar Alimentos: Coletar",
    shortLabel: "Coletar",
    icon: "fa-solid fa-leaf",
    skillKey: "nat_or_herb",
    skillLabel: "Natureza / Herbalismo",
    phase: "night",
    order: 5,
    optional: true,
    requiresUnlock: false,
    defaultVisibility: ROLE_VISIBILITY.PUBLIC,
    passifloraAllowed: true,
    aitusaCompatible: true,
    patrolGroup: false,
    supportsSpellSlotBoost: false,
    actions: Object.freeze([EXPEDITION_ACTION_IDS.CAMP]),
    ruleHint: "Coleta segura de rações vegetais, água limpa e Ervas Feéricas."
  }),
  Object.freeze({
    id: EXPEDITION_ROLE_IDS.ARCANE_VIGIL,
    label: "Vigília Arcana",
    shortLabel: "Vigília Arcana",
    icon: "fa-solid fa-circle-nodes",
    skillKey: "arc",
    skillLabel: "Arcanismo",
    phase: "night",
    order: 6,
    optional: true,
    requiresUnlock: false,
    defaultVisibility: ROLE_VISIBILITY.PUBLIC,
    passifloraAllowed: true,
    aitusaCompatible: true,
    patrolGroup: false,
    supportsSpellSlotBoost: true,
    actions: Object.freeze([EXPEDITION_ACTION_IDS.CAMP]),
    ruleHint: "Zonas Ley 3+: anula efeitos noturnos da Ley (+3 gastando 1 slot de 1º círculo)."
  })
]);

export const EXPEDITION_ROLES_BY_ID = Object.freeze(
  Object.fromEntries(EXPEDITION_ROLES.map(r => [r.id, r]))
);

export const PASSIFLORA_BLOCKED_ROLE_IDS = Object.freeze(
  new Set(EXPEDITION_ROLES.filter(r => !r.passifloraAllowed).map(r => r.id))
);

export const PATROL_ROLE_IDS = Object.freeze([
  EXPEDITION_ROLE_IDS.PATROL_1,
  EXPEDITION_ROLE_IDS.PATROL_2
]);

export const DEFAULT_ROLE_VISIBILITY = Object.freeze(
  Object.fromEntries(EXPEDITION_ROLES.map(r => [r.id, r.defaultVisibility]))
);

export const WEATHER_PRESETS = Object.freeze([
  Object.freeze({ id: "normal", label: "Normal (0)", shortLabel: "Normal", mod: 0 }),
  Object.freeze({ id: "adverse", label: "Adverso (-2)", shortLabel: "Adverso", mod: -2 }),
  Object.freeze({ id: "severe", label: "Severo (-4)", shortLabel: "Severo", mod: -4 })
]);

export const WEATHER_PRESETS_BY_ID = Object.freeze(
  Object.fromEntries(WEATHER_PRESETS.map(w => [w.id, w]))
);

export const AFFINITY_TIERS = Object.freeze([
  Object.freeze({
    id: "hostile",
    label: "Hostil (Praga Viva)",
    min: -99,
    max: -6,
    scoutMod: -2,
    foodMod: -2,
    camoMod: 0,
    patrolMod: 0,
    extraHexPj: 1,
    cssClass: "is-hostile",
    summary: "-2 Batedor e Caça/Coleta; raízes elevam +1 PJ em 1 hex/dia."
  }),
  Object.freeze({
    id: "suspicious",
    label: "Desconfiada (Intrusos)",
    min: -5,
    max: -1,
    scoutMod: 0,
    foodMod: -1,
    camoMod: 0,
    patrolMod: 0,
    extraHexPj: 0,
    cssClass: "is-suspicious",
    summary: "Frieza sutil; -1 em Caça/Coleta."
  }),
  Object.freeze({
    id: "neutral",
    label: "Neutra (Viajantes Tolerados)",
    min: 0,
    max: 3,
    scoutMod: 0,
    foodMod: 0,
    camoMod: 0,
    patrolMod: 0,
    extraHexPj: 0,
    cssClass: "is-neutral",
    summary: "Sem bônus nem penalidades."
  }),
  Object.freeze({
    id: "welcoming",
    label: "Acolhedora (Convidados)",
    min: 4,
    max: 7,
    scoutMod: 1,
    foodMod: 0,
    camoMod: 1,
    patrolMod: 0,
    extraHexPj: 0,
    cssClass: "is-welcoming",
    summary: "+1 Batedor e Camuflagem; ervas raras mais frequentes."
  }),
  Object.freeze({
    id: "allied",
    label: "Aliada (Guardiões de Eldalore)",
    min: 8,
    max: 99,
    scoutMod: 0,
    foodMod: 0,
    camoMod: 2,
    patrolMod: 2,
    extraHexPj: 0,
    cssClass: "is-allied",
    summary: "+2 Camuflagem e Patrulha; terreno difícil natural não atrasa."
  })
]);

export const EXPEDITION_SOCKET_TYPES = Object.freeze({
  CLAIM_ROLE: "coriaExpeditionClaimRole",
  RELEASE_ROLE: "coriaExpeditionReleaseRole",
  TOGGLE_READY: "coriaExpeditionToggleReady",
  SET_AITUSA_SUPPORT: "coriaExpeditionSetAitusaSupport",
  REQUEST_SYNC: "coriaExpeditionRequestSync",
  SYNC_STATE: "coriaExpeditionSyncState",
  ACTION_ACK: "coriaExpeditionActionAck"
});

export function getWeatherPreset(weatherId) {
  const key = String(weatherId || "normal").trim().toLowerCase();
  return WEATHER_PRESETS_BY_ID[key] || WEATHER_PRESETS_BY_ID.normal;
}

export function getAffinityTier(score) {
  const num = Number.isFinite(Number(score)) ? Math.round(Number(score)) : -2;
  return AFFINITY_TIERS.find(t => num >= t.min && num <= t.max) || AFFINITY_TIERS[1];
}

export function getRolesForAction(actionId, { leyCalmingUnlocked = false } = {}) {
  const action = VALID_EXPEDITION_ACTION_IDS.has(actionId) ? actionId : EXPEDITION_ACTION_IDS.TRAVEL;
  return EXPEDITION_ROLES
    .filter(role => {
      if (!role.actions.includes(action)) return false;
      if (role.requiresUnlock && !leyCalmingUnlocked) return false;
      return true;
    })
    .sort((a, b) => a.order - b.order);
}

export function sanitizeRoleVisibility(raw = {}) {
  const out = {};
  for (const role of EXPEDITION_ROLES) {
    const val = String(raw?.[role.id] ?? role.defaultVisibility).trim().toLowerCase();
    out[role.id] = val === ROLE_VISIBILITY.GM || val === ROLE_VISIBILITY.PUBLIC ? val : role.defaultVisibility;
  }
  return out;
}

export function sanitizeSupplies(raw = {}) {
  const toCount = v => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(999, Math.round(n))) : 0;
  };
  return {
    plantRations: toCount(raw?.plantRations ?? 12),
    meatRations: toCount(raw?.meatRations ?? 6),
    water: toCount(raw?.water ?? 12),
    feyHerbs: toCount(raw?.feyHerbs ?? 0)
  };
}

export function sanitizeCampConditions(raw = {}) {
  const rawOverride = raw?.heavyArmorCountOverride;
  const hasOverride = rawOverride !== null && rawOverride !== undefined && rawOverride !== "" && Number.isFinite(Number(rawOverride));
  return {
    fireOrLightVisible: Boolean(raw?.fireOrLightVisible),
    heavyArmorCountOverride: hasOverride ? Math.max(0, Math.min(20, Math.round(Number(rawOverride)))) : null,
    aitusaUnsheltered: Boolean(raw?.aitusaUnsheltered),
    vigilSpendSlot: Boolean(raw?.vigilSpendSlot),
    patrolDc: Number.isFinite(Number(raw?.patrolDc))
      ? Math.max(5, Math.min(30, Math.round(Number(raw.patrolDc))))
      : 14
  };
}

export function sanitizeTraversedHexCoords(rawList) {
  const arr = Array.isArray(rawList) ? rawList : [];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const coord = normalizeHexCoord(item);
    if (!coord || seen.has(coord)) continue;
    seen.add(coord);
    out.push(coord);
  }
  return out;
}

export function createDefaultExpeditionGmState(sceneId = "") {
  return {
    schemaVersion: EXPEDITION_SCHEMA_VERSION,
    sceneId: String(sceneId || ""),
    updatedAt: new Date().toISOString(),
    day: 1,
    period: EXPEDITION_PERIODS.MORNING,
    pjBaseMax: DAILY_PJ_POOL,
    pjSpent: 0,
    nightTravelBonus: 0,
    marchedPjToday: 0,
    daysWithoutFood: 0,
    morningPenalty: 0,
    hostileExtraPjAppliedDay: 0,
    action: EXPEDITION_ACTION_IDS.TRAVEL,
    roles: {},
    aitusaSupport: null,
    readyByParticipantId: {},
    allyActorIds: [],
    allyConfigInitialized: false,
    supplies: sanitizeSupplies({}),
    gmConfig: {
      currentHexCoord: "",
      revealCurrentHexToPlayers: false,
      traversedHexCoords: [],
      weather: "normal",
      affinity: -2,
      leyCalmingUnlocked: false,
      campConditions: sanitizeCampConditions({}),
      roleVisibility: sanitizeRoleVisibility({})
    },
    lastResult: null,
    history: []
  };
}

export function sanitizeExpeditionGmState(raw = {}, sceneId = "") {
  const defaults = createDefaultExpeditionGmState(sceneId || raw?.sceneId || "");
  const dayNum = Number(raw?.day);
  const day = Number.isFinite(dayNum) ? Math.max(1, Math.min(9999, Math.round(dayNum))) : defaults.day;

  const rawPeriod = String(raw?.period || defaults.period).trim().toLowerCase();
  const period = VALID_EXPEDITION_PERIODS.has(rawPeriod) ? rawPeriod : defaults.period;

  const pjBaseMax = Number.isFinite(Number(raw?.pjBaseMax))
    ? Math.max(1, Math.min(30, Number(raw.pjBaseMax)))
    : DAILY_PJ_POOL;

  const nightTravelBonus = Number.isFinite(Number(raw?.nightTravelBonus))
    ? Math.max(0, Math.min(16, Number(raw.nightTravelBonus)))
    : 0;

  const maxPj = pjBaseMax + nightTravelBonus;
  const pjSpentRaw = Number(raw?.pjSpent);
  const pjSpent = Number.isFinite(pjSpentRaw)
    ? Math.max(0, Math.min(maxPj, Math.round(pjSpentRaw * 2) / 2))
    : 0;

  const marchedPjRaw = Number(raw?.marchedPjToday);
  const marchedPjToday = Number.isFinite(marchedPjRaw)
    ? Math.max(0, Math.min(30, Math.round(marchedPjRaw * 2) / 2))
    : 0;

  const daysWithoutFoodRaw = Number(raw?.daysWithoutFood);
  const daysWithoutFood = Number.isFinite(daysWithoutFoodRaw)
    ? Math.max(0, Math.min(30, Math.round(daysWithoutFoodRaw)))
    : 0;

  const morningPenaltyRaw = Number(raw?.morningPenalty);
  const morningPenalty = Number.isFinite(morningPenaltyRaw)
    ? Math.max(-5, Math.min(0, Math.round(morningPenaltyRaw)))
    : 0;

  const hostileExtraPjRaw = Number(raw?.hostileExtraPjAppliedDay);
  const hostileExtraPjAppliedDay = Number.isFinite(hostileExtraPjRaw)
    ? Math.max(0, Math.min(9999, Math.round(hostileExtraPjRaw)))
    : 0;

  const rawAction = String(raw?.action || defaults.action).trim().toLowerCase();
  const action = VALID_EXPEDITION_ACTION_IDS.has(rawAction) ? rawAction : EXPEDITION_ACTION_IDS.TRAVEL;

  const cleanRoles = {};
  if (raw?.roles && typeof raw.roles === "object") {
    for (const [roleId, actorId] of Object.entries(raw.roles)) {
      if (!EXPEDITION_ROLES_BY_ID[roleId]) continue;
      const cleanActorId = String(actorId || "").trim();
      if (cleanActorId) cleanRoles[roleId] = cleanActorId;
    }
  }

  const rawAitusaRole = String(raw?.aitusaSupport || "").trim();
  const aitusaSupport =
    rawAitusaRole && EXPEDITION_ROLES_BY_ID[rawAitusaRole]?.aitusaCompatible ? rawAitusaRole : null;

  const cleanReady = {};
  if (raw?.readyByParticipantId && typeof raw.readyByParticipantId === "object") {
    for (const [pid, flag] of Object.entries(raw.readyByParticipantId)) {
      const cleanPid = String(pid || "").trim();
      if (cleanPid && flag) cleanReady[cleanPid] = true;
    }
  }

  const allyActorIds = Array.isArray(raw?.allyActorIds)
    ? Array.from(new Set(raw.allyActorIds.map(id => String(id || "").trim()).filter(Boolean)))
    : [];

  const rawGm = raw?.gmConfig && typeof raw.gmConfig === "object" ? raw.gmConfig : {};
  const affinityRaw = Number(rawGm.affinity);
  const affinity = Number.isFinite(affinityRaw) ? Math.max(-20, Math.min(20, Math.round(affinityRaw))) : -2;

  const gmConfig = {
    currentHexCoord: normalizeHexCoord(rawGm.currentHexCoord) || "",
    revealCurrentHexToPlayers: Boolean(rawGm.revealCurrentHexToPlayers),
    traversedHexCoords: sanitizeTraversedHexCoords(rawGm.traversedHexCoords),
    weather: getWeatherPreset(rawGm.weather).id,
    affinity,
    leyCalmingUnlocked: Boolean(rawGm.leyCalmingUnlocked),
    campConditions: sanitizeCampConditions(rawGm.campConditions),
    roleVisibility: sanitizeRoleVisibility(rawGm.roleVisibility)
  };

  const history = Array.isArray(raw?.history)
    ? raw.history.filter(e => e && typeof e === "object" && e.id).slice(-MAX_EXPEDITION_HISTORY)
    : [];

  return {
    schemaVersion: EXPEDITION_SCHEMA_VERSION,
    sceneId: String(sceneId || raw?.sceneId || ""),
    updatedAt: String(raw?.updatedAt || new Date().toISOString()),
    day,
    period,
    pjBaseMax,
    pjSpent,
    nightTravelBonus,
    marchedPjToday,
    daysWithoutFood,
    morningPenalty,
    hostileExtraPjAppliedDay,
    action,
    roles: cleanRoles,
    aitusaSupport,
    readyByParticipantId: cleanReady,
    allyActorIds,
    allyConfigInitialized: Boolean(raw?.allyConfigInitialized),
    supplies: sanitizeSupplies(raw?.supplies),
    gmConfig,
    lastResult: raw?.lastResult && typeof raw.lastResult === "object" ? raw.lastResult : null,
    history
  };
}

/**
 * STRICT ANTI-SPOILER SANITIZER FOR A SINGLE RESOLUTION RESULT (PUBLIC VIEW).
 * For any role with `visibility === "gm"`, strips ALL roll totals, DCs, modifiers, outcomes,
 * secret hex details, and 1d6 deviation results, replacing them with ONLY the neutral notice
 * `"Rolagem enviada ao Mestre"`.
 */
export function sanitizeResolutionResultForPlayers(rawResult) {
  if (!rawResult || typeof rawResult !== "object") return null;

  const rawRoles = Array.isArray(rawResult.roleResults) ? rawResult.roleResults : [];
  const publicRoleResults = rawRoles.map(item => {
    const roleId = String(item?.roleId || "");
    const roleMeta = EXPEDITION_ROLES_BY_ID[roleId];
    const vis = item?.visibility === ROLE_VISIBILITY.GM ? ROLE_VISIBILITY.GM : ROLE_VISIBILITY.PUBLIC;

    if (vis === ROLE_VISIBILITY.GM) {
      return {
        roleId,
        label: String(item?.label || roleMeta?.label || roleId),
        actorId: String(item?.actorId || ""),
        actorName: String(item?.actorName || ""),
        visibility: ROLE_VISIBILITY.GM,
        secretNotice: SECRET_ROLL_NOTICE_PT
      };
    }

    return {
      roleId,
      label: String(item?.label || roleMeta?.label || roleId),
      actorId: String(item?.actorId || ""),
      actorName: String(item?.actorName || ""),
      visibility: ROLE_VISIBILITY.PUBLIC,
      aitusaAssisted: Boolean(item?.aitusaAssisted),
      summary: String(item?.publicSummary ?? item?.summary ?? "").slice(0, 500),
      outcome: item?.outcome ? String(item.outcome) : null,
      d20:
        item?.d20 !== null && item?.d20 !== undefined && item?.d20 !== "" && Number.isFinite(Number(item.d20))
          ? Number(item.d20)
          : null,
      totalMod:
        item?.totalMod !== null && item?.totalMod !== undefined && item?.totalMod !== "" && Number.isFinite(Number(item.totalMod))
          ? Number(item.totalMod)
          : null,
      rollTotal:
        item?.rollTotal !== null && item?.rollTotal !== undefined && item?.rollTotal !== "" && Number.isFinite(Number(item.rollTotal))
          ? Number(item.rollTotal)
          : null,
      dc:
        item?.dc !== null && item?.dc !== undefined && item?.dc !== "" && Number.isFinite(Number(item.dc))
          ? Number(item.dc)
          : null,
      margin:
        item?.margin !== null && item?.margin !== undefined && item?.margin !== "" && Number.isFinite(Number(item.margin))
          ? Number(item.margin)
          : null
    };
  });

  // Strict allowlist for public extras (never copies gmExtras, secret coords, Ley levels, affinity, or deviationD6!)
  let publicExtras = null;
  if (rawResult.publicExtras && typeof rawResult.publicExtras === "object") {
    const pe = rawResult.publicExtras;
    publicExtras = {
      alerts: Array.isArray(pe.alerts) ? pe.alerts.slice(0, 12).map(a => String(a || "").slice(0, 300)) : [],
      supplyLine: pe.supplyLine ? String(pe.supplyLine).slice(0, 300) : "",
      plagueRows: Array.isArray(pe.plagueRows)
        ? pe.plagueRows.slice(0, 12).map(row => ({
            actorId: String(row?.actorId || ""),
            actorName: String(row?.actorName || ""),
            role: String(row?.role || ""),
            exempt: Boolean(row?.exempt),
            success: row?.success === null || row?.success === undefined ? null : Boolean(row.success),
            rollTotal: Number.isFinite(Number(row?.rollTotal)) ? Number(row.rollTotal) : null,
            dc: Number.isFinite(Number(row?.dc)) ? Number(row.dc) : null,
            prevEc: Number.isFinite(Number(row?.prevEc)) ? Number(row.prevEc) : 0,
            nextEc: Number.isFinite(Number(row?.nextEc)) ? Number(row.nextEc) : 0,
            note: String(row?.note || "").slice(0, 260)
          }))
        : [],
      longRestLabel: pe.longRestLabel ? String(pe.longRestLabel).slice(0, 220) : ""
    };
  }

  return {
    id: String(rawResult.id || ""),
    timestamp: String(rawResult.timestamp || ""),
    day: Number(rawResult.day || 1),
    period: String(rawResult.period || EXPEDITION_PERIODS.MORNING),
    action: String(rawResult.action || EXPEDITION_ACTION_IDS.TRAVEL),
    actionLabel: String(rawResult.actionLabel || EXPEDITION_ACTIONS_BY_ID[rawResult.action]?.label || ""),
    pjDelta: Number.isFinite(Number(rawResult.pjDelta)) ? Number(rawResult.pjDelta) : 0,
    publicSummary: String(rawResult.publicSummary || "").slice(0, 800),
    roleResults: publicRoleResults,
    ...(publicExtras ? { publicExtras } : {})
  };
}

/**
 * STRICT ANTI-SPOILER SANITIZER FOR HISTORY LIST (PUBLIC VIEW).
 * Strips `beforeSnapshot`, `afterSnapshot`, `gmSummary`, secret hex coords, Ley levels,
 * affinity, weather, camp conditions, and all `"gm"` role details.
 */
export function sanitizeHistoryEntryForPlayers(entry) {
  if (!entry || typeof entry !== "object") return null;
  return {
    id: String(entry.id || ""),
    timestamp: String(entry.timestamp || ""),
    day: Number(entry.day || 1),
    period: String(entry.period || EXPEDITION_PERIODS.MORNING),
    action: String(entry.action || EXPEDITION_ACTION_IDS.TRAVEL),
    actionLabel: String(entry.actionLabel || EXPEDITION_ACTIONS_BY_ID[entry.action]?.label || ""),
    publicSummary: String(entry.publicSummary || "").slice(0, 500),
    result: sanitizeResolutionResultForPlayers(entry.result || entry)
  };
}

/**
 * STRICT ANTI-SPOILER ALLOWLIST FOR NON-GM CLIENTS & SOCKET BROADCASTS!
 *
 * By construction, NEVER includes:
 *  - `gmConfig` (`weather`, `affinity`, `campConditions`, `traversedHexCoords`)
 *  - `currentHexCoord` unless `revealCurrentHexToPlayers === true`
 *  - Hex biome, Ley disorder level, danger, or secret Atlas notes
 *  - Rolls, DCs, modifiers, or 1d6 deviation of any `"gm"` visibility role
 *  - Transactional `beforeSnapshot` / `undoStack` data
 */
export function sanitizePublicExpeditionSnapshot(rawStateOrSnapshot, sceneId = "") {
  const hasGmConfig = Boolean(rawStateOrSnapshot && typeof rawStateOrSnapshot === "object" && rawStateOrSnapshot.gmConfig);
  const state = sanitizeExpeditionGmState(rawStateOrSnapshot, sceneId);

  const leyCalmingUnlocked = hasGmConfig
    ? Boolean(state.gmConfig.leyCalmingUnlocked)
    : Boolean(rawStateOrSnapshot?.leyCalmingUnlocked);

  const revealedHexCoord = hasGmConfig
    ? state.gmConfig.revealCurrentHexToPlayers && state.gmConfig.currentHexCoord
      ? state.gmConfig.currentHexCoord
      : null
    : normalizeHexCoord(rawStateOrSnapshot?.revealedHexCoord) || null;

  const roleVisibility = hasGmConfig
    ? sanitizeRoleVisibility(state.gmConfig.roleVisibility)
    : sanitizeRoleVisibility(rawStateOrSnapshot?.roleVisibility || {});

  const publicHistory = state.history
    .map(sanitizeHistoryEntryForPlayers)
    .filter(Boolean)
    .slice(-MAX_EXPEDITION_HISTORY);

  const historyCount = hasGmConfig
    ? state.history.length
    : Math.max(publicHistory.length, Number(rawStateOrSnapshot?.historyCount ?? 0) || 0);

  return {
    schemaVersion: EXPEDITION_SCHEMA_VERSION,
    sceneId: state.sceneId,
    updatedAt: state.updatedAt,
    day: state.day,
    period: state.period,
    pjBaseMax: state.pjBaseMax,
    pjSpent: state.pjSpent,
    nightTravelBonus: state.nightTravelBonus,
    action: state.action,
    leyCalmingUnlocked,
    revealedHexCoord,
    roles: { ...state.roles },
    aitusaSupport: state.aitusaSupport,
    readyByParticipantId: { ...state.readyByParticipantId },
    allyActorIds: state.allyActorIds.slice(),
    supplies: { ...state.supplies },
    roleVisibility,
    lastResult: sanitizeResolutionResultForPlayers(state.lastResult),
    history: publicHistory,
    historyCount
  };
}

/**
 * Compute GM-only route metrics for the currently selected hex(es) in `gmConfig`.
 * Applies Eldalore's canonical rules:
 *  - Green (Cataloged) hexes cost 1 PJ and require no Scout test.
 *  - Multiple traversed hexes sum PJ cost and apply the MOST SEVERE biome scout modifier & highest Ley level.
 */
export function computeRouteMetricsForGm({
  action = EXPEDITION_ACTION_IDS.TRAVEL,
  currentHexCoord = "",
  traversedHexCoords = [],
  gmHexMap = {},
  publicHexStates = {}
} = {}) {
  const coords =
    Array.isArray(traversedHexCoords) && traversedHexCoords.length > 0
      ? sanitizeTraversedHexCoords(traversedHexCoords)
      : normalizeHexCoord(currentHexCoord)
        ? [normalizeHexCoord(currentHexCoord)]
        : [];

  if (coords.length === 0) {
    const fixedCost =
      action === EXPEDITION_ACTION_IDS.SHORT_REST || action === EXPEDITION_ACTION_IDS.REORIENT
        ? 1
        : 0;
    return {
      coords: [],
      hexDetails: [],
      totalBasePj: fixedCost,
      effectiveActionPj: fixedCost,
      worstScoutMod: 0,
      highestLeyLevel: 0,
      allCataloged: false,
      hasAutumnBiome: false,
      hasBurnedBiome: false
    };
  }

  const hexDetails = coords.map(coord => {
    const gmHex = gmHexMap?.[coord] || null;
    const pubState = publicHexStates?.[coord] || { status: HEX_STATUS.UNEXPLORED, thoroughlyExplored: false };
    const biome = getBiomePreset(gmHex?.biomeId || "personalizado");
    const isCataloged = pubState.status === HEX_STATUS.CATALOGED;
    const basePj = isCataloged ? 1 : Number(gmHex?.pjCost ?? biome.pjCost ?? 2);
    const scoutMod = isCataloged ? 0 : Number(gmHex?.scoutMod ?? biome.scoutMod ?? 0);
    const leyInfo = getLeyLevelInfo(gmHex?.leyLevel ?? 0);
    return {
      coord,
      name: gmHex?.name || "",
      biomeId: biome.id,
      biomeLabel: biome.label,
      danger: String(gmHex?.danger || "normal").trim().toLowerCase(),
      status: pubState.status || HEX_STATUS.UNEXPLORED,
      thoroughlyExplored: Boolean(pubState.thoroughlyExplored),
      basePj,
      scoutMod,
      noScoutTest: isCataloged || Boolean(biome.noScoutTest),
      leyLevel: leyInfo.level,
      leyName: leyInfo.name
    };
  });

  const ruleDcsByHex = hexDetails.map(h => getBiomeRuleDcs(h.biomeId, { danger: h.danger }));
  const worstCartographerDc = Math.max(...ruleDcsByHex.map(d => d.cartographerDc));
  const worstCamouflageDc = Math.max(...ruleDcsByHex.map(d => d.camouflageDc));
  const worstHuntDc = Math.max(...ruleDcsByHex.map(d => d.huntDc));
  const worstGatherDc = Math.max(...ruleDcsByHex.map(d => d.gatherDc));
  const worstExploreDc = Math.max(...ruleDcsByHex.map(d => d.exploreDc));
  const worstFoodBiomeMod = Math.min(...ruleDcsByHex.map(d => d.foodMod));

  const totalBasePj = hexDetails.reduce((sum, h) => sum + h.basePj, 0);
  let effectiveActionPj = totalBasePj;
  if (action === EXPEDITION_ACTION_IDS.MARCH) {
    effectiveActionPj = hexDetails.reduce((sum, h) => sum + Math.max(0.5, Math.round(h.basePj * 0.5 * 2) / 2), 0);
  } else if (action === EXPEDITION_ACTION_IDS.EXPLORE) {
    effectiveActionPj = Number((hexDetails[0].basePj * 2).toFixed(1));
  } else if (action === EXPEDITION_ACTION_IDS.SHORT_REST || action === EXPEDITION_ACTION_IDS.REORIENT) {
    effectiveActionPj = 1;
  } else if (action === EXPEDITION_ACTION_IDS.CAMP) {
    effectiveActionPj = 0; // Consumes remaining PJ at resolution time
  }

  const nonExemptScoutMods = hexDetails.filter(h => !h.noScoutTest).map(h => h.scoutMod);
  const worstScoutMod = nonExemptScoutMods.length > 0 ? Math.min(...nonExemptScoutMods) : 0;
  const highestLeyLevel = Math.max(...hexDetails.map(h => h.leyLevel));
  const allCataloged = hexDetails.every(h => h.noScoutTest);

  return {
    coords,
    hexDetails,
    totalBasePj,
    effectiveActionPj,
    worstScoutMod,
    highestLeyLevel,
    allCataloged,
    worstCartographerDc,
    worstCamouflageDc,
    worstHuntDc,
    worstGatherDc,
    worstForageMoveDc: worstGatherDc + 2,
    worstExploreDc,
    worstFoodBiomeMod,
    hasAutumnBiome: hexDetails.some(h => h.biomeId === "matas-de-outono"),
    hasBurnedBiome: hexDetails.some(h => h.biomeId === "terras-queimadas"),
    hasWinterBiome: hexDetails.some(h => h.biomeId === "bosques-gelados"),
    hasSummerBiome: hexDetails.some(h => h.biomeId === "bosques-de-verao")
  };
}
