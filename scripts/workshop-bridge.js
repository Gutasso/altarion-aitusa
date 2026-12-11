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
    } catch (_e) {
      // ignore if already registered
    }

    Hooks.once("ready", () => {
      this.injectFloatingButton();
      // Background non-blocking resolution so VFX cache knows immediately if localhost fallback is active
      this.resolveReachableBaseUrl({ force: true }).catch(() => {});

      // Active GM automatically keeps Coria Workshop in sync whenever party members level up,
      // gain/edit/delete items/spells/features, or change portraits/tokens!
      if (game.user?.isGM) {
        this._bindAutoPartySyncHooks();
        if (game.users?.activeGM?.id === game.user.id) {
          this.scheduleAutoWorldSync(6500);
        }
      }
    });
  }

  static _autoSyncTimer = null;
  static _autoSyncHooksBound = false;

  static scheduleAutoWorldSync(delayMs = 1800) {
    if (!game.user?.isGM) return;
    if (game.users?.activeGM && game.users.activeGM.id !== game.user.id) return;
    if (this._autoSyncTimer) clearTimeout(this._autoSyncTimer);
    this._autoSyncTimer = setTimeout(() => {
      this._autoSyncTimer = null;
      this.syncCurrentWorldToWorkshop({ silent: true }).catch(() => {});
    }, delayMs);
  }

  static _bindAutoPartySyncHooks() {
    if (this._autoSyncHooksBound) return;
    this._autoSyncHooksBound = true;

    const onPartyItemMutated = item => {
      try {
        if (!game.user?.isGM) return;
        const parentActor = item?.parent;
        if (!parentActor || !resolveCharacterKey(parentActor)) return;
        this.scheduleAutoWorldSync(1800);
      } catch (_e) {}
    };

    Hooks.on("createItem", onPartyItemMutated);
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
      onPartyItemMutated(item);
    });
    Hooks.on("deleteItem", onPartyItemMutated);

    Hooks.on("updateActor", (actor, changes) => {
      try {
        if (!game.user?.isGM || !actor || !resolveCharacterKey(actor)) return;
        const relevantChange =
          "name" in (changes || {}) ||
          "img" in (changes || {}) ||
          "prototypeToken" in (changes || {}) ||
          changes?.system?.details?.level !== undefined;
        if (!relevantChange) return;
        this.scheduleAutoWorldSync(2000);
      } catch (_e) {}
    });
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
    btn.title = "Coria Campaign Skill Workshop — Animações & Requerimentos";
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
      const res = await fetch(`${baseUrl}/api/worlds/${encodeURIComponent(worldId)}/sync`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({
          worldTitle,
          syncedBy: game.user?.name || "Gamemaster",
          actors: exportedActors,
          shadowHorde
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }

      if (!silent) {
        ui.notifications?.info?.(
          `[Coria Workshop] World "${worldId}" sincronizado com sucesso (${exportedActors.length} fichas ativas, backups excluídos)!`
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
}

globalThis.CoriaWorkshopBridge = CoriaWorkshopBridge;
