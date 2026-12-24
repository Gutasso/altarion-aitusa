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
  globalThis.game.settings.register("altarion-aitusa", "spellbookHeaderButtonsScale", { default: 0 });
  globalThis.game.settings.register("altarion-aitusa", "spellbookSlotsScale", { default: 0 });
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
    this.isConnected = true;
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

  toggleAttribute(name, force) {
    const has = this.hasAttribute(name);
    const shouldHave = force === undefined ? !has : Boolean(force);
    if (shouldHave) {
      if (!has) this.setAttribute(name, "");
      return true;
    }
    this.removeAttribute(name);
    return false;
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

function makeActor({ id = "actor-altarion", name = "Altarion Talendris", type = "character" } = {}) {
  const items = [];
  items.get = (itemId) => items.find(i => i.id === itemId) || null;
  return {
    id,
    name,
    type,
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

function buildSheetDom(doc, { withImportBtn = true, themeClass = "theme-dark" } = {}) {
  const sheetRoot = doc.createElement("div");
  sheetRoot.className = `tidy5e-sheet quadrone ${themeClass}`.trim();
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

function extractCssRules(cssSource) {
  const clean = cssSource.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [];
  let i = 0;
  while (i < clean.length) {
    const open = clean.indexOf("{", i);
    if (open === -1) break;
    const selector = clean.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < clean.length && depth > 0) {
      if (clean[j] === "{") depth++;
      else if (clean[j] === "}") depth--;
      j++;
    }
    const body = clean.slice(open + 1, j - 1);
    if (selector && !selector.startsWith("@")) {
      rules.push({ selector, body });
    }
    i = j;
  }
  return rules;
}

const {
  CoriaSheetEnhancer,
  SPELLBOOK_SCALE_MIN,
  SPELLBOOK_SCALE_MAX,
  SPELLBOOK_SCALE_STEP,
  SPELLBOOK_HEADER_BASE_MULTIPLIER,
  clampSpellbookScale,
  computeEffectiveHeaderScale,
  resolveInheritedScale
} = await import("../../scripts/sheet-spellbook-enhancer.js");

/* -------------------------------------------------------------------------- */
/*  1. Pure Scale Constants, Clamping & Inheritance Math (REQ-2)              */
/* -------------------------------------------------------------------------- */

test("Scale constants, clampSpellbookScale, computeEffectiveHeaderScale, and resolveInheritedScale enforce bounds and safe inheritance", () => {
  assert.equal(SPELLBOOK_SCALE_MIN, 0.7);
  assert.equal(SPELLBOOK_SCALE_MAX, 1.5);
  assert.equal(SPELLBOOK_SCALE_STEP, 0.1);
  assert.equal(SPELLBOOK_HEADER_BASE_MULTIPLIER, 1.2);

  // Required exact +20% base calculations
  assert.equal(computeEffectiveHeaderScale(1.0), 1.2);
  assert.equal(computeEffectiveHeaderScale(1.3), 1.56);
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
  assert.equal(clampSpellbookScale(true), 1.0);
  assert.equal(clampSpellbookScale(false), 1.0);
  assert.equal(computeEffectiveHeaderScale(NaN), 1.2);
  assert.equal(computeEffectiveHeaderScale(99), 1.8);
  assert.equal(computeEffectiveHeaderScale(-5), 0.84);

  // resolveInheritedScale: new user / fallback
  assert.equal(resolveInheritedScale(undefined, undefined), 1.0);
  assert.equal(resolveInheritedScale(0, 0), 1.0);
  assert.equal(resolveInheritedScale(null, null, 1.1), 1.1);

  // resolveInheritedScale: inherits legacy whenever explicit is unset/zero/invalid
  for (const unsetExplicit of [undefined, null, "", "   ", 0, -1, -5, NaN, Infinity, -Infinity, "abc", false, true]) {
    assert.equal(
      resolveInheritedScale(unsetExplicit, 1.3),
      1.3,
      `explicit=${String(unsetExplicit)} should inherit legacy 1.3`
    );
  }

  // resolveInheritedScale: explicit positive value ALWAYS wins over legacy (including 1.0!)
  assert.equal(resolveInheritedScale(1.0, 1.3), 1.0);
  assert.equal(resolveInheritedScale(0.9, 1.3), 0.9);
  assert.equal(resolveInheritedScale(0.2, 1.3), 0.7);
  assert.equal(resolveInheritedScale(3.5, 1.3), 1.5);

  // resolveInheritedScale: corrupt or out-of-range legacy never yields NaN or out-of-bounds
  for (const badLegacy of [undefined, null, "", "   ", "abc", NaN, 0, -5, Infinity, -Infinity, true, false]) {
    const res = resolveInheritedScale(0, badLegacy);
    assert.equal(Number.isFinite(res), true);
    assert.equal(res, 1.0, `bad legacy=${String(badLegacy)} must fall back to 1.0`);
  }
  assert.equal(resolveInheritedScale(0, 0.1), 0.7);
  assert.equal(resolveInheritedScale(0, 9.9), 1.5);
});

/* -------------------------------------------------------------------------- */
/*  2. Independent Per-User Persistence & Legacy Inheritance (REQ-2)          */
/* -------------------------------------------------------------------------- */

test("Independent per-user persistence for spells, header-buttons, and slots with backwards-compatible legacy inheritance", () => {
  const storage = createMemoryStorage();
  globalThis.window = { localStorage: storage };
  globalThis.localStorage = storage;
  const settingsStore = resetSettingsStore();

  // Case 1: Brand new user starts at 1.0 across all axes (effective 1.2)
  globalThis.game.user = { id: "userNew", name: "Kyrion", isGM: false };
  assert.equal(CoriaSheetEnhancer.getSpellbookScale(), 1.0);
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderButtonsScale(), 1.0);
  assert.equal(CoriaSheetEnhancer.getSpellbookSlotsScale(), 1.0);
  assert.equal(computeEffectiveHeaderScale(CoriaSheetEnhancer.getSpellbookHeaderButtonsScale()), 1.2);
  assert.equal(computeEffectiveHeaderScale(CoriaSheetEnhancer.getSpellbookSlotsScale()), 1.2);

  // Case 2: Existing user with legacy spellbookHeaderScale = 1.3 in localStorage (new keys unset)
  globalThis.game.user = { id: "userLegacyLS", name: "Altarion", isGM: false };
  assert.equal(CoriaSheetEnhancer.setSpellbookHeaderScale(1.3), 1.3);
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderScale(), 1.3);
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderButtonsScale(), 1.3);
  assert.equal(CoriaSheetEnhancer.getSpellbookSlotsScale(), 1.3);
  assert.equal(computeEffectiveHeaderScale(CoriaSheetEnhancer.getSpellbookHeaderButtonsScale()), 1.56);
  assert.equal(computeEffectiveHeaderScale(CoriaSheetEnhancer.getSpellbookSlotsScale()), 1.56);

  // Case 3: Existing user with legacy 1.3 changes ONLY header-buttons to 1.0 -> persists after reload, slots keeps 1.3!
  assert.equal(CoriaSheetEnhancer.setSpellbookHeaderButtonsScale(1.0), 1.0);
  assert.equal(storage.getItem("coria_spellbook_header_buttons_scale_v1:userLegacyLS"), "1");
  assert.equal(storage.getItem("coria_spellbook_header_buttons_scale_owner_v1"), "userLegacyLS");
  assert.equal(settingsStore.get("altarion-aitusa.spellbookHeaderButtonsScale"), 1.0);
  assert.equal(settingsStore.get("altarion-aitusa.spellbookSlotsScale"), 0);

  // Simulate reload (in-memory clear)
  CoriaSheetEnhancer._expandedScalePanels.clear();
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderButtonsScale(), 1.0);
  assert.equal(CoriaSheetEnhancer.getSpellbookSlotsScale(), 1.3);

  // Case 4: User isolation (userB in same browser must NOT inherit userLegacyLS's legacy or new scales!)
  globalThis.game.user = { id: "userB", name: "Parva", isGM: false };
  assert.equal(CoriaSheetEnhancer.getSpellbookScale(), 1.0);
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderScale(), 1.0);
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderButtonsScale(), 1.0);
  assert.equal(CoriaSheetEnhancer.getSpellbookSlotsScale(), 1.0);

  assert.equal(CoriaSheetEnhancer.setSpellbookScale(0.8), 0.8);
  assert.equal(CoriaSheetEnhancer.setSpellbookHeaderButtonsScale(1.1), 1.1);
  assert.equal(CoriaSheetEnhancer.setSpellbookSlotsScale(0.9), 0.9);
  assert.equal(storage.getItem("coria_spellbook_scale_v1:userB"), "0.8");
  assert.equal(storage.getItem("coria_spellbook_header_buttons_scale_v1:userB"), "1.1");
  assert.equal(storage.getItem("coria_spellbook_slots_scale_v1:userB"), "0.9");

  // Switching back to userLegacyLS restores userLegacyLS's exact state
  globalThis.game.user = { id: "userLegacyLS", name: "Altarion", isGM: false };
  assert.equal(CoriaSheetEnhancer.getSpellbookScale(), 1.0);
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderButtonsScale(), 1.0);
  assert.equal(CoriaSheetEnhancer.getSpellbookSlotsScale(), 1.3);

  // Case 5: Legacy inheritance via game.settings ONLY (cleared localStorage / fresh browser)
  storage.clear();
  settingsStore.set("altarion-aitusa.spellbookScale", 1.2);
  settingsStore.set("altarion-aitusa.spellbookHeaderScale", 1.3);
  settingsStore.set("altarion-aitusa.spellbookHeaderButtonsScale", 0);
  settingsStore.set("altarion-aitusa.spellbookSlotsScale", 0);
  globalThis.game.user = { id: "userLegacySettings", name: "Flinn", isGM: false };
  assert.equal(CoriaSheetEnhancer.getSpellbookScale(), 1.2);
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderButtonsScale(), 1.3);
  assert.equal(CoriaSheetEnhancer.getSpellbookSlotsScale(), 1.3);

  // Altering ONLY header-buttons to 1.0 via settings-only reload keeps header-buttons=1.0 and slots=1.3
  CoriaSheetEnhancer.setSpellbookHeaderButtonsScale(1.0);
  storage.clear();
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderButtonsScale(), 1.0);
  assert.equal(CoriaSheetEnhancer.getSpellbookSlotsScale(), 1.3);

  // Case 6: Corrupted / out-of-range legacy values never produce NaN or escape [0.7, 1.5]
  for (const corrupt of [undefined, null, "", "abc", NaN, -5, Infinity]) {
    storage.clear();
    settingsStore.set("altarion-aitusa.spellbookHeaderButtonsScale", 0);
    settingsStore.set("altarion-aitusa.spellbookSlotsScale", 0);
    settingsStore.set("altarion-aitusa.spellbookHeaderScale", corrupt);
    storage.setItem("coria_spellbook_header_scale_v1:userCorrupt", String(corrupt));
    globalThis.game.user = { id: "userCorrupt", name: "Test", isGM: false };

    const b = CoriaSheetEnhancer.getSpellbookHeaderButtonsScale();
    const s = CoriaSheetEnhancer.getSpellbookSlotsScale();
    assert.equal(Number.isFinite(b), true);
    assert.equal(Number.isFinite(s), true);
    assert.equal(b, 1.0, `corrupt legacy=${String(corrupt)} buttons must default safely to 1.0`);
    assert.equal(s, 1.0, `corrupt legacy=${String(corrupt)} slots must default safely to 1.0`);
  }

  // Out-of-range legacy clamping (0.1 -> 0.7, 9.9 -> 1.5)
  storage.clear();
  settingsStore.set("altarion-aitusa.spellbookHeaderButtonsScale", 0);
  settingsStore.set("altarion-aitusa.spellbookSlotsScale", 0);
  settingsStore.set("altarion-aitusa.spellbookHeaderScale", 0.1);
  globalThis.game.user = { id: "userClampLo", name: "Test", isGM: false };
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderButtonsScale(), 0.7);
  assert.equal(CoriaSheetEnhancer.getSpellbookSlotsScale(), 0.7);

  storage.clear();
  settingsStore.set("altarion-aitusa.spellbookHeaderScale", 9.9);
  globalThis.game.user = { id: "userClampHi", name: "Test", isGM: false };
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderButtonsScale(), 1.5);
  assert.equal(CoriaSheetEnhancer.getSpellbookSlotsScale(), 1.5);
});

/* -------------------------------------------------------------------------- */
/*  3. Strict Backup Sheet Exclusion & Minimal Headers Tagging (REQ-3)        */
/* -------------------------------------------------------------------------- */

test("decorateSheet, decorateSpellbookTab, hooks, and onPrepareTidySheetContext apply .coria-minimal-headers to live actors and strictly ignore Backup sheets", () => {
  const doc = createMiniDocument();
  globalThis.document = doc;
  const storage = createMemoryStorage();
  globalThis.window = { localStorage: storage };
  globalThis.localStorage = storage;
  resetSettingsStore();

  // Live actor receives .coria-minimal-headers cleanly (idempotent)
  const liveActor = makeActor({ id: "id-live-altarion", name: "Altarion Talendris" });
  const { sheetRoot: liveRoot } = buildSheetDom(doc, { withImportBtn: false });
  CoriaSheetEnhancer.decorateSheet(liveActor, liveRoot);
  assert.equal(liveRoot.classList.contains("coria-minimal-headers"), true, "Live sheet must receive .coria-minimal-headers");
  CoriaSheetEnhancer.decorateSheet(liveActor, liveRoot);
  assert.equal(liveRoot.classList.contains("coria-minimal-headers"), true);

  // Backup sheets: zero DOM mutations and zero .coria-minimal-headers
  for (const backupName of ["Altarion_Backup", "Aitusa_Bakcup"]) {
    const backupActor = makeActor({ id: `id-${backupName}`, name: backupName });
    const { sheetRoot, spellbookTab } = buildSheetDom(doc, { withImportBtn: false });

    CoriaSheetEnhancer.decorateSheet(backupActor, sheetRoot);
    CoriaSheetEnhancer.decorateSpellbookTab(backupActor, sheetRoot);

    assert.equal(
      sheetRoot.classList.contains("coria-minimal-headers"),
      false,
      `${backupName}: must NOT receive .coria-minimal-headers`
    );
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

  // Verify init() hooks synchronously tag non-backup actors (including NPCs) and skip backups
  const capturedHooks = new Map();
  const prevHooks = globalThis.Hooks;
  const prevRaf = globalThis.requestAnimationFrame;
  globalThis.Hooks = {
    on(name, fn) {
      if (!capturedHooks.has(name)) capturedHooks.set(name, []);
      capturedHooks.get(name).push(fn);
    }
  };
  globalThis.requestAnimationFrame = () => 1;
  CoriaSheetEnhancer._initialized = false;
  try {
    CoriaSheetEnhancer.init();
    for (const hookName of [
      "renderTidy5eCharacterSheet",
      "renderTidy5eCharacterSheetQuadrone",
      "renderTidy5eNpcSheet",
      "renderActorSheetV2",
      "tidy5e-sheet.selectTab"
    ]) {
      const fns = capturedHooks.get(hookName) || [];
      assert.ok(fns.length >= 1, `Expected hook ${hookName} to be registered`);

      const { sheetRoot: npcRoot } = buildSheetDom(doc, { withImportBtn: false });
      const npcActor = makeActor({ id: "npc-1", name: "Ancient Silver Dragon", type: "npc" });
      fns[0]({ actor: npcActor, element: npcRoot }, npcRoot);
      assert.equal(npcRoot.classList.contains("coria-minimal-headers"), true, `${hookName} must synchronously tag live sheets`);

      const { sheetRoot: bakRoot } = buildSheetDom(doc, { withImportBtn: false });
      const bakActor = makeActor({ id: "bak-1", name: "Aitusa_Bakcup", type: "character" });
      fns[0]({ actor: bakActor, element: bakRoot }, bakRoot);
      assert.equal(bakRoot.classList.contains("coria-minimal-headers"), false, `${hookName} must NEVER tag backup sheets`);
    }
  } finally {
    globalThis.Hooks = prevHooks;
    globalThis.requestAnimationFrame = prevRaf;
  }
});

/* -------------------------------------------------------------------------- */
/*  4. 3-Axis Scale Panel & Independent Spells / Buttons / Slots (REQ-2)      */
/* -------------------------------------------------------------------------- */

test("Expandable Escala panel separates Spells, Header Buttons, and Spell Slots / Pact Magic independently with safe Reset All", () => {
  const doc = createMiniDocument();
  globalThis.document = doc;
  const storage = createMemoryStorage();
  globalThis.window = { localStorage: storage };
  globalThis.localStorage = storage;
  const settingsStore = resetSettingsStore();
  globalThis.game.user = { id: "user-dom-3axis", name: "Altarion", isGM: false };
  CoriaSheetEnhancer._expandedScalePanels.clear();
  CoriaSheetEnhancer._globalScaleEscapeBound = false;

  // Pre-seed legacy spellbookHeaderScale = 1.3 to verify inheritance in initial DOM AND Reset All override!
  CoriaSheetEnhancer.setSpellbookHeaderScale(1.3);

  const actor = makeActor({ id: "actor-live-1", name: "Altarion Talendris" });
  const { sheetRoot, spellbookTab } = buildSheetDom(doc);
  const { spellbookTab: secondTab } = buildSheetDom(doc);

  CoriaSheetEnhancer.decorateSpellbookTab(actor, sheetRoot);
  CoriaSheetEnhancer.decorateSpellbookTab(makeActor({ id: "actor-live-2", name: "Aitusa" }), secondTab.parentElement);

  // Initial CSS variables reflect 100% spells (1) and inherited 130% buttons & slots (+20% base => 1.56)
  assert.equal(spellbookTab.style.getPropertyValue("--coria-sb-scale"), "1");
  assert.equal(spellbookTab.style.getPropertyValue("--coria-sb-header-buttons-scale"), "1.3");
  assert.equal(spellbookTab.style.getPropertyValue("--coria-sb-header-buttons-eff-scale"), "1.56");
  assert.equal(spellbookTab.style.getPropertyValue("--coria-sb-slots-scale"), "1.3");
  assert.equal(spellbookTab.style.getPropertyValue("--coria-sb-slots-eff-scale"), "1.56");

  const toolbar = spellbookTab.querySelector(".flinn-spellbook-toolbar");
  const ctrl = toolbar.querySelector(".coria-sb-scale-controls");
  const toggleBtn = ctrl.querySelector(".coria-sb-scale-toggle-btn");
  const badge = toggleBtn.querySelector(".coria-sb-scale-badge");
  const panel = spellbookTab.querySelector(".coria-sb-scale-panel");

  assert.ok(ctrl, "Toolbar must contain .coria-sb-scale-controls");
  assert.ok(toggleBtn, "Toolbar must contain .coria-sb-scale-toggle-btn");
  assert.ok(toggleBtn.querySelector(".fa-sliders-h"), "Toggle button must include fa-sliders-h icon");
  assert.ok(toggleBtn.querySelector(".coria-sb-scale-caret"), "Toggle button must include rotating caret");
  assert.equal(badge.textContent, "B 130% · S 130%", "Compact badge must summarize modified buttons & slots scales");
  assert.equal(badge.hidden, false);
  assert.ok(panel, "Spellbook tab must contain inline .coria-sb-scale-panel");
  assert.equal(toolbar.nextElementSibling, panel, "Collapsible panel must sit right below .flinn-spellbook-toolbar");
  assert.equal(toggleBtn.getAttribute("aria-expanded"), "false");
  assert.equal(panel.hidden, true);

  // Verify all 3 rows exist with expected targets & slider constraints
  const rows = panel.querySelectorAll(".coria-sb-scale-row");
  assert.equal(rows.length, 3, "Panel must contain exactly 3 independent scale rows");
  assert.deepEqual(
    rows.map(r => r.getAttribute("data-scale-target")),
    ["spells", "header-buttons", "slots"]
  );
  for (const target of ["spells", "header-buttons", "slots"]) {
    const slider = panel.querySelector(`.coria-sb-scale-slider[data-scale-target="${target}"]`);
    assert.ok(slider, `Missing slider for ${target}`);
    assert.equal(slider.getAttribute("min"), "70");
    assert.equal(slider.getAttribute("max"), "150");
    assert.equal(slider.getAttribute("step"), "10");
  }

  // MutationObserver safety: panel must NOT contain any RELEVANT_SEL classes/attributes (including .inventory & .effects)
  const relevantSel = "[data-item-id], .spellbook, .features, .inventory, .effects, .tidy-tab, .tab, .spellcasting-class-card";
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
  const rerenderedBadge = rerenderedToggle.querySelector(".coria-sb-scale-badge");
  assert.equal(rerenderedPanel.hidden, false, "Expanded state must survive sheet re-renders");
  assert.equal(rerenderedToggle.getAttribute("aria-expanded"), "true");

  // --- Independent Test A: Reset All (100%) explicitly persists 1.0 to all 3 axes (never reverting to legacy 1.3!) ---
  const resetAllBtn = rerenderedPanel.querySelector(".coria-sb-scale-reset-all-btn");
  assert.equal(resetAllBtn.disabled, false);
  resetAllBtn.click();

  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-scale"), "1");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-buttons-scale"), "1");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-buttons-eff-scale"), "1.2");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-slots-scale"), "1");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-slots-eff-scale"), "1.2");
  assert.equal(resetAllBtn.disabled, true, "Reset All must disable when all 3 scales are 100%");
  assert.equal(rerenderedBadge.textContent, "");
  assert.equal(rerenderedBadge.hidden, true);
  assert.equal(settingsStore.get("altarion-aitusa.spellbookScale"), 1);
  assert.equal(settingsStore.get("altarion-aitusa.spellbookHeaderButtonsScale"), 1);
  assert.equal(settingsStore.get("altarion-aitusa.spellbookSlotsScale"), 1);

  // Simulate reload: legacy 1.3 still exists in storage, yet all 3 MUST stay at 1.0!
  assert.equal(CoriaSheetEnhancer.getSpellbookScale(), 1.0);
  assert.equal(CoriaSheetEnhancer.getSpellbookHeaderButtonsScale(), 1.0);
  assert.equal(CoriaSheetEnhancer.getSpellbookSlotsScale(), 1.0);

  // --- Independent Test B: Escala das Magias alters ONLY --coria-sb-scale ---
  rerenderedTab._styleLog.length = 0;
  secondTab._styleLog.length = 0;
  rerenderedPanel.querySelector('.coria-sb-scale-btn[data-scale-target="spells"][data-delta="1"]').click();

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
    "Propagating Escala das Magias must alter ONLY --coria-sb-scale"
  );
  assert.equal(rerenderedBadge.textContent, "M 110%");

  // Slider input on Escala das Magias -> 120%
  rerenderedTab._styleLog.length = 0;
  const spellsSlider = rerenderedPanel.querySelector('.coria-sb-scale-slider[data-scale-target="spells"]');
  spellsSlider.value = "120";
  spellsSlider.dispatchEvent({ type: "input" });
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-scale"), "1.2");
  assert.deepEqual(rerenderedTab._styleLog.map(e => e.prop), ["--coria-sb-scale"]);
  assert.equal(rerenderedBadge.textContent, "M 120%");

  // --- Independent Test C: Botões do Cabeçalho alters ONLY --coria-sb-header-buttons-* ---
  rerenderedTab._styleLog.length = 0;
  secondTab._styleLog.length = 0;
  rerenderedPanel.querySelector('.coria-sb-scale-btn[data-scale-target="header-buttons"][data-delta="1"]').click();

  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-buttons-scale"), "1.1");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-buttons-eff-scale"), "1.32");
  assert.equal(secondTab.style.getPropertyValue("--coria-sb-header-buttons-scale"), "1.1");
  assert.equal(secondTab.style.getPropertyValue("--coria-sb-header-buttons-eff-scale"), "1.32");
  assert.deepEqual(
    rerenderedTab._styleLog.map(e => e.prop),
    ["--coria-sb-header-buttons-scale", "--coria-sb-header-buttons-eff-scale"],
    "Changing Botões do Cabeçalho must alter ONLY --coria-sb-header-buttons-scale and --coria-sb-header-buttons-eff-scale"
  );
  assert.deepEqual(
    secondTab._styleLog.map(e => e.prop),
    ["--coria-sb-header-buttons-scale", "--coria-sb-header-buttons-eff-scale"]
  );
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-scale"), "1.2", "Spells must remain untouched");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-slots-scale"), "1", "Slots must remain untouched");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-slots-eff-scale"), "1.2", "Slots eff must remain untouched");
  assert.equal(rerenderedBadge.textContent, "M 120% · B 110%");

  // --- Independent Test D: Spell Slots / Pact Magic alters ONLY --coria-sb-slots-* ---
  rerenderedTab._styleLog.length = 0;
  secondTab._styleLog.length = 0;
  rerenderedPanel.querySelector('.coria-sb-scale-btn[data-scale-target="slots"][data-delta="-1"]').click();

  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-slots-scale"), "0.9");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-slots-eff-scale"), "1.08");
  assert.equal(secondTab.style.getPropertyValue("--coria-sb-slots-scale"), "0.9");
  assert.equal(secondTab.style.getPropertyValue("--coria-sb-slots-eff-scale"), "1.08");
  assert.deepEqual(
    rerenderedTab._styleLog.map(e => e.prop),
    ["--coria-sb-slots-scale", "--coria-sb-slots-eff-scale"],
    "Changing Spell Slots / Pact Magic must alter ONLY --coria-sb-slots-scale and --coria-sb-slots-eff-scale"
  );
  assert.deepEqual(
    secondTab._styleLog.map(e => e.prop),
    ["--coria-sb-slots-scale", "--coria-sb-slots-eff-scale"]
  );
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-scale"), "1.2", "Spells must remain untouched");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-buttons-scale"), "1.1", "Buttons must remain untouched");
  assert.equal(rerenderedBadge.textContent, "M 120% · B 110% · S 90%");

  // Slider input on Spell Slots to 150% -> eff = 1.8
  rerenderedTab._styleLog.length = 0;
  const slotsSlider = rerenderedPanel.querySelector('.coria-sb-scale-slider[data-scale-target="slots"]');
  slotsSlider.value = "150";
  slotsSlider.dispatchEvent({ type: "input" });
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-slots-scale"), "1.5");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-slots-eff-scale"), "1.8");
  assert.deepEqual(rerenderedTab._styleLog.map(e => e.prop), [
    "--coria-sb-slots-scale",
    "--coria-sb-slots-eff-scale"
  ]);

  // Resetting individual spells % pill keeps B 110% and S 150% intact
  rerenderedPanel.querySelector('.coria-sb-scale-val[data-scale-target="spells"]').click();
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-scale"), "1");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-buttons-scale"), "1.1");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-slots-scale"), "1.5");
  assert.equal(rerenderedBadge.textContent, "B 110% · S 150%");

  // Resetting individual header-buttons % pill leaves ONLY S 150%
  rerenderedPanel.querySelector('.coria-sb-scale-val[data-scale-target="header-buttons"]').click();
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-buttons-scale"), "1");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-header-buttons-eff-scale"), "1.2");
  assert.equal(rerenderedTab.style.getPropertyValue("--coria-sb-slots-scale"), "1.5");
  assert.equal(rerenderedBadge.textContent, "S 150%");

  // Close via X button & Escape key
  rerenderedPanel.querySelector(".coria-sb-scale-close-btn").click();
  assert.equal(rerenderedPanel.hidden, true);
  assert.equal(rerenderedToggle.getAttribute("aria-expanded"), "false");

  rerenderedToggle.click();
  assert.equal(rerenderedPanel.hidden, false);
  rerenderedPanel.dispatchEvent({ type: "keydown", key: "Escape" });
  assert.equal(rerenderedPanel.hidden, true);
  assert.equal(rerenderedToggle.getAttribute("aria-expanded"), "false");
});

/* -------------------------------------------------------------------------- */
/*  5. CSS Bundle Decoupling & Settings Registration (REQ-2)                  */
/* -------------------------------------------------------------------------- */

test("css/altarion-aitusa.css strictly decouples toolbar buttons (--coria-sb-header-buttons-eff-scale), slots (--coria-sb-slots-eff-scale), and rows (--coria-sb-scale)", () => {
  const css = fs.readFileSync(path.join(REPO_ROOT, "css", "altarion-aitusa.css"), "utf8");
  const mainJs = fs.readFileSync(path.join(REPO_ROOT, "scripts", "main.js"), "utf8");
  const otherBaseJs = fs.readFileSync(path.join(REPO_ROOT, "other_players", "OtherPlayersBase.js"), "utf8");

  // Verify settings registration in main.js (legacy + new with default: 0)
  assert.match(mainJs, /game\.settings\.register\("altarion-aitusa",\s*"spellbookScale"/);
  assert.match(mainJs, /game\.settings\.register\("altarion-aitusa",\s*"spellbookHeaderScale"/);
  assert.match(
    mainJs,
    /game\.settings\.register\("altarion-aitusa",\s*"spellbookHeaderButtonsScale",\s*\{[\s\S]*?default:\s*0[\s\S]*?\}\)/
  );
  assert.match(
    mainJs,
    /game\.settings\.register\("altarion-aitusa",\s*"spellbookSlotsScale",\s*\{[\s\S]*?default:\s*0[\s\S]*?\}\)/
  );

  // Verify MutationObserver guards cover .inventory, .effects and ignore .coria-sb-scale-panel
  assert.match(mainJs, /RELEVANT_SEL\s*=\s*"[^"]*\.inventory[^"]*\.effects/);
  assert.match(mainJs, /coria-sb-scale-panel/);
  assert.match(otherBaseJs, /RELEVANT_SEL\s*=\s*\n?\s*'[^']*\.inventory[^']*\.effects/);
  assert.match(otherBaseJs, /coria-sb-scale-panel/);

  // Zero forbidden body:has( selectors (strip CSS comments just like validate-css.mjs)
  const cssWithoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.equal(
    /\bbody\s*:has\s*\(/i.test(cssWithoutComments),
    false,
    "CSS bundle must never contain body:has( selectors"
  );

  // Zero leftover coupled --coria-sb-header-eff-scale variable in CSS bundle
  assert.equal(
    cssWithoutComments.includes("--coria-sb-header-eff-scale"),
    false,
    "CSS bundle must not retain coupled --coria-sb-header-eff-scale"
  );

  const getRuleBody = (selectorSnippet) => {
    const idx = cssWithoutComments.indexOf(selectorSnippet);
    assert.ok(idx !== -1, `Expected selector snippet in CSS bundle: ${selectorSnippet}`);
    const open = cssWithoutComments.indexOf("{", idx);
    const close = cssWithoutComments.indexOf("}", open);
    return cssWithoutComments.slice(open + 1, close);
  };

  // Toolbar buttons MUST use ONLY --coria-sb-header-buttons-eff-scale
  for (const btnSel of [
    ".flinn-spellbook-toolbar {",
    ".flinn-toggle-hide-unprepared-btn,\n.flinn-open-hidden-spells-btn,\n.coria-import-spells-btn {",
    ".coria-parva-sp-btn {",
    ".coria-parva-sp-btn .coria-sp-count-chip {",
    ".coria-sb-scale-toggle-btn {",
    ".coria-sb-scale-badge {"
  ]) {
    const body = getRuleBody(btnSel);
    assert.ok(
      body.includes("--coria-sb-header-buttons-eff-scale"),
      `${btnSel} must scale using --coria-sb-header-buttons-eff-scale`
    );
    assert.equal(
      body.includes("--coria-sb-slots-eff-scale"),
      false,
      `${btnSel} must NOT depend on --coria-sb-slots-eff-scale`
    );
  }

  // Spell Slots / Pact Magic bar MUST use ONLY --coria-sb-slots-eff-scale
  for (const slotSel of [
    ".coria-spellbook-slots-bar {",
    ".coria-slots-group {",
    ".coria-slots-group-label {",
    ".coria-slots-divider {",
    ".coria-slot-pill {",
    ".coria-slot-pill .coria-slot-lvl {",
    ".coria-slot-pill .coria-slot-val {",
    ".coria-slot-step {"
  ]) {
    const body = getRuleBody(slotSel);
    assert.ok(
      body.includes("--coria-sb-slots-eff-scale"),
      `${slotSel} must scale using --coria-sb-slots-eff-scale`
    );
    assert.equal(
      body.includes("--coria-sb-header-buttons-eff-scale"),
      false,
      `${slotSel} must NOT depend on --coria-sb-header-buttons-eff-scale`
    );
  }

  // Spell rows must stay strictly on --coria-sb-scale
  const rowBody = getRuleBody(".coria-sb-scaled .tidy-table-row {");
  assert.ok(rowBody.includes("--coria-sb-scale"), ".coria-sb-scaled .tidy-table-row must use --coria-sb-scale");
  assert.equal(rowBody.includes("--coria-sb-header-buttons-eff-scale"), false);
  assert.equal(rowBody.includes("--coria-sb-slots-eff-scale"), false);

  // Panel responsive grid fits 3 rows cleanly
  const panelBody = getRuleBody(".coria-sb-scale-panel-body {");
  assert.ok(
    panelBody.includes("repeat(auto-fit, minmax(210px, 1fr))"),
    ".coria-sb-scale-panel-body must use repeat(auto-fit, minmax(210px, 1fr))"
  );
});

/* -------------------------------------------------------------------------- */
/*  6. Minimalist Section Headers Across Spellbook/Inventory/Features/Effects */
/* -------------------------------------------------------------------------- */

test("css/altarion-aitusa.css applies identical minimalist headers to Spellbook, Inventory, Features, and Effects while preserving column alignment and excluding Backup sheets", () => {
  const css = fs.readFileSync(path.join(REPO_ROOT, "css", "altarion-aitusa.css"), "utf8");
  const rules = extractCssRules(css);

  const headerRules = rules.filter(r => r.selector.includes(".tidy-table-header-row"));
  assert.ok(headerRules.length >= 10, "Expected complete set of minimalist header rules");

  // Every single .tidy-table-header-row rule MUST be scoped to .coria-minimal-headers (protects Backup sheets!)
  for (const r of headerRules) {
    assert.ok(
      r.selector.includes(".tidy5e-sheet.quadrone.coria-minimal-headers"),
      `Minimal header rule must be scoped to .coria-minimal-headers: ${r.selector}`
    );
  }

  // Find the primary transparent header bar rule & its ::after gradient divider
  const baseRule = headerRules.find(
    r =>
      !r.selector.includes("::after") &&
      !r.selector.includes(":not(.theme-dark)") &&
      !r.selector.includes("coria-minimal-headers.theme-dark") &&
      !r.selector.includes(".spell-slot-tracker")
  );
  assert.ok(baseRule, "Must define base transparent .tidy-table-header-row rule");

  for (const tab of ["spellbook", "inventory", "features", "effects"]) {
    assert.ok(
      baseRule.selector.includes(`[data-tab-contents-for="${tab}"]`),
      `Base header rule must target [data-tab-contents-for="${tab}"]`
    );
    assert.ok(
      baseRule.selector.includes(`.tidy-tab.${tab}`),
      `Base header rule must target .tidy-tab.${tab}`
    );
  }
  assert.ok(baseRule.selector.includes(".tidy-table-header-row.diminished"), "Base rule must cover .diminished sections");
  assert.ok(baseRule.selector.includes(".tidy-table-header-row.theme-dark"), "Base rule must cover .theme-dark header rows");
  assert.ok(
    baseRule.selector.includes(".inline-content-view .tidy-table-header-row"),
    "Base rule must cover .inline-content-view nested Inventory containers"
  );
  assert.match(baseRule.body, /background\s*:\s*transparent\s*!important/);
  assert.match(baseRule.body, /background-image\s*:\s*none\s*!important/);
  assert.match(baseRule.body, /--t5e-table-header-background-left\s*:\s*transparent/);
  assert.match(baseRule.body, /--t5e-table-header-background-right\s*:\s*transparent/);

  // Gradient ::after minimalist divider identical to Spellbook across all 4 tabs
  const afterRule = headerRules.find(
    r => r.selector.includes("::after") && !r.selector.includes(":hover") && !r.selector.includes("diminished::after")
  );
  assert.ok(afterRule, "Must define ::after minimalist gradient line rule");
  for (const tab of ["spellbook", "inventory", "features", "effects"]) {
    assert.ok(afterRule.selector.includes(`[data-tab-contents-for="${tab}"]`));
    assert.ok(afterRule.selector.includes(`.tidy-tab.${tab}`));
  }
  assert.match(afterRule.body, /height\s*:\s*1\.5px/);
  assert.match(afterRule.body, /linear-gradient\(/);

  // Diminished ::after opacity softening
  const diminishedAfter = headerRules.find(r => r.selector.includes("diminished::after"));
  assert.ok(diminishedAfter, "Must define softened .diminished::after rule");
  assert.match(diminishedAfter.body, /opacity\s*:\s*0\.72/);

  // Light theme contrast overrides (including .tidy-table-header-row.theme-dark trap!)
  const lightRowRule = headerRules.find(
    r =>
      r.selector.includes(":not(.theme-dark)") &&
      r.selector.includes(".tidy-table-header-row.theme-dark") &&
      !r.selector.includes("h3") &&
      !r.selector.includes(".tidy-table-header-cell") &&
      !r.selector.includes(".table-header-count")
  );
  assert.ok(lightRowRule, "Must override CSS variables on Light theme even when header row itself has .theme-dark");
  assert.match(lightRowRule.body, /--t5e-color-text-default\s*:\s*#2a2038/);
  assert.match(lightRowRule.body, /--t5e-color-text-lightest\s*:\s*#564a68/);
  assert.match(lightRowRule.body, /--t5e-color-icon-default\s*:\s*#564a68/);
  assert.match(lightRowRule.body, /--t5e-theme-color-foreground\s*:\s*#2a2038/);

  const lightH3Rule = headerRules.find(
    r => r.selector.includes(":not(.theme-dark)") && r.selector.includes("h3") && !r.selector.includes(".diminished")
  );
  assert.ok(lightH3Rule);
  assert.match(lightH3Rule.body, /color\s*:\s*#2a2038\s*!important/);

  const lightCellRule = headerRules.find(
    r =>
      r.selector.includes(":not(.theme-dark)") &&
      r.selector.includes(".tidy-table-header-cell") &&
      !r.selector.includes("h3") &&
      !r.selector.includes(".diminished") &&
      !r.selector.includes(".table-header-count")
  );
  assert.ok(lightCellRule);
  assert.match(lightCellRule.body, /color\s*:\s*#564a68\s*!important/);

  // Dark theme contrast overrides
  const darkH3Rule = headerRules.find(
    r =>
      r.selector.includes("coria-minimal-headers.theme-dark") &&
      r.selector.includes("h3") &&
      !r.selector.includes(".diminished")
  );
  assert.ok(darkH3Rule);
  assert.match(darkH3Rule.body, /color\s*:\s*#f3e8ff\s*!important/);

  const darkCellRule = headerRules.find(
    r =>
      r.selector.includes("coria-minimal-headers.theme-dark") &&
      r.selector.includes(".tidy-table-header-cell") &&
      !r.selector.includes("h3") &&
      !r.selector.includes(".diminished") &&
      !r.selector.includes(".table-header-count")
  );
  assert.ok(darkCellRule);
  assert.match(darkCellRule.body, /color\s*:\s*#bdb1cf\s*!important/);

  // Strict preservation of horizontal column alignment (Uses, Time, Quantity, Weight, Recovery, Source, Duration)
  // and responsive `.hidden` cells
  const forbiddenLayoutProps = [
    /\bdisplay\s*:/i,
    /\bflex-direction\s*:/i,
    /\bpadding-left\s*:/i,
    /\bpadding-right\s*:/i,
    /(^|[;\s])padding\s*:/i,
    /\bflex-basis\s*:/i,
    /\bmax-width\s*:/i,
    /--tidy-table-column-width\s*:/i
  ];
  for (const r of headerRules) {
    if (r.selector.includes(".spell-slot-tracker")) continue; // spell-slot-tracker hide rule intentionally uses display:none
    for (const propRe of forbiddenLayoutProps) {
      assert.equal(
        propRe.test(r.body),
        false,
        `Minimal header rule must NOT alter layout/alignment property (${propRe}) in selector: ${r.selector}`
      );
    }
  }

  // .spell-slot-tracker / .spell-slot-markers hide rule MUST stay strictly scoped to Spellbook ONLY
  const trackerHideRule = headerRules.find(r => r.selector.includes(".spell-slot-tracker"));
  assert.ok(trackerHideRule, "Must retain Spellbook-only .spell-slot-tracker hide rule");
  assert.ok(trackerHideRule.selector.includes("spellbook"));
  assert.equal(trackerHideRule.selector.includes("inventory"), false);
  assert.equal(trackerHideRule.selector.includes("features"), false);
  assert.equal(trackerHideRule.selector.includes("effects"), false);
});
