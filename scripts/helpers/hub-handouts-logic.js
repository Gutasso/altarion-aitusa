/**
 * Pure, deterministic logic for Coria Hub Handouts:
 * - Diacritic-insensitive search normalization
 * - Safe URL path-segment decoding
 * - Dynamic folder resolution (explicit metadata -> Foundry JournalEntry folder hierarchy -> asset path -> fallback 'Geral')
 * - Strict GM vs non-GM permission & backup filtering
 * - Folder-first / title-only search filtering and predictable pt-BR sorting
 *
 * Never mutates `coria-hub` or Foundry core files.
 */

import { isIgnoredBackupActor } from "../sync-guard.js";

const ROOT_PATH_MARKERS = new Set([
  "handouts",
  "handout",
  "images",
  "image",
  "img",
  "assets",
  "media"
]);

const FOUNDRY_PREFIX_ROOTS = new Set(["modules", "worlds", "systems"]);

/**
 * Normalize text for accent-insensitive, case-insensitive, whitespace-collapsed search.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeSearchText(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Safely decode a URL-encoded path segment (e.g. `Underwater%20Temple` -> `Underwater Temple`)
 * without throwing on malformed `%` sequences.
 * @param {unknown} segment
 * @returns {string}
 */
export function safeDecodePathSegment(segment) {
  if (segment === null || segment === undefined) return "";
  const str = String(segment);
  if (!str.includes("%")) return str;

  try {
    return decodeURIComponent(str);
  } catch {
    return str.replace(/%(?:[0-9A-Fa-f]{2})+/g, (match) => {
      try {
        return decodeURIComponent(match);
      } catch {
        return match;
      }
    });
  }
}

/**
 * Extract and decode dynamic subfolder path from an asset/handout file path.
 * Returns empty string `""` for files placed directly at the root.
 * @param {unknown} assetPath
 * @returns {string}
 */
export function extractFolderFromAssetPath(assetPath) {
  if (typeof assetPath !== "string") return "";
  let cleaned = assetPath.trim();
  if (!cleaned) return "";

  // Strip query string and hash fragment
  cleaned = cleaned.split(/[?#]/)[0];
  // Strip protocol + host if full URL
  cleaned = cleaned.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^/]+/, "");
  // Normalize backslashes
  cleaned = cleaned.replace(/\\/g, "/");

  const segments = cleaned
    .split("/")
    .map((s) => s.trim())
    .filter((s) => s && s !== ".");

  // Need at least directory + filename
  if (segments.length < 2) return "";

  const dirSegments = segments.slice(0, -1);
  let subSegments = dirSegments;

  // Foundry built-in placeholder icons (e.g. `icons/svg/book.svg`) are never user folders
  if (dirSegments[0].toLowerCase() === "icons") {
    return "";
  }

  // Find the rightmost known root marker (e.g., `images`, `handouts`, `assets`)
  let markerIdx = -1;
  for (let i = dirSegments.length - 1; i >= 0; i--) {
    if (ROOT_PATH_MARKERS.has(dirSegments[i].toLowerCase())) {
      markerIdx = i;
      break;
    }
  }

  if (markerIdx !== -1) {
    subSegments = dirSegments.slice(markerIdx + 1);
  } else if (
    dirSegments.length >= 2 &&
    FOUNDRY_PREFIX_ROOTS.has(dirSegments[0].toLowerCase())
  ) {
    subSegments = dirSegments.slice(2);
  } else if (dirSegments[0].toLowerCase() === "data") {
    subSegments = dirSegments.slice(1);
  }

  const decoded = subSegments
    .map((seg) => safeDecodePathSegment(seg).trim())
    .filter(Boolean);

  return decoded.join(" / ");
}

function lookupFolderInCollection(folderRef, foldersCollection) {
  if (!folderRef) return null;
  if (typeof folderRef === "object") return folderRef;
  if (typeof folderRef !== "string" || !foldersCollection) return null;

  if (typeof foldersCollection.get === "function") {
    return foldersCollection.get(folderRef) || null;
  }
  if (Array.isArray(foldersCollection)) {
    return (
      foldersCollection.find(
        (f) => f && (f.id === folderRef || f._id === folderRef)
      ) || null
    );
  }
  if (typeof foldersCollection === "object") {
    return foldersCollection[folderRef] || null;
  }
  return null;
}

/**
 * Check whether `folderRef` is equal to or nested at any depth inside `ancestorFolderId`.
 * Guards against circular `.folder` references.
 * @param {object|string|null|undefined} folderRef
 * @param {string|null|undefined} ancestorFolderId
 * @param {Map|Array|object|null|undefined} foldersCollection
 * @returns {boolean}
 */
export function isDescendantOfFolder(folderRef, ancestorFolderId, foldersCollection = null) {
  if (!folderRef || !ancestorFolderId) return false;
  const visited = new Set();
  let current = lookupFolderInCollection(folderRef, foldersCollection);

  while (current && typeof current === "object") {
    const curId = current.id || current._id;
    if (curId && curId === ancestorFolderId) return true;
    const refKey = curId || current;
    if (visited.has(refKey)) break;
    visited.add(refKey);
    current = lookupFolderInCollection(current.folder, foldersCollection);
  }
  return false;
}

/**
 * Dynamically resolve the full folder hierarchy path of a Foundry JournalEntry.
 * Uses no hardcoded category list and guards against circular `.folder` references.
 * When `options.stripRootFolderName` is set (e.g. `"Handouts"`), strips the leading
 * root folder segment so direct items inside `Handouts` resolve to `""` (falling back to `'Geral'`),
 * and nested folders like `Handouts / Elnor / Academia` resolve to `"Elnor / Academia"`.
 * @param {object|null|undefined} journalEntry
 * @param {Map|Array|object|null|undefined} foldersCollection
 * @param {object} [options]
 * @param {string} [options.stripRootFolderName]
 * @returns {string}
 */
export function resolveJournalFolderPath(journalEntry, foldersCollection = null, options = {}) {
  if (!journalEntry || typeof journalEntry !== "object") return "";

  const parts = [];
  const visited = new Set();
  let current = lookupFolderInCollection(journalEntry.folder, foldersCollection);

  while (current && typeof current === "object") {
    const refKey = current.id || current._id || current;
    if (visited.has(refKey)) break;
    visited.add(refKey);

    const name = safeDecodePathSegment(String(current.name ?? "").trim()).trim();
    if (name) {
      parts.unshift(name);
    }

    current = lookupFolderInCollection(current.folder, foldersCollection);
  }

  const stripRoot = options?.stripRootFolderName
    ? normalizeSearchText(options.stripRootFolderName)
    : "";
  if (stripRoot && parts.length > 0 && normalizeSearchText(parts[0]) === stripRoot) {
    parts.shift();
  }

  return parts.join(" / ");
}

function isBackupRecord(item) {
  if (!item || typeof item !== "object") return false;
  if (
    isIgnoredBackupActor(item.name) ||
    isIgnoredBackupActor(item.title) ||
    isIgnoredBackupActor(item.label) ||
    isIgnoredBackupActor(item.actorName) ||
    isIgnoredBackupActor(item.actor?.name)
  ) {
    return true;
  }
  return false;
}

/**
 * Strictly evaluate whether a handout item is visible to the given Foundry user.
 * - Excludes `_Backup` / `_Bakcup` records unconditionally.
 * - GMs see all non-backup handouts.
 * - Non-GM users are blocked by `visible === false`, `hidden`, `secret`, `gmOnly`,
 *   or insufficient Foundry `testUserPermission` / `ownership` (< LIMITED, or < OBSERVER when `requireObserver` is set).
 * @param {object|null|undefined} item
 * @param {object|null|undefined} user
 * @returns {boolean}
 */
export function isHandoutVisibleToUser(item, user) {
  if (!item || typeof item !== "object") return false;
  if (isBackupRecord(item)) return false;

  const isGM = Boolean(user?.isGM);
  if (isGM) return true;

  if (
    item.visible === false ||
    item.hidden === true ||
    item.secret === true ||
    item.gmOnly === true ||
    item.gm_only === true
  ) {
    return false;
  }

  const vis = String(item.visibility || "").trim().toLowerCase();
  if (vis === "gm_only" || vis === "gm" || vis === "hidden" || vis === "secret") {
    return false;
  }

  const hubFlags = item.flags?.["coria-hub"];
  if (
    hubFlags &&
    (hubFlags.hidden === true ||
      hubFlags.gmOnly === true ||
      hubFlags.visible === false)
  ) {
    return false;
  }

  const moduleFlags = item.flags?.["altarion-aitusa"];
  if (moduleFlags && (moduleFlags.hidden === true || moduleFlags.gmOnly === true)) {
    return false;
  }

  const doc = item.journalEntry || item.document || item;
  const minLevel = item.requireObserver ? 2 : 1;
  const minLevelName = minLevel === 2 ? "OBSERVER" : "LIMITED";

  if (typeof doc.testUserPermission === "function") {
    if (!user) return false;
    return Boolean(doc.testUserPermission(user, minLevelName));
  }

  if (doc.ownership && typeof doc.ownership === "object") {
    const uid = user?.id ?? user?._id;
    const rawLevel =
      uid && doc.ownership[uid] !== undefined
        ? doc.ownership[uid]
        : doc.ownership.default ?? 0;
    return Number(rawLevel) >= minLevel;
  }

  if (doc.permission !== undefined && doc.permission !== null) {
    return Number(doc.permission) >= minLevel;
  }

  return true;
}

/**
 * Resolve the display folder name for a handout item using priority order:
 * 1. Explicit folder metadata (`folderName`, `folderPath`, `explicitFolder`, or non-ID string `folder`)
 * 2. Dynamic Foundry `JournalEntry` folder hierarchy
 * 3. Decoded subfolder extracted from asset file path
 * 4. Fallback (`defaultFolderName`, default `'Geral'`)
 *
 * @param {object|null|undefined} item
 * @param {object} [context]
 * @param {Map|Array|object|null} [context.foldersCollection]
 * @param {string} [context.defaultFolderName='Geral']
 * @returns {string}
 */
export function resolveHandoutFolderName(item, context = {}) {
  const {
    foldersCollection = null,
    defaultFolderName = "Geral",
    stripRootFolderName = ""
  } = context || {};
  if (!item || typeof item !== "object") return defaultFolderName;

  const normStripRoot = stripRootFolderName
    ? normalizeSearchText(stripRootFolderName)
    : "";

  const cleanFolder = (raw) => {
    const segments = safeDecodePathSegment(String(raw ?? "").trim())
      .split("/")
      .map((s) => s.trim())
      .filter(Boolean);
    if (normStripRoot && segments.length > 0 && normalizeSearchText(segments[0]) === normStripRoot) {
      segments.shift();
    }
    return segments.join(" / ");
  };

  // 1. Explicit folder metadata
  const explicitCandidates = [
    item.folderName,
    item.folderPath,
    item.explicitFolder,
    item.groupName
  ];

  if (typeof item.folder === "string" && item.folder.trim()) {
    const isResolvedFolderId = Boolean(
      lookupFolderInCollection(item.folder, foldersCollection)
    );
    const isJournalDoc =
      item.documentName === "JournalEntry" || item.isJournalEntry === true;
    if (!isResolvedFolderId && !isJournalDoc) {
      explicitCandidates.push(item.folder);
    }
  }

  for (const candidate of explicitCandidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      const cleaned = cleanFolder(candidate);
      if (cleaned) return cleaned;
    }
  }

  // 2. Dynamic Foundry JournalEntry folder
  const journalTarget = item.journalEntry || item.document || item;
  const journalFolder = resolveJournalFolderPath(journalTarget, foldersCollection, {
    stripRootFolderName
  });
  if (journalFolder) return journalFolder;

  // 3. Decoded subfolder from asset path
  const assetPath =
    item.path || item.src || item.img || item.image || item.url || item.file || "";
  const pathFolder = extractFolderFromAssetPath(assetPath);
  if (pathFolder) return pathFolder;

  // 4. Fallback
  return defaultFolderName;
}

function getHandoutDisplayTitle(item) {
  const raw = item?.title ?? item?.name ?? item?.label ?? "";
  const decoded = safeDecodePathSegment(String(raw).trim()).trim();
  if (decoded) return decoded;

  const assetPath =
    item?.path || item?.src || item?.img || item?.image || item?.url || item?.file || "";
  if (typeof assetPath === "string" && assetPath.trim()) {
    const lastSeg = assetPath.split(/[?#]/)[0].replace(/\\/g, "/").split("/").pop() || "";
    const noExt = lastSeg.replace(/\.[^.]+$/, "");
    return safeDecodePathSegment(noExt).trim();
  }
  return "";
}

function resolveFolderSort(item, foldersCollection) {
  if (Number.isFinite(item?.folderSort)) return item.folderSort;
  const folderObj = lookupFolderInCollection(
    item?.journalEntry?.folder ?? item?.document?.folder ?? item?.folder,
    foldersCollection
  );
  if (folderObj && Number.isFinite(folderObj.sort)) return folderObj.sort;
  return null;
}

/**
 * Filter handouts by user visibility, group dynamically by folder, apply search
 * strictly on folder name or document title (never body/content), and sort
 * folders (`folderSort` or pt-BR alphabetical, with `'Geral'` last) and items.
 *
 * @param {Iterable<object>} items
 * @param {object} [options]
 * @param {string} [options.query='']
 * @param {object|null} [options.user=null]
 * @param {Map|Array|object|null} [options.foldersCollection=null]
 * @param {string} [options.defaultFolderName='Geral']
 * @param {string} [options.stripRootFolderName='']
 * @returns {{ folders: Array<{ name: string, normalizedName: string, sort: number|null, count: number, matchedByFolder: boolean, items: Array<object> }>, totalCount: number, query: string }}
 */
export function groupAndFilterHandouts(items, options = {}) {
  const {
    query = "",
    user = null,
    foldersCollection = null,
    defaultFolderName = "Geral",
    stripRootFolderName = ""
  } = options || {};

  const list = Array.isArray(items) ? items : Array.from(items || []);
  const normQuery = normalizeSearchText(query);
  const normDefaultFolder = normalizeSearchText(defaultFolderName);

  const groupsMap = new Map();

  for (const item of list) {
    if (!isHandoutVisibleToUser(item, user)) continue;

    const folderName = resolveHandoutFolderName(item, {
      foldersCollection,
      defaultFolderName,
      stripRootFolderName
    });
    const title = getHandoutDisplayTitle(item);
    const folderSort = resolveFolderSort(item, foldersCollection);

    let group = groupsMap.get(folderName);
    if (!group) {
      group = {
        name: folderName,
        normalizedName: normalizeSearchText(folderName),
        sort: folderSort,
        entries: []
      };
      groupsMap.set(folderName, group);
    } else if (folderSort !== null && (group.sort === null || folderSort < group.sort)) {
      group.sort = folderSort;
    }

    group.entries.push({ item, title });
  }

  const folders = [];
  let totalCount = 0;

  for (const group of groupsMap.values()) {
    const folderMatches = normQuery ? group.normalizedName.includes(normQuery) : false;

    const filteredEntries = !normQuery || folderMatches
      ? group.entries
      : group.entries.filter((entry) =>
          normalizeSearchText(entry.title).includes(normQuery)
        );

    if (filteredEntries.length === 0) continue;

    filteredEntries.sort((a, b) => {
      const aHasSort = Number.isFinite(a.item?.sort);
      const bHasSort = Number.isFinite(b.item?.sort);
      if (aHasSort && bHasSort && a.item.sort !== b.item.sort) {
        return a.item.sort - b.item.sort;
      }
      if (aHasSort !== bHasSort) return aHasSort ? -1 : 1;
      return a.title.localeCompare(b.title, "pt-BR", { sensitivity: "base" });
    });

    const sortedItems = filteredEntries.map((e) => e.item);
    totalCount += sortedItems.length;

    folders.push({
      name: group.name,
      normalizedName: group.normalizedName,
      sort: group.sort,
      count: sortedItems.length,
      matchedByFolder: folderMatches,
      items: sortedItems
    });
  }

  folders.sort((a, b) => {
    const aIsDefault = a.normalizedName === normDefaultFolder;
    const bIsDefault = b.normalizedName === normDefaultFolder;
    if (aIsDefault !== bIsDefault) return aIsDefault ? 1 : -1;

    const aHasSort = Number.isFinite(a.sort);
    const bHasSort = Number.isFinite(b.sort);
    if (aHasSort && bHasSort && a.sort !== b.sort) {
      return a.sort - b.sort;
    }
    if (aHasSort !== bHasSort) return aHasSort ? -1 : 1;

    return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
  });

  return {
    folders,
    totalCount,
    query: normQuery
  };
}
