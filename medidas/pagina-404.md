# Página 404 do domínio — 16/12/2026

Pedido: handoff/pagina-404/PROMPT.md. Referência: handoff/pagina-404/referencia.html
(design aprovado pelo Gustavo em 16/12). Commit local, sem push.

## O que foi criado

- **404/index.html**: o layout da página. O build preenche três marcadores: `build:css`,
  `build:nav` e `build:rodape`.
  - `<title>Página não encontrada | Zero7</title>`, `noindex`, favicon e viewport.
  - Sem canonical, sem JSON-LD e sem Open Graph.
- **404/dobra.css** e **404/dobra.js**: a dobra #erro404, soltos, com `?v=e4-dez26a`.
- **scripts/build.mjs**: função nova `construir404`. Ela:
  - copia do index.html a nav e o rodapé (footer + #pagamento + #author);
  - leva todos os caminhos para `/home/…`, aponta as âncoras para `/home/#…` e deixa a
    nav com a classe `.scroll` fixa, sem tarja, sem aria-current e sem data-aos;
  - troca `/home/script/x.js` por `/home/dist/script/x.<hash>.js`;
  - **lança erro** se sobrar caminho relativo em src/href/srcset ou qualquer
    rastreamento no HTML final, ignorando os comentários.
- **package.json**: o `npm run check` inclui `404` no `git diff`.
- **dist/manifest.json**: o build grava ali a entrada `"404"`. É arquivo gerado, e o check
  exige que ele esteja commitado. É a única mudança em dist/: nenhum bundle mudou de hash.
- **AUDITORIA-CONTEXTO.md**: regra 32. **README.md**: parágrafo da 404 na seção do build.
- **Não mudou**: css/, script/, index.html, pedido-registrado/, sitemap.xml, llms.txt e
  o .htaccess deste repo.

## O que a página carrega, e por quê

| recurso | por quê |
|---|---|
| `/home/dist/home.<hash>.css` (bloqueante) | O padrão da política: o bundle da home tem nav, rodapé, `.z7-btnx` e `.btn--secundaria`. Entra bloqueante porque a 404 não tem crítico próprio: um crítico exigiria a página no `critico.mjs`, o que não vale para uma 404. O `regulamento.css` **não** entra: só estiliza o artigo (`.reg-*`) e o fundo claro da secundária. |
| `<style id="fontes-404">` + preload da TT Fors Regular | São as faces `.sub` completas, as mesmas da política, em `/home/css/fonts/`. Os `.hero` da home não cobrem "Página não encontrada" (á, ã). |
| `/home/404/dobra.css`, `/home/404/dobra.js` | A dobra. O único JS dela é a luz do cursor (--mx/--my), só em aparelho com hover. |
| `/home/dist/script/regulamento.<hash>.js` (defer) | O menu do celular. A nav chama `openMenu()` e `closeMenu()` no onclick, funções que na home vêm do global.js. O global.js **não** foi carregado: ele arma Swiper, AOS e o modal de depoimentos sem guarda, e lançaria erro aqui. O regulamento.js já é o espelho do bloco de menu do global.js: abre com foco no primeiro link, Esc fecha, Tab para fora fecha, e o scrim fecha. O resto dele (sumário, âncoras, voltar ao topo) tem guarda e não faz nada nesta página. |
| ionicons (unpkg) | Os ícones da nav (WhatsApp) e do rodapé (redes sociais), como na home. |
| selo do Reclame Aqui | É o script inline do rodapé, igual ao da home: só entra quando o rodapé se aproxima. |

Não carrega: GTM, Pixel (metaPixel553), Hotjar, RD, Zendesk, Merlin, o script de
parâmetros 4st/sck, Lenis, AOS, GSAP, Swiper, countUp e jQuery. A nav não precisa de nenhum deles.

## Medidas e encaixe

- A nav fixa (com `.scroll`) termina em **67px** até 1079px e em **78px** a partir de
  1080px. Por isso `--e4-topo` é 100px e 120px.
- A abertura fica em **z-index 101**: a nav está em 100 e o `.menu-scrim` em 99. Não há
  WhatsApp flutuante nem modal nesta página.
  - A seção não cria contexto de empilhamento.
  - Medido a 0,45 s em 1440: a abertura cobre [0, 0, 1440, 900], fica com opacidade 1 e
    pointer-events none.
- **SVG**: os 62 atributos de desenho da seção (`d`, `transform`, `points`, viewBox,
  círculos e degradês) são idênticos aos da referência. Conferido por script.

## Testes

Feitos com Playwright e `shots/pagina-404/teste.mjs`. Um servidor próprio serve o repo sob
`/home/` e devolve 404/index.html **com status 404** em qualquer endereço inexistente,
como o ErrorDocument vai fazer.

- **Endereços testados.** Os de fora de /home/ respondem 404 e mostram a página inteira;
  `/home/404/` responde 200:

  | endereço | status |
  |---|---|
  | `/home/404/` | 200 |
  | `/a/b/c/` | 404 |
  | `/pagina-que-nao-existe/` | 404 |
  | `/home/pasta/que-nao-existe/` | 404 |

- **Rastreamento.** Nenhuma requisição a googletagmanager, google-analytics, facebook,
  hotjar, zendesk/zdassets, rdstation ou gomerlin.
  - O único "facebook" no log era o ícone `logo-facebook.svg` do ionicons.
  - Hosts externos que a página pediu: unpkg.com, s3.amazonaws.com, api.reclameaqui.com.br, fonts.googleapis.com, fonts.gstatic.com. Os dois últimos são do selo
    do RA, que puxa Google Fonts.
- **Caminhos.** Nenhum caminho relativo no HTML final: o build confere, e grep por `="./`
  e `="../` dá vazio. Todos os 15 caminhos internos
  (CSS, fontes, imagens, JS e links para a home) respondem 200. Em `/a/b/c/`, CSS, TT
  Fors, imagens do rodapé (inclusive as lazy, depois de rolar) e os 4/4 ícones carregam.
- **Console.** Sem erro da página. Ficaram dois avisos, nenhum deles erro da página:
  - O próprio documento loga "status of 404" nos endereços inexistentes, como toda página de
    erro servida com status 404.
  - O selo do RA reclama de CORS, porque a API do RA recusa a origem 127.0.0.1. Só acontece
    no teste local: em produção a origem é zero7.com.br, a mesma da home.
- **Layout.** Nenhuma largura com rolagem horizontal. O título fica abaixo da nav e o CTA
  dentro da seção em todas as larguras. Isso vale também nas telas baixas (360×560,
  390×640, 768×600, 1024×600, 1280×600, 1920×700) e em 1366×768: a seção cresce.
- **CLS de carga** (sem reduced-motion):

  | largura | CLS |
  |---|---|
  | 360 | 0 |
  | 390 | 0 |
  | 768 | 0 |
  | 1024 | 0 |
  | 1280 | 0.0004 |
  | 1366 | 0.0004 |
  | 1440 | 0.0003 |
  | 1920 | 0.0001 |

- **Abertura.** Clicar em "Ver planos" a 0,8 s, com a abertura na tela, chega ao link
  (`/home/#plan`). No fim, a abertura fica com visibility hidden e
  opacidade 0.
- **Teclado.**
  - 1440: Home → Blog → Planos → Regulamento → Entrar na comunidade do WhatsA → Acessar a Área do Trader → Ir para a home → → Ver planos → rodapé.
  - 390: Abrir menu → Ir para a home → → Ver planos → rodapé.
  - Foco visível nos dois botões. A abertura nunca recebe foco.
  - O menu do celular abre no clique e fecha com Esc.
- **reduced-motion:** sem abertura (display none) e todo o conteúdo com opacidade 1 de
  imediato.
- `npm run build` → `git add` → `npm run check` verde.

## Capturas (shots/pagina-404/capturas/, fora do git)

- `quadro-{1440,390}-{0900,1300,1700,2300,3000,6000}ms.png`: a abertura.
  `tira-abertura-1440.png` e `tira-abertura-390.png` trazem os seis quadros lado a lado.
- `inteira-<largura>.png`: a página inteira no estado final (reduced-motion), servida em
  /a/b/c/, nas 8 larguras. `dobra-<largura>.png` é o mesmo endereço, só a primeira tela.
  `dobra-404-<largura>.png` é a página em /home/404/.
- `dobra-1366x768.png`.
- `referencia-1440.png` e `referencia-390.png`: a referência renderizada, para comparar.
- `relatorio.json`.

## Desvios da referência

1. **Fonte.** O texto herda a TT Fors, e a referência usa a fonte do sistema. Em 1440 o
   parágrafo quebra em outro ponto (2 linhas nas duas).
2. **"Ver planos".** É o `.btn.btn--md.btn--secundaria` do site, como o "Fale Conosco",
   mas num `<a>`, sem o `<button>` aninhado. Por isso fica no tamanho md, em caixa
   normal ("Ver planos") e com o contorno azul do site. Na referência, o `.ref-btn2` tinha
   a altura do principal e caixa alta.
3. **"Ir para a home".** É o `.z7-btnx` com o mesmo markup do botão da página de obrigado,
   mas sem `target="_blank"` (o prompt pede mesma aba) e sem `role="button"` (é um link
   de navegação).
4. **z-index da abertura.** 101 em vez de 9999: o menor valor acima da nav.
5. **Fundo da página.** O `body` ganha `#020305` (`body:has(#erro404)`) para não aparecer
   outra cor no overscroll. Também entram, sem efeito visual, `max-width: none` e
   `height: auto` nos SVG, contra o `max-width` do reset da home.
6. **reduced-motion.** Também zera o `::before`.

## O servidor

**Conferido no repo:**
- `/home/404/` não cai em nenhum `RedirectMatch 404` do .htaccess do /home/. A lista é:
  .md, comparacao*.html, medidas|scripts|shots|node_modules|.vscode|.git|.githooks|backend,
  package*.json, dist/manifest.json, conteudo.html e dotfiles.
- Nenhum .htaccess deste repositório define `ErrorDocument`. Só existe o do /home/, e ele
  não tem essa diretiva.

**Para o Gustavo colar no cPanel**, no .htaccess da RAIZ (public_html):

    ErrorDocument 404 /home/404/index.html

1. Antes, faça um backup do arquivo: `.htaccess.backup-AAAA-MM-DD`, com a data do dia.
2. Ponha a linha no **topo** do arquivo, **fora** de qualquer `<IfModule>`.
3. Use o **caminho local**, como acima, nunca a URL completa (`https://zero7.com.br/…`).
   Com URL, o Apache redireciona, e o 404 vira 302 seguido de 200: o Google passa a ver
   página válida em endereço que não existe.

**Depois de publicar, conferir:**
- `/pagina-que-nao-existe/` e `/home/pagina-que-nao-existe/` mostram a 404 nova e
  respondem com status **404** (não 200, não 302). Por exemplo:
  `curl -sI https://zero7.com.br/pagina-que-nao-existe/ | head -1`.
- `/home/AUDITORIA-CONTEXTO.md` continua respondendo 404 e agora mostra a página nova.
  O `RedirectMatch 404` usa o ErrorDocument.
- `/home/404/` responde **200** com `<meta name="robots" content="noindex">`.
- As pastas da raiz com .htaccess próprio (as LPs, como /a-maior-black/) herdam a regra.
  Se alguma tiver `ErrorDocument` próprio, ela **não** herda: confira.
- O bloco LSCACHE da raiz não pode guardar a resposta 404 como página válida. Pedir duas
  vezes o mesmo endereço inexistente tem que dar 404 nas duas, sem
  `x-litespeed-cache: hit` com status 200.
- Os subdomínios (blog, app, academy) ficam de fora: são outros servidores.
