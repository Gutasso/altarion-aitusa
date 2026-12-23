import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  normalizeSearchText,
  safeDecodePathSegment,
  extractFolderFromAssetPath,
  isDescendantOfFolder,
  resolveJournalFolderPath,
  isHandoutVisibleToUser,
  resolveHandoutFolderName,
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
      // Minimal parser for the search toolbar HTML used in _ensureToolbar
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
        const badge = new MockElement("span");
        badge.className = "coria-handouts-total-badge";
        this.appendChild(box);
        this.appendChild(badge);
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
          const tokens = sel.split(/\s+/).filter(Boolean);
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

test("CoriaHubHandoutsEnhancer prevents duplicate '+ Adicionar' in Geral and handles Escape clearing cleanly", async () => {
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
  mainFolder.children = [{ folder: subFolder }];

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
    folders: [mainFolder, subFolder],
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

    // Native gmControlsRow WITH global root + Adicionar button (data-folder-name="")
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

    // Verify Geral does NOT have a duplicate + Adicionar button, while Cartas DOES
    const geralSection = gridWrapper.querySelector('.coria-handouts-folder-section[data-folder-name="Geral"]');
    const cartasSection = gridWrapper.querySelector('.coria-handouts-folder-section[data-folder-name="Cartas"]');
    assert.ok(geralSection, "Geral section rendered");
    assert.ok(cartasSection, "Cartas section rendered");
    assert.equal(
      geralSection.querySelectorAll(".coria-create-btn").length,
      0,
      "Geral must NOT duplicate + Adicionar when gmControlsRow already provides data-folder-name=''"
    );
    assert.equal(
      cartasSection.querySelectorAll('.coria-create-btn[data-folder-name="Cartas"]').length,
      1,
      "Direct depth-1 subfolder Cartas keeps its + Adicionar button"
    );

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


