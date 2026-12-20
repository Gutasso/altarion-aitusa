/**
 * Curated Character JSON Snapshot Shard: aitusa
 * Extracted cleanly from scripts/party-json-data.js for low-token agent editing.
 */

export const PARTY_DATA_AITUSA = {
  "sourceName": "Aitusa",
  "currency": {
    "pp": 0,
    "gp": 0,
    "ep": 0,
    "sp": 0,
    "cp": 0
  },
  "tools": {},
  "languages": {
    "value": [
      "common",
      "draconic"
    ],
    "custom": "",
    "communication": {}
  },
  "professionsFlags": {
    "treinosAtivos": [
      "Atributo"
    ],
    "listaTreinamentos": [
      {
        "categoria": "Atributo",
        "nome": "Treinamento de Força",
        "attrKey": "str",
        "acertosAtuais": 0,
        "totalNecessario": 30,
        "dificuldadeEspecifica": "Fácil",
        "infoExtra": "(Valor atual: 14 - Fácil)",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": ""
      },
      {
        "categoria": "Atributo",
        "nome": "Treinamento de Constituição",
        "attrKey": "con",
        "acertosAtuais": 0,
        "totalNecessario": 30,
        "dificuldadeEspecifica": "Fácil",
        "infoExtra": "(Valor atual: 14 - Fácil)",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": ""
      },
      {
        "categoria": "Atributo",
        "nome": "Treinamento de Inteligência",
        "attrKey": "int",
        "acertosAtuais": 0,
        "totalNecessario": 30,
        "dificuldadeEspecifica": "Fácil",
        "infoExtra": "(Valor atual: 14 - Fácil)",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": ""
      }
    ]
  },
  "items": [
    {
      "origId": "Mmo9uud7LwkI3HTY",
      "doc": {
        "name": "Card of the Resonant Arcana (The High Priestess)",
        "type": "equipment",
        "img": "icons/sundries/gaming/rune-card.webp",
        "system": {
          "description": {
            "value": "<p>This rectangular slab of polished black quartz appears to hold a fragment of the night sky within it. While you are attuned to the card, stardust drifts inside the stone to form the illustration of a Major Arcana that resonates with your soul.</p><p data-path-to-node=\"4\">The card has 1 charge. You can expend this charge to use the property of the arcana engraved upon it. The card regains its expended charge daily at dawn.</p><p></p><p><strong>The High Priestess.</strong> While holding this card, you can expend its charge to cast the <em data-path-to-node=\"9\" data-index-in-node=\"81\">detect magic</em> spell without expending a spell slot or requiring components. Additionally, if the user focuses it's sight on an object, creature, or magical effect within 30 feet, it gains truesight against that specific target for 10 minutes.</p>",
            "chat": ""
          },
          "quantity": 1,
          "weight": {
            "value": 0,
            "units": "lb"
          },
          "price": {
            "value": 0,
            "denomination": "gp"
          },
          "rarity": "veryRare",
          "identified": true,
          "attunement": "required",
          "attuned": false,
          "equipped": false,
          "properties": [
            "mgc"
          ],
          "type": {
            "value": "trinket",
            "baseItem": ""
          },
          "armor": {
            "value": null,
            "magicalBonus": null,
            "dex": null
          },
          "uses": {
            "spent": 0,
            "max": "1",
            "recovery": [
              {
                "period": "lr",
                "type": "recoverAll"
              }
            ]
          },
          "activities": {
            "resArcHighPri001": {
              "_id": "resArcHighPri001",
              "type": "utility",
              "name": "Use The High Priestess (Detect Magic + Truesight 30 ft)",
              "activation": {
                "type": "action",
                "value": 1,
                "condition": "",
                "override": false
              },
              "consumption": {
                "targets": [
                  {
                    "type": "itemUses",
                    "value": "1",
                    "target": "",
                    "scaling": {}
                  }
                ],
                "scaling": {
                  "allowed": false,
                  "max": ""
                },
                "spellSlot": false
              },
              "description": {
                "chatFlavor": "Expends 1 charge to cast Detect Magic (no spell slot or components) and grants Truesight 30 ft for 10 minutes."
              },
              "duration": {
                "concentration": false,
                "value": "",
                "units": "inst",
                "special": "",
                "override": false
              },
              "effects": [],
              "range": {
                "value": null,
                "units": "self",
                "special": "",
                "override": false
              },
              "target": {
                "template": {
                  "count": "",
                  "contiguous": false,
                  "type": "",
                  "size": "",
                  "width": "",
                  "height": "",
                  "units": "ft"
                },
                "affects": {
                  "count": "",
                  "type": "",
                  "choice": false,
                  "special": ""
                },
                "prompt": false,
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "roll": {
                "prompt": false,
                "visible": false,
                "name": "",
                "formula": ""
              },
              "sort": 0
            }
          },
          "source": {
            "custom": "Coria Homebrew",
            "rules": "2014"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0,
        "flags": {
          "dnd5e": {},
          "altarion-aitusa": {
            "isResonantArcanaCard": true,
            "resonantArcanaKey": "high-priestess"
          }
        }
      }
    }
  ],
  "abilities": {
    "str": {
      "value": 14,
      "proficient": 0
    },
    "dex": {
      "value": 10,
      "proficient": 0
    },
    "con": {
      "value": 14,
      "proficient": 1
    },
    "int": {
      "value": 14,
      "proficient": 1
    },
    "wis": {
      "value": 12,
      "proficient": 0
    },
    "cha": {
      "value": 8,
      "proficient": 0
    }
  },
  "skills": {
    "arc": 1,
    "inv": 1
  },
  "spells": [
    {
      "origId": "fPJaXYufCQDKTLhh",
      "doc": {
        "name": "Comprehend Languages",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "224",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>For the duration, you understand the literal meaning of any spoken language that you hear. You also understand any written language that you see, but you must be touching the surface on which the words are written. It takes about 1 minute to read one page of text.</p><p>This spell doesn't decode secret messages in a text or a glyph, such as an arcane sigil, that isn't part of a written language.</p></div>",
            "chat": ""
          },
          "level": 1,
          "school": "div",
          "properties": [
            "vocal",
            "somatic",
            "material",
            "ritual"
          ],
          "materials": {
            "value": "a pinch of soot and salt",
            "consumed": false,
            "cost": 0,
            "supply": 0
          },
          "target": {
            "affects": {
              "type": "self",
              "count": "0",
              "choice": false
            },
            "template": {
              "units": "self",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "0",
            "units": "self"
          },
          "activation": {
            "type": "action",
            "condition": "",
            "value": 1
          },
          "duration": {
            "value": "1",
            "units": "hour"
          },
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 1,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "utility",
              "activation": {
                "type": "action",
                "override": false
              },
              "consumption": {
                "targets": [],
                "scaling": {
                  "allowed": false,
                  "max": ""
                },
                "spellSlot": true
              },
              "description": {
                "chatFlavor": ""
              },
              "duration": {
                "units": "inst",
                "concentration": false,
                "override": false
              },
              "effects": [],
              "range": {
                "units": "self",
                "override": false
              },
              "target": {
                "prompt": true,
                "template": {
                  "contiguous": false,
                  "stationary": false,
                  "units": "ft"
                },
                "affects": {
                  "choice": false
                },
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "roll": {
                "formula": "",
                "name": "",
                "prompt": false,
                "visible": false
              },
              "img": null,
              "sort": 0,
              "flags": {},
              "visibility": {
                "level": {},
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false
              }
            }
          },
          "identifier": "comprehend-languages"
        },
        "img": "icons/skills/trades/academics-book-study-runes.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "comprehend%20languages_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "77uItCmffdlEIT3O",
      "doc": {
        "name": "Cure Wounds",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "230",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>A creature you touch regains a number of hit points equal to [[/r 1d8]] + your spellcasting ability modifier. This spell has no effect on undead or constructs.</p></div><div class=\"rd__b  rd__b--3\"><div data-roll-name-ancestor=\"At Higher Levels\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">At Higher Levels.</span></span> <p>When you cast this spell using a spell slot of 2nd level or higher, the healing increases by [[/r 1d8]] for each slot level above 1st.</p></div></div>",
            "chat": ""
          },
          "level": 1,
          "school": "evo",
          "properties": [
            "vocal",
            "somatic"
          ],
          "materials": {
            "value": "",
            "consumed": false,
            "cost": 0,
            "supply": 0
          },
          "target": {
            "affects": {
              "type": "creature",
              "count": "1",
              "choice": false
            },
            "template": {
              "units": "touch",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "0",
            "units": "touch"
          },
          "activation": {
            "type": "action",
            "condition": "",
            "value": 1
          },
          "duration": {
            "value": "",
            "units": "inst"
          },
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 1,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "heal",
              "activation": {
                "type": "action",
                "override": false
              },
              "consumption": {
                "targets": [],
                "scaling": {
                  "allowed": false,
                  "max": ""
                },
                "spellSlot": true
              },
              "description": {
                "chatFlavor": ""
              },
              "duration": {
                "units": "inst",
                "concentration": false,
                "override": false
              },
              "effects": [],
              "range": {
                "units": "self",
                "override": false
              },
              "target": {
                "prompt": true,
                "template": {
                  "contiguous": false,
                  "stationary": false,
                  "units": "ft"
                },
                "affects": {
                  "choice": false
                },
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "healing": {
                "number": 1,
                "denomination": 8,
                "bonus": "@mod",
                "types": [
                  "healing"
                ],
                "custom": {
                  "enabled": false,
                  "formula": ""
                },
                "scaling": {
                  "mode": "whole",
                  "number": 1,
                  "formula": ""
                }
              },
              "img": null,
              "sort": 0,
              "flags": {},
              "visibility": {
                "level": {},
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false
              }
            }
          },
          "identifier": "cure-wounds"
        },
        "img": "icons/magic/life/cross-flared-green.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "cure%20wounds_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "oSss2qylemox75do",
      "doc": {
        "name": "Detect Magic",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "231",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>For the duration, you sense the presence of magic within 30 feet of you. If you sense magic in this way, you can use your action to see a faint aura around any visible creature or object in the area that bears magic, and you learn its <a href=\"https://5e.tools/book.html#PHB,10,the%20schools%20of%20magic,0\">school of magic</a>, if any.</p><p>The spell can penetrate most barriers, but it is blocked by 1 foot of stone, 1 inch of common metal, a thin sheet of lead, or 3 feet of wood or dirt.</p></div>",
            "chat": ""
          },
          "level": 1,
          "school": "div",
          "properties": [
            "vocal",
            "somatic",
            "ritual",
            "concentration"
          ],
          "materials": {
            "value": "",
            "consumed": false,
            "cost": 0,
            "supply": 0
          },
          "target": {
            "affects": {
              "choice": false
            },
            "template": {
              "units": "ft",
              "type": "radius",
              "size": "30",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "0",
            "units": "self"
          },
          "activation": {
            "type": "action",
            "condition": "",
            "value": 1
          },
          "duration": {
            "value": "10",
            "units": "minute"
          },
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 1,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "utility",
              "activation": {
                "type": "action",
                "override": false
              },
              "consumption": {
                "targets": [],
                "scaling": {
                  "allowed": false,
                  "max": ""
                },
                "spellSlot": true
              },
              "description": {
                "chatFlavor": ""
              },
              "duration": {
                "units": "inst",
                "concentration": false,
                "override": false
              },
              "effects": [],
              "range": {
                "units": "self",
                "override": false
              },
              "target": {
                "prompt": true,
                "template": {
                  "contiguous": false,
                  "stationary": false,
                  "units": "ft"
                },
                "affects": {
                  "choice": false
                },
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "roll": {
                "formula": "",
                "name": "",
                "prompt": false,
                "visible": false
              },
              "img": null,
              "sort": 0,
              "flags": {},
              "visibility": {
                "level": {},
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false
              }
            }
          },
          "identifier": "detect-magic"
        },
        "img": "icons/magic/unholy/hands-cloud-light-pink.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "detect%20magic_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "SEbWYySCfjacymow",
      "doc": {
        "name": "Find Familiar",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "240",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You gain the service of a familiar, a spirit that takes an animal form you choose: @creature[bat], @creature[cat], @creature[crab], @creature[frog] (toad), @creature[hawk], @creature[lizard], @creature[octopus], @creature[owl], @creature[poisonous snake], fish (@creature[quipper]), @creature[rat], @creature[raven], @creature[sea horse], @creature[spider], or @creature[weasel]. Appearing in an unoccupied space within range, the familiar has the statistics of the chosen form, though it is a celestial, fey, or fiend (your choice) instead of a beast.</p><p><i class=\"ve-muted\">Additional <a href=\"https://5e.tools/bestiary.html#blankhash,flstmiscellaneous:familiar=1\">animal form choices</a> may be available at the DM's discretion.</i></p><p>Your familiar acts independently of you, but it always obeys your commands. In combat, it rolls its own initiative and acts on its own turn. A familiar can't attack, but it can take other actions as normal.</p><p>When the familiar drops to 0 hit points, it disappears, leaving behind no physical form. It reappears after you cast this spell again. As an action, you can temporarily dismiss the familiar to a pocket dimension. Alternatively, you can dismiss it forever. As an action while it is temporarily dismissed, you can cause it to reappear in any unoccupied space within 30 feet of you. Whenever the familiar drops to 0 hit points or disappears into the pocket dimension, it leaves behind in its space anything it was wearing or carrying.</p><p>While your familiar is within 100 feet of you, you can communicate with it telepathically. Additionally, as an action, you can see through your familiar's eyes and hear what it hears until the start of your next turn, gaining the benefits of any special senses that the familiar has. During this time, you are &amp;Reference[condition=deafened]{deaf} and &amp;Reference[condition=blinded]{blind} with regard to your own senses.</p><p>You can't have more than one familiar at a time. If you cast this spell while you already have a familiar, you instead cause it to adopt a new form. Choose one of the forms from the above list. Your familiar transforms into the chosen creature.</p><p>Finally, when you cast a spell with a range of touch, your familiar can deliver the spell as if it had cast the spell. Your familiar must be within 100 feet of you, and it must use its reaction to deliver the spell when you cast it. If the spell requires an attack roll, you use your attack modifier for the roll.</p></div>",
            "chat": ""
          },
          "level": 1,
          "school": "con",
          "properties": [
            "vocal",
            "somatic",
            "material",
            "ritual"
          ],
          "materials": {
            "value": "10 gp worth of charcoal, incense, and herbs that must be consumed by fire in a brass brazier",
            "consumed": true,
            "cost": 10,
            "supply": 0
          },
          "target": {
            "affects": {
              "type": "space",
              "count": "0",
              "choice": false
            },
            "template": {
              "units": "any",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "10",
            "units": "ft"
          },
          "activation": {
            "type": "hour",
            "condition": "",
            "value": 1
          },
          "duration": {
            "value": "",
            "units": "inst"
          },
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 1,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "summon",
              "activation": {
                "type": "action",
                "override": false
              },
              "consumption": {
                "targets": [],
                "scaling": {
                  "allowed": false,
                  "max": ""
                },
                "spellSlot": true
              },
              "description": {
                "chatFlavor": ""
              },
              "duration": {
                "units": "inst",
                "concentration": false,
                "override": false
              },
              "effects": [],
              "range": {
                "units": "self",
                "override": false
              },
              "target": {
                "prompt": true,
                "template": {
                  "contiguous": false,
                  "stationary": false,
                  "units": "ft"
                },
                "affects": {
                  "choice": false
                },
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "bonuses": {},
              "creatureSizes": [],
              "creatureTypes": [],
              "match": {
                "attacks": false,
                "disposition": false,
                "proficiency": false,
                "saves": false
              },
              "profiles": [],
              "summon": {
                "mode": "",
                "prompt": true
              },
              "visibility": {
                "identifier": "",
                "level": {},
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false
              },
              "img": null,
              "sort": 0,
              "flags": {}
            }
          },
          "identifier": "find-familiar"
        },
        "img": "icons/creatures/birds/corvid-call-sound-glowing.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "find%20familiar_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "cn8rVTywhA6oyUdI",
      "doc": {
        "name": "Identify",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "252",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You choose one object that you must touch throughout the casting of the spell. If it is a magic item or some other magic-imbued object, you learn its properties and how to use them, whether it requires attunement to use, and how many charges it has, if any. You learn whether any spells are affecting the item and what they are. If the item was created by a spell, you learn which spell created it.</p><p>If you instead touch a creature throughout the casting, you learn what spells, if any, are currently affecting it.</p></div>",
            "chat": ""
          },
          "level": 1,
          "school": "div",
          "properties": [
            "vocal",
            "somatic",
            "material",
            "ritual"
          ],
          "materials": {
            "value": "a pearl worth at least 100 gp and an owl feather",
            "consumed": false,
            "cost": 100,
            "supply": 0
          },
          "target": {
            "affects": {
              "type": "object",
              "count": "1",
              "choice": false
            },
            "template": {
              "units": "touch",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "0",
            "units": "touch"
          },
          "activation": {
            "type": "minute",
            "condition": "",
            "value": 1
          },
          "duration": {
            "value": "",
            "units": "inst"
          },
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 1,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "utility",
              "activation": {
                "type": "action",
                "override": false
              },
              "consumption": {
                "targets": [],
                "scaling": {
                  "allowed": false,
                  "max": ""
                },
                "spellSlot": true
              },
              "description": {
                "chatFlavor": ""
              },
              "duration": {
                "units": "inst",
                "concentration": false,
                "override": false
              },
              "effects": [],
              "range": {
                "units": "self",
                "override": false
              },
              "target": {
                "prompt": true,
                "template": {
                  "contiguous": false,
                  "stationary": false,
                  "units": "ft"
                },
                "affects": {
                  "choice": false
                },
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "roll": {
                "formula": "",
                "name": "",
                "prompt": false,
                "visible": false
              },
              "img": null,
              "sort": 0,
              "flags": {},
              "visibility": {
                "level": {},
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false
              }
            }
          },
          "identifier": "identify"
        },
        "img": "icons/sundries/scrolls/scroll-bound-blue-red.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "identify_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "c4UgEcfH6mO1Ejpp",
      "doc": {
        "name": "Light",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "255",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You touch one object that is no larger than 10 feet in any dimension. Until the spell ends, the object sheds bright light in a 20-foot radius and dim light for an additional 20 feet. The light can be colored as you like. Completely covering the object with something opaque blocks the light. The spell ends if you cast it again or dismiss it as an action.</p><p>If you target an object held or worn by a hostile creature, that creature must succeed on a Dexterity saving throw to avoid the spell.</p></div>",
            "chat": ""
          },
          "level": 0,
          "school": "evo",
          "properties": [
            "vocal",
            "material"
          ],
          "materials": {
            "value": "a firefly or phosphorescent moss",
            "consumed": false,
            "cost": 0,
            "supply": 0
          },
          "target": {
            "affects": {
              "type": "object",
              "count": "1",
              "choice": false
            },
            "template": {
              "units": "touch",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "0",
            "units": "touch"
          },
          "activation": {
            "type": "action",
            "condition": "",
            "value": 1
          },
          "duration": {
            "value": "1",
            "units": "hour"
          },
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 2,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "save",
              "activation": {
                "type": "action",
                "override": false
              },
              "consumption": {
                "targets": [],
                "scaling": {
                  "allowed": false,
                  "max": ""
                },
                "spellSlot": true
              },
              "description": {
                "chatFlavor": ""
              },
              "duration": {
                "units": "inst",
                "concentration": false,
                "override": false
              },
              "effects": [],
              "range": {
                "units": "self",
                "override": false
              },
              "target": {
                "prompt": true,
                "template": {
                  "contiguous": false,
                  "stationary": false,
                  "units": "ft"
                },
                "affects": {
                  "choice": false
                },
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "damage": {
                "onSave": "none",
                "parts": []
              },
              "save": {
                "ability": [
                  "dex"
                ],
                "dc": {
                  "calculation": "spellcasting",
                  "formula": ""
                }
              },
              "img": null,
              "sort": 0,
              "flags": {},
              "visibility": {
                "level": {},
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false
              }
            }
          },
          "identifier": "light"
        },
        "img": "icons/magic/light/orb-lightbulb-gray.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "light_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "fGiqphJ9BqqFcxHj",
      "doc": {
        "name": "Longstrider",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "256",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You touch a creature. The target's speed increases by 10 feet until the spell ends.</p></div><div class=\"rd__b  rd__b--3\"><div data-roll-name-ancestor=\"At Higher Levels\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">At Higher Levels.</span></span> <p>When you cast this spell using a spell slot of 2nd level or higher, you can target one additional creature for each slot level above 1st.</p></div></div>",
            "chat": ""
          },
          "level": 1,
          "school": "trs",
          "properties": [
            "vocal",
            "somatic",
            "material",
            "ritual"
          ],
          "materials": {
            "value": "a pinch of dirt",
            "consumed": false,
            "cost": 0,
            "supply": 0
          },
          "target": {
            "affects": {
              "type": "creature",
              "count": "1",
              "choice": false
            },
            "template": {
              "units": "touch",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "0",
            "units": "touch"
          },
          "activation": {
            "type": "action",
            "condition": "",
            "value": 1
          },
          "duration": {
            "value": "1",
            "units": "hour"
          },
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 1,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "utility",
              "activation": {
                "type": "action",
                "override": false
              },
              "consumption": {
                "targets": [],
                "scaling": {
                  "allowed": false,
                  "max": ""
                },
                "spellSlot": true
              },
              "description": {
                "chatFlavor": ""
              },
              "duration": {
                "units": "inst",
                "concentration": false,
                "override": false
              },
              "effects": [],
              "range": {
                "units": "self",
                "override": false
              },
              "target": {
                "prompt": true,
                "template": {
                  "contiguous": false,
                  "stationary": false,
                  "units": "ft"
                },
                "affects": {
                  "choice": false
                },
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "roll": {
                "formula": "",
                "name": "",
                "prompt": false,
                "visible": false
              },
              "img": null,
              "sort": 0,
              "flags": {},
              "visibility": {
                "level": {},
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false
              }
            }
          },
          "identifier": "longstrider"
        },
        "img": "icons/equipment/feet/boots-leather-laced-brown.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "longstrider_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "bDJPpRFqawAXi9wz",
      "doc": {
        "name": "Mage Hand",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "256",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>A spectral, floating hand appears at a point you choose within range. The hand lasts for the duration or until you dismiss it as an action. The hand vanishes if it is ever more than 30 feet away from you or if you cast this spell again.</p><p>You can use your action to control the hand. You can use the hand to manipulate an object, open an unlocked door or container, stow or retrieve an item from an open container, or pour the contents out of a vial. You can move the hand up to 30 feet each time you use it.</p><p>The hand can't attack, activate magic items, or carry more than 10 pounds.</p></div>",
            "chat": ""
          },
          "level": 0,
          "school": "con",
          "properties": [
            "vocal",
            "somatic"
          ],
          "materials": {
            "value": "",
            "consumed": false,
            "cost": 0,
            "supply": 0
          },
          "target": {
            "affects": {
              "type": "space",
              "count": "1",
              "choice": false
            },
            "template": {
              "units": "ft",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "30",
            "units": "ft"
          },
          "activation": {
            "type": "action",
            "condition": "",
            "value": 1
          },
          "duration": {
            "value": "1",
            "units": "minute"
          },
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 2,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "utility",
              "activation": {
                "type": "action",
                "override": false
              },
              "consumption": {
                "targets": [],
                "scaling": {
                  "allowed": false,
                  "max": ""
                },
                "spellSlot": true
              },
              "description": {
                "chatFlavor": ""
              },
              "duration": {
                "units": "inst",
                "concentration": false,
                "override": false
              },
              "effects": [],
              "range": {
                "units": "self",
                "override": false
              },
              "target": {
                "prompt": true,
                "template": {
                  "contiguous": false,
                  "stationary": false,
                  "units": "ft"
                },
                "affects": {
                  "choice": false
                },
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "roll": {
                "formula": "",
                "name": "",
                "prompt": false,
                "visible": false
              },
              "img": null,
              "sort": 0,
              "flags": {},
              "visibility": {
                "level": {},
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false
              }
            }
          },
          "identifier": "mage-hand"
        },
        "img": "icons/magic/light/orbs-hand-gray.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "mage%20hand_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "j6vWC17b7kNDsIhI",
      "doc": {
        "name": "Shield",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "275",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>An invisible barrier of magical force appears and protects you. Until the start of your next turn, you have a +5 bonus to AC, including against the triggering attack, and you take no damage from @spell[magic missile].</p></div>",
            "chat": ""
          },
          "level": 1,
          "school": "abj",
          "properties": [
            "vocal",
            "somatic"
          ],
          "materials": {
            "value": "",
            "consumed": false,
            "cost": 0,
            "supply": 0
          },
          "target": {
            "affects": {
              "type": "self",
              "count": "0",
              "choice": false
            },
            "template": {
              "units": "self",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "0",
            "units": "self"
          },
          "activation": {
            "type": "reaction",
            "condition": "which you take when you are hit by an attack or targeted by the magic missile spell",
            "value": 1
          },
          "duration": {
            "value": "1",
            "units": "round"
          },
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 1,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "utility",
              "activation": {
                "type": "action",
                "override": false
              },
              "consumption": {
                "targets": [],
                "scaling": {
                  "allowed": false,
                  "max": ""
                },
                "spellSlot": true
              },
              "description": {
                "chatFlavor": ""
              },
              "duration": {
                "units": "inst",
                "concentration": false,
                "override": false
              },
              "effects": [
                {
                  "_id": "6pbotGIvqQkraPva",
                  "level": {}
                }
              ],
              "range": {
                "units": "self",
                "override": false
              },
              "target": {
                "prompt": true,
                "template": {
                  "contiguous": false,
                  "stationary": false,
                  "units": "ft"
                },
                "affects": {
                  "choice": false
                },
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "roll": {
                "formula": "",
                "name": "",
                "prompt": false,
                "visible": false
              },
              "img": null,
              "sort": 0,
              "flags": {},
              "visibility": {
                "level": {},
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false
              }
            }
          },
          "identifier": "shield"
        },
        "img": "icons/magic/defensive/shield-barrier-deflect-teal.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "shield_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": [
          {
            "_id": "6pbotGIvqQkraPva",
            "flags": {
              "plutonium": {
                "dedupeId": "shield"
              }
            },
            "changes": [
              {
                "key": "system.attributes.ac.bonus",
                "mode": 2,
                "value": "5",
                "priority": null
              }
            ],
            "disabled": false,
            "duration": {
              "startTime": null,
              "rounds": 1,
              "seconds": null,
              "combat": null,
              "turns": null,
              "startRound": null,
              "startTurn": null
            },
            "origin": "Item.FlLKKv7bQBlIAs11",
            "tint": "#ffffff",
            "transfer": false,
            "name": "Shield",
            "description": "<p>Until the start of your next turn, you have a +5 bonus to AC, including against the triggering attack, and you take no damage from magic missile.</p>",
            "statuses": [],
            "_stats": {
              "compendiumSource": null,
              "duplicateSource": null,
              "coreVersion": "13.351",
              "systemId": "dnd5e",
              "systemVersion": "3.3.1",
              "createdTime": null,
              "modifiedTime": null,
              "lastModifiedBy": null,
              "exportSource": null
            },
            "img": "icons/magic/defensive/shield-barrier-deflect-teal.webp",
            "type": "base",
            "system": {},
            "sort": 0
          }
        ]
      }
    },
    {
      "origId": "DPQYlAFXMlkzve1k",
      "doc": {
        "name": "Silvery Barbs",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "SCC",
            "page": "38",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You magically distract the triggering creature and turn its momentary uncertainty into encouragement for another creature. The triggering creature must reroll the [[/r d20]] and use the lower roll.</p><p>You can then choose a different creature you can see within range (you can choose yourself). The chosen creature has advantage on the next attack roll, ability check, or saving throw it makes within 1 minute. A creature can be empowered by only one use of this spell at a time.</p></div>",
            "chat": ""
          },
          "level": 1,
          "school": "enc",
          "properties": [
            "vocal"
          ],
          "materials": {
            "value": "",
            "consumed": false,
            "cost": 0,
            "supply": 0
          },
          "target": {
            "affects": {
              "choice": false
            },
            "template": {
              "units": "ft",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "60",
            "units": "ft"
          },
          "activation": {
            "type": "reaction",
            "condition": "which you take when a creature you can see within 60 feet of yourself succeeds on an attack roll, an ability check, or a saving throw",
            "value": 1
          },
          "duration": {
            "value": "",
            "units": "inst"
          },
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 1,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "utility",
              "activation": {
                "type": "action",
                "override": false
              },
              "consumption": {
                "targets": [],
                "scaling": {
                  "allowed": false,
                  "max": ""
                },
                "spellSlot": true
              },
              "description": {
                "chatFlavor": ""
              },
              "duration": {
                "units": "inst",
                "concentration": false,
                "override": false
              },
              "effects": [],
              "range": {
                "units": "self",
                "override": false
              },
              "target": {
                "prompt": true,
                "template": {
                  "contiguous": false,
                  "stationary": false,
                  "units": "ft"
                },
                "affects": {
                  "choice": false
                },
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "roll": {
                "formula": "d20",
                "name": "",
                "prompt": false,
                "visible": false
              },
              "img": null,
              "sort": 0,
              "flags": {},
              "visibility": {
                "level": {},
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false
              }
            }
          },
          "identifier": "silvery-barbs"
        },
        "img": "icons/magic/control/energy-stream-link-white.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "SCC",
            "hash": "silvery%20barbs_scc",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "HyFI68LIGSwN9QnR",
      "doc": {
        "name": "Absorb Elements",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "XGE",
            "page": "150",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>The spell captures some of the incoming energy, lessening its effect on you and storing it for your next melee attack. You have resistance to the triggering damage type until the start of your next turn. Also, the first time you hit with a melee attack on your next turn, the target takes an extra [[/damage 1d6]] damage of the triggering type, and the spell ends.</p></div><div class=\"rd__b  rd__b--3\"><div data-roll-name-ancestor=\"At Higher Levels\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">At Higher Levels.</span></span> <p>When you cast this spell using a spell slot of 2nd level or higher, the extra damage increases by [[/damage 1d6]] for each slot level above 1st.</p></div></div>",
            "chat": ""
          },
          "level": 1,
          "school": "abj",
          "properties": [
            "somatic"
          ],
          "materials": {
            "value": "",
            "consumed": false,
            "cost": 0,
            "supply": 0
          },
          "target": {
            "affects": {
              "type": "self",
              "count": "0",
              "choice": false
            },
            "template": {
              "units": "self",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "0",
            "units": "self"
          },
          "activation": {
            "type": "reaction",
            "condition": "which you take when you take acid, cold, fire, lightning, or thunder damage",
            "value": 1
          },
          "duration": {
            "value": "1",
            "units": "round"
          },
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 1,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "damage",
              "activation": {
                "type": "action",
                "override": false
              },
              "consumption": {
                "targets": [],
                "scaling": {
                  "allowed": false,
                  "max": ""
                },
                "spellSlot": true
              },
              "description": {
                "chatFlavor": ""
              },
              "duration": {
                "units": "inst",
                "concentration": false,
                "override": false
              },
              "effects": [],
              "range": {
                "units": "self",
                "override": false
              },
              "target": {
                "prompt": true,
                "template": {
                  "contiguous": false,
                  "stationary": false,
                  "units": "ft"
                },
                "affects": {
                  "choice": false
                },
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "damage": {
                "critical": {
                  "allow": false,
                  "bonus": ""
                },
                "parts": [
                  {
                    "number": 1,
                    "denomination": 6,
                    "bonus": "",
                    "types": [],
                    "custom": {
                      "enabled": false,
                      "formula": ""
                    },
                    "scaling": {
                      "mode": "whole",
                      "number": 1,
                      "formula": ""
                    }
                  }
                ]
              },
              "img": null,
              "sort": 0,
              "flags": {},
              "visibility": {
                "level": {},
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false
              }
            }
          },
          "identifier": "absorb-elements"
        },
        "img": "icons/magic/symbols/elements-air-earth-fire-water.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "XGE",
            "hash": "absorb%20elements_xge",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    }
  ]
};
