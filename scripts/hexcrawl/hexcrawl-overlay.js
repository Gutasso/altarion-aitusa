/**
 * Coria Hexcrawl — PIXI.js Canvas Overlay & GM-Only "Raio-X do Mestre" Renderer
 *
 * Renders directly over Foundry VTT v13's hexagonal grid with zero token-click blocking:
 *  - All users (and GM default "status" mode):
 *      * Yellow ("explored") soft translucent fill + crisp amber border
 *      * Green ("cataloged") soft translucent fill + crisp emerald border
 *      * Discreet compass-star medallion badge for "Exploração Minuciosa" (7 sub-hexes searched)
 *      * Hover highlight + coordinate tag when Hexcrawl tool is active or Alt is held
 *  - GM-only "Raio-X do Mestre" filters (NEVER rendered or exposed on non-GM clients):
 *      * "status": Exact player status view (default)
 *      * "biome": Color-coded Eldalore biome fills + concise biome/PJ tag
 *      * "ley": Color-coded Ley Disorder Zone (0–5) fills + discrete numeric badge
 *      * `showCoordinates`: Crisp A1/F12 labels across playable hexes (viewport-culled on large maps)
 *  - Strict lifecycle cleanup on `canvasTearDown`, scene switch, or Hexcrawl disable.
 */

import {
  getBiomePreset,
  getLeyLevelInfo,
  HEX_STATUS,
  HEX_VISUAL_PALETTE,
  RAIO_X_MODES,
  VALID_RAIO_X_MODES
} from "./hexcrawl-constants.js";
import {
  computeSceneHexOrigin,
  enumerateSceneHexes,
  insetPolygon,
  isHexcrawlEnabled,
  resolveActiveHexGrid,
  resolveHexByCoord
} from "./hexcrawl-grid.js";
import { getAllGmHexData, getPublicHexStates } from "./hexcrawl-storage.js";
import { computeCanvasWorldViewportBounds } from "../vfx/vfx-performance.js";

const OVERLAY_ROOT_NAME = "CoriaHexcrawlOverlayRoot";
const LARGE_MAP_COORD_THRESHOLD = 600;

/**
 * Pure descriptor builder — computes exact render instructions for the active scene without
 * requiring a live PIXI WebGL context, enabling deterministic unit testing of anti-spoiler
 * isolation and all GM Raio-X modes.
 */
export function computeHexRenderDescriptors({
  scene,
  grid = null,
  dimensions = null,
  isGM = false,
  viewMode = RAIO_X_MODES.STATUS,
  showCoordinates = false,
  publicStates = null,
  gmHexes = null,
  origin = null,
  viewportBounds = null
} = {}) {
  if (!scene || !isHexcrawlEnabled(scene)) {
    return {
      enabled: false,
      effectiveViewMode: RAIO_X_MODES.STATUS,
      effectiveShowCoordinates: false,
      hexDraws: [],
      coordLabels: []
    };
  }

  const activeGrid = resolveActiveHexGrid({ grid, scene });
  if (!activeGrid) {
    return {
      enabled: false,
      effectiveViewMode: RAIO_X_MODES.STATUS,
      effectiveShowCoordinates: false,
      hexDraws: [],
      coordLabels: []
    };
  }

  // STRICT ANTI-SPOILER GUARD: Non-GM clients are ALWAYS locked to public status mode & no GM coords!
  const effectiveIsGM = Boolean(isGM);
  const effectiveViewMode =
    effectiveIsGM && VALID_RAIO_X_MODES.has(viewMode) ? viewMode : RAIO_X_MODES.STATUS;
  const effectiveShowCoordinates = effectiveIsGM && Boolean(showCoordinates);

  const baseOrigin = origin || computeSceneHexOrigin(activeGrid, dimensions, scene);
  const pubMap = publicStates || getPublicHexStates(scene);
  const gmMap = effectiveIsGM ? gmHexes || {} : {};
  const hexDraws = [];

  if (effectiveViewMode === RAIO_X_MODES.STATUS) {
    for (const [coord, state] of Object.entries(pubMap)) {
      const hasColor =
        state?.status === HEX_STATUS.EXPLORED || state?.status === HEX_STATUS.CATALOGED;
      const hasBadge = Boolean(state?.thoroughlyExplored);
      if (!hasColor && !hasBadge) continue;

      const geom = resolveHexByCoord(coord, {
        grid: activeGrid,
        dimensions,
        scene,
        origin: baseOrigin
      });
      if (!geom) continue;

      const pal =
        state.status === HEX_STATUS.CATALOGED
          ? HEX_VISUAL_PALETTE.cataloged
          : state.status === HEX_STATUS.EXPLORED
            ? HEX_VISUAL_PALETTE.explored
            : null;

      hexDraws.push({
        coord: geom.coord,
        center: geom.center,
        vertices: geom.vertices,
        fillColor: pal ? pal.fill : null,
        fillAlpha: pal ? pal.fillAlpha : 0,
        strokeColor: pal ? pal.stroke : null,
        strokeAlpha: pal ? pal.strokeAlpha : 0,
        strokeWidth: pal ? pal.strokeWidth : 0,
        thoroughlyExplored: hasBadge,
        status: state.status,
        badge: null,
        tagText: null
      });
    }
  } else if (effectiveViewMode === RAIO_X_MODES.BIOME) {
    const allCoords = new Set([...Object.keys(gmMap), ...Object.keys(pubMap)]);
    for (const coord of allCoords) {
      const gmHex = gmMap[coord] || null;
      const pub = pubMap[coord] || { status: HEX_STATUS.UNEXPLORED, thoroughlyExplored: false };
      if (!gmHex && !pub.thoroughlyExplored) continue;

      const geom = resolveHexByCoord(coord, {
        grid: activeGrid,
        dimensions,
        scene,
        origin: baseOrigin
      });
      if (!geom) continue;

      const biome = gmHex ? getBiomePreset(gmHex.biomeId) : null;
      const labelName =
        gmHex?.biomeId === "personalizado" && gmHex.biomeCustomName
          ? gmHex.biomeCustomName.slice(0, 12)
          : biome?.shortLabel || "";

      hexDraws.push({
        coord: geom.coord,
        center: geom.center,
        vertices: geom.vertices,
        fillColor: biome ? biome.color : null,
        fillAlpha: biome ? 0.3 : 0,
        strokeColor: biome ? biome.color : null,
        strokeAlpha: biome ? 0.92 : 0,
        strokeWidth: biome ? 2.5 : 0,
        thoroughlyExplored: Boolean(pub.thoroughlyExplored),
        status: pub.status,
        statusDotColor:
          pub.status === HEX_STATUS.CATALOGED
            ? HEX_VISUAL_PALETTE.cataloged.stroke
            : pub.status === HEX_STATUS.EXPLORED
              ? HEX_VISUAL_PALETTE.explored.stroke
              : null,
        badge: null,
        tagText: gmHex ? `${labelName} · ${gmHex.pjCost} PJ` : null,
        biomeId: gmHex?.biomeId || null
      });
    }
  } else if (effectiveViewMode === RAIO_X_MODES.LEY) {
    const allCoords = new Set([...Object.keys(gmMap), ...Object.keys(pubMap)]);
    for (const coord of allCoords) {
      const gmHex = gmMap[coord] || null;
      const pub = pubMap[coord] || { status: HEX_STATUS.UNEXPLORED, thoroughlyExplored: false };
      if (!gmHex && !pub.thoroughlyExplored) continue;

      const geom = resolveHexByCoord(coord, {
        grid: activeGrid,
        dimensions,
        scene,
        origin: baseOrigin
      });
      if (!geom) continue;

      const ley = gmHex ? getLeyLevelInfo(gmHex.leyLevel) : null;
      hexDraws.push({
        coord: geom.coord,
        center: geom.center,
        vertices: geom.vertices,
        fillColor: ley ? ley.color : null,
        fillAlpha: ley ? (ley.level === 0 ? 0.16 : 0.24 + ley.level * 0.03) : 0,
        strokeColor: ley ? ley.color : null,
        strokeAlpha: ley ? 0.92 : 0,
        strokeWidth: ley ? 2.5 : 0,
        thoroughlyExplored: Boolean(pub.thoroughlyExplored),
        status: pub.status,
        badge: ley
          ? {
              kind: "ley",
              level: ley.level,
              text: String(ley.level),
              color: ley.color
            }
          : null,
        tagText: null
      });
    }
  }

  let coordLabels = [];
  if (effectiveShowCoordinates) {
    // Check total size; if scene is huge, cull to viewport bounds so GPU stays fast!
    const allCountProbe = enumerateSceneHexes({
      grid: activeGrid,
      dimensions,
      scene,
      origin: baseOrigin,
      maxCount: LARGE_MAP_COORD_THRESHOLD + 1
    });
    if (allCountProbe.length > LARGE_MAP_COORD_THRESHOLD && viewportBounds) {
      coordLabels = enumerateSceneHexes({
        grid: activeGrid,
        dimensions,
        scene,
        origin: baseOrigin,
        bounds: viewportBounds,
        maxCount: 1200
      });
    } else {
      coordLabels = allCountProbe;
    }
  }

  return {
    enabled: true,
    effectiveViewMode,
    effectiveShowCoordinates,
    hexDraws,
    coordLabels
  };
}

function drawPolygonPoints(graphics, points) {
  if (!Array.isArray(points) || points.length < 3) return;
  const flat = [];
  for (const pt of points) {
    flat.push(pt.x, pt.y);
  }
  graphics.drawPolygon(flat);
}

/**
 * Draw a crisp 4-point compass-star medallion badge indicating "Exploração Minuciosa" (7 sub-hexes).
 */
function drawThoroughBadge(graphics, cx, cy, radius) {
  const pal = HEX_VISUAL_PALETTE.thoroughBadge;
  const r = Math.max(7, Math.min(18, Number(radius) || 10));

  // Subtle dark outer halo for legibility on bright maps
  graphics.lineStyle(0);
  graphics.beginFill(pal.outerRing, 0.72);
  graphics.drawCircle(cx, cy, r + 1.8);
  graphics.endFill();

  // Golden-ivory medallion disc
  graphics.lineStyle(1.6, pal.border, 0.96);
  graphics.beginFill(pal.fill, 0.95);
  graphics.drawCircle(cx, cy, r);
  graphics.endFill();

  // Crisp 4-point compass star inside medallion
  const outer = r * 0.72;
  const inner = r * 0.28;
  const starPts = [
    cx, cy - outer,
    cx + inner, cy - inner,
    cx + outer, cy,
    cx + inner, cy + inner,
    cx, cy + outer,
    cx - inner, cy + inner,
    cx - outer, cy,
    cx - inner, cy - inner
  ];
  graphics.lineStyle(0);
  graphics.beginFill(pal.star, 0.98);
  graphics.drawPolygon(starPts);
  graphics.endFill();
}

export class CoriaHexcrawlOverlay {
  constructor() {
    this._root = null;
    this._fillsGraphics = null;
    this._badgesGraphics = null;
    this._labelsContainer = null;
    this._coordsContainer = null;
    this._hoverGraphics = null;
    this._hoverLabel = null;
    this._hoveredHex = null;
    this._cachedOrigin = null;
    this._cachedOriginSceneId = null;
    this._renderRafId = null;
    this._panDebounceTimer = null;
    this._viewMode = RAIO_X_MODES.STATUS;
    this._showCoordinates = false;
  }

  get viewMode() {
    return globalThis.game?.user?.isGM ? this._viewMode : RAIO_X_MODES.STATUS;
  }

  get showCoordinates() {
    return Boolean(globalThis.game?.user?.isGM && this._showCoordinates);
  }

  setViewMode(mode) {
    if (!globalThis.game?.user?.isGM) {
      this._viewMode = RAIO_X_MODES.STATUS;
      return this._viewMode;
    }
    this._viewMode = VALID_RAIO_X_MODES.has(mode) ? mode : RAIO_X_MODES.STATUS;
    this.scheduleRender();
    return this._viewMode;
  }

  setShowCoordinates(enabled) {
    if (!globalThis.game?.user?.isGM) {
      this._showCoordinates = false;
      return false;
    }
    this._showCoordinates = Boolean(enabled);
    this.scheduleRender();
    return this._showCoordinates;
  }

  invalidateOrigin() {
    this._cachedOrigin = null;
    this._cachedOriginSceneId = null;
  }

  getSceneOrigin(scene = globalThis.canvas?.scene, grid = globalThis.canvas?.grid, dimensions = globalThis.canvas?.dimensions) {
    if (this._cachedOrigin && scene?.id && this._cachedOriginSceneId === scene.id) {
      return this._cachedOrigin;
    }
    const activeGrid = resolveActiveHexGrid({ grid, scene });
    if (!activeGrid) return { i: 0, j: 0 };
    const origin = computeSceneHexOrigin(activeGrid, dimensions, scene);
    this._cachedOrigin = origin;
    this._cachedOriginSceneId = scene?.id || null;
    return origin;
  }

  _ensureRootContainer() {
    const c = globalThis.canvas;
    const PIXIRef = globalThis.PIXI;
    if (!c?.ready || !PIXIRef) return null;

    const candidates = [c.interface?.grid, c.interface, c.primary, c.stage];
    const parentLayer = candidates.find(
      layer => layer && typeof layer.addChild === "function" && !layer.destroyed
    );
    if (!parentLayer) return null;

    if (this._root && !this._root.destroyed && this._root.parent === parentLayer) {
      return this._root;
    }

    this._destroyRootOnly();

    const root = new PIXIRef.Container();
    root.name = OVERLAY_ROOT_NAME;
    root.eventMode = "none";
    root.interactiveChildren = false;
    root.zIndex = -4;

    const fills = new PIXIRef.Graphics();
    fills.name = "CoriaHexcrawlFills";
    fills.eventMode = "none";

    const badges = new PIXIRef.Graphics();
    badges.name = "CoriaHexcrawlBadges";
    badges.eventMode = "none";

    const labels = new PIXIRef.Container();
    labels.name = "CoriaHexcrawlLabels";
    labels.eventMode = "none";
    labels.interactiveChildren = false;

    const coords = new PIXIRef.Container();
    coords.name = "CoriaHexcrawlCoords";
    coords.eventMode = "none";
    coords.interactiveChildren = false;

    const hover = new PIXIRef.Graphics();
    hover.name = "CoriaHexcrawlHover";
    hover.eventMode = "none";

    root.addChild(fills, badges, labels, coords, hover);

    try {
      if (parentLayer === c.interface && typeof parentLayer.addChildAt === "function") {
        parentLayer.addChildAt(root, 0);
      } else {
        parentLayer.addChild(root);
      }
    } catch (err) {
      console.warn("[CoriaHexcrawl] Could not attach PIXI overlay container:", err);
      root.destroy({ children: true });
      return null;
    }

    this._root = root;
    this._fillsGraphics = fills;
    this._badgesGraphics = badges;
    this._labelsContainer = labels;
    this._coordsContainer = coords;
    this._hoverGraphics = hover;
    this._hoverLabel = null;
    return root;
  }

  _clearTextContainer(container) {
    if (!container || container.destroyed) return;
    const removed = container.removeChildren();
    for (const child of removed) {
      try {
        if (child && !child.destroyed) {
          child.destroy(true);
        }
      } catch (_e) {
        // ignore
      }
    }
  }

  _destroyRootOnly() {
    this._clearTextContainer(this._labelsContainer);
    this._clearTextContainer(this._coordsContainer);
    if (this._hoverLabel && !this._hoverLabel.destroyed) {
      try {
        this._hoverLabel.destroy(true);
      } catch (_e) {}
    }
    this._hoverLabel = null;

    if (this._root && !this._root.destroyed) {
      try {
        if (this._root.parent) {
          this._root.parent.removeChild(this._root);
        }
        this._root.destroy({ children: true });
      } catch (_e) {
        // ignore
      }
    }
    this._root = null;
    this._fillsGraphics = null;
    this._badgesGraphics = null;
    this._labelsContainer = null;
    this._coordsContainer = null;
    this._hoverGraphics = null;
  }

  scheduleRender() {
    if (this._renderRafId !== null) return;
    const flush = () => {
      this._renderRafId = null;
      this.render();
    };
    if (typeof requestAnimationFrame === "function") {
      this._renderRafId = requestAnimationFrame(flush);
    } else {
      this._renderRafId = setTimeout(flush, 16);
    }
  }

  onCanvasPan() {
    if (!this.showCoordinates) return;
    if (this._panDebounceTimer !== null) {
      clearTimeout(this._panDebounceTimer);
    }
    this._panDebounceTimer = setTimeout(() => {
      this._panDebounceTimer = null;
      this.render();
    }, 120);
  }

  render() {
    const c = globalThis.canvas;
    const scene = c?.scene || null;
    if (!c?.ready || !scene || !isHexcrawlEnabled(scene)) {
      this.teardown();
      return;
    }

    const root = this._ensureRootContainer();
    if (!root) return;

    const PIXIRef = globalThis.PIXI;
    const grid = resolveActiveHexGrid({ grid: c.grid, scene });
    if (!grid) {
      this.teardown();
      return;
    }

    const isGM = Boolean(globalThis.game?.user?.isGM);
    const origin = this.getSceneOrigin(scene, grid, c.dimensions);
    const gmHexes = isGM ? getAllGmHexData(scene) : {};
    const viewportBounds = this.showCoordinates
      ? computeCanvasWorldViewportBounds(Number(grid.size || 100) * 2)
      : null;

    const desc = computeHexRenderDescriptors({
      scene,
      grid,
      dimensions: c.dimensions,
      isGM,
      viewMode: this.viewMode,
      showCoordinates: this.showCoordinates,
      gmHexes,
      origin,
      viewportBounds
    });

    const fills = this._fillsGraphics;
    const badges = this._badgesGraphics;
    fills.clear();
    badges.clear();
    this._clearTextContainer(this._labelsContainer);
    this._clearTextContainer(this._coordsContainer);

    const gridSize = Number(grid.size || 100);
    const sx = Number(grid.sizeX || gridSize);
    const sy = Number(grid.sizeY || gridSize);
    const badgeRadius = Math.max(8, Math.min(16, gridSize * 0.115));

    const leyTextStyle = new PIXIRef.TextStyle({
      fontFamily: "Signika, system-ui, sans-serif",
      fontSize: Math.max(11, Math.min(20, Math.round(gridSize * 0.17))),
      fontWeight: "700",
      fill: "#ffffff",
      stroke: "#0f172a",
      strokeThickness: 3
    });

    const biomeTagStyle = new PIXIRef.TextStyle({
      fontFamily: "Signika, system-ui, sans-serif",
      fontSize: Math.max(10, Math.min(14, Math.round(gridSize * 0.115))),
      fontWeight: "600",
      fill: "#f8fafc",
      stroke: "#0f172a",
      strokeThickness: 3
    });

    for (const item of desc.hexDraws) {
      if (item.fillColor !== null && item.vertices?.length >= 6) {
        const insetVerts = insetPolygon(item.vertices, item.center, Math.max(1.2, Math.min(2.4, gridSize * 0.018)));
        fills.lineStyle(item.strokeWidth, item.strokeColor, item.strokeAlpha);
        fills.beginFill(item.fillColor, item.fillAlpha);
        drawPolygonPoints(fills, insetVerts);
        fills.endFill();
      }

      // Discreet status indicator dot in GM Biome X-Ray mode
      if (item.statusDotColor !== null && item.statusDotColor !== undefined) {
        const dotX = item.center.x + sx * 0.2;
        const dotY = item.center.y - sy * 0.18;
        badges.lineStyle(1.5, 0x0f172a, 0.85);
        badges.beginFill(item.statusDotColor, 0.95);
        badges.drawCircle(dotX, dotY, Math.max(4, Math.min(7, gridSize * 0.055)));
        badges.endFill();
      }

      // Discreet Exploração Minuciosa compass-star badge (visible to ALL users!)
      if (item.thoroughlyExplored) {
        const bx = item.center.x;
        const by = item.center.y + sy * 0.28;
        drawThoroughBadge(badges, bx, by, badgeRadius);
      }

      // GM-only Ley Disorder numeric badge (0–5)
      if (item.badge?.kind === "ley") {
        const leyR = Math.max(10, Math.min(19, gridSize * 0.145));
        badges.lineStyle(2, 0x0f172a, 0.9);
        badges.beginFill(item.badge.color, 0.92);
        badges.drawCircle(item.center.x, item.center.y, leyR);
        badges.endFill();

        const txt = new PIXIRef.Text(item.badge.text, leyTextStyle);
        txt.anchor.set(0.5);
        txt.position.set(item.center.x, item.center.y);
        this._labelsContainer.addChild(txt);
      }

      // GM-only Biome compact tag (when grid size has comfortable space)
      if (item.tagText && gridSize >= 52) {
        const txt = new PIXIRef.Text(item.tagText, biomeTagStyle);
        txt.anchor.set(0.5);
        txt.position.set(item.center.x, item.center.y);
        this._labelsContainer.addChild(txt);
      }
    }

    // GM-only Coordinate labels (A1, F12...)
    if (desc.effectiveShowCoordinates && desc.coordLabels.length > 0) {
      const coordStyle = new PIXIRef.TextStyle({
        fontFamily: "Signika, system-ui, sans-serif",
        fontSize: Math.max(10, Math.min(17, Math.round(gridSize * 0.145))),
        fontWeight: "700",
        fill: "#fef9c3",
        stroke: "#0f172a",
        strokeThickness: 3.5
      });

      for (const cell of desc.coordLabels) {
        const label = new PIXIRef.Text(cell.coord, coordStyle);
        label.anchor.set(0.5);
        label.position.set(cell.center.x, cell.center.y - sy * 0.3);
        label.alpha = 0.88;
        this._coordsContainer.addChild(label);
      }
    }

    // Re-draw active hover highlight if still valid
    this._renderHover();
  }

  setHoveredHex(hexInfo) {
    const prevCoord = this._hoveredHex?.coord || null;
    const nextCoord = hexInfo?.inBounds ? hexInfo.coord : null;
    if (prevCoord === nextCoord) return;
    this._hoveredHex = hexInfo?.inBounds ? hexInfo : null;
    this._renderHover();
  }

  clearHover() {
    if (!this._hoveredHex) return;
    this._hoveredHex = null;
    this._renderHover();
  }

  _renderHover() {
    if (!this._hoverGraphics || this._hoverGraphics.destroyed) return;
    const g = this._hoverGraphics;
    g.clear();

    if (this._hoverLabel && !this._hoverLabel.destroyed) {
      if (this._hoverLabel.parent) this._hoverLabel.parent.removeChild(this._hoverLabel);
      this._hoverLabel.destroy(true);
      this._hoverLabel = null;
    }

    const hex = this._hoveredHex;
    if (!hex || !hex.inBounds || !Array.isArray(hex.vertices) || hex.vertices.length < 6) return;

    const pal = HEX_VISUAL_PALETTE.hover;
    const gridSize = Number(globalThis.canvas?.grid?.size || 100);
    const sy = Number(globalThis.canvas?.grid?.sizeY || gridSize);
    const insetVerts = insetPolygon(hex.vertices, hex.center, 1.5);

    g.lineStyle(pal.strokeWidth, pal.stroke, pal.strokeAlpha);
    g.beginFill(pal.fill, pal.fillAlpha);
    drawPolygonPoints(g, insetVerts);
    g.endFill();

    const PIXIRef = globalThis.PIXI;
    if (PIXIRef && this._root && !this._root.destroyed && hex.coord) {
      const style = new PIXIRef.TextStyle({
        fontFamily: "Signika, system-ui, sans-serif",
        fontSize: Math.max(12, Math.min(18, Math.round(gridSize * 0.16))),
        fontWeight: "700",
        fill: "#fef08a",
        stroke: "#090d16",
        strokeThickness: 4
      });
      const lbl = new PIXIRef.Text(hex.coord, style);
      lbl.anchor.set(0.5);
      lbl.position.set(hex.center.x, hex.center.y - sy * 0.31);
      this._root.addChild(lbl);
      this._hoverLabel = lbl;
    }
  }

  teardown() {
    if (this._renderRafId !== null) {
      if (typeof cancelAnimationFrame === "function") {
        try {
          cancelAnimationFrame(this._renderRafId);
        } catch (_e) {}
      }
      clearTimeout(this._renderRafId);
      this._renderRafId = null;
    }
    if (this._panDebounceTimer !== null) {
      clearTimeout(this._panDebounceTimer);
      this._panDebounceTimer = null;
    }
    this._hoveredHex = null;
    this.invalidateOrigin();
    this._destroyRootOnly();
  }
}
