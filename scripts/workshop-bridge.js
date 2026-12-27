/**
 * CoriaWorkshopBridge — Foundry VTT v13 Integration for Coria Campaign Skill Workshop (`coriaworkshop.com`)
 *
 * - Fullscreen cinematic overlay matching `coria-hub` (edge-to-edge 100vw x 100vh + signature 90-deg spinning close button).
 * - Automatically hides Foundry floating buttons while open (matching `coria-hub-menu-open`).
 * - Smart URL reachability probe with automatic local fallback (`http://localhost:3450`) when the public domain
 *   is not yet reachable, plus a sleek dark-themed Diagnostic Panel instead of a blank white screen.
 * - Adds a draggable floating scene button (`#coria-workshop-floating-btn`) using `CoriaFloatingDragManager`.
 * - Provides GM-only per-world (`game.world.id`) character/item synchronization to the Workshop API,
 *   strictly excluding all `*_Backup` and `*_Bakcup` sheets so test worlds and campaign worlds stay 100% isolated.
 */

import { isIgnoredBackupActor } from "./sync-guard.js";
import { yieldToMain, scheduleIdleSlice } from "./vfx/vfx-performance.js";

const MODULE_ID = "altarion-aitusa";
const DEFAULT_WORKSHOP_URL = "https://coriaworkshop.com";
const LOCAL_FALLBACK_URL = "http://localhost:3450";

function resolveCharacterKey(actor) {
  if (!actor || isIgnoredBackupActor(actor)) return null;
  const norm = String(actor.name || "").trim().toLowerCase();
  if (norm === "altarion" || norm === "altarion talendris" || norm.startsWith("altarion ")) return "altarion";
  if (norm === "aitusa" || norm.startsWith("aitusa ")) return "aitusa";
  if (norm === "flinn" || norm === "flinn encantor" || norm.startsWith("flinn ")) return "flinn";
  if (norm === "parva" || norm.startsWith("parva ")) return "parva";
  if (norm === "kyrion" || norm.startsWith("kyrion ")) return "kyrion";
  return null;
}

function stripHtmlShort(html, maxLen = 320) {
  const plain = String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return "";
  return plain.length > maxLen ? `${plain.slice(0, maxLen - 1).trim()}…` : plain;
}

function getConfiguredWorkshopUrl() {
  try {
    const val = String(game.settings.get(MODULE_ID, "workshopUrl") || "").trim();
    return (val || DEFAULT_WORKSHOP_URL).replace(/\/+$/, "");
  } catch (_e) {
    return DEFAULT_WORKSHOP_URL;
  }
}

function getWorkshopSyncToken() {
  try {
    return String(game.settings.get(MODULE_ID, "workshopSyncToken") || "").trim();
  } catch (_e) {
    return "";
  }
}

async function probeWorkshopHealth(baseUrl, timeoutMs = 2400) {
  const clean = String(baseUrl || "").trim().replace(/\/+$/, "");
  if (!clean) return { ok: false, url: clean, reason: "URL vazia" };
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(`${clean}/api/health?t=${Date.now()}`, {
      method: "GET",
      mode: "cors",
      cache: "no-store",
      ...(controller ? { signal: controller.signal } : {})
    });
    if (!res.ok) {
      return { ok: false, url: clean, reason: `HTTP ${res.status}` };
    }
    const data = await res.json().catch(() => ({}));
    return { ok: Boolean(data?.ok !== false), url: clean, data };
  } catch (err) {
    const msg = err?.name === "AbortError" ? "Tempo limite esgotado" : (err?.message || "Servidor inacessível");
    return { ok: false, url: clean, reason: msg };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class CoriaWorkshopBridge {
  static _initialized = false;
  static _overlayEl = null;
  static _escListener = null;
  static _resolvedBaseUrl = null;
  static _usedLocalFallback = false;

  static init() {
    if (this._initialized) return;
    this._initialized = true;
    globalThis.CoriaWorkshopBridge = this;

    try {
      if (!game.settings.settings?.has(`${MODULE_ID}.workshopUrl`)) {
        game.settings.register(MODULE_ID, "workshopUrl", {
          name: "Coria Skill Workshop — URL do Servidor",
          hint: "Endereço público ou local da Workshop (ex.: https://coriaworkshop.com, link de túnel HTTPS ou http://localhost:3450). Se o domínio público estiver offline, o Foundry tenta automaticamente http://localhost:3450.",
          scope: "world",
          config: true,
          type: String,
          default: DEFAULT_WORKSHOP_URL,
          onChange: () => {
            this._resolvedBaseUrl = null;
            this._usedLocalFallback = false;
            globalThis.CoriaWorkshopVfx?.refreshCache?.({ notify: false });
          }
        });
      }
      if (!game.settings.settings?.has(`${MODULE_ID}.workshopSyncToken`)) {
        game.settings.register(MODULE_ID, "workshopSyncToken", {
          name: "Coria Skill Workshop — Token de Sincronização (GM)",
          hint: "Opcional: token WORKSHOP_SYNC_TOKEN do arquivo .env do servidor para sincronizar fichas deste world diretamente pelo Foundry.",
          scope: "world",
          config: true,
          type: String,
          default: ""
        });
      }
      if (!game.settings.settings?.has(`${MODULE_ID}.workshopEnableVfx`)) {
        game.settings.register(MODULE_ID, "workshopEnableVfx", {
          name: "Coria Skill Workshop — Reproduzir Animações VFX no Canvas",
          hint: "Reproduz automaticamente no mapa do Foundry as animações Trail e Area configuradas na Workshop.",
          scope: "client",
          config: true,
          type: Boolean,
          default: true
        });
      }
      if (!game.settings.settings?.has(`${MODULE_ID}.workshopPerformanceMode`)) {
        game.settings.register(MODULE_ID, "workshopPerformanceMode", {
          name: "Coria VFX — Modo de Performance",
          hint: "Controla orçamento de bursts simultâneos, taxa de upload de vídeo e shaders pesados no canvas. 'Automático' detecta PCs mais modestos (<=4 núcleos / <=4 GB RAM) e reduz carga sem desligar animações.",
          scope: "client",
          config: true,
          type: String,
          choices: {
            auto: "Automático (Detecta Hardware — Recomendado)",
            high: "Alto (Máxima Fidelidade Visual)",
            balanced: "Equilibrado (Padrão Suave)",
            low: "Leve (Ideal para PCs Antigos / Sem GPU Dedicada)"
          },
          default: "auto"
        });
      }
    } catch (_e) {
      // ignore if already registered
    }

    Hooks.once("ready", () => {
      this.injectFloatingButton();
      // Background non-blocking resolution so VFX cache knows immediately if localhost fallback is active
      this.resolveReachableBaseUrl({ force: true }).catch(() => {});

      // Active GM automatically keeps Coria Workshop in sync whenever party members level up,
      // gain/edit/delete items/spells/features, change portraits/tokens, or edit Handouts/Journals!
      // Deferred past the initial roll/attack window and scheduled in idle slices to eliminate boot hitches.
      if (game.user?.isGM) {
        this._bindAutoPartySyncHooks();
        if (game.users?.activeGM?.id === game.user.id) {
          this.scheduleAutoWorldSync(16000);
        }
      } else {
        // Non-GM Maintainer (e.g. Altarion logged into Official) still syncs player-visible visual content
        // (Group menu, Handouts, Journals, Compendiums) silently if authenticated in Workshop!
        const normName = String(game.user?.name || "").trim().toLowerCase();
        if (normName.includes("altarion")) {
          setTimeout(() => {
            scheduleIdleSlice(() => {
              this.syncFoundryVisualIndex({ silent: true, playerOnly: true }).catch(() => {});
            }, 3000);
          }, 22000);
        }
      }
    });
  }

  static _autoSyncTimer = null;
  static _autoVisualSyncTimer = null;
  static _autoCreaturesSyncTimer = null;
  static _autoSyncHooksBound = false;

  static scheduleAutoWorldSync(delayMs = 1800) {
    if (!game.user?.isGM) return;
    if (game.users?.activeGM && game.users.activeGM.id !== game.user.id) return;
    if (this._autoSyncTimer) clearTimeout(this._autoSyncTimer);
    this._autoSyncTimer = setTimeout(() => {
      this._autoSyncTimer = null;
      scheduleIdleSlice(() => {
        this.syncCurrentWorldToWorkshop({ silent: true }).catch(() => {});
      }, 2500);
    }, delayMs);
  }

  static scheduleAutoVisualSync(delayMs = 5000) {
    if (!game.user?.isGM) return;
    if (game.users?.activeGM && game.users.activeGM.id !== game.user.id) return;
    if (this._autoVisualSyncTimer) clearTimeout(this._autoVisualSyncTimer);
    this._autoVisualSyncTimer = setTimeout(() => {
      this._autoVisualSyncTimer = null;
      this.syncFoundryVisualIndex({ silent: true }).catch(() => {});
    }, delayMs);
  }

  static scheduleAutoCreaturesSync(delayMs = 2500) {
    if (!game.user?.isGM) return;
    if (game.users?.activeGM && game.users.activeGM.id !== game.user.id) return;
    if (this._autoCreaturesSyncTimer) clearTimeout(this._autoCreaturesSyncTimer);
    this._autoCreaturesSyncTimer = setTimeout(() => {
      this._autoCreaturesSyncTimer = null;
      this.syncCreaturesToWorkshop({ silent: true }).catch(() => {});
    }, delayMs);
  }

  static _bindAutoPartySyncHooks() {
    if (this._autoSyncHooksBound) return;
    this._autoSyncHooksBound = true;

    const onActorItemMutated = item => {
      try {
        if (!game.user?.isGM) return;
        const parentActor = item?.parent;
        if (!parentActor || isIgnoredBackupActor(parentActor) || parentActor.isToken) return;
        if (resolveCharacterKey(parentActor)) {
          this.scheduleAutoWorldSync(1800);
        } else if (parentActor.type !== "group") {
          this.scheduleAutoCreaturesSync(2500);
        }
      } catch (_e) {}
    };

    Hooks.on("createItem", onActorItemMutated);
    Hooks.on("updateItem", (item, changes) => {
      // Skip noisy pure-usage/quantity ticks unless name, icon, type, or description changed
      if (
        changes &&
        !("name" in changes) &&
        !("img" in changes) &&
        !("type" in changes) &&
        !("system" in changes && (changes.system?.description || changes.system?.level !== undefined || changes.system?.school))
      ) {
        return;
      }
      onActorItemMutated(item);
    });
    Hooks.on("deleteItem", onActorItemMutated);

    const onCreatureListChanged = actor => {
      try {
        if (!game.user?.isGM || !actor || actor.isToken || isIgnoredBackupActor(actor)) return;
        if (!resolveCharacterKey(actor) && actor.type !== "group") {
          this.scheduleAutoCreaturesSync(2500);
        }
      } catch (_e) {}
    };
    Hooks.on("createActor", onCreatureListChanged);
    Hooks.on("deleteActor", onCreatureListChanged);

    Hooks.on("updateActor", (actor, changes) => {
      try {
        if (!game.user?.isGM || !actor || actor.isToken) return;
        const relevantVisual =
          "name" in (changes || {}) ||
          "img" in (changes || {}) ||
          "prototypeToken" in (changes || {}) ||
          "ownership" in (changes || {}) ||
          "folder" in (changes || {}) ||
          Boolean(changes?.flags?.["coria-hub"]);
        if (resolveCharacterKey(actor) && (relevantVisual || changes?.system?.details?.level !== undefined)) {
          this.scheduleAutoWorldSync(2000);
        } else if (!isIgnoredBackupActor(actor) && actor.type !== "group") {
          const relevantCreature =
            relevantVisual ||
            changes?.system?.details?.cr !== undefined ||
            changes?.system?.details?.type !== undefined ||
            changes?.system?.traits?.size !== undefined;
          if (relevantCreature) {
            this.scheduleAutoCreaturesSync(2800);
          }
          if (relevantVisual) {
            this.scheduleAutoVisualSync(5000);
          }
        }
      } catch (_e) {}
    });

    const onVisualDocMutated = () => {
      try {
        if (!game.user?.isGM) return;
        this.scheduleAutoVisualSync(5000);
      } catch (_e) {}
    };
    Hooks.on("createJournalEntry", onVisualDocMutated);
    Hooks.on("updateJournalEntry", onVisualDocMutated);
    Hooks.on("deleteJournalEntry", onVisualDocMutated);
    Hooks.on("createJournalEntryPage", onVisualDocMutated);
    Hooks.on("updateJournalEntryPage", onVisualDocMutated);
    Hooks.on("deleteJournalEntryPage", onVisualDocMutated);
  }

  static getEffectiveBaseUrl() {
    return (this._resolvedBaseUrl || getConfiguredWorkshopUrl()).replace(/\/+$/, "");
  }

  /**
   * Probes configured URL first; if unreachable (e.g. unregistered domain NXDOMAIN),
   * automatically tries `http://localhost:3450` so local Foundry sessions never see a blank white screen.
   */
  static async resolveReachableBaseUrl({ force = false } = {}) {
    if (!force && this._resolvedBaseUrl) {
      return {
        ok: true,
        url: this._resolvedBaseUrl,
        configuredUrl: getConfiguredWorkshopUrl(),
        usedLocalFallback: this._usedLocalFallback
      };
    }

    const configuredUrl = getConfiguredWorkshopUrl();
    const primary = await probeWorkshopHealth(configuredUrl, 2400);
    if (primary.ok) {
      this._resolvedBaseUrl = primary.url;
      this._usedLocalFallback = false;
      return { ok: true, url: primary.url, configuredUrl, usedLocalFallback: false };
    }

    const isAlreadyLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configuredUrl);
    if (!isAlreadyLocal) {
      const localProbe = await probeWorkshopHealth(LOCAL_FALLBACK_URL, 1800);
      if (localProbe.ok) {
        this._resolvedBaseUrl = localProbe.url;
        this._usedLocalFallback = true;
        return {
          ok: true,
          url: localProbe.url,
          configuredUrl,
          usedLocalFallback: true,
          primaryError: primary.reason
        };
      }
    }

    this._resolvedBaseUrl = null;
    this._usedLocalFallback = false;
    return {
      ok: false,
      url: configuredUrl,
      configuredUrl,
      usedLocalFallback: false,
      primaryError: primary.reason
    };
  }

  static injectFloatingButton() {
    if (document.getElementById("coria-workshop-floating-btn")) return;

    const btn = document.createElement("div");
    btn.id = "coria-workshop-floating-btn";
    btn.title = "Coria Campaign Skill Workshop — Animações VFX & Pedro's Lair";
    btn.innerHTML = `<i class="fas fa-wand-magic-sparkles"></i>`;
    btn.addEventListener("click", () => this.openWorkshop());
    document.body.appendChild(btn);
    globalThis.CoriaMakeFloatingButtonDraggable?.(btn, "coria-workshop");
  }

  static closeWorkshop() {
    if (this._escListener) {
      window.removeEventListener("keydown", this._escListener, true);
      this._escListener = null;
    }
    const existing = this._overlayEl || document.getElementById("coria-workshop-fullscreen-overlay");
    if (existing) {
      existing.classList.remove("is-open");
      setTimeout(() => {
        try {
          existing.remove();
        } catch (_e) {}
      }, 220);
    }
    this._overlayEl = null;
    document.body?.classList.remove("coria-workshop-fullscreen-open");
  }

  static async openWorkshop() {
    if (document.getElementById("coria-workshop-fullscreen-overlay")) {
      return;
    }

    const rawWorldId = String(game.world?.id || "").trim().toLowerCase();
    const worldId =
      !rawWorldId || rawWorldId === "gutaum-hub" || rawWorldId === "campanha-sla-um-nome-ai"
        ? "campanha-sla-um-nome-ai"
        : game.world.id;
    const isGm = Boolean(game.user?.isGM);
    const configuredUrl = getConfiguredWorkshopUrl();

    const overlay = document.createElement("div");
    overlay.id = "coria-workshop-fullscreen-overlay";
    overlay.innerHTML = `
      <div class="coria-workshop-fs-backdrop"></div>
      <div class="coria-workshop-fs-shell">
        <header class="coria-workshop-fs-bar">
          <div class="coria-workshop-bar-left">
            <span class="coria-workshop-fs-title">
              <i class="fas fa-wand-magic-sparkles"></i>
              <strong>Coria Campaign Skill Workshop</strong>
            </span>
            <span class="coria-workshop-world-pill">
              <i class="fas fa-globe"></i> World: <strong>${foundry.utils.escapeHTML(worldId)}</strong>
            </span>
            <span class="coria-workshop-url-pill is-probing" data-ws-url-pill title="${foundry.utils.escapeHTML(configuredUrl)}">
              <i class="fas fa-spinner fa-spin"></i> Conectando...
            </span>
          </div>
          <div class="coria-workshop-bar-right">
            ${
              isGm
                ? `<button type="button" class="coria-ws-btn primary" data-ws-action="sync-world" title="Exporta as 5 fichas ativas deste world (ignorando _Backup) para a Workshop">
                     <i class="fas fa-cloud-upload-alt"></i> Sincronizar World
                   </button>`
                : ""
            }
            <button type="button" class="coria-ws-btn" data-ws-action="refresh-vfx" title="Atualizar cache de animações VFX salvas na Workshop">
              <i class="fas fa-sparkles"></i> Atualizar VFX
            </button>
            <button type="button" class="coria-ws-btn" data-ws-action="reload-iframe" title="Recarregar Workshop">
              <i class="fas fa-sync"></i>
            </button>
            <button type="button" class="coria-ws-btn" data-ws-action="open-external" title="Abrir no navegador externo">
              <i class="fas fa-external-link-alt"></i>
            </button>
            <button type="button" id="coria-workshop-close-btn" class="coria-workshop-global-close-btn" title="Fechar Workshop (Esc)">
              <i class="fas fa-times"></i>
            </button>
          </div>
        </header>
        <div class="coria-workshop-frame-wrap" data-ws-stage>
          <div class="coria-workshop-loading-pane">
            <i class="fas fa-wand-magic-sparkles fa-spin"></i>
            <p>Conectando ao servidor da <strong>Coria Campaign Skill Workshop</strong>...</p>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    document.body.classList.add("coria-workshop-fullscreen-open");
    this._overlayEl = overlay;

    requestAnimationFrame(() => overlay.classList.add("is-open"));

    this._escListener = ev => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        this.closeWorkshop();
      }
    };
    window.addEventListener("keydown", this._escListener, true);

    overlay.querySelector("#coria-workshop-close-btn")?.addEventListener("click", () => this.closeWorkshop());

    const mountStage = async ({ forceProbe = true, overrideUrl = null } = {}) => {
      const stage = overlay.querySelector("[data-ws-stage]");
      const urlPill = overlay.querySelector("[data-ws-url-pill]");
      if (!stage || !urlPill) return;

      urlPill.className = "coria-workshop-url-pill is-probing";
      urlPill.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Conectando...`;

      let res;
      if (overrideUrl) {
        const p = await probeWorkshopHealth(overrideUrl, 2400);
        res = {
          ok: p.ok,
          url: p.url,
          configuredUrl: getConfiguredWorkshopUrl(),
          usedLocalFallback: p.url === LOCAL_FALLBACK_URL && getConfiguredWorkshopUrl() !== LOCAL_FALLBACK_URL,
          primaryError: p.reason
        };
        if (p.ok) {
          this._resolvedBaseUrl = p.url;
          this._usedLocalFallback = res.usedLocalFallback;
        }
      } else {
        res = await this.resolveReachableBaseUrl({ force: forceProbe });
      }

      if (res.ok) {
        const activeUrl = res.url;
        const iframeSrc = `${activeUrl}/?world=${encodeURIComponent(worldId)}&embedded=foundry`;
        urlPill.className = `coria-workshop-url-pill ${res.usedLocalFallback ? "is-fallback" : "is-online"}`;
        urlPill.title = res.usedLocalFallback
          ? `${res.configuredUrl} inacessível — conectado automaticamente via ${activeUrl}`
          : activeUrl;
        urlPill.innerHTML = res.usedLocalFallback
          ? `<i class="fas fa-check-circle"></i> ${foundry.utils.escapeHTML(activeUrl)} <em>(fallback local)</em>`
          : `<i class="fas fa-check-circle"></i> ${foundry.utils.escapeHTML(activeUrl)}`;

        stage.innerHTML = `
          <iframe class="coria-workshop-iframe"
                  src="${foundry.utils.escapeHTML(iframeSrc)}"
                  allow="clipboard-read; clipboard-write"
                  referrerpolicy="no-referrer-when-downgrade"></iframe>
        `;
        return;
      }

      // Offline / NXDOMAIN sleek diagnostic panel instead of blank white iframe
      urlPill.className = "coria-workshop-url-pill is-offline";
      urlPill.title = res.configuredUrl;
      urlPill.innerHTML = `<i class="fas fa-exclamation-triangle"></i> Offline: ${foundry.utils.escapeHTML(res.configuredUrl)}`;

      const isPublicDomain = /coriaworkshop\.com/i.test(res.configuredUrl);
      stage.innerHTML = `
        <div class="coria-workshop-offline-panel">
          <div class="coria-workshop-offline-card">
            <div class="coria-workshop-offline-icon"><i class="fas fa-plug-circle-exclamation"></i></div>
            <h2>Não foi possível conectar à Coria Campaign Skill Workshop</h2>
            <p class="coria-ws-off-sub">
              O Foundry tentou acessar <code>${foundry.utils.escapeHTML(res.configuredUrl)}</code>
              ${!isPublicDomain ? "" : ` e o fallback local <code>${LOCAL_FALLBACK_URL}</code>`}, mas nenhum servidor respondeu.
            </p>
            <div class="coria-ws-off-hints">
              <div><strong>Por que <code>coriaworkshop.com</code> deu erro?</strong><br>
                O domínio <code>coriaworkshop.com</code> ainda não foi registrado/apontado na internet (<code>DNS_PROBE_FINISHED_NXDOMAIN</code>). Rodar o servidor no seu PC abre apenas <code>http://localhost:3450</code>.
              </div>
              <div><strong>Para usar localmente no seu PC agora:</strong><br>
                1. Execute <code>iniciar-workshop.bat</code> na pasta do Workshop.<br>
                2. Clique em <strong>Conectar ao Localhost (3450)</strong> abaixo.
              </div>
              <div><strong>Para o Mestre e os jogadores acessarem de fora (PC ou celular):</strong><br>
                Inicie um túnel HTTPS público gratuito (ex.: Cloudflare Tunnel) ou hospede o Workshop na nuvem e cole a URL HTTPS em <em>Configurações do Módulo &rarr; Coria Skill Workshop — URL do Servidor</em>.
              </div>
            </div>
            <div class="coria-ws-off-actions">
              <button type="button" class="coria-ws-btn primary" data-ws-diag="retry">
                <i class="fas fa-rotate-right"></i> Tentar Novamente
              </button>
              <button type="button" class="coria-ws-btn" data-ws-diag="use-local">
                <i class="fas fa-desktop"></i> Conectar ao Localhost (3450)
              </button>
              ${
                isGm
                  ? `<button type="button" class="coria-ws-btn" data-ws-diag="save-local">
                       <i class="fas fa-save"></i> Salvar Localhost como URL Padrão
                     </button>`
                  : ""
              }
            </div>
          </div>
        </div>
      `;

      stage.querySelector('[data-ws-diag="retry"]')?.addEventListener("click", () => mountStage({ forceProbe: true }));
      stage.querySelector('[data-ws-diag="use-local"]')?.addEventListener("click", () =>
        mountStage({ forceProbe: true, overrideUrl: LOCAL_FALLBACK_URL })
      );
      stage.querySelector('[data-ws-diag="save-local"]')?.addEventListener("click", async () => {
        try {
          await game.settings.set(MODULE_ID, "workshopUrl", LOCAL_FALLBACK_URL);
          ui.notifications?.info?.(`[Coria Workshop] URL salva como ${LOCAL_FALLBACK_URL}.`);
          await mountStage({ forceProbe: true, overrideUrl: LOCAL_FALLBACK_URL });
        } catch (err) {
          ui.notifications?.warn?.(`Não foi possível salvar configuração: ${err.message}`);
        }
      });
    };

    overlay.querySelector('[data-ws-action="sync-world"]')?.addEventListener("click", async () => {
      const ok = await this.syncCurrentWorldToWorkshop({ silent: false });
      const iframe = overlay.querySelector(".coria-workshop-iframe");
      if (ok && iframe) {
        iframe.src = iframe.src;
      }
    });

    overlay.querySelector('[data-ws-action="refresh-vfx"]')?.addEventListener("click", async () => {
      await globalThis.CoriaWorkshopVfx?.refreshCache?.({ notify: true });
    });

    overlay.querySelector('[data-ws-action="reload-iframe"]')?.addEventListener("click", () => {
      const iframe = overlay.querySelector(".coria-workshop-iframe");
      if (iframe) iframe.src = iframe.src;
      else mountStage({ forceProbe: true });
    });

    overlay.querySelector('[data-ws-action="open-external"]')?.addEventListener("click", () => {
      const baseUrl = this.getEffectiveBaseUrl();
      window.open(`${baseUrl}/?world=${encodeURIComponent(worldId)}`, "_blank", "noopener");
    });

    await mountStage({ forceProbe: true });
  }

  /**
   * Export active party sheets from THIS specific Foundry `game.world.id` into its own isolated Workshop world snapshot.
   * Strictly ignores ALL `*_Backup` and `*_Bakcup` actors!
   */
  static async syncCurrentWorldToWorkshop({ silent = false } = {}) {
    if (!game.user?.isGM) {
      if (!silent) ui.notifications?.warn?.("[Workshop] Apenas o Mestre pode sincronizar fichas para a Workshop.");
      return false;
    }

    const probe = await this.resolveReachableBaseUrl({ force: false });
    const baseUrl = probe.ok ? probe.url : getConfiguredWorkshopUrl();
    const syncToken = getWorkshopSyncToken();
    const rawSyncWorldId = String(game.world?.id || "").trim().toLowerCase();
    const worldId =
      !rawSyncWorldId || rawSyncWorldId === "gutaum-hub" || rawSyncWorldId === "campanha-sla-um-nome-ai"
        ? "campanha-sla-um-nome-ai"
        : game.world.id;
    const worldTitle =
      worldId === "campanha-sla-um-nome-ai"
        ? "Legend of Coria: Rise of the Arcane Echoes"
        : game.world?.title || worldId;

    const exportedActors = [];
    const seenCharKeys = new Set();

    for (const actor of game.actors || []) {
      if (!actor || isIgnoredBackupActor(actor)) continue;
      const charKey = resolveCharacterKey(actor);
      if (!charKey || seenCharKeys.has(charKey)) continue;
      seenCharKeys.add(charKey);

      const items = [];
      for (const item of actor.items || []) {
        if (!item?.name) continue;
        if (["class", "subclass", "race", "background"].includes(item.type)) continue;
        const sys = item.system || {};
        const hasTemplate = Boolean(
          sys.target?.template?.type ||
            Array.from(sys.activities?.values?.() || []).some(a => Boolean(a?.target?.template?.type))
        );
        const rangeUnits = String(sys.range?.units || "").toLowerCase();
        const affectsType = String(sys.target?.affects?.type || "").toLowerCase();
        const targeting = hasTemplate ? "area" : rangeUnits === "self" || affectsType === "self" ? "self" : "target";

        items.push({
          id: item.id,
          name: item.name,
          type: item.type,
          img: item.img || "",
          level: item.type === "spell" ? Number(sys.level ?? 0) : null,
          school: item.type === "spell" ? String(sys.school || "") : "",
          activationType: String(sys.activation?.type || ""),
          targeting,
          description: stripHtmlShort(sys.description?.value || "", 320)
        });
      }

      const protoSrc = String(actor.prototypeToken?.texture?.src || "").trim();
      const safeProtoSrc = protoSrc && !protoSrc.includes("*") ? protoSrc : "";
      exportedActors.push({
        id: actor.id,
        name: actor.name,
        portrait: actor.img || "",
        tokenImg: safeProtoSrc || actor.img || "",
        level: Number(actor.system?.details?.level || 4),
        items
      });
    }

    try {
      const headers = { "Content-Type": "application/json" };
      if (syncToken) headers["X-Workshop-Sync-Token"] = syncToken;

      const shadowHorde = globalThis.CoriaShadowHorde?.buildWorkshopShadowPayload?.() || [];
      const creatures = this.buildWorkshopCreaturesPayload();
      const res = await fetch(`${baseUrl}/api/worlds/${encodeURIComponent(worldId)}/sync`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          worldTitle,
          syncedBy: game.user?.name || "Gamemaster",
          actors: exportedActors,
          shadowHorde,
          creatures
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }

      // Also sync the read-only Foundry Visual Index (Handouts, Journals, Compendiums, Actors, coria-hub Group art)
      // in the background so cloud agents can see everything players see in Foundry VTT!
      const visualSyncResult = await this.syncFoundryVisualIndex({ silent: true }).catch(() => null);

      if (!silent) {
        const creaturesSummary = creatures.length ? ` + ${creatures.length} criatura(s)/inimigo(s)` : "";
        const visSummary = visualSyncResult?.totalEntries
          ? ` + ${visualSyncResult.totalEntries} referências visuais (Handouts/Journals/Compendiums/Coria Hub)`
          : "";
        ui.notifications?.info?.(
          `[Coria Workshop] World "${worldId}" sincronizado com sucesso (${exportedActors.length} fichas ativas${creaturesSummary}${visSummary}, backups excluídos)!`
        );
      }
      return true;
    } catch (err) {
      console.warn("[Altarion & Aitusa] Workshop world sync failed:", err);
      if (!silent) {
        ui.notifications?.warn?.(
          `[Coria Workshop] Falha ao sincronizar world "${worldId}": ${err.message}. Verifique se o servidor está ativo ou ajuste a URL nas configurações do módulo.`
        );
      }
      return false;
    }
  }

  /**
   * Build the complete list of non-party Foundry VTT creatures/enemies/NPCs (strictly excluding
   * `*_Backup`/`*_Bakcup` sheets, the 5 party members, Kyrion's Shadow Horde actors, and `group` sheets)
   * so Albedo & Altarion can configure VFX animations for every creature ability, spell, and weapon in Coria Workshop.
   */
  static buildWorkshopCreaturesPayload() {
    const shadowActorIds = new Set();
    try {
      const shEntries = globalThis.CoriaShadowHorde?.getRawEntries?.() || [];
      for (const e of shEntries) {
        if (e?.actorId) shadowActorIds.add(String(e.actorId));
      }
    } catch (_e) {}

    const resolveFolderPath = folder => {
      const parts = [];
      let cur = folder;
      let guard = 0;
      while (cur && guard < 6) {
        if (cur.name) parts.unshift(String(cur.name).trim());
        cur = cur.folder || null;
        guard++;
      }
      return parts.join(" / ");
    };

    const creatures = [];
    for (const actor of game.actors || []) {
      if (!actor || !actor.id || isIgnoredBackupActor(actor)) continue;
      if (actor.type === "group") continue;
      if (resolveCharacterKey(actor)) continue;
      if (shadowActorIds.has(String(actor.id))) continue;

      const items = [];
      for (const item of actor.items || []) {
        if (!item?.name) continue;
        if (["class", "subclass", "race", "background"].includes(item.type)) continue;
        const sys = item.system || {};
        const hasTemplate = Boolean(
          sys.target?.template?.type ||
            Array.from(sys.activities?.values?.() || []).some(a => Boolean(a?.target?.template?.type))
        );
        const rangeUnits = String(sys.range?.units || "").toLowerCase();
        const affectsType = String(sys.target?.affects?.type || "").toLowerCase();
        const targeting = hasTemplate ? "area" : rangeUnits === "self" || affectsType === "self" ? "self" : "target";

        items.push({
          id: item.id,
          name: item.name,
          type: item.type,
          img: item.img || "",
          level: item.type === "spell" ? Number(sys.level ?? 0) : null,
          school: item.type === "spell" ? String(sys.school || "") : "",
          activationType: String(sys.activation?.type || ""),
          targeting,
          description: stripHtmlShort(sys.description?.value || "", 220)
        });
      }

      const protoSrc = String(actor.prototypeToken?.texture?.src || "").trim();
      const safeProtoSrc = protoSrc && !protoSrc.includes("*") ? protoSrc : "";
      const rawTypeObj = actor.system?.details?.type;
      const creatureType = String(
        (typeof rawTypeObj === "object" ? rawTypeObj?.custom || rawTypeObj?.value : rawTypeObj) || ""
      ).trim();

      creatures.push({
        id: actor.id,
        actorId: actor.id,
        name: actor.name,
        actorType: String(actor.type || "npc"),
        folder: resolveFolderPath(actor.folder),
        creatureType,
        cr: actor.system?.details?.cr ?? null,
        size: String(actor.system?.traits?.size || "med"),
        portrait: actor.img || "",
        tokenImg: safeProtoSrc || actor.img || "",
        items
      });
    }

    creatures.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "pt-BR"));
    return creatures;
  }

  /**
   * Dedicated lightweight sync for Foundry creatures/enemies (`POST /api/worlds/:worldId/creatures`),
   * triggered automatically whenever GM adds/edits/removes creatures or their abilities/spells/items.
   */
  static async syncCreaturesToWorkshop({ silent = true } = {}) {
    if (!game.user?.isGM) return null;
    const probe = await this.resolveReachableBaseUrl({ force: false });
    const baseUrl = probe.ok ? probe.url : getConfiguredWorkshopUrl();
    const syncToken = getWorkshopSyncToken();
    const rawSyncWorldId = String(game.world?.id || "").trim().toLowerCase();
    const worldId =
      !rawSyncWorldId || rawSyncWorldId === "gutaum-hub" || rawSyncWorldId === "campanha-sla-um-nome-ai"
        ? "campanha-sla-um-nome-ai"
        : game.world.id;

    try {
      const creatures = this.buildWorkshopCreaturesPayload();
      const headers = { "Content-Type": "application/json" };
      if (syncToken) headers["X-Workshop-Sync-Token"] = syncToken;

      const res = await fetch(`${baseUrl}/api/worlds/${encodeURIComponent(worldId)}/creatures`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          syncedBy: game.user?.name || "Gamemaster",
          creatures
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      if (!silent) {
        ui.notifications?.info?.(
          `[Coria Workshop] ${data.count ?? creatures.length} criatura(s)/inimigo(s) sincronizados com a Workshop!`
        );
      }
      return data;
    } catch (err) {
      if (!silent) {
        ui.notifications?.warn?.(`[Coria Workshop] Falha ao sincronizar criaturas: ${err.message}`);
      }
      console.warn("[Altarion & Aitusa] Workshop creatures sync failed:", err?.message || err);
      return null;
    }
  }

  /**
   * Build a strictly READ-ONLY catalog of Foundry VTT visual assets & lore visible in the active world:
   *  - `coria-hub` high-res assets & Group/Handout settings (NEVER mutates `coria-hub`!)
   *  - Journals & Handouts (`game.journal`: image pages, embedded `<img>`, and text excerpts)
   *  - Actors & Group sheets (`game.actors`: portraits, tokens, `coria-hub` flags, bio images — excluding `*_Backup`)
   *  - Compendiums (`game.packs`: custom/campaign JournalEntry, Actor, Item, Scene packs)
   *  - Scenes (`game.scenes`: active/navigable battlemaps & thumbnails)
   * Respects exact Foundry v13 ownership levels so non-GM players never see `gm_only` secrets.
   */
  static async buildFoundryVisualIndex({ playerOnly = false } = {}) {
    const IMAGE_EXT_RE = /\.(png|jpe?g|webp|avif|gif)$/i;
    const SENSITIVE_KEY_RE = /(pass|secret|token|apikey|api_key|auth|cookie|credential|email)/i;
    const GM_ONLY_PATH_RE = /(?:^|\/|[_-])(gm[-_]?only|secret|spoiler|hidden|mestre)(?:[_./-]|$)/i;
    const OBSERVER_LEVEL = Number(globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OBSERVER ?? 2);
    const INHERIT_LEVEL = Number(globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.INHERIT ?? -1);
    const nonGmPlayers = Array.from(game.users || []).filter(u => u && !u.isGM);

    const normalizeAssetPath = raw => {
      let s = String(raw || "").trim();
      if (!s || s.length > 600) return "";
      if (/^(?:https?:|data:|blob:|javascript:)/i.test(s)) return "";
      s = s.split("?")[0].split("#")[0].replace(/\\/g, "/").replace(/^\/+/, "");
      s = s.replace(/^(?:coria-foundry|foundry-media)\//i, "").replace(/^\/+/, "");
      if (!s || s.includes("..") || s.includes("*") || s.toLowerCase().includes("mystery-man")) return "";
      if (!IMAGE_EXT_RE.test(s)) return "";
      return s;
    };

    const extractImgSrcsFromHtml = html => {
      const out = [];
      const str = String(html || "");
      const re = /<img[^>]+src=["']([^"']+)["']/gi;
      let m;
      while ((m = re.exec(str)) !== null) {
        const clean = normalizeAssetPath(m[1]);
        if (clean) out.push(clean);
        if (out.length >= 16) break;
      }
      return out;
    };

    const isDocPlayerVisible = (doc, parentDoc = null) => {
      if (playerOnly) return true;
      if (!doc) return false;
      const own = doc.ownership || {};
      const def = Number(own.default ?? INHERIT_LEVEL);
      if (def === INHERIT_LEVEL && parentDoc) {
        return isDocPlayerVisible(parentDoc, null);
      }
      if (def >= OBSERVER_LEVEL) return true;
      for (const u of nonGmPlayers) {
        const userLevel = Number(own[u.id] ?? -1);
        if (userLevel >= OBSERVER_LEVEL) return true;
        try {
          if (typeof doc.testUserPermission === "function" && doc.testUserPermission(u, "OBSERVER")) {
            return true;
          }
        } catch (_e) {}
      }
      return false;
    };

    const humanizePathLabel = relPath => {
      const parts = String(relPath || "").split("/").filter(Boolean);
      const file = parts[parts.length - 1] || "";
      const base = file.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
      const parent = parts.length >= 2 ? parts[parts.length - 2].replace(/[_-]+/g, " ").trim() : "";
      const titled = base.replace(/\b\w/g, c => c.toUpperCase());
      return parent && !base.toLowerCase().includes(parent.toLowerCase())
        ? `${titled} (${parent})`
        : titled || relPath;
    };

    const inferTagsFromPath = relPath => {
      return String(relPath || "")
        .replace(/\.[^.]+$/, "")
        .split(/[\/_\-\s]+/)
        .map(t => t.trim().toLowerCase())
        .filter(t => t.length >= 2 && !["modules", "worlds", "assets", "images", "img", "png", "jpg", "webp"].includes(t))
        .slice(0, 12);
    };

    const entries = [];
    const playerVisiblePaths = new Set();
    const pushEntry = entry => {
      if (!entry) return;
      if (playerOnly && entry.visibility === "gm_only") return;
      if (entry.path && entry.visibility === "player") {
        playerVisiblePaths.add(entry.path.toLowerCase());
      }
      entries.push(entry);
    };

    // 1. Read-only scan of `coria-hub` world/client settings (Group menu characters, Handouts, Antiga Elnor, World Lore)
    const scanCoriaHubObject = (val, contextTitle, depth = 0, inheritedVisibility = "player") => {
      if (!val || depth > 6 || entries.length >= 1100) return;
      if (typeof val === "string") {
        const norm = normalizeAssetPath(val);
        if (norm) {
          pushEntry({
            title: contextTitle || humanizePathLabel(norm),
            source: "coria-hub-data",
            category: "coria-hub",
            path: norm,
            folder: "Coria Hub",
            tags: ["coria-hub", ...inferTagsFromPath(norm)],
            excerpt: "",
            visibility: GM_ONLY_PATH_RE.test(norm) ? "gm_only" : inheritedVisibility,
            priority: 95
          });
        } else if (val.includes("<img")) {
          for (const imgPath of extractImgSrcsFromHtml(val)) {
            pushEntry({
              title: contextTitle || humanizePathLabel(imgPath),
              source: "coria-hub-data",
              category: "coria-hub",
              path: imgPath,
              folder: "Coria Hub",
              tags: ["coria-hub", ...inferTagsFromPath(imgPath)],
              excerpt: stripHtmlShort(val, 260),
              visibility: GM_ONLY_PATH_RE.test(imgPath) ? "gm_only" : inheritedVisibility,
              priority: 92
            });
          }
        }
        return;
      }
      if (Array.isArray(val)) {
        for (let i = 0; i < Math.min(val.length, 120); i++) {
          scanCoriaHubObject(val[i], contextTitle, depth + 1, inheritedVisibility);
        }
        return;
      }
      if (typeof val === "object") {
        const objHidden = Boolean(
          val.gmOnly || val.gm_only || val.hidden === true || val.secret === true || val.visible === false
        );
        const vis = objHidden ? "gm_only" : inheritedVisibility;
        const localTitle = String(
          val.name || val.title || val.label || val.characterName || val.displayName || contextTitle || ""
        )
          .trim()
          .slice(0, 140);
        const localExcerpt = stripHtmlShort(
          val.description || val.bio || val.biography || val.lore || val.summary || val.subtitle || val.text || "",
          320
        );
        const localTags = ["coria-hub"];
        if (val.category) localTags.push(String(val.category).trim().toLowerCase());
        if (val.type) localTags.push(String(val.type).trim().toLowerCase());
        if (val.region) localTags.push(String(val.region).trim().toLowerCase());

        for (const [k, v] of Object.entries(val)) {
          if (SENSITIVE_KEY_RE.test(k)) continue;
          if (typeof v === "string") {
            const norm = normalizeAssetPath(v);
            if (norm) {
              const isGroupHint = /group|grupo|party|member|hero|character|portrait|personag/i.test(
                `${localTitle} ${k} ${norm}`
              );
              pushEntry({
                title: localTitle ? `${localTitle} — Coria Hub` : humanizePathLabel(norm),
                source: isGroupHint ? "coria-hub-group" : "coria-hub-data",
                category: isGroupHint ? "coria-hub-group" : "coria-hub-handout",
                path: norm,
                folder: isGroupHint ? "Coria Hub / Group" : "Coria Hub",
                tags: [...localTags, k.toLowerCase(), ...inferTagsFromPath(norm)],
                excerpt: localExcerpt,
                visibility: GM_ONLY_PATH_RE.test(norm) ? "gm_only" : vis,
                priority: isGroupHint ? 100 : 95
              });
            } else if (v.includes("<img")) {
              for (const imgPath of extractImgSrcsFromHtml(v)) {
                pushEntry({
                  title: localTitle ? `${localTitle} — Coria Hub` : humanizePathLabel(imgPath),
                  source: "coria-hub-data",
                  category: "coria-hub",
                  path: imgPath,
                  folder: "Coria Hub",
                  tags: [...localTags, ...inferTagsFromPath(imgPath)],
                  excerpt: localExcerpt || stripHtmlShort(v, 280),
                  visibility: GM_ONLY_PATH_RE.test(imgPath) ? "gm_only" : vis,
                  priority: 92
                });
              }
            }
          } else if (v && typeof v === "object") {
            scanCoriaHubObject(v, localTitle || k, depth + 1, vis);
          }
        }
      }
    };

    try {
      const settingKeys = game.settings?.settings ? Array.from(game.settings.settings.keys()) : [];
      for (const fullKey of settingKeys) {
        if (!String(fullKey).startsWith("coria-hub.")) continue;
        const shortKey = String(fullKey).slice("coria-hub.".length);
        if (SENSITIVE_KEY_RE.test(shortKey)) continue;
        try {
          const val = game.settings.get("coria-hub", shortKey);
          scanCoriaHubObject(val, `Coria Hub (${shortKey})`, 0, "player");
        } catch (_e) {
          // ignore GM-restricted setting when running as player
        }
      }
    } catch (_e) {}

    // 2. Read-only FilePicker scan of `modules/coria-hub` high-res art (Group menu portraits, Antiga Elnor, Handouts)
    const FilePickerImpl = foundry?.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
    const browseImagesRecursive = async (startDir, { maxDepth = 4, maxFiles = 320, skipDirs = [] } = {}) => {
      if (!FilePickerImpl?.browse) return [];
      const found = [];
      const visited = new Set();
      const skipSet = new Set(skipDirs.map(d => d.toLowerCase()));

      const walk = async (dir, depth) => {
        if (depth > maxDepth || found.length >= maxFiles) return;
        const normDir = String(dir || "").replace(/\/+$/, "");
        if (!normDir || visited.has(normDir)) return;
        visited.add(normDir);
        let res;
        try {
          res = await FilePickerImpl.browse("data", normDir);
        } catch (_e) {
          return;
        }
        for (const f of res?.files || []) {
          if (found.length >= maxFiles) break;
          const norm = normalizeAssetPath(f);
          if (norm) found.push(norm);
        }
        if (depth < maxDepth) {
          for (const sub of res?.dirs || []) {
            if (found.length >= maxFiles) break;
            const cleanSub = String(sub || "").replace(/\/+$/, "");
            const lastSeg = cleanSub.split("/").pop()?.toLowerCase() || "";
            if (skipSet.has(lastSeg) || lastSeg.startsWith(".")) continue;
            await yieldToMain();
            await walk(cleanSub, depth + 1);
          }
        }
      };

      await walk(startDir, 0);
      return found;
    };

    try {
      const coriaHubFiles = await browseImagesRecursive("modules/coria-hub", {
        maxDepth: 5,
        maxFiles: 350,
        skipDirs: ["node_modules", ".git", "scripts", "styles", "templates", "lang"]
      });
      for (const filePath of coriaHubFiles) {
        const low = filePath.toLowerCase();
        const isGroup = /group|grupo|party|personag|char|hero|portrait|member|altarion|aitusa|flinn|parva|kyrion/i.test(low);
        const isHandout = /handout|lore|world|elnor|academia|city|map|region|lugar|local|npc/i.test(low);
        const source = isGroup ? "coria-hub-group" : isHandout ? "coria-hub-handout" : "coria-hub-asset";
        const vis = GM_ONLY_PATH_RE.test(low) ? "gm_only" : "player";
        pushEntry({
          title: `${humanizePathLabel(filePath)} — Coria Hub`,
          source,
          category: source,
          path: filePath,
          folder: filePath.split("/").slice(1, -1).join(" / "),
          tags: ["coria-hub", ...(isGroup ? ["group"] : []), ...(isHandout ? ["handout"] : []), ...inferTagsFromPath(filePath)],
          excerpt: "",
          visibility: vis,
          priority: isGroup ? 98 : isHandout ? 90 : 75
        });
      }
    } catch (_e) {}

    // 3. Journals & Handouts (`game.journal`) — image pages, embedded `<img>`, and text lore excerpts
    let textOnlyCount = 0;
    for (const journal of game.journal || []) {
      if (!journal) continue;
      const folderName = journal.folder?.name ? String(journal.folder.name).trim() : "";
      const journalVisible = isDocPlayerVisible(journal);
      const pages = Array.from(journal.pages || []);
      let journalHadImage = false;
      const journalTextParts = [];

      for (const page of pages) {
        if (!page) continue;
        const pageVisible = isDocPlayerVisible(page, journal);
        const vis = pageVisible ? "player" : "gm_only";
        if (playerOnly && vis !== "player") continue;

        const pageTitle = page.name && page.name !== journal.name ? `${journal.name} — ${page.name}` : journal.name;
        const pageExcerpt = stripHtmlShort(page.text?.content || page.image?.caption || "", 340);
        if (pageExcerpt && journalTextParts.length < 2) journalTextParts.push(pageExcerpt);

        if (page.type === "image" && page.src) {
          const norm = normalizeAssetPath(page.src);
          if (norm) {
            journalHadImage = true;
            pushEntry({
              title: pageTitle,
              source: "journal",
              category: "handout-image",
              path: norm,
              folder: folderName || "Journals & Handouts",
              tags: ["journal", "handout", ...inferTagsFromPath(norm), ...(folderName ? [folderName.toLowerCase()] : [])],
              excerpt: pageExcerpt,
              visibility: vis,
              priority: 85
            });
          }
        }

        if (page.text?.content && String(page.text.content).includes("<img")) {
          for (const imgPath of extractImgSrcsFromHtml(page.text.content)) {
            journalHadImage = true;
            pushEntry({
              title: pageTitle,
              source: "journal",
              category: "journal-embedded-image",
              path: imgPath,
              folder: folderName || "Journals & Handouts",
              tags: ["journal", "handout", ...inferTagsFromPath(imgPath), ...(folderName ? [folderName.toLowerCase()] : [])],
              excerpt: pageExcerpt,
              visibility: vis,
              priority: 82
            });
          }
        }
      }

      if (!journalHadImage && journalTextParts.length > 0 && textOnlyCount < 120) {
        const vis = journalVisible ? "player" : "gm_only";
        if (!playerOnly || vis === "player") {
          textOnlyCount++;
          pushEntry({
            title: journal.name,
            source: "journal-text",
            category: "journal-lore",
            path: "",
            folder: folderName || "Journals & Handouts",
            tags: ["journal", "lore", ...(folderName ? [folderName.toLowerCase()] : [])],
            excerpt: journalTextParts.join(" ").slice(0, 380),
            visibility: vis,
            priority: 45
          });
        }
      }
    }

    // 4. Actors & Group Sheets (`game.actors`) — strictly excludes `*_Backup` / `*_Bakcup`!
    for (const actor of game.actors || []) {
      if (!actor || isIgnoredBackupActor(actor)) continue;
      const isPartyOrGroup = actor.type === "character" || actor.type === "group" || Boolean(resolveCharacterKey(actor));
      const vis = isPartyOrGroup || isDocPlayerVisible(actor) ? "player" : "gm_only";
      if (playerOnly && vis !== "player") continue;

      const bioHtml = actor.system?.details?.biography?.value || "";
      const bioExcerpt = stripHtmlShort(bioHtml, 300);
      const actorFolder = actor.folder?.name ? String(actor.folder.name).trim() : actor.type === "character" ? "Personagens" : "NPCs & Criaturas";

      // Check `actor.flags["coria-hub"]` first (high-res Group portraits!)
      if (actor.flags?.["coria-hub"]) {
        scanCoriaHubObject(actor.flags["coria-hub"], `${actor.name} (Coria Hub Group)`, 0, vis);
      }

      const mainImg = normalizeAssetPath(actor.img);
      if (mainImg) {
        pushEntry({
          title: `${actor.name} (${actor.type === "character" ? "Personagem" : actor.type === "group" ? "Grupo" : "Ator"})`,
          source: "actor",
          category: `actor-${actor.type || "npc"}`,
          path: mainImg,
          folder: actorFolder,
          tags: ["actor", actor.type || "npc", ...inferTagsFromPath(mainImg)],
          excerpt: bioExcerpt,
          visibility: vis,
          priority: isPartyOrGroup ? 78 : 55
        });
      }

      for (const bioImg of extractImgSrcsFromHtml(bioHtml)) {
        pushEntry({
          title: `${actor.name} — Arte da Biografia`,
          source: "actor",
          category: "actor-bio-image",
          path: bioImg,
          folder: actorFolder,
          tags: ["actor", "bio", ...inferTagsFromPath(bioImg)],
          excerpt: bioExcerpt,
          visibility: vis,
          priority: isPartyOrGroup ? 84 : 58
        });
      }
    }

    // 5. Compendiums (`game.packs`) — prioritize custom/campaign/world/coria packs (skip massive generic dnd5e SRD packs)
    let compendiumEntries = 0;
    const isPackPlayerVisible = pack => {
      if (playerOnly) return Boolean(pack?.visible);
      if (!pack) return false;
      const pOwn = pack.ownership?.PLAYER;
      if (typeof pOwn === "string") {
        return ["LIMITED", "OBSERVER", "OWNER"].includes(pOwn.toUpperCase());
      }
      if (Number.isFinite(Number(pOwn))) {
        return Number(pOwn) >= 1;
      }
      return !pack.private;
    };

    for (const pack of game.packs || []) {
      if (!pack || compendiumEntries >= 220) break;
      const docName = String(pack.documentName || "");
      if (!["JournalEntry", "Actor", "Item", "Scene"].includes(docName)) continue;
      const pkgName = String(pack.metadata?.packageName || "").toLowerCase();
      // Skip giant stock SRD/system/animation compendiums to keep visual index crisp and campaign-relevant
      if (["dnd5e", "jb2a_dnd5e", "jb2a_patreon", "autoanimations", "dnd5e-animations"].includes(pkgName)) {
        continue;
      }
      const vis = isPackPlayerVisible(pack) ? "player" : "gm_only";
      if (playerOnly && vis !== "player") continue;

      const packLabel = String(pack.title || pack.metadata?.label || pack.collection).trim();
      try {
        const idx = await pack.getIndex({ fields: ["img", "name", "type"] });
        const idxArr = Array.from(idx || []);
        for (const item of idxArr.slice(0, 80)) {
          if (compendiumEntries >= 220) break;
          const imgPath = normalizeAssetPath(item?.img);
          if (!imgPath) continue;
          compendiumEntries++;
          pushEntry({
            title: `${item.name || "Entrada"} — ${packLabel}`,
            source: "compendium",
            category: `compendium-${docName.toLowerCase()}`,
            path: imgPath,
            folder: `Compendium / ${packLabel}`,
            tags: ["compendium", docName.toLowerCase(), pkgName, ...inferTagsFromPath(imgPath)],
            excerpt: "",
            visibility: vis,
            priority: 65
          });
        }

        // For lightweight campaign JournalEntry compendiums (<= 25 entries), also extract page images & excerpts
        if (docName === "JournalEntry" && idxArr.length > 0 && idxArr.length <= 25 && compendiumEntries < 220) {
          const docs = await pack.getDocuments().catch(() => []);
          for (const jDoc of docs || []) {
            for (const page of jDoc.pages || []) {
              if (compendiumEntries >= 220) break;
              const excerpt = stripHtmlShort(page.text?.content || page.image?.caption || "", 260);
              const imgs = [];
              if (page.type === "image" && page.src) {
                const n = normalizeAssetPath(page.src);
                if (n) imgs.push(n);
              }
              if (page.text?.content && String(page.text.content).includes("<img")) {
                imgs.push(...extractImgSrcsFromHtml(page.text.content));
              }
              for (const imgPath of imgs) {
                compendiumEntries++;
                pushEntry({
                  title: `${jDoc.name}${page.name && page.name !== jDoc.name ? ` — ${page.name}` : ""} (${packLabel})`,
                  source: "compendium",
                  category: "compendium-journal",
                  path: imgPath,
                  folder: `Compendium / ${packLabel}`,
                  tags: ["compendium", "journal", "handout", pkgName, ...inferTagsFromPath(imgPath)],
                  excerpt,
                  visibility: vis,
                  priority: 74
                });
              }
            }
          }
        }
      } catch (_e) {}
    }

    // 6. Scenes (`game.scenes`) — active / navigable battlemaps
    for (const scene of game.scenes || []) {
      if (!scene) continue;
      const vis = scene.active || scene.navigation || isDocPlayerVisible(scene) ? "player" : "gm_only";
      if (playerOnly && vis !== "player") continue;
      const bg = normalizeAssetPath(scene.background?.src || scene.thumb);
      if (!bg) continue;
      pushEntry({
        title: `${scene.name} (Cena / Mapa)`,
        source: "scene",
        category: "scene-map",
        path: bg,
        folder: scene.folder?.name ? String(scene.folder.name).trim() : "Cenas",
        tags: ["scene", "map", "battlemap", ...inferTagsFromPath(bg)],
        excerpt: "",
        visibility: vis,
        priority: 48
      });
    }

    // 7. World-uploaded assets (`worlds/<worldId>`) for GM only — unreferenced raw files remain strictly `gm_only`!
    if (game.user?.isGM && !playerOnly && game.world?.id) {
      try {
        const worldFiles = await browseImagesRecursive(`worlds/${game.world.id}`, {
          maxDepth: 3,
          maxFiles: 180,
          skipDirs: ["data", "packs", "backups", ".git"]
        });
        for (const filePath of worldFiles) {
          const alreadyPlayerVisible = playerVisiblePaths.has(filePath.toLowerCase());
          pushEntry({
            title: humanizePathLabel(filePath),
            source: "world-asset",
            category: "world-image",
            path: filePath,
            folder: filePath.split("/").slice(2, -1).join(" / ") || "World Assets",
            tags: ["world", ...inferTagsFromPath(filePath)],
            excerpt: "",
            visibility: alreadyPlayerVisible ? "player" : "gm_only",
            priority: 35
          });
        }
      } catch (_e) {}
    }

    return entries;
  }

  /**
   * Push the read-only Foundry VTT Visual Index to Coria Workshop (`POST /api/worlds/:worldId/visual-index`)
   * so Pedro Parado and the Concept/VFX Artist agents can inspect live Handouts, Journals, Compendiums,
   * and high-res `coria-hub` Group menu art directly from the Oracle Cloud VM.
   */
  static async syncFoundryVisualIndex({ silent = true, playerOnly = false } = {}) {
    const effectivePlayerOnly = Boolean(playerOnly || !game.user?.isGM);
    const probe = await this.resolveReachableBaseUrl({ force: false });
    const baseUrl = probe.ok ? probe.url : getConfiguredWorkshopUrl();
    const syncToken = game.user?.isGM ? getWorkshopSyncToken() : "";
    const rawSyncWorldId = String(game.world?.id || "").trim().toLowerCase();
    const worldId =
      !rawSyncWorldId || rawSyncWorldId === "gutaum-hub" || rawSyncWorldId === "campanha-sla-um-nome-ai"
        ? "campanha-sla-um-nome-ai"
        : game.world.id;
    const worldTitle =
      worldId === "campanha-sla-um-nome-ai"
        ? "Legend of Coria: Rise of the Arcane Echoes"
        : game.world?.title || worldId;

    try {
      const entries = await this.buildFoundryVisualIndex({ playerOnly: effectivePlayerOnly });
      const headers = { "Content-Type": "application/json" };
      if (syncToken) headers["X-Workshop-Sync-Token"] = syncToken;

      const res = await fetch(`${baseUrl}/api/worlds/${encodeURIComponent(worldId)}/visual-index`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          worldTitle,
          syncedBy: game.user?.name || (effectivePlayerOnly ? "Maintainer" : "Gamemaster"),
          playerOnly: effectivePlayerOnly,
          entries
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      if (!silent) {
        ui.notifications?.info?.(
          `[Coria Workshop] Índice visual do Foundry sincronizado (${data.totalEntries || entries.length} itens, ${data.playerEntries || 0} visíveis aos jogadores)!`
        );
      }
      return data;
    } catch (err) {
      if (!silent) {
        ui.notifications?.warn?.(`[Coria Workshop] Falha ao sincronizar índice visual do Foundry: ${err.message}`);
      }
      console.warn("[Altarion & Aitusa] Foundry visual index sync failed:", err?.message || err);
      return null;
    }
  }
}

globalThis.CoriaWorkshopBridge = CoriaWorkshopBridge;
