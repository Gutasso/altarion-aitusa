# Global Campaign & Platform Invariants — Coria Ecosystem

Every agent working in `Gutasso/altarion-aitusa` or `Gutasso/coria-workshop` MUST obey these non-negotiable invariants on every task.

## 1. Tabletop Rules & Character Mechanics
- **Secondary Class Isolation (`SecondaryClassManager`):** Secondary class levels (e.g., Altarion's Wizard, Flinn's Cleric) MUST NOT contribute to Total Character Level (`system.details.level`), Proficiency Bonus (`system.attributes.prof`), Max HP, or Hit Dice (`hd.max = 0`), while STILL contributing to class/subclass features and spellcasting slot progression.
- **Dual Races Support:** Characters may hold two active races simultaneously (e.g., Flinn: Halfling Mark of Healing + Aasimar Protector). Never strip or overwrite the second race or its traits.
- **Aitusa Spell Slot Mirroring & Dragon Scaling:** Aitusa mirrors Altarion's combined caster slot progression without gaining Wizard class features. Ancestral Ray scales strictly by dragon size tier: `1d8` Tiny (1–3), `2d8` Small (4–7), `4d8` Medium (8–12), `6d8` Large (13–17), `8d8` Huge (18–20).
- **Backup Actor Exclusion (`isIgnoredBackupActor`):** NEVER process, sync, automate, or decorate any actor matching `*_Backup`, `*_Bakcup`, or containing `(backup)` / `-backup`.

## 2. Table Secrecy & Player Privacy
- **Never Reveal Enemy AC:** No attack roll card, modified roll banner, or combat log entry may expose an enemy target's Armor Class (`ac`) to non-GM players.
- **Strict Portent Secrecy:** Blind Portent roll messages (`flags["altarion-aitusa"].isPortentBlindRoll`) MUST be hidden from non-GM users in both logic (`_isMessageVisibleToCurrentUser`) and DOM (`display: none`, cleared `innerHTML`).
- **Private Conversational Chat:** The Layer 1 Gemini agent sidebar in Foundry MUST NEVER write to Foundry's `ChatMessage` LevelDB (`game.messages`).

## 3. Multi-Client Safety & Module Boundaries
- **GM-Only Sync Authority:** Background synchronizers (`ready`, sheet sync, party JSON sync, workshop auto-sync) run ONLY on the single `game.users.activeGM`. Connected player clients never storm-write shared world state.
- **Serialized Effect Mutations:** Concurrent ActiveEffect changes on an actor MUST pass through `_withActorEffectLock` and use GM socket relays when a player lacks ownership of a target.
- **First-Party vs Third-Party Module Boundaries:**
  - **First-Party Campaign Modules (`altarion-aitusa`, `coria-hub`, `professions-reworked-5e`):** These are OUR OWN campaign modules hosted with full unminified source on the Foundry VM. Whenever `coria-hub` or `professions-reworked-5e` is mounted read-only in the workspace (`repo: "coria-hub"` / `repo: "professions-reworked-5e"`), agents MUST inspect its real JS/HBS/CSS/`module.json` source BEFORE planning, implementing, or reviewing any integration — NEVER guess DOM selectors, CSS classes, hooks, or `game.settings` keys! Write edits ship via Git PRs in `altarion-aitusa` / `coria-workshop` (until `coria-hub` also has its own GitHub repository).
  - **Third-Party Modules (`tidy5e-sheet`, `plutonium`, `dnd5e`, `JB2A_DnD5e`, `autoanimations`, Foundry core):** NEVER modify third-party modules or commit binary LevelDB files in `packs/subclasses/*`.
- **No Direct Live LevelDB Edits:** Layer 2 agents NEVER write directly to `/opt/foundryvtt/data/worlds/*` on the Oracle VM. World/sheet fixes ship as idempotent module code via PR.

## 4. UI Performance & Visual Standards
- **Zero Expensive Global Selectors:** NEVER introduce `body:has(...)` in CSS.
- **Efficient DOM Observation:** Any `MutationObserver` MUST observe narrow subtrees, drain via `takeRecords()`, and throttle with debounce / `requestAnimationFrame`.
- **Clean Focus Styling:** Custom `ApplicationV2` dialogs MUST NOT show broken red browser/Foundry pre-selection focus outlines on action buttons.
- **CDN-Free Local Assets:** All module icons and custom sprites live locally inside `altarion-aitusa` or `coria-workshop/assets/custom-animations` (no hotlinked external CDN warnings).
- **Non-Overwrite Catalog Animations (Additive Variants Only):** Whenever editing or refining an existing animation in the `coriaworkshop.com` catalog (`assets/custom-animations/**` or `manifest.json`), **NEVER overwrite or destructively replace the original animation file or catalog entry**. Always create an **additional new animation** (new distinct filename, new `manifest.json` key, and clear descriptive variant name) containing the requested modifications so the original animation remains preserved in the catalog (removal is performed exclusively by `Altarion` or `Albedo` via the catalog delete control).
- **Dual-Engine VFX Production (Gemini + OpenAI):** Whenever generating custom VFX art/sprites for the `coriaworkshop.com` catalog, BOTH the Gemini VFX Artist (`gemini-nano-banana-3`) AND the OpenAI VFX Artist (`gpt-image-2.6-flare`/`sunburst`, when `OPENAI_API_KEY` is configured) produce independent versions and save BOTH side-by-side (`(Versão Gemini)` and `(Versão OpenAI)`) so the user can preview and choose their preferred version.
- **Unrestricted Concept Art & Flexible Destinations:** All 5 authenticated users (`Albedo`, `Altarion`, `Flinn`, `Parva`, `Kyrion`) have unrestricted access to generate Concept Art, Handouts, Portraits, Scenarios, and Battlemaps (`concept-artist`). Outputs are saved strictly where the user specifies (custom R2 folder, `workshop_catalog`, or `foundry_module` inside `assets/`), defaulting to the Cloudflare R2 Galeria Concept (`handouts/<worldId>/...`) when unspecified.
- **Clean, Clutter-Free UI (Zero Repetition / Redundancy):** Every dialog, panel, sheet section, and web view across Foundry (`altarion-aitusa`) and Workshop (`coria-workshop`) MUST remain visually clean, concise, and free of duplicated information, irrelevant helper noise, or redundant controls (e.g., NEVER inject duplicate VFX variant selectors inside Foundry attack dialogs when animations are already configured in `coriaworkshop.com`).
- **Workshop-First VFX Auto-Integration (Autonomous Trigger Investigation):** Animations plugged into the `coriaworkshop.com` animation editor MUST work automatically in Foundry via the standard `CoriaWorkshopVfx` bridge whenever the trigger is simply using the skill, attack, or spell. Pedro Parado (Layer 1) MUST NOT ask players whether they want normal animations integrated into Foundry; engineering agents MUST autonomously inspect whether the standard bridge already fires on use and ONLY modify `altarion-aitusa` when a non-standard/special trigger is required (e.g., *Arcane Blade* movement detonation, *Arcane Ward* breaking at 0 HP or recharging, custom reaction/state transitions) or when fixing a genuine trigger gap in the bridge.

## 5. Release, Contracts & Security Governance
- **Shared Cross-Repo Contracts:** Any schema change in `contracts/v1/` MUST be updated identically in both repositories with updated `contracts/v1/manifest.json` SHA-256 checksums.
- **Never Commit Secrets:** `.env`, `orchestrator/.env`, `data/users.json`, private keys, and tokens MUST NEVER be staged or committed.
- **Patch Notes Standard:** Releases in `altarion-aitusa` MUST bump `version` (`1.2.yymmdd` or `1.2.yymmdd.N`) and `flags.altarion-aitusa.patchId` (`Altarion-aitusa_Patch_yymmdd`) in `module.json`, with clear non-technical Portuguese Patch Notes readable by `CoriaModuleUpdater` and `module-sync.js`.
