# Regras Permanentes do Projeto — Altarion & Aitusa + Coria Campaign Skill Workshop

Estas regras devem ser seguidas **SEMPRE** em todas as sessões e prompts neste workspace, sem exceção:

## 1. Versionamento, Commit com Patch Notes e Push Obrigatório do Módulo Foundry (`git push origin main`)
- Sempre que houver qualquer modificação no módulo Foundry VTT (`altarion-aitusa`):
  1. Atualize `version` e `flags.altarion-aitusa.patchId` em `module.json` (padrão de patchId: `Altarion-aitusa_Patch_yymmdd`, usando sufixo `_2`, `_3`, etc. quando houver mais de um patch no mesmo dia; versão crescente compatível com `CoriaModuleUpdater.compareVersions`, ex.: `1.2.yymmdd` ou `1.2.yymmdd.N`).
  2. Execute a validação sintática completa e os testes (`npm run ci:all`) antes de commitar.
  3. **NUNCA** faça stage/commit de arquivos LevelDB de `packs/subclasses/*` alterados automaticamente pelo Foundry.
  4. Faça o commit usando o título no formato `Altarion-aitusa_Patch_yymmdd` (ou `_2`, `_3` no mesmo dia) e corpo com **Patch Notes legíveis em português não-técnico** explicando claramente as novidades e correções para o Mestre e os jogadores.
  5. Execute **imediatamente** `git push origin main` após todo commit.

## 2. Deploy Automático da Workshop no Railway (`coriaworkshop.com`)
- Sempre que houver qualquer alteração no código, assets ou catálogo da Coria Campaign Skill Workshop (`coria-workshop`):
  1. Atualize os cache-busters (`?v=...`) em `public/index.html` e/ou `public/pedros-lair.html` e, se houver novos assets/presets em `assets/custom-animations/`, incremente a versão do catálogo em `server/animation-indexer.js` e execute `node scripts/build-animation-catalog.mjs`.
  2. Valide todos os arquivos JS/JSON/CSS modificados (`npm run validate:all && npm run test:unit`) antes de commitar.
  3. **NUNCA** faça stage/commit de `.env`, `data/users.json` ou arquivos privados locais fora do controle de versão.
  4. Faça commit com descrição clara e execute **imediatamente** `git push origin main` no repositório `Gutasso/coria-workshop` — acionando automaticamente o redeploy 24/7 no **Railway** para manter `https://coriaworkshop.com` sempre atualizado.
- *(Nota: o antigo fluxo de `data/requirements.json` e checagem periódica de 6h foi aposentado; pedidos dos jogadores e do Mestre são atendidos diretamente via **Pedro Parado** e **Pedro's Lair** em `https://coriaworkshop.com/pedros-lair`.)*

## 3. Escopo Seguro de Módulos
- **Módulos próprios da campanha (editáveis com rigor total de CI/versionamento/Patch Notes):** `altarion-aitusa`, `coria-workshop`, `coria-hub`, `professions-reworked-5e` e quaisquer **novos módulos criados sob `Gutasso/*`** (versionados via Git + sincronizados automaticamente no Foundry da VM).
- **Módulos de terceiros (NUNCA modificar):** `tidy5e-sheet`, `dnd5e`, `JB2A_DnD5e`, `autoanimations-main`, `dnd5e-animations-master` e o core do Foundry VTT. Toda integração com eles deve ser feita exclusivamente dentro dos nossos módulos próprios.

## 4. Preservação de Animações Existentes no Catálogo (`coriaworkshop.com`)
- Ao gerar edições, variações de cor, melhorias ou ajustes a partir de qualquer animação existente no catálogo da `coriaworkshop.com` (`assets/custom-animations/**` e `manifest.json`), **NUNCA sobrescreva a animação original**. Em vez disso, crie sempre uma **animação adicional nova** (novo arquivo + nova entrada no catálogo com nome distinto) contendo as alterações solicitadas pelo usuário, mantendo a original intacta no catálogo.

## 5. Interfaces Limpas, UX Proativa & Integração VFX Workshop → Foundry (Sem Redundância)
- **Zero poluição visual / zero repetição:** Toda interface no Foundry (`altarion-aitusa`) ou na Workshop (`coria-workshop`) deve ser limpa e enxuta — **NUNCA** repetir informações, adicionar avisos irrelevantes ou injetar controles/seletores redundantes (ex.: seletores extras de VFX dentro de diálogos de ataque do Foundry quando a escolha já existe no editor da `coriaworkshop.com`).
- **Workshop como fonte única de animações:** Quando uma animação tem como gatilho apenas o uso comum de uma habilidade/ataque/magia, o bridge automático Workshop → Foundry (`CoriaWorkshopVfx`) deve bastar assim que a animação for plugada no editor da `coriaworkshop.com`. O Pedro Parado **NUNCA** deve perguntar se o jogador quer "colocar no Foundry" para usos padrão; a equipe de engenharia deve **investigar autonomamente** se o disparo já funciona via bridge e **só alterar `altarion-aitusa`** quando houver gatilho especial (ex.: dano de deslocamento do *Arcane Blade*, quebra/recarga da *Arcane Ward*) ou lacuna real de disparo.
- **Pedro Parado objetivo (zero "perguntar por perguntar"):** Inferir do contexto ou decidir defaults sensatos diretamente no relatório (`coria-ticket-spec`, ajustável pelo jogador se desejar); só perguntar o que for realmente essencial/bloqueante.
- **Animações VFX tri-versão realmente distintas e sem clipping:** As 3 versões devem ter direções artísticas/coreográficas claramente distintas entre si, mantendo 100% das partículas, estrelas, sombras e halos dentro da margem segura (`>= 22%`) sem cortes nas bordas do quadro.

## 6. Execução MCP-First (`coria-mcp` v2.0 + `context7`) & Provisionamento Automático (`CoriaAPI`)
- **MCP-First obrigatório (ZERO bash redundante):** Na Oracle VM (`agy` e subagentes), chame **SEMPRE** as ferramentas MCP nativas do servidor `coria` (25 tools: `coria_repos_status`, `coria_foundry_sheets`, `coria_foundry_world_lore`, `coria_foundry_visuals`, `coria_workshop_animations_export`, `coria_animations_search`, `coria_validate_repo`, `coria_foundry_logs`, `coria_foundry_reload_clone`, `coria_visual_qa` nos modos `web` e `foundry-clone`, `coria_github_create_module`, `coria_google_doc_upsert`, `coria_google_sheet_upsert`, `coria_project_*`, `coria_drive_*`, `coria_web_search`, `coria_generate_art`, `coria_health_check`) e do `context7` (`resolve-library-id` / `query-docs`) em vez de scripts shell ad-hoc.
- **Provisionamento automático no Foundry (`CoriaAPI`):** NUNCA peça ao Mestre para baixar `.json` e clicar em "Import Data" manualmente. Registre Itens, Magias, Features, Classes/Subclasses, NPCs/Chefes, Journals, RollTables e Macros via `CoriaAPI.content.register(...)` (`scripts/coria-public-api.js`) e gatilhos customizados via `CoriaAPI.hooks.registerItemUseHandler(...)` (GM ativo único, idempotente, respeita `gmLocked` e ignora `*_Backup`/`*_Bakcup`).
