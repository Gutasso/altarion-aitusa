import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installFoundryStubs } from "../helpers/foundry-stubs.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");

installFoundryStubs();

// Enhance game.settings stub with `.set()` so persistence writes can be verified end-to-end
function resetSettingsStore() {
  const store = new Map();
  globalThis.game.settings = {
    settings: store,
    register(mod, key, cfg) {
      store.set(`${mod}.${key}`, cfg?.default);
    },
    get(mod, key) {
      return store.get(`${mod}.${key}`);
    },
    async set(mod, key, val) {
      store.set(`${mod}.${key}`, val);
      return val;
    }
  };
  globalThis.game.settings.register("altarion-aitusa", "spellbookScale", { default: 1.0 });
  globalThis.game.settings.register("altarion-aitusa", "spellbookHeaderScale", { default: 1.0 });
  return store;
}

function createMemoryStorage() {
  const map = new Map();
  return {
    _map: map,
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(String(k), String(v));
    },
    removeItem(k) {
      map.delete(String(k));
    },
    clear() {
      map.clear();
    }
  };
}

/* -------------------------------------------------------------------------- */
/*  Lightweight Zero-Dependency Mini-DOM for Headless Node Tests              */
/* -------------------------------------------------------------------------- */

function parseSimpleHtmlInto(parentEl, html) {
  parentEl.children = [];
  const tokenRe = /<(\/?)([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
  const voidTags = new Set(["input", "img", "br", "hr", "meta", "link"]);
  const stack = [parentEl];
  let match;
  while ((match = tokenRe.exec(String(html || ""))) !== null) {
    const [, closing, rawTag, rawAttrs, text] = match;
    if (text !== undefined) {
      const curr = stack[stack.length - 1];
      curr._text = (curr._text || "") + text;
      continue;
    }
    const tag = rawTag.toLowerCase();
    if (closing) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const el = new MiniElement(tag, parentEl.ownerDocument);
    const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    let am;
    while ((am = attrRe.exec(rawAttrs || "")) !== null) {
      const name = am[1];
      if (!name || name === "/") continue;
      const val = am[2] ?? am[3] ?? am[4] ?? "";
      el.setAttribute(name, val);
    }
    stack[stack.length - 1].appendChild(el);
    const selfClosing = rawAttrs.trim().endsWith("/") || voidTags.has(tag);
    if (!selfClosing) stack.push(el);
  }
}

function matchesSingleSelector(el, sel) {
  const s = sel.trim();
  if (!s) return false;
  let rest = s;

  // Optional tag name at start
  const tagMatch = /^[a-zA-Z0-9-]+/.exec(rest);
  if (tagMatch) {
    if (el.tagName !== tagMatch[0].toLowerCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }

  // Extract classes, attributes, and pseudo-classes
  const tokenRe = /(\.[a-zA-Z0-9_-]+)|(\[([^\]=]+)(?:="([^"]*)"|='([^']*)'|=([^\]]+))?\])|(:[a-zA-Z0-9_-]+)/g;
  let m;
  let matchedLen = 0;
  while ((m = tokenRe.exec(rest)) !== null) {
    matchedLen += m[0].length;
    if (m[1]) {
      const cls = m[1].slice(1);
      if (!el.classList.contains(cls)) return false;
    } else if (m[2]) {
      const attr = m[3].trim();
      const expected = m[4] ?? m[5] ?? m[6];
      if (!el.hasAttribute(attr)) return false;
      if (expected !== undefined && el.getAttribute(attr) !== expected) return false;
    }
  }
  return matchedLen === rest.length;
}

function matchesSelectorList(el, selector) {
  for (const part of String(selector || "").split(",")) {
    const chain = part.trim().split(/\s+/).filter(Boolean);
    if (chain.length === 0) continue;
    if (!matchesSingleSelector(el, chain[chain.length - 1])) continue;
    if (chain.length === 1) return true;
    // Walk up ancestors for descendant selectors
    let cursor = el.parentElement;
    let idx = chain.length - 2;
    while (cursor && idx >= 0) {
      if (matchesSingleSelector(cursor, chain[idx])) idx--;
      cursor = cursor.parentElement;
    }
    if (idx < 0) return true;
  }
  return false;
}

class MiniElement {
  constructor(tagName, ownerDocument) {
    this.tagName = String(tagName || "div").toLowerCase();
    this.ownerDocument = ownerDocument;
    this.parentElement = null;
    this.children = [];
    this.attributes = new Map();
    this._classes = new Set();
    this._listeners = new Map();
    this._styleProps = new Map();
    this._styleLog = [];
    this._text = "";
    this.disabled = false;
    this.hidden = false;
    this.value = "";
    this.title = "";
    this.type = "";
    this.dataset = new Proxy(
      {},
      {
        get: (_t, prop) => {
          const attr = `data-${String(prop).replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`;
          return this.attributes.get(attr);
        },
        set: (_t, prop, val) => {
          const attr = `data-${String(prop).replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`;
          this.attributes.set(attr, String(val));
          return true;
        },
        deleteProperty: (_t, prop) => {
          const attr = `data-${String(prop).replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`;
          this.attributes.delete(attr);
          return true;
        }
      }
    );
    this.classList = {
      add: (...names) => {
        for (const n of names) if (n) this._classes.add(n);
      },
      remove: (...names) => {
        for (const n of names) this._classes.delete(n);
      },
      toggle: (name, force) => {
        if (force === undefined) {
          if (this._classes.has(name)) {
            this._classes.delete(name);
            return false;
          }
          this._classes.add(name);
          return true;
        }
        if (force) this._classes.add(name);
        else this._classes.delete(name);
        return Boolean(force);
      },
      contains: (name) => this._classes.has(name)
    };
    this.style = {
      setProperty: (prop, val) => {
        this._styleProps.set(prop, String(val));
        this._styleLog.push({ prop, val: String(val) });
      },
      getPropertyValue: (prop) => this._styleProps.get(prop) || "",
      removeProperty: (prop) => {
        this._styleProps.delete(prop);
      }
    };
  }

  get className() {
    return Array.from(this._classes).join(" ");
  }

  set className(val) {
    this._classes = new Set(String(val || "").trim().split(/\s+/).filter(Boolean));
  }

  get textContent() {
    return this._text + this.children.map(c => c.textContent).join("");
  }

  set textContent(val) {
    this.children = [];
    this._text = String(val ?? "");
  }

  get innerHTML() {
    return this._rawInnerHTML || "";
  }

  set innerHTML(val) {
    this._rawInnerHTML = String(val ?? "");
    this._text = "";
    parseSimpleHtmlInto(this, this._rawInnerHTML);
  }

  get lastElementChild() {
    return this.children[this.children.length - 1] || null;
  }

  get nextElementSibling() {
    if (!this.parentElement) return null;
    const idx = this.parentElement.children.indexOf(this);
    return idx >= 0 ? this.parentElement.children[idx + 1] || null : null;
  }

  setAttribute(name, val) {
    const key = String(name);
    const strVal = String(val ?? "");
    this.attributes.set(key, strVal);
    if (key === "class") this.className = strVal;
    else if (key === "hidden") this.hidden = true;
    else if (key === "value") this.value = strVal;
    else if (key === "title") this.title = strVal;
    else if (key === "type") this.type = strVal;
    else if (key === "disabled") this.disabled = true;
  }

  getAttribute(name) {
    const key = String(name);
    if (key === "class") return this.className;
    if (key === "value") return this.value;
    return this.attributes.has(key) ? this.attributes.get(key) : null;
  }

  hasAttribute(name) {
    if (name === "hidden") return Boolean(this.hidden);
    return this.attributes.has(String(name));
  }

  removeAttribute(name) {
    const key = String(name);
    this.attributes.delete(key);
    if (key === "hidden") this.hidden = false;
  }

  _detach() {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (idx >= 0) this.parentElement.children.splice(idx, 1);
    this.parentElement = null;
  }

  appendChild(child) {
    child._detach();
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  prepend(child) {
    child._detach();
    child.parentElement = this;
    this.children.unshift(child);
  }

  remove() {
    this._detach();
  }

  insertAdjacentElement(position, el) {
    if (!this.parentElement) return null;
    el._detach();
    const list = this.parentElement.children;
    const idx = list.indexOf(this);
    if (idx < 0) return null;
    el.parentElement = this.parentElement;
    if (position === "beforebegin") {
      list.splice(idx, 0, el);
    } else if (position === "afterend") {
      list.splice(idx + 1, 0, el);
    }
    return el;
  }

  matches(selector) {
    return matchesSelectorList(this, selector);
  }

  closest(selector) {
    let cur = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push(fn);
  }

  dispatchEvent(ev) {
    const event = {
      preventDefault() {},
      stopPropagation() {
        this._stopped = true;
      },
      target: this,
      ...ev
    };
    for (const fn of this._listeners.get(event.type) || []) {
      fn(event);
    }
    return event;
  }

  click() {
    return this.dispatchEvent({ type: "click" });
  }

  focus() {
    this._focused = true;
  }
}

function createMiniDocument() {
  const listeners = new Map();
  const doc = {
    body: null,
    createElement(tag) {
      return new MiniElement(tag, doc);
    },
    querySelectorAll(sel) {
      return doc.body ? doc.body.querySelectorAll(sel) : [];
    },
    querySelector(sel) {
      return doc.body ? doc.body.querySelector(sel) : null;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(ev) {
      const event = {
        preventDefault() {},
        stopPropagation() {},
        ...ev
      };
      for (const fn of listeners.get(event.type) || []) fn(event);
      return event;
    }
  };
  doc.body = new MiniElement("body", doc);
  return doc;
}

function makeActor({ id = "actor-altarion", name = "Altarion Talendris" } = {}) {
  const items = [];
  items.get = (itemId) => items.find(i => i.id === itemId) || null;
  return {
    id,
    name,
    type: "character",
    isOwner: true,
    items,
    flags: { "altarion-aitusa": {} },
    system: {
      spells: {
        spell1: { value: 4, max: 4 },
        spell2: { value: 2, max: 3 },
        pact: { level: 3, value: 2, max: 2 }
      }
    },
    async update() {}
  };
}

function buildSheetDom(doc, { withImportBtn = true } = {}) {
  const sheetRoot = doc.createElement("div");
  sheetRoot.className = "tidy5e-sheet quadrone theme-dark";
  const spellbookTab = doc.createElement("section");
  spellbookTab.setAttribute("data-tab-contents-for", "spellbook");
  spellbookTab.className = "tidy-tab spellbook";
  if (withImportBtn) {
    const toolbar = doc.createElement("div");
    toolbar.className = "flinn-spellbook-toolbar";
    const importBtn = doc.createElement("button");
    importBtn.className = "coria-import-spells-btn";
    importBtn.textContent = "Importar Magias";
    toolbar.appendChild(importBtn);
    spellbookTab.appendChild(toolbar);
  }
  sheetRoot.appendChild(spellbookTab);
  doc.body.appendChild(sheetRoot);
  return { sheetRoot, spellbookTab };
}

const {
  CoriaSheetEnhancer,
  SPELLBOOK_SCALE_MIN,
  SPELLBOOK_SCALE_MAX,
  SPELLBOOK_SCALE_STEP,
  SPELLBOOK_HEADER_BASE_MULTIPLIER,
  clampSpellbookScale,
  computeEffectiveHeaderScale
} = await import("../../scripts/sheet-spellbook-enhancer.js");

/* -------------------------------------------------------------------------- */
/*  1. Pure Scale Constants & Effective Header Scale Math                     */
/* -------------------------------------------------------------------------- */

test("Scale constants, clampSpellbookScale, and computeEffectiveHeaderScale enforce +20% base and safe clamping", () => {
  assert.equal(SPELLBOOK_SCALE_MIN, 0.7);
  assert.equal(SPELLBOOK_SCALE_MAX, 1.5);
  assert.equal(SPELLBOOK_SCALE_STEP, 0.1);
  assert.equal(SPELLBOOK_HEADER_BASE_MULTIPLIER, 1.2);

  // Required exact +20% base calculations
  assert.equal(computeEffectiveHeaderScale(1.0), 1.2);
  assert.equal(computeEffectiveHeaderScale(1.5), 1.8);
  assert.equal(computeEffectiveHeaderScale(0.7), 0.84);
  assert.equal(computeEffectiveHeaderScale(1.2), 1.44);

  // Clamping boundaries
  assert.equal(clampSpellbookScale(0.7), 0.7);
  assert.equal(clampSpellbookScale(1.5), 1.5);
  assert.equal(clampSpellbookScale(0.2), 0.7);
  assert.equal(clampSpellbookScale(0), 0.7);
  assert.equal(clampSpellbookScale(-3), 0.7);
  assert.equal(clampSpellbookScale(2.8), 1.5);

  // NaN / invalid fallback to 1.0 (and effective header fallback to 1.2)
  assert.equal(clampSpellbookScale(NaN), 1.0);
  assert.equal(clampSpellbookScale(undefined), 1.0);
  assert.equal(clampSpellbookScale(null), 1.0);
  assert.equal(clampSpellbookScale(""), 1.0);
  assert.equal(clampSpellbookScale("not-a-number"), 1.0);
  assert.equal(clampSpellbookScale(Infinity), 1.0);
  assert.equal(computeEffectiveHeaderScale(NaN), 1.2);
  assert.equal(computeEffectiveHeaderScale(99), 1.8);
  assert.equal(computeEffectiveHeaderScale(-5), 0.84);
});

/* -------------------------------------------------------------------------- */
/*  2. Independent Per-User Persistence (localStorage + game.settings)        */
/* -------------------------------------------------------------------------- */

test("Independent per-user persistence for spellbookScale and spellbookHeaderScale across users and simulated reload", () => {
  const storage = createMemoryStorage();
  globalThis.window = { localStorage: storage };
  globalThis.localStorage = storage;
  const settingsStore = resetSettingsStore();

  // User A configures custom values
  globalThis.game.user = { id: "userA", name: "Altarion", isGM: false };
  assert.equal(CoriaSheetEnhancer.getSpellbookScale(), 1.0);
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderScale(), 1.0);

  assert.equal(CoriaSheetEnhancer.setSpellbookScale(1.3), 1.3);
  assert.equal(CoriaSheetEnhancer.setSpellbookHeaderScale(1.4), 1.4);

  assert.equal(storage.getItem("coria_spellbook_scale_v1:userA"), "1.3");
  assert.equal(storage.getItem("coria_spellbook_header_scale_v1:userA"), "1.4");
  assert.equal(settingsStore.get("altarion-aitusa.spellbookScale"), 1.3);
  assert.equal(settingsStore.get("altarion-aitusa.spellbookHeaderScale"), 1.4);

  // Switch to User B: must NOT inherit User A's values
  globalThis.game.user = { id: "userB", name: "Parva", isGM: false };
  assert.equal(CoriaSheetEnhancer.getSpellbookScale(), 1.0);
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderScale(), 1.0);

  assert.equal(CoriaSheetEnhancer.setSpellbookScale(0.8), 0.8);
  assert.equal(CoriaSheetEnhancer.setSpellbookHeaderScale(1.1), 1.1);

  assert.equal(storage.getItem("coria_spellbook_scale_v1:userB"), "0.8");
  assert.equal(storage.getItem("coria_spellbook_header_scale_v1:userB"), "1.1");

  // Simulate Foundry reload: reset in-memory UI state and re-read for both users
  CoriaSheetEnhancer._expandedScalePanels.clear();

  globalThis.game.user = { id: "userA", name: "Altarion", isGM: false };
  assert.equal(CoriaSheetEnhancer.getSpellbookScale(), 1.3);
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderScale(), 1.4);

  globalThis.game.user = { id: "userB", name: "Parva", isGM: false };
  assert.equal(CoriaSheetEnhancer.getSpellbookScale(), 0.8);
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderScale(), 1.1);

  // Verify game.settings fallback when localStorage is empty (fresh browser cache)
  storage.clear();
  settingsStore.set("altarion-aitusa.spellbookScale", 1.2);
  settingsStore.set("altarion-aitusa.spellbookHeaderScale", 0.9);
  globalThis.game.user = { id: "userC", name: "Flinn", isGM: false };
  assert.equal(CoriaSheetEnhancer.getSpellbookScale(), 1.2);
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderScale(), 0.9);
});

/* -------------------------------------------------------------------------- */
/*  3. Strict Backup Sheet Exclusion (Zero DOM Mutation)                      */
/* -------------------------------------------------------------------------- */

test("decorateSheet, decorateSpellbookTab, and onPrepareTidySheetContext strictly ignore Altarion_Backup and Aitusa_Bakcup", () => {
  const doc = createMiniDocument();
  globalThis.document = doc;
  const storage = createMemoryStorage();
  globalThis.window = { localStorage: storage };
  globalThis.localStorage = storage;
  resetSettingsStore();

  for (const backupName of ["Altarion_Backup", "Aitusa_Bakcup"]) {
    const backupActor = makeActor({ id: `id-${backupName}`, name: backupName });
    const { sheetRoot, spellbookTab } = buildSheetDom(doc, { withImportBtn: false });

    CoriaSheetEnhancer.decorateSheet(backupActor, sheetRoot);
    CoriaSheetEnhancer.decorateSpellbookTab(backupActor, sheetRoot);

    assert.equal(spellbookTab.children.length, 0, `${backupName}: must produce zero DOM children`);
    assert.equal(spellbookTab.classList.contains("coria-sb-scaled"), false, `${backupName}: must not add .coria-sb-scaled`);
    assert.equal(spellbookTab._styleLog.length, 0, `${backupName}: must not write any CSS variables`);
    assert.equal(sheetRoot._styleLog.length, 0, `${backupName}: must not write sheet root styles`);

    // Context hook must also leave backup context untouched
    const ctx = {
      spellbook: [{ key: "pact", items: [{ id: "s1", name: "Hex", system: { level: 1 } }], usesSlots: true }],
      features: [{ key: "other", label: "Other Features", items: [] }]
    };
    const before = structuredClone(ctx);
    CoriaSheetEnhancer.onPrepareTidySheetContext(backupActor, {}, ctx);
    assert.deepEqual(ctx, before, `${backupName}: context must remain completely untouched`);
  }
});

/* -------------------------------------------------------------------------- */
/*  4. Expandable Scale Panel & Independent Spells vs Header Scaling          */
/* -------------------------------------------------------------------------- */

test("Expandable Escala panel separates Escala das Magias and Escala do Cabeçalho, survives re-renders, and avoids MutationObserver loops", () => {
  const doc = createMiniDocument();
  globalThis.document = doc;
  const storage = createMemoryStorage();
  globalThis.window = { localStorage: storage };
  globalThis.localStorage = storage;
  resetSettingsStore();
  globalThis.game.user = { id: "user-dom-test", name: "Altarion", isGM: false };
  CoriaSheetEnhancer._expandedScalePanels.clear();
  CoriaSheetEnhancer._globalScaleEscapeBound = false;

  const actor = makeActor({ id: "actor-live-1", name: "Altarion Talendris" });
  const { sheetRoot, spellbookTab } = buildSheetDom(doc);
  const { spellbookTab: secondTab } = buildSheetDom(doc);

  CoriaSheetEnhancer.decorateSpellbookTab(actor, sheetRoot);
  CoriaSheetEnhancer.decorateSpellbookTab(makeActor({ id: "actor-live-2", name: "Aitusa" }), secondTab.parentElement);

  // Initial CSS variables reflect 100% spells (1) and 100% header (+20% base => 1.2)
  assert.equal(spellbookTab.style.getPropertyValue("--coria-sb-scale"), "1");
  assert.equal(spellbookTab.style.getPropertyValue("--coria-sb-header-scale"), "1");
  assert.equal(spellbookTab.style.getPropertyValue("--coria-sb-header-eff-scale"), "1.2");

  const toolbar = spellbookTab.querySelector(".flinn-spellbook-toolbar");
  const ctrl = toolbar.querySelector(".coria-sb-scale-controls");
  const toggleBtn = ctrl.querySelector(".coria-sb-scale-toggle-btn");
  const panel = spellbookTab.querySelector(".coria-sb-scale-panel");

  assert.ok(ctrl, "Toolbar must contain .coria-sb-scale-controls");
  assert.ok(toggleBtn, "Toolbar must contain .coria-sb-scale-toggle-btn");
  assert.ok(toggleBtn.querySelector(".fa-sliders-h"), "Toggle button must include fa-sliders-h icon");
  assert.ok(toggleBtn.querySelector(".coria-sb-scale-caret"), "Toggle button must include rotating caret");
  assert.ok(panel, "Spellbook tab must contain inline .coria-sb-scale-panel");
  assert.equal(toolbar.nextElementSibling, panel, "Collapsible panel must sit right below .flinn-spellbook-toolbar");
  assert.equal(toggleBtn.getAttribute("aria-expanded"), "false");
  assert.equal(panel.hidden, true);

  // MutationObserver safety: panel must NOT contain any RELEVANT_SEL classes/attributes
  const relevantSel = "[data-item-id], .spellbook, .features, .tidy-tab, .tab, .spellcasting-class-card";
  assert.equal(panel.matches(relevantSel), false);
  assert.equal(panel.querySelectorAll(relevantSel).length, 0);

  // Clicking "Escala" expands the panel and persists expanded state across re-render
  toggleBtn.click();
  assert.equal(toggleBtn.getAttribute("aria-expanded"), "true");
  assert.equal(panel.hidden, false);
  assert.equal(CoriaSheetEnhancer._expandedScalePanels.has("actor-live-1"), true);

  // Simulate sheet re-render with fresh DOM -> panel stays expanded for this actor!
  const { sheetRoot: rerenderedRoot, spellbookTab: rerenderedTab } = buildSheetDom(doc);
  CoriaSheetEnhancer.decorateSpellbookTab(actor, rerenderedRoot);
  const rerenderedPanel = rerenderedTab.querySelector(".coria-sb-scale-panel");
  const rerenderedToggle = rerenderedTab.querySelector(".coria-sb-scale-toggle-btn");
  assert.equal(rerenderedPanel.hidden, false, "Expanded state must survive sheet re-renders");
  assert.equal(rerenderedToggle.getAttribute("aria-expanded"), "true");

  // --- Independent Test A: Escala das Magias alters ONLY --coria-sb-scale ---
  rerenderedTab._styleLog.length = 0;
  secondTab._styleLog.length = 0;
  const spellsPlus = rerenderedPanel.querySelector('.coria-sb-scale-btn[data-scale-target="spells"][data-delta="1"]');
  spellsPlus.click();

  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-scale"), "1.1");
  assert.equal(secondTab.style.getPropertyValue("--coria-sb-scale"), "1.1");
  assert.deepEqual(
    rerenderedTab._styleLog.map(e => e.prop),
    ["--coria-sb-scale"],
    "Changing Escala das Magias must alter ONLY --coria-sb-scale"
  );
  assert.deepEqual(
    secondTab._styleLog.map(e => e.prop),
    ["--coria-sb-scale"],
    "Propagating Escala das Magias to other open tabs must alter ONLY --coria-sb-scale"
  );
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-scale"), "1");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-eff-scale"), "1.2");

  // Slider input on Escala das Magias
  rerenderedTab._styleLog.length = 0;
  const spellsSlider = rerenderedPanel.querySelector('.coria-sb-scale-slider[data-scale-target="spells"]');
  spellsSlider.value = "130";
  spellsSlider.dispatchEvent({ type: "input" });
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-scale"), "1.3");
  assert.deepEqual(rerenderedTab._styleLog.map(e => e.prop), ["--coria-sb-scale"]);

  // --- Independent Test B: Escala do Cabeçalho alters ONLY --coria-sb-header-scale & --coria-sb-header-eff-scale ---
  rerenderedTab._styleLog.length = 0;
  secondTab._styleLog.length = 0;
  const headerPlus = rerenderedPanel.querySelector('.coria-sb-scale-btn[data-scale-target="header"][data-delta="1"]');
  headerPlus.click();

  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-scale"), "1.1");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-eff-scale"), "1.32");
  assert.equal(secondTab.style.getPropertyValue("--coria-sb-header-scale"), "1.1");
  assert.equal(secondTab.style.getPropertyValue("--coria-sb-header-eff-scale"), "1.32");
  assert.deepEqual(
    rerenderedTab._styleLog.map(e => e.prop),
    ["--coria-sb-header-scale", "--coria-sb-header-eff-scale"],
    "Changing Escala do Cabeçalho must alter ONLY --coria-sb-header-scale and --coria-sb-header-eff-scale"
  );
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-scale"), "1.3", "Spells scale must stay untouched");

  // Slider input on Escala do Cabeçalho to 150% -> eff = 1.8
  rerenderedTab._styleLog.length = 0;
  const headerSlider = rerenderedPanel.querySelector('.coria-sb-scale-slider[data-scale-target="header"]');
  headerSlider.value = "150";
  headerSlider.dispatchEvent({ type: "input" });
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-scale"), "1.5");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-eff-scale"), "1.8");
  assert.deepEqual(rerenderedTab._styleLog.map(e => e.prop), [
    "--coria-sb-header-scale",
    "--coria-sb-header-eff-scale"
  ]);

  // Clicking header percentage pill resets ONLY header scale to 100% (eff = 1.2)
  const headerValBtn = rerenderedPanel.querySelector('.coria-sb-scale-val[data-scale-target="header"]');
  headerValBtn.click();
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-scale"), "1");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-eff-scale"), "1.2");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-scale"), "1.3");

  // Close via X button
  rerenderedPanel.querySelector(".coria-sb-scale-close-btn").click();
  assert.equal(rerenderedPanel.hidden, true);
  assert.equal(rerenderedToggle.getAttribute("aria-expanded"), "false");

  // Reopen and close via Escape key
  rerenderedToggle.click();
  assert.equal(rerenderedPanel.hidden, false);
  rerenderedPanel.dispatchEvent({ type: "keydown", key: "Escape" });
  assert.equal(rerenderedPanel.hidden, true);
  assert.equal(rerenderedToggle.getAttribute("aria-expanded"), "false");
});

/* -------------------------------------------------------------------------- */
/*  5. CSS Bundle & Setting Registration Verification                         */
/* -------------------------------------------------------------------------- */

test("css/altarion-aitusa.css scales header via --coria-sb-header-eff-scale, keeps rows on --coria-sb-scale, and avoids body:has(", () => {
  const css = fs.readFileSync(path.join(REPO_ROOT, "css", "altarion-aitusa.css"), "utf8");
  const mainJs = fs.readFileSync(path.join(REPO_ROOT, "scripts", "main.js"), "utf8");

  // Verify setting registration in main.js
  assert.match(mainJs, /game\.settings\.register\("altarion-aitusa",\s*"spellbookHeaderScale"/);

  // Zero forbidden body:has( selectors (strip CSS comments just like validate-css.mjs)
  const cssWithoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.equal(
    /\bbody\s*:has\s*\(/i.test(cssWithoutComments),
    false,
    "CSS bundle must never contain body:has( selectors"
  );

  // Extract rule blocks helper
  const getRuleBody = (selectorSnippet) => {
    const idx = cssWithoutComments.indexOf(selectorSnippet);
    assert.ok(idx !== -1, `Expected selector snippet in CSS bundle: ${selectorSnippet}`);
    const open = cssWithoutComments.indexOf("{", idx);
    const close = cssWithoutComments.indexOf("}", open);
    return cssWithoutComments.slice(open + 1, close);
  };

  for (const headerSel of [
    ".coria-spellbook-slots-bar {",
    ".coria-slot-pill {",
    ".coria-slot-step {",
    ".flinn-spellbook-toolbar {",
    ".flinn-toggle-hide-unprepared-btn,\n.flinn-open-hidden-spells-btn,\n.coria-import-spells-btn {",
    ".coria-parva-sp-btn {",
    ".coria-sb-scale-toggle-btn {"
  ]) {
    const body = getRuleBody(headerSel);
    assert.ok(
      body.includes("--coria-sb-header-eff-scale"),
      `${headerSel} must scale using --coria-sb-header-eff-scale`
    );
  }

  // Spell rows must stay strictly on --coria-sb-scale (never --coria-sb-header-eff-scale)
  const rowBody = getRuleBody(".coria-sb-scaled .tidy-table-row {");
  assert.ok(rowBody.includes("--coria-sb-scale"), ".coria-sb-scaled .tidy-table-row must use --coria-sb-scale");
  assert.equal(
    rowBody.includes("--coria-sb-header-eff-scale"),
    false,
    ".coria-sb-scaled .tidy-table-row must NOT depend on --coria-sb-header-eff-scale"
  );
});
