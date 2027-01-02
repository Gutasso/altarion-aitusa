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
  getBiomePreset,
  getLeyLevelInfo,
  HEX_STATUS,
  MODULE_ID,
  RAIO_X_MODES,
  sanitizePublicHexcrawlFlag,
  sanitizePublicHexState,
  SOCKET_CHANNEL,
  SOCKET_TYPES
} = await import("../../scripts/hexcrawl/hexcrawl-constants.js");

const {
  columnIndexToLetters,
  compareHexCoords,
  computeSceneHexOrigin,
  createAnalyticalHexGrid,
  enumerateSceneHexes,
  formatHexCoord,
  HEX_GRID_TYPES,
  isHexagonalScene,
  isHexcrawlEnabled,
  isHexGridType,
  lettersToColumnIndex,
  parseHexCoord,
  resolveHexAtPoint,
  resolveHexByCoord
} = await import("../../scripts/hexcrawl/hexcrawl-grid.js");

const {
  deleteGmHexData,
  getAllGmHexData,
  getAllPlayerNotebookEntries,
  getGmAtlasJournal,
  getGmHexData,
  getPlayerNotebookEntry,
  getPlayerNotebookJournal,
  getPublicHexState,
  getPublicHexStates,
  saveGmHexBatch,
  saveGmHexData,
  setPublicHexState
} = await import("../../scripts/hexcrawl/hexcrawl-storage.js");

const { CoriaHexcrawlSocket } = await import("../../scripts/hexcrawl/hexcrawl-socket.js");
const { computeHexRenderDescriptors, CoriaHexcrawlOverlay } = await import(
  "../../scripts/hexcrawl/hexcrawl-overlay.js"
);
const {
  buildHexcrawlSceneControl,
  CoriaHexcrawl,
  injectHexcrawlSceneConfigOption
} = await import("../../scripts/hexcrawl.js");

/* -------------------------------------------- */
/*  Test Doubles (Foundry Documents & PIXI)     */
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
  id = "scene-eldalore",
  name = "Eldalore — Ato 2",
  gridType = HEX_GRID_TYPES.HEXODDR,
  gridSize = 100,
  width = 2400,
  height = 1800,
  enabled = true,
  hexes = {}
} = {}) {
  const scene = {
    id,
    name,
    width,
    height,
    grid: { type: gridType, size: gridSize },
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
  return scene;
}

function createMockJournalCollection() {
  const journals = [];
  let idSeq = 1;

  const makeJournalDoc = raw => {
    const doc = {
      id: raw.id || `journal-${idSeq++}`,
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
          const copy = { ...u };
          delete copy._id;
          applyDotUpdate(page, copy);
        }
        return this.pages;
      },
      async createEmbeddedDocuments(docName, docs) {
        if (docName !== "JournalEntryPage") return [];
        for (const d of docs) {
          this.pages.push({
            id: `page-${this.pages.length + 1}`,
            name: d.name,
            type: d.type || "text",
            text: structuredClone(d.text || { format: 1, content: "" }),
            flags: structuredClone(d.flags || {})
          });
        }
        return this.pages;
      }
    };
    return doc;
  };

  const JournalEntryClass = {
    async create(data) {
      const doc = makeJournalDoc(data);
      journals.push(doc);
      return doc;
    }
  };

  const folders = [];
  const FolderClass = {
    async create(data) {
      const f = { id: `folder-${folders.length + 1}`, ...structuredClone(data) };
      folders.push(f);
      return f;
    }
  };

  return { journals, folders, JournalEntryClass, FolderClass };
}

function installStubPixi() {
  class StubDisplayObject {
    constructor() {
      this.name = "";
      this.children = [];
      this.parent = null;
      this.destroyed = false;
      this.eventMode = "auto";
      this.interactiveChildren = true;
      this.zIndex = 0;
      this.alpha = 1;
      this.anchor = { x: 0, y: 0, set: (x, y = x) => { this.anchor.x = x; this.anchor.y = y; } };
      this.position = { x: 0, y: 0, set: (x, y) => { this.position.x = x; this.position.y = y; } };
    }
    addChild(...nodes) {
      for (const n of nodes) {
        if (n.parent) n.parent.removeChild(n);
        n.parent = this;
        this.children.push(n);
      }
      return nodes[0];
    }
    addChildAt(node, idx) {
      if (node.parent) node.parent.removeChild(node);
      node.parent = this;
      this.children.splice(idx, 0, node);
      return node;
    }
    removeChild(node) {
      const idx = this.children.indexOf(node);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        node.parent = null;
      }
      return node;
    }
    removeChildren() {
      const out = this.children.slice();
      for (const c of out) c.parent = null;
      this.children.length = 0;
      return out;
    }
    destroy(opts) {
      if (opts === true || opts?.children) {
        for (const c of this.children.slice()) {
          c.destroy(opts);
        }
        this.children.length = 0;
      }
      if (this.parent) this.parent.removeChild(this);
      this.destroyed = true;
    }
  }

  class StubGraphics extends StubDisplayObject {
    constructor() {
      super();
      this.ops = [];
    }
    clear() { this.ops.length = 0; return this; }
    lineStyle(...args) { this.ops.push(["lineStyle", args]); return this; }
    beginFill(...args) { this.ops.push(["beginFill", args]); return this; }
    endFill() { this.ops.push(["endFill"]); return this; }
    drawPolygon(pts) { this.ops.push(["drawPolygon", pts]); return this; }
    drawCircle(x, y, r) { this.ops.push(["drawCircle", x, y, r]); return this; }
  }

  class StubText extends StubDisplayObject {
    constructor(text, style) {
      super();
      this.text = String(text);
      this.style = style;
    }
  }

  class StubTextStyle {
    constructor(cfg) { Object.assign(this, cfg); }
  }

  globalThis.PIXI = {
    Container: StubDisplayObject,
    Graphics: StubGraphics,
    Text: StubText,
    TextStyle: StubTextStyle
  };
  return { StubDisplayObject, StubGraphics, StubText };
}

/* -------------------------------------------- */
/*  REQ-1: Opt-In & 4-Mode Hex Grid Math        */
/* -------------------------------------------- */

test("REQ-1: Opt-in guard keeps non-hexagonal and disabled scenes 100% untouched", () => {
  const gridless = createMockScene({ gridType: 0, enabled: true });
  const square = createMockScene({ gridType: 1, enabled: true });
  const hexDisabled = createMockScene({ gridType: HEX_GRID_TYPES.HEXODDR, enabled: false });
  const hexEnabled = createMockScene({ gridType: HEX_GRID_TYPES.HEXEVENQ, enabled: true });

  assert.equal(isHexGridType(0), false);
  assert.equal(isHexGridType(1), false);
  assert.equal(isHexGridType(2), true);
  assert.equal(isHexGridType(5), true);

  assert.equal(isHexagonalScene(gridless), false);
  assert.equal(isHexagonalScene(square), false);
  assert.equal(isHexagonalScene(hexDisabled), true);
  assert.equal(isHexagonalScene(hexEnabled), true);

  assert.equal(isHexcrawlEnabled(gridless), false);
  assert.equal(isHexcrawlEnabled(square), false);
  assert.equal(isHexcrawlEnabled(hexDisabled), false);
  assert.equal(isHexcrawlEnabled(hexEnabled), true);

  assert.equal(buildHexcrawlSceneControl({ scene: square, isGM: true }), null);
  assert.equal(buildHexcrawlSceneControl({ scene: hexDisabled, isGM: true }), null);
  assert.equal(computeHexRenderDescriptors({ scene: square, isGM: true }).enabled, false);
  assert.equal(computeHexRenderDescriptors({ scene: hexDisabled, isGM: true }).enabled, false);
});

test("REQ-1: Human coordinate encoding, parsing, and natural sorting (A1..Z1..AA1..F12)", () => {
  assert.equal(columnIndexToLetters(0), "A");
  assert.equal(columnIndexToLetters(5), "F");
  assert.equal(columnIndexToLetters(25), "Z");
  assert.equal(columnIndexToLetters(26), "AA");
  assert.equal(columnIndexToLetters(27), "AB");

  assert.equal(lettersToColumnIndex("A"), 0);
  assert.equal(lettersToColumnIndex("F"), 5);
  assert.equal(lettersToColumnIndex("Z"), 25);
  assert.equal(lettersToColumnIndex("AA"), 26);

  assert.equal(formatHexCoord(0, 0), "A1");
  assert.equal(formatHexCoord(5, 11), "F12");
  assert.equal(formatHexCoord(-1, 0), null);

  assert.deepEqual(parseHexCoord(" f12 "), { coord: "F12", col: 5, row: 11 });
  assert.deepEqual(parseHexCoord("AA3"), { coord: "AA3", col: 26, row: 2 });
  assert.equal(parseHexCoord("A0"), null);
  assert.equal(parseHexCoord("12F"), null);
  assert.equal(parseHexCoord(""), null);

  const sorted = ["B2", "AA1", "A10", "A2", "A1", "F12", "Z1"].sort(compareHexCoords);
  assert.deepEqual(sorted, ["A1", "A2", "A10", "B2", "F12", "Z1", "AA1"]);
});

test("REQ-1: All 4 Foundry v13 hexagonal grid modes resolve interior clicks and 6-vertex polygons accurately", () => {
  const modes = [
    { name: "HEXODDR", type: HEX_GRID_TYPES.HEXODDR },
    { name: "HEXEVENR", type: HEX_GRID_TYPES.HEXEVENR },
    { name: "HEXODDQ", type: HEX_GRID_TYPES.HEXODDQ },
    { name: "HEXEVENQ", type: HEX_GRID_TYPES.HEXEVENQ }
  ];
  const sampleCoords = ["A1", "B1", "A2", "C4", "F12", "H7"];

  for (const mode of modes) {
    const grid = createAnalyticalHexGrid({ type: mode.type, size: 100 });
    const dimensions = { sceneRect: { x: 0, y: 0, width: 3000, height: 3000 } };
    const scene = createMockScene({ gridType: mode.type, gridSize: 100, width: 3000, height: 3000 });
    const origin = computeSceneHexOrigin(grid, dimensions, scene);
    assert.deepEqual(origin, { i: 0, j: 0 }, `${mode.name} origin without padding should be (0,0)`);

    for (const targetCoord of sampleCoords) {
      const hex = resolveHexByCoord(targetCoord, { grid, dimensions, scene, origin });
      assert.ok(hex, `${mode.name} should resolve ${targetCoord}`);
      assert.equal(hex.coord, targetCoord);
      assert.equal(hex.vertices.length, 6, `${mode.name} ${targetCoord} must return 6 vertices`);
      assert.equal(hex.inBounds, true);

      // Center click resolves identically
      const atCenter = resolveHexAtPoint(hex.center, { grid, dimensions, scene, origin });
      assert.equal(atCenter.coord, targetCoord, `${mode.name} center click mismatch on ${targetCoord}`);

      // Interior points 75% toward every vertex AND every edge midpoint resolve identically!
      for (let vIdx = 0; vIdx < 6; vIdx++) {
        const v1 = hex.vertices[vIdx];
        const v2 = hex.vertices[(vIdx + 1) % 6];
        const nearVertex = {
          x: hex.center.x + (v1.x - hex.center.x) * 0.75,
          y: hex.center.y + (v1.y - hex.center.y) * 0.75
        };
        const edgeMid = { x: (v1.x + v2.x) / 2, y: (v1.y + v2.y) / 2 };
        const nearEdge = {
          x: hex.center.x + (edgeMid.x - hex.center.x) * 0.85,
          y: hex.center.y + (edgeMid.y - hex.center.y) * 0.85
        };
        assert.equal(
          resolveHexAtPoint(nearVertex, { grid, dimensions, scene, origin }).coord,
          targetCoord,
          `${mode.name} near-vertex ${vIdx} click mismatch on ${targetCoord}`
        );
        assert.equal(
          resolveHexAtPoint(nearEdge, { grid, dimensions, scene, origin }).coord,
          targetCoord,
          `${mode.name} near-edge ${vIdx} click mismatch on ${targetCoord}`
        );
      }
    }
  }
});

test("REQ-1: Scene padding keeps A1 stably anchored to top-left playable hex across all 4 hex modes", () => {
  for (const type of [2, 3, 4, 5]) {
    const grid = createAnalyticalHexGrid({ type, size: 100 });
    const dimensions = {
      sceneRect: { x: Math.round(grid.sizeX * 4), y: Math.round(grid.sizeY * 3), width: 2000, height: 2000 }
    };
    const scene = createMockScene({ gridType: type, gridSize: 100, width: 2000, height: 2000 });
    const origin = computeSceneHexOrigin(grid, dimensions, scene);
    assert.ok(origin.i > 0 && origin.j > 0, `Origin for type ${type} must shift with scene padding`);

    const a1 = resolveHexByCoord("A1", { grid, dimensions, scene, origin });
    assert.equal(a1.coord, "A1");
    assert.equal(a1.inBounds, true);
    assert.ok(a1.center.x > dimensions.sceneRect.x, "A1 center X must lie inside sceneRect");
    assert.ok(a1.center.y > dimensions.sceneRect.y, "A1 center Y must lie inside sceneRect");
  }
});

test("REQ-1: SceneConfig opt-in injection works with Foundry v13 plain DOM and reacts to grid.type changes", () => {
  const listeners = new Map();
  const checkbox = { disabled: false, checked: false, name: "" };
  const hintEl = { textContent: "" };
  const classes = new Set();

  const createdFieldset = {
    className: "",
    innerHTML: "",
    classList: {
      toggle: (cls, force) => (force ? classes.add(cls) : classes.delete(cls))
    },
    querySelector: sel => {
      if (sel.includes("checkbox")) return checkbox;
      if (sel.includes("coria-hexcrawl-config-hint")) return hintEl;
      return null;
    }
  };

  let appended = null;
  let setPosCalled = false;
  const gridTypeSelect = {
    value: "1", // Square initially
    addEventListener: (ev, fn) => listeners.set(ev, fn)
  };
  const gridTab = {
    appendChild: node => { appended = node; }
  };

  const fakeRoot = {
    querySelector: sel => {
      if (sel === ".coria-hexcrawl-scene-config") return appended;
      if (sel === 'select[name="grid.type"]') return gridTypeSelect;
      if (sel === '.tab[data-tab="grid"]') return gridTab;
      return null;
    }
  };

  const prevDoc = globalThis.document;
  globalThis.document = { createElement: () => createdFieldset };
  try {
    const scene = createMockScene({ gridType: 1, enabled: false });
    const app = { document: scene, setPosition: () => { setPosCalled = true; } };

    assert.equal(injectHexcrawlSceneConfigOption(app, fakeRoot), true);
    assert.equal(setPosCalled, true);
    assert.equal(checkbox.disabled, true, "Checkbox must be disabled when grid.type is Square");
    assert.equal(classes.has("is-non-hex"), true);
    assert.match(createdFieldset.innerHTML, /flags\.altarion-aitusa\.hexcrawl\.enabled/);

    // Switch grid.type dynamically to HEXODDR (2)
    gridTypeSelect.value = "2";
    listeners.get("change")();
    assert.equal(checkbox.disabled, false, "Checkbox must enable when switched to HEXODDR");
    assert.equal(classes.has("is-non-hex"), false);

    // Duplicate injection guard
    assert.equal(injectHexcrawlSceneConfigOption(app, fakeRoot), false);
  } finally {
    globalThis.document = prevDoc;
  }
});

test("REQ-1 & REQ-3: SceneControls exposes Hexcrawl group to all users and Raio-X filters strictly to GM", () => {
  const scene = createMockScene({ gridType: HEX_GRID_TYPES.HEXODDR, enabled: true });

  const playerCtrl = buildHexcrawlSceneControl({ scene, isGM: false });
  assert.ok(playerCtrl);
  assert.equal(playerCtrl.name, "hexcrawl");
  assert.equal(playerCtrl.activeTool, "inspect");
  assert.equal(Boolean(playerCtrl.tools.inspect.toggle), false, "activeTool must NOT be a toggle in Foundry v13");
  assert.equal(typeof playerCtrl.tools.inspect.onChange, "function");
  assert.deepEqual(
    Object.keys(playerCtrl.tools),
    ["inspect", "expedition"],
    "Non-GM players receive only inspect + expedition and NEVER GM Raio-X tools"
  );

  let activeMode = RAIO_X_MODES.STATUS;
  let coordsOn = false;
  const gmCtrl = buildHexcrawlSceneControl({
    scene,
    isGM: true,
    getViewMode: () => activeMode,
    getShowCoordinates: () => coordsOn,
    onViewModeChange: m => { activeMode = m; },
    onCoordsToggle: v => { coordsOn = v; }
  });
  assert.deepEqual(Object.keys(gmCtrl.tools), [
    "inspect",
    "expedition",
    "xrayStatus",
    "xrayBiome",
    "xrayLey",
    "toggleCoords",
    "batchAtlas"
  ]);
  assert.equal(gmCtrl.tools.batchAtlas.button, true);
  assert.equal(gmCtrl.tools.xrayStatus.active, true);
  assert.equal(gmCtrl.tools.xrayBiome.active, false);

  // Clicking Biome toggles to BIOME, clicking again returns to STATUS (live state, no stale closure!)
  gmCtrl.tools.xrayBiome.onChange({}, true);
  assert.equal(activeMode, RAIO_X_MODES.BIOME);
  gmCtrl.tools.xrayBiome.onChange({}, false);
  assert.equal(activeMode, RAIO_X_MODES.STATUS);

  gmCtrl.tools.xrayLey.onChange({}, true);
  assert.equal(activeMode, RAIO_X_MODES.LEY);
  gmCtrl.tools.toggleCoords.onChange({}, true);
  assert.equal(coordsOn, true);
});

/* -------------------------------------------- */
/*  REQ-2: Anti-Spoiler Storage & Socket Relay  */
/* -------------------------------------------- */

test("REQ-2: Eldalore biome presets and Ley 0-5 table match canonical rules", () => {
  assert.equal(ELDALORE_BIOMES.length, 9);
  assert.deepEqual(
    { pj: getBiomePreset("bosques-de-verao").pjCost, scout: getBiomePreset("bosques-de-verao").scoutMod },
    { pj: 2, scout: -1 }
  );
  assert.deepEqual(
    { pj: getBiomePreset("clareiras-da-primavera").pjCost, scout: getBiomePreset("clareiras-da-primavera").scoutMod },
    { pj: 2, scout: -2 }
  );
  assert.deepEqual(
    { pj: getBiomePreset("matas-de-outono").pjCost, scout: getBiomePreset("matas-de-outono").scoutMod },
    { pj: 3, scout: -2 }
  );
  assert.deepEqual(
    { pj: getBiomePreset("bosques-gelados").pjCost, scout: getBiomePreset("bosques-gelados").scoutMod },
    { pj: 3, scout: -3 }
  );
  assert.deepEqual(
    { pj: getBiomePreset("terras-queimadas").pjCost, scout: getBiomePreset("terras-queimadas").scoutMod },
    { pj: 3, scout: -2 }
  );
  assert.deepEqual(
    { pj: getBiomePreset("charco-feerico").pjCost, scout: getBiomePreset("charco-feerico").scoutMod },
    { pj: 4, scout: -3 }
  );
  assert.deepEqual(
    { pj: getBiomePreset("coracao-das-raizes").pjCost, scout: getBiomePreset("coracao-das-raizes").scoutMod },
    { pj: 4, scout: -4 }
  );
  assert.deepEqual(
    { pj: getBiomePreset("trilha-feerica").pjCost, scout: getBiomePreset("trilha-feerica").scoutMod },
    { pj: 1, scout: 0 }
  );

  assert.equal(ELDALORE_LEY_LEVELS.length, 6);
  assert.equal(getLeyLevelInfo(0).dc, null);
  assert.equal(getLeyLevelInfo(1).dc, 12);
  assert.equal(getLeyLevelInfo(2).dc, 14);
  assert.equal(getLeyLevelInfo(3).dc, 16);
  assert.equal(getLeyLevelInfo(4).dc, 18);
  assert.equal(getLeyLevelInfo(5).dc, 20);
  assert.match(getLeyLevelInfo(5).wildMagicRange, /1–8/);
});

test("REQ-2: Strict anti-spoiler isolation between public Scene flags and GM-only Atlas JournalEntry", async () => {
  // Public flag sanitizer strips ALL secret properties & drops unexplored default entries
  const sanitizedFlag = sanitizePublicHexcrawlFlag({
    enabled: true,
    hexes: {
      F12: {
        status: "explored",
        thoroughlyExplored: true,
        name: "SEGREDO SYLVANNAR",
        biomeId: "coracao-das-raizes",
        leyLevel: 5,
        notes: "SPOILER DO MESTRE"
      },
      G9: {
        status: "unexplored",
        thoroughlyExplored: false,
        name: "Emboscada de Eldarion"
      }
    }
  });
  assert.deepEqual(sanitizedFlag, {
    enabled: true,
    hexes: {
      F12: { status: "explored", thoroughlyExplored: true }
    }
  });
  assert.equal("G9" in sanitizedFlag.hexes, false, "Unexplored default hexes must NOT appear in scene.flags");

  const scene = createMockScene();
  const { journals, folders, JournalEntryClass, FolderClass } = createMockJournalCollection();
  const gmGame = {
    user: { id: "gm-1", name: "Albedo", isGM: true },
    users: [
      { id: "gm-1", name: "Albedo", isGM: true, active: true },
      { id: "pl-parva", name: "Parva", isGM: false, active: true }
    ],
    journal: journals,
    folders
  };

  // GM saves secret data for F12 (explored) and G9 (unexplored!)
  await saveGmHexData(
    scene,
    "f12",
    {
      name: "Ruínas do Cervo Branco",
      biomeId: "matas-de-outono",
      leyLevel: 3,
      danger: "dangerous",
      subHexes: [{ label: "Altar coberto de musgo", checked: true }],
      notes: "<p>Rastro de cinzas arcanas de Eldarion.</p>"
    },
    {
      publicState: { status: HEX_STATUS.EXPLORED, thoroughlyExplored: true },
      g: gmGame,
      JournalEntryClass,
      FolderClass
    }
  );
  await saveGmHexData(
    scene,
    "G9",
    {
      name: "Cidadela Oculta de Syl'Vannar",
      biomeId: "coracao-das-raizes",
      leyLevel: 5,
      danger: "extreme",
      notes: "<p>Protegida pelo Convite de Entrada.</p>"
    },
    {
      publicState: { status: HEX_STATUS.UNEXPLORED, thoroughlyExplored: false },
      g: gmGame,
      JournalEntryClass,
      FolderClass
    }
  );

  // Verify Scene public flags contain ONLY F12 minimal status and ZERO spoilers (and G9 isn't even listed!)
  const rawSceneHexes = scene.flags[MODULE_ID].hexcrawl.hexes;
  assert.deepEqual(rawSceneHexes, {
    F12: { status: "explored", thoroughlyExplored: true }
  });
  assert.equal(JSON.stringify(scene.flags).includes("Cervo Branco"), false);
  assert.equal(JSON.stringify(scene.flags).includes("Syl'Vannar"), false);
  assert.equal(JSON.stringify(scene.flags).includes("Eldarion"), false);

  // Verify GM-only Atlas JournalEntry has ownership.default = 0 and readable HTML mirror for Pedro Parado
  const atlas = getGmAtlasJournal(scene, { g: gmGame });
  assert.ok(atlas, "GM Atlas JournalEntry must be created");
  assert.equal(atlas.name, "Atlas Hexcrawl — Eldalore — Ato 2");
  assert.equal(atlas.ownership.default, 0, "Atlas ownership.default MUST be 0 (NONE)");
  assert.equal(atlas.ownership["pl-parva"], 0, "Non-GM players MUST have 0 ownership on Atlas");
  const mirrorHtml = atlas.pages[0].text.content;
  assert.match(mirrorHtml, /F12 — Ruínas do Cervo Branco/);
  assert.match(mirrorHtml, /G9 — Cidadela Oculta de Syl&#39;Vannar/);
  assert.match(mirrorHtml, /Matas de Outono/);
  assert.match(mirrorHtml, /CD 16/);
  assert.match(mirrorHtml, /Altar coberto de musgo/);

  // Non-GM player client cannot read or write Atlas or Scene status!
  const playerGame = {
    user: { id: "pl-parva", name: "Parva", isGM: false },
    users: gmGame.users,
    journal: journals // even if somehow passed, code guards strictly by isGM!
  };
  assert.equal(getGmAtlasJournal(scene, { g: playerGame }), null);
  assert.deepEqual(getAllGmHexData(scene, { g: playerGame }), {});
  assert.equal(getGmHexData(scene, "F12", { g: playerGame }), null);
  await assert.rejects(() => setPublicHexState(scene, "G9", { status: "cataloged" }, { g: playerGame }));
  await assert.rejects(() => saveGmHexData(scene, "F12", { name: "Hack" }, { g: playerGame }));

  // GM batch merge & delete work and keep HTML mirror synchronized
  await saveGmHexBatch(
    scene,
    { A1: { name: "Entrada da Floresta", biomeId: "clareiras-da-primavera", leyLevel: 1 } },
    { mode: "merge", g: gmGame, JournalEntryClass, FolderClass }
  );
  assert.equal(Object.keys(getAllGmHexData(scene, { g: gmGame })).length, 3);
  assert.match(atlas.pages[0].text.content, /A1 — Entrada da Floresta/);

  await deleteGmHexData(scene, "G9", { g: gmGame });
  assert.equal(getGmHexData(scene, "G9", { g: gmGame }), null);
  assert.equal(atlas.pages[0].text.content.includes("Cidadela Oculta"), false);
});

test("REQ-2: Player Notebook GM Socket Relay validates permissions, blocks unexplored hexes & syncs live", async () => {
  CoriaHexcrawlSocket.resetForTests();

  const scene = createMockScene({
    hexes: {
      F12: { status: HEX_STATUS.EXPLORED, thoroughlyExplored: false }
    }
  });
  const { journals, folders, JournalEntryClass, FolderClass } = createMockJournalCollection();

  const socketHandlers = [];
  const sharedSocket = {
    on(channel, fn) {
      if (channel === SOCKET_CHANNEL) socketHandlers.push(fn);
    },
    emit(channel, payload) {
      if (channel !== SOCKET_CHANNEL) return;
      // Deliver asynchronously to all other simulated clients
      for (const fn of socketHandlers) {
        queueMicrotask(() => fn(structuredClone(payload)));
      }
    }
  };

  const gmUser = { id: "gm-albedo", name: "Albedo", isGM: true, active: true };
  const parvaUser = { id: "pl-parva", name: "Parva", isGM: false, active: true };
  const usersList = [gmUser, parvaUser];
  usersList.activeGM = gmUser;
  usersList.get = id => usersList.find(u => u.id === id) || null;

  const scenesList = [scene];
  scenesList.get = id => scenesList.find(s => s.id === id) || null;

  const gmGame = {
    user: gmUser,
    users: usersList,
    scenes: scenesList,
    journal: journals,
    folders,
    socket: sharedSocket
  };
  const parvaGame = {
    user: parvaUser,
    users: usersList,
    scenes: scenesList,
    journal: journals,
    folders,
    socket: sharedSocket
  };

  // Wire both GM and Player listeners on the simulated socket bus
  sharedSocket.on(SOCKET_CHANNEL, payload => {
    CoriaHexcrawlSocket.handleSocketMessage(payload, { g: gmGame, JournalEntryClass, FolderClass });
  });
  sharedSocket.on(SOCKET_CHANNEL, payload => {
    CoriaHexcrawlSocket.handleSocketMessage(payload, { g: parvaGame });
  });

  // 1. Parva cannot save notes on unexplored hex A1
  const blockedLocal = await CoriaHexcrawlSocket.savePlayerNotebookEntry(
    scene,
    "A1",
    { title: "Tentativa", notes: "Não deveria salvar" },
    { g: parvaGame }
  );
  assert.equal(blockedLocal.ok, false);
  assert.equal(blockedLocal.code, "HEX_UNEXPLORED");

  // 2. Even a forged raw socket packet targeting unexplored A1 + extra spoofed status is rejected on GM side!
  const forgedAcks = [];
  sharedSocket.on(SOCKET_CHANNEL, p => {
    if (p.type === SOCKET_TYPES.SAVE_NOTEBOOK_ACK && p.requestId === "forged-1") forgedAcks.push(p);
  });
  await CoriaHexcrawlSocket.handleSocketMessage(
    {
      type: SOCKET_TYPES.SAVE_NOTEBOOK,
      requestId: "forged-1",
      sceneId: scene.id,
      coord: "A1",
      title: "Forjado",
      notes: "Spoof",
      status: "cataloged",
      authorUserId: parvaUser.id,
      authorName: "Parva"
    },
    { g: gmGame, JournalEntryClass, FolderClass }
  );
  await new Promise(r => setTimeout(r, 15));
  assert.equal(forgedAcks[0]?.ok, false);
  assert.equal(forgedAcks[0]?.code, "HEX_UNEXPLORED");
  assert.equal(getPublicHexState(scene, "A1").status, HEX_STATUS.UNEXPLORED);

  // 3. Parva saves field notes on explored hex F12 via GM socket relay
  const savedRes = await CoriaHexcrawlSocket.savePlayerNotebookEntry(
    scene,
    "F12",
    {
      title: "Bosque das Cinzas Frias",
      notes: "Encontramos marcas de fogo azul e um santuário quebrado."
    },
    { g: parvaGame, timeoutMs: 2000 }
  );
  assert.equal(savedRes.ok, true);
  assert.equal(savedRes.viaSocket, true);
  assert.equal(savedRes.coord, "F12");
  assert.equal(savedRes.entry.updatedBy, "Parva");

  // Caderno JournalEntry has ownership.default = 2 (OBSERVER) so all players see it live
  const notebook = getPlayerNotebookJournal(scene, { g: parvaGame });
  assert.ok(notebook);
  assert.equal(notebook.name, "Caderno do Cartógrafo — Eldalore — Ato 2");
  assert.equal(notebook.ownership.default, 2);
  assert.match(notebook.pages[0].text.content, /F12 — Bosque das Cinzas Frias/);
  assert.match(notebook.pages[0].text.content, /santuário quebrado/);

  const entryReadByPlayer = getPlayerNotebookEntry(scene, "F12", { g: parvaGame });
  assert.equal(entryReadByPlayer.title, "Bosque das Cinzas Frias");
  assert.equal(Object.keys(getAllPlayerNotebookEntries(scene, { g: parvaGame })).length, 1);

  // 4. When NO GM is online, player gets clear offline-GM warning
  const offlineUsers = [parvaUser];
  offlineUsers.activeGM = null;
  const offlineParvaGame = { ...parvaGame, users: offlineUsers };
  const noGmRes = await CoriaHexcrawlSocket.savePlayerNotebookEntry(
    scene,
    "F12",
    { title: "Offline", notes: "Teste" },
    { g: offlineParvaGame }
  );
  assert.equal(noGmRes.ok, false);
  assert.equal(noGmRes.code, "NO_ACTIVE_GM");
});

/* -------------------------------------------- */
/*  REQ-3: PIXI Overlay, Raio-X & Clean Teardown */
/* -------------------------------------------- */

test("REQ-3: Render descriptors enforce GM-only Raio-X isolation and compute Yellow/Green/Badge/Ley/Biome accurately", () => {
  const scene = createMockScene({
    gridType: HEX_GRID_TYPES.HEXODDR,
    gridSize: 100,
    width: 800,
    height: 600,
    enabled: true,
    hexes: {
      A1: { status: HEX_STATUS.EXPLORED, thoroughlyExplored: false },
      B2: { status: HEX_STATUS.CATALOGED, thoroughlyExplored: true }
    }
  });
  const grid = createAnalyticalHexGrid({ type: HEX_GRID_TYPES.HEXODDR, size: 100 });
  const dimensions = { sceneRect: { x: 0, y: 0, width: 800, height: 600 } };
  const gmHexes = {
    A1: { coord: "A1", biomeId: "bosques-de-verao", pjCost: 2, leyLevel: 1 },
    B2: { coord: "B2", biomeId: "matas-de-outono", pjCost: 3, leyLevel: 3 },
    C3: { coord: "C3", biomeId: "coracao-das-raizes", pjCost: 4, leyLevel: 5 } // unexplored secret!
  };

  // Player requesting BIOME / LEY / COORDS is strictly locked to public STATUS view & ZERO GM secrets
  const playerDesc = computeHexRenderDescriptors({
    scene,
    grid,
    dimensions,
    isGM: false,
    viewMode: RAIO_X_MODES.LEY,
    showCoordinates: true,
    gmHexes
  });
  assert.equal(playerDesc.effectiveViewMode, RAIO_X_MODES.STATUS);
  assert.equal(playerDesc.effectiveShowCoordinates, false);
  assert.equal(playerDesc.coordLabels.length, 0);
  assert.deepEqual(
    playerDesc.hexDraws.map(h => h.coord).sort(),
    ["A1", "B2"],
    "Unexplored secret hex C3 must NEVER render for players"
  );
  const b2Player = playerDesc.hexDraws.find(h => h.coord === "B2");
  assert.equal(b2Player.thoroughlyExplored, true);
  assert.equal(b2Player.badge, null);
  assert.equal(b2Player.vertices.length, 6);

  // GM in BIOME Raio-X mode sees all 3 hexes (including secret C3!) with biome colors & PJ tags
  const gmBiomeDesc = computeHexRenderDescriptors({
    scene,
    grid,
    dimensions,
    isGM: true,
    viewMode: RAIO_X_MODES.BIOME,
    showCoordinates: true,
    gmHexes
  });
  assert.equal(gmBiomeDesc.effectiveViewMode, RAIO_X_MODES.BIOME);
  assert.equal(gmBiomeDesc.effectiveShowCoordinates, true);
  assert.ok(gmBiomeDesc.coordLabels.length > 0, "GM coordinate toggle must emit coordinate labels");
  const c3Biome = gmBiomeDesc.hexDraws.find(h => h.coord === "C3");
  assert.ok(c3Biome);
  assert.equal(c3Biome.fillColor, getBiomePreset("coracao-das-raizes").color);
  assert.match(c3Biome.tagText, /4 PJ/);

  // GM in LEY Raio-X mode sees discrete numeric Ley badges (1, 3, 5)
  const gmLeyDesc = computeHexRenderDescriptors({
    scene,
    grid,
    dimensions,
    isGM: true,
    viewMode: RAIO_X_MODES.LEY,
    showCoordinates: false,
    gmHexes
  });
  const c3Ley = gmLeyDesc.hexDraws.find(h => h.coord === "C3");
  assert.equal(c3Ley.badge.kind, "ley");
  assert.equal(c3Ley.badge.level, 5);
  assert.equal(c3Ley.badge.text, "5");
});

test("REQ-3: PIXI overlay mounts non-blocking container and tears down cleanly without leaks", () => {
  const { StubDisplayObject } = installStubPixi();
  const gridLayer = new StubDisplayObject();
  const scene = createMockScene({
    gridType: HEX_GRID_TYPES.HEXODDR,
    gridSize: 100,
    width: 600,
    height: 600,
    enabled: true,
    hexes: {
      A1: { status: HEX_STATUS.EXPLORED, thoroughlyExplored: true }
    }
  });
  const grid = createAnalyticalHexGrid({ type: HEX_GRID_TYPES.HEXODDR, size: 100 });

  const prevCanvas = globalThis.canvas;
  const prevGame = globalThis.game;
  try {
    globalThis.game = { user: { id: "gm-1", isGM: true }, journal: [] };
    globalThis.canvas = {
      ready: true,
      scene,
      grid,
      dimensions: { sceneRect: { x: 0, y: 0, width: 600, height: 600 } },
      interface: { grid: gridLayer }
    };

    const overlay = new CoriaHexcrawlOverlay();
    overlay.setShowCoordinates(true);
    overlay.render();

    assert.equal(gridLayer.children.length, 1);
    const root = gridLayer.children[0];
    assert.equal(root.name, "CoriaHexcrawlOverlayRoot");
    assert.equal(root.eventMode, "none", "Overlay root MUST NOT block token clicks");
    assert.equal(root.interactiveChildren, false);

    // Hover highlight draws and clears cleanly
    const a1 = resolveHexByCoord("A1", { grid, dimensions: globalThis.canvas.dimensions, scene });
    overlay.setHoveredHex(a1);
    assert.ok(overlay._hoverLabel);
    overlay.clearHover();
    assert.equal(overlay._hoverLabel, null);

    // Teardown removes container from gridLayer and destroys it cleanly
    overlay.teardown();
    assert.equal(gridLayer.children.length, 0, "Overlay must detach completely on teardown");
    assert.equal(root.destroyed, true, "Overlay PIXI root must be destroyed on teardown");
    assert.equal(overlay._root, null);
  } finally {
    globalThis.canvas = prevCanvas;
    globalThis.game = prevGame;
  }
});

test("REQ-1 & REQ-2: CoriaHexcrawl.openHex blocks unexplored hexes for players and invokes Part-2 opener cleanly", async () => {
  CoriaHexcrawl.resetForTests();
  const scene = createMockScene({
    hexes: {
      F12: { status: HEX_STATUS.CATALOGED, thoroughlyExplored: true }
    }
  });
  const notices = [];
  const prevUi = globalThis.ui;
  const prevGame = globalThis.game;
  const prevCanvas = globalThis.canvas;

  try {
    globalThis.ui = { notifications: { info: m => notices.push(m), warn: m => notices.push(m) } };
    globalThis.canvas = {
      ready: true,
      scene,
      grid: createAnalyticalHexGrid({ type: HEX_GRID_TYPES.HEXODDR, size: 100 }),
      dimensions: { sceneRect: { x: 0, y: 0, width: 2400, height: 1800 } }
    };

    const openedCalls = [];
    CoriaHexcrawl.registerHexSheetOpener(ctx => openedCalls.push(ctx));

    // Player clicking unexplored A1 is discreetly blocked and NEVER reaches opener
    globalThis.game = { user: { id: "pl-1", name: "Parva", isGM: false } };
    const blocked = await CoriaHexcrawl.openHex("A1");
    assert.equal(blocked.opened, false);
    assert.equal(blocked.reason, "unexplored");
    assert.equal(openedCalls.length, 0);
    assert.match(notices[0], /A1 ainda é inexplorado/);

    // Player clicking cataloged F12 opens cleanly with isGM = false
    const okPlayer = await CoriaHexcrawl.openHex("F12");
    assert.equal(okPlayer.opened, true);
    assert.equal(openedCalls.length, 1);
    assert.equal(openedCalls[0].coord, "F12");
    assert.equal(openedCalls[0].isGM, false);

    // GM clicking unexplored A1 opens cleanly with isGM = true
    globalThis.game = { user: { id: "gm-1", name: "Albedo", isGM: true } };
    const okGm = await CoriaHexcrawl.openHex("A1");
    assert.equal(okGm.opened, true);
    assert.equal(openedCalls.length, 2);
    assert.equal(openedCalls[1].coord, "A1");
    assert.equal(openedCalls[1].isGM, true);
  } finally {
    CoriaHexcrawl.resetForTests();
    globalThis.ui = prevUi;
    globalThis.game = prevGame;
    globalThis.canvas = prevCanvas;
  }
});

test("REQ-1: Alt+Click opens hex on Tokens layer while normal left-click & Ctrl+Click stay 100% untouched", async () => {
  CoriaHexcrawl.resetForTests();
  const scene = createMockScene({
    gridType: HEX_GRID_TYPES.HEXODDR,
    gridSize: 100,
    width: 1200,
    height: 1200,
    enabled: true,
    hexes: {
      B2: { status: HEX_STATUS.EXPLORED, thoroughlyExplored: false }
    }
  });
  const grid = createAnalyticalHexGrid({ type: HEX_GRID_TYPES.HEXODDR, size: 100 });
  const b2 = resolveHexByCoord("B2", {
    grid,
    dimensions: { sceneRect: { x: 0, y: 0, width: 1200, height: 1200 } },
    scene
  });

  const boardListeners = new Map();
  const winListeners = new Map();
  const fakeBoard = {
    addEventListener: (ev, fn) => boardListeners.set(ev, fn),
    removeEventListener: ev => boardListeners.delete(ev),
    getBoundingClientRect: () => ({ left: 0, top: 0 })
  };

  const prevCanvas = globalThis.canvas;
  const prevWindow = globalThis.window;
  const prevUi = globalThis.ui;
  const prevGame = globalThis.game;
  const opened = [];

  try {
    globalThis.game = { user: { id: "gm-1", isGM: true } };
    globalThis.ui = { controls: { control: { name: "tokens" } }, notifications: { info() {} } };
    globalThis.window = {
      addEventListener: (ev, fn) => winListeners.set(ev, fn),
      removeEventListener: ev => winListeners.delete(ev)
    };
    globalThis.canvas = {
      ready: true,
      scene,
      grid,
      tokens: {},
      activeLayer: null,
      dimensions: { sceneRect: { x: 0, y: 0, width: 1200, height: 1200 } },
      app: { view: fakeBoard },
      canvasCoordinatesFromClient: ({ x, y }) => ({ x, y })
    };
    globalThis.canvas.activeLayer = globalThis.canvas.tokens;

    CoriaHexcrawl.registerHexSheetOpener(ctx => opened.push(ctx.coord));
    CoriaHexcrawl._bindCanvasListeners();

    const makeEvent = extra => {
      let prevented = false;
      let stopped = false;
      return {
        button: 0,
        pointerId: 1,
        clientX: b2.center.x,
        clientY: b2.center.y,
        altKey: false,
        ctrlKey: false,
        metaKey: false,
        preventDefault: () => { prevented = true; },
        stopPropagation: () => { stopped = true; },
        get prevented() { return prevented; },
        get stopped() { return stopped; },
        ...extra
      };
    };

    // Normal left-click (token drag/select) is NOT intercepted
    const normalEv = makeEvent();
    boardListeners.get("pointerdown")(normalEv);
    winListeners.get("pointerup")(normalEv);
    assert.equal(normalEv.prevented, false);
    assert.equal(opened.length, 0);

    // Ctrl+Click (Foundry ruler) is NOT intercepted even if Alt is also held
    const ctrlEv = makeEvent({ ctrlKey: true, altKey: true });
    boardListeners.get("pointerdown")(ctrlEv);
    winListeners.get("pointerup")(ctrlEv);
    assert.equal(ctrlEv.prevented, false);
    assert.equal(opened.length, 0);

    // Alt+Click on Tokens layer IS intercepted and opens B2!
    const altEv = makeEvent({ altKey: true });
    boardListeners.get("pointerdown")(altEv);
    winListeners.get("pointerup")(altEv);
    await new Promise(r => setTimeout(r, 10));
    assert.equal(altEv.prevented, true);
    assert.equal(altEv.stopped, true);
    assert.deepEqual(opened, ["B2"]);

    // Unbind cleans up every listener
    CoriaHexcrawl._unbindCanvasListeners();
    assert.equal(boardListeners.size, 0);
    assert.equal(winListeners.size, 0);
  } finally {
    CoriaHexcrawl.resetForTests();
    globalThis.canvas = prevCanvas;
    globalThis.window = prevWindow;
    globalThis.ui = prevUi;
    globalThis.game = prevGame;
  }
});
