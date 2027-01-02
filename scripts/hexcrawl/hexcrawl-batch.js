/**
 * Coria Hexcrawl — GM-Only Batch Import/Export (JSON) & Quick Atlas Navigator
 *
 * Enables the GM to:
 *  - Export all hexes of the active hexagonal scene into a clean, sorted JSON package
 *    (optionally including the Player Notebook / Caderno do Cartógrafo).
 *  - Import a JSON batch (created from a prior export OR drafted alongside Pedro Parado)
 *    in either `merge` or `replace` mode, accepting both canonical IDs and pt-BR biome/status
 *    names and auto-filling Eldalore biome defaults when PJ/Scout are omitted.
 *  - Browse, filter, jump to, and pan the canvas directly to any populated hex on the map.
 *
 * STRICT ANTI-SPOILER INVARIANT:
 *  - Batch export, batch import, and the Batch/Atlas Navigator modal are STRICTLY GM-only.
 *  - `listPopulatedSceneHexes` for non-GM clients returns ONLY publicly accessible hexes
 *    (`explored` / `cataloged`) and NEVER reads the GM Atlas JournalEntry.
 */

import {
  DANGER_LABELS_PT,
  ELDALORE_BIOMES,
  ELDALORE_BIOMES_BY_ID,
  escapeHtml,
  getBiomePreset,
  getLeyLevelInfo,
  HEX_STATUS,
  HEX_STATUS_LABELS_PT,
  isPlayerAccessibleStatus,
  sanitizeGmHexData,
  sanitizePlayerNotebookEntry,
  sanitizePublicHexState
} from "./hexcrawl-constants.js";
import { compareHexCoords, isHexcrawlEnabled, normalizeHexCoord } from "./hexcrawl-grid.js";
import {
  getAllGmHexData,
  getAllPlayerNotebookEntries,
  getPublicHexStates,
  saveGmHexBatch,
  writePlayerNotebookEntryDirect
} from "./hexcrawl-storage.js";

export const HEXCRAWL_BATCH_SCHEMA_VERSION = 1;
export const HEXCRAWL_BATCH_TYPE = "coria-hexcrawl-batch";

function normalizeLookupText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const BIOME_LOOKUP_ALIASES = (() => {
  const map = new Map();
  for (const biome of ELDALORE_BIOMES) {
    map.set(biome.id, biome.id);
    map.set(normalizeLookupText(biome.id), biome.id);
    map.set(normalizeLookupText(biome.label), biome.id);
    map.set(normalizeLookupText(biome.shortLabel), biome.id);
    if (biome.court) {
      map.set(normalizeLookupText(biome.court), biome.id);
    }
  }
  // Extra natural pt-BR aliases the GM or Pedro Parado may write in JSON batches
  map.set("verao", "bosques-de-verao");
  map.set("bosque de verao", "bosques-de-verao");
  map.set("primavera", "clareiras-da-primavera");
  map.set("clareira da primavera", "clareiras-da-primavera");
  map.set("outono", "matas-de-outono");
  map.set("mata de outono", "matas-de-outono");
  map.set("inverno", "bosques-gelados");
  map.set("bosque gelado", "bosques-gelados");
  map.set("queimadas", "terras-queimadas");
  map.set("terra queimada", "terras-queimadas");
  map.set("charco", "charco-feerico");
  map.set("charco feerico", "charco-feerico");
  map.set("mata de espinhos", "charco-feerico");
  map.set("raizes", "coracao-das-raizes");
  map.set("coracao das raizes", "coracao-das-raizes");
  map.set("trilha", "trilha-feerica");
  map.set("trilha feerica", "trilha-feerica");
  map.set("custom", "personalizado");
  map.set("personalizado", "personalizado");
  return map;
})();

/**
 * Resolve any biome ID or pt-BR biome name into `{ biomeId, biomeCustomName }`.
 */
export function normalizeBiomeInput(rawBiome, rawCustomName = "") {
  const rawStr = String(rawBiome ?? "").trim();
  const customStr = String(rawCustomName ?? "").trim();
  if (!rawStr) {
    return { biomeId: "personalizado", biomeCustomName: customStr };
  }
  const directLower = rawStr.toLowerCase();
  if (ELDALORE_BIOMES_BY_ID[directLower]) {
    return {
      biomeId: directLower,
      biomeCustomName: directLower === "personalizado" ? customStr : ""
    };
  }
  const norm = normalizeLookupText(rawStr);
  const matched = BIOME_LOOKUP_ALIASES.get(norm);
  if (matched) {
    return {
      biomeId: matched,
      biomeCustomName: matched === "personalizado" ? customStr : ""
    };
  }
  // Partial match against known Eldalore biome labels
  for (const biome of ELDALORE_BIOMES) {
    if (biome.id === "personalizado") continue;
    const normLabel = normalizeLookupText(biome.label);
    if (norm.includes(normLabel) || normLabel.includes(norm)) {
      return { biomeId: biome.id, biomeCustomName: "" };
    }
  }
  return {
    biomeId: "personalizado",
    biomeCustomName: customStr || rawStr.slice(0, 120)
  };
}

/**
 * Resolve status strings in English or pt-BR (`amarelo`, `verde`, `inexplorado`, etc.).
 * Returns `null` when input is undefined/null/empty so merge mode can preserve current status.
 */
export function normalizeStatusInput(rawStatus) {
  if (rawStatus === undefined || rawStatus === null || rawStatus === "") return null;
  const norm = normalizeLookupText(rawStatus);
  if (!norm) return null;
  if (norm === "unexplored" || norm === "inexplorado" || norm === "oculto" || norm === "none") {
    return HEX_STATUS.UNEXPLORED;
  }
  if (norm === "explored" || norm === "explorado" || norm === "amarelo" || norm === "yellow") {
    return HEX_STATUS.EXPLORED;
  }
  if (norm === "cataloged" || norm === "catalogado" || norm === "verde" || norm === "green") {
    return HEX_STATUS.CATALOGED;
  }
  return null;
}

/**
 * Resolve danger strings in English or pt-BR (`normal`, `perigoso`, `extremo`).
 */
export function normalizeDangerInput(rawDanger) {
  const norm = normalizeLookupText(rawDanger);
  if (norm === "dangerous" || norm === "perigoso" || norm === "alto" || norm === "high") {
    return "dangerous";
  }
  if (norm === "extreme" || norm === "extremo" || norm === "mortal" || norm === "deadly") {
    return "extreme";
  }
  return "normal";
}

function slugifyFilename(name) {
  const slug = String(name || "cena")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "cena";
}

/**
 * Build a clean, deterministic, coordinate-sorted JSON export payload for a scene.
 */
export function buildExportBatchPayload({
  sceneName = "",
  gmHexes = {},
  publicStates = {},
  notebookEntries = {},
  includeNotebook = false,
  exportedAt = new Date().toISOString()
} = {}) {
  const allCoordsSet = new Set([
    ...Object.keys(gmHexes || {}),
    ...Object.keys(publicStates || {}),
    ...(includeNotebook ? Object.keys(notebookEntries || {}) : [])
  ]);

  const sortedCoords = Array.from(allCoordsSet)
    .map(normalizeHexCoord)
    .filter(Boolean)
    .sort(compareHexCoords);

  const hexes = {};
  for (const coord of sortedCoords) {
    const rawGm = gmHexes?.[coord] || null;
    const pub = sanitizePublicHexState(publicStates?.[coord]);
    const gm = sanitizeGmHexData(coord, rawGm || {});

    const item = {
      name: gm.name,
      biomeId: gm.biomeId,
      ...(gm.biomeId === "personalizado" && gm.biomeCustomName
        ? { biomeCustomName: gm.biomeCustomName }
        : {}),
      pjCost: gm.pjCost,
      scoutMod: gm.scoutMod,
      leyLevel: gm.leyLevel,
      danger: gm.danger,
      court: gm.court,
      status: pub.status,
      thoroughlyExplored: pub.thoroughlyExplored,
      subHexes: gm.subHexes.map(sh => ({
        index: sh.index,
        label: sh.label,
        checked: sh.checked
      })),
      notes: gm.notes
    };

    if (includeNotebook && notebookEntries?.[coord]) {
      const nb = sanitizePlayerNotebookEntry(coord, notebookEntries[coord]);
      if (nb.title || nb.notes.trim()) {
        item.notebook = {
          title: nb.title,
          notes: nb.notes
        };
      }
    }

    hexes[coord] = item;
  }

  return {
    schemaVersion: HEXCRAWL_BATCH_SCHEMA_VERSION,
    type: HEXCRAWL_BATCH_TYPE,
    sceneName: String(sceneName || ""),
    exportedAt: String(exportedAt),
    hexes
  };
}

/**
 * Parse and validate a JSON string or plain object into structured GM Atlas entries,
 * optional public status updates, and optional Player Notebook entries.
 *
 * Accepts:
 *  - `{ hexes: { "F12": { ... } } }`
 *  - `{ hexes: [ { coord: "F12", ... } ] }`
 *  - `[ { coord: "F12", ... } ]`
 *  - `{ "F12": { ... } }`
 */
export function parseHexcrawlBatchJson(rawInput) {
  let parsed = rawInput;
  if (typeof rawInput === "string") {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return {
        ok: false,
        error: "Cole ou selecione um arquivo JSON com os hexágonos antes de importar.",
        gmHexesByCoord: {},
        publicStatesByCoord: {},
        notebookByCoord: {},
        invalidEntries: [],
        warnings: [],
        summary: { totalValid: 0, withStatus: 0, withNotebook: 0 }
      };
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      return {
        ok: false,
        error: `JSON inválido: ${err.message}`,
        gmHexesByCoord: {},
        publicStatesByCoord: {},
        notebookByCoord: {},
        invalidEntries: [],
        warnings: [],
        summary: { totalValid: 0, withStatus: 0, withNotebook: 0 }
      };
    }
  }

  if (!parsed || typeof parsed !== "object") {
    return {
      ok: false,
      error: "O conteúdo JSON precisa ser um objeto ou lista de hexágonos.",
      gmHexesByCoord: {},
      publicStatesByCoord: {},
      notebookByCoord: {},
      invalidEntries: [],
      warnings: [],
      summary: { totalValid: 0, withStatus: 0, withNotebook: 0 }
    };
  }

  let pairs = [];
  if (Array.isArray(parsed)) {
    pairs = parsed.map((entry, idx) => [entry?.coord ?? entry?.coordenada ?? `#${idx + 1}`, entry]);
  } else if (Array.isArray(parsed.hexes)) {
    pairs = parsed.hexes.map((entry, idx) => [entry?.coord ?? entry?.coordenada ?? `#${idx + 1}`, entry]);
  } else if (parsed.hexes && typeof parsed.hexes === "object") {
    pairs = Object.entries(parsed.hexes);
  } else {
    // Allow shorthand root map `{ "A1": { ... }, "F12": { ... } }`
    const candidateEntries = Object.entries(parsed).filter(([key]) => Boolean(normalizeHexCoord(key)));
    if (candidateEntries.length > 0) {
      pairs = candidateEntries;
    } else {
      return {
        ok: false,
        error: 'Formato não reconhecido: esperado campo "hexes" (objeto por coordenada ou lista).',
        gmHexesByCoord: {},
        publicStatesByCoord: {},
        notebookByCoord: {},
        invalidEntries: [],
        warnings: [],
        summary: { totalValid: 0, withStatus: 0, withNotebook: 0 }
      };
    }
  }

  const gmHexesByCoord = {};
  const publicStatesByCoord = {};
  const notebookByCoord = {};
  const invalidEntries = [];
  const warnings = [];

  for (const [rawKey, rawVal] of pairs) {
    if (!rawVal || typeof rawVal !== "object" || Array.isArray(rawVal)) {
      invalidEntries.push(String(rawKey));
      warnings.push(`Entrada ignorada (${String(rawKey)}): formato de hex inválido.`);
      continue;
    }
    const coord = normalizeHexCoord(rawVal.coord ?? rawVal.coordenada ?? rawKey);
    if (!coord) {
      invalidEntries.push(String(rawKey));
      warnings.push(`Coordenada inválida ignorada: "${String(rawKey)}".`);
      continue;
    }

    const { biomeId, biomeCustomName } = normalizeBiomeInput(
      rawVal.biomeId ?? rawVal.biome ?? rawVal.bioma,
      rawVal.biomeCustomName ?? rawVal.biomaPersonalizado
    );
    const preset = getBiomePreset(biomeId);

    const hasExplicitPj =
      rawVal.pjCost !== undefined && rawVal.pjCost !== null && rawVal.pjCost !== "";
    const hasExplicitScout =
      rawVal.scoutMod !== undefined && rawVal.scoutMod !== null && rawVal.scoutMod !== "";

    const rawCourt = rawVal.court ?? rawVal.corte ?? rawVal.regiao;
    const court =
      rawCourt !== undefined && rawCourt !== null ? String(rawCourt) : preset.court;

    const sanitizedGm = sanitizeGmHexData(coord, {
      name: rawVal.name ?? rawVal.nome ?? "",
      biomeId,
      biomeCustomName,
      pjCost: hasExplicitPj ? rawVal.pjCost : preset.pjCost,
      scoutMod: hasExplicitScout ? rawVal.scoutMod : preset.scoutMod,
      leyLevel: rawVal.leyLevel ?? rawVal.ley ?? rawVal.nivelLey ?? 0,
      danger: normalizeDangerInput(rawVal.danger ?? rawVal.periculosidade ?? "normal"),
      court,
      subHexes: rawVal.subHexes ?? rawVal.subhexes ?? [],
      notes: rawVal.notes ?? rawVal.notas ?? ""
    });

    gmHexesByCoord[coord] = sanitizedGm;

    const explicitStatus = normalizeStatusInput(rawVal.status);
    const hasExplicitThorough =
      rawVal.thoroughlyExplored !== undefined || rawVal.exploracaoMinuciosa !== undefined;
    if (explicitStatus !== null || hasExplicitThorough) {
      publicStatesByCoord[coord] = {
        status: explicitStatus ?? HEX_STATUS.UNEXPLORED,
        hasExplicitStatus: explicitStatus !== null,
        thoroughlyExplored: Boolean(rawVal.thoroughlyExplored ?? rawVal.exploracaoMinuciosa ?? false),
        hasExplicitThorough
      };
    }

    const rawNb = rawVal.notebook ?? rawVal.caderno;
    if (rawNb && typeof rawNb === "object") {
      const nb = sanitizePlayerNotebookEntry(coord, {
        title: rawNb.title ?? rawNb.titulo ?? "",
        notes: rawNb.notes ?? rawNb.notas ?? ""
      });
      if (nb.title || nb.notes.trim()) {
        notebookByCoord[coord] = nb;
      }
    }
  }

  const totalValid = Object.keys(gmHexesByCoord).length;
  if (totalValid === 0) {
    return {
      ok: false,
      error:
        invalidEntries.length > 0
          ? `Nenhum hexágono válido encontrado (${invalidEntries.length} coordenada(s) inválida(s)).`
          : "O lote JSON não contém nenhum hexágono.",
      gmHexesByCoord,
      publicStatesByCoord,
      notebookByCoord,
      invalidEntries,
      warnings,
      summary: { totalValid: 0, withStatus: 0, withNotebook: 0 }
    };
  }

  return {
    ok: true,
    error: null,
    gmHexesByCoord,
    publicStatesByCoord,
    notebookByCoord,
    invalidEntries,
    warnings,
    summary: {
      totalValid,
      withStatus: Object.keys(publicStatesByCoord).length,
      withNotebook: Object.keys(notebookByCoord).length
    }
  };
}

/**
 * List all populated hexes in a scene, sorted naturally (A1, A2, B1, F12...).
 * STRICT ANTI-SPOILER: Non-GM clients ONLY receive publicly accessible (`explored`/`cataloged`) hexes!
 */
export function listPopulatedSceneHexes(scene, { isGM = null, g = globalThis.game } = {}) {
  if (!scene) return [];
  const effectiveIsGM = isGM !== null ? Boolean(isGM) : Boolean(g?.user?.isGM);
  const publicStates = getPublicHexStates(scene);
  const notebookEntries = getAllPlayerNotebookEntries(scene, { g });

  if (!effectiveIsGM) {
    return Object.entries(publicStates)
      .filter(([, st]) => isPlayerAccessibleStatus(st?.status))
      .map(([coord, st]) => {
        const clean = sanitizePublicHexState(st);
        const nb = notebookEntries[coord] || null;
        return {
          coord,
          status: clean.status,
          thoroughlyExplored: clean.thoroughlyExplored,
          notebookTitle: nb?.title || "",
          hasNotebook: Boolean(nb && (nb.title || nb.notes?.trim()))
        };
      })
      .sort((a, b) => compareHexCoords(a.coord, b.coord));
  }

  const gmHexes = getAllGmHexData(scene, { g });
  const coords = new Set([
    ...Object.keys(gmHexes),
    ...Object.keys(publicStates),
    ...Object.keys(notebookEntries)
  ]);

  return Array.from(coords)
    .map(normalizeHexCoord)
    .filter(Boolean)
    .sort(compareHexCoords)
    .map(coord => {
      const gm = gmHexes[coord] || null;
      const pub = sanitizePublicHexState(publicStates[coord]);
      const nb = notebookEntries[coord] || null;
      const biome = gm ? getBiomePreset(gm.biomeId) : null;
      const biomeLabel = gm
        ? gm.biomeId === "personalizado" && gm.biomeCustomName
          ? gm.biomeCustomName
          : biome?.label || "Personalizado"
        : "—";
      const ley = gm ? getLeyLevelInfo(gm.leyLevel) : null;

      return {
        coord,
        name: gm?.name || "",
        status: pub.status,
        thoroughlyExplored: pub.thoroughlyExplored,
        biomeId: gm?.biomeId || null,
        biomeLabel,
        biomeColor: biome?.cssColor || "#94a3b8",
        pjCost: gm?.pjCost ?? null,
        leyLevel: gm ? gm.leyLevel : null,
        leyColor: ley?.cssColor || "#64748b",
        danger: gm?.danger || "normal",
        dangerLabel: DANGER_LABELS_PT[gm?.danger || "normal"] || "Normal",
        court: gm?.court || "",
        hasGmData: Boolean(gm),
        hasNotebook: Boolean(nb && (nb.title || nb.notes?.trim())),
        notebookTitle: nb?.title || ""
      };
    });
}

/**
 * GM-ONLY: Export the current scene's hexes to a JSON payload object.
 */
export function exportSceneHexcrawlBatch(
  scene,
  { includeNotebook = false, g = globalThis.game } = {}
) {
  if (!g?.user?.isGM) {
    throw new Error("[CoriaHexcrawl] Apenas o Mestre pode exportar o Atlas Hexcrawl.");
  }
  if (!scene) {
    throw new Error("[CoriaHexcrawl] Cena inválida para exportação.");
  }
  const gmHexes = getAllGmHexData(scene, { g });
  const publicStates = getPublicHexStates(scene);
  const notebookEntries = includeNotebook ? getAllPlayerNotebookEntries(scene, { g }) : {};
  return buildExportBatchPayload({
    sceneName: scene.name || scene.id,
    gmHexes,
    publicStates,
    notebookEntries,
    includeNotebook
  });
}

/**
 * GM-ONLY: Import a parsed or raw JSON batch into the active scene.
 * Supports `mode: "merge"` (preserves unlisted hexes and preserves existing status if omitted)
 * and `mode: "replace"` (replaces Atlas hexes and optionally replaces public status map).
 */
export async function applyHexcrawlBatchImport(
  scene,
  rawInput,
  {
    mode = "merge",
    includeStatus = true,
    includeNotebook = false,
    g = globalThis.game,
    JournalEntryClass = null,
    FolderClass = null
  } = {}
) {
  if (!g?.user?.isGM) {
    throw new Error("[CoriaHexcrawl] Apenas o Mestre pode importar hexágonos em lote.");
  }
  if (!scene || !isHexcrawlEnabled(scene)) {
    throw new Error("[CoriaHexcrawl] A cena precisa ter o Mapa de Hexcrawl Interativo habilitado.");
  }

  const normalizedMode = mode === "replace" ? "replace" : "merge";
  const parsed =
    rawInput && typeof rawInput === "object" && rawInput.gmHexesByCoord && rawInput.summary
      ? rawInput
      : parseHexcrawlBatchJson(rawInput);

  if (!parsed.ok) {
    return { ok: false, error: parsed.error, warnings: parsed.warnings || [] };
  }

  let publicStatesArg = null;
  if (includeStatus) {
    const existingPub = getPublicHexStates(scene);
    const resolvedPub = {};
    for (const [coord, spec] of Object.entries(parsed.publicStatesByCoord || {})) {
      const prev = existingPub[coord] || { status: HEX_STATUS.UNEXPLORED, thoroughlyExplored: false };
      resolvedPub[coord] = {
        status: spec.hasExplicitStatus ? spec.status : prev.status,
        thoroughlyExplored: spec.hasExplicitThorough
          ? spec.thoroughlyExplored
          : Boolean(prev.thoroughlyExplored)
      };
    }
    if (normalizedMode === "replace" || Object.keys(resolvedPub).length > 0) {
      publicStatesArg = resolvedPub;
    }
  }

  const result = await saveGmHexBatch(scene, parsed.gmHexesByCoord, {
    mode: normalizedMode,
    publicStatesByCoord: publicStatesArg,
    g,
    JournalEntryClass,
    FolderClass
  });

  let notebookCount = 0;
  if (includeNotebook && Object.keys(parsed.notebookByCoord || {}).length > 0) {
    for (const [coord, nb] of Object.entries(parsed.notebookByCoord)) {
      await writePlayerNotebookEntryDirect(
        scene,
        coord,
        {
          title: nb.title,
          notes: nb.notes,
          authorName: g.user?.name || "Mestre",
          authorUserId: g.user?.id || ""
        },
        { g, JournalEntryClass, FolderClass }
      );
      notebookCount++;
    }
  }

  if (typeof globalThis.Hooks?.callAll === "function") {
    globalThis.Hooks.callAll("coria.hexcrawlUpdated", {
      kind: "batch",
      sceneId: scene.id,
      mode: normalizedMode,
      count: result.count
    });
  }

  return {
    ok: true,
    mode: normalizedMode,
    count: result.count,
    notebookCount,
    warnings: parsed.warnings || [],
    hexes: result.hexes
  };
}

/* -------------------------------------------- */
/*  Pure HTML Renderer for GM Batch & Atlas UI  */
/* -------------------------------------------- */

const SAMPLE_ELDALORE_JSON = JSON.stringify(
  {
    schemaVersion: 1,
    type: HEXCRAWL_BATCH_TYPE,
    hexes: {
      A1: {
        name: "Bosque do Solstício",
        biomeId: "bosques-de-verao",
        leyLevel: 1,
        danger: "normal",
        status: "cataloged",
        thoroughlyExplored: false,
        subHexes: [{ label: "Clareira das Abelhas Douradas", checked: true }],
        notes: "Entrada segura pela borda da Corte do Verão."
      },
      B2: {
        name: "Fissura de Cinzas",
        biomeId: "terras-queimadas",
        leyLevel: 3,
        danger: "dangerous",
        status: "explored",
        thoroughlyExplored: false,
        subHexes: [{ label: "Spell Marks de Eldarion", checked: false }],
        notes: "Cinzas vítreas flutuantes; -4 em Coleta/Caça."
      }
    }
  },
  null,
  2
);

export function renderBatchDialogHtml({
  sceneName = "",
  activeTab = "atlas",
  populatedHexes = [],
  exportJsonText = "",
  includeNotebookExport = false,
  stats = { atlasCount: 0, exploredCount: 0, catalogedCount: 0, notebookCount: 0 }
} = {}) {
  const safeTab = ["atlas", "import", "export"].includes(activeTab) ? activeTab : "atlas";

  const rowsHtml =
    populatedHexes.length > 0
      ? populatedHexes
          .map(item => {
            const statusClass =
              item.status === HEX_STATUS.CATALOGED
                ? "is-cataloged"
                : item.status === HEX_STATUS.EXPLORED
                  ? "is-explored"
                  : "is-unexplored";
            const statusTitle = HEX_STATUS_LABELS_PT[item.status] || "Inexplorado";
            const searchKey = escapeHtml(
              `${item.coord} ${item.name} ${item.biomeLabel} ${item.court} ley ${item.leyLevel ?? ""} ${statusTitle}`.toLowerCase()
            );
            return `
              <div class="coria-hex-atlas-row" data-search="${searchKey}" data-coord="${escapeHtml(item.coord)}">
                <button type="button" class="coria-hex-atlas-open" data-action="openHex" data-coord="${escapeHtml(item.coord)}" title="Abrir ficha do hex ${escapeHtml(item.coord)}">
                  <span class="coria-hex-status-dot ${statusClass}" title="${escapeHtml(statusTitle)}"></span>
                  <span class="coria-hex-coord-pill">${escapeHtml(item.coord)}</span>
                  <span class="coria-hex-atlas-name">${escapeHtml(item.name || "(sem nome)")}</span>
                  <span class="coria-hex-atlas-biome" style="--hex-biome-color:${escapeHtml(item.biomeColor)}">${escapeHtml(item.biomeLabel)}</span>
                  <span class="coria-hex-ley-mini" style="--hex-ley-color:${escapeHtml(item.leyColor)}" title="Nível de Desordem Ley">Ley ${item.leyLevel ?? 0}</span>
                  ${item.thoroughlyExplored ? `<span class="coria-hex-thorough-mini" title="Exploração Minuciosa"><i class="fa-solid fa-star"></i></span>` : ""}
                  ${item.hasNotebook ? `<span class="coria-hex-nb-mini" title="Possui anotações dos jogadores"><i class="fa-solid fa-book-open"></i></span>` : ""}
                </button>
                <button type="button" class="coria-hex-icon-btn" data-action="panToHex" data-coord="${escapeHtml(item.coord)}" title="Centralizar mapa em ${escapeHtml(item.coord)}">
                  <i class="fa-solid fa-crosshairs"></i>
                </button>
              </div>
            `;
          })
          .join("")
      : `<div class="coria-hex-empty">Nenhum hexágono preenchido ainda nesta cena. Clique em um hexágono no mapa ou importe um pacote JSON.</div>`;

  return `
    <div class="coria-hexcrawl-batch-root">
      <div class="coria-hex-batch-header">
        <div class="coria-hex-batch-title">
          <i class="fa-solid fa-map-location-dot"></i>
          <span>${escapeHtml(sceneName || "Mapa Hexcrawl")}</span>
          <span class="coria-hex-batch-counts">${populatedHexes.length} hex(es)</span>
        </div>
        <div class="coria-hex-tabs" role="tablist">
          <button type="button" role="tab" class="coria-hex-tab-btn ${safeTab === "atlas" ? "is-active" : ""}" data-tab="atlas" aria-selected="${safeTab === "atlas"}">
            <i class="fa-solid fa-compass"></i> Atlas (${populatedHexes.length})
          </button>
          <button type="button" role="tab" class="coria-hex-tab-btn ${safeTab === "import" ? "is-active" : ""}" data-tab="import" aria-selected="${safeTab === "import"}">
            <i class="fa-solid fa-file-import"></i> Importar JSON
          </button>
          <button type="button" role="tab" class="coria-hex-tab-btn ${safeTab === "export" ? "is-active" : ""}" data-tab="export" aria-selected="${safeTab === "export"}">
            <i class="fa-solid fa-file-export"></i> Exportar JSON
          </button>
        </div>
      </div>

      <section class="coria-hex-tab-panel ${safeTab === "atlas" ? "is-active" : ""}" data-tab-panel="atlas">
        <div class="coria-hex-atlas-toolbar">
          <input type="search" class="coria-hex-input" name="atlasFilter" placeholder="Filtrar por coordenada (F12), nome, bioma ou Ley..." autocomplete="off" />
          <div class="coria-hex-jump-box">
            <input type="text" class="coria-hex-input coria-hex-jump-input" name="jumpCoord" placeholder="Ir para (ex.: F12)" maxlength="8" autocomplete="off" />
            <button type="button" class="coria-hex-btn coria-hex-btn-secondary" data-action="jumpToCoord">Abrir</button>
          </div>
        </div>
        <div class="coria-hex-atlas-list">${rowsHtml}</div>
      </section>

      <section class="coria-hex-tab-panel ${safeTab === "import" ? "is-active" : ""}" data-tab-panel="import">
        <div class="coria-hex-import-controls">
          <label class="coria-hex-file-btn">
            <i class="fa-solid fa-folder-open"></i> Carregar arquivo .json
            <input type="file" accept=".json,application/json" data-role="importFileInput" hidden />
          </label>
          <button type="button" class="coria-hex-btn coria-hex-btn-ghost" data-action="loadSampleJson">
            <i class="fa-solid fa-wand-magic-sparkles"></i> Exemplo Eldalore
          </button>
        </div>

        <textarea class="coria-hex-textarea coria-hex-json-box" name="importJsonText" rows="10" placeholder='Cole o JSON aqui — ex.: { "hexes": { "F12": { "name": "...", "biomeId": "matas-de-outono", "leyLevel": 2 } } }'></textarea>

        <div class="coria-hex-import-options">
          <div class="coria-hex-radio-row">
            <label class="coria-hex-radio-pill">
              <input type="radio" name="importMode" value="merge" checked />
              <span><strong>Mesclar</strong> (mantém outros hexes)</span>
            </label>
            <label class="coria-hex-radio-pill">
              <input type="radio" name="importMode" value="replace" />
              <span><strong>Substituir</strong> (sobrescreve o mapa)</span>
            </label>
          </div>
          <div class="coria-hex-check-row">
            <label class="coria-hex-checkbox">
              <input type="checkbox" name="importIncludeStatus" checked />
              <span>Aplicar status públicos (Amarelo/Verde/Minuciosa) quando presentes</span>
            </label>
            <label class="coria-hex-checkbox">
              <input type="checkbox" name="importIncludeNotebook" />
              <span>Importar também anotações do Caderno dos Jogadores quando presentes</span>
            </label>
          </div>
        </div>

        <div class="coria-hex-validation-banner" data-role="importValidation">
          Cole um lote JSON ou carregue um arquivo .json para pré-validar antes de importar.
        </div>

        <div class="coria-hex-footer">
          <span class="coria-hex-footer-meta">Atualiza automaticamente o mapa e o Diário Atlas Hexcrawl.</span>
          <button type="button" class="coria-hex-btn coria-hex-btn-primary" data-action="runBatchImport" disabled>
            <i class="fa-solid fa-check"></i> Importar Lote
          </button>
        </div>
      </section>

      <section class="coria-hex-tab-panel ${safeTab === "export" ? "is-active" : ""}" data-tab-panel="export">
        <div class="coria-hex-export-summary">
          <span><strong>${stats.atlasCount}</strong> no Atlas</span>
          <span><strong>${stats.exploredCount}</strong> Amarelo(s)</span>
          <span><strong>${stats.catalogedCount}</strong> Verde(s)</span>
          <span><strong>${stats.notebookCount}</strong> no Caderno</span>
        </div>

        <label class="coria-hex-checkbox coria-hex-export-opt">
          <input type="checkbox" name="exportIncludeNotebook" ${includeNotebookExport ? "checked" : ""} />
          <span>Incluir anotações do Caderno dos Jogadores no JSON exportado</span>
        </label>

        <textarea class="coria-hex-textarea coria-hex-json-box" name="exportJsonText" rows="11" readonly>${escapeHtml(exportJsonText)}</textarea>

        <div class="coria-hex-footer">
          <span class="coria-hex-footer-meta">Pronto para backup ou planejamento com o Pedro Parado.</span>
          <div class="coria-hex-footer-actions">
            <button type="button" class="coria-hex-btn coria-hex-btn-secondary" data-action="copyExportJson">
              <i class="fa-solid fa-copy"></i> Copiar JSON
            </button>
            <button type="button" class="coria-hex-btn coria-hex-btn-primary" data-action="downloadExportJson">
              <i class="fa-solid fa-download"></i> Baixar .json
            </button>
          </div>
        </div>
      </section>
    </div>
  `;
}

/* -------------------------------------------- */
/*  Foundry v13 ApplicationV2 GM Batch Window   */
/* -------------------------------------------- */

let _CoriaHexcrawlBatchAppClass = null;

function getCoriaHexcrawlBatchAppClass() {
  if (_CoriaHexcrawlBatchAppClass) return _CoriaHexcrawlBatchAppClass;
  const BaseAppV2 = globalThis.foundry?.applications?.api?.ApplicationV2;
  if (!BaseAppV2) return null;

  _CoriaHexcrawlBatchAppClass = class CoriaHexcrawlBatchApp extends BaseAppV2 {
    static DEFAULT_OPTIONS = {
      id: "coria-hexcrawl-batch-app",
      classes: ["coria-hexcrawl-app", "coria-hexcrawl-batch-app"],
      tag: "div",
      window: {
        title: "Atlas Hexcrawl — Navegar & Lote (JSON)",
        icon: "fa-solid fa-map-location-dot",
        resizable: true
      },
      position: {
        width: 680,
        height: 600
      }
    };

    constructor(options = {}) {
      super(options);
      this._scene = options.scene || globalThis.canvas?.scene || null;
      this._activeTab = options.initialTab || "atlas";
      this._includeNotebookExport = false;
      this._hookId = null;
      this._lastParsedImport = null;
    }

    get title() {
      const name = this._scene?.name || "Mapa Hexcrawl";
      return `Atlas Hexcrawl — ${name}`;
    }

    setScene(scene, initialTab = null) {
      if (scene) this._scene = scene;
      if (initialTab) this._activeTab = initialTab;
    }

    async _prepareContext() {
      const scene = this._scene || globalThis.canvas?.scene || null;
      const populatedHexes = listPopulatedSceneHexes(scene, { isGM: true });
      const gmHexes = getAllGmHexData(scene);
      const publicStates = getPublicHexStates(scene);
      const notebookEntries = getAllPlayerNotebookEntries(scene);
      const payload = exportSceneHexcrawlBatch(scene, {
        includeNotebook: this._includeNotebookExport
      });

      const exploredCount = Object.values(publicStates).filter(
        s => s?.status === HEX_STATUS.EXPLORED
      ).length;
      const catalogedCount = Object.values(publicStates).filter(
        s => s?.status === HEX_STATUS.CATALOGED
      ).length;

      return {
        scene,
        sceneName: scene?.name || "",
        activeTab: this._activeTab,
        populatedHexes,
        exportJsonText: JSON.stringify(payload, null, 2),
        includeNotebookExport: this._includeNotebookExport,
        stats: {
          atlasCount: Object.keys(gmHexes).length,
          exploredCount,
          catalogedCount,
          notebookCount: Object.keys(notebookEntries).length
        }
      };
    }

    async _renderHTML(context) {
      return renderBatchDialogHtml(context);
    }

    _replaceHTML(result, content) {
      if (typeof result === "string") {
        content.innerHTML = result;
      } else if (result) {
        content.replaceChildren(result);
      }
    }

    _bindUpdateHook() {
      if (this._hookId !== null || typeof globalThis.Hooks?.on !== "function") return;
      this._hookId = globalThis.Hooks.on("coria.hexcrawlUpdated", payload => {
        if (!this.rendered || !this._scene) return;
        if (payload?.sceneId && payload.sceneId !== this._scene.id) return;
        // Avoid wiping an unsaved JSON draft while GM is editing the import tab
        if (this._activeTab === "import") return;
        this.render({ force: false });
      });
    }

    _onRender(_context, _options) {
      this._bindUpdateHook();
      const root = this.element;
      if (!root) return;

      // Tab switcher (instant, zero re-render flicker)
      const tabButtons = root.querySelectorAll(".coria-hex-tab-btn[data-tab]");
      const tabPanels = root.querySelectorAll(".coria-hex-tab-panel[data-tab-panel]");
      const switchTab = tabName => {
        this._activeTab = tabName;
        for (const btn of tabButtons) {
          const isAct = btn.dataset.tab === tabName;
          btn.classList.toggle("is-active", isAct);
          btn.setAttribute("aria-selected", String(isAct));
        }
        for (const panel of tabPanels) {
          panel.classList.toggle("is-active", panel.dataset.tabPanel === tabName);
        }
        if (tabName === "export") {
          refreshExportPreview();
        }
      };

      for (const btn of tabButtons) {
        btn.addEventListener("click", () => switchTab(btn.dataset.tab));
      }

      // Atlas quick filter
      const filterInput = root.querySelector('input[name="atlasFilter"]');
      if (filterInput) {
        filterInput.addEventListener("input", () => {
          const q = filterInput.value.trim().toLowerCase();
          for (const row of root.querySelectorAll(".coria-hex-atlas-row")) {
            const hay = row.dataset.search || "";
            row.style.display = !q || hay.includes(q) ? "" : "none";
          }
        });
      }

      // Atlas row actions (Open Hex Sheet / Pan to Hex)
      for (const openBtn of root.querySelectorAll('[data-action="openHex"]')) {
        openBtn.addEventListener("click", () => {
          const coord = openBtn.dataset.coord;
          if (coord) {
            globalThis.CoriaHexcrawl?.openHex?.(coord, { scene: this._scene });
          }
        });
      }
      for (const panBtn of root.querySelectorAll('[data-action="panToHex"]')) {
        panBtn.addEventListener("click", () => {
          const coord = panBtn.dataset.coord;
          if (coord) {
            globalThis.CoriaHexcrawl?.panToHex?.(coord, { scene: this._scene });
          }
        });
      }

      // Direct coordinate jump
      const jumpInput = root.querySelector('input[name="jumpCoord"]');
      const runJump = () => {
        const clean = normalizeHexCoord(jumpInput?.value || "");
        if (!clean) {
          globalThis.ui?.notifications?.warn?.("Informe uma coordenada válida (ex.: A1, F12).");
          return;
        }
        globalThis.CoriaHexcrawl?.openHex?.(clean, { scene: this._scene });
      };
      root.querySelector('[data-action="jumpToCoord"]')?.addEventListener("click", runJump);
      jumpInput?.addEventListener("keydown", ev => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          runJump();
        }
      });

      // Import JSON live validation
      const importTextarea = root.querySelector('textarea[name="importJsonText"]');
      const validationBanner = root.querySelector('[data-role="importValidation"]');
      const importBtn = root.querySelector('[data-action="runBatchImport"]');
      const fileInput = root.querySelector('[data-role="importFileInput"]');

      const validateImportText = () => {
        const raw = importTextarea?.value || "";
        if (!raw.trim()) {
          this._lastParsedImport = null;
          if (validationBanner) {
            validationBanner.className = "coria-hex-validation-banner";
            validationBanner.textContent =
              "Cole um lote JSON ou carregue um arquivo .json para pré-validar antes de importar.";
          }
          if (importBtn) importBtn.disabled = true;
          return;
        }
        const parsed = parseHexcrawlBatchJson(raw);
        this._lastParsedImport = parsed;
        if (parsed.ok) {
          const parts = [`${parsed.summary.totalValid} hex(es) válido(s)`];
          if (parsed.summary.withStatus > 0) parts.push(`${parsed.summary.withStatus} com status`);
          if (parsed.summary.withNotebook > 0) {
            parts.push(`${parsed.summary.withNotebook} com Caderno`);
          }
          if (parsed.warnings.length > 0) {
            parts.push(`${parsed.warnings.length} aviso(s)`);
          }
          if (validationBanner) {
            validationBanner.className = "coria-hex-validation-banner is-ok";
            validationBanner.textContent = `Pronto para importar: ${parts.join(" · ")}.`;
          }
          if (importBtn) importBtn.disabled = false;
        } else {
          if (validationBanner) {
            validationBanner.className = "coria-hex-validation-banner is-error";
            validationBanner.textContent = parsed.error || "JSON inválido.";
          }
          if (importBtn) importBtn.disabled = true;
        }
      };

      importTextarea?.addEventListener("input", validateImportText);

      fileInput?.addEventListener("change", async () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          if (importTextarea) importTextarea.value = text;
          validateImportText();
        } catch (err) {
          globalThis.ui?.notifications?.error?.(`Erro ao ler arquivo JSON: ${err.message}`);
        } finally {
          fileInput.value = "";
        }
      });

      root.querySelector('[data-action="loadSampleJson"]')?.addEventListener("click", () => {
        if (importTextarea) importTextarea.value = SAMPLE_ELDALORE_JSON;
        validateImportText();
      });

      importBtn?.addEventListener("click", async () => {
        if (!this._lastParsedImport?.ok) return;
        const mode =
          root.querySelector('input[name="importMode"]:checked')?.value === "replace"
            ? "replace"
            : "merge";
        const includeStatus = Boolean(root.querySelector('input[name="importIncludeStatus"]')?.checked);
        const includeNotebook = Boolean(
          root.querySelector('input[name="importIncludeNotebook"]')?.checked
        );

        importBtn.disabled = true;
        try {
          const res = await applyHexcrawlBatchImport(this._scene, this._lastParsedImport, {
            mode,
            includeStatus,
            includeNotebook
          });
          if (!res.ok) {
            globalThis.ui?.notifications?.error?.(res.error || "Falha ao importar lote JSON.");
            importBtn.disabled = false;
            return;
          }
          globalThis.CoriaHexcrawl?.renderOverlay?.();
          globalThis.ui?.notifications?.info?.(
            `Lote importado (${mode === "replace" ? "substituir" : "mesclar"}): ${res.count} hex(es) atualizados no mapa e no Atlas Hexcrawl.`
          );
          this._activeTab = "atlas";
          await this.render({ force: true });
        } catch (err) {
          console.warn("[CoriaHexcrawl] Batch import error:", err);
          globalThis.ui?.notifications?.error?.(err?.message || "Erro ao importar lote.");
          importBtn.disabled = false;
        }
      });

      // Export actions
      const exportTextarea = root.querySelector('textarea[name="exportJsonText"]');
      const exportNotebookCb = root.querySelector('input[name="exportIncludeNotebook"]');

      const refreshExportPreview = () => {
        if (!this._scene || !exportTextarea) return;
        const payload = exportSceneHexcrawlBatch(this._scene, {
          includeNotebook: this._includeNotebookExport
        });
        exportTextarea.value = JSON.stringify(payload, null, 2);
      };

      exportNotebookCb?.addEventListener("change", () => {
        this._includeNotebookExport = Boolean(exportNotebookCb.checked);
        refreshExportPreview();
      });

      root.querySelector('[data-action="copyExportJson"]')?.addEventListener("click", async () => {
        const text = exportTextarea?.value || "";
        try {
          await globalThis.navigator?.clipboard?.writeText?.(text);
          globalThis.ui?.notifications?.info?.("JSON do Atlas Hexcrawl copiado para a área de transferência!");
        } catch (_err) {
          exportTextarea?.select?.();
          globalThis.document?.execCommand?.("copy");
          globalThis.ui?.notifications?.info?.("JSON selecionado para cópia.");
        }
      });

      root.querySelector('[data-action="downloadExportJson"]')?.addEventListener("click", () => {
        const text = exportTextarea?.value || "{}";
        const filename = `hexcrawl-${slugifyFilename(this._scene?.name || "mapa")}.json`;
        const blob = new Blob([text], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = globalThis.document.createElement("a");
        a.href = url;
        a.download = filename;
        globalThis.document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        globalThis.ui?.notifications?.info?.(`Arquivo ${filename} baixado com sucesso.`);
      });
    }

    _onClose(_options) {
      if (this._hookId !== null && typeof globalThis.Hooks?.off === "function") {
        globalThis.Hooks.off("coria.hexcrawlUpdated", this._hookId);
        this._hookId = null;
      }
      if (CoriaHexcrawlBatchManager._activeApp === this) {
        CoriaHexcrawlBatchManager._activeApp = null;
      }
    }
  };

  return _CoriaHexcrawlBatchAppClass;
}

export class CoriaHexcrawlBatchManager {
  static _activeApp = null;

  static async open({ scene = null, initialTab = "atlas", g = globalThis.game } = {}) {
    // STRICT ANTI-SPOILER GUARD: Non-GM players NEVER access Batch/Atlas tools!
    if (!g?.user?.isGM) {
      return { opened: false, reason: "gm_only" };
    }
    const targetScene = scene || globalThis.canvas?.scene || null;
    if (!targetScene || !isHexcrawlEnabled(targetScene)) {
      globalThis.ui?.notifications?.warn?.(
        "Habilite o Mapa de Hexcrawl Interativo nesta cena para abrir o Atlas."
      );
      return { opened: false, reason: "disabled" };
    }

    const AppCls = getCoriaHexcrawlBatchAppClass();
    if (!AppCls) {
      return { opened: false, reason: "unavailable" };
    }

    if (this._activeApp) {
      this._activeApp.setScene(targetScene, initialTab);
      await this._activeApp.render({ force: true });
      this._activeApp.bringToFront?.();
      return { opened: true, app: this._activeApp };
    }

    const app = new AppCls({ scene: targetScene, initialTab });
    this._activeApp = app;
    await app.render({ force: true });
    return { opened: true, app };
  }

  static async close() {
    if (this._activeApp && typeof this._activeApp.close === "function") {
      try {
        await this._activeApp.close();
      } catch (_e) {
        // ignore
      }
    }
    this._activeApp = null;
  }

  static resetForTests() {
    this._activeApp = null;
    _CoriaHexcrawlBatchAppClass = null;
  }
}
