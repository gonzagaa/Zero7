# Nova dobra de obrigado (#obrigado.ob2) — 16/12/2026

Pedido: handoff/pagina-obrigado/PROMPT.md. Referência: handoff/pagina-obrigado/referencia.html
(design aprovado pelo Gustavo em 16/12). Commit local, sem push.

## O que mudou

- **9 páginas** (pedido-registrado/ e as 8 subpastas): o `<section id="obrigado">` inteiro
  trocado pela dobra nova, idêntica em todas, e duas linhas no `<head>`, logo depois dos
  includes do Halloween:
  `<link rel="stylesheet" href="../obrigado/dobra.css?v=ob2-dez26a">` e
  `<script src="../obrigado/dobra.js?v=ob2-dez26a" defer></script>` (`./` na raiz).
- **2 arquivos novos:** pedido-registrado/obrigado/dobra.css e dobra.js (padrão do
  halloween/: soltos, ?v= próprio).
- **AUDITORIA-CONTEXTO.md:** regra 31.
- Nada em css/, script/, dist/, home, cert/, regulamento/, política, nav, #contato, rodapé,
  WhatsApp flutuante, modal do Merlin, Halloween ou tracking.

Medidas usadas:
- `--ob2-topo`: a nav fixa termina em **67px** até 1079 (raiz 8px) e em **78px** a partir
  de 1080 (raiz 10px). Topo = 100px / 120px (nav + respiro de 33 / 42).
- Abertura com **z-index 101**: nav = 100, `.btn-whatsapp-pulse` = 50 (o `#modalMerlin` é
  9999, mas só aparece aberto, e o botão que o abria está comentado). Nenhum ancestral do
  #obrigado tem transform/filter/contain: com o Lenis ativo, a abertura cobre a tela inteira
  ([0, 0, 1440, 900] a 0,45 s).

## Testes (só local, Playwright, rastreamento abortado)

Liberados só 127.0.0.1 e as CDNs de biblioteca/fonte (cdnfonts, unpkg, jsdelivr, jquery,
cdnjs). Abortados e anotados: scripts.gomerlin.com.br, app.zero7.com.br, www.googletagmanager.com, connect.facebook.net, backend-api-zero7.vercel.app. **Requisições de rastreamento que
saíram: 0 antes, 0 depois.** Nada rodou contra produção.

| largura | CLS de carga antes | depois | rolagem horizontal depois |
|---|---|---|---|
| 360 | 0.0308 | 0 | 0px |
| 390 | 0.0334 | 0.0027 | 0px |
| 768 | 0.0167 | 0 | 0px |
| 1024 | 0.0036 | 0 | 0px |
| 1280 | 0.0171 | 0.0004 | 0px |
| 1366 | 0.0143 | 0.0004 | 0px |
| 1440 | 0.016 | 0.0003 | 0px |
| 1920 | 0.011 | 0.0001 | 0px |

- **Nav, #contato, footer, #pagamento, #author: pixel-idênticos nas 8 larguras** (ANTES =
  HEAD exportado, DEPOIS = working tree, na mesma sessão; dobra com visibility: hidden e a
  mesma altura nas duas versões, outros fixos escondidos). Sem fixar a altura, os blocos
  abaixo da dobra diferem só pelo deslocamento vertical (antialiasing/fundo ancorado):
  com a altura igual, 0 bytes de diferença em todos.
- Abertura: acima da nav e do WhatsApp; pointer-events none; a página rola e o
  "Dúvidas?" clicado com a abertura em opacidade 1 leva ao #contato; some ao fim
  (visibility hidden, opacidade 0).
- Teclado (1440 e 390): Tab → Área do Trader → Entrar na comunidade → Dúvidas?, com
  :focus-visible e anel nos três. A abertura não recebe foco nem clique.
- reduced-motion: sem abertura (display none), subtítulo/CTA com opacidade 1 e traços do
  logotipo com dashoffset 0 de imediato.
- html.hw-on: #obrigado display none, abertura junto (largura 0).
- Telas baixas (360×560, 390×640, 768×600, 1024×600, 1280×600, 1366×768, 1920×700):
  título abaixo da nav, CTA acima do "Dúvidas?", "Dúvidas?" dentro da seção, sem rolagem
  horizontal — a seção cresce.
- SVG: os 37 atributos d/points/transform/viewBox da seção são idênticos aos da referência
  (conferido na raiz, senior e bit8).
- `npm run build` → `git add` → `npm run check` verde.

## Capturas (shots/pagina-obrigado/, fora do git)

- antes/ e depois/: `quadro-{1440,390}-{0600,1100,1700,2600,5000}ms.png`,
  `inteira-<largura>.png` (reduced-motion), `dobra-<largura>.png`, `bloco-*`, `raiz-1440.png`,
  `relatorio.json`.
- depois/: `tira-abertura-1440.png`, `tira-abertura-390.png` (os 5 quadros lado a lado),
  `referencia-1440.png` e `referencia-390.png` (o arquivo de referência renderizado).
- Scripts: captura.mjs, blocos-justos.mjs, comportamento.mjs, ancora.mjs, medir-nav.mjs,
  medir-wpp.mjs, referencia.mjs.

## Desvios da referência

1. **Fonte:** a página herda a TT Fors (pedido), mais larga que a fonte do sistema da
   referência; em 1440 o parágrafo quebra em 3 linhas (na referência, 2).
2. **"Dúvidas?" no celular:** o WhatsApp flutuante (.btn-whatsapp-pulse, fixo, 70px a 20px
   do canto), que a referência não tem, cobria a seta do link em 360 e 390. Até 600px a
   seção ganha `padding-bottom: 100px` e o link fica acima do botão (sem sobreposição
   em nenhuma largura).
3. **z-index da abertura 101** em vez de 9999 (pedido: o menor acima da nav e do WhatsApp).
4. Defensivo, sem efeito visual: `max-width: none; height: auto` nos SVG do fundo e
   neutralização das regras antigas (abaixo). O reduced-motion também zera `::before`.
5. Botão: o `.z7-btnx` existente, mesmo markup e href; só o aria-label virou "Acessar a
   Área do Trader" (pedido). O .ref-btn não foi para a página.

## Regras de css/obrigado.css que ficaram mortas (limpeza futura)

Não editado nesta rodada (mexer em css/ gira o ?v= do site). Com a seção nova:

- **Sobrescritas pelo dobra.css** (ainda casam, perdem): `#obrigado` (height, overflow,
  position, padding-block 30%), `section#obrigado { padding-block: 10% }` (≥1080),
  `#obrigado h1` (fonte, caixa alta, degradê com background-clip: text) e
  `#obrigado .z7-btnx { margin-top: 3rem }`.
- **Sem alvo** (o markup não existe mais): `#obrigado img.logo`, `.wrapper`, `img.bgsection`,
  `.content`, `header`, `header p`, `header h2`, `header button`, `header.dois`, `.text p`,
  `.text p span`, `.content .cards`, `.card` e todos os `.card …`, todas as variantes
  `#obrigado.natal …`, e no bloco ≥1080 os `section#obrigado .content …` e `.card …`.
- **Continuam vivas:** `.modalMerlin`, `.modal-content`, `.close` (o modal do Merlin segue
  no <body>).

Arquivos de imagem que a seção deixou de usar (não apagados): assets/bg2.webp,
assets/TRADING PASS.avif, assets/planocarreira.webp, assets/obrigado ebook.avif,
assets/obrigado 3.avif e o PDF do Trader 101 (estes quatro já estavam só no bloco
comentado).

## Console

Erros que já existiam (iguais antes e depois, não consertados):
- `Failed to load resource: net::ERR_FAILED` (recurso de terceiro abortado no teste)
- `Cannot read properties of null (reading 'addEventListener')`
- `Cannot set properties of null (setting 'tabIndex')`
- `Failed to execute 'observe' on 'IntersectionObserver': parameter 1 is not of type 'Element'.`

Saiu um: o 404 de `assets/tarjapopup/logo.png` (o arquivo não existe no repo; era o
`<img class="logo">` da seção antiga). Nenhum erro novo.

## Diff de uma página (senior)

As outras 7 subpastas têm exatamente o mesmo diff; a raiz difere só nos caminhos
(`./obrigado/` no lugar de `../obrigado/` e `../assets/` no lugar de `../../assets/` nas
linhas removidas).

```diff
diff --git a/pedido-registrado/senior/index.html b/pedido-registrado/senior/index.html
index f5ca206..7d51656 100644
--- a/pedido-registrado/senior/index.html
+++ b/pedido-registrado/senior/index.html
@@ -36,6 +36,8 @@
        app e entra pelo roleta-obrigado.js, no fim do <body>. -->
   <link rel="stylesheet" href="../halloween/dobra.css?v=hw-out26c">
   <script src="../halloween/dobra.js?v=hw-out26b"></script>
+  <link rel="stylesheet" href="../obrigado/dobra.css?v=ob2-dez26a">
+  <script src="../obrigado/dobra.js?v=ob2-dez26a" defer></script>
 
   <!-- Primary Meta Tags -->
   <title>Zero7 Tesouraria - Obrigado.</title>
@@ -336,77 +338,72 @@
     </div>
   </section>
 
-  <section id="obrigado" class="">
-    <img class="bgsection" src="../../assets/bg2.webp" alt="">
+  <section id="obrigado" class="ob2">
 
-    <div class="wrapper">
-      <div class="content">
-        <header>
-          <img class="logo" src="../../assets/tarjapopup/logo.png" alt="">
-          <h1>OBRIGADO!</h1>
-          <p>Seu plano foi contratado com sucesso!</p>
-        </header>
-
-        <div class="text">
-          <p>Seja muito bem-vindo(a) à Zero7 e obrigado por nos escolher como parceiro na sua jornada como Trader.</p>
-        </div>
-
-        <!-- <div class="cards">  
-          <div class="card destaque">
-            <img src="../../assets/TRADING PASS.avif" alt="">
-
-            <div class="text">
-              <h3>Curso <br> Trading Pass</h3>
-              <p>Uma trilha de aprendizado focada na aprovação na Zero7 (*o acesso ao curso será liberado e enviado em seu e-mail de compra em até 48 horas úteis)</p>
-            </div>
-          </div>
-
-          <div class="card">
-            <img src="../../assets/planocarreira.webp" alt="">
-
-            <div class="text">
-              <h3>Avaliação comportamental</h3>
-              <p>Conheça como você se comporta diante da tela e descubra os gatilhos que podem atrapalhar seu sucesso no Day trade.</p>
-              <button class="button openModalMerlin">Iniciar Avaliação</button>
-            </div>
-          </div>
-
-          <div class="card">
-            <img src="../../assets/obrigado ebook.avif" alt="">
-
-            <div class="text">
-              <h3>Trader 101</h3>
-              <p>Neste E-book produzido pela Zero7, você entende como funciona a profissão Day Trade. Aprende a estudar e colocar seus estudos em prática. E conhece como a Zero7 é sua parceira nesta jornada.</p>
-              <a target="_blank" href="../../assets/Trader-101-O-Caminho-para-Ter-Sucesso-no-Day-Trade (1).pdf"><button class="button">Abrir e-Book</button></a>
-            </div>
-          </div>
-
-          <div class="card">
-            <img src="../../assets/obrigado 3.avif" alt="">
-
-            <div class="text">
-              <h3>Planilha de desempenho</h3>
-              <p>Anote cada resultado, e acompanhe em tempo real o que precisa fazer para ser aprovado na Zero7, ou como está o seu ciclo de 30 dias na incubadora.</p>
-              <a target="_blank" href="https://docs.google.com/spreadsheets/u/2/d/1DBgl4BvUmrdOBY5oH88iwpOSbVV2OA5hUWvIZjQPDNY/copy"><button class="button">Ir para Planilha</button></a>
-            </div>
-          </div>
-        </div> -->
+    <div class="ob2-brilho" aria-hidden="true"></div>
+    <div class="ob2-fundo" aria-hidden="true">
+      <svg viewBox="-4 -4 599 335" fill="none"><path id="ob2-07" d="M539.25 0H166.84V0.0400009C165.91 0.0200009 164.99 0 164.06 0C73.4501 0 0 73.04 0 163.14C0 253.24 73.4501 326.28 164.06 326.28C164.21 326.28 164.35 326.28 164.5 326.28C164.65 326.28 164.79 326.28 164.94 326.28C203.06 326.28 239.06 313.21 267.74 291.39C282.77 279.96 295.8 266.12 306.06 250.51C306.78 249.41 359.43 163.14 359.43 163.14H275.33C275.33 163.14 243.36 218.57 235.34 227.19C217.8 246.05 192.86 258.06 164.98 258.07V258.05C164.82 258.05 164.66 258.05 164.49 258.06C164.33 258.06 164.17 258.05 164 258.05V258.07C111.29 258.05 68.57 215.55 68.57 163.14C68.57 110.73 111.22 68.3 163.87 68.21H167.05L498.35 68.6L344.63 326.28H428.34L590.02 56.32V0.0100021H539.22L539.25 0Z"/></svg>
+    </div>
+    <div class="ob2-foco" aria-hidden="true">
+      <svg viewBox="-4 -4 599 335" fill="none"><use href="#ob2-07"/></svg>
+    </div>
 
-        <header class="dois">
-          <h2>Para dar início a sua avaliação, acesse a<span> Área do Trader!</span></h2>
-          <a class="z7-btnx" target="_blank" href="https://app.zero7.com.br/login" role="button" aria-label="Começar agora mesmo">
-  <span class="z7-btnx__bg" aria-hidden="true"></span>
-  <span class="z7-btnx__shine" aria-hidden="true"></span>
+    <div class="ob2-centro">
+      <h1 class="ob2-titulo">
+        <span class="ob2-so-leitor">Obrigado!</span>
+        <svg class="ob2-marca" viewBox="-2 -2 854.65 104" aria-hidden="true" focusable="false">
+          <defs>
+            <clipPath id="ob2-corte"><rect x="-10" y="0" width="870.65" height="100"/></clipPath>
+            <linearGradient id="ob2-grad" x1="1" y1="0" x2="0" y2="1"><stop stop-color="#1DA4F3"/><stop offset="1" stop-color="#023C83"/></linearGradient>
+          </defs>
+          <g clip-path="url(#ob2-corte)" fill="none" stroke="#fff" stroke-width="21" stroke-linejoin="miter" stroke-miterlimit="10">
+            <path class="l1" transform="translate(0.00 0)" d="M50,10.5 A39.5,39.5 0 1 1 49.99,10.5 Z"/>
+            <path class="l2 c" transform="translate(112.00 0)" d="M10.5,0 V100"/>
+            <path class="l2 c" transform="translate(112.00 0)" d="M10.5,10.5 H45 A18.75,18.75 0 0 1 45,48 H36"/>
+            <path class="l2 c" transform="translate(112.00 0)" d="M36,48 H49 A20.75,20.75 0 0 1 49,89.5 H10.5"/>
+            <path class="l3 c" transform="translate(205.25 0)" d="M10.5,0 V100"/>
+            <path class="l3 c" transform="translate(205.25 0)" d="M10.5,10.5 H45 A21,21 0 0 1 45,52.5 H10.5"/>
+            <path class="l3 c" transform="translate(205.25 0)" d="M38,46 L72.6,106"/>
+            <path class="l4 c" transform="translate(297.25 0)" d="M10.5,0 V100"/>
+            <path class="l5" transform="translate(331.25 0)" d="M80.26,24.61 A39.5,39.5 0 1 0 89.5,50 H52"/>
+            <path class="l6" transform="translate(440.25 0)" d="M8.90,106 L53.70,-6 L98.50,106"/>
+            <path class="l7 c" transform="translate(554.65 0)" d="M10.5,0 V100"/>
+            <path class="l7" transform="translate(554.65 0)" d="M10.5,10.5 H46 A39.5,39.5 0 0 1 46,89.5 H10.5"/>
+            <path class="l8" transform="translate(660.65 0)" d="M50,10.5 A39.5,39.5 0 1 1 49.99,10.5 Z"/>
+          </g>
+          <polygon class="ob2-excl" fill="url(#ob2-grad)" points="793.65,66.00 817.65,66.00 850.65,0.00 826.65,0.00"/>
+          <polygon class="ob2-excl" fill="url(#ob2-grad)" points="776.65,100.00 800.65,100.00 810.65,80.00 786.65,80.00"/>
+        </svg>
+      </h1>
 
-  <span class="z7-btnx__label">Área do Trader</span>
+      <p class="ob2-sub ob2-sobe">Seu plano foi contratado com sucesso.</p>
+      <p class="ob2-texto ob2-sobe">Seja muito bem-vindo(a) à Zero7 e obrigado por nos escolher como parceiro na sua jornada como trader. Para dar início à sua avaliação, acesse a Área do Trader.</p>
 
-  <span class="z7-btnx__cap" aria-hidden="true">
-    <span class="z7-btnx__arrow">→</span>
-  </span>
+      <div class="ob2-cta ob2-sobe">
+        <a class="z7-btnx" target="_blank" href="https://app.zero7.com.br/login" role="button" aria-label="Acessar a Área do Trader">
+          <span class="z7-btnx__bg" aria-hidden="true"></span>
+          <span class="z7-btnx__shine" aria-hidden="true"></span>
+          <span class="z7-btnx__label">Área do Trader</span>
+          <span class="z7-btnx__cap" aria-hidden="true">
+            <span class="z7-btnx__arrow">→</span>
+          </span>
         </a>
-        </header>
+        <a class="ob2-link" href="https://chat.whatsapp.com/G9ma9v4zI77BBvvhdswF2r" target="_blank" rel="noopener noreferrer">Entrar na comunidade</a>
       </div>
     </div>
+
+    <a class="ob2-descer ob2-sobe" href="#contato">Dúvidas? Fale com a gente
+      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M2.5 5l4.5 4.5L11.5 5" stroke="#1DA4F3" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
+    </a>
+
+    <div class="ob2-intro" aria-hidden="true">
+      <svg class="ob2-selo" width="132" height="132" viewBox="0 0 132 132" fill="none">
+        <defs><linearGradient id="ob2-grad-selo" x1="1" y1="0" x2="0" y2="1"><stop stop-color="#1DA4F3"/><stop offset="1" stop-color="#023C83"/></linearGradient></defs>
+        <circle class="ob2-onda" cx="66" cy="66" r="56" stroke="#1DA4F3" stroke-width="2"/>
+        <circle class="ob2-anel" cx="66" cy="66" r="56" stroke="url(#ob2-grad-selo)" stroke-width="7" stroke-linecap="round" transform="rotate(-90 66 66)"/>
+        <path class="ob2-check" d="M44 67l16 16 30-33" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
+      </svg>
+    </div>
   </section>
 
   <!-- build:contato -->
```
