/**
 * CoriaHexcrawl — Main Orchestrator for Interactive Hexagonal Hexcrawl Maps (Foundry VTT v13)
 *
 * Coordinates:
 *  - Opt-in SceneConfig toggle ("Habilitar Mapa de Hexcrawl Interativo") strictly for hexagonal scenes
 *  - Foundry v13 SceneControls ("Hexcrawl" tool + GM-only "Raio-X do Mestre" filter toggles)
 *  - Universal `Alt + Clique` shortcut on the Tokens layer (zero conflict with token drag or ruler)
 *  - PIXI canvas overlay lifecycle (`canvasReady`, `canvasTearDown`, `updateScene`, `canvasPan`)
 *  - Strict anti-spoiler storage (GM-only Atlas JournalEntry, minimal public Scene status,
 *    Player Notebook JournalEntry + validated GM socket relay)
 *  - Clean plug-in API (`registerHexSheetOpener`, `CoriaAPI.hexcrawl`) for Part 2 UI windows
 */

import {
  DANGER_LEVELS,
  ELDALORE_BIOMES,
  ELDALORE_BIOMES_BY_ID,
  ELDALORE_LEY_LEVELS,
  getBiomePreset,
  getLeyLevelInfo,
  HEX_STATUS,
  HEX_STATUS_LABELS_PT,
  HEXCRAWL_SCENE_FLAG,
  isPlayerAccessibleStatus,
  MODULE_ID,
  RAIO_X_MODES,
  VALID_RAIO_X_MODES
} from "./hexcrawl/hexcrawl-constants.js";
import {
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
  normalizeHexCoord,
  parseHexCoord,
  resolveActiveHexGrid,
  resolveHexAtPoint,
  resolveHexByCoord
} from "./hexcrawl/hexcrawl-grid.js";
import {
  deleteGmHexData,
  ensureGmAtlasJournal,
  ensurePlayerNotebookJournal,
  getAllGmHexData,
  getAllPlayerNotebookEntries,
  getGmAtlasJournal,
  getGmHexData,
  getJournalHexcrawlRole,
  getPlayerNotebookEntry,
  getPlayerNotebookJournal,
  getPublicHexcrawlConfig,
  getPublicHexState,
  getPublicHexStates,
  renderAtlasMirrorHtml,
  renderNotebookMirrorHtml,
  saveGmHexBatch,
  saveGmHexData,
  setPublicHexState,
  setPublicHexStatesBatch,
  syncGmAtlasMirrorHtml
} from "./hexcrawl/hexcrawl-storage.js";
import { CoriaHexcrawlSocket } from "./hexcrawl/hexcrawl-socket.js";
import { computeHexRenderDescriptors, CoriaHexcrawlOverlay } from "./hexcrawl/hexcrawl-overlay.js";
import {
  applyHexcrawlBatchImport,
  buildExportBatchPayload,
  CoriaHexcrawlBatchManager,
  exportSceneHexcrawlBatch,
  listPopulatedSceneHexes,
  parseHexcrawlBatchJson,
  renderBatchDialogHtml
} from "./hexcrawl/hexcrawl-batch.js";
import {
  applyBiomePresetToFormValues,
  CoriaHexcrawlSheetManager,
  enrichGmNotesHtml,
  formatEditTimestampPt,
  formatLastEditMeta,
  formatPlayerStatusBadge,
  renderGmHexSheetHtml,
  renderLeyReferenceCardHtml,
  renderPlayerHexNotebookHtml
} from "./hexcrawl/hexcrawl-sheet.js";
import { CoriaExpeditionSocket } from "./hexcrawl/expedition-socket.js";
import {
  CoriaExpeditionPanelManager,
  createExpeditionMenuLauncherClass,
  renderExpeditionPanelHtml
} from "./hexcrawl/expedition-panel.js";
import {
  commitResolutionTransaction,
  getExpeditionGmState,
  getExpeditionPublicState,
  invalidateExpeditionCacheFromJournal,
  registerExpeditionResolutionEngine,
  resetExpeditionStateCachesForTests,
  resolveExpeditionPeriod,
  undoLastResolution
} from "./hexcrawl/expedition-state.js";
import {
  buildExpeditionChatCardsHtml,
  emitExpeditionChatReports,
  runEldaloreResolutionEngine
} from "./hexcrawl/expedition-engine.js";

const CLICK_DRAG_THRESHOLD_PX = 8;

function unwrapDomElement(html) {
  if (!html) return null;
  if (typeof globalThis.HTMLElement !== "undefined" && html instanceof globalThis.HTMLElement) {
    return html;
  }
  if (html[0] && typeof html[0].querySelector === "function") return html[0];
  if (typeof html.querySelector === "function") return html;
  return null;
}

/**
 * Convert DOM client coordinates `(clientX, clientY)` to Foundry canvas world coordinates `{ x, y }`.
 */
export function clientPointToCanvasPoint(clientX, clientY, c = globalThis.canvas) {
  if (!c?.ready) return null;

  if (typeof c.canvasCoordinatesFromClient === "function") {
    try {
      const pt = c.canvasCoordinatesFromClient({ x: clientX, y: clientY });
      if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
        return { x: Number(pt.x), y: Number(pt.y) };
      }
    } catch (_e) {
      // fall through
    }
  }

  const view = c.app?.view || globalThis.document?.getElementById?.("board");
  if (!view || typeof view.getBoundingClientRect !== "function") return null;
  const rect = view.getBoundingClientRect();
  const screenX = clientX - rect.left;
  const screenY = clientY - rect.top;

  if (c.stage?.worldTransform && typeof c.stage.worldTransform.applyInverse === "function") {
    const out = c.stage.worldTransform.applyInverse({ x: screenX, y: screenY });
    if (out && Number.isFinite(out.x) && Number.isFinite(out.y)) {
      return { x: Number(out.x), y: Number(out.y) };
    }
  }

  return null;
}

/**
 * Build the Foundry v13 `SceneControl` record entry for Hexcrawl.
 * Returns `null` if the active scene does not have Hexcrawl enabled.
 * Strictly omits all GM "Raio-X" filter tools on non-GM clients!
 */
export function buildHexcrawlSceneControl({
  scene = globalThis.canvas?.scene,
  isGM = Boolean(globalThis.game?.user?.isGM),
  getViewMode = () => RAIO_X_MODES.STATUS,
  getShowCoordinates = () => false,
  onControlToggle = () => {},
  onInspectActivate = () => {},
  onViewModeChange = () => {},
  onCoordsToggle = () => {},
  onOpenBatch = () => {},
  onOpenExpedition = () => {}
} = {}) {
  if (!isHexcrawlEnabled(scene)) return null;

  const currentMode = getViewMode();
  const currentCoords = Boolean(getShowCoordinates());

  const tools = {
    inspect: {
      name: "inspect",
      title: "Inspecionar Hexágono (Clique para abrir)",
      icon: "fa-solid fa-compass",
      order: 0,
      onChange: (_event, active) => {
        if (active) onInspectActivate();
      }
    },
    expedition: {
      name: "expedition",
      title: "Painel de Expedição & Acampamento",
      icon: "fa-solid fa-campground",
      order: 1,
      button: true,
      onChange: () => onOpenExpedition()
    }
  };

  if (isGM) {
    tools.xrayStatus = {
      name: "xrayStatus",
      title: "Raio-X do Mestre: Status dos Jogadores (Padrão)",
      icon: "fa-solid fa-eye",
      order: 2,
      toggle: true,
      active: currentMode === RAIO_X_MODES.STATUS,
      onChange: () => onViewModeChange(RAIO_X_MODES.STATUS)
    };
    tools.xrayBiome = {
      name: "xrayBiome",
      title: "Raio-X do Mestre: Biomas",
      icon: "fa-solid fa-tree",
      order: 3,
      toggle: true,
      active: currentMode === RAIO_X_MODES.BIOME,
      onChange: () =>
        onViewModeChange(
          getViewMode() === RAIO_X_MODES.BIOME ? RAIO_X_MODES.STATUS : RAIO_X_MODES.BIOME
        )
    };
    tools.xrayLey = {
      name: "xrayLey",
      title: "Raio-X do Mestre: Nível de Desordem Ley (0–5)",
      icon: "fa-solid fa-bolt",
      order: 4,
      toggle: true,
      active: currentMode === RAIO_X_MODES.LEY,
      onChange: () =>
        onViewModeChange(
          getViewMode() === RAIO_X_MODES.LEY ? RAIO_X_MODES.STATUS : RAIO_X_MODES.LEY
        )
    };
    tools.toggleCoords = {
      name: "toggleCoords",
      title: "Raio-X do Mestre: Exibir Coordenadas (A1, F12)",
      icon: "fa-solid fa-hashtag",
      order: 5,
      toggle: true,
      active: currentCoords,
      onChange: (_event, active) => onCoordsToggle(Boolean(active))
    };
    tools.batchAtlas = {
      name: "batchAtlas",
      title: "Atlas Hexcrawl: Navegar & Importar/Exportar (JSON)",
      icon: "fa-solid fa-file-import",
      order: 6,
      button: true,
      onChange: () => onOpenBatch()
    };
  }

  return {
    name: "hexcrawl",
    title: "Hexcrawl",
    icon: "fa-solid fa-map-location-dot",
    order: 95,
    visible: true,
    activeTool: "inspect",
    onChange: (_event, active) => onControlToggle(Boolean(active)),
    tools
  };
}

/**
 * Inject the opt-in "Habilitar Mapa de Hexcrawl Interativo" checkbox into Foundry v13 SceneConfig.
 */
export function injectHexcrawlSceneConfigOption(app, rawHtml) {
  const root = unwrapDomElement(rawHtml);
  const scene = app?.document;
  if (!root || !scene) return false;
  if (root.querySelector(".coria-hexcrawl-scene-config")) return false;

  const gridTypeSelect = root.querySelector('select[name="grid.type"]');
  const gridTab =
    root.querySelector('.tab[data-tab="grid"]') ||
    root.querySelector('[data-tab="grid"]') ||
    gridTypeSelect?.closest(".tab, fieldset, section, form") ||
    null;
  if (!gridTab) return false;

  const isHexNow = gridTypeSelect
    ? isHexGridType(Number(gridTypeSelect.value))
    : isHexagonalScene(scene);
  const isEnabledNow = isHexcrawlEnabled(scene);

  const container = globalThis.document.createElement("fieldset");
  container.className = "coria-hexcrawl-scene-config";
  container.innerHTML = `
    <legend><i class="fa-solid fa-map-location-dot"></i> Hexcrawl Interativo</legend>
    <div class="form-group">
      <label for="coria-hexcrawl-enabled-${scene.id || "scene"}">Habilitar Mapa de Hexcrawl Interativo</label>
      <div class="form-fields">
        <input
          type="checkbox"
          id="coria-hexcrawl-enabled-${scene.id || "scene"}"
          name="flags.${MODULE_ID}.${HEXCRAWL_SCENE_FLAG}.enabled"
          ${isEnabledNow ? "checked" : ""}
          ${isHexNow ? "" : "disabled"}
        />
      </div>
      <p class="hint coria-hexcrawl-config-hint"></p>
    </div>
  `;

  const checkbox = container.querySelector('input[type="checkbox"]');
  const hintEl = container.querySelector(".coria-hexcrawl-config-hint");

  const syncGridTypeAvailability = () => {
    const hexSelected = gridTypeSelect
      ? isHexGridType(Number(gridTypeSelect.value))
      : isHexagonalScene(scene);
    container.classList.toggle("is-non-hex", !hexSelected);
    if (checkbox) {
      checkbox.disabled = !hexSelected;
      if (!hexSelected) checkbox.checked = false;
    }
    if (hintEl) {
      hintEl.textContent = hexSelected
        ? "Ativa a camada hexagonal interativa, o Atlas do Mestre (anti-spoiler) e o Caderno do Cartógrafo nesta cena."
        : "Disponível apenas para cenas configuradas com grade hexagonal (linhas ou colunas).";
    }
  };

  syncGridTypeAvailability();
  if (gridTypeSelect) {
    gridTypeSelect.addEventListener("change", syncGridTypeAvailability);
  }

  gridTab.appendChild(container);
  if (typeof app.setPosition === "function") {
    try {
      app.setPosition({ height: "auto" });
    } catch (_e) {
      // ignore layout resize warning
    }
  }
  return true;
}

export class CoriaHexcrawl {
  static _initialized = false;
  static _overlay = new CoriaHexcrawlOverlay();
  static _toolActive = false;
  static _sheetOpener = null;
  static _listenersBound = false;
  static _boundBoardEl = null;
  static _boundHandlers = null;
  static _pendingPointerDown = null;
  static _lastEnabledSceneId = null;

  // Exposed constants & sub-utilities for Part 2 and external consumers
  static HEX_STATUS = HEX_STATUS;
  static HEX_STATUS_LABELS_PT = HEX_STATUS_LABELS_PT;
  static RAIO_X_MODES = RAIO_X_MODES;
  static DANGER_LEVELS = DANGER_LEVELS;
  static HEX_GRID_TYPES = HEX_GRID_TYPES;
  static ELDALORE_BIOMES = ELDALORE_BIOMES;
  static ELDALORE_BIOMES_BY_ID = ELDALORE_BIOMES_BY_ID;
  static ELDALORE_LEY_LEVELS = ELDALORE_LEY_LEVELS;
  static getBiomePreset = getBiomePreset;
  static getLeyLevelInfo = getLeyLevelInfo;

  // Grid math helpers
  static isHexGridType = isHexGridType;
  static isHexagonalScene = isHexagonalScene;
  static isHexcrawlEnabled = isHexcrawlEnabled;
  static columnIndexToLetters = columnIndexToLetters;
  static lettersToColumnIndex = lettersToColumnIndex;
  static formatHexCoord = formatHexCoord;
  static parseHexCoord = parseHexCoord;
  static normalizeHexCoord = normalizeHexCoord;
  static compareHexCoords = compareHexCoords;
  static createAnalyticalHexGrid = createAnalyticalHexGrid;
  static resolveActiveHexGrid = resolveActiveHexGrid;
  static computeSceneHexOrigin = computeSceneHexOrigin;
  static resolveHexAtPoint = resolveHexAtPoint;
  static resolveHexByCoord = resolveHexByCoord;
  static enumerateSceneHexes = enumerateSceneHexes;

  // Storage & anti-spoiler helpers
  static getPublicHexcrawlConfig = getPublicHexcrawlConfig;
  static getPublicHexStates = getPublicHexStates;
  static getPublicHexState = getPublicHexState;
  static setPublicHexState = setPublicHexState;
  static setPublicHexStatesBatch = setPublicHexStatesBatch;
  static getGmAtlasJournal = getGmAtlasJournal;
  static ensureGmAtlasJournal = ensureGmAtlasJournal;
  static getAllGmHexData = getAllGmHexData;
  static getGmHexData = getGmHexData;
  static saveGmHexData = saveGmHexData;
  static deleteGmHexData = deleteGmHexData;
  static saveGmHexBatch = saveGmHexBatch;
  static syncGmAtlasMirrorHtml = syncGmAtlasMirrorHtml;
  static getPlayerNotebookJournal = getPlayerNotebookJournal;
  static ensurePlayerNotebookJournal = ensurePlayerNotebookJournal;
  static getAllPlayerNotebookEntries = getAllPlayerNotebookEntries;
  static getPlayerNotebookEntry = getPlayerNotebookEntry;
  static renderAtlasMirrorHtml = renderAtlasMirrorHtml;
  static renderNotebookMirrorHtml = renderNotebookMirrorHtml;
  static computeHexRenderDescriptors = computeHexRenderDescriptors;

  // Part 2 UI & Batch Import/Export helpers
  static parseBatchJson = parseHexcrawlBatchJson;
  static buildExportBatchPayload = buildExportBatchPayload;
  static exportBatch = exportSceneHexcrawlBatch;
  static importBatch = applyHexcrawlBatchImport;
  static listPopulatedHexes = listPopulatedSceneHexes;
  static renderBatchDialogHtml = renderBatchDialogHtml;
  static applyBiomePresetToFormValues = applyBiomePresetToFormValues;
  static formatPlayerStatusBadge = formatPlayerStatusBadge;
  static formatEditTimestampPt = formatEditTimestampPt;
  static formatLastEditMeta = formatLastEditMeta;
  static enrichGmNotesHtml = enrichGmNotesHtml;
  static renderLeyReferenceCardHtml = renderLeyReferenceCardHtml;
  static renderGmHexSheetHtml = renderGmHexSheetHtml;
  static renderPlayerHexNotebookHtml = renderPlayerHexNotebookHtml;
  static SheetManager = CoriaHexcrawlSheetManager;
  static BatchManager = CoriaHexcrawlBatchManager;
  static ExpeditionPanel = CoriaExpeditionPanelManager;
  static ExpeditionSocket = CoriaExpeditionSocket;
  static renderExpeditionPanelHtml = renderExpeditionPanelHtml;
  static registerExpeditionResolutionEngine = registerExpeditionResolutionEngine;
  static runEldaloreResolutionEngine = runEldaloreResolutionEngine;
  static buildExpeditionChatCardsHtml = buildExpeditionChatCardsHtml;
  static emitExpeditionChatReports = emitExpeditionChatReports;
  static getExpeditionGmState = getExpeditionGmState;
  static getExpeditionPublicState = getExpeditionPublicState;
  static commitExpeditionTransaction = commitResolutionTransaction;
  static resolveExpeditionPeriod = resolveExpeditionPeriod;
  static undoLastExpeditionResolution = undoLastResolution;

  static savePlayerNotebookEntry(scene, coord, data, opts = {}) {
    return CoriaHexcrawlSocket.savePlayerNotebookEntry(scene, coord, data, opts);
  }

  static openBatchDialog(options = {}) {
    return CoriaHexcrawlBatchManager.open(options);
  }

  static openExpeditionPanel(options = {}) {
    return CoriaExpeditionPanelManager.open(options);
  }

  static async closeDialogs() {
    await CoriaHexcrawlSheetManager.close();
    await CoriaHexcrawlBatchManager.close();
    await CoriaExpeditionPanelManager.close();
  }

  static panToHex(coord, { scene = null, duration = 300 } = {}) {
    const c = globalThis.canvas;
    const targetScene = scene || c?.scene || null;
    if (!c?.ready || !targetScene || !isHexcrawlEnabled(targetScene)) return false;
    const origin = this._overlay.getSceneOrigin(targetScene, c.grid, c.dimensions);
    const hex = resolveHexByCoord(coord, {
      grid: c.grid,
      dimensions: c.dimensions,
      scene: targetScene,
      origin
    });
    if (!hex?.center) return false;
    if (typeof c.animatePan === "function") {
      c.animatePan({ x: hex.center.x, y: hex.center.y, duration });
      return true;
    }
    return false;
  }

  static init() {
    if (this._initialized) return;
    this._initialized = true;
    globalThis.CoriaHexcrawl = this;

    // Register Part 2 interactive Hex Sheet opener (GM 2-tab sheet vs. Player-only notebook)
    if (!this._sheetOpener) {
      this.registerHexSheetOpener(ctx => CoriaHexcrawlSheetManager.open(ctx));
    }

    // Register Part 2 full Eldalore auto-resolution engine + separated Public/GM chat reports
    this.registerExpeditionResolutionEngine(runEldaloreResolutionEngine, {
      chatReporter: emitExpeditionChatReports
    });

    this._registerSettingsMenu();
    this._registerHooks();
    console.log("[Altarion & Aitusa] CoriaHexcrawl engine initialized.");
  }

  static _registerSettingsMenu() {
    try {
      if (typeof globalThis.game?.settings?.registerMenu !== "function") return;
      const MenuType = createExpeditionMenuLauncherClass();
      if (!MenuType) return;
      globalThis.game.settings.registerMenu(MODULE_ID, "expeditionPanel", {
        name: "Painel de Expedição & Acampamento (Eldalore)",
        label: "Abrir Painel de Expedição",
        hint: "Abre a interface colaborativa de exploração, funções, Pontos de Jornada (PJ) e acampamento da cena hexagonal ativa.",
        icon: "fa-solid fa-campground",
        type: MenuType,
        restricted: false
      });
    } catch (_e) {
      // ignore if already registered or settings unavailable in test stub
    }
  }

  static resetForTests() {
    this.teardownOverlay();
    this._unbindCanvasListeners();
    this._toolActive = false;
    this._sheetOpener = null;
    this._pendingPointerDown = null;
    this._lastEnabledSceneId = null;
    this._overlay = new CoriaHexcrawlOverlay();
    CoriaHexcrawlSocket.resetForTests();
    CoriaExpeditionSocket.resetForTests();
    resetExpeditionStateCachesForTests();
    CoriaHexcrawlSheetManager.resetForTests();
    CoriaHexcrawlBatchManager.resetForTests();
    CoriaExpeditionPanelManager.resetForTests();
  }

  /* -------------------------------------------- */
  /*  Tool & GM Raio-X View State                 */
  /* -------------------------------------------- */

  static isToolActive() {
    return Boolean(this._toolActive && isHexcrawlEnabled(globalThis.canvas?.scene));
  }

  static setToolActive(active) {
    const next = Boolean(active && isHexcrawlEnabled(globalThis.canvas?.scene));
    if (this._toolActive === next) return next;
    this._toolActive = next;
    if (!next) {
      this._overlay.clearHover();
      this._pendingPointerDown = null;
    }
    return next;
  }

  static getGmViewMode() {
    return this._overlay.viewMode;
  }

  static setGmViewMode(mode) {
    if (!globalThis.game?.user?.isGM) return RAIO_X_MODES.STATUS;
    const valid = VALID_RAIO_X_MODES.has(mode) ? mode : RAIO_X_MODES.STATUS;
    const next = this._overlay.setViewMode(valid);
    this._refreshSceneControlsUi();
    return next;
  }

  static getShowCoordinates() {
    return this._overlay.showCoordinates;
  }

  static setShowCoordinates(enabled) {
    if (!globalThis.game?.user?.isGM) return false;
    const next = this._overlay.setShowCoordinates(Boolean(enabled));
    this._refreshSceneControlsUi();
    return next;
  }

  static _refreshSceneControlsUi({ reset = false, switchToTokensIfDisabled = false } = {}) {
    try {
      const ctrl = globalThis.ui?.controls;
      if (!ctrl) return;
      if (switchToTokensIfDisabled && ctrl.control?.name === "hexcrawl" && typeof ctrl.activate === "function") {
        ctrl.activate({ control: "tokens" });
      }
      const hexTools = ctrl.controls?.hexcrawl?.tools;
      if (hexTools && !reset) {
        const mode = this.getGmViewMode();
        if (hexTools.xrayStatus) hexTools.xrayStatus.active = mode === RAIO_X_MODES.STATUS;
        if (hexTools.xrayBiome) hexTools.xrayBiome.active = mode === RAIO_X_MODES.BIOME;
        if (hexTools.xrayLey) hexTools.xrayLey.active = mode === RAIO_X_MODES.LEY;
        if (hexTools.toggleCoords) hexTools.toggleCoords.active = this.getShowCoordinates();
      }
      if (typeof ctrl.render === "function") {
        ctrl.render(reset ? { reset: true } : undefined);
      }
    } catch (_e) {
      // ignore
    }
  }

  static renderOverlay() {
    this._overlay.render();
  }

  static scheduleRenderOverlay() {
    this._overlay.scheduleRender();
  }

  static teardownOverlay() {
    this._overlay.teardown();
  }

  /* -------------------------------------------- */
  /*  Hex Sheet Opener Plug-In (Part 2 Contract)  */
  /* -------------------------------------------- */

  static registerHexSheetOpener(openerFn) {
    this._sheetOpener = typeof openerFn === "function" ? openerFn : null;
  }

  static async openHex(coord, options = {}) {
    const scene = options.scene || globalThis.canvas?.scene || null;
    if (!scene || !isHexcrawlEnabled(scene)) {
      return { opened: false, reason: "disabled" };
    }

    const cleanCoord = normalizeHexCoord(coord);
    if (!cleanCoord) {
      return { opened: false, reason: "invalid_coord" };
    }

    const isGM = Boolean(globalThis.game?.user?.isGM);
    const publicState = getPublicHexState(scene, cleanCoord);

    // STRICT ANTI-SPOILER RULE: Players cannot open unexplored hexes!
    if (!isGM && !isPlayerAccessibleStatus(publicState.status)) {
      globalThis.ui?.notifications?.info?.(
        `Hex ${cleanCoord} ainda é inexplorado.`
      );
      return { opened: false, reason: "unexplored", coord: cleanCoord };
    }

    const context = {
      scene,
      coord: cleanCoord,
      publicState,
      isGM,
      hexInfo: options.hexInfo || resolveHexByCoord(cleanCoord, { scene }),
      event: options.event || null
    };

    if (typeof this._sheetOpener === "function") {
      await this._sheetOpener(context);
      return { opened: true, coord: cleanCoord, publicState, isGM };
    }

    if (typeof globalThis.Hooks?.callAll === "function") {
      globalThis.Hooks.callAll("coria.hexcrawlOpenHex", context);
    }

    const statusLabel = HEX_STATUS_LABELS_PT[publicState.status] || "Inexplorado";
    const thoroughSuffix = publicState.thoroughlyExplored ? " · Exploração Minuciosa" : "";
    globalThis.ui?.notifications?.info?.(`Hex ${cleanCoord} — ${statusLabel}${thoroughSuffix}`);
    return { opened: true, coord: cleanCoord, publicState, isGM, fallbackNotice: true };
  }

  /* -------------------------------------------- */
  /*  Canvas Interaction (Tool + Alt+Click)       */
  /* -------------------------------------------- */

  static isAltClickAllowedOnTokensLayer() {
    const c = globalThis.canvas;
    if (!c?.ready || !isHexcrawlEnabled(c.scene)) return false;
    const activeControlName = globalThis.ui?.controls?.control?.name || "";
    if (activeControlName === "tokens") return true;
    if (c.activeLayer && c.tokens && c.activeLayer === c.tokens) return true;
    return !activeControlName;
  }

  static _resolveHexFromClientEvent(event) {
    const c = globalThis.canvas;
    if (!c?.ready || !isHexcrawlEnabled(c.scene)) return null;
    const worldPt = clientPointToCanvasPoint(event.clientX, event.clientY, c);
    if (!worldPt) return null;
    const origin = this._overlay.getSceneOrigin(c.scene, c.grid, c.dimensions);
    return resolveHexAtPoint(worldPt, {
      grid: c.grid,
      dimensions: c.dimensions,
      scene: c.scene,
      origin
    });
  }

  static _bindCanvasListeners() {
    this._unbindCanvasListeners();
    const board = globalThis.canvas?.app?.view || globalThis.document?.getElementById?.("board");
    if (!board || typeof board.addEventListener !== "function") return;

    const onPointerMove = event => {
      if (!isHexcrawlEnabled(globalThis.canvas?.scene)) {
        this._overlay.clearHover();
        return;
      }
      const shouldHover =
        this._toolActive || (Boolean(event.altKey) && this.isAltClickAllowedOnTokensLayer());
      if (!shouldHover) {
        this._overlay.clearHover();
        return;
      }
      const hexInfo = this._resolveHexFromClientEvent(event);
      if (hexInfo?.inBounds) {
        this._overlay.setHoveredHex(hexInfo);
      } else {
        this._overlay.clearHover();
      }
    };

    const onPointerDown = event => {
      if (!isHexcrawlEnabled(globalThis.canvas?.scene)) return;
      // Only handle primary left-click without Ctrl/Meta (never conflicts with ruler or right-click pan!)
      if (event.button !== 0 || event.ctrlKey || event.metaKey) return;

      const viaTool = this._toolActive;
      const viaAlt = !viaTool && Boolean(event.altKey) && this.isAltClickAllowedOnTokensLayer();
      if (!viaTool && !viaAlt) return;

      const hexInfo = this._resolveHexFromClientEvent(event);
      if (!hexInfo?.inBounds) return;

      // Prevent token drag / token select / canvas selection marquee on this hex click
      event.preventDefault();
      if (typeof event.stopImmediatePropagation === "function") {
        event.stopImmediatePropagation();
      } else {
        event.stopPropagation();
      }

      this._pendingPointerDown = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        coord: hexInfo.coord,
        hexInfo
      };
    };

    const onPointerUp = event => {
      const down = this._pendingPointerDown;
      if (!down) return;
      if (down.pointerId !== undefined && event.pointerId !== undefined && down.pointerId !== event.pointerId) {
        return;
      }
      this._pendingPointerDown = null;

      const dist = Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY);
      if (dist > CLICK_DRAG_THRESHOLD_PX) return;

      this.openHex(down.coord, { hexInfo: down.hexInfo, event }).catch(err => {
        console.warn("[CoriaHexcrawl] Error opening hex:", err);
      });
    };

    const onPointerLeave = () => {
      this._overlay.clearHover();
    };

    const onKeyUp = event => {
      if (event.key === "Alt" && !this._toolActive) {
        this._overlay.clearHover();
      }
    };

    const onWindowBlur = () => {
      this._pendingPointerDown = null;
      if (!this._toolActive) {
        this._overlay.clearHover();
      }
    };

    board.addEventListener("pointermove", onPointerMove);
    board.addEventListener("pointerdown", onPointerDown, true);
    board.addEventListener("pointerleave", onPointerLeave);
    if (typeof globalThis.window?.addEventListener === "function") {
      globalThis.window.addEventListener("pointerup", onPointerUp, true);
      globalThis.window.addEventListener("keyup", onKeyUp);
      globalThis.window.addEventListener("blur", onWindowBlur);
    }

    this._listenersBound = true;
    this._boundBoardEl = board;
    this._boundHandlers = {
      onPointerMove,
      onPointerDown,
      onPointerUp,
      onPointerLeave,
      onKeyUp,
      onWindowBlur
    };
  }

  static _unbindCanvasListeners() {
    if (!this._listenersBound || !this._boundHandlers) return;
    const h = this._boundHandlers;
    const board = this._boundBoardEl;
    if (board && typeof board.removeEventListener === "function") {
      board.removeEventListener("pointermove", h.onPointerMove);
      board.removeEventListener("pointerdown", h.onPointerDown, true);
      board.removeEventListener("pointerleave", h.onPointerLeave);
    }
    if (typeof globalThis.window?.removeEventListener === "function") {
      globalThis.window.removeEventListener("pointerup", h.onPointerUp, true);
      globalThis.window.removeEventListener("keyup", h.onKeyUp);
      globalThis.window.removeEventListener("blur", h.onWindowBlur);
    }
    this._listenersBound = false;
    this._boundBoardEl = null;
    this._boundHandlers = null;
    this._pendingPointerDown = null;
  }

  /* -------------------------------------------- */
  /*  Foundry v13 Hooks                           */
  /* -------------------------------------------- */

  static _registerHooks() {
    if (typeof globalThis.Hooks?.on !== "function") return;

    // 1. Bind socket relays on ready (Hexcrawl Notebook + Collaborative Expedition Panel)
    const bindSock = () => {
      CoriaHexcrawlSocket.bindSocket();
      CoriaExpeditionSocket.bindSocket();
    };
    if (globalThis.game?.ready) bindSock();
    else globalThis.Hooks.once("ready", bindSock);

    // 2. Opt-in toggle inside SceneConfig (Grid tab)
    globalThis.Hooks.on("renderSceneConfig", (app, html) => {
      try {
        injectHexcrawlSceneConfigOption(app, html);
      } catch (err) {
        console.warn("[CoriaHexcrawl] Error injecting SceneConfig option:", err);
      }
    });

    // 3. Dedicated SceneControls group ("Hexcrawl") + Expedition Panel + GM-only Raio-X filters
    globalThis.Hooks.on("getSceneControlButtons", controls => {
      try {
        if (!controls || typeof controls !== "object") return;
        const ctrl = buildHexcrawlSceneControl({
          scene: globalThis.canvas?.scene,
          isGM: Boolean(globalThis.game?.user?.isGM),
          getViewMode: () => this.getGmViewMode(),
          getShowCoordinates: () => this.getShowCoordinates(),
          onControlToggle: active => this.setToolActive(active),
          onInspectActivate: () => this.setToolActive(true),
          onViewModeChange: mode => this.setGmViewMode(mode),
          onCoordsToggle: active => this.setShowCoordinates(active),
          onOpenBatch: () => this.openBatchDialog({ scene: globalThis.canvas?.scene, initialTab: "atlas" }),
          onOpenExpedition: () => this.openExpeditionPanel({ scene: globalThis.canvas?.scene })
        });
        if (ctrl) {
          controls.hexcrawl = ctrl;
        }
      } catch (err) {
        console.warn("[CoriaHexcrawl] Error registering SceneControl buttons:", err);
      }
    });

    // 4. Canvas ready & teardown lifecycle (zero leaks across scenes!)
    globalThis.Hooks.on("canvasReady", () => {
      try {
        this._unbindCanvasListeners();
        this._overlay.teardown();
        this._toolActive = false;
        this._overlay.setViewMode(RAIO_X_MODES.STATUS);
        this._overlay.setShowCoordinates(false);

        const scene = globalThis.canvas?.scene || null;
        const enabled = isHexcrawlEnabled(scene);
        this._lastEnabledSceneId = enabled ? scene.id : null;

        if (enabled) {
          this._bindCanvasListeners();
          this._overlay.render();
        }
      } catch (err) {
        console.warn("[CoriaHexcrawl] Error on canvasReady:", err);
      }
    });

    globalThis.Hooks.on("canvasTearDown", () => {
      try {
        this._unbindCanvasListeners();
        this._overlay.teardown();
        this._toolActive = false;
        this._lastEnabledSceneId = null;
        this.closeDialogs();
      } catch (err) {
        console.warn("[CoriaHexcrawl] Error on canvasTearDown:", err);
      }
    });

    globalThis.Hooks.on("canvasPan", () => {
      try {
        if (isHexcrawlEnabled(globalThis.canvas?.scene)) {
          this._overlay.onCanvasPan();
        }
      } catch (_e) {
        // ignore
      }
    });

    // 5. React live to Scene enable/disable, grid change, or public hex status updates
    globalThis.Hooks.on("updateScene", (scene, changed) => {
      try {
        if (!scene || scene.id !== globalThis.canvas?.scene?.id) return;
        const nowEnabled = isHexcrawlEnabled(scene);
        const wasEnabled = this._lastEnabledSceneId === scene.id;

        if (nowEnabled !== wasEnabled) {
          this._lastEnabledSceneId = nowEnabled ? scene.id : null;
          if (!nowEnabled) {
            this._toolActive = false;
            this._unbindCanvasListeners();
            this._overlay.teardown();
            this.closeDialogs();
            this._refreshSceneControlsUi({ reset: true, switchToTokensIfDisabled: true });
          } else {
            this._overlay.invalidateOrigin();
            this._bindCanvasListeners();
            this._overlay.render();
            this._refreshSceneControlsUi({ reset: true });
          }
          return;
        }

        if (!nowEnabled) return;

        const gridChanged = Boolean(changed?.grid || changed?.padding !== undefined || changed?.width || changed?.height);
        const flagChanged = Boolean(changed?.flags?.[MODULE_ID]?.[HEXCRAWL_SCENE_FLAG]);
        if (gridChanged) {
          this._overlay.invalidateOrigin();
          this._overlay.scheduleRender();
        } else if (flagChanged) {
          this._overlay.scheduleRender();
          globalThis.Hooks.callAll("coria.hexcrawlUpdated", {
            kind: "status",
            sceneId: scene.id
          });
        }
      } catch (err) {
        console.warn("[CoriaHexcrawl] Error on updateScene:", err);
      }
    });

    // 6. React live to Atlas (GM-only) and Caderno (all users) JournalEntry updates
    const onJournalChange = journal => {
      try {
        const activeSceneId = globalThis.canvas?.scene?.id;
        if (!activeSceneId || !journal) return;
        const { role, sceneId } = getJournalHexcrawlRole(journal);
        if (!role || sceneId !== activeSceneId) return;

        if (role === "gm-atlas" && globalThis.game?.user?.isGM) {
          this._overlay.scheduleRender();
          invalidateExpeditionCacheFromJournal(activeSceneId, { isGM: true });
          globalThis.Hooks.callAll("coria.hexcrawlUpdated", {
            kind: "atlas",
            sceneId: activeSceneId
          });
          globalThis.Hooks.callAll("coria.expeditionUpdated", {
            kind: "journal",
            sceneId: activeSceneId
          });
        } else if (role === "player-notebook") {
          if (!globalThis.game?.user?.isGM) {
            invalidateExpeditionCacheFromJournal(activeSceneId, { isGM: false });
          }
          globalThis.Hooks.callAll("coria.hexcrawlUpdated", {
            kind: "notebook",
            sceneId: activeSceneId
          });
          globalThis.Hooks.callAll("coria.expeditionUpdated", {
            kind: "journal",
            sceneId: activeSceneId
          });
        }
      } catch (_e) {
        // ignore
      }
    };

    globalThis.Hooks.on("createJournalEntry", onJournalChange);
    globalThis.Hooks.on("updateJournalEntry", onJournalChange);
    globalThis.Hooks.on("deleteJournalEntry", onJournalChange);
  }
}

globalThis.CoriaHexcrawl = CoriaHexcrawl;
