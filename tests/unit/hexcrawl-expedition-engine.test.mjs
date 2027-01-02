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
  CAMP_OUTCOMES,
  EXPEDITION_ACTION_IDS,
  EXPEDITION_PERIODS,
  EXPEDITION_ROLE_IDS,
  MODULE_ID,
  ROLE_VISIBILITY,
  sanitizePublicExpeditionSnapshot,
  SECRET_ROLL_NOTICE_PT
} = await import("../../scripts/hexcrawl/expedition-constants.js");

const {
  buildExpeditionChatCardsHtml,
  runEldaloreResolutionEngine
} = await import("../../scripts/hexcrawl/expedition-engine.js");

const {
  getExpeditionGmState,
  registerExpeditionResolutionEngine,
  resetExpeditionStateCachesForTests,
  resolveExpeditionPeriod,
  saveExpeditionGmState,
  undoLastResolution
} = await import("../../scripts/hexcrawl/expedition-state.js");

const { renderExpeditionPanelHtml } = await import("../../scripts/hexcrawl/expedition-panel.js");
const { collectExpeditionParticipants } = await import("../../scripts/hexcrawl/expedition-participants.js");
const { HEX_STATUS } = await import("../../scripts/hexcrawl/hexcrawl-constants.js");
const { HEX_GRID_TYPES } = await import("../../scripts/hexcrawl/hexcrawl-grid.js");
const {
  getPublicHexState,
  saveGmHexData
} = await import("../../scripts/hexcrawl/hexcrawl-storage.js");

/* -------------------------------------------- */
/*  Test Doubles & Deterministic Roll Helper    */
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

function createDeterministicRoller(mapOrQueue) {
  if (Array.isArray(mapOrQueue)) {
    let idx = 0;
    return () => {
      const val = mapOrQueue[Math.min(idx, mapOrQueue.length - 1)];
      idx++;
      return val;
    };
  }
  return (_sides, meta) => {
    const tag = meta?.tag || "";
    if (Object.prototype.hasOwnProperty.call(mapOrQueue, tag)) {
      return mapOrQueue[tag];
    }
    return mapOrQueue.default ?? 10;
  };
}

function createMockScene({ id = "scene-eldalore-p2", name = "Eldalore", hexes = {} } = {}) {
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
  saves = {},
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

  return {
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
        str: { mod: abilities.str ?? 0, save: { value: saves.str ?? (abilities.str ?? 0) } },
        dex: { mod: abilities.dex ?? 0, save: { value: saves.dex ?? (abilities.dex ?? 0) } },
        con: { mod: abilities.con ?? 0, save: { value: saves.con ?? (abilities.con ?? 0) } },
        int: { mod: abilities.int ?? 0, save: { value: saves.int ?? (abilities.int ?? 0) } },
        wis: { mod: abilities.wis ?? 0, save: { value: saves.wis ?? (abilities.wis ?? 0) } },
        cha: { mod: abilities.cha ?? 0, save: { value: saves.cha ?? (abilities.cha ?? 0) } }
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
}

function createPartyFixture() {
  const altarion = createMockActor({
    id: "act-altarion",
    name: "Altarion Talendris",
    ownerUserId: "usr-altarion",
    abilities: { dex: 1, con: 3, int: 2, wis: 1 },
    saves: { con: 6, wis: 1 },
    skills: { arc: 5, inv: 5, nat: 5, prc: 2, sur: 4, ste: 1 },
    spell1: { value: 4, max: 4 },
    plague: { storedEC: 2 },
    darkvision: 60,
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
    abilities: { con: 1, int: 4, wis: 2 },
    saves: { con: 1, wis: 5 },
    skills: { arc: 8, inv: 6, prc: 2, sur: 2, nat: 6 },
    spell1: { value: 4, max: 4 },
    plague: { ec: 1, dc: 11 },
    darkvision: 0, // No darkvision -> tests -4 Patrol penalty without light!
    items: []
  });

  const parva = createMockActor({
    id: "act-parva",
    name: "Parva",
    ownerUserId: "usr-parva",
    abilities: { dex: 2, con: 2, int: 1, wis: 3, cha: 4 },
    saves: { con: 2, wis: 3 },
    skills: { inv: 3, prc: 3, ste: 2, sur: 5 },
    pact: { value: 2, max: 2 },
    plague: { ec: 2, dc: 12 },
    darkvision: 60,
    items: [{ name: "Cartographer's Tools", type: "tool" }]
  });

  const kyrion = createMockActor({
    id: "act-kyrion",
    name: "Kyrion",
    ownerUserId: "usr-kyrion",
    abilities: { dex: 3, con: 2, wis: 2 },
    saves: { con: 5, wis: 2 },
    skills: { ste: 6, prc: 7, sur: 4 },
    plague: { ec: 1, dc: 11 },
    darkvision: 60,
    items: [{ name: "Deathless Nature", type: "feat" }]
  });

  const passiflora = createMockActor({
    id: "act-passiflora",
    name: "Passiflora",
    type: "npc",
    abilities: { con: 1, wis: 2, int: 1 },
    saves: { con: 1, wis: 4 },
    skills: { sur: 5, nat: 6, arc: 4, prc: 4, ste: 3 },
    darkvision: 60
  });

  return {
    altarion,
    aitusa,
    flinn,
    parva,
    kyrion,
    passiflora,
    all: [altarion, aitusa, flinn, parva, kyrion, passiflora]
  };
}

function makeFakeGame({ user, users, actors, scenes, journals, settings = {} }) {
  const mkColl = arr => ({
    contents: arr,
    [Symbol.iterator]: () => arr[Symbol.iterator](),
    get: id => arr.find(x => x.id === id) || null,
    find: fn => arr.find(fn) || null
  });
  const settingsMap = new Map(Object.entries(settings));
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
    settings: {
      settings: settingsMap,
      get(mod, key) {
        return settingsMap.get(`${mod}.${key}`);
      }
    }
  };
}

/* -------------------------------------------- */
/*  REQ-4 AC1, AC2, AC3: Day Travel Pipeline    */
/* -------------------------------------------- */

test("REQ-4: Exact order (Acalmar Ley -> Batedor -> Mapa -> Forragear), Ley zeroing, multi-hex worst mod, Green/Yellow updates & full Undo", async () => {
  resetExpeditionStateCachesForTests();
  registerExpeditionResolutionEngine(runEldaloreResolutionEngine);

  const party = createPartyFixture();
  party.altarion.system.attributes.exhaustion = 2; // Exhaustion -2 must stack flat on Scout!

  const scene = createMockScene({
    hexes: {
      A1: { status: HEX_STATUS.EXPLORED, thoroughlyExplored: false } // Already Amarelo (+2 on map revisit!)
    }
  });
  const store = createMockJournalStore();
  const gmUser = { id: "usr-gm", name: "Albedo", isGM: true, active: true };
  const playerUser = { id: "usr-parva", name: "Parva", isGM: false, active: true };
  const g = makeFakeGame({
    user: gmUser,
    users: [gmUser, playerUser],
    actors: party.all,
    scenes: [scene],
    journals: store.journals
  });

  // Seed multi-hex route: A1 (Verão, -1, Ley 1, Amarelo) -> B2 (Bosques Gelados, -3, Ley 4, Inexplorado)
  await saveGmHexData(
    scene,
    "A1",
    { name: "Clareira", biomeId: "bosques-de-verao", pjCost: 2, scoutMod: -1, leyLevel: 1 },
    { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder }
  );
  await saveGmHexData(
    scene,
    "B2",
    { name: "Geleira", biomeId: "bosques-gelados", pjCost: 3, scoutMod: -3, leyLevel: 4 },
    { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder }
  );

  const initial = getExpeditionGmState(scene, { g });
  initial.action = EXPEDITION_ACTION_IDS.TRAVEL;
  initial.gmConfig.currentHexCoord = "A1";
  initial.gmConfig.traversedHexCoords = ["A1", "B2"];
  initial.gmConfig.leyCalmingUnlocked = true;
  initial.gmConfig.weather = "adverse"; // -2
  initial.gmConfig.affinity = 5; // Welcoming: +1 Scout
  initial.roles = {
    [EXPEDITION_ROLE_IDS.CALM_LEY]: party.flinn.id,     // Arc +8 vs CD 18 (Ley 4)
    [EXPEDITION_ROLE_IDS.SCOUT]: party.altarion.id,      // Sur +4, Biome -3, Ley 0 (calmed!), Weather -2, Affinity +1, Exh -2, Aitusa +2 => totalMod = 0
    [EXPEDITION_ROLE_IDS.CARTOGRAPHER]: party.parva.id,  // bestAb +3 + Tools +3 = +6 vs CD 14 (denso)
    [EXPEDITION_ROLE_IDS.FORAGE_MOVE]: party.passiflora.id // max(nat 6, sur 5) = +6 vs CD 17 (15 + 2)
  };
  initial.aitusaSupport = EXPEDITION_ROLE_IDS.SCOUT;

  await saveExpeditionGmState(scene, initial, {
    g,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder
  });

  // 1. Resolve with Acalmar Ley SUCCEEDING (d20=12 -> 12+8=20 vs CD 18)
  const rollFn = createDeterministicRoller({
    [EXPEDITION_ROLE_IDS.CALM_LEY]: 12,        // 12 + 8 = 20 >= 18 -> SUCCESS!
    [EXPEDITION_ROLE_IDS.SCOUT]: 12,           // 12 + (4 -3 +0 -2 +1 -2 +2) = 12 >= 12 -> SUCCESS! (would FAIL if Ley -4 wasn't zeroed!)
    [EXPEDITION_ROLE_IDS.CARTOGRAPHER]: 8,     // 8 + 6 = 14 >= 14 -> BOTH A1 and B2 become Verde (CATALOGED)!
    [EXPEDITION_ROLE_IDS.FORAGE_MOVE]: 15,     // 15 + 6 = 21 >= 17 -> SUCCESS!
    forage_move_rations: 3                     // +3 plant rations
  });

  const res = await resolveExpeditionPeriod(scene, {
    g,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder,
    extraOptions: { rollFn, emitChat: false }
  });

  assert.equal(res.ok, true);
  assert.equal(res.gmState.pjSpent, 5, "2 PJ (A1) + 3 PJ (B2) = 5 PJ");
  assert.equal(res.gmState.period, EXPEDITION_PERIODS.AFTERNOON, "5 PJ spent transitions Morning -> Afternoon");

  const [calmRec, scoutRec, mapRec, forageRec] = res.entry.result.roleResults;
  assert.equal(calmRec.roleId, EXPEDITION_ROLE_IDS.CALM_LEY);
  assert.equal(calmRec.outcome, "success");
  assert.equal(calmRec.dc, 18);
  assert.equal(res.entry.result.gmExtras.wildMagicSummary.before.level, 4);
  assert.equal(res.entry.result.gmExtras.wildMagicSummary.after.level, 2, "Wild Magic must drop by 2 levels (4 -> 2)");

  // Verify Ley penalty was ZEROED on Scout in the same resolution and all flat modifiers are transparent
  assert.equal(scoutRec.roleId, EXPEDITION_ROLE_IDS.SCOUT);
  assert.equal(scoutRec.outcome, "success");
  assert.equal(scoutRec.totalMod, 0);
  assert.ok(scoutRec.modifiers.some(m => m.label === "Ley Acalmada" && m.value === 0));
  assert.ok(scoutRec.modifiers.some(m => m.label === "Bioma" && m.value === -3));
  assert.ok(scoutRec.modifiers.some(m => m.label === "Clima (Adverso)" && m.value === -2));
  assert.ok(scoutRec.modifiers.some(m => m.label.startsWith("Exaustão") && m.value === -2));
  assert.ok(scoutRec.modifiers.some(m => m.label === "Aitusa +2" && m.value === 2));

  // Verify Escrever Mapa updated BOTH A1 and B2 to Verde (CATALOGED)
  assert.equal(mapRec.outcome, "success");
  assert.equal(getPublicHexState(scene, "A1").status, HEX_STATUS.CATALOGED);
  assert.equal(getPublicHexState(scene, "B2").status, HEX_STATUS.CATALOGED);

  // Verify Forragear em Movimento generated +3 plant rations
  assert.equal(forageRec.outcome, "success");
  assert.equal(res.gmState.supplies.plantRations, 15, "12 base + 3 foraged = 15");

  // Strict anti-spoiler check on public snapshot & chat cards
  const pubSnap = sanitizePublicExpeditionSnapshot(res.gmState, scene.id);
  const pubScout = pubSnap.lastResult.roleResults.find(r => r.roleId === EXPEDITION_ROLE_IDS.SCOUT);
  assert.equal(pubScout.secretNotice, SECRET_ROLL_NOTICE_PT);
  assert.equal(pubScout.rollTotal, undefined);
  assert.equal(pubScout.dc, undefined);

  const cards = buildExpeditionChatCardsHtml({ gmState: res.gmState, entry: res.entry, sceneName: scene.name });
  assert.ok(cards.publicHtml.includes(SECRET_ROLL_NOTICE_PT));
  assert.equal(cards.publicHtml.includes("B2"), false, "Public chat card must NEVER leak unrevealed hex coords");
  assert.equal(cards.publicHtml.includes("Acolhedora"), false, "Public chat card must NEVER leak affinity");
  assert.ok(cards.gmHtml.includes("Ley Acalmada"), "GM chat card must show full modifier breakdown");

  // REQ-6: Undo must revert PJ, Period, Supplies AND both Hex Map statuses (A1 -> Amarelo, B2 -> Inexplorado)!
  const undone = await undoLastResolution(scene, {
    g,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder
  });
  assert.equal(undone.ok, true);
  assert.equal(undone.gmState.pjSpent, 0);
  assert.equal(undone.gmState.period, EXPEDITION_PERIODS.MORNING);
  assert.equal(undone.gmState.supplies.plantRations, 12);
  assert.equal(getPublicHexState(scene, "A1").status, HEX_STATUS.EXPLORED);
  assert.equal(getPublicHexState(scene, "B2").status, HEX_STATUS.UNEXPLORED);
});

test("REQ-4: Scout failure rolls 1d6 GM-only deviation (1-2 left, 3-4 right, 5-6 circles), Green hex exempts Scout, March -3, Explore 2x PJ, Reorient, Night Travel +4 PJ & +1 Exh", async () => {
  resetExpeditionStateCachesForTests();
  registerExpeditionResolutionEngine(runEldaloreResolutionEngine);

  const party = createPartyFixture();
  const scene = createMockScene({
    hexes: {
      G1: { status: HEX_STATUS.CATALOGED, thoroughlyExplored: false }
    }
  });
  const store = createMockJournalStore();
  const gmUser = { id: "usr-gm", name: "Albedo", isGM: true, active: true };
  const playerUser = { id: "usr-parva", name: "Parva", isGM: false, active: true };
  const g = makeFakeGame({
    user: gmUser,
    users: [gmUser, playerUser],
    actors: party.all,
    scenes: [scene],
    journals: store.journals
  });

  await saveGmHexData(
    scene,
    "G1",
    { name: "Trilha Segura", biomeId: "bosques-de-verao", pjCost: 2, scoutMod: -1, leyLevel: 0 },
    { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder }
  );
  await saveGmHexData(
    scene,
    "D4",
    { name: "Charco Profundo", biomeId: "charco-feerico", pjCost: 4, scoutMod: -3, leyLevel: 3 },
    { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder }
  );

  // 1. Green hex automatically exempts Scout and costs 1 PJ
  let st = getExpeditionGmState(scene, { g });
  st.action = EXPEDITION_ACTION_IDS.TRAVEL;
  st.gmConfig.currentHexCoord = "G1";
  st.gmConfig.traversedHexCoords = ["G1"];
  st.roles = { [EXPEDITION_ROLE_IDS.SCOUT]: party.altarion.id };
  await saveExpeditionGmState(scene, st, { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder });

  const greenRes = await resolveExpeditionPeriod(scene, {
    g,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder,
    extraOptions: { emitChat: false }
  });
  assert.equal(greenRes.gmState.pjSpent, 1, "Cataloged Green hex must cost 1 PJ");
  assert.equal(greenRes.entry.result.roleResults[0].outcome, "exempt", "Green hex must exempt Scout check");

  // 2. March on D4 with Calm Ley FAILED -> Scout fails with March -3 + Ley -3 + Biome -3 -> 1d6 = 5 (Círculos, GM-only!)
  st = getExpeditionGmState(scene, { g });
  st.action = EXPEDITION_ACTION_IDS.MARCH;
  st.gmConfig.currentHexCoord = "D4";
  st.gmConfig.traversedHexCoords = ["D4"];
  st.gmConfig.leyCalmingUnlocked = true;
  st.roles = {
    [EXPEDITION_ROLE_IDS.CALM_LEY]: party.flinn.id,
    [EXPEDITION_ROLE_IDS.SCOUT]: party.altarion.id,
    [EXPEDITION_ROLE_IDS.CARTOGRAPHER]: party.altarion.id // No Cartographer tools -> -2 penalty!
  };
  await saveExpeditionGmState(scene, st, { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder });

  const marchRes = await resolveExpeditionPeriod(scene, {
    g,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder,
    extraOptions: {
      emitChat: false,
      rollFn: createDeterministicRoller({
        [EXPEDITION_ROLE_IDS.CALM_LEY]: 2, // 2 + 8 - 3 = 7 < 16 -> FAIL
        [EXPEDITION_ROLE_IDS.SCOUT]: 10,   // 10 + 4 - 3 - 3 - 3 = 5 < 12 -> FAIL!
        scout_deviation: 5,                // 5-6 -> Círculos!
        [EXPEDITION_ROLE_IDS.CARTOGRAPHER]: 5 // 5 + 2 - 2 (no tools) - 3 (march) = 2 < 16 -> FAIL -> Amarelo
      })
    }
  });

  assert.equal(marchRes.gmState.pjSpent, 3, "1 PJ prior + (4/2 = 2 PJ March) = 3 PJ");
  const scoutFail = marchRes.entry.result.roleResults.find(r => r.roleId === EXPEDITION_ROLE_IDS.SCOUT);
  assert.equal(scoutFail.outcome, "failure");
  assert.equal(scoutFail.deviation.code, "circles");
  assert.equal(scoutFail.deviation.roll, 5);
  assert.ok(scoutFail.modifiers.some(m => m.label === "Ley Nível 3" && m.value === -3));
  assert.ok(scoutFail.modifiers.some(m => m.label === "Marchar" && m.value === -3));

  const mapNoTools = marchRes.entry.result.roleResults.find(r => r.roleId === EXPEDITION_ROLE_IDS.CARTOGRAPHER);
  assert.ok(mapNoTools.modifiers.some(m => m.label === "Sem Ferramentas de Cartógrafo" && m.value === -2));
  assert.equal(getPublicHexState(scene, "D4").status, HEX_STATUS.EXPLORED, "Failed Escrever Mapa marks hex Amarelo");

  // Player DOM must NOT contain deviation 1d6 or "Círculos"
  const roster = collectExpeditionParticipants({ allyActorIds: [party.passiflora.id], g });
  const playerHtml = renderExpeditionPanelHtml({
    isGM: false,
    sceneName: scene.name,
    publicState: marchRes.publicSnapshot,
    gmState: marchRes.gmState,
    roster,
    user: playerUser
  });
  assert.equal(playerHtml.includes("Círculos"), false, "Deviation must NEVER appear in Player DOM");
  assert.equal(playerHtml.includes("Desvio Secreto"), false, "GM callout must NEVER appear in Player DOM");

  const gmHtml = renderExpeditionPanelHtml({
    isGM: true,
    sceneName: scene.name,
    gmState: marchRes.gmState,
    roster,
    user: gmUser
  });
  assert.ok(gmHtml.includes("Desvio Secreto"), "GM DOM must show secret 1d6 deviation callout");
  assert.ok(gmHtml.includes("Círculos"));

  // 3. Explorar Minuciosamente on D4 (2× PJ = 8 PJ capped at max, marks thoroughlyExplored = true)
  st = getExpeditionGmState(scene, { g });
  st.pjSpent = 1;
  st.action = EXPEDITION_ACTION_IDS.EXPLORE;
  st.gmConfig.currentHexCoord = "D4";
  st.gmConfig.traversedHexCoords = [];
  st.roles = { [EXPEDITION_ROLE_IDS.EXPLORE_SEARCH]: party.flinn.id };
  await saveExpeditionGmState(scene, st, { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder });

  const exploreRes = await resolveExpeditionPeriod(scene, {
    g,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder,
    extraOptions: { emitChat: false, rollFn: createDeterministicRoller({ [EXPEDITION_ROLE_IDS.EXPLORE_SEARCH]: 16 }) }
  });
  assert.equal(exploreRes.gmState.pjSpent, 9, "1 PJ + 8 PJ (2×4) = 9 PJ");
  assert.equal(getPublicHexState(scene, "D4").thoroughlyExplored, true, "Explore must mark thoroughlyExplored on Hex Map");

  // 4. Viagem Noturna (+4 PJ, -4 Batedor, +1 automatic Exhaustion on all active participants)
  st = getExpeditionGmState(scene, { g });
  st.action = EXPEDITION_ACTION_IDS.NIGHT_TRAVEL;
  st.gmConfig.currentHexCoord = "D4";
  st.roles = { [EXPEDITION_ROLE_IDS.SCOUT]: party.altarion.id };
  await saveExpeditionGmState(scene, st, { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder });

  const nightRes = await resolveExpeditionPeriod(scene, {
    g,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder,
    extraOptions: { emitChat: false, rollFn: createDeterministicRoller({ [EXPEDITION_ROLE_IDS.SCOUT]: 18 }) }
  });
  assert.equal(nightRes.gmState.nightTravelBonus, 4);
  assert.equal(nightRes.gmState.period, EXPEDITION_PERIODS.NIGHT);
  assert.equal(party.flinn.system.attributes.exhaustion, 1, "Night Travel must apply +1 automatic Exhaustion");
  const nightScout = nightRes.entry.result.roleResults.find(r => r.roleId === EXPEDITION_ROLE_IDS.SCOUT);
  assert.ok(nightScout.modifiers.some(m => m.label === "Noite" && m.value === -4));

  // Undo Night Travel reverts Exhaustion back to 0!
  await undoLastResolution(scene, { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder });
  assert.equal(party.flinn.system.attributes.exhaustion, 0);
});

/* -------------------------------------------- */
/*  REQ-5 & REQ-6: Camp Engine + Full Undo      */
/* -------------------------------------------- */

test("REQ-5 & REQ-6: Camp matrix (Safe / Detected / Ambush +1 Exh), Hunt/Gather (+5 margin & Predator), Vigília 1st-circle slot (+3), Supplies, Arcane Plague EC & Atomic Undo", async () => {
  resetExpeditionStateCachesForTests();
  registerExpeditionResolutionEngine(runEldaloreResolutionEngine);

  const party = createPartyFixture();
  const scene = createMockScene();
  const store = createMockJournalStore();
  const gmUser = { id: "usr-gm", name: "Albedo", isGM: true, active: true };
  const g = makeFakeGame({
    user: gmUser,
    users: [gmUser],
    actors: party.all,
    scenes: [scene],
    journals: store.journals
  });

  // Seed a Ley 4 Terras Queimadas hex (Hunt CD 16 -4, Gather CD 17 -4, Camo CD 14, Vigília CD 18)
  await saveGmHexData(
    scene,
    "E7",
    { name: "Cinzas de Eldarion", biomeId: "terras-queimadas", pjCost: 3, scoutMod: -2, leyLevel: 4 },
    { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder }
  );

  let st = getExpeditionGmState(scene, { g });
  st.day = 3;
  st.period = EXPEDITION_PERIODS.AFTERNOON;
  st.pjSpent = 9;
  st.action = EXPEDITION_ACTION_IDS.CAMP;
  st.gmConfig.currentHexCoord = "E7";
  st.gmConfig.affinity = 0; // Neutral
  st.gmConfig.campConditions = {
    fireOrLightVisible: false,      // No light -> Flinn (darkvision=0) gets -4 on Patrol!
    heavyArmorCountOverride: null,  // Auto-detects Altarion Plate = 1 (-2 Camo)
    aitusaUnsheltered: true,        // -2 Camo
    vigilSpendSlot: true,           // Flinn spends 1st-circle slot for +3!
    patrolDc: 14
  };
  st.roles = {
    [EXPEDITION_ROLE_IDS.CAMOUFLAGE]: party.kyrion.id, // Ste +6 -2 (heavy) -2 (Aitusa) = +2 vs CD 14
    [EXPEDITION_ROLE_IDS.PATROL_1]: party.flinn.id,    // Prc +2 -4 (no darkvision & no light!) = -2 vs CD 14
    [EXPEDITION_ROLE_IDS.PATROL_2]: party.kyrion.id,   // Prc +7 vs CD 14
    [EXPEDITION_ROLE_IDS.HUNT]: party.parva.id,        // Sur +5 -4 (Burned) = +1 vs CD 16
    [EXPEDITION_ROLE_IDS.GATHER]: party.passiflora.id, // Nat +6 -4 (Burned) = +2 vs CD 17
    [EXPEDITION_ROLE_IDS.ARCANE_VIGIL]: party.flinn.id // Arc +8 +3 (1st slot) = +11 vs CD 18
  };
  await saveExpeditionGmState(scene, st, { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder });

  // Case A: Ambush with Surprise (Camo FAILS + Patrol 1 FAILS), Hunt succeeds by 5+ (+2 extra meat) AND rolls 1 on predator d6,
  // Gather succeeds by 5+ (+1 Erva Feérica), Vigília succeeds spending 1st-circle slot (-1 Flinn spell1),
  // Arcane Plague: Flinn FAILS (+1 EC -> 2), Parva PASSES (keeps 2), Kyrion FAILS (+1 EC -> 2), Altarion EXEMPT!
  const campAmbush = await resolveExpeditionPeriod(scene, {
    g,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder,
    extraOptions: {
      emitChat: false,
      rollFn: createDeterministicRoller({
        [EXPEDITION_ROLE_IDS.CAMOUFLAGE]: 5,    // 5 + 2 = 7 < 14 -> FAIL
        [EXPEDITION_ROLE_IDS.PATROL_1]: 10,     // 10 - 2 = 8 < 14 -> FAIL (no darkvision & no light -4!)
        [EXPEDITION_ROLE_IDS.PATROL_2]: 12,     // 12 + 7 = 19 >= 14 -> PASS
        [EXPEDITION_ROLE_IDS.HUNT]: 20,         // 20 + 1 = 21 vs CD 16 -> margin +5 (+2 bonus meat!)
        hunt_meat_d4: 3,                        // max(2, 3 + WIS 3) + 2 = 8 meats!
        hunt_predator_d6: 1,                    // 1 on 1d6 -> PREDATOR ALERT!
        [EXPEDITION_ROLE_IDS.GATHER]: 20,       // 20 + 2 = 22 vs CD 17 -> margin +5 (+1 Erva Feérica!)
        gather_veg_d4: 4,                       // 4 + 2 = 6 veg + 6 water + 1 Erva Feérica!
        [EXPEDITION_ROLE_IDS.ARCANE_VIGIL]: 8,  // 8 + 8 + 3 (slot) = 19 >= 18 -> SUCCESS!
        [`plague_con_${party.flinn.id}`]: 5,    // 5 + 1 = 6 < CD 11 -> FAIL (+1 EC -> 2)
        [`plague_con_${party.parva.id}`]: 15,   // 15 + 2 = 17 >= CD 12 -> PASS (stays EC 2)
        [`plague_con_${party.kyrion.id}`]: 2    // 2 + 5 = 7 < CD 11 -> FAIL (+1 EC -> 2)
      })
    }
  });

  assert.equal(campAmbush.ok, true);
  assert.equal(campAmbush.gmState.day, 4);
  assert.equal(campAmbush.gmState.period, EXPEDITION_PERIODS.MORNING);
  assert.equal(campAmbush.gmState.pjSpent, 0);

  // 1. Verify Camouflage x Patrol = AMBUSH WITH SURPRISE (+1 Exhaustion on everyone!)
  const gex = campAmbush.entry.result.gmExtras;
  assert.equal(gex.campOutcome.id, CAMP_OUTCOMES.AMBUSH_SURPRISE);
  assert.equal(gex.campOutcome.longRestCompleted, false);
  const p1Rec = campAmbush.entry.result.roleResults.find(r => r.roleId === EXPEDITION_ROLE_IDS.PATROL_1);
  assert.ok(p1Rec.modifiers.some(m => m.label.includes("Sem Visão no Escuro") && m.value === -4));

  // Verify ALL mutations merged atomically on Flinn (spell1 -1 AND exhaustion +1 AND plague EC +1!)
  assert.equal(party.flinn.system.spells.spell1.value, 3, "Flinn must lose 1 first-circle slot for Vigília Arcana");
  assert.equal(party.flinn.system.attributes.exhaustion, 1, "Ambush with Surprise must apply +1 Exhaustion to Flinn");
  assert.equal(party.flinn.flags[MODULE_ID].plague.ec, 2, "Flinn Arcane Plague must advance EC 1 -> 2");
  assert.equal(party.flinn.flags[MODULE_ID].plague.dc, 12);

  assert.equal(party.parva.system.attributes.exhaustion, 1);
  assert.equal(party.parva.flags[MODULE_ID].plague.ec, 2, "Parva passed Plague save -> stays EC 2");
  assert.equal(party.kyrion.flags[MODULE_ID].plague.ec, 2, "Kyrion failed Plague save -> EC 1 -> 2");

  // 2. Verify Hunt (+8 meat + predator alert) & Gather (+6 veg, +6 water, +1 Fey Herb) minus Daily Consumption
  // Humanoids eating: Altarion, Flinn, Parva, Passiflora = 4 (Kyrion = 0!); Aitusa = 2 meats!
  // Base supplies: 12 veg, 6 meat, 12 water, 0 herbs
  // Net: veg = 12 + 6 - 4 = 14; meat = 6 + 8 - 2 = 12; water = 12 + 6 - 4 = 14; herbs = 1
  assert.equal(gex.predatorAlert, true);
  assert.equal(gex.huntMeta.meatProduced, 8);
  assert.equal(gex.gatherMeta.feyHerbs, 1);
  assert.equal(campAmbush.gmState.supplies.plantRations, 14);
  assert.equal(campAmbush.gmState.supplies.meatRations, 12);
  assert.equal(campAmbush.gmState.supplies.water, 14);
  assert.equal(campAmbush.gmState.supplies.feyHerbs, 1);

  // 3. Verify Arcane Plague table has Altarion exempt + 3 bearers
  const plagueRows = campAmbush.entry.result.publicExtras.plagueRows;
  assert.equal(plagueRows.find(r => r.actorId === party.altarion.id).exempt, true);
  assert.equal(plagueRows.find(r => r.actorId === party.flinn.id).nextEc, 2);

  // 4. REQ-6: Atomic Undo of the ENTIRE Camp resolution restores EVERY single mutation!
  const undoRes = await undoLastResolution(scene, {
    g,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder
  });
  assert.equal(undoRes.ok, true);
  assert.equal(undoRes.gmState.day, 3);
  assert.equal(undoRes.gmState.period, EXPEDITION_PERIODS.AFTERNOON);
  assert.equal(undoRes.gmState.pjSpent, 9);
  assert.equal(undoRes.gmState.supplies.plantRations, 12);
  assert.equal(undoRes.gmState.supplies.meatRations, 6);
  assert.equal(undoRes.gmState.supplies.water, 12);
  assert.equal(undoRes.gmState.supplies.feyHerbs, 0);
  assert.equal(party.flinn.system.spells.spell1.value, 4, "Undo must restore Flinn 1st-circle slot");
  assert.equal(party.flinn.system.attributes.exhaustion, 0, "Undo must restore Flinn exhaustion");
  assert.equal(party.flinn.flags[MODULE_ID].plague.ec, 1, "Undo must restore Flinn Arcane Plague EC");
  assert.equal(party.kyrion.flags[MODULE_ID].plague.ec, 1, "Undo must restore Kyrion Arcane Plague EC");
  assert.equal(party.parva.system.attributes.exhaustion, 0);

  // Case B: Detected Encounter (Camo FAILS + BOTH Patrols PASS -> Long Rest preserved, NO +1 Exhaustion!)
  const campDetected = await resolveExpeditionPeriod(scene, {
    g,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder,
    extraOptions: {
      emitChat: false,
      rollFn: createDeterministicRoller({
        [EXPEDITION_ROLE_IDS.CAMOUFLAGE]: 3,   // FAIL
        [EXPEDITION_ROLE_IDS.PATROL_1]: 18,    // 18 - 2 = 16 >= 14 -> PASS
        [EXPEDITION_ROLE_IDS.PATROL_2]: 10,    // 10 + 7 = 17 >= 14 -> PASS
        [EXPEDITION_ROLE_IDS.HUNT]: 8,         // FAIL by >5 -> predator alert
        hunt_predator_d6: 4,
        [EXPEDITION_ROLE_IDS.GATHER]: 5,       // FAIL
        [EXPEDITION_ROLE_IDS.ARCANE_VIGIL]: 10,// PASS
        default: 15
      })
    }
  });
  assert.equal(campDetected.entry.result.gmExtras.campOutcome.id, CAMP_OUTCOMES.DETECTED_ENCOUNTER);
  assert.equal(campDetected.entry.result.gmExtras.campOutcome.longRestCompleted, true);
  assert.equal(party.flinn.system.attributes.exhaustion, 0, "Detected Encounter preserves Long Rest without +1 Exhaustion");
  assert.equal(campDetected.entry.result.gmExtras.predatorAlert, true, "Hunt fail by 5+ triggers predator alert even when 1d6 != 1");

  // Undo Case B and verify Case C: Safe Night (Camo PASSES)
  await undoLastResolution(scene, { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder });
  const campSafe = await resolveExpeditionPeriod(scene, {
    g,
    JournalEntryClass: store.MockJournalEntry,
    FolderClass: store.MockFolder,
    extraOptions: {
      emitChat: false,
      rollFn: createDeterministicRoller({
        [EXPEDITION_ROLE_IDS.CAMOUFLAGE]: 15, // 15 + 2 = 17 >= 14 -> PASS!
        [EXPEDITION_ROLE_IDS.PATROL_1]: 2,    // Even if patrol rolls low, Safe Night wins!
        [EXPEDITION_ROLE_IDS.PATROL_2]: 2,
        [EXPEDITION_ROLE_IDS.ARCANE_VIGIL]: 10,
        default: 15
      })
    }
  });
  assert.equal(campSafe.entry.result.gmExtras.campOutcome.id, CAMP_OUTCOMES.SAFE_NIGHT);
  assert.equal(campSafe.entry.result.gmExtras.campOutcome.longRestCompleted, true);
});

test("REQ-4 & REQ-5 Edge Cases: Reorient, Short Rest EC 1+ reminder, Autumn -1 & Allied +2/+2 Camp, Ley 3/4/5 night effects, Plague Dormancy & Separated Chat Reports", async () => {
  resetExpeditionStateCachesForTests();
  const { emitExpeditionChatReports } = await import("../../scripts/hexcrawl/expedition-engine.js");
  registerExpeditionResolutionEngine(runEldaloreResolutionEngine, { chatReporter: emitExpeditionChatReports });

  const party = createPartyFixture();
  const scene = createMockScene();
  const store = createMockJournalStore();
  const gmUser = { id: "usr-gm", name: "Albedo", isGM: true, active: true };
  const playerUser = { id: "usr-flinn", name: "Flinn", isGM: false, active: true };
  const g = makeFakeGame({
    user: gmUser,
    users: [gmUser, playerUser],
    actors: party.all,
    scenes: [scene],
    journals: store.journals,
    settings: { [`${MODULE_ID}.plagueDormancy`]: true }
  });

  // Capture emitted ChatMessage.create calls
  const chatLog = [];
  const origChatMsg = globalThis.ChatMessage;
  globalThis.ChatMessage = {
    getWhisperRecipients: () => [gmUser],
    async create(data) {
      chatLog.push(data);
      return data;
    }
  };

  try {
    await saveGmHexData(
      scene,
      "C5",
      { name: "Folhagem de Outono", biomeId: "matas-de-outono", pjCost: 3, scoutMod: -2, leyLevel: 5 },
      { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder }
    );

    // 1. Short Rest -> costs 1 PJ and warns about EC 1+ characters
    let st = getExpeditionGmState(scene, { g });
    st.action = EXPEDITION_ACTION_IDS.SHORT_REST;
    st.gmConfig.currentHexCoord = "C5";
    await saveExpeditionGmState(scene, st, { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder });

    const sr = await resolveExpeditionPeriod(scene, {
      g,
      JournalEntryClass: store.MockJournalEntry,
      FolderClass: store.MockFolder
    });
    assert.equal(sr.gmState.pjSpent, 1);
    assert.ok(sr.entry.result.publicExtras.alerts.some(a => a.includes("EC 1+")));
    assert.equal(chatLog.length, 2, "Must emit 1 public chat card + 1 GM whisper card");
    assert.equal(chatLog[0].whisper, undefined, "First card must be public");
    assert.deepEqual(chatLog[1].whisper, [gmUser.id], "Second card must be GM-only whisper");

    // 2. Reorient -> costs 1 PJ, secret test only GM sees
    chatLog.length = 0;
    st = getExpeditionGmState(scene, { g });
    st.action = EXPEDITION_ACTION_IDS.REORIENT;
    st.gmConfig.leyCalmingUnlocked = true;
    st.roles = {
      [EXPEDITION_ROLE_IDS.CALM_LEY]: party.flinn.id,
      [EXPEDITION_ROLE_IDS.REORIENT_SCOUT]: party.passiflora.id
    };
    await saveExpeditionGmState(scene, st, { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder });

    const reo = await resolveExpeditionPeriod(scene, {
      g,
      JournalEntryClass: store.MockJournalEntry,
      FolderClass: store.MockFolder,
      extraOptions: {
        rollFn: createDeterministicRoller({
          [EXPEDITION_ROLE_IDS.CALM_LEY]: 15,       // 15 + 8 = 23 >= 20 -> Ley 5 calmed!
          [EXPEDITION_ROLE_IDS.REORIENT_SCOUT]: 10  // 10 + 5 - 2 (biome) + 0 (calmed) = 13 >= 12 -> PASS
        })
      }
    });
    assert.equal(reo.gmState.pjSpent, 2);
    const reoRow = reo.entry.result.roleResults.find(r => r.roleId === EXPEDITION_ROLE_IDS.REORIENT_SCOUT);
    assert.equal(reoRow.outcome, "success");
    assert.ok(chatLog[0].content.includes(SECRET_ROLL_NOTICE_PT), "Public chat card must hide Reorient roll behind secret notice");
    assert.equal(chatLog[0].content.includes("C5"), false, "Public chat card must NOT leak unrevealed hex C5");

    // 3. Camp in Autumn (-1 Camo) + Allied Affinity (+2 Camo & +2 Patrol) + Ley 5 WITHOUT Vigil (blocks Long Rest!) + Plague Dormancy active!
    st = getExpeditionGmState(scene, { g });
    st.action = EXPEDITION_ACTION_IDS.CAMP;
    st.gmConfig.affinity = 9; // Allied (+2 Camo, +2 Patrol)
    st.gmConfig.campConditions = {
      fireOrLightVisible: true, // -2 Camo, removes no-darkvision penalty on Patrol
      heavyArmorCountOverride: 0,
      aitusaUnsheltered: false,
      vigilSpendSlot: false,
      patrolDc: 14
    };
    st.roles = {
      [EXPEDITION_ROLE_IDS.CAMOUFLAGE]: party.kyrion.id,
      [EXPEDITION_ROLE_IDS.PATROL_1]: party.kyrion.id,
      [EXPEDITION_ROLE_IDS.PATROL_2]: party.kyrion.id
      // No Arcane Vigil in Ley 5!
    };
    await saveExpeditionGmState(scene, st, { g, JournalEntryClass: store.MockJournalEntry, FolderClass: store.MockFolder });

    const campLey5 = await resolveExpeditionPeriod(scene, {
      g,
      JournalEntryClass: store.MockJournalEntry,
      FolderClass: store.MockFolder,
      extraOptions: { emitChat: false, rollFn: createDeterministicRoller({ default: 12 }) }
    });
    const camoRec = campLey5.entry.result.roleResults.find(r => r.roleId === EXPEDITION_ROLE_IDS.CAMOUFLAGE);
    assert.ok(camoRec.modifiers.some(m => m.label.includes("Outono") && m.value === -1));
    assert.ok(camoRec.modifiers.some(m => m.label.includes("Afinidade") && m.value === 2));
    assert.ok(camoRec.modifiers.some(m => m.label.includes("Fogueira") && m.value === -2));

    const p1Rec = campLey5.entry.result.roleResults.find(r => r.roleId === EXPEDITION_ROLE_IDS.PATROL_1);
    assert.ok(p1Rec.modifiers.some(m => m.label.includes("Afinidade") && m.value === 2));

    assert.equal(campLey5.entry.result.gmExtras.campOutcome.longRestCompleted, false, "Ley 5 without Vigil must block Long Rest");
    assert.equal(campLey5.entry.result.publicExtras.plagueRows.length, 0, "Plague dormancy must skip daily Arcane Plague tests");
    assert.ok(campLey5.entry.result.publicExtras.alerts.some(a => a.includes("dormência")));
  } finally {
    globalThis.ChatMessage = origChatMsg;
  }
});
