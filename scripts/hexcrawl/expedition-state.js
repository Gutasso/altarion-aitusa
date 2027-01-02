/**
 * Coria Hexcrawl Expedition — Isolated Persistence, Period/PJ Engine & Transactional Undo Stack (REQ-6)
 *
 * Persistence Architecture (Strict Anti-Spoiler Isolation):
 *  1. GM-Only Complete State (`coriaExpeditionGmState` flag on the GM-only Atlas JournalEntry,
 *     `ownership.default = 0`): stores ALL secret GM config (current/traversed hexes, weather,
 *     Eldalore affinity, camp conditions, visibility toggles, complete GM results, and full LIFO
 *     transactional `undoStack` snapshots). NEVER readable by non-GM clients.
 *  2. Sanitized Public State (`coriaExpeditionPublicState` flag on the shared Player Notebook
 *     JournalEntry, `ownership.default = 2`): written ONLY through `sanitizePublicExpeditionSnapshot`
 *     so reloading/reconnecting players immediately restore public expedition state with ZERO spoilers.
 *  3. Live In-Memory Sync Cache: updated immediately on GM mutations and socket broadcasts (`< 1s` sync).
 *
 * Transactional Undo (`REQ-6`):
 *  - Every resolution captures an atomic `beforeSnapshot` BEFORE mutating anything:
 *      * Expedition time/PJ/supplies/assignments/gmConfig
 *      * Previous public Hex Map states (`status`, `thoroughlyExplored`) for every mutated coordinate
 *      * Previous actor sheet values (`exhaustion`, 1st-level spell slot / pact slot, `ArcanePlague` flags)
 *  - `undoLastResolution` pops the LIFO stack and reverts every mutation atomically, handling manual
 *    post-resolution edits gracefully and reporting clearly what was restored.
 */

import {
  AITUSA_SUPPORT_BONUS,
  computeRouteMetricsForGm,
  createDefaultExpeditionGmState,
  DAILY_PJ_POOL,
  EXPEDITION_ACTION_IDS,
  EXPEDITION_ACTIONS_BY_ID,
  EXPEDITION_GM_FLAG_KEY,
  EXPEDITION_PERIODS,
  EXPEDITION_PUBLIC_FLAG_KEY,
  EXPEDITION_ROLES_BY_ID,
  getAffinityTier,
  getRolesForAction,
  getWeatherPreset,
  MAX_EXPEDITION_HISTORY,
  MODULE_ID,
  MORNING_TURNOVER_MIN_PJ,
  NIGHT_TRAVEL_BONUS_PJ,
  ROLE_VISIBILITY,
  sanitizeExpeditionGmState,
  sanitizePublicExpeditionSnapshot,
  sanitizeSupplies,
  SECRET_ROLL_NOTICE_PT
} from "./expedition-constants.js";
import {
  collectExpeditionParticipants,
  findDefaultPassifloraActorId,
  getParticipantRoleBonus
} from "./expedition-participants.js";
import { sanitizePublicHexState } from "./hexcrawl-constants.js";
import { normalizeHexCoord } from "./hexcrawl-grid.js";
import {
  enqueueSceneWrite,
  ensureGmAtlasJournal,
  ensurePlayerNotebookJournal,
  getAllGmHexData,
  getGmAtlasJournal,
  getPlayerNotebookJournal,
  getPublicHexState,
  getPublicHexStates,
  setPublicHexStatesBatch
} from "./hexcrawl-storage.js";

const _liveGmStateCache = new Map(); // sceneId -> sanitized gmState
const _livePublicStateCache = new Map(); // sceneId -> sanitized publicSnapshot
let _registeredResolutionEngine = null;
let _registeredChatReporter = null;

function clonePlain(obj) {
  if (obj === null || obj === undefined) return obj;
  if (typeof structuredClone === "function") return structuredClone(obj);
  return JSON.parse(JSON.stringify(obj));
}

function readFlag(doc, key) {
  if (!doc) return undefined;
  if (typeof doc.getFlag === "function") {
    try {
      const v = doc.getFlag(MODULE_ID, key);
      if (v !== undefined) return v;
    } catch (_e) {
      // fallback
    }
  }
  return doc.flags?.[MODULE_ID]?.[key];
}

function makeResolutionId() {
  if (typeof globalThis.foundry?.utils?.randomID === "function") {
    return `exp_${globalThis.foundry.utils.randomID(10)}`;
  }
  return `exp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function findActorById(actorId, g = globalThis.game) {
  if (!actorId || !g?.actors) return null;
  if (typeof g.actors.get === "function") return g.actors.get(actorId) || null;
  if (Array.isArray(g.actors)) return g.actors.find(a => a?.id === actorId) || null;
  if (Array.isArray(g.actors.contents)) return g.actors.contents.find(a => a?.id === actorId) || null;
  return null;
}

export function resetExpeditionStateCachesForTests() {
  _liveGmStateCache.clear();
  _livePublicStateCache.clear();
  _registeredResolutionEngine = null;
  _registeredChatReporter = null;
}

/**
 * Plug-in hook for Part 2's full Eldalore auto-rolling resolution engine (`REQ-4` & `REQ-5`).
 */
export function registerExpeditionResolutionEngine(engineFn, { chatReporter = null } = {}) {
  _registeredResolutionEngine = typeof engineFn === "function" ? engineFn : null;
  _registeredChatReporter = typeof chatReporter === "function" ? chatReporter : null;
}

export function getRegisteredExpeditionResolutionEngine() {
  return _registeredResolutionEngine;
}

/* -------------------------------------------- */
/*  State Read / Write (Strict Isolation)       */
/* -------------------------------------------- */

/**
 * GM-ONLY: Read complete expedition state for `scene` (from cache or GM-only Atlas JournalEntry).
 * Non-GM clients ALWAYS receive `null`.
 */
export function getExpeditionGmState(scene, { g = globalThis.game } = {}) {
  if (!g?.user?.isGM || !scene?.id) return null;
  if (_liveGmStateCache.has(scene.id)) {
    return clonePlain(_liveGmStateCache.get(scene.id));
  }
  const atlas = getGmAtlasJournal(scene, { g });
  const persisted = atlas ? readFlag(atlas, EXPEDITION_GM_FLAG_KEY) : null;
  const state = persisted
    ? sanitizeExpeditionGmState(persisted, scene.id)
    : createDefaultExpeditionGmState(scene.id);

  if (!state.allyConfigInitialized) {
    const passifloraId = findDefaultPassifloraActorId(g);
    if (passifloraId && !state.allyActorIds.includes(passifloraId)) {
      state.allyActorIds.push(passifloraId);
    }
    state.allyConfigInitialized = true;
  }

  _liveGmStateCache.set(scene.id, clonePlain(state));
  _livePublicStateCache.set(scene.id, sanitizePublicExpeditionSnapshot(state, scene.id));
  return clonePlain(state);
}

/**
 * ALL CLIENTS: Read strictly sanitized public expedition state for `scene`.
 * On GM clients, derived directly from `getExpeditionGmState` via the allowlist sanitizer.
 * On non-GM clients, reads ONLY from the live sanitized cache or the Player Notebook JournalEntry.
 */
export function getExpeditionPublicState(scene, { g = globalThis.game } = {}) {
  if (!scene?.id) return sanitizePublicExpeditionSnapshot({}, "");
  if (g?.user?.isGM) {
    const gmState = getExpeditionGmState(scene, { g });
    return sanitizePublicExpeditionSnapshot(gmState, scene.id);
  }
  if (_livePublicStateCache.has(scene.id)) {
    return clonePlain(_livePublicStateCache.get(scene.id));
  }
  const notebook = getPlayerNotebookJournal(scene, { g });
  const persisted = notebook ? readFlag(notebook, EXPEDITION_PUBLIC_FLAG_KEY) : null;
  const clean = sanitizePublicExpeditionSnapshot(persisted || {}, scene.id);
  _livePublicStateCache.set(scene.id, clonePlain(clean));
  return clonePlain(clean);
}

/**
 * Update the non-GM live public cache upon receiving a GM socket broadcast.
 * Passes through `sanitizePublicExpeditionSnapshot` as defense-in-depth.
 */
export function applyIncomingPublicExpeditionSnapshot(sceneId, rawSnapshot) {
  const cleanSceneId = String(sceneId || rawSnapshot?.sceneId || "").trim();
  if (!cleanSceneId) return null;
  const clean = sanitizePublicExpeditionSnapshot(rawSnapshot, cleanSceneId);
  _livePublicStateCache.set(cleanSceneId, clonePlain(clean));
  return clean;
}

export function invalidateExpeditionCacheFromJournal(sceneId, { isGM = false } = {}) {
  if (!sceneId) return;
  if (isGM) _liveGmStateCache.delete(sceneId);
  _livePublicStateCache.delete(sceneId);
}

/**
 * GM-ONLY: Persist complete state to the GM-only Atlas JournalEntry AND persist the
 * strictly sanitized public snapshot to the Player Notebook JournalEntry.
 */
export async function saveExpeditionGmState(
  scene,
  nextState,
  { g = globalThis.game, JournalEntryClass = null, FolderClass = null } = {}
) {
  if (!g?.user?.isGM) {
    throw new Error("[CoriaExpedition] Apenas o Mestre pode persistir o estado da expedição.");
  }
  if (!scene?.id) {
    throw new Error("[CoriaExpedition] Cena inválida para persistência da expedição.");
  }

  return enqueueSceneWrite(scene.id, async () => {
    const cleanGm = sanitizeExpeditionGmState(
      { ...nextState, updatedAt: new Date().toISOString() },
      scene.id
    );
    const cleanPublic = sanitizePublicExpeditionSnapshot(cleanGm, scene.id);

    const atlas = await ensureGmAtlasJournal(scene, { g, JournalEntryClass, FolderClass });
    await atlas.update({
      [`flags.${MODULE_ID}.${EXPEDITION_GM_FLAG_KEY}`]: cleanGm
    });

    const notebook = await ensurePlayerNotebookJournal(scene, { g, JournalEntryClass, FolderClass });
    await notebook.update({
      [`flags.${MODULE_ID}.${EXPEDITION_PUBLIC_FLAG_KEY}`]: cleanPublic
    });

    _liveGmStateCache.set(scene.id, clonePlain(cleanGm));
    _livePublicStateCache.set(scene.id, clonePlain(cleanPublic));

    return { gmState: cleanGm, publicSnapshot: cleanPublic };
  });
}

/* -------------------------------------------- */
/*  Time & Journey Points (PJ) Calculation      */
/* -------------------------------------------- */

/**
 * Compute next Day, Period, PJ spent, and Night Travel Bonus after executing `action`.
 * Enforces Eldalore's canonical 9 PJ daily pool, Morning -> Afternoon turnover at 4–5 PJ spent,
 * Camp consuming remaining PJ and advancing to next Day Morning, and Night Travel adding +4 PJ.
 */
export function computeNextExpeditionTimeState(currentState, { action = null, pjCost = 0 } = {}) {
  const act = action || currentState.action || EXPEDITION_ACTION_IDS.TRAVEL;
  const pjBaseMax = Number(currentState.pjBaseMax ?? DAILY_PJ_POOL) || DAILY_PJ_POOL;
  let day = Number(currentState.day ?? 1) || 1;
  let period = currentState.period || EXPEDITION_PERIODS.MORNING;
  let nightTravelBonus = Number(currentState.nightTravelBonus ?? 0) || 0;
  let pjSpent = Number(currentState.pjSpent ?? 0) || 0;
  let pjDelta = 0;

  if (act === EXPEDITION_ACTION_IDS.CAMP) {
    const currentMax = pjBaseMax + nightTravelBonus;
    pjDelta = Math.max(0, currentMax - pjSpent);
    day += 1;
    period = EXPEDITION_PERIODS.MORNING;
    pjSpent = 0;
    nightTravelBonus = 0;
    return { day, period, pjBaseMax, pjSpent, nightTravelBonus, pjDelta };
  }

  if (act === EXPEDITION_ACTION_IDS.NIGHT_TRAVEL) {
    nightTravelBonus = Math.min(16, nightTravelBonus + NIGHT_TRAVEL_BONUS_PJ);
    const maxPj = pjBaseMax + nightTravelBonus;
    const cost = Math.max(0, Number(pjCost) || 0);
    const nextSpent = Math.min(maxPj, Math.round((pjSpent + cost) * 2) / 2);
    pjDelta = Number((nextSpent - pjSpent).toFixed(1));
    pjSpent = nextSpent;
    period = period === EXPEDITION_PERIODS.NIGHT ? EXPEDITION_PERIODS.DAWN : EXPEDITION_PERIODS.NIGHT;
    return { day, period, pjBaseMax, pjSpent, nightTravelBonus, pjDelta };
  }

  const maxPj = pjBaseMax + nightTravelBonus;
  const cost = Math.max(0, Number(pjCost) || 0);
  const nextSpent = Math.min(maxPj, Math.round((pjSpent + cost) * 2) / 2);
  pjDelta = Number((nextSpent - pjSpent).toFixed(1));
  pjSpent = nextSpent;

  // Canonical Morning -> Afternoon turnover at 4–5 PJ spent
  if (period === EXPEDITION_PERIODS.MORNING && pjSpent >= MORNING_TURNOVER_MIN_PJ) {
    period = EXPEDITION_PERIODS.AFTERNOON;
  }

  return { day, period, pjBaseMax, pjSpent, nightTravelBonus, pjDelta };
}

/* -------------------------------------------- */
/*  REQ-6: Transactional Snapshot & Undo Engine */
/* -------------------------------------------- */

function captureActorMutationBaseline(actor) {
  if (!actor) return null;
  const exhaustion = Number(actor.system?.attributes?.exhaustion ?? 0) || 0;
  const spell1Value =
    actor.system?.spells?.spell1 && actor.system.spells.spell1.value !== undefined
      ? Number(actor.system.spells.spell1.value)
      : null;
  const pactValue =
    actor.system?.spells?.pact && actor.system.spells.pact.value !== undefined
      ? Number(actor.system.spells.pact.value)
      : null;
  const plagueFlag = actor.flags?.[MODULE_ID]?.plague
    ? clonePlain(actor.flags[MODULE_ID].plague)
    : null;

  return {
    actorId: String(actor.id),
    actorName: String(actor.name || ""),
    exhaustion,
    spell1Value,
    pactValue,
    plagueFlag
  };
}

/**
 * Capture a complete, atomic pre-mutation snapshot BEFORE any resolution writes to the Scene,
 * Actors, or Expedition state.
 */
export function capturePreMutationSnapshot(
  scene,
  gmState,
  { hexCoordsToMutate = [], actorIdsToMutate = [], g = globalThis.game } = {}
) {
  const hexPublicStates = {};
  for (const rawCoord of hexCoordsToMutate || []) {
    const coord = normalizeHexCoord(rawCoord);
    if (!coord) continue;
    hexPublicStates[coord] = sanitizePublicHexState(getPublicHexState(scene, coord));
  }

  const actorStates = {};
  for (const rawId of actorIdsToMutate || []) {
    const actorId = String(rawId || "").trim();
    if (!actorId || actorStates[actorId]) continue;
    const actor = findActorById(actorId, g);
    if (!actor) continue;
    actorStates[actorId] = captureActorMutationBaseline(actor);
  }

  return {
    capturedAt: new Date().toISOString(),
    expedition: {
      day: gmState.day,
      period: gmState.period,
      pjBaseMax: gmState.pjBaseMax,
      pjSpent: gmState.pjSpent,
      nightTravelBonus: gmState.nightTravelBonus,
      marchedPjToday: gmState.marchedPjToday ?? 0,
      daysWithoutFood: gmState.daysWithoutFood ?? 0,
      morningPenalty: gmState.morningPenalty ?? 0,
      hostileExtraPjAppliedDay: gmState.hostileExtraPjAppliedDay ?? 0,
      action: gmState.action,
      roles: clonePlain(gmState.roles || {}),
      aitusaSupport: gmState.aitusaSupport || null,
      readyByParticipantId: clonePlain(gmState.readyByParticipantId || {}),
      supplies: clonePlain(gmState.supplies || {}),
      gmConfig: clonePlain(gmState.gmConfig || {})
    },
    hexPublicStates,
    actorStates
  };
}

function mergeActorMutations(actorMutations = []) {
  const byId = new Map();
  for (const raw of actorMutations || []) {
    const actorId = String(raw?.actorId || "").trim();
    if (!actorId) continue;
    const acc = byId.get(actorId) || { actorId };

    if (raw.exhaustion !== undefined && raw.exhaustion !== null) {
      acc.exhaustion = Number(raw.exhaustion);
      delete acc.exhaustionDelta;
    } else if (Number.isFinite(Number(raw.exhaustionDelta)) && Number(raw.exhaustionDelta) !== 0) {
      acc.exhaustionDelta = (acc.exhaustionDelta || 0) + Math.round(Number(raw.exhaustionDelta));
    }

    if (raw.spell1Value !== undefined && raw.spell1Value !== null) {
      acc.spell1Value = Number(raw.spell1Value);
      delete acc.spell1Delta;
    } else if (Number.isFinite(Number(raw.spell1Delta)) && Number(raw.spell1Delta) !== 0) {
      acc.spell1Delta = (acc.spell1Delta || 0) + Math.round(Number(raw.spell1Delta));
    }

    if (raw.pactValue !== undefined && raw.pactValue !== null) {
      acc.pactValue = Number(raw.pactValue);
      delete acc.pactDelta;
    } else if (Number.isFinite(Number(raw.pactDelta)) && Number(raw.pactDelta) !== 0) {
      acc.pactDelta = (acc.pactDelta || 0) + Math.round(Number(raw.pactDelta));
    }

    if (raw.plaguePatch && typeof raw.plaguePatch === "object") {
      acc.plaguePatch = { ...(acc.plaguePatch || {}), ...clonePlain(raw.plaguePatch) };
    } else if (Number.isFinite(Number(raw.plagueEcDelta)) && Number(raw.plagueEcDelta) !== 0) {
      acc.plagueEcDelta = (acc.plagueEcDelta || 0) + Math.round(Number(raw.plagueEcDelta));
      if (raw.isAltarionPlague) acc.isAltarionPlague = true;
    }

    byId.set(actorId, acc);
  }
  return Array.from(byId.values());
}

function buildActorUpdatePayloadFromMutation(actor, mutation, baseline) {
  const update = {};
  const appliedSummary = {};

  if (mutation.exhaustion !== undefined && mutation.exhaustion !== null) {
    const nextExh = Math.max(0, Math.min(10, Math.round(Number(mutation.exhaustion))));
    update["system.attributes.exhaustion"] = nextExh;
    appliedSummary.exhaustion = nextExh;
  } else if (Number.isFinite(Number(mutation.exhaustionDelta)) && Number(mutation.exhaustionDelta) !== 0) {
    const nextExh = Math.max(0, Math.min(10, baseline.exhaustion + Math.round(Number(mutation.exhaustionDelta))));
    update["system.attributes.exhaustion"] = nextExh;
    appliedSummary.exhaustion = nextExh;
  }

  if (mutation.spell1Value !== undefined && mutation.spell1Value !== null && baseline.spell1Value !== null) {
    const nextSlot = Math.max(0, Math.round(Number(mutation.spell1Value)));
    update["system.spells.spell1.value"] = nextSlot;
    appliedSummary.spell1Value = nextSlot;
  } else if (
    Number.isFinite(Number(mutation.spell1Delta)) &&
    Number(mutation.spell1Delta) !== 0 &&
    baseline.spell1Value !== null
  ) {
    const nextSlot = Math.max(0, baseline.spell1Value + Math.round(Number(mutation.spell1Delta)));
    update["system.spells.spell1.value"] = nextSlot;
    appliedSummary.spell1Value = nextSlot;
  }

  if (mutation.pactValue !== undefined && mutation.pactValue !== null && baseline.pactValue !== null) {
    const nextPact = Math.max(0, Math.round(Number(mutation.pactValue)));
    update["system.spells.pact.value"] = nextPact;
    appliedSummary.pactValue = nextPact;
  } else if (
    Number.isFinite(Number(mutation.pactDelta)) &&
    Number(mutation.pactDelta) !== 0 &&
    baseline.pactValue !== null
  ) {
    const nextPact = Math.max(0, baseline.pactValue + Math.round(Number(mutation.pactDelta)));
    update["system.spells.pact.value"] = nextPact;
    appliedSummary.pactValue = nextPact;
  }

  if (mutation.plaguePatch && typeof mutation.plaguePatch === "object") {
    const merged = { ...(baseline.plagueFlag || {}), ...clonePlain(mutation.plaguePatch) };
    update[`flags.${MODULE_ID}.plague`] = merged;
    appliedSummary.plagueFlag = merged;
  } else if (Number.isFinite(Number(mutation.plagueEcDelta)) && Number(mutation.plagueEcDelta) !== 0) {
    const curPlague = clonePlain(baseline.plagueFlag || {});
    const delta = Math.round(Number(mutation.plagueEcDelta));
    if (mutation.isAltarionPlague) {
      curPlague.storedEC = Math.max(0, (Number(curPlague.storedEC ?? 0) || 0) + delta);
    } else {
      const nextEc = Math.max(0, Math.min(6, (Number(curPlague.ec ?? 0) || 0) + delta));
      curPlague.ec = nextEc;
      curPlague.dc = Math.max(10, 10 + nextEc);
    }
    update[`flags.${MODULE_ID}.plague`] = curPlague;
    appliedSummary.plagueFlag = curPlague;
  }

  return { update, appliedSummary };
}

/**
 * GM-ONLY: Atomically commit a resolution plan onto the Scene, Actors, and Expedition state,
 * recording a full pre-mutation snapshot onto the LIFO Undo stack (`REQ-6`).
 */
export async function commitResolutionTransaction(
  scene,
  plan = {},
  { g = globalThis.game, JournalEntryClass = null, FolderClass = null } = {}
) {
  if (!g?.user?.isGM) {
    throw new Error("[CoriaExpedition] Apenas o Mestre pode confirmar resoluções de expedição.");
  }
  if (!scene?.id) {
    throw new Error("[CoriaExpedition] Cena inválida.");
  }

  const currentGm = getExpeditionGmState(scene, { g });
  const hexUpdates = plan.hexUpdates && typeof plan.hexUpdates === "object" ? plan.hexUpdates : {};
  const actorMutations = mergeActorMutations(Array.isArray(plan.actorMutations) ? plan.actorMutations : []);

  const hexCoordsToMutate = Object.keys(hexUpdates).map(normalizeHexCoord).filter(Boolean);
  const actorIdsToMutate = actorMutations.map(m => String(m?.actorId || "")).filter(Boolean);

  // 1. Capture complete BEFORE snapshot prior to mutating anything!
  const beforeSnapshot = capturePreMutationSnapshot(scene, currentGm, {
    hexCoordsToMutate,
    actorIdsToMutate,
    g
  });

  const appliedHexes = {};
  const appliedActorAfterStates = {};

  try {
    // 2. Apply Hex Map public status updates (Amarelo / Verde / Exploração Minuciosa)
    if (hexCoordsToMutate.length > 0) {
      const cleanHexBatch = {};
      for (const coord of hexCoordsToMutate) {
        const clean = sanitizePublicHexState(hexUpdates[coord]);
        cleanHexBatch[coord] = clean;
        appliedHexes[coord] = clean;
      }
      await setPublicHexStatesBatch(scene, cleanHexBatch, {
        mode: "merge",
        g,
        syncAtlasMirror: true
      });
    }

    // 3. Apply Actor sheet mutations (Exhaustion, 1st-circle Spell Slot, Arcane Plague EC)
    for (const mut of actorMutations) {
      const actorId = String(mut?.actorId || "").trim();
      const actor = findActorById(actorId, g);
      const baseline = beforeSnapshot.actorStates[actorId];
      if (!actor || !baseline || typeof actor.update !== "function") continue;

      const { update, appliedSummary } = buildActorUpdatePayloadFromMutation(actor, mut, baseline);
      if (Object.keys(update).length > 0) {
        await actor.update(update, { altarionPlagueInternal: true });
        appliedActorAfterStates[actorId] = {
          exhaustion: appliedSummary.exhaustion ?? baseline.exhaustion,
          spell1Value: appliedSummary.spell1Value ?? baseline.spell1Value,
          pactValue: appliedSummary.pactValue ?? baseline.pactValue,
          plagueFlag: appliedSummary.plagueFlag ?? baseline.plagueFlag
        };
      }
    }

    // 4. Compute next expedition state
    const action = plan.action || currentGm.action;
    const actionMeta = EXPEDITION_ACTIONS_BY_ID[action] || EXPEDITION_ACTIONS_BY_ID.travel;
    const nextTime = plan.nextTimeState
      ? {
          day: plan.nextTimeState.day ?? currentGm.day,
          period: plan.nextTimeState.period ?? currentGm.period,
          pjBaseMax: plan.nextTimeState.pjBaseMax ?? currentGm.pjBaseMax,
          pjSpent: plan.nextTimeState.pjSpent ?? currentGm.pjSpent,
          nightTravelBonus: plan.nextTimeState.nightTravelBonus ?? currentGm.nightTravelBonus,
          pjDelta: plan.nextTimeState.pjDelta ?? 0
        }
      : computeNextExpeditionTimeState(currentGm, { action, pjCost: plan.pjCost ?? 0 });

    const supplyDelta = plan.supplyDelta || {};
    const nextSupplies = sanitizeSupplies({
      plantRations: (currentGm.supplies?.plantRations ?? 0) + (Number(supplyDelta.plantRations) || 0),
      meatRations: (currentGm.supplies?.meatRations ?? 0) + (Number(supplyDelta.meatRations) || 0),
      water: (currentGm.supplies?.water ?? 0) + (Number(supplyDelta.water) || 0),
      feyHerbs: (currentGm.supplies?.feyHerbs ?? 0) + (Number(supplyDelta.feyHerbs) || 0)
    });

    const resolutionId = plan.id || makeResolutionId();
    const timestamp = new Date().toISOString();

    const resultRecord = {
      id: resolutionId,
      timestamp,
      day: currentGm.day,
      period: currentGm.period,
      action,
      actionLabel: actionMeta.label,
      pjDelta: nextTime.pjDelta,
      publicSummary: String(plan.publicSummary || `${actionMeta.label} resolvido.`),
      gmSummary: String(plan.gmSummary || plan.publicSummary || `${actionMeta.label} resolvido.`),
      roleResults: Array.isArray(plan.roleResults) ? clonePlain(plan.roleResults) : [],
      publicExtras: plan.publicExtras ? clonePlain(plan.publicExtras) : null,
      gmExtras: plan.gmExtras ? clonePlain(plan.gmExtras) : null
    };

    const historyEntry = {
      id: resolutionId,
      timestamp,
      day: currentGm.day,
      period: currentGm.period,
      action,
      actionLabel: actionMeta.label,
      publicSummary: resultRecord.publicSummary,
      gmSummary: resultRecord.gmSummary,
      result: resultRecord,
      beforeSnapshot,
      afterSnapshot: {
        hexPublicStates: appliedHexes,
        actorStates: appliedActorAfterStates,
        day: nextTime.day,
        period: nextTime.period,
        pjSpent: nextTime.pjSpent,
        supplies: nextSupplies
      }
    };

    const nextAction =
      plan.nextAction ||
      (action === EXPEDITION_ACTION_IDS.CAMP ? EXPEDITION_ACTION_IDS.TRAVEL : currentGm.action);

    const nextGmConfig = clonePlain(currentGm.gmConfig);
    if (plan.nextCurrentHexCoord !== undefined) {
      nextGmConfig.currentHexCoord = normalizeHexCoord(plan.nextCurrentHexCoord) || "";
    }
    if (plan.clearTraversedHexes) {
      nextGmConfig.traversedHexCoords = [];
    }
    if (plan.nextGmConfigPatch && typeof plan.nextGmConfigPatch === "object") {
      Object.assign(nextGmConfig, clonePlain(plan.nextGmConfigPatch));
    }

    const trackerPatch = plan.nextTrackerPatch && typeof plan.nextTrackerPatch === "object" ? plan.nextTrackerPatch : {};

    const nextState = {
      ...currentGm,
      day: nextTime.day,
      period: nextTime.period,
      pjBaseMax: nextTime.pjBaseMax,
      pjSpent: nextTime.pjSpent,
      nightTravelBonus: nextTime.nightTravelBonus,
      marchedPjToday: trackerPatch.marchedPjToday !== undefined ? trackerPatch.marchedPjToday : currentGm.marchedPjToday ?? 0,
      daysWithoutFood: trackerPatch.daysWithoutFood !== undefined ? trackerPatch.daysWithoutFood : currentGm.daysWithoutFood ?? 0,
      morningPenalty: trackerPatch.morningPenalty !== undefined ? trackerPatch.morningPenalty : currentGm.morningPenalty ?? 0,
      hostileExtraPjAppliedDay:
        trackerPatch.hostileExtraPjAppliedDay !== undefined
          ? trackerPatch.hostileExtraPjAppliedDay
          : currentGm.hostileExtraPjAppliedDay ?? 0,
      action: nextAction,
      roles: plan.clearAssignments ? {} : clonePlain(currentGm.roles),
      aitusaSupport: plan.clearAssignments ? null : currentGm.aitusaSupport,
      readyByParticipantId: {}, // Always reset Ready Check for the new period
      supplies: nextSupplies,
      gmConfig: nextGmConfig,
      lastResult: resultRecord,
      history: [...(currentGm.history || []), historyEntry].slice(-MAX_EXPEDITION_HISTORY)
    };

    const saved = await saveExpeditionGmState(scene, nextState, {
      g,
      JournalEntryClass,
      FolderClass
    });

    return {
      ok: true,
      entry: historyEntry,
      gmState: saved.gmState,
      publicSnapshot: saved.publicSnapshot
    };
  } catch (err) {
    // Best-effort rollback if a mid-transaction mutation threw before state persistence
    try {
      if (Object.keys(appliedHexes).length > 0) {
        await setPublicHexStatesBatch(scene, beforeSnapshot.hexPublicStates, {
          mode: "merge",
          g,
          syncAtlasMirror: true
        });
      }
      for (const actorId of Object.keys(appliedActorAfterStates)) {
        const actor = findActorById(actorId, g);
        const base = beforeSnapshot.actorStates[actorId];
        if (!actor || !base || typeof actor.update !== "function") continue;
        const revert = {};
        revert["system.attributes.exhaustion"] = base.exhaustion;
        if (base.spell1Value !== null) revert["system.spells.spell1.value"] = base.spell1Value;
        if (base.pactValue !== null) revert["system.spells.pact.value"] = base.pactValue;
        if (base.plagueFlag !== null) revert[`flags.${MODULE_ID}.plague`] = base.plagueFlag;
        await actor.update(revert, { altarionPlagueInternal: true });
      }
    } catch (rollbackErr) {
      console.warn("[CoriaExpedition] Rollback warning:", rollbackErr);
    }
    throw err;
  }
}

/**
 * GM-ONLY: Atomically undo the most recent resolution on the LIFO stack (`REQ-6`).
 * Restores Expedition Day/Period/PJ/Supplies/Assignments/Config, Hex Map states, and Actor sheet
 * mutations (Exhaustion, 1st-circle spell slot, Arcane Plague EC).
 * Handles manual post-resolution edits gracefully and reports exactly what was restored.
 */
export async function undoLastResolution(
  scene,
  { g = globalThis.game, JournalEntryClass = null, FolderClass = null } = {}
) {
  if (!g?.user?.isGM) {
    return {
      ok: false,
      code: "GM_ONLY",
      error: "Apenas o Mestre pode desfazer resoluções da expedição."
    };
  }
  if (!scene?.id) {
    return { ok: false, code: "INVALID_SCENE", error: "Cena inválida." };
  }

  const currentGm = getExpeditionGmState(scene, { g });
  const history = Array.isArray(currentGm.history) ? currentGm.history.slice() : [];
  if (history.length === 0) {
    return {
      ok: false,
      code: "EMPTY_HISTORY",
      error: "Não há resoluções no histórico para desfazer."
    };
  }

  const popped = history.pop();
  const snap = popped?.beforeSnapshot;
  if (!snap || !snap.expedition) {
    return {
      ok: false,
      code: "INVALID_SNAPSHOT",
      error: "A entrada mais recente não possui snapshot de restauração válido."
    };
  }

  const revertedDetails = [];
  const manualEditWarnings = [];

  // 1. Restore mutated Hex Map states atomically
  const hexEntries = Object.entries(snap.hexPublicStates || {});
  if (hexEntries.length > 0) {
    const afterHexes = popped.afterSnapshot?.hexPublicStates || {};
    for (const [coord] of hexEntries) {
      const liveNow = sanitizePublicHexState(getPublicHexState(scene, coord));
      const expectedAfter = afterHexes[coord] ? sanitizePublicHexState(afterHexes[coord]) : null;
      if (
        expectedAfter &&
        (liveNow.status !== expectedAfter.status ||
          liveNow.thoroughlyExplored !== expectedAfter.thoroughlyExplored)
      ) {
        manualEditWarnings.push(`Hex ${coord} havia sido editado manualmente e foi restaurado ao estado pré-resolução.`);
      }
    }
    await setPublicHexStatesBatch(scene, snap.hexPublicStates, {
      mode: "merge",
      g,
      syncAtlasMirror: true
    });
    revertedDetails.push(`Mapa Hexagonal (${hexEntries.map(([c]) => c).join(", ")})`);
  }

  // 2. Restore mutated Actor sheets safely (Exhaustion, 1st-circle Spell Slot, Arcane Plague EC)
  const actorEntries = Object.entries(snap.actorStates || {});
  const restoredActors = [];
  for (const [actorId, base] of actorEntries) {
    const actor = findActorById(actorId, g);
    if (!actor || typeof actor.update !== "function") {
      manualEditWarnings.push(`Ficha "${base.actorName || actorId}" não foi encontrada no mundo ao desfazer.`);
      continue;
    }

    const afterState = popped.afterSnapshot?.actorStates?.[actorId] || null;
    const liveNow = captureActorMutationBaseline(actor);
    const revertUpdate = {};
    let actorChanged = false;

    if (liveNow.exhaustion !== base.exhaustion) {
      if (afterState && liveNow.exhaustion !== afterState.exhaustion) {
        manualEditWarnings.push(`Exaustão de ${actor.name} havia sido alterada manualmente e foi revertida para ${base.exhaustion}.`);
      }
      revertUpdate["system.attributes.exhaustion"] = base.exhaustion;
      actorChanged = true;
    }

    if (base.spell1Value !== null && liveNow.spell1Value !== base.spell1Value) {
      if (afterState && afterState.spell1Value !== null && liveNow.spell1Value !== afterState.spell1Value) {
        manualEditWarnings.push(`Espaços de 1º círculo de ${actor.name} haviam sido alterados manualmente e foram revertidos para ${base.spell1Value}.`);
      }
      revertUpdate["system.spells.spell1.value"] = base.spell1Value;
      actorChanged = true;
    }

    if (base.pactValue !== null && liveNow.pactValue !== base.pactValue) {
      if (afterState && afterState.pactValue !== null && liveNow.pactValue !== afterState.pactValue) {
        manualEditWarnings.push(`Espaços de Pacto de ${actor.name} haviam sido alterados manualmente e foram revertidos para ${base.pactValue}.`);
      }
      revertUpdate["system.spells.pact.value"] = base.pactValue;
      actorChanged = true;
    }

    if (JSON.stringify(liveNow.plagueFlag) !== JSON.stringify(base.plagueFlag)) {
      if (afterState && JSON.stringify(liveNow.plagueFlag) !== JSON.stringify(afterState.plagueFlag)) {
        manualEditWarnings.push(`Praga Arcana de ${actor.name} havia sido alterada manualmente e foi restaurada.`);
      }
      if (base.plagueFlag === null) {
        revertUpdate[`flags.${MODULE_ID}.-=plague`] = null;
      } else {
        revertUpdate[`flags.${MODULE_ID}.plague`] = clonePlain(base.plagueFlag);
      }
      actorChanged = true;
    }

    if (actorChanged) {
      await actor.update(revertUpdate, { altarionPlagueInternal: true });
      restoredActors.push(actor.name);
    }
  }
  if (restoredActors.length > 0) {
    revertedDetails.push(`Fichas (${restoredActors.join(", ")})`);
  }

  // 3. Restore Expedition state & pop LIFO history
  const prevExp = snap.expedition;
  const previousLastResult = history.length > 0 ? history[history.length - 1].result || null : null;

  const restoredState = {
    ...currentGm,
    day: prevExp.day,
    period: prevExp.period,
    pjBaseMax: prevExp.pjBaseMax ?? DAILY_PJ_POOL,
    pjSpent: prevExp.pjSpent,
    nightTravelBonus: prevExp.nightTravelBonus ?? 0,
    marchedPjToday: prevExp.marchedPjToday ?? 0,
    daysWithoutFood: prevExp.daysWithoutFood ?? 0,
    morningPenalty: prevExp.morningPenalty ?? 0,
    hostileExtraPjAppliedDay: prevExp.hostileExtraPjAppliedDay ?? 0,
    action: prevExp.action,
    roles: clonePlain(prevExp.roles || {}),
    aitusaSupport: prevExp.aitusaSupport || null,
    readyByParticipantId: clonePlain(prevExp.readyByParticipantId || {}),
    supplies: clonePlain(prevExp.supplies || currentGm.supplies),
    gmConfig: clonePlain(prevExp.gmConfig || currentGm.gmConfig),
    lastResult: previousLastResult,
    history
  };

  revertedDetails.unshift(`Dia ${prevExp.day} (${prevExp.pjSpent}/${(prevExp.pjBaseMax ?? DAILY_PJ_POOL) + (prevExp.nightTravelBonus ?? 0)} PJ)`);

  const saved = await saveExpeditionGmState(scene, restoredState, {
    g,
    JournalEntryClass,
    FolderClass
  });

  return {
    ok: true,
    undoneEntry: popped,
    revertedDetails,
    manualEditWarnings,
    gmState: saved.gmState,
    publicSnapshot: saved.publicSnapshot
  };
}

/* -------------------------------------------- */
/*  Part 1 Transactional Resolution Runner      */
/* -------------------------------------------- */

/**
 * GM-ONLY: Pull the queue & resolve the current period/action.
 *  - If Part 2's full auto-rolling resolution engine is registered, delegates plan construction to it.
 *  - Otherwise (Part 1), runs a clean transactional period resolution that honors:
 *      * Real PJ costs from the active Hexcrawl scene hexes
 *      * Individual role visibility (`"public"` vs. `"gm"` -> `"Rolagem enviada ao Mestre"` on non-GM)
 *      * Aitusa +2 support reflection on the supported role
 *      * Full atomic Undo snapshot (`REQ-6`)
 */
export async function resolveExpeditionPeriod(
  scene,
  { g = globalThis.game, JournalEntryClass = null, FolderClass = null, extraOptions = {} } = {}
) {
  if (!g?.user?.isGM) {
    return {
      ok: false,
      code: "GM_ONLY",
      error: "Apenas o Mestre pode puxar a fila e resolver o período."
    };
  }
  if (!scene?.id) {
    return { ok: false, code: "INVALID_SCENE", error: "Cena inválida." };
  }

  const gmState = getExpeditionGmState(scene, { g });
  const roster = collectExpeditionParticipants({ allyActorIds: gmState.allyActorIds, g });
  const gmHexMap = getAllGmHexData(scene, { g });
  const publicHexStates = getPublicHexStates(scene);

  // Part 2 full auto-resolution plug-in hook
  if (typeof _registeredResolutionEngine === "function") {
    const plan = await _registeredResolutionEngine({
      scene,
      gmState,
      roster,
      gmHexMap,
      publicHexStates,
      g,
      extraOptions
    });
    const committed = await commitResolutionTransaction(scene, plan, { g, JournalEntryClass, FolderClass });
    if (
      committed?.ok &&
      extraOptions?.emitChat !== false &&
      typeof _registeredChatReporter === "function"
    ) {
      await _registeredChatReporter({
        scene,
        gmState: committed.gmState,
        publicSnapshot: committed.publicSnapshot,
        entry: committed.entry,
        g
      });
    }
    return committed;
  }

  // Part 1 baseline transactional period resolution (honors PJ, visibility isolation, Aitusa +2, Undo)
  const action = gmState.action || EXPEDITION_ACTION_IDS.TRAVEL;
  const actionMeta = EXPEDITION_ACTIONS_BY_ID[action] || EXPEDITION_ACTIONS_BY_ID.travel;
  const activeRoles = getRolesForAction(action, {
    leyCalmingUnlocked: gmState.gmConfig.leyCalmingUnlocked
  });

  const route = computeRouteMetricsForGm({
    action,
    currentHexCoord: gmState.gmConfig.currentHexCoord,
    traversedHexCoords: gmState.gmConfig.traversedHexCoords,
    gmHexMap,
    publicHexStates
  });

  const weather = getWeatherPreset(gmState.gmConfig.weather);
  const affinityTier = getAffinityTier(gmState.gmConfig.affinity);

  const roleResults = activeRoles
    .filter(role => Boolean(gmState.roles?.[role.id]))
    .map(role => {
      const actorId = gmState.roles[role.id];
      const participant = roster.byId[actorId];
      const vis =
        gmState.gmConfig.roleVisibility?.[role.id] === ROLE_VISIBILITY.GM
          ? ROLE_VISIBILITY.GM
          : ROLE_VISIBILITY.PUBLIC;
      const aitusaAssisted = gmState.aitusaSupport === role.id;
      const baseBonus = participant ? getParticipantRoleBonus(participant, role.id) : 0;
      const exhPenalty = participant ? -(Number(participant.exhaustion) || 0) : 0;
      const aitusaBonus = aitusaAssisted ? AITUSA_SUPPORT_BONUS : 0;
      const totalMod = baseBonus + exhPenalty + aitusaBonus;
      const modStr = totalMod >= 0 ? `+${totalMod}` : String(totalMod);

      const detailParts = [`${role.skillLabel} (${baseBonus >= 0 ? `+${baseBonus}` : baseBonus})`];
      if (aitusaAssisted) detailParts.push(`Aitusa +${AITUSA_SUPPORT_BONUS}`);
      if (exhPenalty < 0) detailParts.push(`Exaustão ${exhPenalty}`);

      return {
        roleId: role.id,
        label: role.label,
        actorId,
        actorName: participant?.name || "Desconhecido",
        visibility: vis,
        aitusaAssisted,
        baseBonus,
        totalMod,
        publicSummary:
          vis === ROLE_VISIBILITY.GM
            ? SECRET_ROLL_NOTICE_PT
            : `${participant?.name || "?"} assumiu a função (${detailParts.join(" · ")} = ${modStr}).`,
        gmSummary: `${participant?.name || "?"} — ${detailParts.join(" · ")} = ${modStr}${vis === ROLE_VISIBILITY.GM ? " [Sigiloso]" : ""}`
      };
    });

  const nextTime = computeNextExpeditionTimeState(gmState, {
    action,
    pjCost: route.effectiveActionPj
  });

  const occupiedCount = roleResults.length;
  const publicSummary =
    action === EXPEDITION_ACTION_IDS.CAMP
      ? `Acampamento encerrado (${occupiedCount} função(ões) executada(s)). Avançou para o Dia ${nextTime.day} — Manhã.`
      : `${actionMeta.label} registrado (${nextTime.pjDelta} PJ gastos · ${occupiedCount} função(ões) alocada(s)).`;

  const routeLabel = route.coords.length > 0 ? `Hexes: ${route.coords.join(", ")}` : "Sem hex selecionado";
  const gmSummary = `${publicSummary} [${routeLabel} · Clima: ${weather.shortLabel} · Afinidade: ${affinityTier.label} (${gmState.gmConfig.affinity})]`;

  const plan = {
    action,
    pjCost: route.effectiveActionPj,
    nextTimeState: nextTime,
    publicSummary,
    gmSummary,
    roleResults,
    clearTraversedHexes: route.coords.length > 0,
    clearAssignments: action === EXPEDITION_ACTION_IDS.CAMP,
    gmExtras: {
      routeCoords: route.coords,
      weatherId: weather.id,
      affinity: gmState.gmConfig.affinity,
      affinityLabel: affinityTier.label,
      highestLeyLevel: route.highestLeyLevel
    }
  };

  return commitResolutionTransaction(scene, plan, { g, JournalEntryClass, FolderClass });
}
