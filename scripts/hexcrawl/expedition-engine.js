/**
 * Coria Hexcrawl Expedition — Full Canonical Eldalore Auto-Resolution Engine (REQ-4 & REQ-5)
 *
 * Implements EVERY official Eldalore Hexcrawl & Survival formula in canonical order:
 *  - Day & Travel Actions (`travel`, `march`, `night_travel`, `explore`, `short_rest`, `reorient`):
 *      1. Acalmar a Linha Ley (Arcanismo vs CD 10 + 2*Ley; Marchar -3; success zeroes Ley penalty on Scout
 *         in the SAME resolution and lowers Wild Magic risk by 2 levels)
 *      2. Batedor (Sobrevivência vs CD 12; auto-exempt on Green/Cataloged hexes; stacks flat penalties:
 *         worst biome -1..-4, uncalmed Ley -1..-5, weather -2/-4, Marchar -3, Night -4, Exhaustion 1..10,
 *         Affinity -2/+1, Aitusa +2; failure auto-rolls 1d6 GM-only deviation: 1-2 left, 3-4 right, 5-6 circles)
 *      3. Escrever Mapa (best DES/INT/SAB + Cartographer's Tools or -2 without; vs CD 12/14/16; Marchar -3,
 *         Night/Severe weather -2, Yellow hex +2; updates status of ALL traversed hexes in the period)
 *      4. Forragear em Movimento (optional; Natureza/Sobrevivência vs Gather CD + 2; Marchar -3; 1d3 plant rations)
 *      + Explorar Minuciosamente (2× PJ + Investigação INT/SAB + marks `thoroughlyExplored: true`)
 *      + Descansar Curto (1 PJ + EC 1+ Arcane Plague Hit Dice reminder)
 *      + Reorientar (1 PJ + secret Batedor test)
 *      + Viagem Noturna (+4 PJ, -4 Batedor, -2 Mapa, +1 automatic Exhaustion + CON DC 12 save on extra night)
 *  - Camp Action (`camp` — Night + Dawn + End of Day):
 *      1. Camuflar Acampamento (Furtividade vs CD 12/14/16; -2/heavy armor, -2 fire/light, -2 Aitusa unsheltered,
 *         -1 Autumn, Affinity +1/+2, Exhaustion, Aitusa +2)
 *      2. Patrulha 2 Turnos (Percepção vs configurable CD 13-15/threat; -4 no Darkvision & no light; Affinity +2)
 *         + Automatic Camouflage × Patrol Matrix (Safe Night / Detected Encounter without Surprise /
 *         Ambush with Surprise cancelling Long Rest and applying +1 Exhaustion)
 *      3. Procurar Alimentos: Caçar (Sobrevivência vs CD 12/14/16, Burned -4; 1d4+SAB min 2 meats, +2 if margin >= 5;
 *         predator alert on fail by 5+ or 1 on 1d6) & Coletar (Natureza/Herbalismo vs CD 11/13/15/17, Burned -4;
 *         1d4+2 plant rations + clean water, +1 Erva Feérica if margin >= 5)
 *      4. Vigília Arcana in Ley 3+ zones (Arcanismo vs CD 16/18/20; optional 1st-circle spell slot spend for +3,
 *         deducted transactionally & restored by Undo; handles Ley 3/4/5 night effects if failed/omitted)
 *      5. Daily Supplies Consumption (1 food + 1 water/humanoid, Kyrion = 0, Aitusa = 2 fresh meats, extreme heat 2× water)
 *      6. Forced March CON DC 12 check (> half day marching) & Long Rest Exhaustion recovery
 *      7. Daily Arcane Plague CON saves (integrated with `flags["altarion-aitusa"].plague` EC/DC; reversible +1 EC on fail)
 *
 * Pure ESM module with zero runtime side effects on import. Supports deterministic `rollFn` injection for tests.
 */

import {
  AITUSA_SUPPORT_BONUS,
  AUTUMN_CAMO_PENALTY,
  BURNED_FOOD_PENALTY,
  CAMP_OUTCOME_META,
  CAMP_OUTCOMES,
  computeRouteMetricsForGm,
  DAILY_PJ_POOL,
  EXPEDITION_ACTION_IDS,
  EXPEDITION_ACTIONS_BY_ID,
  EXPEDITION_PERIOD_META,
  EXPEDITION_PERIODS,
  EXPEDITION_ROLE_IDS,
  EXPEDITION_ROLES_BY_ID,
  FIRE_LIGHT_CAMO_PENALTY,
  getAffinityTier,
  getScoutDeviationInfo,
  getWeatherPreset,
  HEAVY_ARMOR_CAMO_PENALTY,
  AITUSA_UNSHELTERED_CAMO_PENALTY,
  MARCH_FORCED_CON_DC,
  MARCH_PASSIVE_PERCEPTION_PENALTY,
  MARCH_ROLE_PENALTY,
  MODULE_ID,
  NIGHT_OR_SEVERE_MAP_PENALTY,
  NIGHT_SCOUT_PENALTY,
  NO_CARTOGRAPHER_TOOLS_PENALTY,
  NO_DARKVISION_NO_LIGHT_PATROL_PENALTY,
  ROLE_VISIBILITY,
  sanitizePublicExpeditionSnapshot,
  SCOUT_BASE_DC,
  SECRET_ROLL_NOTICE_PT,
  VIGIL_SPELL_SLOT_BONUS,
  YELLOW_HEX_MAP_BONUS
} from "./expedition-constants.js";
import { getParticipantRoleBonus } from "./expedition-participants.js";
import { computeNextExpeditionTimeState } from "./expedition-state.js";
import {
  escapeHtml,
  getLeyLevelInfo,
  HEX_STATUS,
  HEX_STATUS_LABELS_PT
} from "./hexcrawl-constants.js";

function formatSigned(n) {
  const num = Number(n || 0);
  return num >= 0 ? `+${num}` : String(num);
}

function formatPj(n) {
  const num = Number(n || 0);
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(1))).replace(".", ",");
}

/**
 * Roll a single die `1..sides`.
 * Uses injected `rollFn` in unit tests, Foundry `Roll` in live runtime, or `Math.random` fallback.
 */
export async function rollDie(sides, meta = {}, { rollFn = null } = {}) {
  const max = Math.max(2, Math.round(Number(sides) || 20));
  if (typeof rollFn === "function") {
    const val = await rollFn(max, meta);
    const num = Math.round(Number(val));
    if (Number.isFinite(num)) return Math.max(1, Math.min(max, num));
  }
  if (typeof globalThis.Roll === "function") {
    try {
      const r = new globalThis.Roll(`1d${max}`);
      await r.evaluate();
      const total = Math.round(Number(r.total));
      if (Number.isFinite(total)) return Math.max(1, Math.min(max, total));
    } catch (_e) {
      // fall back to Math.random
    }
  }
  return Math.floor(Math.random() * max) + 1;
}

function formatModifierBreakdown(d20, modifiers, total, dc) {
  const modText = modifiers
    .map(m => `${m.label} (${formatSigned(m.value)})`)
    .join(" · ");
  const dcPart = dc !== null && dc !== undefined ? ` vs CD ${dc}` : "";
  return `d20 (${d20})${modText ? ` + ${modText}` : ""} = ${total}${dcPart}`;
}

function getRoleVisibility(gmState, roleId) {
  const raw = gmState?.gmConfig?.roleVisibility?.[roleId];
  if (raw === ROLE_VISIBILITY.GM || raw === ROLE_VISIBILITY.PUBLIC) return raw;
  return EXPEDITION_ROLES_BY_ID[roleId]?.defaultVisibility || ROLE_VISIBILITY.PUBLIC;
}

function isPlagueDormant(g = globalThis.game) {
  try {
    if (g?.settings?.settings?.has?.(`${MODULE_ID}.plagueDormancy`)) {
      return Boolean(g.settings.get(MODULE_ID, "plagueDormancy"));
    }
  } catch (_e) {
    // ignore
  }
  return false;
}

/**
 * Helper to execute a standard d20 skill/ability check with stacked flat modifiers.
 */
async function evaluateD20Check({
  tag,
  dc,
  modifiers = [],
  rollFn = null
}) {
  const d20 = await rollDie(20, { tag, dc }, { rollFn });
  const totalMod = modifiers.reduce((sum, m) => sum + (Number(m.value) || 0), 0);
  const rollTotal = d20 + totalMod;
  const margin = dc !== null && dc !== undefined ? rollTotal - dc : 0;
  const success = dc !== null && dc !== undefined ? rollTotal >= dc : true;
  return {
    d20,
    modifiers,
    totalMod,
    rollTotal,
    dc,
    margin,
    success,
    breakdown: formatModifierBreakdown(d20, modifiers, rollTotal, dc)
  };
}

function buildRoleResultRecord({
  roleId,
  participant,
  visibility,
  aitusaAssisted = false,
  outcome = "info",
  check = null,
  publicSummary = "",
  gmSummary = "",
  extra = {}
}) {
  const roleMeta = EXPEDITION_ROLES_BY_ID[roleId];
  const isSecret = visibility === ROLE_VISIBILITY.GM;
  return {
    roleId,
    label: roleMeta?.label || roleId,
    actorId: participant?.id || "",
    actorName: participant?.name || "Sem responsável",
    visibility,
    aitusaAssisted: Boolean(aitusaAssisted),
    outcome,
    d20: check ? check.d20 : null,
    totalMod: check ? check.totalMod : null,
    rollTotal: check ? check.rollTotal : null,
    dc: check ? check.dc : null,
    margin: check ? check.margin : null,
    modifiers: check ? check.modifiers.slice() : [],
    breakdown: check ? check.breakdown : "",
    publicSummary: isSecret ? SECRET_ROLL_NOTICE_PT : publicSummary,
    gmSummary,
    ...extra
  };
}

/* -------------------------------------------- */
/*  REQ-4: Day & Travel Resolution Engine       */
/* -------------------------------------------- */

async function resolveCalmLeyStep({
  gmState,
  roster,
  route,
  action,
  rollFn
}) {
  const roleId = EXPEDITION_ROLE_IDS.CALM_LEY;
  const actorId = gmState.roles?.[roleId];
  if (!gmState.gmConfig?.leyCalmingUnlocked || !actorId) {
    return {
      executed: false,
      leyCalmed: false,
      wildMagicBefore: getLeyLevelInfo(route.highestLeyLevel),
      wildMagicAfter: getLeyLevelInfo(route.highestLeyLevel),
      record: null
    };
  }

  const participant = roster.byId[actorId] || null;
  const visibility = getRoleVisibility(gmState, roleId);
  const aitusaAssisted = gmState.aitusaSupport === roleId;
  const wildMagicBefore = getLeyLevelInfo(route.highestLeyLevel);

  if (route.highestLeyLevel <= 0) {
    const summary = `${participant?.name || "?"}: Zona Ley 0 (Linha Serena) — teste dispensado.`;
    return {
      executed: true,
      leyCalmed: true,
      wildMagicBefore,
      wildMagicAfter: wildMagicBefore,
      record: buildRoleResultRecord({
        roleId,
        participant,
        visibility,
        aitusaAssisted,
        outcome: "exempt",
        publicSummary: summary,
        gmSummary: summary
      })
    };
  }

  const dc = 10 + 2 * route.highestLeyLevel;
  const modifiers = [];
  const arcBonus = participant ? getParticipantRoleBonus(participant, roleId) : 0;
  modifiers.push({ label: "Arcanismo", value: arcBonus });
  if (action === EXPEDITION_ACTION_IDS.MARCH) {
    modifiers.push({ label: "Marchar", value: MARCH_ROLE_PENALTY });
  }
  if (participant && participant.exhaustion > 0) {
    modifiers.push({ label: `Exaustão (${participant.exhaustion})`, value: -participant.exhaustion });
  }
  if (gmState.period === EXPEDITION_PERIODS.MORNING && gmState.morningPenalty < 0) {
    modifiers.push({ label: "Pesadelos Feéricos", value: gmState.morningPenalty });
  }
  if (aitusaAssisted) {
    modifiers.push({ label: "Aitusa +2", value: AITUSA_SUPPORT_BONUS });
  }

  const check = await evaluateD20Check({ tag: roleId, dc, modifiers, rollFn });
  const leyCalmed = check.success;
  const nextWildLevel = leyCalmed ? Math.max(0, route.highestLeyLevel - 2) : route.highestLeyLevel;
  const wildMagicAfter = getLeyLevelInfo(nextWildLevel);
  const aitusaNote = aitusaAssisted ? " (Aitusa +2)" : "";

  const publicSummary = leyCalmed
    ? `${participant?.name || "?"}${aitusaNote} acalmou a Linha Ley (${check.rollTotal} vs CD ${dc}): penalidade Ley anulada no Batedor e Magia Selvagem reduzida em 2 níveis (${wildMagicAfter.wildMagicRange}).`
    : `${participant?.name || "?"}${aitusaNote} falhou em acalmar a Linha Ley (${check.rollTotal} vs CD ${dc}): turbulência Ley permanece ativa.`;

  const gmSummary = `${participant?.name || "?"} — ${check.breakdown} → ${
    leyCalmed
      ? `SUCESSO (${formatSigned(check.margin)}): penalidade Ley zerada no Batedor; Magia Selvagem ${wildMagicBefore.wildMagicRange} → ${wildMagicAfter.wildMagicRange}`
      : `FALHA (${check.margin}): penalidade Ley -${route.highestLeyLevel} mantida; Magia Selvagem ${wildMagicBefore.wildMagicRange}`
  }`;

  return {
    executed: true,
    leyCalmed,
    wildMagicBefore,
    wildMagicAfter,
    record: buildRoleResultRecord({
      roleId,
      participant,
      visibility,
      aitusaAssisted,
      outcome: leyCalmed ? "success" : "failure",
      check,
      publicSummary,
      gmSummary
    })
  };
}

async function resolveScoutStep({
  roleId = EXPEDITION_ROLE_IDS.SCOUT,
  gmState,
  roster,
  route,
  weather,
  affinityTier,
  action,
  leyCalmed,
  rollFn
}) {
  const actorId = gmState.roles?.[roleId] || "";
  const participant = actorId ? roster.byId[actorId] || null : null;
  const visibility = getRoleVisibility(gmState, roleId);
  const aitusaAssisted = gmState.aitusaSupport === roleId;
  const isReorient = roleId === EXPEDITION_ROLE_IDS.REORIENT_SCOUT;
  const isNight =
    action === EXPEDITION_ACTION_IDS.NIGHT_TRAVEL ||
    gmState.period === EXPEDITION_PERIODS.NIGHT ||
    gmState.period === EXPEDITION_PERIODS.DAWN;

  // Green (Cataloged) hexes / Trilha Feérica exempt Scout on regular travel/march/night_travel
  if (!isReorient && route.coords.length > 0 && route.allCataloged) {
    const labelName = participant?.name || "Grupo";
    const summary = `${labelName}: Hex(es) catalogado(s) (Verde) — teste de Batedor dispensado automaticamente (rumo seguro).`;
    return {
      success: true,
      exempt: true,
      deviation: null,
      record: buildRoleResultRecord({
        roleId,
        participant,
        visibility,
        aitusaAssisted,
        outcome: "exempt",
        publicSummary: summary,
        gmSummary: summary
      })
    };
  }

  // No scout assigned -> automatic failure + deviation (except reorient without scout)
  if (!participant) {
    const devRoll = !isReorient ? await rollDie(6, { tag: "scout_deviation" }, { rollFn }) : null;
    const deviation = devRoll ? getScoutDeviationInfo(devRoll) : null;
    const gmSummary = isReorient
      ? "Nenhum personagem alocado em Reorientar."
      : `Sem Batedor alocado — desvio automático! 1d6 (${deviation.roll}): ${deviation.label} (${deviation.description})`;
    const publicSummary = isReorient
      ? "Nenhum personagem alocado em Reorientar."
      : "Nenhum Batedor foi alocado para guiar o grupo neste período.";
    return {
      success: false,
      exempt: false,
      deviation,
      record: buildRoleResultRecord({
        roleId,
        participant: null,
        visibility,
        aitusaAssisted: false,
        outcome: "failure",
        publicSummary,
        gmSummary,
        extra: deviation ? { deviation } : {}
      })
    };
  }

  const dc = SCOUT_BASE_DC;
  const modifiers = [];
  modifiers.push({ label: "Sobrevivência", value: getParticipantRoleBonus(participant, roleId) });

  if (route.worstScoutMod !== 0) {
    modifiers.push({ label: "Bioma", value: route.worstScoutMod });
  }
  if (route.highestLeyLevel > 0) {
    if (leyCalmed) {
      modifiers.push({ label: "Ley Acalmada", value: 0 });
    } else {
      modifiers.push({ label: `Ley Nível ${route.highestLeyLevel}`, value: -route.highestLeyLevel });
    }
  }
  if (weather.mod !== 0) {
    modifiers.push({ label: `Clima (${weather.shortLabel})`, value: weather.mod });
  }
  if (!isReorient && action === EXPEDITION_ACTION_IDS.MARCH) {
    modifiers.push({ label: "Marchar", value: MARCH_ROLE_PENALTY });
  }
  if (isNight) {
    modifiers.push({ label: "Noite", value: NIGHT_SCOUT_PENALTY });
  }
  if (affinityTier.scoutMod !== 0) {
    modifiers.push({ label: `Afinidade (${affinityTier.label.split(" ")[0]})`, value: affinityTier.scoutMod });
  }
  if (participant.exhaustion > 0) {
    modifiers.push({ label: `Exaustão (${participant.exhaustion})`, value: -participant.exhaustion });
  }
  if (gmState.period === EXPEDITION_PERIODS.MORNING && gmState.morningPenalty < 0) {
    modifiers.push({ label: "Pesadelos Feéricos", value: gmState.morningPenalty });
  }
  if (aitusaAssisted) {
    modifiers.push({ label: "Aitusa +2", value: AITUSA_SUPPORT_BONUS });
  }

  const check = await evaluateD20Check({ tag: roleId, dc, modifiers, rollFn });
  const aitusaNote = aitusaAssisted ? " (Aitusa +2)" : "";

  if (isReorient) {
    const gmSummary = `${participant.name} — ${check.breakdown} → ${
      check.success
        ? "SUCESSO: confirma se estavam perdidos e indica a direção correta (sem revelar desde quando se perderam)."
        : "FALHA: estando certos ou errados, informe ao grupo que tudo parece estar no rumo certo."
    }`;
    const publicSummary = `${participant.name}${aitusaNote} rolou Reorientar (${check.rollTotal} vs CD ${dc}): ${
      check.success ? "rumo reconfirmado." : "o caminho parece seguir como esperado."
    }`;
    return {
      success: check.success,
      exempt: false,
      deviation: null,
      record: buildRoleResultRecord({
        roleId,
        participant,
        visibility,
        aitusaAssisted,
        outcome: check.success ? "success" : "failure",
        check,
        publicSummary,
        gmSummary
      })
    };
  }

  let deviation = null;
  if (!check.success) {
    const devRoll = await rollDie(6, { tag: "scout_deviation" }, { rollFn });
    deviation = getScoutDeviationInfo(devRoll);
  }

  const gmSummary = `${participant.name} — ${check.breakdown} → ${
    check.success
      ? `SUCESSO (${formatSigned(check.margin)}): mantém o rumo exato, identifica Spell Marks e pistas adiante.`
      : `FALHA (${check.margin}): DESVIO! 1d6 (${deviation.roll}) = ${deviation.label} — ${deviation.description}`
  }`;

  const publicSummary = check.success
    ? `${participant.name}${aitusaNote} manteve o rumo (${check.rollTotal} vs CD ${dc}).`
    : `${participant.name}${aitusaNote} encontrou dificuldades na trilha (${check.rollTotal} vs CD ${dc}).`;

  return {
    success: check.success,
    exempt: false,
    deviation,
    record: buildRoleResultRecord({
      roleId,
      participant,
      visibility,
      aitusaAssisted,
      outcome: check.success ? "success" : "failure",
      check,
      publicSummary,
      gmSummary,
      extra: deviation ? { deviation } : {}
    })
  };
}

async function resolveCartographerStep({
  gmState,
  roster,
  route,
  weather,
  action,
  rollFn
}) {
  const roleId = EXPEDITION_ROLE_IDS.CARTOGRAPHER;
  const actorId = gmState.roles?.[roleId] || "";
  const participant = actorId ? roster.byId[actorId] || null : null;
  const visibility = getRoleVisibility(gmState, roleId);
  const aitusaAssisted = gmState.aitusaSupport === roleId;
  const revealCoords = Boolean(gmState.gmConfig?.revealCurrentHexToPlayers);

  const hexUpdates = {};
  const catalogedCoords = [];
  const exploredCoords = [];

  if (!participant) {
    // Even without a cartographer, traversed unexplored hexes become Amarelo (explored, not cataloged)
    for (const h of route.hexDetails) {
      if (h.status === HEX_STATUS.UNEXPLORED) {
        hexUpdates[h.coord] = { status: HEX_STATUS.EXPLORED, thoroughlyExplored: h.thoroughlyExplored };
        exploredCoords.push(h.coord);
      }
    }
    return { executed: false, hexUpdates, catalogedCoords, exploredCoords, record: null };
  }

  const dc = route.coords.length > 0 ? route.worstCartographerDc : 12;
  const isNight =
    action === EXPEDITION_ACTION_IDS.NIGHT_TRAVEL ||
    gmState.period === EXPEDITION_PERIODS.NIGHT ||
    gmState.period === EXPEDITION_PERIODS.DAWN;

  const bestAb = Math.max(
    Number(participant.abilities?.dex ?? 0),
    Number(participant.abilities?.int ?? 0),
    Number(participant.abilities?.wis ?? 0)
  );
  const modifiers = [{ label: "Melhor (DES/INT/SAB)", value: bestAb }];
  if (participant.hasCartographerTools) {
    modifiers.push({ label: "Ferramentas de Cartógrafo", value: Number(participant.proficiencyBonus ?? 2) });
  } else {
    modifiers.push({ label: "Sem Ferramentas de Cartógrafo", value: NO_CARTOGRAPHER_TOOLS_PENALTY });
  }
  if (action === EXPEDITION_ACTION_IDS.MARCH) {
    modifiers.push({ label: "Marchar", value: MARCH_ROLE_PENALTY });
  }
  if (isNight || weather.id === "severe") {
    const label = isNight && weather.id === "severe" ? "Noite e Clima Severo" : isNight ? "Noite" : "Clima Severo";
    modifiers.push({ label, value: NIGHT_OR_SEVERE_MAP_PENALTY });
  }

  const nonCatalogedHexes = route.hexDetails.filter(h => h.status !== HEX_STATUS.CATALOGED);
  const allTargetsAreYellow =
    nonCatalogedHexes.length > 0 && nonCatalogedHexes.every(h => h.status === HEX_STATUS.EXPLORED);
  const someTargetsAreYellow =
    !allTargetsAreYellow && nonCatalogedHexes.some(h => h.status === HEX_STATUS.EXPLORED);

  if (allTargetsAreYellow) {
    modifiers.push({ label: "Hex Amarelo (revisita)", value: YELLOW_HEX_MAP_BONUS });
  }
  if (participant.exhaustion > 0) {
    modifiers.push({ label: `Exaustão (${participant.exhaustion})`, value: -participant.exhaustion });
  }
  if (gmState.period === EXPEDITION_PERIODS.MORNING && gmState.morningPenalty < 0) {
    modifiers.push({ label: "Pesadelos Feéricos", value: gmState.morningPenalty });
  }
  if (aitusaAssisted) {
    modifiers.push({ label: "Aitusa +2", value: AITUSA_SUPPORT_BONUS });
  }

  const check = await evaluateD20Check({ tag: roleId, dc, modifiers, rollFn });

  for (const h of route.hexDetails) {
    if (h.status === HEX_STATUS.CATALOGED) continue; // Never downgrade Green hexes
    const effectiveTotal =
      someTargetsAreYellow && h.status === HEX_STATUS.EXPLORED
        ? check.rollTotal + YELLOW_HEX_MAP_BONUS
        : check.rollTotal;

    if (effectiveTotal >= dc) {
      hexUpdates[h.coord] = { status: HEX_STATUS.CATALOGED, thoroughlyExplored: h.thoroughlyExplored };
      catalogedCoords.push(h.coord);
    } else {
      hexUpdates[h.coord] = { status: HEX_STATUS.EXPLORED, thoroughlyExplored: h.thoroughlyExplored };
      exploredCoords.push(h.coord);
    }
  }

  const anySuccess = check.success || catalogedCoords.length > 0;
  const aitusaNote = aitusaAssisted ? " (Aitusa +2)" : "";

  const gmHexText =
    route.coords.length === 0
      ? "sem hex selecionado para atualizar"
      : [
          catalogedCoords.length > 0 ? `Verde: ${catalogedCoords.join(", ")}` : "",
          exploredCoords.length > 0 ? `Amarelo: ${exploredCoords.join(", ")}` : ""
        ]
          .filter(Boolean)
          .join(" · ") || "hexes já catalogados (Verde)";

  const pubHexText =
    route.coords.length === 0
      ? ""
      : revealCoords
        ? ` (${gmHexText})`
        : [
            catalogedCoords.length > 0 ? `${catalogedCoords.length} hex(es) catalogado(s) como Verde` : "",
            exploredCoords.length > 0 ? `${exploredCoords.length} hex(es) marcado(s) como Amarelo` : ""
          ]
            .filter(Boolean)
            .join(" · ")
            ? ` (${[
                catalogedCoords.length > 0 ? `${catalogedCoords.length} hex(es) catalogado(s) como Verde` : "",
                exploredCoords.length > 0 ? `${exploredCoords.length} hex(es) marcado(s) como Amarelo` : ""
              ]
                .filter(Boolean)
                .join(" · ")})`
            : "";

  const publicSummary = anySuccess
    ? `${participant.name}${aitusaNote} catalogou o mapa (${check.rollTotal} vs CD ${dc})${pubHexText} — progresso de Cartógrafo registrado.`
    : `${participant.name}${aitusaNote} esboçou a região sem catalogar (${check.rollTotal} vs CD ${dc})${pubHexText} (+2 ao revisitar).`;

  const gmSummary = `${participant.name} — ${check.breakdown}${
    someTargetsAreYellow ? " (+2 aplicado nos hexes Amarelos)" : ""
  } → ${anySuccess ? "SUCESSO" : "FALHA"} (${gmHexText})`;

  return {
    executed: true,
    success: anySuccess,
    hexUpdates,
    catalogedCoords,
    exploredCoords,
    record: buildRoleResultRecord({
      roleId,
      participant,
      visibility,
      aitusaAssisted,
      outcome: anySuccess ? "success" : "failure",
      check,
      publicSummary,
      gmSummary
    })
  };
}

async function resolveForageMoveStep({
  gmState,
  roster,
  route,
  affinityTier,
  action,
  rollFn
}) {
  const roleId = EXPEDITION_ROLE_IDS.FORAGE_MOVE;
  const actorId = gmState.roles?.[roleId] || "";
  if (!actorId) return { executed: false, plantRations: 0, record: null };

  const participant = roster.byId[actorId] || null;
  if (!participant) return { executed: false, plantRations: 0, record: null };

  const visibility = getRoleVisibility(gmState, roleId);
  const aitusaAssisted = gmState.aitusaSupport === roleId;
  const dc = route.coords.length > 0 ? route.worstForageMoveDc : 13;

  const modifiers = [{ label: "Natureza/Sobrevivência", value: getParticipantRoleBonus(participant, roleId) }];
  if (action === EXPEDITION_ACTION_IDS.MARCH) {
    modifiers.push({ label: "Marchar", value: MARCH_ROLE_PENALTY });
  }
  if (route.hasBurnedBiome) {
    modifiers.push({ label: "Terras Queimadas", value: BURNED_FOOD_PENALTY });
  }
  if (affinityTier.foodMod !== 0) {
    modifiers.push({ label: `Afinidade (${affinityTier.label.split(" ")[0]})`, value: affinityTier.foodMod });
  }
  if (participant.exhaustion > 0) {
    modifiers.push({ label: `Exaustão (${participant.exhaustion})`, value: -participant.exhaustion });
  }
  if (gmState.period === EXPEDITION_PERIODS.MORNING && gmState.morningPenalty < 0) {
    modifiers.push({ label: "Pesadelos Feéricos", value: gmState.morningPenalty });
  }
  if (aitusaAssisted) {
    modifiers.push({ label: "Aitusa +2", value: AITUSA_SUPPORT_BONUS });
  }

  const check = await evaluateD20Check({ tag: roleId, dc, modifiers, rollFn });
  let plantRations = 0;
  let d3 = null;
  if (check.success) {
    d3 = await rollDie(3, { tag: "forage_move_rations" }, { rollFn });
    plantRations = d3;
  }

  const aitusaNote = aitusaAssisted ? " (Aitusa +2)" : "";
  const publicSummary = check.success
    ? `${participant.name}${aitusaNote} forrageou em movimento (${check.rollTotal} vs CD ${dc}) e obteve +${plantRations} ração(ões) vegetal(is).`
    : `${participant.name}${aitusaNote} não encontrou alimento na margem da trilha (${check.rollTotal} vs CD ${dc}).`;

  const gmSummary = `${participant.name} — ${check.breakdown} → ${
    check.success ? `SUCESSO: 1d3 = +${plantRations} rações vegetais` : "FALHA: 0 rações"
  }`;

  return {
    executed: true,
    plantRations,
    record: buildRoleResultRecord({
      roleId,
      participant,
      visibility,
      aitusaAssisted,
      outcome: check.success ? "success" : "failure",
      check,
      publicSummary,
      gmSummary
    })
  };
}

async function resolveDayOrSpecialAction({
  gmState,
  roster,
  route,
  weather,
  affinityTier,
  action,
  rollFn
}) {
  const actionMeta = EXPEDITION_ACTIONS_BY_ID[action] || EXPEDITION_ACTIONS_BY_ID.travel;
  const roleResults = [];
  const hexUpdates = {};
  const actorMutations = [];
  const supplyDelta = { plantRations: 0, meatRations: 0, water: 0, feyHerbs: 0 };
  const publicAlerts = [];
  const gmAlerts = [];

  // Hostile affinity (-6+): +1 PJ on 1 non-cataloged hex per day
  let effectivePj = route.effectiveActionPj;
  let hostileExtraPjAppliedDay = gmState.hostileExtraPjAppliedDay || 0;
  const isMovementAction =
    action === EXPEDITION_ACTION_IDS.TRAVEL ||
    action === EXPEDITION_ACTION_IDS.MARCH ||
    action === EXPEDITION_ACTION_IDS.NIGHT_TRAVEL;

  if (
    isMovementAction &&
    affinityTier.extraHexPj > 0 &&
    !route.allCataloged &&
    route.coords.length > 0 &&
    hostileExtraPjAppliedDay !== gmState.day
  ) {
    effectivePj = Number((effectivePj + affinityTier.extraHexPj).toFixed(1));
    hostileExtraPjAppliedDay = gmState.day;
    gmAlerts.push(`Afinidade Hostil: raízes elevaram o custo do trecho em +${affinityTier.extraHexPj} PJ hoje.`);
  }

  const nextTime = computeNextExpeditionTimeState(gmState, { action, pjCost: effectivePj });
  const nextMarchedPjToday =
    action === EXPEDITION_ACTION_IDS.MARCH
      ? Number(((gmState.marchedPjToday || 0) + nextTime.pjDelta).toFixed(1))
      : gmState.marchedPjToday || 0;
  const nextMorningPenalty = nextTime.period === EXPEDITION_PERIODS.MORNING ? gmState.morningPenalty || 0 : 0;

  let deviation = null;
  let wildMagicSummary = null;
  let nextCurrentHexCoord = undefined;

  if (action === EXPEDITION_ACTION_IDS.SHORT_REST) {
    const ec1Plus = roster.participants.filter(p => p.plague?.effectiveEC >= 1);
    if (ec1Plus.length > 0) {
      const names = ec1Plus.map(p => `${p.shortName} (EC ${p.plague.effectiveEC})`).join(", ");
      publicAlerts.push(`Praga Arcana (EC 1+): ${names} não recuperam PV via Dados de Vida no Descanso Curto.`);
    } else {
      publicAlerts.push("Descanso Curto (1 hora): grupo sem restrições de EC 1+ para Dados de Vida.");
    }
  } else if (action === EXPEDITION_ACTION_IDS.EXPLORE) {
    // 1. Optional Calm Ley
    const calmRes = await resolveCalmLeyStep({ gmState, roster, route, action, rollFn });
    if (calmRes.record) roleResults.push(calmRes.record);
    if (route.highestLeyLevel > 0) {
      wildMagicSummary = {
        before: calmRes.wildMagicBefore,
        after: calmRes.wildMagicAfter,
        calmed: calmRes.leyCalmed
      };
    }

    // 2. Explore Search (Investigação INT/SAB)
    const roleId = EXPEDITION_ROLE_IDS.EXPLORE_SEARCH;
    const actorId = gmState.roles?.[roleId] || "";
    const participant = actorId ? roster.byId[actorId] || null : null;
    const visibility = getRoleVisibility(gmState, roleId);
    const aitusaAssisted = gmState.aitusaSupport === roleId;
    const dc = route.coords.length > 0 ? route.worstExploreDc : 14;

    if (participant) {
      const modifiers = [{ label: "Investigação (INT/SAB)", value: getParticipantRoleBonus(participant, roleId) }];
      if (participant.exhaustion > 0) {
        modifiers.push({ label: `Exaustão (${participant.exhaustion})`, value: -participant.exhaustion });
      }
      if (gmState.period === EXPEDITION_PERIODS.MORNING && gmState.morningPenalty < 0) {
        modifiers.push({ label: "Pesadelos Feéricos", value: gmState.morningPenalty });
      }
      if (aitusaAssisted) {
        modifiers.push({ label: "Aitusa +2", value: AITUSA_SUPPORT_BONUS });
      }
      const check = await evaluateD20Check({ tag: roleId, dc, modifiers, rollFn });
      const aitusaNote = aitusaAssisted ? " (Aitusa +2)" : "";
      const tierText =
        check.success && check.margin >= 5
          ? "descoberta completa! Todos os pontos de interesse ocultos e recursos raros nos 7 sub-hexes foram localizados."
          : check.success
            ? "vasculhou os 7 sub-hexes (2 km) e encontrou pistas/pontos de interesse relevantes."
            : "vasculhou os 7 sub-hexes sem localizar os segredos mais ocultos.";

      roleResults.push(
        buildRoleResultRecord({
          roleId,
          participant,
          visibility,
          aitusaAssisted,
          outcome: check.success ? "success" : "failure",
          check,
          publicSummary: `${participant.name}${aitusaNote} explorou minuciosamente (${check.rollTotal} vs CD ${dc}): ${tierText}`,
          gmSummary: `${participant.name} — ${check.breakdown} → ${
            check.success ? (check.margin >= 5 ? "SUCESSO CRÍTICO (+5)" : "SUCESSO") : "FALHA"
          }: ${tierText}`
        })
      );
    }

    // Mark current hex as thoroughlyExplored on Hex Map
    const targetHex = route.hexDetails[0] || null;
    if (targetHex) {
      hexUpdates[targetHex.coord] = {
        status: targetHex.status === HEX_STATUS.UNEXPLORED ? HEX_STATUS.EXPLORED : targetHex.status,
        thoroughlyExplored: true
      };
    }
  } else if (action === EXPEDITION_ACTION_IDS.REORIENT) {
    // 1. Optional Calm Ley
    const calmRes = await resolveCalmLeyStep({ gmState, roster, route, action, rollFn });
    if (calmRes.record) roleResults.push(calmRes.record);
    if (route.highestLeyLevel > 0) {
      wildMagicSummary = {
        before: calmRes.wildMagicBefore,
        after: calmRes.wildMagicAfter,
        calmed: calmRes.leyCalmed
      };
    }

    // 2. Reorient secret scout check
    const reorientRes = await resolveScoutStep({
      roleId: EXPEDITION_ROLE_IDS.REORIENT_SCOUT,
      gmState,
      roster,
      route,
      weather,
      affinityTier,
      action,
      leyCalmed: calmRes.leyCalmed,
      rollFn
    });
    roleResults.push(reorientRes.record);
  } else {
    // Movement actions: travel | march | night_travel
    // EXACT CANONICAL ORDER: 1. Acalmar Ley -> 2. Batedor -> 3. Escrever Mapa -> 4. Forragear em Movimento
    const calmRes = await resolveCalmLeyStep({ gmState, roster, route, action, rollFn });
    if (calmRes.record) roleResults.push(calmRes.record);
    if (route.highestLeyLevel > 0) {
      wildMagicSummary = {
        before: calmRes.wildMagicBefore,
        after: calmRes.wildMagicAfter,
        calmed: calmRes.leyCalmed
      };
    }

    const scoutRes = await resolveScoutStep({
      roleId: EXPEDITION_ROLE_IDS.SCOUT,
      gmState,
      roster,
      route,
      weather,
      affinityTier,
      action,
      leyCalmed: calmRes.leyCalmed,
      rollFn
    });
    roleResults.push(scoutRes.record);
    deviation = scoutRes.deviation;
    if (deviation) {
      gmAlerts.push(`Batedor falhou — Desvio 1d6 (${deviation.roll}): ${deviation.label}. ${deviation.description}`);
    }

    const mapRes = await resolveCartographerStep({
      gmState,
      roster,
      route,
      weather,
      action,
      rollFn
    });
    if (mapRes.record) roleResults.push(mapRes.record);
    Object.assign(hexUpdates, mapRes.hexUpdates);

    const forageRes = await resolveForageMoveStep({
      gmState,
      roster,
      route,
      affinityTier,
      action,
      rollFn
    });
    if (forageRes.record) roleResults.push(forageRes.record);
    supplyDelta.plantRations += forageRes.plantRations;

    if (action === EXPEDITION_ACTION_IDS.MARCH) {
      publicAlerts.push(`Marchar: ${MARCH_PASSIVE_PERCEPTION_PENALTY} em Percepção Passiva durante o período (${formatPj(nextMarchedPjToday)} PJ marchando hoje).`);
      if (nextMarchedPjToday > DAILY_PJ_POOL / 2) {
        gmAlerts.push(`Grupo ultrapassou metade do dia marchando (${formatPj(nextMarchedPjToday)} PJ): TR CON CD ${MARCH_FORCED_CON_DC} será exigido no Acampamento.`);
      }
    }

    if (action === EXPEDITION_ACTION_IDS.NIGHT_TRAVEL) {
      const isAdditionalNightPeriod = (gmState.nightTravelBonus || 0) > 0;
      const conSaveFailures = [];
      for (const p of roster.participants) {
        let exhDelta = 1; // +1 automatic Exhaustion
        if (isAdditionalNightPeriod) {
          const conCheck = await evaluateD20Check({
            tag: `night_travel_con_${p.id}`,
            dc: MARCH_FORCED_CON_DC,
            modifiers: [
              { label: "TR CON", value: p.saves?.con ?? 0 },
              ...(p.exhaustion > 0 ? [{ label: `Exaustão (${p.exhaustion})`, value: -p.exhaustion }] : [])
            ],
            rollFn
          });
          if (!conCheck.success) {
            exhDelta += 1;
            conSaveFailures.push(`${p.shortName} (${conCheck.rollTotal} vs CD ${MARCH_FORCED_CON_DC})`);
          }
        }
        actorMutations.push({ actorId: p.id, exhaustionDelta: exhDelta });
      }
      publicAlerts.push(
        `Viagem Noturna (+4 PJ): +1 Exaustão automática aplicada ao grupo${
          conSaveFailures.length > 0 ? `; falha no TR CON CD ${MARCH_FORCED_CON_DC} (+1 Exaustão extra): ${conSaveFailures.join(", ")}` : ""
        }.`
      );
      gmAlerts.push("Viagem Noturna ativa: chance DOBRADA de encontros hostis neste período!");
    }

    if (route.coords.length > 0 && !deviation) {
      nextCurrentHexCoord = route.coords[route.coords.length - 1];
    }
  }

  const publicSummary = `${actionMeta.label} concluído (${formatPj(nextTime.pjDelta)} PJ gastos · ${roleResults.length} função(ões)).`;
  const routeLabel = route.coords.length > 0 ? `Rota: ${route.coords.join(" → ")}` : "Sem hex selecionado";
  const gmSummary = `${publicSummary} [${routeLabel} · Clima: ${weather.shortLabel} · Afinidade: ${affinityTier.label} (${gmState.gmConfig.affinity})]`;

  return {
    action,
    pjCost: effectivePj,
    nextTimeState: nextTime,
    nextCurrentHexCoord,
    clearTraversedHexes: route.coords.length > 0,
    clearAssignments: false,
    hexUpdates,
    actorMutations,
    supplyDelta,
    nextTrackerPatch: {
      marchedPjToday: nextMarchedPjToday,
      morningPenalty: nextMorningPenalty,
      hostileExtraPjAppliedDay
    },
    publicSummary,
    gmSummary,
    roleResults,
    publicExtras: {
      alerts: publicAlerts,
      supplyLine:
        supplyDelta.plantRations > 0 ? `Forragear em Movimento: +${supplyDelta.plantRations} ração(ões) vegetal(is).` : "",
      plagueRows: [],
      longRestLabel: ""
    },
    gmExtras: {
      routeCoords: route.coords,
      weatherId: weather.id,
      affinity: gmState.gmConfig.affinity,
      affinityLabel: affinityTier.label,
      highestLeyLevel: route.highestLeyLevel,
      deviation,
      wildMagicSummary,
      gmAlerts
    }
  };
}

/* -------------------------------------------- */
/*  REQ-5: Camp & End-of-Day Resolution Engine  */
/* -------------------------------------------- */

async function resolveCampAction({
  gmState,
  roster,
  route,
  weather,
  affinityTier,
  g,
  rollFn
}) {
  const roleResults = [];
  const actorMutations = [];
  const supplyDelta = { plantRations: 0, meatRations: 0, water: 0, feyHerbs: 0 };
  const publicAlerts = [];
  const gmAlerts = [];
  const camp = gmState.gmConfig.campConditions || {};

  // --- 1. CAMUFLAR ACAMPAMENTO (Furtividade vs CD 12/14/16) ---
  let camoSuccess = false;
  {
    const roleId = EXPEDITION_ROLE_IDS.CAMOUFLAGE;
    const actorId = gmState.roles?.[roleId] || "";
    const participant = actorId ? roster.byId[actorId] || null : null;
    const visibility = getRoleVisibility(gmState, roleId);
    const aitusaAssisted = gmState.aitusaSupport === roleId;
    const dc = route.coords.length > 0 ? route.worstCamouflageDc : 12;

    if (!participant) {
      camoSuccess = false;
      roleResults.push(
        buildRoleResultRecord({
          roleId,
          participant: null,
          visibility,
          aitusaAssisted: false,
          outcome: "failure",
          publicSummary: "Nenhum responsável alocado em Camuflagem.",
          gmSummary: `Sem Camuflagem alocada (falha automática vs CD ${dc}).`
        })
      );
    } else {
      const heavyCount =
        camp.heavyArmorCountOverride !== null && camp.heavyArmorCountOverride !== undefined
          ? Number(camp.heavyArmorCountOverride)
          : roster.detectedHeavyArmorCount;

      const modifiers = [{ label: "Furtividade (DES)", value: getParticipantRoleBonus(participant, roleId) }];
      if (heavyCount > 0) {
        modifiers.push({ label: `Armadura Pesada (${heavyCount}×)`, value: HEAVY_ARMOR_CAMO_PENALTY * heavyCount });
      }
      if (camp.fireOrLightVisible) {
        modifiers.push({ label: "Fogueira/Luz visível", value: FIRE_LIGHT_CAMO_PENALTY });
      }
      if (camp.aitusaUnsheltered) {
        modifiers.push({ label: "Aitusa desabrigada", value: AITUSA_UNSHELTERED_CAMO_PENALTY });
      }
      if (route.hasAutumnBiome) {
        modifiers.push({ label: "Folhas secas (Outono)", value: AUTUMN_CAMO_PENALTY });
      }
      if (affinityTier.camoMod !== 0) {
        modifiers.push({ label: `Afinidade (${affinityTier.label.split(" ")[0]})`, value: affinityTier.camoMod });
      }
      if (participant.exhaustion > 0) {
        modifiers.push({ label: `Exaustão (${participant.exhaustion})`, value: -participant.exhaustion });
      }
      if (aitusaAssisted) {
        modifiers.push({ label: "Aitusa +2", value: AITUSA_SUPPORT_BONUS });
      }

      const check = await evaluateD20Check({ tag: roleId, dc, modifiers, rollFn });
      camoSuccess = check.success;
      const aitusaNote = aitusaAssisted ? " (Aitusa +2)" : "";

      roleResults.push(
        buildRoleResultRecord({
          roleId,
          participant,
          visibility,
          aitusaAssisted,
          outcome: check.success ? "success" : "failure",
          check,
          publicSummary: check.success
            ? `${participant.name}${aitusaNote} ocultou o acampamento (${check.rollTotal} vs CD ${dc}).`
            : `${participant.name}${aitusaNote} não conseguiu camuflar o acampamento (${check.rollTotal} vs CD ${dc}).`,
          gmSummary: `${participant.name} — ${check.breakdown} → ${
            check.success ? "SUCESSO: acampamento oculto (noite segura)." : "FALHA: proteção transferida à Patrulha."
          }`
        })
      );
    }
  }

  // --- 2. PATRULHA 2 TURNOS (Percepção vs CD configurável 13-15 ou ameaça) ---
  const patrolDc = Number.isFinite(Number(camp.patrolDc)) ? Math.round(Number(camp.patrolDc)) : 14;
  const patrolTurns = [
    { roleId: EXPEDITION_ROLE_IDS.PATROL_1, label: "Turno 1 (Noite)" },
    { roleId: EXPEDITION_ROLE_IDS.PATROL_2, label: "Turno 2 (Madrugada)" }
  ];
  const patrolOutcomes = [];
  for (const turn of patrolTurns) {
    const actorId = gmState.roles?.[turn.roleId] || "";
    const participant = actorId ? roster.byId[actorId] || null : null;
    const visibility = getRoleVisibility(gmState, turn.roleId);
    const aitusaAssisted = gmState.aitusaSupport === turn.roleId;

    if (!participant) {
      patrolOutcomes.push({ roleId: turn.roleId, label: turn.label, success: false, uncovered: true });
      roleResults.push(
        buildRoleResultRecord({
          roleId: turn.roleId,
          participant: null,
          visibility,
          aitusaAssisted: false,
          outcome: "failure",
          publicSummary: `${turn.label} ficou sem sentinela.`,
          gmSummary: `${turn.label}: DESCOBERTO (sem sentinela alocada — falha automática vs CD ${patrolDc}).`
        })
      );
      continue;
    }

    const modifiers = [{ label: "Percepção (SAB)", value: getParticipantRoleBonus(participant, turn.roleId) }];
    if (!participant.hasDarkvision && !camp.fireOrLightVisible) {
      modifiers.push({ label: "Sem Visão no Escuro / sem luz", value: NO_DARKVISION_NO_LIGHT_PATROL_PENALTY });
    }
    if (affinityTier.patrolMod !== 0) {
      modifiers.push({ label: `Afinidade (${affinityTier.label.split(" ")[0]})`, value: affinityTier.patrolMod });
    }
    if (participant.exhaustion > 0) {
      modifiers.push({ label: `Exaustão (${participant.exhaustion})`, value: -participant.exhaustion });
    }
    if (aitusaAssisted) {
      modifiers.push({ label: "Aitusa +2", value: AITUSA_SUPPORT_BONUS });
    }

    const check = await evaluateD20Check({ tag: turn.roleId, dc: patrolDc, modifiers, rollFn });
    patrolOutcomes.push({ roleId: turn.roleId, label: turn.label, success: check.success, uncovered: false });
    const aitusaNote = aitusaAssisted ? " (Aitusa +2)" : "";

    roleResults.push(
      buildRoleResultRecord({
        roleId: turn.roleId,
        participant,
        visibility,
        aitusaAssisted,
        outcome: check.success ? "success" : "failure",
        check,
        publicSummary: check.success
          ? `${participant.name}${aitusaNote} manteve a vigilância no ${turn.label} (${check.rollTotal} vs CD ${patrolDc}).`
          : `${participant.name}${aitusaNote} deixou escapar movimentos no ${turn.label} (${check.rollTotal} vs CD ${patrolDc}).`,
        gmSummary: `${participant.name} — ${check.breakdown} → ${check.success ? "SUCESSO" : "FALHA"}`
      })
    );
  }

  // --- CRUZAMENTO OFICIAL: CAMUFLAGEM × PATRULHA (3 DESFECHOS) ---
  const bothPatrolsPassed = patrolOutcomes.every(t => t.success);
  let campOutcomeId = CAMP_OUTCOMES.SAFE_NIGHT;
  if (!camoSuccess && bothPatrolsPassed) {
    campOutcomeId = CAMP_OUTCOMES.DETECTED_ENCOUNTER;
  } else if (!camoSuccess && !bothPatrolsPassed) {
    campOutcomeId = CAMP_OUTCOMES.AMBUSH_SURPRISE;
  }
  const campOutcomeMeta = CAMP_OUTCOME_META[campOutcomeId];
  const failedPatrolLabels = patrolOutcomes.filter(t => !t.success).map(t => t.label);

  if (campOutcomeId === CAMP_OUTCOMES.AMBUSH_SURPRISE) {
    for (const p of roster.participants) {
      actorMutations.push({ actorId: p.id, exhaustionDelta: 1 });
    }
    gmAlerts.push(
      `EMBOSCADA COM SURPRESA (${failedPatrolLabels.join(" e ")})! Descanso Longo cancelado e +1 Exaustão aplicada a todo o grupo.`
    );
    publicAlerts.push("Emboscada com Surpresa durante a noite! Descanso Longo interrompido e +1 Exaustão aplicada ao grupo.");
  } else if (campOutcomeId === CAMP_OUTCOMES.DETECTED_ENCOUNTER) {
    gmAlerts.push("Encontro detectado pela Patrulha (sem Surpresa): após repelir a ameaça, o grupo preserva o Descanso Longo.");
  }

  // --- 3A. PROCURAR ALIMENTOS: CAÇAR ---
  let predatorAlert = false;
  let huntMeta = null;
  {
    const roleId = EXPEDITION_ROLE_IDS.HUNT;
    const actorId = gmState.roles?.[roleId] || "";
    const participant = actorId ? roster.byId[actorId] || null : null;
    if (participant) {
      const visibility = getRoleVisibility(gmState, roleId);
      const aitusaAssisted = gmState.aitusaSupport === roleId;
      const dc = route.coords.length > 0 ? route.worstHuntDc : 12;

      const modifiers = [{ label: "Sobrevivência (SAB)", value: getParticipantRoleBonus(participant, roleId) }];
      if (route.hasBurnedBiome) {
        modifiers.push({ label: "Terras Queimadas", value: BURNED_FOOD_PENALTY });
      }
      if (affinityTier.foodMod !== 0) {
        modifiers.push({ label: `Afinidade (${affinityTier.label.split(" ")[0]})`, value: affinityTier.foodMod });
      }
      if (participant.exhaustion > 0) {
        modifiers.push({ label: `Exaustão (${participant.exhaustion})`, value: -participant.exhaustion });
      }
      if (aitusaAssisted) {
        modifiers.push({ label: "Aitusa +2", value: AITUSA_SUPPORT_BONUS });
      }

      const check = await evaluateD20Check({ tag: roleId, dc, modifiers, rollFn });
      const predatorD6 = await rollDie(6, { tag: "hunt_predator_d6" }, { rollFn });
      const failedBy5Plus = !check.success && check.margin <= -5;
      predatorAlert = failedBy5Plus || predatorD6 === 1;

      let meatProduced = 0;
      let meatD4 = null;
      let bonusMeat = 0;
      if (check.success) {
        meatD4 = await rollDie(4, { tag: "hunt_meat_d4" }, { rollFn });
        const baseMeat = Math.max(2, meatD4 + Number(participant.abilities?.wis ?? 0));
        bonusMeat = check.margin >= 5 ? 2 : 0;
        meatProduced = baseMeat + bonusMeat;
        supplyDelta.meatRations += meatProduced;
      }

      huntMeta = { meatProduced, meatD4, bonusMeat, predatorD6, failedBy5Plus, predatorAlert };
      const aitusaNote = aitusaAssisted ? " (Aitusa +2)" : "";
      const predSuffix = predatorAlert
        ? ` ⚠ ALERTA DE PREDADOR (${failedBy5Plus ? "falha por 5+" : "1 em 1d6"})!`
        : "";

      if (predatorAlert) {
        gmAlerts.push(`Caça atraiu um PREDADOR (${failedBy5Plus ? "falha por 5+" : `1d6 = ${predatorD6}`}) — encontro extra!`);
        if (visibility === ROLE_VISIBILITY.PUBLIC) {
          publicAlerts.push("Alerta durante a Caça: um predador foi atraído para o rastro do caçador!");
        }
      }

      roleResults.push(
        buildRoleResultRecord({
          roleId,
          participant,
          visibility,
          aitusaAssisted,
          outcome: check.success ? "success" : "failure",
          check,
          publicSummary: check.success
            ? `${participant.name}${aitusaNote} caçou +${meatProduced} ração(ões) de carne fresca${bonusMeat > 0 ? " (inclui +2 por margem ≥5)" : ""} (${check.rollTotal} vs CD ${dc}).${predatorAlert ? " Um predador apareceu!" : ""}`
            : `${participant.name}${aitusaNote} voltou sem caça (${check.rollTotal} vs CD ${dc}).${predatorAlert ? " Um predador apareceu!" : ""}`,
          gmSummary: `${participant.name} — ${check.breakdown} → ${
            check.success
              ? `SUCESSO: 1d4 (${meatD4}) + SAB (${formatSigned(participant.abilities?.wis ?? 0)}) mín. 2${bonusMeat ? " +2 margem≥5" : ""} = +${meatProduced} carnes`
              : "FALHA: 0 carnes"
          } · Risco predador 1d6=${predatorD6}${predSuffix}`,
          extra: { huntMeta }
        })
      );
    }
  }

  // --- 3B. PROCURAR ALIMENTOS: COLETAR ---
  let gatherMeta = null;
  {
    const roleId = EXPEDITION_ROLE_IDS.GATHER;
    const actorId = gmState.roles?.[roleId] || "";
    const participant = actorId ? roster.byId[actorId] || null : null;
    if (participant) {
      const visibility = getRoleVisibility(gmState, roleId);
      const aitusaAssisted = gmState.aitusaSupport === roleId;
      const dc = route.coords.length > 0 ? route.worstGatherDc : 11;

      const modifiers = [{ label: "Natureza/Herbalismo", value: getParticipantRoleBonus(participant, roleId) }];
      if (route.hasBurnedBiome) {
        modifiers.push({ label: "Terras Queimadas", value: BURNED_FOOD_PENALTY });
      }
      if (affinityTier.foodMod !== 0) {
        modifiers.push({ label: `Afinidade (${affinityTier.label.split(" ")[0]})`, value: affinityTier.foodMod });
      }
      if (participant.exhaustion > 0) {
        modifiers.push({ label: `Exaustão (${participant.exhaustion})`, value: -participant.exhaustion });
      }
      if (aitusaAssisted) {
        modifiers.push({ label: "Aitusa +2", value: AITUSA_SUPPORT_BONUS });
      }

      const check = await evaluateD20Check({ tag: roleId, dc, modifiers, rollFn });
      let vegProduced = 0;
      let waterProduced = 0;
      let feyHerbs = 0;
      let d4 = null;

      if (check.success) {
        d4 = await rollDie(4, { tag: "gather_veg_d4" }, { rollFn });
        vegProduced = d4 + 2;
        waterProduced = vegProduced;
        feyHerbs = check.margin >= 5 ? 1 : 0;
        supplyDelta.plantRations += vegProduced;
        supplyDelta.water += waterProduced;
        supplyDelta.feyHerbs += feyHerbs;
      }

      gatherMeta = { vegProduced, waterProduced, feyHerbs, d4 };
      const aitusaNote = aitusaAssisted ? " (Aitusa +2)" : "";

      roleResults.push(
        buildRoleResultRecord({
          roleId,
          participant,
          visibility,
          aitusaAssisted,
          outcome: check.success ? "success" : "failure",
          check,
          publicSummary: check.success
            ? `${participant.name}${aitusaNote} coletou +${vegProduced} rações vegetais e água limpa${feyHerbs ? " + 1 Erva Feérica (margem ≥5)" : ""} (${check.rollTotal} vs CD ${dc}).`
            : `${participant.name}${aitusaNote} não encontrou frutos ou água limpa suficientes (${check.rollTotal} vs CD ${dc}).`,
          gmSummary: `${participant.name} — ${check.breakdown} → ${
            check.success
              ? `SUCESSO: 1d4 (${d4}) + 2 = +${vegProduced} vegetais, +${waterProduced} água${feyHerbs ? ", +1 Erva Feérica!" : ""}`
              : "FALHA: 0 coletados"
          }`,
          extra: { gatherMeta }
        })
      );
    }
  }

  // --- 4. VIGÍLIA ARCANA (Zonas Ley 3+) ---
  let vigilSuccess = route.highestLeyLevel < 3;
  let vigilSlotSpentBy = null;
  let ley5BlockedLongRest = false;
  let nextMorningPenalty = 0;
  const ley3FailedIds = new Set();

  {
    const roleId = EXPEDITION_ROLE_IDS.ARCANE_VIGIL;
    const actorId = gmState.roles?.[roleId] || "";
    const participant = actorId ? roster.byId[actorId] || null : null;
    const visibility = getRoleVisibility(gmState, roleId);
    const aitusaAssisted = gmState.aitusaSupport === roleId;

    if (route.highestLeyLevel < 3) {
      if (participant) {
        const msg = `${participant.name}: Zona Ley ${route.highestLeyLevel} (< 3) — Vigília Arcana dispensada (nenhum slot gasto).`;
        roleResults.push(
          buildRoleResultRecord({
            roleId,
            participant,
            visibility,
            aitusaAssisted,
            outcome: "exempt",
            publicSummary: `${participant.name}: Vigília Arcana dispensada nesta noite (nenhum slot gasto).`,
            gmSummary: msg
          })
        );
      }
    } else {
      const dc = 10 + 2 * route.highestLeyLevel; // 16 / 18 / 20
      if (!participant) {
        vigilSuccess = false;
        roleResults.push(
          buildRoleResultRecord({
            roleId,
            participant: null,
            visibility,
            aitusaAssisted: false,
            outcome: "failure",
            publicSummary: "Ninguém assumiu a Vigília Arcana nesta noite.",
            gmSummary: `Zona Ley ${route.highestLeyLevel} (CD ${dc}) sem Vigília Arcana — efeitos noturnos da Ley ativados!`
          })
        );
      } else {
        const modifiers = [{ label: "Arcanismo", value: getParticipantRoleBonus(participant, roleId) }];
        let slotNote = "";
        if (camp.vigilSpendSlot) {
          if (participant.spell1Value > 0) {
            modifiers.push({ label: "Slot 1º Círculo", value: VIGIL_SPELL_SLOT_BONUS });
            actorMutations.push({ actorId: participant.id, spell1Delta: -1 });
            vigilSlotSpentBy = { actorId: participant.id, actorName: participant.name, kind: "spell1" };
            slotNote = " (gastou 1 slot de 1º círculo: +3)";
          } else if (participant.pactValue > 0) {
            modifiers.push({ label: "Slot de Pacto", value: VIGIL_SPELL_SLOT_BONUS });
            actorMutations.push({ actorId: participant.id, pactDelta: -1 });
            vigilSlotSpentBy = { actorId: participant.id, actorName: participant.name, kind: "pact" };
            slotNote = " (gastou 1 slot de Pacto: +3)";
          } else {
            slotNote = " (sem slot de 1º círculo disponível)";
          }
        }
        if (participant.exhaustion > 0) {
          modifiers.push({ label: `Exaustão (${participant.exhaustion})`, value: -participant.exhaustion });
        }
        if (aitusaAssisted) {
          modifiers.push({ label: "Aitusa +2", value: AITUSA_SUPPORT_BONUS });
        }

        const check = await evaluateD20Check({ tag: roleId, dc, modifiers, rollFn });
        vigilSuccess = check.success;
        const aitusaNote = aitusaAssisted ? " (Aitusa +2)" : "";

        roleResults.push(
          buildRoleResultRecord({
            roleId,
            participant,
            visibility,
            aitusaAssisted,
            outcome: check.success ? "success" : "failure",
            check,
            publicSummary: check.success
              ? `${participant.name}${aitusaNote} estabilizou a Vigília Arcana${slotNote} (${check.rollTotal} vs CD ${dc}): acampamento protegido contra a turbulência mágica.`
              : `${participant.name}${aitusaNote} falhou na Vigília Arcana${slotNote} (${check.rollTotal} vs CD ${dc}): efeitos noturnos das Linhas Ley atingem o acampamento!`,
            gmSummary: `${participant.name} — ${check.breakdown} → ${
              check.success ? "SUCESSO: efeitos noturnos da Ley anulados." : `FALHA: efeitos noturnos Ley Nível ${route.highestLeyLevel} ativados!`
            }`
          })
        );
      }

      // Apply Ley 3 / 4 / 5 night consequences if Vigil failed or was absent
      if (!vigilSuccess) {
        if (route.highestLeyLevel === 3) {
          const failedNames = [];
          for (const p of roster.participants) {
            const wisCheck = await evaluateD20Check({
              tag: `ley3_nightmare_${p.id}`,
              dc: 13,
              modifiers: [
                { label: "TR SAB", value: p.saves?.wis ?? 0 },
                ...(p.exhaustion > 0 ? [{ label: `Exaustão (${p.exhaustion})`, value: -p.exhaustion }] : [])
              ],
              rollFn
            });
            if (!wisCheck.success) {
              ley3FailedIds.add(p.id);
              failedNames.push(`${p.shortName} (${wisCheck.rollTotal} vs CD 13)`);
            }
          }
          if (failedNames.length > 0) {
            nextMorningPenalty = -1;
            const msg = `Pesadelos Feéricos (Ley 3): ${failedNames.join(", ")} falharam no TR SAB CD 13 (não removem Exaustão e sofrem -1 na Manhã).`;
            gmAlerts.push(msg);
            publicAlerts.push(`Pesadelos Feéricos atingiram ${failedNames.map(x => x.split(" ")[0]).join(", ")} (-1 nos testes da Manhã).`);
          }
        } else if (route.highestLeyLevel === 4) {
          const drained = [];
          for (const p of roster.participants) {
            const wisCheck = await evaluateD20Check({
              tag: `ley4_drain_${p.id}`,
              dc: 15,
              modifiers: [
                { label: "TR SAB", value: p.saves?.wis ?? 0 },
                ...(p.exhaustion > 0 ? [{ label: `Exaustão (${p.exhaustion})`, value: -p.exhaustion }] : [])
              ],
              rollFn
            });
            if (!wisCheck.success) {
              const alreadySpentSpell1 = vigilSlotSpentBy?.actorId === p.id && vigilSlotSpentBy.kind === "spell1" ? 1 : 0;
              const alreadySpentPact = vigilSlotSpentBy?.actorId === p.id && vigilSlotSpentBy.kind === "pact" ? 1 : 0;
              if (p.spell1Value - alreadySpentSpell1 > 0) {
                actorMutations.push({ actorId: p.id, spell1Delta: -1 });
                drained.push(`${p.shortName} (-1 slot 1º círculo)`);
              } else if (p.pactValue - alreadySpentPact > 0) {
                actorMutations.push({ actorId: p.id, pactDelta: -1 });
                drained.push(`${p.shortName} (-1 slot de Pacto)`);
              } else {
                actorMutations.push({ actorId: p.id, exhaustionDelta: 1 });
                drained.push(`${p.shortName} (+1 Exaustão)`);
              }
            }
          }
          if (drained.length > 0) {
            const msg = `Tempestade Ley (Ley 4 — TR SAB CD 15): drenagem em ${drained.join(", ")}.`;
            gmAlerts.push(msg);
            publicAlerts.push(`Drenagem Arcana noturna afetou: ${drained.join(", ")}.`);
          }
        } else if (route.highestLeyLevel >= 5) {
          ley5BlockedLongRest = true;
          gmAlerts.push("Confusão Extrema (Ley 5 — Labirinto Vivo): sem Vigília Arcana, é impossível completar Descanso Longo!");
          publicAlerts.push("A distorção mágica impediu o grupo de completar o Descanso Longo nesta noite.");
        }
      }
    }
  }

  // --- 5. CONSUMO DIÁRIO DE SUPRIMENTOS & PRIVAÇÃO ---
  const eatingHumanoids = roster.participants.filter(p => !p.hasDeathlessNature);
  const humanoidFoodNeed = eatingHumanoids.length;
  const waterMultiplier = route.hasSummerBiome && weather.id === "severe" ? 2 : 1;
  const humanoidWaterNeed = humanoidFoodNeed * waterMultiplier;
  const aitusaMeatNeed = roster.aitusa ? 2 : 0;

  const availVeg = Math.max(0, (gmState.supplies?.plantRations ?? 0) + supplyDelta.plantRations);
  const availMeat = Math.max(0, (gmState.supplies?.meatRations ?? 0) + supplyDelta.meatRations);
  const availWater = Math.max(0, (gmState.supplies?.water ?? 0) + supplyDelta.water);

  // Aitusa eats fresh meat first
  const meatUsedAitusa = Math.min(availMeat, aitusaMeatNeed);
  const remainingMeat = availMeat - meatUsedAitusa;
  const aitusaDeficit = aitusaMeatNeed - meatUsedAitusa;

  // Humanoids eat plant rations first, then leftover meat if needed
  const vegUsedHumanoids = Math.min(availVeg, humanoidFoodNeed);
  const remainingFoodNeed = humanoidFoodNeed - vegUsedHumanoids;
  const meatUsedHumanoids = Math.min(remainingMeat, remainingFoodNeed);
  const foodDeficit = remainingFoodNeed - meatUsedHumanoids;

  const waterUsed = Math.min(availWater, humanoidWaterNeed);
  const waterDeficit = humanoidWaterNeed - waterUsed;

  // Net supplyDelta = gains - consumption
  supplyDelta.plantRations -= vegUsedHumanoids;
  supplyDelta.meatRations -= meatUsedAitusa + meatUsedHumanoids;
  supplyDelta.water -= waterUsed;

  let nextDaysWithoutFood = 0;
  let foodDeprivedDay1 = false;
  if (foodDeficit > 0) {
    nextDaysWithoutFood = (gmState.daysWithoutFood || 0) + 1;
    if (nextDaysWithoutFood === 1) {
      foodDeprivedDay1 = true;
      publicAlerts.push(`Privação de comida (1º dia — faltaram ${foodDeficit} ração(ões)): o Descanso Longo não remove Exaustão.`);
    } else {
      for (const p of eatingHumanoids) {
        actorMutations.push({ actorId: p.id, exhaustionDelta: 1 });
      }
      publicAlerts.push(`Privação de comida (${nextDaysWithoutFood}º dia): +1 Exaustão aplicada aos humanoides sem alimento.`);
    }
  }
  if (waterDeficit > 0) {
    const thirstExh = waterMultiplier > 1 ? 2 : 1;
    for (const p of eatingHumanoids) {
      actorMutations.push({ actorId: p.id, exhaustionDelta: thirstExh });
    }
    publicAlerts.push(`Privação de água (faltaram ${waterDeficit} unidade(s)): +${thirstExh} Exaustão aplicada.`);
  }
  if (aitusaDeficit > 0) {
    publicAlerts.push(`Aitusa ficou sem ${aitusaDeficit} ração(ões) de carne fresca hoje (Dragon's Food).`);
  }
  if (route.hasWinterBiome && !camp.fireOrLightVisible) {
    gmAlerts.push("Bosques Gelados sem fogueira: verifique proteção térmica/mágica sob risco de Exaustão por frio severo.");
  }

  const supplyLine = `Consumo diário: -${vegUsedHumanoids} veg, -${meatUsedAitusa + meatUsedHumanoids} carne${
    roster.aitusa ? " (incl. Aitusa)" : ""
  }, -${waterUsed} água${waterMultiplier > 1 ? " (calor extremo 2×)" : ""}${
    supplyDelta.feyHerbs > 0 ? ` · +${supplyDelta.feyHerbs} Erva Feérica` : ""
  }.`;

  // --- 6. MARCHA FORÇADA (> metade do dia) & DESCANSO LONGO ---
  if ((gmState.marchedPjToday || 0) > DAILY_PJ_POOL / 2) {
    const marchFailed = [];
    for (const p of roster.participants) {
      const conCheck = await evaluateD20Check({
        tag: `forced_march_con_${p.id}`,
        dc: MARCH_FORCED_CON_DC,
        modifiers: [
          { label: "TR CON", value: p.saves?.con ?? 0 },
          ...(p.exhaustion > 0 ? [{ label: `Exaustão (${p.exhaustion})`, value: -p.exhaustion }] : [])
        ],
        rollFn
      });
      if (!conCheck.success) {
        actorMutations.push({ actorId: p.id, exhaustionDelta: 1 });
        marchFailed.push(`${p.shortName} (${conCheck.rollTotal} vs CD ${MARCH_FORCED_CON_DC})`);
      }
    }
    if (marchFailed.length > 0) {
      publicAlerts.push(`Marcha forçada (> metade do dia — TR CON CD ${MARCH_FORCED_CON_DC}): +1 Exaustão em ${marchFailed.join(", ")}.`);
    }
  }

  const longRestCompleted = campOutcomeId !== CAMP_OUTCOMES.AMBUSH_SURPRISE && !ley5BlockedLongRest;
  const exhaustionRecoveredNames = [];
  if (longRestCompleted && !foodDeprivedDay1 && foodDeficit === 0 && waterDeficit === 0) {
    for (const p of roster.participants) {
      if (p.exhaustion > 0 && !ley3FailedIds.has(p.id)) {
        actorMutations.push({ actorId: p.id, exhaustionDelta: -1 });
        exhaustionRecoveredNames.push(p.shortName);
      }
    }
  }

  const longRestLabel = longRestCompleted
    ? exhaustionRecoveredNames.length > 0
      ? `Descanso Longo concluído (-1 Exaustão: ${exhaustionRecoveredNames.join(", ")}).`
      : "Descanso Longo concluído."
    : "Descanso Longo CANCELADO nesta noite.";

  // --- 7. TESTE DIÁRIO DA PRAGA ARCANA (REQ-5 AC4) ---
  const plagueRows = [];
  const dormant = isPlagueDormant(g);
  if (dormant) {
    publicAlerts.push("Praga Arcana em dormência (ambiente seguro): testes diários suspensos.");
  } else {
    for (const p of roster.participants) {
      const pl = p.plague;
      if (!pl || !pl.infected) continue;

      if (pl.role === "altarion") {
        plagueRows.push({
          actorId: p.id,
          actorName: p.name,
          role: "altarion",
          exempt: true,
          success: null,
          rollTotal: null,
          dc: null,
          prevEc: pl.ec,
          nextEc: pl.ec,
          note: `Imune à infecção natural (Armazenados: ${pl.storedEC}, Limite Seguro: ${pl.safeLimit}, EC Efetivo: ${pl.effectiveEC}).`
        });
        continue;
      }

      if (!pl.isNaturalBearer) continue;

      const dc = pl.dc;
      const modifiers = [{ label: "TR CON", value: p.saves?.con ?? 0 }];
      if (p.exhaustion > 0) {
        modifiers.push({ label: `Exaustão (${p.exhaustion})`, value: -p.exhaustion });
      }
      const conCheck = await evaluateD20Check({ tag: `plague_con_${p.id}`, dc, modifiers, rollFn });
      const nextEc = conCheck.success ? pl.ec : Math.min(6, pl.ec + 1);
      if (!conCheck.success && nextEc > pl.ec) {
        actorMutations.push({ actorId: p.id, plagueEcDelta: 1 });
      }

      const hints = [];
      if (!conCheck.success) {
        if (pl.role === "parva") hints.push("Pode acionar O Dízimo Arcano (Persuasão)");
        if (pl.role === "flinn") hints.push("Pode usar Portent (Reescrever o Destino) + Undo");
        if (pl.role === "kyrion") hints.push("TR de Sabedoria do ???? aplicável");
      }
      if (nextEc >= 6) {
        hints.push("⚠ EC 6 Terminal: TR CON CD 15 pós-Descanso Longo (8d6 Força)");
      }

      plagueRows.push({
        actorId: p.id,
        actorName: p.name,
        role: pl.role,
        exempt: false,
        success: conCheck.success,
        d20: conCheck.d20,
        rollTotal: conCheck.rollTotal,
        dc,
        prevEc: pl.ec,
        nextEc,
        breakdown: conCheck.breakdown,
        note: conCheck.success
          ? `Resistiu (${conCheck.rollTotal} vs CD ${dc}) — manteve EC ${pl.ec}.`
          : `Falhou (${conCheck.rollTotal} vs CD ${dc}) — EC ${pl.ec} → EC ${nextEc}.${hints.length ? ` (${hints.join("; ")})` : ""}`
      });
    }
  }

  const nextTime = computeNextExpeditionTimeState(gmState, {
    action: EXPEDITION_ACTION_IDS.CAMP,
    pjCost: 0
  });

  const plagueFailedCount = plagueRows.filter(r => !r.exempt && r.success === false).length;
  const publicSummary = `Acampamento encerrado (${longRestLabel})${
    plagueFailedCount > 0 ? ` · Praga Arcana: ${plagueFailedCount} falha(s).` : ""
  } Avançou para o Dia ${nextTime.day} — Manhã.`;

  const gmSummary = `${campOutcomeMeta.label} · ${longRestLabel} ${supplyLine} [Hex: ${
    route.coords[0] || "—"
  } · Ley ${route.highestLeyLevel} · Clima: ${weather.shortLabel} · Afinidade: ${affinityTier.label} (${gmState.gmConfig.affinity})]`;

  return {
    action: EXPEDITION_ACTION_IDS.CAMP,
    pjCost: 0,
    nextTimeState: nextTime,
    clearTraversedHexes: true,
    clearAssignments: true,
    hexUpdates: {},
    actorMutations,
    supplyDelta,
    nextTrackerPatch: {
      marchedPjToday: 0,
      daysWithoutFood: nextDaysWithoutFood,
      morningPenalty: nextMorningPenalty,
      hostileExtraPjAppliedDay: 0
    },
    publicSummary,
    gmSummary,
    roleResults,
    publicExtras: {
      alerts: publicAlerts,
      supplyLine,
      plagueRows,
      longRestLabel
    },
    gmExtras: {
      routeCoords: route.coords,
      weatherId: weather.id,
      affinity: gmState.gmConfig.affinity,
      affinityLabel: affinityTier.label,
      highestLeyLevel: route.highestLeyLevel,
      campOutcome: {
        id: campOutcomeId,
        label: campOutcomeMeta.label,
        summary: campOutcomeMeta.summary,
        camoSuccess,
        patrolOutcomes,
        longRestCompleted
      },
      predatorAlert,
      huntMeta,
      gatherMeta,
      vigilSuccess,
      vigilSlotSpentBy,
      supplySummary: {
        humanoidFoodNeed,
        humanoidWaterNeed,
        aitusaMeatNeed,
        vegUsedHumanoids,
        meatUsedAitusa,
        meatUsedHumanoids,
        waterUsed,
        foodDeficit,
        waterDeficit,
        aitusaDeficit
      },
      plagueRows,
      gmAlerts
    }
  };
}

/* -------------------------------------------- */
/*  Main Registered Engine Entrypoint           */
/* -------------------------------------------- */

/**
 * Full Eldalore Auto-Resolution Engine plug-in for `registerExpeditionResolutionEngine`.
 */
export async function runEldaloreResolutionEngine({
  gmState,
  roster,
  gmHexMap = {},
  publicHexStates = {},
  g = globalThis.game,
  extraOptions = {}
} = {}) {
  const action = gmState?.action || EXPEDITION_ACTION_IDS.TRAVEL;
  const rollFn = typeof extraOptions?.rollFn === "function" ? extraOptions.rollFn : null;
  const weather = getWeatherPreset(gmState?.gmConfig?.weather);
  const affinityTier = getAffinityTier(gmState?.gmConfig?.affinity);
  const route = computeRouteMetricsForGm({
    action,
    currentHexCoord: gmState?.gmConfig?.currentHexCoord,
    traversedHexCoords: gmState?.gmConfig?.traversedHexCoords,
    gmHexMap,
    publicHexStates
  });

  if (action === EXPEDITION_ACTION_IDS.CAMP) {
    return resolveCampAction({ gmState, roster, route, weather, affinityTier, g, rollFn });
  }

  return resolveDayOrSpecialAction({ gmState, roster, route, weather, affinityTier, action, rollFn });
}

/* -------------------------------------------- */
/*  Clean Separated Chat Cards (Public vs. GM)  */
/* -------------------------------------------- */

/**
 * Build strictly separated HTML chat cards:
 *  - `publicHtml`: derived ONLY from `sanitizePublicExpeditionSnapshot` (ZERO GM secrets,
 *    shows ONLY `"Rolagem enviada ao Mestre"` for every `"gm"` role).
 *  - `gmHtml`: whispered strictly to GMs, showing full stacked modifier breakdowns, 1d6 deviation,
 *    Wild Magic risk, Camouflage × Patrol matrix, predator alerts, and Arcane Plague table.
 */
export function buildExpeditionChatCardsHtml({ gmState, entry, sceneName = "" } = {}) {
  if (!entry?.result) return { publicHtml: "", gmHtml: "" };
  const pubSnap = sanitizePublicExpeditionSnapshot(gmState || { lastResult: entry.result }, gmState?.sceneId || "");
  const pubRes = pubSnap.lastResult;
  const gmRes = entry.result;
  const periodLabel = EXPEDITION_PERIOD_META[gmRes.period]?.label || gmRes.period;

  // 1. PUBLIC CARD (STRICTLY SANITIZED)
  const pubRoleRows = (pubRes?.roleResults || [])
    .map(r => {
      if (r.visibility === ROLE_VISIBILITY.GM) {
        return `<li><strong>${escapeHtml(r.label)}</strong> (${escapeHtml(r.actorName || "—")}): <em>${escapeHtml(r.secretNotice || SECRET_ROLL_NOTICE_PT)}</em></li>`;
      }
      return `<li><strong>${escapeHtml(r.label)}</strong>: ${escapeHtml(r.summary || "")}</li>`;
    })
    .join("");

  const pubExtras = pubRes?.publicExtras || {};
  const pubAlertsHtml = (pubExtras.alerts || [])
    .map(a => `<p class="coria-exp-chat-alert">${escapeHtml(a)}</p>`)
    .join("");
  const pubPlagueHtml = (pubExtras.plagueRows || []).length
    ? `<div class="coria-exp-chat-sub"><strong>Praga Arcana Diária:</strong><ul>${pubExtras.plagueRows
        .map(row => `<li><strong>${escapeHtml(row.actorName)}</strong>: ${escapeHtml(row.note)}</li>`)
        .join("")}</ul></div>`
    : "";

  const publicHtml = `
    <div class="coria-chat-card chat-arcane coria-exp-chat-card">
      <div class="coria-chat-header"><i class="fas fa-compass"></i> Expedição — Dia ${pubRes.day} · ${escapeHtml(periodLabel)} · ${escapeHtml(pubRes.actionLabel)}</div>
      <div class="coria-chat-body">
        <p>${escapeHtml(pubRes.publicSummary)}</p>
        ${pubRoleRows ? `<ul>${pubRoleRows}</ul>` : ""}
        ${pubExtras.supplyLine ? `<p>${escapeHtml(pubExtras.supplyLine)}</p>` : ""}
        ${pubAlertsHtml}
        ${pubPlagueHtml}
      </div>
    </div>
  `.trim();

  // 2. GM-ONLY WHISPER CARD (FULL TRANSPARENCY)
  const gmRoleRows = (gmRes.roleResults || [])
    .map(r => `<li><strong>${escapeHtml(r.label)}</strong>${r.visibility === ROLE_VISIBILITY.GM ? " [Sigiloso]" : ""}: ${escapeHtml(r.gmSummary || r.publicSummary || "")}</li>`)
    .join("");
  const gmExtras = gmRes.gmExtras || {};
  const gmAlertsHtml = (gmExtras.gmAlerts || [])
    .map(a => `<p class="coria-exp-chat-alert">${escapeHtml(a)}</p>`)
    .join("");
  const gmWildHtml = gmExtras.wildMagicSummary
    ? `<p><strong>Magia Selvagem:</strong> ${escapeHtml(gmExtras.wildMagicSummary.before.wildMagicRange)} → <strong>${escapeHtml(gmExtras.wildMagicSummary.after.wildMagicRange)}</strong>${gmExtras.wildMagicSummary.calmed ? " (Acalmada -2 níveis)" : ""}</p>`
    : "";
  const gmCampHtml = gmExtras.campOutcome
    ? `<p><strong>Acampamento:</strong> ${escapeHtml(gmExtras.campOutcome.label)} — ${escapeHtml(gmExtras.campOutcome.summary)}</p>`
    : "";

  const gmHtml = `
    <div class="coria-chat-card chat-shadow coria-exp-chat-card is-gm-only">
      <div class="coria-chat-header"><i class="fas fa-user-secret"></i> Relatório do Mestre — ${escapeHtml(sceneName || "Eldalore")} · Dia ${gmRes.day} (${escapeHtml(periodLabel)})</div>
      <div class="coria-chat-body">
        <p>${escapeHtml(gmRes.gmSummary)}</p>
        ${gmRoleRows ? `<ul>${gmRoleRows}</ul>` : ""}
        ${gmWildHtml}
        ${gmCampHtml}
        ${gmAlertsHtml}
      </div>
    </div>
  `.trim();

  return { publicHtml, gmHtml };
}

/**
 * Emit separated Public + GM Whisper chat messages if `ChatMessage.create` is available.
 * Never throws or blocks resolution if chat is unavailable.
 */
export async function emitExpeditionChatReports({ scene, gmState, entry, g = globalThis.game } = {}) {
  const ChatMsg = globalThis.ChatMessage;
  if (!ChatMsg || typeof ChatMsg.create !== "function" || !entry?.result) return false;
  try {
    const { publicHtml, gmHtml } = buildExpeditionChatCardsHtml({
      gmState,
      entry,
      sceneName: scene?.name || ""
    });
    const gmIds =
      typeof ChatMsg.getWhisperRecipients === "function"
        ? ChatMsg.getWhisperRecipients("GM").map(u => u.id || u)
        : Array.from(g?.users || [])
            .filter(u => u?.isGM && u.id)
            .map(u => u.id);

    await ChatMsg.create({
      content: publicHtml,
      speaker: { alias: "Expedição de Eldalore" },
      flags: { [MODULE_ID]: { expeditionReport: "public", resolutionId: entry.id } }
    });

    if (gmIds.length > 0) {
      await ChatMsg.create({
        content: gmHtml,
        whisper: gmIds,
        speaker: { alias: "Atlas do Mestre — Eldalore" },
        flags: { [MODULE_ID]: { expeditionReport: "gm", resolutionId: entry.id } }
      });
    }
    return true;
  } catch (err) {
    console.warn("[CoriaExpedition] Chat report warning:", err);
    return false;
  }
}

export { HEX_STATUS_LABELS_PT };
