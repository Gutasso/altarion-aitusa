/**
 * CoriaHubHandoutsEnhancer — Non-destructive UI enhancer for Coria Hub Handouts.
 *
 * Targets `coria-hub` v1.1.2's real DOM structure without mutating any `coria-hub`
 * or Foundry core files:
 *   - Active screen: `#coria-hub-wrapper #screen-journal.active`
 *   - Active tab:    `.journal-nav-btn.active[data-category="handouts"]`
 *   - Container:     `#journal-grid-wrapper`
 *   - Native cards:  `.compendium-card` inside `.compendium-grid`
 *
 * Capabilities:
 *   - Real-time accent-insensitive search strictly by folder name or handout title
 *   - Dynamic Foundry Journal folder grouping at arbitrary depth (including nested
 *     depth-2+ subfolders under `Handouts` that `coria-hub`'s depth-1 loop skips)
 *   - Native `.compendium-group-header-wrapper` + `.compendium-grid` presentation
 *     matching Bestiário / NPCs / Facções aesthetic
 *   - Preserves original `.compendium-card` DOM nodes and their jQuery click handlers,
 *     plus GM Edit Mode (`Editar` / `Concluir` and `+ Adicionar` buttons)
 *   - Strict GM vs non-GM permission enforcement and `_Backup` / `_Bakcup` exclusion
 */

import {
  normalizeSearchText,
  safeDecodePathSegment,
  extractFolderFromAssetPath,
  isDescendantOfFolder,
  resolveJournalFolderPath,
  isHandoutVisibleToUser,
  resolveHandoutFolderName,
  groupAndFilterHandouts
} from "../helpers/hub-handouts-logic.js";

const HUB_WRAPPER_ID = "coria-hub-wrapper";
const HUB_APP_ID = "coria-hub-app";
const SCREEN_JOURNAL_ID = "screen-journal";
const GRID_WRAPPER_ID = "journal-grid-wrapper";
const HANDOUTS_ROOT_FOLDER_NAME = "Handouts";
const DEFAULT_BOOK_ICON = "icons/svg/book.svg";

const TOOLBAR_ID = "coria-hub-handouts-search-toolbar";
const FOLDERS_ROOT_CLASS = "coria-handouts-folders-root";
const FOLDER_SECTION_CLASS = "coria-handouts-folder-section";
const HIDDEN_POOL_CLASS = "coria-handouts-hidden-pool";
const EMPTY_STATE_CLASS = "coria-handouts-empty-state";
const ORIGINAL_GRID_HIDDEN_CLASS = "coria-handouts-original-grid-hidden";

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

export class CoriaHubHandoutsEnhancer {
  static _initialized = false;
  static _observer = null;
  static _bodyObserver = null;
  static _observedWrapper = null;
  static _rafId = null;
  static _debounceTimer = null;
  static _isMutating = false;
  static _searchQuery = "";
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
          if (this._findActiveHandoutsContainer(wrapper)) {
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
        target.classList.contains("journal-nav-btn")
      );
    }

    if (mutation.type === "childList") {
      if (
        target === wrapper ||
        target.id === SCREEN_JOURNAL_ID ||
        target.id === GRID_WRAPPER_ID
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

      const handoutsView = this._findActiveHandoutsContainer(wrapper);
      if (!handoutsView) {
        this._cleanupInactiveHandouts(wrapper);
        return;
      }

      const user = typeof game !== "undefined" ? game?.user ?? null : null;
      const foldersCollection = typeof game !== "undefined" ? game?.folders ?? null : null;
      const mainFolder = this._findHandoutsRootFolder(foldersCollection);

      this._isMutating = true;
      try {
        const records = this._collectAndPrepareRecords(
          wrapper,
          handoutsView,
          mainFolder,
          user,
          foldersCollection
        );

        // Safety guard: never hide coria-hub's native missing-folder / empty state when there are 0 records
        if (records.length === 0) {
          this._restoreNativeEmptyState(handoutsView);
          return;
        }

        const gmControlsRow = this._findGmControlsRow(handoutsView);
        const inputEl = this._ensureToolbar(handoutsView, gmControlsRow);
        const query = inputEl ? inputEl.value : this._searchQuery;
        this._searchQuery = query;

        const grouped = groupAndFilterHandouts(records, {
          query,
          user,
          foldersCollection,
          defaultFolderName: "Geral",
          stripRootFolderName: HANDOUTS_ROOT_FOLDER_NAME
        });

        this._renderGroupedSections(
          handoutsView,
          records,
          grouped,
          query,
          user,
          mainFolder,
          gmControlsRow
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

  static _isElementVisible(el) {
    if (typeof Element === "undefined" || !(el instanceof Element)) return false;
    if (el.hidden || el.classList.contains("hidden")) return false;
    if (el.style.display === "none" || el.style.visibility === "hidden") return false;
    return true;
  }

  static _findHandoutsRootFolder(foldersCollection) {
    if (!foldersCollection) return null;
    const target = normalizeSearchText(HANDOUTS_ROOT_FOLDER_NAME);
    const list = Array.isArray(foldersCollection)
      ? foldersCollection
      : typeof foldersCollection.values === "function"
        ? Array.from(foldersCollection.values())
        : typeof foldersCollection[Symbol.iterator] === "function"
          ? Array.from(foldersCollection)
          : [];

    const matches = list.filter(
      (f) => f && f.type === "JournalEntry" && normalizeSearchText(f.name) === target
    );
    return matches.find((f) => !f.folder) || matches[0] || null;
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

    this._isMutating = true;
    try {
      toolbar?.remove();
      foldersRoot?.remove();
      hiddenPool?.remove();
      for (const el of hiddenOriginals) {
        el.classList.remove(ORIGINAL_GRID_HIDDEN_CLASS);
      }
    } finally {
      if (this._observer) {
        this._observer.takeRecords();
      }
      this._isMutating = false;
    }
  }

  /**
   * Ensure coria-hub's native empty / create-main-folder UI stays visible when 0 records exist.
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
        child.querySelector?.(".header-buttons, .coria-edit-mode-btn")
      ) {
        return child;
      }
    }
    return null;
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
    for (const cardEl of domCards) {
      this._captureNativeGroupHeader(cardEl);
      const linkedId = cardEl.dataset.coriaJournalId || "";

      if (linkedId && allJournals.length > 0) {
        const existingJournal = journalById.get(linkedId);
        if (!existingJournal) {
          // Document was deleted or moved out of Handouts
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

    // Sync edit-portrait button visibility on synthetic cards when GM toggles edit mode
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
      if (
        typeof Element !== "undefined" &&
        target instanceof Element &&
        target.closest(".edit-portrait-btn")
      ) {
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

    // Update visible title on synthetic cards if renamed in Foundry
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

    // When a JournalEntry sits directly inside root `Handouts`, only infer subfolder from
    // asset path if the path explicitly lives inside a `handouts/<subfolder>/` directory.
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
        defaultFolderName: "Geral",
        stripRootFolderName: HANDOUTS_ROOT_FOLDER_NAME
      }),
      normalizedTitle: normalizeSearchText(decodedTitle)
    });

    return record;
  }

  /**
   * Inject the search toolbar once (right after GM edit buttons if present).
   * Never recreates `<input>` so typing focus is continuously preserved.
   */
  static _ensureToolbar(handoutsView, gmControlsRow) {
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
        <span class="coria-handouts-total-badge" aria-live="polite"></span>
      `;

      if (gmControlsRow && gmControlsRow.parentElement === handoutsView) {
        gmControlsRow.insertAdjacentElement("afterend", toolbar);
      } else {
        handoutsView.prepend(toolbar);
      }

      const input = toolbar.querySelector(".coria-handouts-search-input");
      const clearBtn = toolbar.querySelector(".coria-handouts-search-clear");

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
    }

    const input = toolbar.querySelector(".coria-handouts-search-input");
    if (input && document.activeElement !== input && input.value !== this._searchQuery) {
      input.value = this._searchQuery;
    }

    return input;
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

  /**
   * Determine the `data-folder-name` attribute for GM `+ Adicionar` button in a folder header.
   * Returns `""` for root `"Geral"`, direct child folder name for depth-1 subfolders,
   * or `null` for deeper nested folders (since `coria-hub`'s `handleCreateItem` only targets depth-1).
   */
  static _resolveDirectCreateFolderName(folderGroup, mainFolder) {
    if (normalizeSearchText(folderGroup.name) === "geral") return "";
    if (!folderGroup.name.includes(" / ")) {
      if (!mainFolder) return folderGroup.name;
      const children = mainFolder.children || [];
      const existsDirect = children.some(
        (c) => normalizeSearchText(c?.folder?.name) === folderGroup.normalizedName
      );
      return existsDirect ? folderGroup.name : null;
    }
    return null;
  }

  /**
   * Reparent original card DOM nodes into folder sections using `coria-hub`'s native
   * `.compendium-group-header-wrapper` + `.compendium-group-header` + `.compendium-grid`.
   */
  static _renderGroupedSections(
    handoutsView,
    allRecords,
    grouped,
    query,
    user,
    mainFolder,
    gmControlsRow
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

    // Hide only native grids, native group headers, and native empty-text divs (NEVER gmControlsRow!)
    for (const child of Array.from(handoutsView.children)) {
      if (this._isOwnUiElement(child)) continue;
      if (gmControlsRow && child === gmControlsRow) continue;
      if (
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
    const isEditingMode = Boolean(
      typeof game !== "undefined" && game?.coriaHubMenu?._isEditingMode
    );
    const hasGlobalRootCreateBtn = Boolean(
      gmControlsRow?.querySelector?.('.coria-create-btn[data-folder-name=""]')
    );

    const fragment = document.createDocumentFragment();

    for (const folder of grouped.folders) {
      if (folder.count <= 0) continue;

      const sectionEl = document.createElement("section");
      sectionEl.className = FOLDER_SECTION_CLASS;
      sectionEl.dataset.folderName = folder.name;

      const headerWrap = document.createElement("div");
      headerWrap.className = "compendium-group-header-wrapper";

      const titleWrap = document.createElement("div");
      titleWrap.className = "coria-handouts-folder-title-wrap";

      const iconEl = document.createElement("i");
      iconEl.className = "fas fa-folder-open coria-handouts-folder-icon";
      iconEl.setAttribute("aria-hidden", "true");

      const titleEl = document.createElement("h3");
      titleEl.className = "compendium-group-header";
      titleEl.textContent = folder.name;

      titleWrap.appendChild(iconEl);
      titleWrap.appendChild(titleEl);

      const rightWrap = document.createElement("div");
      rightWrap.className = "coria-handouts-folder-right";

      const countEl = document.createElement("span");
      countEl.className = "coria-handouts-folder-count";
      countEl.textContent = String(folder.count);
      countEl.title = `${folder.count} ${folder.count === 1 ? "handout" : "handouts"}`;
      rightWrap.appendChild(countEl);

      if (isGM && isEditingMode) {
        const createFolderName = this._resolveDirectCreateFolderName(folder, mainFolder);
        if (createFolderName !== null && !(createFolderName === "" && hasGlobalRootCreateBtn)) {
          const addBtn = document.createElement("button");
          addBtn.type = "button";
          addBtn.className = "coria-create-btn";
          addBtn.dataset.folderName = createFolderName;
          addBtn.dataset.category = "handouts";
          addBtn.dataset.type = "journal";
          addBtn.innerHTML = '<i class="fas fa-plus"></i> Adicionar';
          rightWrap.appendChild(addBtn);
        }
      }

      headerWrap.appendChild(titleWrap);
      headerWrap.appendChild(rightWrap);

      const gridEl = document.createElement("div");
      gridEl.className = "compendium-grid";

      for (const item of folder.items) {
        if (item.cardEl) {
          gridEl.appendChild(item.cardEl);
        }
      }

      sectionEl.appendChild(headerWrap);
      sectionEl.appendChild(gridEl);
      fragment.appendChild(sectionEl);
    }

    if (grouped.totalCount === 0) {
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
      fragment.appendChild(emptyEl);
    }

    foldersRoot.replaceChildren(fragment);
  }
}

// Re-export helpers for convenience if consumers import from UI module
export {
  normalizeSearchText,
  safeDecodePathSegment,
  extractFolderFromAssetPath,
  isDescendantOfFolder,
  resolveJournalFolderPath,
  isHandoutVisibleToUser,
  resolveHandoutFolderName,
  groupAndFilterHandouts
};

if (typeof Hooks !== "undefined" && typeof Hooks?.on === "function") {
  CoriaHubHandoutsEnhancer.init();
}
