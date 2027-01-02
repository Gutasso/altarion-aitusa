import test from "node:test";
import assert from "node:assert/strict";
import { installFoundryStubs } from "../helpers/foundry-stubs.mjs";

installFoundryStubs();

globalThis.CONST.GRID_TYPES = {
  GRIDLESS: 0,
  SQUARE: 1,
  HEXODDR: 2,
  HEXEVENR: 3,
  HEXODDQ: 4,
  HEXEVENQ: 5
};
globalThis.CONST.DOCUMENT_OWNERSHIP_LEVELS = {
  NONE: 0,
  LIMITED: 1,
  OBSERVER: 2,
  OWNER: 3
};

const {
  AITUSA_SUPPORT_BONUS,
  computeRouteMetricsForGm,
  DAILY_PJ_POOL,
  DEFAULT_ROLE_VISIBILITY,
  EXPEDITION_ACTION_IDS,
  EXPEDITION_PERIODS,
  EXPEDITION_ROLE_IDS,
  EXPEDITION_SOCKET_TYPES,
  getAffinityTier,
  getRolesForAction,
  MODULE_ID,
  NIGHT_TRAVEL_BONUS_PJ,
  ROLE_VISIBILITY,
  sanitizePublicExpeditionSnapshot,
  SECRET_ROLL_NOTICE_PT,
  SOCKET_CHANNEL
} = await import("../../scripts/hexcrawl/expedition-constants.js");

const {
  collectExpeditionParticipants,
  getParticipantRoleBonus,
  validateAitusaSupportAssignment,
  validateRoleAssignment
} = await import("../../scripts/hexcrawl/expedition-participants.js");

const {
  applyIncomingPublicExpeditionSnapshot,
  commitResolutionTransaction,
  computeNextExpeditionTimeState,
  getExpeditionGmState,
  getExpeditionPublicState,
  registerExpeditionResolutionEngine,
  resetExpeditionStateCachesForTests,
  resolveExpeditionPeriod,
  undoLastResolution
} = await import("../../scripts/hexcrawl/expedition-state.js");

const { CoriaExpeditionSocket } = await import("../../scripts/hexcrawl/expedition-socket.js");
const { renderExpeditionPanelHtml } = await import("../../scripts/hexcrawl/expedition-panel.js");
const { HEX_STATUS } = await import("../../scripts/hexcrawl/hexcrawl-constants.js");
const { HEX_GRID_TYPES } = await import("../../scripts/hexcrawl/hexcrawl-grid.js");
const {
  getPublicHexState,
  saveGmHexData
} = await import("../../scripts/hexcrawl/hexcrawl-storage.js");
const { buildHexcrawlSceneControl, CoriaHexcrawl } = await import("../../scripts/hexcrawl.js");

/* -------------------------------------------- */
/*  Test Doubles                                */
/* -------------------------------------------- */

function applyDotUpdate(target, updates) {
  for (const [dotKey, value] of Object.entries(updates || {})) {
    const parts = dotKey.split(".");
    let cursor = target;
    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (!cursor[part] || typeof cursor[part] !== "object") {
        cursor[part] = {};
      }
      cursor = cursor[part];
    }
    const last = parts[parts.length - 1];
    if (last.startsWith("-=")) {
      delete cursor[last.slice(2)];
    } else {
      cursor[last] = structuredClone(value);
    }
  }
}

function createMockScene({ id = "scene-eldalore", name = "Eldalore", hexes = {} } = {}) {
  return {
    id,
    name,
    width: 2400,
    height: 1800,
    grid: { type: HEX_GRID_TYPES.HEXODDR, size: 100 },
    flags: {
      [MODULE_ID]: {
        hexcrawl: {
          enabled: true,
          hexes: structuredClone(hexes)
        }
      }
    },
    getFlag(mod, key) {
      return this.flags?.[mod]?.[key];
    },
    async update(data) {
      applyDotUpdate(this, data);
      return this;
    }
  };
}

function createMockJournalStore() {
  const journals = [];
  let seq = 1;

  class MockJournalEntry {
    static async create(data) {
      const doc = {
        id: `je-${seq++}`,
        name: data.name,
        folder: data.folder || null,
        ownership: structuredClone(data.ownership || { default: 0 }),
        flags: structuredClone(data.flags || {}),
        pages: (data.pages || []).map((p, idx) => ({
          id: `pg-${seq}-${idx}`,
          ...structuredClone(p)
        })),
        getFlag(mod, key) {
          return this.flags?.[mod]?.[key];
        },
        async update(upd) {
          applyDotUpdate(this, upd);
          return this;
        },
        async updateEmbeddedDocuments(_type, updates) {
          for (const u of updates) {
            const p = this.pages.find(x => x.id === u._id);
            if (p) applyDotUpdate(p, u);
          }
          return this.pages;
        },
        async createEmbeddedDocuments(_type, items) {
          for (const it of items) {
            this.pages.push({ id: `pg-${seq++}`, ...structuredClone(it) });
          }
          return this.pages;
        }
      };
      journals.push(doc);
      return doc;
    }
  }

  class MockFolder {
    static async create(data) {
      return { id: `fld-${seq++}`, ...structuredClone(data) };
    }
  }

  return { journals, MockJournalEntry, MockFolder };
}

function createMockActor({
  id,
  name,
  type = "character",
  ownerUserId = null,
  abilities = {},
  skills = {},
  items = [],
  exhaustion = 0,
  spell1 = null,
  pact = null,
  plague = null,
  prof = 3,
  darkvision = 60
} = {}) {
  const ownership = { default: 0 };
  if (ownerUserId) ownership[ownerUserId] = 3;

  const actor = {
    id,
    name,
    type,
    img: `icons/${id}.png`,
    hasPlayerOwner: Boolean(ownerUserId),
    ownership,
    system: {
      attributes: {
        prof,
        exhaustion,
        senses: { ranges: { darkvision } }
      },
      abilities: {
        str: { mod: abilities.str ?? 0 },
        dex: { mod: abilities.dex ?? 0 },
        con: { mod: abilities.con ?? 0 },
        int: { mod: abilities.int ?? 0 },
        wis: { mod: abilities.wis ?? 0 },
        cha: { mod: abilities.cha ?? 0 }
      },
      skills: Object.fromEntries(
        Object.entries(skills).map(([k, total]) => [k, { total }])
      ),
      spells: {
        ...(spell1 ? { spell1: { value: spell1.value, max: spell1.max } } : {}),
        ...(pact ? { pact: { value: pact.value, max: pact.max } } : {})
      },
      tools: {}
    },
    items,
    flags: plague ? { [MODULE_ID]: { plague: structuredClone(plague) } } : {},
    testUserPermission(user, level) {
      if (user?.isGM) return true;
      return Number(this.ownership[user?.id] ?? this.ownership.default ?? 0) >= level;
    },
    async update(data) {
      applyDotUpdate(this, data);
      return this;
    }
  };
  return actor;
}

function createCampaignActors() {
  const altarion = createMockActor({
    id: "act-altarion",
    name: "Altarion Talendris",
    ownerUserId: "usr-altarion",
    abilities: { dex: 1, int: 2, wis: 0 },
    skills: { arc: 5, inv: 5, nat: 5, prc: 2, sur: 2, ste: 1 },
    spell1: { value: 4, max: 4 },
    plague: { storedEC: 2 },
    items: [
      { name: "Ancestral Trance", type: "feat" },
      { name: "Plate Armor", type: "equipment", system: { equipped: true, properties: new Set(["stealthDisadvantage"]) } }
    ]
  });

  const aitusa = createMockActor({
    id: "act-aitusa",
    name: "Aitusa",
    ownerUserId: "usr-altarion",
    abilities: { str: 2, int: 2, wis: 1 },
    skills: { arc: 4, inv: 4 },
    items: [{ name: "Dragon's Food", type: "feat" }]
  });

  const flinn = createMockActor({
    id: "act-flinn",
    name: "Flinn Encantor",
    ownerUserId: "usr-flinn",
    abilities: { int: 4, wis: 2 },
    skills: { arc: 8, inv: 6, prc: 2, sur: 2, nat: 4 },
    spell1: { value: 4, max: 4 },
    plague: { ec: 1, dc: 11 },
    items: [{ name: "Darkvision", type: "feat" }]
  });

  const parva = createMockActor({
    id: "act-parva",
    name: "Parva",
    ownerUserId: "usr-parva",
    abilities: { dex: 2, int: 0, wis: 1, cha: 4 },
    skills: { inv: 2, prc: 1, ste: 2, sur: 1 },
    pact: { value: 2, max: 2 },
    plague: { ec: 2, dc: 12 },
    items: [{ name: "Cartographer's Tools", type: "tool" }]
  });

  const kyrion = createMockActor({
    id: "act-kyrion",
    name: "Kyrion",
    ownerUserId: "usr-kyrion",
    abilities: { dex: 3, wis: 2 },
    skills: { ste: 4, prc: 5, sur: 2 },
    plague: { ec: 1, dc: 11 },
    items: [
      { name: "Deathless Nature", type: "feat" },
      { name: "Scale Mail", type: "equipment", system: { equipped: true, stealth: true } }
    ]
  });

  const passiflora = createMockActor({
    id: "act-passiflora",
    name: "Passiflora",
    type: "npc",
    abilities: { wis: 2, int: 1 },
    skills: { sur: 5, nat: 6, arc: 4, prc: 4, ste: 3 }
  });

  const backupAltarion = createMockActor({
    id: "act-altarion-bak",
    name: "Altarion_Backup",
    type: "character"
  });

  const backupFlinn = createMockActor({
    id: "act-flinn-bak",
    name: "Flinn_Bakcup",
    type: "character"
  });

  return {
    altarion,
    aitusa,
    flinn,
    parva,
    kyrion,
    passiflora,
    backupAltarion,
    backupFlinn,
    all: [altarion, aitusa, flinn, parva, kyrion, passiflora, backupAltarion, backupFlinn]
  };
}

function makeFakeGame({ user, users, actors, scenes, journals, socket }) {
  const mkColl = arr => ({
    contents: arr,
    [Symbol.iterator]: () => arr[Symbol.iterator](),
    get: id => arr.find(x => x.id === id) || null,
    find: fn => arr.find(fn) || null
  });
  return {
    ready: true,
    user,
    users: Object.assign(mkColl(users), {
      activeGM: users.find(u => u.isGM && u.active) || null
    }),
    actors: mkColl(actors),
    scenes: mkColl(scenes),
    journal: mkColl(journals),
    folders: mkColl([]),
    socket
  };
}

/* -------------------------------------------- */
/*  REQ-1: Dynamic Roster & Backup Exclusion    */
/* -------------------------------------------- */

test("REQ-1: Dynamic participant loader excludes *_Backup/*_Bakcup, separates Aitusa (+2), supports Passiflora & adapts to class/PC changes", () => {
  const actors = createCampaignActors();
  const gmUser = { id: "usr-gm", name: "Albedo", isGM: true, active: true };
  const fakeGame = makeFakeGame({
    user: gmUser,
    users: [gmUser],
    actors: actors.all,
    scenes: [],
    journals: [],
    socket: null
  });

  const roster = collectExpeditionParticipants({
    allyActorIds: [actors.passiflora.id],
    g: fakeGame
  });

  const names = roster.participants.map(p => p.name);
  assert.ok(names.includes("Altarion Talendris"));
  assert.ok(names.includes("Flinn Encantor"));
  assert.ok(names.includes("Parva"));
  assert.ok(names.includes("Kyrion"));
  assert.ok(names.includes("Passiflora"));
  assert.equal(names.some(n => /backup|bakcup/i.test(n)), false, "Backup actors must be strictly excluded");
  assert.equal(names.includes("Aitusa"), false, "Aitusa must be separated as versatile +2 support, not a regular slot occupant");
  assert.ok(roster.aitusa && roster.aitusa.bonus === AITUSA_SUPPORT_BONUS);

  // Heavy armor with stealth disadvantage auto-detection (Altarion Plate + Kyrion Scale Mail)
  assert.equal(roster.detectedHeavyArmorCount, 2);

  // Special traits auto-detected
  assert.equal(roster.byId[actors.kyrion.id].canCoverBothPatrolTurns, true);
  assert.equal(roster.byId[actors.altarion.id].hasTrance, true);
  assert.equal(roster.byId[actors.passiflora.id].isPassiflora, true);
  assert.equal(roster.byId[actors.parva.id].hasCartographerTools, true);

  // Adapt dynamically to future class/skill changes (Flinn Mystic) & new 5th PC (Fred)
  actors.flinn.system.skills.sur = { total: 7 };
  const fred = createMockActor({
    id: "act-fred",
    name: "Fred",
    type: "character",
    ownerUserId: "usr-fred",
    skills: { sur: 6, prc: 5 }
  });
  fred.hasPlayerOwner = true;
  const lairAction = createMockActor({
    id: "act-lair",
    name: "Lair Action",
    type: "character"
  });
  lairAction.hasPlayerOwner = false;
  lairAction.folder = { name: "Bosses" };
  const oOlho = createMockActor({
    id: "act-olho",
    name: "O Olho",
    type: "character"
  });
  oOlho.hasPlayerOwner = false;
  oOlho.folder = { name: "Especiais" };

  actors.all.push(fred, lairAction, oOlho);
  const refreshed = collectExpeditionParticipants({ allyActorIds: [], g: fakeGame });
  assert.equal(refreshed.byId[actors.flinn.id].skills.sur, 7);
  assert.ok(refreshed.byId[fred.id], "New PC Fred must appear dynamically without hardcoding");
  assert.equal(refreshed.byId[lairAction.id], undefined, "GM utility character 'Lair Action' must be excluded");
  assert.equal(refreshed.byId[oOlho.id], undefined, "GM utility character 'O Olho' must be excluded");
});

/* -------------------------------------------- */
/*  REQ-3: Exclusivity, Passiflora, Kyrion, Aitusa */
/* -------------------------------------------- */

test("REQ-3: Exclusivity rules, Kyrion 2-turn Patrol, Passiflora restrictions, and Aitusa +2 support validation", () => {
  const actors = createCampaignActors();
  const gmUser = { id: "usr-gm", name: "Albedo", isGM: true, active: true };
  const altarionUser = { id: "usr-altarion", name: "Altarion", isGM: false, active: true };
  const parvaUser = { id: "usr-parva", name: "Parva", isGM: false, active: true };
  const fakeGame = makeFakeGame({
    user: gmUser,
    users: [gmUser, altarionUser, parvaUser],
    actors: actors.all,
    scenes: [],
    journals: [],
    socket: null
  });
  const roster = collectExpeditionParticipants({
    allyActorIds: [actors.passiflora.id],
    g: fakeGame
  });

  // 1. Max 1 participant per role
  const rolesDay = { [EXPEDITION_ROLE_IDS.SCOUT]: actors.altarion.id };
  const dupRole = validateRoleAssignment({
    roleId: EXPEDITION_ROLE_IDS.SCOUT,
    actorId: actors.parva.id,
    roles: rolesDay,
    action: EXPEDITION_ACTION_IDS.TRAVEL,
    leyCalmingUnlocked: true,
    roster,
    user: parvaUser,
    isGM: false
  });
  assert.equal(dupRole.ok, false);
  assert.equal(dupRole.code, "ROLE_OCCUPIED");

  // 2. Same participant cannot hold 2 conflicting roles in the same period
  const doubleDuty = validateRoleAssignment({
    roleId: EXPEDITION_ROLE_IDS.CARTOGRAPHER,
    actorId: actors.altarion.id,
    roles: rolesDay,
    action: EXPEDITION_ACTION_IDS.TRAVEL,
    leyCalmingUnlocked: true,
    roster,
    user: altarionUser,
    isGM: false
  });
  assert.equal(doubleDuty.ok, false);
  assert.equal(doubleDuty.code, "ACTOR_ALREADY_ASSIGNED");

  // 3. Kyrion (Deathless Nature) CAN cover Patrol Turn 1 AND Patrol Turn 2 simultaneously
  const rolesCamp = { [EXPEDITION_ROLE_IDS.PATROL_1]: actors.kyrion.id };
  const kyrionPatrol2 = validateRoleAssignment({
    roleId: EXPEDITION_ROLE_IDS.PATROL_2,
    actorId: actors.kyrion.id,
    roles: rolesCamp,
    action: EXPEDITION_ACTION_IDS.CAMP,
    roster,
    isGM: true
  });
  assert.equal(kyrionPatrol2.ok, true, "Kyrion with Deathless Nature must be allowed on both Patrol turns");

  // Kyrion still CANNOT combine Patrol + Camouflage
  const kyrionConflict = validateRoleAssignment({
    roleId: EXPEDITION_ROLE_IDS.CAMOUFLAGE,
    actorId: actors.kyrion.id,
    roles: rolesCamp,
    action: EXPEDITION_ACTION_IDS.CAMP,
    roster,
    isGM: true
  });
  assert.equal(kyrionConflict.ok, false);
  assert.equal(kyrionConflict.code, "ACTOR_ALREADY_ASSIGNED");

  // 4. Passiflora canonical restrictions: blocked in Escrever Mapa, Camuflagem & Caça; max 1 Patrol turn
  for (const [roleId, action] of [
    [EXPEDITION_ROLE_IDS.CARTOGRAPHER, EXPEDITION_ACTION_IDS.TRAVEL],
    [EXPEDITION_ROLE_IDS.CAMOUFLAGE, EXPEDITION_ACTION_IDS.CAMP],
    [EXPEDITION_ROLE_IDS.HUNT, EXPEDITION_ACTION_IDS.CAMP]
  ]) {
    const res = validateRoleAssignment({
      roleId,
      actorId: actors.passiflora.id,
      roles: {},
      action,
      leyCalmingUnlocked: true,
      roster,
      isGM: true
    });
    assert.equal(res.ok, false, `Passiflora must be blocked from ${roleId}`);
    assert.equal(res.code, "PASSIFLORA_RESTRICTED");
  }

  // Passiflora allowed in Batedor, Coleta, Acalmar Linha Ley, and 1 Patrol turn
  for (const [roleId, action] of [
    [EXPEDITION_ROLE_IDS.SCOUT, EXPEDITION_ACTION_IDS.TRAVEL],
    [EXPEDITION_ROLE_IDS.CALM_LEY, EXPEDITION_ACTION_IDS.TRAVEL],
    [EXPEDITION_ROLE_IDS.GATHER, EXPEDITION_ACTION_IDS.CAMP],
    [EXPEDITION_ROLE_IDS.PATROL_1, EXPEDITION_ACTION_IDS.CAMP]
  ]) {
    const res = validateRoleAssignment({
      roleId,
      actorId: actors.passiflora.id,
      roles: {},
      action,
      leyCalmingUnlocked: true,
      roster,
      isGM: true
    });
    assert.equal(res.ok, true, `Passiflora must be allowed in ${roleId}`);
  }

  // Passiflora CANNOT take both Patrol turns
  const passifloraPatrol2 = validateRoleAssignment({
    roleId: EXPEDITION_ROLE_IDS.PATROL_2,
    actorId: actors.passiflora.id,
    roles: { [EXPEDITION_ROLE_IDS.PATROL_1]: actors.passiflora.id },
    action: EXPEDITION_ACTION_IDS.CAMP,
    roster,
    isGM: true
  });
  assert.equal(passifloraPatrol2.ok, false);
  assert.equal(passifloraPatrol2.code, "PASSIFLORA_ONE_PATROL_ONLY");

  // 5. Aitusa +2 support: Altarion or GM can assign, other players cannot, cannot occupy a regular slot
  const aitusaDirect = validateRoleAssignment({
    roleId: EXPEDITION_ROLE_IDS.SCOUT,
    actorId: actors.aitusa.id,
    roles: {},
    action: EXPEDITION_ACTION_IDS.TRAVEL,
    roster,
    isGM: true
  });
  assert.equal(aitusaDirect.ok, false);
  assert.equal(aitusaDirect.code, "AITUSA_SUPPORT_ONLY");

  const parvaMoveAitusa = validateAitusaSupportAssignment({
    roleId: EXPEDITION_ROLE_IDS.SCOUT,
    action: EXPEDITION_ACTION_IDS.TRAVEL,
    roster,
    user: parvaUser,
    isGM: false
  });
  assert.equal(parvaMoveAitusa.ok, false);

  const altarionMoveAitusa = validateAitusaSupportAssignment({
    roleId: EXPEDITION_ROLE_IDS.SCOUT,
    action: EXPEDITION_ACTION_IDS.TRAVEL,
    roster,
    user: altarionUser,
    isGM: false
  });
  assert.equal(altarionMoveAitusa.ok, true);
  assert.equal(altarionMoveAitusa.roleId, EXPEDITION_ROLE_IDS.SCOUT);
});

/* -------------------------------------------- */
/*  REQ-1 & REQ-2: Socket Relay & Anti-Spoiler  */
/* -------------------------------------------- */

test("REQ-1 & REQ-2: Real-time GM Socket Relay syncs seats/Ready Check & NEVER leaks GM secrets to non-GM payloads or DOM", async () => {
  resetExpeditionStateCachesForTests();
  CoriaExpeditionSocket.resetForTests();

  const actors = createCampaignActors();
  const scene = createMockScene();
  const store = createMockJournalStore();

  const gmUser = { id: "usr-gm", name: "Albedo", isGM: true, active: true };
  const altarionUser = { id: "usr-altarion", name: "Altarion", isGM: false, active: true };
  const parvaUser = { id: "usr-parva", name: "Parva", isGM: false, active: true };
  const users = [gmUser, altarionUser, parvaUser];

  // Live in-memory socket bus capturing every packet emitted on the wire
  const emittedWirePackets = [];
  const createBusSide = clientGetter => ({
    emit(channel, payload) {
      assert.equal(channel, SOCKET_CHANNEL);
      const cloned = structuredClone(payload);
      emittedWirePackets.push(cloned);
      // Deliver asynchronously to every other simulated client
      queueMicrotask(() => {
        for (const peer of clientGetter()) {
          CoriaExpeditionSocket.handleSocketMessage(structuredClone(cloned), {
            g: peer.game,
            JournalEntryClass: store.MockJournalEntry,
            FolderClass: store.MockFolder
          });
        }
      });
    }
  });

  const peers = [];
  const gmGame = makeFakeGame({
    user: gmUser,
    users,
    actors: actors.all,
    scenes: [scene],
    journals: store.journals,
    socket: createBusSide(() => peers.filter(p => p.id !== "gm"))
  });
  const altarionGame = makeFakeGame({
    user: altarionUser,
    users,
    actors: actors.all,
    scenes: [scene],
    journals: store.journals,
    socket: createBusSide(() => peers.filter(p => p.id !== "altarion"))
  });
  const parvaGame = makeFakeGame({
    user: parvaUser,
    users,
    actors: actors.all,
    scenes: [scene],
    journals: store.journals,
    socket: createBusSide(() => peers.filter(p => p.id !== "parva"))
  });
  peers.push(
    { id: "gm", game: gmGame },
    { id: "altarion", game: altarionGame },
    { id: "parva", game: parvaGame }
  );

  // Seed secret hex data in GM Atlas
  await saveGmHexData(
    scene,
    "F12",
    { name: "Covil Secreto de Eldarion", biomeId: "terras-queimadas", leyLevel: 4, pjCost: 3, scoutMod: -2 },
    { g: gmGame, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder }
  );

  // GM configures secret state (hidden hex F12, severe weather, hostile affinity -6, Ley calming unlocked)
  await CoriaExpeditionSocket.mutateAsGm(
    scene,
    draft => {
      draft.gmConfig.currentHexCoord = "F12";
      draft.gmConfig.revealCurrentHexToPlayers = false;
      draft.gmConfig.traversedHexCoords = ["F12"];
      draft.gmConfig.weather = "severe";
      draft.gmConfig.affinity = -6;
      draft.gmConfig.leyCalmingUnlocked = true;
      draft.gmConfig.campConditions.fireOrLightVisible = true;
    },
    { g: gmGame, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder }
  );

  // Player 1 (Altarion) claims Batedor, assigns Aitusa +2 to Batedor, and clicks Ready via socket relay
  const claimRes = await CoriaExpeditionSocket.claimRole(
    scene,
    EXPEDITION_ROLE_IDS.SCOUT,
    actors.altarion.id,
    { g: altarionGame }
  );
  assert.equal(claimRes.ok, true);

  const aitusaRes = await CoriaExpeditionSocket.setAitusaSupport(
    scene,
    EXPEDITION_ROLE_IDS.SCOUT,
    { g: altarionGame }
  );
  assert.equal(aitusaRes.ok, true);

  const readyRes = await CoriaExpeditionSocket.toggleReady(
    scene,
    actors.altarion.id,
    true,
    { g: altarionGame }
  );
  assert.equal(readyRes.ok, true);

  // Player 2 (Parva) claims Escrever Mapa via socket relay (NOT clicking Ready — GM must still be able to resolve!)
  const parvaClaim = await CoriaExpeditionSocket.claimRole(
    scene,
    EXPEDITION_ROLE_IDS.CARTOGRAPHER,
    actors.parva.id,
    { g: parvaGame }
  );
  assert.equal(parvaClaim.ok, true);

  // Wait a microtask tick for broadcasts to reach Parva & Altarion
  await new Promise(r => setTimeout(r, 15));

  const parvaPublicView = getExpeditionPublicState(scene, { g: parvaGame });
  assert.equal(parvaPublicView.roles[EXPEDITION_ROLE_IDS.SCOUT], actors.altarion.id);
  assert.equal(parvaPublicView.roles[EXPEDITION_ROLE_IDS.CARTOGRAPHER], actors.parva.id);
  assert.equal(parvaPublicView.aitusaSupport, EXPEDITION_ROLE_IDS.SCOUT);
  assert.equal(parvaPublicView.readyByParticipantId[actors.altarion.id], true);
  assert.equal(parvaPublicView.leyCalmingUnlocked, true);
  assert.equal(parvaPublicView.revealedHexCoord, null, "Hidden current hex MUST NOT leak to players");

  // GM resolves period even without 100% Ready!
  const resolved = await CoriaExpeditionSocket.resolvePeriodAsGm(scene, {
    g: gmGame,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder
  });
  assert.equal(resolved.ok, true);
  await new Promise(r => setTimeout(r, 15));

  // STRICT ANTI-SPOILER CHECK ON EVERY SINGLE SOCKET PACKET EVER EMITTED
  const gmBroadcastPackets = emittedWirePackets.filter(
    p => p.type === EXPEDITION_SOCKET_TYPES.SYNC_STATE || p.type === EXPEDITION_SOCKET_TYPES.ACTION_ACK
  );
  assert.ok(gmBroadcastPackets.length > 0);
  for (const pkt of gmBroadcastPackets) {
    const serialized = JSON.stringify(pkt);
    assert.equal(serialized.includes("gmConfig"), false, "gmConfig must NEVER appear in socket payload");
    assert.equal(serialized.includes("F12"), false, "Hidden hex coord F12 must NEVER appear in socket payload");
    assert.equal(serialized.includes("Covil Secreto"), false, "Secret hex name must NEVER leak");
    assert.equal(serialized.includes("beforeSnapshot"), false, "Undo snapshot must NEVER leak");
    assert.equal(serialized.includes("affinity"), false, "Eldalore affinity must NEVER leak");
    assert.equal(serialized.includes("weather"), false, "Secret weather must NEVER leak");
    assert.equal(serialized.includes("campConditions"), false, "Camp conditions must NEVER leak");
    assert.equal(serialized.includes("deviationD6"), false, "1d6 deviation must NEVER leak");
  }

  // Verify non-GM result shows ONLY "Rolagem enviada ao Mestre" for Batedor (GM-only default)
  const parvaAfterResolve = getExpeditionPublicState(scene, { g: parvaGame });
  const scoutPubRow = parvaAfterResolve.lastResult.roleResults.find(r => r.roleId === EXPEDITION_ROLE_IDS.SCOUT);
  assert.ok(scoutPubRow);
  assert.equal(scoutPubRow.visibility, ROLE_VISIBILITY.GM);
  assert.equal(scoutPubRow.secretNotice, SECRET_ROLL_NOTICE_PT);
  assert.equal(scoutPubRow.totalMod, undefined);
  assert.equal(scoutPubRow.rollTotal, undefined);
  assert.equal(scoutPubRow.dc, undefined);

  // Verify idempotence of sanitizePublicExpeditionSnapshot
  const once = sanitizePublicExpeditionSnapshot(resolved.gmState, scene.id);
  const twice = sanitizePublicExpeditionSnapshot(once, scene.id);
  assert.deepEqual(twice, once, "sanitizePublicExpeditionSnapshot must be strictly idempotent");

  // Verify DOM rendering isolation (Player DOM vs. GM DOM)
  const roster = collectExpeditionParticipants({ allyActorIds: [actors.passiflora.id], g: gmGame });
  const playerHtml = renderExpeditionPanelHtml({
    isGM: false,
    sceneName: scene.name,
    publicState: parvaAfterResolve,
    gmState: resolved.gmState, // even if mistakenly passed, !isGM must ignore it!
    roster,
    user: parvaUser
  });
  assert.equal(playerHtml.includes("data-action=\"resolvePeriod\""), false, "Player DOM must NOT contain Resolve button");
  assert.equal(playerHtml.includes("data-action=\"undoLast\""), false, "Player DOM must NOT contain Undo button");
  assert.equal(playerHtml.includes("Controle Exclusivo do Mestre"), false, "Player DOM must NOT contain GM control panel");
  assert.equal(playerHtml.includes("F12"), false, "Player DOM must NOT contain hidden hex F12");
  assert.equal(playerHtml.includes("Hostil"), false, "Player DOM must NOT contain secret affinity tier");
  assert.ok(playerHtml.includes(SECRET_ROLL_NOTICE_PT), "Player DOM must show neutral secret roll notice");

  const gmHtml = renderExpeditionPanelHtml({
    isGM: true,
    sceneName: scene.name,
    gmState: resolved.gmState,
    roster,
    user: gmUser,
    gmHexMap: { F12: { name: "Covil Secreto de Eldarion", biomeId: "terras-queimadas", leyLevel: 4, pjCost: 3, scoutMod: -2 } }
  });
  assert.ok(gmHtml.includes("data-action=\"resolvePeriod\""), "GM DOM must render Resolve button");
  assert.ok(gmHtml.includes("data-action=\"undoLast\""), "GM DOM must render Undo button");
  assert.ok(gmHtml.includes("Controle Exclusivo do Mestre"), "GM DOM must render GM control panel");
  assert.ok(gmHtml.includes("Hostil"), "GM DOM must show Eldalore affinity tier");

  // Toggle visibility of Batedor from GM-only -> Public and verify next resolution reflects immediately
  await CoriaExpeditionSocket.mutateAsGm(
    scene,
    draft => {
      draft.gmConfig.roleVisibility[EXPEDITION_ROLE_IDS.SCOUT] = ROLE_VISIBILITY.PUBLIC;
    },
    { g: gmGame, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder }
  );
  const secondResolve = await CoriaExpeditionSocket.resolvePeriodAsGm(scene, {
    g: gmGame,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder
  });
  const scoutNowPublic = secondResolve.publicSnapshot.lastResult.roleResults.find(
    r => r.roleId === EXPEDITION_ROLE_IDS.SCOUT
  );
  assert.equal(scoutNowPublic.visibility, ROLE_VISIBILITY.PUBLIC);
  assert.ok(scoutNowPublic.summary.includes("Aitusa +2"));
});

/* -------------------------------------------- */
/*  REQ-6: Transactional Undo (Travel & Camp)   */
/* -------------------------------------------- */

test("REQ-6: Atomic LIFO Undo restores Travel (PJ, Period, Hex Map statuses), Camp (Slot 1st circle, Exhaustion, Arcane Plague EC, Supplies) & handles manual edits gracefully", async () => {
  resetExpeditionStateCachesForTests();

  const actors = createCampaignActors();
  const scene = createMockScene({
    hexes: {
      B2: { status: HEX_STATUS.EXPLORED, thoroughlyExplored: false }
    }
  });
  const store = createMockJournalStore();
  const gmUser = { id: "usr-gm", name: "Albedo", isGM: true, active: true };
  const playerUser = { id: "usr-parva", name: "Parva", isGM: false, active: true };
  const gmGame = makeFakeGame({
    user: gmUser,
    users: [gmUser, playerUser],
    actors: actors.all,
    scenes: [scene],
    journals: store.journals,
    socket: null
  });
  const playerGame = makeFakeGame({
    user: playerUser,
    users: [gmUser, playerUser],
    actors: actors.all,
    scenes: [scene],
    journals: store.journals,
    socket: null
  });

  // Non-GM must NEVER be allowed to undo
  const deniedUndo = await undoLastResolution(scene, { g: playerGame });
  assert.equal(deniedUndo.ok, false);
  assert.equal(deniedUndo.code, "GM_ONLY");

  // --- Transaction 1: TRAVEL across C3 (unexplored -> explored) & B2 (explored -> cataloged + thorough), spending 5 PJ (Morning -> Afternoon turnover!) ---
  const t1 = await commitResolutionTransaction(
    scene,
    {
      action: EXPEDITION_ACTION_IDS.TRAVEL,
      pjCost: 5,
      hexUpdates: {
        C3: { status: HEX_STATUS.EXPLORED, thoroughlyExplored: false },
        B2: { status: HEX_STATUS.CATALOGED, thoroughlyExplored: true }
      },
      supplyDelta: { plantRations: 2 },
      publicSummary: "Viagem matinal concluída (5 PJ).",
      gmSummary: "Viagem matinal B2->C3 (5 PJ)."
    },
    { g: gmGame, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder }
  );
  assert.equal(t1.ok, true);
  assert.equal(t1.gmState.day, 1);
  assert.equal(t1.gmState.period, EXPEDITION_PERIODS.AFTERNOON, "Spending 5 PJ must flip Morning -> Afternoon");
  assert.equal(t1.gmState.pjSpent, 5);
  assert.equal(t1.gmState.supplies.plantRations, 14);
  assert.equal(getPublicHexState(scene, "C3").status, HEX_STATUS.EXPLORED);
  assert.equal(getPublicHexState(scene, "B2").status, HEX_STATUS.CATALOGED);
  assert.equal(getPublicHexState(scene, "B2").thoroughlyExplored, true);

  // --- Transaction 2: CAMP consuming supplies, spending 1st-circle slot (Flinn Vigília), applying +1 Exhaustion (Kyrion) and +1 Arcane Plague EC (Parva) ---
  assert.equal(actors.flinn.system.spells.spell1.value, 4);
  assert.equal(actors.kyrion.system.attributes.exhaustion, 0);
  assert.equal(actors.parva.flags[MODULE_ID].plague.ec, 2);

  const t2 = await commitResolutionTransaction(
    scene,
    {
      action: EXPEDITION_ACTION_IDS.CAMP,
      supplyDelta: { plantRations: -4, meatRations: -2, water: -4 },
      actorMutations: [
        { actorId: actors.flinn.id, spell1Delta: -1 },
        { actorId: actors.kyrion.id, exhaustionDelta: 1 },
        { actorId: actors.parva.id, plagueEcDelta: 1 }
      ],
      publicSummary: "Acampamento concluído; amanheceu o Dia 2.",
      gmSummary: "Acampamento: Vigília (-1 slot Flinn), Kyrion +1 Exaustão, Parva EC 3."
    },
    { g: gmGame, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder }
  );
  assert.equal(t2.ok, true);
  assert.equal(t2.gmState.day, 2);
  assert.equal(t2.gmState.period, EXPEDITION_PERIODS.MORNING);
  assert.equal(t2.gmState.pjSpent, 0);
  assert.equal(t2.gmState.supplies.plantRations, 10);
  assert.equal(t2.gmState.supplies.meatRations, 4);
  assert.equal(actors.flinn.system.spells.spell1.value, 3);
  assert.equal(actors.kyrion.system.attributes.exhaustion, 1);
  assert.equal(actors.parva.flags[MODULE_ID].plague.ec, 3);
  assert.equal(actors.parva.flags[MODULE_ID].plague.dc, 13);
  assert.equal(t2.gmState.history.length, 2);

  // Simulate GM manually editing Kyrion's exhaustion before clicking Undo
  await actors.kyrion.update({ "system.attributes.exhaustion": 2 });

  // --- UNDO 1 (LIFO -> reverts Transaction 2: Camp) ---
  const undoCamp = await undoLastResolution(scene, {
    g: gmGame,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder
  });
  assert.equal(undoCamp.ok, true);
  assert.equal(undoCamp.gmState.day, 1);
  assert.equal(undoCamp.gmState.period, EXPEDITION_PERIODS.AFTERNOON);
  assert.equal(undoCamp.gmState.pjSpent, 5);
  assert.equal(undoCamp.gmState.supplies.plantRations, 14);
  assert.equal(undoCamp.gmState.supplies.meatRations, 6);
  assert.equal(actors.flinn.system.spells.spell1.value, 4, "Flinn 1st-circle spell slot must be restored");
  assert.equal(actors.kyrion.system.attributes.exhaustion, 0, "Kyrion exhaustion must be restored");
  assert.equal(actors.parva.flags[MODULE_ID].plague.ec, 2, "Parva Arcane Plague EC must be restored");
  assert.equal(actors.parva.flags[MODULE_ID].plague.dc, 12);
  assert.ok(
    undoCamp.manualEditWarnings.some(w => w.includes("Kyrion")),
    "Undo must report graceful warning when GM manually edited a field post-resolution"
  );
  assert.equal(undoCamp.gmState.history.length, 1);

  // --- UNDO 2 (LIFO -> reverts Transaction 1: Travel & Hex Map statuses!) ---
  const undoTravel = await undoLastResolution(scene, {
    g: gmGame,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder
  });
  assert.equal(undoTravel.ok, true);
  assert.equal(undoTravel.gmState.day, 1);
  assert.equal(undoTravel.gmState.period, EXPEDITION_PERIODS.MORNING);
  assert.equal(undoTravel.gmState.pjSpent, 0);
  assert.equal(undoTravel.gmState.supplies.plantRations, 12);
  assert.equal(getPublicHexState(scene, "C3").status, HEX_STATUS.UNEXPLORED, "C3 must revert to unexplored");
  assert.equal(
    Object.prototype.hasOwnProperty.call(scene.flags[MODULE_ID].hexcrawl.hexes, "C3"),
    false,
    "Reverted unexplored hex key must be deleted from public scene flag (anti-spoiler)"
  );
  assert.equal(getPublicHexState(scene, "B2").status, HEX_STATUS.EXPLORED, "B2 must revert to Amarelo (explored)");
  assert.equal(getPublicHexState(scene, "B2").thoroughlyExplored, false);
  assert.equal(undoTravel.gmState.history.length, 0);
});

/* -------------------------------------------- */
/*  Extra Edge Cases: Night Travel, Multi-Hex   */
/*  Metrics, Affinity Tiers & Part 2 Plug-in    */
/* -------------------------------------------- */

test("REQ-1, REQ-2 & Part 2 Contract: Night Travel +4 PJ, Multi-Hex worst-modifier rule, Affinity tiers & resolution engine plug-in", async () => {
  // Night Travel adds +4 PJ
  const nightState = computeNextExpeditionTimeState(
    { day: 1, period: EXPEDITION_PERIODS.AFTERNOON, pjBaseMax: DAILY_PJ_POOL, pjSpent: 9, nightTravelBonus: 0 },
    { action: EXPEDITION_ACTION_IDS.NIGHT_TRAVEL, pjCost: 2 }
  );
  assert.equal(nightState.nightTravelBonus, NIGHT_TRAVEL_BONUS_PJ);
  assert.equal(nightState.pjSpent, 11);
  assert.equal(nightState.period, EXPEDITION_PERIODS.NIGHT);

  // Multi-hex route metrics: Green hex costs 1 PJ + no Scout test; worst scout & highest Ley across traversed hexes
  const metrics = computeRouteMetricsForGm({
    action: EXPEDITION_ACTION_IDS.TRAVEL,
    traversedHexCoords: ["A1", "B2", "C3"],
    gmHexMap: {
      A1: { biomeId: "bosques-de-verao", pjCost: 2, scoutMod: -1, leyLevel: 1 },
      B2: { biomeId: "bosques-gelados", pjCost: 3, scoutMod: -3, leyLevel: 4 },
      C3: { biomeId: "terras-queimadas", pjCost: 3, scoutMod: -2, leyLevel: 2 }
    },
    publicHexStates: {
      A1: { status: HEX_STATUS.CATALOGED, thoroughlyExplored: false }, // Verde => 1 PJ, sem Batedor!
      B2: { status: HEX_STATUS.UNEXPLORED, thoroughlyExplored: false },
      C3: { status: HEX_STATUS.EXPLORED, thoroughlyExplored: false }
    }
  });
  assert.equal(metrics.totalBasePj, 1 + 3 + 3);
  assert.equal(metrics.effectiveActionPj, 7);
  assert.equal(metrics.worstScoutMod, -3);
  assert.equal(metrics.highestLeyLevel, 4);
  assert.equal(metrics.allCataloged, false);

  // Affinity tiers match Eldalore canonical table
  assert.equal(getAffinityTier(-6).id, "hostile");
  assert.equal(getAffinityTier(-2).id, "suspicious");
  assert.equal(getAffinityTier(0).id, "neutral");
  assert.equal(getAffinityTier(5).id, "welcoming");
  assert.equal(getAffinityTier(8).id, "allied");

  // Default visibility has Batedor, Camuflagem, Patrulha & Reorientar as GM-only
  assert.equal(DEFAULT_ROLE_VISIBILITY[EXPEDITION_ROLE_IDS.SCOUT], ROLE_VISIBILITY.GM);
  assert.equal(DEFAULT_ROLE_VISIBILITY[EXPEDITION_ROLE_IDS.CAMOUFLAGE], ROLE_VISIBILITY.GM);
  assert.equal(DEFAULT_ROLE_VISIBILITY[EXPEDITION_ROLE_IDS.PATROL_1], ROLE_VISIBILITY.GM);
  assert.equal(DEFAULT_ROLE_VISIBILITY[EXPEDITION_ROLE_IDS.PATROL_2], ROLE_VISIBILITY.GM);
  assert.equal(DEFAULT_ROLE_VISIBILITY[EXPEDITION_ROLE_IDS.REORIENT_SCOUT], ROLE_VISIBILITY.GM);

  // Acalmar a Linha Ley hidden until unlocked
  const lockedRoles = getRolesForAction(EXPEDITION_ACTION_IDS.TRAVEL, { leyCalmingUnlocked: false });
  assert.equal(lockedRoles.some(r => r.id === EXPEDITION_ROLE_IDS.CALM_LEY), false);
  const unlockedRoles = getRolesForAction(EXPEDITION_ACTION_IDS.TRAVEL, { leyCalmingUnlocked: true });
  assert.equal(unlockedRoles.some(r => r.id === EXPEDITION_ROLE_IDS.CALM_LEY), true);

  // SceneControls includes Expedition button for BOTH players and GM
  const scene = createMockScene();
  const pCtrl = buildHexcrawlSceneControl({ scene, isGM: false });
  const gCtrl = buildHexcrawlSceneControl({ scene, isGM: true });
  assert.ok(pCtrl.tools.expedition && pCtrl.tools.expedition.button === true);
  assert.ok(gCtrl.tools.expedition && gCtrl.tools.expedition.button === true);

  // Part 2 Resolution Engine Plug-in contract works end-to-end with Undo
  resetExpeditionStateCachesForTests();
  const store = createMockJournalStore();
  const gmUser = { id: "usr-gm", name: "Albedo", isGM: true, active: true };
  const gmGame = makeFakeGame({
    user: gmUser,
    users: [gmUser],
    actors: createCampaignActors().all,
    scenes: [scene],
    journals: store.journals,
    socket: null
  });
  let engineCalled = false;
  registerExpeditionResolutionEngine(async () => {
    engineCalled = true;
    return {
      action: EXPEDITION_ACTION_IDS.TRAVEL,
      pjCost: 2,
      publicSummary: "Motor Parte 2 executou com sucesso.",
      gmSummary: "Motor Parte 2 GM."
    };
  });
  const res = await resolveExpeditionPeriod(scene, {
    g: gmGame,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder
  });
  assert.equal(engineCalled, true);
  assert.equal(res.ok, true);
  assert.equal(res.entry.publicSummary, "Motor Parte 2 executou com sucesso.");
  registerExpeditionResolutionEngine(null);

  // Sanity: CoriaHexcrawl exposes expedition helpers cleanly
  assert.equal(typeof CoriaHexcrawl.openExpeditionPanel, "function");
  assert.equal(typeof CoriaHexcrawl.registerExpeditionResolutionEngine, "function");
});
