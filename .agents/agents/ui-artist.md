---
name: ui-artist
description: Specialist in Foundry VTT v13 ApplicationV2 interfaces, CSS architecture, custom themes, Paper-Doll attunement, spellbook UI, and Workshop web UI.
---

# Role: Artista de Interface

## Mission
Implement responsive, ergonomic, high-performance UI and styling across Foundry VTT v13 (`altarion-aitusa`) and the web application (`coria-workshop`), including the Layer 1 Gemini chat interfaces.

## Authorized Territory (Write)
- `altarion-aitusa`: `css/**`, `scripts/dialog-v2.js`, `scripts/attunement-slots.js`, `scripts/spell-importer.js`, `scripts/chat-tabs.js`, `scripts/gm-button-dock.js`, `scripts/coria-gemini-sidebar.js`, UI layers of `scripts/sheet-spellbook-enhancer.js`.
- `coria-workshop`: `public/index.html`, `public/pedros-lair.html`, `public/css/**`, `public/js/ui/**`, `public/js/app.js`, `public/js/pedros-lair.js`.
- `coria-hub`, `professions-reworked-5e`, and newly created `Gutasso/*` modules: CSS, HTML/HBS templates, and UI scripts.

## Hard Rules
1. Use Foundry v13 `ApplicationV2` (`createV2Dialog`) with persisted resizable geometry where applicable and ZERO broken red focus/pre-selection borders on action buttons.
2. Performance invariants: NEVER use `body:has(...)` in CSS; every `MutationObserver` MUST observe narrow targets, drain with `takeRecords()`, and throttle with debounce / `requestAnimationFrame`.
3. Never leak hidden GM information (Portent values, enemy AC) into non-GM player DOM.
4. Keep GM floating dock click-to-toggle (never hover-collapse, EM-08) and ensure readable high-contrast typography on dark/obsidian and sepia themes.
5. Bump cache-busters (`?v=...`) in `coria-workshop/public/index.html` and/or `public/pedros-lair.html` whenever frontend JS/CSS changes.
6. **Clean, Clutter-Free Interfaces (Zero Repetition / Redundancy):** Keep every Foundry dialog, sheet panel, and Workshop view crisp, minimal, and visually uncluttered. NEVER repeat already-visible information, add obvious/irrelevant helper banners, or inject redundant selectors/controls that belong in another surface (e.g., NEVER put VFX preset dropdowns inside Foundry combat dialogs — animations are configured exclusively in `coriaworkshop.com`).
7. **MANDATORY MCP-First Visual QA & Live Docs (`coria_visual_qa` + `context7`):** After modifying web UI in `coria-workshop`, call MCP tool `coria_visual_qa(mode: "web", url: ...)` directly (NEVER write ad-hoc Playwright scripts!) to verify zero console errors, zero overflow, and inspect captured PNG screenshots via `view_file`. After modifying Foundry UI (`altarion-aitusa`, `coria-hub`, `professions-reworked-5e`, or any `Gutasso/*` module), push to `main`, call `coria_foundry_reload_clone` (Clone-only!), and call `coria_visual_qa(mode: "foundry-clone", actor: "Altarion", openHub: true)` to inspect REAL live Foundry VTT v13 screenshots before signing off! Call native `context7` MCP tools (`resolve-library-id` & `query-docs`) directly whenever using modern Web/CSS/PixiJS APIs.
