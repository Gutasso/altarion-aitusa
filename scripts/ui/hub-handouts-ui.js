/**
 * CoriaHubHandoutsEnhancer — Non-destructive UI & Category Management enhancer
 * for Coria Hub Handouts.
 *
 * Targets `coria-hub` v1.1.2's real DOM structure without mutating any `coria-hub`
 * or Foundry core files:
 *   - Active screen: `#coria-hub-wrapper #screen-journal.active`
 *   - Active tab:    `.journal-nav-btn.active[data-category="handouts"]`
 *   - Container:     `#journal-grid-wrapper`
 *   - Detail modal:  `#coria-detail-modal.active.handout-management`
 *   - Native cards:  `.compendium-card` inside `.compendium-grid`
 *
 * Capabilities:
 *   - Clean unified single-border toolbar combining proportional search bar, handout
 *     counter, and GM Edit Mode controls (`Nova Categoria` + `Editar`/`Concluir`)
 *   - Real-time accent-insensitive search strictly by folder name or handout title
 *   - Direct GM Edit Mode `Nova Categoria` action opening the category creation dialog
 *     immediately, paired with `+ Handout` on every category header (including `Geral`)
 *   - Full GM category lifecycle: create, rename (updating all handouts), delete
 *     (safely transferring all handouts to `Geral`), and protect default `Geral`
 *   - World persistence via Foundry JournalEntry subfolders under `Handouts` plus
 *     `altarion-aitusa.handoutCategories` setting fallback
 *   - Empty categories & GM-only categories strictly hidden from non-GM players
 *   - Handout category assignment during creation, card Edit Mode quick-move, and
 *     inside `#coria-detail-modal` when editing/managing a handout
 *   - Standardized top toolbar styling & alignment on the Coria Hub Timeline tab
 *     (`#screen-journal #timeline-screen .timeline-controls`) matching Handouts' tokens
 */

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
} from "../helpers/hub-handouts-logic.js";
import { createV2Dialog } from "../dialog-v2.js";

const MODULE_ID = "altarion-aitusa";
const CATEGORIES_SETTING_KEY = "handoutCategories";

const HUB_WRAPPER_ID = "coria-hub-wrapper";
const HUB_APP_ID = "coria-hub-app";
const SCREEN_JOURNAL_ID = "screen-journal";
const GRID_WRAPPER_ID = "journal-grid-wrapper";
const DETAIL_MODAL_ID = "coria-detail-modal";
const HANDOUTS_ROOT_FOLDER_NAME = "Handouts";
const DEFAULT_BOOK_ICON = "icons/svg/book.svg";

const TOOLBAR_ID = "coria-hub-handouts-search-toolbar";
const FOLDERS_ROOT_CLASS = "coria-handouts-folders-root";
const FOLDER_SECTION_CLASS = "coria-handouts-folder-section";
const HIDDEN_POOL_CLASS = "coria-handouts-hidden-pool";
const EMPTY_STATE_CLASS = "coria-handouts-empty-state";
const ORIGINAL_GRID_HIDDEN_CLASS = "coria-handouts-original-grid-hidden";
const MODAL_CATEGORY_ROW_CLASS = "coria-handout-modal-category-row";
const CARD_MOVE_BTN_CLASS = "coria-handout-move-cat-btn";

const TIMELINE_SCREEN_ID = "timeline-screen";
const TIMELINE_TOOLBAR_CLASS = "coria-timeline-toolbar";
const TIMELINE_SELECT_BOX_CLASS = "coria-timeline-select-box";
const TIMELINE_SELECT_ICON_CLASS = "coria-timeline-select-icon";
const TIMELINE_SELECT_CARET_CLASS = "coria-timeline-select-caret";
const TIMELINE_ACTIONS_CLASS = "coria-timeline-toolbar-actions";
const TIMELINE_COUNT_BADGE_CLASS = "coria-timeline-count-badge";
const TIMELINE_GM_SLOT_CLASS = "coria-timeline-gm-slot";
const TIMELINE_EMPTY_CHAPTER_CLASS = "coria-timeline-empty-chapter";

const MODAL_EXCLUSION_SELECTOR =
  ".coria-handout-viewer, #coria-detail-modal, .coria-image-modal, .coria-lightbox";

const BACKGROUND_URL_RE = /url\(\s*(['"]?)(.*?)\1\s*\)/i;
const HANDOUTS_SUBFOLDER_PATH_RE = /(?:^|\/)handouts\/[^/]+\//i;

function extractBackgroundUrl(el) {
  if (!(el instanceof Element)) return "";
  const raw = el.style?.backgroundImage || el.getAttribute?.("style") || "";
  if (!raw) return "";
  const match = BACKGROUND_URL_RE.exec(raw);
  return match && match[2] ? match[2].trim() : "";
}

function escapeStyleUrl(url) {
  return String(url || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getFoldersArray(foldersCollection) {
  if (!foldersCollection) return [];
  if (Array.isArray(foldersCollection)) return foldersCollection;
  if (typeof foldersCollection.values === "function") return Array.from(foldersCollection.values());
  if (typeof foldersCollection[Symbol.iterator] === "function") return Array.from(foldersCollection);
  return [];
}

function getFilePickerClass() {
  return globalThis.foundry?.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker ?? null;
}

function raiseDialogAboveHub(el, minZ = 10050) {
  if (!el || !el.style) return;
  const maxZ = Number(globalThis.foundry?.applications?.api?.ApplicationV2?._maxZ) || 100;
  el.style.zIndex = String(Math.max(minZ, maxZ + 50));
}

export class CoriaHubHandoutsEnhancer {
  static _initialized = false;
  static _observer = null;
  static _bodyObserver = null;
  static _observedWrapper = null;
  static _rafId = null;
  static _debounceTimer = null;
  static _isMutating = false;
  static _searchQuery = "";
  static _activeModalJournalId = "";
  static _cardMetaCache = new WeakMap();

  /**
   * Register Foundry hooks once (idempotent). Safe no-op in non-Foundry environments.
   */
  static init() {
    if (this._initialized) return;
    this._initialized = true;
    globalThis.CoriaHubHandoutsEnhancer = this;

    if (typeof Hooks !== "undefined" && typeof Hooks?.on === "function") {
      const onRender = (app) => {
        try {
          if (!this._isRelevantAppOrDomPresent(app)) return;
          this._attachObserverIfNeeded();
          this.scheduleEnhance();
        } catch (_err) {
          // Degrade gracefully without polluting console
        }
      };

      const onClose = (app) => {
        try {
          if (this._isHubApp(app) || !this._getWrapper()) {
            this.teardown();
          }
        } catch (_err) {
          // Degrade gracefully
        }
      };

      const onDocumentChange = () => {
        try {
          const wrapper = this._getWrapper();
          if (!wrapper) return;
          if (
            this._findActiveHandoutsContainer(wrapper) ||
            this._findActiveTimelineContainer(wrapper) ||
            this._isActiveHandoutDetailModal(wrapper)
          ) {
            this.scheduleEnhance();
          }
        } catch (_err) {
          // Degrade gracefully
        }
      };

      Hooks.on("renderCoriaHubApp", onRender);
      Hooks.on("closeCoriaHubApp", onClose);
      Hooks.on("renderApplication", onRender);
      Hooks.on("closeApplication", onClose);
      Hooks.on("renderApplicationV2", onRender);
      Hooks.on("closeApplicationV2", onClose);

      Hooks.on("createJournalEntry", onDocumentChange);
      Hooks.on("updateJournalEntry", onDocumentChange);
      Hooks.on("deleteJournalEntry", onDocumentChange);
      Hooks.on("createFolder", onDocumentChange);
      Hooks.on("updateFolder", onDocumentChange);
      Hooks.on("deleteFolder", onDocumentChange);
    }

    if (typeof document !== "undefined") {
      if (document.body) {
        this._attachBodyObserver();
      } else if (typeof Hooks !== "undefined" && typeof Hooks?.once === "function") {
        Hooks.once("ready", () => {
          try {
            this._attachBodyObserver();
            if (this._getWrapper()) {
              this._attachObserverIfNeeded();
              this.scheduleEnhance();
            }
          } catch (_err) {
            // Degrade gracefully
          }
        });
      }

      if (this._getWrapper()) {
        this._attachObserverIfNeeded();
        this.scheduleEnhance();
      }
    }
  }

  static register() {
    return this.init();
  }

  /**
   * Disconnect wrapper observer, cancel pending timers/RAFs, and reset session search state.
   * Pass `{ disconnectBody: true }` to also tear down the `document.body` childList observer.
   */
  static teardown(options = {}) {
    this._disconnectObserver();
    if (options?.disconnectBody) {
      this._disconnectBodyObserver();
    }
    this._cancelScheduled();
    this._searchQuery = "";
    this._activeModalJournalId = "";
  }

  static _cancelScheduled() {
    if (this._debounceTimer !== null) {
      clearTimeout(this._debounceTimer);
      this._debounceTimer = null;
    }
    if (this._rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  static _getWrapper() {
    if (typeof document === "undefined") return null;
    return document.getElementById(HUB_WRAPPER_ID);
  }

  static _isHubApp(app) {
    if (!app) return false;
    const id = app.id || app.options?.id || "";
    if (id === HUB_APP_ID || id === HUB_WRAPPER_ID) return true;
    const ctorName = app.constructor?.name || "";
    return ctorName === "CoriaHubApp";
  }

  static _isRelevantAppOrDomPresent(app) {
    if (this._isHubApp(app)) return true;
    const el = app?.element?.[0] || app?.element;
    if (typeof Element !== "undefined" && el instanceof Element) {
      if (el.id === HUB_WRAPPER_ID || el.id === HUB_APP_ID) return true;
      if (el.querySelector?.(`#${HUB_WRAPPER_ID}`)) return true;
    }
    return Boolean(this._getWrapper());
  }

  static _disconnectObserver() {
    if (this._observer) {
      try {
        this._observer.takeRecords();
        this._observer.disconnect();
      } catch (_err) {
        // Ignore
      }
      this._observer = null;
    }
    this._observedWrapper = null;
  }

  static _disconnectBodyObserver() {
    if (this._bodyObserver) {
      try {
        this._bodyObserver.takeRecords();
        this._bodyObserver.disconnect();
      } catch (_err) {
        // Ignore
      }
      this._bodyObserver = null;
    }
  }

  static _attachBodyObserver() {
    if (this._bodyObserver) return;
    if (typeof document === "undefined" || !document.body) return;
    if (typeof MutationObserver !== "function") return;

    this._bodyObserver = new MutationObserver(() => {
      if (this._bodyObserver) {
        this._bodyObserver.takeRecords();
      }
      if (this._isMutating) return;
      const wrapper = this._getWrapper();
      if (wrapper) {
        if (this._observedWrapper !== wrapper || !this._observer) {
          this._attachObserverIfNeeded();
          this.scheduleEnhance();
        }
      } else if (this._observer || this._observedWrapper) {
        this.teardown();
      }
    });

    this._bodyObserver.observe(document.body, { childList: true });
  }

  static _isRelevantMutation(mutation, wrapper) {
    if (!mutation) return false;
    const target = mutation.target;
    if (typeof Element === "undefined" || !(target instanceof Element)) return false;

    if (mutation.type === "attributes") {
      return (
        target.id === SCREEN_JOURNAL_ID ||
        target.id === HUB_WRAPPER_ID ||
        target.id === DETAIL_MODAL_ID ||
        target.classList.contains("journal-nav-btn")
      );
    }

    if (mutation.type === "childList") {
      if (
        target === wrapper ||
        target.id === SCREEN_JOURNAL_ID ||
        target.id === GRID_WRAPPER_ID ||
        target.id === "modal-title"
      ) {
        return true;
      }
      if (typeof target.closest === "function" && target.closest(`#${GRID_WRAPPER_ID}`)) {
        return true;
      }
    }

    return false;
  }

  static _attachObserverIfNeeded() {
    const wrapper = this._getWrapper();
    if (!wrapper) {
      this._disconnectObserver();
      return;
    }
    if (this._observer && this._observedWrapper === wrapper) return;

    this._disconnectObserver();
    if (typeof MutationObserver !== "function") return;

    this._observedWrapper = wrapper;
    this._observer = new MutationObserver((mutations) => {
      const drained = this._observer ? this._observer.takeRecords() : [];
      if (this._isMutating) return;
      if (!document.contains(wrapper)) {
        this.teardown();
        return;
      }
      const allMutations = drained.length ? mutations.concat(drained) : mutations;
      if (allMutations.some((m) => this._isRelevantMutation(m, wrapper))) {
        this.scheduleEnhance();
      }
    });

    this._observer.observe(wrapper, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"]
    });
  }

  /**
   * Throttled scheduling using debounce + requestAnimationFrame.
   */
  static scheduleEnhance() {
    if (this._debounceTimer !== null) {
      clearTimeout(this._debounceTimer);
    }
    this._debounceTimer = setTimeout(() => {
      this._debounceTimer = null;
      if (this._rafId !== null) return;
      const run = () => {
        this._rafId = null;
        this.enhanceNow();
      };
      if (typeof requestAnimationFrame === "function") {
        this._rafId = requestAnimationFrame(run);
      } else {
        run();
      }
    }, 35);
  }

  /**
   * Main enhancement pass. Completely idempotent and safe when Coria Hub is closed or on other tabs.
   */
  static enhanceNow() {
    try {
      const wrapper = this._getWrapper();
      if (!wrapper || !document.contains(wrapper)) {
        this.teardown();
        return;
      }

      const user = typeof game !== "undefined" ? game?.user ?? null : null;
      const foldersCollection = typeof game !== "undefined" ? game?.folders ?? null : null;
      const mainFolder = this._findHandoutsRootFolder(foldersCollection);

      this._isMutating = true;
      try {
        this._syncDetailModalCategoryControl(wrapper, user, foldersCollection, mainFolder);

        const handoutsView = this._findActiveHandoutsContainer(wrapper);
        if (!handoutsView) {
          this._cleanupInactiveHandouts(wrapper);
          const timelineScreen = this._findActiveTimelineContainer(wrapper);
          if (timelineScreen) {
            this._enhanceTimelineToolbar(timelineScreen, user);
          }
          return;
        }

        this._bindCardClickTracker(handoutsView);

        const records = this._collectAndPrepareRecords(
          wrapper,
          handoutsView,
          mainFolder,
          user,
          foldersCollection
        );

        const gmControlsRow = this._findGmControlsRow(handoutsView);

        // Preserve coria-hub's native missing-main-folder prompt when Handouts folder does not exist yet
        const isMissingMainFolderUi =
          Boolean(handoutsView.querySelector("#btn-create-main-folder")) ||
          (!mainFolder && records.length === 0 && !gmControlsRow);

        if (isMissingMainFolderUi) {
          this._restoreNativeEmptyState(handoutsView);
          return;
        }

        const isEditingMode = Boolean(
          typeof game !== "undefined" && game?.coriaHubMenu?._isEditingMode
        );
        const inputEl = this._ensureToolbar(handoutsView, gmControlsRow, user, isEditingMode);
        const query = inputEl ? inputEl.value : this._searchQuery;
        this._searchQuery = query;

        const registeredCategories = this._getRegisteredCategories(mainFolder, foldersCollection);

        const grouped = groupAndFilterHandouts(records, {
          query,
          user,
          foldersCollection,
          defaultFolderName: DEFAULT_HANDOUT_CATEGORY,
          stripRootFolderName: HANDOUTS_ROOT_FOLDER_NAME,
          registeredCategories
        });

        this._renderGroupedSections(
          handoutsView,
          records,
          grouped,
          query,
          user,
          mainFolder,
          gmControlsRow,
          isEditingMode
        );
        this._updateToolbarMeta(handoutsView, grouped.totalCount, query);
      } finally {
        if (this._observer) {
          this._observer.takeRecords();
        }
        this._isMutating = false;
      }
    } catch (_err) {
      // Never throw unhandled errors into Foundry UI loop
    }
  }

  // ---------------------------------------------------------------------------
  // Persisted Category Registry Helpers (Foundry Folders + World Setting)
  // ---------------------------------------------------------------------------

  static _hasCategorySetting() {
    try {
      return Boolean(
        typeof game !== "undefined" &&
          game?.settings?.settings?.has?.(`${MODULE_ID}.${CATEGORIES_SETTING_KEY}`)
      );
    } catch (_err) {
      return false;
    }
  }

  static _readPersistedCategories() {
    if (!this._hasCategorySetting()) return [];
    try {
      const raw = game.settings.get(MODULE_ID, CATEGORIES_SETTING_KEY);
      if (!Array.isArray(raw)) return [];
      const out = [];
      for (const entry of raw) {
        if (typeof entry === "string") {
          const name = normalizeCategoryName(entry);
          if (name && !isProtectedCategoryName(name)) {
            out.push({ name, folderId: null });
          }
        } else if (entry && typeof entry === "object") {
          const name = normalizeCategoryName(entry.name);
          if (name && !isProtectedCategoryName(name)) {
            out.push({
              name,
              folderId: typeof entry.folderId === "string" && entry.folderId ? entry.folderId : null
            });
          }
        }
      }
      return out;
    } catch (_err) {
      return [];
    }
  }

  static async _writePersistedCategories(entries) {
    if (typeof game === "undefined" || !game?.user?.isGM) return;
    if (!this._hasCategorySetting()) return;
    const seen = new Set();
    const cleaned = [];
    for (const entry of Array.isArray(entries) ? entries : []) {
      const name = normalizeCategoryName(typeof entry === "string" ? entry : entry?.name);
      if (!name || isProtectedCategoryName(name)) continue;
      const key = normalizeCategoryKey(name);
      if (seen.has(key)) continue;
      seen.add(key);
      cleaned.push({
        name,
        folderId: typeof entry === "object" && entry?.folderId ? String(entry.folderId) : null
      });
    }
    try {
      await game.settings.set(MODULE_ID, CATEGORIES_SETTING_KEY, cleaned);
    } catch (_err) {
      // Non-fatal fallback
    }
  }

  static _getRegisteredCategories(mainFolder, foldersCollection) {
    const byKey = new Map();
    const liveFolders = collectManagedHandoutFolders(mainFolder, foldersCollection, {
      stripRootFolderName: HANDOUTS_ROOT_FOLDER_NAME,
      defaultFolderName: DEFAULT_HANDOUT_CATEGORY
    });

    const liveFolderIds = new Set();
    for (const f of liveFolders) {
      liveFolderIds.add(f.id);
      byKey.set(f.normalizedKey, {
        name: f.name,
        folderId: f.id,
        sort: f.sort,
        isDirectChild: f.isDirectChild,
        folder: f.folder
      });
    }

    // Merge fallback persisted entries that don't point to a deleted Foundry Folder
    const persisted = this._readPersistedCategories();
    for (const entry of persisted) {
      if (entry.folderId && !liveFolderIds.has(entry.folderId)) {
        // Folder was deleted natively in Foundry -> do not resurrect ghost category
        continue;
      }
      const key = normalizeCategoryKey(entry.name);
      if (!byKey.has(key)) {
        byKey.set(key, {
          name: entry.name,
          folderId: entry.folderId || null,
          sort: null,
          isDirectChild: true,
          folder: null
        });
      }
    }

    return Array.from(byKey.values()).sort((a, b) =>
      a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" })
    );
  }

  static _getAllExistingCategoryOptions(mainFolder, foldersCollection, includeCurrentCategory = "") {
    const registered = this._getRegisteredCategories(mainFolder, foldersCollection);
    const allJournals = this._getAllHandoutJournals(mainFolder, foldersCollection);
    return buildHandoutCategoryOptions({
      managedCategories: registered,
      existingItems: allJournals,
      foldersCollection,
      defaultFolderName: DEFAULT_HANDOUT_CATEGORY,
      stripRootFolderName: HANDOUTS_ROOT_FOLDER_NAME,
      includeCurrentCategory
    });
  }

  static _getAllExistingCategoryNames(mainFolder, foldersCollection) {
    return this._getAllExistingCategoryOptions(mainFolder, foldersCollection)
      .filter((opt) => !opt.isDefault)
      .map((opt) => opt.name);
  }

  // ---------------------------------------------------------------------------
  // DOM & Foundry Lookups
  // ---------------------------------------------------------------------------

  static _isElementVisible(el) {
    if (typeof Element === "undefined" || !(el instanceof Element)) return false;
    if (el.hidden || el.classList.contains("hidden")) return false;
    if (el.style.display === "none" || el.style.visibility === "hidden") return false;
    return true;
  }

  static _findHandoutsRootFolder(foldersCollection) {
    if (!foldersCollection) return null;
    const target = normalizeSearchText(HANDOUTS_ROOT_FOLDER_NAME);
    const list = getFoldersArray(foldersCollection);

    const matches = list.filter(
      (f) => f && f.type === "JournalEntry" && normalizeSearchText(f.name) === target
    );
    return matches.find((f) => !f.folder) || matches[0] || null;
  }

  static _findFolderByCategoryName(categoryName, mainFolder, foldersCollection) {
    const targetKey = normalizeCategoryKey(categoryName);
    if (!targetKey || !mainFolder || !foldersCollection) return null;
    const managed = collectManagedHandoutFolders(mainFolder, foldersCollection, {
      stripRootFolderName: HANDOUTS_ROOT_FOLDER_NAME,
      defaultFolderName: DEFAULT_HANDOUT_CATEGORY
    });
    const exactPathMatch = managed.find((m) => m.normalizedKey === targetKey);
    return exactPathMatch ? exactPathMatch.folder : null;
  }

  static _isActiveHandoutDetailModal(wrapper) {
    const modal = wrapper?.querySelector?.(`#${DETAIL_MODAL_ID}`);
    if (!modal) return false;
    return modal.classList.contains("active") && modal.classList.contains("handout-management");
  }

  /**
   * Locate `#journal-grid-wrapper` ONLY when `#screen-journal.active` and
   * `.journal-nav-btn.active[data-category="handouts"]` are both active.
   */
  static _findActiveHandoutsContainer(wrapper) {
    const screenJournal = wrapper.querySelector(`#${SCREEN_JOURNAL_ID}`);
    if (!screenJournal || !screenJournal.classList.contains("active")) return null;
    if (!this._isElementVisible(screenJournal)) return null;

    const activeHandoutsBtn = screenJournal.querySelector(
      '.journal-nav-btn.active[data-category="handouts"]'
    );
    if (!activeHandoutsBtn) return null;

    const gridWrapper = screenJournal.querySelector(`#${GRID_WRAPPER_ID}`);
    if (!gridWrapper || !this._isElementVisible(gridWrapper)) return null;
    return gridWrapper;
  }

  /**
   * Locate `#timeline-screen` ONLY when `#screen-journal.active` and
   * `.journal-nav-btn.active[data-category="timeline"]` are both active.
   */
  static _findActiveTimelineContainer(wrapper) {
    const screenJournal = wrapper.querySelector(`#${SCREEN_JOURNAL_ID}`);
    if (!screenJournal || !screenJournal.classList.contains("active")) return null;
    if (!this._isElementVisible(screenJournal)) return null;

    const activeTimelineBtn = screenJournal.querySelector(
      '.journal-nav-btn.active[data-category="timeline"]'
    );
    if (!activeTimelineBtn) return null;

    const gridWrapper = screenJournal.querySelector(`#${GRID_WRAPPER_ID}`);
    if (!gridWrapper || !this._isElementVisible(gridWrapper)) return null;

    const timelineScreen = gridWrapper.querySelector(`#${TIMELINE_SCREEN_ID}`);
    if (!timelineScreen || !this._isElementVisible(timelineScreen)) return null;
    return timelineScreen;
  }

  /**
   * Standardize `#timeline-screen .timeline-controls` non-destructively to share the
   * exact design system of the Handouts top toolbar (balanced chapter selector with
   * icon & aligned caret, event counter pill, and uniform GM Edit Mode controls)
   * without replacing or cloning any native `<select>` or `<button>` nodes.
   */
  static _enhanceTimelineToolbar(timelineScreen, user) {
    const controls = timelineScreen.querySelector(".timeline-controls");
    if (!controls) return;

    controls.classList.add(TIMELINE_TOOLBAR_CLASS);

    // 1. Wrap native chapter <select> once in a single-border box matching Handouts search box
    const chapterSelect = controls.querySelector(
      "#timeline-chapter-select, .timeline-chapter-select"
    );
    if (chapterSelect) {
      if (!chapterSelect.parentElement?.classList?.contains(TIMELINE_SELECT_BOX_CLASS)) {
        const selectBox = document.createElement("div");
        selectBox.className = TIMELINE_SELECT_BOX_CLASS;

        const icon = document.createElement("i");
        icon.className = `fas fa-book-open ${TIMELINE_SELECT_ICON_CLASS}`;
        icon.setAttribute("aria-hidden", "true");

        const caret = document.createElement("i");
        caret.className = `fas fa-chevron-down ${TIMELINE_SELECT_CARET_CLASS}`;
        caret.setAttribute("aria-hidden", "true");

        controls.insertBefore(selectBox, chapterSelect);
        selectBox.appendChild(icon);
        selectBox.appendChild(chapterSelect);
        selectBox.appendChild(caret);
      }
    } else {
      // Tag "Nenhum Capítulo" placeholder cleanly without touching the GM buttons container
      for (const child of Array.from(controls.children)) {
        if (
          child.classList.contains(TIMELINE_ACTIONS_CLASS) ||
          child.classList.contains(TIMELINE_GM_SLOT_CLASS) ||
          child.querySelector?.("button")
        ) {
          continue;
        }
        child.classList.add(TIMELINE_EMPTY_CHAPTER_CLASS);
        break;
      }
    }

    // 2. Ensure unified right-side actions container holding event counter pill + GM buttons
    let actionsWrap = controls.querySelector(`.${TIMELINE_ACTIONS_CLASS}`);
    if (!actionsWrap) {
      actionsWrap = document.createElement("div");
      actionsWrap.className = TIMELINE_ACTIONS_CLASS;

      const countBadge = document.createElement("span");
      countBadge.className = TIMELINE_COUNT_BADGE_CLASS;
      countBadge.setAttribute("aria-live", "polite");
      actionsWrap.appendChild(countBadge);

      controls.appendChild(actionsWrap);
    }

    // Adopt native GM buttons group into actionsWrap (preserving all native jQuery listeners)
    const isGM = Boolean(user?.isGM);
    let gmSlot = controls.querySelector(`.${TIMELINE_GM_SLOT_CLASS}`);
    if (!gmSlot) {
      for (const child of Array.from(controls.children)) {
        if (
          child === actionsWrap ||
          child.classList.contains(TIMELINE_SELECT_BOX_CLASS) ||
          child.classList.contains(TIMELINE_EMPTY_CHAPTER_CLASS)
        ) {
          continue;
        }
        if (child.querySelector?.(".timeline-header-btn, .coria-edit-mode-btn")) {
          child.classList.add(TIMELINE_GM_SLOT_CLASS);
          actionsWrap.appendChild(child);
          gmSlot = child;
          break;
        }
      }
    }

    if (gmSlot) {
      gmSlot.hidden = !isGM;
    }

    // Sync active editing class on Editar / Concluir button so states match Handouts identically
    const editModeBtn = controls.querySelector(".coria-edit-mode-btn");
    const isEditingMode = Boolean(
      controls.querySelector("#btn-timeline-edit, #btn-add-chapter, #btn-add-timeline") ||
        (typeof game !== "undefined" && game?.coriaHubMenu?._isEditingMode)
    );
    if (editModeBtn) {
      editModeBtn.classList.toggle("is-editing", isEditingMode);
    }

    // 3. Update visible events counter pill (reads permission-filtered rendered nodes)
    const countBadge = actionsWrap.querySelector(`.${TIMELINE_COUNT_BADGE_CLASS}`);
    if (countBadge) {
      const eventCount = timelineScreen.querySelectorAll("#timeline-nodes .timeline-node").length;
      countBadge.textContent = eventCount === 1 ? "1 evento" : `${eventCount} eventos`;
      countBadge.hidden = !chapterSelect && eventCount === 0;
    }
  }

  /**
   * Clean up injected UI and reset search query when leaving the Handouts tab or `#screen-journal`.
   */
  static _cleanupInactiveHandouts(wrapper) {
    this._searchQuery = "";
    const gridWrapper = wrapper.querySelector(`#${SCREEN_JOURNAL_ID} #${GRID_WRAPPER_ID}`);
    if (!gridWrapper) return;

    const toolbar = gridWrapper.querySelector(`#${TOOLBAR_ID}`);
    const foldersRoot = gridWrapper.querySelector(`.${FOLDERS_ROOT_CLASS}`);
    const hiddenPool = gridWrapper.querySelector(`.${HIDDEN_POOL_CLASS}`);
    const hiddenOriginals = gridWrapper.querySelectorAll(`.${ORIGINAL_GRID_HIDDEN_CLASS}`);

    if (!toolbar && !foldersRoot && !hiddenPool && hiddenOriginals.length === 0) {
      return;
    }

    toolbar?.remove();
    foldersRoot?.remove();
    hiddenPool?.remove();
    for (const el of hiddenOriginals) {
      el.classList.remove(ORIGINAL_GRID_HIDDEN_CLASS);
    }
  }

  /**
   * Ensure coria-hub's native create-main-folder UI stays visible when `Handouts` folder doesn't exist.
   */
  static _restoreNativeEmptyState(handoutsView) {
    handoutsView.querySelector(`#${TOOLBAR_ID}`)?.remove();
    handoutsView.querySelector(`.${FOLDERS_ROOT_CLASS}`)?.remove();
    handoutsView.querySelector(`.${HIDDEN_POOL_CLASS}`)?.remove();
    for (const el of handoutsView.querySelectorAll(`.${ORIGINAL_GRID_HIDDEN_CLASS}`)) {
      el.classList.remove(ORIGINAL_GRID_HIDDEN_CLASS);
    }
  }

  static _isOwnUiElement(el) {
    if (typeof Element === "undefined" || !(el instanceof Element)) return true;
    return (
      el.id === TOOLBAR_ID ||
      el.classList.contains(FOLDERS_ROOT_CLASS) ||
      el.classList.contains(FOLDER_SECTION_CLASS) ||
      el.classList.contains(HIDDEN_POOL_CLASS) ||
      el.classList.contains(EMPTY_STATE_CLASS)
    );
  }

  static _findGmControlsRow(handoutsView) {
    for (const child of handoutsView.children) {
      if (this._isOwnUiElement(child)) continue;
      if (
        child.classList.contains("header-buttons") ||
        child.dataset?.coriaGmControlsRow === "1" ||
        child.querySelector?.(".header-buttons, .coria-edit-mode-btn")
      ) {
        child.dataset.coriaGmControlsRow = "1";
        return child;
      }
    }
    return null;
  }

  static _bindCardClickTracker(handoutsView) {
    if (handoutsView.dataset?.coriaCardTrackBound === "1") return;
    handoutsView.dataset.coriaCardTrackBound = "1";
    handoutsView.addEventListener(
      "click",
      (event) => {
        const target = event.target;
        if (typeof Element === "undefined" || !(target instanceof Element)) return;
        const card = target.closest(".compendium-card");
        if (card?.dataset?.coriaJournalId) {
          this._activeModalJournalId = card.dataset.coriaJournalId;
        }
      },
      true
    );
  }

  static _captureNativeGroupHeader(cardEl) {
    if (cardEl.dataset.coriaNativeCaptured === "1" || cardEl.dataset.coriaSynthetic === "1") {
      return cardEl.dataset.coriaNativeGroup || "";
    }

    let nativeGroup = "";
    const parentGrid = cardEl.closest(".compendium-grid");
    if (parentGrid && !parentGrid.closest(`.${FOLDERS_ROOT_CLASS}`)) {
      const prev = parentGrid.previousElementSibling;
      if (prev && prev.classList.contains("compendium-group-header-wrapper")) {
        const heading = prev.querySelector(".compendium-group-header");
        nativeGroup = String(heading?.textContent || "").trim();
      }
    }

    cardEl.dataset.coriaNativeGroup = nativeGroup;
    cardEl.dataset.coriaNativeCaptured = "1";
    return nativeGroup;
  }

  static _getAllHandoutJournals(mainFolder, foldersCollection) {
    if (!mainFolder || typeof game === "undefined" || !game?.journal) return [];
    const list = Array.isArray(game.journal)
      ? game.journal
      : typeof game.journal.values === "function"
        ? Array.from(game.journal.values())
        : Array.from(game.journal);

    return list.filter(
      (j) =>
        j &&
        typeof j === "object" &&
        isDescendantOfFolder(j.folder, mainFolder.id, foldersCollection)
    );
  }

  /**
   * Collect all native `.compendium-card` elements in `#journal-grid-wrapper`,
   * match them to live Foundry `JournalEntry` documents, and synthesize native-styled
   * `.compendium-card` nodes for any depth-2+ subfolders skipped by `coria-hub` v1.1.2.
   */
  static _collectAndPrepareRecords(wrapper, handoutsView, mainFolder, user, foldersCollection) {
    const allJournals = this._getAllHandoutJournals(mainFolder, foldersCollection);
    const journalById = new Map();
    for (const j of allJournals) {
      if (j.id) journalById.set(j.id, j);
    }

    const domCards = [];
    for (const el of handoutsView.querySelectorAll(".compendium-card")) {
      if (el.closest(MODAL_EXCLUSION_SELECTOR)) continue;
      domCards.push(el);
    }

    const claimedJournalIds = new Set();
    const activeCards = [];

    // First pass: capture native groups & validate already-linked cards
    const hasLiveJournalCollection = Boolean(
      mainFolder && typeof game !== "undefined" && game?.journal
    );
    for (const cardEl of domCards) {
      this._captureNativeGroupHeader(cardEl);
      const linkedId = cardEl.dataset.coriaJournalId || "";

      if (linkedId && (allJournals.length > 0 || hasLiveJournalCollection)) {
        const existingJournal = journalById.get(linkedId);
        if (!existingJournal) {
          if (cardEl.dataset.coriaSynthetic === "1") {
            cardEl.remove();
          } else {
            cardEl.style.display = "none";
          }
          continue;
        }
        claimedJournalIds.add(linkedId);
      }

      activeCards.push(cardEl);
    }

    // Second pass: match unlinked native cards to live Foundry JournalEntry documents
    if (allJournals.length > 0) {
      for (const cardEl of activeCards) {
        if (cardEl.dataset.coriaJournalId) continue;
        const cardTitle = this._extractCardTitle(cardEl);
        const nativeGroup = cardEl.dataset.coriaNativeGroup || "";
        const normTitle = normalizeSearchText(cardTitle);
        const normGroup = normalizeSearchText(nativeGroup);
        const isRootNative = !normGroup || normGroup === "outros";

        let matched =
          allJournals.find((j) => {
            if (!j.id || claimedJournalIds.has(j.id)) return false;
            if (normalizeSearchText(j.name) !== normTitle) return false;
            if (isRootNative) {
              return (
                j.folder?.id === mainFolder?.id ||
                normalizeSearchText(j.folder?.name) === "outros"
              );
            }
            return normalizeSearchText(j.folder?.name) === normGroup;
          }) ||
          allJournals.find(
            (j) =>
              j.id &&
              !claimedJournalIds.has(j.id) &&
              normalizeSearchText(j.name) === normTitle
          ) ||
          null;

        if (matched && matched.id) {
          cardEl.dataset.coriaJournalId = matched.id;
          claimedJournalIds.add(matched.id);
        }
      }
    }

    // Third pass: synthesize cards for nested depth-2+ (or newly created) Handouts visible to user
    const hubApp = typeof game !== "undefined" ? game?.coriaHubMenu ?? null : null;
    const isEditingMode = Boolean(hubApp?._isEditingMode);

    for (const entry of allJournals) {
      if (!entry.id || claimedJournalIds.has(entry.id)) continue;
      if (!isHandoutVisibleToUser(entry, user)) continue;
      const syntheticCard = this._createSyntheticCard(
        entry,
        wrapper,
        user,
        isEditingMode
      );
      claimedJournalIds.add(entry.id);
      activeCards.push(syntheticCard);
    }

    // Sync edit-portrait button on synthetic cards & quick move-category button on all cards in GM Edit Mode
    const isGM = Boolean(user?.isGM);
    for (const cardEl of activeCards) {
      if (cardEl.dataset.coriaSynthetic === "1") {
        const existingBtn = cardEl.querySelector(".edit-portrait-btn");
        if (isGM && isEditingMode && !existingBtn) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "edit-portrait-btn";
          btn.title = "Editar Retrato";
          btn.innerHTML = '<i class="fas fa-crop-alt"></i>';
          cardEl.appendChild(btn);
        } else if ((!isGM || !isEditingMode) && existingBtn) {
          existingBtn.remove();
        }
      }

      const journalId = cardEl.dataset.coriaJournalId || "";
      const matchedJournal = journalId ? journalById.get(journalId) || null : null;
      const existingMoveBtn = cardEl.querySelector(`.${CARD_MOVE_BTN_CLASS}`);

      if (isGM && isEditingMode && matchedJournal) {
        if (!existingMoveBtn) {
          const moveBtn = document.createElement("button");
          moveBtn.type = "button";
          moveBtn.className = CARD_MOVE_BTN_CLASS;
          moveBtn.title = "Alterar categoria";
          moveBtn.setAttribute("aria-label", `Alterar categoria de ${matchedJournal.name}`);
          moveBtn.innerHTML = '<i class="fas fa-folder-open" aria-hidden="true"></i>';
          moveBtn.addEventListener("click", (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (typeof event.stopImmediatePropagation === "function") {
              event.stopImmediatePropagation();
            }
            const liveDoc =
              (typeof game !== "undefined" && game?.journal?.get?.(journalId)) || matchedJournal;
            this.openMoveHandoutDialog(liveDoc);
          });
          cardEl.appendChild(moveBtn);
        }
      } else if (existingMoveBtn) {
        existingMoveBtn.remove();
      }
    }

    return activeCards.map((cardEl) =>
      this._buildCardRecord(cardEl, journalById, mainFolder, foldersCollection)
    );
  }

  /**
   * Create a native-styled `.compendium-card` for depth-2+ Foundry `JournalEntry`
   * handouts skipped by `coria-hub` v1.1.2's depth-1 folder loop.
   */
  static _createSyntheticCard(entry, wrapper, user, isEditingMode) {
    const isGM = Boolean(user?.isGM);
    const pagesContents = entry.pages?.contents || Array.from(entry.pages || []);
    const imgPage = pagesContents.find((p) => p && p.type === "image");
    const isImageHidden =
      typeof entry.getFlag === "function"
        ? Boolean(entry.getFlag("coria-hub", "hide-image"))
        : Boolean(entry.flags?.["coria-hub"]?.["hide-image"]);

    let rawImg = !isGM && isImageHidden ? "" : imgPage?.src || "";
    const fallbackImg =
      rawImg && rawImg !== "icons/svg/mystery-man.svg" ? rawImg : DEFAULT_BOOK_ICON;

    const getFlagVal = (key, fallback) => {
      const fromPage =
        typeof imgPage?.getFlag === "function" ? imgPage.getFlag("coria-hub", key) : undefined;
      if (fromPage !== undefined && fromPage !== null) return fromPage;
      const fromEntry =
        typeof entry.getFlag === "function" ? entry.getFlag("coria-hub", key) : undefined;
      return fromEntry !== undefined && fromEntry !== null ? fromEntry : fallback;
    };

    const posX = Math.max(0, Math.min(100, Number(getFlagVal("card-pos-x", 50))));
    const posY = Math.max(0, Math.min(100, Number(getFlagVal("card-pos-y", 50))));
    const zoom = Math.max(1.0, Math.min(4.0, Number(getFlagVal("card-zoom", 1))));
    const bgSize =
      fallbackImg === DEFAULT_BOOK_ICON
        ? "contain"
        : zoom > 1
          ? `${zoom * 100}%`
          : "cover";

    const cardEl = document.createElement("div");
    cardEl.className = "compendium-card";
    cardEl.dataset.coriaSynthetic = "1";
    cardEl.dataset.coriaJournalId = entry.id || "";

    const bgEl = document.createElement("div");
    bgEl.className = "comp-card-bg";
    bgEl.style.backgroundImage = `url('${escapeStyleUrl(fallbackImg)}')`;
    bgEl.style.backgroundSize = bgSize;
    bgEl.style.backgroundRepeat = "no-repeat";
    bgEl.style.setProperty("--pos-x", `${posX}%`);
    bgEl.style.setProperty("--pos-y", `${posY}%`);
    bgEl.style.setProperty("--zoom", String(zoom));

    const infoEl = document.createElement("div");
    infoEl.className = "comp-card-info";
    const h4 = document.createElement("h4");
    h4.textContent = String(entry.name || "");
    infoEl.appendChild(h4);

    cardEl.appendChild(bgEl);
    cardEl.appendChild(infoEl);

    if (isGM && isEditingMode) {
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "edit-portrait-btn";
      editBtn.title = "Editar Retrato";
      editBtn.innerHTML = '<i class="fas fa-crop-alt"></i>';
      cardEl.appendChild(editBtn);
    }

    cardEl.addEventListener("click", (event) => {
      const hubApp = typeof game !== "undefined" ? game?.coriaHubMenu ?? null : null;
      const target = event.target;
      if (typeof Element !== "undefined" && target instanceof Element) {
        if (target.closest(`.${CARD_MOVE_BTN_CLASS}`)) {
          return;
        }
        if (target.closest(".edit-portrait-btn")) {
          event.stopPropagation();
          if (hubApp && typeof hubApp._showPortraitCropDialog === "function") {
            hubApp._showPortraitCropDialog(
              entry,
              "journal",
              fallbackImg,
              posX,
              posY,
              zoom,
              null
            );
          }
          return;
        }
      }

      this._activeModalJournalId = entry.id || "";
      if (hubApp && typeof hubApp._showDetailModal === "function") {
        const htmlArg =
          typeof globalThis.$ === "function"
            ? globalThis.$(hubApp.element || wrapper)
            : hubApp.element || wrapper;
        hubApp._showDetailModal(htmlArg, entry, "journal", "handouts");
      } else {
        entry.sheet?.render?.(true);
      }
    });

    return cardEl;
  }

  static _extractCardTitle(cardEl) {
    const titleEl = cardEl.querySelector(
      ".comp-card-info h4, .comp-card-info h3, h4, h3, .title, .name, figcaption"
    );
    const img = cardEl.querySelector("img");
    const rawTitle =
      cardEl.dataset?.title ||
      cardEl.dataset?.name ||
      cardEl.dataset?.label ||
      titleEl?.textContent ||
      img?.getAttribute("alt") ||
      cardEl.getAttribute("title") ||
      "";
    return safeDecodePathSegment(String(rawTitle).trim()).trim();
  }

  /**
   * Build a pure handout record from a rendered `.compendium-card` and its matched Foundry JournalEntry.
   */
  static _buildCardRecord(cardEl, journalById, mainFolder, foldersCollection) {
    const rawId =
      cardEl.dataset?.coriaJournalId ||
      cardEl.dataset?.journalId ||
      cardEl.dataset?.entryId ||
      cardEl.dataset?.documentId ||
      cardEl.dataset?.id ||
      cardEl.dataset?.handoutId ||
      "";
    const rawUuid = cardEl.dataset?.uuid || cardEl.dataset?.journalUuid || "";

    let journalEntry = (rawId && journalById.get(rawId)) || null;
    if (!journalEntry && typeof game !== "undefined" && game?.journal) {
      if (rawId && typeof game.journal.get === "function") {
        journalEntry = game.journal.get(rawId) || null;
      }
      if (!journalEntry && rawUuid && rawUuid.startsWith("JournalEntry.")) {
        const uuidId = rawUuid.split(".")[1];
        if (uuidId && typeof game.journal.get === "function") {
          journalEntry = game.journal.get(uuidId) || null;
        }
      }
    }

    const bgEl = cardEl.querySelector(".comp-card-bg");
    const imgEl = cardEl.querySelector("img");
    const journalImg =
      journalEntry?.pages?.contents?.find?.((p) => p && p.type === "image")?.src || "";
    const rawAssetPath =
      cardEl.dataset?.path ||
      cardEl.dataset?.src ||
      cardEl.dataset?.img ||
      cardEl.dataset?.image ||
      cardEl.dataset?.url ||
      cardEl.dataset?.file ||
      journalImg ||
      extractBackgroundUrl(bgEl) ||
      imgEl?.getAttribute("data-src") ||
      imgEl?.getAttribute("data-path") ||
      imgEl?.getAttribute("src") ||
      "";

    const domTitle = this._extractCardTitle(cardEl);
    const decodedTitle = safeDecodePathSegment(
      String(journalEntry?.name || domTitle).trim()
    ).trim();

    if (cardEl.dataset.coriaSynthetic === "1" && journalEntry?.name) {
      const h4 = cardEl.querySelector(".comp-card-info h4");
      if (h4 && h4.textContent !== journalEntry.name) {
        h4.textContent = journalEntry.name;
      }
    }

    const nativeGroup = cardEl.dataset?.coriaNativeGroup || "";
    const usableNativeGroup =
      nativeGroup && normalizeSearchText(nativeGroup) !== "outros" ? nativeGroup : "";

    const explicitFolder =
      cardEl.dataset?.folderName ||
      cardEl.dataset?.folderPath ||
      cardEl.dataset?.explicitFolder ||
      cardEl.dataset?.groupName ||
      (!journalEntry ? usableNativeGroup : "") ||
      "";

    const isDirectRootJournal =
      Boolean(journalEntry) &&
      Boolean(mainFolder) &&
      (journalEntry.folder?.id || journalEntry.folder?._id || journalEntry.folder) ===
        mainFolder.id;

    const effectivePath =
      isDirectRootJournal && !HANDOUTS_SUBFOLDER_PATH_RE.test(rawAssetPath)
        ? ""
        : rawAssetPath;

    const hiddenAttr =
      cardEl.dataset?.visible === "false" ||
      cardEl.dataset?.hidden === "true" ||
      cardEl.dataset?.secret === "true" ||
      cardEl.dataset?.gmOnly === "true" ||
      cardEl.dataset?.gm_only === "true" ||
      cardEl.classList.contains("gm-only") ||
      cardEl.classList.contains("is-hidden") ||
      cardEl.classList.contains("hidden-from-players");

    const sortAttr = Number(cardEl.dataset?.sort);

    const record = {
      cardEl,
      id: rawId || rawUuid || journalEntry?.id || "",
      title: decodedTitle,
      name: decodedTitle,
      path: effectivePath,
      folderName: explicitFolder || undefined,
      folder: cardEl.dataset?.folder || journalEntry?.folder || undefined,
      journalEntry: journalEntry || undefined,
      documentName: journalEntry ? "JournalEntry" : undefined,
      visible: cardEl.dataset?.visible === "false" ? false : undefined,
      hidden: hiddenAttr || undefined,
      visibility: cardEl.dataset?.visibility || undefined,
      sort: Number.isFinite(sortAttr) ? sortAttr : journalEntry?.sort
    };

    this._cardMetaCache.set(cardEl, {
      folder: resolveHandoutFolderName(record, {
        foldersCollection,
        defaultFolderName: DEFAULT_HANDOUT_CATEGORY,
        stripRootFolderName: HANDOUTS_ROOT_FOLDER_NAME
      }),
      normalizedTitle: normalizeSearchText(decodedTitle)
    });

    return record;
  }

  // ---------------------------------------------------------------------------
  // Unified Toolbar Rendering & GM Controls Adoption
  // ---------------------------------------------------------------------------

  /**
   * Inject the unified search + actions toolbar once at the top of `#journal-grid-wrapper`.
   * Adopts native `.coria-edit-mode-btn` (preserving its jQuery handler) and adds the
   * direct GM `Nova Categoria` button in Edit Mode. Never recreates `<input>` so typing focus persists.
   */
  static _ensureToolbar(handoutsView, gmControlsRow, user, isEditingMode) {
    let toolbar = handoutsView.querySelector(`#${TOOLBAR_ID}`);
    if (!toolbar) {
      toolbar = document.createElement("div");
      toolbar.id = TOOLBAR_ID;
      toolbar.className = "coria-hub-handouts-toolbar";
      toolbar.innerHTML = `
        <div class="coria-handouts-search-box">
          <i class="fas fa-search coria-handouts-search-icon" aria-hidden="true"></i>
          <input
            type="text"
            class="coria-handouts-search-input"
            placeholder="Pesquisar handouts por pasta ou título..."
            aria-label="Pesquisar handouts por pasta ou título"
            autocomplete="off"
            spellcheck="false"
          />
          <button
            type="button"
            class="coria-handouts-search-clear"
            title="Limpar pesquisa (Esc)"
            aria-label="Limpar pesquisa"
            hidden
          >
            <i class="fas fa-times" aria-hidden="true"></i>
          </button>
        </div>
        <div class="coria-handouts-toolbar-actions">
          <span class="coria-handouts-total-badge" aria-live="polite"></span>
          <div class="coria-handouts-toolbar-gm-slot" hidden>
            <button
              type="button"
              class="coria-handouts-add-btn coria-handouts-add-cat-btn"
              data-action="create-category"
              title="Criar nova categoria"
              aria-label="Criar nova categoria"
              hidden
            >
              <i class="fas fa-folder-plus" aria-hidden="true"></i> Nova Categoria
            </button>
          </div>
        </div>
      `;

      handoutsView.prepend(toolbar);

      const input = toolbar.querySelector(".coria-handouts-search-input");
      const clearBtn = toolbar.querySelector(".coria-handouts-search-clear");
      const addCatBtn = toolbar.querySelector(".coria-handouts-add-btn");

      input.addEventListener("input", () => {
        this._searchQuery = input.value;
        this.enhanceNow();
      });

      input.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        if (input.value !== "") {
          event.preventDefault();
          event.stopPropagation();
          if (typeof event.stopImmediatePropagation === "function") {
            event.stopImmediatePropagation();
          }
          input.value = "";
          this._searchQuery = "";
          this.enhanceNow();
        } else {
          input.blur?.();
        }
      });

      clearBtn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        input.value = "";
        this._searchQuery = "";
        this.enhanceNow();
        input.focus();
      });

      if (addCatBtn) {
        addCatBtn.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          this.openCreateCategoryDialog();
        });
      }
    }

    this._syncToolbarGmControls(toolbar, gmControlsRow, user, isEditingMode);

    const input = toolbar.querySelector(".coria-handouts-search-input");
    if (input && document.activeElement !== input && input.value !== this._searchQuery) {
      input.value = this._searchQuery;
    }

    return input;
  }

  static _syncToolbarGmControls(toolbar, gmControlsRow, user, isEditingMode) {
    const isGM = Boolean(user?.isGM);
    const gmSlot = toolbar.querySelector(".coria-handouts-toolbar-gm-slot");
    const addBtn = toolbar.querySelector(".coria-handouts-add-btn");
    if (!gmSlot) return;

    if (!isGM) {
      gmSlot.hidden = true;
      if (addBtn) addBtn.hidden = true;
      const strayEdit = gmSlot.querySelector(".coria-edit-mode-btn");
      strayEdit?.remove();
      if (gmControlsRow) {
        gmControlsRow.classList.add(ORIGINAL_GRID_HIDDEN_CLASS);
      }
      return;
    }

    gmSlot.hidden = false;
    if (addBtn) {
      addBtn.hidden = !isEditingMode;
    }

    // Adopt native Editar / Concluir button into our unified toolbar (preserves jQuery handler)
    let adoptedEditBtn = gmSlot.querySelector(".coria-edit-mode-btn");
    if (!adoptedEditBtn && gmControlsRow) {
      const nativeEditBtn = gmControlsRow.querySelector(".coria-edit-mode-btn");
      if (nativeEditBtn) {
        gmSlot.appendChild(nativeEditBtn);
        adoptedEditBtn = nativeEditBtn;
      }
    }

    if (adoptedEditBtn) {
      adoptedEditBtn.classList.toggle("is-editing", Boolean(isEditingMode));
    }

    // Hide the now-redundant floating row above the toolbar
    if (gmControlsRow) {
      gmControlsRow.classList.add(ORIGINAL_GRID_HIDDEN_CLASS);
    }
  }

  static _updateToolbarMeta(handoutsView, totalCount, query) {
    const toolbar = handoutsView.querySelector(`#${TOOLBAR_ID}`);
    if (!toolbar) return;

    const clearBtn = toolbar.querySelector(".coria-handouts-search-clear");
    if (clearBtn) {
      clearBtn.hidden = !query;
    }

    const badge = toolbar.querySelector(".coria-handouts-total-badge");
    if (badge) {
      badge.textContent =
        totalCount === 1 ? "1 handout" : `${totalCount} handouts`;
    }
  }

  // ---------------------------------------------------------------------------
  // Grouped Category Sections Rendering
  // ---------------------------------------------------------------------------

  static _renderGroupedSections(
    handoutsView,
    allRecords,
    grouped,
    query,
    user,
    mainFolder,
    gmControlsRow,
    isEditingMode
  ) {
    let hiddenPool = handoutsView.querySelector(`.${HIDDEN_POOL_CLASS}`);
    if (!hiddenPool) {
      hiddenPool = document.createElement("div");
      hiddenPool.className = HIDDEN_POOL_CLASS;
      hiddenPool.hidden = true;
      hiddenPool.setAttribute("aria-hidden", "true");
      handoutsView.appendChild(hiddenPool);
    }

    let foldersRoot = handoutsView.querySelector(`.${FOLDERS_ROOT_CLASS}`);
    if (!foldersRoot) {
      foldersRoot = document.createElement("div");
      foldersRoot.className = FOLDERS_ROOT_CLASS;
      const toolbar = handoutsView.querySelector(`#${TOOLBAR_ID}`);
      if (toolbar && toolbar.nextSibling) {
        handoutsView.insertBefore(foldersRoot, toolbar.nextSibling);
      } else {
        handoutsView.appendChild(foldersRoot);
      }
    }

    // Hide native grids, native headers, native empty message, and adopted gmControlsRow
    for (const child of Array.from(handoutsView.children)) {
      if (this._isOwnUiElement(child)) continue;
      if (
        (gmControlsRow && child === gmControlsRow) ||
        child.classList.contains("compendium-grid") ||
        child.classList.contains("compendium-group-header-wrapper") ||
        child.textContent?.includes("Não há nenhum registro no momento")
      ) {
        child.classList.add(ORIGINAL_GRID_HIDDEN_CLASS);
      }
    }

    const visibleCardSet = new Set();
    for (const folder of grouped.folders) {
      for (const item of folder.items) {
        if (item.cardEl) visibleCardSet.add(item.cardEl);
      }
    }

    // Move filtered-out or unauthorized cards into hiddenPool without destroying listeners
    for (const rec of allRecords) {
      const cardEl = rec.cardEl;
      if (!cardEl) continue;
      if (!visibleCardSet.has(cardEl)) {
        if (!isHandoutVisibleToUser(rec, user)) {
          cardEl.style.display = "none";
          cardEl.setAttribute("aria-hidden", "true");
        }
        if (cardEl.parentElement !== hiddenPool) {
          hiddenPool.appendChild(cardEl);
        }
      } else {
        if (cardEl.style.display === "none") {
          cardEl.style.display = "";
        }
        cardEl.removeAttribute("aria-hidden");
      }
    }

    const isGM = Boolean(user?.isGM);
    const fragment = document.createDocumentFragment();

    for (const folder of grouped.folders) {
      // Defensive guard: never render empty categories for non-GM users
      if (folder.isEmpty && !isGM) continue;

      const sectionEl = document.createElement("section");
      sectionEl.className = folder.isEmpty
        ? `${FOLDER_SECTION_CLASS} is-empty`
        : FOLDER_SECTION_CLASS;
      sectionEl.dataset.folderName = folder.name;
      if (folder.isEmpty) {
        sectionEl.dataset.emptyCategory = "1";
      }

      const headerWrap = document.createElement("div");
      headerWrap.className = "compendium-group-header-wrapper";

      const titleWrap = document.createElement("div");
      titleWrap.className = "coria-handouts-folder-title-wrap";

      const iconEl = document.createElement("i");
      iconEl.className = folder.isEmpty
        ? "fas fa-folder coria-handouts-folder-icon"
        : "fas fa-folder-open coria-handouts-folder-icon";
      iconEl.setAttribute("aria-hidden", "true");

      const titleEl = document.createElement("h3");
      titleEl.className = "compendium-group-header";
      titleEl.textContent = folder.name;

      titleWrap.appendChild(iconEl);
      titleWrap.appendChild(titleEl);

      if (isGM && folder.isEmpty) {
        const emptyBadge = document.createElement("span");
        emptyBadge.className = "coria-handouts-empty-cat-badge";
        emptyBadge.title = "Categoria vazia — visível apenas para o Mestre";
        emptyBadge.innerHTML =
          '<i class="fas fa-eye-slash" aria-hidden="true"></i> Vazia · Só Mestre';
        titleWrap.appendChild(emptyBadge);
      }

      const rightWrap = document.createElement("div");
      rightWrap.className = "coria-handouts-folder-right";

      const countEl = document.createElement("span");
      countEl.className = "coria-handouts-folder-count";
      countEl.textContent = String(folder.count);
      countEl.title = `${folder.count} ${folder.count === 1 ? "handout" : "handouts"}`;
      rightWrap.appendChild(countEl);

      // Category header Edit Mode controls (GM only):
      // - Every category (including 'Geral') gets '+ Handout' to add directly into that category
      // - Rename & Delete are strictly restricted to custom categories ('Geral' is always protected!)
      if (isGM && isEditingMode) {
        const actionsWrap = document.createElement("div");
        actionsWrap.className = "coria-handouts-cat-actions";

        const quickAddBtn = document.createElement("button");
        quickAddBtn.type = "button";
        quickAddBtn.className = "coria-handouts-cat-add-btn";
        quickAddBtn.dataset.action = "add-handout-in-category";
        quickAddBtn.dataset.categoryName = folder.name;
        quickAddBtn.title = `Novo handout em "${folder.name}"`;
        quickAddBtn.setAttribute("aria-label", `Novo handout em ${folder.name}`);
        quickAddBtn.innerHTML = '<i class="fas fa-plus" aria-hidden="true"></i> Handout';
        quickAddBtn.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          this.openCreateHandoutDialog({ defaultCategory: folder.name });
        });
        actionsWrap.appendChild(quickAddBtn);

        if (folder.canManage && !isProtectedCategoryName(folder.name)) {
          const renameBtn = document.createElement("button");
          renameBtn.type = "button";
          renameBtn.className = "coria-handouts-cat-btn coria-handouts-cat-rename";
          renameBtn.dataset.action = "rename-category";
          renameBtn.dataset.categoryName = folder.name;
          renameBtn.title = `Renomear categoria "${folder.name}"`;
          renameBtn.setAttribute("aria-label", `Renomear categoria ${folder.name}`);
          renameBtn.innerHTML = '<i class="fas fa-pen" aria-hidden="true"></i>';
          renameBtn.addEventListener("click", (event) => {
            event.preventDefault();
            event.stopPropagation();
            this.openRenameCategoryDialog(folder.name);
          });

          const deleteBtn = document.createElement("button");
          deleteBtn.type = "button";
          deleteBtn.className = "coria-handouts-cat-btn coria-handouts-cat-delete";
          deleteBtn.dataset.action = "delete-category";
          deleteBtn.dataset.categoryName = folder.name;
          deleteBtn.title = `Excluir categoria "${folder.name}"`;
          deleteBtn.setAttribute("aria-label", `Excluir categoria ${folder.name}`);
          deleteBtn.innerHTML = '<i class="fas fa-trash" aria-hidden="true"></i>';
          deleteBtn.addEventListener("click", (event) => {
            event.preventDefault();
            event.stopPropagation();
            this.openDeleteCategoryDialog(folder.name);
          });

          actionsWrap.appendChild(renameBtn);
          actionsWrap.appendChild(deleteBtn);
        }

        rightWrap.appendChild(actionsWrap);
      }

      headerWrap.appendChild(titleWrap);
      headerWrap.appendChild(rightWrap);
      sectionEl.appendChild(headerWrap);

      if (folder.isEmpty) {
        const placeholder = document.createElement("div");
        placeholder.className = "coria-handouts-cat-empty-placeholder";
        placeholder.textContent =
          "Nenhum handout nesta categoria ainda. Ela permanecerá oculta para os jogadores até receber um handout visível.";
        sectionEl.appendChild(placeholder);
      } else {
        const gridEl = document.createElement("div");
        gridEl.className = "compendium-grid";
        for (const item of folder.items) {
          if (item.cardEl) {
            gridEl.appendChild(item.cardEl);
          }
        }
        sectionEl.appendChild(gridEl);
      }

      fragment.appendChild(sectionEl);
    }

    if (grouped.folders.length === 0) {
      const emptyEl = document.createElement("div");
      emptyEl.className = EMPTY_STATE_CLASS;
      const trimmed = String(query || "").trim();

      const emptyIcon = document.createElement("i");
      emptyIcon.className = "fas fa-scroll coria-handouts-empty-icon";
      emptyIcon.setAttribute("aria-hidden", "true");

      const emptyText = document.createElement("p");
      emptyText.className = "coria-handouts-empty-text";
      emptyText.textContent = trimmed
        ? `Nenhum handout encontrado para "${trimmed}".`
        : "Nenhum handout disponível no momento.";

      emptyEl.appendChild(emptyIcon);
      emptyEl.appendChild(emptyText);

      if (!trimmed && isGM && isEditingMode) {
        const emptyAddBtn = document.createElement("button");
        emptyAddBtn.type = "button";
        emptyAddBtn.className = "coria-handouts-cat-add-btn coria-handouts-empty-add-btn";
        emptyAddBtn.dataset.action = "add-handout-in-category";
        emptyAddBtn.dataset.categoryName = DEFAULT_HANDOUT_CATEGORY;
        emptyAddBtn.innerHTML = '<i class="fas fa-plus" aria-hidden="true"></i> Novo Handout';
        emptyAddBtn.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          this.openCreateHandoutDialog({ defaultCategory: DEFAULT_HANDOUT_CATEGORY });
        });
        emptyEl.appendChild(emptyAddBtn);
      }

      fragment.appendChild(emptyEl);
    }

    foldersRoot.replaceChildren(fragment);
  }

  // ---------------------------------------------------------------------------
  // Detail Modal Category Bar (`#coria-detail-modal.active.handout-management`)
  // ---------------------------------------------------------------------------

  static _resolveActiveModalHandout(wrapper, mainFolder, foldersCollection) {
    const allJournals = this._getAllHandoutJournals(mainFolder, foldersCollection);
    if (allJournals.length === 0) return null;

    const modalTitleEl = wrapper.querySelector(`#${DETAIL_MODAL_ID} #modal-title`);
    const modalTitle = String(modalTitleEl?.textContent || "").trim();
    const normTitle = normalizeSearchText(modalTitle);

    if (this._activeModalJournalId) {
      const byId = allJournals.find((j) => j.id === this._activeModalJournalId);
      if (byId) {
        const isEditingTitle = modalTitleEl?.getAttribute?.("contenteditable") === "true";
        if (isEditingTitle || !normTitle || normalizeSearchText(byId.name) === normTitle) {
          return byId;
        }
      }
    }

    if (normTitle) {
      return allJournals.find((j) => normalizeSearchText(j.name) === normTitle) || null;
    }

    return null;
  }

  static _syncDetailModalCategoryControl(wrapper, user, foldersCollection, mainFolder) {
    const modal = wrapper.querySelector(`#${DETAIL_MODAL_ID}`);
    if (!modal) return;

    const existingRow = modal.querySelector(`.${MODAL_CATEGORY_ROW_CLASS}`);
    const isActiveHandoutModal =
      modal.classList.contains("active") && modal.classList.contains("handout-management");

    if (!isActiveHandoutModal) {
      existingRow?.remove();
      return;
    }

    const journalEntry = this._resolveActiveModalHandout(wrapper, mainFolder, foldersCollection);
    if (!journalEntry) {
      existingRow?.remove();
      return;
    }

    const modalData = modal.querySelector(".modal-data");
    const modalTags = modal.querySelector("#modal-tags");
    if (!modalData) return;

    const isGM = Boolean(user?.isGM);
    const currentCategory = resolveHandoutFolderName(
      {
        journalEntry,
        documentName: "JournalEntry",
        folder: journalEntry.folder,
        path: journalEntry.pages?.contents?.find?.((p) => p?.type === "image")?.src || ""
      },
      {
        foldersCollection,
        defaultFolderName: DEFAULT_HANDOUT_CATEGORY,
        stripRootFolderName: HANDOUTS_ROOT_FOLDER_NAME
      }
    );

    const options = this._getAllExistingCategoryOptions(
      mainFolder,
      foldersCollection,
      currentCategory
    );
    const signature = `${isGM ? "gm" : "player"}|${journalEntry.id}|${currentCategory}|${options.map((o) => o.name).join("\u001f")}`;

    if (existingRow && existingRow.dataset.coriaSignature === signature) {
      return;
    }

    existingRow?.remove();

    const row = document.createElement("div");
    row.className = MODAL_CATEGORY_ROW_CLASS;
    row.dataset.coriaSignature = signature;
    row.dataset.journalId = journalEntry.id || "";

    const label = document.createElement("span");
    label.className = "coria-handout-modal-category-label";
    label.innerHTML = '<i class="fas fa-folder-open" aria-hidden="true"></i> Categoria:';
    row.appendChild(label);

    if (isGM) {
      const select = document.createElement("select");
      select.className = "coria-handout-modal-category-select";
      select.setAttribute("aria-label", "Categoria do handout");

      const currentKey = normalizeCategoryKey(currentCategory);
      for (const opt of options) {
        const optEl = document.createElement("option");
        optEl.value = opt.value;
        optEl.textContent = opt.name;
        if (normalizeCategoryKey(opt.value) === currentKey) {
          optEl.selected = true;
        }
        select.appendChild(optEl);
      }

      const status = document.createElement("span");
      status.className = "coria-handout-modal-category-status";
      status.hidden = true;
      status.textContent = "Salvo";

      select.addEventListener("change", async () => {
        const chosen = select.value;
        const liveDoc =
          (typeof game !== "undefined" && game?.journal?.get?.(journalEntry.id)) || journalEntry;
        select.disabled = true;
        try {
          const result = await this.moveHandoutToCategory(liveDoc, chosen);
          if (result?.ok) {
            status.textContent = `Movido para ${result.category}`;
            status.hidden = false;
            setTimeout(() => {
              status.hidden = true;
            }, 2200);
          }
        } finally {
          select.disabled = false;
        }
      });

      row.appendChild(select);
      row.appendChild(status);
    } else {
      const pill = document.createElement("span");
      pill.className = "coria-handout-modal-category-pill";
      pill.textContent = currentCategory;
      row.appendChild(pill);
    }

    if (modalTags && modalTags.parentElement === modalData) {
      modalData.insertBefore(row, modalTags);
    } else {
      modalData.appendChild(row);
    }
  }

  // ---------------------------------------------------------------------------
  // GM Category & Handout CRUD Operations (Persisted in Foundry World)
  // ---------------------------------------------------------------------------

  static async _ensureHandoutsMainFolder() {
    const foldersCollection = typeof game !== "undefined" ? game?.folders ?? null : null;
    let mainFolder = this._findHandoutsRootFolder(foldersCollection);
    if (mainFolder) return mainFolder;
    if (typeof Folder?.create === "function") {
      mainFolder = await Folder.create({
        name: HANDOUTS_ROOT_FOLDER_NAME,
        type: "JournalEntry"
      });
    }
    return mainFolder || null;
  }

  static async _ensureCategoryFolder(categoryName, mainFolder) {
    const cleanName = normalizeCategoryName(categoryName);
    if (!cleanName || isProtectedCategoryName(cleanName)) return mainFolder;

    const foldersCollection = typeof game !== "undefined" ? game?.folders ?? null : null;
    const existing = this._findFolderByCategoryName(cleanName, mainFolder, foldersCollection);
    if (existing) return existing;

    if (typeof Folder?.create !== "function" || !mainFolder) return null;

    // Support legacy nested paths ("Parent / Child") cleanly if selected
    const segments = cleanName
      .split("/")
      .map((s) => s.trim())
      .filter(Boolean);

    let parentFolder = mainFolder;
    for (const seg of segments) {
      const segKey = normalizeCategoryKey(seg);
      const currentFolders = getFoldersArray(game?.folders);
      let child = currentFolders.find((f) => {
        if (!f || f.type !== "JournalEntry") return false;
        const fParentId = typeof f.folder === "object" ? f.folder?.id || f.folder?._id : f.folder;
        return fParentId === parentFolder.id && normalizeCategoryKey(f.name) === segKey;
      });
      if (!child) {
        child = await Folder.create({
          name: seg,
          type: "JournalEntry",
          folder: parentFolder.id
        });
      }
      parentFolder = child;
    }

    return parentFolder;
  }

  static _refreshCoriaHubHandouts(options = {}) {
    const { resetEditMode = false } = options || {};
    const hubApp = typeof game !== "undefined" ? game?.coriaHubMenu ?? null : null;
    if (hubApp && hubApp.element && typeof hubApp._renderJournalCategory === "function") {
      const htmlArg =
        typeof globalThis.$ === "function" ? globalThis.$(hubApp.element) : hubApp.element;
      if (resetEditMode && typeof hubApp._resetEditMode === "function") {
        hubApp._resetEditMode(htmlArg);
      }
      const wrapper = this._getWrapper();
      if (wrapper && this._findActiveHandoutsContainer(wrapper)) {
        hubApp._renderJournalCategory(htmlArg, "handouts");
      }
    }
    this.scheduleEnhance();
  }

  /**
   * Create and persist a new custom category (GM only).
   */
  static async createCategory(rawName) {
    if (typeof game === "undefined" || !game?.user?.isGM) {
      return { ok: false, reason: "forbidden", message: "Apenas o Mestre pode criar categorias." };
    }

    const foldersCollection = game.folders ?? null;
    const mainFolder = await this._ensureHandoutsMainFolder();
    const existingNames = this._getAllExistingCategoryNames(mainFolder, foldersCollection);
    const check = validateCategoryName(rawName, existingNames, {
      defaultFolderName: DEFAULT_HANDOUT_CATEGORY
    });

    if (!check.valid) {
      return { ok: false, reason: check.reason, message: check.message };
    }

    let createdFolder = null;
    if (mainFolder && typeof Folder?.create === "function") {
      createdFolder = await Folder.create({
        name: check.value,
        type: "JournalEntry",
        folder: mainFolder.id
      });
    }

    const persisted = this._readPersistedCategories();
    persisted.push({
      name: check.value,
      folderId: createdFolder?.id || null
    });
    await this._writePersistedCategories(persisted);

    if (typeof ui !== "undefined") {
      ui.notifications?.info?.(`Categoria "${check.value}" criada.`);
    }

    this._refreshCoriaHubHandouts();
    return { ok: true, name: check.value, folder: createdFolder };
  }

  /**
   * Rename an existing custom category and update all associated handouts (GM only).
   */
  static async renameCategory(oldCategoryName, rawNewName) {
    if (typeof game === "undefined" || !game?.user?.isGM) {
      return { ok: false, reason: "forbidden", message: "Apenas o Mestre pode renomear categorias." };
    }

    const oldClean = normalizeCategoryName(oldCategoryName);
    if (!oldClean || isProtectedCategoryName(oldClean)) {
      return {
        ok: false,
        reason: "protected",
        message: `A categoria padrão "${DEFAULT_HANDOUT_CATEGORY}" não pode ser renomeada.`
      };
    }

    const foldersCollection = game.folders ?? null;
    const mainFolder = await this._ensureHandoutsMainFolder();
    const existingNames = this._getAllExistingCategoryNames(mainFolder, foldersCollection);
    const check = validateCategoryName(rawNewName, existingNames, {
      currentName: oldClean,
      defaultFolderName: DEFAULT_HANDOUT_CATEGORY
    });

    if (!check.valid) {
      return { ok: false, reason: check.reason, message: check.message };
    }
    if (check.unchanged) {
      return { ok: true, oldName: oldClean, newName: check.value, unchanged: true };
    }

    const oldKey = normalizeCategoryKey(oldClean);
    let targetFolder = this._findFolderByCategoryName(oldClean, mainFolder, foldersCollection);

    if (targetFolder && typeof targetFolder.update === "function") {
      const parentRef = targetFolder.folder;
      const parentId = typeof parentRef === "object" ? parentRef?.id || parentRef?._id : parentRef;
      const updatePayload =
        mainFolder && parentId !== mainFolder.id
          ? { name: check.value, folder: mainFolder.id }
          : { name: check.value };
      await targetFolder.update(updatePayload);
    } else if (mainFolder && typeof Folder?.create === "function") {
      // Legacy asset-path or setting-only category -> materialize as real Foundry Folder
      targetFolder = await Folder.create({
        name: check.value,
        type: "JournalEntry",
        folder: mainFolder.id
      });
    }

    // Update any handouts resolved to oldClean (legacy asset-path / flag-assigned)
    const allJournals = this._getAllHandoutJournals(mainFolder, game.folders ?? foldersCollection);
    const updates = [];
    for (const entry of allJournals) {
      if (!entry?.id) continue;
      const explicitFlag =
        typeof entry.getFlag === "function"
          ? entry.getFlag(MODULE_ID, "handoutCategory")
          : entry.flags?.[MODULE_ID]?.handoutCategory;
      const resolved = resolveHandoutFolderName(
        {
          journalEntry: entry,
          documentName: "JournalEntry",
          folder: entry.folder,
          path: entry.pages?.contents?.find?.((p) => p?.type === "image")?.src || ""
        },
        {
          foldersCollection: game.folders ?? foldersCollection,
          defaultFolderName: DEFAULT_HANDOUT_CATEGORY,
          stripRootFolderName: HANDOUTS_ROOT_FOLDER_NAME
        }
      );

      const matchesOld =
        normalizeCategoryKey(resolved) === oldKey ||
        (explicitFlag && normalizeCategoryKey(explicitFlag) === oldKey);

      if (!matchesOld) continue;

      if (targetFolder?.id) {
        const entryFolderId =
          typeof entry.folder === "object" ? entry.folder?.id || entry.folder?._id : entry.folder;
        const needsFolderMove = entryFolderId !== targetFolder.id;
        const needsFlagClear = Boolean(explicitFlag);
        if (needsFolderMove || needsFlagClear) {
          const patch = { _id: entry.id };
          if (needsFolderMove) patch.folder = targetFolder.id;
          if (needsFlagClear) patch[`flags.${MODULE_ID}.-=handoutCategory`] = null;
          updates.push(patch);
        }
      } else {
        updates.push({
          _id: entry.id,
          [`flags.${MODULE_ID}.handoutCategory`]: check.value
        });
      }
    }

    await this._applyJournalUpdates(updates, allJournals);

    // Sync world setting registry
    const persisted = this._readPersistedCategories();
    let updatedSetting = false;
    const nextPersisted = persisted.map((item) => {
      if (
        normalizeCategoryKey(item.name) === oldKey ||
        (targetFolder?.id && item.folderId === targetFolder.id)
      ) {
        updatedSetting = true;
        return { name: check.value, folderId: targetFolder?.id || item.folderId || null };
      }
      return item;
    });
    if (!updatedSetting) {
      nextPersisted.push({ name: check.value, folderId: targetFolder?.id || null });
    }
    await this._writePersistedCategories(nextPersisted);

    if (typeof ui !== "undefined") {
      ui.notifications?.info?.(`Categoria renomeada para "${check.value}".`);
    }

    this._refreshCoriaHubHandouts();
    return {
      ok: true,
      oldName: oldClean,
      newName: check.value,
      folder: targetFolder,
      updatedHandouts: updates.length
    };
  }

  /**
   * Count handouts currently assigned to a category (including hidden/GM-only ones).
   */
  static _collectHandoutsInCategory(categoryName, mainFolder, foldersCollection) {
    const targetKey = normalizeCategoryKey(categoryName);
    if (!targetKey || !mainFolder) return [];

    const folderDoc = this._findFolderByCategoryName(categoryName, mainFolder, foldersCollection);
    const folderDocId = folderDoc?.id || folderDoc?._id || null;
    const allJournals = this._getAllHandoutJournals(mainFolder, foldersCollection);
    const matched = [];
    const seen = new Set();

    for (const entry of allJournals) {
      if (!entry?.id || seen.has(entry.id)) continue;

      const inTargetSubtree =
        Boolean(folderDocId) && isDescendantOfFolder(entry.folder, folderDocId, foldersCollection);
      const explicitFlag =
        typeof entry.getFlag === "function"
          ? entry.getFlag(MODULE_ID, "handoutCategory")
          : entry.flags?.[MODULE_ID]?.handoutCategory;
      const resolved = resolveHandoutFolderName(
        {
          journalEntry: entry,
          documentName: "JournalEntry",
          folder: entry.folder,
          path: entry.pages?.contents?.find?.((p) => p?.type === "image")?.src || ""
        },
        {
          foldersCollection,
          defaultFolderName: DEFAULT_HANDOUT_CATEGORY,
          stripRootFolderName: HANDOUTS_ROOT_FOLDER_NAME
        }
      );

      if (
        inTargetSubtree ||
        normalizeCategoryKey(resolved) === targetKey ||
        (explicitFlag && normalizeCategoryKey(explicitFlag) === targetKey)
      ) {
        seen.add(entry.id);
        matched.push(entry);
      }
    }

    return matched;
  }

  /**
   * Delete a custom category and transfer ALL of its handouts safely to 'Geral' (GM only).
   */
  static async deleteCategory(categoryName) {
    if (typeof game === "undefined" || !game?.user?.isGM) {
      return { ok: false, reason: "forbidden", message: "Apenas o Mestre pode excluir categorias." };
    }

    const cleanName = normalizeCategoryName(categoryName);
    if (!cleanName || isProtectedCategoryName(cleanName)) {
      return {
        ok: false,
        reason: "protected",
        message: `A categoria padrão "${DEFAULT_HANDOUT_CATEGORY}" não pode ser excluída.`
      };
    }

    const foldersCollection = game.folders ?? null;
    const mainFolder = await this._ensureHandoutsMainFolder();
    const targetKey = normalizeCategoryKey(cleanName);
    const folderDoc = this._findFolderByCategoryName(cleanName, mainFolder, foldersCollection);

    const affectedHandouts = this._collectHandoutsInCategory(
      cleanName,
      mainFolder,
      foldersCollection
    );

    // 1. Transfer ALL handouts to 'Geral' BEFORE deleting any folder (zero data loss)
    if (affectedHandouts.length > 0 && mainFolder) {
      const updates = affectedHandouts.map((entry) => ({
        _id: entry.id,
        folder: mainFolder.id,
        [`flags.${MODULE_ID}.handoutCategory`]: DEFAULT_HANDOUT_CATEGORY
      }));
      await this._applyJournalUpdates(updates, affectedHandouts);
    }

    // 2. Delete descendant folders deepest-first, then the category folder itself
    if (folderDoc) {
      const folderId = folderDoc.id || folderDoc._id;
      const allFolders = getFoldersArray(game.folders ?? foldersCollection);
      const descendants = allFolders.filter((f) => {
        const fId = f?.id || f?._id;
        return fId && fId !== folderId && isDescendantOfFolder(f, folderId, foldersCollection);
      });
      // Sort deepest-first by resolved path depth
      descendants.sort((a, b) => {
        const depthA = resolveJournalFolderPath({ folder: a }, foldersCollection).split(" / ").length;
        const depthB = resolveJournalFolderPath({ folder: b }, foldersCollection).split(" / ").length;
        return depthB - depthA;
      });
      for (const desc of descendants) {
        if (typeof desc.delete === "function") {
          await desc.delete();
        }
      }
      if (typeof folderDoc.delete === "function") {
        await folderDoc.delete();
      }
    }

    // 3. Remove from world setting registry
    const persisted = this._readPersistedCategories();
    const folderDocId = folderDoc?.id || folderDoc?._id || null;
    const nextPersisted = persisted.filter(
      (item) =>
        normalizeCategoryKey(item.name) !== targetKey &&
        (!folderDocId || item.folderId !== folderDocId)
    );
    await this._writePersistedCategories(nextPersisted);

    if (typeof ui !== "undefined") {
      const movedMsg =
        affectedHandouts.length > 0
          ? ` ${affectedHandouts.length} ${affectedHandouts.length === 1 ? "handout movido" : "handouts movidos"} para ${DEFAULT_HANDOUT_CATEGORY}.`
          : "";
      ui.notifications?.info?.(`Categoria "${cleanName}" excluída.${movedMsg}`);
    }

    this._refreshCoriaHubHandouts();
    return {
      ok: true,
      deleted: cleanName,
      movedCount: affectedHandouts.length
    };
  }

  /**
   * Move a handout to a target category ('Geral' or any custom/legacy category) (GM only).
   */
  static async moveHandoutToCategory(journalEntry, targetCategoryName) {
    if (typeof game === "undefined" || !game?.user?.isGM) {
      return { ok: false, reason: "forbidden", message: "Apenas o Mestre pode alterar categorias." };
    }
    if (!journalEntry || typeof journalEntry.update !== "function") {
      return { ok: false, reason: "invalid_document", message: "Handout inválido." };
    }

    const mainFolder = await this._ensureHandoutsMainFolder();
    if (!mainFolder) {
      return { ok: false, reason: "missing_root", message: "Pasta Handouts não encontrada." };
    }

    const cleanTarget = normalizeCategoryName(targetCategoryName) || DEFAULT_HANDOUT_CATEGORY;

    if (isProtectedCategoryName(cleanTarget)) {
      await journalEntry.update({
        folder: mainFolder.id,
        [`flags.${MODULE_ID}.handoutCategory`]: DEFAULT_HANDOUT_CATEGORY
      });
      if (typeof ui !== "undefined") {
        ui.notifications?.info?.(
          `Handout "${journalEntry.name}" movido para "${DEFAULT_HANDOUT_CATEGORY}".`
        );
      }
      this._refreshCoriaHubHandouts();
      return { ok: true, category: DEFAULT_HANDOUT_CATEGORY };
    }

    const targetFolder = await this._ensureCategoryFolder(cleanTarget, mainFolder);
    if (targetFolder?.id) {
      await journalEntry.update({
        folder: targetFolder.id,
        [`flags.${MODULE_ID}.-=handoutCategory`]: null
      });
    } else {
      await journalEntry.update({
        folder: mainFolder.id,
        [`flags.${MODULE_ID}.handoutCategory`]: cleanTarget
      });
    }

    if (typeof ui !== "undefined") {
      ui.notifications?.info?.(`Handout "${journalEntry.name}" movido para "${cleanTarget}".`);
    }

    this._refreshCoriaHubHandouts();
    return { ok: true, category: cleanTarget };
  }

  /**
   * Create a new handout directly in the chosen category (GM only).
   */
  static async createHandout({
    name,
    category = DEFAULT_HANDOUT_CATEGORY,
    handoutType = "image",
    img = "",
    extraImages = []
  } = {}) {
    if (typeof game === "undefined" || !game?.user?.isGM) {
      return { ok: false, reason: "forbidden", message: "Apenas o Mestre pode criar handouts." };
    }

    const cleanTitle = String(name ?? "").trim() || "Novo Handout";
    const cleanImg = String(img ?? "").trim();
    const type = handoutType === "text" ? "text" : "image";

    if (type === "image" && !cleanImg) {
      return {
        ok: false,
        reason: "missing_image",
        message: "Escolha uma imagem para o handout."
      };
    }

    const mainFolder = await this._ensureHandoutsMainFolder();
    if (!mainFolder) {
      return { ok: false, reason: "missing_root", message: "Pasta Handouts não encontrada." };
    }

    const cleanCategory = normalizeCategoryName(category) || DEFAULT_HANDOUT_CATEGORY;
    const isDefaultCat = isProtectedCategoryName(cleanCategory);

    let targetFolderId = mainFolder.id;
    const flags = { "coria-hub": { "handout-type": type } };

    if (isDefaultCat) {
      flags[MODULE_ID] = { handoutCategory: DEFAULT_HANDOUT_CATEGORY };
    } else {
      const catFolder = await this._ensureCategoryFolder(cleanCategory, mainFolder);
      if (catFolder?.id) {
        targetFolderId = catFolder.id;
      } else {
        flags[MODULE_ID] = { handoutCategory: cleanCategory };
      }
    }

    const pages = [];
    if (cleanImg) {
      pages.push({ name: "Imagem", type: "image", src: cleanImg, sort: 100000 });
    }
    if (type === "image" && Array.isArray(extraImages)) {
      extraImages
        .filter((entry) => entry && String(entry.src || "").trim())
        .forEach((entry, index) => {
          pages.push({
            name: String(entry.name || "").trim() || `Imagem ${index + 2}`,
            type: "image",
            src: String(entry.src).trim(),
            sort: (index + 2) * 100000
          });
        });
    }
    if (type !== "image") {
      pages.push({ name: "História", type: "text", text: { content: "" }, sort: 300000 });
    }

    if (typeof JournalEntry?.create !== "function") {
      return { ok: false, reason: "unavailable", message: "JournalEntry.create indisponível." };
    }

    const newItem = await JournalEntry.create({
      name: cleanTitle,
      folder: targetFolderId,
      pages,
      flags
    });

    this._refreshCoriaHubHandouts({ resetEditMode: true });

    const hubApp = typeof game !== "undefined" ? game?.coriaHubMenu ?? null : null;
    if (newItem && hubApp && hubApp.element && typeof hubApp._showDetailModal === "function") {
      this._activeModalJournalId = newItem.id || "";
      setTimeout(() => {
        try {
          const htmlArg =
            typeof globalThis.$ === "function" ? globalThis.$(hubApp.element) : hubApp.element;
          hubApp._showDetailModal(htmlArg, newItem, "journal", "handouts", null, type !== "image");
        } catch (_err) {
          // Ignore if hub closed before timeout
        }
      }, 350);
    }

    return { ok: true, journalEntry: newItem, category: isDefaultCat ? DEFAULT_HANDOUT_CATEGORY : cleanCategory };
  }

  static async _applyJournalUpdates(updates, fallbackDocs = []) {
    if (!Array.isArray(updates) || updates.length === 0) return;
    if (typeof JournalEntry !== "undefined" && typeof JournalEntry.updateDocuments === "function") {
      await JournalEntry.updateDocuments(updates);
      return;
    }
    const byId = new Map();
    for (const doc of fallbackDocs) {
      if (doc?.id) byId.set(doc.id, doc);
    }
    for (const patch of updates) {
      const doc = byId.get(patch._id) || game?.journal?.get?.(patch._id);
      if (doc && typeof doc.update === "function") {
        const { _id: _ignored, ...rest } = patch;
        await doc.update(rest);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // GM Dialogs (DialogV2 — Create/Rename/Delete Category, New/Move Handout)
  // ---------------------------------------------------------------------------

  /**
   * Dialog to create a new handout category with live inline validation.
   */
  static openCreateCategoryDialog() {
    if (typeof game === "undefined" || !game?.user?.isGM) return null;

    const foldersCollection = game.folders ?? null;
    const mainFolder = this._findHandoutsRootFolder(foldersCollection);
    const existingNames = this._getAllExistingCategoryNames(mainFolder, foldersCollection);

    const content = `
      <div class="coria-hd-form" id="coria-hd-create-cat-form">
        <div class="coria-hd-field">
          <label for="coria-hd-cat-name">Nome da categoria:</label>
          <input
            type="text"
            id="coria-hd-cat-name"
            name="categoryName"
            class="coria-hd-input"
            placeholder="Ex.: Cartas, Mapas, Pistas..."
            maxlength="80"
            autocomplete="off"
          />
        </div>
        <p class="coria-hd-form-error" role="alert" hidden></p>
        <p class="coria-hd-hint">Categorias sem handouts visíveis permanecem ocultas para os jogadores e aparecem apenas para o Mestre.</p>
      </div>
    `;

    let validatedName = "";
    const dialog = createV2Dialog(
      {
        title: "Nova Categoria de Handouts",
        content,
        buttons: {
          create: {
            icon: '<i class="fas fa-folder-plus"></i>',
            label: "Criar Categoria",
            default: true,
            callback: async (rootEl) => {
              const root = rootEl instanceof Element ? rootEl : rootEl?.[0];
              const raw = validatedName || root?.querySelector?.("#coria-hd-cat-name")?.value || "";
              const check = validateCategoryName(raw, existingNames, {
                defaultFolderName: DEFAULT_HANDOUT_CATEGORY
              });
              if (!check.valid) return;
              await this.createCategory(check.value);
            }
          },
          cancel: {
            icon: '<i class="fas fa-times"></i>',
            label: "Cancelar"
          }
        },
        default: "create",
        render: (el) => {
          raiseDialogAboveHub(el);
          const root = el instanceof Element ? el : el?.[0];
          if (!root) return;
          const hostForm = root.querySelector("form");
          const input = root.querySelector("#coria-hd-cat-name");
          const errorEl = root.querySelector(".coria-hd-form-error");
          const submitBtn = root.querySelector('button[data-action="create"], button[data-button="create"]');

          const showError = (msg) => {
            if (errorEl) {
              errorEl.textContent = msg;
              errorEl.hidden = !msg;
            }
            input?.classList?.toggle("is-invalid", Boolean(msg));
          };

          const runValidation = () => {
            const check = validateCategoryName(input?.value ?? "", existingNames, {
              defaultFolderName: DEFAULT_HANDOUT_CATEGORY
            });
            if (!check.valid) {
              validatedName = "";
              showError(check.message);
              input?.focus?.();
              return false;
            }
            validatedName = check.value;
            showError("");
            return true;
          };

          input?.addEventListener("input", () => showError(""));
          input?.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submitBtn?.click();
            }
          });

          submitBtn?.addEventListener(
            "click",
            (event) => {
              if (!runValidation()) {
                event.preventDefault();
                event.stopPropagation();
                if (typeof event.stopImmediatePropagation === "function") {
                  event.stopImmediatePropagation();
                }
              }
            },
            true
          );

          hostForm?.addEventListener(
            "submit",
            (event) => {
              if (!runValidation()) {
                event.preventDefault();
                event.stopPropagation();
                if (typeof event.stopImmediatePropagation === "function") {
                  event.stopImmediatePropagation();
                }
              }
            },
            true
          );

          setTimeout(() => input?.focus?.(), 20);
        }
      },
      {
        classes: ["coria-handouts-dialog"],
        width: 440
      }
    );

    dialog.render(true);
    return dialog;
  }

  /**
   * Dialog to rename a custom category with duplicate/empty/reserved validation.
   */
  static openRenameCategoryDialog(currentName) {
    if (typeof game === "undefined" || !game?.user?.isGM) return null;
    const cleanCurrent = normalizeCategoryName(currentName);
    if (!cleanCurrent || isProtectedCategoryName(cleanCurrent)) {
      if (typeof ui !== "undefined") {
        ui.notifications?.warn?.(
          `A categoria padrão "${DEFAULT_HANDOUT_CATEGORY}" não pode ser renomeada.`
        );
      }
      return null;
    }

    const foldersCollection = game.folders ?? null;
    const mainFolder = this._findHandoutsRootFolder(foldersCollection);
    const existingNames = this._getAllExistingCategoryNames(mainFolder, foldersCollection);

    const initialInputValue = cleanCurrent.includes(" / ")
      ? cleanCurrent.split(" / ").pop().trim()
      : cleanCurrent;

    const content = `
      <div class="coria-hd-form" id="coria-hd-rename-cat-form">
        <div class="coria-hd-field">
          <label for="coria-hd-rename-input">Novo nome da categoria:</label>
          <input
            type="text"
            id="coria-hd-rename-input"
            name="categoryName"
            class="coria-hd-input"
            value="${escapeHtml(initialInputValue)}"
            maxlength="80"
            autocomplete="off"
          />
        </div>
        <p class="coria-hd-form-error" role="alert" hidden></p>
        <p class="coria-hd-hint">Todos os handouts vinculados a "${escapeHtml(cleanCurrent)}" serão atualizados automaticamente.</p>
      </div>
    `;

    let validatedName = initialInputValue;
    const dialog = createV2Dialog(
      {
        title: "Renomear Categoria",
        content,
        buttons: {
          save: {
            icon: '<i class="fas fa-check"></i>',
            label: "Salvar Nome",
            default: true,
            callback: async (rootEl) => {
              const root = rootEl instanceof Element ? rootEl : rootEl?.[0];
              const raw = validatedName || root?.querySelector?.("#coria-hd-rename-input")?.value || "";
              const check = validateCategoryName(raw, existingNames, {
                currentName: cleanCurrent,
                defaultFolderName: DEFAULT_HANDOUT_CATEGORY
              });
              if (!check.valid || check.unchanged) return;
              await this.renameCategory(cleanCurrent, check.value);
            }
          },
          cancel: {
            icon: '<i class="fas fa-times"></i>',
            label: "Cancelar"
          }
        },
        default: "save",
        render: (el) => {
          raiseDialogAboveHub(el);
          const root = el instanceof Element ? el : el?.[0];
          if (!root) return;
          const hostForm = root.querySelector("form");
          const input = root.querySelector("#coria-hd-rename-input");
          const errorEl = root.querySelector(".coria-hd-form-error");
          const submitBtn = root.querySelector('button[data-action="save"], button[data-button="save"]');

          const showError = (msg) => {
            if (errorEl) {
              errorEl.textContent = msg;
              errorEl.hidden = !msg;
            }
            input?.classList?.toggle("is-invalid", Boolean(msg));
          };

          const runValidation = () => {
            const check = validateCategoryName(input?.value ?? "", existingNames, {
              currentName: cleanCurrent,
              defaultFolderName: DEFAULT_HANDOUT_CATEGORY
            });
            if (!check.valid) {
              validatedName = "";
              showError(check.message);
              input?.focus?.();
              return false;
            }
            validatedName = check.value;
            showError("");
            return true;
          };

          input?.addEventListener("input", () => showError(""));
          input?.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submitBtn?.click();
            }
          });

          submitBtn?.addEventListener(
            "click",
            (event) => {
              if (!runValidation()) {
                event.preventDefault();
                event.stopPropagation();
                if (typeof event.stopImmediatePropagation === "function") {
                  event.stopImmediatePropagation();
                }
              }
            },
            true
          );

          hostForm?.addEventListener(
            "submit",
            (event) => {
              if (!runValidation()) {
                event.preventDefault();
                event.stopPropagation();
                if (typeof event.stopImmediatePropagation === "function") {
                  event.stopImmediatePropagation();
                }
              }
            },
            true
          );

          setTimeout(() => {
            input?.focus?.();
            input?.select?.();
          }, 20);
        }
      },
      {
        classes: ["coria-handouts-dialog"],
        width: 440
      }
    );

    dialog.render(true);
    return dialog;
  }

  /**
   * Confirmation dialog before deleting a custom category, explaining impact clearly.
   */
  static openDeleteCategoryDialog(categoryName) {
    if (typeof game === "undefined" || !game?.user?.isGM) return null;
    const cleanName = normalizeCategoryName(categoryName);
    if (!cleanName || isProtectedCategoryName(cleanName)) {
      if (typeof ui !== "undefined") {
        ui.notifications?.warn?.(
          `A categoria padrão "${DEFAULT_HANDOUT_CATEGORY}" não pode ser excluída.`
        );
      }
      return null;
    }

    const foldersCollection = game.folders ?? null;
    const mainFolder = this._findHandoutsRootFolder(foldersCollection);
    const affected = this._collectHandoutsInCategory(cleanName, mainFolder, foldersCollection);
    const count = affected.length;

    const impactHtml =
      count > 0
        ? `<p style="margin:0 0 8px 0;">Tem certeza que deseja excluir a categoria <strong>${escapeHtml(cleanName)}</strong>?</p>
           <p style="margin:0;">Os <strong>${count} ${count === 1 ? "handout" : "handouts"}</strong> desta categoria serão transferidos automaticamente para <strong>${DEFAULT_HANDOUT_CATEGORY}</strong>, sem nenhuma perda de dados.</p>`
        : `<p style="margin:0;">Tem certeza que deseja excluir a categoria vazia <strong>${escapeHtml(cleanName)}</strong>?</p>`;

    const content = `<div class="coria-hd-danger-box">${impactHtml}</div>`;

    const dialog = createV2Dialog(
      {
        title: "Excluir Categoria",
        content,
        buttons: {
          confirmDelete: {
            icon: '<i class="fas fa-trash"></i>',
            label: "Excluir Categoria",
            callback: async () => {
              await this.deleteCategory(cleanName);
            }
          },
          cancel: {
            icon: '<i class="fas fa-times"></i>',
            label: "Cancelar",
            default: true
          }
        },
        default: "cancel",
        render: (el) => {
          raiseDialogAboveHub(el);
        }
      },
      {
        classes: ["coria-handouts-dialog"],
        width: 460
      }
    );

    dialog.render(true);
    return dialog;
  }

  /**
   * Dialog to create a new Handout with category selection, type toggle, and multi-image support.
   */
  static openCreateHandoutDialog({ defaultCategory = DEFAULT_HANDOUT_CATEGORY } = {}) {
    if (typeof game === "undefined" || !game?.user?.isGM) return null;

    const foldersCollection = game.folders ?? null;
    const mainFolder = this._findHandoutsRootFolder(foldersCollection);
    const selectedTarget = normalizeCategoryName(defaultCategory) || DEFAULT_HANDOUT_CATEGORY;
    const options = this._getAllExistingCategoryOptions(
      mainFolder,
      foldersCollection,
      selectedTarget
    );
    const selectedKey = normalizeCategoryKey(selectedTarget);

    const optionsHtml = options
      .map((opt) => {
        const sel = normalizeCategoryKey(opt.value) === selectedKey ? " selected" : "";
        return `<option value="${escapeHtml(opt.value)}"${sel}>${escapeHtml(opt.name)}</option>`;
      })
      .join("");

    const content = `
      <div class="coria-hd-form" id="coria-hd-new-handout-form">
        <div class="coria-hd-field">
          <label for="coria-hd-ho-name">Nome do handout:</label>
          <input
            type="text"
            id="coria-hd-ho-name"
            name="name"
            class="coria-hd-input"
            placeholder="Ex.: Carta de Myrakion"
            autocomplete="off"
          />
        </div>

        <div class="coria-hd-field">
          <label for="coria-hd-ho-category">Categoria:</label>
          <select id="coria-hd-ho-category" name="category" class="coria-hd-select">
            ${optionsHtml}
          </select>
        </div>

        <div class="coria-hd-field">
          <label for="coria-hd-ho-type">Tipo do handout:</label>
          <select id="coria-hd-ho-type" name="handoutType" class="coria-hd-select">
            <option value="image">Imagem — documento com zoom</option>
            <option value="text">Texto — registro do Jornal</option>
          </select>
        </div>

        <p class="coria-hd-hint">Imagem: escolha o arquivo do documento. Texto: escreva o conteúdo após criar; a imagem de capa é opcional.</p>

        <div class="coria-hd-field">
          <label id="coria-hd-ho-img-label" for="coria-hd-ho-img">Imagem do documento:</label>
          <div class="coria-hd-input-row">
            <input
              type="text"
              id="coria-hd-ho-img"
              name="img"
              class="coria-hd-input"
              placeholder="caminho/para/imagem.webp"
              autocomplete="off"
            />
            <button type="button" class="coria-hd-browse-btn" data-browse-target="coria-hd-ho-img" title="Escolher arquivo" aria-label="Escolher arquivo">
              <i class="fas fa-file-import" aria-hidden="true"></i>
            </button>
          </div>
        </div>

        <div class="coria-hd-extra-images" id="coria-hd-ho-extra-wrap">
          <label style="font-size:12px; color:#d8c69a;">Outras imagens do documento (opcional):</label>
          <div class="coria-hd-extra-rows"></div>
          <button type="button" class="coria-hd-add-extra-btn">
            <i class="fas fa-plus" aria-hidden="true"></i> Adicionar imagem
          </button>
        </div>

        <p class="coria-hd-form-error" role="alert" hidden></p>
      </div>
    `;

    let pendingPayload = null;

    const dialog = createV2Dialog(
      {
        title: "Novo Handout",
        content,
        buttons: {
          create: {
            icon: '<i class="fas fa-check"></i>',
            label: "Criar Handout",
            default: true,
            callback: async (rootEl) => {
              let payload = pendingPayload;
              if (!payload) {
                const root = rootEl instanceof Element ? rootEl : rootEl?.[0];
                if (root) {
                  const handoutType =
                    root.querySelector("#coria-hd-ho-type")?.value === "text" ? "text" : "image";
                  const img = String(root.querySelector("#coria-hd-ho-img")?.value ?? "").trim();
                  if (handoutType === "image" && !img) return;
                  payload = {
                    name: String(root.querySelector("#coria-hd-ho-name")?.value ?? "").trim() || "Novo Handout",
                    category: root.querySelector("#coria-hd-ho-category")?.value || DEFAULT_HANDOUT_CATEGORY,
                    handoutType,
                    img,
                    extraImages: []
                  };
                }
              }
              if (!payload) return;
              await this.createHandout(payload);
            }
          },
          cancel: {
            icon: '<i class="fas fa-times"></i>',
            label: "Cancelar"
          }
        },
        default: "create",
        render: (el) => {
          raiseDialogAboveHub(el);
          const root = el instanceof Element ? el : el?.[0];
          if (!root) return;

          const hostForm = root.querySelector("form");
          const nameInput = root.querySelector("#coria-hd-ho-name");
          const catSelect = root.querySelector("#coria-hd-ho-category");
          const typeSelect = root.querySelector("#coria-hd-ho-type");
          const imgLabel = root.querySelector("#coria-hd-ho-img-label");
          const imgInput = root.querySelector("#coria-hd-ho-img");
          const extraWrap = root.querySelector("#coria-hd-ho-extra-wrap");
          const extraRows = root.querySelector(".coria-hd-extra-rows");
          const addExtraBtn = root.querySelector(".coria-hd-add-extra-btn");
          const errorEl = root.querySelector(".coria-hd-form-error");
          const submitBtn = root.querySelector('button[data-action="create"], button[data-button="create"]');

          const showError = (msg) => {
            if (errorEl) {
              errorEl.textContent = msg;
              errorEl.hidden = !msg;
            }
            imgInput?.classList?.toggle("is-invalid", Boolean(msg));
          };

          const openImagePicker = (targetInput) => {
            const FP = getFilePickerClass();
            if (!FP || !targetInput) return;
            const fp = new FP({
              type: "image",
              current: targetInput.value || "",
              callback: (path) => {
                targetInput.value = path;
                showError("");
              }
            });
            const renderPromise = fp.render(true);
            Promise.resolve(renderPromise).then(() => {
              const fpEl = fp.element?.[0] || fp.element;
              raiseDialogAboveHub(fpEl, 10100);
            }).catch(() => {});
          };

          root.querySelector('[data-browse-target="coria-hd-ho-img"]')?.addEventListener("click", (ev) => {
            ev.preventDefault();
            openImagePicker(imgInput);
          });

          const addExtraRow = () => {
            if (!extraRows) return;
            const row = document.createElement("div");
            row.className = "coria-hd-extra-row";
            row.innerHTML = `
              <div class="coria-hd-extra-row-fields">
                <input type="text" class="coria-hd-input coria-hd-extra-name" placeholder="Nome da imagem (opcional)" aria-label="Nome da imagem" />
                <div class="coria-hd-input-row">
                  <input type="text" class="coria-hd-input coria-hd-extra-src" placeholder="Caminho da imagem" aria-label="Caminho da imagem" />
                  <button type="button" class="coria-hd-browse-btn" data-extra-action="browse" title="Escolher arquivo" aria-label="Escolher arquivo">…</button>
                </div>
              </div>
              <div class="coria-hd-extra-row-actions">
                <button type="button" data-extra-action="up" title="Mover para cima" aria-label="Mover para cima">↑</button>
                <button type="button" data-extra-action="down" title="Mover para baixo" aria-label="Mover para baixo">↓</button>
                <button type="button" data-extra-action="remove" title="Remover" aria-label="Remover">×</button>
              </div>
            `;
            row.addEventListener("click", (ev) => {
              const btn = ev.target instanceof Element ? ev.target.closest("[data-extra-action]") : null;
              if (!btn) return;
              ev.preventDefault();
              switch (btn.dataset.extraAction) {
                case "remove":
                  row.remove();
                  break;
                case "up":
                  if (row.previousElementSibling) {
                    extraRows.insertBefore(row, row.previousElementSibling);
                  }
                  break;
                case "down":
                  if (row.nextElementSibling) {
                    extraRows.insertBefore(row.nextElementSibling, row);
                  }
                  break;
                case "browse":
                  openImagePicker(row.querySelector(".coria-hd-extra-src"));
                  break;
              }
            });
            extraRows.appendChild(row);
          };

          addExtraBtn?.addEventListener("click", (ev) => {
            ev.preventDefault();
            addExtraRow();
          });

          const syncTypeUi = () => {
            const isImageMode = typeSelect?.value !== "text";
            if (extraWrap) extraWrap.hidden = !isImageMode;
            if (imgLabel) {
              imgLabel.textContent = isImageMode
                ? "Imagem do documento:"
                : "Imagem de capa (opcional):";
            }
            if (!isImageMode) showError("");
          };

          typeSelect?.addEventListener("change", syncTypeUi);
          imgInput?.addEventListener("input", () => showError(""));
          syncTypeUi();

          const readPayloadAndValidate = () => {
            const handoutType = typeSelect?.value === "text" ? "text" : "image";
            const img = String(imgInput?.value ?? "").trim();
            if (handoutType === "image" && !img) {
              pendingPayload = null;
              showError("Escolha uma imagem para o handout.");
              imgInput?.focus?.();
              return false;
            }
            const extraImages = [];
            if (handoutType === "image" && extraRows) {
              for (const row of extraRows.querySelectorAll(".coria-hd-extra-row")) {
                const src = String(row.querySelector(".coria-hd-extra-src")?.value ?? "").trim();
                const label = String(row.querySelector(".coria-hd-extra-name")?.value ?? "").trim();
                if (src) extraImages.push({ name: label, src });
              }
            }
            pendingPayload = {
              name: String(nameInput?.value ?? "").trim() || "Novo Handout",
              category: catSelect?.value || DEFAULT_HANDOUT_CATEGORY,
              handoutType,
              img,
              extraImages
            };
            showError("");
            return true;
          };

          submitBtn?.addEventListener(
            "click",
            (event) => {
              if (!readPayloadAndValidate()) {
                event.preventDefault();
                event.stopPropagation();
                if (typeof event.stopImmediatePropagation === "function") {
                  event.stopImmediatePropagation();
                }
              }
            },
            true
          );

          hostForm?.addEventListener(
            "submit",
            (event) => {
              if (!readPayloadAndValidate()) {
                event.preventDefault();
                event.stopPropagation();
                if (typeof event.stopImmediatePropagation === "function") {
                  event.stopImmediatePropagation();
                }
              }
            },
            true
          );

          setTimeout(() => nameInput?.focus?.(), 20);
        }
      },
      {
        classes: ["coria-handouts-dialog"],
        width: 520,
        resizable: true
      }
    );

    dialog.render(true);
    return dialog;
  }

  /**
   * Quick dialog to move an existing handout to another category from Edit Mode.
   */
  static openMoveHandoutDialog(journalEntry) {
    if (typeof game === "undefined" || !game?.user?.isGM) return null;
    if (!journalEntry) return null;

    const foldersCollection = game.folders ?? null;
    const mainFolder = this._findHandoutsRootFolder(foldersCollection);
    const currentCategory = resolveHandoutFolderName(
      {
        journalEntry,
        documentName: "JournalEntry",
        folder: journalEntry.folder,
        path: journalEntry.pages?.contents?.find?.((p) => p?.type === "image")?.src || ""
      },
      {
        foldersCollection,
        defaultFolderName: DEFAULT_HANDOUT_CATEGORY,
        stripRootFolderName: HANDOUTS_ROOT_FOLDER_NAME
      }
    );

    const options = this._getAllExistingCategoryOptions(
      mainFolder,
      foldersCollection,
      currentCategory
    );
    const currentKey = normalizeCategoryKey(currentCategory);

    const optionsHtml = options
      .map((opt) => {
        const sel = normalizeCategoryKey(opt.value) === currentKey ? " selected" : "";
        return `<option value="${escapeHtml(opt.value)}"${sel}>${escapeHtml(opt.name)}</option>`;
      })
      .join("");

    const content = `
      <div class="coria-hd-form" id="coria-hd-move-form">
        <p class="coria-hd-lead">Mover o handout <strong>${escapeHtml(journalEntry.name)}</strong> para:</p>
        <div class="coria-hd-field">
          <label for="coria-hd-move-select">Categoria de destino:</label>
          <select id="coria-hd-move-select" name="category" class="coria-hd-select">
            ${optionsHtml}
          </select>
        </div>
      </div>
    `;

    let chosenCategory = currentCategory;
    const dialog = createV2Dialog(
      {
        title: "Alterar Categoria do Handout",
        content,
        buttons: {
          move: {
            icon: '<i class="fas fa-folder-open"></i>',
            label: "Mover",
            default: true,
            callback: async (rootEl) => {
              const root = rootEl instanceof Element ? rootEl : rootEl?.[0];
              const liveVal = root?.querySelector?.("#coria-hd-move-select")?.value || chosenCategory;
              await this.moveHandoutToCategory(journalEntry, liveVal);
            }
          },
          cancel: {
            icon: '<i class="fas fa-times"></i>',
            label: "Cancelar"
          }
        },
        default: "move",
        render: (el) => {
          raiseDialogAboveHub(el);
          const root = el instanceof Element ? el : el?.[0];
          if (!root) return;
          const select = root.querySelector("#coria-hd-move-select");
          select?.addEventListener("change", () => {
            chosenCategory = select.value;
          });
          setTimeout(() => select?.focus?.(), 20);
        }
      },
      {
        classes: ["coria-handouts-dialog"],
        width: 430
      }
    );

    dialog.render(true);
    return dialog;
  }
}

// Re-export helpers for convenience if consumers import from UI module
export {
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
};

if (typeof Hooks !== "undefined" && typeof Hooks?.on === "function") {
  CoriaHubHandoutsEnhancer.init();
}
