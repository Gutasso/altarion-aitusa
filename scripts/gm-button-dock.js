/**
 * CoriaGmButtonDock — GM-Only Expandable Floating Button Pouch ("Bolsa de Botões")
 *
 * Keeps the GM's canvas clean by consolidating all campaign floating buttons into a single
 * draggable pouch toggle that expands smoothly to the right:
 *  - Hover: expands to the right showing all floating buttons the GM has access to, and
 *    collapses automatically shortly after the cursor leaves the pouch + tray area.
 *  - Click: pins ("fixa") the tray open until clicked again to close/unpin.
 *  - Players (!game.user.isGM): untouched — they keep their 1-2 standalone floating buttons.
 */

const DOCK_WRAPPER_ID = "coria-gm-dock-wrapper";
const DOCK_TOGGLE_ID = "coria-gm-dock-toggle";
const DOCK_TRAY_ID = "coria-gm-dock-tray";

const DOCKABLE_BUTTON_ORDER = [
  "coria-hub-floating-btn",
  "coria-workshop-floating-btn",
  "coria-cloud-sync-floating-btn",
  "coria-plague-floating-btn",
  "coria-echoes-floating-btn",
  "flinn-portent-floating-btn",
  "kyrion-shadow-horde-floating-btn"
];

const DOCKABLE_ID_SET = new Set(DOCKABLE_BUTTON_ORDER);

export class CoriaGmButtonDock {
  static _initialized = false;
  static _observer = null;
  static _closeTimer = null;
  static _isPinned = false;

  static init() {
    if (this._initialized) return;
    this._initialized = true;
    globalThis.CoriaGmButtonDock = this;

    Hooks.once("ready", () => {
      if (!game.user?.isGM) return;
      this.mount();
      setTimeout(() => this.sweepButtons(), 350);
      setTimeout(() => this.sweepButtons(), 1400);
      setTimeout(() => this.sweepButtons(), 3500);
    });
  }

  static mount() {
    if (!game.user?.isGM || !document.body) return;
    if (document.getElementById(DOCK_WRAPPER_ID)) {
      this.sweepButtons();
      return;
    }

    const wrapper = document.createElement("div");
    wrapper.id = DOCK_WRAPPER_ID;
    wrapper.className = "coria-gm-dock-wrapper";

    const toggleBtn = document.createElement("button");
    toggleBtn.id = DOCK_TOGGLE_ID;
    toggleBtn.type = "button";
    toggleBtn.className = "coria-gm-dock-toggle";
    toggleBtn.title = "Bolsa de Botões do Mestre — Passe o mouse para expandir ou clique para fixar aberta";
    toggleBtn.setAttribute("aria-expanded", "false");
    toggleBtn.innerHTML = `
      <i class="fa-solid fa-briefcase coria-dock-main-ico"></i>
      <i class="fa-solid fa-chevron-right coria-dock-chev"></i>
      <span class="coria-dock-count" id="coria-gm-dock-count">0</span>
    `;

    const tray = document.createElement("div");
    tray.id = DOCK_TRAY_ID;
    tray.className = "coria-gm-dock-tray";

    wrapper.appendChild(toggleBtn);
    wrapper.appendChild(tray);
    document.body.appendChild(wrapper);

    // Make the whole pouch draggable via the main toggle handle, persisting GM's preferred screen spot
    if (typeof globalThis.CoriaMakeFloatingButtonDraggable === "function") {
      globalThis.CoriaMakeFloatingButtonDraggable(wrapper, "coria-gm-dock");
    }

    const openTray = () => {
      if (this._closeTimer) {
        clearTimeout(this._closeTimer);
        this._closeTimer = null;
      }
      wrapper.classList.add("is-open");
      toggleBtn.setAttribute("aria-expanded", "true");
    };

    const scheduleCloseTray = () => {
      if (this._isPinned) return;
      if (this._closeTimer) clearTimeout(this._closeTimer);
      this._closeTimer = setTimeout(() => {
        this._closeTimer = null;
        if (!this._isPinned) {
          wrapper.classList.remove("is-open");
          toggleBtn.setAttribute("aria-expanded", "false");
        }
      }, 220);
    };

    wrapper.addEventListener("mouseenter", openTray);
    wrapper.addEventListener("mouseleave", scheduleCloseTray);

    toggleBtn.addEventListener("click", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      this._isPinned = !this._isPinned;
      wrapper.classList.toggle("is-pinned", this._isPinned);
      if (this._isPinned) {
        openTray();
        toggleBtn.title = "Bolsa de Botões Fixada — Clique novamente para fechar";
      } else {
        if (this._closeTimer) {
          clearTimeout(this._closeTimer);
          this._closeTimer = null;
        }
        wrapper.classList.remove("is-open");
        toggleBtn.setAttribute("aria-expanded", "false");
        toggleBtn.title = "Bolsa de Botões do Mestre — Passe o mouse para expandir ou clique para fixar aberta";
      }
    });

    // Sweep existing floating buttons immediately and observe future late-mounted buttons
    this.sweepButtons();

    if (typeof MutationObserver === "function" && !this._observer) {
      this._observer = new MutationObserver(mutations => {
        let shouldSweep = false;
        for (const m of mutations) {
          for (const node of m.addedNodes || []) {
            if (!(node instanceof HTMLElement)) continue;
            if (DOCKABLE_ID_SET.has(node.id) || node.classList?.contains("coria-gm-dockable-btn")) {
              shouldSweep = true;
              break;
            }
          }
          if (shouldSweep) break;
        }
        if (shouldSweep) this.sweepButtons();
      });
      this._observer.observe(document.body, { childList: true });
    }
  }

  static _cleanDockedButtonPosition(btn) {
    btn.classList.add("coria-gm-docked-btn");
    btn.style.removeProperty("position");
    btn.style.removeProperty("left");
    btn.style.removeProperty("top");
    btn.style.removeProperty("right");
    btn.style.removeProperty("bottom");
    // Strip "(Arraste para mover)" suffix from tooltip when docked neatly inside the tray
    if (typeof btn.title === "string" && btn.title.includes("(Arraste para mover)")) {
      btn.title = btn.title.replace(/\s*\(Arraste para mover\)/g, "").trim();
    }
  }

  static sweepButtons() {
    if (!game.user?.isGM) return;
    const tray = document.getElementById(DOCK_TRAY_ID);
    const wrapper = document.getElementById(DOCK_WRAPPER_ID);
    if (!tray || !wrapper) return;

    const foundButtons = [];
    for (const id of DOCKABLE_BUTTON_ORDER) {
      const el = document.getElementById(id);
      if (el) foundButtons.push(el);
    }
    // Also pick up any extra buttons tagged with .coria-gm-dockable-btn
    for (const extra of document.querySelectorAll(".coria-gm-dockable-btn")) {
      if (extra instanceof HTMLElement && !foundButtons.includes(extra)) {
        foundButtons.push(extra);
      }
    }

    for (const btn of foundButtons) {
      this._cleanDockedButtonPosition(btn);
      if (btn.parentElement !== tray) {
        tray.appendChild(btn);
      }
    }

    // Re-order inside tray to keep consistent visual layout
    for (const btn of foundButtons) {
      tray.appendChild(btn);
    }

    const countEl = document.getElementById("coria-gm-dock-count");
    if (countEl) {
      countEl.textContent = String(tray.children.length);
    }
    wrapper.classList.toggle("is-empty", tray.children.length === 0);
  }
}
