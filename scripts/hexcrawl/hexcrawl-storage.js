/**
 * Coria Hexcrawl — Strict Anti-Spoiler Persistence & Mirrored JournalEntry Storage
 *
 * Three cleanly isolated persistence layers:
 *  1. Public Scene Flag (`scene.flags["altarion-aitusa"].hexcrawl`):
 *     Contains ONLY `{ enabled: boolean, hexes: { [COORD]: { status, thoroughlyExplored } } }`.
 *     Unexplored default hexes are omitted completely so players cannot even see which hexes have GM prep.
 *  2. GM-Only Atlas JournalEntry (`"Atlas Hexcrawl — <Nome da Cena>"`, `ownership.default = 0`):
 *     Stores ALL secret GM fields (secret name, biome, PJ cost, Scout mod, Ley 0–5, danger,
 *     court/region, 7 sub-hexes, GM secret notes) PLUS a continuously mirrored human-readable
 *     HTML page sorted by coordinate so the GM and Pedro Parado can read it live.
 *     NEVER accessible to non-GM clients.
 *  3. Player Notebook JournalEntry (`"Caderno do Cartógrafo — <Nome da Cena>"`, `ownership.default = 2`):
 *     Stores freeform player field notes (`{ title, notes, updatedAt, updatedBy, updatedById }`)
 *     with real-time Foundry sync for all clients, written strictly by the active GM (directly or
 *     via validated GM socket relay).
 */

import {
  ATLAS_ROLE,
  ATLAS_TITLE_PREFIX,
  DANGER_LABELS_PT,
  escapeHtml,
  getBiomePreset,
  getLeyLevelInfo,
  HEX_STATUS,
  HEX_STATUS_LABELS_PT,
  HEXCRAWL_FOLDER_NAME,
  HEXCRAWL_SCENE_FLAG,
  isDefaultPublicHexState,
  isPlayerAccessibleStatus,
  MODULE_ID,
  NOTEBOOK_ROLE,
  NOTEBOOK_TITLE_PREFIX,
  sanitizeGmHexData,
  sanitizePlayerNotebookEntry,
  sanitizePublicHexcrawlFlag,
  sanitizePublicHexState
} from "./hexcrawl-constants.js";
import { compareHexCoords, normalizeHexCoord } from "./hexcrawl-grid.js";

const ATLAS_FLAG_KEY = "coriaHexcrawlAtlas";
const NOTEBOOK_FLAG_KEY = "coriaHexcrawlNotebook";
const ROLE_FLAG_KEY = "coriaHexcrawlRole";
const SCENE_ID_FLAG_KEY = "coriaHexcrawlSceneId";
const MIRROR_PAGE_FLAG_KEY = "coriaHexcrawlMirrorPage";

const _sceneWriteQueues = new Map();

/**
 * Serialize async writes per scene so rapid/concurrent edits (e.g. multiple players saving
 * via GM socket relay) never overwrite each other.
 */
export function enqueueSceneWrite(sceneId, taskFn) {
  const key = String(sceneId || "global");
  const prev = _sceneWriteQueues.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(() => taskFn());
  const tracked = next.finally(() => {
    if (_sceneWriteQueues.get(key) === tracked) {
      _sceneWriteQueues.delete(key);
    }
  });
  _sceneWriteQueues.set(key, tracked);
  return next;
}

function getCollectionArray(collection) {
  if (!collection) return [];
  if (Array.isArray(collection)) return collection;
  if (Array.isArray(collection.contents)) return collection.contents;
  if (typeof collection[Symbol.iterator] === "function") return Array.from(collection);
  return [];
}

function readFlag(doc, key) {
  if (!doc) return undefined;
  if (typeof doc.getFlag === "function") {
    try {
      const v = doc.getFlag(MODULE_ID, key);
      if (v !== undefined) return v;
    } catch (_e) {
      // fallback to raw flags object
    }
  }
  return doc.flags?.[MODULE_ID]?.[key];
}

function resolveDocumentClass(name, override = null) {
  if (override) return override;
  return globalThis[name] || null;
}

function buildGmOnlyOwnership(g = globalThis.game) {
  const NONE = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.NONE ?? 0;
  const OWNER = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  const ownership = { default: NONE };
  for (const user of getCollectionArray(g?.users)) {
    if (!user?.id) continue;
    if (user.isGM) ownership[user.id] = OWNER;
    else ownership[user.id] = NONE;
  }
  return ownership;
}

function buildPlayerObserverOwnership(g = globalThis.game) {
  const OBSERVER = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OBSERVER ?? 2;
  const OWNER = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  const ownership = { default: OBSERVER };
  for (const user of getCollectionArray(g?.users)) {
    if (!user?.id) continue;
    if (user.isGM) ownership[user.id] = OWNER;
  }
  return ownership;
}

async function ensureHexcrawlJournalFolder({ g = globalThis.game, FolderClass = null } = {}) {
  if (!g?.user?.isGM) return null;
  const FClass = resolveDocumentClass("Folder", FolderClass);
  if (!FClass || typeof FClass.create !== "function") return null;

  const folders = getCollectionArray(g.folders);
  const existing = folders.find(
    f =>
      f &&
      String(f.type || "") === "JournalEntry" &&
      String(f.name || "").trim().toLowerCase() === HEXCRAWL_FOLDER_NAME.toLowerCase()
  );
  if (existing) return existing.id || existing._id || null;

  try {
    const created = await FClass.create({
      name: HEXCRAWL_FOLDER_NAME,
      type: "JournalEntry",
      color: "#2d5a3c",
      flags: {
        [MODULE_ID]: {
          coriaHexcrawlFolder: true
        }
      }
    });
    return created?.id || created?._id || null;
  } catch (err) {
    console.warn("[CoriaHexcrawl] Could not create Hexcrawl journal folder:", err);
    return null;
  }
}

/* -------------------------------------------- */
/*  1. Public Scene Layer (Status Only)         */
/* -------------------------------------------- */

export function getPublicHexcrawlConfig(scene) {
  if (!scene) return { enabled: false, hexes: {} };
  const raw = readFlag(scene, HEXCRAWL_SCENE_FLAG);
  return sanitizePublicHexcrawlFlag(raw, normalizeHexCoord);
}

export function getPublicHexStates(scene) {
  return getPublicHexcrawlConfig(scene).hexes;
}

export function getPublicHexState(scene, coord) {
  const cleanCoord = normalizeHexCoord(coord);
  if (!cleanCoord || !scene) {
    return { status: HEX_STATUS.UNEXPLORED, thoroughlyExplored: false };
  }
  const states = getPublicHexStates(scene);
  return states[cleanCoord]
    ? sanitizePublicHexState(states[cleanCoord])
    : { status: HEX_STATUS.UNEXPLORED, thoroughlyExplored: false };
}

/**
 * GM-ONLY: Update the minimal public visual status of a single hex on the Scene.
 * Deletes the key completely if reverted to `{ status: "unexplored", thoroughlyExplored: false }`.
 */
export async function setPublicHexState(
  scene,
  coord,
  nextState,
  { g = globalThis.game, syncAtlasMirror = true } = {}
) {
  if (!g?.user?.isGM) {
    throw new Error("[CoriaHexcrawl] Apenas o Mestre pode alterar o status público dos hexágonos.");
  }
  if (!scene || typeof scene.update !== "function") {
    throw new Error("[CoriaHexcrawl] Cena inválida para atualização de status do Hexcrawl.");
  }
  const cleanCoord = normalizeHexCoord(coord);
  if (!cleanCoord) {
    throw new Error(`[CoriaHexcrawl] Coordenada hexagonal inválida: "${coord}".`);
  }
  const clean = sanitizePublicHexState(nextState);

  return enqueueSceneWrite(scene.id, async () => {
    const updateData = {};
    if (isDefaultPublicHexState(clean)) {
      updateData[`flags.${MODULE_ID}.${HEXCRAWL_SCENE_FLAG}.hexes.-=${cleanCoord}`] = null;
    } else {
      updateData[`flags.${MODULE_ID}.${HEXCRAWL_SCENE_FLAG}.hexes.${cleanCoord}`] = {
        status: clean.status,
        thoroughlyExplored: clean.thoroughlyExplored
      };
    }
    await scene.update(updateData);

    if (syncAtlasMirror) {
      await _refreshGmAtlasMirrorPageUnsafe(scene, { g });
      await _refreshNotebookMirrorPageUnsafe(scene, { g });
    }
    return { coord: cleanCoord, ...clean };
  });
}

/**
 * GM-ONLY: Update multiple public hex states atomically on the Scene.
 */
export async function setPublicHexStatesBatch(
  scene,
  statesByCoord = {},
  { mode = "merge", g = globalThis.game, syncAtlasMirror = true } = {}
) {
  if (!g?.user?.isGM) {
    throw new Error("[CoriaHexcrawl] Apenas o Mestre pode atualizar status em lote.");
  }
  if (!scene || typeof scene.update !== "function") {
    throw new Error("[CoriaHexcrawl] Cena inválida.");
  }

  return enqueueSceneWrite(scene.id, async () => {
    const existing = getPublicHexStates(scene);
    const updateData = {};
    const touched = new Set();

    for (const [rawKey, rawVal] of Object.entries(statesByCoord || {})) {
      const cleanCoord = normalizeHexCoord(rawKey);
      if (!cleanCoord) continue;
      touched.add(cleanCoord);
      const clean = sanitizePublicHexState(rawVal);
      if (isDefaultPublicHexState(clean)) {
        updateData[`flags.${MODULE_ID}.${HEXCRAWL_SCENE_FLAG}.hexes.-=${cleanCoord}`] = null;
      } else {
        updateData[`flags.${MODULE_ID}.${HEXCRAWL_SCENE_FLAG}.hexes.${cleanCoord}`] = clean;
      }
    }

    if (mode === "replace") {
      for (const oldCoord of Object.keys(existing)) {
        if (!touched.has(oldCoord)) {
          updateData[`flags.${MODULE_ID}.${HEXCRAWL_SCENE_FLAG}.hexes.-=${oldCoord}`] = null;
        }
      }
    }

    if (Object.keys(updateData).length > 0) {
      await scene.update(updateData);
    }
    if (syncAtlasMirror) {
      await _refreshGmAtlasMirrorPageUnsafe(scene, { g });
      await _refreshNotebookMirrorPageUnsafe(scene, { g });
    }
    return getPublicHexStates(scene);
  });
}

/* -------------------------------------------- */
/*  2. Readable HTML Mirror Renderers           */
/* -------------------------------------------- */

export function renderAtlasMirrorHtml({ sceneName = "", hexes = {}, publicStates = {} } = {}) {
  const coords = Object.keys(hexes || {})
    .map(normalizeHexCoord)
    .filter(Boolean)
    .sort(compareHexCoords);

  const header =
    `<h2>Atlas Hexcrawl — ${escapeHtml(sceneName || "Cena")}</h2>` +
    `<p><em>Documento exclusivo do Mestre (anti-spoiler). Espelhado automaticamente a partir do mapa hexagonal interativo. Total de hexes registrados: ${coords.length}.</em></p>`;

  if (coords.length === 0) {
    return `${header}<p>Nenhum hexágono cadastrado ainda neste mapa.</p>`;
  }

  const sections = coords.map(coord => {
    const raw = hexes[coord];
    const data = sanitizeGmHexData(coord, raw);
    const pub = sanitizePublicHexState(publicStates?.[coord]);
    const biome = getBiomePreset(data.biomeId);
    const biomeLabel =
      data.biomeId === "personalizado" && data.biomeCustomName
        ? `${biome.label} (${data.biomeCustomName})`
        : biome.label;
    const ley = getLeyLevelInfo(data.leyLevel);
    const dangerLabel = DANGER_LABELS_PT[data.danger] || "Normal";
    const statusLabel = HEX_STATUS_LABELS_PT[pub.status] || "Inexplorado";
    const exploreCost = Number((data.pjCost * 2).toFixed(1));
    const scoutLabel =
      biome.noScoutTest && data.scoutMod === 0
        ? "Sem teste (0)"
        : data.scoutMod > 0
          ? `+${data.scoutMod}`
          : String(data.scoutMod);

    const heading = data.name ? `${coord} — ${data.name}` : coord;
    const checkedCount = data.subHexes.filter(s => s.checked).length;
    const populatedSubHexes = data.subHexes.filter(s => s.label || s.checked);
    const subHexSummary =
      populatedSubHexes.length > 0
        ? populatedSubHexes
            .map(s => `[${s.checked ? "✓" : " "}] ${s.index}. ${escapeHtml(s.label || "(sem descrição)")}`)
            .join(" | ")
        : "Nenhum ponto de interesse detalhado";

    const notesHtml = data.notes
      ? `<div class="coria-atlas-hex-notes"><p><strong>Notas do Mestre:</strong></p>${data.notes}</div>`
      : `<p><strong>Notas do Mestre:</strong> <em>(vazio)</em></p>`;

    return (
      `<section class="coria-atlas-hex" data-hex-coord="${escapeHtml(coord)}">` +
      `<h3>${escapeHtml(heading)}</h3>` +
      `<p>` +
      `<strong>Status:</strong> ${escapeHtml(statusLabel)}` +
      ` · <strong>Exploração Minuciosa:</strong> ${pub.thoroughlyExplored ? "Sim" : "Não"} | ` +
      `<strong>Bioma:</strong> ${escapeHtml(biomeLabel)} | ` +
      `<strong>Custo:</strong> ${escapeHtml(data.pjCost)} PJ (Explorar: ${escapeHtml(exploreCost)} PJ) | ` +
      `<strong>Mod. Batedor:</strong> ${escapeHtml(scoutLabel)} | ` +
      `<strong>Nível Ley:</strong> ${ley.level} — ${escapeHtml(ley.name)} (${escapeHtml(ley.dcLabel)} · Magia Selvagem: ${escapeHtml(ley.wildMagicRange)}) | ` +
      `<strong>Periculosidade:</strong> ${escapeHtml(dangerLabel)}` +
      (data.court ? ` | <strong>Corte/Região:</strong> ${escapeHtml(data.court)}` : "") +
      `</p>` +
      `<p><strong>Sub-hexes (2 km — ${checkedCount}/7):</strong> ${subHexSummary}</p>` +
      notesHtml +
      `</section>`
    );
  });

  return `${header}<hr/>${sections.join("<hr/>")}`;
}

export function renderNotebookMirrorHtml({ sceneName = "", hexes = {}, publicStates = {} } = {}) {
  const coords = Object.keys(hexes || {})
    .map(normalizeHexCoord)
    .filter(Boolean)
    .sort(compareHexCoords);

  const header =
    `<h2>Caderno do Cartógrafo — ${escapeHtml(sceneName || "Cena")}</h2>` +
    `<p><em>Anotações de campo registradas pelos jogadores. Total de hexes anotados: ${coords.length}.</em></p>`;

  if (coords.length === 0) {
    return `${header}<p>Nenhuma anotação de campo registrada ainda neste mapa.</p>`;
  }

  const sections = coords.map(coord => {
    const entry = sanitizePlayerNotebookEntry(coord, hexes[coord]);
    const pub = sanitizePublicHexState(publicStates?.[coord]);
    const statusLabel = HEX_STATUS_LABELS_PT[pub.status] || "Inexplorado";
    const heading = entry.title ? `${coord} — ${entry.title}` : coord;
    const notesFormatted = entry.notes
      ? escapeHtml(entry.notes).replace(/\r?\n/g, "<br/>")
      : "<em>(sem anotações)</em>";
    const editMeta = entry.updatedBy
      ? `Última edição: ${escapeHtml(entry.updatedBy)}`
      : "";

    return (
      `<section class="coria-notebook-hex" data-hex-coord="${escapeHtml(coord)}">` +
      `<h3>${escapeHtml(heading)}</h3>` +
      `<p><strong>Status:</strong> ${escapeHtml(statusLabel)}` +
      (pub.thoroughlyExplored ? ` · <strong>Exploração Minuciosa</strong>` : "") +
      (editMeta ? ` · <em>${editMeta}</em>` : "") +
      `</p>` +
      `<p>${notesFormatted}</p>` +
      `</section>`
    );
  });

  return `${header}<hr/>${sections.join("<hr/>")}`;
}

/* -------------------------------------------- */
/*  3. GM-Only Atlas JournalEntry Storage       */
/* -------------------------------------------- */

function findSceneHexcrawlJournal(scene, role, g = globalThis.game) {
  if (!scene?.id || !g?.journal) return null;
  const journals = getCollectionArray(g.journal);
  return (
    journals.find(
      j =>
        j &&
        readFlag(j, ROLE_FLAG_KEY) === role &&
        readFlag(j, SCENE_ID_FLAG_KEY) === scene.id
    ) || null
  );
}

/**
 * GM-ONLY: Retrieve the Atlas JournalEntry for `scene`. Always returns `null` on non-GM clients.
 */
export function getGmAtlasJournal(scene, { g = globalThis.game } = {}) {
  if (!g?.user?.isGM) return null;
  return findSceneHexcrawlJournal(scene, ATLAS_ROLE, g);
}

async function upsertJournalMirrorPage(journal, { pageName, html }) {
  if (!journal) return;
  const pages = getCollectionArray(journal.pages);
  const mirrorPage =
    pages.find(p => readFlag(p, MIRROR_PAGE_FLAG_KEY) === true) ||
    pages.find(p => p?.type === "text") ||
    null;

  if (mirrorPage && typeof journal.updateEmbeddedDocuments === "function") {
    await journal.updateEmbeddedDocuments("JournalEntryPage", [
      {
        _id: mirrorPage.id || mirrorPage._id,
        name: pageName,
        "text.content": html,
        "text.format": 1,
        [`flags.${MODULE_ID}.${MIRROR_PAGE_FLAG_KEY}`]: true
      }
    ]);
  } else if (typeof journal.createEmbeddedDocuments === "function") {
    await journal.createEmbeddedDocuments("JournalEntryPage", [
      {
        name: pageName,
        type: "text",
        text: { format: 1, content: html },
        flags: {
          [MODULE_ID]: {
            [MIRROR_PAGE_FLAG_KEY]: true
          }
        }
      }
    ]);
  }
}

export async function ensureGmAtlasJournal(
  scene,
  { g = globalThis.game, JournalEntryClass = null, FolderClass = null } = {}
) {
  if (!g?.user?.isGM) {
    throw new Error("[CoriaHexcrawl] Acesso negado: o Atlas Hexcrawl é exclusivo do Mestre.");
  }
  if (!scene?.id) {
    throw new Error("[CoriaHexcrawl] Cena inválida para Atlas Hexcrawl.");
  }

  const expectedName = `${ATLAS_TITLE_PREFIX}${scene.name || scene.id}`;
  const existing = getGmAtlasJournal(scene, { g });
  if (existing) {
    // Defense in depth: guarantee ownership.default remains STRICTLY 0 (NONE)
    const NONE = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.NONE ?? 0;
    const defaultOwn = Number(existing.ownership?.default ?? NONE);
    if (defaultOwn !== NONE && typeof existing.update === "function") {
      await existing.update({ ownership: buildGmOnlyOwnership(g) });
    }
    return existing;
  }

  const JClass = resolveDocumentClass("JournalEntry", JournalEntryClass);
  if (!JClass || typeof JClass.create !== "function") {
    throw new Error("[CoriaHexcrawl] Classe JournalEntry indisponível.");
  }

  const folderId = await ensureHexcrawlJournalFolder({ g, FolderClass });
  const nowIso = new Date().toISOString();
  const initialHtml = renderAtlasMirrorHtml({
    sceneName: scene.name || scene.id,
    hexes: {},
    publicStates: getPublicHexStates(scene)
  });

  return JClass.create({
    name: expectedName,
    ...(folderId ? { folder: folderId } : {}),
    ownership: buildGmOnlyOwnership(g),
    pages: [
      {
        name: `Atlas de Hexes — ${scene.name || scene.id}`,
        type: "text",
        text: { format: 1, content: initialHtml },
        flags: {
          [MODULE_ID]: {
            [MIRROR_PAGE_FLAG_KEY]: true
          }
        }
      }
    ],
    flags: {
      [MODULE_ID]: {
        [ROLE_FLAG_KEY]: ATLAS_ROLE,
        [SCENE_ID_FLAG_KEY]: scene.id,
        [ATLAS_FLAG_KEY]: {
          schemaVersion: 1,
          sceneId: scene.id,
          sceneName: scene.name || scene.id,
          updatedAt: nowIso,
          hexes: {}
        }
      }
    }
  });
}

/**
 * GM-ONLY: Read all structured GM hex data from the Atlas JournalEntry.
 * Non-GM clients ALWAYS receive an empty object `{}`.
 */
export function getAllGmHexData(scene, { g = globalThis.game } = {}) {
  if (!g?.user?.isGM) return {};
  const atlas = getGmAtlasJournal(scene, { g });
  if (!atlas) return {};
  const payload = readFlag(atlas, ATLAS_FLAG_KEY);
  const rawHexes = payload?.hexes && typeof payload.hexes === "object" ? payload.hexes : {};
  const out = {};
  for (const [k, v] of Object.entries(rawHexes)) {
    const cleanCoord = normalizeHexCoord(k);
    if (!cleanCoord || !v) continue;
    out[cleanCoord] = sanitizeGmHexData(cleanCoord, v);
  }
  return out;
}

export function getGmHexData(scene, coord, { g = globalThis.game } = {}) {
  if (!g?.user?.isGM) return null;
  const cleanCoord = normalizeHexCoord(coord);
  if (!cleanCoord) return null;
  const all = getAllGmHexData(scene, { g });
  return all[cleanCoord] || null;
}

async function _refreshGmAtlasMirrorPageUnsafe(scene, { g = globalThis.game } = {}) {
  if (!g?.user?.isGM || !scene?.id) return;
  const atlas = getGmAtlasJournal(scene, { g });
  if (!atlas) return;
  const hexes = getAllGmHexData(scene, { g });
  const publicStates = getPublicHexStates(scene);
  const html = renderAtlasMirrorHtml({
    sceneName: scene.name || scene.id,
    hexes,
    publicStates
  });
  await upsertJournalMirrorPage(atlas, {
    pageName: `Atlas de Hexes — ${scene.name || scene.id}`,
    html
  });
}

async function _refreshNotebookMirrorPageUnsafe(scene, { g = globalThis.game } = {}) {
  if (!g?.user?.isGM || !scene?.id) return;
  const notebook = getPlayerNotebookJournal(scene, { g });
  if (!notebook) return;
  const entries = getAllPlayerNotebookEntries(scene, { g });
  const publicStates = getPublicHexStates(scene);
  const html = renderNotebookMirrorHtml({
    sceneName: scene.name || scene.id,
    hexes: entries,
    publicStates
  });
  await upsertJournalMirrorPage(notebook, {
    pageName: `Anotações de Campo — ${scene.name || scene.id}`,
    html
  });
}

export async function syncGmAtlasMirrorHtml(scene, { g = globalThis.game } = {}) {
  if (!g?.user?.isGM || !scene?.id) return;
  return enqueueSceneWrite(scene.id, () => _refreshGmAtlasMirrorPageUnsafe(scene, { g }));
}

/**
 * GM-ONLY: Save secret GM data for a single hex in the GM-only Atlas JournalEntry,
 * update the readable HTML mirror page, and optionally update the public status on the Scene.
 */
export async function saveGmHexData(
  scene,
  coord,
  hexData,
  {
    publicState = null,
    g = globalThis.game,
    JournalEntryClass = null,
    FolderClass = null
  } = {}
) {
  if (!g?.user?.isGM) {
    throw new Error("[CoriaHexcrawl] Apenas o Mestre pode salvar dados do Atlas Hexcrawl.");
  }
  const cleanCoord = normalizeHexCoord(coord);
  if (!cleanCoord) {
    throw new Error(`[CoriaHexcrawl] Coordenada hexagonal inválida: "${coord}".`);
  }

  return enqueueSceneWrite(scene.id, async () => {
    const atlas = await ensureGmAtlasJournal(scene, { g, JournalEntryClass, FolderClass });
    const nowIso = new Date().toISOString();
    const sanitized = sanitizeGmHexData(cleanCoord, { ...hexData, updatedAt: nowIso });

    // Optional public status update on Scene (strictly allowlisted `{ status, thoroughlyExplored }`)
    if (publicState && typeof scene.update === "function") {
      const cleanPub = sanitizePublicHexState(publicState);
      const sceneUpdate = {};
      if (isDefaultPublicHexState(cleanPub)) {
        sceneUpdate[`flags.${MODULE_ID}.${HEXCRAWL_SCENE_FLAG}.hexes.-=${cleanCoord}`] = null;
      } else {
        sceneUpdate[`flags.${MODULE_ID}.${HEXCRAWL_SCENE_FLAG}.hexes.${cleanCoord}`] = cleanPub;
      }
      await scene.update(sceneUpdate);
    }

    const expectedName = `${ATLAS_TITLE_PREFIX}${scene.name || scene.id}`;
    await atlas.update({
      name: expectedName,
      ownership: buildGmOnlyOwnership(g),
      [`flags.${MODULE_ID}.${ATLAS_FLAG_KEY}.schemaVersion`]: 1,
      [`flags.${MODULE_ID}.${ATLAS_FLAG_KEY}.sceneId`]: scene.id,
      [`flags.${MODULE_ID}.${ATLAS_FLAG_KEY}.sceneName`]: scene.name || scene.id,
      [`flags.${MODULE_ID}.${ATLAS_FLAG_KEY}.updatedAt`]: nowIso,
      [`flags.${MODULE_ID}.${ATLAS_FLAG_KEY}.hexes.${cleanCoord}`]: sanitized
    });

    const allHexes = { ...getAllGmHexData(scene, { g }), [cleanCoord]: sanitized };
    const html = renderAtlasMirrorHtml({
      sceneName: scene.name || scene.id,
      hexes: allHexes,
      publicStates: getPublicHexStates(scene)
    });
    await upsertJournalMirrorPage(atlas, {
      pageName: `Atlas de Hexes — ${scene.name || scene.id}`,
      html
    });

    return sanitized;
  });
}

/**
 * GM-ONLY: Delete a hex entry from the GM Atlas JournalEntry (and optionally clear public status).
 */
export async function deleteGmHexData(
  scene,
  coord,
  { clearPublicState = false, g = globalThis.game } = {}
) {
  if (!g?.user?.isGM) {
    throw new Error("[CoriaHexcrawl] Apenas o Mestre pode remover dados do Atlas Hexcrawl.");
  }
  const cleanCoord = normalizeHexCoord(coord);
  if (!cleanCoord) return false;

  return enqueueSceneWrite(scene.id, async () => {
    const atlas = getGmAtlasJournal(scene, { g });
    if (clearPublicState && typeof scene?.update === "function") {
      await scene.update({
        [`flags.${MODULE_ID}.${HEXCRAWL_SCENE_FLAG}.hexes.-=${cleanCoord}`]: null
      });
    }
    if (!atlas) return false;

    const nowIso = new Date().toISOString();
    await atlas.update({
      [`flags.${MODULE_ID}.${ATLAS_FLAG_KEY}.updatedAt`]: nowIso,
      [`flags.${MODULE_ID}.${ATLAS_FLAG_KEY}.hexes.-=${cleanCoord}`]: null
    });

    const remaining = getAllGmHexData(scene, { g });
    delete remaining[cleanCoord];
    const html = renderAtlasMirrorHtml({
      sceneName: scene.name || scene.id,
      hexes: remaining,
      publicStates: getPublicHexStates(scene)
    });
    await upsertJournalMirrorPage(atlas, {
      pageName: `Atlas de Hexes — ${scene.name || scene.id}`,
      html
    });
    return true;
  });
}

/**
 * GM-ONLY: Batch upsert/replace multiple hexes in the GM Atlas (supports Part 2 JSON import).
 */
export async function saveGmHexBatch(
  scene,
  entriesByCoord = {},
  {
    mode = "merge",
    publicStatesByCoord = null,
    g = globalThis.game,
    JournalEntryClass = null,
    FolderClass = null
  } = {}
) {
  if (!g?.user?.isGM) {
    throw new Error("[CoriaHexcrawl] Apenas o Mestre pode importar dados do Atlas em lote.");
  }
  if (!scene?.id) {
    throw new Error("[CoriaHexcrawl] Cena inválida.");
  }

  return enqueueSceneWrite(scene.id, async () => {
    const atlas = await ensureGmAtlasJournal(scene, { g, JournalEntryClass, FolderClass });
    const existing = getAllGmHexData(scene, { g });
    const nowIso = new Date().toISOString();

    const atlasUpdate = {
      name: `${ATLAS_TITLE_PREFIX}${scene.name || scene.id}`,
      ownership: buildGmOnlyOwnership(g),
      [`flags.${MODULE_ID}.${ATLAS_FLAG_KEY}.schemaVersion`]: 1,
      [`flags.${MODULE_ID}.${ATLAS_FLAG_KEY}.sceneId`]: scene.id,
      [`flags.${MODULE_ID}.${ATLAS_FLAG_KEY}.sceneName`]: scene.name || scene.id,
      [`flags.${MODULE_ID}.${ATLAS_FLAG_KEY}.updatedAt`]: nowIso
    };

    const nextHexes = mode === "replace" ? {} : { ...existing };
    const touched = new Set();

    for (const [rawKey, rawVal] of Object.entries(entriesByCoord || {})) {
      const cleanCoord = normalizeHexCoord(rawKey);
      if (!cleanCoord || !rawVal || typeof rawVal !== "object") continue;
      touched.add(cleanCoord);
      const sanitized = sanitizeGmHexData(cleanCoord, { ...rawVal, updatedAt: nowIso });
      nextHexes[cleanCoord] = sanitized;
      atlasUpdate[`flags.${MODULE_ID}.${ATLAS_FLAG_KEY}.hexes.${cleanCoord}`] = sanitized;
    }

    if (mode === "replace") {
      for (const oldCoord of Object.keys(existing)) {
        if (!touched.has(oldCoord)) {
          atlasUpdate[`flags.${MODULE_ID}.${ATLAS_FLAG_KEY}.hexes.-=${oldCoord}`] = null;
        }
      }
    }

    if (publicStatesByCoord && typeof scene.update === "function") {
      const existingPub = getPublicHexStates(scene);
      const sceneUpdate = {};
      const touchedPub = new Set();
      for (const [rawKey, rawPub] of Object.entries(publicStatesByCoord)) {
        const cleanCoord = normalizeHexCoord(rawKey);
        if (!cleanCoord) continue;
        touchedPub.add(cleanCoord);
        const cleanPub = sanitizePublicHexState(rawPub);
        if (isDefaultPublicHexState(cleanPub)) {
          sceneUpdate[`flags.${MODULE_ID}.${HEXCRAWL_SCENE_FLAG}.hexes.-=${cleanCoord}`] = null;
        } else {
          sceneUpdate[`flags.${MODULE_ID}.${HEXCRAWL_SCENE_FLAG}.hexes.${cleanCoord}`] = cleanPub;
        }
      }
      if (mode === "replace") {
        for (const oldCoord of Object.keys(existingPub)) {
          if (!touchedPub.has(oldCoord)) {
            sceneUpdate[`flags.${MODULE_ID}.${HEXCRAWL_SCENE_FLAG}.hexes.-=${oldCoord}`] = null;
          }
        }
      }
      if (Object.keys(sceneUpdate).length > 0) {
        await scene.update(sceneUpdate);
      }
    }

    await atlas.update(atlasUpdate);

    const html = renderAtlasMirrorHtml({
      sceneName: scene.name || scene.id,
      hexes: nextHexes,
      publicStates: getPublicHexStates(scene)
    });
    await upsertJournalMirrorPage(atlas, {
      pageName: `Atlas de Hexes — ${scene.name || scene.id}`,
      html
    });

    return { count: touched.size, hexes: nextHexes };
  });
}

/* -------------------------------------------- */
/*  4. Player Notebook JournalEntry Storage     */
/* -------------------------------------------- */

export function getPlayerNotebookJournal(scene, { g = globalThis.game } = {}) {
  return findSceneHexcrawlJournal(scene, NOTEBOOK_ROLE, g);
}

export async function ensurePlayerNotebookJournal(
  scene,
  { g = globalThis.game, JournalEntryClass = null, FolderClass = null } = {}
) {
  if (!g?.user?.isGM) {
    throw new Error("[CoriaHexcrawl] Apenas o Mestre pode criar/atualizar o Caderno do Cartógrafo diretamente.");
  }
  if (!scene?.id) {
    throw new Error("[CoriaHexcrawl] Cena inválida para Caderno do Cartógrafo.");
  }

  const existing = getPlayerNotebookJournal(scene, { g });
  if (existing) return existing;

  const JClass = resolveDocumentClass("JournalEntry", JournalEntryClass);
  if (!JClass || typeof JClass.create !== "function") {
    throw new Error("[CoriaHexcrawl] Classe JournalEntry indisponível.");
  }

  const folderId = await ensureHexcrawlJournalFolder({ g, FolderClass });
  const nowIso = new Date().toISOString();
  const initialHtml = renderNotebookMirrorHtml({
    sceneName: scene.name || scene.id,
    hexes: {},
    publicStates: getPublicHexStates(scene)
  });

  return JClass.create({
    name: `${NOTEBOOK_TITLE_PREFIX}${scene.name || scene.id}`,
    ...(folderId ? { folder: folderId } : {}),
    ownership: buildPlayerObserverOwnership(g),
    pages: [
      {
        name: `Anotações de Campo — ${scene.name || scene.id}`,
        type: "text",
        text: { format: 1, content: initialHtml },
        flags: {
          [MODULE_ID]: {
            [MIRROR_PAGE_FLAG_KEY]: true
          }
        }
      }
    ],
    flags: {
      [MODULE_ID]: {
        [ROLE_FLAG_KEY]: NOTEBOOK_ROLE,
        [SCENE_ID_FLAG_KEY]: scene.id,
        [NOTEBOOK_FLAG_KEY]: {
          schemaVersion: 1,
          sceneId: scene.id,
          sceneName: scene.name || scene.id,
          updatedAt: nowIso,
          hexes: {}
        }
      }
    }
  });
}

export function getAllPlayerNotebookEntries(scene, { g = globalThis.game } = {}) {
  const notebook = getPlayerNotebookJournal(scene, { g });
  if (!notebook) return {};
  const payload = readFlag(notebook, NOTEBOOK_FLAG_KEY);
  const rawHexes = payload?.hexes && typeof payload.hexes === "object" ? payload.hexes : {};
  const isGM = Boolean(g?.user?.isGM);
  const publicStates = isGM ? null : getPublicHexStates(scene);
  const out = {};
  for (const [k, v] of Object.entries(rawHexes)) {
    const cleanCoord = normalizeHexCoord(k);
    if (!cleanCoord || !v) continue;
    if (!isGM && !isPlayerAccessibleStatus(publicStates?.[cleanCoord]?.status)) continue;
    out[cleanCoord] = sanitizePlayerNotebookEntry(cleanCoord, v);
  }
  return out;
}

export function getPlayerNotebookEntry(scene, coord, { g = globalThis.game } = {}) {
  const cleanCoord = normalizeHexCoord(coord);
  if (!cleanCoord) return null;
  const all = getAllPlayerNotebookEntries(scene, { g });
  return all[cleanCoord] || null;
}

/**
 * GM-ONLY direct writer (also invoked by the active GM socket relay handler).
 */
export async function writePlayerNotebookEntryDirect(
  scene,
  coord,
  { title = "", notes = "", authorName = "", authorUserId = "" } = {},
  { g = globalThis.game, JournalEntryClass = null, FolderClass = null } = {}
) {
  if (!g?.user?.isGM) {
    throw new Error("[CoriaHexcrawl] Escrita direta no Caderno exige cliente GM.");
  }
  const cleanCoord = normalizeHexCoord(coord);
  if (!cleanCoord) {
    throw new Error(`[CoriaHexcrawl] Coordenada hexagonal inválida: "${coord}".`);
  }

  return enqueueSceneWrite(scene.id, async () => {
    const notebook = await ensurePlayerNotebookJournal(scene, { g, JournalEntryClass, FolderClass });
    const nowIso = new Date().toISOString();
    const resolvedAuthorName = authorName || g.user?.name || "Mestre";
    const resolvedAuthorId = authorUserId || g.user?.id || "";

    const entry = sanitizePlayerNotebookEntry(
      cleanCoord,
      { title, notes, updatedAt: nowIso },
      { authorName: resolvedAuthorName, authorUserId: resolvedAuthorId }
    );

    const isEmpty = !entry.title && !entry.notes.trim();
    const expectedName = `${NOTEBOOK_TITLE_PREFIX}${scene.name || scene.id}`;
    const updatePayload = {
      name: expectedName,
      ownership: buildPlayerObserverOwnership(g),
      [`flags.${MODULE_ID}.${NOTEBOOK_FLAG_KEY}.schemaVersion`]: 1,
      [`flags.${MODULE_ID}.${NOTEBOOK_FLAG_KEY}.sceneId`]: scene.id,
      [`flags.${MODULE_ID}.${NOTEBOOK_FLAG_KEY}.sceneName`]: scene.name || scene.id,
      [`flags.${MODULE_ID}.${NOTEBOOK_FLAG_KEY}.updatedAt`]: nowIso
    };

    if (isEmpty) {
      updatePayload[`flags.${MODULE_ID}.${NOTEBOOK_FLAG_KEY}.hexes.-=${cleanCoord}`] = null;
    } else {
      updatePayload[`flags.${MODULE_ID}.${NOTEBOOK_FLAG_KEY}.hexes.${cleanCoord}`] = entry;
    }

    await notebook.update(updatePayload);

    const allEntries = getAllPlayerNotebookEntries(scene, { g });
    if (isEmpty) delete allEntries[cleanCoord];
    else allEntries[cleanCoord] = entry;

    const html = renderNotebookMirrorHtml({
      sceneName: scene.name || scene.id,
      hexes: allEntries,
      publicStates: getPublicHexStates(scene)
    });
    await upsertJournalMirrorPage(notebook, {
      pageName: `Anotações de Campo — ${scene.name || scene.id}`,
      html
    });

    return entry;
  });
}

export function getJournalHexcrawlRole(journal) {
  return {
    role: readFlag(journal, ROLE_FLAG_KEY) || null,
    sceneId: readFlag(journal, SCENE_ID_FLAG_KEY) || null
  };
}
