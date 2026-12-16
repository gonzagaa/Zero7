# Zero7 — home estática

Landing page estática servida em `https://zero7.com.br/home/`. A raiz deste
repositório **é** a pasta `/home/` no servidor: o `.htaccess` daqui vira
`/home/.htaccess`, e o redirecionamento de `/` mora na raiz do documento, fora
deste projeto.

Não há build. O HTML, o CSS e o JS são servidos como estão. O que existe de
ferramenta serve para **medir** e para **preparar mídia**, nunca para gerar a
página.

## Contexto obrigatório

Antes de mexer em qualquer coisa, leia **[AUDITORIA-CONTEXTO.md](AUDITORIA-CONTEXTO.md)**.
Ele traz o histórico das fases, o que já está decidido, o que não pode ser
tocado e as **regras invioláveis** (texto visível, tracking, checkout, contador
da tarja, campanha, otimização de mídia).

## Cache busting

Todo CSS e JS carrega com `?v=<string>`. A string aparece em três lugares e os
três giram juntos quando CSS ou JS muda:

- o `<link>` e as `<script>` do `index.html`
- cada `@import` do `css/index.css`
- as 10 páginas satélite (`pedido-registrado/*`, `cert/`)

E ainda nas fontes: os 7 `src` do `@font-face` no fim do `css/index.css` e os 4
`<link rel="preload">` de cada página. Essas duas pontas precisam bater byte a
byte — se não baterem, o navegador baixa a fonte duas vezes.

São ~121 ocorrências. O `.htaccess` manda o navegador guardar CSS e JS por um
ano (`immutable`) confiando nesse `?v=`: **sem girar, produção continua
servindo a versão antiga.** O `npm run stamp` do `package.json` está quebrado
(`tools/` não existe no repositório) — o carimbo é manual.

## Ferramentas de desenvolvimento

```bash
npm install
```

Instala as devDependencies. Nenhuma é usada em produção:

| pacote | para quê |
|---|---|
| `playwright` | o harness de medição em `scripts/` — retrato de layout, CLS, a11y, peso da página |
| `sharp` | preparar imagem: reexportar em AVIF, gerar poster, montar recortes de comparação |
| `ffmpeg-static` + `ffprobe-static` | sondar os vídeos (codec, bitrate, duração) e extrair o quadro do poster |

`sharp`, `ffmpeg-static` e `ffprobe-static` trazem binário próprio — ficam como
dependência declarada de propósito, para ninguém precisar instalar ffmpeg à mão
nem descobrir na marra qual versão foi usada.

## Bibliotecas de terceiro hospedadas aqui

Ficam em `vendor/`, com a versão no caminho — não carregam `?v=` e não entram
no giro de cache, porque o caminho já muda quando a versão muda. Não edite
nada dentro de `vendor/`: para atualizar, baixe a versão nova numa pasta nova
e troque a referência nas 11 páginas.

| pasta | versão | licença | de onde veio |
|---|---|---|---|
| `vendor/swiper-11.2.10/` | 11.2.10 | MIT | `cdn.jsdelivr.net/npm/swiper@11` |
| `vendor/aos-2.3.1/` | 2.3.1 | MIT | `unpkg.com/aos@2.3.1` |

As duas licenças MIT estão no `LICENSE` de cada pasta, como o MIT exige. A
versão do Swiper veio de `swiper@11`, que é major flutuante: 11.2.10 é o que o
CDN servia no dia em que foi baixado, ou seja, congelar nela não muda nada do
que já estava no ar — só para de seguir atualizações silenciosas.

Ainda vêm de CDN: jQuery (code.jquery.com), Lenis e Ionicons (unpkg.com) e
GSAP + countUp (cdnjs.cloudflare.com). As fontes são servidas de `css/fonts/`
(WOFF2, sem subconjunto) — ver a fase 20 do `AUDITORIA-CONTEXTO.md`.

## Como alterar o site

1. Edite `css/`, `script/` ou `index.html` NESTA pasta (a única de trabalho).
2. `npm run build` — regenera `dist/`, o crítico embutido e os `.hero.woff2` (e leva nav, contato e rodapé para as páginas de obrigado).
3. `npm run check` — tem que sair verde (build determinístico + nada fora do commit).
4. Commit e push (`master` → github.com/gonzagaa/Zero7).
5. Sincronize no painel do TurboCloud.
6. `node scripts/producao.mjs https://zero7.com.br/home/` — a verificação pós-deploy.

## Pixel 553 (Meta) — no código, não no GTM

Desde dez/2026 o pixel **553722946901869** é instalado por `script/metaPixel553.js`,
incluído nas 13 páginas (home, as 9 de obrigado, regulamento, política e cert).
Ele manda o PageView pelo navegador (`trackSingle`) e pela API própria
(`backend-api-zero7.vercel.app/api/send-event`) com o **mesmo event_id**: o Meta
deduplica os dois. Na home o pixel do navegador entra na primeira interação, junto
com o GTM (`data-quando="interacao"`); a API sai no carregamento.

- O pixel **757410515694979** continua só no GTM (a tag do modelo "Facebook Pixel").
- No GTM, a tag de HTML personalizado que faz `fbq('init','553…')` +
  `fbq('track','PageView')` em Todas as páginas tem que ter um **acionador de
  bloqueio para o /home/** (Page Path começa com `/home/`). Não pause a tag: o mesmo
  contêiner roda nas páginas do WordPress, que continuam dependendo dela. Sem o
  bloqueio, aqui o 553 recebe PageView duplicado e o 757 volta a receber dois por
  visita (o `track` sem `Single` manda para todo pixel iniciado na página).
- Nunca use `fbq('track', …)` no site: com dois pixels na página, use
  `fbq('trackSingle', '<id>', …)`.
- A API manda para o pixel da variável `FACEBOOK_PIXEL_ID` na Vercel, que tem de
  ser o 553.

## Como atualizar o regulamento

1. Edite só o texto em `regulamento/conteudo.html` (inclusive a data em `<time datetime>`); o layout fica em `regulamento/index.html`.
2. `npm run build:critico` e `npm run check`.
3. `node scripts/regulamento-fidelidade.mjs` — tem que acusar exatamente a mudança aprovada, nada além.
4. Confirmada, grave o texto como o novo aprovado: `node scripts/regulamento-fidelidade.mjs --gravar-referencia --da-pagina`, e commite os dois juntos.

A Política de Privacidade (`politica-de-privacidade/`, servida em `/home/politica-de-privacidade/`) segue os mesmos quatro passos, com o texto em `politica-de-privacidade/conteudo.html` e a sonda com `--alvo politica` (referência em `medidas/politica-referencia.txt`).

## Como trocar a tarja em vídeo

1. Crie a pasta da campanha: `desktop.mp4` (3160×126), `mobile.mp4` (2080×284), 15 s, sem áudio, e `campanha.json` com `{ "slug": "nome-novo", "fim": "AAAA-MM-DD" }` (slug nunca repetido; `fim` opcional). Para trocar também o cupom da seção de planos, acrescente `"cupom": { "titulo": "…", "subtitulo": "==Destaque== e **negrito**\nsegunda linha", "cor": "#RRGGBB" }` (`cor` opcional; no máximo 2 destaques). Dentro de `cupom`, `"info": { "rotulo", "titulo", "texto", "nota", "fim" }` (opcional) põe um botão abaixo do cupom que abre um popup explicando a campanha; `texto` aceita `**negrito**` e `
` (parágrafo), `nota` é texto puro e opcional, e `fim` (opcional; data, hora e fuso, ex. `2026-12-14T23:59:59-03:00`) faz botão e popup sumirem sozinhos — sem ele, nenhuma data vai para o HTML e o botão sai por commit. `"codigo": "NATALZERO7"` (opcional, dentro de `cupom`; dez/2026) põe abaixo do subtítulo o widget "Use o cupom no checkout:" + código + botão "Copiar" (igual ao da LP do Natal); com ele, o subtítulo não pode repetir o código, e o código tem que ser o mesmo de `publico.cupom_codigo`. Sem o bloco, o cupom fica como está. `"planos": { "quantidade": 2 }` (opcional; dez/2026, oferta "compre um, ganhe outro") põe nos 8 cards, abaixo do "ou R$ Y à vista", o selo "Você leva 2 planos. Cada um sai por R$ Z", com Z = à vista ÷ 2 cortando os centavos (como a LP: 761,75 → 380,87), calculado do `planos.json`; sem o campo, a próxima ingestão tira os selos e o card volta exatamente ao de antes. O `npm run check` trava se o valor do selo não bater com o `planos.json` (`scripts/lib/planos-leva.mjs`). O bloco `publico` (obrigatório) traz os termos da campanha e gera o `/home/campanha-atual.json` — ver "campanha-atual.json" abaixo.
2. `npm run tarja -- <pasta>` (com `--contador` para aplicar os prazos do `fim`): valida, encoda, troca o `index.html`, roda build, check e a prova, e deixa tudo no stage. Se algo falhar, ele aborta e explica. `--regua-troca N` (1 < N ≤ 2) amplia só nessa rodada a régua de 1% da troca pôster → vídeo; use apenas nos casos da regra 26 do AUDITORIA.
3. No `script/planos.json`, atualize os parâmetros de UTM de `config.paginaDosPlanos` iguais aos do link do suporte; o destino continua `/home/` com a âncora dos planos. É o endereço que o robô de suporte manda a quem quer comprar (contrato com o robô: estrutura e URL do planos.json não mudam sem avisar o Gustavo). O `npm run check` confere formato, destino, âncora e o padrão `AAAA-MM-slug` da `utm_campaign`, mas não se o valor é o do suporte da campanha.
4. Commit e push.
5. TurboCloud: sincronize e faça o purge; depois `node scripts/producao.mjs https://zero7.com.br/home/`.

## campanha-atual.json (termos da campanha no ar)

`/home/campanha-atual.json` diz, para quem lê por código (o robô de suporte),
qual campanha está no ar e em que termos. É **gerado, nunca editado à mão**
(regra 30 do AUDITORIA): o campo `integridade` denuncia edição, e o
`npm run check` reprova.

**Como gerar:**

- `npm run tarja -- <pasta>` gera junto com a tarja (passo 3) a partir do
  bloco `publico` do `campanha.json`, que é obrigatório.
- `npm run campanha -- <pasta>` regenera só ele, sem reencodar a tarja. Use
  quando uma condição vencer, ou quando os termos mudarem sem tarja nova.
- `npm run campanha -- --encerrar` grava "nenhuma campanha ativa". O arquivo
  nunca some e nunca fica com a campanha anterior.

**O que o `npm run check` confere:** que ele existe, não foi editado à mão,
é da campanha cuja tarja está no `index.html`, traz o cupom e os textos que
estão no site, e bate com o `planos.json` (modo ativo, planos e desconto). E
reprova quando a campanha ou alguma condição **já venceu**: aí é preciso
regenerar, e a condição vencida sai do arquivo.

**O bloco `publico` no `campanha.json`** (datas sempre com hora e fuso):

```json
"publico": {
  "inicio": "2026-12-01T00:00:00-03:00",
  "fim": "2026-12-31T23:59:59-03:00",
  "desconto_anunciado": "75% OFF",
  "cupom_codigo": null,
  "tarja": ["DESAFIO TRADER PERFEITO", "GARANTA O SEU PLANO COM 75% DE DESCONTO E COMECE A PARTICIPAR."],
  "desconto": { "modo": "60dias", "planos": ["trainee", "junior", "…"], "de": "oldPrice", "por": "avista" },
  "condicoes": [
    { "id": "desconto-75-off", "inicio": "…", "fim": "…", "texto": ["75% OFF", "GARANTA O SEU PLANO COM 75% DE DESCONTO E COMECE A PARTICIPAR."] },
    { "id": "desafio-trader-perfeito", "inicio": "…", "fim": "…", "texto_de": "cupom.info" }
  ]
}
```

- `desconto_anunciado`: o texto do site. A geração aborta se ele não for o
  desconto praticado no `planos.json` (`de` × `por`) em todos os `planos`.
- `tarja`: os textos da arte da tarja (estão no vídeo, não no HTML).
- `prazo` (opcional): `{ "informar_ao_cliente": false }` para campanha que não comunica prazo — com ele, `inicio`/`fim` (da campanha e das condições) são recusados. Sem prazo, o arquivo não vence: sai por `--encerrar`, por commit.
- `condicoes[].texto`: textos **literais** do site; `texto_de: "cupom.info"`
  puxa o texto e a nota do popup do cupom. `id` fixo, em minúsculas e hífen.

**O arquivo gerado** (schema 2, dez/2026 — o 1 tinha `inicio`/`fim` obrigatórios e não tinha `prazo`):

| campo | o quê |
|---|---|
| `schema` | versão do formato (2) |
| `gerado_em` | data e hora da geração, com fuso |
| `ativa` / `estado` | `true` / `"campanha ativa"`, ou `false` / `"nenhuma campanha ativa"` (e `campanha: null`) |
| `campanha.slug`, `nome`, `fuso` | a campanha; `fuso` = `America/Sao_Paulo` |
| `campanha.inicio`, `campanha.fim` | **opcionais**: só existem se a campanha comunica prazo |
| `campanha.prazo` | `{ "informar_ao_cliente": true }`, ou `{ "informar_ao_cliente": false, "instrucao": "Não informe ao cliente o prazo da oferta." }` quando a campanha não comunica prazo (vem de `publico.prazo`; aí NENHUMA data entra no arquivo, nem nas condições) |
| `campanha.desconto_anunciado` | o texto do site (`"75% OFF"`) |
| `campanha.tarja.textos`, `campanha.cupom.titulo`/`subtitulo` | os textos da tarja e do cupom |
| `campanha.cupom.codigo` | o código do cupom, ou `null` quando não há (o desconto já está no preço do `planos.json`); vem de `publico.cupom_codigo` |
| `campanha.precos` | `url` do `planos.json`, `modo`, `planos` (ids que entram) e `campo_de`/`campo_por` (os campos a comparar). **Nenhum preço** no arquivo |
| `campanha.condicoes[]` | `id`, `inicio`, `fim`, `texto` (lista literal) e, se houver, `observacao` |
| `integridade` | `sha256` do resto do arquivo |

No ar: `Cache-Control: public, max-age=300` e CORS de leitura
(`Access-Control-Allow-Origin: *`, só GET/HEAD/OPTIONS), pelo `.htaccess`.
Só entra o que já está no site: nada de MARGEM, limiteAlta, regra interna ou
contato privado.

## Tirar a oferta do ar (entre campanhas)

Preços, checkouts e o `planos.json` ficam como estão. Sai só a comunicação
da oferta (feito assim em 04/12/2026):

1. **Tarja e contador:** o bloco `.tarjaImage` vai para dentro de
   `<template id="tarja-desligada">` no `index.html`, e a nav perde a classe
   `activeCountdown` (regra 17: as duas coisas juntas). Conteúdo de template
   não é renderizado, não baixa imagem nem vídeo e não existe para os scripts:
   o contador sai sem `#countdownPromo`, o `tarjaVideo.js` sem o vídeo e a
   Central de Ajuda soma zero de tarja. Não dá para COMENTAR o bloco: ele tem
   comentários dentro, e o primeiro `-->` fecharia o comentário de fora.
2. **Cupom do `#plan`** (com o botão e o popup "info"): fica vazio entre
   `<!-- cupom:inicio -->` e `<!-- cupom:fim -->` (`trocarCupom(html, '')`
   de `scripts/lib/cupom.mjs`; não à mão).
3. **`campanha-atual.json`:** `npm run campanha -- --encerrar` ("nenhuma
   campanha ativa").
4. `npm run build:critico` (a primeira dobra muda sem a tarja) e
   `npm run check`.

**Religar:** o `npm run tarja -- <pasta>` da campanha nova faz sozinho — tira
o `<template>`, volta a classe da nav (`religarTarja` em
`scripts/lib/tarja.mjs`), injeta o cupom do `campanha.json` e gera o
`campanha-atual.json`.

## Publicação: o que vai para o ar

**Leia antes de publicar.** Desde 06/10/2026 (regra 25 do AUDITORIA) o
TurboCloud publica ESTE repositório: a raiz daqui vira `/home/` no servidor,
e **tudo o que está commitado em `master` vai para o ar** na próxima
sincronização. Não existe filtro de "o que sobe": o filtro é o que entra no
commit.

O fluxo:

1. Editar nesta pasta → `npm run build` → `npm run check` (verde).
2. Commit e push (`master` → github.com/gonzagaa/Zero7). Push NÃO muda o
   site.
3. Sincronizar no painel do TurboCloud e fazer o purge. É aqui que o site
   muda.
4. `node scripts/producao.mjs https://zero7.com.br/home/`.

**`script/planos.json` é o painel de campanha** (preços, checkouts, modo
ativo). Quem gere campanha edita, e ele vai para o ar como qualquer arquivo
commitado (medido em 01/12/2026: o do ar é idêntico ao do repo). Antes de
sincronizar, se houver chance de alguém ter mexido direto no servidor,
compare o do ar com o do repo (`curl` + diff) — a sincronização publica o
do repo.

**O que fica fora do ar, e como:**

| o quê | como |
|---|---|
| `node_modules/`, `shots/`, `deploy/`, `medidas/*.json`, `medidas/retrato-*`, `.env*`, `handoff/` | `.gitignore`: nunca entram no commit |
| qualquer `.md` (AUDITORIA, README, CLAUDE), `scripts/`, `medidas/`, `shots/`, `backend/`, `.vscode/`, `.git/`, `package*.json`, `comparacao*.html`, `dist/manifest.json`, `conteudo.html` das secundárias, `.githooks/`, `.gitignore`, `.gitattributes`, `.env*` | estão no repo (ou podem estar), mas o `.htaccess` responde 404 |
| `.htaccess` | 403 do próprio servidor |

O `.htaccess` é a rede de segurança: arquivo commitado que não casa com
nenhum padrão dele fica PÚBLICO. Arquivo novo de ferramenta (sonda, log,
rascunho) não se commita; se precisar commitar, confira que ele cai num
padrão do `.htaccess`.

`.githooks/` e `.gitattributes` respondiam 200 até 01/12/2026 e entraram
no `.htaccess`. Ficam no ar, de propósito, `robots.txt` e `sitemap.xml`:
não valem em `/home/` (robots só é lido na raiz do domínio, e o sitemap não
está declarado em lugar nenhum), mas não fazem mal.

**Contrato com o robô de suporte (dez/2026):** ele lê do ar
`/home/script/planos.json`, `/home/regulamento/` e a central de ajuda. URL e
estrutura desses arquivos não mudam sem avisar o Gustavo antes.

O `scripts/deploy-pacote.mjs` é do tempo da publicação manual (zip montado
à mão e enviado ao servidor). Ele continua montando o zip e sondando o que
entrou, e serve de plano B para um envio manual — mas ATENÇÃO: ele deixa o
`planos.json` de fora por regra antiga; num envio manual, o `planos.json`
do servidor é o que fica valendo.

Depois de sincronizar, conferir no ar (o `producao.mjs` cobre o resto):

```
/home/                             200, carrossel de planos e animações funcionando
/home/script/planos.json           200, igual ao do repo
/home/vendor/aos-2.3.1/aos.js      200
/home/script/global.js             200
/home/AUDITORIA-CONTEXTO.md        404
/home/scripts/retrato.mjs          404
```

## Build (bundle + minify)

`npm run build` concatena os 36 CSS na ordem dos `<link>` para
`dist/home.<hash8>.css` e minifica cada JS nosso para
`dist/script/<nome>.<hash8>.js` (sem concatenar JS: escopos de topo
colidiriam, e 4selet/blackPlanos têm lógica protegida), reescrevendo só o
`index.html`. O hash é do conteúdo: mudou, muda a URL — por isso dist/ não
usa `?v=`. **A fonte é `css/` e `script/`; ninguém edita `dist/`.**
`npm run watch` reconstrói a cada mudança (com Live Server, a edição aparece
na hora). `npm run check` = rebuild + `git diff --exit-code`: falha se o
`dist/` commitado estiver desatualizado. Sempre commitar `dist/` +
`index.html` juntos (a hospedagem não roda build). `cert/` e
`pedido-registrado/*` ficam fora, nos arquivos soltos com `?v=` — mas
nas páginas de obrigado o build copia da home a nav, o `#contato` e o
rodapé (marcadores `<!-- build:x -->`, regra 28): mudou esses blocos na
home, commite também `pedido-registrado/`.

A **página 404 do domínio** (`404/index.html`, servida em `/home/404/` e,
pelo `ErrorDocument` do `.htaccess` da RAIZ — fora deste repo —, em
qualquer endereço que não existe) também passa pelo build: ele preenche o
CSS da home (com hash), a nav e o rodapé com caminhos ABSOLUTOS (`/home/…`),
porque a página aparece em qualquer profundidade de URL, e lança se achar
caminho relativo ou rastreamento (regra 32). A dobra é solta:
`404/dobra.css` e `404/dobra.js` com `?v=` próprio (`e4-…`). Mudou nav ou
rodapé da home: commite também `404/`. Sem GTM, Pixel, Hotjar, RD, Zendesk
nem Merlin, por decisão; `noindex`, fora do sitemap e do llms.txt.

O CSS crítico (acima da dobra, extraído nas duas viewports do protocolo por
`scripts/critico.mjs`) vai inline no `<head>`; o bundle completo carrega com
`preload` + `onload` e `<noscript>` de reserva. O `critico.css` é commitado
e amarrado ao hash do bundle: mudou CSS de cima da dobra, rode
`npm run build:critico` — o `check` falha se o crítico estiver de outro
bundle.

## Harness de medição

Os scripts em `scripts/` rodam a página num Chromium headless, com movimento
reduzido, para a medição ser determinística. Os principais:

```bash
node scripts/retrato.mjs tirar <rótulo> [largura]     # grava o retrato
node scripts/retrato.mjs comparar <a> <b> [largura]   # o que mudou entre dois
node scripts/cls.mjs                                  # CLS de carga e de rolagem
node scripts/a11y.mjs <rótulo>                        # toque, teclado, movimento
node scripts/medir.mjs <rótulo>                       # tabela de medidas
node scripts/perf.mjs <raiz> <rótulo> <largura> <rede>  # LCP, CLS, TBT, bytes
node scripts/inp.mjs <largura> <repetições>           # INP com interação real
node scripts/inp-etapas.mjs <largura> <repetições>    # INP nas três etapas + LoAF
node scripts/terceiros.mjs <largura>                  # terceiros e custos nomeados
node scripts/etapas-modal.mjs <largura> <repetições>  # abrir/fechar artigo, linha a linha
node scripts/etapas-modal-vazio.mjs <largura> <rep>   # o mesmo, com o corpo do artigo vazio
node scripts/ze-falha.mjs <largura> [normal|mostra|volta|quebrar]  # estado do botão do Zendesk
node scripts/fouc.mjs                                 # juiz do CSS crítico: só-crítico x completo, diff acima da dobra <= 0,5%
node scripts/ablacao.mjs [execuções]                  # quanto cada categoria de recurso custa na nota mobile
node scripts/b4-prova.mjs                             # animações: libs não baixam no celular, nada opacity-0, reveals no desktop
node scripts/b5-prova.mjs                             # GTM: nada de tag antes do LCP, push enfileirado processado, gclid
```

O **inp-etapas** abre o INP em atraso de entrada, processamento e
apresentação, a partir dos campos crus do Event Timing agrupados por
`interactionId` — um número de INP sozinho não diz o que consertar, e cada
etapa aponta para um conserto diferente: fila, código, ou layout e paint.
Junto vai o LoAF, que mostra onde o quadro longo gastou o tempo, e um log de
`fetch`, que separa fila de terceiro de processamento nosso.

O **etapas-modal** e o **etapas-modal-vazio** são um par, e só valem juntos.
Eles cronometram o abrir e o fechar do artigo da Central de Ajuda linha a
linha, interceptando o `sectionFaq.js` na rede e servindo uma cópia com
marcas — o arquivo do repositório não é tocado. O `-vazio` é a mesma sonda
com o corpo do artigo em branco. A comparação entre os dois é o que separa
"custa porque o conteúdo é grande" de "custa de qualquer jeito". Foi assim
que caiu a hipótese de que os 480ms de abrir um artigo eram o
`void el.modal.offsetHeight`: ele mede 0,0ms, o custo é o `showModal()`, e
com o corpo vazio o `showModal()` não ficou mais barato.

O **ze-falha** existe porque o botão do Zendesk depende de um acoplamento
entre o carregador do snippet (no `index.html`) e o `zero7LigarZendesk` (no
`global.js`), e o modo de falha desse acoplamento **ninguém vê sem
provocar**. Ele serve o `global.js` com a função removida de propósito e
confere que o lançador continua escondido. Os quatro modos são os quatro
estados que o botão precisa acertar:

| modo | o que faz | esperado |
|---|---|---|
| `normal` | carrega e fica no topo | escondido |
| `mostra` | rola para depois do #ba e fica | VISÍVEL |
| `volta` | passa do #ba e volta ao topo | escondido |
| `quebrar` | serve o `global.js` sem o `zero7LigarZendesk` | escondido |

O `quebrar` é a razão de o script existir. São duas camadas: o `hide`
incondicional, que roda assim que o `zE` aparece e garante o modo de falha
seguro, e o `IntersectionObserver` de mão dupla, que faz o pedido do cliente.
Deixar o observador só mostrando NÃO reforça a primeira camada e quebra a
segunda — já foi tentado. Mexeu aqui, rode os quatro modos.

O **retrato** é o que permite afirmar "idêntico" entre duas versões: para cada
elemento com caixa, guarda a posição e os estilos que pintam. Captura de tela
não serve para isso — varia entre execuções.

As saídas vão para `medidas/` (versionado) e `shots/` (ignorado). O
`AUDITORIA-CONTEXTO.md` tem a seção **Harness** com o detalhe de cada script e
as armadilhas conhecidas.

## Protocolo de medição de performance

Toda rodada de performance segue isto, sem exceção. Duas rodadas só são
comparáveis se as duas seguiram o mesmo protocolo — número solto, medido de
outro jeito, não entra em tabela nenhuma.

**Antes de gravar qualquer número, a asserção de carga.** `conferirCarga()`
(em `scripts/lib/pagina.mjs`) confere que as fontes carregaram e que o `h1`
está na fonte pretendida, e que o `:root` está no corpo esperado para a
largura (8px abaixo de 1080, 10 de 1080 em diante) com o `.wrapper` já com
recuo. Falhou, tenta uma vez; falhou de novo, **lança e a carga é
descartada**. Isso existe porque duas vezes o harness gravou número de uma
página que não era a página: um baseline sem a fonte e, em 1079, uma carga
sem o CSS aplicado.

**Os viewports fixos** (F3a: 1920 entrou — a faixa ≥1600 ficava fora de
toda régua e escondeu um CLS de 0,36; CLS/fouc cobrem também 1280):

| | largura × altura | DPR | UA |
|---|---|---|---|
| celular | 390 × 844 | 3 | Android (Pixel 7) |
| desktop | 1474 × 900 | 1 | o padrão |
| desktop largo | 1920 × 1080 | 1 | o padrão (lh.mjs, fouc, CLS) |

**Os dois cenários de rede**, em toda combinação:

| | latência | download | upload | CPU |
|---|---|---|---|---|
| `lento` | 150ms | 1,6 Mbps | 750 kbps | 4× |
| `livre` | — | — | — | — |

O `lento` é o preset móvel do Lighthouse. O `livre` é referência: separa o
que é custo da rede do que é custo da página.

**Em toda carga medida:**

- **cache frio** (`Network.setCacheDisabled`);
- **terceiros liberados** (`PAGINA_TERCEIROS=1`). O harness bloqueia GTM,
  Meta, Zendesk e o selo do Reclame Aqui por padrão, e medir assim
  **subestima o custo real**;
- **`prefers-reduced-motion` desligado** — o visitante real não tem;
- **9 cargas por combinação**, e o relatório traz **mediana com mínimo e
  máximo**. Uma leitura só não separa sinal de variância (ver "Uma amostra
  não prova nada", no AUDITORIA-CONTEXTO).

**O servidor do harness espelha a produção** (fronteiras de era — número de
antes não se compara com número de depois):

- **brotli** (plano-90 v2): html/css/js/json/svg saem com `Content-Encoding:
  br` como no /home/ real. Números simulados da era crua saíam inflados
  (o index de 169KB contava 169KB na fila do Lantern; o visitante recebe
  ~29KB).
- **Cache-Control do `.htaccess`** (lote D, D0): dist/fontes/imagens
  `immutable`, HTML `max-age=300`, json `no-store`. O `no-store` antigo em
  tudo impedia o reuso de preload e **cada woff2 precarregado baixava duas
  vezes** — todo número de bytes de fonte anterior ao D0 está inflado
  (346KB contados onde a produção paga ~204KB; medido pós-D0: 205KB, cada
  fonte uma vez). O cache frio do protocolo continua garantido pelo
  contexto novo por carga e pelo `Network.setCacheDisabled`, não pelo
  header.

**Bytes em dois momentos:** na carga inicial (visitante que não rola) e
depois de rolar até o rodapé — é lá que os vídeos e as imagens preguiçosas
entram.

**Bytes de terceiro saem do CDP** (`Network.loadingFinished`), nunca do
Resource Timing: sem `Timing-Allow-Origin` a API devolve zero e o relatório
sai com terceiro de graça.

**O INP se mede com interação de verdade**, com CPU a 4×, clicando por
coordenada com o mouse do navegador. O `.click()` do DOM **não conta**: o
Event Timing só dá `interactionId` a evento confiável. Cada interação é
repetida, e o relatório traz P75 e pior caso.

Os scripts que implementam isto são `perf.mjs`, `inp.mjs`, `inp-etapas.mjs` e
`terceiros.mjs`. A saída vai para `medidas/perf/`, e o relatório da rodada
fica em `medidas/perf-baseline-x-head.md`.

**Fica de fora:** dado de campo. O p75 de usuário real está no relatório de
Core Web Vitals do Search Console, e só o dono da propriedade alcança. Tudo
que o harness produz é laboratório — a melhor hipótese, não a verdade.

## Páginas de comparação

- `comparacao.html` — baseline × fase 7, lado a lado
- `comparacao-perf.html` — rodada 2 de performance: imagens e vídeos, antes ×
  depois no tamanho exibido real
