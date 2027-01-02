/**
 * Coria Hexcrawl — Interactive Hex Sheet Windows (GM 2-Tab View vs. Player-Only Clean Notebook)
 *
 * Strictly separated UI architectures to enforce zero spoilers by construction:
 *  - GM Window (`CoriaHexGmSheetApp`, Foundry v13 `ApplicationV2`):
 *      * Top 2-tab switcher: [Visão do Mestre] and [Caderno dos Jogadores] (instant switch, preserves unsaved edits)
 *      * Header coordinate badge + quick navigation across populated hexes (‹ / select / › / pan / Atlas batch)
 *      * Tab 1 ('Visão do Mestre'): Public status quick selector (Inexplorado / Amarelo / Verde) +
 *        checkbox 'Exploração Minuciosa', Nome do Hex, Bioma de Eldalore (auto-fills PJ & Mod. Batedor,
 *        editable afterwards), Nível Ley 0–5 (live reference card with CD Acalmar/Vigília, Mod. Batedor,
 *        Wild Magic range & effects), Periculosidade, Corte/Região, compact 7 sub-hexes of 2 km
 *        (checkbox + text), and Notas do Mestre (Foundry v13 `TextEditor.enrichHTML` preview + UUID drag-drop).
 *      * Tab 2 ('Caderno dos Jogadores'): Full live view and direct GM edit of the shared player notebook.
 *  - Player Window (`CoriaHexPlayerNotebookApp`, Foundry v13 `ApplicationV2`):
 *      * STRICTLY NEVER opens for `unexplored` hexes (discreet notice only).
 *      * Contains ONLY: Coordinate, read-only Status badge defined by GM
 *        ('Explorado — Não Catalogado [Amarelo]' or 'Catalogado [Verde · 1 PJ · Sem teste de Batedor]'
 *        + 'Exploração Minuciosa' badge when applicable), optional 'Título / Marcação do Grupo',
 *        freeform 'Anotações de Campo / Cartógrafo', discreet last-edit metadata, and 'Salvar'
 *        (relayed safely via GM socket relay).
 *      * Zero GM tabs, zero GM fields, zero status controls anywhere in the rendered DOM.
 */

import {
  DANGER_LEVELS,
  ELDALORE_BIOMES,
  ELDALORE_LEY_LEVELS,
  escapeHtml,
  getBiomePreset,
  getLeyLevelInfo,
  HEX_STATUS,
  isPlayerAccessibleStatus,
  MAX_NOTEBOOK_NOTES_LENGTH,
  MAX_NOTEBOOK_TITLE_LENGTH,
  sanitizeGmHexData,
  sanitizePlayerNotebookEntry,
  sanitizePublicHexState,
  SUB_HEX_COUNT
} from "./hexcrawl-constants.js";
import { isHexcrawlEnabled, normalizeHexCoord } from "./hexcrawl-grid.js";
import {
  deleteGmHexData,
  getGmAtlasJournal,
  getGmHexData,
  getPlayerNotebookEntry,
  getPublicHexState,
  saveGmHexData
} from "./hexcrawl-storage.js";
import { CoriaHexcrawlSocket } from "./hexcrawl-socket.js";
import { CoriaHexcrawlBatchManager, listPopulatedSceneHexes } from "./hexcrawl-batch.js";

/* -------------------------------------------- */
/*  Pure Helpers (Unit-Testable Without DOM)    */
/* -------------------------------------------- */

export function formatPlayerStatusBadge(publicState) {
  const pub = sanitizePublicHexState(publicState);
  if (pub.status === HEX_STATUS.CATALOGED) {
    return {
      status: HEX_STATUS.CATALOGED,
      cssClass: "is-cataloged",
      icon: "fa-solid fa-map",
      label: "Catalogado [Verde · 1 PJ · Sem teste de Batedor]",
      thoroughlyExplored: pub.thoroughlyExplored
    };
  }
  if (pub.status === HEX_STATUS.EXPLORED) {
    return {
      status: HEX_STATUS.EXPLORED,
      cssClass: "is-explored",
      icon: "fa-solid fa-compass",
      label: "Explorado — Não Catalogado [Amarelo]",
      thoroughlyExplored: pub.thoroughlyExplored
    };
  }
  return {
    status: HEX_STATUS.UNEXPLORED,
    cssClass: "is-unexplored",
    icon: "fa-solid fa-eye-slash",
    label: "Inexplorado (oculto aos jogadores)",
    thoroughlyExplored: pub.thoroughlyExplored
  };
}

export function formatEditTimestampPt(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} às ${hh}:${min}`;
}

export function formatLastEditMeta(notebookEntry) {
  if (!notebookEntry || (!notebookEntry.title && !String(notebookEntry.notes || "").trim())) {
    return "Ainda sem anotações registradas neste hexágono.";
  }
  const author = String(notebookEntry.updatedBy || "").trim();
  const when = formatEditTimestampPt(notebookEntry.updatedAt);
  if (author && when) return `Última edição: ${author} · ${when}`;
  if (author) return `Última edição: ${author}`;
  if (when) return `Última edição em ${when}`;
  return "Anotação salva no Caderno do Cartógrafo.";
}

/**
 * Pure biome auto-fill helper:
 * Selecting an Eldalore biome preset auto-fills `pjCost` and `scoutMod` (and updates `court`
 * if it was empty or matched the previous biome's default court), while remaining fully editable
 * afterwards.
 */
export function applyBiomePresetToFormValues(currentValues = {}, nextBiomeId, previousBiomeId = null) {
  const nextPreset = getBiomePreset(nextBiomeId);
  const prevPreset = previousBiomeId ? getBiomePreset(previousBiomeId) : null;
  const currentCourt = String(currentValues.court ?? "").trim();

  let nextCourt = currentCourt;
  if (nextPreset.id !== "personalizado") {
    if (!currentCourt || (prevPreset && currentCourt === prevPreset.court)) {
      nextCourt = nextPreset.court;
    }
  }

  return {
    ...currentValues,
    biomeId: nextPreset.id,
    pjCost: nextPreset.pjCost,
    scoutMod: nextPreset.scoutMod,
    exploreCost: Number((nextPreset.pjCost * 2).toFixed(1)),
    court: nextCourt,
    biomeCustomName: nextPreset.id === "personalizado" ? String(currentValues.biomeCustomName ?? "") : "",
    biomeNotes: nextPreset.notes || ""
  };
}

export function formatScoutModLabel(mod, noScoutTest = false) {
  const num = Number(mod || 0);
  if (noScoutTest && num === 0) return "0 (Sem teste)";
  return num > 0 ? `+${num}` : String(num);
}

/**
 * Build the compact Ley Disorder quick-reference card HTML for Levels 0–5.
 */
export function renderLeyReferenceCardHtml(leyLevel) {
  const ley = getLeyLevelInfo(leyLevel);
  const scoutStr = ley.scoutMod === 0 ? "0" : String(ley.scoutMod);
  const wildStr =
    ley.level === 0 ? "Nenhum (0%)" : `${ley.wildMagicRange} (${ley.wildMagicPct})`;

  return `
    <div class="coria-hex-ley-card" data-ley-level="${ley.level}" style="--hex-ley-color:${escapeHtml(ley.cssColor)}">
      <div class="coria-hex-ley-card-top">
        <strong class="coria-hex-ley-name">Nível ${ley.level} — ${escapeHtml(ley.name)}</strong>
        <span class="coria-hex-ley-metrics">
          <span>Acalmar/Vigília: <strong>${escapeHtml(ley.dcLabel)}</strong></span>
          <span>Batedor: <strong>${escapeHtml(scoutStr)}</strong></span>
          <span>Magia Selvagem (1d20): <strong>${escapeHtml(wildStr)}</strong></span>
        </span>
      </div>
      <p class="coria-hex-ley-effects">${escapeHtml(ley.effects)}</p>
    </div>
  `;
}

/**
 * Enrich GM Notes via Foundry v13's `foundry.applications.ux.TextEditor.implementation.enrichHTML`
 * (supports `@UUID[...]`, `[[/r ...]]`, and rich links with zero V1 deprecation warnings).
 */
export async function enrichGmNotesHtml(rawNotes, { relativeTo = null } = {}) {
  const text = String(rawNotes ?? "");
  if (!text.trim()) {
    return `<p class="coria-hex-notes-empty"><em>Nenhuma nota do Mestre registrada.</em></p>`;
  }

  const looksLikeHtml = /<(p|div|ul|ol|li|h[1-6]|br|hr|table|blockquote|section|strong|em|a)\b/i.test(text);
  const prepared = looksLikeHtml
    ? text
    : `<p>${escapeHtml(text).replace(/\r?\n/g, "<br/>")}</p>`;

  const enrichFn =
    globalThis.foundry?.applications?.ux?.TextEditor?.implementation?.enrichHTML ||
    globalThis.TextEditor?.enrichHTML ||
    null;

  if (typeof enrichFn === "function") {
    try {
      return await enrichFn(prepared, {
        secrets: true,
        documents: true,
        links: true,
        rolls: true,
        embeds: true,
        relativeTo: relativeTo || undefined
      });
    } catch (_err) {
      // fall back cleanly to prepared HTML
    }
  }
  return prepared;
}

/* -------------------------------------------- */
/*  REQ-5: Pure Player-Only Notebook Renderer   */
/* -------------------------------------------- */

/**
 * Renders EXCLUSIVELY the clean Player Notebook UI (`Caderno dos Jogadores`).
 * Structurally contains ZERO GM tabs, ZERO GM fields, ZERO status selectors, and ZERO secret data.
 */
export function renderPlayerHexNotebookHtml({
  coord,
  publicState,
  notebookEntry = null,
  saving = false
} = {}) {
  const cleanCoord = normalizeHexCoord(coord) || String(coord || "");
  const badge = formatPlayerStatusBadge(publicState);
  const entry = sanitizePlayerNotebookEntry(cleanCoord, notebookEntry || {});
  const lastEditText = formatLastEditMeta(entry);

  return `
    <div class="coria-hex-player-root" data-hex-coord="${escapeHtml(cleanCoord)}">
      <div class="coria-hex-player-header">
        <span class="coria-hex-coord-hero">${escapeHtml(cleanCoord)}</span>
        <div class="coria-hex-player-badges">
          <span class="coria-hex-status-badge ${badge.cssClass}" data-role="playerStatusBadge">
            <i class="${badge.icon}"></i>
            <span>${escapeHtml(badge.label)}</span>
          </span>
          ${
            badge.thoroughlyExplored
              ? `<span class="coria-hex-thorough-badge" data-role="playerThoroughBadge"><i class="fa-solid fa-star"></i> Exploração Minuciosa</span>`
              : ""
          }
        </div>
      </div>

      <div class="coria-hex-player-body">
        <div class="coria-hex-field">
          <label for="coria-hex-player-title-${escapeHtml(cleanCoord)}">Título / Marcação do Grupo <span class="coria-hex-optional">(opcional)</span></label>
          <input
            type="text"
            id="coria-hex-player-title-${escapeHtml(cleanCoord)}"
            class="coria-hex-input"
            name="notebookTitle"
            maxlength="${MAX_NOTEBOOK_TITLE_LENGTH}"
            value="${escapeHtml(entry.title)}"
            placeholder="Ex.: Clareira da Passiflora, Ruína Coberta de Musgo..."
            autocomplete="off"
          />
        </div>

        <div class="coria-hex-field coria-hex-field-grow">
          <label for="coria-hex-player-notes-${escapeHtml(cleanCoord)}">Anotações de Campo / Cartógrafo</label>
          <textarea
            id="coria-hex-player-notes-${escapeHtml(cleanCoord)}"
            class="coria-hex-textarea coria-hex-notebook-textarea"
            name="notebookNotes"
            rows="6"
            maxlength="${MAX_NOTEBOOK_NOTES_LENGTH}"
            placeholder="Registre aqui pontos de referência, encontros, trilhas, pistas ou notas do cartógrafo..."
          >${escapeHtml(entry.notes)}</textarea>
        </div>

        <div class="coria-hex-live-banner" data-role="notebookSyncNotice" hidden></div>
      </div>

      <div class="coria-hex-footer">
        <span class="coria-hex-footer-meta" data-role="notebookLastEdit">${escapeHtml(lastEditText)}</span>
        <button type="button" class="coria-hex-btn coria-hex-btn-primary" data-action="savePlayerNotebook" ${saving ? "disabled" : ""}>
          <i class="fa-solid fa-floppy-disk"></i> ${saving ? "Salvando..." : "Salvar"}
        </button>
      </div>
    </div>
  `;
}

/* -------------------------------------------- */
/*  REQ-4: Pure GM 2-Tab Hex Sheet Renderer     */
/* -------------------------------------------- */

export function renderGmHexSheetHtml({
  coord,
  activeTab = "gm",
  publicState = null,
  gmData = null,
  hasSavedGmData = false,
  notebookEntry = null,
  enrichedNotesHtml = "",
  notesPreviewMode = false,
  populatedHexes = []
} = {}) {
  const cleanCoord = normalizeHexCoord(coord) || String(coord || "");
  const safeTab = activeTab === "notebook" ? "notebook" : "gm";
  const pub = sanitizePublicHexState(publicState);
  const gm = sanitizeGmHexData(cleanCoord, gmData || {});
  const biome = getBiomePreset(gm.biomeId);
  const exploreCost = Number((gm.pjCost * 2).toFixed(1));
  const entry = sanitizePlayerNotebookEntry(cleanCoord, notebookEntry || {});
  const hasNotebookContent = Boolean(entry.title || entry.notes.trim());
  const badge = formatPlayerStatusBadge(pub);
  const lastEditText = formatLastEditMeta(entry);

  const navCoords = populatedHexes.map(h => h.coord);
  const currentNavIdx = navCoords.indexOf(cleanCoord);
  const hasQuickNav = navCoords.length > 0;
  const navOptionsHtml = [
    `<option value="">${navCoords.length > 0 ? `Hexes preenchidos (${navCoords.length})...` : "Nenhum outro hex preenchido"}</option>`,
    ...populatedHexes.map(h => {
      const label = h.name ? `${h.coord} — ${h.name}` : h.coord;
      return `<option value="${escapeHtml(h.coord)}" ${h.coord === cleanCoord ? "selected" : ""}>${escapeHtml(label)}</option>`;
    })
  ].join("");

  const biomeOptionsHtml = ELDALORE_BIOMES.map(b => {
    const meta =
      b.id === "personalizado"
        ? ""
        : ` (${b.pjCost} PJ · Batedor ${b.noScoutTest ? "0" : b.scoutMod})`;
    return `<option value="${escapeHtml(b.id)}" ${b.id === gm.biomeId ? "selected" : ""}>${escapeHtml(b.label + meta)}</option>`;
  }).join("");

  const dangerOptionsHtml = DANGER_LEVELS.map(
    d => `<option value="${escapeHtml(d.id)}" ${d.id === gm.danger ? "selected" : ""}>${escapeHtml(d.label)}</option>`
  ).join("");

  const leyButtonsHtml = ELDALORE_LEY_LEVELS.map(
    l => `
      <button
        type="button"
        class="coria-hex-ley-pill ${gm.leyLevel === l.level ? "is-active" : ""}"
        data-ley-btn="${l.level}"
        style="--hex-ley-color:${escapeHtml(l.cssColor)}"
        title="Nível ${l.level} — ${escapeHtml(l.name)} (${escapeHtml(l.dcLabel)})"
      >${l.level}</button>
    `
  ).join("");

  const checkedSubHexCount = gm.subHexes.filter(s => s.checked).length;
  const subHexRowsHtml = gm.subHexes
    .slice(0, SUB_HEX_COUNT)
    .map(
      sh => `
      <div class="coria-hex-subhex-row">
        <label class="coria-hex-subhex-check" title="Marcar sub-hex ${sh.index} como conferido">
          <input type="checkbox" name="subHexChecked_${sh.index}" ${sh.checked ? "checked" : ""} />
          <span class="coria-hex-subhex-num">${sh.index}</span>
        </label>
        <input
          type="text"
          class="coria-hex-input coria-hex-subhex-input"
          name="subHexLabel_${sh.index}"
          maxlength="300"
          value="${escapeHtml(sh.label)}"
          placeholder="Sub-hex ${sh.index} (2 km): ponto de interesse, pista, encontro..."
          autocomplete="off"
        />
      </div>
    `
    )
    .join("");

  return `
    <div class="coria-hex-gm-root" data-hex-coord="${escapeHtml(cleanCoord)}">
      <div class="coria-hex-gm-topbar">
        <div class="coria-hex-gm-coord-nav">
          <span class="coria-hex-coord-hero">${escapeHtml(cleanCoord)}</span>
          <div class="coria-hex-quick-nav">
            <button type="button" class="coria-hex-icon-btn" data-action="prevHex" ${!hasQuickNav ? "disabled" : ""} title="Hex preenchido anterior">
              <i class="fa-solid fa-chevron-left"></i>
            </button>
            <select class="coria-hex-select coria-hex-nav-select" data-role="quickHexSelect" aria-label="Navegar entre hexes preenchidos" ${!hasQuickNav ? "disabled" : ""}>
              ${navOptionsHtml}
            </select>
            <button type="button" class="coria-hex-icon-btn" data-action="nextHex" ${!hasQuickNav ? "disabled" : ""} title="Próximo hex preenchido">
              <i class="fa-solid fa-chevron-right"></i>
            </button>
            <button type="button" class="coria-hex-icon-btn" data-action="panToCurrentHex" title="Centralizar mapa em ${escapeHtml(cleanCoord)}">
              <i class="fa-solid fa-crosshairs"></i>
            </button>
            <button type="button" class="coria-hex-icon-btn" data-action="openBatchAtlas" title="Abrir Atlas & Importar/Exportar (JSON)">
              <i class="fa-solid fa-file-import"></i>
            </button>
          </div>
          ${currentNavIdx >= 0 ? `<span class="coria-hex-nav-pos">${currentNavIdx + 1}/${navCoords.length}</span>` : ""}
        </div>

        <div class="coria-hex-tabs" role="tablist">
          <button type="button" role="tab" class="coria-hex-tab-btn ${safeTab === "gm" ? "is-active" : ""}" data-tab="gm" aria-selected="${safeTab === "gm"}">
            <i class="fa-solid fa-crown"></i> Visão do Mestre
          </button>
          <button type="button" role="tab" class="coria-hex-tab-btn ${safeTab === "notebook" ? "is-active" : ""}" data-tab="notebook" aria-selected="${safeTab === "notebook"}">
            <i class="fa-solid fa-book-open"></i> Caderno dos Jogadores
            ${hasNotebookContent ? `<span class="coria-hex-tab-dot" title="Possui anotações"></span>` : ""}
          </button>
        </div>
      </div>

      <!-- TAB 1: VISÃO DO MESTRE -->
      <section class="coria-hex-tab-panel coria-hex-gm-panel ${safeTab === "gm" ? "is-active" : ""}" data-tab-panel="gm">
        <div class="coria-hex-panel-body">
          <div class="coria-hex-status-bar">
          <div class="coria-hex-segmented" role="radiogroup" aria-label="Status público do hex">
            <input type="hidden" name="publicStatus" value="${escapeHtml(pub.status)}" />
            <button type="button" class="coria-hex-seg-btn is-unexplored ${pub.status === HEX_STATUS.UNEXPLORED ? "is-active" : ""}" data-status-btn="${HEX_STATUS.UNEXPLORED}">
              Inexplorado
            </button>
            <button type="button" class="coria-hex-seg-btn is-explored ${pub.status === HEX_STATUS.EXPLORED ? "is-active" : ""}" data-status-btn="${HEX_STATUS.EXPLORED}">
              Amarelo (Explorado)
            </button>
            <button type="button" class="coria-hex-seg-btn is-cataloged ${pub.status === HEX_STATUS.CATALOGED ? "is-active" : ""}" data-status-btn="${HEX_STATUS.CATALOGED}">
              Verde (Catalogado)
            </button>
          </div>

          <label class="coria-hex-checkbox coria-hex-thorough-toggle">
            <input type="checkbox" name="thoroughlyExplored" ${pub.thoroughlyExplored ? "checked" : ""} />
            <span><i class="fa-solid fa-star"></i> Exploração Minuciosa</span>
          </label>
        </div>

        <div class="coria-hex-grid-2">
          <div class="coria-hex-field">
            <label for="coria-hex-gm-name">Nome do Hex <span class="coria-hex-secret-tag">GM</span></label>
            <input
              type="text"
              id="coria-hex-gm-name"
              class="coria-hex-input"
              name="hexName"
              maxlength="160"
              value="${escapeHtml(gm.name)}"
              placeholder="Ex.: Clareira da Passiflora, Ruínas do Salgueiro..."
              autocomplete="off"
            />
          </div>

          <div class="coria-hex-field">
            <label for="coria-hex-gm-biome">Bioma (Eldalore)</label>
            <select id="coria-hex-gm-biome" class="coria-hex-select" name="biomeId" data-prev-biome="${escapeHtml(gm.biomeId)}">
              ${biomeOptionsHtml}
            </select>
          </div>
        </div>

        <div class="coria-hex-field coria-hex-custom-biome-row" data-role="customBiomeRow" ${gm.biomeId === "personalizado" ? "" : "hidden"}>
          <label for="coria-hex-gm-custom-biome">Nome do Bioma Personalizado</label>
          <input
            type="text"
            id="coria-hex-gm-custom-biome"
            class="coria-hex-input"
            name="biomeCustomName"
            maxlength="120"
            value="${escapeHtml(gm.biomeCustomName)}"
            placeholder="Ex.: Cânion de Cristal, Vale das Nuvens..."
            autocomplete="off"
          />
        </div>

        <div class="coria-hex-grid-4">
          <div class="coria-hex-field">
            <label for="coria-hex-gm-pj">Custo (PJ) <span class="coria-hex-inline-hint" data-role="exploreCostHint">2×: ${exploreCost} PJ</span></label>
            <input
              type="number"
              id="coria-hex-gm-pj"
              class="coria-hex-input"
              name="pjCost"
              min="0.5"
              max="20"
              step="0.5"
              value="${escapeHtml(gm.pjCost)}"
            />
          </div>

          <div class="coria-hex-field">
            <label for="coria-hex-gm-scout">Mod. Batedor</label>
            <input
              type="number"
              id="coria-hex-gm-scout"
              class="coria-hex-input"
              name="scoutMod"
              min="-20"
              max="20"
              step="1"
              value="${escapeHtml(gm.scoutMod)}"
            />
          </div>

          <div class="coria-hex-field">
            <label for="coria-hex-gm-danger">Periculosidade</label>
            <select id="coria-hex-gm-danger" class="coria-hex-select" name="danger">
              ${dangerOptionsHtml}
            </select>
          </div>

          <div class="coria-hex-field">
            <label for="coria-hex-gm-court">Corte / Região</label>
            <input
              type="text"
              id="coria-hex-gm-court"
              class="coria-hex-input"
              name="court"
              maxlength="120"
              value="${escapeHtml(gm.court)}"
              placeholder="Ex.: Corte do Verão"
              autocomplete="off"
            />
          </div>
        </div>

        <div class="coria-hex-biome-note" data-role="biomeNote">${escapeHtml(biome.notes || "")}</div>

        <div class="coria-hex-section">
          <div class="coria-hex-section-head">
            <label>Nível de Desordem Ley (0–5)</label>
            <div class="coria-hex-ley-strip" role="radiogroup" aria-label="Nível de Desordem Ley">
              <input type="hidden" name="leyLevel" value="${gm.leyLevel}" />
              ${leyButtonsHtml}
            </div>
          </div>
          <div data-role="leyReferenceSlot">${renderLeyReferenceCardHtml(gm.leyLevel)}</div>
        </div>

        <div class="coria-hex-section">
          <div class="coria-hex-section-head">
            <label>7 Sub-hexes de 2 km <span class="coria-hex-inline-hint" data-role="subHexCounter">${checkedSubHexCount}/7 conferidos</span></label>
          </div>
          <div class="coria-hex-subhex-list">${subHexRowsHtml}</div>
        </div>

        <div class="coria-hex-section">
          <div class="coria-hex-section-head">
            <label for="coria-hex-gm-notes">Notas do Mestre <span class="coria-hex-inline-hint">Suporta @UUID[...] e [[/r ...]]</span></label>
            <div class="coria-hex-mode-pills">
              <button type="button" class="coria-hex-pill-btn ${!notesPreviewMode ? "is-active" : ""}" data-notes-mode="edit">Editar</button>
              <button type="button" class="coria-hex-pill-btn ${notesPreviewMode ? "is-active" : ""}" data-notes-mode="preview">Prévia</button>
            </div>
          </div>
          <textarea
            id="coria-hex-gm-notes"
            class="coria-hex-textarea coria-hex-gm-notes-input"
            name="gmNotes"
            rows="5"
            placeholder="Segredos, NPCs, encontros, pistas, tesouros... Arraste documentos do Foundry aqui para inserir links @UUID."
            ${notesPreviewMode ? "hidden" : ""}
          >${escapeHtml(gm.notes)}</textarea>
          <div class="coria-hex-notes-preview" data-role="gmNotesPreview" ${notesPreviewMode ? "" : "hidden"}>
            ${enrichedNotesHtml}
          </div>
        </div>
        </div>

        <div class="coria-hex-footer">
          <button type="button" class="coria-hex-btn coria-hex-btn-danger" data-action="clearGmHex" ${hasSavedGmData || pub.status !== HEX_STATUS.UNEXPLORED || pub.thoroughlyExplored ? "" : "disabled"}>
            <i class="fa-solid fa-trash-can"></i> Limpar Hex
          </button>
          <button type="button" class="coria-hex-btn coria-hex-btn-primary" data-action="saveGmHex">
            <i class="fa-solid fa-floppy-disk"></i> Salvar Visão do Mestre
          </button>
        </div>
      </section>

      <!-- TAB 2: CADERNO DOS JOGADORES (VISÃO & EDIÇÃO DO MESTRE) -->
      <section class="coria-hex-tab-panel coria-hex-gm-panel ${safeTab === "notebook" ? "is-active" : ""}" data-tab-panel="notebook">
        <div class="coria-hex-panel-body">
          <div class="coria-hex-gm-nb-status">
            <span class="coria-hex-status-badge ${badge.cssClass}" data-role="gmNotebookStatusBadge">
              <i class="${badge.icon}"></i>
              <span>${escapeHtml(badge.label)}</span>
            </span>
            ${
              badge.thoroughlyExplored
                ? `<span class="coria-hex-thorough-badge"><i class="fa-solid fa-star"></i> Exploração Minuciosa</span>`
                : ""
            }
          </div>

          <div class="coria-hex-field">
            <label for="coria-hex-gm-nb-title">Título / Marcação do Grupo</label>
            <input
              type="text"
              id="coria-hex-gm-nb-title"
              class="coria-hex-input"
              name="notebookTitle"
              maxlength="${MAX_NOTEBOOK_TITLE_LENGTH}"
              value="${escapeHtml(entry.title)}"
              placeholder="Título definido pelos jogadores para este hex..."
              autocomplete="off"
            />
          </div>

          <div class="coria-hex-field coria-hex-field-grow">
            <label for="coria-hex-gm-nb-notes">Anotações de Campo / Cartógrafo</label>
            <textarea
              id="coria-hex-gm-nb-notes"
              class="coria-hex-textarea coria-hex-notebook-textarea"
              name="notebookNotes"
              rows="11"
              maxlength="${MAX_NOTEBOOK_NOTES_LENGTH}"
              placeholder="Anotações livres registradas pelo Parva e pelo grupo..."
            >${escapeHtml(entry.notes)}</textarea>
          </div>
        </div>

        <div class="coria-hex-footer">
          <span class="coria-hex-footer-meta" data-role="notebookLastEdit">${escapeHtml(lastEditText)}</span>
          <button type="button" class="coria-hex-btn coria-hex-btn-primary" data-action="saveGmNotebook">
            <i class="fa-solid fa-floppy-disk"></i> Salvar Caderno
          </button>
        </div>
      </section>
    </div>
  `;
}

/* -------------------------------------------- */
/*  Foundry v13 ApplicationV2 Windows           */
/* -------------------------------------------- */

let _CoriaHexPlayerNotebookAppClass = null;
let _CoriaHexGmSheetAppClass = null;

function getPlayerNotebookAppClass() {
  if (_CoriaHexPlayerNotebookAppClass) return _CoriaHexPlayerNotebookAppClass;
  const BaseAppV2 = globalThis.foundry?.applications?.api?.ApplicationV2;
  if (!BaseAppV2) return null;

  _CoriaHexPlayerNotebookAppClass = class CoriaHexPlayerNotebookApp extends BaseAppV2 {
    static DEFAULT_OPTIONS = {
      id: "coria-hexcrawl-player-notebook",
      classes: ["coria-hexcrawl-app", "coria-hexcrawl-player-app"],
      tag: "div",
      window: {
        title: "Caderno do Cartógrafo",
        icon: "fa-solid fa-book-open",
        resizable: true
      },
      position: {
        width: 530,
        height: 470
      }
    };

    constructor(options = {}) {
      super(options);
      this._scene = options.scene || globalThis.canvas?.scene || null;
      this._coord = normalizeHexCoord(options.coord) || "";
      this._isDirty = false;
      this._saving = false;
      this._hookId = null;
    }

    get title() {
      return `Caderno do Cartógrafo — Hex ${this._coord}`;
    }

    setTarget(scene, coord) {
      this._scene = scene || this._scene;
      this._coord = normalizeHexCoord(coord) || this._coord;
      this._isDirty = false;
      this._saving = false;
    }

    async _prepareContext() {
      const publicState = getPublicHexState(this._scene, this._coord);
      const notebookEntry = getPlayerNotebookEntry(this._scene, this._coord);
      return {
        coord: this._coord,
        publicState,
        notebookEntry,
        saving: this._saving
      };
    }

    async _renderHTML(context) {
      // Defense-in-depth anti-spoiler guard
      if (!isPlayerAccessibleStatus(context.publicState?.status)) {
        return "";
      }
      return renderPlayerHexNotebookHtml(context);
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

        // Verify the hex is still publicly accessible (if GM reset to unexplored, close immediately!)
        const pub = getPublicHexState(this._scene, this._coord);
        if (!isPlayerAccessibleStatus(pub.status)) {
          globalThis.ui?.notifications?.info?.(`Hex ${this._coord} voltou a ser inexplorado.`);
          this.close();
          return;
        }

        const root = this.element;
        if (!root) return;

        // Update read-only status badges live
        if (payload?.kind === "status" || payload?.kind === "batch") {
          const badge = formatPlayerStatusBadge(pub);
          const badgeEl = root.querySelector('[data-role="playerStatusBadge"]');
          if (badgeEl) {
            badgeEl.className = `coria-hex-status-badge ${badge.cssClass}`;
            badgeEl.innerHTML = `<i class="${badge.icon}"></i><span>${escapeHtml(badge.label)}</span>`;
          }
          const badgesWrap = root.querySelector(".coria-hex-player-badges");
          const existingThorough = root.querySelector('[data-role="playerThoroughBadge"]');
          if (badge.thoroughlyExplored && !existingThorough && badgesWrap) {
            const span = globalThis.document.createElement("span");
            span.className = "coria-hex-thorough-badge";
            span.dataset.role = "playerThoroughBadge";
            span.innerHTML = `<i class="fa-solid fa-star"></i> Exploração Minuciosa`;
            badgesWrap.appendChild(span);
          } else if (!badge.thoroughlyExplored && existingThorough) {
            existingThorough.remove();
          }
        }

        // Update notebook content live without destroying active unsaved typing
        if (payload?.kind === "notebook" || payload?.kind === "batch") {
          if (payload?.coord && normalizeHexCoord(payload.coord) !== this._coord) return;
          const fresh = getPlayerNotebookEntry(this._scene, this._coord);
          const clean = sanitizePlayerNotebookEntry(this._coord, fresh || {});
          const titleInput = root.querySelector('input[name="notebookTitle"]');
          const notesArea = root.querySelector('textarea[name="notebookNotes"]');
          const metaEl = root.querySelector('[data-role="notebookLastEdit"]');
          const noticeEl = root.querySelector('[data-role="notebookSyncNotice"]');
          const isOwnEcho =
            this._saving ||
            (Boolean(clean.updatedById) && clean.updatedById === globalThis.game?.user?.id);

          if (!this._isDirty || isOwnEcho) {
            if (isOwnEcho) this._isDirty = false;
            if (titleInput) titleInput.value = clean.title;
            if (notesArea) notesArea.value = clean.notes;
            if (metaEl) metaEl.textContent = formatLastEditMeta(clean);
            if (noticeEl) noticeEl.hidden = true;
          } else if (noticeEl) {
            const author = clean.updatedBy || "outro jogador";
            noticeEl.hidden = false;
            noticeEl.innerHTML = `<span>Atualizado por <strong>${escapeHtml(author)}</strong>.</span> <button type="button" class="coria-hex-link-btn" data-action="reloadNotebook">Carregar versão recente</button>`;
            noticeEl.querySelector('[data-action="reloadNotebook"]')?.addEventListener("click", () => {
              this._isDirty = false;
              if (titleInput) titleInput.value = clean.title;
              if (notesArea) notesArea.value = clean.notes;
              if (metaEl) metaEl.textContent = formatLastEditMeta(clean);
              noticeEl.hidden = true;
            });
          }
        }
      });
    }

    _onRender(_context, _options) {
      this._bindUpdateHook();
      const root = this.element;
      if (!root) return;

      const titleInput = root.querySelector('input[name="notebookTitle"]');
      const notesArea = root.querySelector('textarea[name="notebookNotes"]');
      const saveBtn = root.querySelector('[data-action="savePlayerNotebook"]');
      const metaEl = root.querySelector('[data-role="notebookLastEdit"]');
      const noticeEl = root.querySelector('[data-role="notebookSyncNotice"]');

      const markDirty = () => {
        this._isDirty = true;
      };
      titleInput?.addEventListener("input", markDirty);
      notesArea?.addEventListener("input", markDirty);

      saveBtn?.addEventListener("click", async () => {
        if (this._saving) return;
        this._saving = true;
        saveBtn.disabled = true;
        saveBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Salvando...`;

        try {
          const res = await CoriaHexcrawlSocket.savePlayerNotebookEntry(
            this._scene,
            this._coord,
            {
              title: titleInput?.value ?? "",
              notes: notesArea?.value ?? ""
            }
          );

          if (!res.ok) {
            if (res.code !== "NO_ACTIVE_GM" && res.code !== "NO_SOCKET") {
              globalThis.ui?.notifications?.warn?.(
                res.error || "Não foi possível salvar no Caderno do Cartógrafo."
              );
            }
          } else {
            this._isDirty = false;
            if (metaEl) metaEl.textContent = formatLastEditMeta(res.entry);
            if (noticeEl) noticeEl.hidden = true;
            globalThis.ui?.notifications?.info?.(
              `Anotações do Hex ${this._coord} salvas no Caderno do Cartógrafo.`
            );
          }
        } catch (err) {
          console.warn("[CoriaHexcrawl] Player notebook save error:", err);
          globalThis.ui?.notifications?.error?.("Erro ao salvar no Caderno do Cartógrafo.");
        } finally {
          this._saving = false;
          if (saveBtn && root.isConnected) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = `<i class="fa-solid fa-floppy-disk"></i> Salvar`;
          }
        }
      });
    }

    _onClose(_options) {
      if (this._hookId !== null && typeof globalThis.Hooks?.off === "function") {
        globalThis.Hooks.off("coria.hexcrawlUpdated", this._hookId);
        this._hookId = null;
      }
      if (CoriaHexcrawlSheetManager._activeSheet === this) {
        CoriaHexcrawlSheetManager._activeSheet = null;
      }
    }
  };

  return _CoriaHexPlayerNotebookAppClass;
}

function getGmHexSheetAppClass() {
  if (_CoriaHexGmSheetAppClass) return _CoriaHexGmSheetAppClass;
  const BaseAppV2 = globalThis.foundry?.applications?.api?.ApplicationV2;
  if (!BaseAppV2) return null;

  _CoriaHexGmSheetAppClass = class CoriaHexGmSheetApp extends BaseAppV2 {
    static DEFAULT_OPTIONS = {
      id: "coria-hexcrawl-gm-sheet",
      classes: ["coria-hexcrawl-app", "coria-hexcrawl-gm-app"],
      tag: "div",
      window: {
        title: "Ficha do Hex — Hexcrawl",
        icon: "fa-solid fa-map-location-dot",
        resizable: true
      },
      position: {
        width: 670,
        height: 740
      }
    };

    constructor(options = {}) {
      super(options);
      this._scene = options.scene || globalThis.canvas?.scene || null;
      this._coord = normalizeHexCoord(options.coord) || "";
      this._activeTab = options.activeTab === "notebook" ? "notebook" : "gm";
      this._notesPreviewMode = false;
      this._isDirtyNotebook = false;
      this._hookId = null;
    }

    get title() {
      const gm = getGmHexData(this._scene, this._coord);
      return gm?.name
        ? `Hex ${this._coord} — ${gm.name}`
        : `Ficha do Hex — ${this._coord}`;
    }

    setTarget(scene, coord, { keepTab = true } = {}) {
      this._scene = scene || this._scene;
      this._coord = normalizeHexCoord(coord) || this._coord;
      if (!keepTab) this._activeTab = "gm";
      this._notesPreviewMode = false;
      this._isDirtyNotebook = false;
    }

    async _prepareContext() {
      const publicState = getPublicHexState(this._scene, this._coord);
      const rawGm = getGmHexData(this._scene, this._coord);
      const gmData = sanitizeGmHexData(this._coord, rawGm || {});
      const notebookEntry = getPlayerNotebookEntry(this._scene, this._coord);
      const populatedHexes = listPopulatedSceneHexes(this._scene, { isGM: true });
      const atlasJournal = getGmAtlasJournal(this._scene);
      const enrichedNotesHtml = this._notesPreviewMode
        ? await enrichGmNotesHtml(gmData.notes, { relativeTo: atlasJournal || this._scene })
        : "";

      return {
        coord: this._coord,
        activeTab: this._activeTab,
        publicState,
        gmData,
        hasSavedGmData: Boolean(rawGm),
        notebookEntry,
        enrichedNotesHtml,
        notesPreviewMode: this._notesPreviewMode,
        populatedHexes
      };
    }

    async _renderHTML(context) {
      return renderGmHexSheetHtml(context);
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

        // Live-update the Caderno tab when a player saves notes via socket relay!
        if (payload?.kind === "notebook") {
          if (payload?.coord && normalizeHexCoord(payload.coord) !== this._coord) return;
          const root = this.element;
          if (!root || this._isDirtyNotebook) return;
          const fresh = getPlayerNotebookEntry(this._scene, this._coord);
          const clean = sanitizePlayerNotebookEntry(this._coord, fresh || {});
          const titleInput = root.querySelector('[data-tab-panel="notebook"] input[name="notebookTitle"]');
          const notesArea = root.querySelector('[data-tab-panel="notebook"] textarea[name="notebookNotes"]');
          const metaEl = root.querySelector('[data-tab-panel="notebook"] [data-role="notebookLastEdit"]');
          if (titleInput) titleInput.value = clean.title;
          if (notesArea) notesArea.value = clean.notes;
          if (metaEl) metaEl.textContent = formatLastEditMeta(clean);

          // Update dot indicator on Caderno tab
          const nbTabBtn = root.querySelector('.coria-hex-tab-btn[data-tab="notebook"]');
          const hasContent = Boolean(clean.title || clean.notes.trim());
          const existingDot = nbTabBtn?.querySelector(".coria-hex-tab-dot");
          if (hasContent && nbTabBtn && !existingDot) {
            const dot = globalThis.document.createElement("span");
            dot.className = "coria-hex-tab-dot";
            dot.title = "Possui anotações";
            nbTabBtn.appendChild(dot);
          } else if (!hasContent && existingDot) {
            existingDot.remove();
          }
        } else if (payload?.kind === "batch") {
          this.render({ force: false });
        }
      });
    }

    _readGmFormValues(root) {
      const publicStatus = root.querySelector('input[name="publicStatus"]')?.value || HEX_STATUS.UNEXPLORED;
      const thoroughlyExplored = Boolean(root.querySelector('input[name="thoroughlyExplored"]')?.checked);
      const biomeId = root.querySelector('select[name="biomeId"]')?.value || "personalizado";
      const subHexes = [];
      for (let i = 1; i <= SUB_HEX_COUNT; i++) {
        subHexes.push({
          index: i,
          checked: Boolean(root.querySelector(`input[name="subHexChecked_${i}"]`)?.checked),
          label: root.querySelector(`input[name="subHexLabel_${i}"]`)?.value ?? ""
        });
      }

      return {
        publicState: {
          status: publicStatus,
          thoroughlyExplored
        },
        gmData: {
          name: root.querySelector('input[name="hexName"]')?.value ?? "",
          biomeId,
          biomeCustomName: root.querySelector('input[name="biomeCustomName"]')?.value ?? "",
          pjCost: root.querySelector('input[name="pjCost"]')?.value,
          scoutMod: root.querySelector('input[name="scoutMod"]')?.value,
          leyLevel: Number(root.querySelector('input[name="leyLevel"]')?.value ?? 0),
          danger: root.querySelector('select[name="danger"]')?.value || "normal",
          court: root.querySelector('input[name="court"]')?.value ?? "",
          subHexes,
          notes: root.querySelector('textarea[name="gmNotes"]')?.value ?? ""
        }
      };
    }

    _onRender(_context, _options) {
      this._bindUpdateHook();
      const root = this.element;
      if (!root) return;

      // 1. Instant 2-tab switching (preserves unsaved form state in both tabs!)
      const tabButtons = root.querySelectorAll(".coria-hex-tab-btn[data-tab]");
      const tabPanels = root.querySelectorAll(".coria-hex-tab-panel[data-tab-panel]");
      for (const btn of tabButtons) {
        btn.addEventListener("click", () => {
          const targetTab = btn.dataset.tab === "notebook" ? "notebook" : "gm";
          this._activeTab = targetTab;
          for (const b of tabButtons) {
            const active = b.dataset.tab === targetTab;
            b.classList.toggle("is-active", active);
            b.setAttribute("aria-selected", String(active));
          }
          for (const p of tabPanels) {
            p.classList.toggle("is-active", p.dataset.tabPanel === targetTab);
          }
        });
      }

      // 2. Quick navigation across populated hexes
      const navigateToCoord = async targetCoord => {
        const clean = normalizeHexCoord(targetCoord);
        if (!clean || clean === this._coord) return;
        this.setTarget(this._scene, clean, { keepTab: true });
        await this.render({ force: true });
      };

      const quickSelect = root.querySelector('[data-role="quickHexSelect"]');
      quickSelect?.addEventListener("change", () => {
        if (quickSelect.value) navigateToCoord(quickSelect.value);
      });

      const stepPopulated = delta => {
        const list = listPopulatedSceneHexes(this._scene, { isGM: true }).map(h => h.coord);
        if (list.length === 0) return;
        const idx = list.indexOf(this._coord);
        const nextIdx = idx < 0 ? 0 : (idx + delta + list.length) % list.length;
        navigateToCoord(list[nextIdx]);
      };

      root.querySelector('[data-action="prevHex"]')?.addEventListener("click", () => stepPopulated(-1));
      root.querySelector('[data-action="nextHex"]')?.addEventListener("click", () => stepPopulated(1));
      root.querySelector('[data-action="panToCurrentHex"]')?.addEventListener("click", () => {
        globalThis.CoriaHexcrawl?.panToHex?.(this._coord, { scene: this._scene });
      });
      root.querySelector('[data-action="openBatchAtlas"]')?.addEventListener("click", () => {
        CoriaHexcrawlBatchManager.open({ scene: this._scene, initialTab: "atlas" });
      });

      // 3. Public Status segmented buttons (updates hidden input + mirrors badge in Tab 2)
      const statusInput = root.querySelector('input[name="publicStatus"]');
      const thoroughCheckbox = root.querySelector('input[name="thoroughlyExplored"]');
      const statusBtns = root.querySelectorAll("[data-status-btn]");

      const syncTab2StatusPreview = () => {
        const badge = formatPlayerStatusBadge({
          status: statusInput?.value || HEX_STATUS.UNEXPLORED,
          thoroughlyExplored: Boolean(thoroughCheckbox?.checked)
        });
        const wrap = root.querySelector(".coria-hex-gm-nb-status");
        if (!wrap) return;
        wrap.innerHTML =
          `<span class="coria-hex-status-badge ${badge.cssClass}" data-role="gmNotebookStatusBadge"><i class="${badge.icon}"></i><span>${escapeHtml(badge.label)}</span></span>` +
          (badge.thoroughlyExplored
            ? `<span class="coria-hex-thorough-badge"><i class="fa-solid fa-star"></i> Exploração Minuciosa</span>`
            : "");
      };

      for (const btn of statusBtns) {
        btn.addEventListener("click", () => {
          const val = btn.dataset.statusBtn;
          if (statusInput) statusInput.value = val;
          for (const b of statusBtns) {
            b.classList.toggle("is-active", b.dataset.statusBtn === val);
          }
          syncTab2StatusPreview();
        });
      }
      thoroughCheckbox?.addEventListener("change", syncTab2StatusPreview);

      // 4. Eldalore Biome preset auto-fill (PJ, Mod. Batedor, Corte) — editable afterwards!
      const biomeSelect = root.querySelector('select[name="biomeId"]');
      const pjInput = root.querySelector('input[name="pjCost"]');
      const scoutInput = root.querySelector('input[name="scoutMod"]');
      const courtInput = root.querySelector('input[name="court"]');
      const customBiomeRow = root.querySelector('[data-role="customBiomeRow"]');
      const customBiomeInput = root.querySelector('input[name="biomeCustomName"]');
      const exploreHint = root.querySelector('[data-role="exploreCostHint"]');
      const biomeNoteEl = root.querySelector('[data-role="biomeNote"]');

      const updateExploreHint = () => {
        const pj = Number(pjInput?.value || 0);
        if (exploreHint && Number.isFinite(pj) && pj > 0) {
          exploreHint.textContent = `2×: ${Number((pj * 2).toFixed(1))} PJ`;
        }
      };

      pjInput?.addEventListener("input", updateExploreHint);

      biomeSelect?.addEventListener("change", () => {
        const prevBiomeId = biomeSelect.dataset.prevBiome || null;
        const nextBiomeId = biomeSelect.value;
        const applied = applyBiomePresetToFormValues(
          {
            court: courtInput?.value ?? "",
            biomeCustomName: customBiomeInput?.value ?? ""
          },
          nextBiomeId,
          prevBiomeId
        );
        biomeSelect.dataset.prevBiome = applied.biomeId;
        if (pjInput) pjInput.value = String(applied.pjCost);
        if (scoutInput) scoutInput.value = String(applied.scoutMod);
        if (courtInput) courtInput.value = applied.court;
        if (customBiomeRow) customBiomeRow.hidden = applied.biomeId !== "personalizado";
        if (biomeNoteEl) biomeNoteEl.textContent = applied.biomeNotes;
        updateExploreHint();
      });

      // 5. Ley Disorder Level (0–5) pills + live reference card update
      const leyInput = root.querySelector('input[name="leyLevel"]');
      const leySlot = root.querySelector('[data-role="leyReferenceSlot"]');
      const leyBtns = root.querySelectorAll("[data-ley-btn]");
      for (const btn of leyBtns) {
        btn.addEventListener("click", () => {
          const lvl = Number(btn.dataset.leyBtn);
          if (leyInput) leyInput.value = String(lvl);
          for (const b of leyBtns) {
            b.classList.toggle("is-active", Number(b.dataset.leyBtn) === lvl);
          }
          if (leySlot) {
            leySlot.innerHTML = renderLeyReferenceCardHtml(lvl);
          }
        });
      }

      // 6. Live 7 Sub-hexes checked counter
      const subHexCounter = root.querySelector('[data-role="subHexCounter"]');
      const subHexCheckboxes = root.querySelectorAll('input[name^="subHexChecked_"]');
      const updateSubHexCounter = () => {
        let count = 0;
        for (const cb of subHexCheckboxes) {
          if (cb.checked) count++;
        }
        if (subHexCounter) subHexCounter.textContent = `${count}/${SUB_HEX_COUNT} conferidos`;
      };
      for (const cb of subHexCheckboxes) {
        cb.addEventListener("change", updateSubHexCounter);
      }

      // 7. GM Notes Edit/Preview toggle (Foundry v13 enrichHTML) + Drag-and-drop UUID insertion
      const notesArea = root.querySelector('textarea[name="gmNotes"]');
      const notesPreview = root.querySelector('[data-role="gmNotesPreview"]');
      const notesModeBtns = root.querySelectorAll("[data-notes-mode]");

      for (const btn of notesModeBtns) {
        btn.addEventListener("click", async () => {
          const isPreview = btn.dataset.notesMode === "preview";
          this._notesPreviewMode = isPreview;
          for (const b of notesModeBtns) {
            b.classList.toggle("is-active", b.dataset.notesMode === btn.dataset.notesMode);
          }
          if (isPreview) {
            if (notesArea) notesArea.hidden = true;
            if (notesPreview) {
              notesPreview.hidden = false;
              const atlasJournal = getGmAtlasJournal(this._scene);
              notesPreview.innerHTML = await enrichGmNotesHtml(notesArea?.value ?? "", {
                relativeTo: atlasJournal || this._scene
              });
            }
          } else {
            if (notesPreview) notesPreview.hidden = true;
            if (notesArea) {
              notesArea.hidden = false;
              notesArea.focus();
            }
          }
        });
      }

      notesArea?.addEventListener("dragover", ev => {
        ev.preventDefault();
      });
      notesArea?.addEventListener("drop", ev => {
        try {
          const raw = ev.dataTransfer?.getData("text/plain");
          if (!raw) return;
          const dropped = JSON.parse(raw);
          const uuid = dropped?.uuid;
          if (!uuid) return;
          ev.preventDefault();
          const doc = typeof globalThis.fromUuidSync === "function" ? globalThis.fromUuidSync(uuid) : null;
          const label = doc?.name || dropped?.name || "";
          const link = label ? `@UUID[${uuid}]{${label}}` : `@UUID[${uuid}]`;
          const start = notesArea.selectionStart ?? notesArea.value.length;
          const end = notesArea.selectionEnd ?? notesArea.value.length;
          notesArea.value = `${notesArea.value.slice(0, start)}${link}${notesArea.value.slice(end)}`;
          notesArea.selectionStart = notesArea.selectionEnd = start + link.length;
        } catch (_err) {
          // ignore non-Foundry drag payloads
        }
      });

      // 8. Save GM Hex (Atlas GM-Only + Public Scene Status + Overlay + Mirrored HTML Journal)
      const saveGmBtn = root.querySelector('[data-action="saveGmHex"]');
      saveGmBtn?.addEventListener("click", async () => {
        saveGmBtn.disabled = true;
        saveGmBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Salvando...`;
        try {
          const { publicState, gmData } = this._readGmFormValues(root);
          await saveGmHexData(this._scene, this._coord, gmData, { publicState });
          globalThis.CoriaHexcrawl?.renderOverlay?.();
          globalThis.ui?.notifications?.info?.(
            `Hex ${this._coord} salvo no Atlas Hexcrawl e atualizado no mapa.`
          );
          await this.render({ force: true });
        } catch (err) {
          console.warn("[CoriaHexcrawl] GM save error:", err);
          globalThis.ui?.notifications?.error?.(err?.message || "Erro ao salvar ficha do hex.");
          saveGmBtn.disabled = false;
          saveGmBtn.innerHTML = `<i class="fa-solid fa-floppy-disk"></i> Salvar Visão do Mestre`;
        }
      });

      // 9. Clear GM Hex
      const clearBtn = root.querySelector('[data-action="clearGmHex"]');
      clearBtn?.addEventListener("click", async () => {
        clearBtn.disabled = true;
        try {
          await deleteGmHexData(this._scene, this._coord, { clearPublicState: true });
          globalThis.CoriaHexcrawl?.renderOverlay?.();
          globalThis.ui?.notifications?.info?.(
            `Dados do Hex ${this._coord} limpos do Atlas e restaurado para Inexplorado.`
          );
          await this.render({ force: true });
        } catch (err) {
          console.warn("[CoriaHexcrawl] GM clear error:", err);
          globalThis.ui?.notifications?.error?.(err?.message || "Erro ao limpar hex.");
          clearBtn.disabled = false;
        }
      });

      // 10. Tab 2 — GM Edit of Player Notebook
      const nbTitleInput = root.querySelector('[data-tab-panel="notebook"] input[name="notebookTitle"]');
      const nbNotesArea = root.querySelector('[data-tab-panel="notebook"] textarea[name="notebookNotes"]');
      const nbSaveBtn = root.querySelector('[data-action="saveGmNotebook"]');
      const nbMetaEl = root.querySelector('[data-tab-panel="notebook"] [data-role="notebookLastEdit"]');

      nbTitleInput?.addEventListener("input", () => {
        this._isDirtyNotebook = true;
      });
      nbNotesArea?.addEventListener("input", () => {
        this._isDirtyNotebook = true;
      });

      nbSaveBtn?.addEventListener("click", async () => {
        nbSaveBtn.disabled = true;
        nbSaveBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Salvando...`;
        try {
          const res = await CoriaHexcrawlSocket.savePlayerNotebookEntry(
            this._scene,
            this._coord,
            {
              title: nbTitleInput?.value ?? "",
              notes: nbNotesArea?.value ?? ""
            }
          );
          if (res.ok) {
            this._isDirtyNotebook = false;
            if (nbMetaEl) nbMetaEl.textContent = formatLastEditMeta(res.entry);
            globalThis.ui?.notifications?.info?.(
              `Caderno dos Jogadores do Hex ${this._coord} atualizado.`
            );
          } else {
            globalThis.ui?.notifications?.warn?.(res.error || "Não foi possível salvar o Caderno.");
          }
        } catch (err) {
          console.warn("[CoriaHexcrawl] GM notebook save error:", err);
          globalThis.ui?.notifications?.error?.("Erro ao salvar Caderno dos Jogadores.");
        } finally {
          if (nbSaveBtn && root.isConnected) {
            nbSaveBtn.disabled = false;
            nbSaveBtn.innerHTML = `<i class="fa-solid fa-floppy-disk"></i> Salvar Caderno`;
          }
        }
      });
    }

    _onClose(_options) {
      if (this._hookId !== null && typeof globalThis.Hooks?.off === "function") {
        globalThis.Hooks.off("coria.hexcrawlUpdated", this._hookId);
        this._hookId = null;
      }
      if (CoriaHexcrawlSheetManager._activeSheet === this) {
        CoriaHexcrawlSheetManager._activeSheet = null;
      }
    }
  };

  return _CoriaHexGmSheetAppClass;
}

/* -------------------------------------------- */
/*  Unified Role-Segregated Sheet Manager       */
/* -------------------------------------------- */

export class CoriaHexcrawlSheetManager {
  static _activeSheet = null;

  static getActiveSheet() {
    return this._activeSheet;
  }

  static async open(context = {}, { g = globalThis.game } = {}) {
    const scene = context.scene || globalThis.canvas?.scene || null;
    const coord = normalizeHexCoord(context.coord);
    if (!scene || !coord || !isHexcrawlEnabled(scene)) {
      return { opened: false, reason: "disabled" };
    }

    const isGM = Boolean(g?.user?.isGM);
    const publicState = context.publicState || getPublicHexState(scene, coord);

    // STRICT ANTI-SPOILER DEFENSE IN DEPTH:
    // Non-GM users NEVER open a window for unexplored hexes!
    if (!isGM && !isPlayerAccessibleStatus(publicState.status)) {
      globalThis.ui?.notifications?.info?.(`Hex ${coord} ainda é inexplorado.`);
      return { opened: false, reason: "unexplored", coord };
    }

    const AppCls = isGM ? getGmHexSheetAppClass() : getPlayerNotebookAppClass();
    if (!AppCls) {
      return { opened: false, reason: "unavailable", coord };
    }

    if (this._activeSheet && this._activeSheet instanceof AppCls) {
      this._activeSheet.setTarget(scene, coord);
      await this._activeSheet.render({ force: true });
      this._activeSheet.bringToFront?.();
      return { opened: true, role: isGM ? "gm" : "player", coord, app: this._activeSheet };
    }

    await this.close();
    const app = new AppCls({ scene, coord, activeTab: context.activeTab || "gm" });
    this._activeSheet = app;
    await app.render({ force: true });
    return { opened: true, role: isGM ? "gm" : "player", coord, app };
  }

  static async close() {
    if (this._activeSheet && typeof this._activeSheet.close === "function") {
      try {
        await this._activeSheet.close();
      } catch (_e) {
        // ignore
      }
    }
    this._activeSheet = null;
  }

  static resetForTests() {
    this._activeSheet = null;
    _CoriaHexGmSheetAppClass = null;
    _CoriaHexPlayerNotebookAppClass = null;
  }
}
