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

const {
  ELDALORE_BIOMES,
  ELDALORE_LEY_LEVELS,
  HEX_STATUS,
  MODULE_ID
} = await import("../../scripts/hexcrawl/hexcrawl-constants.js");

const { HEX_GRID_TYPES } = await import("../../scripts/hexcrawl/hexcrawl-grid.js");

const {
  getAllGmHexData,
  getAllPlayerNotebookEntries,
  getGmAtlasJournal,
  getPublicHexState,
  getPublicHexStates,
  saveGmHexData,
  writePlayerNotebookEntryDirect
} = await import("../../scripts/hexcrawl/hexcrawl-storage.js");

const {
  applyHexcrawlBatchImport,
  buildExportBatchPayload,
  CoriaHexcrawlBatchManager,
  exportSceneHexcrawlBatch,
  listPopulatedSceneHexes,
  normalizeBiomeInput,
  normalizeDangerInput,
  normalizeStatusInput,
  parseHexcrawlBatchJson,
  renderBatchDialogHtml
} = await import("../../scripts/hexcrawl/hexcrawl-batch.js");

const {
  applyBiomePresetToFormValues,
  CoriaHexcrawlSheetManager,
  enrichGmNotesHtml,
  formatLastEditMeta,
  formatPlayerStatusBadge,
  renderGmHexSheetHtml,
  renderLeyReferenceCardHtml,
  renderPlayerHexNotebookHtml
} = await import("../../scripts/hexcrawl/hexcrawl-sheet.js");

const { CoriaHexcrawl } = await import("../../scripts/hexcrawl.js");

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

function createMockScene({
  id = "scene-eldalore-p2",
  name = "Eldalore — Mapa Hexagonal",
  gridType = HEX_GRID_TYPES.HEXODDR,
  enabled = true,
  hexes = {}
} = {}) {
  return {
    id,
    name,
    width: 2400,
    height: 1800,
    grid: { type: gridType, size: 100 },
    flags: {
      [MODULE_ID]: {
        hexcrawl: {
          enabled,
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

function createMockJournalEnv() {
  const journals = [];
  const folders = [];
  let seq = 1;

  const makeJournalDoc = raw => ({
    id: raw.id || `j-${seq++}`,
    name: raw.name,
    folder: raw.folder || null,
    ownership: structuredClone(raw.ownership || { default: 0 }),
    flags: structuredClone(raw.flags || {}),
    pages: (raw.pages || []).map((p, idx) => ({
      id: p._id || p.id || `page-${idx + 1}`,
      name: p.name,
      type: p.type || "text",
      text: structuredClone(p.text || { format: 1, content: "" }),
      flags: structuredClone(p.flags || {})
    })),
    getFlag(mod, key) {
      return this.flags?.[mod]?.[key];
    },
    async update(data) {
      applyDotUpdate(this, data);
      return this;
    },
    async updateEmbeddedDocuments(docName, updates) {
      if (docName !== "JournalEntryPage") return [];
      for (const u of updates) {
        const page = this.pages.find(p => p.id === u._id);
        if (!page) continue;
        if (u.name !== undefined) page.name = u.name;
        if (u["text.content"] !== undefined) page.text.content = u["text.content"];
        if (u["text.format"] !== undefined) page.text.format = u["text.format"];
      }
      return this.pages;
    },
    async createEmbeddedDocuments(docName, docs) {
      if (docName !== "JournalEntryPage") return [];
      const created = docs.map((d, idx) => ({
        id: `page-${this.pages.length + idx + 1}`,
        name: d.name,
        type: d.type || "text",
        text: structuredClone(d.text || { format: 1, content: "" }),
        flags: structuredClone(d.flags || {})
      }));
      this.pages.push(...created);
      return created;
    }
  });

  const JournalEntryClass = {
    async create(raw) {
      const doc = makeJournalDoc(raw);
      journals.push(doc);
      return doc;
    }
  };
  const FolderClass = {
    async create(raw) {
      const f = { id: `folder-${folders.length + 1}`, ...structuredClone(raw) };
      folders.push(f);
      return f;
    }
  };

  return { journals, folders, JournalEntryClass, FolderClass };
}

/* -------------------------------------------- */
/*  REQ-4: GM 2-Tab Hex Sheet & Eldalore Rules  */
/* -------------------------------------------- */

test("REQ-4: Eldalore biome preset selection auto-fills PJ, Scout Mod, Explore cost and default Court while preserving manual overrides", () => {
  const expected = [
    ["bosques-de-verao", 2, 4, -1, "Corte do Verão"],
    ["clareiras-da-primavera", 2, 4, -2, "Corte da Primavera"],
    ["matas-de-outono", 3, 6, -2, "Corte do Outono"],
    ["bosques-gelados", 3, 6, -3, "Corte do Inverno"],
    ["terras-queimadas", 3, 6, -2, "Rastro de Eldarion"],
    ["charco-feerico", 4, 8, -3, "Ermos Feéricos"],
    ["coracao-das-raizes", 4, 8, -4, "Árvore Anciã"],
    ["trilha-feerica", 1, 2, 0, "Rotas Seguras"]
  ];

  for (const [id, pj, explore, scout, court] of expected) {
    const res = applyBiomePresetToFormValues({ court: "" }, id, null);
    assert.equal(res.biomeId, id);
    assert.equal(res.pjCost, pj);
    assert.equal(res.exploreCost, explore);
    assert.equal(res.scoutMod, scout);
    assert.equal(res.court, court);
  }

  // Switching from Verão -> Outono updates default court automatically
  const switched = applyBiomePresetToFormValues(
    { court: "Corte do Verão" },
    "matas-de-outono",
    "bosques-de-verao"
  );
  assert.equal(switched.court, "Corte do Outono");
  assert.equal(switched.pjCost, 3);
  assert.equal(switched.scoutMod, -2);

  // Switching biome preserves a custom manually-edited court
  const customCourt = applyBiomePresetToFormValues(
    { court: "Fronteira de Syl'Vannar" },
    "bosques-gelados",
    "bosques-de-verao"
  );
  assert.equal(customCourt.court, "Fronteira de Syl'Vannar");
  assert.equal(customCourt.pjCost, 3);
  assert.equal(customCourt.scoutMod, -3);
});

test("REQ-4: Ley Disorder reference card (Levels 0-5) renders exact Eldalore DCs and Wild Magic ranges", () => {
  const checks = [
    [0, "Linha Serena", "—", "Nenhum (0%)"],
    [1, "Sussurro Feérico", "CD 12", "1 (5%)"],
    [2, "Corrente Turva", "CD 14", "1–2 (10%)"],
    [3, "Fissura Arcana", "CD 16", "1–4 (20%)"],
    [4, "Tempestade Ley", "CD 18", "1–6 (30%)"],
    [5, "Confusão Extrema", "CD 20", "1–8 (truques 1–2) (40%)"]
  ];

  for (const [lvl, name, dcLabel, wildStr] of checks) {
    const html = renderLeyReferenceCardHtml(lvl);
    assert.ok(html.includes(`Nível ${lvl} — ${name}`), `Missing Ley level ${lvl} title`);
    assert.ok(html.includes(dcLabel), `Missing Ley level ${lvl} DC ${dcLabel}`);
    assert.ok(html.includes(wildStr), `Missing Ley level ${lvl} Wild Magic ${wildStr}`);
  }
  assert.equal(ELDALORE_LEY_LEVELS.length, 6);
});

test("REQ-4: GM 2-tab Hex Sheet renders both tabs, all 9 biomes, 7 sub-hexes, quick navigation, and supports Foundry v13 enrichHTML", async () => {
  const html = renderGmHexSheetHtml({
    coord: "F12",
    activeTab: "gm",
    publicState: { status: HEX_STATUS.EXPLORED, thoroughlyExplored: true },
    gmData: {
      name: "Santuário de Cinzas",
      biomeId: "terras-queimadas",
      pjCost: 3,
      scoutMod: -2,
      leyLevel: 4,
      danger: "extreme",
      court: "Rastro de Eldarion",
      subHexes: [
        { index: 1, label: "Cratera de Spell Marks", checked: true },
        { index: 2, label: "Refúgio Subterrâneo", checked: false }
      ],
      notes: "Rastro de Eldarion. @UUID[Actor.passiflora]{Passiflora}"
    },
    hasSavedGmData: true,
    notebookEntry: {
      title: "Cinzas Quentes",
      notes: "Parva marcou fumaça ao norte.",
      updatedBy: "Parva",
      updatedAt: "2027-01-02T03:15:00.000Z"
    },
    populatedHexes: [
      { coord: "A1", name: "Syl'Vannar" },
      { coord: "F12", name: "Santuário de Cinzas" }
    ]
  });

  // Two top tabs
  assert.match(html, /data-tab="gm"[\s\S]*Visão do Mestre/);
  assert.match(html, /data-tab="notebook"[\s\S]*Caderno dos Jogadores/);
  assert.match(html, /coria-hex-tab-dot/, "Should show discreet dot when players have notes");

  // Status quick selector & Exploração Minuciosa
  assert.match(html, /data-status-btn="unexplored"/);
  assert.match(html, /data-status-btn="explored"/);
  assert.match(html, /data-status-btn="cataloged"/);
  assert.match(html, /name="thoroughlyExplored" checked/);

  // All 9 biomes present
  for (const b of ELDALORE_BIOMES) {
    assert.ok(html.includes(`value="${b.id}"`), `Missing biome option ${b.id}`);
  }

  // 7 sub-hexes rendered with counter
  assert.match(html, /1\/7 conferidos/);
  for (let i = 1; i <= 7; i++) {
    assert.ok(html.includes(`name="subHexChecked_${i}"`));
    assert.ok(html.includes(`name="subHexLabel_${i}"`));
  }

  // Quick navigation & Ley 4 reference
  assert.match(html, /data-action="prevHex"/);
  assert.match(html, /data-action="nextHex"/);
  assert.match(html, /Tempestade Ley/);
  assert.match(html, /CD 18/);

  // Tab 2 shows player notebook
  assert.match(html, /Cinzas Quentes/);
  assert.match(html, /Parva marcou fumaça ao norte/);

  // Foundry v13 enrichHTML integration
  const prevUx = globalThis.foundry.applications.ux;
  let enrichCalled = false;
  globalThis.foundry.applications.ux = {
    TextEditor: {
      implementation: {
        async enrichHTML(content, opts) {
          enrichCalled = true;
          assert.equal(opts.secrets, true);
          return content.replace(/@UUID\[([^\]]+)\]\{([^}]+)\}/g, '<a class="content-link" data-uuid="$1">$2</a>');
        }
      }
    }
  };
  try {
    const enriched = await enrichGmNotesHtml("Encontro com @UUID[Actor.passiflora]{Passiflora}\nPerigo!");
    assert.equal(enrichCalled, true);
    assert.match(enriched, /<a class="content-link" data-uuid="Actor\.passiflora">Passiflora<\/a>/);
    assert.match(enriched, /<br\/>Perigo!/);
  } finally {
    globalThis.foundry.applications.ux = prevUx;
  }
});

/* -------------------------------------------- */
/*  REQ-5: Strict Player-Only Clean Notebook    */
/* -------------------------------------------- */

test("REQ-5: Player Notebook renders ONLY public status badge, title, freeform notes & save — ZERO GM markup", () => {
  const yellowBadge = formatPlayerStatusBadge({ status: HEX_STATUS.EXPLORED, thoroughlyExplored: false });
  assert.equal(yellowBadge.label, "Explorado — Não Catalogado [Amarelo]");
  assert.equal(yellowBadge.thoroughlyExplored, false);

  const greenBadge = formatPlayerStatusBadge({ status: HEX_STATUS.CATALOGED, thoroughlyExplored: true });
  assert.equal(greenBadge.label, "Catalogado [Verde · 1 PJ · Sem teste de Batedor]");
  assert.equal(greenBadge.thoroughlyExplored, true);

  const playerHtml = renderPlayerHexNotebookHtml({
    coord: "F12",
    publicState: { status: HEX_STATUS.CATALOGED, thoroughlyExplored: true },
    notebookEntry: {
      title: "Acampamento das Raízes",
      notes: "Trilha segura marcada pelo Parva.",
      updatedBy: "Parva",
      updatedAt: "2027-01-02T03:20:00.000Z"
    }
  });

  // Must contain required player elements
  assert.ok(playerHtml.includes("F12"));
  assert.ok(playerHtml.includes("Catalogado [Verde · 1 PJ · Sem teste de Batedor]"));
  assert.ok(playerHtml.includes("Exploração Minuciosa"));
  assert.ok(playerHtml.includes("Título / Marcação do Grupo"));
  assert.ok(playerHtml.includes("Anotações de Campo / Cartógrafo"));
  assert.ok(playerHtml.includes("Acampamento das Raízes"));
  assert.ok(playerHtml.includes("Trilha segura marcada pelo Parva."));
  assert.ok(playerHtml.includes("Última edição: Parva"));
  assert.ok(playerHtml.includes('data-action="savePlayerNotebook"'));

  // STRICT ANTI-SPOILER DOM CHECK: Must contain ZERO GM tabs, status selectors, or secret fields!
  const forbiddenTokens = [
    "Visão do Mestre",
    "data-tab=",
    "data-status-btn",
    "thoroughlyExplored",
    "biomeId",
    "leyLevel",
    "pjCost",
    "scoutMod",
    "subHex",
    "gmNotes",
    "saveGmHex",
    "clearGmHex",
    "openBatchAtlas"
  ];
  for (const token of forbiddenTokens) {
    assert.equal(
      playerHtml.includes(token),
      false,
      `Player notebook HTML MUST NOT contain GM token "${token}"`
    );
  }

  // Empty notebook message is friendly and clean
  assert.match(formatLastEditMeta(null), /Ainda sem anotações/);
});

test("REQ-5: CoriaHexcrawlSheetManager enforces role segregation and blocks unexplored hexes for players", async () => {
  CoriaHexcrawlSheetManager.resetForTests();

  class StubAppV2 {
    constructor(opts = {}) {
      this.options = opts;
      this.rendered = false;
    }
    async render() {
      this.rendered = true;
      return this;
    }
    async close() {
      this.rendered = false;
    }
    bringToFront() {}
  }

  const prevAppV2 = globalThis.foundry.applications.api.ApplicationV2;
  const prevUi = globalThis.ui;
  const notices = [];
  globalThis.foundry.applications.api.ApplicationV2 = StubAppV2;
  globalThis.ui = { notifications: { info: m => notices.push(m), warn: m => notices.push(m) } };

  try {
    const scene = createMockScene({
      hexes: {
        B4: { status: HEX_STATUS.EXPLORED, thoroughlyExplored: false }
      }
    });

    const playerGame = { user: { id: "u-parva", name: "Parva", isGM: false }, journal: [] };
    const gmGame = { user: { id: "u-gm", name: "Albedo", isGM: true }, journal: [] };

    // Player cannot open unexplored A1
    const blocked = await CoriaHexcrawlSheetManager.open({ scene, coord: "A1" }, { g: playerGame });
    assert.equal(blocked.opened, false);
    assert.equal(blocked.reason, "unexplored");
    assert.equal(CoriaHexcrawlSheetManager.getActiveSheet(), null);
    assert.match(notices[0], /A1 ainda é inexplorado/);

    // Player CAN open explored B4 -> gets Player Notebook App (NOT GM App!)
    const playerOpen = await CoriaHexcrawlSheetManager.open({ scene, coord: "B4" }, { g: playerGame });
    assert.equal(playerOpen.opened, true);
    assert.equal(playerOpen.role, "player");
    assert.equal(playerOpen.app.constructor.name, "CoriaHexPlayerNotebookApp");

    // GM CAN open unexplored A1 -> gets GM 2-Tab Sheet App!
    const gmOpen = await CoriaHexcrawlSheetManager.open({ scene, coord: "A1" }, { g: gmGame });
    assert.equal(gmOpen.opened, true);
    assert.equal(gmOpen.role, "gm");
    assert.equal(gmOpen.app.constructor.name, "CoriaHexGmSheetApp");

    await CoriaHexcrawlSheetManager.close();
  } finally {
    CoriaHexcrawlSheetManager.resetForTests();
    globalThis.foundry.applications.api.ApplicationV2 = prevAppV2;
    globalThis.ui = prevUi;
  }
});

/* -------------------------------------------- */
/*  REQ-6: Batch JSON Import/Export & Anti-Leak */
/* -------------------------------------------- */

test("REQ-6: Batch JSON parser supports map/array shapes, pt-BR Eldalore biomes, status aliases & defaults", () => {
  assert.equal(normalizeBiomeInput("Bosques de Verão").biomeId, "bosques-de-verao");
  assert.equal(normalizeBiomeInput("Charco Feérico / Mata de Espinhos").biomeId, "charco-feerico");
  assert.equal(normalizeBiomeInput("Coração das Raízes").biomeId, "coracao-das-raizes");
  assert.equal(normalizeBiomeInput("Trilha Feérica").biomeId, "trilha-feerica");
  assert.deepEqual(normalizeBiomeInput("Cânion de Obsidiana"), {
    biomeId: "personalizado",
    biomeCustomName: "Cânion de Obsidiana"
  });

  assert.equal(normalizeStatusInput("amarelo"), HEX_STATUS.EXPLORED);
  assert.equal(normalizeStatusInput("Verde"), HEX_STATUS.CATALOGED);
  assert.equal(normalizeStatusInput("inexplorado"), HEX_STATUS.UNEXPLORED);
  assert.equal(normalizeStatusInput(undefined), null);

  assert.equal(normalizeDangerInput("Perigoso"), "dangerous");
  assert.equal(normalizeDangerInput("extremo"), "extreme");
  assert.equal(normalizeDangerInput("normal"), "normal");

  // Array format with pt-BR aliases and omitted PJ/Scout (auto-inherits Eldalore defaults!)
  const parsedArray = parseHexcrawlBatchJson(
    JSON.stringify({
      hexes: [
        {
          coord: "a1",
          nome: "Borda da Primavera",
          bioma: "Clareiras da Primavera",
          nivelLey: 1,
          periculosidade: "normal",
          status: "verde",
          subHexes: ["Fonte Cristalina", { label: "Árvore Oca", checked: true }],
          notas: "Frutos abundantes."
        },
        {
          coord: "f12",
          name: "Trono das Raízes",
          biome: "coracao-das-raizes",
          leyLevel: 5,
          danger: "extremo",
          status: "amarelo",
          thoroughlyExplored: true,
          notebook: { title: "Raízes Gigantes", notes: "O chão se moveu!" }
        },
        {
          coord: "INVALIDA",
          name: "Ignorar"
        }
      ]
    })
  );

  assert.equal(parsedArray.ok, true);
  assert.equal(parsedArray.summary.totalValid, 2);
  assert.equal(parsedArray.summary.withStatus, 2);
  assert.equal(parsedArray.summary.withNotebook, 1);
  assert.equal(parsedArray.invalidEntries.length, 1);

  assert.equal(parsedArray.gmHexesByCoord.A1.biomeId, "clareiras-da-primavera");
  assert.equal(parsedArray.gmHexesByCoord.A1.pjCost, 2);
  assert.equal(parsedArray.gmHexesByCoord.A1.scoutMod, -2);
  assert.equal(parsedArray.gmHexesByCoord.A1.court, "Corte da Primavera");
  assert.equal(parsedArray.gmHexesByCoord.A1.subHexes[0].label, "Fonte Cristalina");
  assert.equal(parsedArray.gmHexesByCoord.A1.subHexes[1].checked, true);

  assert.equal(parsedArray.gmHexesByCoord.F12.pjCost, 4);
  assert.equal(parsedArray.gmHexesByCoord.F12.scoutMod, -4);
  assert.equal(parsedArray.gmHexesByCoord.F12.leyLevel, 5);
  assert.equal(parsedArray.publicStatesByCoord.F12.status, HEX_STATUS.EXPLORED);
  assert.equal(parsedArray.publicStatesByCoord.F12.thoroughlyExplored, true);
  assert.equal(parsedArray.notebookByCoord.F12.title, "Raízes Gigantes");

  // Shorthand root map `{ "B2": { ... } }`
  const shorthand = parseHexcrawlBatchJson({ B2: { biomeId: "bosques-gelados", leyLevel: 2 } });
  assert.equal(shorthand.ok, true);
  assert.equal(shorthand.gmHexesByCoord.B2.pjCost, 3);
  assert.equal(shorthand.gmHexesByCoord.B2.scoutMod, -3);

  // Invalid JSON string returns clean error
  const broken = parseHexcrawlBatchJson("{ not valid json");
  assert.equal(broken.ok, false);
  assert.match(broken.error, /JSON inválido/);
});

test("REQ-6: Batch import (merge vs replace) + export round-trip updates Atlas mirror HTML and blocks non-GM", async () => {
  const { journals, folders, JournalEntryClass, FolderClass } = createMockJournalEnv();
  const scene = createMockScene({
    hexes: {
      A1: { status: HEX_STATUS.CATALOGED, thoroughlyExplored: true }
    }
  });

  const gmUser = { id: "gm-1", name: "Albedo", isGM: true, active: true };
  const playerUser = { id: "pl-1", name: "Parva", isGM: false, active: true };
  const gmGame = { user: gmUser, users: [gmUser, playerUser], journal: journals, folders };
  const playerGame = { user: playerUser, users: [gmUser, playerUser], journal: journals, folders };

  // Seed initial hex A1
  await saveGmHexData(
    scene,
    "A1",
    { name: "Syl'Vannar", biomeId: "clareiras-da-primavera", leyLevel: 0, notes: "Sede das Cortes" },
    { g: gmGame, JournalEntryClass, FolderClass }
  );

  // Non-GM is strictly blocked from export, import, and batch modal!
  assert.throws(() => exportSceneHexcrawlBatch(scene, { g: playerGame }), /Apenas o Mestre/);
  await assert.rejects(
    () => applyHexcrawlBatchImport(scene, { hexes: { B1: { name: "Hack" } } }, { g: playerGame }),
    /Apenas o Mestre/
  );
  const blockedModal = await CoriaHexcrawlBatchManager.open({ scene, g: playerGame });
  assert.equal(blockedModal.opened, false);
  assert.equal(blockedModal.reason, "gm_only");

  // 1. MERGE import: updates A1 secret notes WITHOUT status field (must preserve A1's Cataloged/Thorough status!)
  //    and adds new secret hexes B2 (unexplored) and C3 (explored).
  const mergeRes = await applyHexcrawlBatchImport(
    scene,
    {
      hexes: {
        A1: { name: "Syl'Vannar (Atualizado)", biomeId: "clareiras-da-primavera", leyLevel: 0 },
        B2: { name: "Covil Secreto", biomeId: "charco-feerico", leyLevel: 4, danger: "extreme" },
        C3: {
          name: "Trilha do Outono",
          biomeId: "matas-de-outono",
          leyLevel: 2,
          status: "explored",
          notebook: { title: "Folhas Vermelhas", notes: "Névoa espessa." }
        }
      }
    },
    {
      mode: "merge",
      includeStatus: true,
      includeNotebook: true,
      g: gmGame,
      JournalEntryClass,
      FolderClass
    }
  );

  assert.equal(mergeRes.ok, true);
  assert.equal(mergeRes.count, 3);
  assert.equal(mergeRes.notebookCount, 1);

  // A1's existing Cataloged + Exploração Minuciosa status was preserved!
  assert.deepEqual(getPublicHexState(scene, "A1"), {
    status: HEX_STATUS.CATALOGED,
    thoroughlyExplored: true
  });
  assert.equal(getPublicHexState(scene, "B2").status, HEX_STATUS.UNEXPLORED);
  assert.equal(getPublicHexState(scene, "C3").status, HEX_STATUS.EXPLORED);

  // Mirror HTML in GM Atlas JournalEntry contains all 3 hexes sorted naturally
  const atlas = getGmAtlasJournal(scene, { g: gmGame });
  assert.equal(atlas.ownership.default, 0);
  const mirrorHtml = atlas.pages[0].text.content;
  assert.match(mirrorHtml, /A1 — Syl&#39;Vannar \(Atualizado\)/);
  assert.match(mirrorHtml, /B2 — Covil Secreto/);
  assert.match(mirrorHtml, /C3 — Trilha do Outono/);

  // Anti-spoiler check on listPopulatedSceneHexes:
  // GM sees A1, B2, C3; Player sees ONLY A1 & C3 (NEVER unexplored secret B2!)
  const gmList = listPopulatedSceneHexes(scene, { isGM: true, g: gmGame });
  assert.deepEqual(gmList.map(h => h.coord), ["A1", "B2", "C3"]);

  const playerList = listPopulatedSceneHexes(scene, { isGM: false, g: playerGame });
  assert.deepEqual(playerList.map(h => h.coord), ["A1", "C3"]);
  assert.equal(playerList.some(h => h.coord === "B2"), false);

  // 2. EXPORT JSON & ROUND-TRIP verification
  const exported = exportSceneHexcrawlBatch(scene, { includeNotebook: true, g: gmGame });
  assert.equal(exported.schemaVersion, 1);
  assert.equal(exported.type, "coria-hexcrawl-batch");
  assert.deepEqual(Object.keys(exported.hexes), ["A1", "B2", "C3"]);
  assert.equal(exported.hexes.B2.biomeId, "charco-feerico");
  assert.equal(exported.hexes.C3.notebook.title, "Folhas Vermelhas");

  // 3. REPLACE import replaces the map cleanly with only D4
  const replaceRes = await applyHexcrawlBatchImport(
    scene,
    JSON.stringify({
      hexes: {
        D4: {
          name: "Árvore Anciã",
          biomeId: "coracao-das-raizes",
          leyLevel: 5,
          status: "cataloged",
          thoroughlyExplored: true
        }
      }
    }),
    {
      mode: "replace",
      includeStatus: true,
      g: gmGame,
      JournalEntryClass,
      FolderClass
    }
  );
  assert.equal(replaceRes.ok, true);
  assert.deepEqual(Object.keys(getAllGmHexData(scene, { g: gmGame })), ["D4"]);
  assert.deepEqual(Object.keys(getPublicHexStates(scene)), ["D4"]);

  // Re-importing the exported snapshot in replace mode restores A1, B2, C3 identically!
  const restored = await applyHexcrawlBatchImport(scene, JSON.stringify(exported), {
    mode: "replace",
    includeStatus: true,
    includeNotebook: true,
    g: gmGame,
    JournalEntryClass,
    FolderClass
  });
  assert.equal(restored.ok, true);
  assert.deepEqual(Object.keys(getAllGmHexData(scene, { g: gmGame })).sort(), ["A1", "B2", "C3"]);
  assert.equal(getAllPlayerNotebookEntries(scene, { g: gmGame }).C3.title, "Folhas Vermelhas");

  // Batch dialog HTML renders Atlas rows, Import & Export tabs cleanly
  const batchHtml = renderBatchDialogHtml({
    sceneName: scene.name,
    activeTab: "atlas",
    populatedHexes: listPopulatedSceneHexes(scene, { isGM: true, g: gmGame }),
    exportJsonText: JSON.stringify(exported, null, 2),
    stats: { atlasCount: 3, exploredCount: 1, catalogedCount: 1, notebookCount: 1 }
  });
  assert.match(batchHtml, /data-tab="atlas"/);
  assert.match(batchHtml, /data-tab="import"/);
  assert.match(batchHtml, /data-tab="export"/);
  assert.match(batchHtml, /Covil Secreto/);
  assert.ok(typeof CoriaHexcrawl.openBatchDialog === "function");
  assert.ok(typeof buildExportBatchPayload === "function");
  assert.ok(typeof writePlayerNotebookEntryDirect === "function");
});
