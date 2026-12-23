/**
 * CoriaHubHandoutsEnhancer — Non-destructive UI enhancer for Coria Hub Handouts.
 *
 * - Reuses pure grouping, permission, decoding, and search logic from `../helpers/hub-handouts-logic.js`.
 * - Integrates via Foundry hooks (`renderCoriaHubApp`, `closeCoriaHubApp`, `renderApplication`, `closeApplication`,
 *   `renderApplicationV2`, `closeApplicationV2`) and a strictly scoped `MutationObserver` on `#coria-hub-wrapper`.
 * - Drains `takeRecords()`, throttles via `requestAnimationFrame` + debounce, and disconnects cleanly on close.
 * - Never modifies `coria-hub` or Foundry core files; reparents original card DOM nodes without recreating them.
 */

import {
  normalizeSearchText,
  safeDecodePathSegment,
  extractFolderFromAssetPath,
  resolveJournalFolderPath,
  isHandoutVisibleToUser,
  resolveHandoutFolderName,
  groupAndFilterHandouts
} from "../helpers/hub-handouts-logic.js";

const HUB_WRAPPER_ID = "coria-hub-wrapper";
const HUB_APP_ID = "coria-hub-app";
const TOOLBAR_ID = "coria-hub-handouts-search-toolbar";
const FOLDERS_ROOT_CLASS = "coria-handouts-folders-root";
const FOLDER_SECTION_CLASS = "coria-handouts-folder-section";
const FOLDER_HEADER_CLASS = "coria-handouts-folder-header";
const FOLDER_GRID_CLASS = "coria-handouts-folder-grid";
const HIDDEN_POOL_CLASS = "coria-handouts-hidden-pool";
const EMPTY_STATE_CLASS = "coria-handouts-empty-state";
const ORIGINAL_GRID_HIDDEN_CLASS = "coria-handouts-original-grid-hidden";

const NON_HANDOUT_TAB_RE =
  /\b(regi[oõ]es|regions?|monstros|monsters?|npcs?|entidades|entities|grupo|group|world|lore|inicio|in[ií]cio|home|personagens|characters?)\b/i;
const HANDOUT_TAB_RE = /\b(handouts?|documentos?|pistas?|di[aá]rios?)\b/i;

const CARD_SELECTORS = [
  ".coria-handout-card",
  ".handout-card",
  ".coria-handout-item",
  ".handout-item",
  "[data-handout-id]",
  "[data-journal-id]",
  "[data-journal-uuid]",
  '[data-uuid^="JournalEntry"]',
  '[data-action*="handout" i]'
].join(", ");

const HANDOUT_VIEW_SELECTORS = [
  '[data-tab="handouts"]',
  '[data-section="handouts"]',
  '[data-view="handouts"]',
  ".coria-handouts-section",
  ".coria-handouts-view",
  "#coria-handouts-view",
  ".handouts-container",
  ".coria-handouts-container"
].join(", ");

const GRID_CANDIDATE_SELECTORS = [
  ".coria-handouts-grid",
  ".coria-handout-grid",
  ".handouts-grid",
  ".coria-cards-grid",
  ".coria-grid",
  ".cards-grid"
].join(", ");

export class CoriaHubHandoutsEnhancer {
  static _initialized = false;
  static _observer = null;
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

    if (typeof Hooks === "undefined" || typeof Hooks?.on !== "function") {
      return;
    }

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

    Hooks.on("renderCoriaHubApp", onRender);
    Hooks.on("closeCoriaHubApp", onClose);
    Hooks.on("renderApplication", onRender);
    Hooks.on("closeApplication", onClose);
    Hooks.on("renderApplicationV2", onRender);
    Hooks.on("closeApplicationV2", onClose);

    if (typeof document !== "undefined" && this._getWrapper()) {
      this._attachObserverIfNeeded();
      this.scheduleEnhance();
    }
  }

  static register() {
    return this.init();
  }

  /**
   * Disconnect observer, cancel pending timers/RAFs, and reset session search state.
   */
  static teardown() {
    this._disconnectObserver();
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
    if (el instanceof Element) {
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
    this._observer = new MutationObserver(() => {
      if (this._observer) {
        this._observer.takeRecords();
      }
      if (this._isMutating) return;
      if (!document.contains(wrapper)) {
        this.teardown();
        return;
      }
      this.scheduleEnhance();
    });

    this._observer.observe(wrapper, {
      childList: true,
      subtree: true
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
        return;
      }

      const cards = this._collectHandoutCards(handoutsView);
      const user = typeof game !== "undefined" ? game?.user ?? null : null;
      const foldersCollection = typeof game !== "undefined" ? game?.folders ?? null : null;

      this._isMutating = true;
      try {
        const inputEl = this._ensureToolbar(handoutsView);
        const query = inputEl ? inputEl.value : this._searchQuery;
        this._searchQuery = query;

        const records = cards.map((cardEl) => this._extractCardRecord(cardEl));
        const grouped = groupAndFilterHandouts(records, {
          query,
          user,
          foldersCollection,
          defaultFolderName: "Geral"
        });

        this._renderGroupedSections(handoutsView, records, grouped, query, user);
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

  /**
   * Determine if an element is visibly displayed (not hidden via class/attribute/inline style).
   */
  static _isElementVisible(el) {
    if (!(el instanceof Element)) return false;
    if (el.hidden || el.classList.contains("hidden")) return false;
    if (el.style.display === "none" || el.style.visibility === "hidden") return false;
    return true;
  }

  /**
   * Inspect active tab buttons inside `#coria-hub-wrapper` to determine whether Handouts is active.
   * Returns: "handouts" | "other" | "unknown"
   */
  static _detectActiveTabState(wrapper) {
    const activeTabs = wrapper.querySelectorAll(
      '[aria-selected="true"], .coria-nav-btn.active, .coria-tab-btn.active, .nav-item.active, button.active[data-tab], a.active[data-tab], [data-action].active'
    );

    let sawHandouts = false;
    let sawOther = false;

    for (const tab of activeTabs) {
      if (tab.closest(`.${FOLDER_SECTION_CLASS}, #${TOOLBAR_ID}, .coria-handout-viewer`)) continue;
      const hint = [
        tab.dataset?.tab,
        tab.dataset?.section,
        tab.dataset?.view,
        tab.dataset?.category,
        tab.dataset?.action,
        tab.textContent
      ]
        .filter(Boolean)
        .join(" ")
        .trim();

      if (!hint) continue;
      if (HANDOUT_TAB_RE.test(hint)) {
        sawHandouts = true;
      } else if (NON_HANDOUT_TAB_RE.test(hint)) {
        sawOther = true;
      }
    }

    if (sawHandouts) return "handouts";
    if (sawOther) return "other";
    return "unknown";
  }

  /**
   * Locate the active Handouts view container inside `#coria-hub-wrapper`.
   * Returns `null` when on Regiões, Monstros, NPCs, Entidades, or when structure is unrecognized.
   */
  static _findActiveHandoutsContainer(wrapper) {
    const tabState = this._detectActiveTabState(wrapper);
    if (tabState === "other") return null;

    // 1. Explicit handouts container
    const explicitViews = wrapper.querySelectorAll(HANDOUT_VIEW_SELECTORS);
    for (const view of explicitViews) {
      if (!this._isElementVisible(view)) continue;
      if (view.closest(".coria-handout-viewer, #coria-detail-modal, .coria-image-modal, .coria-lightbox")) {
        continue;
      }
      return view;
    }

    // 2. If active tab is explicitly Handouts, look for main content/grid container
    if (tabState === "handouts") {
      const grids = wrapper.querySelectorAll(GRID_CANDIDATE_SELECTORS);
      for (const grid of grids) {
        if (!this._isElementVisible(grid)) continue;
        if (grid.closest(".coria-handout-viewer, #coria-detail-modal, .coria-image-modal, .coria-lightbox")) {
          continue;
        }
        const tabAttr = grid.dataset?.tab || grid.dataset?.section || grid.dataset?.view || "";
        if (tabAttr && NON_HANDOUT_TAB_RE.test(tabAttr)) continue;
        return grid.parentElement && grid.parentElement !== wrapper ? grid.parentElement : grid;
      }

      const contentArea = wrapper.querySelector(
        ".coria-hub-content, .coria-content, main, .tab-content, .coria-main"
      );
      if (contentArea && this._isElementVisible(contentArea)) {
        return contentArea;
      }
    }

    // 3. Fallback when tab state is unknown: only match if explicit handout cards exist
    const firstHandoutCard = wrapper.querySelector(CARD_SELECTORS);
    if (firstHandoutCard && this._isElementVisible(firstHandoutCard)) {
      const ancestorTab = firstHandoutCard.closest("[data-tab], [data-section], [data-view]");
      if (ancestorTab) {
        const attr =
          ancestorTab.dataset?.tab || ancestorTab.dataset?.section || ancestorTab.dataset?.view || "";
        if (attr && NON_HANDOUT_TAB_RE.test(attr)) return null;
        return ancestorTab;
      }
      const grid = firstHandoutCard.closest(GRID_CANDIDATE_SELECTORS);
      if (grid && grid.parentElement && grid.parentElement !== wrapper) {
        return grid.parentElement;
      }
      return firstHandoutCard.parentElement;
    }

    return null;
  }

  /**
   * Collect all original handout card DOM elements inside the Handouts container,
   * including cards already moved into folder grids or the hidden pool.
   */
  static _collectHandoutCards(handoutsView) {
    const found = new Set();

    // 1. Cards matching explicit selectors anywhere in handoutsView (excluding viewers/modals)
    const explicit = handoutsView.querySelectorAll(CARD_SELECTORS);
    for (const el of explicit) {
      if (this._isOwnUiElement(el)) continue;
      if (el.closest(".coria-handout-viewer, #coria-detail-modal, .coria-image-modal, .coria-lightbox")) {
        continue;
      }
      found.add(el);
    }

    // 2. Cards already inside our folder grids or hidden pool
    const managed = handoutsView.querySelectorAll(
      `.${FOLDER_GRID_CLASS} > *, .${HIDDEN_POOL_CLASS} > *`
    );
    for (const el of managed) {
      if (!this._isOwnUiElement(el)) {
        found.add(el);
      }
    }

    // 3. Fallback: direct children of a grid container inside handoutsView
    if (found.size === 0) {
      const grids = handoutsView.matches(GRID_CANDIDATE_SELECTORS)
        ? [handoutsView]
        : Array.from(handoutsView.querySelectorAll(GRID_CANDIDATE_SELECTORS));

      for (const grid of grids) {
        if (this._isOwnUiElement(grid)) continue;
        for (const child of grid.children) {
          if (this._isOwnUiElement(child)) continue;
          if (child.querySelector("img") || child.dataset?.path || child.dataset?.src || child.dataset?.id) {
            found.add(child);
          }
        }
      }
    }

    return Array.from(found);
  }

  static _isOwnUiElement(el) {
    if (!(el instanceof Element)) return true;
    return (
      el.id === TOOLBAR_ID ||
      el.classList.contains(FOLDERS_ROOT_CLASS) ||
      el.classList.contains(FOLDER_SECTION_CLASS) ||
      el.classList.contains(FOLDER_HEADER_CLASS) ||
      el.classList.contains(FOLDER_GRID_CLASS) ||
      el.classList.contains(HIDDEN_POOL_CLASS) ||
      el.classList.contains(EMPTY_STATE_CLASS)
    );
  }

  /**
   * Extract metadata from a rendered card DOM node without mutating its native structure.
   */
  static _extractCardRecord(cardEl) {
    const rawId =
      cardEl.dataset?.journalId ||
      cardEl.dataset?.entryId ||
      cardEl.dataset?.documentId ||
      cardEl.dataset?.id ||
      cardEl.dataset?.handoutId ||
      "";
    const rawUuid = cardEl.dataset?.uuid || cardEl.dataset?.journalUuid || "";

    let journalEntry = null;
    if (typeof game !== "undefined" && game?.journal) {
      if (rawId && typeof game.journal.get === "function") {
        journalEntry = game.journal.get(rawId) || null;
      }
      if (!journalEntry && rawUuid) {
        const uuidId = rawUuid.startsWith("JournalEntry.") ? rawUuid.split(".")[1] : "";
        if (uuidId && typeof game.journal.get === "function") {
          journalEntry = game.journal.get(uuidId) || null;
        }
      }
    }

    const img = cardEl.querySelector("img");
    const assetPath =
      cardEl.dataset?.path ||
      cardEl.dataset?.src ||
      cardEl.dataset?.img ||
      cardEl.dataset?.image ||
      cardEl.dataset?.url ||
      cardEl.dataset?.file ||
      img?.getAttribute("data-src") ||
      img?.getAttribute("data-path") ||
      img?.getAttribute("src") ||
      "";

    const titleEl = cardEl.querySelector(
      ".coria-handout-title, .handout-title, .card-title, h3, h4, .title, .name, figcaption"
    );
    const rawTitle =
      cardEl.dataset?.title ||
      cardEl.dataset?.name ||
      cardEl.dataset?.label ||
      titleEl?.textContent ||
      img?.getAttribute("alt") ||
      cardEl.getAttribute("title") ||
      journalEntry?.name ||
      "";

    const decodedTitle = safeDecodePathSegment(String(rawTitle).trim()).trim();

    const explicitFolder =
      cardEl.dataset?.folderName ||
      cardEl.dataset?.folderPath ||
      cardEl.dataset?.explicitFolder ||
      cardEl.dataset?.groupName ||
      cardEl.dataset?.category ||
      "";

    const datasetFolder = cardEl.dataset?.folder || "";

    const hiddenAttr =
      cardEl.dataset?.visible === "false" ||
      cardEl.dataset?.hidden === "true" ||
      cardEl.dataset?.secret === "true" ||
      cardEl.dataset?.gmOnly === "true" ||
      cardEl.dataset?.gm_only === "true" ||
      cardEl.classList.contains("gm-only") ||
      cardEl.classList.contains("is-hidden") ||
      cardEl.classList.contains("hidden-from-players");

    const visibilityAttr = cardEl.dataset?.visibility || "";
    const sortAttr = Number(cardEl.dataset?.sort);

    const record = {
      cardEl,
      id: rawId || rawUuid || journalEntry?.id || "",
      title: decodedTitle,
      name: decodedTitle,
      path: assetPath,
      folderName: explicitFolder || undefined,
      folder: datasetFolder || journalEntry?.folder || undefined,
      journalEntry: journalEntry || undefined,
      documentName: journalEntry ? "JournalEntry" : undefined,
      visible: cardEl.dataset?.visible === "false" ? false : undefined,
      hidden: hiddenAttr || undefined,
      visibility: visibilityAttr || undefined,
      sort: Number.isFinite(sortAttr) ? sortAttr : journalEntry?.sort
    };

    // Pre-compute resolved folder name if needed for debugging/caching
    this._cardMetaCache.set(cardEl, {
      folder: resolveHandoutFolderName(record, {
        foldersCollection: typeof game !== "undefined" ? game?.folders ?? null : null
      }),
      normalizedTitle: normalizeSearchText(decodedTitle)
    });

    return record;
  }

  /**
   * Inject the search toolbar once at the top of the Handouts container.
   * Never recreates the `<input>` so typing focus is continuously preserved.
   */
  static _ensureToolbar(handoutsView) {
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

      handoutsView.prepend(toolbar);

      const input = toolbar.querySelector(".coria-handouts-search-input");
      const clearBtn = toolbar.querySelector(".coria-handouts-search-clear");

      input.addEventListener("input", () => {
        this._searchQuery = input.value;
        this.enhanceNow();
      });

      input.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          if (typeof event.stopImmediatePropagation === "function") {
            event.stopImmediatePropagation();
          }
          if (input.value !== "") {
            input.value = "";
            this._searchQuery = "";
            this.enhanceNow();
          }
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
   * Reparent original card DOM nodes into folder sections matching Coria Hub's
   * Monsters/NPCs/Entities section aesthetic, without creating extra Region-style cards.
   */
  static _renderGroupedSections(handoutsView, allRecords, grouped, query, user) {
    // Ensure hidden pool exists for filtered-out / unauthorized cards
    let hiddenPool = handoutsView.querySelector(`.${HIDDEN_POOL_CLASS}`);
    if (!hiddenPool) {
      hiddenPool = document.createElement("div");
      hiddenPool.className = HIDDEN_POOL_CLASS;
      hiddenPool.hidden = true;
      hiddenPool.setAttribute("aria-hidden", "true");
      handoutsView.appendChild(hiddenPool);
    }

    // Ensure folders root exists right after toolbar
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

    // Hide any empty original grid wrappers (never hide handoutsView itself)
    const originalGrids = handoutsView.querySelectorAll(GRID_CANDIDATE_SELECTORS);
    for (const grid of originalGrids) {
      if (grid !== handoutsView && !this._isOwnUiElement(grid)) {
        grid.classList.add(ORIGINAL_GRID_HIDDEN_CLASS);
      }
    }

    // Track which cards are visible in this pass
    const visibleCardSet = new Set();
    for (const folder of grouped.folders) {
      for (const item of folder.items) {
        if (item.cardEl) visibleCardSet.add(item.cardEl);
      }
    }

    // Move non-visible cards to hidden pool (and enforce strict non-GM hiding)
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

    // Rebuild folder sections cleanly using DocumentFragment (cards themselves are reparented, not cloned)
    const fragment = document.createDocumentFragment();

    for (const folder of grouped.folders) {
      if (folder.count <= 0) continue;

      const sectionEl = document.createElement("section");
      sectionEl.className = FOLDER_SECTION_CLASS;
      sectionEl.dataset.folderName = folder.name;

      const headerEl = document.createElement("header");
      headerEl.className = FOLDER_HEADER_CLASS;

      const titleWrap = document.createElement("div");
      titleWrap.className = "coria-handouts-folder-title-wrap";

      const iconEl = document.createElement("i");
      iconEl.className = "fas fa-folder-open coria-handouts-folder-icon";
      iconEl.setAttribute("aria-hidden", "true");

      const titleEl = document.createElement("h3");
      titleEl.className = "coria-handouts-folder-title";
      titleEl.textContent = folder.name;

      titleWrap.appendChild(iconEl);
      titleWrap.appendChild(titleEl);

      const countEl = document.createElement("span");
      countEl.className = "coria-handouts-folder-count";
      countEl.textContent = String(folder.count);
      countEl.title = `${folder.count} ${folder.count === 1 ? "handout" : "handouts"}`;

      headerEl.appendChild(titleWrap);
      headerEl.appendChild(countEl);

      const gridEl = document.createElement("div");
      gridEl.className = FOLDER_GRID_CLASS;

      for (const item of folder.items) {
        if (item.cardEl) {
          gridEl.appendChild(item.cardEl);
        }
      }

      sectionEl.appendChild(headerEl);
      sectionEl.appendChild(gridEl);
      fragment.appendChild(sectionEl);
    }

    // Empty state if no handouts match or none are visible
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
  resolveJournalFolderPath,
  isHandoutVisibleToUser,
  resolveHandoutFolderName,
  groupAndFilterHandouts
};

if (typeof Hooks !== "undefined" && typeof Hooks?.on === "function") {
  CoriaHubHandoutsEnhancer.init();
}
