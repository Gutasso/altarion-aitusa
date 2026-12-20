/**
 * Curated Character JSON Snapshot Shard: parva
 * Extracted cleanly from scripts/party-json-data.js for low-token agent editing.
 */

export const PARTY_DATA_PARVA = {
  "sourceName": "Parva",
  "currency": {
    "pp": 0,
    "gp": 1,
    "ep": 0,
    "sp": 2,
    "cp": 0
  },
  "tools": {
    "cartographer": {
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
      "aquan",
      "celestial",
      "common",
      "deep",
      "halfling"
    ],
    "custom": "",
    "communication": {}
  },
  "professionsFlags": {
    "profissoesAtivas": [
      "Cartógrafo"
    ],
    "projetos": [
      {
        "profissao": "Cartógrafo",
        "nome": "Caverna",
        "subTipo": "Desenho de Mapa",
        "complexidade": "Simples",
        "acertosAtuais": 1.25,
        "atributoPadrao": "dex",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": "",
        "fase": "definitivo",
        "totalNecessario": 1.25,
        "bioma": "Pradaria",
        "dificuldadeEspecifica": "Difícil",
        "isConcluido": true,
        "dataConclusao": 1792379496673,
        "itemColetado": true,
        "xpColetado": true
      },
      {
        "profissao": "Cartógrafo",
        "nome": "Mapa Syramar",
        "subTipo": "Cópia de Mapa",
        "complexidade": "Moderadamente Complexo",
        "acertosAtuais": 4,
        "atributoPadrao": "dex",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": "",
        "dificuldadeEspecifica": "Médio",
        "isConcluido": true,
        "dataConclusao": 1792379951902,
        "itemColetado": true,
        "xpColetado": true
      },
      {
        "profissao": "Cartógrafo",
        "nome": "Mapa Vordoral",
        "subTipo": "Cópia de Mapa",
        "complexidade": "Moderadamente Complexo",
        "acertosAtuais": 2.25,
        "atributoPadrao": "dex",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": "",
        "dificuldadeEspecifica": "Médio"
      },
      {
        "profissao": "Cartógrafo",
        "nome": "Mapa Mundi",
        "subTipo": "Cópia de Mapa",
        "complexidade": "Moderadamente Complexo",
        "acertosAtuais": 0,
        "atributoPadrao": "int",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": "",
        "dificuldadeEspecifica": "Médio"
      }
    ],
    "treinosAtivos": [
      "Profissão",
      "Atributo",
      "Talento"
    ],
    "treinosColapsos": {
      "Profissão": true,
      "Atributo": true,
      "Talento": true
    },
    "colapsos": {
      "Cartógrafo": true
    },
    "listaTreinamentos": [
      {
        "categoria": "Atributo",
        "nome": "Treinamento de Carisma",
        "attrKey": "cha",
        "acertosAtuais": 8,
        "totalNecessario": 60,
        "dificuldadeEspecifica": "Médio",
        "infoExtra": "(Valor atual: 18 - Médio)",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": ""
      },
      {
        "categoria": "Talento",
        "nome": "Treinamento de Talento: Metamagic Adept",
        "atributoPadrao": "cha",
        "acertosAtuais": 6,
        "totalNecessario": 100,
        "dificuldadeEspecifica": "Difícil",
        "infoExtra": "(Talento - Difícil - Atributo: Inteligência)",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": ""
      },
      {
        "categoria": "Profissão",
        "profissaoAlvo": "Cartógrafo",
        "nome": "Treinamento de Cartógrafo",
        "timestamp": 1792379375100,
        "acertosAtuais": 5.25,
        "totalNecessario": 10,
        "dificuldadeEspecifica": "Variável",
        "infoExtra": "(Profissão Conhecida - Possui Proficiência na Ferramenta - Ganhe XP completando projetos de Cartógrafo)",
        "usoVantagem": false,
        "usoDesvantagem": false,
        "bonusSituacional": ""
      }
    ],
    "ferramentasEquipadas": {
      "Cartógrafo": "JhoqArWUpNFJbSEw"
    }
  },
  "items": [
    {
      "origId": "6c9g00eymv5OLrmJ",
      "doc": {
        "name": "Leather Armor",
        "type": "equipment",
        "system": {
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"><p>The breastplate and shoulder protectors of this armor are made of leather that has been stiffened by being boiled in oil. The rest of the armor is made of softer and more flexible materials.</p></div>",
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
            "value": 10,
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
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "armor": {
            "value": 11,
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
            "value": "light",
            "baseItem": "leather"
          },
          "unidentified": {
            "description": ""
          },
          "container": null,
          "properties": [],
          "attuned": false,
          "activities": {},
          "identifier": "leather-armor",
          "crew": {
            "value": []
          }
        },
        "img": "icons/equipment/chest/breastplate-scale-leather.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "leather%20armor_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "1VG2LVm1AG7EGCEL",
      "doc": {
        "name": "Sailor",
        "type": "background",
        "system": {
          "description": {
            "value": "<div><div class=\"rd__b  rd__b--1\"><div class=\"rd__b  rd__b--2\"><div class=\"rd__b  rd__b--3\"><p>You sailed on a seagoing vessel for years. In that time, you faced down mighty storms, monsters of the deep, and those who wanted to sink your craft to the bottomless depths. Your first love is the distant line of the horizon, but the time has come to try your hand at something new.</p><p>Discuss the nature of the ship you previously sailed with your Dungeon Master. Was it a merchant ship, a naval vessel, a ship of discovery, or a pirate ship? How famous (or infamous) is it? Is it widely traveled? Is it still sailing, or is it missing and presumed lost with all hands?</p><p>What were your duties on board–boatswain, captain, navigator, cook, or some other position? Who were the captain and first mate? Did you leave your ship on good terms with your fellows, or on the run?</p></div></div></div><hr /><div class=\"rd__b  rd__b--1\"><ul class=\"rd__list rd__list-hang-notitle\"><li class=\"rd__li \"><p class=\"rd__p-list-item\" data-roll-name-ancestor=\"Skill Proficiencies:\"><span class=\"bold rd__list-item-name\">Skill Proficiencies:</span> &amp;Reference[skill=Athletics], &amp;Reference[skill=Perception]</p></li><li class=\"rd__li \"><p class=\"rd__p-list-item\" data-roll-name-ancestor=\"Tool Proficiencies:\"><span class=\"bold rd__list-item-name\">Tool Proficiencies:</span> @item[Navigator's tools|phb], <a href=\"https://5e.tools/items.html#blankhash,flstsource:phb=1~dmg=1,flstmiscellaneous:mundane=1,flsttype:vehicle%20(water)=1\">vehicles (water)</a></p></li><li class=\"rd__li \"><p class=\"rd__p-list-item\" data-roll-name-ancestor=\"Equipment:\"><span class=\"bold rd__list-item-name\">Equipment:</span> A belaying pin (@item[club|phb]), @item[silk rope (50 feet)|phb], a lucky charm such as a rabbit foot or a small stone with a hole in the center (or you may roll for a random @item[trinket|phb] on the Trinkets table in chapter 5), a set of @item[common clothes|phb], and a belt @item[pouch|phb] containing 10 gp</p></li></ul><div data-roll-name-ancestor=\"Feature: Ship's Passage\" class=\"rd__b  rd__b--2\"><h3 class=\"rd__h rd__h--2\" data-title-index=\"1\"> <span class=\"entry-title-inner\">Feature: Ship's Passage</span><span class=\"ve-flex-vh-center\"><span class=\"rd__h-toggle ml-2 clickable no-select no-print lst-is-exporting-image__hidden\" data-rd-h-toggle-button=\"true\" title=\"Toggle Visibility (CTRL to Toggle All)\">[–]</span></span></h3> <p>When you need to, you can secure free passage on a sailing ship for yourself and your adventuring companions. You might sail on the ship you served on, or another ship you have good relations with (perhaps one captained by a former crewmate). Because you're calling in a favor, you can't be certain of a schedule or route that will meet your every need. Your Dungeon Master will determine how long it takes to get where you need to go. In return for your free passage, you and your companions are expected to assist the crew during the voyage.</p></div><div data-roll-name-ancestor=\"Suggested Characteristics\" class=\"rd__b  rd__b--2\"><h3 class=\"rd__h rd__h--2\" data-title-index=\"2\"> <span class=\"entry-title-inner\">Suggested Characteristics</span><span class=\"ve-flex-vh-center\"><span class=\"rd__h-toggle ml-2 clickable no-select no-print lst-is-exporting-image__hidden\" data-rd-h-toggle-button=\"true\" title=\"Toggle Visibility (CTRL to Toggle All)\">[–]</span></span></h3> <p>Sailors can be a rough lot, but the responsibilities of life on a ship make them generally reliable as well. Life aboard a ship shapes their outlook and forms their most important attachments.</p><table class=\"w-100 rd__table  stripe-odd-table\"><thead><tr><th class=\"ve-col-1 ve-text-center\" data-rd-isroller=\"true\">[[/r d8]]</th><th class=\"ve-col-11\" data-rd-isroller=\"false\">Personality Trait</th></tr></thead><tbody><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"1\" data-roll-max=\"1\">1</td><td class=\"ve-col-11\">My friends know they can rely on me, no matter what.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"2\" data-roll-max=\"2\">2</td><td class=\"ve-col-11\">I work hard so that I can play hard when the work is done.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"3\" data-roll-max=\"3\">3</td><td class=\"ve-col-11\">I enjoy sailing into new ports and making new friends over a flagon of ale.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"4\" data-roll-max=\"4\">4</td><td class=\"ve-col-11\">I stretch the truth for the sake of a good story.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"5\" data-roll-max=\"5\">5</td><td class=\"ve-col-11\">To me, a tavern brawl is a nice way to get to know a new city.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"6\" data-roll-max=\"6\">6</td><td class=\"ve-col-11\">I never pass up a friendly wager.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"7\" data-roll-max=\"7\">7</td><td class=\"ve-col-11\">My language is as foul as an otyugh nest.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"8\" data-roll-max=\"8\">8</td><td class=\"ve-col-11\">I like a job well done, especially if I can convince someone else to do it.</td></tr></tbody></table><table class=\"w-100 rd__table  stripe-odd-table\"><thead><tr><th class=\"ve-col-1 ve-text-center\" data-rd-isroller=\"true\">[[/r d6]]</th><th class=\"ve-col-11\" data-rd-isroller=\"false\">Ideal</th></tr></thead><tbody><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"1\" data-roll-max=\"1\">1</td><td class=\"ve-col-11\">Respect. The thing that keeps a ship together is mutual respect between captain and crew. (Good)</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"2\" data-roll-max=\"2\">2</td><td class=\"ve-col-11\">Fairness. We all do the work, so we all share in the rewards. (Lawful)</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"3\" data-roll-max=\"3\">3</td><td class=\"ve-col-11\">Freedom. The sea is freedom—the freedom to go anywhere and do anything. (Chaotic)</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"4\" data-roll-max=\"4\">4</td><td class=\"ve-col-11\">Mastery. I'm a predator, and the other ships on the sea are my prey. (Evil)</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"5\" data-roll-max=\"5\">5</td><td class=\"ve-col-11\">People. I'm committed to my crewmates, not to ideals. (Neutral)</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"6\" data-roll-max=\"6\">6</td><td class=\"ve-col-11\">Aspiration. Someday, I'll own my own ship and chart my own destiny. (Any)</td></tr></tbody></table><table class=\"w-100 rd__table  stripe-odd-table\"><thead><tr><th class=\"ve-col-1 ve-text-center\" data-rd-isroller=\"true\">[[/r d6]]</th><th class=\"ve-col-11\" data-rd-isroller=\"false\">Bond</th></tr></thead><tbody><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"1\" data-roll-max=\"1\">1</td><td class=\"ve-col-11\">I'm loyal to my captain first, everything else second.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"2\" data-roll-max=\"2\">2</td><td class=\"ve-col-11\">The ship is most important—crewmates and captains come and go.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"3\" data-roll-max=\"3\">3</td><td class=\"ve-col-11\">I'll always remember my first ship.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"4\" data-roll-max=\"4\">4</td><td class=\"ve-col-11\">In a harbor town, I have a paramour whose eyes nearly stole me from the sea.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"5\" data-roll-max=\"5\">5</td><td class=\"ve-col-11\">I was cheated out of my fair share of the profits, and I want to get my due.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"6\" data-roll-max=\"6\">6</td><td class=\"ve-col-11\">Ruthless pirates murdered my captain and crewmates, plundered our ship, and left me to die. Vengeance will be mine.</td></tr></tbody></table><table class=\"w-100 rd__table  stripe-odd-table\"><thead><tr><th class=\"ve-col-1 ve-text-center\" data-rd-isroller=\"true\">[[/r d6]]</th><th class=\"ve-col-11\" data-rd-isroller=\"false\">Flaw</th></tr></thead><tbody><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"1\" data-roll-max=\"1\">1</td><td class=\"ve-col-11\">I follow orders, even if I think they're wrong.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"2\" data-roll-max=\"2\">2</td><td class=\"ve-col-11\">I'll say anything to avoid having to do extra work.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"3\" data-roll-max=\"3\">3</td><td class=\"ve-col-11\">Once someone questions my courage, I never back down no matter how dangerous the situation.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"4\" data-roll-max=\"4\">4</td><td class=\"ve-col-11\">Once I start drinking, it's hard for me to stop.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"5\" data-roll-max=\"5\">5</td><td class=\"ve-col-11\">I can't help but pocket loose coins and other trinkets I come across.</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"6\" data-roll-max=\"6\">6</td><td class=\"ve-col-11\">My pride will probably lead to my destruction.</td></tr></tbody></table></div></div></div>",
            "chat": ""
          },
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "139",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "advancement": {},
          "startingEquipment": [],
          "identifier": "sailor"
        },
        "flags": {
          "plutonium": {
            "page": "backgrounds.html",
            "source": "PHB",
            "hash": "sailor_phb",
            "propDroppable": "background",
            "isDirectImport": true
          }
        },
        "effects": [],
        "img": "modules/plutonium/media/icon/farmer.svg",
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "SChKthvI1Ci3FGMj",
      "doc": {
        "name": "Belaying Pin",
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
            "value": 1,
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
            "lgt"
          ],
          "proficient": null,
          "type": {
            "value": "simpleM",
            "baseItem": "club"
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
          "identifier": "belaying-pin",
          "crew": {
            "value": []
          },
          "ammunition": {}
        },
        "img": "icons/weapons/clubs/club-simple-black.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "club_phb"
          },
          "dnd5e": {}
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "Uy12fVDaeCChQW8Y",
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
      "origId": "01DGyYN6eFWQveES",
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
      "origId": "58arBPxnlJicOHyx",
      "doc": {
        "name": "Silk Rope (50 feet)",
        "type": "consumable",
        "system": {
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"><p>Rope, whether made of hemp or silk, has 2 hit points and can be burst with a DC 17 Strength check.</p></div>",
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
            "value": 10,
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
              "damage": {
                "onSave": "half",
                "parts": []
              },
              "save": {
                "ability": [
                  "str"
                ],
                "dc": {
                  "calculation": "",
                  "formula": "17"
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
          "identifier": "silk-rope-50-feet"
        },
        "img": "icons/sundries/survival/rope-wrapped-purple.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "silk%20rope%20(50%20feet)_phb"
          },
          "dnd5e": {}
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "eOQmPji9LgwMYrSQ",
      "doc": {
        "name": "Lucky Charm",
        "type": "loot",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "159",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--2\"><p>When you make your character, you can roll once on the Trinkets table to gain a trinket, a simple item lightly touched by mystery. The DM might also use this table. It can help stock a room in a dungeon or fill a creatures pockets.</p><table class=\"w-100 rd__table  stripe-odd-table\" data-roll-name-ancestor=\"Player's Handbook Trinket Table\"><caption>Player's Handbook Trinket Table</caption><thead><tr><th class=\"ve-col-1 ve-text-center\" data-rd-isroller=\"true\">[[/r d100]]</th><th class=\"ve-col-11\" data-rd-isroller=\"false\">Trinket</th></tr></thead><tbody><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"1\" data-roll-max=\"1\">01</td><td class=\"ve-col-11\">A mummified goblin hand</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"2\" data-roll-max=\"2\">02</td><td class=\"ve-col-11\">A piece of crystal that faintly glows in the moonlight</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"3\" data-roll-max=\"3\">03</td><td class=\"ve-col-11\">A gold coin minted in an unknown land</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"4\" data-roll-max=\"4\">04</td><td class=\"ve-col-11\">A diary written in a language you don't know</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"5\" data-roll-max=\"5\">05</td><td class=\"ve-col-11\">A brass ring that never tarnishes</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"6\" data-roll-max=\"6\">06</td><td class=\"ve-col-11\">An old chess piece made from glass</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"7\" data-roll-max=\"7\">07</td><td class=\"ve-col-11\">A pair of knucklebone dice, each with a skull symbol on the side that would normally show six pips</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"8\" data-roll-max=\"8\">08</td><td class=\"ve-col-11\">A small idol depicting a nightmarish creature that gives you unsettling dreams when you sleep near it</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"9\" data-roll-max=\"9\">09</td><td class=\"ve-col-11\">A rope necklace from which dangles four mummified elf fingers</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"10\" data-roll-max=\"10\">10</td><td class=\"ve-col-11\">The deed for a parcel of land in a realm unknown to you</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"11\" data-roll-max=\"11\">11</td><td class=\"ve-col-11\">A 1-ounce block made from an unknown material</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"12\" data-roll-max=\"12\">12</td><td class=\"ve-col-11\">A small cloth doll skewered with needles</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"13\" data-roll-max=\"13\">13</td><td class=\"ve-col-11\">A tooth from an unknown beast</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"14\" data-roll-max=\"14\">14</td><td class=\"ve-col-11\">An enormous scale, perhaps from a dragon</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"15\" data-roll-max=\"15\">15</td><td class=\"ve-col-11\">A bright green feather</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"16\" data-roll-max=\"16\">16</td><td class=\"ve-col-11\">An old divination card bearing your likeness</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"17\" data-roll-max=\"17\">17</td><td class=\"ve-col-11\">A glass orb filled with moving smoke</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"18\" data-roll-max=\"18\">18</td><td class=\"ve-col-11\">A 1-pound egg with a bright red shell</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"19\" data-roll-max=\"19\">19</td><td class=\"ve-col-11\">A pipe that blows bubbles</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"20\" data-roll-max=\"20\">20</td><td class=\"ve-col-11\">A glass jar containing a weird bit of flesh floating in pickling fluid</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"21\" data-roll-max=\"21\">21</td><td class=\"ve-col-11\">A tiny gnome-crafted music box that plays a song you dimly remember from your childhood</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"22\" data-roll-max=\"22\">22</td><td class=\"ve-col-11\">A small wooden statuette of a smug halfling</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"23\" data-roll-max=\"23\">23</td><td class=\"ve-col-11\">A brass orb etched with strange runes</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"24\" data-roll-max=\"24\">24</td><td class=\"ve-col-11\">A multicolored stone disk</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"25\" data-roll-max=\"25\">25</td><td class=\"ve-col-11\">A tiny silver icon of a raven</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"26\" data-roll-max=\"26\">26</td><td class=\"ve-col-11\">A bag containing forty-seven humanoid teeth, one of which is rotten</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"27\" data-roll-max=\"27\">27</td><td class=\"ve-col-11\">A shard of obsidian that always feels warm to the touch</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"28\" data-roll-max=\"28\">28</td><td class=\"ve-col-11\">A dragon's bony talon hanging from a plain leather necklace</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"29\" data-roll-max=\"29\">29</td><td class=\"ve-col-11\">A pair of old socks</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"30\" data-roll-max=\"30\">30</td><td class=\"ve-col-11\">A blank book whose pages refuse to hold ink, chalk, graphite, or any other substance or marking</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"31\" data-roll-max=\"31\">31</td><td class=\"ve-col-11\">A silver badge in the shape of a five-pointed star</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"32\" data-roll-max=\"32\">32</td><td class=\"ve-col-11\">A knife that belonged to a relative</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"33\" data-roll-max=\"33\">33</td><td class=\"ve-col-11\">A glass vial filled with nail clippings</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"34\" data-roll-max=\"34\">34</td><td class=\"ve-col-11\">A rectangular metal device with two tiny metal cups on one end that throws sparks when wet</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"35\" data-roll-max=\"35\">35</td><td class=\"ve-col-11\">A white, sequined glove sized for a human</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"36\" data-roll-max=\"36\">36</td><td class=\"ve-col-11\">A vest with one hundred tiny pockets</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"37\" data-roll-max=\"37\">37</td><td class=\"ve-col-11\">A small, weightless stone block</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"38\" data-roll-max=\"38\">38</td><td class=\"ve-col-11\">A tiny sketch portrait of a goblin</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"39\" data-roll-max=\"39\">39</td><td class=\"ve-col-11\">An empty glass vial that smells of perfume when opened</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"40\" data-roll-max=\"40\">40</td><td class=\"ve-col-11\">A gemstone that looks like a lump of coal when examined by anyone but you</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"41\" data-roll-max=\"41\">41</td><td class=\"ve-col-11\">A scrap of cloth from an old banner</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"42\" data-roll-max=\"42\">42</td><td class=\"ve-col-11\">A rank insignia from a lost legionnaire</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"43\" data-roll-max=\"43\">43</td><td class=\"ve-col-11\">A tiny silver bell without a clapper</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"44\" data-roll-max=\"44\">44</td><td class=\"ve-col-11\">A mechanical canary inside a gnomish lamp</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"45\" data-roll-max=\"45\">45</td><td class=\"ve-col-11\">A tiny chest carved to look like it has numerous feet on the bottom</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"46\" data-roll-max=\"46\">46</td><td class=\"ve-col-11\">A dead @creature[sprite] inside a clear glass bottle</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"47\" data-roll-max=\"47\">47</td><td class=\"ve-col-11\">A metal can that has no opening but sounds as if it is filled with liquid, sand, spiders, or broken glass (your choice)</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"48\" data-roll-max=\"48\">48</td><td class=\"ve-col-11\">A glass orb filled with water, in which swims a clockwork goldfish</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"49\" data-roll-max=\"49\">49</td><td class=\"ve-col-11\">A silver spoon with an 'M' engraved on the handle</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"50\" data-roll-max=\"50\">50</td><td class=\"ve-col-11\">A whistle made from gold-colored wood</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"51\" data-roll-max=\"51\">51</td><td class=\"ve-col-11\">A dead scarab beetle the size of your hand</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"52\" data-roll-max=\"52\">52</td><td class=\"ve-col-11\">Two toy soldiers, one with a missing head </td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"53\" data-roll-max=\"53\">53</td><td class=\"ve-col-11\">A small box filled with different-sized buttons</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"54\" data-roll-max=\"54\">54</td><td class=\"ve-col-11\">A candle that can't be lit</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"55\" data-roll-max=\"55\">55</td><td class=\"ve-col-11\">A tiny cage with no door</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"56\" data-roll-max=\"56\">56</td><td class=\"ve-col-11\">An old key</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"57\" data-roll-max=\"57\">57</td><td class=\"ve-col-11\">An indecipherable treasure map</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"58\" data-roll-max=\"58\">58</td><td class=\"ve-col-11\">A hilt from a broken sword</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"59\" data-roll-max=\"59\">59</td><td class=\"ve-col-11\">A rabbit's foot</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"60\" data-roll-max=\"60\">60</td><td class=\"ve-col-11\">A glass eye</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"61\" data-roll-max=\"61\">61</td><td class=\"ve-col-11\">A cameo carved in the likeness of a hideous person</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"62\" data-roll-max=\"62\">62</td><td class=\"ve-col-11\">A silver skull the size of a coin</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"63\" data-roll-max=\"63\">63</td><td class=\"ve-col-11\">An alabaster mask</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"64\" data-roll-max=\"64\">64</td><td class=\"ve-col-11\">A pyramid of sticky black incense that smells very bad</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"65\" data-roll-max=\"65\">65</td><td class=\"ve-col-11\">A nightcap that, when worn, gives you pleasant dreams</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"66\" data-roll-max=\"66\">66</td><td class=\"ve-col-11\">A single caltrop made from bone</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"67\" data-roll-max=\"67\">67</td><td class=\"ve-col-11\">A gold monocle frame without the lens</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"68\" data-roll-max=\"68\">68</td><td class=\"ve-col-11\">A 1-inch cube, each side painted a different color</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"69\" data-roll-max=\"69\">69</td><td class=\"ve-col-11\">A crystal knob from a door</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"70\" data-roll-max=\"70\">70</td><td class=\"ve-col-11\">A small packet filled with pink dust</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"71\" data-roll-max=\"71\">71</td><td class=\"ve-col-11\">A fragment of a beautiful song, written as musical notes on two pieces of parchment</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"72\" data-roll-max=\"72\">72</td><td class=\"ve-col-11\">A silver teardrop earring made from a real teardrop</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"73\" data-roll-max=\"73\">73</td><td class=\"ve-col-11\">The shell of an egg painted with scenes of human misery in disturbing detail</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"74\" data-roll-max=\"74\">74</td><td class=\"ve-col-11\">A fan that, when unfolded, shows a sleeping cat</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"75\" data-roll-max=\"75\">75</td><td class=\"ve-col-11\">A set of bone pipes</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"76\" data-roll-max=\"76\">76</td><td class=\"ve-col-11\">A four-leaf clover pressed inside a book discussing manners and etiquette</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"77\" data-roll-max=\"77\">77</td><td class=\"ve-col-11\">A sheet of parchment upon which is drawn a complex mechanical contraption</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"78\" data-roll-max=\"78\">78</td><td class=\"ve-col-11\">An ornate scabbard that fits no blade you have found so far</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"79\" data-roll-max=\"79\">79</td><td class=\"ve-col-11\">An invitation to a party where a murder happened</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"80\" data-roll-max=\"80\">80</td><td class=\"ve-col-11\">A bronze pentacle with an etching of a rat's head in its center</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"81\" data-roll-max=\"81\">81</td><td class=\"ve-col-11\">A purple handkerchief embroidered with the name of a powerful @creature[archmage]</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"82\" data-roll-max=\"82\">82</td><td class=\"ve-col-11\">Half of a floorplan for a temple, castle, or some other structure</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"83\" data-roll-max=\"83\">83</td><td class=\"ve-col-11\">A bit of folded cloth that, when unfolded, turns into a stylish cap</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"84\" data-roll-max=\"84\">84</td><td class=\"ve-col-11\">A receipt of deposit at a bank in a far-flung city</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"85\" data-roll-max=\"85\">85</td><td class=\"ve-col-11\">A diary with seven missing pages</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"86\" data-roll-max=\"86\">86</td><td class=\"ve-col-11\">An empty silver snuffbox bearing an inscription on the surface that says \"dreams\"</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"87\" data-roll-max=\"87\">87</td><td class=\"ve-col-11\">An iron holy symbol devoted to an unknown god</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"88\" data-roll-max=\"88\">88</td><td class=\"ve-col-11\">A book that tells the story of a legendary hero's rise and fall, with the last chapter missing</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"89\" data-roll-max=\"89\">89</td><td class=\"ve-col-11\">A vial of dragon blood</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"90\" data-roll-max=\"90\">90</td><td class=\"ve-col-11\">An ancient arrow of elven design</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"91\" data-roll-max=\"91\">91</td><td class=\"ve-col-11\">A needle that never bends</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"92\" data-roll-max=\"92\">92</td><td class=\"ve-col-11\">An ornate brooch of dwarven design</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"93\" data-roll-max=\"93\">93</td><td class=\"ve-col-11\">An empty wine bottle bearing a pretty label that says, \"The Wizard of Wines Winery, Red Dragon Crush, 331422-W\"</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"94\" data-roll-max=\"94\">94</td><td class=\"ve-col-11\">A mosaic tile with a multicolored, glazed surface</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"95\" data-roll-max=\"95\">95</td><td class=\"ve-col-11\">A &amp;Reference[condition=petrified] mouse</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"96\" data-roll-max=\"96\">96</td><td class=\"ve-col-11\">A black pirate flag adorned with a dragon's skull and crossbones</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"97\" data-roll-max=\"97\">97</td><td class=\"ve-col-11\">A tiny mechanical crab or spider that moves about when it's not being observed</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"98\" data-roll-max=\"98\">98</td><td class=\"ve-col-11\">A glass jar containing lard with a label that reads, \"Griffon Grease\"</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"99\" data-roll-max=\"99\">99</td><td class=\"ve-col-11\">A wooden box with a ceramic bottom that holds a living worm with a head on each end of its body</td></tr><tr><td class=\"ve-col-1 ve-text-center\" data-roll-min=\"100\" data-roll-max=\"100\">100</td><td class=\"ve-col-11\">A metal urn containing the ashes of a hero</td></tr></tbody></table></div>",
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
          "identifier": "lucky-charm"
        },
        "img": "icons/commodities/treasure/brooch-crown-gold.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "PHB",
            "hash": "trinket_phb"
          }
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "Kawi1zi0TVxOKzTB",
      "doc": {
        "name": "Card of the Resonant Arcana (The Moon)",
        "type": "equipment",
        "img": "icons/sundries/gaming/rune-card.webp",
        "system": {
          "description": {
            "value": "<p>This rectangular slab of polished black quartz appears to hold a fragment of the night sky within it. While you are attuned to the card, stardust drifts inside the stone to form the illustration of a Major Arcana that resonates with your soul.</p><p data-path-to-node=\"4\">The card has 1 charge. You can expend this charge to use the property of the arcana engraved upon it. The card regains its expended charge daily at dawn.</p><p></p><p><strong>The Moon.</strong> As an action, you can expend the card's charge and target one creature you can see within 30 feet of you. The target must succeed on a Wisdom saving throw against your spell save DC. On a failed save, the creature takes 3d6 psychic damage and is frightened of you until the end of your next turn. On a successful save, the target takes half as much damage and isn't frightened.</p>",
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
            "resArcTheMoon001": {
              "_id": "resArcTheMoon001",
              "type": "utility",
              "name": "Use The Moon (WIS Save — 3d6 Psychic + Frightened)",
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
                "chatFlavor": "As an action, target a creature within 30 ft (Wisdom Save vs your Spell Save DC): on a failure it takes 3d6 Psychic damage and is Frightened until the end of your next turn; on a success it takes half damage and isn't Frightened."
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
            "resonantArcanaKey": "moon"
          }
        }
      }
    },
    {
      "origId": "WDZwIqf3Wg0RZG2h",
      "doc": {
        "name": "Shadow Touched",
        "type": "feat",
        "system": {
          "source": {
            "custom": "",
            "book": "TCE",
            "page": "80",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div><hr /><div>\n\t\t\t\t\n\t\t\t\t\n\t\t\t\t<div class=\"rd__b  rd__b--3\"><p>Your exposure to the Shadowfell's magic has changed you, granting you the following benefits:</p><ul class=\"rd__list\"><li class=\"rd__li \">Increase your Intelligence, Wisdom, or Charisma by 1, to a maximum of 20.</li><li class=\"rd__li \">You learn the @spell[invisibility] spell and one <a href=\"https://5e.tools/spells.html#blankhash,flstlevel:1=1,flstschool:i=1~n=1\">1st-level spell</a> of your choice. The <a href=\"https://5e.tools/spells.html#blankhash,flstlevel:1=1,flstschool:i=1~n=1\">1st-level spell</a> must be from the illusion or necromancy school of magic. You can cast each of these spells without expending a spell slot. Once you cast either of these spells in this way, you can't cast that spell in this way again until you finish a long rest. You can also cast these spells using spell slots you have of the appropriate level. The spells' spellcasting ability is the ability increased by this feat.</li></ul></div>\n\t\t\t</div></div>",
            "chat": ""
          },
          "requirements": "",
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
                "type": "special",
                "value": null,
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
          "identifier": "shadow-touched",
          "enchant": {}
        },
        "img": "icons/magic/death/hand-withered-gray.webp",
        "flags": {
          "plutonium": {
            "page": "feats.html",
            "source": "TCE",
            "hash": "shadow%20touched_tce"
          },
          "dnd5e": {}
        },
        "effects": [],
        "folder": null,
        "sort": 0
      }
    },
    {
      "origId": "JhoqArWUpNFJbSEw",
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
    },
    {
      "origId": "HfSJ8HtKvnbDLlPF",
      "doc": {
        "name": "Specific Map - Caverna",
        "type": "loot",
        "img": "icons/sundry/books/map-rolled-leather-tan.webp",
        "system": {
          "description": {
            "value": "<p>Um mapa específico e focado, como o plano de uma masmorra, castelo ou ruína.</p>",
            "chat": ""
          },
          "weight": {
            "value": 0.1,
            "units": "lb"
          },
          "price": {
            "value": 30,
            "denomination": "gp"
          },
          "quantity": 1,
          "identifier": "specific-map-caverna",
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
      "origId": "bgobxHu49QRyjnEE",
      "doc": {
        "name": "Mapa Syramar - Cópia de Mapa",
        "type": "loot",
        "img": "icons/sundry/books/scroll-bound-white.webp",
        "system": {
          "description": {
            "value": "<p>Uma cópia precisa e detalhada de um mapa existente.</p>",
            "chat": ""
          },
          "weight": {
            "value": 0.1,
            "units": "lb"
          },
          "price": {
            "value": 10,
            "denomination": "gp"
          },
          "quantity": 1,
          "identifier": "mapa-syramar-copia-de-mapa",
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
      "origId": "16ARpuY3A2qE7ZFN",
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
          "quantity": 5,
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
      "origId": "lvbfX4jQmJZ4nC7U",
      "doc": {
        "name": "+1 Rod of the Pact Keeper",
        "type": "equipment",
        "system": {
          "source": {
            "custom": "",
            "book": "DMG'14",
            "page": "197",
            "license": "",
            "rules": "2014",
            "revision": 1
          },
          "description": {
            "value": "<div><i>(requires attunement by a warlock)</i></div>\n\t\t<div class=\"ve-rd__b  ve-rd__b--2\"><p>While holding this rod, you gain a +1 bonus to spell attack rolls and to the saving throw DCs of your warlock spells.</p><p>In addition, you can regain one warlock spell slot as an action while holding the rod. You can't use this property again until you finish a long rest.</p></div>",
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
          "attuned": true,
          "identified": true,
          "equipped": true,
          "rarity": "uncommon",
          "type": {
            "value": "rod",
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
          "identifier": "1-rod-of-the-pact-keeper",
          "unidentified": {
            "description": ""
          },
          "container": null,
          "crew": {
            "value": []
          }
        },
        "img": "icons/commodities/tech/pipe-metal.webp",
        "flags": {
          "plutonium": {
            "page": "items.html",
            "source": "DMG",
            "hash": "%2b1%20rod%20of%20the%20pact%20keeper_dmg"
          }
        },
        "effects": [
          {
            "name": "Spell Attack Bonus (Melee)",
            "img": "icons/commodities/tech/pipe-metal.webp",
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
            "img": "icons/commodities/tech/pipe-metal.webp",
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
            "img": "icons/commodities/tech/pipe-metal.webp",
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
      "origId": "Sug8TgjkAxoR7PAr",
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
    }
  ],
  "abilities": {
    "str": {
      "value": 8,
      "proficient": 0
    },
    "dex": {
      "value": 16,
      "proficient": 0
    },
    "con": {
      "value": 14,
      "proficient": 0
    },
    "int": {
      "value": 10,
      "proficient": 0
    },
    "wis": {
      "value": 10,
      "proficient": 1
    },
    "cha": {
      "value": 18,
      "proficient": 1
    }
  },
  "skills": {
    "dec": 1,
    "his": 1,
    "inv": 1,
    "per": 1,
    "rel": 1
  },
  "spells": [
    {
      "origId": "4PmkRsbfnSdFEL3O",
      "doc": {
        "name": "Eldritch Blast",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "237",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>A beam of crackling energy streaks toward a creature within range. Make a ranged spell attack against the target. On a hit, the target takes [[/damage 1d10 type=force]] damage.</p><p>The spell creates more than one beam when you reach higher levels: two beams at 5th level, three beams at 11th level, and four beams at 17th level. You can direct the beams at the same target or at different ones. Make a separate attack roll for each beam.</p></div>",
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
          "ability": "cha",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 2,
          "sourceItem": "class:warlock",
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
                "ability": "cha",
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
                      "force"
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
          "identifier": "eldritch-blast"
        },
        "img": "icons/magic/light/beam-explosion-pink-purple.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "eldritch%20blast_phb",
            "propDroppable": "spell",
            "parentClassName": "Warlock",
            "parentClassSource": "PHB",
            "parentSubclassName": "The Fathomless",
            "parentSubclassSource": "TCE"
          },
          "tidy5e-sheet": {
            "parentClass": "warlock"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "3ETFu5NyLBfrrTI8",
      "doc": {
        "name": "Friends",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "244",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>For the duration, you have advantage on all Charisma checks directed at one creature of your choice that isn't hostile toward you. When the spell ends, the creature realizes that you used magic to influence its mood and becomes hostile toward you. A creature prone to violence might attack you. Another creature might seek retribution in other ways (at the DM's discretion), depending on the nature of your interaction with it.</p></div>",
            "chat": ""
          },
          "level": 0,
          "school": "enc",
          "properties": [
            "somatic",
            "material",
            "concentration"
          ],
          "materials": {
            "value": "a small amount of makeup applied to the face as this spell is cast",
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
          "sourceItem": "class:warlock",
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
          "identifier": "friends"
        },
        "img": "icons/consumables/drinks/alcohol-beer-mug-yellow.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "friends_phb",
            "propDroppable": "spell",
            "parentClassName": "Warlock",
            "parentClassSource": "PHB",
            "parentSubclassName": "The Fathomless",
            "parentSubclassSource": "TCE"
          },
          "tidy5e-sheet": {
            "parentClass": "warlock"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "8NjVXBGuxjd5gREY",
      "doc": {
        "name": "Shape Water",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "XGE",
            "page": "164",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You choose an area of water that you can see within range and that fits within a 5-foot cube. You manipulate it in one of the following ways:</p><ul class=\"rd__list\"><li class=\"rd__li \">You instantaneously move or otherwise change the flow of the water as you direct, up to 5 feet in any direction. This movement doesn't have enough force to cause damage.</li><li class=\"rd__li \">You cause the water to form into simple shapes and animate at your direction. This change lasts for 1 hour.</li><li class=\"rd__li \">You change the water's color or opacity. The water must be changed in the same way throughout. This change lasts for 1 hour.</li><li class=\"rd__li \">You freeze the water, provided that there are no creatures in it. The water unfreezes in 1 hour.</li></ul><p>If you cast this spell multiple times, you can have no more than two of its non-instantaneous effects active at a time, and you can dismiss such an effect as an action.</p></div>",
            "chat": ""
          },
          "level": 0,
          "school": "trs",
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
              "choice": false
            },
            "template": {
              "units": "ft",
              "type": "cube",
              "size": "5",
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
            "value": "",
            "units": "inst"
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
          "identifier": "shape-water"
        },
        "img": "icons/creatures/fish/fish-marlin-swordfight-blue.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "XGE",
            "hash": "shape%20water_xge",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "WTIxMx7A09wbMCcw",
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
      "origId": "HqAqKsKullSkWSs4",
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
          "identifier": "guidance"
        },
        "img": "icons/skills/ranged/arrow-flying-ornate-gold.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "guidance_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "9NIRqJAr02mwTDmf",
      "doc": {
        "name": "Mending",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "259",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>This spell repairs a single break or tear in an object you touch, such as broken chain link, two halves of a broken key, a torn cloak, or a leaking wineskin. As long as the break or tear is no larger than 1 foot in any dimension, you mend it, leaving no trace of the former damage.</p><p>This spell can physically repair a magic item or construct, but the spell can't restore magic to such an object.</p></div>",
            "chat": ""
          },
          "level": 0,
          "school": "trs",
          "properties": [
            "vocal",
            "somatic",
            "material"
          ],
          "materials": {
            "value": "two lodestones",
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
            "type": "minute",
            "condition": "",
            "value": 1
          },
          "duration": {
            "value": "",
            "units": "inst"
          },
          "ability": "cha",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 2,
          "sourceItem": "class:sorcerer",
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
          "identifier": "mending"
        },
        "img": "icons/skills/trades/textiles-stitching-leather-brown.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "mending_phb",
            "propDroppable": "spell",
            "parentClassName": "Sorcerer",
            "parentClassSource": "PHB",
            "parentSubclassName": "Divine Soul",
            "parentSubclassSource": "XGE"
          },
          "tidy5e-sheet": {
            "parentClass": "sorcerer"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "EcAhT3TzIEDmpqjm",
      "doc": {
        "name": "Message",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "259",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You point your finger toward a creature within range and whisper a message. The target (and only the target) hears the message and can reply in a whisper that only you can hear.</p><p>You can cast this spell through solid objects if you are familiar with the target and know it is beyond the barrier. Magical silence, 1 foot of stone, 1 inch of common metal, a thin sheet of lead, or 3 feet of wood blocks the spell. The spell doesn't have to follow a straight line and can travel freely around corners or through openings.</p></div>",
            "chat": ""
          },
          "level": 0,
          "school": "trs",
          "properties": [
            "vocal",
            "somatic",
            "material"
          ],
          "materials": {
            "value": "a short piece of copper wire",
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
          "ability": "cha",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 2,
          "sourceItem": "class:sorcerer",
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
          "identifier": "message"
        },
        "img": "icons/skills/social/diplomacy-writing-letter.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "message_phb",
            "propDroppable": "spell",
            "parentClassName": "Sorcerer",
            "parentClassSource": "PHB",
            "parentSubclassName": "Divine Soul",
            "parentSubclassSource": "XGE"
          },
          "tidy5e-sheet": {
            "parentClass": "sorcerer"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "nwWgw57LZ1MXG9Cm",
      "doc": {
        "name": "Minor Illusion",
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
            "value": "<div class=\"rd__b  rd__b--3\"><p>You create a sound or an image of an object within range that lasts for the duration. The illusion also ends if you dismiss it as an action or cast this spell again.</p><p>If you create a sound, its volume can range from a whisper to a scream. It can be your voice, someone else's voice, a lion's roar, a beating of drums, or any other sound you choose. The sound continues unabated throughout the duration, or you can make discrete sounds at different times before the spell ends.</p><p>If you create an image of an object—such as a chair, muddy footprints, or a small chest—it must be no larger than a 5-foot cube. The image can't create sound, light, smell, or any other sensory effect. Physical interaction with the image reveals it to be an illusion, because things can pass through it.</p><p>If a creature uses its action to examine the sound or image, the creature can determine that it is an illusion with a successful Intelligence (&amp;Reference[skill=Investigation]) check against your spell save DC. If a creature discerns the illusion for what it is, the illusion becomes faint to the creature.</p></div>",
            "chat": ""
          },
          "level": 0,
          "school": "ill",
          "properties": [
            "somatic",
            "material"
          ],
          "materials": {
            "value": "a bit of fleece",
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
              "type": "cube",
              "size": "5",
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
          "sourceItem": "class:sorcerer",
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
          "identifier": "minor-illusion"
        },
        "img": "icons/magic/perception/eye-winged-pink.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "minor%20illusion_phb",
            "propDroppable": "spell",
            "parentClassName": "Sorcerer",
            "parentClassSource": "PHB",
            "parentSubclassName": "Divine Soul",
            "parentSubclassSource": "XGE"
          },
          "tidy5e-sheet": {
            "parentClass": "sorcerer"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "oYstnUNvnXcYLPom",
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
          "ability": "cha",
          "uses": {
            "max": "",
            "spent": 0,
            "recovery": []
          },
          "method": "spell",
          "prepared": 2,
          "sourceItem": "class:sorcerer",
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
            "parentClassName": "Sorcerer",
            "parentClassSource": "PHB",
            "parentSubclassName": "Divine Soul",
            "parentSubclassSource": "XGE"
          },
          "tidy5e-sheet": {
            "parentClass": "sorcerer"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "6JXa0wYrLJC6Foc1",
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
          "prepared": 2,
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
      "origId": "RDcb8V3dtHUfpXV0",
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
                  "calculation": "cha",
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
          "sourceItem": "race:aasimar-necrotic-shroud"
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
            "sourceId": "Actor.saSGJEUnw3E8rnG8.Item.RDcb8V3dtHUfpXV0",
            "advancementOrigin": "S8IYmv25wljCv0uO.qkKNrplljPYwoIVu"
          },
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "OWYYcTxqDACFqbRY",
      "doc": {
        "name": "Create or Destroy Water",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "229",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You either create or destroy water.</p><div data-roll-name-ancestor=\"Create Water\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">Create Water.</span></span> <p>You create up to 10 gallons of clean water within range in an open container. Alternatively, the water falls as rain in a 30-foot cube within range, extinguishing exposed flames in the area.</p></div><div data-roll-name-ancestor=\"Destroy Water\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"2\"> <span class=\"entry-title-inner\">Destroy Water.</span></span> <p>You destroy up to 10 gallons of water in an open container within range. Alternatively, you destroy fog in a 30-foot cube within range.</p></div></div><div class=\"rd__b  rd__b--3\"><div data-roll-name-ancestor=\"At Higher Levels\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">At Higher Levels.</span></span> <p>When you cast this spell using a spell slot of 2nd level or higher, you create or destroy 10 additional gallons of water, or the size of the cube increases by 5 feet, for each slot level above 1st.</p></div></div>",
            "chat": ""
          },
          "level": 1,
          "school": "trs",
          "properties": [
            "vocal",
            "somatic",
            "material"
          ],
          "materials": {
            "value": "a drop of water if creating water or a few grains of sand if destroying it",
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
              "type": "cube",
              "size": "30",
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
          "identifier": "create-or-destroy-water"
        },
        "img": "icons/consumables/potions/potion-flash-open-blue.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "create%20or%20destroy%20water_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "TBuVzMjmTPFHoO80",
      "doc": {
        "name": "Fog Cloud",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "243",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You create a 20-foot-radius sphere of fog centered on a point within range. The sphere spreads around corners, and its area is &amp;Reference[rule=heavilyobscured]{heavily obscured}. It lasts for the duration or until a wind of moderate or greater speed (at least 10 miles per hour) disperses it.</p></div><div class=\"rd__b  rd__b--3\"><div data-roll-name-ancestor=\"At Higher Levels\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">At Higher Levels.</span></span> <p>When you cast this spell using a spell slot of 2nd level or higher, the radius of the fog increases by 20 feet for each slot level above 1st.</p></div></div>",
            "chat": ""
          },
          "level": 1,
          "school": "con",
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
          "identifier": "fog-cloud"
        },
        "img": "icons/commodities/tech/smoke-spout-blue.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "fog%20cloud_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "AEr2xW0KUpFuUtMH",
      "doc": {
        "name": "Hex",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "251",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You place a curse on a creature that you can see within range. Until the spell ends, you deal an extra [[/damage 1d6 type=necrotic]] damage to the target whenever you hit it with an attack. Also, choose one ability when you cast the spell. The target has disadvantage on ability checks made with the chosen ability.</p><p>If the target drops to 0 hit points before this spell ends, you can use a bonus action on a subsequent turn of yours to curse a new creature.</p><p>A @spell[remove curse] cast on the target ends this spell early.</p></div><div class=\"rd__b  rd__b--3\"><div data-roll-name-ancestor=\"At Higher Levels\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">At Higher Levels.</span></span> <p>When you cast this spell using a spell slot of 3rd or 4th level, you can maintain your @status[concentration] on the spell for up to 8 hours. When you use a spell slot of 5th level or higher, you can maintain your @status[concentration] on the spell for up to 24 hours.</p></div></div>",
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
            "value": "the petrified eye of a newt",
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
            "value": "90",
            "units": "ft"
          },
          "activation": {
            "type": "bonus",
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
          "identifier": "hex"
        },
        "img": "icons/magic/control/voodoo-doll-pain-damage-red.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "hex_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "2g3M9s7Zhk1rGQbc",
      "doc": {
        "name": "Magic Missile",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "257",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>You create three glowing darts of magical force. Each dart hits a creature of your choice that you can see within range. A dart deals [[/damage 1d4 + 1 type=force]] damage to its target. The darts all strike simultaneously, and you can direct them to hit one creature or several.</p></div><div class=\"rd__b  rd__b--3\"><div data-roll-name-ancestor=\"At Higher Levels\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">At Higher Levels.</span></span> <p>When you cast this spell using a spell slot of 2nd level or higher, the spell creates one more dart for each slot level above 1st.</p></div></div>",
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
                    "number": null,
                    "denomination": null,
                    "bonus": "",
                    "types": [
                      "force"
                    ],
                    "custom": {
                      "enabled": true,
                      "formula": "(1d4 + 1) * (2 + @item.level)"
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
          "identifier": "magic-missile"
        },
        "img": "icons/magic/light/projectile-stars-blue.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "magic%20missile_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "6Vm9nHLvZQnkJmEP",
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
          "identifier": "misty-step"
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
          "altarion-aitusa": {}
        },
        "effects": []
      }
    },
    {
      "origId": "tHBRe6Sjw0lmp5e7",
      "doc": {
        "name": "Invisibility",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "254",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>A creature you touch becomes &amp;Reference[condition=invisible] until the spell ends. Anything the target is wearing or carrying is &amp;Reference[condition=invisible] as long as it is on the target's person. The spell ends for a target that attacks or casts a spell.</p></div><div class=\"rd__b  rd__b--3\"><div data-roll-name-ancestor=\"At Higher Levels\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">At Higher Levels.</span></span> <p>When you cast this spell using a spell slot of 3rd level or higher, you can target one additional creature for each slot level above 2nd.</p></div></div>",
            "chat": ""
          },
          "level": 2,
          "school": "ill",
          "properties": [
            "vocal",
            "somatic",
            "material",
            "concentration"
          ],
          "materials": {
            "value": "an eyelash encased in gum arabic",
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
              "effects": [
                {
                  "_id": "TeFxBRKYKIXtg6pS",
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
          "identifier": "invisibility"
        },
        "img": "icons/creatures/reptiles/chameleon-camouflage-green-brown.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "invisibility_phb",
            "propDroppable": "spell"
          },
          "dnd5e": {},
          "altarion-aitusa": {}
        },
        "effects": [
          {
            "name": "Invisibility",
            "origin": "Compendium.dnd5e.spells.Item.1N8dDMMgZ1h1YJ3B",
            "duration": {
              "startTime": null,
              "seconds": 3600,
              "combat": null,
              "rounds": null,
              "turns": null,
              "startRound": null,
              "startTurn": null
            },
            "disabled": false,
            "_id": "TeFxBRKYKIXtg6pS",
            "changes": [],
            "description": "<p>The target becomes Invisible until the spell ends. Anything the target is wearing or carrying is invisible as long as it is on the target's person. The spell ends for a target that attacks or casts a spell.</p>",
            "transfer": false,
            "statuses": [
              "invisible"
            ],
            "flags": {
              "plutonium": {
                "dedupeId": "invisibility"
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
            "img": "icons/creatures/reptiles/chameleon-camouflage-green-brown.webp",
            "type": "base",
            "system": {},
            "sort": 0
          }
        ]
      }
    },
    {
      "origId": "hDIjrZ5LbFu3kqcB",
      "doc": {
        "name": "Inflict Wounds",
        "type": "spell",
        "system": {
          "source": {
            "custom": "",
            "book": "PHB",
            "page": "253",
            "license": "",
            "revision": 1,
            "rules": "2014"
          },
          "description": {
            "value": "<div class=\"rd__b  rd__b--3\"><p>Make a melee spell attack against a creature you can reach. On a hit, the target takes [[/damage 3d10 type=necrotic]] damage.</p></div><div class=\"rd__b  rd__b--3\"><div data-roll-name-ancestor=\"At Higher Levels\" class=\"rd__b  rd__b--3\"><span class=\"rd__h rd__h--3\" data-title-index=\"1\"> <span class=\"entry-title-inner\">At Higher Levels.</span></span> <p>When you cast this spell using a spell slot of 2nd level or higher, the damage increases by [[/damage 1d10]] for each slot level above 1st.</p></div></div>",
            "chat": ""
          },
          "level": 1,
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
              "type": "attack",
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
              "attack": {
                "ability": "",
                "bonus": "",
                "critical": {
                  "threshold": null
                },
                "flat": false,
                "type": {
                  "value": "melee",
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
                    "number": 3,
                    "denomination": 10,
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
          "identifier": "inflict-wounds"
        },
        "img": "icons/magic/control/voodoo-doll-pain-damage-pink.webp",
        "flags": {
          "plutonium": {
            "page": "spells.html",
            "source": "PHB",
            "hash": "inflict%20wounds_phb",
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
