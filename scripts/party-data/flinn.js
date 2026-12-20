/**
 * Curated Character JSON Snapshot Shard: flinn
 * Extracted cleanly from scripts/party-json-data.js for low-token agent editing.
 */

export const PARTY_DATA_FLINN = {
  "sourceName": "Flinn Encantor",
  "currency": {
    "pp": 0,
    "gp": 0,
    "ep": 0,
    "sp": 6,
    "cp": 6
  },
  "tools": {
    "chess": {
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
    "potter": {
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
      "common",
      "elvish",
      "halfling",
      "primordial",
      "sylvan"
    ],
    "custom": "",
    "communication": {}
  },
  "professionsFlags": {
    "profissoesAtivas": [
      "Oleiro"
    ],
    "colapsos": {
      "Oleiro": false,
      "Herbalista": true,
      "Alquimista": true
    },
    "projetos": [
      {
        "profissao": "Oleiro",
        "nome": "Vaso Deformado",
        "subTipo": "Obra de Arte de Argila",
        "complexidade": "Simples",
        "acertosAtuais": 1,
        "atributoPadrao": "int",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": "",
        "dificuldadeEspecifica": "Difícil"
      }
    ],
    "ferramentasEquipadas": {
      "Oleiro": "nPjIGu0f2Kw53H0q"
    },
    "treinosAtivos": [
      "Atributo"
    ],
    "listaTreinamentos": [
      {
        "categoria": "Atributo",
        "nome": "Treinamento de Inteligência",
        "attrKey": "int",
        "acertosAtuais": 15.25,
        "totalNecessario": 60,
        "dificuldadeEspecifica": "Médio",
        "infoExtra": "(Valor atual: 18 - Médio)",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": ""
      }
    ]
  },
  "items": [
    {
      "origId": "UQM5SuvKA9BYlSO9",
      "doc": {
        "name": "Rewarded",
        "type": "background",
        "system": {
          "description": {
            "value": "<div><div class=\"rd__b  rd__b--1\"><p>You were living a difficult life before your destiny suddenly changed through a miraculous turn of good fortune. Perhaps a benevolent deity gave you precisely what you most desired. You might have stumbled across a Deck of Many Things and drawn a card with a potent, positive effect. Or maybe you inherited a modest fortune from a distant relative you didn't know you had.</p><p>Regardless, you left the daily miseries of your old life behind in favor of a life of adventure and excitement. Your old debts have been paid, responsibilities you thought inescapable are behind you, or you suddenly possess rare and unusual skills unknown to ordinary folk.</p></div><hr /><div class=\"rd__b  rd__b--1\"><ul class=\"rd__list rd__list-hang-notitle\"><li class=\"rd__li \"><p class=\"rd__p-list-item\" data-roll-name-ancestor=\"Skill Proficiencies:\"><span class=\"bold rd__list-item-name\">Skill Proficiencies:</span> &amp;Reference[skill=Insight], &amp;Reference[skill=Persuasion]</p></li><li class=\"rd__li \"><p class=\"rd__p-list-item\" data-roll-name-ancestor=\"Languages:\"><span class=\"bold rd__list-item-name\">Languages:</span> One of your choice</p></li><li class=\"rd__li \"><p class=\"rd__p-list-item\" data-roll-name-ancestor=\"Equipment:\"><span class=\"bold rd__list-item-name\">Equipment:</span> A bottle of black ink, an @item[ink pen|PHB], five sheets of paper, a @item[gaming set|PHB] (matching your chosen proficiency), a @item[signet ring|PHB], a set of @item[fine clothes|PHB], and a @item[pouch|PHB] containing 18 gp</p></li><li class=\"rd__li \"><p class=\"rd__p-list-item\" data-roll-name-ancestor=\"Tool Proficiencies:\"><span class=\"bold rd__list-item-name\">Tool Proficiencies:</span> One <a href=\"https://5e.tools/items.html#blankhash,flstsource:phb=1,flstmiscellaneous:mundane=1,flsttype:gaming%20set=1\">gaming set</a> of your choice (such as @item[playing card set|phb|playing cards] or @item[three-dragon ante set|phb|three-dragon ante cards])</p></li></ul><div data-roll-name-ancestor=\"Feature: Fortune's Favor\" class=\"rd__b  rd__b--2\"><h3 class=\"rd__h rd__h--2\" data-title-index=\"1\"> <span class=\"entry-title-inner\">Feature: Fortune's Favor</span><span class=\"ve-flex-vh-center\"><span class=\"rd__h-toggle ml-2 clickable no-select no-print lst-is-exporting-image__hidden\" data-rd-h-toggle-button=\"true\" title=\"Toggle Visibility (CTRL to Toggle All)\">[–]</span></span></h3> <p>Your unexpected good fortune is reflected by a minor boon. You gain the @feat[Lucky], @feat[Magic Initiate], or @feat[Skilled] feat (your choice). Your choice of feat reflects the transformation that changed your life. An encounter with a genie who gave you three wishes might have resulted in magical powers represented by Magic Initiate. If you paid off all your family debts with a fortuitous round of three-dragon ante, you might be Lucky instead. Alternatively, you could use the Skilled feat to reflect whatever trial you endured to secure your new destiny and to model the knowledge and abilities imparted to you by whatever force transformed your life.</p></div><div data-roll-name-ancestor=\"Suggested Characteristics\" class=\"rd__b  rd__b--2\"><h3 class=\"rd__h rd__h--2\" data-title-index=\"2\"> <span class=\"entry-title-inner\">Suggested Characteristics</span><span class=\"ve-flex-vh-center\"><span class=\"rd__h-toggle ml-2 clickable no-select no-print lst-is-exporting-image__hidden\" data-rd-h-toggle-button=\"true\" title=\"Toggle Visibility (CTRL to Toggle All)\">[–]</span></span></h3> <p>Your character's perspective on life has changed thanks to their new destiny. The Rewarded Personality Traits table suggests traits you might adopt for your character and cards from the @item[Deck of Many Things] that might have prompted this trait.</p><table class=\"w-100 rd__table  stripe-odd-table\"><thead><tr><th class=\"ve-col-2 ve-text-center\" data-rd-isroller=\"true\">[[/r d6]]</th><th class=\"ve-col-10\" data-rd-isroller=\"false\">Personality Trait</th></tr></thead><tbody><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"1\" data-roll-max=\"1\">1</td><td class=\"ve-col-10\">A safe home is a foundation on which anything else can be built. (Key, Throne)</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"2\" data-roll-max=\"2\">2</td><td class=\"ve-col-10\">I was elevated to heights I could never otherwise attain, and I won't waste my fortune. (Star, Sun)</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"3\" data-roll-max=\"3\">3</td><td class=\"ve-col-10\">I try to be a source of inspiration and joy to others. Life is never as bad as you think! (Euryale, Jester)</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"4\" data-roll-max=\"4\">4</td><td class=\"ve-col-10\">Courage and boldness can carry the day when all else fails. (Comet, Knight)</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"5\" data-roll-max=\"5\">5</td><td class=\"ve-col-10\">My good fortune means I can lift others up as well. (Gem, Moon)</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"6\" data-roll-max=\"6\">6</td><td class=\"ve-col-10\">Having the right answers is the first step to solving any problem, no matter how dire. (Fates, Sage)</td></tr></tbody></table></div><div data-roll-name-ancestor=\"Building a Rewarded Character\" class=\"rd__b  rd__b--2\"><h3 class=\"rd__h rd__h--2\" data-title-index=\"3\"> <span class=\"entry-title-inner\">Building a Rewarded Character</span><span class=\"ve-flex-vh-center\"><span class=\"rd__h-toggle ml-2 clickable no-select no-print lst-is-exporting-image__hidden\" data-rd-h-toggle-button=\"true\" title=\"Toggle Visibility (CTRL to Toggle All)\">[–]</span></span></h3> <p>Rewarded characters have varied histories, but they have one thing in common: they were down on their luck before their lives abruptly turned around. They might have given up all hope of a happier life, only to suddenly get a second chance. A rewarded character has often spent many years struggling to escape painful circumstances. Now, extricated from the (sometimes literal) prison that was their former life, they throw their cares to the wind and become adventurers.</p><p>If your character's life was changed by a @item[Deck of Many Things], consider which card was responsible. Perhaps the Fates card undid a tragic mistake your character made in their youth. The Gem card could have wiped out debts incurred over a lifetime. Maybe the Sage card provided the advice needed to escape a hopeless situation, the Star card increased an ability score to its current value, or a @spell[Wish] spell cast after drawing the Moon card transformed your character from a peddler to a fledgling sorcerer infused with magic and new knowledge and skills. If you're making a character at higher than 1st level, magic items they have could have been granted by the Key or Sun card.</p></div><div data-roll-name-ancestor=\"Rewarded Trinkets\" class=\"rd__b  rd__b--2\"><h3 class=\"rd__h rd__h--2\" data-title-index=\"4\"> <span class=\"entry-title-inner\">Rewarded Trinkets</span><span class=\"ve-flex-vh-center\"><span class=\"rd__h-toggle ml-2 clickable no-select no-print lst-is-exporting-image__hidden\" data-rd-h-toggle-button=\"true\" title=\"Toggle Visibility (CTRL to Toggle All)\">[–]</span></span></h3> <p>When you make your character, you can roll once on the Rewarded Trinkets table instead of on the Trinkets table in the <a href=\"https://5e.tools/book.html#PHB\">Player's Handbook</a> for your starting trinket.</p><table class=\"w-100 rd__table  stripe-odd-table\"><thead><tr><th class=\"ve-col-2 ve-text-center\" data-rd-isroller=\"true\">[[/r d6]]</th><th class=\"ve-col-10\" data-rd-isroller=\"false\">Trinket</th></tr></thead><tbody><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"1\" data-roll-max=\"1\">1</td><td class=\"ve-col-10\">A perfumed silk scarf from an admirer</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"2\" data-roll-max=\"2\">2</td><td class=\"ve-col-10\">A crystal bead that glows like a candle in the dark</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"3\" data-roll-max=\"3\">3</td><td class=\"ve-col-10\">A letter of introduction and invitation from an influential person in a far-off city</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"4\" data-roll-max=\"4\">4</td><td class=\"ve-col-10\">A motto or symbol whose meaning eludes you, etched on a piece of your equipment</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"5\" data-roll-max=\"5\">5</td><td class=\"ve-col-10\">A crisp playing card that never seems to tear or soil, depicting the card that affected you</td></tr><tr><td class=\"ve-col-2 ve-text-center\" data-roll-min=\"6\" data-roll-max=\"6\">6</td><td class=\"ve-col-10\">Half a medallion designed to be rejoined to its other half</td></tr></tbody></table></div></div></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "BMT",
            "page": "57",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "advancement": {},
          "startingEquipment": [],
          "identifier": "rewarded"
        },
        "flags": {
          "plutonium": {
            "page": "backgrounds.html",
            "source": "BMT",
            "hash": "rewarded_bmt",
            "propDroppable": "background",
            "isDirectImport": true
          }
        },
        "effects": [],
        "img": "icons/sundries/flags/banner-blue.webp",
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "k3lnilwMhZ7xKZGI",
      "doc": {
        "name": "Fine Clothes",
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
            "value": 6,
            "units": "lb"
          },
          "price": {
            "value": 15,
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
          "identifier": "fine-clothes",
          "crew": {
            "value": []
          }
        },
        "img": "icons/equipment/hand/glove-frayed-cloth-white.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "fine%20clothes_phb"
          },
          "dnd5e": {}
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "HyKHEhIL7cYpbYQu",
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
      "origId": "wYoJ0mmm2ugyY0rt",
      "doc": {
        "name": "Ink Pen",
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
            "value": 0,
            "units": "lb"
          },
          "price": {
            "value": 2,
            "denomination": "cp"
          },
          "rarity": "",
          "identified": true,
          "container": "Qy2aRjl4iQ8EmaT5",
          "type": {
            "value": "",
            "subtype": ""
          },
          "unidentified": {
            "description": ""
          },
          "properties": [],
          "identifier": "ink-pen"
        },
        "img": "icons/tools/scribal/ink-quill-red.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "ink%20pen_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "DMkpRXpDsyjtwVoR",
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
      "origId": "BKUqNb29jk2Diu8q",
      "doc": {
        "name": "Signet Ring",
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
            "value": 0,
            "units": "lb"
          },
          "price": {
            "value": 5,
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
          "identifier": "signet-ring"
        },
        "img": "icons/equipment/finger/ring-crown-crystal.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "signet%20ring_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "SRpixM0jo1Jcnf20",
      "doc": {
        "name": "Bottle of Black Ink",
        "type": "loot",
        "system": {
          "source": {
            "custom": "",
            "book": "BMT",
            "page": "57",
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
          "identifier": "bottle-of-black-ink"
        },
        "img": "modules/plutonium/media/icon/battle-gear.svg",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "BMT",
            "hash": "bottle%20of%20black%20ink_bmt"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "2PPni1hIsZDQpG3I",
      "doc": {
        "name": "Sheets of Paper",
        "type": "loot",
        "system": {
          "source": {
            "custom": "",
            "book": "BMT",
            "page": "57",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "",
            "chat": ""
          },
          "quantity": 5,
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
          "identifier": "sheets-of-paper"
        },
        "img": "modules/plutonium/media/icon/battle-gear.svg",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "BMT",
            "hash": "sheets%20of%20paper_bmt"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "TxFGtO66lRW2FrKp",
      "doc": {
        "name": "Crystal",
        "type": "weapon",
        "system": {
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"><p>An arcane focus is a special item designed to channel the power of arcane spells. A sorcerer, warlock, or wizard can use such an item as a spellcasting focus.</p></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "151",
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
            "value": 10,
            "denomination": "gp"
          },
          "attunement": "",
          "equipped": true,
          "rarity": "",
          "identified": true,
          "cover": null,
          "range": {
            "value": 0,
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
              "types": [],
              "custom": {
                "enabled": false
              },
              "scaling": {
                "number": 1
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
          "properties": [],
          "proficient": null,
          "type": {
            "value": "natural",
            "baseItem": ""
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "attuned": false,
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
          "identifier": "crystal",
          "crew": {
            "value": []
          },
          "ammunition": {}
        },
        "img": "icons/commodities/gems/gem-rough-cushion-purple-pink.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "crystal_phb"
          },
          "dnd5e": {}
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "jZBay5Lr1yBM0CFu",
      "doc": {
        "name": "Quarterstaff",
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
            "value": 4,
            "units": "lb"
          },
          "price": {
            "value": 2,
            "denomination": "sp"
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
              "number": 1,
              "denomination": 8,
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
                "bludgeoning"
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
            "ver"
          ],
          "proficient": null,
          "type": {
            "value": "simpleM",
            "baseItem": "quarterstaff"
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
                "ability": "",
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
          "identifier": "quarterstaff",
          "crew": {
            "value": []
          },
          "ammunition": {}
        },
        "img": "icons/weapons/staves/staff-simple-gold.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "quarterstaff_phb"
          },
          "dnd5e": {}
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "NqTf1KteFCEpSTtS",
      "doc": {
        "name": "Backpack",
        "type": "container",
        "system": {
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"><p>A backpack can hold one cubic foot or 30 pounds of gear. You can also strap items, such as a bedroll or a coil of rope, to the outside of a backpack.</p></div>",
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
            "value": 5,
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
          "capacity": {
            "weight": {
              "value": 30,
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
          "identifier": "backpack"
        },
        "img": "icons/containers/bags/pack-rounded-leather-brown.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "backpack_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "6lYv9RZQMHupINuH",
      "doc": {
        "name": "Book",
        "type": "loot",
        "system": {
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"><p>A book might contain poetry, historical accounts, information pertaining to a particular field of lore, diagrams and notes on gnomish contraptions, or just about anything else that can be represented using text or pictures. A book of spells is a @item[spellbook|phb].</p></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "151",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "quantity": 1,
          "weight": {
            "value": 5,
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
          "container": "NqTf1KteFCEpSTtS",
          "properties": [],
          "identifier": "book"
        },
        "img": "icons/sundries/books/book-worn-brown.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "book_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "rbmZBEFiAFnqtsIZ",
      "doc": {
        "name": "Ink (1-ounce bottle)",
        "type": "loot",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "150",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"><p>Ink (1-ounce bottle)</p></div>",
            "chat": ""
          },
          "quantity": 1,
          "weight": {
            "value": 0,
            "units": "lb"
          },
          "price": {
            "value": 10,
            "denomination": "gp"
          },
          "identified": true,
          "rarity": "",
          "type": {
            "value": "gear",
            "subtype": ""
          },
          "properties": [],
          "container": "NqTf1KteFCEpSTtS",
          "unidentified": {
            "description": ""
          },
          "identifier": "ink-1-ounce-bottle"
        },
        "img": "systems/dnd5e/icons/svg/items/loot.svg",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "ink%20(1-ounce%20bottle)_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "zL1R37RRmf8Qtm0H",
      "doc": {
        "name": "Ink Pen",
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
            "value": 0,
            "units": "lb"
          },
          "price": {
            "value": 2,
            "denomination": "cp"
          },
          "rarity": "",
          "identified": true,
          "container": "NqTf1KteFCEpSTtS",
          "type": {
            "value": "",
            "subtype": ""
          },
          "unidentified": {
            "description": ""
          },
          "properties": [],
          "identifier": "ink-pen"
        },
        "img": "icons/tools/scribal/ink-quill-red.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "ink%20pen_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "HypkTrGygaY7FKW7",
      "doc": {
        "name": "Parchment (one sheet)",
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
            "value": 0,
            "units": "lb"
          },
          "price": {
            "value": 1,
            "denomination": "sp"
          },
          "rarity": "",
          "identified": true,
          "container": "NqTf1KteFCEpSTtS",
          "type": {
            "value": "",
            "subtype": ""
          },
          "unidentified": {
            "description": ""
          },
          "properties": [],
          "identifier": "parchment-one-sheet"
        },
        "img": "icons/sundries/documents/document-symbol-circle-gold-red.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "parchment%20(one%20sheet)_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "neqxcHfV5QeyaRsb",
      "doc": {
        "name": "Little Bag of Sand",
        "type": "loot",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "151",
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
            "value": "gear",
            "subtype": ""
          },
          "properties": [],
          "container": "NqTf1KteFCEpSTtS",
          "unidentified": {
            "description": ""
          },
          "identifier": "little-bag-of-sand"
        },
        "img": "systems/dnd5e/icons/svg/items/loot.svg",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "little%20bag%20of%20sand_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "oO7IuNpOtbozgIdO",
      "doc": {
        "name": "Small Knife",
        "type": "loot",
        "system": {
          "description": {
            "value": "",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "151",
            "license": "",
            "revision": 1,
            "rules": "2014"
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
          "rarity": "",
          "identified": true,
          "type": {
            "value": "",
            "subtype": ""
          },
          "unidentified": {
            "description": ""
          },
          "container": "NqTf1KteFCEpSTtS",
          "properties": [],
          "identifier": "small-knife"
        },
        "img": "icons/weapons/daggers/knife-green.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "small%20knife_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "UgfyTNSfIPe6dsT0",
      "doc": {
        "name": "Spellbook",
        "type": "loot",
        "system": {
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"><p>Essential for wizards, a spellbook is a leather-bound tome with 100 blank vellum pages suitable for recording spells.</p></div>",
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
            "value": 3,
            "units": "lb"
          },
          "price": {
            "value": 50,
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
          "identifier": "spellbook"
        },
        "img": "icons/sundries/books/book-embossed-jewel-gold-purple.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "spellbook_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "v8zcNnToSLg8mM1c",
      "doc": {
        "name": "Sending Stones",
        "type": "equipment",
        "system": {
          "source": {
            "custom": "",
            "book": "DMG",
            "page": "199",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"><p><i>Sending stones</i> come in pairs, with each smooth stone carved to match the other so the pairing is easily recognized. While you touch one stone, you can use an action to cast the @spell[sending] spell from it. The target is the bearer of the other stone. If no creature bears the other stone, you know that fact as soon as you use the stone and don't cast the spell.</p><p>Once @spell[sending] is cast through the stones, they can't be used again until the next dawn. If one of the stones in a pair is destroyed, the other one becomes nonmagical.</p></div>",
            "chat": ""
          },
          "proficient": null,
          "quantity": 1,
          "weight": {
            "value": 0,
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
            "value": "trinket",
            "baseItem": ""
          },
          "properties": [
            "mgc"
          ],
          "attunement": "",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "armor": {
            "value": null,
            "dex": null
          },
          "strength": null,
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
          "unidentified": {
            "description": ""
          },
          "container": null,
          "cover": null,
          "activities": {},
          "identifier": "sending-stones",
          "crew": {
            "value": []
          }
        },
        "img": "icons/commodities/gems/gem-faceted-oval-blue.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "DMG",
            "hash": "sending%20stones_dmg"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "t7lHG0NOqjPhOLtc",
      "doc": {
        "name": "Card of the Resonant Arcana (The Fool)",
        "type": "equipment",
        "img": "icons/sundries/gaming/rune-card.webp",
        "system": {
          "description": {
            "value": "<p>This rectangular slab of polished black quartz appears to hold a fragment of the night sky within it. While you are attuned to the card, stardust drifts inside the stone to form the illustration of a Major Arcana that resonates with your soul.</p><p data-path-to-node=\"4\">The card has 1 charge. You can expend this charge to use the property of the arcana engraved upon it. The card regains its expended charge daily at dawn.</p><p></p><p><strong>The Fool.</strong> As a reaction when you take damage from an attack or spell, you can expend the card's charge to warp the probability around you. Roll 1d4:</p><ul data-path-to-node=\"12\"><li><p data-path-to-node=\"12,0,0\"><strong data-path-to-node=\"12,0,0\" data-index-in-node=\"0\">1–2:</strong> The damage from that attack is halved, and you teleport up to 10 feet to an unoccupied space you can see.</p></li><li><p data-path-to-node=\"12,1,0\"><strong data-path-to-node=\"12,1,0\" data-index-in-node=\"0\">3–4:</strong> You take no damage from the attack. Additionally, the attacker takes force damage equal to the damage you would have taken (up to a maximum of 15 force damage).</p></li></ul>",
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
            "resArcTheFool001": {
              "_id": "resArcTheFool001",
              "type": "utility",
              "name": "Use The Fool (Reaction — Warp Probability 1d4)",
              "activation": {
                "type": "reaction",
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
                "chatFlavor": "As a reaction when you take damage, roll 1d4: on 1–2 halve the damage and teleport up to 10 ft; on 3–4 take 0 damage and reflect up to 15 Force damage to the attacker."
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
            "resonantArcanaKey": "fool"
          }
        }
      }
    },
    {
      "origId": "nPjIGu0f2Kw53H0q",
      "doc": {
        "name": "Potter's Tools",
        "type": "tool",
        "system": {
          "description": {
            "value": "<div class=\"ve-rd__b  ve-rd__b--2\"></div><div class=\"ve-rd__b  ve-rd__b--2\"><p>Potter's tools are used to create a variety of ceramic objects, most typically pots and similar vessels.</p><div data-roll-name-ancestor=\"Components\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner \">Components.</span></span> Potter's tools include potter's needles, ribs, scrapers, a knife, and calipers.</p></div><div data-roll-name-ancestor=\"History\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"2\"> <span class=\"entry-title-inner \">History.</span></span> Your expertise aids you in identifying ceramic objects, including when they were created and their likely place or culture of origin.</p></div><div data-roll-name-ancestor=\"Investigation, Perception\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"3\"> <span class=\"entry-title-inner \">Investigation, Perception.</span></span> You gain additional insight when inspecting ceramics, uncovering clues others would overlook by spotting minor irregularities.</p></div><div data-roll-name-ancestor=\"Reconstruction\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"4\"> <span class=\"entry-title-inner \">Reconstruction.</span></span> By examining pottery shards, you can determine an object's original, intact form and its likely purpose.</p></div><table class=\"ve-w-100 ve-rd__table  stripe-odd-table\" data-roll-name-ancestor=\"Potter's Tools\"><caption>Potter's Tools</caption><thead><tr><th class=\"ve-rd__th ve-col-10 \" data-rd-isroller=\"false\">Activity</th><th class=\"ve-rd__th ve-col-2 ve-text-center \" data-rd-isroller=\"false\">DC</th></tr></thead><tbody><tr><td class=\"ve-rd__th ve-col-10 \">Determine what a vessel once held</td><td class=\"ve-rd__th ve-col-2 ve-text-center \">10</td></tr><tr><td class=\"ve-rd__th ve-col-10 \">Create a serviceable pot</td><td class=\"ve-rd__th ve-col-2 ve-text-center \">15</td></tr><tr><td class=\"ve-rd__th ve-col-10 \">Find a weak point in a ceramic object</td><td class=\"ve-rd__th ve-col-2 ve-text-center \">20</td></tr></tbody></table></div>",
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
            "value": 3,
            "units": "lb"
          },
          "price": {
            "value": 10,
            "denomination": "gp"
          },
          "attunement": "",
          "equipped": false,
          "rarity": "",
          "identified": true,
          "ability": "int",
          "chatFlavor": "",
          "proficient": null,
          "bonus": "",
          "type": {
            "value": "art",
            "baseItem": "potter"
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
                "ability": "int",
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
          "identifier": "potters-tools"
        },
        "img": "icons/commodities/materials/pottery-jug.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "potter's%20tools_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "BdRmUWrCAuLazlXx",
      "doc": {
        "name": "+1 Amulet of the Devout",
        "type": "equipment",
        "system": {
          "source": {
            "custom": "",
            "book": "TCoE",
            "page": "119",
            "license": "",
            "rules": "2014",
            "revision": 1
          },
          "description": {
            "value": "<div><i>(requires attunement by a cleric or paladin)</i></div>\n\t\t<div class=\"ve-rd__b  ve-rd__b--2\"><p>This amulet bears the symbol of a deity inlaid with precious stones or metals. While you wear the holy symbol, you gain a +1 bonus to spell attack rolls and the saving throw DCs of your spells.</p><p>While you wear this amulet, you can use your Channel Divinity feature without expending one of the feature's uses. Once this property is used, it can't be used again until the next dawn.</p></div>",
            "chat": ""
          },
          "proficient": null,
          "quantity": 1,
          "weight": {
            "value": 1,
            "units": "lb"
          },
          "price": {
            "value": 0,
            "denomination": "gp"
          },
          "attuned": true,
          "identified": true,
          "equipped": true,
          "rarity": "uncommon",
          "type": {
            "value": "wondrous",
            "baseItem": ""
          },
          "properties": [
            "mgc"
          ],
          "attunement": "required",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "armor": {
            "value": null,
            "dex": null,
            "magicalBonus": ""
          },
          "strength": null,
          "activities": {},
          "identifier": "1-amulet-of-the-devout",
          "unidentified": {
            "description": ""
          },
          "container": null,
          "crew": {
            "value": []
          }
        },
        "img": "icons/equipment/neck/amulet-carved-stone-cross.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "TCE",
            "hash": "%2b1%20amulet%20of%20the%20devout_tce"
          }
        },
        "effects": [
          {
            "name": "Spell Attack Bonus (Melee)",
            "img": "icons/equipment/neck/amulet-carved-stone-cross.webp",
            "description": "",
            "changes": [
              {
                "key": "system.bonuses.msak.attack",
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
                "dedupeId": "spell-attack-bonus-melee"
              }
            },
            "type": "base",
            "system": {},
            "tint": "#ffffff",
            "sort": 0
          },
          {
            "name": "Spell Attack Bonus (Ranged)",
            "img": "icons/equipment/neck/amulet-carved-stone-cross.webp",
            "description": "",
            "changes": [
              {
                "key": "system.bonuses.rsak.attack",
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
                "dedupeId": "spell-attack-bonus-ranged"
              }
            },
            "type": "base",
            "system": {},
            "tint": "#ffffff",
            "sort": 0
          },
          {
            "name": "Spell Save DC Bonus",
            "img": "icons/equipment/neck/amulet-carved-stone-cross.webp",
            "description": "",
            "changes": [
              {
                "key": "system.bonuses.spell.dc",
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
                "dedupeId": "spell-save-dc-bonus"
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
      "origId": "aJ9o76X2NZu0Yr1q",
      "doc": {
        "name": "+1 Arcane Grimoire",
        "type": "equipment",
        "system": {
          "source": {
            "custom": "",
            "book": "TCoE",
            "page": "120",
            "license": "",
            "rules": "2014",
            "revision": 1
          },
          "description": {
            "value": "<div><i>(requires attunement by a wizard)</i></div>\n\t\t<div class=\"ve-rd__b  ve-rd__b--2\"><p>While you are holding this leather-bound book, you can use it as a spellcasting focus for your wizard spells, and you gain a +1 bonus to spell attack rolls and to the saving throw DCs of your wizard spells.</p><p>You can use this book as a spellbook. In addition, when you use your Arcane Recovery feature, you can increase the number of spell slot levels you regain by 1.</p></div>",
            "chat": ""
          },
          "proficient": null,
          "quantity": 1,
          "weight": {
            "value": 3,
            "units": "lb"
          },
          "price": {
            "value": 0,
            "denomination": "gp"
          },
          "attuned": true,
          "identified": true,
          "equipped": true,
          "rarity": "uncommon",
          "type": {
            "value": "wondrous",
            "baseItem": ""
          },
          "properties": [
            "foc",
            "mgc"
          ],
          "attunement": "required",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "armor": {
            "value": null,
            "dex": null,
            "magicalBonus": ""
          },
          "strength": null,
          "activities": {},
          "identifier": "1-arcane-grimoire",
          "unidentified": {
            "description": ""
          },
          "container": null,
          "crew": {
            "value": []
          }
        },
        "img": "modules/altarion-aitusa/flinn_icons/arcane-grimoire-tophat.jpg",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "TCE",
            "hash": "%2b1%20arcane%20grimoire_tce"
          }
        },
        "effects": [
          {
            "name": "Spell Attack Bonus (Melee)",
            "img": "modules/altarion-aitusa/flinn_icons/arcane-grimoire-tophat.jpg",
            "description": "",
            "changes": [
              {
                "key": "system.bonuses.msak.attack",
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
                "dedupeId": "spell-attack-bonus-melee"
              }
            },
            "type": "base",
            "system": {},
            "tint": "#ffffff",
            "sort": 0
          },
          {
            "name": "Spell Attack Bonus (Ranged)",
            "img": "modules/altarion-aitusa/flinn_icons/arcane-grimoire-tophat.jpg",
            "description": "",
            "changes": [
              {
                "key": "system.bonuses.rsak.attack",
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
                "dedupeId": "spell-attack-bonus-ranged"
              }
            },
            "type": "base",
            "system": {},
            "tint": "#ffffff",
            "sort": 0
          },
          {
            "name": "Spell Save DC Bonus",
            "img": "modules/altarion-aitusa/flinn_icons/arcane-grimoire-tophat.jpg",
            "description": "",
            "changes": [
              {
                "key": "system.bonuses.spell.dc",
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
                "dedupeId": "spell-save-dc-bonus"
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
      "origId": "6ZQ2UcAKsdn4KYlF",
      "doc": {
        "name": "Potion of Comprehension",
        "type": "consumable",
        "system": {
          "source": {
            "custom": "",
            "book": "WDMM",
            "page": "62",
            "license": "",
            "rules": "2014",
            "revision": 1
          },
          "description": {
            "value": "<div class=\"ve-rd__b  ve-rd__b--2\"><p>When you drink this potion, you gain the effect of a @spell[comprehend languages] spell for 1 hour. This liquid is a clear concoction with bits of salt and soot swirling in it.</p></div>",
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
          "attuned": false,
          "equipped": false,
          "identified": true,
          "rarity": "common",
          "type": {
            "value": "potion",
            "subtype": ""
          },
          "properties": [
            "mgc"
          ],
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
          "identifier": "potion-of-comprehension",
          "unidentified": {
            "description": ""
          },
          "container": null
        },
        "img": "icons/consumables/potions/potion-tube-corked-glowing-red.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "WDMM",
            "hash": "potion%20of%20comprehension_wdmm"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "LfLB2bwTuJkHliHj",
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
          "quantity": 4,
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
      "origId": "t1OXtFaK1co5on9h",
      "doc": {
        "name": "Bag of Holding",
        "type": "container",
        "system": {
          "description": {
            "value": "<div class=\"ve-rd__b  ve-rd__b--2\"><p>This bag has an interior space considerably larger than its outside dimensions, roughly 2 feet in diameter at the mouth and 4 feet deep. The bag can hold up to 500 pounds, not exceeding a volume of 64 cubic feet. The bag weighs 15 pounds, regardless of its contents. Retrieving an item from the bag requires an action.</p><p>If the bag is overloaded, pierced, or torn, it ruptures and is destroyed, and its contents are scattered in the Astral Plane. If the bag is turned inside out, its contents spill forth, unharmed, but the bag must be put right before it can be used again. Breathing creatures inside the bag can survive up to a number of minutes equal to 10 divided by the number of creatures (minimum 1 minute), after which time they begin to suffocate.</p><p>Placing a <i>bag of holding</i> inside an extradimensional space created by a @item[Heward's handy haversack], @item[portable hole], or similar item instantly destroys both items and opens a gate to the Astral Plane. The gate originates where the one item was placed inside the other. Any creature within 10 feet of the gate is sucked through it to a random location on the Astral Plane. The gate then closes. The gate is one-way only and can't be reopened.</p></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "DMG'14",
            "page": "153",
            "license": "",
            "rules": "2014",
            "revision": 1
          },
          "quantity": 1,
          "weight": {
            "value": 15,
            "units": "lb"
          },
          "price": {
            "value": 0,
            "denomination": "gp"
          },
          "attunement": "",
          "equipped": true,
          "rarity": "uncommon",
          "identified": true,
          "capacity": {
            "weight": {
              "value": 500,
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
          "properties": [
            "mgc",
            "weightlessContents"
          ],
          "attuned": false,
          "identifier": "bag-of-holding"
        },
        "img": "icons/containers/bags/coinpouch-cloth-purple.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "DMG",
            "hash": "bag%20of%20holding_dmg"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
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
      "proficient": 0
    },
    "con": {
      "value": 14,
      "proficient": 0
    },
    "int": {
      "value": 18,
      "proficient": 1
    },
    "wis": {
      "value": 12,
      "proficient": 1
    },
    "cha": {
      "value": 12,
      "proficient": 0
    }
  },
  "skills": {
    "arc": 2,
    "his": 2,
    "ins": 1,
    "inv": 1,
    "per": 1,
    "rel": 2
  },
  "spells": [
    {
      "origId": "bjkKslEISQLr5AXC",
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
              "units": "ft",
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
          "ability": "int",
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
                  "calculation": "int",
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
          "identifier": "light",
          "sourceItem": "class:cleric"
        },
        "img": "icons/magic/light/orb-lightbulb-gray.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "light_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {
            "sourceId": "Actor.k5Gvzp4DWvNsxcGk.Item.bjkKslEISQLr5AXC",
            "advancementOrigin": "l0uX6YelG7ID9lOp.LwCeGQ3AvWesoaNw"
          },
          "altarion-aitusa": {
            "flinnSpellOrigin": "cleric"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "Ml1ehrzFYZbGZN0l",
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
              "units": "ft",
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
          "ability": "int",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "innate",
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
                  "mode": "",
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
          "identifier": "cure-wounds",
          "sourceItem": "class:cleric"
        },
        "img": "icons/magic/life/cross-flared-green.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "cure%20wounds_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {
            "sourceId": "Actor.k5Gvzp4DWvNsxcGk.Item.Ml1ehrzFYZbGZN0l",
            "advancementOrigin": "5mNpQ5s4ml0sazwE.HWTMcarIQRg5dn2x"
          },
          "midiProperties": {
            "confirmTargets": "default",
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
          "altarion-aitusa": {
            "flinnSpellOrigin": "cleric"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "hWhQGRGhEDMoJOBx",
      "doc": {
        "name": "Lesser Restoration",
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
            "value": "<div class=\"rd__b  rd__b--3\"><p>You touch a creature and can end either one disease or one condition afflicting it. The condition can be &amp;Reference[condition=blinded], &amp;Reference[condition=deafened], &amp;Reference[condition=paralyzed], or &amp;Reference[condition=poisoned].</p></div>",
            "chat": ""
          },
          "level": 2,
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
              "type": "creature",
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
          "ability": "wis",
          "uses": {
            "max": "1",
            "recovery": [
              {
                "period": "lr",
                "type": "recoverAll"
              }
            ],
            "spent": 0
          },
          "method": "innate",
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
          "identifier": "lesser-restoration",
          "sourceItem": "class:cleric"
        },
        "img": "icons/magic/nature/leaf-oak-wreath-glow-green.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "lesser%20restoration_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {
            "sourceId": "Actor.k5Gvzp4DWvNsxcGk.Item.hWhQGRGhEDMoJOBx",
            "advancementOrigin": "5mNpQ5s4ml0sazwE.HWTMcarIQRg5dn2x"
          },
          "altarion-aitusa": {
            "flinnSpellOrigin": "cleric"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "UO5ZKHHeGYPaV9xU",
      "doc": {
        "name": "Fire Bolt",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "242",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You hurl a mote of fire at a creature or object within range. Make a ranged spell attack against the target. On a hit, the target takes [[/damage 1d10 type=fire]] damage. A flammable object hit by this spell ignites if it isn't being worn or carried.</p><p>This spell's damage increases by [[/r 1d10]] when you reach 5th level ([[/damage 2d10]]), 11th level ([[/damage 3d10]]), and 17th level ([[/damage 4d10]]).</p></div>",
            "chat": ""
          },
          "level": 0,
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
              "units": "ft",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "120",
            "units": "ft"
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
          "ability": "int",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 2,
          "sourceItem": "class:wizard",
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "attack",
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
              "attack": {
                "ability": "int",
                "bonus": "",
                "critical": {
                  "threshold": null
                },
                "flat": false,
                "type": {
                  "value": "ranged",
                  "classification": "spell"
                }
              },
              "damage": {
                "critical": {
                  "bonus": ""
                },
                "includeBase": true,
                "parts": [
                  {
                    "number": 1,
                    "denomination": 10,
                    "bonus": "",
                    "types": [
                      "fire"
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
          "identifier": "fire-bolt"
        },
        "img": "icons/magic/fire/projectile-bolt-zigzag-orange.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "fire%20bolt_phb",
            "propDroppable": "spell",
            "parentClassName": "Wizard",
            "parentClassSource": "PHB",
            "parentSubclassName": "School of Divination",
            "parentSubclassSource": "PHB"
          },
          "tidy5e-sheet": {
            "parentClass": "wizard"
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "wizard"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "9Gn1MqKiF6Aog7rI",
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
          "ability": "int",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 2,
          "sourceItem": "class:wizard",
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
            "propDroppable": "spell",
            "parentClassName": "Wizard",
            "parentClassSource": "PHB",
            "parentSubclassName": "School of Divination",
            "parentSubclassSource": "PHB"
          },
          "tidy5e-sheet": {
            "parentClass": "wizard"
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "wizard"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "7vbQJ0xzpVTqArGm",
      "doc": {
        "name": "Prestidigitation",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "267",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>This spell is a minor magical trick that novice spellcasters use for practice. You create one of the following magical effects within range:</p><ul class=\"rd__list\"><li class=\"rd__li \">You create an instantaneous, harmless sensory effect, such as a shower of sparks, a puff of wind, faint musical notes, or an odd odor.</li><li class=\"rd__li \">You instantaneously light or snuff out a candle, a torch, or a small campfire.</li><li class=\"rd__li \">You instantaneously clean or soil an object no larger than 1 cubic foot.</li><li class=\"rd__li \">You chill, warm, or flavor up to 1 cubic foot of nonliving material for 1 hour.</li><li class=\"rd__li \">You make a color, a small mark, or a symbol appear on an object or a surface for 1 hour.</li><li class=\"rd__li \">You create a nonmagical trinket or an illusory image that can fit in your hand and that lasts until the end of your next turn.</li></ul><p>If you cast this spell multiple times, you can have up to three of its non-instantaneous effects active at a time, and you can dismiss such an effect as an action.</p></div>",
            "chat": ""
          },
          "level": 0,
          "school": "trs",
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
              "choice": false
            },
            "template": {
              "units": "ft",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "10",
            "units": "ft"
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
          "ability": "int",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 2,
          "sourceItem": "class:wizard",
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
          "identifier": "prestidigitation"
        },
        "img": "icons/magic/light/hand-sparks-smoke-green.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "prestidigitation_phb",
            "propDroppable": "spell",
            "parentClassName": "Wizard",
            "parentClassSource": "PHB",
            "parentSubclassName": "School of Divination",
            "parentSubclassSource": "PHB"
          },
          "tidy5e-sheet": {
            "parentClass": "wizard"
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "wizard"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "ym2DQ2h02yQ9nGWE",
      "doc": {
        "name": "Guidance",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "248",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You touch one willing creature. Once before the spell ends, the target can roll a [[/r d4]] and add the number rolled to one ability check of its choice. It can roll the die before or after making the ability check. The spell then ends.</p></div>",
            "chat": ""
          },
          "level": 0,
          "school": "div",
          "properties": [
            "vocal",
            "somatic",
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
              "type": "creature",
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
            "units": "minute"
          },
          "ability": "wis",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 2,
          "sourceItem": "class:cleric",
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
          "identifier": "guidance"
        },
        "img": "icons/skills/ranged/arrow-flying-ornate-gold.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "guidance_phb",
            "propDroppable": "spell",
            "parentClassName": "Cleric",
            "parentClassSource": "PHB",
            "parentSubclassName": "Knowledge Domain",
            "parentSubclassSource": "PHB"
          },
          "tidy5e-sheet": {
            "parentClass": "cleric"
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "cleric"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "Bh1KNLG4rbACdnoL",
      "doc": {
        "name": "Sacred Flame",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "272",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>Flame-like radiance descends on a creature that you can see within range. The target must succeed on a Dexterity saving throw or take [[/damage 1d8 type=radiant]] damage. The target gains no benefit from cover for this saving throw.</p><p>The spell's damage increases by [[/r 1d8]] when you reach 5th level ([[/damage 2d8]]), 11th level ([[/damage 3d8]]), and 17th level ([[/damage 4d8]]).</p></div>",
            "chat": ""
          },
          "level": 0,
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
            "type": "action",
            "condition": "",
            "value": 1
          },
          "duration": {
            "value": "",
            "units": "inst"
          },
          "ability": "wis",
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
                "parts": [
                  {
                    "number": 1,
                    "denomination": 8,
                    "bonus": "",
                    "types": [
                      "radiant"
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
                  }
                ]
              },
              "save": {
                "ability": [
                  "dex"
                ],
                "dc": {
                  "calculation": "int",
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
          "identifier": "sacred-flame",
          "sourceItem": "class:cleric"
        },
        "img": "icons/magic/fire/projectile-fireball-orange-green.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "sacred%20flame_phb",
            "propDroppable": "spell",
            "parentClassName": "Cleric",
            "parentClassSource": "PHB",
            "parentSubclassName": "Knowledge Domain",
            "parentSubclassSource": "PHB"
          },
          "tidy5e-sheet": {
            "parentClass": "cleric"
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
          "altarion-aitusa": {
            "flinnSpellOrigin": "cleric"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "FOw4Rs007xiuJZTC",
      "doc": {
        "name": "Toll the Dead",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "XGE",
            "page": "169",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You point at one creature you can see within range, and the sound of a dolorous bell fills the air around it for a moment. The target must succeed on a Wisdom saving throw or take [[/damage 1d8 type=necrotic]] damage. If the target is missing any of its hit points, it instead takes [[/damage 1d12 type=necrotic]] damage.</p><p>The spell's damage increases by one die when you reach 5th level ([[/damage 2d8]] or [[/damage 2d12]]), 11th level ([[/damage 3d8]] or [[/damage 3d12]]), and 17th level ([[/damage 4d8]] or [[/damage 4d12]]).</p></div>",
            "chat": ""
          },
          "level": 0,
          "school": "nec",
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
            "type": "action",
            "condition": "",
            "value": 1
          },
          "duration": {
            "value": "",
            "units": "inst"
          },
          "ability": "wis",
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
                "parts": [
                  {
                    "number": null,
                    "denomination": null,
                    "bonus": "",
                    "types": [
                      "necrotic"
                    ],
                    "custom": {
                      "enabled": true,
                      "formula": "(floor(((@details.level + @details.spellLevel) + 1) / 6) + 1)d8[if uninjured]"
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
                  "calculation": "int",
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
            },
            "dnd5eactivity200": {
              "_id": "dnd5eactivity200",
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
                    "number": null,
                    "denomination": null,
                    "bonus": "",
                    "types": [],
                    "custom": {
                      "enabled": true,
                      "formula": "(floor(((@details.level + @details.spellLevel) + 1) / 6) + 1)d12[if injured]"
                    },
                    "scaling": {
                      "mode": "",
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
          "identifier": "toll-the-dead",
          "sourceItem": "class:cleric"
        },
        "img": "icons/magic/sonic/bell-alarm-red-purple.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "XGE",
            "hash": "toll%20the%20dead_xge",
            "propDroppable": "spell",
            "parentClassName": "Cleric",
            "parentClassSource": "PHB",
            "parentSubclassName": "Knowledge Domain",
            "parentSubclassSource": "PHB"
          },
          "tidy5e-sheet": {
            "parentClass": "cleric"
          },
          "midiProperties": {
            "confirmTargets": "default",
            "saveDamage": "default",
            "bonusSaveDamage": "default",
            "otherSaveDamage": "default",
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
            "otherCondition": "",
            "effectCondition": ""
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "cleric"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "b2Fjak9VbmExiirH",
      "doc": {
        "name": "Command",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "223",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You speak a one-word command to a creature you can see within range. The target must succeed on a Wisdom saving throw or follow the command on its next turn. The spell has no effect if the target is undead, if it doesn't understand your language, or if your command is directly harmful to it.</p><p>Some typical commands and their effects follow. You might issue a command other than one described here. If you do so, the DM determines how the target behaves. If the target can't follow your command, the spell ends.</p><div data-roll-name-ancestor=\"Approach\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">Approach.</span></span> <p>The target moves toward you by the shortest and most direct route, ending its turn if it moves within 5 feet of you.</p></div><div data-roll-name-ancestor=\"Drop\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"2\"> <span class=\"entry-title-inner\">Drop.</span></span> <p>The target drops whatever it is holding and then ends its turn.</p></div><div data-roll-name-ancestor=\"Flee\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"3\"> <span class=\"entry-title-inner\">Flee.</span></span> <p>The target spends its turn moving away from you by the fastest available means.</p></div><div data-roll-name-ancestor=\"Grovel\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"4\"> <span class=\"entry-title-inner\">Grovel.</span></span> <p>The target falls &amp;Reference[condition=prone] and then ends its turn.</p></div><div data-roll-name-ancestor=\"Halt\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"5\"> <span class=\"entry-title-inner\">Halt.</span></span> <p>The target doesn't move and takes no actions. A flying creature stays aloft, provided that it is able to do so. If it must move to stay aloft, it flies the minimum distance needed to remain in the air.</p></div></div><div class=\"rd__b  rd__b--3\"><div data-roll-name-ancestor=\"At Higher Levels\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">At Higher Levels.</span></span> <p>When you cast this spell using a spell slot of 2nd level or higher, you can affect one additional creature for each slot level above 1st. The creatures must be within 30 feet of each other when you target them.</p></div></div>",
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
              "type": "creature",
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
            "value": "60",
            "units": "ft"
          },
          "activation": {
            "type": "action",
            "condition": "",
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
                "onSave": "half",
                "parts": []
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
          "identifier": "command",
          "sourceItem": "class:cleric"
        },
        "img": "icons/magic/control/control-influence-puppet.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "command_phb",
            "propDroppable": "spell"
          },
          "midiProperties": {
            "confirmTargets": "default",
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
            "itemCondition": "",
            "effectCondition": ""
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "cleric"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "EZqDHnxi7WX6qoD5",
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
              "units": "ft",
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
          "identifier": "identify",
          "sourceItem": "class:cleric"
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
          "altarion-aitusa": {
            "flinnSpellOrigin": "cleric"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "CtmAuvuwmIbfaReG",
      "doc": {
        "name": "Augury",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "215",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>By casting gem-inlaid sticks, rolling dragon bones, laying out ornate cards, or employing some other divining tool, you receive an omen from an otherworldly entity about the results of a specific course of action that you plan to take within the next 30 minutes. The DM chooses from the following possible omens:</p><ul class=\"rd__list\"><li class=\"rd__li \">Weal, for good results</li><li class=\"rd__li \">Woe, for bad results</li><li class=\"rd__li \">Weal and woe, for both good and bad results</li><li class=\"rd__li \">Nothing, for results that aren't especially good or bad</li></ul><p>The spell doesn't take into account any possible circumstances that might change the outcome, such as the casting of additional spells or the loss or gain of a companion.</p><p>If you cast the spell two or more times before completing your next long rest, there is a cumulative [[/r 1d100]]{25 percent} chance for each casting after the first that you get a random reading. The DM makes this roll in secret.</p></div>",
            "chat": ""
          },
          "level": 2,
          "school": "div",
          "properties": [
            "vocal",
            "somatic",
            "material",
            "ritual"
          ],
          "materials": {
            "value": "specially marked sticks, bones, or similar tokens worth at least 25 gp",
            "consumed": false,
            "cost": 25,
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
          "identifier": "augury",
          "sourceItem": "class:cleric"
        },
        "img": "icons/magic/light/orb-hands-humanoid-yellow.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "augury_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "cleric"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "dKgV912o7Oq3KgWE",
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
          "prepared": 0,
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
          "identifier": "detect-magic",
          "sourceItem": "class:cleric"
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
          "altarion-aitusa": {
            "flinnSpellOrigin": "cleric"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "QJaTrX2kvWq43CDP",
      "doc": {
        "name": "Mage Armor",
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
            "value": "<div class=\"rd__b  rd__b--3\"><p>You touch a willing creature who isn't wearing armor, and a protective magical force surrounds it until the spell ends. The target's base AC becomes 13 + its Dexterity modifier. The spell ends if the target dons armor or if you dismiss the spell as an action.</p></div>",
            "chat": ""
          },
          "level": 1,
          "school": "abj",
          "properties": [
            "vocal",
            "somatic",
            "material"
          ],
          "materials": {
            "value": "a piece of cured leather",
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
              "units": "ft",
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
            "value": "8",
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
              "effects": [
                {
                  "_id": "cfwMU7LuOJ619Lny",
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
          "identifier": "mage-armor",
          "sourceItem": "class:wizard"
        },
        "img": "icons/equipment/chest/breastplate-helmet-metal.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "mage%20armor_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "wizard"
          }
        },
        "effects": [
          {
            "_id": "cfwMU7LuOJ619Lny",
            "changes": [
              {
                "key": "system.attributes.ac.calc",
                "mode": 5,
                "value": "mage",
                "priority": null
              }
            ],
            "disabled": false,
            "duration": {
              "startTime": null,
              "seconds": 28800,
              "combat": null,
              "rounds": null,
              "turns": null,
              "startRound": null,
              "startTurn": null
            },
            "origin": "Compendium.dnd5e.spells.CKZTpZlxj7hjjo2H",
            "transfer": false,
            "flags": {
              "plutonium": {
                "dedupeId": "mage-armor"
              }
            },
            "tint": "#ffffff",
            "name": "Mage Armor",
            "description": "<p>The target's base AC becomes 13 + its Dexterity modifier.</p>",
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
            "img": "icons/equipment/chest/breastplate-helmet-metal.webp",
            "type": "base",
            "system": {},
            "sort": 0
          }
        ]
      }
    },
    {
      "origId": "JG8N8Nfm0muWdowZ",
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
          "identifier": "shield",
          "sourceItem": "class:wizard"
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
          "altarion-aitusa": {
            "flinnSpellOrigin": "wizard"
          }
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
      "origId": "iKWkO5C1xBPzcuOd",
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
          "identifier": "silvery-barbs",
          "sourceItem": "class:wizard"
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
          "altarion-aitusa": {
            "flinnSpellOrigin": "wizard"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "ES8XCDFukV7jRxTx",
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
            "condition": "which you take when you take acid, cold, fire, lightning, or thunder damage",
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
          "identifier": "absorb-elements",
          "sourceItem": "class:wizard"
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
          "altarion-aitusa": {
            "flinnSpellOrigin": "wizard"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "dbasWTvjkDJaNBR2",
      "doc": {
        "name": "Mind Spike",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "XGE",
            "page": "162",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You reach into the mind of one creature you can see within range. The target must make a Wisdom saving throw, taking [[/damage 3d8 type=psychic]] damage on a failed save, or half as much damage on a successful one. On a failed save, you also always know the target's location until the spell ends, but only while the two of you are on the same plane of existence. While you have this knowledge, the target can't become hidden from you, and if it's &amp;Reference[condition=invisible], it gains no benefit from that condition against you.</p></div><div class=\"rd__b  rd__b--3\"><div data-roll-name-ancestor=\"At Higher Levels\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">At Higher Levels.</span></span> <p>When you cast this spell using a spell slot of 3rd level or higher, the damage increases by [[/damage 1d8]] for each slot level above 2nd.</p></div></div>",
            "chat": ""
          },
          "level": 2,
          "school": "div",
          "properties": [
            "somatic",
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
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "60",
            "units": "ft"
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
                    "number": 3,
                    "denomination": 8,
                    "bonus": "",
                    "types": [
                      "psychic"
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
          "identifier": "mind-spike",
          "sourceItem": "class:wizard"
        },
        "img": "icons/magic/light/explosion-impact-purple.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "XGE",
            "hash": "mind%20spike_xge",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "wizard"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "n1TjxHWUbwFcLHAt",
      "doc": {
        "name": "Bless",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "219",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You bless up to three creatures of your choice within range. Whenever a target makes an attack roll or a saving throw before the spell ends, the target can roll a [[/r d4]] and add the number rolled to the attack roll or saving throw.</p></div><div class=\"rd__b  rd__b--3\"><div data-roll-name-ancestor=\"At Higher Levels\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">At Higher Levels.</span></span> <p>When you cast this spell using a spell slot of 2nd level or higher, you can target one additional creature for each slot level above 1st.</p></div></div>",
            "chat": ""
          },
          "level": 1,
          "school": "enc",
          "properties": [
            "vocal",
            "somatic",
            "material",
            "concentration"
          ],
          "materials": {
            "value": "a sprinkling of holy water",
            "consumed": false,
            "cost": 0,
            "supply": 0
          },
          "target": {
            "affects": {
              "type": "creature",
              "count": "3",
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
                  "_id": "8rP3gwmXVTgZqYZE",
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
          "identifier": "bless",
          "sourceItem": "class:cleric"
        },
        "img": "icons/magic/life/heart-hand-gold-green.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "bless_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "cleric"
          }
        },
        "effects": [
          {
            "_id": "8rP3gwmXVTgZqYZE",
            "flags": {
              "plutonium": {
                "dedupeId": "bless"
              }
            },
            "changes": [
              {
                "key": "system.bonuses.abilities.save",
                "mode": 2,
                "value": "1d4",
                "priority": null
              },
              {
                "key": "system.bonuses.mwak.attack",
                "mode": 2,
                "value": "1d4",
                "priority": null
              },
              {
                "key": "system.bonuses.msak.attack",
                "mode": 2,
                "value": "1d4",
                "priority": null
              },
              {
                "key": "system.bonuses.rsak.attack",
                "mode": 2,
                "value": "1d4",
                "priority": null
              },
              {
                "key": "system.bonuses.rwak.attack",
                "mode": 2,
                "value": "1d4",
                "priority": null
              }
            ],
            "disabled": false,
            "duration": {
              "startTime": null,
              "seconds": 60,
              "rounds": 10,
              "combat": null,
              "turns": null,
              "startRound": null,
              "startTurn": null
            },
            "origin": "Item.kZZAZ6kp9YzgPQEe",
            "tint": "#ffffff",
            "transfer": false,
            "name": "Bless",
            "description": "",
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
            "img": "icons/magic/life/heart-hand-gold-green.webp",
            "type": "base",
            "system": {},
            "sort": 0
          }
        ]
      }
    },
    {
      "origId": "QYnru6FUiABV8IDG",
      "doc": {
        "name": "Sanctuary",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "272",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You ward a creature within range against attack. Until the spell ends, any creature who targets the warded creature with an attack or a harmful spell must first make a Wisdom saving throw. On a failed save, the creature must choose a new target or lose the attack or spell. This spell doesn't protect the warded creature from area effects, such as the explosion of a @spell[fireball].</p><p>If the warded creature makes an attack, casts a spell that affects an enemy, or deals damage to another creature, this spell ends.</p></div>",
            "chat": ""
          },
          "level": 1,
          "school": "abj",
          "properties": [
            "vocal",
            "somatic",
            "material"
          ],
          "materials": {
            "value": "a small silver mirror",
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
            "type": "bonus",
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
                "parts": []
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
          "identifier": "sanctuary",
          "sourceItem": "class:cleric"
        },
        "img": "icons/magic/holy/barrier-shield-winged-blue.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "sanctuary_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "cleric"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "qpbNNdHIzaMghmfp",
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
          "prepared": 0,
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
          "identifier": "comprehend-languages",
          "sourceItem": "class:wizard"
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
          "altarion-aitusa": {
            "flinnSpellOrigin": "wizard"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "1yqvcYETguV8sxLf",
      "doc": {
        "name": "Feather Fall",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "239",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>Choose up to five falling creatures within range. A falling creature's rate of descent slows to 60 feet per round until the spell ends. If the creature lands before the spell ends, it takes no falling damage and can land on its feet, and the spell ends for that creature.</p></div>",
            "chat": ""
          },
          "level": 1,
          "school": "trs",
          "properties": [
            "vocal",
            "material"
          ],
          "materials": {
            "value": "a small feather or a piece of down",
            "consumed": false,
            "cost": 0,
            "supply": 0
          },
          "target": {
            "affects": {
              "type": "creature",
              "count": "5",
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
            "condition": "which you take when you or a creature within 60 feet of you falls",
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
          "prepared": 0,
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
          "identifier": "feather-fall",
          "sourceItem": "class:wizard"
        },
        "img": "icons/commodities/materials/feather-white-glowing-fire.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "feather%20fall_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "wizard"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "KlZLUDhy8Y5XVOM7",
      "doc": {
        "name": "Sleep",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "276",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>This spell sends creatures into a magical slumber. Roll [[/r 5d8]]; the total is how many hit points of creatures this spell can affect. Creatures within 20 feet of a point you choose within range are affected in ascending order of their current hit points (ignoring &amp;Reference[condition=unconscious] creatures).</p><p>Starting with the creature that has the lowest current hit points, each creature affected by this spell falls &amp;Reference[condition=unconscious] until the spell ends, the sleeper takes damage, or someone uses an action to shake or slap the sleeper awake. Subtract each creature's hit points from the total before moving on to the creature with the next lowest hit points. A creature's hit points must be equal to or less than the remaining total for that creature to be affected.</p><p>Undead and creatures immune to being &amp;Reference[condition=charmed] aren't affected by this spell.</p></div><div class=\"rd__b  rd__b--3\"><div data-roll-name-ancestor=\"At Higher Levels\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">At Higher Levels.</span></span> <p>When you cast this spell using a spell slot of 2nd level or higher, roll an additional [[/r 2d8]] for each slot level above 1st.</p></div></div>",
            "chat": ""
          },
          "level": 1,
          "school": "enc",
          "properties": [
            "vocal",
            "somatic",
            "material"
          ],
          "materials": {
            "value": "a pinch of fine sand, rose petals, or a cricket",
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
              "type": "sphere",
              "size": "20",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "90",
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
              "effects": [
                {
                  "_id": "MowBnXpRu2aG48i9",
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
              "damage": {
                "critical": {
                  "allow": false,
                  "bonus": ""
                },
                "parts": [
                  {
                    "number": 5,
                    "denomination": 8,
                    "bonus": "",
                    "types": [],
                    "custom": {
                      "enabled": false,
                      "formula": ""
                    },
                    "scaling": {
                      "mode": "whole",
                      "number": 2,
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
          "identifier": "sleep",
          "sourceItem": "class:wizard"
        },
        "img": "icons/magic/control/sleep-bubble-purple.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "sleep_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "wizard"
          }
        },
        "effects": [
          {
            "name": "Sleep",
            "origin": "Compendium.dnd5e.spells.Item.KhwiSi9fwVfUPtku",
            "duration": {
              "startTime": null,
              "seconds": 60,
              "combat": null,
              "rounds": null,
              "turns": null,
              "startRound": null,
              "startTurn": null
            },
            "disabled": false,
            "_id": "MowBnXpRu2aG48i9",
            "changes": [],
            "description": "<p>The creature affected by this spell falls Unconscious until the spell ends, the sleeper takes damage, or someone uses an action to shake or slap the sleeper awake.</p>",
            "transfer": false,
            "statuses": [
              "unconscious",
              "incapacitated"
            ],
            "flags": {
              "plutonium": {
                "dedupeId": "sleep"
              }
            },
            "tint": "#ffffff",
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
            "img": "icons/magic/control/sleep-bubble-purple.webp",
            "type": "base",
            "system": {},
            "sort": 0
          }
        ]
      }
    },
    {
      "origId": "KHmuy54aysjTyv4w",
      "doc": {
        "name": "Chill Touch",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "221",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You create a ghostly, skeletal hand in the space of a creature within range. Make a ranged spell attack against the creature to assail it with the chill of the grave. On a hit, the target takes [[/damage 1d8 type=necrotic]] damage, and it can't regain hit points until the start of your next turn. Until then, the hand clings to the target.</p><p>If you hit an undead target, it also has disadvantage on attack rolls against you until the end of your next turn.</p><p>This spell's damage increases by [[/r 1d8]] when you reach 5th level ([[/damage 2d8]]), 11th level ([[/damage 3d8]]), and 17th level ([[/damage 4d8]]).</p></div>",
            "chat": ""
          },
          "level": 0,
          "school": "nec",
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
              "units": "ft",
              "contiguous": false,
              "stationary": false
            }
          },
          "range": {
            "value": "120",
            "units": "ft"
          },
          "activation": {
            "type": "action",
            "condition": "",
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
          "prepared": 2,
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "attack",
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
              "attack": {
                "ability": "",
                "bonus": "",
                "critical": {
                  "threshold": null
                },
                "flat": false,
                "type": {
                  "value": "ranged",
                  "classification": "spell"
                }
              },
              "damage": {
                "critical": {
                  "bonus": ""
                },
                "includeBase": true,
                "parts": [
                  {
                    "number": 1,
                    "denomination": 8,
                    "bonus": "",
                    "types": [
                      "necrotic"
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
          "identifier": "chill-touch",
          "sourceItem": "class:wizard"
        },
        "img": "icons/magic/lightning/claws-unarmed-strike-teal.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "chill%20touch_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "wizard"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "5hyJeuvrNxqzsNhC",
      "doc": {
        "name": "Misty Step",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "260",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>Briefly surrounded by silvery mist, you teleport up to 30 feet to an unoccupied space that you can see.</p></div>",
            "chat": ""
          },
          "level": 2,
          "school": "con",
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
              "type": "space",
              "count": "30",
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
            "value": "",
            "units": "inst"
          },
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 0,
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
          "identifier": "misty-step",
          "sourceItem": "class:wizard"
        },
        "img": "icons/magic/water/projectile-ice-impact-stone.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "misty%20step_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "wizard"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "h7RQWTcFgtEKRdmV",
      "doc": {
        "name": "See Invisibility",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "274",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>For the duration, you see &amp;Reference[condition=invisible] creatures and objects as if they were visible, and you can see into the Ethereal Plane. Ethereal creatures and objects appear ghostly and translucent.</p></div>",
            "chat": ""
          },
          "level": 2,
          "school": "div",
          "properties": [
            "vocal",
            "somatic",
            "material"
          ],
          "materials": {
            "value": "a pinch of talc and a small sprinkling of powdered silver",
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
          "identifier": "see-invisibility",
          "sourceItem": "class:wizard"
        },
        "img": "icons/magic/control/silhouette-aura-energy.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "see%20invisibility_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {
            "flinnSpellOrigin": "wizard"
          }
        },
        "effects": []
      }
    },
    {
      "origId": "tzhs0TixmylJIiDa",
      "doc": {
        "name": "Guiding Bolt",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB'14",
            "page": "248",
            "license": "",
            "rules": "2014",
            "revision": 1
          },
          "description": {
            "value": "<div class=\"ve-rd__b  ve-rd__b--3\"><p>A flash of light streaks toward a creature of your choice within range. Make a ranged spell attack against the target. On a hit, the target takes [[/damage 4d6 type=radiant]] damage, and the next attack roll made against this target before the end of your next turn has advantage, thanks to the mystical dim light glittering on the target until then.</p></div><div class=\"ve-rd__b  ve-rd__b--3\"><p></p><div data-roll-name-ancestor=\"At Higher Levels\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner \">At Higher Levels.</span></span> When you cast this spell using a spell slot of 2nd level or higher, the damage increases by [[/damage 1d6]] for each slot level above 1st.</p></div></div>",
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
            "template": {
              "contiguous": false,
              "type": "",
              "units": "ft",
              "stationary": false
            },
            "affects": {
              "count": "1",
              "type": "creature",
              "choice": false,
              "special": ""
            }
          },
          "range": {
            "value": "120",
            "units": "ft",
            "special": ""
          },
          "activation": {
            "type": "action",
            "value": 1,
            "condition": ""
          },
          "duration": {
            "value": "1",
            "units": "round"
          },
          "uses": {
            "max": "",
            "recovery": [],
            "spent": 0
          },
          "method": "spell",
          "prepared": 1,
          "sourceItem": "class:cleric",
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "attack",
              "activation": {
                "type": "action",
                "value": null,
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
                  "_id": "hf1g2XNPqQFMw35j",
                  "level": {}
                }
              ],
              "range": {
                "override": false,
                "units": "self"
              },
              "target": {
                "prompt": true,
                "template": {
                  "contiguous": false,
                  "units": "ft",
                  "stationary": false
                },
                "affects": {
                  "choice": false
                },
                "override": false
              },
              "attack": {
                "ability": "",
                "bonus": "",
                "critical": {
                  "threshold": null
                },
                "flat": false,
                "type": {
                  "value": "ranged",
                  "classification": ""
                }
              },
              "damage": {
                "critical": {
                  "bonus": ""
                },
                "includeBase": true,
                "parts": [
                  {
                    "number": 4,
                    "denomination": 6,
                    "bonus": "",
                    "types": [
                      "radiant"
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
                  }
                ]
              },
              "uses": {
                "spent": 0,
                "recovery": [],
                "max": ""
              },
              "sort": 0,
              "name": "Cast",
              "img": "",
              "visibility": {
                "level": {
                  "min": null,
                  "max": null
                },
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false
              },
              "flags": {}
            }
          },
          "identifier": "guiding-bolt",
          "ability": ""
        },
        "img": "icons/magic/fire/projectile-fireball-purple.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "guiding%20bolt_phb",
            "propDroppable": "spell",
            "spellClassNames": [
              "Cleric"
            ]
          },
          "altarion-aitusa": {
            "flinnSpellOrigin": "cleric"
          }
        },
        "effects": [
          {
            "name": "Guiding Bolt",
            "img": "icons/magic/fire/projectile-fireball-purple.webp",
            "origin": "Compendium.dnd5e.spells.Item.7buEm5KhI5lP8m1z",
            "transfer": false,
            "_id": "hf1g2XNPqQFMw35j",
            "type": "base",
            "system": {},
            "changes": [],
            "disabled": false,
            "duration": {
              "startTime": null,
              "combat": null,
              "seconds": 6,
              "rounds": null,
              "turns": null,
              "startRound": null,
              "startTurn": null
            },
            "description": "<p>The next attack roll made against you before the end of the caster's next turn has advantage thanks to the mystical dim light glittering on you.</p>",
            "tint": "#ffffff",
            "statuses": [],
            "sort": 0,
            "flags": {
              "dnd5e": {
                "riders": {
                  "statuses": []
                }
              },
              "plutonium": {
                "dedupeId": "guiding-bolt"
              }
            },
            "_stats": {
              "compendiumSource": null,
              "duplicateSource": null,
              "exportSource": null,
              "coreVersion": "13.351",
              "systemId": "dnd5e",
              "systemVersion": "5.3.2",
              "lastModifiedBy": null
            }
          }
        ]
      }
    }
  ]
};
