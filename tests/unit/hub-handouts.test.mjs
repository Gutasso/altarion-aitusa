import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_HANDOUT_CATEGORY,
  normalizeSearchText,
  normalizeCategoryName,
  normalizeCategoryKey,
  isProtectedCategoryName,
  validateCategoryName,
  safeDecodePathSegment,
  extractFolderFromAssetPath,
  isDescendantOfFolder,
  resolveJournalFolderPath,
  collectManagedHandoutFolders,
  isHandoutVisibleToUser,
  resolveHandoutFolderName,
  buildHandoutCategoryOptions,
  groupAndFilterHandouts
} from "../../scripts/helpers/hub-handouts-logic.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("normalizeSearchText strips diacritics, lowercases, and normalizes whitespace", () => {
  assert.equal(normalizeSearchText("Elnór"), "elnor");
  assert.equal(normalizeSearchText("Poção   de\t\nCura"), "pocao de cura");
  assert.equal(normalizeSearchText("  Água  &  Fogo "), "agua & fogo");
  assert.equal(normalizeSearchText(null), "");
  assert.equal(normalizeSearchText(undefined), "");
  assert.ok(normalizeSearchText("Elnór").includes(normalizeSearchText("elno")));
  assert.ok(normalizeSearchText("Poção").includes(normalizeSearchText("pocao")));
});

test("safeDecodePathSegment decodes URL-encoded segments and handles malformed % safely", () => {
  assert.equal(safeDecodePathSegment("Underwater%20Temple"), "Underwater Temple");
  assert.equal(safeDecodePathSegment("Regi%C3%B5es"), "Regiões");
  assert.equal(safeDecodePathSegment("100%"), "100%");
  assert.equal(safeDecodePathSegment("Room%20100%"), "Room 100%");
  assert.equal(safeDecodePathSegment("Bad%ZZSeq%E0%A4%A"), "Bad%ZZSeq%E0%A4%A");
  assert.equal(safeDecodePathSegment(null), "");
  assert.equal(safeDecodePathSegment(undefined), "");
});

test("extractFolderFromAssetPath extracts dynamic subfolders and returns '' for root files", () => {
  assert.equal(
    extractFolderFromAssetPath("modules/coria-hub/images/Mapas/cidade.webp"),
    "Mapas"
  );
  assert.equal(
    extractFolderFromAssetPath("modules/coria-hub/handouts/Underwater%20Temple/chamber.png"),
    "Underwater Temple"
  );
  assert.equal(
    extractFolderFromAssetPath(
      "https://coriaworkshop.com/modules/coria-hub/images/Regi%C3%B5es/Antiga%20Elnor/mapa.webp?v=2#top"
    ),
    "Regiões / Antiga Elnor"
  );
  assert.equal(
    extractFolderFromAssetPath("modules\\coria-hub\\handouts\\NPCs\\albedo.png"),
    "NPCs"
  );
  // Root files must return empty string
  assert.equal(extractFolderFromAssetPath("modules/coria-hub/images/arquivo.webp"), "");
  assert.equal(extractFolderFromAssetPath("modules/coria-hub/handouts/arquivo.png"), "");
  assert.equal(extractFolderFromAssetPath("arquivo.webp"), "");
  assert.equal(extractFolderFromAssetPath(""), "");
  assert.equal(extractFolderFromAssetPath(null), "");
});

test("resolveJournalFolderPath reads Foundry folder hierarchy dynamically and guards cycles", () => {
  const folders = new Map([
    ["f-root", { id: "f-root", name: "Campanha", folder: null }],
    ["f-sub", { id: "f-sub", name: "Underwater%20Temple", folder: "f-root" }],
    ["f-leaf", { id: "f-leaf", name: "Salas Secretas", folder: "f-sub" }]
  ]);

  assert.equal(
    resolveJournalFolderPath({ folder: "f-leaf" }, folders),
    "Campanha / Underwater Temple / Salas Secretas"
  );
  assert.equal(
    resolveJournalFolderPath({ folder: { id: "f-root", name: "Mapas", folder: null } }),
    "Mapas"
  );
  assert.equal(resolveJournalFolderPath({ folder: null }, folders), "");
  assert.equal(resolveJournalFolderPath(null, folders), "");

  // Circular reference protection
  const fA = { id: "a", name: "LoopA", folder: null };
  const fB = { id: "b", name: "LoopB", folder: fA };
  fA.folder = fB;
  assert.equal(resolveJournalFolderPath({ folder: fB }), "LoopA / LoopB");
});

test("isHandoutVisibleToUser enforces strict GM vs non-GM permissions and excludes _Backup/_Bakcup", () => {
  const gmUser = { id: "gm-1", isGM: true };
  const playerUser = { id: "player-1", isGM: false };

  const hiddenItem = { title: "Segredo", visible: false, ownership: { default: 2 } };
  const gmOnlyItem = { title: "Notas do Mestre", gmOnly: true };
  const secretFlagItem = {
    title: "Carta Oculta",
    flags: { "coria-hub": { hidden: true } }
  };
  const noPermJournal = {
    title: "Diário Privado",
    testUserPermission: () => false
  };
  const limitedJournal = {
    title: "Diário Limitado",
    testUserPermission: (_u, perm) => perm === "LIMITED" || perm === "OBSERVER" ? true : false
  };
  const ownershipZero = {
    title: "Ownership Zero",
    ownership: { default: 0 }
  };
  const ownershipObserver = {
    title: "Ownership Observer",
    ownership: { default: 0, "player-1": 2 }
  };
  const backupRecord = {
    title: "Altarion_Backup",
    ownership: { default: 3 }
  };
  const bakcupRecord = {
    title: "Aitusa_Bakcup",
    ownership: { default: 3 }
  };

  // GM sees hidden/restricted handouts
  assert.equal(isHandoutVisibleToUser(hiddenItem, gmUser), true);
  assert.equal(isHandoutVisibleToUser(gmOnlyItem, gmUser), true);
  assert.equal(isHandoutVisibleToUser(secretFlagItem, gmUser), true);
  assert.equal(isHandoutVisibleToUser(noPermJournal, gmUser), true);
  assert.equal(isHandoutVisibleToUser(ownershipZero, gmUser), true);

  // Players NEVER see hidden/restricted handouts
  assert.equal(isHandoutVisibleToUser(hiddenItem, playerUser), false);
  assert.equal(isHandoutVisibleToUser(gmOnlyItem, playerUser), false);
  assert.equal(isHandoutVisibleToUser(secretFlagItem, playerUser), false);
  assert.equal(isHandoutVisibleToUser(noPermJournal, playerUser), false);
  assert.equal(isHandoutVisibleToUser(ownershipZero, playerUser), false);

  // Players DO see handouts with valid permission
  assert.equal(isHandoutVisibleToUser(limitedJournal, playerUser), true);
  assert.equal(isHandoutVisibleToUser(ownershipObserver, playerUser), true);

  // Backup records are excluded even for GM
  assert.equal(isHandoutVisibleToUser(backupRecord, gmUser), false);
  assert.equal(isHandoutVisibleToUser(bakcupRecord, playerUser), false);
});

test("resolveHandoutFolderName follows priority: explicit -> JournalEntry -> path -> 'Geral'", () => {
  const folders = [{ id: "f1", name: "Pasta Journal", folder: null }];

  // 1. Explicit metadata wins over JournalEntry and path
  assert.equal(
    resolveHandoutFolderName(
      {
        folderName: "Pasta%20Explicita",
        folder: "f1",
        path: "modules/coria-hub/images/Mapas/a.webp"
      },
      { foldersCollection: folders }
    ),
    "Pasta Explicita"
  );

  // 2. JournalEntry folder wins over path
  assert.equal(
    resolveHandoutFolderName(
      {
        documentName: "JournalEntry",
        folder: "f1",
        path: "modules/coria-hub/images/Mapas/a.webp"
      },
      { foldersCollection: folders }
    ),
    "Pasta Journal"
  );

  // 3. Asset path subfolder wins over fallback
  assert.equal(
    resolveHandoutFolderName({
      path: "modules/coria-hub/handouts/Underwater%20Temple/sala.png"
    }),
    "Underwater Temple"
  );

  // 4. Root file / no folder falls back to 'Geral'
  assert.equal(
    resolveHandoutFolderName({
      path: "modules/coria-hub/images/carta.webp"
    }),
    "Geral"
  );
});

test("groupAndFilterHandouts handles dynamic folders, strict search, permissions, and pt-BR sorting", () => {
  const gmUser = { id: "gm", isGM: true };
  const playerUser = { id: "p1", isGM: false };

  const items = [
    {
      id: "1",
      title: "Mapa de Elnór",
      path: "modules/coria-hub/images/Mapas/elnor.webp",
      content: "Texto secreto sobre dragão",
      ownership: { default: 2 }
    },
    {
      id: "2",
      title: "Poção de Cura",
      path: "modules/coria-hub/images/Alquimia/pocao.webp",
      content: "Contém referência a Elnór no corpo",
      ownership: { default: 2 }
    },
    {
      id: "3",
      title: "Altar Submerso",
      path: "modules/coria-hub/handouts/Underwater%20Temple/altar.png",
      ownership: { default: 2 }
    },
    {
      id: "4",
      title: "Guardião do Templo",
      path: "modules/coria-hub/handouts/Underwater%20Temple/guardiao.png",
      ownership: { default: 2 }
    },
    {
      id: "5",
      title: "Plano do Vilão",
      path: "modules/coria-hub/handouts/Segredos%20GM/plano.png",
      gmOnly: true
    },
    {
      id: "6",
      title: "Carta Avulsa",
      path: "modules/coria-hub/images/carta.webp",
      ownership: { default: 2 }
    },
    {
      id: "7",
      title: "Flinn_Backup",
      path: "modules/coria-hub/images/Mapas/flinn_backup.webp",
      ownership: { default: 3 }
    }
  ];

  // Player view without query: omits "Segredos GM" and excludes Flinn_Backup, puts "Geral" last
  const playerAll = groupAndFilterHandouts(items, { user: playerUser });
  assert.deepEqual(
    playerAll.folders.map((f) => f.name),
    ["Alquimia", "Mapas", "Underwater Temple", "Geral"]
  );
  assert.equal(playerAll.totalCount, 5);

  // GM view without query: includes "Segredos GM", still excludes Flinn_Backup
  const gmAll = groupAndFilterHandouts(items, { user: gmUser });
  assert.deepEqual(
    gmAll.folders.map((f) => f.name),
    ["Alquimia", "Mapas", "Segredos GM", "Underwater Temple", "Geral"]
  );
  assert.equal(gmAll.totalCount, 6);

  // Search matching title only ("elno" -> "Mapa de Elnór") MUST ignore body text ("Poção de Cura" has Elnór in content)
  const titleSearch = groupAndFilterHandouts(items, { query: "elno", user: playerUser });
  assert.equal(titleSearch.folders.length, 1);
  assert.equal(titleSearch.folders[0].name, "Mapas");
  assert.deepEqual(
    titleSearch.folders[0].items.map((i) => i.title),
    ["Mapa de Elnór"]
  );

  // Search matching diacritics ("pocao" -> "Poção de Cura")
  const accentSearch = groupAndFilterHandouts(items, { query: "pocao", user: playerUser });
  assert.equal(accentSearch.folders.length, 1);
  assert.equal(accentSearch.folders[0].items[0].title, "Poção de Cura");

  // Search matching folder name ("underwater temple") returns ALL visible items in that folder
  const folderSearch = groupAndFilterHandouts(items, {
    query: "underwater temple",
    user: playerUser
  });
  assert.equal(folderSearch.folders.length, 1);
  assert.equal(folderSearch.folders[0].matchedByFolder, true);
  assert.deepEqual(
    folderSearch.folders[0].items.map((i) => i.title),
    ["Altar Submerso", "Guardião do Templo"]
  );

  // Search for GM-only folder returns 0 results for non-GM player
  const secretSearchPlayer = groupAndFilterHandouts(items, {
    query: "segredos",
    user: playerUser
  });
  assert.equal(secretSearchPlayer.folders.length, 0);
  assert.equal(secretSearchPlayer.totalCount, 0);

  // folderSort overrides alphabetical order, while 'Geral' remains last
  const sortedItems = [
    { id: "a", title: "Item A", folderName: "Zebra", folderSort: 10 },
    { id: "b", title: "Item B", folderName: "Alfa", folderSort: 20 },
    { id: "c", title: "Item C" } // Geral
  ];
  const customSorted = groupAndFilterHandouts(sortedItems, { user: playerUser });
  assert.deepEqual(
    customSorted.folders.map((f) => f.name),
    ["Zebra", "Alfa", "Geral"]
  );
});

test("extractFolderFromAssetPath ignores Foundry built-in icons/ placeholders", () => {
  assert.equal(extractFolderFromAssetPath("icons/svg/book.svg"), "");
  assert.equal(extractFolderFromAssetPath("icons/svg/mystery-man.svg"), "");
  assert.equal(extractFolderFromAssetPath("icons/environment/wilderness/mountain-snow.webp"), "");
});

test("isDescendantOfFolder handles arbitrary depth, non-descendants, and cycles", () => {
  const fRoot = { id: "f-handouts", name: "Handouts", folder: null };
  const fElnor = { id: "f-elnor", name: "Elnor", folder: fRoot };
  const fAcademia = { id: "f-acad", name: "Academia Arcana", folder: fElnor };
  const fOther = { id: "f-notes", name: "Anotações", folder: null };
  const folders = new Map([
    [fRoot.id, fRoot],
    [fElnor.id, fElnor],
    [fAcademia.id, fAcademia],
    [fOther.id, fOther]
  ]);

  assert.equal(isDescendantOfFolder(fRoot, "f-handouts", folders), true);
  assert.equal(isDescendantOfFolder(fElnor, "f-handouts", folders), true);
  assert.equal(isDescendantOfFolder(fAcademia, "f-handouts", folders), true);
  assert.equal(isDescendantOfFolder("f-acad", "f-handouts", folders), true);
  assert.equal(isDescendantOfFolder(fOther, "f-handouts", folders), false);
  assert.equal(isDescendantOfFolder(null, "f-handouts", folders), false);

  const c1 = { id: "c1", name: "C1", folder: null };
  const c2 = { id: "c2", name: "C2", folder: c1 };
  c1.folder = c2;
  assert.equal(isDescendantOfFolder(c2, "f-handouts"), false);
});

test("stripRootFolderName strips 'Handouts' root so direct items go to 'Geral' and nested subfolders keep full hierarchy", () => {
  const fRoot = { id: "f-root", name: "Handouts", folder: null };
  const fCartas = { id: "f-cartas", name: "Cartas", folder: fRoot };
  const fElnor = { id: "f-elnor", name: "Elnor", folder: fRoot };
  const fAcademia = { id: "f-acad", name: "Academia Arcana", folder: fElnor };
  const folders = new Map([
    [fRoot.id, fRoot],
    [fCartas.id, fCartas],
    [fElnor.id, fElnor],
    [fAcademia.id, fAcademia]
  ]);

  assert.equal(
    resolveJournalFolderPath({ folder: fRoot }, folders, { stripRootFolderName: "Handouts" }),
    ""
  );
  assert.equal(
    resolveJournalFolderPath({ folder: fCartas }, folders, { stripRootFolderName: "Handouts" }),
    "Cartas"
  );
  assert.equal(
    resolveJournalFolderPath({ folder: fAcademia }, folders, { stripRootFolderName: "Handouts" }),
    "Elnor / Academia Arcana"
  );

  const grouped = groupAndFilterHandouts(
    [
      { id: "1", name: "Nota Solta", documentName: "JournalEntry", folder: fRoot, path: "icons/svg/book.svg", ownership: { default: 2 } },
      { id: "2", name: "Carta do Rei", documentName: "JournalEntry", folder: fCartas, ownership: { default: 2 } },
      { id: "3", name: "Grimório Antigo", documentName: "JournalEntry", folder: fAcademia, ownership: { default: 2 } }
    ],
    {
      user: { id: "p1", isGM: false },
      foldersCollection: folders,
      defaultFolderName: "Geral",
      stripRootFolderName: "Handouts"
    }
  );

  assert.deepEqual(
    grouped.folders.map((f) => f.name),
    ["Cartas", "Elnor / Academia Arcana", "Geral"]
  );
  assert.equal(grouped.totalCount, 3);
});

test("hub-handouts-ui.js targets real coria-hub v1.1.2 DOM selectors", () => {
  const uiSrc = fs.readFileSync(
    path.resolve(__dirname, "../../scripts/ui/hub-handouts-ui.js"),
    "utf8"
  );
  assert.ok(uiSrc.includes("screen-journal"), "must target #screen-journal");
  assert.ok(
    uiSrc.includes('.journal-nav-btn.active[data-category="handouts"]'),
    "must detect active Handouts tab button"
  );
  assert.ok(uiSrc.includes("journal-grid-wrapper"), "must target #journal-grid-wrapper");
  assert.ok(uiSrc.includes(".compendium-card"), "must collect real .compendium-card elements");
  assert.ok(uiSrc.includes("compendium-group-header-wrapper"), "must reuse native header wrapper class");
  assert.ok(uiSrc.includes("compendium-grid"), "must reuse native .compendium-grid class");
  assert.ok(!uiSrc.includes("#coria-handouts-view"), "must not rely on nonexistent legacy selector");
});

// ---------------------------------------------------------------------------
// Lightweight DOM / MutationObserver / Hooks harness for CoriaHubHandoutsEnhancer
// ---------------------------------------------------------------------------
function createDomHarness() {
  class MockClassList {
    constructor(el) {
      this._el = el;
      this._set = new Set();
    }
    _syncFromString(str) {
      this._set = new Set(String(str || "").split(/\s+/).filter(Boolean));
    }
    _toString() {
      return Array.from(this._set).join(" ");
    }
    add(...tokens) {
      for (const t of tokens) if (t) this._set.add(t);
    }
    remove(...tokens) {
      for (const t of tokens) this._set.delete(t);
    }
    toggle(token, force) {
      if (!token) return false;
      if (force === true) {
        this._set.add(token);
        return true;
      }
      if (force === false) {
        this._set.delete(token);
        return false;
      }
      if (this._set.has(token)) {
        this._set.delete(token);
        return false;
      }
      this._set.add(token);
      return true;
    }
    contains(token) {
      return this._set.has(token);
    }
  }

  class MockElement {
    constructor(tagName = "div") {
      this.tagName = String(tagName).toUpperCase();
      this.id = "";
      this.classList = new MockClassList(this);
      this.dataset = {};
      this.attributes = new Map();
      this.style = {
        _props: new Map(),
        setProperty: (k, v) => this.style._props.set(k, v)
      };
      this.children = [];
      this.parentElement = null;
      this.hidden = false;
      this.value = "";
      this.type = "";
      this.title = "";
      this.placeholder = "";
      this._textContent = "";
      this._innerHTML = "";
      this._listeners = new Map();
      this.blurred = false;
      this.focused = false;
    }

    get className() {
      return this.classList._toString();
    }
    set className(val) {
      this.classList._syncFromString(val);
    }

    get textContent() {
      if (this.children.length === 0) return this._textContent;
      return this._textContent + this.children.map((c) => c.textContent).join("");
    }
    set textContent(val) {
      this.children = [];
      this._textContent = String(val ?? "");
    }

    get innerHTML() {
      return this._innerHTML;
    }
    set innerHTML(val) {
      this._innerHTML = String(val ?? "");
      this.children = [];
      // Minimal parser for the unified toolbar HTML used in _ensureToolbar
      if (this._innerHTML.includes("coria-handouts-search-input")) {
        const box = new MockElement("div");
        box.className = "coria-handouts-search-box";
        const icon = new MockElement("i");
        icon.className = "fas fa-search coria-handouts-search-icon";
        const input = new MockElement("input");
        input.type = "text";
        input.className = "coria-handouts-search-input";
        const clearBtn = new MockElement("button");
        clearBtn.type = "button";
        clearBtn.className = "coria-handouts-search-clear";
        clearBtn.hidden = true;
        box.appendChild(icon);
        box.appendChild(input);
        box.appendChild(clearBtn);

        const actions = new MockElement("div");
        actions.className = "coria-handouts-toolbar-actions";
        const badge = new MockElement("span");
        badge.className = "coria-handouts-total-badge";
        const gmSlot = new MockElement("div");
        gmSlot.className = "coria-handouts-toolbar-gm-slot";
        gmSlot.hidden = true;
        const addBtn = new MockElement("button");
        addBtn.type = "button";
        addBtn.className = "coria-handouts-add-btn coria-handouts-add-cat-btn";
        addBtn.setAttribute("data-action", "create-category");
        addBtn.title = "Criar nova categoria";
        addBtn.textContent = "Nova Categoria";
        addBtn.hidden = true;
        gmSlot.appendChild(addBtn);

        actions.appendChild(badge);
        actions.appendChild(gmSlot);
        this.appendChild(box);
        this.appendChild(actions);
      }
    }

    get nextSibling() {
      if (!this.parentElement) return null;
      const idx = this.parentElement.children.indexOf(this);
      return idx >= 0 ? this.parentElement.children[idx + 1] || null : null;
    }

    get previousElementSibling() {
      if (!this.parentElement) return null;
      const idx = this.parentElement.children.indexOf(this);
      return idx > 0 ? this.parentElement.children[idx - 1] || null : null;
    }

    setAttribute(k, v) {
      this.attributes.set(k, String(v));
      if (k === "id") this.id = String(v);
      if (k.startsWith("data-")) {
        const camel = k
          .slice(5)
          .replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = String(v);
      }
    }
    getAttribute(k) {
      if (k === "id") return this.id || null;
      return this.attributes.has(k) ? this.attributes.get(k) : null;
    }
    removeAttribute(k) {
      this.attributes.delete(k);
    }

    appendChild(node) {
      if (node && node._isFragment) {
        for (const child of [...node.children]) {
          this.appendChild(child);
        }
        node.children = [];
        return node;
      }
      if (node.parentElement) {
        const prevIdx = node.parentElement.children.indexOf(node);
        if (prevIdx !== -1) node.parentElement.children.splice(prevIdx, 1);
      }
      node.parentElement = this;
      this.children.push(node);
      return node;
    }

    prepend(node) {
      if (node.parentElement) {
        const prevIdx = node.parentElement.children.indexOf(node);
        if (prevIdx !== -1) node.parentElement.children.splice(prevIdx, 1);
      }
      node.parentElement = this;
      this.children.unshift(node);
    }

    insertBefore(node, refNode) {
      if (!refNode) return this.appendChild(node);
      if (node.parentElement) {
        const prevIdx = node.parentElement.children.indexOf(node);
        if (prevIdx !== -1) node.parentElement.children.splice(prevIdx, 1);
      }
      const idx = this.children.indexOf(refNode);
      node.parentElement = this;
      if (idx === -1) this.children.push(node);
      else this.children.splice(idx, 0, node);
      return node;
    }

    insertAdjacentElement(pos, el) {
      if (pos === "afterend" && this.parentElement) {
        this.parentElement.insertBefore(el, this.nextSibling);
      }
      return el;
    }

    replaceChildren(...nodes) {
      for (const c of this.children) c.parentElement = null;
      this.children = [];
      for (const n of nodes) this.appendChild(n);
    }

    remove() {
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx !== -1) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }

    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push(fn);
    }

    dispatchEvent(event) {
      const fns = this._listeners.get(event.type) || [];
      let stoppedImmediate = false;
      const origStopImm = event.stopImmediatePropagation;
      event.stopImmediatePropagation = () => {
        stoppedImmediate = true;
        origStopImm?.();
      };
      for (const fn of fns) {
        if (stoppedImmediate) break;
        fn(event);
      }
    }

    blur() {
      this.blurred = true;
    }
    focus() {
      this.focused = true;
    }

    _matchesSimple(selector) {
      const parts = selector.trim().split(/(?=[.#\[])|(?<=\])/).filter(Boolean);
      for (const part of parts) {
        if (part.startsWith("#")) {
          if (this.id !== part.slice(1)) return false;
        } else if (part.startsWith(".")) {
          if (!this.classList.contains(part.slice(1))) return false;
        } else if (part.startsWith("[")) {
          const m = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(part);
          if (!m) return false;
          const attrName = m[1];
          const attrVal = this.getAttribute(attrName);
          const dataVal = attrName.startsWith("data-")
            ? this.dataset[attrName.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())]
            : undefined;
          const actual = attrVal !== null ? attrVal : dataVal;
          if (m[2] !== undefined) {
            if (actual !== m[2]) return false;
          } else if (actual === undefined || actual === null) {
            return false;
          }
        }
      }
      return true;
    }

    _matches(selector) {
      return selector
        .split(",")
        .map((s) => s.trim())
        .some((sel) => {
          const tokens = sel.match(/(?:[^\s\[]+|\[[^\]]*\])+/g) || [];
          if (tokens.length === 0) return false;
          if (tokens.length === 1) return this._matchesSimple(tokens[0]);
          if (!this._matchesSimple(tokens[tokens.length - 1])) return false;
          let cur = this.parentElement;
          let idx = tokens.length - 2;
          while (cur && idx >= 0) {
            if (cur._matchesSimple(tokens[idx])) idx--;
            cur = cur.parentElement;
          }
          return idx < 0;
        });
    }

    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const c of node.children) {
          if (c._matches(selector)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }

    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }

    closest(selector) {
      let cur = this;
      while (cur) {
        if (cur._matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
  }

  const root = new MockElement("html");
  const body = new MockElement("body");
  root.appendChild(body);

  const mockDoc = {
    body,
    activeElement: null,
    createElement: (tag) => new MockElement(tag),
    createDocumentFragment: () => ({ _isFragment: true, children: [], appendChild(n) { this.children.push(n); } }),
    getElementById: (id) => root.querySelector(`#${id}`),
    contains: (el) => {
      let cur = el;
      while (cur) {
        if (cur === root) return true;
        cur = cur.parentElement;
      }
      return false;
    }
  };

  const observers = [];
  class MockMutationObserver {
    constructor(cb) {
      this._cb = cb;
      this.target = null;
      this.options = null;
      this.disconnected = false;
      this.takeRecordsCalls = 0;
      observers.push(this);
    }
    observe(target, options) {
      this.target = target;
      this.options = options;
      this.disconnected = false;
    }
    takeRecords() {
      this.takeRecordsCalls++;
      return [];
    }
    disconnect() {
      this.disconnected = true;
    }
    trigger(mutations = []) {
      if (!this.disconnected) this._cb(mutations);
    }
  }

  const hooks = new Map();
  const onceHooks = new Map();
  const mockHooks = {
    on: (name, fn) => {
      if (!hooks.has(name)) hooks.set(name, []);
      hooks.get(name).push(fn);
    },
    once: (name, fn) => {
      if (!onceHooks.has(name)) onceHooks.set(name, []);
      onceHooks.get(name).push(fn);
    },
    fireOnce: (name, ...args) => {
      const list = onceHooks.get(name) || [];
      onceHooks.delete(name);
      for (const fn of list) fn(...args);
    }
  };

  return { MockElement, mockDoc, observers, MockMutationObserver, mockHooks };
}

test("CoriaHubHandoutsEnhancer body-observer fallback detects wrapper insertion/removal and defers when body is null", async () => {
  const { MockElement, mockDoc, observers, MockMutationObserver, mockHooks } = createDomHarness();

  const origDoc = globalThis.document;
  const origEl = globalThis.Element;
  const origMO = globalThis.MutationObserver;
  const origHooks = globalThis.Hooks;
  const origRAF = globalThis.requestAnimationFrame;
  const origCAF = globalThis.cancelAnimationFrame;

  globalThis.document = mockDoc;
  globalThis.Element = MockElement;
  globalThis.MutationObserver = MockMutationObserver;
  globalThis.Hooks = mockHooks;
  globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);

  try {
    const { CoriaHubHandoutsEnhancer } = await import(
      "../../scripts/ui/hub-handouts-ui.js"
    );

    // Reset static state for clean test (module top-level auto-init may have run)
    CoriaHubHandoutsEnhancer.teardown({ disconnectBody: true });
    CoriaHubHandoutsEnhancer._initialized = false;
    observers.length = 0;

    // 1. If document.body is temporarily null during init(), it registers Hooks.once("ready")
    const savedBody = mockDoc.body;
    mockDoc.body = null;
    CoriaHubHandoutsEnhancer.init();
    assert.equal(observers.length, 0, "no body observer attached before document.body exists");

    // Ready fires once document.body is available
    mockDoc.body = savedBody;
    mockHooks.fireOnce("ready");
    assert.equal(observers.length, 1, "body observer attached on ready");
    const bodyObs = observers[0];
    assert.equal(bodyObs.target, savedBody);
    assert.deepEqual(bodyObs.options, { childList: true });

    // 2. Simulate Coria Hub opening via DOM insertion without renderCoriaHubApp hook
    const appHost = new MockElement("div");
    appHost.id = "coria-hub-app";
    const wrapper = new MockElement("div");
    wrapper.id = "coria-hub-wrapper";
    appHost.appendChild(wrapper);
    savedBody.appendChild(appHost);

    bodyObs.trigger([{ type: "childList", target: savedBody }]);
    assert.ok(bodyObs.takeRecordsCalls >= 1, "body observer drains takeRecords()");
    assert.equal(
      CoriaHubHandoutsEnhancer._observedWrapper,
      wrapper,
      "wrapper observer attached automatically by body observer"
    );

    // 3. Simulate Coria Hub closing via DOM removal without closeCoriaHubApp hook
    appHost.remove();
    bodyObs.trigger([{ type: "childList", target: savedBody }]);
    assert.equal(CoriaHubHandoutsEnhancer._observedWrapper, null, "teardown cleared wrapper observer");
    assert.equal(bodyObs.disconnected, false, "body observer remains alive for next hub open");

    CoriaHubHandoutsEnhancer.teardown({ disconnectBody: true });
    CoriaHubHandoutsEnhancer._initialized = false;
  } finally {
    globalThis.document = origDoc;
    globalThis.Element = origEl;
    globalThis.MutationObserver = origMO;
    globalThis.Hooks = origHooks;
    globalThis.requestAnimationFrame = origRAF;
    globalThis.cancelAnimationFrame = origCAF;
  }
});

test("CoriaHubHandoutsEnhancer unifies toolbar, protects Geral, exposes custom category Edit controls, and handles Escape clearing cleanly", async () => {
  const { MockElement, mockDoc, observers, MockMutationObserver, mockHooks } = createDomHarness();

  const origDoc = globalThis.document;
  const origEl = globalThis.Element;
  const origMO = globalThis.MutationObserver;
  const origHooks = globalThis.Hooks;
  const origGame = globalThis.game;

  globalThis.document = mockDoc;
  globalThis.Element = MockElement;
  globalThis.MutationObserver = MockMutationObserver;
  globalThis.Hooks = mockHooks;

  const mainFolder = { id: "f-handouts", name: "Handouts", type: "JournalEntry", folder: null, children: [] };
  const subFolder = { id: "f-cartas", name: "Cartas", type: "JournalEntry", folder: mainFolder, children: [] };
  const emptyFolder = { id: "f-pistas", name: "Pistas", type: "JournalEntry", folder: mainFolder, children: [] };
  mainFolder.children = [{ folder: subFolder }, { folder: emptyFolder }];

  const jRoot = {
    id: "j1",
    name: "Nota Solta",
    folder: mainFolder,
    ownership: { default: 2 },
    pages: { contents: [] }
  };
  const jSub = {
    id: "j2",
    name: "Carta Real",
    folder: subFolder,
    ownership: { default: 2 },
    pages: { contents: [] }
  };

  globalThis.game = {
    user: { id: "gm1", isGM: true },
    folders: [mainFolder, subFolder, emptyFolder],
    journal: [jRoot, jSub],
    coriaHubMenu: { _isEditingMode: true }
  };

  try {
    const { CoriaHubHandoutsEnhancer } = await import(
      "../../scripts/ui/hub-handouts-ui.js"
    );
    CoriaHubHandoutsEnhancer.teardown({ disconnectBody: true });
    CoriaHubHandoutsEnhancer._initialized = false;

    const wrapper = new MockElement("div");
    wrapper.id = "coria-hub-wrapper";
    const screenJournal = new MockElement("section");
    screenJournal.id = "screen-journal";
    screenJournal.className = "coria-screen active";
    const navBtn = new MockElement("button");
    navBtn.className = "journal-nav-btn active";
    navBtn.setAttribute("data-category", "handouts");
    const gridWrapper = new MockElement("div");
    gridWrapper.id = "journal-grid-wrapper";

    // Native gmControlsRow WITH native Editar button
    const gmRow = new MockElement("div");
    const headerBtns = new MockElement("div");
    headerBtns.className = "header-buttons";
    const globalAddBtn = new MockElement("button");
    globalAddBtn.className = "coria-create-btn";
    globalAddBtn.setAttribute("data-folder-name", "");
    const editBtn = new MockElement("button");
    editBtn.className = "coria-edit-mode-btn";
    headerBtns.appendChild(globalAddBtn);
    headerBtns.appendChild(editBtn);
    gmRow.appendChild(headerBtns);
    gridWrapper.appendChild(gmRow);

    screenJournal.appendChild(navBtn);
    screenJournal.appendChild(gridWrapper);
    wrapper.appendChild(screenJournal);
    mockDoc.body.appendChild(wrapper);

    CoriaHubHandoutsEnhancer.enhanceNow();

    // Unified toolbar adopts native Editar button, hides floating gmRow, and exposes direct Nova Categoria button
    const toolbar = gridWrapper.querySelector("#coria-hub-handouts-search-toolbar");
    assert.ok(toolbar, "unified toolbar rendered");
    assert.ok(
      gmRow.classList.contains("coria-handouts-original-grid-hidden"),
      "floating native gmControlsRow is hidden after adoption"
    );
    assert.equal(
      toolbar.querySelector(".coria-edit-mode-btn"),
      editBtn,
      "native Editar/Concluir button adopted into unified toolbar without losing listeners"
    );
    assert.ok(editBtn.classList.contains("is-editing"), "edit button reflects active editing mode");
    const toolbarAddBtn = toolbar.querySelector(".coria-handouts-add-btn");
    assert.ok(toolbarAddBtn && toolbarAddBtn.hidden === false, "direct Nova Categoria button visible in Edit Mode");
    assert.equal(toolbarAddBtn.dataset.action, "create-category", "top button targets direct category creation");

    // Verify Geral is protected (NO rename, NO delete, NO native duplicate) while exposing + Handout
    const geralSection = gridWrapper.querySelector('.coria-handouts-folder-section[data-folder-name="Geral"]');
    const cartasSection = gridWrapper.querySelector('.coria-handouts-folder-section[data-folder-name="Cartas"]');
    const pistasSection = gridWrapper.querySelector('.coria-handouts-folder-section[data-folder-name="Pistas"]');
    assert.ok(geralSection, "Geral section rendered");
    assert.ok(cartasSection, "Cartas section rendered");
    assert.ok(pistasSection, "Empty category Pistas rendered for GM");
    assert.ok(
      pistasSection.querySelector(".coria-handouts-empty-cat-badge"),
      "Empty category displays GM-only empty badge"
    );
    assert.equal(geralSection.querySelectorAll(".coria-handouts-cat-add-btn").length, 1, "Geral exposes + Handout button in Edit Mode");
    assert.equal(geralSection.querySelectorAll(".coria-handouts-cat-rename").length, 0, "Geral cannot be renamed");
    assert.equal(geralSection.querySelectorAll(".coria-handouts-cat-delete").length, 0, "Geral cannot be deleted");
    assert.equal(geralSection.querySelectorAll(".coria-create-btn").length, 0, "Geral has no duplicate native create btn");

    // Custom categories expose quick-add (+ Handout), rename, and delete controls in Edit Mode
    assert.equal(cartasSection.querySelectorAll(".coria-handouts-cat-add-btn").length, 1);
    assert.equal(cartasSection.querySelectorAll(".coria-handouts-cat-rename").length, 1);
    assert.equal(cartasSection.querySelectorAll(".coria-handouts-cat-delete").length, 1);
    assert.equal(pistasSection.querySelectorAll(".coria-handouts-cat-add-btn").length, 1);
    assert.equal(pistasSection.querySelectorAll(".coria-handouts-cat-rename").length, 1);
    assert.equal(pistasSection.querySelectorAll(".coria-handouts-cat-delete").length, 1);

    // Cards in GM Edit Mode expose quick move-category button
    assert.equal(gridWrapper.querySelectorAll(".coria-handout-move-cat-btn").length, 2);

    // Verify Escape key behavior on search input
    const input = gridWrapper.querySelector(".coria-handouts-search-input");
    assert.ok(input, "search input rendered");

    // Case A: non-empty input -> prevents/stops propagation, clears query, re-runs enhanceNow
    input.value = "carta";
    CoriaHubHandoutsEnhancer._searchQuery = "carta";
    let prevented = false;
    let stopped = false;
    let stoppedImm = false;
    input.dispatchEvent({
      type: "keydown",
      key: "Escape",
      preventDefault: () => { prevented = true; },
      stopPropagation: () => { stopped = true; },
      stopImmediatePropagation: () => { stoppedImm = true; }
    });
    assert.equal(prevented, true);
    assert.equal(stopped, true);
    assert.equal(stoppedImm, true);
    assert.equal(input.value, "");
    assert.equal(CoriaHubHandoutsEnhancer._searchQuery, "");

    // Case B: empty input -> blurs without stopping native Escape propagation
    let preventedEmpty = false;
    let stoppedEmpty = false;
    input.blurred = false;
    input.dispatchEvent({
      type: "keydown",
      key: "Escape",
      preventDefault: () => { preventedEmpty = true; },
      stopPropagation: () => { stoppedEmpty = true; },
      stopImmediatePropagation: () => {}
    });
    assert.equal(preventedEmpty, false);
    assert.equal(stoppedEmpty, false);
    assert.equal(input.blurred, true);

    CoriaHubHandoutsEnhancer.teardown({ disconnectBody: true });
    CoriaHubHandoutsEnhancer._initialized = false;
  } finally {
    globalThis.document = origDoc;
    globalThis.Element = origEl;
    globalThis.MutationObserver = origMO;
    globalThis.Hooks = origHooks;
    globalThis.game = origGame;
    void observers;
  }
});

test("groupAndFilterHandouts supports nested folder search and hides GM-only folders from non-GM players", () => {
  const fRoot = { id: "f-handouts", name: "Handouts", folder: null };
  const fElnor = { id: "f-elnor", name: "Elnor", folder: fRoot };
  const fAcademia = { id: "f-acad", name: "Academia Arcana", folder: fElnor };
  const fSegredos = { id: "f-seg", name: "Segredos do Mestre", folder: fRoot };
  const folders = new Map([
    [fRoot.id, fRoot],
    [fElnor.id, fElnor],
    [fAcademia.id, fAcademia],
    [fSegredos.id, fSegredos]
  ]);

  const items = [
    {
      id: "h1",
      name: "Mapa da Torre",
      documentName: "JournalEntry",
      folder: fAcademia,
      content: "Segredo oculto no texto",
      ownership: { default: 2 }
    },
    {
      id: "h2",
      name: "Plano Secreto",
      documentName: "JournalEntry",
      folder: fSegredos,
      ownership: { default: 0 }
    }
  ];

  const playerUser = { id: "p1", isGM: false };
  const gmUser = { id: "gm1", isGM: true };

  // Nested folder match by subfolder name
  const nestedMatch = groupAndFilterHandouts(items, {
    query: "academia",
    user: playerUser,
    foldersCollection: folders,
    stripRootFolderName: "Handouts"
  });
  assert.equal(nestedMatch.folders.length, 1);
  assert.equal(nestedMatch.folders[0].name, "Elnor / Academia Arcana");

  // Non-GM cannot discover GM-only folder name via search
  const playerSecret = groupAndFilterHandouts(items, {
    query: "segredos",
    user: playerUser,
    foldersCollection: folders,
    stripRootFolderName: "Handouts"
  });
  assert.equal(playerSecret.totalCount, 0);
  assert.equal(playerSecret.folders.length, 0);

  // GM sees the GM-only folder when searching
  const gmSecret = groupAndFilterHandouts(items, {
    query: "segredos",
    user: gmUser,
    foldersCollection: folders,
    stripRootFolderName: "Handouts"
  });
  assert.equal(gmSecret.totalCount, 1);
  assert.equal(gmSecret.folders[0].name, "Segredos do Mestre");
});

// ---------------------------------------------------------------------------
// CR-20261226-858 — REQ-1, REQ-2, REQ-3, REQ-4 comprehensive test suite
// ---------------------------------------------------------------------------

test("REQ-1: Handouts toolbar CSS eliminates double border, constrains search width, and stays responsive without body:has()", () => {
  const partialCss = fs.readFileSync(
    path.resolve(__dirname, "../../css/partials/10-hub-handouts.css"),
    "utf8"
  );
  const bundledCss = fs.readFileSync(
    path.resolve(__dirname, "../../css/altarion-aitusa.css"),
    "utf8"
  );

  // Outer toolbar has NO enclosing box border (prevents box-inside-box)
  assert.match(
    partialCss,
    /#coria-hub-wrapper\s+#coria-hub-handouts-search-toolbar\s*\{[^}]*border:\s*none;/s,
    "outer toolbar must not wrap search box in a second outer border"
  );
  // Inner input strips Foundry default border and background completely
  assert.match(
    partialCss,
    /#coria-hub-wrapper\s+\.coria-handouts-search-input\s*\{[^}]*background:\s*transparent\s*!important;[^}]*border:\s*none\s*!important;/s,
    "search input must have transparent background and no inner border"
  );
  // Search box enforces proportional max-width and single border with focus-within
  assert.match(
    partialCss,
    /#coria-hub-wrapper\s+\.coria-handouts-search-box\s*\{[^}]*max-width:\s*460px;/s,
    "search box must avoid disproportionate stretching on wide viewports"
  );
  assert.ok(
    partialCss.includes(".coria-handouts-search-box:focus-within"),
    "single search box must style focus-within cleanly"
  );
  assert.ok(
    partialCss.includes("@media (max-width: 760px)"),
    "toolbar must include responsive breakpoint for smaller windows"
  );
  const strippedCss = partialCss.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!strippedCss.includes("body:has("), "must never use forbidden body:has()");
  assert.ok(
    bundledCss.includes(".coria-handouts-toolbar-actions"),
    "bundled css/altarion-aitusa.css must be in sync with partial"
  );
});

test("REQ-2 & REQ-4: validateCategoryName enforces non-empty, protected Geral, case-insensitive duplicates, and case-only renames", () => {
  const existing = ["Cartas", "Mapas Antigos"];

  assert.equal(validateCategoryName("", existing).valid, false);
  assert.equal(validateCategoryName("   \t  ", existing).reason, "empty");

  // Reserved default category protection (case-insensitive + trimmed)
  assert.equal(isProtectedCategoryName("Geral"), true);
  assert.equal(isProtectedCategoryName("  GERAL  "), true);
  assert.equal(validateCategoryName("Geral", existing).reason, "reserved");
  assert.equal(validateCategoryName("  geral ", existing).reason, "reserved");

  // Case-insensitive duplicate detection ignoring outer spaces
  assert.equal(validateCategoryName("cartas", existing).reason, "duplicate");
  assert.equal(validateCategoryName("  CARTAS  ", existing).reason, "duplicate");
  assert.equal(validateCategoryName("MAPAS ANTIGOS", existing).reason, "duplicate");

  // Invalid path separator
  assert.equal(validateCategoryName("Elnor / Cartas", existing).reason, "invalid_chars");
  assert.equal(validateCategoryName("A\\B", existing).reason, "invalid_chars");

  // Valid new name trims outer whitespace
  const ok = validateCategoryName("  Pistas Secretas  ", existing);
  assert.equal(ok.valid, true);
  assert.equal(ok.value, "Pistas Secretas");
  assert.equal(ok.unchanged, false);

  // Renaming existing category: exact same name -> valid & unchanged; case-only change -> valid & changed; colliding with another -> rejected
  const sameExact = validateCategoryName("Cartas", existing, { currentName: "Cartas" });
  assert.equal(sameExact.valid, true);
  assert.equal(sameExact.unchanged, true);

  const caseOnlyRename = validateCategoryName("CARTAS", existing, { currentName: "Cartas" });
  assert.equal(caseOnlyRename.valid, true);
  assert.equal(caseOnlyRename.unchanged, false);
  assert.equal(caseOnlyRename.value, "CARTAS");

  const renameCollision = validateCategoryName("  mapas antigos ", existing, { currentName: "Cartas" });
  assert.equal(renameCollision.valid, false);
  assert.equal(renameCollision.reason, "duplicate");

  assert.equal(DEFAULT_HANDOUT_CATEGORY, "Geral");
  assert.equal(normalizeCategoryName("  Runas  "), "Runas");
  assert.equal(normalizeCategoryKey("  ÁREAS "), "áreas");
});

test("REQ-3: Empty categories and GM-only-handout categories are visible ONLY to GM and hidden from players (including search)", () => {
  const gmUser = { id: "gm-1", isGM: true };
  const playerUser = { id: "p-1", isGM: false };

  const fRoot = { id: "f-root", name: "Handouts", type: "JournalEntry", folder: null };
  const fEmpty = { id: "f-empty", name: "Pistas Futuras", type: "JournalEntry", folder: fRoot };
  const fSecret = { id: "f-secret", name: "Conspiração do Vilão", type: "JournalEntry", folder: fRoot };
  const fPublic = { id: "f-public", name: "Cartas", type: "JournalEntry", folder: fRoot };
  const folders = new Map([
    [fRoot.id, fRoot],
    [fEmpty.id, fEmpty],
    [fSecret.id, fSecret],
    [fPublic.id, fPublic]
  ]);

  const managed = collectManagedHandoutFolders(fRoot, folders);
  assert.deepEqual(
    managed.map((m) => m.name),
    ["Cartas", "Conspiração do Vilão", "Pistas Futuras"]
  );

  const items = [
    {
      id: "h-public",
      name: "Carta do Rei",
      documentName: "JournalEntry",
      folder: fPublic,
      ownership: { default: 2 }
    },
    {
      id: "h-secret",
      name: "Plano do Culto",
      documentName: "JournalEntry",
      folder: fSecret,
      ownership: { default: 0 }
    }
  ];

  // GM sees ALL categories: populated, GM-only, AND truly empty (0 handouts)
  const gmGrouped = groupAndFilterHandouts(items, {
    user: gmUser,
    foldersCollection: folders,
    stripRootFolderName: "Handouts",
    registeredCategories: managed
  });
  assert.deepEqual(
    gmGrouped.folders.map((f) => ({ name: f.name, count: f.count, isEmpty: f.isEmpty })),
    [
      { name: "Cartas", count: 1, isEmpty: false },
      { name: "Conspiração do Vilão", count: 1, isEmpty: false },
      { name: "Pistas Futuras", count: 0, isEmpty: true }
    ]
  );

  // Player sees ONLY "Cartas" — neither empty "Pistas Futuras" nor GM-only "Conspiração do Vilão" leak!
  const playerGrouped = groupAndFilterHandouts(items, {
    user: playerUser,
    foldersCollection: folders,
    stripRootFolderName: "Handouts",
    registeredCategories: managed
  });
  assert.deepEqual(
    playerGrouped.folders.map((f) => f.name),
    ["Cartas"]
  );
  assert.equal(playerGrouped.totalCount, 1);

  // Player searching by empty or GM-only category names gets 0 results (no spoiler leak)
  assert.equal(
    groupAndFilterHandouts(items, {
      query: "pistas",
      user: playerUser,
      foldersCollection: folders,
      stripRootFolderName: "Handouts",
      registeredCategories: managed
    }).folders.length,
    0
  );
  assert.equal(
    groupAndFilterHandouts(items, {
      query: "conspiracao",
      user: playerUser,
      foldersCollection: folders,
      stripRootFolderName: "Handouts",
      registeredCategories: managed
    }).folders.length,
    0
  );

  // GM searching for empty category name DOES find it
  const gmEmptySearch = groupAndFilterHandouts(items, {
    query: "pistas",
    user: gmUser,
    foldersCollection: folders,
    stripRootFolderName: "Handouts",
    registeredCategories: managed
  });
  assert.equal(gmEmptySearch.folders.length, 1);
  assert.equal(gmEmptySearch.folders[0].name, "Pistas Futuras");
  assert.equal(gmEmptySearch.folders[0].isEmpty, true);

  // Once a previously empty category receives a player-visible handout, players immediately see it!
  const updatedItems = [
    ...items,
    {
      id: "h-now-public",
      name: "Bilhete Encontrado",
      documentName: "JournalEntry",
      folder: fEmpty,
      ownership: { default: 2 }
    }
  ];
  const playerAfterShare = groupAndFilterHandouts(updatedItems, {
    user: playerUser,
    foldersCollection: folders,
    stripRootFolderName: "Handouts",
    registeredCategories: managed
  });
  assert.deepEqual(
    playerAfterShare.folders.map((f) => f.name),
    ["Cartas", "Pistas Futuras"]
  );
});

test("REQ-4: buildHandoutCategoryOptions lists Geral first, merges managed + legacy categories, and excludes backups", () => {
  const fRoot = { id: "f-root", name: "Handouts", type: "JournalEntry", folder: null };
  const fMapas = { id: "f-mapas", name: "Mapas", type: "JournalEntry", folder: fRoot };
  const folders = new Map([
    [fRoot.id, fRoot],
    [fMapas.id, fMapas]
  ]);

  const options = buildHandoutCategoryOptions({
    managedCategories: [{ name: "Mapas", id: "f-mapas" }, { name: "Pistas" }],
    existingItems: [
      { id: "1", name: "Templo", path: "modules/coria-hub/handouts/Underwater%20Temple/a.png" },
      { id: "2", name: "Altarion_Backup", path: "modules/coria-hub/handouts/BackupCat/b.png" },
      { id: "3", name: "Aitusa_Bakcup", path: "modules/coria-hub/handouts/BakcupCat/c.png" }
    ],
    foldersCollection: folders,
    includeCurrentCategory: "Relíquias"
  });

  assert.equal(options[0].name, "Geral");
  assert.equal(options[0].isDefault, true);
  assert.deepEqual(
    options.map((o) => o.name),
    ["Geral", "Mapas", "Pistas", "Relíquias", "Underwater Temple"]
  );
});

test("REQ-2, REQ-3 & REQ-4: CoriaHubHandoutsEnhancer CRUD persists categories, renames/updates handouts, deletes safely to Geral, blocks players, and syncs detail modal", async () => {
  const { MockElement, mockDoc, MockMutationObserver, mockHooks } = createDomHarness();

  const origDoc = globalThis.document;
  const origEl = globalThis.Element;
  const origMO = globalThis.MutationObserver;
  const origHooks = globalThis.Hooks;
  const origGame = globalThis.game;
  const origFolder = globalThis.Folder;
  const origJournalEntry = globalThis.JournalEntry;
  const origUi = globalThis.ui;

  globalThis.document = mockDoc;
  globalThis.Element = MockElement;
  globalThis.MutationObserver = MockMutationObserver;
  globalThis.Hooks = mockHooks;
  globalThis.ui = { notifications: { info: () => {}, warn: () => {}, error: () => {} } };

  // In-memory Foundry simulation for Folder, JournalEntry, and world settings
  let nextId = 1;
  const foldersList = [];
  const journalsList = [];
  const settingsStore = new Map([["altarion-aitusa.handoutCategories", []]]);

  const makeFolder = ({ name, type = "JournalEntry", folder = null }) => {
    const doc = {
      id: `fld-${nextId++}`,
      name,
      type,
      folder: typeof folder === "string" ? foldersList.find((f) => f.id === folder) || null : folder,
      async update(patch) {
        if (patch.name !== undefined) this.name = patch.name;
        if (patch.folder !== undefined) {
          this.folder =
            typeof patch.folder === "string"
              ? foldersList.find((f) => f.id === patch.folder) || null
              : patch.folder;
        }
        return this;
      },
      async delete() {
        const idx = foldersList.indexOf(this);
        if (idx !== -1) foldersList.splice(idx, 1);
        return this;
      }
    };
    foldersList.push(doc);
    return doc;
  };

  const applyJournalPatch = (doc, patch) => {
    if (patch.name !== undefined) doc.name = patch.name;
    if (patch.folder !== undefined) {
      doc.folder =
        typeof patch.folder === "string"
          ? foldersList.find((f) => f.id === patch.folder) || null
          : patch.folder;
    }
    if (patch["flags.altarion-aitusa.handoutCategory"] !== undefined) {
      doc.flags["altarion-aitusa"] = doc.flags["altarion-aitusa"] || {};
      doc.flags["altarion-aitusa"].handoutCategory = patch["flags.altarion-aitusa.handoutCategory"];
    }
    if ("flags.altarion-aitusa.-=handoutCategory" in patch) {
      if (doc.flags["altarion-aitusa"]) {
        delete doc.flags["altarion-aitusa"].handoutCategory;
      }
    }
  };

  const makeJournal = ({ name, folder = null, pages = [], flags = {}, ownership = { default: 2 } }) => {
    const doc = {
      id: `jrn-${nextId++}`,
      name,
      documentName: "JournalEntry",
      folder: typeof folder === "string" ? foldersList.find((f) => f.id === folder) || null : folder,
      pages: { contents: pages },
      flags: structuredClone(flags),
      ownership,
      getFlag(scope, key) {
        return this.flags?.[scope]?.[key];
      },
      async update(patch) {
        applyJournalPatch(this, patch);
        return this;
      }
    };
    journalsList.push(doc);
    return doc;
  };

  globalThis.Folder = {
    async create(data) {
      return makeFolder(data);
    }
  };
  globalThis.JournalEntry = {
    async create(data) {
      return makeJournal(data);
    },
    async updateDocuments(updates) {
      for (const patch of updates) {
        const doc = journalsList.find((j) => j.id === patch._id);
        if (doc) applyJournalPatch(doc, patch);
      }
    }
  };

  const mainFolder = makeFolder({ name: "Handouts", folder: null });

  const foldersCollection = {
    get: (id) => foldersList.find((f) => f.id === id) || null,
    values: () => foldersList.values(),
    [Symbol.iterator]: () => foldersList[Symbol.iterator]()
  };
  const journalCollection = {
    get: (id) => journalsList.find((j) => j.id === id) || null,
    values: () => journalsList.values(),
    [Symbol.iterator]: () => journalsList[Symbol.iterator]()
  };

  globalThis.game = {
    user: { id: "gm-1", isGM: true },
    folders: foldersCollection,
    journal: journalCollection,
    settings: {
      settings: settingsStore,
      get: (mod, key) => settingsStore.get(`${mod}.${key}`),
      set: async (mod, key, val) => settingsStore.set(`${mod}.${key}`, val)
    },
    coriaHubMenu: { _isEditingMode: true }
  };

  try {
    const { CoriaHubHandoutsEnhancer } = await import(
      "../../scripts/ui/hub-handouts-ui.js"
    );
    CoriaHubHandoutsEnhancer.teardown({ disconnectBody: true });
    CoriaHubHandoutsEnhancer._initialized = false;

    // 1. Create custom category (GM) + validate duplicate/reserved rejections
    const created = await CoriaHubHandoutsEnhancer.createCategory("  Cartas Antigas  ");
    assert.equal(created.ok, true);
    assert.equal(created.name, "Cartas Antigas");
    assert.ok(created.folder && created.folder.name === "Cartas Antigas");

    const dup = await CoriaHubHandoutsEnhancer.createCategory("cartas antigas");
    assert.equal(dup.ok, false);
    assert.equal(dup.reason, "duplicate");

    const geralCreate = await CoriaHubHandoutsEnhancer.createCategory("Geral");
    assert.equal(geralCreate.ok, false);
    assert.equal(geralCreate.reason, "reserved");

    // 2. Create a handout inside "Cartas Antigas" and another directly in "Geral"
    const hoInCat = await CoriaHubHandoutsEnhancer.createHandout({
      name: "Carta de Myrakion",
      category: "Cartas Antigas",
      handoutType: "image",
      img: "modules/coria-hub/handouts/carta.webp"
    });
    assert.equal(hoInCat.ok, true);
    assert.equal(hoInCat.journalEntry.folder.id, created.folder.id);

    const hoMissingImg = await CoriaHubHandoutsEnhancer.createHandout({
      name: "Sem Imagem",
      category: "Geral",
      handoutType: "image",
      img: ""
    });
    assert.equal(hoMissingImg.ok, false);
    assert.equal(hoMissingImg.reason, "missing_image");

    // Legacy asset-path handout sitting directly inside Handouts root
    const legacyHo = makeJournal({
      name: "Sala Submersa",
      folder: mainFolder,
      pages: [{ type: "image", src: "modules/coria-hub/handouts/Underwater%20Temple/sala.png" }]
    });
    assert.equal(
      resolveHandoutFolderName(
        {
          journalEntry: legacyHo,
          documentName: "JournalEntry",
          folder: legacyHo.folder,
          path: legacyHo.pages.contents[0].src
        },
        { foldersCollection, stripRootFolderName: "Handouts" }
      ),
      "Underwater Temple"
    );

    // 3. Rename "Cartas Antigas" -> "Correspondências" (updates folder & associated handouts)
    const renamed = await CoriaHubHandoutsEnhancer.renameCategory("Cartas Antigas", "Correspondências");
    assert.equal(renamed.ok, true);
    assert.equal(created.folder.name, "Correspondências");
    assert.equal(
      resolveHandoutFolderName(
        { journalEntry: hoInCat.journalEntry, documentName: "JournalEntry", folder: hoInCat.journalEntry.folder },
        { foldersCollection, stripRootFolderName: "Handouts" }
      ),
      "Correspondências"
    );

    // Protected Geral cannot be renamed or deleted
    assert.equal((await CoriaHubHandoutsEnhancer.renameCategory("Geral", "Outro")).reason, "protected");
    assert.equal((await CoriaHubHandoutsEnhancer.deleteCategory("Geral")).reason, "protected");

    // 4. Delete "Correspondências" -> transfers all handouts safely to "Geral" and deletes folder
    const deleted = await CoriaHubHandoutsEnhancer.deleteCategory("Correspondências");
    assert.equal(deleted.ok, true);
    assert.equal(deleted.movedCount, 1);
    assert.equal(hoInCat.journalEntry.folder.id, mainFolder.id);
    assert.equal(foldersList.some((f) => f.id === created.folder.id), false);

    // 5. Delete legacy asset-path category "Underwater Temple" -> moves legacy handout to "Geral" without snapping back!
    const deletedLegacy = await CoriaHubHandoutsEnhancer.deleteCategory("Underwater Temple");
    assert.equal(deletedLegacy.ok, true);
    assert.equal(deletedLegacy.movedCount, 1);
    assert.equal(
      resolveHandoutFolderName(
        {
          journalEntry: legacyHo,
          documentName: "JournalEntry",
          folder: legacyHo.folder,
          path: legacyHo.pages.contents[0].src
        },
        { foldersCollection, stripRootFolderName: "Handouts" }
      ),
      "Geral"
    );

    // 6. Move handout freely to a new/existing category and back to Geral
    await CoriaHubHandoutsEnhancer.createCategory("Relíquias");
    const moved = await CoriaHubHandoutsEnhancer.moveHandoutToCategory(hoInCat.journalEntry, "Relíquias");
    assert.equal(moved.ok, true);
    assert.equal(hoInCat.journalEntry.folder.name, "Relíquias");

    // 7. Non-GM player is strictly blocked from all management operations and sees no GM controls or empty categories
    await CoriaHubHandoutsEnhancer.createCategory("Pasta Vazia Secreta");
    globalThis.game.user = { id: "player-1", isGM: false };
    assert.equal((await CoriaHubHandoutsEnhancer.createCategory("Hack")).reason, "forbidden");
    assert.equal((await CoriaHubHandoutsEnhancer.renameCategory("Relíquias", "Hack")).reason, "forbidden");
    assert.equal((await CoriaHubHandoutsEnhancer.deleteCategory("Relíquias")).reason, "forbidden");
    assert.equal((await CoriaHubHandoutsEnhancer.moveHandoutToCategory(hoInCat.journalEntry, "Geral")).reason, "forbidden");
    assert.equal((await CoriaHubHandoutsEnhancer.createHandout({ name: "X", handoutType: "text" })).reason, "forbidden");
    assert.equal(CoriaHubHandoutsEnhancer.openCreateCategoryDialog(), null);
    assert.equal(typeof CoriaHubHandoutsEnhancer.openAddChoiceDialog, "undefined", "intermediate choice popup removed");

    // Render DOM for player -> no GM slot visible, no empty category visible, and detail modal shows read-only pill (no <select>)
    const wrapper = new MockElement("div");
    wrapper.id = "coria-hub-wrapper";
    const screenJournal = new MockElement("section");
    screenJournal.id = "screen-journal";
    screenJournal.className = "coria-screen active";
    const navBtn = new MockElement("button");
    navBtn.className = "journal-nav-btn active";
    navBtn.setAttribute("data-category", "handouts");
    const gridWrapper = new MockElement("div");
    gridWrapper.id = "journal-grid-wrapper";
    screenJournal.appendChild(navBtn);
    screenJournal.appendChild(gridWrapper);

    const detailModal = new MockElement("div");
    detailModal.id = "coria-detail-modal";
    detailModal.className = "detail-modal active handout-management";
    const modalData = new MockElement("div");
    modalData.className = "modal-data";
    const modalTitle = new MockElement("h3");
    modalTitle.id = "modal-title";
    modalTitle.textContent = "Carta de Myrakion";
    const modalTags = new MockElement("div");
    modalTags.id = "modal-tags";
    modalData.appendChild(modalTitle);
    modalData.appendChild(modalTags);
    detailModal.appendChild(modalData);

    wrapper.appendChild(screenJournal);
    wrapper.appendChild(detailModal);
    mockDoc.body.appendChild(wrapper);

    CoriaHubHandoutsEnhancer._activeModalJournalId = hoInCat.journalEntry.id;
    CoriaHubHandoutsEnhancer.enhanceNow();

    assert.equal(
      gridWrapper.querySelector('.coria-handouts-folder-section[data-folder-name="Pasta Vazia Secreta"]'),
      null,
      "empty category must be completely hidden from non-GM players in DOM"
    );
    assert.equal(
      gridWrapper.querySelector(".coria-handouts-toolbar-gm-slot")?.hidden,
      true,
      "GM controls slot must stay hidden for non-GM players"
    );
    assert.equal(
      detailModal.querySelector(".coria-handout-modal-category-select"),
      null,
      "non-GM player must never see category <select> in detail modal"
    );
    assert.equal(
      detailModal.querySelector(".coria-handout-modal-category-pill")?.textContent,
      "Relíquias",
      "non-GM player sees read-only category pill in detail modal"
    );

    // Switch back to GM -> detail modal upgrades to interactive category <select> with all categories!
    globalThis.game.user = { id: "gm-1", isGM: true };
    CoriaHubHandoutsEnhancer.enhanceNow();
    const gmSelect = detailModal.querySelector(".coria-handout-modal-category-select");
    assert.ok(gmSelect, "GM sees category <select> in handout detail modal");
    assert.deepEqual(
      gmSelect.children.map((opt) => opt.textContent),
      ["Geral", "Pasta Vazia Secreta", "Relíquias"]
    );

    // Closing detail modal removes the injected category bar cleanly (no leak to other tabs/modals)
    detailModal.classList.remove("active");
    CoriaHubHandoutsEnhancer.enhanceNow();
    assert.equal(detailModal.querySelector(".coria-handout-modal-category-row"), null);

    // 8. Verify top toolbar button opens Nova Categoria dialog directly (no intermediate choice popup!)
    let capturedDialogData = null;
    const origDialog = globalThis.Dialog;
    const origFoundry = globalThis.foundry;
    globalThis.foundry = undefined;
    globalThis.Dialog = class MockDialog {
      constructor(data, options) {
        capturedDialogData = { data, options };
      }
      render() {
        return this;
      }
    };
    try {
      const topAddCatBtn = gridWrapper.querySelector(".coria-handouts-add-cat-btn");
      assert.ok(topAddCatBtn, "direct Nova Categoria button exists in toolbar");
      topAddCatBtn.dispatchEvent({
        type: "click",
        preventDefault: () => {},
        stopPropagation: () => {}
      });
      assert.ok(capturedDialogData, "clicking top toolbar button opens Create Category dialog directly");
      assert.equal(capturedDialogData.data.title, "Nova Categoria de Handouts");
      assert.ok(
        capturedDialogData.data.content.includes('id="coria-hd-cat-name"'),
        "dialog renders category name input directly without intermediate choice popup"
      );
      assert.ok(
        capturedDialogData.options.classes.includes("coria-handouts-dialog"),
        "category creation dialog uses dedicated coria-handouts-dialog styling"
      );
    } finally {
      globalThis.Dialog = origDialog;
      globalThis.foundry = origFoundry;
    }

    // 9. World with 0 handouts + 1 empty custom category: GM still sees toolbar & empty category; Player sees neither empty category nor GM controls
    journalsList.length = 0;
    CoriaHubHandoutsEnhancer.enhanceNow();
    assert.ok(
      gridWrapper.querySelector("#coria-hub-handouts-search-toolbar"),
      "GM still sees unified toolbar when 0 handouts exist in Handouts folder"
    );
    assert.ok(
      gridWrapper.querySelector('.coria-handouts-folder-section[data-folder-name="Pasta Vazia Secreta"]'),
      "GM sees empty custom category even when 0 handouts exist"
    );

    globalThis.game.user = { id: "player-1", isGM: false };
    CoriaHubHandoutsEnhancer.enhanceNow();
    assert.equal(
      gridWrapper.querySelector('.coria-handouts-folder-section[data-folder-name="Pasta Vazia Secreta"]'),
      null,
      "Player sees zero empty categories when 0 handouts exist"
    );
    assert.ok(
      gridWrapper.querySelector(".coria-handouts-empty-state"),
      "Player sees clean empty state when 0 handouts are visible"
    );

    CoriaHubHandoutsEnhancer.teardown({ disconnectBody: true });
    CoriaHubHandoutsEnhancer._initialized = false;
  } finally {
    globalThis.document = origDoc;
    globalThis.Element = origEl;
    globalThis.MutationObserver = origMO;
    globalThis.Hooks = origHooks;
    globalThis.game = origGame;
    globalThis.Folder = origFolder;
    globalThis.JournalEntry = origJournalEntry;
    globalThis.ui = origUi;
  }
});

// ---------------------------------------------------------------------------
// CR-20261226-731 — REQ-1 (Direct + Categoria, no choice popup, clean DialogV2)
//                   REQ-2 (Timeline top bar standardization & strict scoping)
// ---------------------------------------------------------------------------

test("CR-20261226-731 REQ-1: intermediate 'Adicionar em Handouts' popup is fully removed and DialogV2 CSS has clean flex/button layout", () => {
  const uiSrc = fs.readFileSync(
    path.resolve(__dirname, "../../scripts/ui/hub-handouts-ui.js"),
    "utf8"
  );
  const partialCss = fs.readFileSync(
    path.resolve(__dirname, "../../css/partials/10-hub-handouts.css"),
    "utf8"
  );

  assert.ok(!uiSrc.includes("openAddChoiceDialog"), "openAddChoiceDialog must be completely removed");
  assert.ok(!uiSrc.includes("Adicionar em Handouts"), "intermediate popup title must be completely removed");
  assert.ok(!partialCss.includes(".coria-hd-choice-"), "dead choice popup CSS classes must be removed");

  // Direct category creation button with category icon & clear label
  assert.ok(uiSrc.includes("fa-folder-plus"), "top button uses folder-plus category creation icon");
  assert.ok(uiSrc.includes('data-action="create-category"'), "top button declares direct create-category action");
  assert.ok(uiSrc.includes("this.openCreateCategoryDialog()"), "top button opens Create Category dialog directly");

  // Clean Foundry v13 DialogV2 layout guards
  assert.ok(
    partialCss.includes("--button-focus-outline-color: transparent"),
    "handouts dialogs clear Foundry v13 orange/red focus outline token"
  );
  assert.match(
    partialCss,
    /\.coria-handouts-dialog\s+footer\.form-footer\s+button[^{]*\{[^}]*display:\s*inline-flex\s*!important;[^}]*width:\s*auto\s*!important;/s,
    "DialogV2 footer buttons enforce clean inline-flex auto width without overlap"
  );
  assert.match(
    partialCss,
    /\.coria-handouts-dialog\s+form\.dialog-form\s*\{[^}]*display:\s*flex\s*!important;[^}]*flex-direction:\s*column\s*!important;/s,
    "DialogV2 form enforces flex-column layout so content scrolls cleanly above footer"
  );
});

test("CR-20261226-731 REQ-2: Timeline top bar CSS is strictly scoped to #timeline-screen and shares Handouts design tokens", () => {
  const partialCss = fs.readFileSync(
    path.resolve(__dirname, "../../css/partials/10-hub-handouts.css"),
    "utf8"
  );
  const bundledCss = fs.readFileSync(
    path.resolve(__dirname, "../../css/altarion-aitusa.css"),
    "utf8"
  );

  assert.match(
    partialCss,
    /#coria-hub-wrapper\s+#screen-journal\s+#timeline-screen\s+\.timeline-controls\s*\{[^}]*background:\s*transparent\s*!important;[^}]*border-bottom:\s*1px solid rgba\(255,\s*215,\s*0,\s*0\.16\)\s*!important;/s,
    "Timeline controls strip opaque black bar and use same subtle hairline divider as Handouts"
  );
  assert.match(
    partialCss,
    /#coria-hub-wrapper\s+#screen-journal\s+#timeline-screen\s+\.coria-timeline-select-box\s*\{[^}]*max-width:\s*440px;[^}]*height:\s*40px;/s,
    "Timeline chapter selector box constrains width and matches 40px Handouts search box height"
  );
  assert.match(
    partialCss,
    /#coria-hub-wrapper\s+#screen-journal\s+#timeline-screen\s+\.coria-timeline-select-box\s+\.timeline-chapter-select\s*\{[^}]*appearance:\s*none\s*!important;[^}]*background:\s*transparent\s*!important;[^}]*border:\s*none\s*!important;/s,
    "Inner chapter <select> removes harsh native yellow border and browser arrow clash"
  );
  assert.match(
    partialCss,
    /#coria-hub-wrapper\s+#screen-journal\s+#timeline-screen\s+\.timeline-controls\s+\.timeline-header-btn\s*\{[^}]*height:\s*38px\s*!important;[^}]*border-radius:\s*7px\s*!important;/s,
    "Timeline header buttons match 38px height and 7px radius of Handouts toolbar buttons"
  );
  assert.ok(
    bundledCss.includes(".coria-timeline-select-box"),
    "bundled css/altarion-aitusa.css includes Timeline toolbar rules"
  );
  const stripped = partialCss.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!stripped.includes("body:has("), "must never use forbidden body:has()");
});

test("CR-20261226-731 REQ-2: CoriaHubHandoutsEnhancer standardizes Timeline top bar for GM (view & edit), players, empty chapters, and leaves Notes/Rules untouched", async () => {
  const { MockElement, mockDoc, MockMutationObserver, mockHooks } = createDomHarness();

  const origDoc = globalThis.document;
  const origEl = globalThis.Element;
  const origMO = globalThis.MutationObserver;
  const origHooks = globalThis.Hooks;
  const origGame = globalThis.game;

  globalThis.document = mockDoc;
  globalThis.Element = MockElement;
  globalThis.MutationObserver = MockMutationObserver;
  globalThis.Hooks = mockHooks;

  try {
    const { CoriaHubHandoutsEnhancer } = await import(
      "../../scripts/ui/hub-handouts-ui.js"
    );
    CoriaHubHandoutsEnhancer.teardown({ disconnectBody: true });
    CoriaHubHandoutsEnhancer._initialized = false;

    const buildTimelineDom = ({ isGM, isEditingMode, hasChapters = true, eventCount = 3 }) => {
      mockDoc.body.replaceChildren();
      const wrapper = new MockElement("div");
      wrapper.id = "coria-hub-wrapper";
      const screenJournal = new MockElement("section");
      screenJournal.id = "screen-journal";
      screenJournal.className = "coria-screen active";

      const navBtn = new MockElement("button");
      navBtn.className = "journal-nav-btn active";
      navBtn.setAttribute("data-category", "timeline");

      const gridWrapper = new MockElement("div");
      gridWrapper.id = "journal-grid-wrapper";

      const timelineScreen = new MockElement("div");
      timelineScreen.id = "timeline-screen";

      const controls = new MockElement("div");
      controls.className = "timeline-controls";

      let selectEl = null;
      let emptyChapterDiv = null;
      if (hasChapters) {
        selectEl = new MockElement("select");
        selectEl.id = "timeline-chapter-select";
        selectEl.className = "timeline-chapter-select";
        const opt = new MockElement("option");
        opt.value = "ch-0";
        opt.textContent = "Capítulo 0 - Background";
        selectEl.appendChild(opt);
        controls.appendChild(selectEl);
      } else {
        emptyChapterDiv = new MockElement("div");
        emptyChapterDiv.textContent = "Nenhum Capítulo";
        controls.appendChild(emptyChapterDiv);
      }

      let gmButtonsDiv = null;
      let editBtn = null;
      if (isGM) {
        gmButtonsDiv = new MockElement("div");
        if (isEditingMode) {
          const orderBtn = new MockElement("button");
          orderBtn.id = "btn-timeline-edit";
          orderBtn.className = "timeline-header-btn active";
          orderBtn.textContent = "Ordenar";

          const addChBtn = new MockElement("button");
          addChBtn.id = "btn-add-chapter";
          addChBtn.className = "timeline-header-btn";
          addChBtn.textContent = "Novo Capítulo";

          const addEvBtn = new MockElement("button");
          addEvBtn.id = "btn-add-timeline";
          addEvBtn.className = "timeline-header-btn";
          addEvBtn.textContent = "Novo Evento";

          gmButtonsDiv.appendChild(orderBtn);
          gmButtonsDiv.appendChild(addChBtn);
          gmButtonsDiv.appendChild(addEvBtn);
        }
        editBtn = new MockElement("button");
        editBtn.className = "timeline-header-btn coria-edit-mode-btn";
        editBtn.textContent = isEditingMode ? "Concluir" : "Editar";
        gmButtonsDiv.appendChild(editBtn);
        controls.appendChild(gmButtonsDiv);
      }

      const timelineWrapper = new MockElement("div");
      timelineWrapper.id = "timeline-wrapper";
      timelineWrapper.className = "timeline-wrapper";
      const nodesContainer = new MockElement("div");
      nodesContainer.id = "timeline-nodes";
      nodesContainer.className = "timeline-nodes-container";
      for (let i = 0; i < eventCount; i++) {
        const node = new MockElement("div");
        node.className = "timeline-node";
        nodesContainer.appendChild(node);
      }
      timelineWrapper.appendChild(nodesContainer);

      timelineScreen.appendChild(controls);
      timelineScreen.appendChild(timelineWrapper);
      gridWrapper.appendChild(timelineScreen);
      screenJournal.appendChild(navBtn);
      screenJournal.appendChild(gridWrapper);
      wrapper.appendChild(screenJournal);
      mockDoc.body.appendChild(wrapper);

      return { wrapper, screenJournal, navBtn, gridWrapper, timelineScreen, controls, selectEl, emptyChapterDiv, gmButtonsDiv, editBtn };
    };

    // Case 1: GM Edit Mode on Timeline -> wraps exact <select> preserving change listeners, adopts GM buttons, sets .is-editing, counts events
    globalThis.game = { user: { id: "gm-1", isGM: true }, coriaHubMenu: { _isEditingMode: true } };
    const gmEdit = buildTimelineDom({ isGM: true, isEditingMode: true, hasChapters: true, eventCount: 4 });
    let selectChangeCount = 0;
    gmEdit.selectEl.addEventListener("change", () => { selectChangeCount++; });

    CoriaHubHandoutsEnhancer.enhanceNow();
    // Run a second time to verify strict idempotency
    CoriaHubHandoutsEnhancer.enhanceNow();

    assert.equal(gmEdit.controls.querySelectorAll(".coria-timeline-select-box").length, 1, "chapter select wrapped exactly once");
    assert.equal(
      gmEdit.controls.querySelector(".coria-timeline-select-box .timeline-chapter-select"),
      gmEdit.selectEl,
      "original <select> DOM node preserved inside wrapper"
    );
    gmEdit.selectEl.dispatchEvent({ type: "change" });
    assert.equal(selectChangeCount, 1, "native <select> change listener remains intact after wrapping");

    assert.ok(gmEdit.controls.querySelector(".coria-timeline-select-icon"), "chapter icon rendered");
    assert.ok(gmEdit.controls.querySelector(".coria-timeline-select-caret"), "aligned chevron caret rendered");
    assert.equal(gmEdit.controls.querySelector(".coria-timeline-count-badge")?.textContent, "4 eventos");
    assert.ok(gmEdit.editBtn.classList.contains("is-editing"), "Concluir button marked .is-editing in Edit Mode");
    assert.equal(gmEdit.controls.querySelector(".coria-timeline-gm-slot"), gmEdit.gmButtonsDiv, "native GM buttons adopted without recreation");

    // Case 2: GM View Mode -> Editar button NOT marked .is-editing, singular '1 evento'
    globalThis.game = { user: { id: "gm-1", isGM: true }, coriaHubMenu: { _isEditingMode: false } };
    const gmView = buildTimelineDom({ isGM: true, isEditingMode: false, hasChapters: true, eventCount: 1 });
    CoriaHubHandoutsEnhancer.enhanceNow();
    assert.equal(gmView.editBtn.classList.contains("is-editing"), false, "Editar button not active in view mode");
    assert.equal(gmView.controls.querySelector(".coria-timeline-count-badge")?.textContent, "1 evento");

    // Case 3: Player View -> balanced chapter select + event counter, zero GM buttons
    globalThis.game = { user: { id: "p-1", isGM: false }, coriaHubMenu: { _isEditingMode: false } };
    const playerView = buildTimelineDom({ isGM: false, isEditingMode: false, hasChapters: true, eventCount: 2 });
    CoriaHubHandoutsEnhancer.enhanceNow();
    assert.equal(playerView.controls.querySelectorAll(".coria-timeline-select-box").length, 1);
    assert.equal(playerView.controls.querySelector(".coria-timeline-count-badge")?.textContent, "2 eventos");
    assert.equal(playerView.controls.querySelector(".coria-timeline-gm-slot"), null);

    // Case 4: Empty chapters state ('Nenhum Capítulo') -> cleanly tagged without breaking layout
    globalThis.game = { user: { id: "p-1", isGM: false }, coriaHubMenu: { _isEditingMode: false } };
    const emptyChapters = buildTimelineDom({ isGM: false, isEditingMode: false, hasChapters: false, eventCount: 0 });
    CoriaHubHandoutsEnhancer.enhanceNow();
    assert.ok(
      emptyChapters.emptyChapterDiv.classList.contains("coria-timeline-empty-chapter"),
      "empty chapter placeholder tagged cleanly"
    );
    assert.equal(emptyChapters.controls.querySelector(".coria-timeline-count-badge")?.hidden, true);

    // Case 5: Notes / Rules tab isolation -> switching to 'notes' never injects handouts or timeline wrappers
    mockDoc.body.replaceChildren();
    const notesWrapper = new MockElement("div");
    notesWrapper.id = "coria-hub-wrapper";
    const notesScreen = new MockElement("section");
    notesScreen.id = "screen-journal";
    notesScreen.className = "coria-screen active";
    const notesNav = new MockElement("button");
    notesNav.className = "journal-nav-btn active";
    notesNav.setAttribute("data-category", "notes");
    const notesGrid = new MockElement("div");
    notesGrid.id = "journal-grid-wrapper";
    const nativeNotesCard = new MockElement("div");
    nativeNotesCard.className = "compendium-card";
    notesGrid.appendChild(nativeNotesCard);
    notesScreen.appendChild(notesNav);
    notesScreen.appendChild(notesGrid);
    notesWrapper.appendChild(notesScreen);
    mockDoc.body.appendChild(notesWrapper);

    CoriaHubHandoutsEnhancer.enhanceNow();
    assert.equal(notesGrid.querySelector("#coria-hub-handouts-search-toolbar"), null);
    assert.equal(notesGrid.querySelector(".coria-timeline-toolbar"), null);
    assert.equal(notesGrid.children.length, 1, "Notes tab DOM stays completely untouched");

    CoriaHubHandoutsEnhancer.teardown({ disconnectBody: true });
    CoriaHubHandoutsEnhancer._initialized = false;
  } finally {
    globalThis.document = origDoc;
    globalThis.Element = origEl;
    globalThis.MutationObserver = origMO;
    globalThis.Hooks = origHooks;
    globalThis.game = origGame;
  }
});


