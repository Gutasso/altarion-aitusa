/**
 * Curated Character JSON Snapshot Shard: altarion
 * Extracted cleanly from scripts/party-json-data.js for low-token agent editing.
 */

export const PARTY_DATA_ALTARION = {
  "sourceName": "Altarion Talendris",
  "currency": {
    "pp": 0,
    "gp": 0,
    "ep": 0,
    "sp": 2,
    "cp": 0
  },
  "tools": {
    "calligrapher": {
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
    "cartographer": {
      "value": 0,
      "ability": "wis",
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
      "celestial",
      "common",
      "draconic",
      "dwarvish",
      "elvish"
    ],
    "custom": "",
    "communication": {}
  },
  "professionsFlags": {
    "profissoesAtivas": [
      "Escriba",
      "Cartógrafo"
    ],
    "colapsos": {
      "Coureiro": false,
      "Escriba": false,
      "Sicário": true
    },
    "projetos": [
      {
        "profissao": "Cartógrafo",
        "nome": "Novo Projeto de Cartógrafo",
        "subTipo": "Desenho de Mapa",
        "complexidade": "Simples",
        "acertosAtuais": 0,
        "atributoPadrao": "int",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": "",
        "fase": "rascunho",
        "totalNecessario": 0,
        "bioma": "Pradaria",
        "dificuldadeEspecifica": "Fácil"
      }
    ],
    "ferramentasEquipadas": {
      "Escriba": "pJpPAZKy8tGizKdX"
    },
    "treinosAtivos": [
      "Atributo",
      "Profissão"
    ],
    "listaTreinamentos": [
      {
        "categoria": "Atributo",
        "nome": "Treinamento de Força",
        "attrKey": "str",
        "acertosAtuais": 0,
        "totalNecessario": 30,
        "dificuldadeEspecifica": "Fácil",
        "infoExtra": "(Valor atual: 16 - Fácil)",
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
        "infoExtra": "(Valor atual: 16 - Fácil)",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": ""
      },
      {
        "categoria": "Profissão",
        "profissaoAlvo": "Escriba",
        "nome": "Treinamento de Escriba",
        "timestamp": 1792378539191,
        "acertosAtuais": 0,
        "totalNecessario": 10,
        "dificuldadeEspecifica": "Variável",
        "infoExtra": "(Profissão Conhecida - Possui Proficiência na Ferramenta - Ganhe XP completando projetos de Escriba)",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": ""
      }
    ]
  },
  "items": [
    {
      "origId": "MQj9GnYZU7Xp1UJH",
      "doc": {
        "name": "Splint Armor",
        "type": "equipment",
        "system": {
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"><p>This armor is made of narrow vertical strips of metal riveted to a backing of leather that is worn over cloth padding. Flexible chain mail protects the joints.</p></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "145",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "quantity": 1,
          "weight": {
            "value": 60,
            "units": "lb"
          },
          "price": {
            "value": 200,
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
            "value": 17,
            "dex": 0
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
          "strength": 15,
          "proficient": null,
          "type": {
            "value": "heavy",
            "baseItem": "splint"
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
          "identifier": "splint-armor",
          "crew": {
            "value": []
          }
        },
        "img": "icons/equipment/chest/breastplate-layered-steel.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "splint%20armor_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "Y5rQOjhzIdWsllgJ",
      "doc": {
        "name": "Sage",
        "type": "background",
        "system": {
          "description": {
            "value": "<div><div class=\"rd__b  rd__b--1\"><div class=\"rd__b  rd__b--2\"><div class=\"rd__b  rd__b--3\"><p>You spent years learning the lore of the multiverse. You scoured manuscripts, studied scrolls, and listened to the greatest experts on the subjects that interest you. Your efforts have made you a master in your fields of study.</p></div></div></div><hr /><div class=\"rd__b  rd__b--1\"><ul class=\"rd__list rd__list-hang-notitle\"><li class=\"rd__li \"><p class=\"rd__p-list-item\" data-roll-name-ancestor=\"Skill Proficiencies:\"><span class=\"bold rd__list-item-name\">Skill Proficiencies:</span> &amp;Reference[skill=Arcana], &amp;Reference[skill=History]</p></li><li class=\"rd__li \"><p class=\"rd__p-list-item\" data-roll-name-ancestor=\"Languages:\"><span class=\"bold rd__list-item-name\">Languages:</span> Two of your choice</p></li><li class=\"rd__li \"><p class=\"rd__p-list-item\" data-roll-name-ancestor=\"Equipment:\"><span class=\"bold rd__list-item-name\">Equipment:</span> A @item[Ink (1-ounce bottle)|phb|bottle of black ink], a quill, a small knife, a letter from a dead colleague posing a question you have not yet been able to answer, a set of @item[common clothes|phb], and a belt @item[pouch|phb] containing 10 gp</p></li></ul><div data-roll-name-ancestor=\"Feature: Researcher\" class=\"rd__b  rd__b--2\"><h3 class=\"rd__h rd__h--2\" data-title-index=\"1\"> <span class=\"entry-title-inner\">Feature: Researcher</span><span class=\"ve-flex-vh-center\"><span class=\"rd__h-toggle ml-2 clickable no-select no-print lst-is-exporting-image__hidden\" data-rd-h-toggle-button=\"true\" title=\"Toggle Visibility (CTRL to Toggle All)\">[–]</span></span></h3> <p>When you attempt to learn or recall a piece of lore, if you do not know that information, you often know where and from whom you can obtain it. Usually, this information comes from a library, scriptorium, university, or a sage or other learned person or creature. Your DM might rule that the knowledge you seek is secreted away in an almost inaccessible place, or that it simply cannot be found. Unearthing the deepest secrets of the multiverse can require an adventure or even a whole campaign.</p></div><div data-roll-name-ancestor=\"Specialty\" class=\"rd__b  rd__b--2\"><h3 class=\"rd__h rd__h--2\" data-title-index=\"2\"> <span class=\"entry-title-inner\">Specialty</span><span class=\"ve-flex-vh-center\"><span class=\"rd__h-toggle ml-2 clickable no-select no-print lst-is-exporting-image__hidden\" data-rd-h-toggle-button=\"true\" title=\"Toggle Visibility (CTRL to Toggle All)\">[–]</span></span></h3> <p>To determine the nature of your scholarly training, roll a d8 or choose from the options in the table below.</p><table class=\"w-100 rd__table  stripe-odd-table\"><thead><tr><th class=\"ve-col-1 ve-text-center\" data-rd-isroller=\"true\">[[/r d8]]</th><th class=\"ve-col-11\" data-rd-isroller=\"false\">Field of Study</th></tr></thead><tbody><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"1\" data-roll-max=\"1\">1</td><td class=\"ve-col-11\">Alchemist</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"2\" data-roll-max=\"2\">2</td><td class=\"ve-col-11\">Astronomer</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"3\" data-roll-max=\"3\">3</td><td class=\"ve-col-11\">Discredited academic</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"4\" data-roll-max=\"4\">4</td><td class=\"ve-col-11\">Librarian</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"5\" data-roll-max=\"5\">5</td><td class=\"ve-col-11\">Professor</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"6\" data-roll-max=\"6\">6</td><td class=\"ve-col-11\">Researcher</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"7\" data-roll-max=\"7\">7</td><td class=\"ve-col-11\">Wizard's apprentice</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"8\" data-roll-max=\"8\">8</td><td class=\"ve-col-11\">Scribe</td></tr></tbody></table></div><div data-roll-name-ancestor=\"Suggested Characteristics\" class=\"rd__b  rd__b--2\"><h3 class=\"rd__h rd__h--2\" data-title-index=\"3\"> <span class=\"entry-title-inner\">Suggested Characteristics</span><span class=\"ve-flex-vh-center\"><span class=\"rd__h-toggle ml-2 clickable no-select no-print lst-is-exporting-image__hidden\" data-rd-h-toggle-button=\"true\" title=\"Toggle Visibility (CTRL to Toggle All)\">[–]</span></span></h3> <p>Sages are defined by their extensive studies, and their characteristics reflect this life of study. Devoted to scholarly pursuits, a sage values knowledge highly—sometimes in its own right, sometimes as a means toward other ideals.</p><table class=\"w-100 rd__table  stripe-odd-table\"><thead><tr><th class=\"ve-col-1 ve-text-center\" data-rd-isroller=\"true\">[[/r d8]]</th><th class=\"ve-col-11\" data-rd-isroller=\"false\">Personality Trait</th></tr></thead><tbody><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"1\" data-roll-max=\"1\">1</td><td class=\"ve-col-11\">I use polysyllabic words that convey the impression of great erudition.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"2\" data-roll-max=\"2\">2</td><td class=\"ve-col-11\">I've read every book in the world's greatest libraries—or I like to boast that I have.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"3\" data-roll-max=\"3\">3</td><td class=\"ve-col-11\">I'm used to helping out those who aren't as smart as I am, and I patiently explain anything and everything to others.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"4\" data-roll-max=\"4\">4</td><td class=\"ve-col-11\">There's nothing I like more than a good mystery.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"5\" data-roll-max=\"5\">5</td><td class=\"ve-col-11\">I'm willing to listen to every side of an argument before I make my own judgment.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"6\" data-roll-max=\"6\">6</td><td class=\"ve-col-11\">I... speak... slowly... when talking... to idiots,... which... almost... everyone... is... compared... to me.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"7\" data-roll-max=\"7\">7</td><td class=\"ve-col-11\">I am horribly, horribly awkward in social situations.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"8\" data-roll-max=\"8\">8</td><td class=\"ve-col-11\">I'm convinced that people are always trying to steal my secrets.</td></tr></tbody></table><table class=\"w-100 rd__table  stripe-odd-table\"><thead><tr><th class=\"ve-col-1 ve-text-center\" data-rd-isroller=\"true\">[[/r d6]]</th><th class=\"ve-col-11\" data-rd-isroller=\"false\">Ideal</th></tr></thead><tbody><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"1\" data-roll-max=\"1\">1</td><td class=\"ve-col-11\">Knowledge. The path to power and self-improvement is through knowledge. (Neutral)</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"2\" data-roll-max=\"2\">2</td><td class=\"ve-col-11\">Beauty. What is beautiful points us beyond itself toward what is true. (Good)</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"3\" data-roll-max=\"3\">3</td><td class=\"ve-col-11\">Logic. Emotions must not cloud our logical thinking. (Lawful)</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"4\" data-roll-max=\"4\">4</td><td class=\"ve-col-11\">No Limits. Nothing should fetter the infinite possibility inherent in all existence. (Chaotic)</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"5\" data-roll-max=\"5\">5</td><td class=\"ve-col-11\">Power. Knowledge is the path to power and domination. (Evil)</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"6\" data-roll-max=\"6\">6</td><td class=\"ve-col-11\">Self-Improvement. The goal of a life of study is the betterment of oneself. (Any)</td></tr></tbody></table><table class=\"w-100 rd__table  stripe-odd-table\"><thead><tr><th class=\"ve-col-1 ve-text-center\" data-rd-isroller=\"true\">[[/r d6]]</th><th class=\"ve-col-11\" data-rd-isroller=\"false\">Bond</th></tr></thead><tbody><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"1\" data-roll-max=\"1\">1</td><td class=\"ve-col-11\">It is my duty to protect my students.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"2\" data-roll-max=\"2\">2</td><td class=\"ve-col-11\">I have an ancient text that holds terrible secrets that must not fall into the wrong hands.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"3\" data-roll-max=\"3\">3</td><td class=\"ve-col-11\">I work to preserve a library, university, scriptorium, or monastery.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"4\" data-roll-max=\"4\">4</td><td class=\"ve-col-11\">My life's work is a series of tomes related to a specific field of lore.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"5\" data-roll-max=\"5\">5</td><td class=\"ve-col-11\">I've been searching my whole life for the answer to a certain question.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"6\" data-roll-max=\"6\">6</td><td class=\"ve-col-11\">I sold my soul for knowledge. I hope to do great deeds and win it back.</td></tr></tbody></table><table class=\"w-100 rd__table  stripe-odd-table\"><thead><tr><th class=\"ve-col-1 ve-text-center\" data-rd-isroller=\"true\">[[/r d6]]</th><th class=\"ve-col-11\" data-rd-isroller=\"false\">Flaw</th></tr></thead><tbody><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"1\" data-roll-max=\"1\">1</td><td class=\"ve-col-11\">I am easily distracted by the promise of information.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"2\" data-roll-max=\"2\">2</td><td class=\"ve-col-11\">Most people scream and run when they see a demon. I stop and take notes on its anatomy.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"3\" data-roll-max=\"3\">3</td><td class=\"ve-col-11\">Unlocking an ancient mystery is worth the price of a civilization.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"4\" data-roll-max=\"4\">4</td><td class=\"ve-col-11\">I overlook obvious solutions in favor of complicated ones.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"5\" data-roll-max=\"5\">5</td><td class=\"ve-col-11\">I speak without really thinking through my words, invariably insulting others.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"6\" data-roll-max=\"6\">6</td><td class=\"ve-col-11\">I can't keep a secret to save my life, or anyone else's.</td></tr></tbody></table></div></div></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "137",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "advancement": {},
          "startingEquipment": [],
          "identifier": "sage"
        },
        "flags": {
          "plutonium": {
            "page": "backgrounds.html",
            "source": "PHB",
            "hash": "sage_phb",
            "propDroppable": "background",
            "isDirectImport": true
          }
        },
        "effects": [],
        "img": "modules/plutonium/media/icon/archive-research.svg",
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "HxCZxVFUnqIjwBH5",
      "doc": {
        "name": "Common Clothes",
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
            "value": 3,
            "units": "lb"
          },
          "price": {
            "value": 5,
            "denomination": "sp"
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
          "identifier": "common-clothes",
          "crew": {
            "value": []
          }
        },
        "img": "icons/equipment/leg/pants-brown-leather-pants.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "common%20clothes_phb"
          },
          "dnd5e": {}
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "kbiQdD6MuSWCQGpx",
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
          "unidentified": {
            "description": ""
          },
          "container": null,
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
      "origId": "Uf5kQ0uK9sp7PYcZ",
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
      "origId": "QuhZNZp2n3wzO4xh",
      "doc": {
        "name": "Quill",
        "type": "loot",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "137",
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
          "identifier": "quill"
        },
        "img": "modules/plutonium/media/icon/battle-gear.svg",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "quill_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "RBV2vp3NkU0jNo61",
      "doc": {
        "name": "Small Knife",
        "type": "loot",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "137",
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
      "origId": "MKsfQWJBL68ll9kb",
      "doc": {
        "name": "Letter from a Dead Colleague Posing a Question You Have Not Yet Been Able to Answer",
        "type": "loot",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "137",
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
          "identifier": "letter-from-a-dead-colleague-posing-a-question-you-have-not-yet-been-able-to-answer"
        },
        "img": "modules/plutonium/media/icon/battle-gear.svg",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "letter%20from%20a%20dead%20colleague%20posing%20a%20question%20you%20have%20not%20yet%20been%20able%20to%20answer_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "fqnSUUCwStZxjNZb",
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
      "origId": "pJpPAZKy8tGizKdX",
      "doc": {
        "name": "Calligrapher's Supplies",
        "type": "tool",
        "system": {
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"></div><div class=\"rd__b  rd__b--2\"><p>Calligraphy treats writing as a delicate, beautiful art. Calligraphers produce text that is pleasing to the eye, using a style that is difficult to forge. Their supplies also give them some ability to examine scripts and determine if they are legitimate, since a calligrapher's training involves long hours of studying writing and attempting to replicate its style and design.</p><div data-roll-name-ancestor=\"Components\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">Components.</span></span> <p>Calligrapher's supplies include ink, a dozen sheets of parchment, and three quills.</p></div><div data-roll-name-ancestor=\"Arcana\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"2\"> <span class=\"entry-title-inner\">Arcana.</span></span> <p>Although calligraphy is of little help in deciphering the content of magical writings, proficiency with these supplies can aid in identifying who wrote a script of a magical nature.</p></div><div data-roll-name-ancestor=\"History\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"3\"> <span class=\"entry-title-inner\">History.</span></span> <p>This tool proficiency can augment the benefit of successful checks made to analyze or investigate ancient writings, scrolls, or other texts, including runes etched in stone or messages in frescoes or other displays.</p></div><div data-roll-name-ancestor=\"Decipher Treasure Map\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"4\"> <span class=\"entry-title-inner\">Decipher Treasure Map.</span></span> <p>This tool proficiency grants you expertise in examining maps. You can make an Intelligence check to determine a map's age, whether a map includes any hidden messages, or similar facts.</p></div><table class=\"w-100 rd__table  stripe-odd-table\" data-roll-name-ancestor=\"Calligrapher's Supplies\"><caption>Calligrapher's Supplies</caption><thead><tr><th class=\"ve-col-6\" data-rd-isroller=\"false\">Activity</th><th class=\"ve-col-6\" data-rd-isroller=\"false\">DC</th></tr></thead><tbody><tr><td class=\"ve-col-6\">Identify writer of nonmagical script</td><td class=\"ve-col-6\">10</td></tr><tr><td class=\"ve-col-6\">Determine writer's state of mind</td><td class=\"ve-col-6\">15</td></tr><tr><td class=\"ve-col-6\">Spot forged text</td><td class=\"ve-col-6\">15</td></tr><tr><td class=\"ve-col-6\">Forge a signature</td><td class=\"ve-col-6\">20</td></tr></tbody></table></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "154",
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
            "baseItem": "calligrapher"
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "properties": [],
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "attuned": false,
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
              "check": {
                "ability": "int",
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
            }
          },
          "identifier": "calligraphers-supplies"
        },
        "img": "icons/sundries/documents/document-official-capital.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "calligrapher's%20supplies_phb"
          },
          "dnd5e": {}
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "CUyvBY4ACZU6EN1S",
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
      "origId": "JZzQqRnkFsiMFVyI",
      "doc": {
        "name": "Card of the Resonant Arcana (The Hierophant)",
        "type": "equipment",
        "img": "icons/sundries/gaming/rune-card.webp",
        "system": {
          "description": {
            "value": "<p>This rectangular slab of polished black quartz appears to hold a fragment of the night sky within it. While you are attuned to the card, stardust drifts inside the stone to form the illustration of a Major Arcana that resonates with your soul.</p><p data-path-to-node=\"4\">The card has 1 charge. You can expend this charge to use the property of the arcana engraved upon it. The card regains its expended charge daily at dawn.</p><p></p><p><strong>The Hierophant.</strong> As a reaction when you or a creature you can see within 30 feet of you fails a saving throw against a spell, you can expend the card's charge to allow the target to reroll the saving throw. If the school of the spell is from Illusion or Enchantment, the target rolls with advantage. If the target succeeds against the save, it becomes immune to illusions created by that specific source for 1 minute.</p>",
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
            "resArcHieroph001": {
              "_id": "resArcHieroph001",
              "type": "utility",
              "name": "Use The Hierophant (Reaction — Reroll Spell Save)",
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
                "chatFlavor": "As a reaction when a creature within 30 ft fails a saving throw against a spell, allow it to reroll (with advantage vs Enchantment or Illusion). On a success, it becomes immune to illusions from that source for 1 minute."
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
            "resonantArcanaKey": "hierophant"
          }
        }
      }
    },
    {
      "origId": "Sm001xUyonnP8JUE",
      "doc": {
        "name": "War Caster",
        "type": "feat",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB'14",
            "page": "170",
            "license": "",
            "rules": "2014",
            "revision": 1
          },
          "description": {
            "value": "<div><hr /><div>\n\t\t\t\t<p><i>Prerequisite: The ability to cast at least one spell</i></p>\n\t\t\t\t\n\t\t\t\t<div class=\"ve-rd__b  ve-rd__b--3\"><p>You have practiced casting spells in the midst of combat, learning techniques that grant you the following benefits:</p><ul class=\"ve-rd__list\"><li class=\"ve-rd__li \">You have advantage on Constitution saving throws that you make to maintain your @status[concentration] on a spell when you take damage.</li><li class=\"ve-rd__li \">You can perform the somatic components of spells even when you have weapons or a @item[shield|phb] in one or both hands.</li><li class=\"ve-rd__li \">When a hostile creature's movement provokes an opportunity attack from you, you can use your reaction to cast a spell at the creature, rather than making an opportunity attack. The spell must have a casting time of 1 action and must target only that creature.</li></ul></div>\n\t\t\t</div></div>",
            "chat": ""
          },
          "requirements": "The ability to cast at least one spell",
          "uses": {
            "max": "",
            "recovery": [],
            "spent": 0
          },
          "type": {
            "value": "feat",
            "subtype": ""
          },
          "properties": [],
          "advancement": {},
          "activities": {
            "dnd5eactivity005": {
              "_id": "dnd5eactivity005",
              "type": "utility",
              "img": null,
              "activation": {
                "type": "reaction",
                "value": 1,
                "condition": "When a hostile creature's movement provokes an opportunity attack from you, you can use",
                "override": false
              },
              "consumption": {
                "scaling": {
                  "allowed": false
                },
                "spellSlot": true,
                "targets": []
              },
              "description": {},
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
                  "stationary": false
                },
                "affects": {
                  "choice": false
                },
                "override": false,
                "prompt": true
              },
              "uses": {
                "spent": 0,
                "recovery": []
              },
              "roll": {
                "prompt": false,
                "visible": false
              },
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
          "identifier": "war-caster",
          "crewed": false,
          "enchant": {},
          "prerequisites": {
            "items": [],
            "repeatable": false
          }
        },
        "img": "modules/plutonium/media/icon/feat/phb-war-caster.webp",
        "flags": {
          "plutonium": {
            "page": "feats.html",
            "source": "PHB",
            "hash": "war%20caster_phb"
          }
        },
        "effects": [
          {
            "name": "War Caster",
            "img": "modules/plutonium/media/icon/feat/phb-war-caster.webp",
            "description": "",
            "changes": [
              {
                "key": "system.attributes.concentration.roll.mode",
                "mode": 5,
                "value": "1",
                "priority": 4
              }
            ],
            "statuses": [],
            "disabled": false,
            "duration": {
              "startTime": 60,
              "seconds": null,
              "rounds": null,
              "turns": null,
              "startRound": 0,
              "startTurn": 0,
              "combat": null
            },
            "origin": "Actor.LXYylp801JU6lm22.Item.Sm001xUyonnP8JUE",
            "transfer": true,
            "flags": {
              "plutonium": {
                "dedupeId": "war-caster"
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
      "origId": "m7PWkN0tK5FBNFlv",
      "doc": {
        "name": "Cartographer's Tools",
        "type": "tool",
        "system": {
          "description": {
            "value": "<div class=\"ve-rd__b  ve-rd__b--2\"></div><div class=\"ve-rd__b  ve-rd__b--2\"><p>Using cartographer's tools, you can create accurate maps to make travel easier for yourself and those who come after you. These maps can range from large-scale depictions of mountain ranges to diagrams that show the layout of a dungeon level.</p><div data-roll-name-ancestor=\"Components\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner \">Components.</span></span> Cartographer's tools consist of a quill, ink, parchment, a pair of compasses, calipers, and a ruler.</p></div><div data-roll-name-ancestor=\"Arcana, History, Religion\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"2\"> <span class=\"entry-title-inner \">Arcana, History, Religion.</span></span> You can use your knowledge of maps and locations to unearth more detailed information when you use these skills. For instance, you might spot hidden messages in a map, identify when the map was made to determine if geographical features have changed since then, and so forth.</p></div><div data-roll-name-ancestor=\"Nature\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"3\"> <span class=\"entry-title-inner \">Nature.</span></span> Your familiarity with physical geography makes it easier for you to answer questions or solve issues relating to the terrain around you.</p></div><div data-roll-name-ancestor=\"Survival\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"4\"> <span class=\"entry-title-inner \">Survival.</span></span> Your understanding of geography makes it easier to find paths to civilization, to predict areas where villages or towns might be found, and to avoid becoming lost. You have studied so many maps that common patterns, such as how trade routes evolve and where settlements arise in relation to geographic locations, are familiar to you.</p></div><div data-roll-name-ancestor=\"Craft a Map\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"5\"> <span class=\"entry-title-inner \">Craft a Map.</span></span> While traveling, you can draw a map as you go in addition to engaging in other activity.</p></div><table class=\"ve-w-100 ve-rd__table  stripe-odd-table\" data-roll-name-ancestor=\"Cartographer's Tools\"><caption>Cartographer's Tools</caption><thead><tr><th class=\"ve-rd__th ve-col-10 \" data-rd-isroller=\"false\">Activity</th><th class=\"ve-rd__th ve-col-2 ve-text-center \" data-rd-isroller=\"false\">DC</th></tr></thead><tbody><tr><td class=\"ve-rd__th ve-col-10 \">Determine a map's age and origin</td><td class=\"ve-rd__th ve-col-2 ve-text-center \">10</td></tr><tr><td class=\"ve-rd__th ve-col-10 \">Estimate direction and distance to a landmark</td><td class=\"ve-rd__th ve-col-2 ve-text-center \">15</td></tr><tr><td class=\"ve-rd__th ve-col-10 \">Discern that a map is fake</td><td class=\"ve-rd__th ve-col-2 ve-text-center \">15</td></tr><tr><td class=\"ve-rd__th ve-col-10 \">Fill in a missing part of a map</td><td class=\"ve-rd__th ve-col-2 ve-text-center \">20</td></tr></tbody></table></div>",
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
          "ability": "int",
          "chatFlavor": "",
          "proficient": null,
          "bonus": "",
          "type": {
            "value": "art",
            "baseItem": "cartographer"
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
          "identifier": "cartographers-tools"
        },
        "img": "icons/tools/navigation/map-marked-red.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "cartographer's%20tools_phb"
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
      "value": 16,
      "proficient": 0
    },
    "dex": {
      "value": 8,
      "proficient": 0
    },
    "con": {
      "value": 14,
      "proficient": 1
    },
    "int": {
      "value": 16,
      "proficient": 1
    },
    "wis": {
      "value": 10,
      "proficient": 0
    },
    "cha": {
      "value": 10,
      "proficient": 0
    }
  },
  "skills": {
    "arc": 1,
    "his": 1,
    "inv": 1,
    "nat": 1,
    "prc": 1,
    "sur": 1
  },
  "spells": [
    {
      "origId": "3XVp43VY0Ldzm1Yc",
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
      "origId": "eiRqSTGjfXLmSNo4",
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
          "ability": "",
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
                "ability": "",
                "attacks": false,
                "disposition": false,
                "proficiency": false,
                "saves": false
              },
              "profiles": [],
              "summon": {
                "mode": "",
                "prompt": false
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
      "origId": "shP8h377LspfZUzp",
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
      "origId": "ouqOcMWKa8nlQCSw",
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
      "origId": "kCJMSdskur8wjdiR",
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
      "origId": "dEJeOkdXYO6naOjb",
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
      "origId": "X2ziXShCSRgN8ibn",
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
    },
    {
      "origId": "RNjTpKbxEnHz3zgJ",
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
      "origId": "VqgFM1z1ZP41MwNX",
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
      "origId": "s6DHnSSudHHrNk25",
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
      "origId": "KRYmFKLXArZd0aGz",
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
      "origId": "G7YQJypce53tl4Wb",
      "doc": {
        "name": "Heroism",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB'14",
            "page": "250",
            "license": "",
            "rules": "2014",
            "revision": 1
          },
          "description": {
            "value": "<div class=\"ve-rd__b  ve-rd__b--3\"><p>A willing creature you touch is imbued with bravery. Until the spell ends, the creature is immune to being &amp;Reference[condition=frightened] and gains temporary hit points equal to your spellcasting ability modifier at the start of each of its turns. When the spell ends, the target loses any remaining temporary hit points from this spell.</p></div><div class=\"ve-rd__b  ve-rd__b--3\"><p></p><div data-roll-name-ancestor=\"At Higher Levels\" class=\"ve-rd__b  ve-rd__b--3\"><p><span class=\"ve-rd__h ve-rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner \">At Higher Levels.</span></span> When you cast this spell using a spell slot of 2nd level or higher, you can target one additional creature for each slot level above 1st.</p></div></div>",
            "chat": ""
          },
          "level": 1,
          "school": "enc",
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
            "value": "0",
            "units": "touch"
          },
          "activation": {
            "type": "action",
            "value": 1,
            "condition": ""
          },
          "duration": {
            "value": "1",
            "units": "minute"
          },
          "uses": {
            "max": "",
            "recovery": [],
            "spent": 0
          },
          "method": "spell",
          "prepared": 2,
          "sourceItem": "class:dragon-rider",
          "activities": {
            "dnd5eactivity000": {
              "_id": "dnd5eactivity000",
              "type": "heal",
              "activation": {
                "type": "special",
                "value": null,
                "override": true,
                "condition": "When a creature under the effects of this spell starts their turn."
              },
              "consumption": {
                "targets": [],
                "scaling": {
                  "allowed": false,
                  "max": ""
                },
                "spellSlot": false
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
                "override": true,
                "units": "spec",
                "special": ""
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
              "healing": {
                "number": null,
                "denomination": null,
                "bonus": "",
                "types": [
                  "temphp"
                ],
                "custom": {
                  "enabled": true,
                  "formula": "@mod"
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
              "sort": 100000,
              "name": "Grant Temporary Hit Points",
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
            },
            "s8S50epEPffDG1NB": {
              "type": "utility",
              "name": "Cast",
              "_id": "s8S50epEPffDG1NB",
              "img": null,
              "sort": 0,
              "activation": {
                "type": "action",
                "override": false
              },
              "consumption": {
                "scaling": {
                  "allowed": false
                },
                "spellSlot": true,
                "targets": []
              },
              "description": {},
              "duration": {
                "units": "inst",
                "concentration": false,
                "override": false
              },
              "effects": [
                {
                  "_id": "c4iy2EIj29eRA2qq",
                  "level": {}
                }
              ],
              "flags": {},
              "range": {
                "units": "self",
                "override": false
              },
              "target": {
                "template": {
                  "contiguous": false,
                  "stationary": false,
                  "units": "ft"
                },
                "affects": {
                  "choice": false
                },
                "override": false,
                "prompt": true
              },
              "uses": {
                "spent": 0,
                "recovery": []
              },
              "visibility": {
                "level": {},
                "requireAttunement": false,
                "requireIdentification": false,
                "requireMagic": false
              },
              "roll": {
                "prompt": false,
                "visible": false
              }
            }
          },
          "identifier": "heroism"
        },
        "img": "icons/magic/control/buff-strength-muscle-damage-orange.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "heroism_phb",
            "propDroppable": "spell",
            "spellClassNames": [
              "Bard",
              "Paladin"
            ]
          },
          "altarion-aitusa": {}
        },
        "effects": [
          {
            "name": "Heroism",
            "img": "icons/magic/control/buff-strength-muscle-damage-orange.webp",
            "origin": "Compendium.dnd5e.spells.Item.ge3Saet9zPTDyaoL",
            "transfer": false,
            "_id": "c4iy2EIj29eRA2qq",
            "type": "base",
            "system": {},
            "changes": [
              {
                "key": "system.traits.ci.value",
                "mode": 2,
                "value": "frightened",
                "priority": null
              }
            ],
            "disabled": false,
            "duration": {
              "startTime": null,
              "combat": null,
              "seconds": 60,
              "rounds": null,
              "turns": null,
              "startRound": null,
              "startTurn": null
            },
            "description": "<p>You have been imbued with bravery. Until the spell ends, you are immune to being &amp;reference[Frightened apply=false] and gain Temporary Hit Points equal to the caster's Spellcasting ability modifier at the start of each of your turns. When the spell ends, you lose any remaining temporary hit points from this spell.</p>",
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
                "dedupeId": "heroism"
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
