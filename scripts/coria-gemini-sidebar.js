/**
 * CoriaGeminiSidebar — Dedicated Right-Sidebar Gemini Conversational Agent Tab for Foundry VTT v13
 *
 * - Adds a dedicated Gemini icon tab button in Foundry's right sidebar (`#sidebar-tabs`) on BOTH
 *   Official (`campanha-sla-um-nome-ai`) and Clone (`gutaum-hub`) tables.
 * - 100% private per user & 100% isolated from `game.messages` (NEVER writes to Foundry LevelDB!).
 * - Authenticates seamlessly via same-origin `POST /api/agent/token` on `mesa.coriaworkshop.com`,
 *   syncing the exact same conversation history & tickets with `https://coriaworkshop.com`.
 * - Supports multi-conversation selection, creating/deleting conversations, image/file attachments
 *   (file picker, drag & drop, Ctrl+V screenshots), explicit `specHash` Ticket Confirmation Card,
 *   and 1-Click Rollback button (Altarion / Albedo).
 */

const GEMINI_SVG = `<svg viewBox="0 0 28 28" width="18" height="18" aria-hidden="true" class="coria-gemini-svg">
  <defs>
    <linearGradient id="coriaGemGradF" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#60a5fa" />
      <stop offset="50%" stop-color="#a78bfa" />
      <stop offset="100%" stop-color="#f472b6" />
    </linearGradient>
  </defs>
  <path fill="url(#coriaGemGradF)" d="M14 2C14.7 8.4 19.6 13.3 26 14C19.6 14.7 14.7 19.6 14 26C13.3 19.6 8.4 14.7 2 14C8.4 13.3 13.3 8.4 14 2Z"/>
</svg>`;

const STATUS_LABELS = {
  gathering: "Em entrevista",
  draft_spec_ready: "Aguardando confirmação",
  queued: "Na fila",
  in_progress: "Em execução",
  qa_review: "QA",
  pr_opened: "PR aberto",
  merged: "Aplicado (Clone)",
  completed: "Concluído",
  rollback_requested: "Rollback na fila",
  rolling_back: "Revertendo PR",
  rolled_back: "Revertido",
  failed: "Falhou",
  needs_human_confirm: "Aprovação de segurança"
};

const ACTIVE_TICKET_STATES = new Set([
  "queued",
  "in_progress",
  "qa_review",
  "rollback_requested",
  "rolling_back"
]);

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function decorateGalleryUrl(rawUrl, jwt) {
  const clean = String(rawUrl || "").replace(/&amp;/g, "&");
  if (!jwt) return clean;
  if (/\/v1\/gallery\/[a-zA-Z0-9_-]+\/file(?:\?|$)/.test(clean) && !/[?&]token=/.test(clean)) {
    const sep = clean.includes("?") ? "&" : "?";
    return `${clean}${sep}token=${encodeURIComponent(jwt)}`;
  }
  return clean;
}

function renderSafeMarkdown(md, jwt = "") {
  let html = esc(md || "");
  const linkPlaceholders = [];
  const stashLink = fragment => {
    const idx = linkPlaceholders.length;
    linkPlaceholders.push(fragment);
    return `@@CGSLINK${idx}@@`;
  };

  html = html.replace(/```([\s\S]*?)```/g, (_m, code) => `<pre class="cgs-code"><code>${code.trim()}</code></pre>`);
  html = html.replace(/`([^`\n]+)`/g, `<code class="cgs-inline-code">$1</code>`);
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, label, rawUrl) => {
    const href = esc(decorateGalleryUrl(rawUrl, jwt));
    const isGallery = /\/v1\/gallery\/[a-zA-Z0-9_-]+\/file/.test(rawUrl);
    const preview = isGallery
      ? `<div style="margin-top:6px;"><a href="${href}" target="_blank" rel="noopener"><img src="${href}" alt="${label}" loading="lazy" style="max-width:100%; max-height:220px; border-radius:6px; border:1px solid rgba(202,169,114,0.4); display:block;" /></a></div>`
      : "";
    return stashLink(`<a href="${href}" target="_blank" rel="noopener">${label}</a>${preview}`);
  });
  html = html.replace(/\*\*([^*]+)\*\*/g, `<strong>$1</strong>`);
  html = html.replace(/\*([^*\n]+)\*/g, `<em>$1</em>`);
  html = html.replace(/(https?:\/\/[^\s<]+)/g, rawUrl => {
    const href = esc(decorateGalleryUrl(rawUrl, jwt));
    return `<a href="${href}" target="_blank" rel="noopener">${rawUrl}</a>`;
  });
  html = html.replace(/@@CGSLINK(\d+)@@/g, (_m, idx) => linkPlaceholders[Number(idx)] || "");
  html = html.replace(/\n/g, "<br/>");
  return html;
}

export class CoriaGeminiSidebar {
  static _initialized = false;
  static _delegatedBound = false;
  static _isOpen = false;
  static _pollTimer = null;
  static _state = {
    agentApiUrl: "https://agent.coriaworkshop.com",
    jwt: "",
    jwtExpMs: 0,
    configured: true,
    configMessage: "",
    user: null,
    conversations: [],
    preferences: [],
    preferencesCount: 0,
    prefsOpen: false,
    activeConvId: null,
    activeConversation: null,
    messages: [],
    tickets: [],
    pendingAttachments: [],
    sending: false
  };

  static init() {
    if (this._initialized) return;
    this._initialized = true;
    globalThis.CoriaGeminiSidebar = this;

    Hooks.on("renderSidebar", () => this.mountSidebarTab());
    Hooks.once("ready", () => {
      this._bindGlobalDelegation();
      this.mountSidebarTab();
      setTimeout(() => this.mountSidebarTab(), 500);
      setTimeout(() => this.mountSidebarTab(), 1600);
    });
    console.log("[Altarion & Aitusa] CoriaGeminiSidebar initialized (Foundry v13 private right-sidebar Gemini tab).");
  }

  static _bindGlobalDelegation() {
    if (this._delegatedBound || typeof document === "undefined") return;
    this._delegatedBound = true;

    // Clicking any native Foundry sidebar tab immediately closes our Gemini panel
    document.addEventListener(
      "click",
      ev => {
        const target = ev.target instanceof Element ? ev.target : null;
        if (!target) return;

        const gemBtn = target.closest("#coria-gemini-sidebar-btn");
        if (gemBtn) {
          ev.preventDefault();
          ev.stopPropagation();
          this.togglePanel(!this._isOpen);
          return;
        }

        const nativeTabBtn = target.closest("#sidebar-tabs [data-tab], #sidebar-tabs button[data-action='tab']");
        if (nativeTabBtn && !nativeTabBtn.id?.includes("coria-gemini") && this._isOpen) {
          this.togglePanel(false);
        }
      },
      true
    );
  }

  static mountSidebarTab() {
    if (typeof document === "undefined") return;
    const sidebar = document.getElementById("sidebar");
    const tabsNav = document.getElementById("sidebar-tabs");
    const contentHost = document.getElementById("sidebar-content") || sidebar;
    if (!sidebar || !tabsNav || !contentHost) return;

    // 1. Mount Gemini icon button in `#sidebar-tabs`
    if (!document.getElementById("coria-gemini-sidebar-btn")) {
      const menuTarget = tabsNav.querySelector("menu") || tabsNav;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "coria-gemini-sidebar-btn";
      btn.className = "ui-control plain icon coria-gemini-nav-btn";
      btn.setAttribute("data-tooltip", "Pedro Parado — Assistente Gemini (Coria)");
      btn.setAttribute("aria-label", "Pedro Parado — Assistente Gemini (Coria)");
      btn.innerHTML = GEMINI_SVG;
      if (menuTarget.tagName === "MENU") {
        const li = document.createElement("li");
        li.appendChild(btn);
        const collapseLi = menuTarget.querySelector("button.collapse")?.closest("li");
        if (collapseLi) {
          menuTarget.insertBefore(li, collapseLi);
        } else {
          menuTarget.appendChild(li);
        }
      } else {
        menuTarget.appendChild(btn);
      }
    }

    // 2. Mount isolated private panel section inside `#sidebar-content`
    if (!document.getElementById("coria-gemini-agent")) {
      const section = document.createElement("section");
      section.id = "coria-gemini-agent";
      section.className = "tab sidebar-tab coria-gemini-tab flexcol";
      section.setAttribute("data-tab", "coria-gemini");
      section.innerHTML = `
        <header class="cgs-header">
          <div class="cgs-header-left">
            ${GEMINI_SVG}
            <div>
              <div class="cgs-title">Pedro Parado · Assistente Coria</div>
              <div id="cgs-sub" class="cgs-sub">Chat privado · sincronizado com a Workshop</div>
            </div>
          </div>
          <div class="cgs-header-actions">
            <button type="button" id="cgs-prefs-btn" class="cgs-btn" title="Ver/gerenciar memória de preferências pessoais">🧠 <span id="cgs-prefs-count">0</span></button>
            <button type="button" id="cgs-new-conv" class="cgs-btn" title="Nova conversa">＋ Nova</button>
          </div>
        </header>

        <div id="cgs-prefs-panel" class="cgs-prefs-panel hidden"></div>

        <div class="cgs-conv-row">
          <select id="cgs-conv-select" class="cgs-select" aria-label="Conversas anteriores"></select>
          <button type="button" id="cgs-del-conv" class="cgs-btn cgs-btn-danger" title="Excluir conversa">🗑</button>
        </div>

        <div id="cgs-banner" class="cgs-banner hidden"></div>
        <div id="cgs-messages" class="cgs-messages"></div>
        <div id="cgs-spec-card" class="cgs-spec-card hidden"></div>
        <div id="cgs-att-preview" class="cgs-att-preview hidden"></div>

        <form id="cgs-composer" class="cgs-composer">
          <input type="file" id="cgs-file-input" class="hidden" accept="image/png,image/jpeg,image/webp,application/json,text/plain" multiple />
          <button type="button" id="cgs-attach-btn" class="cgs-btn" title="Anexar imagem ou arquivo (até 5 MB)">📎</button>
          <textarea id="cgs-input" class="cgs-input" rows="2" placeholder="Descreva seu pedido ou cole um print (Ctrl+V)..."></textarea>
          <button type="submit" id="cgs-send-btn" class="cgs-send-btn" title="Enviar">➤</button>
        </form>
      `;
      contentHost.appendChild(section);
      this._bindPanelEvents(section);
    }
  }

  static async togglePanel(open) {
    this.mountSidebarTab();
    const section = document.getElementById("coria-gemini-agent");
    const btn = document.getElementById("coria-gemini-sidebar-btn");
    const contentHost = document.getElementById("sidebar-content") || document.getElementById("sidebar");
    if (!section || !btn || !contentHost) return;

    this._isOpen = Boolean(open);
    if (this._isOpen) {
      try {
        ui.sidebar?.expand?.();
      } catch (_e) {}
      contentHost.classList.add("coria-gemini-open");
      section.classList.add("active");
      btn.classList.add("active");
      btn.setAttribute("aria-pressed", "true");
      await this.refreshConversations({ selectFirst: true });
      section.querySelector("#cgs-input")?.focus();
    } else {
      contentHost.classList.remove("coria-gemini-open");
      section.classList.remove("active");
      btn.classList.remove("active");
      btn.setAttribute("aria-pressed", "false");
      this._syncLivePolling();
    }
  }

  static async ensureAgentToken(force = false) {
    const st = this._state;
    const now = Date.now();
    if (!force && st.jwt && st.jwtExpMs - now > 90_000) return st.jwt;

    const res = await fetch("/api/agent/token", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ worldId: game.world?.id || "" })
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 503 && data.configured === false) {
      st.configured = false;
      st.configMessage = data.error || "Assistente Gemini aguardando ativação na Cloudflare.";
      st.jwt = "";
      return null;
    }
    if (res.status === 404) {
      st.configured = false;
      st.configMessage = "Acesse pela mesa na nuvem (mesa.coriaworkshop.com) para usar o Assistente Gemini integrado.";
      st.jwt = "";
      return null;
    }
    if (!res.ok || !data.token) {
      throw new Error(data.error || `Falha de autenticação no assistente (HTTP ${res.status}).`);
    }
    st.configured = true;
    st.configMessage = "";
    st.agentApiUrl = String(data.agentApiUrl || "https://agent.coriaworkshop.com").replace(/\/+$/, "");
    st.jwt = data.token;
    st.jwtExpMs = now + Number(data.expiresIn || 900) * 1000;
    st.user = data.user || null;
    return st.jwt;
  }

  static async agentFetch(method, urlPath, { body, isFormData = false } = {}) {
    const token = await this.ensureAgentToken(false);
    if (!token) throw new Error(this._state.configMessage || "Assistente offline.");
    const headers = { Authorization: `Bearer ${token}` };
    if (!isFormData && body !== undefined) headers["Content-Type"] = "application/json";

    const res = await fetch(`${this._state.agentApiUrl}${urlPath}`, {
      method,
      headers,
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined
    });
    if (res.status === 401) {
      const fresh = await this.ensureAgentToken(true);
      if (!fresh) throw new Error("Sessão expirada.");
      headers.Authorization = `Bearer ${fresh}`;
      const retry = await fetch(`${this._state.agentApiUrl}${urlPath}`, {
        method,
        headers,
        body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined
      });
      const rData = await retry.json().catch(() => ({}));
      if (!retry.ok) throw new Error(rData.error || `HTTP ${retry.status}`);
      return rData;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  static _setBanner(msg, isError = false) {
    const el = document.getElementById("cgs-banner");
    if (!el) return;
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.className = `cgs-banner${isError ? " is-error" : ""}`;
    el.textContent = msg;
  }

  static _renderConversations() {
    const sel = document.getElementById("cgs-conv-select");
    if (!sel) return;
    const list = this._state.conversations;
    if (!list.length) {
      sel.innerHTML = `<option value="">Nenhuma conversa ainda</option>`;
      return;
    }
    sel.innerHTML = list
      .map(c => {
        const badge = STATUS_LABELS[c.ticket_status || c.state] || c.state;
        const selected = c.id === this._state.activeConvId ? " selected" : "";
        return `<option value="${esc(c.id)}"${selected}>${esc(c.title)} · [${esc(badge)}]</option>`;
      })
      .join("");
  }

  static _renderAttachments() {
    const host = document.getElementById("cgs-att-preview");
    if (!host) return;
    const atts = this._state.pendingAttachments;
    if (!atts.length) {
      host.classList.add("hidden");
      host.innerHTML = "";
      return;
    }
    host.classList.remove("hidden");
    host.innerHTML = atts
      .map(
        (a, idx) => `
        <span class="cgs-att-chip">
          ${a.previewUrl ? `<img src="${esc(a.previewUrl)}" class="cgs-att-thumb" alt="" />` : "📄"}
          <span>${esc(a.filename)}</span>
          <button type="button" class="cgs-att-rm" data-cgs-rm="${idx}">✕</button>
        </span>`
      )
      .join("");
  }

  static _renderSpecCard() {
    const card = document.getElementById("cgs-spec-card");
    if (!card) return;
    const conv = this._state.activeConversation;
    const spec = conv?.draftSpec;
    const isDraftReady = conv?.state === "draft_spec_ready" && spec && conv.draft_spec_hash;
    const latestTicket = this._state.tickets?.[0];
    const canRollback = Boolean(this._state.user?.isMaintainer || this._state.user?.role === "gm");
    const showRollback = canRollback && latestTicket && latestTicket.status === "merged";

    if (!isDraftReady && !showRollback) {
      card.classList.add("hidden");
      card.innerHTML = "";
      return;
    }
    card.classList.remove("hidden");
    if (isDraftReady) {
      const reqs = (spec.functionalRequirements || [])
        .map(r => `<li><strong>${esc(r.id)}:</strong> ${esc(r.description)}</li>`)
        .join("");
      card.innerHTML = `
        <div class="cgs-spec-title">📋 Especificação Pronta</div>
        <div class="cgs-spec-name">${esc(spec.title)}</div>
        <ul class="cgs-spec-list">${reqs}</ul>
        <button type="button" id="cgs-confirm-btn" class="cgs-confirm-btn" data-hash="${esc(conv.draft_spec_hash)}">
          ✓ Confirmar e Enviar Especificação
        </button>
      `;
    } else if (showRollback) {
      card.innerHTML = `
        <div class="cgs-spec-title">🛡️ Ticket ${esc(latestTicket.id)} aplicado</div>
        <button type="button" id="cgs-rollback-btn" class="cgs-rollback-btn" data-ticket="${esc(latestTicket.id)}">
          ↩ Desfazer Última Atualização (Rollback)
        </button>
      `;
    }
  }

  static _renderMessages() {
    const host = document.getElementById("cgs-messages");
    if (!host) return;
    if (!this._state.configured) {
      host.innerHTML = `
        <div class="cgs-empty">
          ${GEMINI_SVG}
          <strong>Assistente Gemini</strong>
          <p>${esc(this._state.configMessage)}</p>
        </div>`;
      return;
    }
    if (!this._state.messages.length) {
      host.innerHTML = `
        <div class="cgs-empty">
          ${GEMINI_SVG}
          <strong>Como posso ajudar na campanha hoje?</strong>
          <p>Olá! Eu sou o <strong>Pedro Parado</strong> — vou estar parado aqui, esperando para ajudar.</p>
          <p>Peça novas automações D&amp;D 5e, animações VFX, ajustes de ficha ou envie prints (<code>Ctrl+V</code>).</p>
        </div>`;
      return;
    }
    host.innerHTML = this._state.messages
      .map(m => {
        const cls =
          m.role === "user"
            ? "is-user"
            : m.role === "system_status"
              ? "is-status"
              : "is-assistant";
        const atts = (m.attachments || []).length
          ? `<div class="cgs-msg-atts">${m.attachments.map(a => `<span>📎 ${esc(a.filename || a.attachmentId)}</span>`).join("")}</div>`
          : "";
        return `<div class="cgs-msg ${cls}"><div>${renderSafeMarkdown(m.content_md, this._state.jwt)}</div>${atts}</div>`;
      })
      .join("");
    host.scrollTop = host.scrollHeight;
  }

  static _updatePrefsBadge() {
    const badge = document.getElementById("cgs-prefs-count");
    if (badge) badge.textContent = String(this._state.preferencesCount || this._state.preferences.length || 0);
  }

  static _formatModelSubtitle(profile) {
    if (!profile) return "Chat privado · sincronizado com a Workshop";
    const m = String(profile.primaryModel || "");
    const lvl = String(profile.thinkingLevel || "").toUpperCase();
    const prettyLvl = lvl === "XHIGH" ? "Extra High" : lvl === "HIGH" ? "High" : lvl === "MEDIUM" ? "Medium" : lvl || "High";
    if (profile.powerTier) {
      const modelLabel = /carbon/i.test(m) ? "Carbon" : /hydrogen/i.test(m) ? "Hydrogen" : "Neon";
      return `${modelLabel} ${prettyLvl} · Alta Diligência`;
    }
    if (/hydrogen/i.test(m)) {
      return `Hydrogen ${prettyLvl} · sincronizado com a Workshop`;
    }
    return "Chat privado · sincronizado com a Workshop";
  }

  static _renderPreferencesPanel() {
    const panel = document.getElementById("cgs-prefs-panel");
    if (!panel) return;
    panel.classList.toggle("hidden", !this._state.prefsOpen);
    if (!this._state.prefsOpen) return;

    const list = this._state.preferences || [];
    const itemsHtml = list.length
      ? list
          .map(
            p => `
          <div class="cgs-pref-item">
            <div class="cgs-pref-text">
              <span class="cgs-pref-cat">${esc(p.category || "general")}</span>
              ${esc(p.value)}
            </div>
            <button type="button" class="cgs-att-rm" data-cgs-del-pref="${esc(p.key)}" title="Esquecer preferência">✕</button>
          </div>`
          )
          .join("")
      : `<div class="cgs-prefs-empty">Nenhuma preferência salva ainda. Diga ao Pedro Parado como prefere ser tratado ou seu estilo visual!</div>`;

    panel.innerHTML = `
      <div class="cgs-prefs-head">
        <span>🧠 Memória (${list.length}/30)</span>
        ${list.length ? `<button type="button" id="cgs-clear-prefs" class="cgs-btn cgs-btn-danger" title="Limpar todas as preferências">Limpar</button>` : ""}
      </div>
      ${itemsHtml}
    `;
  }

  static async loadPreferences() {
    try {
      const data = await this.agentFetch("GET", "/v1/preferences");
      this._state.preferences = Array.isArray(data.preferences) ? data.preferences : [];
      this._state.preferencesCount = this._state.preferences.length;
      this._updatePrefsBadge();
      this._renderPreferencesPanel();
    } catch {
      // Non-fatal if older Worker deployment does not expose /v1/preferences yet
    }
  }

  static async refreshConversations({ selectFirst = false } = {}) {
    try {
      const tok = await this.ensureAgentToken(false);
      if (!tok) {
        this._renderMessages();
        return;
      }
      const data = await this.agentFetch("GET", "/v1/conversations");
      this._state.conversations = data.conversations || [];
      if (Number.isFinite(Number(data.preferencesCount))) {
        this._state.preferencesCount = Number(data.preferencesCount);
        this._updatePrefsBadge();
      }
      const subEl = document.getElementById("cgs-sub");
      if (subEl && data.modelProfile) {
        subEl.textContent = this._formatModelSubtitle(data.modelProfile);
      }
      if (selectFirst && !this._state.activeConvId && this._state.conversations.length > 0) {
        this._state.activeConvId = this._state.conversations[0].id;
      }
      this._renderConversations();
      if (this._state.activeConvId) {
        await this.loadConversation(this._state.activeConvId);
      } else {
        this._state.activeConversation = null;
        this._state.messages = [];
        this._state.tickets = [];
        this._renderMessages();
        this._renderSpecCard();
      }
      if (this._state.prefsOpen) {
        await this.loadPreferences();
      }
      this._setBanner("");
    } catch (err) {
      this._setBanner(err.message || "Falha ao conectar ao assistente.", true);
      this._renderMessages();
    }
  }

  static _hasActiveTicket() {
    if (ACTIVE_TICKET_STATES.has(this._state.activeConversation?.state)) return true;
    return (this._state.tickets || []).some(t => ACTIVE_TICKET_STATES.has(t.status));
  }

  static _bindVisibilitySync() {
    if (this._visibilityBound) return;
    this._visibilityBound = true;
    const trigger = () => {
      if (!this._isOpen || !this._state.activeConvId || this._state.sending || document.hidden) return;
      this.loadConversation(this._state.activeConvId, { silent: true }).catch(() => {});
    };
    document.addEventListener("visibilitychange", trigger);
    window.addEventListener("focus", trigger);
  }

  static _syncLivePolling() {
    this._bindVisibilitySync();
    const shouldPoll = Boolean(this._isOpen && this._state.activeConvId);
    if (!shouldPoll) {
      if (this._pollTimer) {
        clearInterval(this._pollTimer);
        this._pollTimer = null;
        this._pollIntervalMs = 0;
      }
      return;
    }
    const desiredMs = this._hasActiveTicket() ? 4000 : 12000;
    if (this._pollTimer && this._pollIntervalMs === desiredMs) return;
    if (this._pollTimer) {
      clearInterval(this._pollTimer);
      this._pollTimer = null;
    }
    this._pollIntervalMs = desiredMs;
    this._pollTimer = setInterval(() => {
      if (!this._isOpen || !this._state.activeConvId || this._state.sending || document.hidden) return;
      this.loadConversation(this._state.activeConvId, { silent: true }).catch(() => {});
    }, desiredMs);
  }

  static async loadConversation(convId, { silent = false } = {}) {
    if (!convId) return;
    const prevKey = silent
      ? `${this._state.messages.length}|${this._state.messages[this._state.messages.length - 1]?.id || ""}|${this._state.activeConversation?.state || ""}|${(this._state.tickets || [])
          .map(t => `${t.id}:${t.status}:${t.updated_at || ""}`)
          .join(",")}`
      : "";
    this._state.activeConvId = convId;
    const data = await this.agentFetch("GET", `/v1/conversations/${encodeURIComponent(convId)}`);
    const nextConv = data.conversation || null;
    const nextMsgs = data.messages || [];
    const nextTickets = data.tickets || [];
    const nextKey = silent
      ? `${nextMsgs.length}|${nextMsgs[nextMsgs.length - 1]?.id || ""}|${nextConv?.state || ""}|${nextTickets
          .map(t => `${t.id}:${t.status}:${t.updated_at || ""}`)
          .join(",")}`
      : "";

    this._state.activeConversation = nextConv;
    this._state.messages = nextMsgs;
    this._state.tickets = nextTickets;

    const convEntry = (this._state.conversations || []).find(c => c.id === convId);
    if (convEntry && nextConv) {
      convEntry.state = nextConv.state;
      if (nextTickets[0]?.status) convEntry.ticket_status = nextTickets[0].status;
    }

    if (!silent || nextKey !== prevKey) {
      this._renderConversations();
      this._renderMessages();
      this._renderSpecCard();
    }
    this._syncLivePolling();
  }

  static async createConversation() {
    const created = await this.agentFetch("POST", "/v1/conversations", { body: { title: "Nova Conversa" } });
    this._state.activeConvId = created.id;
    this._state.pendingAttachments = [];
    this._renderAttachments();
    await this.refreshConversations();
  }

  static async uploadFiles(fileList) {
    const files = Array.from(fileList || []).slice(0, 4);
    if (!files.length) return;
    if (!this._state.activeConvId) await this.createConversation();
    this._setBanner("Enviando anexo...");
    try {
      for (const f of files) {
        const fd = new FormData();
        fd.append("conversationId", this._state.activeConvId);
        fd.append("file", f, f.name || "foundry-print.png");
        const up = await this.agentFetch("POST", "/v1/attachments", { body: fd, isFormData: true });
        const previewUrl = f.type.startsWith("image/") ? URL.createObjectURL(f) : null;
        this._state.pendingAttachments.push({
          attachmentId: up.attachmentId,
          filename: up.filename,
          mimeType: up.mimeType,
          previewUrl
        });
      }
      this._renderAttachments();
      this._setBanner("");
    } catch (err) {
      this._setBanner(err.message || "Erro no upload do anexo.", true);
    }
  }

  static async sendMessage(text) {
    if (this._state.sending) return;
    const clean = String(text || "").trim();
    if (!clean && this._state.pendingAttachments.length === 0) return;

    this._state.sending = true;
    const btn = document.getElementById("cgs-send-btn");
    if (btn) btn.disabled = true;
    this._setBanner("Assistente analisando seu pedido...");
    try {
      if (!this._state.activeConvId) await this.createConversation();
      const attachmentIds = this._state.pendingAttachments.map(a => a.attachmentId);
      const res = await this.agentFetch("POST", `/v1/conversations/${encodeURIComponent(this._state.activeConvId)}/messages`, {
        body: { content: clean, attachmentIds }
      });
      this._state.pendingAttachments = [];
      this._renderAttachments();
      const inp = document.getElementById("cgs-input");
      if (inp) inp.value = "";
      if (Number.isFinite(Number(res.preferencesCount))) {
        this._state.preferencesCount = Number(res.preferencesCount);
        this._updatePrefsBadge();
      }
      await this.refreshConversations();
      if (res.draftSpec) {
        this._setBanner("Especificação pronta! Revise e clique em Confirmar abaixo.");
      } else if (res.savedPreferences?.length || res.removedPreferenceKeys?.length) {
        const parts = [];
        if (res.savedPreferences?.length) parts.push(`${res.savedPreferences.length} preferência(s) salva(s)`);
        if (res.removedPreferenceKeys?.length) parts.push(`${res.removedPreferenceKeys.length} removida(s)`);
        this._setBanner(`🧠 Memória atualizada (${parts.join(", ")}) — lembrada nas próximas conversas.`);
      } else if (res.blockedPreferences?.length) {
        this._setBanner(`🛡️ Preferência bloqueada pelas invariantes: ${res.blockedPreferences[0].reason}`, true);
      } else if (res.modelInfo?.wasFallback && res.modelInfo?.tier === "power-free-fallback") {
        this._setBanner(`Respondido com ${res.modelInfo.model} (${res.modelInfo.thinkingLevel || "XHIGH"}). Para ativar Gemini 4 Neon/Carbon, habilite o Paid Tier na GEMINI_API_KEY no Google AI Studio.`);
      } else if (res.modelInfo?.wasFallback) {
        this._setBanner(`Respondido via fallback: ${res.modelInfo.model} (${res.modelInfo.thinkingLevel || "default"}).`);
      } else {
        this._setBanner("");
      }
    } catch (err) {
      this._setBanner(err.message || "Erro ao enviar mensagem.", true);
    } finally {
      this._state.sending = false;
      if (btn) btn.disabled = false;
    }
  }

  static _bindPanelEvents(section) {
    const prefsBtn = section.querySelector("#cgs-prefs-btn");
    const newBtn = section.querySelector("#cgs-new-conv");
    const delBtn = section.querySelector("#cgs-del-conv");
    const sel = section.querySelector("#cgs-conv-select");
    const form = section.querySelector("#cgs-composer");
    const input = section.querySelector("#cgs-input");
    const attachBtn = section.querySelector("#cgs-attach-btn");
    const fileInput = section.querySelector("#cgs-file-input");

    prefsBtn?.addEventListener("click", async () => {
      this._state.prefsOpen = !this._state.prefsOpen;
      this._renderPreferencesPanel();
      if (this._state.prefsOpen) {
        await this.loadPreferences();
      }
    });
    newBtn?.addEventListener("click", () => this.createConversation().catch(e => this._setBanner(e.message, true)));
    delBtn?.addEventListener("click", async () => {
      if (!this._state.activeConvId) return;
      if (!window.confirm("Excluir esta conversa?")) return;
      try {
        await this.agentFetch("DELETE", `/v1/conversations/${encodeURIComponent(this._state.activeConvId)}`);
        this._state.activeConvId = null;
        await this.refreshConversations({ selectFirst: true });
      } catch (err) {
        this._setBanner(err.message, true);
      }
    });
    sel?.addEventListener("change", () => {
      if (sel.value) this.loadConversation(sel.value).catch(e => this._setBanner(e.message, true));
    });
    attachBtn?.addEventListener("click", () => fileInput?.click());
    fileInput?.addEventListener("change", () => {
      if (fileInput.files?.length) this.uploadFiles(fileInput.files);
      fileInput.value = "";
    });
    input?.addEventListener("paste", ev => {
      const items = ev.clipboardData?.items;
      if (!items) return;
      const files = [];
      for (const it of items) {
        if (it.kind === "file") {
          const f = it.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length) {
        ev.preventDefault();
        this.uploadFiles(files);
      }
    });
    input?.addEventListener("keydown", ev => {
      if (ev.key === "Enter" && !ev.shiftKey) {
        ev.preventDefault();
        this.sendMessage(input.value);
      }
    });
    form?.addEventListener("submit", ev => {
      ev.preventDefault();
      this.sendMessage(input?.value || "");
    });
    section.addEventListener("dragover", ev => {
      ev.preventDefault();
      section.classList.add("is-dragover");
    });
    section.addEventListener("dragleave", () => section.classList.remove("is-dragover"));
    section.addEventListener("drop", ev => {
      ev.preventDefault();
      section.classList.remove("is-dragover");
      if (ev.dataTransfer?.files?.length) this.uploadFiles(ev.dataTransfer.files);
    });

    section.addEventListener("click", async ev => {
      const target = ev.target instanceof Element ? ev.target : null;
      if (!target) return;
      const delPref = target.closest("[data-cgs-del-pref]");
      if (delPref) {
        const key = delPref.getAttribute("data-cgs-del-pref");
        if (key) {
          try {
            await this.agentFetch("DELETE", `/v1/preferences/${encodeURIComponent(key)}`);
            await this.loadPreferences();
          } catch (err) {
            this._setBanner(err.message || "Erro ao remover preferência.", true);
          }
        }
        return;
      }
      const clearPrefs = target.closest("#cgs-clear-prefs");
      if (clearPrefs) {
        if (!window.confirm("Limpar todas as preferências salvas na memória do Pedro Parado?")) return;
        try {
          await this.agentFetch("DELETE", "/v1/preferences");
          await this.loadPreferences();
        } catch (err) {
          this._setBanner(err.message || "Erro ao limpar preferências.", true);
        }
        return;
      }
      const rm = target.closest("[data-cgs-rm]");
      if (rm) {
        const idx = Number(rm.getAttribute("data-cgs-rm"));
        if (Number.isInteger(idx)) {
          this._state.pendingAttachments.splice(idx, 1);
          this._renderAttachments();
        }
        return;
      }
      const confirmBtn = target.closest("#cgs-confirm-btn");
      if (confirmBtn && this._state.activeConvId) {
        confirmBtn.disabled = true;
        this._setBanner("Confirmando e enviando ticket...");
        try {
          const res = await this.agentFetch("POST", `/v1/conversations/${encodeURIComponent(this._state.activeConvId)}/confirm`, {
            body: { specHash: confirmBtn.getAttribute("data-hash") }
          });
          this._setBanner(`Ticket ${res.ticketId} enviado para a fila!`);
          await this.refreshConversations();
        } catch (err) {
          this._setBanner(err.message, true);
          confirmBtn.disabled = false;
        }
        return;
      }
      const rbBtn = target.closest("#cgs-rollback-btn");
      if (rbBtn) {
        const ticketId = rbBtn.getAttribute("data-ticket");
        if (!window.confirm(`Desfazer a atualização do ticket ${ticketId}?`)) return;
        rbBtn.disabled = true;
        try {
          await this.agentFetch("POST", `/v1/tickets/${encodeURIComponent(ticketId)}/rollback`);
          this._setBanner(`Rollback de ${ticketId} solicitado!`);
        } catch (err) {
          this._setBanner(err.message, true);
          rbBtn.disabled = false;
        }
      }
    });
  }
}
