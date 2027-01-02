/**
 * Coria Hexcrawl Expedition — Collaborative Real-Time Expedition & Camp Panel (ApplicationV2)
 *
 * Clean, clutter-free 3-zone cartographic UI integrated with the Interactive Hexagonal Map:
 *  - Zone 1 (Header): Day, Period (Manhã / Tarde / Noite / Madrugada), 9 PJ bar with Morning->Afternoon
 *    4–5 PJ turnover marker (+4 PJ Night Travel), active Action selector/badge, and live Ready Check
 *    bar (+ GM-only "Puxar Fila / Resolver" button).
 *  - Zone 2 (Roles & Controls): Exclusive Role Grid with live assignment, Aitusa +2 support strip,
 *    canonical badges (Transe 4h, 2 Turnos Kyrion, Passiflora restrictions, Só Mestre lock), and
 *    STRICTLY GM-ONLY Control Drawer (never rendered in non-GM DOM!).
 *  - Zone 3 (Results & Transactional Undo History): Last round result (strictly filtered for non-GM,
 *    displaying only "Rolagem enviada ao Mestre" for GM-only roles) + LIFO History list with GM-only
 *    atomic "Desfazer" button.
 */

import {
  AITUSA_SUPPORT_BONUS,
  computeRouteMetricsForGm,
  DAILY_PJ_POOL,
  DEFAULT_ROLE_VISIBILITY,
  EXPEDITION_ACTION_IDS,
  EXPEDITION_ACTIONS,
  EXPEDITION_ACTIONS_BY_ID,
  EXPEDITION_PERIOD_META,
  EXPEDITION_PERIODS,
  getAffinityTier,
  getRolesForAction,
  getWeatherPreset,
  MORNING_TURNOVER_MAX_PJ,
  MORNING_TURNOVER_MIN_PJ,
  PASSIFLORA_BLOCKED_ROLE_IDS,
  ROLE_VISIBILITY,
  sanitizePublicExpeditionSnapshot,
  SECRET_ROLL_NOTICE_PT,
  WEATHER_PRESETS
} from "./expedition-constants.js";
import {
  canUserControlAitusa,
  collectExpeditionParticipants,
  doesUserOwnActor,
  getParticipantRoleBonus,
  validateRoleAssignment
} from "./expedition-participants.js";
import {
  getExpeditionGmState,
  getExpeditionPublicState
} from "./expedition-state.js";
import { CoriaExpeditionSocket } from "./expedition-socket.js";
import {
  escapeHtml,
  getBiomePreset,
  getLeyLevelInfo,
  HEX_STATUS_LABELS_PT
} from "./hexcrawl-constants.js";
import { isHexcrawlEnabled, normalizeHexCoord } from "./hexcrawl-grid.js";
import { getAllGmHexData, getPublicHexStates } from "./hexcrawl-storage.js";
import { listPopulatedSceneHexes } from "./hexcrawl-batch.js";

function formatSigned(num) {
  const n = Number(num || 0);
  return n >= 0 ? `+${n}` : String(n);
}

function formatPjNum(num) {
  const n = Number(num || 0);
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(1))).replace(".", ",");
}

function formatShortTimePt(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

/* -------------------------------------------- */
/*  Pure HTML Renderers (Unit-Testable)         */
/* -------------------------------------------- */

/**
 * Pure renderer for the entire Expedition & Camp Panel.
 * STRICT ANTI-SPOILER GUARANTEE: When `isGM === false`, `gmState` / `gmHexMap` are completely
 * ignored and ZERO GM-only controls, secret coordinates, Ley levels, affinity values, weather,
 * camp modifiers, secret roll details, or Undo buttons are ever emitted in the HTML string.
 */
export function renderExpeditionPanelHtml({
  isGM = false,
  sceneName = "",
  publicState = null,
  gmState = null,
  roster = null,
  user = null,
  gmHexMap = {},
  publicHexStates = {},
  populatedHexes = [],
  gmControlsOpen = true,
  resolving = false,
  undoing = false
} = {}) {
  const pub = isGM && gmState
    ? sanitizePublicExpeditionSnapshot(gmState, gmState.sceneId)
    : sanitizePublicExpeditionSnapshot(publicState || {}, publicState?.sceneId || "");

  const safeGm = isGM && gmState ? gmState : null;
  const safeRoster = roster || {
    participants: [],
    byId: {},
    aitusa: null,
    altarionActor: null,
    npcOptions: [],
    heavyArmorMembers: [],
    detectedHeavyArmorCount: 0
  };

  const periodMeta = EXPEDITION_PERIOD_META[pub.period] || EXPEDITION_PERIOD_META[EXPEDITION_PERIODS.MORNING];
  const actionMeta = EXPEDITION_ACTIONS_BY_ID[pub.action] || EXPEDITION_ACTIONS_BY_ID[EXPEDITION_ACTION_IDS.TRAVEL];
  const pjMax = (Number(pub.pjBaseMax) || DAILY_PJ_POOL) + (Number(pub.nightTravelBonus) || 0);
  const pjSpent = Math.min(pjMax, Math.max(0, Number(pub.pjSpent) || 0));
  const pjRemaining = Math.max(0, Math.round((pjMax - pjSpent) * 2) / 2);
  const pjPercent = pjMax > 0 ? Math.min(100, Math.round((pjSpent / pjMax) * 100)) : 0;
  const turnoverLeftPct = pjMax > 0 ? Math.min(95, Math.round((MORNING_TURNOVER_MIN_PJ / pjMax) * 100)) : 44;
  const turnoverWidthPct = pjMax > 0 ? Math.max(6, Math.round(((MORNING_TURNOVER_MAX_PJ - MORNING_TURNOVER_MIN_PJ) / pjMax) * 100)) : 11;

  const activeRoles = getRolesForAction(pub.action, {
    leyCalmingUnlocked: Boolean(pub.leyCalmingUnlocked)
  });

  // Participants controlled by the current user (for quick "Assumir" and "Pronto!" buttons)
  const ownedParticipants = safeRoster.participants.filter(p =>
    isGM ? false : Boolean(user && doesUserOwnActor(user, p.actorRef))
  );
  const primaryOwned = ownedParticipants[0] || null;
  const canControlAitusa = Boolean(
    isGM ||
      (user &&
        canUserControlAitusa(user, {
          aitusaActor: safeRoster.aitusa?.actorRef,
          altarionActor: safeRoster.altarionActor
        }))
  );

  // Ready Check stats
  const totalParticipants = safeRoster.participants.length;
  const readyCount = safeRoster.participants.filter(p => Boolean(pub.readyByParticipantId?.[p.id])).length;

  const readyChipsHtml = safeRoster.participants
    .map(p => {
      const isReady = Boolean(pub.readyByParticipantId?.[p.id]);
      const canToggleThis = isGM || Boolean(user && doesUserOwnActor(user, p.actorRef));
      const tag = canToggleThis ? "button" : "span";
      const attrs = canToggleThis
        ? `type="button" data-action="toggleReady" data-actor-id="${escapeHtml(p.id)}" title="${isReady ? "Clique para desmarcar Pronto" : "Clique para marcar Pronto!"}"`
        : "";
      return `
        <${tag} class="coria-exp-ready-chip ${isReady ? "is-ready" : ""} ${canToggleThis ? "is-clickable" : ""}" ${attrs}>
          <i class="fa-solid ${isReady ? "fa-circle-check" : "fa-circle"}"></i>
          <span>${escapeHtml(p.shortName)}</span>
        </${tag}>
      `;
    })
    .join("");

  // Action bar: GM can switch action; Players see a clean read-only pill
  const actionHeaderHtml = isGM
    ? `<div class="coria-exp-action-pills" role="radiogroup" aria-label="Ação do Período">
        ${EXPEDITION_ACTIONS.map(act => {
          const active = act.id === pub.action;
          return `
            <button
              type="button"
              class="coria-exp-action-pill ${active ? "is-active" : ""} ${act.phase === "night" ? "is-night" : ""}"
              data-action="selectAction"
              data-action-id="${escapeHtml(act.id)}"
              title="${escapeHtml(act.pjHint)} — ${escapeHtml(act.summary)}"
            >
              <i class="${act.icon}"></i>
              <span>${escapeHtml(act.shortLabel)}</span>
            </button>
          `;
        }).join("")}
      </div>`
    : `<div class="coria-exp-action-readonly">
        <span class="coria-exp-action-badge ${actionMeta.phase === "night" ? "is-night" : ""}">
          <i class="${actionMeta.icon}"></i> ${escapeHtml(actionMeta.label)}
        </span>
        <span class="coria-exp-action-summary">${escapeHtml(actionMeta.summary)}</span>
      </div>`;

  // Coordinate pill (GM always sees their selected real hex; players ONLY see if GM explicitly revealed it)
  const coordBadgeHtml = isGM
    ? safeGm?.gmConfig?.currentHexCoord
      ? `<span class="coria-exp-hex-pill ${safeGm.gmConfig.revealCurrentHexToPlayers ? "is-public" : "is-secret"}" title="${safeGm.gmConfig.revealCurrentHexToPlayers ? "Coordenada visível aos jogadores" : "Hex Real (oculto dos jogadores)"}">
          <i class="fa-solid ${safeGm.gmConfig.revealCurrentHexToPlayers ? "fa-location-dot" : "fa-eye-slash"}"></i>
          Hex ${escapeHtml(safeGm.gmConfig.currentHexCoord)}
        </span>`
      : ""
    : pub.revealedHexCoord
      ? `<span class="coria-exp-hex-pill is-public" title="Localização atual confirmada pelo Mestre">
          <i class="fa-solid fa-location-dot"></i> Hex ${escapeHtml(pub.revealedHexCoord)}
        </span>`
      : "";

  // Player own "Pronto!" CTA button
  const playerReadyCtaHtml =
    !isGM && primaryOwned
      ? (() => {
          const isReady = Boolean(pub.readyByParticipantId?.[primaryOwned.id]);
          return `
            <button
              type="button"
              class="coria-hex-btn ${isReady ? "coria-exp-btn-ready-on" : "coria-hex-btn-primary"}"
              data-action="toggleReady"
              data-actor-id="${escapeHtml(primaryOwned.id)}"
            >
              <i class="fa-solid ${isReady ? "fa-check-double" : "fa-hand-sparkles"}"></i>
              ${isReady ? "Pronto!" : "Marcar Pronto!"}
            </button>
          `;
        })()
      : "";

  // GM-only "Puxar Fila / Resolver" button (STRICTLY NEVER rendered for non-GM!)
  const gmResolveBtnHtml = isGM
    ? `<button
        type="button"
        class="coria-hex-btn coria-exp-btn-resolve"
        data-action="resolvePeriod"
        ${resolving ? "disabled" : ""}
        title="Executa a resolução do período atual (não exige 100% de Pronto!)."
      >
        <i class="fa-solid fa-play"></i>
        ${resolving ? "Resolvendo..." : "Puxar Fila / Resolver"}
      </button>`
    : "";

  /* --- ZONE 2A: Exclusive Role Cards --- */
  const rolesGridHtml =
    activeRoles.length === 0
      ? `<div class="coria-exp-empty-roles">
          <i class="${actionMeta.icon}"></i>
          <span><strong>${escapeHtml(actionMeta.label)}</strong> — sem funções obrigatórias neste período. Confirme no Ready Check e aguarde o Mestre resolver.</span>
        </div>`
      : `<div class="coria-exp-roles-grid">
          ${activeRoles
            .map(role => {
              const occupantId = String(pub.roles?.[role.id] || "");
              const occupant = occupantId ? safeRoster.byId[occupantId] || null : null;
              const isSecret = pub.roleVisibility?.[role.id] === ROLE_VISIBILITY.GM;
              const hasAitusa = pub.aitusaSupport === role.id;

              const bonusDisplay = occupant
                ? (() => {
                    const base = getParticipantRoleBonus(occupant, role.id);
                    const exh = Number(occupant.exhaustion || 0);
                    const total = base - exh + (hasAitusa ? AITUSA_SUPPORT_BONUS : 0);
                    return formatSigned(total);
                  })()
                : "";

              const exhBadgeHtml =
                occupant && occupant.exhaustion > 0
                  ? `<span class="coria-exp-mini-badge is-exhaustion" title="Penalidade de Exaustão (${occupant.exhaustion}) aplicada a testes de perícia e resistência">Exaustão −${occupant.exhaustion}</span>`
                  : "";

              // Badges specific to the occupant in this role
              const occupantBadges = occupant
                ? occupant.badges
                    .filter(b => {
                      if (b.id === "trance" && !role.patrolGroup) return false;
                      if (b.id === "deathless" && !role.patrolGroup) return false;
                      return true;
                    })
                    .map(
                      b =>
                        `<span class="coria-exp-mini-badge is-${escapeHtml(b.id)}" title="${escapeHtml(b.title)}">${escapeHtml(b.label)}</span>`
                    )
                    .join("")
                : "";

              // Visibility lock (GM gets toggle button; Players get discreet read-only lock)
              const visControlHtml = isGM
                ? `<button
                    type="button"
                    class="coria-exp-vis-toggle ${isSecret ? "is-secret" : "is-public"}"
                    data-action="toggleRoleVisibility"
                    data-role-id="${escapeHtml(role.id)}"
                    title="${isSecret ? "Só Mestre (clique para tornar Pública)" : "Pública (clique para marcar Só Mestre)"}"
                  >
                    <i class="fa-solid ${isSecret ? "fa-lock" : "fa-lock-open"}"></i>
                    <span>${isSecret ? "Só Mestre" : "Pública"}</span>
                  </button>`
                : isSecret
                  ? `<span class="coria-exp-vis-badge is-secret" title="Rolagem sigilosa: apenas o Mestre vê o resultado.">
                      <i class="fa-solid fa-lock"></i> Só Mestre
                    </span>`
                  : "";

              // Assignment control: GM gets dropdown of all participants; Players get clean Assumir / Liberar button
              let assignControlHtml = "";
              if (isGM) {
                const optionsHtml = safeRoster.participants
                  .map(p => {
                    const selected = p.id === occupantId;
                    const check = selected
                      ? { ok: true }
                      : validateRoleAssignment({
                          roleId: role.id,
                          actorId: p.id,
                          roles: pub.roles,
                          action: pub.action,
                          leyCalmingUnlocked: pub.leyCalmingUnlocked,
                          roster: safeRoster,
                          isGM: true,
                          allowReplaceOccupied: true
                        });
                    const bonus = formatSigned(getParticipantRoleBonus(p, role.id));
                    const suffix = !check.ok
                      ? p.isPassiflora && PASSIFLORA_BLOCKED_ROLE_IDS.has(role.id)
                        ? " (Bloqueada)"
                        : " (Ocupado)"
                      : "";
                    return `<option value="${escapeHtml(p.id)}" ${selected ? "selected" : ""} ${!check.ok ? "disabled" : ""}>${escapeHtml(p.shortName)} (${bonus})${escapeHtml(suffix)}</option>`;
                  })
                  .join("");

                assignControlHtml = `
                  <select class="coria-hex-select coria-exp-role-select" data-action="gmAssignRole" data-role-id="${escapeHtml(role.id)}" aria-label="Alocar participante em ${escapeHtml(role.label)}">
                    <option value="">— Vaga aberta —</option>
                    ${optionsHtml}
                  </select>
                `;
              } else {
                const userOwnsOccupant = occupant && user && doesUserOwnActor(user, occupant.actorRef);
                if (userOwnsOccupant) {
                  assignControlHtml = `
                    <button type="button" class="coria-hex-btn coria-exp-btn-release" data-action="releaseRole" data-role-id="${escapeHtml(role.id)}">
                      <i class="fa-solid fa-xmark"></i> Liberar
                    </button>
                  `;
                } else if (primaryOwned) {
                  const check = validateRoleAssignment({
                    roleId: role.id,
                    actorId: primaryOwned.id,
                    roles: pub.roles,
                    action: pub.action,
                    leyCalmingUnlocked: pub.leyCalmingUnlocked,
                    roster: safeRoster,
                    user,
                    isGM: false
                  });
                  assignControlHtml = `
                    <button
                      type="button"
                      class="coria-hex-btn coria-exp-btn-claim"
                      data-action="claimRole"
                      data-role-id="${escapeHtml(role.id)}"
                      data-actor-id="${escapeHtml(primaryOwned.id)}"
                      ${check.ok ? "" : `disabled title="${escapeHtml(check.error || "Indisponível")}"`}
                    >
                      <i class="fa-solid fa-user-plus"></i> Assumir
                    </button>
                  `;
                } else {
                  assignControlHtml = `<span class="coria-exp-no-actor-hint">Sem ficha atribuída</span>`;
                }
              }

              return `
                <article class="coria-exp-role-card ${occupant ? "is-occupied" : "is-open"} ${hasAitusa ? "has-aitusa" : ""}" data-role-card="${escapeHtml(role.id)}">
                  <div class="coria-exp-role-head">
                    <div class="coria-exp-role-title">
                      <i class="${role.icon}"></i>
                      <span>${escapeHtml(role.label)}</span>
                      ${role.optional ? `<span class="coria-exp-opt-tag">Opcional</span>` : ""}
                    </div>
                    ${visControlHtml}
                  </div>
                  <div class="coria-exp-role-meta">
                    <span class="coria-exp-skill-label">${escapeHtml(role.skillLabel)}</span>
                    ${hasAitusa ? `<span class="coria-exp-aitusa-pill" title="Apoio Versátil da Aitusa (+${AITUSA_SUPPORT_BONUS})"><i class="fa-solid fa-dragon"></i> +${AITUSA_SUPPORT_BONUS} Aitusa</span>` : ""}
                  </div>
                  <div class="coria-exp-role-occupant">
                    ${
                      occupant
                        ? `<img class="coria-exp-avatar" src="${escapeHtml(occupant.img)}" alt="" />
                           <div class="coria-exp-occ-info">
                             <strong>${escapeHtml(occupant.shortName)}</strong>
                             <span class="coria-exp-bonus-tag" title="Modificador estimado na função">${escapeHtml(bonusDisplay)}</span>
                             ${exhBadgeHtml}
                             ${occupantBadges}
                           </div>`
                        : `<span class="coria-exp-open-slot">Vaga aberta</span>`
                    }
                  </div>
                  <div class="coria-exp-role-foot">
                    ${assignControlHtml}
                  </div>
                </article>
              `;
            })
            .join("")}
        </div>`;

  /* --- ZONE 2B: Aitusa Versatile Support (+2) Strip --- */
  const compatibleAitusaRoles = activeRoles.filter(r => r.aitusaCompatible);
  const aitusaSelectedRole = compatibleAitusaRoles.find(r => r.id === pub.aitusaSupport) || null;
  const aitusaStripHtml =
    compatibleAitusaRoles.length > 0
      ? `<div class="coria-exp-aitusa-bar">
          <div class="coria-exp-aitusa-label">
            <i class="fa-solid fa-dragon"></i>
            <strong>Apoio Versátil da Aitusa (+${AITUSA_SUPPORT_BONUS}):</strong>
          </div>
          ${
            canControlAitusa
              ? `<select class="coria-hex-select coria-exp-aitusa-select" data-action="setAitusaSupport" aria-label="Função apoiada por Aitusa">
                  <option value="">— Nenhum apoio alocado —</option>
                  ${compatibleAitusaRoles
                    .map(
                      r =>
                        `<option value="${escapeHtml(r.id)}" ${pub.aitusaSupport === r.id ? "selected" : ""}>${escapeHtml(r.label)} (+${AITUSA_SUPPORT_BONUS})</option>`
                    )
                    .join("")}
                </select>`
              : `<span class="coria-exp-aitusa-readonly">${
                  aitusaSelectedRole
                    ? `Apoiando <strong>${escapeHtml(aitusaSelectedRole.label)} (+${AITUSA_SUPPORT_BONUS})</strong>`
                    : "Sem apoio alocado no momento"
                }</span>`
          }
        </div>`
      : "";

  /* --- Supplies compact strip (public read-only, GM editable inside GM panel) --- */
  const suppliesStripHtml = `
    <div class="coria-exp-supplies-strip" aria-label="Suprimentos do Grupo">
      <span class="coria-exp-supply-chip" title="Rações vegetais / comuns"><i class="fa-solid fa-wheat-awn"></i> Vegetais: <strong>${pub.supplies.plantRations}</strong></span>
      <span class="coria-exp-supply-chip" title="Rações de carne fresca (Aitusa consome 2/dia)"><i class="fa-solid fa-drumstick-bite"></i> Carne: <strong>${pub.supplies.meatRations}</strong></span>
      <span class="coria-exp-supply-chip" title="Água potável"><i class="fa-solid fa-droplet"></i> Água: <strong>${pub.supplies.water}</strong></span>
      <span class="coria-exp-supply-chip" title="Ervas Feéricas raras"><i class="fa-solid fa-spa"></i> Ervas Feéricas: <strong>${pub.supplies.feyHerbs}</strong></span>
    </div>
  `;

  /* --- ZONE 2C: STRICTLY GM-ONLY CONTROL PANEL (ZERO OUTPUT WHEN !isGM!) --- */
  let gmControlPanelHtml = "";
  if (isGM && safeGm) {
    const cfg = safeGm.gmConfig;
    const weather = getWeatherPreset(cfg.weather);
    const affinityTier = getAffinityTier(cfg.affinity);
    const route = computeRouteMetricsForGm({
      action: safeGm.action,
      currentHexCoord: cfg.currentHexCoord,
      traversedHexCoords: cfg.traversedHexCoords,
      gmHexMap,
      publicHexStates
    });

    const hexSelectOptions = (populatedHexes || [])
      .map(h => {
        const gmData = gmHexMap?.[h.coord] || null;
        const biome = getBiomePreset(gmData?.biomeId || "personalizado");
        const ley = getLeyLevelInfo(gmData?.leyLevel ?? 0);
        const pubStatusLabel = HEX_STATUS_LABELS_PT[publicHexStates?.[h.coord]?.status || "unexplored"] || "Inexplorado";
        const label = `${h.coord}${gmData?.name ? ` — ${gmData.name}` : ""} · ${biome.shortLabel} (${gmData?.pjCost ?? biome.pjCost} PJ · Bat ${formatSigned(gmData?.scoutMod ?? biome.scoutMod)} · Ley ${ley.level} · ${pubStatusLabel})`;
        return `<option value="${escapeHtml(h.coord)}" ${cfg.currentHexCoord === h.coord ? "selected" : ""}>${escapeHtml(label)}</option>`;
      })
      .join("");

    const traversedChipsHtml = (cfg.traversedHexCoords || [])
      .map(coord => {
        const detail = route.hexDetails.find(d => d.coord === coord);
        const info = detail ? `${coord} (${detail.basePj} PJ · Ley ${detail.leyLevel})` : coord;
        return `
          <span class="coria-exp-hex-chip">
            <span>${escapeHtml(info)}</span>
            <button type="button" class="coria-exp-chip-x" data-action="removeTraversedHex" data-coord="${escapeHtml(coord)}" title="Remover hex da rota">&times;</button>
          </span>
        `;
      })
      .join("");

    const camp = cfg.campConditions;
    const effectiveHeavyCount =
      camp.heavyArmorCountOverride !== null ? camp.heavyArmorCountOverride : safeRoster.detectedHeavyArmorCount;
    const detectedNames = safeRoster.heavyArmorMembers.map(m => m.shortName).join(", ");

    const passifloraOpt = safeRoster.npcOptions.find(n => n.isPassiflora) || null;
    const otherActiveAllies = safeRoster.npcOptions.filter(n => !n.isPassiflora && n.included);
    const otherAvailableNpcs = safeRoster.npcOptions.filter(n => !n.isPassiflora && !n.included);

    const npcAlliesHtml = `
      ${
        passifloraOpt
          ? `<label class="coria-hex-checkbox coria-exp-ally-check">
              <input type="checkbox" data-action="toggleAllyNpc" data-actor-id="${escapeHtml(passifloraOpt.id)}" ${passifloraOpt.included ? "checked" : ""} />
              <span><strong>${escapeHtml(passifloraOpt.name)}</strong> <em>(Regras canônicas de Eldalore)</em></span>
            </label>`
          : ""
      }
      ${
        otherActiveAllies.length > 0
          ? `<div class="coria-exp-hex-chips">
              ${otherActiveAllies
                .map(
                  npc => `<span class="coria-exp-hex-chip">
                    <span>${escapeHtml(npc.name)}</span>
                    <button type="button" class="coria-exp-chip-x" data-action="removeAllyNpc" data-actor-id="${escapeHtml(npc.id)}" title="Remover aliado do grupo">&times;</button>
                  </span>`
                )
                .join("")}
            </div>`
          : ""
      }
      ${
        otherAvailableNpcs.length > 0
          ? `<select class="coria-hex-select coria-exp-sel-xs" data-action="addAllyNpc" aria-label="Adicionar outro NPC aliado">
              <option value="">+ Adicionar outro NPC aliado...</option>
              ${otherAvailableNpcs
                .map(npc => `<option value="${escapeHtml(npc.id)}">${escapeHtml(npc.name)}</option>`)
                .join("")}
            </select>`
          : !passifloraOpt && otherActiveAllies.length === 0
            ? `<span class="coria-hex-optional">Nenhum NPC disponível no mundo.</span>`
            : ""
      }
    `;

    gmControlPanelHtml = `
      <details class="coria-exp-gm-panel" data-role="gmControlPanel" ${gmControlsOpen ? "open" : ""}>
        <summary class="coria-exp-gm-summary">
          <i class="fa-solid fa-user-secret"></i>
          <span>Controle Exclusivo do Mestre</span>
          <span class="coria-hex-secret-tag">SIGILOSO</span>
          <span class="coria-exp-gm-quick-meta">
            ${route.coords.length ? `Rota: ${escapeHtml(route.coords.join(" → "))} (${formatPjNum(route.effectiveActionPj)} PJ · Ley ${route.highestLeyLevel})` : "Sem hex selecionado"}
            · Clima: ${escapeHtml(weather.shortLabel)} · Afinidade: ${formatSigned(cfg.affinity)}
          </span>
        </summary>

        <div class="coria-exp-gm-body">
          <div class="coria-exp-gm-grid">
            <!-- Hex Real & Multi-Hex Route -->
            <div class="coria-exp-gm-card">
              <div class="coria-exp-gm-card-head">
                <strong><i class="fa-solid fa-map-pin"></i> Hex Real &amp; Rota do Período</strong>
                <label class="coria-hex-checkbox" title="Quando desmarcado, a coordenada fica estritamente oculta dos jogadores.">
                  <input type="checkbox" data-action="toggleRevealHex" ${cfg.revealCurrentHexToPlayers ? "checked" : ""} />
                  <span>Revelar coord. aos jogadores</span>
                </label>
              </div>
              <div class="coria-exp-inline-row">
                <select class="coria-hex-select" data-action="setCurrentHex" aria-label="Hex Real Atual">
                  <option value="">— Selecionar hex do Atlas —</option>
                  ${hexSelectOptions}
                </select>
                <button type="button" class="coria-hex-btn" data-action="addCurrentToTraversed" title="Adicionar o Hex Real selecionado à lista de múltiplos hexes atravessados no período">
                  <i class="fa-solid fa-plus"></i> Rota
                </button>
              </div>
              <div class="coria-exp-hex-chips">
                ${traversedChipsHtml || `<span class="coria-hex-optional">Rota usa o Hex Real atual. Adicione múltiplos hexes quando atravessarem mais de um no mesmo período.</span>`}
              </div>
              ${
                route.coords.length > 0
                  ? `<div class="coria-exp-route-metrics">
                      <span>Custo estimado: <strong>${formatPjNum(route.effectiveActionPj)} PJ</strong></span>
                      <span>Pior Batedor: <strong>${route.allCataloged ? "Dispensado (Verde)" : formatSigned(route.worstScoutMod)}</strong></span>
                      <span>Maior Ley: <strong>Nível ${route.highestLeyLevel}</strong></span>
                    </div>`
                  : ""
              }
            </div>

            <!-- Weather, Affinity & Ley Unlock -->
            <div class="coria-exp-gm-card">
              <div class="coria-exp-gm-card-head">
                <strong><i class="fa-solid fa-cloud-bolt"></i> Clima, Afinidade &amp; Linhas Ley</strong>
              </div>
              <div class="coria-exp-gm-row-2">
                <div class="coria-hex-field">
                  <label>Clima</label>
                  <select class="coria-hex-select" data-action="setWeather">
                    ${WEATHER_PRESETS.map(
                      w => `<option value="${escapeHtml(w.id)}" ${cfg.weather === w.id ? "selected" : ""}>${escapeHtml(w.label)}</option>`
                    ).join("")}
                  </select>
                </div>
                <div class="coria-hex-field">
                  <label>Afinidade com Eldalore <span class="coria-exp-aff-badge ${affinityTier.cssClass}">${escapeHtml(affinityTier.label)}</span></label>
                  <div class="coria-exp-stepper">
                    <button type="button" class="coria-hex-icon-btn" data-action="stepAffinity" data-delta="-1" title="Reduzir afinidade em 1">−</button>
                    <input type="number" class="coria-hex-input coria-exp-num-sm" data-action="setAffinity" min="-20" max="20" value="${cfg.affinity}" />
                    <button type="button" class="coria-hex-icon-btn" data-action="stepAffinity" data-delta="1" title="Aumentar afinidade em 1">+</button>
                  </div>
                </div>
              </div>
              <p class="coria-exp-gm-hint">${escapeHtml(affinityTier.summary)}</p>
              <label class="coria-hex-checkbox">
                <input type="checkbox" data-action="toggleLeyUnlock" ${cfg.leyCalmingUnlocked ? "checked" : ""} />
                <span>Desbloquear função <strong>Acalmar a Linha Ley</strong> (após Passiflora)</span>
              </label>
            </div>

            <!-- Camp Conditions -->
            <div class="coria-exp-gm-card">
              <div class="coria-exp-gm-card-head">
                <strong><i class="fa-solid fa-fire"></i> Condições do Acampamento</strong>
              </div>
              <div class="coria-exp-camp-checks">
                <label class="coria-hex-checkbox">
                  <input type="checkbox" data-action="toggleCampFlag" data-flag="fireOrLightVisible" ${camp.fireOrLightVisible ? "checked" : ""} />
                  <span>Fogueira / luz visível (-2 Camuflagem)</span>
                </label>
                <label class="coria-hex-checkbox">
                  <input type="checkbox" data-action="toggleCampFlag" data-flag="aitusaUnsheltered" ${camp.aitusaUnsheltered ? "checked" : ""} />
                  <span>Aitusa desabrigada (-2 Camuflagem)</span>
                </label>
                <label class="coria-hex-checkbox">
                  <input type="checkbox" data-action="toggleCampFlag" data-flag="vigilSpendSlot" ${camp.vigilSpendSlot ? "checked" : ""} />
                  <span>Vigília Arcana: gastar slot 1º círculo (+3)</span>
                </label>
              </div>
              <div class="coria-exp-gm-row-2">
                <div class="coria-hex-field">
                  <label>Armaduras pesadas (-2 cada) <span class="coria-hex-optional">Auto: ${safeRoster.detectedHeavyArmorCount}${detectedNames ? ` (${escapeHtml(detectedNames)})` : ""}</span></label>
                  <div class="coria-exp-stepper">
                    <button type="button" class="coria-hex-icon-btn" data-action="stepHeavyArmor" data-delta="-1">−</button>
                    <span class="coria-exp-stepper-val">${effectiveHeavyCount}</span>
                    <button type="button" class="coria-hex-icon-btn" data-action="stepHeavyArmor" data-delta="1">+</button>
                    ${
                      camp.heavyArmorCountOverride !== null
                        ? `<button type="button" class="coria-hex-link-btn" data-action="resetHeavyArmorAuto">Auto</button>`
                        : ""
                    }
                  </div>
                </div>
                <div class="coria-hex-field">
                  <label>CD Patrulha (13–15 ou ameaça)</label>
                  <input type="number" class="coria-hex-input coria-exp-num-sm" data-action="setPatrolDc" min="5" max="30" value="${camp.patrolDc}" />
                </div>
              </div>
            </div>

            <!-- Allies, Supplies & Manual Time Adjustment -->
            <div class="coria-exp-gm-card">
              <div class="coria-exp-gm-card-head">
                <strong><i class="fa-solid fa-users"></i> Aliados NPC, Suprimentos &amp; Relógio</strong>
                <button type="button" class="coria-hex-link-btn" data-action="resetVisibilityDefaults" title="Restaurar visibilidade padrão (Batedor, Camuflagem, Patrulha e Reorientar = Só Mestre)">Padrão Sigilo</button>
              </div>
              <div class="coria-exp-allies-wrap">${npcAlliesHtml}</div>
              <div class="coria-exp-gm-supplies-edit">
                <label>Veg <input type="number" min="0" max="999" class="coria-hex-input coria-exp-num-xs" data-action="setSupply" data-supply-key="plantRations" value="${safeGm.supplies.plantRations}" /></label>
                <label>Carne <input type="number" min="0" max="999" class="coria-hex-input coria-exp-num-xs" data-action="setSupply" data-supply-key="meatRations" value="${safeGm.supplies.meatRations}" /></label>
                <label>Água <input type="number" min="0" max="999" class="coria-hex-input coria-exp-num-xs" data-action="setSupply" data-supply-key="water" value="${safeGm.supplies.water}" /></label>
                <label>Ervas <input type="number" min="0" max="999" class="coria-hex-input coria-exp-num-xs" data-action="setSupply" data-supply-key="feyHerbs" value="${safeGm.supplies.feyHerbs}" /></label>
              </div>
              <div class="coria-exp-clock-edit">
                <label>Dia <input type="number" min="1" max="9999" class="coria-hex-input coria-exp-num-xs" data-action="setClockField" data-clock-field="day" value="${safeGm.day}" /></label>
                <label>Período
                  <select class="coria-hex-select coria-exp-sel-xs" data-action="setClockField" data-clock-field="period">
                    ${Object.values(EXPEDITION_PERIOD_META)
                      .map(p => `<option value="${escapeHtml(p.id)}" ${safeGm.period === p.id ? "selected" : ""}>${escapeHtml(p.label)}</option>`)
                      .join("")}
                  </select>
                </label>
                <label>PJ gastos <input type="number" min="0" max="${pjMax}" step="0.5" class="coria-hex-input coria-exp-num-xs" data-action="setClockField" data-clock-field="pjSpent" value="${safeGm.pjSpent}" /></label>
              </div>
            </div>
          </div>
        </div>
      </details>
    `;
  }

  /* --- ZONE 3: Last Result & Transactional LIFO History --- */
  const displayResult = isGM && safeGm ? safeGm.lastResult : pub.lastResult;
  const lastResultHtml = displayResult
    ? (() => {
        const resPeriod = EXPEDITION_PERIOD_META[displayResult.period]?.label || displayResult.period;
        const summaryText = isGM
          ? displayResult.gmSummary || displayResult.publicSummary || ""
          : displayResult.publicSummary || "";

        const outcomeBadgeHtml = outcome => {
          if (outcome === "success") {
            return `<span class="coria-exp-outcome-pill is-success">Sucesso</span>`;
          }
          if (outcome === "failure") {
            return `<span class="coria-exp-outcome-pill is-failure">Falha</span>`;
          }
          if (outcome === "exempt") {
            return `<span class="coria-exp-outcome-pill is-exempt">Dispensado</span>`;
          }
          return "";
        };

        const roleRowsHtml = (displayResult.roleResults || [])
          .map(r => {
            if (!isGM && r.visibility === ROLE_VISIBILITY.GM) {
              return `
                <li class="coria-exp-result-row is-secret">
                  <strong>${escapeHtml(r.label)}</strong>
                  <span class="coria-exp-res-actor">${escapeHtml(r.actorName || "")}</span>
                  <span class="coria-exp-secret-notice"><i class="fa-solid fa-lock"></i> ${escapeHtml(r.secretNotice || SECRET_ROLL_NOTICE_PT)}</span>
                </li>
              `;
            }
            const text = isGM
              ? r.gmSummary || r.publicSummary || r.summary || ""
              : r.summary || r.publicSummary || "";
            const gmSecretTag =
              isGM && r.visibility === ROLE_VISIBILITY.GM
                ? `<span class="coria-exp-res-secret-tag" title="Oculto para jogadores"><i class="fa-solid fa-lock"></i></span>`
                : "";
            return `
              <li class="coria-exp-result-row ${r.visibility === ROLE_VISIBILITY.GM ? "is-secret" : ""}">
                ${outcomeBadgeHtml(r.outcome)}
                <strong>${escapeHtml(r.label)}</strong>
                ${gmSecretTag}
                <span class="coria-exp-res-text">${escapeHtml(text)}</span>
              </li>
            `;
          })
          .join("");

        // GM-ONLY expanded callouts (STRICTLY NEVER emitted when !isGM!)
        let gmExtrasHtml = "";
        if (isGM && displayResult.gmExtras && typeof displayResult.gmExtras === "object") {
          const gex = displayResult.gmExtras;
          const blocks = [];

          if (gex.deviation) {
            blocks.push(`
              <div class="coria-exp-callout is-danger">
                <i class="fa-solid fa-compass-drafting"></i>
                <span><strong>Desvio Secreto (1d6 = ${gex.deviation.roll} — ${escapeHtml(gex.deviation.label)}):</strong> ${escapeHtml(gex.deviation.description)}</span>
              </div>
            `);
          }

          if (gex.campOutcome) {
            const tone =
              gex.campOutcome.id === "safe_night"
                ? "is-success"
                : gex.campOutcome.id === "detected_encounter"
                  ? "is-warn"
                  : "is-danger";
            blocks.push(`
              <div class="coria-exp-callout ${tone}">
                <i class="fa-solid fa-campground"></i>
                <span><strong>${escapeHtml(gex.campOutcome.label)}:</strong> ${escapeHtml(gex.campOutcome.summary)}</span>
              </div>
            `);
          }

          if (gex.wildMagicSummary && gex.highestLeyLevel > 0) {
            blocks.push(`
              <div class="coria-exp-callout is-arcane">
                <i class="fa-solid fa-wand-magic-sparkles"></i>
                <span><strong>Magia Selvagem (Ley ${gex.highestLeyLevel}):</strong> ${escapeHtml(gex.wildMagicSummary.before.wildMagicRange)} → <strong>${escapeHtml(gex.wildMagicSummary.after.wildMagicRange)}</strong>${gex.wildMagicSummary.calmed ? " (Acalmada −2 níveis)" : ""}</span>
              </div>
            `);
          }

          for (const alert of gex.gmAlerts || []) {
            blocks.push(`
              <div class="coria-exp-callout is-warn">
                <i class="fa-solid fa-triangle-exclamation"></i>
                <span>${escapeHtml(alert)}</span>
              </div>
            `);
          }

          if (blocks.length > 0) {
            gmExtrasHtml = `<div class="coria-exp-callouts" data-role="gmExpandedReport">${blocks.join("")}</div>`;
          }
        }

        // Public extras (safe for all clients: supplies, public alerts, daily Arcane Plague table)
        const pex = displayResult.publicExtras || null;
        let publicExtrasHtml = "";
        if (pex) {
          const parts = [];
          if (pex.supplyLine) {
            parts.push(`<p class="coria-exp-sub-line"><i class="fa-solid fa-basket-shopping"></i> ${escapeHtml(pex.supplyLine)}</p>`);
          }
          if (!isGM && Array.isArray(pex.alerts) && pex.alerts.length > 0) {
            for (const a of pex.alerts) {
              parts.push(`
                <div class="coria-exp-callout is-warn">
                  <i class="fa-solid fa-circle-info"></i>
                  <span>${escapeHtml(a)}</span>
                </div>
              `);
            }
          }
          if (Array.isArray(pex.plagueRows) && pex.plagueRows.length > 0) {
            const rowsHtml = pex.plagueRows
              .map(row => {
                const badge = row.exempt
                  ? `<span class="coria-exp-outcome-pill is-exempt">Imune</span>`
                  : row.success
                    ? `<span class="coria-exp-outcome-pill is-success">Resistiu</span>`
                    : `<span class="coria-exp-outcome-pill is-failure">+1 EC</span>`;
                return `
                  <li class="coria-exp-plague-row">
                    ${badge}
                    <strong>${escapeHtml(row.actorName)}</strong>
                    <span>${escapeHtml(row.note)}</span>
                  </li>
                `;
              })
              .join("");
            parts.push(`
              <div class="coria-exp-plague-box">
                <strong class="coria-exp-plague-title"><i class="fa-solid fa-biohazard"></i> Teste Diário da Praga Arcana</strong>
                <ul class="coria-exp-plague-list">${rowsHtml}</ul>
              </div>
            `);
          }
          if (parts.length > 0) {
            publicExtrasHtml = `<div class="coria-exp-public-extras">${parts.join("")}</div>`;
          }
        }

        return `
          <div class="coria-exp-result-box" data-role="lastResultBox">
            <div class="coria-exp-result-head">
              <strong><i class="fa-solid fa-scroll"></i> Última Resolução — Dia ${displayResult.day} · ${escapeHtml(resPeriod)} · ${escapeHtml(displayResult.actionLabel || "")}</strong>
              <span class="coria-hex-optional">${isGM ? "Relatório do Mestre" : "Relatório Público"} · ${escapeHtml(formatShortTimePt(displayResult.timestamp))}</span>
            </div>
            <p class="coria-exp-result-summary">${escapeHtml(summaryText)}</p>
            ${roleRowsHtml ? `<ul class="coria-exp-result-list">${roleRowsHtml}</ul>` : ""}
            ${gmExtrasHtml}
            ${publicExtrasHtml}
          </div>
        `;
      })()
    : "";

  const historyList = isGM && safeGm ? safeGm.history || [] : pub.history || [];
  const reversedHistory = historyList.slice().reverse();
  const historyRowsHtml =
    reversedHistory.length === 0
      ? `<p class="coria-exp-history-empty">Nenhuma resolução registrada ainda nesta expedição.</p>`
      : `<ul class="coria-exp-history-list">
          ${reversedHistory
            .map((entry, idx) => {
              const isLatest = idx === 0;
              const pLabel = EXPEDITION_PERIOD_META[entry.period]?.label || entry.period;
              const summary = isGM
                ? entry.gmSummary || entry.publicSummary || ""
                : entry.publicSummary || "";
              const undoBtnHtml =
                isGM && isLatest
                  ? `<button
                      type="button"
                      class="coria-hex-btn coria-exp-btn-undo"
                      data-action="undoLast"
                      ${undoing ? "disabled" : ""}
                      title="Reverte atomicamente esta resolução (Dia, Período, PJ, mapa hexagonal, suprimentos e fichas)."
                    >
                      <i class="fa-solid fa-rotate-left"></i> ${undoing ? "Desfazendo..." : "Desfazer"}
                    </button>`
                  : "";
              return `
                <li class="coria-exp-history-item ${isLatest ? "is-latest" : ""}" data-history-id="${escapeHtml(entry.id)}">
                  <div class="coria-exp-history-main">
                    <span class="coria-exp-history-stamp">Dia ${entry.day} · ${escapeHtml(pLabel)} · ${escapeHtml(entry.actionLabel || "")}</span>
                    <span class="coria-exp-history-text">${escapeHtml(summary)}</span>
                  </div>
                  <div class="coria-exp-history-side">
                    <span class="coria-hex-optional">${escapeHtml(formatShortTimePt(entry.timestamp))}</span>
                    ${undoBtnHtml}
                  </div>
                </li>
              `;
            })
            .join("")}
        </ul>`;

  return `
    <div class="coria-exp-root" data-is-gm="${isGM ? "true" : "false"}">
      <!-- ZONE 1: Header (Day, Period, 9 PJ Bar, Action & Live Ready Check) -->
      <header class="coria-exp-header">
        <div class="coria-exp-header-top">
          <div class="coria-exp-time-badges">
            <span class="coria-exp-day-badge">Dia ${pub.day}</span>
            <span class="coria-exp-period-badge is-${escapeHtml(pub.period)}">
              <i class="${periodMeta.icon}"></i> ${escapeHtml(periodMeta.label)}
            </span>
            ${coordBadgeHtml}
            ${sceneName ? `<span class="coria-exp-scene-name">${escapeHtml(sceneName)}</span>` : ""}
          </div>

          <div class="coria-exp-pj-box" title="Pote de ${DAILY_PJ_POOL} PJ/dia. Virada Manhã → Tarde ocorre entre ${MORNING_TURNOVER_MIN_PJ} e ${MORNING_TURNOVER_MAX_PJ} PJ gastos.">
            <div class="coria-exp-pj-labels">
              <span><strong>${formatPjNum(pjSpent)} / ${formatPjNum(pjMax)} PJ</strong> gastos</span>
              <span class="coria-exp-pj-rem">${formatPjNum(pjRemaining)} PJ restantes${pub.nightTravelBonus > 0 ? ` (+${pub.nightTravelBonus} Noturna)` : ""}</span>
            </div>
            <div class="coria-exp-pj-track">
              <div class="coria-exp-pj-turnover" style="left:${turnoverLeftPct}%;width:${turnoverWidthPct}%" title="Virada Manhã → Tarde (4–5 PJ)"></div>
              <div class="coria-exp-pj-fill" style="width:${pjPercent}%"></div>
            </div>
          </div>
        </div>

        <div class="coria-exp-action-row">
          ${actionHeaderHtml}
        </div>

        <div class="coria-exp-ready-row">
          <div class="coria-exp-ready-list">
            <span class="coria-exp-ready-label"><i class="fa-solid fa-clipboard-check"></i> Prontos (${readyCount}/${totalParticipants}):</span>
            ${readyChipsHtml || `<span class="coria-hex-optional">Nenhum participante encontrado</span>`}
          </div>
          <div class="coria-exp-ready-actions">
            ${playerReadyCtaHtml}
            ${gmResolveBtnHtml}
          </div>
        </div>
      </header>

      <!-- ZONE 2 & 3: Scrollable Main Body -->
      <div class="coria-exp-scroll-body">
        <section class="coria-exp-section">
          ${rolesGridHtml}
          ${aitusaStripHtml}
          ${suppliesStripHtml}
        </section>

        ${gmControlPanelHtml}

        <section class="coria-exp-section coria-exp-results-section">
          ${lastResultHtml}
          <div class="coria-exp-history-box">
            <div class="coria-exp-history-head">
              <strong><i class="fa-solid fa-clock-rotate-left"></i> Histórico da Expedição (${historyList.length})</strong>
            </div>
            ${historyRowsHtml}
          </div>
        </section>
      </div>
    </div>
  `;
}

/* -------------------------------------------- */
/*  Foundry v13 ApplicationV2 Panel Class       */
/* -------------------------------------------- */

let _CoriaExpeditionPanelAppClass = null;

function getExpeditionPanelAppClass() {
  if (_CoriaExpeditionPanelAppClass) return _CoriaExpeditionPanelAppClass;
  const BaseAppV2 = globalThis.foundry?.applications?.api?.ApplicationV2;
  if (!BaseAppV2) return null;

  _CoriaExpeditionPanelAppClass = class CoriaExpeditionPanelApp extends BaseAppV2 {
    static DEFAULT_OPTIONS = {
      id: "coria-hexcrawl-expedition-panel",
      classes: ["coria-hexcrawl-app", "coria-hexcrawl-expedition-app"],
      tag: "div",
      window: {
        title: "Expedição & Acampamento — Eldalore",
        icon: "fa-solid fa-campground",
        resizable: true
      },
      position: {
        width: 820,
        height: 760
      }
    };

    constructor(options = {}) {
      super(options);
      this._scene = options.scene || globalThis.canvas?.scene || null;
      this._gmControlsOpen = true;
      this._resolving = false;
      this._undoing = false;
      this._hookIds = [];
    }

    get title() {
      const name = this._scene?.name || "Hexcrawl";
      return `Expedição & Acampamento — ${name}`;
    }

    setScene(scene) {
      if (scene) this._scene = scene;
    }

    async _prepareContext() {
      const g = globalThis.game;
      const isGM = Boolean(g?.user?.isGM);
      const scene = this._scene || globalThis.canvas?.scene || null;
      this._scene = scene;

      const gmState = isGM && scene ? getExpeditionGmState(scene, { g }) : null;
      const publicState = scene ? getExpeditionPublicState(scene, { g }) : null;
      const allyIds = isGM && gmState ? gmState.allyActorIds : publicState?.allyActorIds || [];
      const roster = collectExpeditionParticipants({ allyActorIds: allyIds, g });
      const gmHexMap = isGM && scene ? getAllGmHexData(scene, { g }) : {};
      const publicHexStates = scene ? getPublicHexStates(scene) : {};
      const populatedHexes = isGM && scene ? listPopulatedSceneHexes(scene, { isGM: true }) : [];

      return {
        isGM,
        sceneName: scene?.name || "",
        publicState,
        gmState,
        roster,
        user: g?.user || null,
        gmHexMap,
        publicHexStates,
        populatedHexes,
        gmControlsOpen: this._gmControlsOpen,
        resolving: this._resolving,
        undoing: this._undoing
      };
    }

    async _renderHTML(context) {
      return renderExpeditionPanelHtml(context);
    }

    _replaceHTML(result, content) {
      const scrollEl = content.querySelector(".coria-exp-scroll-body");
      const prevScrollTop = scrollEl ? scrollEl.scrollTop : 0;
      if (typeof result === "string") content.innerHTML = result;
      else if (result) content.replaceChildren(result);
      const nextScrollEl = content.querySelector(".coria-exp-scroll-body");
      if (nextScrollEl && prevScrollTop > 0) nextScrollEl.scrollTop = prevScrollTop;
    }

    _bindLiveHooks() {
      if (this._hookIds.length > 0 || typeof globalThis.Hooks?.on !== "function") return;
      const rerenderIfMatching = payload => {
        if (!this.rendered) return;
        if (payload?.sceneId && this._scene?.id && payload.sceneId !== this._scene.id) return;
        this.render({ force: false });
      };
      this._hookIds.push(["coria.expeditionUpdated", globalThis.Hooks.on("coria.expeditionUpdated", rerenderIfMatching)]);
      this._hookIds.push(["coria.hexcrawlUpdated", globalThis.Hooks.on("coria.hexcrawlUpdated", rerenderIfMatching)]);
    }

    _onRender(_context, _options) {
      this._bindLiveHooks();
      const root = this.element;
      const scene = this._scene;
      if (!root || !scene) return;
      const isGM = Boolean(globalThis.game?.user?.isGM);

      const gmDetails = root.querySelector('[data-role="gmControlPanel"]');
      gmDetails?.addEventListener("toggle", () => {
        this._gmControlsOpen = Boolean(gmDetails.open);
      });

      const reportError = res => {
        if (res && !res.ok && res.error && res.code !== "NO_ACTIVE_GM") {
          globalThis.ui?.notifications?.warn?.(res.error);
        }
      };

      // Shared collaborative actions
      for (const btn of root.querySelectorAll('[data-action="claimRole"]')) {
        btn.addEventListener("click", async () => {
          const res = await CoriaExpeditionSocket.claimRole(scene, btn.dataset.roleId, btn.dataset.actorId);
          reportError(res);
          this.render({ force: false });
        });
      }

      for (const btn of root.querySelectorAll('[data-action="releaseRole"]')) {
        btn.addEventListener("click", async () => {
          const res = await CoriaExpeditionSocket.releaseRole(scene, btn.dataset.roleId);
          reportError(res);
          this.render({ force: false });
        });
      }

      for (const btn of root.querySelectorAll('[data-action="toggleReady"]')) {
        btn.addEventListener("click", async () => {
          const res = await CoriaExpeditionSocket.toggleReady(scene, btn.dataset.actorId);
          reportError(res);
          this.render({ force: false });
        });
      }

      const aitusaSelect = root.querySelector('[data-action="setAitusaSupport"]');
      aitusaSelect?.addEventListener("change", async () => {
        const res = await CoriaExpeditionSocket.setAitusaSupport(scene, aitusaSelect.value || null);
        reportError(res);
        this.render({ force: false });
      });

      if (!isGM) return;

      // GM-ONLY Controls
      for (const btn of root.querySelectorAll('[data-action="selectAction"]')) {
        btn.addEventListener("click", async () => {
          const nextAction = btn.dataset.actionId;
          const res = await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
            if (draft.action === nextAction) return { ok: true };
            draft.action = nextAction;
            // Clear assignments that don't apply to the new action
            const allowedIds = new Set(
              getRolesForAction(nextAction, { leyCalmingUnlocked: draft.gmConfig.leyCalmingUnlocked }).map(r => r.id)
            );
            for (const rid of Object.keys(draft.roles || {})) {
              if (!allowedIds.has(rid)) delete draft.roles[rid];
            }
            if (draft.aitusaSupport && !allowedIds.has(draft.aitusaSupport)) {
              draft.aitusaSupport = null;
            }
            return { ok: true };
          });
          reportError(res);
        });
      }

      for (const sel of root.querySelectorAll('[data-action="gmAssignRole"]')) {
        sel.addEventListener("change", async () => {
          const roleId = sel.dataset.roleId;
          const actorId = sel.value;
          const res = actorId
            ? await CoriaExpeditionSocket.claimRole(scene, roleId, actorId, { allowReplaceOccupied: true })
            : await CoriaExpeditionSocket.releaseRole(scene, roleId);
          reportError(res);
          this.render({ force: false });
        });
      }

      for (const btn of root.querySelectorAll('[data-action="toggleRoleVisibility"]')) {
        btn.addEventListener("click", async () => {
          const roleId = btn.dataset.roleId;
          await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
            const cur = draft.gmConfig.roleVisibility?.[roleId] || ROLE_VISIBILITY.PUBLIC;
            draft.gmConfig.roleVisibility[roleId] =
              cur === ROLE_VISIBILITY.GM ? ROLE_VISIBILITY.PUBLIC : ROLE_VISIBILITY.GM;
          });
        });
      }

      root.querySelector('[data-action="resetVisibilityDefaults"]')?.addEventListener("click", async () => {
        await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
          draft.gmConfig.roleVisibility = { ...DEFAULT_ROLE_VISIBILITY };
        });
      });

      const currentHexSel = root.querySelector('[data-action="setCurrentHex"]');
      currentHexSel?.addEventListener("change", async () => {
        const coord = normalizeHexCoord(currentHexSel.value) || "";
        await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
          draft.gmConfig.currentHexCoord = coord;
        });
      });

      root.querySelector('[data-action="addCurrentToTraversed"]')?.addEventListener("click", async () => {
        const coord = normalizeHexCoord(currentHexSel?.value || "") || "";
        if (!coord) {
          globalThis.ui?.notifications?.info?.("Selecione um Hex Real primeiro para adicioná-lo à rota.");
          return;
        }
        await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
          if (!draft.gmConfig.traversedHexCoords.includes(coord)) {
            draft.gmConfig.traversedHexCoords.push(coord);
          }
        });
      });

      for (const btn of root.querySelectorAll('[data-action="removeTraversedHex"]')) {
        btn.addEventListener("click", async () => {
          const coord = normalizeHexCoord(btn.dataset.coord);
          await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
            draft.gmConfig.traversedHexCoords = draft.gmConfig.traversedHexCoords.filter(c => c !== coord);
          });
        });
      }

      root.querySelector('[data-action="toggleRevealHex"]')?.addEventListener("change", async ev => {
        const checked = Boolean(ev.currentTarget.checked);
        await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
          draft.gmConfig.revealCurrentHexToPlayers = checked;
        });
      });

      root.querySelector('[data-action="setWeather"]')?.addEventListener("change", async ev => {
        const val = ev.currentTarget.value;
        await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
          draft.gmConfig.weather = val;
        });
      });

      root.querySelector('[data-action="setAffinity"]')?.addEventListener("change", async ev => {
        const val = Number(ev.currentTarget.value);
        if (!Number.isFinite(val)) return;
        await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
          draft.gmConfig.affinity = Math.max(-20, Math.min(20, Math.round(val)));
        });
      });

      for (const btn of root.querySelectorAll('[data-action="stepAffinity"]')) {
        btn.addEventListener("click", async () => {
          const delta = Number(btn.dataset.delta || 0);
          await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
            draft.gmConfig.affinity = Math.max(-20, Math.min(20, (Number(draft.gmConfig.affinity) || 0) + delta));
          });
        });
      }

      root.querySelector('[data-action="toggleLeyUnlock"]')?.addEventListener("change", async ev => {
        const unlocked = Boolean(ev.currentTarget.checked);
        await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
          draft.gmConfig.leyCalmingUnlocked = unlocked;
          if (!unlocked) {
            delete draft.roles.calm_ley;
            if (draft.aitusaSupport === "calm_ley") draft.aitusaSupport = null;
          }
        });
      });

      for (const cb of root.querySelectorAll('[data-action="toggleCampFlag"]')) {
        cb.addEventListener("change", async () => {
          const flag = cb.dataset.flag;
          const val = Boolean(cb.checked);
          await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
            draft.gmConfig.campConditions[flag] = val;
          });
        });
      }

      for (const btn of root.querySelectorAll('[data-action="stepHeavyArmor"]')) {
        btn.addEventListener("click", async () => {
          const delta = Number(btn.dataset.delta || 0);
          await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
            const roster = collectExpeditionParticipants({ allyActorIds: draft.allyActorIds });
            const cur =
              draft.gmConfig.campConditions.heavyArmorCountOverride !== null
                ? draft.gmConfig.campConditions.heavyArmorCountOverride
                : roster.detectedHeavyArmorCount;
            draft.gmConfig.campConditions.heavyArmorCountOverride = Math.max(0, Math.min(20, cur + delta));
          });
        });
      }

      root.querySelector('[data-action="resetHeavyArmorAuto"]')?.addEventListener("click", async () => {
        await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
          draft.gmConfig.campConditions.heavyArmorCountOverride = null;
        });
      });

      root.querySelector('[data-action="setPatrolDc"]')?.addEventListener("change", async ev => {
        const val = Number(ev.currentTarget.value);
        if (!Number.isFinite(val)) return;
        await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
          draft.gmConfig.campConditions.patrolDc = Math.max(5, Math.min(30, Math.round(val)));
        });
      });

      const mutateAllyInclusion = async (actorId, include) => {
        if (!actorId) return;
        await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
          draft.allyConfigInitialized = true;
          const set = new Set(draft.allyActorIds || []);
          if (include) set.add(actorId);
          else {
            set.delete(actorId);
            for (const [rid, occ] of Object.entries(draft.roles || {})) {
              if (occ === actorId) delete draft.roles[rid];
            }
            delete draft.readyByParticipantId[actorId];
          }
          draft.allyActorIds = Array.from(set);
        });
      };

      for (const cb of root.querySelectorAll('[data-action="toggleAllyNpc"]')) {
        cb.addEventListener("change", () =>
          mutateAllyInclusion(String(cb.dataset.actorId || ""), Boolean(cb.checked))
        );
      }

      root.querySelector('[data-action="addAllyNpc"]')?.addEventListener("change", ev => {
        const actorId = String(ev.currentTarget.value || "");
        if (actorId) mutateAllyInclusion(actorId, true);
      });

      for (const btn of root.querySelectorAll('[data-action="removeAllyNpc"]')) {
        btn.addEventListener("click", () =>
          mutateAllyInclusion(String(btn.dataset.actorId || ""), false)
        );
      }

      for (const input of root.querySelectorAll('[data-action="setSupply"]')) {
        input.addEventListener("change", async () => {
          const key = input.dataset.supplyKey;
          const val = Math.max(0, Math.min(999, Math.round(Number(input.value) || 0)));
          await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
            draft.supplies[key] = val;
          });
        });
      }

      for (const input of root.querySelectorAll('[data-action="setClockField"]')) {
        input.addEventListener("change", async () => {
          const field = input.dataset.clockField;
          const rawVal = input.value;
          await CoriaExpeditionSocket.mutateAsGm(scene, draft => {
            if (field === "day") draft.day = Math.max(1, Math.round(Number(rawVal) || 1));
            else if (field === "period") draft.period = rawVal;
            else if (field === "pjSpent") {
              const maxPj = (Number(draft.pjBaseMax) || DAILY_PJ_POOL) + (Number(draft.nightTravelBonus) || 0);
              draft.pjSpent = Math.max(0, Math.min(maxPj, Math.round((Number(rawVal) || 0) * 2) / 2));
            }
          });
        });
      }

      // GM-ONLY: Pull Queue / Resolve Period
      root.querySelector('[data-action="resolvePeriod"]')?.addEventListener("click", async () => {
        if (this._resolving) return;
        this._resolving = true;
        this.render({ force: false });
        try {
          const res = await CoriaExpeditionSocket.resolvePeriodAsGm(scene);
          if (!res?.ok) {
            globalThis.ui?.notifications?.warn?.(res?.error || "Não foi possível resolver o período.");
          } else {
            globalThis.ui?.notifications?.info?.(res.entry?.publicSummary || "Período resolvido com sucesso.");
          }
        } catch (err) {
          console.warn("[CoriaExpedition] Resolve error:", err);
          globalThis.ui?.notifications?.error?.("Erro ao resolver o período da expedição.");
        } finally {
          this._resolving = false;
          this.render({ force: false });
        }
      });

      // GM-ONLY: Atomic LIFO Undo
      root.querySelector('[data-action="undoLast"]')?.addEventListener("click", async () => {
        if (this._undoing) return;
        this._undoing = true;
        this.render({ force: false });
        try {
          const res = await CoriaExpeditionSocket.undoLastAsGm(scene);
          if (!res?.ok) {
            globalThis.ui?.notifications?.warn?.(res?.error || "Não foi possível desfazer a resolução.");
          } else {
            const revertedText = (res.revertedDetails || []).join(" · ");
            globalThis.ui?.notifications?.info?.(`Resolução desfeita: ${revertedText}.`);
            for (const warn of res.manualEditWarnings || []) {
              globalThis.ui?.notifications?.warn?.(warn);
            }
          }
        } catch (err) {
          console.warn("[CoriaExpedition] Undo error:", err);
          globalThis.ui?.notifications?.error?.("Erro ao desfazer resolução.");
        } finally {
          this._undoing = false;
          this.render({ force: false });
        }
      });
    }

    _onClose(_options) {
      for (const [hookName, id] of this._hookIds) {
        globalThis.Hooks?.off?.(hookName, id);
      }
      this._hookIds = [];
      if (CoriaExpeditionPanelManager._activeApp === this) {
        CoriaExpeditionPanelManager._activeApp = null;
      }
    }
  };

  return _CoriaExpeditionPanelAppClass;
}

export class CoriaExpeditionPanelManager {
  static _activeApp = null;

  static resetForTests() {
    this._activeApp = null;
    _CoriaExpeditionPanelAppClass = null;
  }

  static async open({ scene = globalThis.canvas?.scene } = {}) {
    const targetScene = scene || globalThis.canvas?.scene || null;
    if (!targetScene || !isHexcrawlEnabled(targetScene)) {
      globalThis.ui?.notifications?.info?.(
        "Ative o Mapa de Hexcrawl Interativo na configuração da cena hexagonal para abrir o Painel de Expedição."
      );
      return null;
    }

    // Request freshest public state from GM when a player opens the panel
    if (!globalThis.game?.user?.isGM) {
      CoriaExpeditionSocket.requestSync(targetScene);
    }

    const AppClass = getExpeditionPanelAppClass();
    if (!AppClass) return null;

    if (this._activeApp && this._activeApp.rendered) {
      this._activeApp.setScene(targetScene);
      await this._activeApp.render({ force: true });
      this._activeApp.bringToFront?.();
      return this._activeApp;
    }

    const app = new AppClass({ scene: targetScene });
    this._activeApp = app;
    await app.render({ force: true });
    return app;
  }

  static async close() {
    if (this._activeApp) {
      try {
        await this._activeApp.close();
      } catch (_e) {
        // ignore
      }
      this._activeApp = null;
    }
  }
}

/**
 * Lightweight ApplicationV2 shim for `game.settings.registerMenu("altarion-aitusa", "expeditionPanel", ...)`.
 * Opening it from Module Settings launches the live Expedition & Camp Panel directly.
 */
export function createExpeditionMenuLauncherClass() {
  const BaseAppV2 = globalThis.foundry?.applications?.api?.ApplicationV2;
  if (!BaseAppV2) return null;
  return class CoriaExpeditionMenuLauncher extends BaseAppV2 {
    async render() {
      await CoriaExpeditionPanelManager.open({ scene: globalThis.canvas?.scene });
      return this;
    }
  };
}
