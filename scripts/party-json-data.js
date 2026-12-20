/**
 * Curated Character JSON Snapshot Data Facade (Aitusa, Altarion Talendris, Flinn Encantor, Kyrion, Parva)
 * Preserves 100% of original public exports while delegating per-character data to `scripts/party-data/*.js`.
 */

import { PARTY_DATA_AITUSA } from "./party-data/aitusa.js";
import { PARTY_DATA_ALTARION } from "./party-data/altarion.js";
import { PARTY_DATA_FLINN } from "./party-data/flinn.js";
import { PARTY_DATA_KYRION } from "./party-data/kyrion.js";
import { PARTY_DATA_PARVA } from "./party-data/parva.js";

export const PARTY_JSON_SYNC_VERSION = 3;

export const EXTERNAL_IMG_MIGRATION_MAP = {
  "https://cdn.5e.tools/2024/img/items/DMG/Bag%20of%20Holding.webp": "icons/containers/bags/coinpouch-cloth-purple.webp",
  "https://cdn.5e.tools/2024/img/items/DMG/Cloak%20of%20Protection.webp": "icons/equipment/back/cloak-collared-blue-gold.webp",
  "https://raw.githubusercontent.com/5etools-mirror-2/5etools-img/main/items/DMG/Sending%20Stones.webp": "icons/commodities/gems/gem-faceted-oval-blue.webp",
  "https://raw.githubusercontent.com/5etools-mirror-2/5etools-img/main/backgrounds/BMT/Rewarded.webp": "icons/sundries/flags/banner-blue.webp",
  "https://raw.githubusercontent.com/5etools-mirror-2/5etools-img/main/backgrounds/BMT/Ruined.webp": "icons/environment/settlement/graveyard-tombstone-night.webp",
  "https://raw.githubusercontent.com/5etools-mirror-2/5etools-img/main/items/PHB/Trinket%20(PHB).webp": "icons/commodities/treasure/brooch-crown-gold.webp",
  "360_F_539323090_rgemn9ld3PWY4BTQ7X2Gz9gxHIblEjld.jpg": "icons/sundries/gaming/rune-card.webp"
};

export const PARTY_JSON_DATA = {
  aitusa: PARTY_DATA_AITUSA,
  altarion: PARTY_DATA_ALTARION,
  flinn: PARTY_DATA_FLINN,
  kyrion: PARTY_DATA_KYRION,
  parva: PARTY_DATA_PARVA
};
