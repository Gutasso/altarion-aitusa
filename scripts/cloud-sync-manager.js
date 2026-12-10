/**
 * CoriaCloudSyncManager — Foundry VTT v13 Cloud Integration for Coria Workshop (`coriaworkshop.com`)
 *
 * Exclusively inside `altarion-aitusa` (never touches Foundry core or third-party modules):
 *  1. Detects when Foundry VTT is running on the Coria Cloud Host (`coriaworkshop.com/coria-foundry/...`).
 *  2. Registers native Foundry V13 Esc Menu (`MainMenu.ITEMS`) actions:
 *     - "Fechar Clone e Abrir Mesa Oficial" (Clone mode, Albedo & Altarion only)
 *     - "Fechar Mesa Oficial e Abrir Clone" (Official mode, Albedo & Altarion — even when Altarion is a Player!)
 *     - "Sincronizar Clone com Mesa Oficial" (Clone mode, ALL authenticated users)
 *     - "Patch Notes — Altarion & Aitusa" (ALL users, Cloud & Local)
 *     - "Voltar para Coria Workshop" (ALL users, Cloud mode)
 *     - Hides Foundry's blocked "Return to Setup" item in Cloud mode so nobody hits a 403.
 *  3. Injects a draggable floating button (`#coria-cloud-sync-floating-btn`) in Clone mode (`gutaum-hub`)
 *     visible to ALL users, with out-of-sync indicator badge and confirmation DialogV2.
 *  4. Broadcasts smooth fullscreen transition overlays via Foundry socket before world switches/syncs
 *     so all connected players auto-reconnect seamlessly via `/coria-foundry-testes` SSO.
 */

import { createV2Dialog } from "./dialog-v2.js";
import { CoriaModuleUpdater } from "./module-updater.js";

const MODULE_ID = "altarion-aitusa";
const SOCKET_CHANNEL = `module.${MODULE_ID}`;
const ENTRY_URL = "/coria-foundry-testes";
const OFFICIAL_WORLD_ID = "campanha-sla-um-nome-ai";
const CLONE_WORLD_ID = "gutaum-hub";

function normalizeName(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function escapeHtml(str) {
  if (foundry?.utils?.escapeHTML) return foundry.utils.escapeHTML(String(str ?? ""));
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDatePtBr(isoStr) {
  if (!isoStr) return "Nunca";
  try {
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return String(isoStr);
    return dt.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch (_e) {
    return String(isoStr);
  }
}

export class CoriaCloudSyncManager {
  static _initialized = false;
  static _menuRegistered = false;
  static _socketBound = false;
  static _pollTimer = null;
  static _status = null;
  static _cloudDetected = null;
  static _transitionOverlayEl = null;

  /**
   * Detect whether this Foundry client is running inside the Coria Cloud Gateway (`coriaworkshop.com`).
   */
  static isCloudHosted() {
    if (this._cloudDetected === true) return true;
    try {
      const host = String(window.location?.hostname || "").toLowerCase();
      const path = String(window.location?.pathname || "").toLowerCase();
      if (host === "coriaworkshop.com" || host === "www.coriaworkshop.com" || host === "mesa.coriaworkshop.com") return true;
      if (path.startsWith("/coria-foundry")) return true;
    } catch (_e) {
      // ignore
    }
    return Boolean(this._status?.configured && this._status?.online);
  }

  static isCloneMode() {
    if (this._status?.activeMode === "clone") return true;
    if (this._status?.activeMode === "official") return false;
    const worldId = String(game?.world?.id || "").trim().toLowerCase();
    if (worldId === CLONE_WORLD_ID) return true;
    if (worldId === OFFICIAL_WORLD_ID) return false;
    return Boolean(game?.world?.flags?.[MODULE_ID]?.isCoriaClone);
  }

  static isOfficialMode() {
    if (this._status?.activeMode === "official") return true;
    if (this._status?.activeMode === "clone") return false;
    const worldId = String(game?.world?.id || "").trim().toLowerCase();
    return worldId === OFFICIAL_WORLD_ID;
  }

  /**
   * True ONLY for Albedo (GM) and Altarion (even in Official mode where Altarion is a normal Player).
   * Server-side `/api/foundry/switch` enforces the exact same rule via Workshop session cookie.
   */
  static canSwitchWorld() {
    if (typeof this._status?.canSwitchWorld === "boolean") {
      return this._status.canSwitchWorld;
    }
    if (game?.user?.isGM) return true;
    const uName = normalizeName(game?.user?.name || "");
    return (
      uName === "altarion" ||
      uName.startsWith("altarion ") ||
      uName === "albedo" ||
      uName.startsWith("albedo ")
    );
  }

  static init() {
    if (this._initialized) return;
    this._initialized = true;
    globalThis.CoriaCloudSyncManager = this;

    // Register custom Esc Menu items as soon as MainMenu class is available
    Hooks.once("setup", () => this.registerMainMenuItems());
    Hooks.once("ready", async () => {
      this.registerMainMenuItems();
      this.bindSocketListener();

      if (this.isCloudHosted()) {
        await this.refreshCloudStatus({ silent: true });
        if (this.isCloneMode()) {
          this.injectCloneSyncFloatingButton();
        }
        this.startStatusPolling();
      }
    });

    // Style our custom Esc Menu items cleanly whenever Foundry renders the MainMenu dialog
    Hooks.on("renderMainMenu", (_app, htmlOrEl) => {
      const root = htmlOrEl instanceof HTMLElement ? htmlOrEl : htmlOrEl?.[0] || document.getElementById("menu");
      if (!root) return;
      this.decorateMainMenuElement(root);
    });
  }

  static registerMainMenuItems() {
    if (this._menuRegistered) return;
    const MainMenuCls = foundry?.applications?.ui?.MainMenu;
    if (!MainMenuCls?.ITEMS) return;
    this._menuRegistered = true;

    // Hide Foundry's blocked "Return to Setup" item ONLY when running behind Coria Cloud Gateway
    if (MainMenuCls.ITEMS.world && !MainMenuCls.ITEMS.world._coriaCloudWrapped) {
      const origEnabled = MainMenuCls.ITEMS.world.enabled;
      MainMenuCls.ITEMS.world._coriaCloudWrapped = true;
      MainMenuCls.ITEMS.world.enabled = () => {
        if (CoriaCloudSyncManager.isCloudHosted()) return false;
        return typeof origEnabled === "function" ? origEnabled() : Boolean(origEnabled);
      };
    }

    // 1. Clone -> Official (Albedo & Altarion only)
    MainMenuCls.ITEMS.coriaSwitchToOfficial = {
      label: "ALTARION_AITUSA.CloudMenu.SwitchToOfficial",
      icon: '<i class="fa-solid fa-crown"></i>',
      enabled: () => CoriaCloudSyncManager.isCloudHosted() && CoriaCloudSyncManager.isCloneMode() && CoriaCloudSyncManager.canSwitchWorld(),
      onClick: function () {
        this.close();
        CoriaCloudSyncManager.openSwitchWorldDialog("official");
      }
    };

    // 2. Official -> Clone (Albedo & Altarion — including when Altarion is a normal Player!)
    MainMenuCls.ITEMS.coriaSwitchToClone = {
      label: "ALTARION_AITUSA.CloudMenu.SwitchToClone",
      icon: '<i class="fa-solid fa-flask"></i>',
      enabled: () => CoriaCloudSyncManager.isCloudHosted() && CoriaCloudSyncManager.isOfficialMode() && CoriaCloudSyncManager.canSwitchWorld(),
      onClick: function () {
        this.close();
        CoriaCloudSyncManager.openSwitchWorldDialog("clone");
      }
    };

    // 3. Sync Clone with Official (Clone mode — ALL authenticated users)
    MainMenuCls.ITEMS.coriaSyncClone = {
      label: "ALTARION_AITUSA.CloudMenu.SyncClone",
      icon: '<i class="fa-solid fa-arrows-rotate"></i>',
      enabled: () => CoriaCloudSyncManager.isCloudHosted() && CoriaCloudSyncManager.isCloneMode(),
      onClick: function () {
        this.close();
        CoriaCloudSyncManager.openCloneSyncDialog();
      }
    };

    // 4. Patch Notes Viewer (ALL users, Cloud & Local)
    MainMenuCls.ITEMS.coriaPatchNotes = {
      label: "ALTARION_AITUSA.CloudMenu.PatchNotes",
      icon: '<i class="fa-solid fa-scroll"></i>',
      enabled: true,
      onClick: function () {
        this.close();
        CoriaModuleUpdater.openPatchNotesDialog();
      }
    };

    // 5. Open Coria Workshop tab (Cloud mode — ALL users)
    MainMenuCls.ITEMS.coriaOpenWorkshop = {
      label: "ALTARION_AITUSA.CloudMenu.BackToWorkshop",
      icon: '<i class="fa-solid fa-wand-magic-sparkles"></i>',
      enabled: () => CoriaCloudSyncManager.isCloudHosted(),
      onClick: function () {
        this.close();
        window.open("https://coriaworkshop.com/", "_blank", "noopener");
      }
    };
  }

  static decorateMainMenuElement(root) {
    const map = [
      ["coriaSwitchToOfficial", "coria-menu-item-official"],
      ["coriaSwitchToClone", "coria-menu-item-clone"],
      ["coriaSyncClone", "coria-menu-item-sync"],
      ["coriaPatchNotes", "coria-menu-item-notes"],
      ["coriaOpenWorkshop", "coria-menu-item-workshop"]
    ];
    for (const [key, cls] of map) {
      const btn =
        root.querySelector(`[data-menu-item="${key}"] button`) ||
        root.querySelector(`[data-menu-item="${key}"]`) ||
        root.querySelector(`[data-item="${key}"]`) ||
        root.querySelector(`button[data-key="${key}"]`);
      if (btn) btn.classList.add("coria-cloud-menu-item", cls);
    }
  }

  static bindSocketListener() {
    if (this._socketBound || !game?.socket) return;
    this._socketBound = true;

    game.socket.on(SOCKET_CHANNEL, payload => {
      if (!payload || payload.type !== "coriaCloudTransition") return;
      if (!this.isCloudHosted()) return;
      this.showTransitionOverlay({
        badge: payload.badge || "Coria Foundry Cloud",
        title: payload.title || "Atualizando Mesa Foundry...",
        subtitle: payload.subtitle || "Aguarde alguns segundos — você será reconectado automaticamente.",
        autoRedirectMs: Number(payload.autoRedirectMs ?? 2200),
        targetUrl: payload.targetUrl || ENTRY_URL
      });
    });
  }

  static broadcastTransition({ badge, title, subtitle, autoRedirectMs = 2200, targetUrl = ENTRY_URL } = {}) {
    try {
      game?.socket?.emit?.(SOCKET_CHANNEL, {
        type: "coriaCloudTransition",
        badge,
        title,
        subtitle,
        autoRedirectMs,
        targetUrl,
        requestedBy: game?.user?.name || ""
      });
    } catch (_e) {
      // ignore socket errors
    }
  }

  static async refreshCloudStatus({ silent = true } = {}) {
    try {
      const res = await fetch("/api/foundry/status", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      if (data && typeof data === "object") {
        this._status = data;
        if (data.configured) this._cloudDetected = true;
        this.updateFloatingButtonBadge();
        if (this.isCloneMode() && !document.getElementById("coria-cloud-sync-floating-btn")) {
          this.injectCloneSyncFloatingButton();
        }
      }
      return data;
    } catch (err) {
      if (!silent) {
        console.warn("[Altarion & Aitusa] Cloud status check failed:", err);
      }
      return null;
    }
  }

  static startStatusPolling() {
    if (this._pollTimer) return;
    this._pollTimer = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      this.refreshCloudStatus({ silent: true });
    }, 45000);
  }

  static injectCloneSyncFloatingButton() {
    if (document.getElementById("coria-cloud-sync-floating-btn")) return;
    if (!this.isCloudHosted() || !this.isCloneMode()) return;

    const btn = document.createElement("div");
    btn.id = "coria-cloud-sync-floating-btn";
    btn.title = "Sincronizar Clone com a Mesa Oficial — clique para verificar ou atualizar";
    btn.innerHTML = `
      <i class="fas fa-sync-alt"></i>
      <span class="coria-cloud-sync-badge" aria-hidden="true"></span>
    `;
    btn.addEventListener("click", () => this.openCloneSyncDialog());
    document.body.appendChild(btn);
    globalThis.CoriaMakeFloatingButtonDraggable?.(btn, "coria-cloud-sync");
    this.updateFloatingButtonBadge();
  }

  static updateFloatingButtonBadge() {
    const btn = document.getElementById("coria-cloud-sync-floating-btn");
    if (!btn) return;
    const outOfSync = Boolean(this._status?.cloneOutOfSync);
    btn.classList.toggle("is-out-of-sync", outOfSync);
    btn.title = outOfSync
      ? "A Mesa Oficial tem alterações mais recentes! Clique para sincronizar o Clone."
      : "Sincronizar Clone com a Mesa Oficial — clique para verificar ou resetar testes";
  }

  static showTransitionOverlay({
    badge = "Coria Foundry Cloud",
    title = "Preparando Mesa Foundry...",
    subtitle = "Aguarde alguns segundos — você será redirecionado automaticamente assim que o servidor voltar.",
    autoRedirectMs = 0,
    targetUrl = ENTRY_URL
  } = {}) {
    this.hideTransitionOverlay();
    const overlay = document.createElement("div");
    overlay.id = "coria-cloud-transition-overlay";
    overlay.innerHTML = `
      <div class="coria-cloud-transition-card">
        <div class="coria-cloud-transition-badge">${escapeHtml(badge)}</div>
        <div class="coria-cloud-transition-spinner"></div>
        <h2>${escapeHtml(title)}</h2>
        <p>${escapeHtml(subtitle)}</p>
      </div>
    `;
    document.body.appendChild(overlay);
    this._transitionOverlayEl = overlay;

    if (autoRedirectMs > 0) {
      setTimeout(() => {
        window.location.replace(targetUrl);
      }, autoRedirectMs);
    }
  }

  static hideTransitionOverlay() {
    const el = this._transitionOverlayEl || document.getElementById("coria-cloud-transition-overlay");
    if (el) el.remove();
    this._transitionOverlayEl = null;
  }

  static async performHardRedirectToEntry(targetUrl = ENTRY_URL) {
    try {
      if (typeof caches !== "undefined" && typeof caches.keys === "function") {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k).catch(() => {})));
      }
    } catch (_e) {
      // ignore Cache API errors
    }
    const sep = targetUrl.includes("?") ? "&" : "?";
    window.location.replace(`${targetUrl}${sep}_coriaSync=${Date.now()}`);
  }

  /**
   * Confirmation DialogV2 for syncing the Clone (`gutaum-hub`) with the Official Campaign.
   * Available to ALL authenticated users when Clone mode is active.
   */
  static async openCloneSyncDialog() {
    if (!this.isCloudHosted()) {
      ui.notifications?.warn?.("A sincronização em nuvem só está disponível no servidor Coria Cloud.");
      return;
    }

    const st = (await this.refreshCloudStatus({ silent: true })) || this._status || {};
    if (st.activeMode === "official") {
      ui.notifications?.warn?.(
        "A Mesa Oficial está ativa no momento. A sincronização do Clone só é permitida enquanto o Clone estiver aberto."
      );
      return;
    }

    const outOfSync = Boolean(st.cloneOutOfSync);
    const modVer = st.altarionModule?.version ? `v${st.altarionModule.version}` : "mais recente";
    const lastSyncStr = formatDatePtBr(st.lastCloneSyncAt);
    const forceCheckboxId = `coria-force-sync-${foundry.utils.randomID()}`;

    const statusBannerHtml = outOfSync
      ? `<div style="display:flex; align-items:center; gap:10px; padding:10px 12px; border-radius:8px; background:rgba(120, 53, 15, 0.35); border:1px solid rgba(251, 191, 36, 0.55); margin-bottom:10px;">
           <i class="fas fa-exclamation-circle" style="font-size:1.35rem; color:#fbbf24;"></i>
           <div style="font-size:0.84rem; color:#fef3c7;">
             <strong>Alterações detectadas na Mesa Oficial!</strong><br>
             A Mesa Oficial mudou desde o último sync do Clone.
           </div>
         </div>`
      : `<div style="display:flex; align-items:center; gap:10px; padding:10px 12px; border-radius:8px; background:rgba(20, 83, 45, 0.35); border:1px solid rgba(74, 222, 128, 0.45); margin-bottom:10px;">
           <i class="fas fa-check-circle" style="font-size:1.35rem; color:#4ade80;"></i>
           <div style="font-size:0.84rem; color:#dcfce7;">
             <strong>Clone alinhado com a última Mesa Oficial.</strong><br>
             Você ainda pode verificar atualizações do módulo ou forçar um reset completo do Clone.
           </div>
         </div>`;

    const content = `
      <div style="padding:4px 2px; color:#f1f5f9; font-size:0.86rem; line-height:1.5;">
        ${statusBannerHtml}
        <p style="margin:0 0 10px;">
          Deseja verificar e sincronizar a <strong>Mesa Clone</strong> com o estado atual da <strong>Mesa Oficial</strong>?
        </p>
        <div style="background:rgba(15, 23, 42, 0.72); border:1px solid rgba(148, 163, 184, 0.25); border-radius:7px; padding:9px 11px; font-size:0.8rem; color:#cbd5e1; margin-bottom:10px;">
          <div><strong>Última sincronização:</strong> ${escapeHtml(lastSyncStr)}${st.lastCloneSyncBy ? ` (por ${escapeHtml(st.lastCloneSyncBy)})` : ""}</div>
          <div><strong>Módulo altarion-aitusa:</strong> ${escapeHtml(modVer)}</div>
          <div style="margin-top:4px; color:#94a3b8;">
            • Se houver mudanças na Mesa Oficial ou novo patch do módulo, o Clone será reiniciado (~10s) e recarregará automaticamente.<br>
            • A Mesa Oficial <strong>nunca</strong> é alterada por esta ação.
          </div>
        </div>
        <label for="${forceCheckboxId}" style="display:flex; align-items:flex-start; gap:8px; cursor:pointer; font-size:0.81rem; color:#e2e8f0; background:rgba(30, 41, 59, 0.55); border:1px solid rgba(56, 189, 248, 0.3); border-radius:6px; padding:8px 10px;">
          <input type="checkbox" id="${forceCheckboxId}" style="margin-top:2px;" />
          <span>
            <strong>Forçar re-sincronização completa</strong><br>
            <span style="color:#94a3b8; font-size:0.76rem;">Sobrescreve quaisquer testes feitos no Clone com uma cópia limpa da Mesa Oficial, mesmo que a Oficial não tenha mudado.</span>
          </span>
        </label>
      </div>
    `;

    const dlg = createV2Dialog(
      {
        title: "Sincronizar Clone com Mesa Oficial",
        content,
        buttons: {
          confirm: {
            icon: '<i class="fas fa-sync-alt"></i>',
            label: "Verificar / Sincronizar",
            default: true,
            callback: async rootEl => {
              const forceChecked = Boolean(rootEl?.querySelector(`#${forceCheckboxId}`)?.checked);
              await this.executeCloneSync({ force: forceChecked });
            }
          },
          cancel: {
            icon: '<i class="fas fa-times"></i>',
            label: "Cancelar"
          }
        },
        default: "confirm"
      },
      { width: 500 }
    );
    await dlg.render(true);
  }

  static async executeCloneSync({ force = false } = {}) {
    this.showTransitionOverlay({
      badge: "Sincronizando Clone",
      title: force ? "Resetando e sincronizando Mesa Clone..." : "Verificando sincronização com a Mesa Oficial...",
      subtitle: "Verificando mudanças na Mesa Oficial e atualizações do módulo altarion-aitusa..."
    });

    if (force || this._status?.cloneOutOfSync) {
      this.broadcastTransition({
        badge: "Sincronizando Clone",
        title: "A Mesa Clone está sendo sincronizada com a Mesa Oficial",
        subtitle: `${game?.user?.name || "Um jogador"} iniciou a sincronização. Reconectando automaticamente...`,
        autoRedirectMs: 2500
      });
    }

    try {
      const res = await fetch("/api/foundry/sync-clone", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ force: Boolean(force) })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        this.hideTransitionOverlay();
        ui.notifications?.error?.(data?.error || `Falha ao sincronizar o Clone (HTTP ${res.status}).`);
        return;
      }

      if (data.alreadyUpToDate && !data.synced) {
        this.hideTransitionOverlay();
        await this.refreshCloudStatus({ silent: true });
        ui.notifications?.info?.(
          "O Clone já está 100% sincronizado com a Mesa Oficial e com o módulo altarion-aitusa na última versão!"
        );
        return;
      }

      this.broadcastTransition({
        badge: "Clone Atualizado",
        title: "Sincronização concluída — recarregando...",
        subtitle: "Entrando novamente na Mesa Clone com os dados e scripts mais recentes.",
        autoRedirectMs: 1200
      });
      await this.performHardRedirectToEntry(ENTRY_URL);
    } catch (_err) {
      // Network interruption is expected if Foundry restarted mid-request -> redirect to auto-polling entry page!
      await this.performHardRedirectToEntry(ENTRY_URL);
    }
  }

  /**
   * Confirmation DialogV2 for switching between Official Campaign and Clone (Albedo & Altarion only).
   */
  static async openSwitchWorldDialog(targetMode) {
    if (!this.isCloudHosted()) {
      ui.notifications?.warn?.("Alternância de mesa disponível apenas no servidor Coria Cloud.");
      return;
    }

    const st = (await this.refreshCloudStatus({ silent: true })) || this._status || {};
    if (st.canSwitchWorld === false || !this.canSwitchWorld()) {
      ui.notifications?.warn?.("Apenas Albedo (Mestre) e Altarion podem alternar entre Mesa Oficial e Clone.");
      return;
    }

    const goingOfficial = targetMode === "official";
    const title = goingOfficial
      ? "Fechar Clone e Abrir Mesa Oficial"
      : "Fechar Mesa Oficial e Abrir Clone";

    const content = goingOfficial
      ? `
        <div style="padding:4px 2px; color:#f1f5f9; font-size:0.86rem; line-height:1.5;">
          <div style="display:flex; align-items:center; gap:10px; padding:10px 12px; border-radius:8px; background:rgba(120, 53, 15, 0.38); border:1px solid rgba(234, 179, 8, 0.55); margin-bottom:10px;">
            <i class="fas fa-crown" style="font-size:1.4rem; color:#facc15;"></i>
            <div>
              <strong style="color:#fef08a;">Entrar em Modo Sessão Oficial</strong><br>
              <span style="font-size:0.8rem; color:#fde68a;">Legend of Coria: Rise of the Arcane Echoes</span>
            </div>
          </div>
          <p style="margin:0 0 8px;">Ao confirmar, o servidor na nuvem executará automaticamente:</p>
          <ul style="margin:0 0 10px 18px; padding:0; color:#cbd5e1; font-size:0.82rem;">
            <li>Encerramento limpo da <strong>Mesa Clone</strong> (respeitando a licença única);</li>
            <li>Atualização automática do módulo <strong>altarion-aitusa</strong> para a última versão;</li>
            <li>Abertura da <strong>Mesa Oficial</strong> com SSO (Albedo como Gamemaster; Altarion, Kyrion, Parva e Flinn como jogadores);</li>
            <li>Redirecionamento automático de todos os participantes conectados.</li>
          </ul>
        </div>
      `
      : `
        <div style="padding:4px 2px; color:#f1f5f9; font-size:0.86rem; line-height:1.5;">
          <div style="display:flex; align-items:center; gap:10px; padding:10px 12px; border-radius:8px; background:rgba(30, 58, 138, 0.42); border:1px solid rgba(56, 189, 248, 0.55); margin-bottom:10px;">
            <i class="fas fa-flask" style="font-size:1.4rem; color:#38bdf8;"></i>
            <div>
              <strong style="color:#bae6fd;">Encerrar Sessão Oficial e Reabrir Clone</strong><br>
              <span style="font-size:0.8rem; color:#e0f2fe;">Backup automático + Clone 100% atualizado</span>
            </div>
          </div>
          <p style="margin:0 0 8px;">Ao confirmar, o servidor na nuvem executará automaticamente:</p>
          <ul style="margin:0 0 10px 18px; padding:0; color:#cbd5e1; font-size:0.82rem;">
            <li>Encerramento seguro da <strong>Mesa Oficial</strong> (gravando todos os dados da sessão no disco);</li>
            <li>Backup diferencial automático da Mesa Oficial no <strong>Cloudflare R2</strong>;</li>
            <li>Atualização automática do módulo <strong>altarion-aitusa</strong> do GitHub;</li>
            <li>Re-sincronização completa do <strong>Clone</strong> com tudo que aconteceu na sessão de hoje;</li>
            <li>Abertura imediata da <strong>Mesa Clone</strong> (com Albedo e Altarion como GMs simultâneos).</li>
          </ul>
        </div>
      `;

    const dlg = createV2Dialog(
      {
        title,
        content,
        buttons: {
          confirm: {
            icon: goingOfficial ? '<i class="fas fa-crown"></i>' : '<i class="fas fa-flask"></i>',
            label: goingOfficial ? "Abrir Mesa Oficial" : "Fechar Oficial e Abrir Clone",
            default: true,
            callback: async () => {
              await this.executeSwitchWorld(targetMode);
            }
          },
          cancel: {
            icon: '<i class="fas fa-times"></i>',
            label: "Cancelar"
          }
        },
        default: "confirm"
      },
      { width: 520 }
    );
    await dlg.render(true);
  }

  static async executeSwitchWorld(targetMode) {
    const goingOfficial = targetMode === "official";
    const badge = goingOfficial ? "Abrindo Mesa Oficial" : "Salvando & Abrindo Clone";
    const title = goingOfficial
      ? "Fechando Clone e abrindo a Mesa Oficial..."
      : "Salvando backup da Mesa Oficial e sincronizando o Clone...";
    const subtitle = goingOfficial
      ? "Atualizando módulo altarion-aitusa e preparando a sessão oficial. Você entrará automaticamente!"
      : "Gravando backup seguro no Cloudflare R2, atualizando módulo e clonando a campanha. Aguarde alguns segundos!";

    this.broadcastTransition({ badge, title, subtitle, autoRedirectMs: 2500 });
    this.showTransitionOverlay({ badge, title, subtitle });

    try {
      const res = await fetch("/api/foundry/switch", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          targetMode,
          syncCloneOnExit: true,
          backupOnExit: true
        })
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        this.hideTransitionOverlay();
        ui.notifications?.error?.(data?.error || `Falha ao alternar mesa (HTTP ${res.status}).`);
        return;
      }
      await this.performHardRedirectToEntry(ENTRY_URL);
    } catch (_err) {
      // Expected when active Foundry instance stops during switch — auto-polling page completes login smoothly!
      await this.performHardRedirectToEntry(ENTRY_URL);
    }
  }
}

globalThis.CoriaCloudSyncManager = CoriaCloudSyncManager;
