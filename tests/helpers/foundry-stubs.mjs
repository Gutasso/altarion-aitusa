/**
 * Minimal deterministic Foundry VTT v13 + dnd5e 5.3.x global stubs for headless `node:test` suites.
 */

export function installFoundryStubs(overrides = {}) {
  if (typeof Math.clamp !== "function") {
    Math.clamp = (val, min, max) => Math.min(Math.max(val, min), max);
  }
  if (typeof globalThis.HTMLElement === "undefined") {
    globalThis.HTMLElement = class StubHTMLElement {};
  }

  const hookRegistry = new Map();
  globalThis.Hooks = {
    _registry: hookRegistry,
    on(name, fn) {
      if (!hookRegistry.has(name)) hookRegistry.set(name, []);
      hookRegistry.get(name).push(fn);
      return hookRegistry.get(name).length;
    },
    once(name, fn) {
      return this.on(name, fn);
    },
    off(name, fn) {
      const list = hookRegistry.get(name);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    callAll(name, ...args) {
      for (const fn of hookRegistry.get(name) || []) {
        fn(...args);
      }
    }
  };

  globalThis.CONST = {
    DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 }
  };

  globalThis.CONFIG = {
    DND5E: { maxLevel: 20, spellcasting: {} },
    Actor: { dataModels: {} },
    Item: { dataModels: {} }
  };

  globalThis.dnd5e = {
    documents: {
      Proficiency: {
        calculateMod: (level) => Math.floor((Number(level || 1) + 7) / 4)
      }
    }
  };

  globalThis.foundry = {
    utils: {
      deepClone: (v) => structuredClone(v),
      mergeObject: (a, b) => Object.assign({}, a, b),
      randomID: (len = 16) => Math.random().toString(36).slice(2).padEnd(len, "0").slice(0, len)
    },
    applications: {
      api: {
        DialogV2: class StubDialogV2 {}
      }
    }
  };

  const defaultSettings = new Map();
  globalThis.game = {
    user: { id: "user-gm", name: "Gamemaster", isGM: true },
    users: { activeGM: { id: "user-gm", isGM: true } },
    actors: [],
    modules: new Map(),
    settings: {
      settings: defaultSettings,
      register(mod, key, cfg) {
        defaultSettings.set(`${mod}.${key}`, cfg?.default);
      },
      get(mod, key) {
        return defaultSettings.get(`${mod}.${key}`);
      }
    },
    ...overrides.game
  };

  return { hookRegistry };
}
