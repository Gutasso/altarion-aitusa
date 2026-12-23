# Regras Permanentes do Projeto — Altarion & Aitusa + Coria Campaign Skill Workshop

Estas regras devem ser seguidas **SEMPRE** em todas as sessões e prompts neste workspace, sem exceção:

## 1. Verificação Obrigatória de Requerimentos da Workshop (`coriaworkshop.com`)
- **ANTES** de começar a executar qualquer prompt enviado pelo usuário:
  - Caso o servidor em nuvem (`https://coriaworkshop.com`) esteja online, execute `node "C:\DUNGEONS AND DRAGONS\Web\altarion-aitusa\scripts\sync-cloud-data.mjs" pull` (se falhar por estar offline, prossiga com o arquivo local).
  - Leia obrigatoriamente o arquivo `C:\DUNGEONS AND DRAGONS\Web\altarion-aitusa\data\requirements.json`.
- Verifique se existe algum requerimento pendente (`prompt` não vazio e `status !== "completed"`).
- Caso existam requerimentos pendentes:
  - Incorpore-os automaticamente ao escopo do pedido atual do usuário (executando tanto o prompt do usuário quanto os requerimentos pendentes registrados na Workshop).
  - Ao concluir cada requerimento, atualize seu `status` para `"completed"` em `C:\DUNGEONS AND DRAGONS\Web\altarion-aitusa\data\requirements.json`, registre uma nota de feedback clara em português descrevendo o que foi entregue, e se o servidor em nuvem estiver online, execute `node "C:\DUNGEONS AND DRAGONS\Web\altarion-aitusa\scripts\sync-cloud-data.mjs" push-requirements` para publicar a atualização na nuvem.

## 2. Versionamento, Commit com Patch Notes e Push Obrigatório do Módulo Foundry (`git push origin main`)
- Sempre que houver qualquer modificação no módulo Foundry VTT (`c:\Users\Gutaum\AppData\Local\FoundryVTT\Data\modules\altarion-aitusa`):
  1. Atualize `version` e `flags.altarion-aitusa.patchId` em `module.json` (padrão de patchId: `Altarion-aitusa_Patch_yymmdd`, usando sufixo `_2`, `_3`, etc. quando houver mais de um patch no mesmo dia; versão crescente compatível com `CoriaModuleUpdater.compareVersions`, ex.: `1.2.yymmdd` ou `1.2.yymmdd.N`).
  2. Execute a validação sintática completa de todos os arquivos JS/CSS/JSON modificados antes de commitar.
  3. **NUNCA** faça stage/commit de arquivos LevelDB de `packs/subclasses/*` alterados automaticamente pelo Foundry.
  4. Faça o commit usando o título no formato `Altarion-aitusa_Patch_yymmdd` (ou `_2`, `_3` no mesmo dia) e corpo com **Patch Notes legíveis em português não-técnico** explicando claramente as novidades e correções para o Mestre e os jogadores.
  5. Execute **imediatamente** `git push origin main` após todo commit.

## 3. Sincronização em Nuvem e Deploy Automático da Workshop no Railway (`coriaworkshop.com`)
- Sempre que houver qualquer alteração no código, assets ou catálogo da Coria Campaign Skill Workshop (`C:\DUNGEONS AND DRAGONS\Web\altarion-aitusa`):
  1. Atualize os cache-busters (`?v=...`) em `public/index.html` e, se houver novos assets/presets em `assets/custom-animations/`, incremente a versão do catálogo em `server/animation-indexer.js` e execute `node "C:\DUNGEONS AND DRAGONS\Web\altarion-aitusa\scripts\build-animation-catalog.mjs"`.
  2. Valide todos os arquivos JS/JSON/CSS modificados antes de commitar.
  3. **NUNCA** faça stage/commit de `.env`, `data/users.json` ou arquivos privados locais fora do controle de versão.
  4. Faça commit com descrição clara e execute **imediatamente** `git push origin main` no repositório `Gutasso/coria-workshop` — acionando automaticamente o redeploy 24/7 no **Railway** para manter `https://coriaworkshop.com` sempre atualizado.
  5. Publique também qualquer atualização de `requirements.json` na nuvem executando `node "C:\DUNGEONS AND DRAGONS\Web\altarion-aitusa\scripts\sync-cloud-data.mjs" push-requirements`.

## 4. Checagem Periódica Automática de Requerimentos (A cada 6 horas)
- Deve existir um agendamento recorrente a cada **6 horas** (`CRON_TZ=America/Sao_Paulo 0 */6 * * *`, automação `Coria Workshop — Checagem de Requerimentos (6h)`) para puxar automaticamente os requerimentos de `https://coriaworkshop.com`, implementar eventuais pedidos pendentes dos jogadores no módulo Foundry e na Workshop, validar tudo, atualizar `requirements.json` na nuvem, e realizar commit + push tanto do módulo Foundry quanto do deploy Railway da Workshop.
- Caso o usuário mencione que o agendamento foi pausado ou precise de ajuste de frequência, mantenha esta regra e a automação alinhadas.

## 5. Escopo Seguro de Módulos
- Nunca modifique arquivos de terceiros (`coria-hub`, `tidy5e-sheet`, `dnd5e`, `JB2A_DnD5e`, `autoanimations-main`, `dnd5e-animations-master` ou core do Foundry VTT). Toda integração deve ser feita exclusivamente dentro de `altarion-aitusa` e `C:\DUNGEONS AND DRAGONS\Web\altarion-aitusa`.

## 6. Preservação de Animações Existentes no Catálogo (`coriaworkshop.com`)
- Ao gerar edições, variações de cor, melhorias ou ajustes a partir de qualquer animação existente no catálogo da `coriaworkshop.com` (`assets/custom-animations/**` e `manifest.json`), **NUNCA sobrescreva a animação original**. Em vez disso, crie sempre uma **animação adicional nova** (novo arquivo + nova entrada no catálogo com nome distinto) contendo as alterações solicitadas pelo usuário, mantendo a original intacta no catálogo.

