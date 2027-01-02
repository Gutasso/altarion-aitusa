/**
 * CoriaPublicAPI — Official Cross-Module Bridge & Automatic In-Foundry Content Provisioner
 *
 * Exposed on BOTH `game.modules.get("altarion-aitusa").api` AND `globalThis.CoriaAPI`,
 * and announced via `Hooks.callAll("coria.apiReady", CoriaAPI)`.
 *
 * Allows ALL first-party campaign modules (`altarion-aitusa`, `coria-hub`,
 * `professions-reworked-5e`, and any newly created `Gutasso/*` homebrew modules)
 * to:
 *  1. Automatically provision Items, Spells, Features, Classes/Subclasses, NPCs/Bosses,
 *     Journals, RollTables, and Macros directly inside Foundry VTT using official v13
 *     Document APIs (ZERO manual JSON download/import, ZERO direct LevelDB edits!).
 *  2. Register custom item/spell/feature gameplay automation hooks safely.
 *  3. Reuse core `altarion-aitusa` engines (Workshop VFX, Aura Engine, DialogV2,
 *     Roll Ledger, Secondary Class Manager, Sync Guards, and Status helpers).
 *
 * Strict Global Invariants:
 *  - Automatic world content sync runs STRICTLY on the single active GM client
 *    (`game.user.isGM && (!game.users.activeGM || game.users.activeGM.id === game.user.id)`).
 *  - NEVER modifies any Backup actor (`*_Backup`, `*_Bakcup`).
 *  - Respects `flags["altarion-aitusa"].gmLocked === true` so GM customizations are never overwritten.
 */

import { isIgnoredBackupActor, shouldThisClientRunAutoSync } from "./sync-guard.js";
import { createV2Dialog, makeFloatingButtonDraggable } from "./dialog-v2.js";
import { resolveCharacterKey } from "./vfx/vfx-shaders-and-geometry.js";

export const CORIA_API_VERSION = "1.0.0";
export const CORIA_MODULE_ID = "altarion-aitusa";
export const CORIA_FLAG_SCOPE = "altarion-aitusa";

const SUPPORTED_COLLECTIONS = [
  { key: "items", docType: "Item", collectionName: "items", globalClassName: "Item" },
  { key: "actors", docType: "Actor", collectionName: "actors", globalClassName: "Actor" },
  { key: "journals", docType: "JournalEntry", collectionName: "journal", globalClassName: "JournalEntry" },
  { key: "tables", docType: "RollTable", collectionName: "tables", globalClassName: "RollTable" },
  { key: "macros", docType: "Macro", collectionName: "macros", globalClassName: "Macro" }
];

function clonePlain(obj) {
  if (obj === null || obj === undefined) return obj;
  if (typeof globalThis.foundry?.utils?.deepClone === "function") {
    return globalThis.foundry.utils.deepClone(obj);
  }
  if (typeof structuredClone === "function") {
    return structuredClone(obj);
  }
  return JSON.parse(JSON.stringify(obj));
}

function normalizeText(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeContentId(moduleId, rawId, fallbackName, index) {
  const cleanId = String(rawId || "").trim();
  if (cleanId) {
    return cleanId.includes(":") ? cleanId : `${moduleId}:${cleanId}`;
  }
  const slug = String(fallbackName || `entry-${index + 1}`)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || `entry-${index + 1}`;
  return `${moduleId}:${slug}`;
}

function getCollectionArray(collection) {
  if (!collection) return [];
  if (Array.isArray(collection)) return collection.slice();
  if (Array.isArray(collection.contents)) return collection.contents.slice();
  if (typeof collection[Symbol.iterator] === "function") return Array.from(collection);
  return [];
}

function getDocumentFlag(doc, key) {
  if (!doc) return undefined;
  if (typeof doc.getFlag === "function") {
    try {
      const val = doc.getFlag(CORIA_FLAG_SCOPE, key);
      if (val !== undefined) return val;
    } catch (_e) {
      // fallback to raw flags object
    }
  }
  return doc.flags?.[CORIA_FLAG_SCOPE]?.[key];
}

function canClientSyncWorldContent(g = globalThis.game) {
  if (!g?.user?.isGM) return false;
  const activeGM = g.users?.activeGM || null;
  if (activeGM && activeGM.id !== g.user.id) return false;
  return true;
}

function resolveDocumentClass(globalClassName, docClasses = null) {
  if (docClasses && docClasses[globalClassName]) return docClasses[globalClassName];
  if (typeof globalThis[globalClassName] !== "undefined") return globalThis[globalClassName];
  return null;
}

function findLiveActorByNameOrKey(nameOrKey, g = globalThis.game) {
  const needle = normalizeText(nameOrKey);
  if (!needle || !g?.actors) return null;
  const actors = getCollectionArray(g.actors).filter(a => a && !isIgnoredBackupActor(a));
  return (
    actors.find(a => normalizeText(a.name) === needle) ||
    actors.find(a => normalizeText(resolveCharacterKey(a)) === needle) ||
    actors.find(a => normalizeText(a.name).startsWith(`${needle} `)) ||
    null
  );
}

async function ensureFolderForType({ folderName, folderColor, docType, g, FolderClass }) {
  const cleanName = String(folderName || "").trim();
  if (!cleanName || !FolderClass || typeof FolderClass.create !== "function") return null;
  const folders = getCollectionArray(g?.folders);
  const existing = folders.find(
    f => f && normalizeText(f.name) === normalizeText(cleanName) && String(f.type || "") === docType
  );
  if (existing) return existing.id || existing._id || null;

  const created = await FolderClass.create({
    name: cleanName,
    type: docType,
    ...(folderColor ? { color: String(folderColor) } : {}),
    flags: {
      [CORIA_FLAG_SCOPE]: {
        coriaManagedFolder: true
      }
    }
  });
  return created?.id || created?._id || null;
}

function buildProvisionPayload(rawData, { contentId, moduleId, contentVersion, folderId }) {
  const payload = clonePlain(rawData || {});
  delete payload._id;
  if (folderId && !payload.folder) {
    payload.folder = folderId;
  }
  payload.flags = payload.flags && typeof payload.flags === "object" ? payload.flags : {};
  payload.flags[CORIA_FLAG_SCOPE] = {
    ...(payload.flags[CORIA_FLAG_SCOPE] || {}),
    coriaContentId: contentId,
    coriaContentModule: moduleId,
    coriaContentVersion: String(contentVersion)
  };
  return payload;
}

function buildItemUseMatcher(matcher) {
  if (typeof matcher === "function") return matcher;
  if (matcher instanceof RegExp) {
    return ({ item }) => {
      const name = String(item?.name || "");
      const idf = String(item?.system?.identifier || "");
      const contentId = String(getDocumentFlag(item, "coriaContentId") || "");
      return matcher.test(name) || matcher.test(idf) || matcher.test(contentId);
    };
  }
  const needle = normalizeText(matcher);
  return ({ item }) => {
    if (!needle || !item) return false;
    return (
      normalizeText(item.name) === needle ||
      normalizeText(item.system?.identifier) === needle ||
      normalizeText(getDocumentFlag(item, "coriaContentId")) === needle
    );
  };
}

export class CoriaPublicApiManager {
  static _manifests = new Map(); // moduleId -> normalized manifest
  static _itemUseHandlers = new Map(); // id -> { id, matcherFn, handler }
  static _readyCallbacks = [];
  static _ready = false;
  static _hooksBound = false;
  static _syncScheduledTimer = null;
  static _recentUseDedupe = new Map();
  static _apiObject = null;

  static resetForTests() {
    this._manifests.clear();
    this._itemUseHandlers.clear();
    this._readyCallbacks = [];
    this._ready = false;
    this._hooksBound = false;
    this._recentUseDedupe.clear();
    if (this._syncScheduledTimer) {
      clearTimeout(this._syncScheduledTimer);
      this._syncScheduledTimer = null;
    }
    this._apiObject = null;
  }

  static registerContent(manifest) {
    if (!manifest || typeof manifest !== "object") {
      throw new Error("[CoriaAPI] Manifest inválido em CoriaAPI.content.register(manifest).");
    }
    const moduleId = String(manifest.moduleId || manifest.id || "").trim();
    if (!moduleId) {
      throw new Error("[CoriaAPI] manifest.moduleId é obrigatório em CoriaAPI.content.register().");
    }
    const normalized = {
      moduleId,
      version: String(manifest.version ?? "1"),
      folder: String(manifest.folder || "").trim(),
      folderColor: String(manifest.folderColor || "").trim(),
      items: Array.isArray(manifest.items) ? manifest.items : [],
      actors: Array.isArray(manifest.actors) ? manifest.actors : [],
      journals: Array.isArray(manifest.journals) ? manifest.journals : [],
      tables: Array.isArray(manifest.tables) ? manifest.tables : [],
      macros: Array.isArray(manifest.macros) ? manifest.macros : [],
      registeredAt: new Date().toISOString()
    };
    this._manifests.set(moduleId, normalized);

    // If a satellite module registers after Foundry `ready`, schedule a debounced active-GM sync
    if (this._ready && canClientSyncWorldContent()) {
      this._scheduleLateSync(moduleId);
    }

    return {
      ok: true,
      moduleId,
      counts: {
        items: normalized.items.length,
        actors: normalized.actors.length,
        journals: normalized.journals.length,
        tables: normalized.tables.length,
        macros: normalized.macros.length
      }
    };
  }

  static unregisterContent(moduleId) {
    const clean = String(moduleId || "").trim();
    if (!clean) return false;
    return this._manifests.delete(clean);
  }

  static listContentManifests() {
    return Array.from(this._manifests.values()).map(m => ({
      moduleId: m.moduleId,
      version: m.version,
      folder: m.folder,
      counts: {
        items: m.items.length,
        actors: m.actors.length,
        journals: m.journals.length,
        tables: m.tables.length,
        macros: m.macros.length
      }
    }));
  }

  static _scheduleLateSync(moduleId) {
    if (this._syncScheduledTimer) clearTimeout(this._syncScheduledTimer);
    this._syncScheduledTimer = setTimeout(() => {
      this._syncScheduledTimer = null;
      this.syncAllContent({ moduleId, silent: true }).catch(err => {
        console.warn(`[CoriaAPI] Late content sync warning (${moduleId}):`, err);
      });
    }, 350);
  }

  /**
   * Synchronize registered content manifests into the active Foundry world using official v13 Document APIs.
   * Strictly active-GM-only. Idempotent by `(coriaContentId, coriaContentVersion)` and respects `gmLocked`.
   */
  static async syncAllContent({
    force = false,
    silent = true,
    moduleId = null,
    gameRef = null,
    docClasses = null
  } = {}) {
    const g = gameRef || globalThis.game;
    if (!canClientSyncWorldContent(g)) {
      return { ok: true, skipped: true, reason: "not-active-gm", created: 0, updated: 0, skippedCount: 0, errors: [] };
    }

    const manifests = moduleId
      ? [this._manifests.get(String(moduleId).trim())].filter(Boolean)
      : Array.from(this._manifests.values());

    if (!manifests.length) {
      return { ok: true, skipped: false, created: 0, updated: 0, skippedCount: 0, actorAssigned: 0, errors: [] };
    }

    const FolderClass = resolveDocumentClass("Folder", docClasses);
    let created = 0;
    let updated = 0;
    let skippedCount = 0;
    let actorAssigned = 0;
    const errors = [];

    for (const manifest of manifests) {
      for (const spec of SUPPORTED_COLLECTIONS) {
        const entries = manifest[spec.key];
        if (!Array.isArray(entries) || entries.length === 0) continue;

        const DocClass = resolveDocumentClass(spec.globalClassName, docClasses);
        if (!DocClass || typeof DocClass.create !== "function") {
          errors.push(`Classe Foundry '${spec.globalClassName}' indisponível para ${manifest.moduleId}.${spec.key}.`);
          continue;
        }

        const existingDocs = getCollectionArray(g?.[spec.collectionName]);
        const folderCache = new Map();

        for (let idx = 0; idx < entries.length; idx++) {
          const entry = entries[idx];
          if (!entry || typeof entry !== "object") continue;
          const rawData = entry.data && typeof entry.data === "object" ? entry.data : entry;
          if (!rawData?.name) {
            errors.push(`Entrada sem 'name' em ${manifest.moduleId}.${spec.key}[${idx}].`);
            continue;
          }

          const contentId = normalizeContentId(manifest.moduleId, entry.id, rawData.name, idx);
          const contentVersion = String(entry.version ?? manifest.version ?? "1");
          const folderName = String(entry.folder ?? manifest.folder ?? "").trim();
          const folderColor = String(entry.folderColor ?? manifest.folderColor ?? "").trim();

          let folderId = null;
          if (folderName) {
            const fKey = `${spec.docType}:${normalizeText(folderName)}`;
            if (folderCache.has(fKey)) {
              folderId = folderCache.get(fKey);
            } else {
              try {
                folderId = await ensureFolderForType({
                  folderName,
                  folderColor,
                  docType: spec.docType,
                  g,
                  FolderClass
                });
                folderCache.set(fKey, folderId);
              } catch (fErr) {
                errors.push(`Falha ao criar pasta '${folderName}' (${spec.docType}): ${fErr?.message || fErr}`);
              }
            }
          }

          const payload = buildProvisionPayload(rawData, {
            contentId,
            moduleId: manifest.moduleId,
            contentVersion,
            folderId
          });

          try {
            const existing = existingDocs.find(d => getDocumentFlag(d, "coriaContentId") === contentId) || null;
            if (existing) {
              const gmLocked = Boolean(getDocumentFlag(existing, "gmLocked"));
              const existingVer = String(getDocumentFlag(existing, "coriaContentVersion") ?? "");
              if (gmLocked) {
                skippedCount++;
              } else if (!force && existingVer === contentVersion) {
                skippedCount++;
              } else if (typeof existing.update === "function") {
                await existing.update(payload);
                updated++;
              }
            } else {
              const doc = await DocClass.create(payload);
              if (doc) existingDocs.push(doc);
              created++;
            }
          } catch (docErr) {
            errors.push(`Falha ao provisionar ${contentId} (${spec.docType}): ${docErr?.message || docErr}`);
          }

          // Optional automatic assignment of Items/Spells/Features directly onto a live player actor (NEVER Backup!)
          if (spec.key === "items" && entry.assignToActor) {
            const targets = Array.isArray(entry.assignToActor) ? entry.assignToActor : [entry.assignToActor];
            for (const targetName of targets) {
              if (!targetName || isIgnoredBackupActor(targetName)) continue;
              const actor = findLiveActorByNameOrKey(targetName, g);
              if (!actor || isIgnoredBackupActor(actor)) continue;
              try {
                const actorItems = getCollectionArray(actor.items);
                const existingOwned =
                  actorItems.find(it => getDocumentFlag(it, "coriaContentId") === contentId) || null;
                const itemPayload = buildProvisionPayload(rawData, {
                  contentId,
                  moduleId: manifest.moduleId,
                  contentVersion,
                  folderId: null
                });
                delete itemPayload.folder;

                if (existingOwned) {
                  const ownedLocked = Boolean(getDocumentFlag(existingOwned, "gmLocked"));
                  const ownedVer = String(getDocumentFlag(existingOwned, "coriaContentVersion") ?? "");
                  if (!ownedLocked && (force || ownedVer !== contentVersion) && typeof existingOwned.update === "function") {
                    await existingOwned.update(itemPayload);
                    actorAssigned++;
                  }
                } else if (typeof actor.createEmbeddedDocuments === "function") {
                  await actor.createEmbeddedDocuments("Item", [itemPayload]);
                  actorAssigned++;
                }
              } catch (assignErr) {
                errors.push(`Falha ao atribuir ${contentId} para ${targetName}: ${assignErr?.message || assignErr}`);
              }
            }
          }
        }
      }
    }

    if (!silent && (created > 0 || updated > 0 || actorAssigned > 0)) {
      globalThis.ui?.notifications?.info?.(
        `[CoriaAPI] Conteúdo sincronizado: ${created} criado(s), ${updated} atualizado(s)${
          actorAssigned ? `, ${actorAssigned} atribuído(s) a ficha(s)` : ""
        }.`
      );
    }

    return {
      ok: errors.length === 0,
      skipped: false,
      created,
      updated,
      skippedCount,
      actorAssigned,
      errors
    };
  }

  static async lockDocument(doc, locked = true) {
    if (!doc) return false;
    if (typeof doc.setFlag === "function") {
      await doc.setFlag(CORIA_FLAG_SCOPE, "gmLocked", Boolean(locked));
      return true;
    }
    if (typeof doc.update === "function") {
      await doc.update({ [`flags.${CORIA_FLAG_SCOPE}.gmLocked`]: Boolean(locked) });
      return true;
    }
    return false;
  }

  static registerItemUseHandler(id, matcher, handler) {
    const cleanId = String(id || "").trim();
    if (!cleanId) throw new Error("[CoriaAPI] id é obrigatório em registerItemUseHandler(id, matcher, handler).");
    if (typeof handler !== "function") {
      throw new Error(`[CoriaAPI] handler deve ser função em registerItemUseHandler('${cleanId}').`);
    }
    this._itemUseHandlers.set(cleanId, {
      id: cleanId,
      matcherFn: buildItemUseMatcher(matcher),
      handler
    });
    return () => this.unregisterItemUseHandler(cleanId);
  }

  static unregisterItemUseHandler(id) {
    return this._itemUseHandlers.delete(String(id || "").trim());
  }

  static listItemUseHandlers() {
    return Array.from(this._itemUseHandlers.keys());
  }

  static async dispatchItemUse({ actor, item, activity = null, usageConfig = null, results = null } = {}) {
    if (!item || !actor || isIgnoredBackupActor(actor)) return 0;
    const dedupeKey = `${actor.id || actor.name}:${item.id || item.name}:${activity?.id || ""}`;
    const now = Date.now();
    const prevTs = this._recentUseDedupe.get(dedupeKey) || 0;
    if (now - prevTs < 150) return 0;
    this._recentUseDedupe.set(dedupeKey, now);
    if (this._recentUseDedupe.size > 120) {
      for (const [k, ts] of this._recentUseDedupe.entries()) {
        if (now - ts > 5000) this._recentUseDedupe.delete(k);
      }
    }

    let invoked = 0;
    const ctx = { actor, item, activity, usageConfig, results, api: this.getApi() };
    for (const entry of this._itemUseHandlers.values()) {
      try {
        if (entry.matcherFn(ctx)) {
          invoked++;
          await entry.handler(ctx);
        }
      } catch (err) {
        console.warn(`[CoriaAPI] Erro no itemUseHandler '${entry.id}':`, err);
      }
    }
    return invoked;
  }

  static _bindFoundryHooks() {
    if (this._hooksBound || typeof globalThis.Hooks?.on !== "function") return;
    this._hooksBound = true;

    globalThis.Hooks.on("dnd5e.postUseActivity", (activity, usageConfig, results) => {
      try {
        if (this._itemUseHandlers.size === 0) return;
        const item = activity?.item || null;
        const actor = item?.actor || activity?.actor || null;
        if (!item || !actor || isIgnoredBackupActor(actor)) return;
        this.dispatchItemUse({ actor, item, activity, usageConfig, results }).catch(() => {});
      } catch (_e) {
        // ignore hook dispatch error
      }
    });
  }

  static getApi(extraLegacyApi = null) {
    if (!this._apiObject) {
      const manager = this;
      this._apiObject = {
        version: CORIA_API_VERSION,
        moduleId: CORIA_MODULE_ID,
        get ready() {
          return manager._ready;
        },
        content: {
          register: manifest => manager.registerContent(manifest),
          unregister: moduleId => manager.unregisterContent(moduleId),
          list: () => manager.listContentManifests(),
          syncAll: opts => manager.syncAllContent(opts),
          lockDocument: (doc, locked = true) => manager.lockDocument(doc, locked)
        },
        hooks: {
          registerItemUseHandler: (id, matcher, handler) => manager.registerItemUseHandler(id, matcher, handler),
          unregisterItemUseHandler: id => manager.unregisterItemUseHandler(id),
          listItemUseHandlers: () => manager.listItemUseHandlers(),
          onReady: cb => {
            if (typeof cb !== "function") return;
            if (manager._ready) {
              try {
                cb(manager.getApi());
              } catch (err) {
                console.warn("[CoriaAPI] onReady callback error:", err);
              }
            } else {
              manager._readyCallbacks.push(cb);
            }
          }
        },
        vfx: {
          get engine() {
            return globalThis.CoriaWorkshopVfx || null;
          },
          get auras() {
            return globalThis.CoriaAuraEngine || null;
          },
          refreshCache: opts => globalThis.CoriaWorkshopVfx?.refreshCache?.(opts),
          hasOverride: (actor, item, variantHint = "") =>
            Boolean(globalThis.CoriaWorkshopVfx?.hasExplicitWorkshopOverride?.(actor, item, variantHint)),
          resolveMediaUrl: (url, fallback = null) =>
            globalThis.CoriaWorkshopVfx?.resolveMediaUrl?.(url, fallback) || url,
          syncAuras: () => globalThis.CoriaAuraEngine?.syncAllSceneAuras?.()
        },
        dialog: {
          create: (data = {}, options = {}) => createV2Dialog(data, options),
          makeDraggable: (el, buttonKey) => makeFloatingButtonDraggable(el, buttonKey)
        },
        ledger: {
          get engine() {
            return globalThis.CoriaRollLedger || null;
          }
        },
        characters: {
          isIgnoredBackupActor,
          shouldThisClientRunAutoSync,
          resolveCharacterKey,
          findLiveActor: nameOrKey => findLiveActorByNameOrKey(nameOrKey),
          getPartyActors: () =>
            getCollectionArray(globalThis.game?.actors).filter(
              a => a && a.type === "character" && !isIgnoredBackupActor(a)
            ),
          get secondaryClass() {
            return globalThis.SecondaryClassManager || null;
          }
        },
        automations: {
          get manager() {
            return globalThis.AltarionAutomationManager || null;
          },
          hasStatus: (actor, statusId) =>
            Boolean(globalThis.AltarionAutomationManager?.hasStatus?.(actor, statusId))
        },
        hexcrawl: {
          get engine() {
            return globalThis.CoriaHexcrawl || null;
          },
          openExpeditionPanel: opts => globalThis.CoriaHexcrawl?.openExpeditionPanel?.(opts),
          registerExpeditionResolutionEngine: fn =>
            globalThis.CoriaHexcrawl?.registerExpeditionResolutionEngine?.(fn)
        }
      };
    }

    if (extraLegacyApi && typeof extraLegacyApi === "object") {
      Object.assign(this._apiObject, extraLegacyApi);
    }
    return this._apiObject;
  }

  static init() {
    this._bindFoundryHooks();
    const api = this.getApi();
    globalThis.CoriaAPI = api;
    const mod = globalThis.game?.modules?.get?.(CORIA_MODULE_ID);
    if (mod) {
      mod.api = Object.assign(mod.api || {}, api);
    }
    console.log(`[Altarion & Aitusa] CoriaAPI v${CORIA_API_VERSION} initialized.`);
    return api;
  }

  static async markReady(extraLegacyApi = null) {
    const api = this.getApi(extraLegacyApi);
    this._ready = true;
    globalThis.CoriaAPI = api;
    const mod = globalThis.game?.modules?.get?.(CORIA_MODULE_ID);
    if (mod) {
      mod.api = Object.assign(mod.api || {}, api);
    }

    // Notify any waiting satellite modules BEFORE running initial content sync so their manifests register in time!
    const queued = this._readyCallbacks.splice(0, this._readyCallbacks.length);
    for (const cb of queued) {
      try {
        cb(api);
      } catch (err) {
        console.warn("[CoriaAPI] onReady listener error:", err);
      }
    }
    if (typeof globalThis.Hooks?.callAll === "function") {
      globalThis.Hooks.callAll("coria.apiReady", api);
    }

    // Sync all manifests registered synchronously during init or coria.apiReady (active GM only!)
    if (canClientSyncWorldContent() && this._manifests.size > 0) {
      await this.syncAllContent({ force: false, silent: true }).catch(err => {
        console.warn("[CoriaAPI] Startup content sync warning:", err);
      });
    }
    return api;
  }
}
