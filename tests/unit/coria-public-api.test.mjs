import test from "node:test";
import assert from "node:assert/strict";
import {
  CoriaPublicApiManager,
  CORIA_API_VERSION,
  CORIA_FLAG_SCOPE
} from "../../scripts/coria-public-api.js";

function makeMockDocument(data, idPrefix = "doc", seq = { n: 1 }) {
  const doc = {
    id: `${idPrefix}_${seq.n++}`,
    ...structuredClone(data),
    getFlag(scope, key) {
      return this.flags?.[scope]?.[key];
    },
    async setFlag(scope, key, value) {
      this.flags = this.flags || {};
      this.flags[scope] = this.flags[scope] || {};
      this.flags[scope][key] = value;
      return this;
    },
    async update(patch) {
      for (const [k, v] of Object.entries(patch || {})) {
        if (k === "flags" && v && typeof v === "object") {
          this.flags = this.flags || {};
          for (const [sc, fv] of Object.entries(v)) {
            this.flags[sc] = { ...(this.flags[sc] || {}), ...fv };
          }
        } else {
          this[k] = structuredClone(v);
        }
      }
      this._updateCalls = (this._updateCalls || 0) + 1;
      return this;
    }
  };
  return doc;
}

function createMockFoundryEnv({ isGM = true, activeGmId = "gm1", userId = "gm1" } = {}) {
  const seq = { n: 1 };
  const folders = [];
  const items = [];
  const actors = [];
  const journal = [];
  const tables = [];
  const macros = [];

  const makeActor = (name, type = "character") => {
    const ownedItems = [];
    return {
      id: `act_${seq.n++}`,
      name,
      type,
      items: ownedItems,
      async createEmbeddedDocuments(docType, list) {
        assert.equal(docType, "Item");
        const created = list.map(d => makeMockDocument(d, "emb", seq));
        ownedItems.push(...created);
        return created;
      }
    };
  };

  actors.push(makeActor("Altarion Talendris", "character"));
  actors.push(makeActor("Altarion_Backup", "character"));
  actors.push(makeActor("Aitusa_Bakcup", "character"));

  const docClasses = {
    Folder: {
      async create(d) {
        const doc = makeMockDocument(d, "fld", seq);
        folders.push(doc);
        return doc;
      }
    },
    Item: {
      async create(d) {
        const doc = makeMockDocument(d, "itm", seq);
        items.push(doc);
        return doc;
      }
    },
    Actor: {
      async create(d) {
        const doc = makeMockDocument(d, "npc", seq);
        actors.push(doc);
        return doc;
      }
    },
    JournalEntry: {
      async create(d) {
        const doc = makeMockDocument(d, "jrn", seq);
        journal.push(doc);
        return doc;
      }
    },
    RollTable: {
      async create(d) {
        const doc = makeMockDocument(d, "tbl", seq);
        tables.push(doc);
        return doc;
      }
    },
    Macro: {
      async create(d) {
        const doc = makeMockDocument(d, "mac", seq);
        macros.push(doc);
        return doc;
      }
    }
  };

  const gameRef = {
    user: { id: userId, isGM },
    users: { activeGM: activeGmId ? { id: activeGmId, isGM: true } : null },
    folders,
    items,
    actors,
    journal,
    tables,
    macros
  };

  return { gameRef, docClasses, collections: { folders, items, actors, journal, tables, macros } };
}

test("CoriaAPI.content skips sync completely for non-GM or secondary GM clients", async () => {
  CoriaPublicApiManager.resetForTests();
  CoriaPublicApiManager.registerContent({
    moduleId: "homebrew-test",
    items: [{ id: "espada-teste", version: 1, data: { name: "Espada Teste", type: "weapon" } }]
  });

  const playerEnv = createMockFoundryEnv({ isGM: false, activeGmId: "gm1", userId: "player1" });
  const r1 = await CoriaPublicApiManager.syncAllContent({
    gameRef: playerEnv.gameRef,
    docClasses: playerEnv.docClasses
  });
  assert.equal(r1.skipped, true);
  assert.equal(r1.reason, "not-active-gm");
  assert.equal(playerEnv.collections.items.length, 0);

  const secondGmEnv = createMockFoundryEnv({ isGM: true, activeGmId: "gm1", userId: "gm2" });
  const r2 = await CoriaPublicApiManager.syncAllContent({
    gameRef: secondGmEnv.gameRef,
    docClasses: secondGmEnv.docClasses
  });
  assert.equal(r2.skipped, true);
  assert.equal(secondGmEnv.collections.items.length, 0);
});

test("CoriaAPI.content provisions all document types idempotently, respects gmLocked, and never touches Backup actors", async () => {
  CoriaPublicApiManager.resetForTests();
  const env = createMockFoundryEnv({ isGM: true, activeGmId: "gm1", userId: "gm1" });

  CoriaPublicApiManager.registerContent({
    moduleId: "academia-homebrew",
    folder: "Academia Arcana",
    folderColor: "#4c1d95",
    items: [
      {
        id: "bornal-arcano",
        version: 1,
        assignToActor: ["Altarion", "Altarion_Backup", "Aitusa_Bakcup"],
        data: { name: "Bornal de Preservação", type: "equipment", system: { weight: { value: 2 } } }
      }
    ],
    actors: [
      { id: "guardiao-arena", version: 1, data: { name: "Guardião da Arena", type: "npc" } }
    ],
    journals: [
      { id: "regras-arena", version: 1, data: { name: "Regulamento da Arena", pages: [] } }
    ],
    tables: [
      { id: "encontros-campus", version: 1, data: { name: "Eventos do Campus", formula: "1d6" } }
    ],
    macros: [
      { id: "abrir-arena", version: 1, data: { name: "Abrir Arena", type: "script", command: "console.log('arena')" } }
    ]
  });

  // 1st sync: creates all 5 documents + 5 folders + assigns item ONLY to live Altarion (never Backup!)
  const res1 = await CoriaPublicApiManager.syncAllContent({
    gameRef: env.gameRef,
    docClasses: env.docClasses
  });
  assert.equal(res1.ok, true);
  assert.equal(res1.created, 5);
  assert.equal(res1.updated, 0);
  assert.equal(res1.actorAssigned, 1);
  assert.equal(env.collections.items.length, 1);
  assert.equal(env.collections.items[0].flags[CORIA_FLAG_SCOPE].coriaContentId, "academia-homebrew:bornal-arcano");
  assert.equal(env.collections.folders.length, 5);

  const altarion = env.collections.actors.find(a => a.name === "Altarion Talendris");
  const backup1 = env.collections.actors.find(a => a.name === "Altarion_Backup");
  const backup2 = env.collections.actors.find(a => a.name === "Aitusa_Bakcup");
  assert.equal(altarion.items.length, 1);
  assert.equal(backup1.items.length, 0);
  assert.equal(backup2.items.length, 0);

  // 2nd sync with same version: zero creates, zero updates!
  const res2 = await CoriaPublicApiManager.syncAllContent({
    gameRef: env.gameRef,
    docClasses: env.docClasses
  });
  assert.equal(res2.created, 0);
  assert.equal(res2.updated, 0);
  assert.equal(res2.skippedCount, 5);
  assert.equal(res2.actorAssigned, 0);

  // Lock the JournalEntry as GM and bump version to 2 on item & journal
  await CoriaPublicApiManager.lockDocument(env.collections.journal[0], true);
  CoriaPublicApiManager.registerContent({
    moduleId: "academia-homebrew",
    folder: "Academia Arcana",
    items: [
      {
        id: "bornal-arcano",
        version: 2,
        assignToActor: "Altarion",
        data: { name: "Bornal de Preservação (Patente II)", type: "equipment" }
      }
    ],
    journals: [
      { id: "regras-arena", version: 2, data: { name: "Regulamento Sobrescrito", pages: [] } }
    ]
  });

  const res3 = await CoriaPublicApiManager.syncAllContent({
    gameRef: env.gameRef,
    docClasses: env.docClasses,
    force: true
  });
  assert.equal(res3.updated, 1); // item updated, journal preserved because gmLocked!
  assert.equal(res3.skippedCount, 1);
  assert.equal(res3.actorAssigned, 1);
  assert.equal(env.collections.items[0].name, "Bornal de Preservação (Patente II)");
  assert.equal(altarion.items[0].name, "Bornal de Preservação (Patente II)");
  assert.equal(env.collections.journal[0].name, "Regulamento da Arena"); // untouched!
});

test("CoriaAPI.hooks.registerItemUseHandler matches items safely, dedupes bursts, and ignores Backup actors", async () => {
  CoriaPublicApiManager.resetForTests();
  const hits = [];

  CoriaPublicApiManager.registerItemUseHandler("test-blade", /espada astral/i, ({ actor, item }) => {
    hits.push(`${actor.name}:${item.name}`);
  });

  const liveActor = { id: "a1", name: "Altarion Talendris" };
  const backupActor = { id: "a2", name: "Altarion_Backup" };
  const item = { id: "i1", name: "Espada Astral", system: { identifier: "espada-astral" } };

  const c1 = await CoriaPublicApiManager.dispatchItemUse({ actor: liveActor, item });
  const c2 = await CoriaPublicApiManager.dispatchItemUse({ actor: liveActor, item }); // deduped within 150ms
  const c3 = await CoriaPublicApiManager.dispatchItemUse({ actor: backupActor, item }); // ignored backup!

  assert.equal(c1, 1);
  assert.equal(c2, 0);
  assert.equal(c3, 0);
  assert.deepEqual(hits, ["Altarion Talendris:Espada Astral"]);
});

test("CoriaAPI.markReady exposes globalThis.CoriaAPI, merges legacy module.api, and fires coria.apiReady", async () => {
  CoriaPublicApiManager.resetForTests();
  const hookCalls = [];
  const prevHooks = globalThis.Hooks;
  const prevGame = globalThis.game;
  try {
    const modObj = { id: "altarion-aitusa", api: { existingHelper: () => 42 } };
    globalThis.game = {
      modules: new Map([["altarion-aitusa", modObj]]),
      user: { id: "p1", isGM: false }
    };
    globalThis.Hooks = {
      on() {},
      callAll(name, arg) {
        hookCalls.push({ name, version: arg?.version, ready: arg?.ready });
      }
    };

    const api = CoriaPublicApiManager.init();
    assert.equal(api.version, CORIA_API_VERSION);
    assert.equal(api.ready, false);

    let onReadyCalled = false;
    api.hooks.onReady(readyApi => {
      onReadyCalled = readyApi.ready === true;
    });

    await CoriaPublicApiManager.markReady({ customLegacy: () => "ok" });
    assert.equal(api.ready, true);
    assert.equal(onReadyCalled, true);
    assert.equal(globalThis.CoriaAPI, api);
    assert.equal(modObj.api.existingHelper(), 42);
    assert.equal(modObj.api.customLegacy(), "ok");
    assert.equal(hookCalls.length, 1);
    assert.equal(hookCalls[0].name, "coria.apiReady");
    assert.equal(hookCalls[0].ready, true);
  } finally {
    globalThis.Hooks = prevHooks;
    globalThis.game = prevGame;
  }
});
