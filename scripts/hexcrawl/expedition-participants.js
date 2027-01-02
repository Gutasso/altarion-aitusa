/**
 * Coria Hexcrawl Expedition — Dynamic Participant Loader & Canonical Eldalore Role Rules
 *
 * Dynamically reads live party PCs, configurable allied NPCs (e.g. Passiflora), and Aitusa (+2 support)
 * directly from Foundry `game.actors`:
 *  - STRICTLY excludes Backup actors (`*_Backup`, `*_Bakcup`) via `isIgnoredBackupActor`.
 *  - Adapts automatically to future class/skill changes (e.g. Flinn Mystic) or new PCs (e.g. 5th player).
 *  - Enforces canonical Eldalore exclusivity rules:
 *      * Max 1 participant per role per period.
 *      * No participant in 2 conflicting roles in the same period, EXCEPT characters with
 *        Deathless Nature (Kyrion), who may cover BOTH Patrol Turn 1 & Patrol Turn 2 simultaneously.
 *      * Displays Trance 4h indicator for characters with Trance / Ancestral Trance (Altarion).
 *      * Restricts Passiflora: allowed in Batedor, Coleta, Acalmar Linha Ley, Forragear, Explorar,
 *        Vigília Arcana and at most 1 Patrol turn; BLOCKED from Escrever Mapa, Camuflagem and Caça.
 *      * Allows Aitusa versatile +2 support on 1 compatible role (assigned by Altarion's owner or GM).
 */

import { isIgnoredBackupActor } from "../sync-guard.js";
import {
  AITUSA_SUPPORT_BONUS,
  EXPEDITION_ROLE_IDS,
  EXPEDITION_ROLES_BY_ID,
  getRolesForAction,
  MODULE_ID,
  PASSIFLORA_BLOCKED_ROLE_IDS,
  PATROL_ROLE_IDS
} from "./expedition-constants.js";

function getCollectionArray(collection) {
  if (!collection) return [];
  if (Array.isArray(collection)) return collection;
  if (Array.isArray(collection.contents)) return collection.contents;
  if (typeof collection[Symbol.iterator] === "function") return Array.from(collection);
  return [];
}

function normalizeName(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function isAitusaActor(actor, g = globalThis.game) {
  if (!actor || isIgnoredBackupActor(actor)) return false;
  const norm = normalizeName(actor.name);
  let settingName = "aitusa";
  try {
    if (g?.settings?.settings?.has(`${MODULE_ID}.aitusaName`)) {
      settingName = normalizeName(g.settings.get(MODULE_ID, "aitusaName") || "aitusa");
    }
  } catch (_e) {
    // ignore
  }
  return norm === settingName || norm === "aitusa" || norm.startsWith("aitusa ");
}

export function isAltarionActor(actor, g = globalThis.game) {
  if (!actor || isIgnoredBackupActor(actor)) return false;
  const norm = normalizeName(actor.name);
  let settingName = "altarion";
  try {
    if (g?.settings?.settings?.has(`${MODULE_ID}.altarionName`)) {
      settingName = normalizeName(g.settings.get(MODULE_ID, "altarionName") || "altarion");
    }
  } catch (_e) {
    // ignore
  }
  return norm === settingName || norm === "altarion" || norm.startsWith("altarion ");
}

export function isPassifloraActor(actor) {
  if (!actor || isIgnoredBackupActor(actor)) return false;
  const norm = normalizeName(actor.name);
  if (norm === "passiflora" || norm.startsWith("passiflora ")) return true;
  return Boolean(actor.flags?.[MODULE_ID]?.isPassiflora);
}

function getActorItemsArray(actor) {
  return getCollectionArray(actor?.items);
}

function hasFeatureMatching(actor, regex) {
  return getActorItemsArray(actor).some(item => {
    if (!item?.name) return false;
    return regex.test(String(item.name));
  });
}

function detectDeathlessNature(actor) {
  if (hasFeatureMatching(actor, /deathless\s*nature/i)) return true;
  const norm = normalizeName(actor?.name);
  if (norm === "kyrion" || norm.startsWith("kyrion ")) return true;
  return false;
}

function detectTrance(actor) {
  if (hasFeatureMatching(actor, /\btrance\b|transe/i)) return true;
  return false;
}

function detectDarkvision(actor) {
  const senses = actor?.system?.attributes?.senses;
  const range = Number(senses?.ranges?.darkvision ?? senses?.darkvision ?? 0);
  if (Number.isFinite(range) && range > 0) return true;
  return hasFeatureMatching(actor, /darkvision|vis[aã]o\s+no\s+escuro/i);
}

function hasStealthDisadvantageArmor(actor) {
  const items = getActorItemsArray(actor);
  for (const item of items) {
    if (!item || item.type !== "equipment") continue;
    const equipped = Boolean(item.system?.equipped);
    if (!equipped) continue;

    const props = item.system?.properties;
    if (props instanceof Set && props.has("stealthDisadvantage")) return true;
    if (Array.isArray(props) && props.includes("stealthDisadvantage")) return true;
    if (item.system?.stealth === true) return true;

    const armorType = String(item.system?.type?.value || item.system?.armor?.type || "").toLowerCase();
    if (armorType === "heavy") return true;

    const name = normalizeName(item.name);
    if (
      /\b(plate armor|full plate|splint|chain mail|ring mail|scale mail|half plate|padded armor|armadura de placas|cota de malha|cota de escamas)\b/i.test(
        name
      )
    ) {
      return true;
    }
  }
  return false;
}

function hasToolNamed(actor, toolKey, nameRegex) {
  const tools = actor?.system?.tools;
  if (tools && tools[toolKey] && Number(tools[toolKey].value || 0) > 0) return true;
  return getActorItemsArray(actor).some(item => {
    if (!item?.name) return false;
    return nameRegex.test(String(item.name));
  });
}

function getAbilityMod(actor, key) {
  const ab = actor?.system?.abilities?.[key];
  if (Number.isFinite(Number(ab?.mod))) return Number(ab.mod);
  if (Number.isFinite(Number(ab?.value))) return Math.floor((Number(ab.value) - 10) / 2);
  return 0;
}

function getAbilitySaveBonus(actor, key) {
  const ab = actor?.system?.abilities?.[key];
  if (ab?.save !== undefined && ab?.save !== null) {
    if (typeof ab.save === "object" && Number.isFinite(Number(ab.save.value))) {
      return Number(ab.save.value);
    }
    if (Number.isFinite(Number(ab.save))) {
      return Number(ab.save);
    }
  }
  const mod = getAbilityMod(actor, key);
  const prof = Number(actor?.system?.attributes?.prof ?? 2) || 2;
  const proficient = Number(ab?.proficient ?? 0) || 0;
  return mod + Math.floor(prof * proficient);
}

function readActorPlagueSummary(actor, g = globalThis.game) {
  if (!actor || isIgnoredBackupActor(actor)) {
    return { role: null, infected: false, isNaturalBearer: false, ec: 0, effectiveEC: 0, dc: 10, storedEC: 0, safeLimit: 0 };
  }
  if (isAitusaActor(actor, g)) {
    return { role: null, infected: false, isNaturalBearer: false, ec: 0, effectiveEC: 0, dc: 10, storedEC: 0, safeLimit: 0 };
  }

  const norm = normalizeName(actor.name);
  const raw = actor.flags?.[MODULE_ID]?.plague || {};
  let role = null;
  if (isAltarionActor(actor, g)) role = "altarion";
  else if (norm === "flinn" || norm.startsWith("flinn ")) role = "flinn";
  else if (norm === "parva" || norm.startsWith("parva ")) role = "parva";
  else if (norm === "kyrion" || norm.startsWith("kyrion ")) role = "kyrion";
  else if (raw.infected) role = "infected-npc";

  if (!role) {
    return { role: null, infected: false, isNaturalBearer: false, ec: 0, effectiveEC: 0, dc: 10, storedEC: 0, safeLimit: 0 };
  }

  if (role === "altarion") {
    const storedEC = Math.max(0, Math.floor(Number(raw.storedEC ?? 0) || 0));
    const prof = Math.max(2, Number(actor.system?.attributes?.prof ?? 2) || 2);
    const safeLimit = Math.ceil(prof / 2);
    const rawExcess = Math.max(0, storedEC - safeLimit);
    const effectiveEC = Math.max(0, Math.min(6, rawExcess));
    return {
      role,
      infected: true,
      isNaturalBearer: false,
      ec: rawExcess,
      effectiveEC,
      dc: null,
      storedEC,
      safeLimit
    };
  }

  const ec = Math.max(0, Math.min(6, Math.floor(Number(raw.ec ?? 0) || 0)));
  const defaultDc = 10 + ec;
  const dc = Math.max(10, Math.floor(Number(raw.dc ?? defaultDc) || defaultDc));
  return {
    role,
    infected: true,
    isNaturalBearer: true,
    ec,
    effectiveEC: ec,
    dc,
    storedEC: 0,
    safeLimit: 0
  };
}

function getSkillBonus(actor, skillKey, fallbackAbility = "wis") {
  const skill = actor?.system?.skills?.[skillKey];
  if (skill && Number.isFinite(Number(skill.total))) return Number(skill.total);
  if (skill && Number.isFinite(Number(skill.bonus))) return Number(skill.bonus);
  const abMod = getAbilityMod(actor, skill?.ability || fallbackAbility);
  const prof = Number(actor?.system?.attributes?.prof ?? 2);
  const mult = Number(skill?.value ?? 0);
  return abMod + Math.floor(prof * (Number.isFinite(mult) ? mult : 0));
}

export function getParticipantRoleBonus(participant, roleId) {
  if (!participant) return 0;
  const skills = participant.skills || {};
  const abilities = participant.abilities || {};
  switch (roleId) {
    case EXPEDITION_ROLE_IDS.CALM_LEY:
    case EXPEDITION_ROLE_IDS.ARCANE_VIGIL:
      return Number(skills.arc ?? 0);
    case EXPEDITION_ROLE_IDS.SCOUT:
    case EXPEDITION_ROLE_IDS.REORIENT_SCOUT:
    case EXPEDITION_ROLE_IDS.HUNT:
      return Number(skills.sur ?? 0);
    case EXPEDITION_ROLE_IDS.CARTOGRAPHER: {
      const bestAb = Math.max(Number(abilities.dex ?? 0), Number(abilities.int ?? 0), Number(abilities.wis ?? 0));
      const profBonus = participant.hasCartographerTools ? Number(participant.proficiencyBonus ?? 2) : -2;
      return bestAb + profBonus;
    }
    case EXPEDITION_ROLE_IDS.FORAGE_MOVE:
      return Math.max(Number(skills.nat ?? 0), Number(skills.sur ?? 0));
    case EXPEDITION_ROLE_IDS.EXPLORE_SEARCH:
      return Math.max(Number(skills.inv ?? 0), Number(abilities.wis ?? 0));
    case EXPEDITION_ROLE_IDS.CAMOUFLAGE:
      return Number(skills.ste ?? 0);
    case EXPEDITION_ROLE_IDS.PATROL_1:
    case EXPEDITION_ROLE_IDS.PATROL_2:
      return Number(skills.prc ?? 0);
    case EXPEDITION_ROLE_IDS.GATHER: {
      const nat = Number(skills.nat ?? 0);
      const herb = participant.hasHerbalismKit
        ? Math.max(Number(abilities.int ?? 0), Number(abilities.wis ?? 0)) + Number(participant.proficiencyBonus ?? 2)
        : -99;
      return Math.max(nat, herb);
    }
    default:
      return 0;
  }
}

export function doesUserOwnActor(user, actor) {
  if (!user || !actor) return false;
  if (user.isGM) return true;
  if (typeof actor.testUserPermission === "function") {
    const OWNER = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
    try {
      if (actor.testUserPermission(user, OWNER)) return true;
    } catch (_e) {
      // fall through
    }
  }
  const own = actor.ownership || {};
  const OWNER = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  if (Number(own[user.id] ?? own.default ?? 0) >= OWNER) return true;
  if (user.character && (user.character.id === actor.id || user.character === actor.id)) return true;
  return false;
}

export function canUserControlAitusa(user, { aitusaActor = null, altarionActor = null } = {}) {
  if (!user) return false;
  if (user.isGM) return true;
  if (aitusaActor && doesUserOwnActor(user, aitusaActor)) return true;
  if (altarionActor && doesUserOwnActor(user, altarionActor)) return true;
  return false;
}

export function buildParticipantDescriptor(actor, { kind = "pc", g = globalThis.game } = {}) {
  const prof = Number(actor?.system?.attributes?.prof ?? 2) || 2;
  const exhaustion = Math.max(0, Math.min(10, Number(actor?.system?.attributes?.exhaustion ?? 0) || 0));
  const hasDeathlessNature = detectDeathlessNature(actor);
  const hasTrance = detectTrance(actor);
  const isPassiflora = isPassifloraActor(actor);
  const hasDarkvision = detectDarkvision(actor);
  const hasHeavyArmorStealthDisadv = hasStealthDisadvantageArmor(actor);
  const hasCartographerTools = hasToolNamed(actor, "cartographer", /cartograph|cart[oó]graf/i);
  const hasHerbalismKit = hasToolNamed(actor, "herb", /herbalis/i);

  const abilities = {
    str: getAbilityMod(actor, "str"),
    dex: getAbilityMod(actor, "dex"),
    con: getAbilityMod(actor, "con"),
    int: getAbilityMod(actor, "int"),
    wis: getAbilityMod(actor, "wis"),
    cha: getAbilityMod(actor, "cha")
  };

  const skills = {
    arc: getSkillBonus(actor, "arc", "int"),
    inv: getSkillBonus(actor, "inv", "int"),
    nat: getSkillBonus(actor, "nat", "int"),
    prc: getSkillBonus(actor, "prc", "wis"),
    ste: getSkillBonus(actor, "ste", "dex"),
    sur: getSkillBonus(actor, "sur", "wis")
  };

  const spell1 = actor?.system?.spells?.spell1;
  const spell1Value = Number(spell1?.value ?? 0) || 0;
  const spell1Max = Number(spell1?.max ?? 0) || 0;
  const pact = actor?.system?.spells?.pact;
  const pactValue = Number(pact?.value ?? 0) || 0;
  const pactMax = Number(pact?.max ?? 0) || 0;
  const saves = {
    str: getAbilitySaveBonus(actor, "str"),
    dex: getAbilitySaveBonus(actor, "dex"),
    con: getAbilitySaveBonus(actor, "con"),
    int: getAbilitySaveBonus(actor, "int"),
    wis: getAbilitySaveBonus(actor, "wis"),
    cha: getAbilitySaveBonus(actor, "cha")
  };
  const plague = readActorPlagueSummary(actor, g);

  const badges = [];
  if (hasDeathlessNature) badges.push({ id: "deathless", label: "2 Turnos", title: "Deathless Nature: cobre os 2 turnos de Patrulha sem penalidade de descanso." });
  if (hasTrance) badges.push({ id: "trance", label: "Transe 4h", title: "Transe 4h: cobre 1 turno de Patrulha com folga." });
  if (isPassiflora) badges.push({ id: "passiflora", label: "Aliada Feérica", title: "Passiflora: bloqueada em Escrever Mapa, Camuflagem e Caça; máx. 1 turno de Patrulha." });
  else if (kind === "ally") badges.push({ id: "ally", label: "NPC Aliado", title: "Aliado configurado pelo Mestre." });

  const shortName = String(actor.name || "").trim().split(/\s+/)[0] || String(actor.name || "");

  return {
    id: String(actor.id || actor._id || ""),
    name: String(actor.name || ""),
    shortName,
    img: String(actor.img || "icons/svg/mystery-man.svg"),
    kind,
    actorType: String(actor.type || "character"),
    proficiencyBonus: prof,
    abilities,
    saves,
    skills,
    exhaustion,
    hasDeathlessNature,
    canCoverBothPatrolTurns: hasDeathlessNature,
    hasTrance,
    isPassiflora,
    hasDarkvision,
    hasHeavyArmorStealthDisadv,
    hasCartographerTools,
    hasHerbalismKit,
    spell1Value,
    spell1Max,
    pactValue,
    pactMax,
    plague,
    badges,
    isAltarion: isAltarionActor(actor, g),
    actorRef: actor
  };
}

function isActivePartyPlayerCharacter(actor, g = globalThis.game) {
  if (!actor || actor.type !== "character" || isIgnoredBackupActor(actor)) return false;
  if (isAitusaActor(actor, g)) return false;

  // Exclude GM-only special/boss utility sheets accidentally stored as type "character" (e.g. "Lair Action", "O Olho")
  const folderName = normalizeName(actor.folder?.name || "");
  if (folderName === "backup" || folderName === "bosses" || folderName === "especiais") {
    return false;
  }

  // Primary Foundry v13 signal: actor has at least one non-GM player owner
  if (actor.hasPlayerOwner === true) return true;
  if (actor.hasPlayerOwner === false) return false;

  const users = getCollectionArray(g?.users);
  const gmIds = new Set(users.filter(u => u?.isGM && u.id).map(u => String(u.id)));
  const nonGmUsers = users.filter(u => u && !u.isGM);
  if (nonGmUsers.some(u => doesUserOwnActor(u, actor))) return true;

  const OWNER = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  const own = actor.ownership || {};
  for (const [uid, lvl] of Object.entries(own)) {
    if (uid === "default" || gmIds.has(String(uid))) continue;
    if (Number(lvl) >= OWNER) return true;
  }

  // Fallback for minimal test doubles without explicit ownership
  const normName = normalizeName(actor.name);
  if (/^lair\b/.test(normName)) return false;
  return nonGmUsers.length === 0;
}

/**
 * Dynamically collect active party participants, Aitusa companion, and available NPC ally candidates.
 * Strictly ignores every Backup actor (`*_Backup`, `*_Bakcup`) and GM-only utility characters (`hasPlayerOwner === false`).
 */
export function collectExpeditionParticipants({ allyActorIds = [], g = globalThis.game } = {}) {
  const allActors = getCollectionArray(g?.actors).filter(a => a && a.id && !isIgnoredBackupActor(a));
  const allyIdSet = new Set(Array.isArray(allyActorIds) ? allyActorIds.map(String) : []);

  let aitusaActor = null;
  let altarionActor = null;
  const pcs = [];
  const availableNpcs = [];

  for (const actor of allActors) {
    if (isAitusaActor(actor, g)) {
      aitusaActor = actor;
      continue;
    }
    if (isAltarionActor(actor, g)) {
      altarionActor = actor;
    }
    if (isActivePartyPlayerCharacter(actor, g)) {
      pcs.push(buildParticipantDescriptor(actor, { kind: "pc", g }));
    } else if (actor.type === "npc") {
      availableNpcs.push(actor);
    }
  }

  pcs.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const allies = [];
  for (const npc of availableNpcs) {
    if (allyIdSet.has(String(npc.id))) {
      allies.push(buildParticipantDescriptor(npc, { kind: "ally", g }));
    }
  }
  allies.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const participants = [...pcs, ...allies];
  const byId = Object.fromEntries(participants.map(p => [p.id, p]));

  const npcOptions = availableNpcs
    .map(npc => ({
      id: String(npc.id),
      name: String(npc.name || ""),
      isPassiflora: isPassifloraActor(npc),
      included: allyIdSet.has(String(npc.id))
    }))
    .sort((a, b) => {
      if (a.isPassiflora !== b.isPassiflora) return a.isPassiflora ? -1 : 1;
      return a.name.localeCompare(b.name, "pt-BR");
    });

  const heavyArmorMembers = participants.filter(p => p.hasHeavyArmorStealthDisadv);

  return {
    participants,
    pcs,
    allies,
    byId,
    aitusa: aitusaActor
      ? {
          id: String(aitusaActor.id),
          name: String(aitusaActor.name || "Aitusa"),
          img: String(aitusaActor.img || "icons/svg/mystery-man.svg"),
          bonus: AITUSA_SUPPORT_BONUS,
          actorRef: aitusaActor
        }
      : null,
    altarionActor,
    npcOptions,
    heavyArmorMembers,
    detectedHeavyArmorCount: heavyArmorMembers.length
  };
}

/**
 * Find the default initial ally IDs (auto-includes Passiflora if present as a live non-backup NPC).
 */
export function findDefaultPassifloraActorId(g = globalThis.game) {
  const allActors = getCollectionArray(g?.actors).filter(a => a && a.id && !isIgnoredBackupActor(a));
  const passiflora = allActors.find(a => a.type === "npc" && isPassifloraActor(a));
  return passiflora ? String(passiflora.id) : null;
}

/**
 * Authoritative validation of assigning `actorId` to `roleId` in the current period/action.
 * Used BOTH by the UI (to disable invalid actions with clear tooltips) AND by the GM Socket Relay.
 */
export function validateRoleAssignment({
  roleId,
  actorId,
  roles = {},
  action,
  leyCalmingUnlocked = false,
  roster,
  user = null,
  isGM = false,
  allowReplaceOccupied = false
} = {}) {
  const roleMeta = EXPEDITION_ROLES_BY_ID[roleId];
  if (!roleMeta) {
    return { ok: false, code: "INVALID_ROLE", error: "Função de expedição inválida." };
  }

  const activeRoles = getRolesForAction(action, { leyCalmingUnlocked });
  if (!activeRoles.some(r => r.id === roleId)) {
    return {
      ok: false,
      code: "ROLE_NOT_IN_ACTION",
      error: `A função "${roleMeta.label}" não está disponível para a ação atual.`
    };
  }

  const cleanActorId = String(actorId || "").trim();
  if (!cleanActorId) {
    return { ok: false, code: "INVALID_ACTOR", error: "Participante inválido." };
  }

  if (roster?.aitusa && roster.aitusa.id === cleanActorId) {
    return {
      ok: false,
      code: "AITUSA_SUPPORT_ONLY",
      error: "Aitusa atua como Apoio Versátil (+2) em uma função compatível, não como ocupante principal."
    };
  }

  const participant = roster?.byId?.[cleanActorId] || null;
  if (!participant) {
    return {
      ok: false,
      code: "PARTICIPANT_NOT_FOUND",
      error: "Este personagem não faz parte dos participantes ativos da expedição."
    };
  }

  if (!isGM && user && !doesUserOwnActor(user, participant.actorRef)) {
    return {
      ok: false,
      code: "PERMISSION_DENIED",
      error: `Você só pode alocar personagens que controla (${participant.name} pertence a outro jogador/Mestre).`
    };
  }

  // Passiflora canonical restrictions (REQ-3)
  if (participant.isPassiflora && PASSIFLORA_BLOCKED_ROLE_IDS.has(roleId)) {
    return {
      ok: false,
      code: "PASSIFLORA_RESTRICTED",
      error: `Passiflora não pode assumir "${roleMeta.label}" (restrita a Batedor, Coleta, Acalmar Linha Ley e 1 turno de Patrulha).`
    };
  }

  // Max 1 character per role simultaneously
  const currentOccupantId = String(roles?.[roleId] || "").trim();
  if (currentOccupantId && currentOccupantId !== cleanActorId && !allowReplaceOccupied) {
    const occupantName = roster?.byId?.[currentOccupantId]?.name || "outro personagem";
    return {
      ok: false,
      code: "ROLE_OCCUPIED",
      error: `"${roleMeta.label}" já está ocupada por ${occupantName}.`
    };
  }

  // Exclusivity across active roles in the same period:
  // A participant cannot hold 2 roles simultaneously EXCEPT Kyrion (Deathless Nature) in patrol_1 + patrol_2.
  const activeRoleIds = new Set(activeRoles.map(r => r.id));
  for (const [otherRoleId, otherActorId] of Object.entries(roles || {})) {
    if (!activeRoleIds.has(otherRoleId)) continue;
    if (otherRoleId === roleId) continue;
    if (String(otherActorId || "") !== cleanActorId) continue;

    const bothPatrol = PATROL_ROLE_IDS.includes(roleId) && PATROL_ROLE_IDS.includes(otherRoleId);
    if (bothPatrol && participant.canCoverBothPatrolTurns) {
      continue;
    }

    if (bothPatrol && participant.isPassiflora) {
      return {
        ok: false,
        code: "PASSIFLORA_ONE_PATROL_ONLY",
        error: "Passiflora pode assumir no máximo 1 turno de Patrulha por noite."
      };
    }

    const otherLabel = EXPEDITION_ROLES_BY_ID[otherRoleId]?.label || otherRoleId;
    return {
      ok: false,
      code: "ACTOR_ALREADY_ASSIGNED",
      error: `${participant.name} já está ocupando "${otherLabel}" neste período.`
    };
  }

  return { ok: true, code: "OK", participant, role: roleMeta };
}

/**
 * Authoritative validation of assigning Aitusa's versatile +2 support.
 */
export function validateAitusaSupportAssignment({
  roleId,
  action,
  leyCalmingUnlocked = false,
  roster,
  user = null,
  isGM = false
} = {}) {
  if (!isGM && user && !canUserControlAitusa(user, { aitusaActor: roster?.aitusa?.actorRef, altarionActor: roster?.altarionActor })) {
    return {
      ok: false,
      code: "PERMISSION_DENIED",
      error: "Apenas Altarion ou o Mestre pode escolher a função apoiada por Aitusa (+2)."
    };
  }

  // Clearing support is always valid
  if (!roleId) {
    return { ok: true, code: "OK", roleId: null };
  }

  const roleMeta = EXPEDITION_ROLES_BY_ID[roleId];
  if (!roleMeta || !roleMeta.aitusaCompatible) {
    return {
      ok: false,
      code: "INCOMPATIBLE_ROLE",
      error: "Aitusa não pode apoiar esta função."
    };
  }

  const activeRoles = getRolesForAction(action, { leyCalmingUnlocked });
  if (!activeRoles.some(r => r.id === roleId)) {
    return {
      ok: false,
      code: "ROLE_NOT_IN_ACTION",
      error: `A função "${roleMeta.label}" não pertence à ação atual.`
    };
  }

  return { ok: true, code: "OK", roleId, role: roleMeta };
}

/**
 * Authoritative validation of releasing a role.
 */
export function validateRoleRelease({ roleId, roles = {}, roster, user = null, isGM = false } = {}) {
  const occupantId = String(roles?.[roleId] || "").trim();
  if (!occupantId) {
    return { ok: true, code: "ALREADY_EMPTY", wasEmpty: true };
  }
  if (isGM) {
    return { ok: true, code: "OK", occupantId };
  }
  const participant = roster?.byId?.[occupantId];
  if (!participant || !user || !doesUserOwnActor(user, participant.actorRef)) {
    return {
      ok: false,
      code: "PERMISSION_DENIED",
      error: "Você só pode liberar funções ocupadas pelo seu próprio personagem."
    };
  }
  return { ok: true, code: "OK", occupantId };
}
