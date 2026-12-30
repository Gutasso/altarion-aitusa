# Guia Oficial de Direção de Arte, Fluxo e Continuidade VFX em Vídeo — Legend of Coria

Este guia é **leitura obrigatória** para o **Orquestrador**, **VFX Artist (Gemini)**, **VFX Artist (OpenAI)**, **Pedro Parado (Layer 1)** e **`agy` (Oracle VM)** sempre que qualquer jogador ou o Mestre solicitar **animações VFX** para `coriaworkshop.com` e Foundry VTT (`altarion-aitusa`).

---

## 1. Regra das 3 Versões (Produção Tri-Versão GENUINAMENTE DISTINTA + Nunca Sobrescrever)

Sempre que um pedido envolver uma **nova animação VFX em vídeo** (ou variação/melhoria de uma existente):
1. **NUNCA sobrescreva** uma animação existente em `assets/custom-animations/**` ou `manifest.json`. Crie sempre entradas adicionais com nomes/arquivos novos.
2. **Regra padrão — 3 versões VISUALMENTE E COREOGRAFICAMENTE DISTINTAS em `.webm` (VP9 Alfa real):**
   - **PROIBIDO gerar 3 clones quase idênticos!** O propósito de gerar 3 versões é dar **poder de escolha real** ao jogador. Sempre passe `--prompt-sunburst`, `--prompt-nanobanana` e `--prompt-omni` em `scripts/generate-coria-art.mjs` (além dos perfis automáticos `TRI_VERSION_STYLE_PROFILES` do motor) divergindo claramente em **silhueta, textura de energia, composição e ritmo**:
   - **Versão 1 — `Sunburst + Omni` (`-sunburst-omni.webm`, *Direção Cinematográfica, Orgânica & Dramática*):**
     - Keyframe âncora gerado pelo **OpenAI `gpt-image-2.6-sunburst`** com estética pictórica pesada, fumaça/névoa volumétrica densa, alto contraste dramático e brasas intensas → animado em vídeo pelo **`gemini-omni-1.2-flash`** com impacto pesado e dramático.
   - **Versão 2 — `Nano Banana 3 + Omni` (`-nanobanana-omni.webm`, *Direção Arcana, Rúnica & Cristalina*):**
     - Keyframe âncora gerado pelo **Google `gemini-nano-banana-3`** (2K) com runas luminosas intrincadas, facetas prismáticas/cristalinas afiadas, arcos de luz precisos e poeira estelar limpa → animado em vídeo pelo **`gemini-omni-1.2-flash`** com cadência ágil e nítida.
   - **Versão 3 — `Gemini Omni Direto` (`-omni-t2v.webm`, *Direção Cinética, Fluida & Turbilhonante*):**
     - Gerado diretamente em **Text-to-Video pelo `gemini-omni-1.2-flash`** com fitas de plasma em espiral, correntes turbulentas, faíscas elétricas/etéreas e movimento fluido contínuo claramente distinto das Versões 1 e 2 (em ciclos multifase, encadeado automaticamente via `ffmpeg`).
3. **Exceções Oficiais (Gera APENAS 1 Animação em vez de 3):**
   - **Exceção A — Retrabalhar uma animação já existente (`--source-animation <caminho>`):** extrai um frame da própria animação existente (`--source-frame peak|first|last|<seg>`) e executa **Image-to-Video direto no `gemini-omni-1.2-flash`** (`rework-omni`), gerando **apenas 1 nova animação aditiva** (jamais sobrescrevendo a original!).
   - **Exceção B — Jogador enviou uma imagem pronta para animar (`--source-image <caminho>`):** usa a imagem anexada pelo jogador diretamente como frame âncora e executa **Image-to-Video direto no `gemini-omni-1.2-flash`** (`image-to-video-omni`), gerando **apenas 1 animação**!
   - **Exceção C — Jogador pediu explicitamente apenas 1 animação nova (`--single-track <opção>`):** o Pedro Parado **DEVE confirmar antes** qual das 3 opções o jogador quer utilizar (`sunburst-omni`, `nanobanana-omni` ou `omni-t2v`), e a equipe gera **somente essa 1 opção escolhida**!
4. **Sprites/Ícones estáticos (sem vídeo):** quando o pedido for especificamente um **ícone de interface, brasão vetorial ou sprite estático**, use **`gemini-nano-banana-3`** com transparência **RGBA nativa** (`background: "transparent"`) ou **`svg_layering`** (para SVGs em camadas editáveis) + **OpenAI `gpt-image-2.6-sunburst`**.

---

## 1.1 Auto-Adaptação de Novos Fluxos de Animação (Descoberta Automática de Templates)
Se o jogador descrever ou perceber um **fluxo de animação que NÃO se encaixa exatamente** em nenhum dos 7 arquétipos abaixo (ex.: *carga progressiva → detonação*, *transformação Forma A → Forma B*, *corrente de raios com ricochete*, *satélites orbitais disparando projéteis*):
1. **Identifique e modele** o grafo exato de fases e travas de frame (`firstFrameRole` / `lastFrameRole`: `"anchor" | "void_black" | "none"`, `durationSec`, `defaultLoop`, `choreography`).
2. **Execute** o fluxo passando `--archetype <slug-novo> --flow-spec '<JSON das fases>' --save-template --template-label "<Nome do Template>" --template-notes "<Regra de continuidade>"` em `scripts/generate-coria-art.mjs`.
3. O motor salva automaticamente o novo template em **`.agents/vfx-flow-templates.json`** (carregado dinamicamente em runtime) **E** documenta o padrão na **Seção 2.1** deste guia — tornando nossa biblioteca de fluxos **auto-adaptável** para todos os pedidos futuros!

---

## 2. Regras de Fluxo e Continuidade entre Fases (Mapeamento de Arquétipos D&D 5e)

> **Regra técnica crítica do `gemini-omni-1.2-flash`:**
> - Sempre que especificar `last_frame`, a API exige que `first_frame` também seja enviado (interpolação entre 2 keyframes suporta `3s` a `10s`).
> - Para criar uma transição que **nasce do vazio** até um frame alvo, use `first_frame = empty_black_void.png` (`#000000` puro) + `last_frame = anchorFrame`.
> - Para criar uma transição que **dissipa até o vazio**, use `first_frame = anchorFrame` + `last_frame = empty_black_void.png`.
> - Para um **loop infinito perfeito**, passe o **mesmo** `anchorFrame` como `first_frame` **E** `last_frame`.
> - Nunca use tags legadas (`<FIRST_FRAME>`, `<LAST_FRAME>`): amarre os frames em linguagem natural clara pela ordem em `input`.

### Arquétipo A — `persistent_shield_aura` (Ciclo 3 Fases: `intro` → `loop` → `outro`)
**Exemplos:** *Arcane Ward* do Altarion, *Shield of Faith*, *Spirit Guardians*, *Aura Dracônica*, *Barreira Rúnica*.
- **Keyframe Canônico (`anchorFrame`):** estado pleno, estável e brilhante do escudo/aura visto de cima (`top-down`), perfeitamente centralizado com margem segura (`>= 22%`).
- **Fase 1 — `intro` (Ativação / Conjuração, `3s`, `defaultLoop: false`):**
  - `first_frame`: `empty_black_void.png` (`#000000`)
  - `last_frame`: `anchorFrame` (**exatamente igual ao 1º frame do `loop`!**)
  - Movimento: runas e energia arcana convergem organicamente do vazio até estabilizar exatamente no escudo completo do `anchorFrame`.
- **Fase 2 — `loop` (Escudo / Aura Persistente, `4s–6s`, `defaultLoop: true`):**
  - `first_frame`: `anchorFrame`
  - `last_frame`: `anchorFrame` (**1º frame === último frame → loop 100% sem costura!**)
  - Movimento: correntes de energia, partículas e reflexos arcanos fluem e pulsam continuamente mantendo silhueta, raio e centro inalterados.
- **Fase 3 — `outro` (Ruptura / Quebra / Dissipação, `3s`, `defaultLoop: false`):**
  - `first_frame`: `anchorFrame` (**exatamente igual ao último frame do `loop`!**)
  - `last_frame`: `empty_black_void.png` (`#000000`)
  - Movimento: o escudo trinca com luz intensa, estilhaça em fragmentos cristalinos/runas translúcidas e faíscas volumétricas que encolhem e se dissolvem completamente no vazio **bem antes das bordas do quadro**.
- **Continuidade na Versão 3 (`omni-t2v`):**
  1. Gera primeiro o clipe **`loop`** via Text-to-Video;
  2. Extrai via `ffmpeg` o 1º frame exato (`loop_start.png`) e o último frame exato (`loop_end.png`);
  3. Gera **`intro`** com `first_frame = empty_black_void.png` + `last_frame = loop_start.png`;
  4. Gera **`outro`** com `first_frame = loop_end.png` + `last_frame = empty_black_void.png`.

### Arquétipo B — `single_seamless_loop` (Aura / Buff / Halo Contínuo Único)
**Exemplos:** *Shadow Horde Aura*, *Concentração*, *Anel Dracônico*, *Fogo Fátuo*.
- **Fases:** 1 clipe (`loop`, `4s–6s`, `defaultLoop: true`, `channel: "area"`, recorte final `1:1`).
- **Ancoragem:** `first_frame = anchorFrame` + `last_frame = anchorFrame` (Nas versões 1 e 2; na versão 3, movimento cíclico contínuo centrado).

### Arquétipo C — `melee_strike` (Golpe Corpo-a-Corpo / Estocada / Corte)
**Exemplos:** *Ancestral Weapon (Estocada / Corte Vertical)*, *Dark Blade*, *Garra Sombria*.
- **Fases:** 1 clipe (`oneshot`, `3s`, `defaultLoop: false`, `channel: "trail"`, formato final `16:9`).
- **Orientação canônica:** estritamente da **esquerda para a direita (`0°` Oeste → Leste)**, centrado no eixo vertical (`Y = 50%`), mantendo todo o efeito e faíscas dentro de `X = 10%..90%` e `Y = 18%..82%` para rotação automática precisa do atacante ao alvo no Foundry/Workshop sem clipping.
- **Ritmo:** antecipação rápida (`0–15%`) → ápice explosivo do corte/estocada (`15–45%`) → dissipação volumétrica completa em faíscas e névoa (`45–100%`) até o vazio absoluto.
- **Ancoragem:** `first_frame = anchorFrame` (arma/energia energizada pronta no terço esquerdo apontando para a direita) + `last_frame = empty_black_void.png` (garante dissipação 100% limpa sem corte seco!).

### Arquétipo D — `projectile_beam` (Projétil / Raio / Sopro Dracônico / Feixe)
**Exemplos:** *Eldritch Blast*, *Fire Bolt*, *Lightning Bolt*, *Sopro da Aitusa*.
- **Fases:** 1 clipe (`oneshot`, `3s`, `defaultLoop: false`, `channel: "trail"`, formato final `16:9`).
- **Geometria:** origem fixa na esquerda (`~10% X, 50% Y`), feixe/projétil cruzando em linha reta até a direita (`~90% X, 50% Y`), com margem vertical vazia `>= 18%` em cima e embaixo, compatível 1:1 com `stretchTo()` do Foundry Sequencer.
- **Ancoragem:** `first_frame = anchorFrame` (ignição/disparo do feixe da esquerda) + `last_frame = empty_black_void.png`.

### Arquétipo E — `impact_burst` (Explosão / Impacto / Acerto Crítico / Nova)
**Exemplos:** *Divine Smite*, *Fireball*, *Shatter*, *Estilhaço Sombrio*.
- **Fases:** 1 clipe (`oneshot`, `3s`, `defaultLoop: false`, `channel: "area"`, recorte final `1:1`).
- **Geometria:** expansão radial perfeitamente centrada (`50%, 50%`), mantendo 100% da explosão, faíscas, estrelas e sombras dentro da zona segura central (`<= 70%`) com margem vazia `>= 22%` em todas as bordas para nunca cortar em caixa quadrada.
- **Ancoragem:** `first_frame = anchorFrame` (núcleo compacto de ignição no centro) + `last_frame = empty_black_void.png`.

### Arquétipo F — `summon_portal` (Portal / Invocação / Extração de Sombras)
**Exemplos:** *Shadow Extraction* (Kyrion), *Invocação da Aitusa*, *Misty Step*, *Portal Arcano*.
- **Modo 1 fase (`oneshot`, `4s`):** portal abre → pilar/vórtice irrompe dentro da zona segura → fecha completamente até `empty_black_void.png`.
- **Modo 3 fases (`--phases intro,loop,outro`):** mesma trava matemática de continuidade do `persistent_shield_aura` (`intro` abre até `anchorFrame`, `loop` gira sem costura, `outro` fecha até vazio).

### Arquétipo G — `buff_cast` (Conjuração / Cura / Benção Sobre o Token)
**Exemplos:** *Cure Wounds*, *Bless*, *Haste*, *Hex*, *Aura de Proteção*.
- **Fases:** 1 clipe (`oneshot`, `3s`, `defaultLoop: false`, `channel: "area"`, recorte final `1:1`).
- **Geometria:** vista top-down centrada (`50%, 50%`), anéis rúnicos e partículas volumétricas ascendendo dentro da zona segura (`>= 22%` de margem vazia) e se dissolvendo suavemente até `empty_black_void.png`.

---

## 3. Mandamentos de Direção de Arte para Vídeo VFX (Zero Polígonos Chapados & Zero Clipping!)

1. **PROIBIDO geometria chapada:** NUNCA adicionar ou solicitar formas geométricas simples com cor chapada/sólida (triângulos lisos, círculos opacos chapados, setas vetoriais sem textura, traços cartoon ou estilo "Paint").
2. **Textura volumétrica obrigatória:** Toda magia/efeito deve ter **volume cinematográfico**, iluminação aditiva suave, filamentos de plasma/névoa translúcida, brasas/centelhas micro-detalhadas, variação orgânica de brilho e bordas esfumadas naturalmente.
3. **Fundo preto absoluto (`#000000`) para geração de vídeo:**
   - Prompts de vídeo VFX e seus keyframes para Omni DEVEM usar fundo **100% preto sólido absoluto (`#000000` pure pitch-black void)** — sem chão, sem pedra, sem cenário, sem sombras projetadas no chão, sem personagens, sem mãos, sem rostos, sem texto, sem bordas e sem molduras.
   - O pós-processamento `ffmpeg` converte o preto absoluto em transparência alfa suave (**Screen-to-Alpha com un-premultiply** + **fade alfa perimetral anti-clipping**), eliminando completamente bordas escuras, halos serrilhados e cortes retos nas bordas sobre qualquer mapa de batalha!
4. **Câmera 100% travada (`Locked Static Camera`):**
   - Sempre incluir `"Single unbroken continuous shot, strictly locked static camera, zero camera movement, zero pan, zero zoom, zero scene cuts, no audio"`.
5. **ZERO Clipping nas Bordas — Margem Segura Obrigatória (`>= 22%` em `area`, `>= 18%` vertical em `trail`):**
   - **NENHUMA** partícula, estrela, sombra, estilhaço, fumaça ou halo de brilho pode voar para fora da área visível ou ser cortado reto nos limites do quadro! Toda partícula que se afasta do centro DEVE encolher e desaparecer em `#000000` antes de alcançar os 20% externos do frame.
   - Para efeitos `area` (quadrados `1:1` no Foundry): o keyframe `1:1` recebe padding `#000000` generoso (`marginRatio: 0.12`) ao ser centralizado em `1280x720` antes de ir ao `gemini-omni-1.2-flash`, e o pós-processamento aplica crop central quadrado (`512x512`) com **máscara radial de suavização alfa nas bordas** (inner 84% intacto, fade suave a 0 nas bordas/cantos).
   - Para efeitos `trail` (ataques/projéteis horizontais): o keyframe recebe padding `#000000` (`marginRatio: 0.08`) e o vídeo final (`960x540`, Oeste → Leste) recebe suavização alfa nas 4 bordas para garantir zero cortes retos.
6. **Personalidade visual dos personagens:** consulte sempre `.agents/CHARACTER_VISUAL_LORE.md` antes de escolher paleta e estilo:
   - **Altarion:** violeta-arcano luminoso, magenta-estelar, branco-azulado cristalino e detalhes dourados finos (nunca roxo lamacento nem formas chapadas).
   - **Aitusa:** safira estelar, azul-elétrico incandescente e cristais prismáticos violeta.
   - **Kyrion:** preto abissal, cinza-fumaça etérea e violeta-necro incandescente (estilo *Solo Leveling* / *Shadow Horde*, alto contraste e "aura farming" imponente).
   - **Flinn:** dourado-arcano, azul-celeste profético (Divinação/Portent) e faíscas cintilantes elegantes.
   - **Parva:** energia sombria/eldritch da Praga Arcana (âmbar-corrompido, púrpura profundo e névoa escura etérea).

---

## 4. Integração Workshop → Foundry (Sem Perguntas Redundantes e Sem Poluição Visual)

1. **A `coriaworkshop.com` é a fonte única de escolha de animações:** uma vez gerada e disponibilizada no catálogo, basta plugar a animação no editor da `coriaworkshop.com` para que o bridge `CoriaWorkshopVfx` a reproduza automaticamente no Foundry ao usar a habilidade, ataque ou magia.
2. **Pedro Parado (Layer 1):** **NUNCA** perguntar ao jogador se ele quer "já colocar no Foundry" quando o gatilho for apenas o uso normal da habilidade.
3. **Investigação Autônoma pela Engenharia:** os agentes (`orchestrator`, `script-executor`, `vfx-artist`, `agy`) devem verificar autonomamente se o disparo daquela habilidade/criatura já passa pelo bridge `CoriaWorkshopVfx`:
   - **Uso padrão já coberto pelo bridge:** entregue apenas os assets/catálogo em `coria-workshop` — **não** modifique `altarion-aitusa` sem necessidade.
   - **Gatilho especial ou lacuna real de disparo:** modifique `altarion-aitusa` **somente** quando houver gatilho especial não-padrão (ex.: deslocamento do *Arcane Blade*, quebra a 0 PV ou recarga da *Arcane Ward*, reação/estado condicional) ou para corrigir uma lacuna técnica que impedia a animação plugada na Workshop de disparar no Foundry.
4. **Zero Poluição em Janelas do Foundry:** **NUNCA** adicione seletores/dropdowns extras de variante VFX ou avisos redundantes dentro de diálogos de ataque ou fichas do Foundry.
