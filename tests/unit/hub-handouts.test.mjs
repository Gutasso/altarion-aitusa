import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeSearchText,
  safeDecodePathSegment,
  extractFolderFromAssetPath,
  resolveJournalFolderPath,
  isHandoutVisibleToUser,
  resolveHandoutFolderName,
  groupAndFilterHandouts
} from "../../scripts/helpers/hub-handouts-logic.js";

test("normalizeSearchText strips diacritics, lowercases, and normalizes whitespace", () => {
  assert.equal(normalizeSearchText("Elnór"), "elnor");
  assert.equal(normalizeSearchText("Poção   de\t\nCura"), "pocao de cura");
  assert.equal(normalizeSearchText("  Água  &  Fogo "), "agua & fogo");
  assert.equal(normalizeSearchText(null), "");
  assert.equal(normalizeSearchText(undefined), "");
  assert.ok(normalizeSearchText("Elnór").includes(normalizeSearchText("elno")));
  assert.ok(normalizeSearchText("Poção").includes(normalizeSearchText("pocao")));
});

test("safeDecodePathSegment decodes URL-encoded segments and handles malformed % safely", () => {
  assert.equal(safeDecodePathSegment("Underwater%20Temple"), "Underwater Temple");
  assert.equal(safeDecodePathSegment("Regi%C3%B5es"), "Regiões");
  assert.equal(safeDecodePathSegment("100%"), "100%");
  assert.equal(safeDecodePathSegment("Room%20100%"), "Room 100%");
  assert.equal(safeDecodePathSegment("Bad%ZZSeq%E0%A4%A"), "Bad%ZZSeq%E0%A4%A");
  assert.equal(safeDecodePathSegment(null), "");
  assert.equal(safeDecodePathSegment(undefined), "");
});

test("extractFolderFromAssetPath extracts dynamic subfolders and returns '' for root files", () => {
  assert.equal(
    extractFolderFromAssetPath("modules/coria-hub/images/Mapas/cidade.webp"),
    "Mapas"
  );
  assert.equal(
    extractFolderFromAssetPath("modules/coria-hub/handouts/Underwater%20Temple/chamber.png"),
    "Underwater Temple"
  );
  assert.equal(
    extractFolderFromAssetPath(
      "https://coriaworkshop.com/modules/coria-hub/images/Regi%C3%B5es/Antiga%20Elnor/mapa.webp?v=2#top"
    ),
    "Regiões / Antiga Elnor"
  );
  assert.equal(
    extractFolderFromAssetPath("modules\\coria-hub\\handouts\\NPCs\\albedo.png"),
    "NPCs"
  );
  // Root files must return empty string
  assert.equal(extractFolderFromAssetPath("modules/coria-hub/images/arquivo.webp"), "");
  assert.equal(extractFolderFromAssetPath("modules/coria-hub/handouts/arquivo.png"), "");
  assert.equal(extractFolderFromAssetPath("arquivo.webp"), "");
  assert.equal(extractFolderFromAssetPath(""), "");
  assert.equal(extractFolderFromAssetPath(null), "");
});

test("resolveJournalFolderPath reads Foundry folder hierarchy dynamically and guards cycles", () => {
  const folders = new Map([
    ["f-root", { id: "f-root", name: "Campanha", folder: null }],
    ["f-sub", { id: "f-sub", name: "Underwater%20Temple", folder: "f-root" }],
    ["f-leaf", { id: "f-leaf", name: "Salas Secretas", folder: "f-sub" }]
  ]);

  assert.equal(
    resolveJournalFolderPath({ folder: "f-leaf" }, folders),
    "Campanha / Underwater Temple / Salas Secretas"
  );
  assert.equal(
    resolveJournalFolderPath({ folder: { id: "f-root", name: "Mapas", folder: null } }),
    "Mapas"
  );
  assert.equal(resolveJournalFolderPath({ folder: null }, folders), "");
  assert.equal(resolveJournalFolderPath(null, folders), "");

  // Circular reference protection
  const fA = { id: "a", name: "LoopA", folder: null };
  const fB = { id: "b", name: "LoopB", folder: fA };
  fA.folder = fB;
  assert.equal(resolveJournalFolderPath({ folder: fB }), "LoopA / LoopB");
});

test("isHandoutVisibleToUser enforces strict GM vs non-GM permissions and excludes _Backup/_Bakcup", () => {
  const gmUser = { id: "gm-1", isGM: true };
  const playerUser = { id: "player-1", isGM: false };

  const hiddenItem = { title: "Segredo", visible: false, ownership: { default: 2 } };
  const gmOnlyItem = { title: "Notas do Mestre", gmOnly: true };
  const secretFlagItem = {
    title: "Carta Oculta",
    flags: { "coria-hub": { hidden: true } }
  };
  const noPermJournal = {
    title: "Diário Privado",
    testUserPermission: () => false
  };
  const limitedJournal = {
    title: "Diário Limitado",
    testUserPermission: (_u, perm) => perm === "LIMITED" || perm === "OBSERVER" ? true : false
  };
  const ownershipZero = {
    title: "Ownership Zero",
    ownership: { default: 0 }
  };
  const ownershipObserver = {
    title: "Ownership Observer",
    ownership: { default: 0, "player-1": 2 }
  };
  const backupRecord = {
    title: "Altarion_Backup",
    ownership: { default: 3 }
  };
  const bakcupRecord = {
    title: "Aitusa_Bakcup",
    ownership: { default: 3 }
  };

  // GM sees hidden/restricted handouts
  assert.equal(isHandoutVisibleToUser(hiddenItem, gmUser), true);
  assert.equal(isHandoutVisibleToUser(gmOnlyItem, gmUser), true);
  assert.equal(isHandoutVisibleToUser(secretFlagItem, gmUser), true);
  assert.equal(isHandoutVisibleToUser(noPermJournal, gmUser), true);
  assert.equal(isHandoutVisibleToUser(ownershipZero, gmUser), true);

  // Players NEVER see hidden/restricted handouts
  assert.equal(isHandoutVisibleToUser(hiddenItem, playerUser), false);
  assert.equal(isHandoutVisibleToUser(gmOnlyItem, playerUser), false);
  assert.equal(isHandoutVisibleToUser(secretFlagItem, playerUser), false);
  assert.equal(isHandoutVisibleToUser(noPermJournal, playerUser), false);
  assert.equal(isHandoutVisibleToUser(ownershipZero, playerUser), false);

  // Players DO see handouts with valid permission
  assert.equal(isHandoutVisibleToUser(limitedJournal, playerUser), true);
  assert.equal(isHandoutVisibleToUser(ownershipObserver, playerUser), true);

  // Backup records are excluded even for GM
  assert.equal(isHandoutVisibleToUser(backupRecord, gmUser), false);
  assert.equal(isHandoutVisibleToUser(bakcupRecord, playerUser), false);
});

test("resolveHandoutFolderName follows priority: explicit -> JournalEntry -> path -> 'Geral'", () => {
  const folders = [{ id: "f1", name: "Pasta Journal", folder: null }];

  // 1. Explicit metadata wins over JournalEntry and path
  assert.equal(
    resolveHandoutFolderName(
      {
        folderName: "Pasta%20Explicita",
        folder: "f1",
        path: "modules/coria-hub/images/Mapas/a.webp"
      },
      { foldersCollection: folders }
    ),
    "Pasta Explicita"
  );

  // 2. JournalEntry folder wins over path
  assert.equal(
    resolveHandoutFolderName(
      {
        documentName: "JournalEntry",
        folder: "f1",
        path: "modules/coria-hub/images/Mapas/a.webp"
      },
      { foldersCollection: folders }
    ),
    "Pasta Journal"
  );

  // 3. Asset path subfolder wins over fallback
  assert.equal(
    resolveHandoutFolderName({
      path: "modules/coria-hub/handouts/Underwater%20Temple/sala.png"
    }),
    "Underwater Temple"
  );

  // 4. Root file / no folder falls back to 'Geral'
  assert.equal(
    resolveHandoutFolderName({
      path: "modules/coria-hub/images/carta.webp"
    }),
    "Geral"
  );
});

test("groupAndFilterHandouts handles dynamic folders, strict search, permissions, and pt-BR sorting", () => {
  const gmUser = { id: "gm", isGM: true };
  const playerUser = { id: "p1", isGM: false };

  const items = [
    {
      id: "1",
      title: "Mapa de Elnór",
      path: "modules/coria-hub/images/Mapas/elnor.webp",
      content: "Texto secreto sobre dragão",
      ownership: { default: 2 }
    },
    {
      id: "2",
      title: "Poção de Cura",
      path: "modules/coria-hub/images/Alquimia/pocao.webp",
      content: "Contém referência a Elnór no corpo",
      ownership: { default: 2 }
    },
    {
      id: "3",
      title: "Altar Submerso",
      path: "modules/coria-hub/handouts/Underwater%20Temple/altar.png",
      ownership: { default: 2 }
    },
    {
      id: "4",
      title: "Guardião do Templo",
      path: "modules/coria-hub/handouts/Underwater%20Temple/guardiao.png",
      ownership: { default: 2 }
    },
    {
      id: "5",
      title: "Plano do Vilão",
      path: "modules/coria-hub/handouts/Segredos%20GM/plano.png",
      gmOnly: true
    },
    {
      id: "6",
      title: "Carta Avulsa",
      path: "modules/coria-hub/images/carta.webp",
      ownership: { default: 2 }
    },
    {
      id: "7",
      title: "Flinn_Backup",
      path: "modules/coria-hub/images/Mapas/flinn_backup.webp",
      ownership: { default: 3 }
    }
  ];

  // Player view without query: omits "Segredos GM" and excludes Flinn_Backup, puts "Geral" last
  const playerAll = groupAndFilterHandouts(items, { user: playerUser });
  assert.deepEqual(
    playerAll.folders.map((f) => f.name),
    ["Alquimia", "Mapas", "Underwater Temple", "Geral"]
  );
  assert.equal(playerAll.totalCount, 5);

  // GM view without query: includes "Segredos GM", still excludes Flinn_Backup
  const gmAll = groupAndFilterHandouts(items, { user: gmUser });
  assert.deepEqual(
    gmAll.folders.map((f) => f.name),
    ["Alquimia", "Mapas", "Segredos GM", "Underwater Temple", "Geral"]
  );
  assert.equal(gmAll.totalCount, 6);

  // Search matching title only ("elno" -> "Mapa de Elnór") MUST ignore body text ("Poção de Cura" has Elnór in content)
  const titleSearch = groupAndFilterHandouts(items, { query: "elno", user: playerUser });
  assert.equal(titleSearch.folders.length, 1);
  assert.equal(titleSearch.folders[0].name, "Mapas");
  assert.deepEqual(
    titleSearch.folders[0].items.map((i) => i.title),
    ["Mapa de Elnór"]
  );

  // Search matching diacritics ("pocao" -> "Poção de Cura")
  const accentSearch = groupAndFilterHandouts(items, { query: "pocao", user: playerUser });
  assert.equal(accentSearch.folders.length, 1);
  assert.equal(accentSearch.folders[0].items[0].title, "Poção de Cura");

  // Search matching folder name ("underwater temple") returns ALL visible items in that folder
  const folderSearch = groupAndFilterHandouts(items, {
    query: "underwater temple",
    user: playerUser
  });
  assert.equal(folderSearch.folders.length, 1);
  assert.equal(folderSearch.folders[0].matchedByFolder, true);
  assert.deepEqual(
    folderSearch.folders[0].items.map((i) => i.title),
    ["Altar Submerso", "Guardião do Templo"]
  );

  // Search for GM-only folder returns 0 results for non-GM player
  const secretSearchPlayer = groupAndFilterHandouts(items, {
    query: "segredos",
    user: playerUser
  });
  assert.equal(secretSearchPlayer.folders.length, 0);
  assert.equal(secretSearchPlayer.totalCount, 0);

  // folderSort overrides alphabetical order, while 'Geral' remains last
  const sortedItems = [
    { id: "a", title: "Item A", folderName: "Zebra", folderSort: 10 },
    { id: "b", title: "Item B", folderName: "Alfa", folderSort: 20 },
    { id: "c", title: "Item C" } // Geral
  ];
  const customSorted = groupAndFilterHandouts(sortedItems, { user: playerUser });
  assert.deepEqual(
    customSorted.folders.map((f) => f.name),
    ["Zebra", "Alfa", "Geral"]
  );
});
