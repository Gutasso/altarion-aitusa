/**
 * Curated Character JSON Snapshot Shard: kyrion
 * Extracted cleanly from scripts/party-json-data.js for low-token agent editing.
 */

export const PARTY_DATA_KYRION = {
  "sourceName": "Kyrion",
  "currency": {
    "pp": 0,
    "gp": 0,
    "ep": 0,
    "sp": 3,
    "cp": 0
  },
  "tools": {
    "thief": {
      "value": 1,
      "ability": "int",
      "roll": {
        "min": null,
        "max": null,
        "mode": 0
      },
      "bonuses": {
        "check": ""
      }
    },
    "pois": {
      "value": 1,
      "ability": "int",
      "roll": {
        "min": null,
        "max": null,
        "mode": 0
      },
      "bonuses": {
        "check": ""
      }
    }
  },
  "languages": {
    "value": [
      "abyssal",
      "cant",
      "common",
      "elvish",
      "halfling",
      "infernal"
    ],
    "custom": "",
    "communication": {}
  },
  "professionsFlags": {
    "profissoesAtivas": [
      "Sicário"
    ],
    "treinosAtivos": [
      "Talento",
      "Atributo",
      "Profissão"
    ],
    "listaTreinamentos": [
      {
        "categoria": "Talento",
        "nome": "Treinamento de Talento: Dual Wielder",
        "atributoPadrao": "dex",
        "acertosAtuais": 4.25,
        "totalNecessario": 100,
        "dificuldadeEspecifica": "Difícil",
        "infoExtra": "(Talento - Difícil - Atributo: Inteligência)",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": ""
      },
      {
        "categoria": "Atributo",
        "nome": "Treinamento de Carisma",
        "attrKey": "cha",
        "acertosAtuais": 8.25,
        "totalNecessario": 60,
        "dificuldadeEspecifica": "Médio",
        "infoExtra": "(Valor atual: 18 - Médio)",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": ""
      },
      {
        "categoria": "Profissão",
        "profissaoAlvo": "Sicário",
        "nome": "Treinamento de Sicário",
        "timestamp": 1792378071548,
        "acertosAtuais": 10,
        "totalNecessario": 10,
        "dificuldadeEspecifica": "Variável",
        "infoExtra": "(Profissão Conhecida - Possui Proficiência na Ferramenta - Ganhe XP completando projetos de Sicário)",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": ""
      }
    ],
    "treinosColapsos": {
      "Talento": false
    },
    "projetos": [
      {
        "profissao": "Sicário",
        "nome": "Novo Projeto de Sicário",
        "subTipo": "Filtração de Veneno",
        "complexidade": "Simples",
        "acertosAtuais": 0,
        "atributoPadrao": "int",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": "",
        "tipoErva": "Veneno Básico",
        "dificuldadeEspecifica": "Fácil",
        "acertosTotaisPreparo": 4
      },
      {
        "profissao": "Sicário",
        "nome": "Novo Projeto de Sicário",
        "subTipo": "Coleta de Erva Venenosa",
        "complexidade": "Simples",
        "acertosAtuais": 0,
        "atributoPadrao": "int",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": "",
        "tipoErva": "Veneno Básico",
        "bioma": "",
        "dificuldadeEspecifica": "Selecione Bioma"
      }
    ],
    "colapsos": {
      "Sicário": false
    },
    "ferramentasEquipadas": {
      "Sicário": "d97M9so5NNexTpgR"
    }
  },
  "items": [
    {
      "origId": "xFmFORoJgUKJ8mZf",
      "doc": {
        "name": "Ruined",
        "type": "background",
        "system": {
          "description": {
            "value": "<div><div class=\"rd__b  rd__b--1\"><p>Everything was going so well! You had a life of luxury, love, and comfort when you suddenly lost it all. Perhaps you were framed for crimes you didn't commit and lost your reputation, fortune, and career. Maybe a rampaging dragon or another monster wiped out everything you had in a single calamitous afternoon. Or you might have sought out a Deck of Many Things, hoping to make your successful life even more glorious—only to draw a destructive card that changed your destiny forever.</p><p>Your desperation has driven you to the career of adventurer. You don't seek out dark dungeons and their monstrous inhabitants for excitement and glory; you do it because every other path is closed to you. But you have risen high on fortune's wheel once before, and with luck and fortitude, you could do so again.</p></div><hr /><div class=\"rd__b  rd__b--1\"><ul class=\"rd__list rd__list-hang-notitle\"><li class=\"rd__li \"><p class=\"rd__p-list-item\" data-roll-name-ancestor=\"Skill Proficiencies:\"><span class=\"bold rd__list-item-name\">Skill Proficiencies:</span> &amp;Reference[skill=Stealth], &amp;Reference[skill=Survival]</p></li><li class=\"rd__li \"><p class=\"rd__p-list-item\" data-roll-name-ancestor=\"Languages:\"><span class=\"bold rd__list-item-name\">Languages:</span> One of your choice</p></li><li class=\"rd__li \"><p class=\"rd__p-list-item\" data-roll-name-ancestor=\"Equipment:\"><span class=\"bold rd__list-item-name\">Equipment:</span> A cracked @item[hourglass|PHB], a set of rusty @item[manacles|PHB], a half-empty bottle, a @item[hunting trap|PHB], a @item[gaming set|PHB] (matching your chosen proficiency), a set of @item[traveler's clothes|PHB], and a @item[pouch|PHB] containing 13 gp</p></li><li class=\"rd__li \"><p class=\"rd__p-list-item\" data-roll-name-ancestor=\"Tool Proficiencies:\"><span class=\"bold rd__list-item-name\">Tool Proficiencies:</span> One <a href=\"https://5e.tools/items.html#blankhash,flstsource:phb=1,flstmiscellaneous:mundane=1,flsttype:gaming%20set=1\">gaming set</a> of your choice (such as playing cards or three-dragon ante cards)</p></li></ul><div data-roll-name-ancestor=\"Feature: Still Standing\" class=\"rd__b  rd__b--2\"><h3 class=\"rd__h rd__h--2\" data-title-index=\"1\"> <span class=\"entry-title-inner\">Feature: Still Standing</span><span class=\"ve-flex-vh-center\"><span class=\"rd__h-toggle ml-2 clickable no-select no-print lst-is-exporting-image__hidden\" data-rd-h-toggle-button=\"true\" title=\"Toggle Visibility (CTRL to Toggle All)\">[–]</span></span></h3> <p>You have weathered ruinous misfortune, and you possess hidden reserves others don't expect. You gain the @feat[Alert], @feat[Skilled], or @feat[Tough] feat (your choice). Your choice of feat reflects how you've dealt with the terrible loss that changed your life forever. If you've kept your senses sharp for every opportunity and climbed your way out of misery by seizing the tiniest scrap of hope, choose Alert. If you've redoubled your efforts to reclaim what was once yours, choose Skilled. If you've stoically persevered through your misfortune, select Tough.</p></div><div data-roll-name-ancestor=\"Suggested Characteristics\" class=\"rd__b  rd__b--2\"><h3 class=\"rd__h rd__h--2\" data-title-index=\"2\"> <span class=\"entry-title-inner\">Suggested Characteristics</span><span class=\"ve-flex-vh-center\"><span class=\"rd__h-toggle ml-2 clickable no-select no-print lst-is-exporting-image__hidden\" data-rd-h-toggle-button=\"true\" title=\"Toggle Visibility (CTRL to Toggle All)\">[–]</span></span></h3> <p>Rising above misfortune shapes one's perspective. The Ruined Personality Traits table suggests traits you might adopt for your character (and ruinous cards that might have prompted this trait).</p><table class=\"w-100 rd__table  stripe-odd-table\"><thead><tr><th class=\"ve-col-2 ve-text-center\" data-rd-isroller=\"true\">[[/r d6]]</th><th class=\"ve-col-10\" data-rd-isroller=\"false\">Personality Trait</th></tr></thead><tbody><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"1\" data-roll-max=\"1\">1</td><td class=\"ve-col-10\">I've changed from my past, and I work to live up to my new path. (Balance, Throne)</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"2\" data-roll-max=\"2\">2</td><td class=\"ve-col-10\">Every moment is a gift I refuse to squander. (Euryale, Skull)</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"3\" data-roll-max=\"3\">3</td><td class=\"ve-col-10\">Now that I've overcome having nothing, I can survive anything. (Fool, Ruin, Talons)</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"4\" data-roll-max=\"4\">4</td><td class=\"ve-col-10\">I know enemies are set against me, and I always prepare for the worst. (Flames, Rogue)</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"5\" data-roll-max=\"5\">5</td><td class=\"ve-col-10\">I interpret every event as part of a larger pattern I just haven't worked out yet. (Puzzle, Star)</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"6\" data-roll-max=\"6\">6</td><td class=\"ve-col-10\">I must make up for so much time I've already lost. (Donjon, Void)</td></tr></tbody></table></div><div data-roll-name-ancestor=\"Building a Ruined Character\" class=\"rd__b  rd__b--2\"><h3 class=\"rd__h rd__h--2\" data-title-index=\"3\"> <span class=\"entry-title-inner\">Building a Ruined Character</span><span class=\"ve-flex-vh-center\"><span class=\"rd__h-toggle ml-2 clickable no-select no-print lst-is-exporting-image__hidden\" data-rd-h-toggle-button=\"true\" title=\"Toggle Visibility (CTRL to Toggle All)\">[–]</span></span></h3> <p>Ruined characters were on top of the world before misfortune struck. Many were wealthy. Others come from modest backgrounds, but they were surrounded by friends, family, and loved ones. They might have been famous, or simply never encountered serious hardship before. Some were born to privilege or rose to prominence through trickery or a false reputation. Now a @item[Deck of Many Things]—or another calamity—has knocked them down like a house of cards.</p><p>If your character's life was ruined by a @item[Deck of Many Things], consider which card was responsible. Perhaps your character was imprisoned for years by the Donjon or Void card, and now everyone they knew has died. Maybe your character drew the Rogue card, and the person closest to them—a spouse, child, or parent—turned against them. A devil unleashed by the Flames card might have destroyed their life. The Ruin or Talons card might have stolen the character's material goods or saddled them with vast debt.</p></div><div data-roll-name-ancestor=\"Ruined Trinkets\" class=\"rd__b  rd__b--2\"><h3 class=\"rd__h rd__h--2\" data-title-index=\"4\"> <span class=\"entry-title-inner\">Ruined Trinkets</span><span class=\"ve-flex-vh-center\"><span class=\"rd__h-toggle ml-2 clickable no-select no-print lst-is-exporting-image__hidden\" data-rd-h-toggle-button=\"true\" title=\"Toggle Visibility (CTRL to Toggle All)\">[–]</span></span></h3> <p>When you make your character, you can roll once on the Ruined Trinkets table instead of on the Trinkets table in the <a href=\"https://5e.tools/book.html#PHB\">Player's Handbook</a>.</p><table class=\"w-100 rd__table  stripe-odd-table\"><thead><tr><th class=\"ve-col-2 ve-text-center\" data-rd-isroller=\"true\">[[/r d6]]</th><th class=\"ve-col-10\" data-rd-isroller=\"false\">Trinket</th></tr></thead><tbody><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"1\" data-roll-max=\"1\">1</td><td class=\"ve-col-10\">A rusted scrap of a once-beloved family heirloom</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"2\" data-roll-max=\"2\">2</td><td class=\"ve-col-10\">A land deed, but all the names and markings that once tied it to you have faded into obscurity</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"3\" data-roll-max=\"3\">3</td><td class=\"ve-col-10\">A bauble once imbued with powerful magic</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"4\" data-roll-max=\"4\">4</td><td class=\"ve-col-10\">A battered playing card with a hole pierced in it, its face depicting the card that affected you</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"5\" data-roll-max=\"5\">5</td><td class=\"ve-col-10\">A yellowed Humanoid tooth that whispers eerily when placed under a pillow</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"6\" data-roll-max=\"6\">6</td><td class=\"ve-col-10\">A keepsake from someone you were once close to but who is now your enemy</td></tr></tbody></table></div></div></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "BMT",
            "page": "58",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "advancement": {},
          "startingEquipment": [],
          "identifier": "ruined"
        },
        "flags": {
          "plutonium": {
            "page": "backgrounds.html",
            "source": "BMT",
            "hash": "ruined_bmt",
            "propDroppable": "background",
            "isDirectImport": true
          }
        },
        "effects": [],
        "img": "icons/environment/settlement/graveyard-tombstone-night.webp",
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "xyGnVVZ2EuDVl8bu",
      "doc": {
        "name": "Gaming Set (Matching Your Chosen Proficiency)",
        "type": "loot",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "154",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"><p>Multiple variations of this item exist, as listed below:</p><ul class=\"rd__list\"><li class=\"rd__li \">@item[Dice Set|PHB]</li><li class=\"rd__li \">@item[Dragonchess Set|PHB]</li><li class=\"rd__li \">@item[Playing Card Set|PHB]</li><li class=\"rd__li \">@item[Three-Dragon Ante Set|PHB]</li></ul></div><div class=\"rd__b  rd__b--2\"></div>",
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
          "identified": true,
          "rarity": "",
          "type": {
            "value": "gear",
            "subtype": ""
          },
          "properties": [],
          "unidentified": {
            "description": ""
          },
          "container": null,
          "identifier": "gaming-set-matching-your-chosen-proficiency"
        },
        "img": "modules/plutonium/media/icon/rolling-dices.svg",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "gaming%20set_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "lyelLpJVOQf7wcSh",
      "doc": {
        "name": "Cracked Hourglass",
        "type": "loot",
        "system": {
          "description": {
            "value": "",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "150",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "quantity": 1,
          "weight": {
            "value": 1,
            "units": "lb"
          },
          "price": {
            "value": 25,
            "denomination": "gp"
          },
          "rarity": "",
          "identified": true,
          "type": {
            "value": "",
            "subtype": ""
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "properties": [],
          "identifier": "cracked-hourglass"
        },
        "img": "icons/tools/navigation/hourglass-yellow.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "hourglass_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "4yrWjw3MoBj4DyIq",
      "doc": {
        "name": "Hunting Trap",
        "type": "consumable",
        "system": {
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"><p>When you use your action to set it, this trap forms a saw-toothed steel ring that snaps shut when a creature steps on a pressure plate in the center. The trap is affixed by a heavy chain to an immobile object, such as a tree or a spike driven into the ground. A creature that steps on the plate must succeed on a DC 13 Dexterity saving throw or take [[/damage 1d4 type=piercing]] damage and stop moving. Thereafter, until the creature breaks free of the trap, its movement is limited by the length of the chain (typically 3 feet long). A creature can use its action to make a DC 13 Strength check, freeing itself or another creature within its reach on a success. Each failed check deals 1 piercing damage to the trapped creature.</p></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "152",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "quantity": 1,
          "weight": {
            "value": 25,
            "units": "lb"
          },
          "price": {
            "value": 5,
            "denomination": "gp"
          },
          "attunement": "",
          "equipped": false,
          "rarity": "",
          "identified": true,
          "uses": {
            "max": "1",
            "autoDestroy": false,
            "spent": 0,
            "recovery": []
          },
          "damage": {
            "base": {
              "number": 1,
              "denomination": 4,
              "bonus": "",
              "types": [
                "piercing"
              ],
              "custom": {
                "enabled": false,
                "formula": ""
              },
              "scaling": {
                "mode": "",
                "number": null,
                "formula": ""
              }
            },
            "replace": false
          },
          "type": {
            "value": "trinket",
            "subtype": ""
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "properties": [],
          "attuned": false,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "save",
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
                    "target": "",
                    "value": "1",
                    "scaling": {
                      "mode": "",
                      "formula": ""
                    }
                  }
                ],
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
                "concentration": false,
                "value": "",
                "units": "inst",
                "special": "",
                "override": false
              },
              "effects": [],
              "range": {
                "value": "0",
                "units": "touch",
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
                  "units": "ft",
                  "stationary": false
                },
                "affects": {
                  "count": "1",
                  "type": "creature",
                  "choice": false,
                  "special": ""
                },
                "prompt": true,
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "damage": {
                "onSave": "half",
                "parts": []
              },
              "save": {
                "ability": [
                  "dex"
                ],
                "dc": {
                  "calculation": "",
                  "formula": "13"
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
            },
            "dnd5eactivity200": {
              "_id": "dnd5eactivity200",
              "type": "damage",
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
                    "target": "",
                    "value": "1",
                    "scaling": {
                      "mode": "",
                      "formula": ""
                    }
                  }
                ],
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
                "concentration": false,
                "value": "",
                "units": "inst",
                "special": "",
                "override": false
              },
              "effects": [],
              "range": {
                "value": "0",
                "units": "touch",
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
                  "units": "ft",
                  "stationary": false
                },
                "affects": {
                  "count": "1",
                  "type": "creature",
                  "choice": false,
                  "special": ""
                },
                "prompt": true,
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
                    "number": null,
                    "denomination": null,
                    "bonus": "",
                    "types": [],
                    "custom": {
                      "enabled": true,
                      "formula": "1"
                    },
                    "scaling": {
                      "mode": "whole",
                      "number": null,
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
          "identifier": "hunting-trap"
        },
        "img": "icons/environment/traps/trap-jaw-green.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "hunting%20trap_phb"
          },
          "dnd5e": {}
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "38ZmzZEdv2bS8cE8",
      "doc": {
        "name": "Set of Rusty Manacles",
        "type": "consumable",
        "system": {
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"><p>These metal restraints can bind a Small or Medium creature. Escaping the manacles requires a successful DC 20 Dexterity check. Breaking them requires a successful DC 20 Strength check. Each set of manacles comes with one key. Without the key, a creature proficient with @item[thieves' tools|PHB] can pick the manacles' lock with a successful DC 15 Dexterity check. Manacles have 15 hit points.</p></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "152",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "quantity": 1,
          "weight": {
            "value": 6,
            "units": "lb"
          },
          "price": {
            "value": 2,
            "denomination": "gp"
          },
          "attunement": "",
          "equipped": false,
          "rarity": "",
          "identified": true,
          "uses": {
            "max": "1",
            "autoDestroy": false,
            "spent": 0,
            "recovery": []
          },
          "damage": {
            "base": {
              "types": [],
              "custom": {
                "enabled": false
              },
              "scaling": {
                "number": 1
              }
            },
            "replace": false
          },
          "type": {
            "value": "trinket",
            "subtype": ""
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "properties": [],
          "attuned": false,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "check",
              "activation": {
                "type": "action",
                "value": 1,
                "condition": "Creature must be Small or Medium.",
                "override": false
              },
              "consumption": {
                "targets": [
                  {
                    "type": "itemUses",
                    "target": "",
                    "value": "1",
                    "scaling": {
                      "mode": "",
                      "formula": ""
                    }
                  }
                ],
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
                "concentration": false,
                "value": "",
                "units": "inst",
                "special": "",
                "override": false
              },
              "effects": [],
              "range": {
                "value": "0",
                "units": "touch",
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
                  "units": "ft",
                  "stationary": false
                },
                "affects": {
                  "count": "1",
                  "type": "creature",
                  "choice": false,
                  "special": ""
                },
                "prompt": true,
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "check": {
                "ability": "",
                "associated": [],
                "dc": {}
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
            },
            "dnd5eactivity100": {
              "_id": "dnd5eactivity100",
              "type": "save",
              "activation": {
                "type": "action",
                "value": 1,
                "condition": "Creature must be Small or Medium.",
                "override": false
              },
              "consumption": {
                "targets": [
                  {
                    "type": "itemUses",
                    "target": "",
                    "value": "1",
                    "scaling": {
                      "mode": "",
                      "formula": ""
                    }
                  }
                ],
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
                "concentration": false,
                "value": "",
                "units": "inst",
                "special": "",
                "override": false
              },
              "effects": [],
              "range": {
                "value": "0",
                "units": "touch",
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
                  "units": "ft",
                  "stationary": false
                },
                "affects": {
                  "count": "1",
                  "type": "creature",
                  "choice": false,
                  "special": ""
                },
                "prompt": true,
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "damage": {
                "onSave": "half",
                "parts": []
              },
              "save": {
                "ability": [
                  "dex"
                ],
                "dc": {
                  "calculation": "",
                  "formula": "20"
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
          "identifier": "set-of-rusty-manacles"
        },
        "img": "icons/sundries/survival/cuffs-shackles-steel.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "manacles_phb"
          },
          "dnd5e": {}
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "jqXpkGmU1R1fGI8T",
      "doc": {
        "name": "Pouch",
        "type": "container",
        "system": {
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"><p>A cloth or leather pouch can hold up to 20 @item[sling bullet|phb|sling bullets] or 50 @item[blowgun needle|phb|blowgun needles], among other things. A compartmentalized pouch for holding spell components is called a @item[component pouch|phb]. A pouch can hold up to ⅕ cubic foot or 6 pounds of gear.</p></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "153",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "quantity": 1,
          "weight": {
            "value": 1,
            "units": "lb"
          },
          "price": {
            "value": 5,
            "denomination": "sp"
          },
          "attunement": "",
          "equipped": true,
          "rarity": "",
          "identified": true,
          "capacity": {
            "weight": {
              "value": 6,
              "units": "lb"
            },
            "volume": {
              "units": "cubicFoot"
            }
          },
          "currency": {
            "cp": 0,
            "sp": 0,
            "ep": 0,
            "gp": 0,
            "pp": 0
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "properties": [],
          "attuned": false,
          "identifier": "pouch"
        },
        "img": "icons/containers/bags/pouch-simple-leather-tan.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "pouch_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "kl7xAUpQAu2dFW1o",
      "doc": {
        "name": "Traveler's Clothes",
        "type": "equipment",
        "system": {
          "description": {
            "value": "",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "150",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "quantity": 1,
          "weight": {
            "value": 4,
            "units": "lb"
          },
          "price": {
            "value": 2,
            "denomination": "gp"
          },
          "attunement": "",
          "equipped": false,
          "rarity": "",
          "identified": true,
          "cover": null,
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "armor": {
            "value": null,
            "dex": null
          },
          "hp": {
            "value": 0,
            "max": 0,
            "dt": null,
            "conditions": ""
          },
          "speed": {
            "value": null,
            "conditions": "",
            "units": "ft"
          },
          "strength": null,
          "proficient": null,
          "type": {
            "value": "clothing",
            "baseItem": ""
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "properties": [],
          "attuned": false,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "utility",
              "activation": {
                "type": "",
                "value": null,
                "condition": "",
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
                "concentration": false,
                "value": "",
                "units": "inst",
                "special": "",
                "override": false
              },
              "effects": [],
              "range": {
                "value": "0",
                "units": "ft",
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
                  "units": "ft",
                  "stationary": false
                },
                "affects": {
                  "count": "0",
                  "type": "",
                  "choice": false,
                  "special": ""
                },
                "prompt": true,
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
          "identifier": "travelers-clothes",
          "crew": {
            "value": []
          }
        },
        "img": "icons/equipment/head/hood-cloth-brown.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "traveler's%20clothes_phb"
          },
          "dnd5e": {}
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "zktwI9KRWv0uWqf3",
      "doc": {
        "name": "Half-Empty Bottle",
        "type": "loot",
        "system": {
          "source": {
            "custom": "",
            "book": "BMT",
            "page": "58",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "",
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
          "identified": true,
          "rarity": "",
          "type": {
            "value": "junk",
            "subtype": ""
          },
          "properties": [],
          "unidentified": {
            "description": ""
          },
          "container": null,
          "identifier": "half-empty-bottle"
        },
        "img": "modules/plutonium/media/icon/battle-gear.svg",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "BMT",
            "hash": "half-empty%20bottle_bmt"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "dFGWXM2pOVhZ40sH",
      "doc": {
        "name": "Dagger",
        "type": "weapon",
        "system": {
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "149",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "quantity": 1,
          "weight": {
            "value": 1,
            "units": "lb"
          },
          "price": {
            "value": 2,
            "denomination": "gp"
          },
          "attunement": "",
          "equipped": true,
          "rarity": "",
          "identified": true,
          "cover": null,
          "range": {
            "value": 20,
            "long": 60,
            "units": "ft"
          },
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "damage": {
            "versatile": {
              "number": null,
              "denomination": null,
              "bonus": "",
              "types": [],
              "custom": {
                "enabled": false,
                "formula": ""
              },
              "scaling": {
                "mode": "",
                "number": null,
                "formula": ""
              }
            },
            "base": {
              "number": 1,
              "denomination": 4,
              "bonus": "",
              "types": [
                "piercing"
              ],
              "custom": {
                "enabled": false,
                "formula": ""
              },
              "scaling": {
                "mode": "",
                "number": null,
                "formula": ""
              }
            }
          },
          "armor": {
            "value": null
          },
          "hp": {
            "value": 0,
            "max": 0,
            "dt": null,
            "conditions": ""
          },
          "properties": [
            "fin",
            "lgt",
            "thr"
          ],
          "proficient": null,
          "type": {
            "value": "simpleM",
            "baseItem": "dagger"
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "attuned": false,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "attack",
              "activation": {
                "type": "action",
                "value": 1,
                "condition": "",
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
                "concentration": false,
                "value": "",
                "units": "inst",
                "special": "",
                "override": false
              },
              "effects": [],
              "range": {
                "value": "20",
                "units": "ft",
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
                  "units": "ft",
                  "stationary": false
                },
                "affects": {
                  "count": "0",
                  "type": "",
                  "choice": false,
                  "special": ""
                },
                "prompt": true,
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "attack": {
                "ability": "cha",
                "bonus": "",
                "critical": {
                  "threshold": null
                },
                "flat": false,
                "type": {
                  "value": "melee",
                  "classification": "weapon"
                }
              },
              "damage": {
                "critical": {
                  "bonus": ""
                },
                "includeBase": true,
                "parts": []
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
          "identifier": "dagger",
          "crew": {
            "value": []
          },
          "ammunition": {}
        },
        "img": "icons/weapons/daggers/dagger-black.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "dagger_phb"
          },
          "dnd5e": {
            "last": {
              "dnd5eactivity000": {
                "damageType": {
                  "0": "piercing"
                }
              }
            }
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "sTE63NJZ8EPUvlaG",
      "doc": {
        "name": "Scale Mail",
        "type": "equipment",
        "system": {
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"><p>This armor consists of a coat and leggings (and perhaps a separate skirt) of leather covered with overlapping pieces of metal, much like the scales of a fish. The suit includes gauntlets.</p></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "144",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "quantity": 1,
          "weight": {
            "value": 45,
            "units": "lb"
          },
          "price": {
            "value": 50,
            "denomination": "gp"
          },
          "attunement": "",
          "equipped": true,
          "rarity": "",
          "identified": true,
          "cover": null,
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "armor": {
            "value": 14,
            "dex": 2
          },
          "hp": {
            "value": 0,
            "max": 0,
            "dt": null,
            "conditions": ""
          },
          "speed": {
            "value": null,
            "conditions": "",
            "units": "ft"
          },
          "strength": null,
          "proficient": null,
          "type": {
            "value": "medium",
            "baseItem": "scalemail"
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "properties": [
            "stealthDisadvantage"
          ],
          "attuned": false,
          "activities": {},
          "identifier": "scale-mail",
          "crew": {
            "value": []
          }
        },
        "img": "icons/equipment/chest/breastplate-scale-grey.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "scale%20mail_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "tHxa0velbqtoksS7",
      "doc": {
        "name": "Shortsword",
        "type": "weapon",
        "system": {
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "149",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "quantity": 1,
          "weight": {
            "value": 2,
            "units": "lb"
          },
          "price": {
            "value": 10,
            "denomination": "gp"
          },
          "attunement": "",
          "equipped": true,
          "rarity": "",
          "identified": true,
          "cover": null,
          "range": {
            "value": null,
            "long": 0,
            "units": "ft"
          },
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "damage": {
            "versatile": {
              "number": null,
              "denomination": null,
              "bonus": "",
              "types": [],
              "custom": {
                "enabled": false,
                "formula": ""
              },
              "scaling": {
                "mode": "",
                "number": null,
                "formula": ""
              }
            },
            "base": {
              "number": 1,
              "denomination": 6,
              "bonus": "",
              "types": [
                "piercing"
              ],
              "custom": {
                "enabled": false,
                "formula": ""
              },
              "scaling": {
                "mode": "",
                "number": null,
                "formula": ""
              }
            }
          },
          "armor": {
            "value": null
          },
          "hp": {
            "value": 0,
            "max": 0,
            "dt": null,
            "conditions": ""
          },
          "properties": [
            "fin",
            "lgt"
          ],
          "proficient": null,
          "type": {
            "value": "martialM",
            "baseItem": "shortsword"
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "attuned": false,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "attack",
              "activation": {
                "type": "action",
                "value": 1,
                "condition": "",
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
                "concentration": false,
                "value": "",
                "units": "inst",
                "special": "",
                "override": false
              },
              "effects": [],
              "range": {
                "units": "ft",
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
                  "units": "ft",
                  "stationary": false
                },
                "affects": {
                  "count": "0",
                  "type": "",
                  "choice": false,
                  "special": ""
                },
                "prompt": true,
                "override": false
              },
              "uses": {
                "spent": 0,
                "max": "",
                "recovery": []
              },
              "attack": {
                "ability": "cha",
                "bonus": "",
                "critical": {
                  "threshold": 20
                },
                "flat": false,
                "type": {
                  "value": "melee",
                  "classification": "weapon"
                }
              },
              "damage": {
                "critical": {
                  "bonus": ""
                },
                "includeBase": true,
                "parts": []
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
          "identifier": "shortsword",
          "crew": {
            "value": []
          },
          "ammunition": {}
        },
        "img": "icons/weapons/swords/sword-guard-brown.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "shortsword_phb"
          },
          "dnd5e": {
            "last": {
              "dnd5eactivity000": {
                "attackMode": "oneHanded",
                "damageType": {
                  "0": "piercing"
                }
              }
            }
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "ww1Elx7qxy9grW0r",
      "doc": {
        "name": "Alert",
        "type": "feat",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "165",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div><hr /><div>\n\t\t\t\t\n\t\t\t\t\n\t\t\t\t<div class=\"rd__b  rd__b--3\"><p>Always on the lookout for danger, you gain the following benefits:</p><ul class=\"rd__list\"><li class=\"rd__li \">You gain a +5 bonus to initiative.</li><li class=\"rd__li \">You can't be @status[surprised] while you are conscious.</li><li class=\"rd__li \">Other creatures don't gain advantage on attack rolls against you as a result of being unseen by you.</li></ul></div>\n\t\t\t</div></div>",
            "chat": ""
          },
          "requirements": "",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "type": {
            "value": "feat",
            "subtype": ""
          },
          "properties": [],
          "cover": null,
          "crewed": false,
          "prerequisites": {
            "level": null,
            "items": [],
            "repeatable": false
          },
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "utility",
              "activation": {
                "type": "",
                "value": null,
                "condition": "",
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
                "concentration": false,
                "value": "",
                "units": "inst",
                "special": "",
                "override": false
              },
              "effects": [],
              "range": {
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
                  "units": "ft",
                  "stationary": false
                },
                "affects": {
                  "count": "",
                  "type": "",
                  "choice": false,
                  "special": ""
                },
                "prompt": true,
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
          "advancement": {},
          "identifier": "alert",
          "enchant": {}
        },
        "img": "modules/plutonium/media/icon/feat/phb-alert.webp",
        "flags": {
          "plutonium": {
            "page": "feats.html",
            "source": "PHB",
            "hash": "alert_phb"
          },
          "dnd5e": {}
        },
        "effects": [
          {
            "name": "Alert",
            "changes": [
              {
                "key": "flags.dnd5e.initiativeAlert",
                "mode": 5,
                "value": "true",
                "priority": 4
              }
            ],
            "disabled": true,
            "duration": {
              "startTime": 0,
              "seconds": null,
              "rounds": null,
              "turns": null,
              "startRound": null,
              "startTurn": null,
              "combat": null
            },
            "origin": null,
            "transfer": true,
            "flags": {
              "plutonium": {
                "dedupeId": "alert"
              }
            },
            "img": "modules/plutonium/media/icon/feat/phb-alert.webp",
            "type": "base",
            "system": {},
            "description": "",
            "tint": "#ffffff",
            "statuses": [],
            "sort": 0
          }
        ],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "yOZtUW5fxsLEQtKq",
      "doc": {
        "name": "Card of the Resonant Arcana (The Strength)",
        "type": "equipment",
        "img": "icons/sundries/gaming/rune-card.webp",
        "system": {
          "description": {
            "value": "<p>This rectangular slab of polished black quartz appears to hold a fragment of the night sky within it. While you are attuned to the card, stardust drifts inside the stone to form the illustration of a Major Arcana that resonates with your soul.</p><p data-path-to-node=\"4\">The card has 1 charge. You can expend this charge to use the property of the arcana engraved upon it. The card regains its expended charge daily at dawn.</p><p></p><p><strong>The Strength.</strong> As a bonus action, you can expend the card's charge to tame your inner essence for 1 minute. You gain temporary hit points equal to 1d8 + your Proficiency Bonus + your Constitution modifier. While you have any of these temporary hit points, you deal an extra 1d4 psychic damage whenever you hit a creature with a melee weapon attack.</p>",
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
            "resArcStreng0001": {
              "_id": "resArcStreng0001",
              "type": "utility",
              "name": "Use The Strength (Temp HP + 1d4 Psychic Melee)",
              "activation": {
                "type": "bonus",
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
                "chatFlavor": "As a bonus action, gain 1d8 + Proficiency Bonus + CON modifier Temporary Hit Points. While you have Temporary Hit Points, your melee weapon attacks deal an extra +1d4 Psychic damage."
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
            "resonantArcanaKey": "strength"
          }
        }
      }
    },
    {
      "origId": "d97M9so5NNexTpgR",
      "doc": {
        "name": "Poisoner's Kit",
        "type": "tool",
        "system": {
          "description": {
            "value": "<div class=\"ve-rd__b  ve-rd__b--2\"><p>A poisoner's kit includes the vials, chemicals, and other equipment necessary for the creation of poisons. Proficiency with this kit lets you add your proficiency bonus to any ability checks you make to craft or use poisons.</p><p>Additionally, the <a href=\"https://5e.tools/book.html#dmg,8,crafting%20and%20harvesting%20poison,0\">Crafting and Harvesting Poison</a> rules require the use of a poisoner's kit.</p></div><div class=\"ve-rd__b  ve-rd__b--2\"><p>A poisoner's kit is a favored resource for thieves, assassins, and others who engage in skulduggery. It allows you to apply poisons and create them from various materials. Your knowledge of poisons also helps you treat them.</p><div data-roll-name-ancestor=\"Components\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner \">Components.</span></span> A poisoner's kit includes glass vials, a mortar and pestle, chemicals, and a glass stirring rod.</p></div><div data-roll-name-ancestor=\"History\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"2\"> <span class=\"entry-title-inner \">History.</span></span> Your training with poisons can help you when you try to recall facts about infamous poisonings.</p></div><div data-roll-name-ancestor=\"Investigation, Perception\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"3\"> <span class=\"entry-title-inner \">Investigation, Perception.</span></span> Your knowledge of poisons has taught you to handle those substances carefully, giving you an edge when you inspect &amp;Reference[condition=poisoned] objects or try to extract clues from events that involve poison.</p></div><div data-roll-name-ancestor=\"Medicine\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"4\"> <span class=\"entry-title-inner \">Medicine.</span></span> When you treat the victim of a poison, your knowledge grants you added insight into how to provide the best care to your patient.</p></div><div data-roll-name-ancestor=\"Nature, Survival\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"5\"> <span class=\"entry-title-inner \">Nature, Survival.</span></span> Working with poisons enables you to acquire lore about which plants and animals are poisonous.</p></div><div data-roll-name-ancestor=\"Handle Poison\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"6\"> <span class=\"entry-title-inner \">Handle Poison.</span></span> Your proficiency allows you to handle and apply a poison without risk of exposing yourself to its effects.</p></div><table class=\"ve-w-100 ve-rd__table  stripe-odd-table\" data-roll-name-ancestor=\"Poisoner's Tools\"><caption>Poisoner's Tools</caption><thead><tr><th class=\"ve-rd__th ve-col-10 \" data-rd-isroller=\"false\">Activity</th><th class=\"ve-rd__th ve-col-2 ve-text-center \" data-rd-isroller=\"false\">DC</th></tr></thead><tbody><tr><td class=\"ve-rd__th ve-col-10 \">Spot a &amp;Reference[condition=poisoned] object</td><td class=\"ve-rd__th ve-col-2 ve-text-center \">10</td></tr><tr><td class=\"ve-rd__th ve-col-10 \">Determine the effects of a poison</td><td class=\"ve-rd__th ve-col-2 ve-text-center \">20</td></tr></tbody></table></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB'14",
            "page": "154",
            "license": "",
            "rules": "2014",
            "revision": 1
          },
          "quantity": 1,
          "weight": {
            "value": 2,
            "units": "lb"
          },
          "price": {
            "value": 50,
            "denomination": "gp"
          },
          "attunement": "",
          "equipped": false,
          "rarity": "",
          "identified": true,
          "ability": "wis",
          "chatFlavor": "",
          "proficient": null,
          "bonus": "",
          "type": {
            "value": "",
            "baseItem": "pois"
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "properties": [],
          "uses": {
            "max": "",
            "recovery": [],
            "spent": 0
          },
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "check",
              "activation": {
                "type": "",
                "value": null,
                "condition": "",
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
                "concentration": false,
                "value": "",
                "units": "inst",
                "special": "",
                "override": false
              },
              "effects": [],
              "range": {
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
                  "units": "ft",
                  "stationary": false
                },
                "affects": {
                  "count": "",
                  "type": "",
                  "choice": false,
                  "special": ""
                },
                "prompt": true,
                "override": false
              },
              "check": {
                "ability": "wis",
                "dc": {},
                "associated": []
              },
              "uses": {
                "spent": 0,
                "recovery": []
              },
              "sort": 0,
              "img": null,
              "flags": {},
              "visibility": {
                "level": {},
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false
              }
            }
          },
          "attuned": false,
          "identifier": "poisoners-kit"
        },
        "img": "icons/tools/laboratory/bowl-liquid-black.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "poisoner's%20kit_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "EqaahJbll5rU2h9E",
      "doc": {
        "name": "Basic Poison (vial)",
        "type": "consumable",
        "system": {
          "description": {
            "value": "<div class=\"ve-rd__b  ve-rd__b--2\"><p>You can use the poison in this vial to coat one slashing or piercing weapon or up to three pieces of ammunition. Applying the poison takes an action. A creature hit by the poisoned weapon or ammunition must make a [[/save ability=con dc=10]] saving throw or take [[/damage 1d4 type=poison]] damage. Once applied, the poison retains potency for 1 minute before drying.</p></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB'14",
            "page": "153",
            "license": "",
            "rules": "2014",
            "revision": 1
          },
          "quantity": 10,
          "weight": {
            "value": 0,
            "units": "lb"
          },
          "price": {
            "value": 100,
            "denomination": "gp"
          },
          "attunement": "",
          "equipped": false,
          "rarity": "",
          "identified": true,
          "uses": {
            "max": "20",
            "recovery": [],
            "autoDestroy": true,
            "spent": 0
          },
          "damage": {
            "base": {
              "number": 1,
              "denomination": 4,
              "bonus": "",
              "types": [
                "poison"
              ],
              "custom": {
                "enabled": false,
                "formula": ""
              },
              "scaling": {
                "mode": "",
                "number": null,
                "formula": ""
              }
            },
            "replace": false
          },
          "type": {
            "value": "poison",
            "subtype": "injury"
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "properties": [],
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "save",
              "activation": {
                "type": "action",
                "value": 1,
                "condition": "one slashing or piercing weapon, or up to three pieces of ammunition",
                "override": false
              },
              "consumption": {
                "targets": [
                  {
                    "type": "itemUses",
                    "target": "",
                    "value": "1",
                    "scaling": {
                      "mode": "",
                      "formula": ""
                    }
                  }
                ],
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
                "concentration": false,
                "value": "1",
                "units": "minute",
                "special": "",
                "override": false
              },
              "effects": [],
              "range": {
                "units": "touch",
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
                  "units": "ft",
                  "stationary": false
                },
                "affects": {
                  "count": "",
                  "type": "",
                  "choice": false,
                  "special": ""
                },
                "prompt": true,
                "override": false
              },
              "damage": {
                "onSave": "half",
                "parts": [
                  {
                    "number": 1,
                    "denomination": 4,
                    "bonus": "",
                    "types": [
                      "poison"
                    ],
                    "custom": {
                      "enabled": false,
                      "formula": ""
                    },
                    "scaling": {
                      "mode": "whole",
                      "number": null,
                      "formula": ""
                    }
                  }
                ]
              },
              "save": {
                "ability": [
                  "con"
                ],
                "dc": {
                  "calculation": "",
                  "formula": "10"
                }
              },
              "uses": {
                "spent": 0,
                "recovery": []
              },
              "sort": 0,
              "img": null,
              "flags": {},
              "visibility": {
                "level": {},
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false
              }
            }
          },
          "attuned": false,
          "identifier": "basic-poison"
        },
        "img": "icons/consumables/potions/potion-tube-corked-bubbling-green.webp",
        "flags": {
          "dnd5e": {
            "migratedUses": 20
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "ui7CejTTcwLt1yxs",
      "doc": {
        "name": "Erva de Veneno Básico",
        "type": "consumable",
        "img": "icons/consumables/plants/leaf-herb-poison-green.webp",
        "system": {
          "description": {
            "value": "<p>Uma erva venenosa básica que pode ser processada em um veneno básico por um Sicário.</p>",
            "chat": ""
          },
          "weight": {
            "value": 0.1,
            "units": "lb"
          },
          "price": {
            "value": 1,
            "denomination": "gp"
          },
          "quantity": 1,
          "activities": {},
          "uses": {
            "spent": 0,
            "recovery": [],
            "autoDestroy": false
          },
          "identifier": "erva-de-veneno-basico",
          "source": {
            "revision": 1,
            "rules": "2014"
          },
          "identified": true,
          "unidentified": {
            "description": ""
          },
          "container": null,
          "rarity": "",
          "attunement": "",
          "attuned": false,
          "equipped": false,
          "damage": {
            "base": {
              "types": [],
              "custom": {
                "enabled": false
              },
              "scaling": {
                "number": 1
              }
            },
            "replace": false
          },
          "properties": [],
          "type": {
            "value": "",
            "subtype": ""
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0,
        "flags": {}
      }
    },
    {
      "origId": "jyCcifnH5XdPXxpP",
      "doc": {
        "name": "Cloak of Protection",
        "type": "equipment",
        "system": {
          "description": {
            "value": "<div class=\"ve-rd__b  ve-rd__b--2\"><p>You gain a +1 bonus to AC and saving throws while you wear this cloak.</p></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "DMG'14",
            "page": "159",
            "license": "",
            "rules": "2014",
            "revision": 1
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
          "attunement": "required",
          "equipped": true,
          "rarity": "uncommon",
          "identified": true,
          "cover": null,
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "armor": {
            "value": null,
            "dex": null,
            "magicalBonus": "1"
          },
          "hp": {
            "value": 0,
            "max": 0,
            "dt": null,
            "conditions": ""
          },
          "speed": {
            "value": null,
            "conditions": "",
            "units": "ft"
          },
          "strength": null,
          "proficient": null,
          "type": {
            "value": "clothing",
            "baseItem": ""
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "properties": [
            "mgc"
          ],
          "activities": {},
          "attuned": true,
          "identifier": "cloak-of-protection",
          "crew": {
            "value": []
          }
        },
        "img": "icons/equipment/back/cloak-collared-blue-gold.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "DMG",
            "hash": "cloak%20of%20protection_dmg"
          }
        },
        "effects": [
          {
            "name": "Bonus AC",
            "img": "icons/equipment/back/cloak-collared-blue-gold.webp",
            "description": "",
            "changes": [
              {
                "key": "system.attributes.ac.bonus",
                "mode": 2,
                "value": "+1",
                "priority": 7
              }
            ],
            "statuses": [],
            "disabled": false,
            "duration": {
              "startTime": 60,
              "seconds": null,
              "rounds": null,
              "turns": null,
              "startRound": null,
              "startTurn": null,
              "combat": null
            },
            "origin": null,
            "transfer": true,
            "flags": {
              "plutonium": {
                "dedupeId": "bonus-ac"
              }
            },
            "type": "base",
            "system": {},
            "tint": "#ffffff",
            "sort": 0
          },
          {
            "name": "Saving Throw Bonus",
            "img": "icons/equipment/back/cloak-collared-blue-gold.webp",
            "description": "",
            "changes": [
              {
                "key": "system.bonuses.abilities.save",
                "mode": 2,
                "value": "+1",
                "priority": 7
              }
            ],
            "statuses": [],
            "disabled": false,
            "duration": {
              "startTime": 60,
              "seconds": null,
              "rounds": null,
              "turns": null,
              "startRound": null,
              "startTurn": null,
              "combat": null
            },
            "origin": null,
            "transfer": true,
            "flags": {
              "plutonium": {
                "dedupeId": "saving-throw-bonus"
              }
            },
            "type": "base",
            "system": {},
            "tint": "#ffffff",
            "sort": 0
          }
        ],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "0a3nmQ09Vm6m32XC",
      "doc": {
        "name": "+1 Shortsword",
        "type": "weapon",
        "system": {
          "source": {
            "custom": "",
            "book": "DMG'14",
            "page": "213",
            "license": "",
            "rules": "2014",
            "revision": 1
          },
          "description": {
            "value": "<div class=\"ve-rd__b  ve-rd__b--2\"><p>You have a +1 bonus to attack and damage rolls made with this magic weapon.</p></div>",
            "chat": ""
          },
          "proficient": null,
          "quantity": 1,
          "weight": {
            "value": 2,
            "units": "lb"
          },
          "price": {
            "value": 0,
            "denomination": "gp"
          },
          "attuned": false,
          "identified": true,
          "equipped": true,
          "rarity": "uncommon",
          "type": {
            "value": "martialM",
            "baseItem": "shortsword"
          },
          "range": {
            "value": null,
            "long": null,
            "reach": 5,
            "units": "ft"
          },
          "properties": [
            "fin",
            "lgt",
            "mgc"
          ],
          "attunement": "",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "magicalBonus": "+1",
          "damage": {
            "base": {
              "types": [
                "piercing"
              ],
              "number": 1,
              "denomination": 6,
              "bonus": "",
              "scaling": {
                "mode": "",
                "number": 1
              },
              "custom": {
                "enabled": false
              }
            },
            "versatile": {
              "types": [],
              "custom": {
                "enabled": false
              },
              "scaling": {
                "number": 1
              }
            }
          },
          "ammunition": {
            "type": ""
          },
          "mastery": "",
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "attack",
              "img": "",
              "activation": {
                "type": "action",
                "value": 1,
                "condition": "",
                "override": false
              },
              "consumption": {
                "scaling": {
                  "allowed": false
                },
                "spellSlot": true,
                "targets": []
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
                "template": {
                  "contiguous": false,
                  "units": "ft",
                  "stationary": false,
                  "type": ""
                },
                "affects": {
                  "choice": false,
                  "type": ""
                },
                "override": false,
                "prompt": true
              },
              "uses": {
                "spent": 0,
                "recovery": [],
                "max": ""
              },
              "attack": {
                "critical": {
                  "threshold": null
                },
                "flat": false,
                "type": {
                  "value": "melee",
                  "classification": "weapon"
                },
                "bonus": "",
                "ability": "cha"
              },
              "damage": {
                "critical": {
                  "bonus": ""
                },
                "includeBase": true,
                "parts": []
              },
              "sort": 0,
              "flags": {},
              "visibility": {
                "level": {
                  "min": null,
                  "max": null
                },
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false,
                "identifier": ""
              },
              "name": ""
            }
          },
          "identifier": "1-shortsword",
          "unidentified": {
            "description": ""
          },
          "container": null,
          "crew": {
            "value": []
          },
          "armor": {}
        },
        "img": "icons/weapons/swords/shortsword-guard-gold.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "DMG",
            "hash": "%2b1%20shortsword_dmg"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "CeHdEV6MEbUtHDDy",
      "doc": {
        "name": "Assassin's Blood",
        "type": "consumable",
        "system": {
          "source": {
            "custom": "",
            "book": "DMG'14",
            "page": "258",
            "license": "",
            "rules": "2014",
            "revision": 1
          },
          "description": {
            "value": "<div class=\"ve-rd__b  ve-rd__b--2\"><p>A creature subjected to this poison must make a [[/save ability=con dc=10]] saving throw. On a failed save, it takes 6 ([[/damage 1d12 type=poison]]) damage and is &amp;Reference[condition=poisoned] for 24 hours. On a successful save, the creature takes half damage and isn't &amp;Reference[condition=poisoned].</p></div>",
            "chat": ""
          },
          "quantity": 3,
          "weight": {
            "value": 0,
            "units": "lb"
          },
          "price": {
            "value": 150,
            "denomination": "gp"
          },
          "attuned": false,
          "equipped": false,
          "identified": true,
          "rarity": "",
          "type": {
            "value": "poison",
            "subtype": "ingested"
          },
          "properties": [],
          "attunement": "",
          "uses": {
            "max": "1",
            "spent": 0,
            "recovery": [],
            "autoDestroy": true
          },
          "magicalBonus": "0",
          "damage": {
            "base": {
              "types": [],
              "custom": {
                "enabled": false
              },
              "scaling": {
                "number": 1
              }
            },
            "replace": false
          },
          "activities": {},
          "identifier": "assassins-blood",
          "unidentified": {
            "description": ""
          },
          "container": null
        },
        "img": "systems/dnd5e/icons/svg/items/consumable.svg",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "DMG",
            "hash": "assassin's%20blood_dmg"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "wXjj5elkD2OBVOkZ",
      "doc": {
        "name": "Potion of Healing",
        "type": "consumable",
        "system": {
          "description": {
            "value": "<div class=\"ve-rd__b  ve-rd__b--2\"><p>You regain [[/r 2d4 + 2]] hit points when you drink this potion. The potion's red liquid glimmers when agitated.</p></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "DMG'14",
            "page": "187",
            "license": "",
            "rules": "2014",
            "revision": 1
          },
          "quantity": 2,
          "weight": {
            "value": 0.5,
            "units": "lb"
          },
          "price": {
            "value": 50,
            "denomination": "gp"
          },
          "attunement": "",
          "equipped": false,
          "rarity": "common",
          "identified": true,
          "uses": {
            "max": "1",
            "recovery": [],
            "autoDestroy": true,
            "spent": 0
          },
          "damage": {
            "base": {
              "number": 2,
              "denomination": 4,
              "bonus": "2",
              "types": [
                "healing"
              ],
              "custom": {
                "enabled": false,
                "formula": ""
              },
              "scaling": {
                "mode": "",
                "number": null,
                "formula": ""
              }
            },
            "replace": false
          },
          "type": {
            "value": "potion",
            "subtype": ""
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "properties": [
            "mgc"
          ],
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "heal",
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
                "spellSlot": true
              },
              "description": {
                "chatFlavor": ""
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
                "units": "touch",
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
                  "units": "ft",
                  "stationary": false
                },
                "affects": {
                  "count": "1",
                  "type": "creature",
                  "choice": false,
                  "special": ""
                },
                "prompt": true,
                "override": false
              },
              "healing": {
                "number": 2,
                "denomination": 4,
                "bonus": "2",
                "types": [
                  "healing"
                ],
                "custom": {
                  "enabled": false,
                  "formula": ""
                },
                "scaling": {
                  "mode": "whole",
                  "number": null,
                  "formula": ""
                }
              },
              "uses": {
                "spent": 0,
                "recovery": [],
                "max": ""
              },
              "sort": 0,
              "name": "",
              "img": "",
              "visibility": {
                "requireMagic": true,
                "level": {
                  "min": null,
                  "max": null
                },
                "identifier": "",
                "requireAttunement": false,
                "requireIdentification": false
              },
              "flags": {}
            }
          },
          "attuned": false,
          "identifier": "potion-of-healing"
        },
        "img": "icons/consumables/potions/potion-tube-corked-red.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "DMG",
            "hash": "potion%20of%20healing_dmg"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "YdWAbWe4r1lLUcbA",
      "doc": {
        "name": "Potion of Heroism",
        "type": "consumable",
        "system": {
          "description": {
            "value": "<div class=\"ve-rd__b  ve-rd__b--2\"><p>For 1 hour after drinking it, you gain 10 temporary hit points that last for 1 hour. For the same duration, you are under the effect of the @spell[bless] spell (no @status[concentration] required). This blue potion bubbles and steams as if boiling.</p></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "DMG'14",
            "page": "188",
            "license": "",
            "rules": "2014",
            "revision": 1
          },
          "quantity": 2,
          "weight": {
            "value": 0,
            "units": "lb"
          },
          "price": {
            "value": 0,
            "denomination": "gp"
          },
          "attunement": "",
          "equipped": false,
          "rarity": "rare",
          "identified": true,
          "uses": {
            "max": "1",
            "recovery": [],
            "autoDestroy": true,
            "spent": 0
          },
          "damage": {
            "base": {
              "number": null,
              "denomination": null,
              "bonus": "",
              "types": [
                "temphp"
              ],
              "custom": {
                "enabled": true,
                "formula": "10"
              },
              "scaling": {
                "mode": "",
                "number": null,
                "formula": ""
              }
            },
            "replace": false
          },
          "type": {
            "value": "potion",
            "subtype": ""
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "properties": [
            "mgc"
          ],
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "heal",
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
                "spellSlot": true
              },
              "description": {
                "chatFlavor": ""
              },
              "duration": {
                "concentration": false,
                "value": "1",
                "units": "hour",
                "special": "",
                "override": false
              },
              "effects": [],
              "range": {
                "units": "touch",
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
                  "units": "ft",
                  "stationary": false
                },
                "affects": {
                  "count": "1",
                  "type": "creature",
                  "choice": false,
                  "special": ""
                },
                "prompt": true,
                "override": false
              },
              "healing": {
                "number": null,
                "denomination": null,
                "bonus": "",
                "types": [
                  "temphp"
                ],
                "custom": {
                  "enabled": true,
                  "formula": "10"
                },
                "scaling": {
                  "mode": "whole",
                  "number": null,
                  "formula": ""
                }
              },
              "uses": {
                "spent": 0,
                "recovery": [],
                "max": ""
              },
              "sort": 0,
              "name": "",
              "img": "",
              "visibility": {
                "requireMagic": true,
                "level": {
                  "min": null,
                  "max": null
                },
                "identifier": "",
                "requireAttunement": false,
                "requireIdentification": false
              },
              "flags": {}
            },
            "dnd5eactivity300": {
              "_id": "dnd5eactivity300",
              "type": "utility",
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
                "spellSlot": true
              },
              "description": {
                "chatFlavor": ""
              },
              "duration": {
                "concentration": false,
                "value": "1",
                "units": "hour",
                "special": "",
                "override": false
              },
              "effects": [],
              "range": {
                "units": "touch",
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
                  "units": "ft",
                  "stationary": false
                },
                "affects": {
                  "count": "1",
                  "type": "creature",
                  "choice": false,
                  "special": ""
                },
                "prompt": true,
                "override": false
              },
              "roll": {
                "formula": "1d4",
                "name": "",
                "prompt": false,
                "visible": false
              },
              "uses": {
                "spent": 0,
                "recovery": [],
                "max": ""
              },
              "sort": 0,
              "name": "",
              "img": "",
              "visibility": {
                "requireMagic": true,
                "level": {
                  "min": null,
                  "max": null
                },
                "identifier": "",
                "requireAttunement": false,
                "requireIdentification": false
              },
              "flags": {}
            }
          },
          "attuned": false,
          "identifier": "potion-of-heroism"
        },
        "img": "icons/consumables/potions/bottle-round-corked-pink.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "DMG",
            "hash": "potion%20of%20heroism_dmg"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "KH0YNzy5k1Q3WuwU",
      "doc": {
        "name": "Potion of Speed",
        "type": "consumable",
        "system": {
          "description": {
            "value": "<div class=\"ve-rd__b  ve-rd__b--2\"><p>When you drink this potion, you gain the effect of the @spell[haste] spell for 1 minute (no @status[concentration] required). The potion's yellow fluid is streaked with black and swirls on its own.</p></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "DMG'14",
            "page": "188",
            "license": "",
            "rules": "2014",
            "revision": 1
          },
          "quantity": 2,
          "weight": {
            "value": 0,
            "units": "lb"
          },
          "price": {
            "value": 0,
            "denomination": "gp"
          },
          "attunement": "",
          "equipped": false,
          "rarity": "veryRare",
          "identified": true,
          "uses": {
            "max": "1",
            "recovery": [],
            "autoDestroy": true,
            "spent": 0
          },
          "damage": {
            "base": {
              "number": null,
              "denomination": null,
              "types": [],
              "custom": {
                "enabled": false
              },
              "scaling": {
                "number": 1
              }
            },
            "replace": false
          },
          "type": {
            "value": "potion",
            "subtype": ""
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "properties": [
            "mgc"
          ],
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "utility",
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
                "spellSlot": true
              },
              "description": {
                "chatFlavor": ""
              },
              "duration": {
                "concentration": false,
                "value": "1",
                "units": "minute",
                "special": "",
                "override": false
              },
              "effects": [],
              "range": {
                "units": "touch",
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
                  "units": "ft",
                  "stationary": false
                },
                "affects": {
                  "count": "1",
                  "type": "creature",
                  "choice": false,
                  "special": ""
                },
                "prompt": true,
                "override": false
              },
              "roll": {
                "formula": "",
                "name": "",
                "prompt": false,
                "visible": false
              },
              "uses": {
                "spent": 0,
                "recovery": [],
                "max": ""
              },
              "sort": 0,
              "name": "",
              "img": "",
              "visibility": {
                "requireMagic": true,
                "level": {
                  "min": null,
                  "max": null
                },
                "identifier": "",
                "requireAttunement": false,
                "requireIdentification": false
              },
              "flags": {}
            }
          },
          "attuned": false,
          "identifier": "potion-of-speed"
        },
        "img": "icons/consumables/potions/potion-bottle-corked-fancy-orange.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "DMG",
            "hash": "potion%20of%20speed_dmg"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "s6fh577sErYg5yu3",
      "doc": {
        "type": "consumable",
        "name": "Potion of Feather Fall",
        "img": "systems/dnd5e/icons/svg/items/consumable.svg",
        "system": {
          "activities": {},
          "uses": {
            "spent": 0,
            "recovery": [],
            "autoDestroy": false,
            "max": ""
          },
          "description": {
            "value": "",
            "chat": ""
          },
          "identifier": "new-consumable",
          "source": {
            "revision": 1,
            "rules": "2014"
          },
          "identified": true,
          "unidentified": {
            "description": ""
          },
          "container": null,
          "quantity": 1,
          "weight": {
            "value": 0,
            "units": "lb"
          },
          "price": {
            "value": 0,
            "denomination": "gp"
          },
          "rarity": "",
          "attunement": "",
          "attuned": false,
          "equipped": false,
          "damage": {
            "base": {
              "types": [],
              "custom": {
                "enabled": false
              },
              "scaling": {
                "number": 1
              }
            },
            "replace": false
          },
          "properties": [],
          "type": {
            "value": "",
            "subtype": ""
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0,
        "flags": {}
      }
    },
    {
      "origId": "TBlQcKyyUbYQT5BA",
      "doc": {
        "type": "consumable",
        "name": "Potion Praga Arcana Ethan.Vane",
        "img": "systems/dnd5e/icons/svg/items/consumable.svg",
        "system": {
          "activities": {},
          "uses": {
            "spent": 0,
            "recovery": [],
            "autoDestroy": false,
            "max": ""
          },
          "description": {
            "value": "",
            "chat": ""
          },
          "identifier": "new-consumable",
          "source": {
            "revision": 1,
            "rules": "2014"
          },
          "identified": true,
          "unidentified": {
            "description": ""
          },
          "container": null,
          "quantity": 1,
          "weight": {
            "value": 0,
            "units": "lb"
          },
          "price": {
            "value": 0,
            "denomination": "gp"
          },
          "rarity": "",
          "attunement": "",
          "attuned": false,
          "equipped": false,
          "damage": {
            "base": {
              "types": [],
              "custom": {
                "enabled": false
              },
              "scaling": {
                "number": 1
              }
            },
            "replace": false
          },
          "properties": [],
          "type": {
            "value": "",
            "subtype": ""
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0,
        "flags": {}
      }
    }
  ],
  "abilities": {
    "str": {
      "value": 8,
      "proficient": 0
    },
    "dex": {
      "value": 14,
      "proficient": 1
    },
    "con": {
      "value": 16,
      "proficient": 0
    },
    "int": {
      "value": 8,
      "proficient": 0
    },
    "wis": {
      "value": 12,
      "proficient": 1
    },
    "cha": {
      "value": 18,
      "proficient": 0
    }
  },
  "skills": {
    "acr": 1,
    "ins": 2,
    "itm": 1,
    "prc": 2,
    "slt": 1,
    "ste": 1
  },
  "spells": [
    {
      "origId": "HVhKRAUQycqQlE0x",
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
          "ability": "cha",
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
          "identifier": "mage-hand",
          "sourceItem": "race:tiefling-shadow-touched"
        },
        "img": "icons/magic/light/orbs-hand-gray.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "mage%20hand_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {
            "sourceId": "Actor.HVf1fVyJi40Jstlf.Item.HVhKRAUQycqQlE0x",
            "advancementOrigin": "hc3drMe3fqXsFy5s.Z2V4FHRaP24wHS6W"
          },
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "MAAmS8qvSD9YWD1A",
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
              "units": "ft",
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
          "ability": "",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "pact",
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
      "origId": "KPuXmONRo2Nj7GkG",
      "doc": {
        "name": "Wrathful Smite",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "289",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>The next time you hit with a melee weapon attack during this spell's duration, your attack deals an extra [[/damage 1d6 type=necrotic]] damage. Additionally, if the target is a creature, it must make a Wisdom saving throw or be &amp;Reference[condition=frightened] of you until the spell ends. As an action, the creature can make a Wisdom check against your spell save DC to steel its resolve and end this spell.</p></div>",
            "chat": ""
          },
          "level": 1,
          "school": "evo",
          "properties": [
            "vocal",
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
              "type": "self",
              "count": "0",
              "choice": false
            },
            "template": {
              "units": "ft",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "0",
            "units": "self"
          },
          "activation": {
            "type": "bonus",
            "condition": "",
            "value": 1
          },
          "duration": {
            "value": "1",
            "units": "minute"
          },
          "ability": "",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "pact",
          "prepared": 1,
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
                "onSave": "half",
                "parts": [
                  {
                    "number": 1,
                    "denomination": 6,
                    "bonus": "",
                    "types": [
                      "necrotic"
                    ],
                    "custom": {
                      "enabled": false,
                      "formula": ""
                    },
                    "scaling": {
                      "mode": "",
                      "number": null,
                      "formula": ""
                    }
                  }
                ]
              },
              "save": {
                "ability": [
                  "wis"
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
          "identifier": "wrathful-smite"
        },
        "img": "icons/weapons/polearms/spear-flared-silver-pink.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "wrathful%20smite_phb",
            "propDroppable": "spell"
          },
          "midiProperties": {
            "confirmTargets": "default",
            "saveDamage": "default",
            "bonusSaveDamage": "default",
            "autoFailFriendly": false,
            "autoSaveFriendly": false,
            "critOther": false,
            "offHandWeapon": false,
            "magicdam": false,
            "magiceffect": false,
            "noConcentrationCheck": false,
            "toggleEffect": false,
            "ignoreTotalCover": false,
            "idr": false,
            "idi": false,
            "idv": false,
            "ida": false
          },
          "midi-qol": {
            "rollAttackPerTarget": "default",
            "removeAttackDamageButtons": "default",
            "itemCondition": "",
            "effectCondition": ""
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    }
  ]
};
