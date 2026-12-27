/**
 * Character Synchronizer & Homebrew Configuration for: FLINN
 * - Dual Races: Halfling (Mark of Healing) (ERLW) + Aasimar (Protector) (VGM)
 * - Primary Class: Wizard (Default Level 4) — Subclass: School of Divination (PHB)
 * - Secondary Class: Cleric (Default Level 2) — Subclass: Knowledge Domain (PHB)
 * - Special Spellcasting Rule:
 *   - Cleric secondary class contributes as a Half-Caster to Flinn's spell slot progression:
 *     `effectiveCasterLevel = wizardLevel + Math.floor(clericLevel / 2)`
 *     (e.g., at Wizard 4 / Cleric 2 -> Caster Level 5 -> 4 Lvl-1, 3 Lvl-2, 2 Lvl-3 slots).
 *   - Flinn can prepare both Cleric and Wizard spells up to his maximum spell slot level (`maxSlotLevel`).
 *   - All PHB Cleric spells for levels `1..maxSlotLevel` are automatically imported and tagged as Cleric (Yellow/Gold),
 *     while Wizard spells are tagged as Wizard (Blue).
 * - Exclusive Feature: "Intuitive Arcanum" (Fortune's Knowledge + Accidental Casting with scaling DC & Wild Magic Surge on failure).
 * - Exclusive Spell: "Paths of Destiny" (2nd-level Divination, 1/Long Rest Free Cast + Spell Slot Cast, Reaction d20 Twist in chat).
 * - Interactive Choice Dialog: Blessings of Knowledge (2 skills from Arcana, History, Nature, Religion gain Expertise).
 */

import { OtherPlayersBase } from "./OtherPlayersBase.js";
import { ArcanePlagueManager } from "../scripts/arcane-plague.js";
import { AltarionAutomationManager } from "../scripts/automations.js";
import { createV2Dialog, CoriaWindowThemeManager } from "../scripts/dialog-v2.js";
import { CoriaRollLedger } from "../scripts/roll-ledger.js";
import { isIgnoredBackupActor, shouldThisClientRunAutoSync } from "../scripts/sync-guard.js";

import { FlinnPortentAndBrowserMixin } from "./flinn/portent-and-browser.js";
import { FlinnReactionsAndHooksMixin } from "./flinn/reactions-and-hooks.js";
import { FlinnIntuitiveArcanumAndSyncMixin } from "./flinn/intuitive-arcanum-and-sync.js";

const MODULE_ID = "altarion-aitusa";
let _cachedFlinnActorId = null;

function applyStaticMixins(targetClass, mixins) {
  for (const mixin of mixins) {
    const descriptors = Object.getOwnPropertyDescriptors(mixin);
    for (const [key, desc] of Object.entries(descriptors)) {
      if (key === "length" || key === "name" || key === "prototype") continue;
      if (Object.prototype.hasOwnProperty.call(targetClass, key)) {
        throw new Error(`[${targetClass.name}] Duplicate static mixin member detected: ${key}`);
      }
      Object.defineProperty(targetClass, key, desc);
    }
  }
}

export class FlinnManager {
  static CHARACTER_NAME = "Flinn";
  static _hooksInitialized = false;

  static PRIMARY_CLASS = {
    name: "Wizard",
    identifier: "wizard",
    source: "PHB",
    defaultLevel: 4,
    saves: ["int", "wis"],
    subclass: {
      name: "School of Divination",
      shortName: "Divination",
      source: "PHB",
      unlockLevel: 2
    }
  };

  static SECONDARY_CLASS = {
    name: "Cleric",
    identifier: "cleric",
    source: "PHB",
    defaultLevel: 2,
    subclass: {
      name: "Knowledge Domain",
      shortName: "Knowledge",
      source: "PHB",
      unlockLevel: 1
    }
  };

  static WIZARD_CLASS_FEATURES = [
    { name: "Spellcasting", level: 1, source: "PHB" },
    { name: "Arcane Recovery", level: 1, source: "PHB" },
    { name: "Arcane Tradition", level: 2, source: "PHB" },
    { name: "Cantrip Formulas", level: 3, source: "TCE" },
    { name: "Ability Score Improvement", level: 4, source: "PHB" },
    { name: "Ability Score Improvement", level: 8, source: "PHB" },
    { name: "Ability Score Improvement", level: 12, source: "PHB" },
    { name: "Ability Score Improvement", level: 16, source: "PHB" },
    { name: "Spell Mastery", level: 18, source: "PHB" },
    { name: "Ability Score Improvement", level: 19, source: "PHB" },
    { name: "Signature Spells", level: 20, source: "PHB" }
  ];

  static DIVINATION_SUBCLASS_FEATURES = [
    { name: "Divination Savant", level: 2, source: "PHB" },
    { name: "Portent", level: 2, source: "PHB" },
    { name: "Expert Divination", level: 6, source: "PHB" },
    { name: "The Third Eye", level: 10, source: "PHB" },
    { name: "Greater Portent", level: 14, source: "PHB" }
  ];

  static CLERIC_CLASS_FEATURES = [
    { name: "Spellcasting", level: 1, source: "PHB" },
    { name: "Divine Domain", level: 1, source: "PHB" },
    { name: "Channel Divinity", level: 2, source: "PHB" },
    { name: "Channel Divinity: Turn Undead", level: 2, source: "PHB" },
    { name: "Channel Divinity: Harness Divine Power", level: 2, source: "TCE" },
    { name: "Ability Score Improvement", level: 4, source: "PHB" },
    { name: "Cantrip Versatility", level: 4, source: "TCE" },
    { name: "Destroy Undead", level: 5, source: "PHB" },
    { name: "Ability Score Improvement", level: 8, source: "PHB" },
    { name: "Blessed Strikes", level: 8, source: "TCE" },
    { name: "Divine Intervention", level: 10, source: "PHB" },
    { name: "Ability Score Improvement", level: 12, source: "PHB" },
    { name: "Ability Score Improvement", level: 16, source: "PHB" },
    { name: "Ability Score Improvement", level: 19, source: "PHB" }
  ];

  static KNOWLEDGE_SUBCLASS_FEATURES = [
    { name: "Domain Spells", level: 1, source: "PHB" },
    { name: "Blessings of Knowledge", level: 1, source: "PHB" },
    { name: "Channel Divinity: Knowledge of the Ages", level: 2, source: "PHB" },
    { name: "Channel Divinity: Read Thoughts", level: 6, source: "PHB" },
    { name: "Potent Spellcasting", level: 8, source: "PHB" },
    { name: "Visions of the Past", level: 17, source: "PHB" }
  ];

  /**
   * Complete 2014 PHB Cleric Spell List by Spell Level (1 to 9).
   */
  static PHB_CLERIC_SPELLS_BY_LEVEL = {
    1: [
      "Bane",
      "Bless",
      "Command",
      "Create or Destroy Water",
      "Cure Wounds",
      "Detect Evil and Good",
      "Detect Magic",
      "Detect Poison and Disease",
      "Guiding Bolt",
      "Healing Word",
      "Inflict Wounds",
      "Protection from Evil and Good",
      "Purify Food and Drink",
      "Sanctuary",
      "Shield of Faith"
    ],
    2: [
      "Aid",
      "Augury",
      "Blindness/Deafness",
      "Calm Emotions",
      "Continual Flame",
      "Enhance Ability",
      "Find Traps",
      "Gentle Repose",
      "Hold Person",
      "Lesser Restoration",
      "Locate Object",
      "Prayer of Healing",
      "Protection from Poison",
      "Silence",
      "Spiritual Weapon",
      "Warding Bond",
      "Zone of Truth"
    ],
    3: [
      "Animate Dead",
      "Beacon of Hope",
      "Bestow Curse",
      "Clairvoyance",
      "Create Food and Water",
      "Daylight",
      "Dispel Magic",
      "Feign Death",
      "Glyph of Warding",
      "Magic Circle",
      "Mass Healing Word",
      "Meld into Stone",
      "Protection from Energy",
      "Remove Curse",
      "Revivify",
      "Sending",
      "Speak with Dead",
      "Spirit Guardians",
      "Tongues",
      "Water Walk"
    ],
    4: [
      "Banishment",
      "Control Water",
      "Death Ward",
      "Divination",
      "Freedom of Movement",
      "Guardian of Faith",
      "Locate Creature",
      "Stone Shape"
    ],
    5: [
      "Commune",
      "Contagion",
      "Dispel Evil and Good",
      "Flame Strike",
      "Geas",
      "Greater Restoration",
      "Hallow",
      "Insect Plague",
      "Legend Lore",
      "Mass Cure Wounds",
      "Planar Binding",
      "Raise Dead",
      "Scrying"
    ],
    6: [
      "Blade Barrier",
      "Create Undead",
      "Find the Path",
      "Forbiddance",
      "Harm",
      "Heal",
      "Heroes' Feast",
      "Planar Ally",
      "True Seeing",
      "Word of Recall"
    ],
    7: [
      "Conjure Celestial",
      "Divine Word",
      "Etherealness",
      "Fire Storm",
      "Plane Shift",
      "Regenerate",
      "Resurrection",
      "Symbol"
    ],
    8: [
      "Antimagic Field",
      "Control Weather",
      "Earthquake",
      "Holy Aura"
    ],
    9: [
      "Astral Projection",
      "Gate",
      "Mass Heal",
      "True Resurrection"
    ]
  };

  /**
   * Official 5e Wild Magic Surge Table (1d100) for Intuitive Arcanum failures.
   */
  static WILD_MAGIC_SURGE_TABLE = [
    [1, 2, "Roll on this table at the start of each of your turns for the next minute, ignoring this result on subsequent rolls."],
    [3, 4, "For the next minute, you can see any invisible creature if you have line of sight to it."],
    [5, 6, "A modron chosen and controlled by the DM appears in an unoccupied space within 5 feet of you, then disappears 1 minute later."],
    [7, 8, "You cast Fireball as a 3rd-level spell centered on yourself."],
    [9, 10, "You cast Magic Missile as a 5th-level spell."],
    [11, 12, "Roll a d10. Your height changes by a number of inches equal to the roll. If the roll is odd, you shrink. If the roll is even, you grow."],
    [13, 14, "You cast Confusion centered on yourself."],
    [15, 16, "For the next minute, you regain 5 hit points at the start of each of your turns."],
    [17, 18, "You grow a long beard made of feathers that remains until you sneeze, at which point the feathers explode out from your face."],
    [19, 20, "You cast Grease centered on yourself."],
    [21, 22, "Creatures have disadvantage on saving throws against the next spell you cast in the next minute that involves a saving throw."],
    [23, 24, "Your skin turns a vibrant shade of blue. A Remove Curse spell can end this effect."],
    [25, 26, "An eye appears on your forehead for the next minute. During that time, you have advantage on Wisdom (Perception) checks that rely on sight."],
    [27, 28, "For the next minute, all your spells with a casting time of 1 action have a casting time of 1 bonus action."],
    [29, 30, "You teleport up to 60 feet to an unoccupied space of your choice that you can see."],
    [31, 32, "You are transported to the Astral Plane until the end of your next turn, after which time you return to the space you previously occupied."],
    [33, 34, "Maximize the damage of the next damaging spell you cast within the next minute."],
    [35, 36, "Roll a d10. Your age changes by a number of years equal to the roll. If the roll is odd, you get younger (minimum 1 year old). If the roll is even, you get older."],
    [37, 38, "1d6 flumphs controlled by the DM appear in unoccupied spaces within 60 feet of you and are frightened of you. They vanish after 1 minute."],
    [39, 40, "You regain 2d10 hit points."],
    [41, 42, "You turn into a potted plant until the start of your next turn. While a plant, you are incapacitated and have vulnerability to all damage."],
    [43, 44, "For the next minute, you can teleport up to 20 feet as a bonus action on each of your turns."],
    [45, 46, "You cast Levitate on yourself."],
    [47, 48, "A unicorn controlled by the DM appears in a space within 5 feet of you, then disappears 1 minute later."],
    [49, 50, "You can't speak for the next minute. Whenever you try, pink bubbles float out of your mouth."],
    [51, 52, "A spectral shield hovers near you for the next minute, granting you a +2 bonus to AC and immunity to Magic Missile."],
    [53, 54, "You are immune to being intoxicated by alcohol for the next 5d6 days."],
    [55, 56, "Your hair falls out but grows back within 24 hours."],
    [57, 58, "For the next minute, any flammable object you touch that isn't being worn or carried by another creature bursts into flame."],
    [59, 60, "You regain your lowest-level expended spell slot."],
    [61, 62, "For the next minute, you must shout when you speak."],
    [63, 64, "You cast Fog Cloud centered on yourself."],
    [65, 66, "Up to three creatures you choose within 30 feet of you take 4d10 lightning damage."],
    [67, 68, "You are frightened by the nearest creature until the end of your next turn."],
    [69, 70, "Each creature within 30 feet of you becomes invisible for the next minute. The invisibility ends on a creature when it attacks or casts a spell."],
    [71, 72, "You gain resistance to all damage for the next minute."],
    [73, 74, "A random creature within 60 feet of you becomes poisoned for 1d4 hours."],
    [75, 76, "You glow with bright light in a 30-foot radius for the next minute. Any creature that ends its turn within 5 feet of you is blinded until the end of its next turn."],
    [77, 78, "You cast Polymorph on yourself. If you fail the saving throw, you turn into a sheep for the spell's duration."],
    [79, 80, "Illusory butterflies and flower petals flutter in the air within 10 feet of you for the next minute."],
    [81, 82, "You can take one additional action immediately."],
    [83, 84, "Each creature within 30 feet of you takes 1d10 necrotic damage. You regain hit points equal to the sum of the necrotic damage dealt."],
    [85, 86, "You cast Mirror Image."],
    [87, 88, "You cast Fly on a random creature within 60 feet of you."],
    [89, 90, "You become invisible for the next minute. During that time, other creatures can't hear you. The invisibility ends if you attack or cast a spell."],
    [91, 92, "If you die within the next minute, you immediately come back to life as if by the Reincarnate spell."],
    [93, 94, "Your size increases by one size category for the next minute."],
    [95, 96, "You and all creatures within 30 feet of you gain vulnerability to piercing damage for the next minute."],
    [97, 98, "You are surrounded by faint, ethereal music for the next minute."],
    [99, 100, "You regain all expended Sorcery Points / regain 1 expended spell slot of your highest level."]
  ];

  static register() {
    globalThis.FlinnManager = this;
    OtherPlayersBase.registerCharacterHandler(this.CHARACTER_NAME, this);
    this.registerFlinnHooks();
    Hooks.once("ready", async () => {
      try {
        if (!shouldThisClientRunAutoSync(null)) return;
        const flinn = this.getFlinnActor();
        if (flinn && shouldThisClientRunAutoSync(flinn)) {
          const expectedSig = OtherPlayersBase.getPersistentSyncSignature(flinn, this);
          if (expectedSig && flinn.getFlag(MODULE_ID, "lastFullSyncSig") === expectedSig) return;
          await this.ensureSpiritualWeaponConfigured(flinn);
          await this.ensureHarnessDivinePowerConfigured(flinn);
          await this.ensureAidSpellConfigured(flinn);
          await this.ensureMassHealingWordSpellConfigured(flinn);
        }
      } catch (_e) {
        // ignore
      }
    });
  }

  static isFlinn(actor) {
    if (!actor || isIgnoredBackupActor(actor)) return false;
    const norm = String(actor.name || "").trim().toLowerCase();
    const base = this.CHARACTER_NAME.toLowerCase();
    return norm === base || norm === "flinn encantor" || norm.startsWith(`${base} `);
  }

  static getFlinnActor() {
    if (_cachedFlinnActorId && game.actors?.get) {
      const cached = game.actors.get(_cachedFlinnActorId);
      if (cached && this.isFlinn(cached)) return cached;
      _cachedFlinnActorId = null;
    }
    const candidates = (game.actors ? Array.from(game.actors) : []).filter(a => this.isFlinn(a));
    const found =
      candidates.find(a => String(a.name || "").trim().toLowerCase() === "flinn encantor") ||
      candidates[0] ||
      null;
    if (found?.id) _cachedFlinnActorId = found.id;
    return found;
  }

  /**
   * Check whether the current connected user (`game.user`) is the GM or the player who controls `actor`.
   * Used to restrict scene widgets and chat reaction buttons to ONLY the GM and the involved player(s).
   * Explicitly ignores Backup actors (`*_Backup` / `*_Bakcup`) even if a user's `character` still pointed to one!
   */
  static isUserControllerOf(actor) {
    if (!actor || !game.user) return false;
    if (isIgnoredBackupActor(actor)) return false;
    if (game.user.isGM) return true;

    const actorLower = String(actor.name || "").trim().toLowerCase();

    // 1. Check Foundry user's assigned character (ignoring any Backup sheet assignment!)
    const rawAssigned = game.user.character;
    const assignedChar = rawAssigned && !isIgnoredBackupActor(rawAssigned) ? rawAssigned : null;
    if (assignedChar) {
      if (assignedChar.id === actor.id) return true;
      // Allow Altarion's controller to control BOTH Altarion (Talendris) & companion Aitusa
      const assignedLower = String(assignedChar.name || "").trim().toLowerCase();
      const assignedIsAltarionPair =
        assignedLower === "altarion" ||
        assignedLower.startsWith("altarion ") ||
        assignedLower === "aitusa" ||
        assignedLower.startsWith("aitusa ");
      const actorIsAltarionPair =
        actorLower === "altarion" ||
        actorLower.startsWith("altarion ") ||
        actorLower === "aitusa" ||
        actorLower.startsWith("aitusa ");
      if (assignedIsAltarionPair && actorIsAltarionPair) {
        return true;
      }
    }

    // 2. Match explicit Foundry User Name -> Live Character binding
    //    (guarantees player users "Altarion", "Parva", "Kyrion", "Flinn" ALWAYS see their buttons even if user.character was stale!)
    const userLower = String(game.user.name || "").trim().toLowerCase();
    const isAltarionUser = userLower === "altarion" || userLower.startsWith("altarion ");
    const isParvaUser = userLower === "parva" || userLower.startsWith("parva ");
    const isKyrionUser = userLower === "kyrion" || userLower.startsWith("kyrion ");
    const isFlinnUser = userLower === "flinn" || userLower.startsWith("flinn ");

    if (
      isAltarionUser &&
      (actorLower === "altarion" ||
        actorLower.startsWith("altarion ") ||
        actorLower === "aitusa" ||
        actorLower.startsWith("aitusa "))
    ) {
      return true;
    }
    if (isParvaUser && (actorLower === "parva" || actorLower.startsWith("parva "))) {
      return true;
    }
    if (isKyrionUser && (actorLower === "kyrion" || actorLower.startsWith("kyrion "))) {
      return true;
    }
    if (isFlinnUser && (actorLower === "flinn" || actorLower.startsWith("flinn "))) {
      return true;
    }

    // 3. Direct per-user OWNER permission on the actor (not merely world default)
    const directPerm = Number(actor.ownership?.[game.user.id] ?? -1);
    if (directPerm >= (CONST.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3)) {
      return true;
    }

    // 4. Fallback when user has no live assigned character at all
    if (!assignedChar) {
      return Boolean(actor.isOwner);
    }

    return false;
  }

  static isUserFlinnController(flinn = null) {
    flinn = flinn || this.getFlinnActor();
    if (!game.user) return false;
    if (game.user.isGM) return true;
    if (!flinn) return false;
    return this.isUserControllerOf(flinn);
  }

}

applyStaticMixins(FlinnManager, [
  FlinnPortentAndBrowserMixin,
  FlinnReactionsAndHooksMixin,
  FlinnIntuitiveArcanumAndSyncMixin
]);

FlinnManager.register();
