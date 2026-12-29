/**
 * Advanced Feature, Spell, Status Effect & Companion Automations for Altarion & Aitusa
 * Handles:
 * - Draconic Focus (Consume Altarion's spell slot when Aitusa casts a spell; +Altarion INT mod to Aitusa's cantrip damage)
 * - Linked Casting (Altarion resource max = Aitusa INT mod; option when casting Self / 1-creature spells to also affect Aitusa)
 * - Ancestral Tether (Spell slot selection, dual status effects, Aitusa resistance to ALL damage, shared damage to Altarion, Aitusa Reaction Hit Die heal button)
 * - Draconic Enhancement (+1 AC, Fly Speed = Aitusa's Fly Speed, 30 ft Truesight status effect)
 * - Ancestral Shielding (+ceil(INT/2) AC status effect until end of Altarion's next turn + automatic Temp HP application)
 * - Ancestral Ward & Ancestral Marking (Automatic status effects on failed Wisdom saves; auto-removal on successful repeat save for Marking)
 * - Ancestral Form (Status effect on Altarion; +INT mod Force damage on Ancestral Weapon when above 50% HP)
 * - Ancient Connection (Automatic +ceil(partner CON/2) bonus to Saving Throws when conscious & within 30 ft on canvas)
 * - Arcane Step & Essence Harvest (8 Arcane Echoes: Abjurer, Necromancer, Evoker, Illusionist, Conjurer, Transmuter, Diviner, Enchanter)
 * - Altarion's Echoing Ward (Automatic Temporary HP application to target)
 * - Arcane Armor (Rebuilt Armor of Agathys with 5 * Slot Level Temp HP & retaliatory Force damage on melee hits, 1-hour / 0-TempHP status)
 * - Arcane Ward (School of Abjuration: Max = 2 * Wizard Level + INT mod, Token Bar 2 + Sheet Bar, damage absorption before Temp HP & HP, +2 * Slot Level recharge on 1st+ level Abjuration spells, Long Rest reset)
 */


import { ConcentrationManagerMixin } from "./automations/concentration-manager.js";
import { StatusAndSocketRelayMixin } from "./automations/status-and-socket-relay.js";
import { DialogAndActivityHooksMixin } from "./automations/dialog-and-activity-hooks.js";
import { RollAndCombatHooksMixin } from "./automations/roll-and-combat-hooks.js";
import { TetherWardAndHealingMixin } from "./automations/tether-ward-and-healing.js";
import { AurasAndInteractiveSavesMixin } from "./automations/auras-and-interactive-saves.js";
import { ChatHooksMixin } from "./automations/chat-hooks.js";
import { SummonTokensMixin } from "./automations/summon-tokens.js";
import { EchoesAndDarkVitalityMixin } from "./automations/echoes-and-dark-vitality.js";
import { SpellAutomationsMixin } from "./automations/spell-automations.js";

function applyStaticMixins(targetClass, mixins) {
  for (const mixin of mixins) {
    const descriptors = Object.getOwnPropertyDescriptors(mixin);
    for (const [key, desc] of Object.entries(descriptors)) {
      if (key === "length" || key === "name" || key === "prototype") continue;
      if (Object.prototype.hasOwnProperty.call(targetClass, key)) {
        throw new Error(`[AltarionAutomationManager] Duplicate static mixin member detected: ${key}`);
      }
      Object.defineProperty(targetClass, key, desc);
    }
  }
}

export class AltarionAutomationManager {
  static _initialized = false;

  /**
   * Track pre-update HP values on actors to detect exact damage taken for Ancestral Tether
   */
  static _preUpdateHp = new Map();

  /**
   * Bridge unclamped `dnd5e.preApplyDamage` Arcane Ward absorptions into `preUpdateActor` / `updateActor`
   */
  static _pendingWardAbsorption = new Map();

  /**
   * Track most recent spell cast slot level & school across consumption/post-use/roll hooks
   */
  static _lastSpellCastContext = null;

  /**
   * Prevent duplicate Arcane Ward triggers
   */
  static _lastArcaneWardSpellTriggerKey = null;

  /**
   * Prevent duplicate Mass Healing Word dialogs & preserve detected 2014/2024 base dice across hooks
   */
  static _lastMassHealingWordTriggerKey = null;
  static _mhwDetectedBaseDice = new Map();

  /**
   * Track most recent Save DC & feature context so failed saving throws automatically receive status effects
   */
  static _pendingSaveContext = null;

  /**
   * Track most recent Linked Casting spell usage so subsequent rolls / ActiveEffects apply to both Altarion & Aitusa
   */
  static _activeLinkedCast = null;

  static init() {
    globalThis.AltarionAutomationManager = this;
    if (this._initialized) return;
    this._initialized = true;

    this.registerStatusEffects();
    this.registerTempHpStackingWrappers();
    this.registerDialogHooks();
    this.registerActivityHooks();
    this.registerRollHooks();
    this.registerActorAndCombatHooks();
    this.registerChatHooks();
    this.registerSummonTokenHooks();
    this.registerEssenceHarvestEchoesGM();
    this.registerKyrionDarkVitalityHooks();
    this.registerConcentrationPopupWrapper();
    this.registerDnd5eEffectApplyRelay();

    console.log("[Altarion & Aitusa] AltarionAutomationManager initialized.");
  }

  /**
   * Wrap `Actor5e#applyTempHP` and `Actor5e#applyDamage` so that when an actor has
   * "Abjuration Bulwark" active and their current Temporary Hit Points are > 0 and < 4 * character level,
   * newly gained Temporary Hit Points are ADDED to the current total instead of replacing it.
   */
  static registerTempHpStackingWrappers() {
    const wrapActorProto = () => {
      const proto = CONFIG.Actor?.documentClass?.prototype || Actor?.implementation?.prototype;
      if (!proto || proto._altarionAbjurationBulwarkWrapped) return;
      proto._altarionAbjurationBulwarkWrapped = true;

      if (typeof proto.applyTempHP === "function") {
        const origApplyTempHP = proto.applyTempHP;
        proto.applyTempHP = async function (amount = 0, options = {}) {
          const gained = Math.floor(Number(amount) || 0);
          if (gained > 0 && AltarionAutomationManager.hasStatus(this, "abjuration-bulwark")) {
            const curTemp = Math.max(0, Number(this.system?.attributes?.hp?.temp ?? 0));
            const charLvl = Math.max(1, Number(this.system?.details?.level ?? 4));
            const threshold = 4 * charLvl;
            if (curTemp > 0 && curTemp < threshold) {
              const newTemp = curTemp + gained;
              ui.notifications?.info?.(
                `[Abjuration Bulwark] Stacked +${gained} Temporary HP on ${this.name} (${curTemp} → ${newTemp} Temp HP)!`
              );
              return this.update({ "system.attributes.hp.temp": newTemp }, options);
            }
          }
          return origApplyTempHP.call(this, amount, options);
        };
      }

      if (typeof proto.applyDamage === "function") {
        const origApplyDamage = proto.applyDamage;
        proto.applyDamage = async function (damages = [], options = {}) {
          if (Array.isArray(damages) && AltarionAutomationManager.hasStatus(this, "abjuration-bulwark")) {
            const curTemp = Math.max(0, Number(this.system?.attributes?.hp?.temp ?? 0));
            const charLvl = Math.max(1, Number(this.system?.details?.level ?? 4));
            const threshold = 4 * charLvl;
            if (curTemp > 0 && curTemp < threshold) {
              let hasTempHpEntry = false;
              let totalGainedTemp = 0;
              for (const d of damages) {
                if (d?.type === "temphp" && Number(d.value) > 0) {
                  hasTempHpEntry = true;
                  totalGainedTemp += Math.floor(Number(d.value));
                }
              }
              if (hasTempHpEntry && totalGainedTemp > 0) {
                const stackedTotal = curTemp + totalGainedTemp;
                let assigned = false;
                damages = damages.map(d => {
                  if (d?.type === "temphp" && Number(d.value) > 0) {
                    if (!assigned) {
                      assigned = true;
                      return { ...d, value: stackedTotal };
                    }
                    return { ...d, value: 0 };
                  }
                  return d;
                });
                ui.notifications?.info?.(
                  `[Abjuration Bulwark] Stacked +${totalGainedTemp} Temporary HP on ${this.name} (${curTemp} → ${stackedTotal} Temp HP)!`
                );
              }
            }
          }
          return origApplyDamage.call(this, damages, options);
        };
      }
    };

    if (CONFIG.Actor?.documentClass) {
      wrapActorProto();
    } else {
      Hooks.once("setup", wrapActorProto);
    }
  }

}

applyStaticMixins(AltarionAutomationManager, [
  ConcentrationManagerMixin,
  StatusAndSocketRelayMixin,
  DialogAndActivityHooksMixin,
  RollAndCombatHooksMixin,
  TetherWardAndHealingMixin,
  AurasAndInteractiveSavesMixin,
  ChatHooksMixin,
  SummonTokensMixin,
  EchoesAndDarkVitalityMixin,
  SpellAutomationsMixin
]);

globalThis.AltarionAutomationManager = AltarionAutomationManager;
