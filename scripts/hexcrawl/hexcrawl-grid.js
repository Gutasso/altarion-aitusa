/**
 * Coria Hexcrawl — Hexagonal Grid Math Engine & Foundry VTT v13 Grid Adapter
 *
 * Supports all 4 official Foundry VTT v13 hexagonal grid modes:
 *  - CONST.GRID_TYPES.HEXODDR  (2): Row-based (pointy-topped), odd rows shifted
 *  - CONST.GRID_TYPES.HEXEVENR (3): Row-based (pointy-topped), even rows shifted
 *  - CONST.GRID_TYPES.HEXODDQ  (4): Column-based (flat-topped), odd columns shifted
 *  - CONST.GRID_TYPES.HEXEVENQ (5): Column-based (flat-topped), even columns shifted
 *
 * Anchors human coordinates (A1, B1, ..., F12, AA1) to the top-left playable hex inside
 * `sceneRect` so map coordinates remain stable even when Foundry scene padding changes.
 */

import { HEXCRAWL_SCENE_FLAG, MODULE_ID } from "./hexcrawl-constants.js";

const SQRT3 = Math.sqrt(3);

export const HEX_GRID_TYPES = Object.freeze({
  HEXODDR: 2,
  HEXEVENR: 3,
  HEXODDQ: 4,
  HEXEVENQ: 5
});

export function getHexGridTypeSet() {
  const gt = globalThis.CONST?.GRID_TYPES;
  return new Set([
    gt?.HEXODDR ?? HEX_GRID_TYPES.HEXODDR,
    gt?.HEXEVENR ?? HEX_GRID_TYPES.HEXEVENR,
    gt?.HEXODDQ ?? HEX_GRID_TYPES.HEXODDQ,
    gt?.HEXEVENQ ?? HEX_GRID_TYPES.HEXEVENQ
  ]);
}

export function isHexGridType(gridType) {
  const num = Number(gridType);
  if (!Number.isInteger(num)) return false;
  return getHexGridTypeSet().has(num);
}

export function isHexagonalScene(scene) {
  if (!scene) return false;
  const gridType = scene.grid?.type ?? scene._source?.grid?.type;
  return isHexGridType(gridType);
}

export function isHexcrawlEnabled(scene) {
  if (!isHexagonalScene(scene)) return false;
  const flag =
    typeof scene.getFlag === "function"
      ? scene.getFlag(MODULE_ID, HEXCRAWL_SCENE_FLAG)
      : scene.flags?.[MODULE_ID]?.[HEXCRAWL_SCENE_FLAG];
  return Boolean(flag?.enabled);
}

/* -------------------------------------------- */
/*  Human Coordinate Encoding (A1, F12, AA1)    */
/* -------------------------------------------- */

/**
 * Convert 0-based column index to Excel-style uppercase letters:
 * 0 -> "A", 5 -> "F", 25 -> "Z", 26 -> "AA", 27 -> "AB".
 */
export function columnIndexToLetters(colIndex) {
  if (!Number.isInteger(colIndex) || colIndex < 0) return "";
  let n = colIndex;
  let letters = "";
  while (n >= 0) {
    letters = String.fromCharCode(65 + (n % 26)) + letters;
    n = Math.floor(n / 26) - 1;
  }
  return letters;
}

/**
 * Convert uppercase column letters back to 0-based column index.
 * Returns -1 on invalid input.
 */
export function lettersToColumnIndex(letters) {
  const clean = String(letters || "").trim().toUpperCase();
  if (!/^[A-Z]+$/.test(clean)) return -1;
  let index = 0;
  for (let idx = 0; idx < clean.length; idx++) {
    index = index * 26 + (clean.charCodeAt(idx) - 64);
  }
  return index - 1;
}

/**
 * Format 0-based `(col, row)` into human coordinate (`A1`, `F12`, etc.).
 * Returns `null` if either index is negative or non-integer.
 */
export function formatHexCoord(col, row) {
  if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0) return null;
  const letters = columnIndexToLetters(col);
  if (!letters) return null;
  return `${letters}${row + 1}`;
}

/**
 * Parse human coordinate string (`"f12"`, `" A1 "`, `"AA3"`) into `{ coord, col, row }`.
 * Returns `null` if invalid.
 */
export function parseHexCoord(coordStr) {
  const clean = String(coordStr || "").trim().toUpperCase();
  const match = /^([A-Z]+)(\d+)$/.exec(clean);
  if (!match) return null;
  const col = lettersToColumnIndex(match[1]);
  const rowNum = Number.parseInt(match[2], 10);
  if (col < 0 || !Number.isInteger(rowNum) || rowNum < 1) return null;
  return {
    coord: `${match[1]}${rowNum}`,
    col,
    row: rowNum - 1
  };
}

export function normalizeHexCoord(coordStr) {
  return parseHexCoord(coordStr)?.coord || null;
}

/**
 * Natural column-then-row comparator: A1, A2, ..., A10, B1, ..., Z1, AA1.
 */
export function compareHexCoords(a, b) {
  const pa = parseHexCoord(a);
  const pb = parseHexCoord(b);
  if (pa && pb) {
    if (pa.col !== pb.col) return pa.col - pb.col;
    return pa.row - pb.row;
  }
  return String(a || "").localeCompare(String(b || ""));
}

/* -------------------------------------------- */
/*  Analytical Hexagonal Grid (All 4 Modes)     */
/* -------------------------------------------- */

export function cubeRound(qFrac, rFrac, sFrac = -qFrac - rFrac) {
  let q = Math.round(qFrac);
  let r = Math.round(rFrac);
  let s = Math.round(sFrac);

  const qDiff = Math.abs(q - qFrac);
  const rDiff = Math.abs(r - rFrac);
  const sDiff = Math.abs(s - sFrac);

  if (qDiff > rDiff && qDiff > sDiff) {
    q = -r - s;
  } else if (rDiff > sDiff) {
    r = -q - s;
  } else {
    s = -q - r;
  }
  return { q, r, s };
}

function getHexModeFlags(type) {
  const gt = globalThis.CONST?.GRID_TYPES;
  const t = Number(type);
  const columns =
    t === (gt?.HEXODDQ ?? HEX_GRID_TYPES.HEXODDQ) ||
    t === (gt?.HEXEVENQ ?? HEX_GRID_TYPES.HEXEVENQ);
  const even =
    t === (gt?.HEXEVENR ?? HEX_GRID_TYPES.HEXEVENR) ||
    t === (gt?.HEXEVENQ ?? HEX_GRID_TYPES.HEXEVENQ);
  return { columns, even };
}

/**
 * Pure analytical implementation matching Foundry VTT v13 `HexagonalGrid` geometry
 * for all 4 hexagonal types (`HEXODDR`, `HEXEVENR`, `HEXODDQ`, `HEXEVENQ`).
 */
export function createAnalyticalHexGrid({
  type = HEX_GRID_TYPES.HEXODDR,
  size = 100,
  sizeX = null,
  sizeY = null,
  offsetX = 0,
  offsetY = 0
} = {}) {
  const gridType = Number(type);
  if (!isHexGridType(gridType)) {
    throw new Error(`[CoriaHexcrawl] Tipo de grade não hexagonal: ${type}`);
  }
  const baseSize = Math.max(10, Number(size) || 100);
  const { columns, even } = getHexModeFlags(gridType);
  const sx = Number(sizeX) > 0 ? Number(sizeX) : columns ? (baseSize * 2) / SQRT3 : baseSize;
  const sy = Number(sizeY) > 0 ? Number(sizeY) : columns ? baseSize : (baseSize * 2) / SQRT3;
  const ox = Number(offsetX) || 0;
  const oy = Number(offsetY) || 0;

  const getCenterPoint = coords => {
    if (coords && Number.isFinite(coords.i) && Number.isFinite(coords.j)) {
      const i = Math.trunc(coords.i);
      const j = Math.trunc(coords.j);
      if (!columns) {
        const shifted = even ? (i & 1) === 0 : (i & 1) !== 0;
        return {
          x: ox + (j + 0.5 + (shifted ? 0.5 : 0)) * sx,
          y: oy + (0.75 * i + 0.5) * sy
        };
      }
      const shifted = even ? (j & 1) === 0 : (j & 1) !== 0;
      return {
        x: ox + (0.75 * j + 0.5) * sx,
        y: oy + (i + 0.5 + (shifted ? 0.5 : 0)) * sy
      };
    }
    const off = getOffset(coords);
    return getCenterPoint(off);
  };

  const getOffset = coords => {
    if (coords && Number.isFinite(coords.i) && Number.isFinite(coords.j)) {
      return { i: Math.trunc(coords.i), j: Math.trunc(coords.j) };
    }
    const x = Number(coords?.x ?? 0);
    const y = Number(coords?.y ?? 0);

    if (!columns) {
      // Pointy-topped (HEXODDR / HEXEVENR)
      const rx = (x - ox - (even ? 1.0 : 0.5) * sx) / sx;
      const ry = (y - oy - 0.5 * sy) / (0.75 * sy);
      const rFrac = ry;
      const qFrac = rx - 0.5 * ry;
      const { q, r } = cubeRound(qFrac, rFrac, -qFrac - rFrac);
      const i = r;
      const j = even ? q + Math.floor((r + (r & 1)) / 2) : q + Math.floor((r - (r & 1)) / 2);
      return { i, j };
    }

    // Flat-topped (HEXODDQ / HEXEVENQ)
    const rx = (x - ox - 0.5 * sx) / (0.75 * sx);
    const ry = (y - oy - (even ? 1.0 : 0.5) * sy) / sy;
    const qFrac = rx;
    const rFrac = ry - 0.5 * rx;
    const { q, r } = cubeRound(qFrac, rFrac, -qFrac - rFrac);
    const j = q;
    const i = even ? r + Math.floor((q + (q & 1)) / 2) : r + Math.floor((q - (q & 1)) / 2);
    return { i, j };
  };

  const getShape = () => {
    if (!columns) {
      // Pointy-topped: starts at top vertex, positive orientation
      return [
        { x: 0, y: -0.5 * sy },
        { x: 0.5 * sx, y: -0.25 * sy },
        { x: 0.5 * sx, y: 0.25 * sy },
        { x: 0, y: 0.5 * sy },
        { x: -0.5 * sx, y: 0.25 * sy },
        { x: -0.5 * sx, y: -0.25 * sy }
      ];
    }
    // Flat-topped: starts at left vertex, positive orientation
    return [
      { x: -0.5 * sx, y: 0 },
      { x: -0.25 * sx, y: -0.5 * sy },
      { x: 0.25 * sx, y: -0.5 * sy },
      { x: 0.5 * sx, y: 0 },
      { x: 0.25 * sx, y: 0.5 * sy },
      { x: -0.25 * sx, y: 0.5 * sy }
    ];
  };

  const getVertices = coords => {
    const center = getCenterPoint(coords);
    return getShape().map(pt => ({ x: center.x + pt.x, y: center.y + pt.y }));
  };

  return {
    type: gridType,
    size: baseSize,
    sizeX: sx,
    sizeY: sy,
    columns,
    even,
    isHexagonal: true,
    getOffset,
    getCenterPoint,
    getShape,
    getVertices
  };
}

/**
 * Resolve either the live Foundry v13 `canvas.grid` HexagonalGrid or an analytical fallback.
 */
export function resolveActiveHexGrid({ grid = null, scene = null } = {}) {
  const candidate = grid || globalThis.canvas?.grid || null;
  if (
    candidate &&
    (candidate.isHexagonal || isHexGridType(candidate.type)) &&
    typeof candidate.getOffset === "function" &&
    typeof candidate.getCenterPoint === "function"
  ) {
    return candidate;
  }
  const targetScene = scene || globalThis.canvas?.scene || null;
  if (!isHexagonalScene(targetScene)) return null;
  return createAnalyticalHexGrid({
    type: targetScene.grid?.type,
    size: targetScene.grid?.size || 100
  });
}

export function getSceneRect(dimensions = null, scene = null) {
  const dims = dimensions || globalThis.canvas?.dimensions || null;
  if (dims?.sceneRect) {
    return {
      x: Number(dims.sceneRect.x || 0),
      y: Number(dims.sceneRect.y || 0),
      width: Number(dims.sceneRect.width || 0),
      height: Number(dims.sceneRect.height || 0)
    };
  }
  if (dims && Number.isFinite(dims.sceneWidth) && Number.isFinite(dims.sceneHeight)) {
    return {
      x: Number(dims.sceneX || 0),
      y: Number(dims.sceneY || 0),
      width: Number(dims.sceneWidth || 0),
      height: Number(dims.sceneHeight || 0)
    };
  }
  const sc = scene || globalThis.canvas?.scene || null;
  return {
    x: 0,
    y: 0,
    width: Number(sc?.width || 4000),
    height: Number(sc?.height || 3000)
  };
}

/**
 * Compute exact `{ i, j }` origin offset so the top-left playable hex inside `sceneRect`
 * always maps to human coordinate `A1` (`col = 0, row = 0`), regardless of Foundry padding.
 */
export function computeSceneHexOrigin(grid, dimensions = null, scene = null) {
  if (!grid || typeof grid.getOffset !== "function" || typeof grid.getCenterPoint !== "function") {
    return { i: 0, j: 0 };
  }
  const rect = getSceneRect(dimensions, scene);
  const sx = Number(grid.sizeX || grid.size || 100);
  const sy = Number(grid.sizeY || grid.size || 100);
  const eps = 1e-4;

  const seed = grid.getOffset({ x: rect.x + sx * 0.6, y: rect.y + sy * 0.6 });
  let minI = Number.isFinite(seed?.i) ? Math.trunc(seed.i) : 0;
  let minJ = Number.isFinite(seed?.j) ? Math.trunc(seed.j) : 0;

  const rowMaxY = (i, jRef) =>
    Math.max(
      Number(grid.getCenterPoint({ i, j: jRef })?.y ?? -Infinity),
      Number(grid.getCenterPoint({ i, j: jRef + 1 })?.y ?? -Infinity)
    );

  const colMaxX = (iRef, j) =>
    Math.max(
      Number(grid.getCenterPoint({ i: iRef, j })?.x ?? -Infinity),
      Number(grid.getCenterPoint({ i: iRef + 1, j })?.x ?? -Infinity)
    );

  // Walk minI to the smallest row whose center lies strictly inside rect.y
  for (let guard = 0; guard < 24 && rowMaxY(minI - 1, minJ) > rect.y + eps; guard++) {
    minI--;
  }
  for (let guard = 0; guard < 24 && rowMaxY(minI, minJ) <= rect.y + eps; guard++) {
    minI++;
  }

  // Walk minJ to the smallest column whose center lies strictly inside rect.x
  for (let guard = 0; guard < 24 && colMaxX(minI, minJ - 1) > rect.x + eps; guard++) {
    minJ--;
  }
  for (let guard = 0; guard < 24 && colMaxX(minI, minJ) <= rect.x + eps; guard++) {
    minJ++;
  }

  return { i: minI, j: minJ };
}

/**
 * Retrieve the 6 exact vertex points `{ x, y }` for a hex offset, preferring Foundry v13's
 * native `grid.getVertices(offset)`, falling back cleanly to `grid.getShape()` or analytical vertices.
 */
export function getHexVertices(grid, offset, center = null) {
  if (grid && typeof grid.getVertices === "function") {
    const verts = grid.getVertices(offset);
    if (Array.isArray(verts) && verts.length >= 6) {
      return verts.map(p => ({ x: Number(p.x), y: Number(p.y) }));
    }
  }
  const c = center || grid?.getCenterPoint?.(offset) || { x: 0, y: 0 };
  if (grid && typeof grid.getShape === "function") {
    const shape = grid.getShape();
    if (Array.isArray(shape) && shape.length >= 6) {
      return shape.map(p => ({ x: c.x + Number(p.x), y: c.y + Number(p.y) }));
    }
  }
  const fallback = createAnalyticalHexGrid({
    type: grid?.type ?? HEX_GRID_TYPES.HEXODDR,
    size: grid?.size ?? 100,
    sizeX: grid?.sizeX,
    sizeY: grid?.sizeY
  });
  return fallback.getShape().map(p => ({ x: c.x + p.x, y: c.y + p.y }));
}

/**
 * Pull polygon vertices smoothly inward toward `center` by `insetPx` pixels so adjacent
 * hexagonal borders remain crisp and never overlap.
 */
export function insetPolygon(vertices, center, insetPx = 1.5) {
  if (!Array.isArray(vertices) || vertices.length < 3 || !center) return vertices || [];
  const inset = Math.max(0, Number(insetPx) || 0);
  if (inset === 0) return vertices.map(v => ({ x: v.x, y: v.y }));
  return vertices.map(v => {
    const dx = v.x - center.x;
    const dy = v.y - center.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= inset + 1e-4) return { x: center.x, y: center.y };
    const ratio = (dist - inset) / dist;
    return {
      x: center.x + dx * ratio,
      y: center.y + dy * ratio
    };
  });
}

function isCenterInsideSceneBounds(center, rect, grid) {
  if (!center || !rect) return true;
  if (rect.width <= 0 || rect.height <= 0) return true;
  const sx = Number(grid?.sizeX || grid?.size || 100);
  const sy = Number(grid?.sizeY || grid?.size || 100);
  const marginX = sx * 0.28;
  const marginY = sy * 0.28;
  return (
    center.x >= rect.x - marginX &&
    center.x <= rect.x + rect.width + marginX &&
    center.y >= rect.y - marginY &&
    center.y <= rect.y + rect.height + marginY
  );
}

/**
 * Resolve any canvas pixel point `{ x, y }` to its exact hexagonal cell, human coordinate (`F12`),
 * center point, and 6-vertex polygon.
 */
export function resolveHexAtPoint(point, { grid = null, dimensions = null, scene = null, origin = null } = {}) {
  const activeGrid = resolveActiveHexGrid({ grid, scene });
  if (!activeGrid || !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;

  const rawOffset = activeGrid.getOffset({ x: point.x, y: point.y });
  if (!rawOffset || !Number.isFinite(rawOffset.i) || !Number.isFinite(rawOffset.j)) return null;

  const offset = { i: Math.trunc(rawOffset.i), j: Math.trunc(rawOffset.j) };
  const baseOrigin = origin || computeSceneHexOrigin(activeGrid, dimensions, scene);
  const row = offset.i - baseOrigin.i;
  const col = offset.j - baseOrigin.j;
  const center = activeGrid.getCenterPoint(offset);
  const vertices = getHexVertices(activeGrid, offset, center);
  const rect = getSceneRect(dimensions, scene);
  const coord = formatHexCoord(col, row);
  const inBounds = Boolean(coord) && isCenterInsideSceneBounds(center, rect, activeGrid);

  return {
    coord,
    col,
    row,
    offset,
    center: { x: Number(center.x), y: Number(center.y) },
    vertices,
    inBounds
  };
}

/**
 * Inverse resolver: given a human coordinate (`"F12"`), compute its exact `{ i, j }` offset,
 * canvas pixel center, and 6-vertex polygon.
 */
export function resolveHexByCoord(coordStr, { grid = null, dimensions = null, scene = null, origin = null } = {}) {
  const parsed = parseHexCoord(coordStr);
  if (!parsed) return null;
  const activeGrid = resolveActiveHexGrid({ grid, scene });
  if (!activeGrid) return null;

  const baseOrigin = origin || computeSceneHexOrigin(activeGrid, dimensions, scene);
  const offset = {
    i: baseOrigin.i + parsed.row,
    j: baseOrigin.j + parsed.col
  };
  const center = activeGrid.getCenterPoint(offset);
  const vertices = getHexVertices(activeGrid, offset, center);
  const rect = getSceneRect(dimensions, scene);
  const inBounds = isCenterInsideSceneBounds(center, rect, activeGrid);

  return {
    coord: parsed.coord,
    col: parsed.col,
    row: parsed.row,
    offset,
    center: { x: Number(center.x), y: Number(center.y) },
    vertices,
    inBounds
  };
}

/**
 * Enumerate playable hexes within `sceneRect` (optionally culled to a world-space `bounds`
 * rectangle `{ minX, minY, maxX, maxY }` for ultra-fast coordinate overlays on huge maps).
 */
export function enumerateSceneHexes({
  grid = null,
  dimensions = null,
  scene = null,
  origin = null,
  bounds = null,
  maxCount = 25000
} = {}) {
  const activeGrid = resolveActiveHexGrid({ grid, scene });
  if (!activeGrid) return [];

  const rect = getSceneRect(dimensions, scene);
  if (rect.width <= 0 || rect.height <= 0) return [];

  const baseOrigin = origin || computeSceneHexOrigin(activeGrid, dimensions, scene);
  const sx = Number(activeGrid.sizeX || activeGrid.size || 100);
  const sy = Number(activeGrid.sizeY || activeGrid.size || 100);

  const minX = bounds ? Math.max(rect.x, Number(bounds.minX)) : rect.x;
  const minY = bounds ? Math.max(rect.y, Number(bounds.minY)) : rect.y;
  const maxX = bounds ? Math.min(rect.x + rect.width, Number(bounds.maxX)) : rect.x + rect.width;
  const maxY = bounds ? Math.min(rect.y + rect.height, Number(bounds.maxY)) : rect.y + rect.height;

  if (maxX < minX || maxY < minY) return [];

  const tl = activeGrid.getOffset({ x: minX, y: minY });
  const tr = activeGrid.getOffset({ x: maxX, y: minY });
  const bl = activeGrid.getOffset({ x: minX, y: maxY });
  const br = activeGrid.getOffset({ x: maxX, y: maxY });

  const startI = Math.max(baseOrigin.i, Math.min(tl.i, tr.i, bl.i, br.i) - 1);
  const endI = Math.max(tl.i, tr.i, bl.i, br.i) + 1;
  const startJ = Math.max(baseOrigin.j, Math.min(tl.j, tr.j, bl.j, br.j) - 1);
  const endJ = Math.max(tl.j, tr.j, bl.j, br.j) + 1;

  const out = [];
  for (let i = startI; i <= endI; i++) {
    const row = i - baseOrigin.i;
    if (row < 0) continue;
    for (let j = startJ; j <= endJ; j++) {
      const col = j - baseOrigin.j;
      if (col < 0) continue;
      const offset = { i, j };
      const center = activeGrid.getCenterPoint(offset);
      if (
        center.x < minX - sx * 0.1 ||
        center.x > maxX + sx * 0.1 ||
        center.y < minY - sy * 0.1 ||
        center.y > maxY + sy * 0.1
      ) {
        continue;
      }
      if (!isCenterInsideSceneBounds(center, rect, activeGrid)) continue;
      const coord = formatHexCoord(col, row);
      if (!coord) continue;
      out.push({
        coord,
        col,
        row,
        offset,
        center: { x: Number(center.x), y: Number(center.y) }
      });
      if (out.length >= maxCount) return out;
    }
  }
  return out;
}
