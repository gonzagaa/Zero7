// Build do lote A: bundle + minify com hash de conteúdo.
//
//   node scripts/build.mjs            # constrói dist/ e reescreve o index.html
//   node scripts/build.mjs --watch    # reconstrói a cada mudança em css/ e script/
//
// PREMISSA INEGOCIÁVEL: css/ e script/ continuam sendo a fonte. Ninguém edita
// dist/. Este script é determinístico: com as mesmas fontes, produz os mesmos
// bytes e os mesmos hashes — por isso o `npm run check` pode exigir
// `git diff --exit-code`.
//
// CSS  -> UM arquivo dist/home.<hash8>.css: o swiper (vendor) + o index.css
//         com os @import resolvidos NA ORDEM, minificado. Os url() são
//         reescritos por arquivo (resolvidos contra a pasta do arquivo e
//         re-relativizados contra dist/), então as fontes continuam em
//         css/fonts/ e as imagens em assets/.
// JS   -> ARQUIVO POR ARQUIVO para dist/script/<nome>.<hash8>.js. NÃO
//         concatena: os escopos de topo colidiriam, e 4selet.js/blackPlanos.js
//         têm lógica protegida (regra 4). vendor/ e CDN não entram.
// HTML -> o index.html tem as referências trocadas; as páginas secundárias
//         (regulamento/ e politica-de-privacidade/) são montadas pelos
//         marcadores (ver construirSecundarias, regra 27); nas páginas de obrigado
//         (pedido-registrado/*) o build só preenche nav, contato e rodapé
//         com os da home (ver construirObrigado, regra 28); a 404/ recebe
//         CSS, nav e rodapé com caminhos ABSOLUTOS (ver construir404, regra
//         32); cert/ fica como está.
import { transform } from 'esbuild';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extrairTextoDaDobra, faixasUnicode, gerarSubsetsHero } from './lib/fontes-hero.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(RAIZ, 'dist');
const hash8 = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 8);
const ler = (p) => fs.readFileSync(path.join(RAIZ, p), 'utf8');

// Reescreve todo url(...) relativo de um CSS para valer a partir de dist/.
// Absolutos (http, /, data:) ficam como estão. A query (?v=) é preservada:
// nas fontes ela precisa continuar batendo byte a byte com os <link
// rel="preload"> do <head>.
function reescreverUrls(css, pastaDoArquivo) {
  return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (tudo, aspa, alvo) => {
    if (/^(data:|https?:|\/)/.test(alvo)) return tudo;
    const [caminho, query = ''] = alvo.split(/(?=[?#])/, 2);
    const absoluto = path.resolve(path.join(RAIZ, pastaDoArquivo), caminho);
    let novo = path.relative(DIST, absoluto).split(path.sep).join('/');
    return `url(${aspa}${novo}${query}${aspa})`;
  });
}

async function construir() {
  fs.mkdirSync(path.join(DIST, 'script'), { recursive: true });
  let html = ler('index.html');
  const manifest = { gerado_por: 'scripts/build.mjs', fontes: {} };

  /* ── Fontes do herói (lote E, E1 — a variante B do lote D medida) ─────
     Os .hero.woff2 nascem AQUI, dos caracteres reais da primeira viewport
     (tarja, nav, h1, subtítulo, CTA — a fatia <body…</header> nas duas
     larguras), e são precarregados; as faces COMPLETAS (.sub) saem do CSS
     da fila crítica e entram por JS depois do load — física do Lantern:
     fonte que começa antes do LCP observado entra no grafo simulado do
     LCP, e os ~205KB na frente da imagem custavam ~8 pontos no mobile.
     Acima da dobra o hero (mesmos glifos e métricas) segura a marca no
     primeiro frame; a chegada da completa não repinta nada visível.
     Ninguém edita um .hero à mão: mudou a copy da dobra, o build refaz e
     o npm run check acusa arquivo desatualizado (git diff em css/fonts)
     ou caractere fora do subconjunto (gerarSubsetsHero lança). */
  const textoHero = extrairTextoDaDobra(html);
  const faixasHero = faixasUnicode(textoHero);
  const heroes = await gerarSubsetsHero(RAIZ, textoHero);
  const urlHero = (h, prefixo) => `${prefixo}${encodeURIComponent(h.nome)}.hero.woff2?v=${h.hash}`;
  const faceHero = (h, prefixo) =>
    `@font-face{font-family:'${h.familia}';font-style:normal;font-weight:${h.peso};font-display:swap;` +
    `src:url("${urlHero(h, prefixo)}") format("woff2");unicode-range:${faixasHero};}`;
  manifest.fontesHero = Object.fromEntries(heroes.map((h) => [h.nome, { bytes: h.bytes, hash: h.hash }]));

  /* ── CSS: um bundle na ordem dos <link> ─────────────────────────────── */
  const pedacos = [];
  // 0) as faces do herói, ANTES de tudo: a completa injetada em runtime
  //    entra DEPOIS na cascata e vence o intervalo do hero quando chegar
  //    (mesma fonte, mesmos glifos — troca invisível).
  pedacos.push(heroes.map((h) => faceHero(h, '../css/fonts/')).join('\n'));
  // 1) swiper, como o primeiro <link> carrega
  pedacos.push(reescreverUrls(ler('vendor/swiper-11.2.10/swiper-bundle.min.css'), 'vendor/swiper-11.2.10'));
  // 2) index.css com os @import resolvidos na ordem em que aparecem
  const indexCss = ler('css/index.css');
  const imports = [];
  const resto = indexCss.replace(/@import\s+url\(\s*(['"]?)([^'")]+)\1\s*\)\s*;/g, (_, __, alvo) => {
    imports.push(alvo.split('?')[0]);
    return '';
  });
  for (const imp of imports) {
    const rel = path.join('css', imp).split(path.sep).join('/');
    pedacos.push(`/* ${rel} */\n` + reescreverUrls(ler(rel), 'css'));
  }
  // 3) o que sobra no próprio index.css (lenis + @font-face). As faces
  //    COMPLETAS (.sub) saem do bundle — capturadas para o injetor
  //    pós-load, com URL relativa ao documento. Os fallbacks métricos
  //    (src: local) ficam onde estão.
  const facesCompletas = [];
  const restoSemSub = resto.replace(/@font-face\s*{[^}]*?\.sub\.woff2[^}]*?}/g, (m) => {
    facesCompletas.push(m.replace(/url\(\s*(['"]?)fonts\//g, 'url($1./css/fonts/').replace(/\s+/g, ' ').trim());
    return '';
  });
  if (facesCompletas.length !== heroes.length) {
    throw new Error(`esperava ${heroes.length} faces .sub no css/index.css, achei ${facesCompletas.length}`);
  }
  pedacos.push(reescreverUrls(restoSemSub, 'css'));
  // 4) aos.css, que era um <link> no fim do body e seguia render-blocking
  //    (26KB, o 2º da lista do Lighthouse depois do bundle). Entra POR
  //    ÚLTIMO, que é a posição dele na cascata do documento.
  pedacos.push(reescreverUrls(ler('vendor/aos-2.3.1/aos.css'), 'vendor/aos-2.3.1'));

  const cssMin = (await transform(pedacos.join('\n'), { loader: 'css', minify: true })).code;
  const hCss = hash8(cssMin);
  const nomeCss = `dist/home.${hCss}.css`;
  // limpa hashes velhos do mesmo artefato antes de gravar o novo
  for (const f of fs.readdirSync(DIST)) if (/^home\.[0-9a-f]{8}\.css$/.test(f) && f !== `home.${hCss}.css`) fs.rmSync(path.join(DIST, f));
  fs.writeFileSync(path.join(RAIZ, nomeCss), cssMin);
  manifest.css = nomeCss;
  manifest.fontes['css (36 arquivos)'] = nomeCss;

  // troca os <link> por um só. O do swiper e o do aos saem; o do index.css
  // vira o bundle.
  html = html.replace(/[ \t]*<link rel="stylesheet" href="\.\/vendor\/swiper-11\.2\.10\/swiper-bundle\.min\.css"\s*\/?>\r?\n/, '');
  // a tag do aos vem com os atributos invertidos (href antes de rel), por
  // isso o casamento é pelo caminho, não pela forma da tag
  html = html.replace(/[ \t]*<link[^>]*aos-2\.3\.1\/aos\.css[^>]*>\r?\n/, '');
  html = html.replace(/<link rel="stylesheet" href="\.\/(?:css\/index\.css|dist\/home\.[0-9a-f]{8}\.css)[^"]*">/, `<link rel="stylesheet" href="./${nomeCss}">`);
  /* ── CSS crítico inline (item 5): o que está acima da dobra pinta sem
     esperar rede; o bundle inteiro vira preload+onload com <noscript> de
     reserva. O critico.css NÃO é gerado aqui (precisa de navegador —
     scripts/critico.mjs); o build só o embute e confere que ele nasceu do
     bundle ATUAL. Desatualizado, avisa, marca no manifest, e o npm run
     check falha por causa da marca. Dois estados possíveis do HTML: link
     bloqueante (primeiro build) ou bloco async (reconstrução) — cada um
     tem seu replace, NUNCA os dois, senão o link do <noscript> viraria
     alvo e o bloco se aninharia. */
  const criticoPath = path.join(DIST, 'critico.css');
  if (fs.existsSync(criticoPath)) {
    const criticoCss = fs.readFileSync(criticoPath, 'utf8').replace(/<\/style/gi, '<\\/style');
    const metaCritico = JSON.parse(ler('dist/critico.meta.json'));
    manifest.criticoDesatualizado = metaCritico.hashDoBundle !== crypto.createHash('sha256').update(cssMin).digest('hex').slice(0, 8);
    if (manifest.criticoDesatualizado) console.warn('AVISO: dist/critico.css nasceu de outro bundle — rode node scripts/critico.mjs e depois npm run build');
    /* C1: SEM rel=preload. O preload as=style entrava no grafo do Lantern
       como dependência de alta prioridade da pintura, e o FCP simulado
       ficava preso em ~4,3s mesmo com o CSS assíncrono de verdade (a
       ablação g provou: bloquear o bundle dava FCP ~2,5s). O padrão
       media=print baixa com prioridade Low e sem bloquear render; o
       onload troca para all. No navegador real muda pouco — o crítico
       cobre a dobra e o fouc.mjs é o juiz —; na conta do simulador muda
       tudo. Quem mexer no head MANTÉM este padrão (regra no AUDITORIA). */
    const blocoAsync = [
      `<style id="css-critico">${criticoCss}</style>`,
      `  <link rel="stylesheet" href="./${nomeCss}" media="print" onload="this.media='all';this.onload=null">`,
      `  <noscript><link rel="stylesheet" href="./${nomeCss}"></noscript>`,
    ].join('\n');
    /* Reconstrução por posição, não por regex: o bloco vai do
       <style id="css-critico"> até o fim da cadeia de </noscript> — a
       cadeia, porque uma âncora anterior chegou a deixar um fechamento
       órfão e o splice engole (auto-cura). Sem bloco ainda (primeiro
       build), o alvo é o link bloqueante puro. */
    const iniBloco = html.indexOf('<style id="css-critico">');
    if (iniBloco >= 0) {
      const FIM = '</noscript>';
      let fimBloco = html.indexOf(FIM, iniBloco);
      if (fimBloco < 0) throw new Error('bloco crítico sem </noscript> — index.html corrompido');
      fimBloco += FIM.length;
      while (html.startsWith(FIM, fimBloco)) fimBloco += FIM.length;
      html = html.slice(0, iniBloco) + blocoAsync + html.slice(fimBloco);
    } else {
      html = html.replace(`<link rel="stylesheet" href="./${nomeCss}">`, blocoAsync);
    }
  }

  /* ── Preloads de fonte: só os .hero (E1). Os antigos (qualquer fonte de
     css/fonts) saem; a query ?v= é o hash do arquivo, então o preload
     continua batendo byte a byte com o url() do bundle. */
  html = html.replace(/[ \t]*<link rel="preload" href="\.\/css\/fonts\/[^"]*" as="font"[^>]*>\r?\n/g, '');
  const preloadsHero = heroes.map((h) => `  <link rel="preload" href="${urlHero(h, './css/fonts/')}" as="font" type="font/woff2" crossorigin>`).join('\n') + '\n';
  if (!/[ \t]*<link rel="preconnect"/.test(html)) throw new Error('âncora dos preloads (preconnect) não encontrada no head');
  // replacer por função: as URLs têm caracteres que o padrão $ interpretaria
  html = html.replace(/[ \t]*<link rel="preconnect"/, (m) => preloadsHero + m);

  /* ── Injetor das faces completas depois do load (E1): mesmo padrão do
     GSAP pós-LCP. Antes do load, texto fora do intervalo do hero fica nos
     fallbacks métricos; depois, todo caractere renderiza da webfont. */
  const injetor = `<script id="fontes-completas">(function(){var c=${JSON.stringify(facesCompletas.join('\n'))};function go(){requestAnimationFrame(function(){var s=document.createElement('style');s.textContent=c;document.head.appendChild(s)})}if(document.readyState==='complete'){go()}else{addEventListener('load',go)}})();</script>`;
  if (/<script id="fontes-completas">[\s\S]*?<\/script>/.test(html)) {
    html = html.replace(/<script id="fontes-completas">[\s\S]*?<\/script>/, () => injetor);
  } else {
    html = html.replace('</body>', injetor + '\n</body>');
  }

  /* ── JS: minifica arquivo por arquivo, mantendo posição e atributos ────
     A tag pode estar apontando para a fonte (primeiro build) OU para um
     dist/ de build anterior (reconstrução) — nos dois casos a FONTE é
     script/<nome>.js, e é dela que o novo arquivo sai. Sem isso, a
     reconstrução não reconstruía nada. */
  const tagsJs = [...html.matchAll(/<script([^>]*)\ssrc="\.\/(?:script\/([\w-]+)\.js[^"]*|dist\/script\/([\w-]+)\.[0-9a-f]{8}\.js)"([^>]*)><\/script>/g)];
  for (const m of tagsJs) {
    const nome = m[2] || m[3];
    const rel = `script/${nome}.js`;
    const jsMin = (await transform(ler(rel), { loader: 'js', minify: true })).code;
    const h = hash8(jsMin);
    const novoRel = `dist/script/${nome}.${h}.js`;
    for (const f of fs.readdirSync(path.join(DIST, 'script'))) {
      if (new RegExp(`^${nome}\\.[0-9a-f]{8}\\.js$`).test(f) && f !== `${nome}.${h}.js`) fs.rmSync(path.join(DIST, 'script', f));
    }
    fs.writeFileSync(path.join(RAIZ, novoRel), jsMin);
    manifest.fontes[rel] = novoRel;
    html = html.replace(m[0], `<script${m[1]} src="./${novoRel}"${m[4]}></script>`);
  }

  fs.writeFileSync(path.join(RAIZ, 'index.html'), html);
  const secundarias = await construirSecundarias({ manifest, nomeCssHome: nomeCss, facesCompletas, htmlHome: html });
  const obrigado = construirObrigado({ htmlHome: html });
  const pag404 = await construir404({ manifest, nomeCssHome: nomeCss, facesCompletas, htmlHome: html });

  fs.writeFileSync(path.join(DIST, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
  console.log(`build ok: ${nomeCss} + ${tagsJs.length} js${secundarias.map((s) => ` | ${s}`).join('')}${obrigado ? ` | obrigado: ${obrigado}` : ''}${pag404 ? ` | 404: ${pag404}` : ''}`);
  return manifest;
}

/* ── Páginas secundárias: /regulamento/ e /politica-de-privacidade/ (regra 27)
   Mesmo build, mesmas réguas, o MESMO layout (classes reg-*, o
   regulamento.css e o regulamento.js valem para as duas). O
   <pasta>/index.html é o LAYOUT (editado à mão, fora dos marcadores
   <!-- build:x --> … <!-- /build:x -->); o build preenche os marcadores a
   cada execução:
     css      crítico DESTA página (dist/critico-<chave>.css, gerado pelo
              critico.mjs) + o bundle da home + dist/regulamento.<h>.css
              (ambos assíncronos, padrão da regra 18) + as faces .sub
              (completas, as mesmas da home) com preload das que pintam a
              primeira tela: NCS (h1) e TT Fors Regular (corpo). Os .hero
              da home cobrem "REGULAMENTO" (U+41–56), mas não o corpo (é,
              ã, ê, ó, õ, J, W…): seriam dois mecanismos para economizar
              5,6KB. Nenhum subset novo.
     nav      o <nav> da home, ADAPTADO: sem data-aos, sem a classe da
              tarja, com .scroll fixa (fundo sólido — o topo aqui é branco),
              âncoras e assets com ../, aria-current no link da própria
              página e os links para as outras secundárias relativos
              (../regulamento/), sem o salto do 301 da raiz.
     rodape   o <footer> da home, com o mesmo ajuste de caminhos.
     sumario  a lista das seções, gerada dos h2 do conteúdo.
     conteudo <pasta>/conteudo.html (FONTE do texto — só muda junto com
              a sonda de fidelidade), mais a interface que não é texto da
              página: tempo de leitura, sumário do celular e as âncoras das
              seções — tudo marcado data-chrome, que a sonda ignora.
   Os <script src="../script/x.js"> viram dist/script/x.<hash>.js como na
   home. A data do conteúdo (<time datetime>) alimenta o JSON-LD
   (dateModified) e o cabeçalho de impressão. Página nova = uma linha em
   SECUNDARIAS + a pasta com index.html e conteudo.html + o critico.mjs, o
   npm run check e o .htaccess (o 404 do conteudo.html). */
const SECUNDARIAS = [
  { pasta: 'regulamento', chave: 'regulamento', id: 'regulamento', sumario: 'Neste regulamento', impressao: 'Regulamento Zero7 — atualizado em', noSite: 'https://zero7.com.br/regulamento/' },
  { pasta: 'politica-de-privacidade', chave: 'politica', id: 'politica', sumario: 'Nesta política', impressao: 'Política de Privacidade Zero7 — atualizada em', noSite: 'https://zero7.com.br/politica-de-privacidade/' },
];
const desatualizadoDe = (chave) => `critico${chave[0].toUpperCase()}${chave.slice(1)}Desatualizado`;

async function construirSecundarias(ctx) {
  const presentes = SECUNDARIAS.filter((s) => fs.existsSync(path.join(RAIZ, s.pasta, 'index.html')));
  if (!presentes.length) return [];
  /* CSS das secundárias, um só para todas, mesmo esquema de hash */
  const cssReg = (await transform(reescreverUrls(ler('css/regulamento.css'), 'css'), { loader: 'css', minify: true })).code;
  const hReg = hash8(cssReg);
  const nomeCssReg = `dist/regulamento.${hReg}.css`;
  for (const f of fs.readdirSync(DIST)) if (/^regulamento\.[0-9a-f]{8}\.css$/.test(f) && f !== `regulamento.${hReg}.css`) fs.rmSync(path.join(DIST, f));
  fs.writeFileSync(path.join(RAIZ, nomeCssReg), cssReg);
  const saida = [];
  for (const cfg of presentes) saida.push(`${cfg.pasta}: ${await construirSecundaria(cfg, { ...ctx, nomeCssReg })}`);
  return saida;
}

async function construirSecundaria(cfg, { manifest, nomeCssHome, nomeCssReg, facesCompletas, htmlHome }) {
  const PASTA = cfg.pasta;
  let pag = ler(`${PASTA}/index.html`);
  const fonte = ler(`${PASTA}/conteudo.html`).replace(/<!--[\s\S]*?-->/g, '').trim();
  const texto = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const arq = `${PASTA}/conteudo.html`;

  /* 1) o conteúdo tem a forma que o layout espera — senão, LANÇA */
  if ((fonte.match(/<h1[\s>]/g) || []).length !== 1) throw new Error(`${arq}: precisa de exatamente um <h1>`);
  const h2s = [...fonte.matchAll(new RegExp(`<h2 id="(${cfg.id}-(\\d{2})-[a-z0-9-]+)">([\\s\\S]*?)<\\/h2>`, 'g'))];
  if ((fonte.match(/<h2[\s>]/g) || []).length !== h2s.length) throw new Error(`${arq}: todo <h2> precisa de id="${cfg.id}-NN-slug"`);
  h2s.forEach((m, i) => { if (Number(m[2]) !== i + 1) throw new Error(`${arq}: seções fora de ordem (${m[1]} na posição ${i + 1})`); });
  if (new Set(h2s.map((m) => m[1])).size !== h2s.length) throw new Error(`${arq}: id de seção repetido`);
  const data = fonte.match(/<time datetime="(\d{4})-(\d{2})-(\d{2})">/);
  if (!data) throw new Error(`${arq}: falta <time datetime="AAAA-MM-DD"> da última atualização`);
  const [, aaaa, mm, dd] = data;

  /* 2) compõe o artigo */
  const itens = h2s.map(([, id, num, inner]) => ({ id, num: Number(num), titulo: texto(inner.replace(/<span class="reg-num">[^<]*<\/span>/, '')) }));
  const lista = (ind) => [
    `${ind}<ol class="reg-sumario-lista">`,
    ...itens.map((i) => `${ind}  <li><a href="#${i.id}"><span class="reg-sumario-num">${i.num}.</span> <span>${i.titulo}</span></a></li>`),
    `${ind}</ol>`,
  ].join('\n');
  const palavras = texto(fonte).split(' ').filter(Boolean).length;
  const minutos = Math.max(1, Math.round(palavras / 200));
  const icone = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
  let art = fonte
    .replace(/(<p class="reg-atualizacao">[\s\S]*?<\/p>)/, (m) => `<div class="reg-meta">\n      ${m}\n      <p class="reg-tempo" data-chrome><span aria-hidden="true">·</span>${minutos} min de leitura</p>\n    </div>`)
    .replace('</header>', () => `</header>\n\n  <details class="reg-sumario-movel" data-chrome>\n    <summary>${cfg.sumario}</summary>\n    <nav aria-label="${cfg.sumario}">\n${lista('      ')}\n    </nav>\n  </details>`)
    .replace(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g, (m, id, inner) =>
      `<div class="reg-titulo">\n      ${m}\n      <a class="reg-ancora" href="#${id}" data-chrome aria-label="Copiar o link da seção ${texto(inner)}">${icone}</a>\n    </div>`);
  if (!art.includes('class="reg-meta"') || !art.includes('reg-sumario-movel')) throw new Error(`${arq}: falta <header class="reg-cabeca"> com <p class="reg-atualizacao">`);

  /* 3) nav e rodapé: os da home, adaptados para ../ */
  const navHome = (htmlHome.match(/<nav\b[^>]*\bid="navigation"[^>]*>[\s\S]*?<\/nav>/) || [])[0];
  const rodapeHome = (htmlHome.match(/<footer id="footer">[\s\S]*?<\/footer>/) || [])[0];
  if (!navHome || !rodapeHome) throw new Error('não achei o <nav id="navigation"> ou o <footer id="footer"> no index.html');
  const adaptar = (h) => SECUNDARIAS.reduce((acc, s) => acc.split(`href="${s.noSite}"`).join(s === cfg ? 'href="./" aria-current="page"' : `href="../${s.pasta}/"`), h
    .replace(/\s+data-aos(?:-[a-z-]+)?="[^"]*"/g, '')
    .replace(/ aria-current="page"/g, '')
    .replace(/href="#home"/g, 'href="../"')
    .replace(/href="#([^"]+)"/g, 'href="../#$1"')
    .replace(/(src|href)="\.\/assets\//g, '$1="../assets/'));
  const nav = adaptar(navHome).replace(/^<nav\b[^>]*>/, (tag) => {
    const classes = ((tag.match(/class="([^"]*)"/) || [])[1] || '').split(/\s+/).filter((c) => c && !/^active/.test(c));
    classes.push('scroll');
    const semClasse = tag.replace(/\s+class="[^"]*"/, '');
    return semClasse.replace(/>$/, ` class="${classes.join(' ')}">`);
  });
  const rodape = adaptar(rodapeHome);

  /* 4) faces .sub (as completas da home, com caminho ../) + preloads */
  const faces = facesCompletas.map((f) => f.replace(/url\(\s*(['"]?)\.\/css\/fonts\//g, 'url($1../css/fonts/'));
  const urlDe = (f) => (f.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/) || [])[1];
  const preloadar = faces.filter((f) => /font-family:\s*'NCS Radhiumz'/.test(f) || (/font-family:\s*'TT Fors Trial'/.test(f) && /font-weight:\s*400\b/.test(f))).map(urlDe);
  if (preloadar.length !== 2) throw new Error(`${PASTA}: esperava 2 faces para preload (NCS, TT Regular), achei ${preloadar.length}`);

  /* 5) bloco de CSS: crítico (se houver e for deste par de bundles) */
  const CRITICO = `dist/critico-${cfg.chave}.css`;
  const META = `dist/critico-${cfg.chave}.meta.json`;
  const FLAG = desatualizadoDe(cfg.chave);
  const metaCritico = fs.existsSync(path.join(RAIZ, META)) ? JSON.parse(ler(META)) : null;
  const hashDe = (rel) => crypto.createHash('sha256').update(fs.readFileSync(path.join(RAIZ, rel), 'utf8')).digest('hex').slice(0, 8);
  const linhas = [];
  for (const u of preloadar) linhas.push(`  <link rel="preload" href="${u}" as="font" type="font/woff2" crossorigin>`);
  if (metaCritico && fs.existsSync(path.join(RAIZ, CRITICO))) {
    manifest[FLAG] = metaCritico.hashes?.home !== hashDe(nomeCssHome) || metaCritico.hashes?.regulamento !== hashDe(nomeCssReg);
    if (manifest[FLAG]) console.warn(`AVISO: ${CRITICO} nasceu de outros bundles — rode node scripts/critico.mjs e depois npm run build`);
    const critico = fs.readFileSync(path.join(RAIZ, CRITICO), 'utf8').replace(/<\/style/gi, '<\\/style');
    linhas.push(`  <style id="css-critico">${critico}</style>`);
    for (const n of [nomeCssHome, nomeCssReg]) linhas.push(`  <link rel="stylesheet" href="../${n}" media="print" onload="this.media='all';this.onload=null">`);
    linhas.push(`  <noscript><link rel="stylesheet" href="../${nomeCssHome}"><link rel="stylesheet" href="../${nomeCssReg}"></noscript>`);
  } else {
    // primeiro build: bloqueante, até o critico.mjs gerar o crítico desta página
    manifest[FLAG] = true;
    for (const n of [nomeCssHome, nomeCssReg]) linhas.push(`  <link rel="stylesheet" href="../${n}">`);
  }
  // as .sub DEPOIS dos links: na cascata vencem as faces .hero que o bundle
  // da home declara para as mesmas famílias
  linhas.push(`  <style id="fontes-regulamento">${faces.join('\n')}</style>`);

  /* 6) preenche os marcadores */
  const entre = (h, nome, novo) => {
    const ini = `<!-- build:${nome} -->`, fim = `<!-- /build:${nome} -->`;
    const a = h.indexOf(ini), b = h.indexOf(fim);
    if (a < 0 || b < a) throw new Error(`${PASTA}/index.html: marcador build:${nome} ausente`);
    const recuo = (h.slice(0, a).match(/[ \t]*$/) || [''])[0];
    return h.slice(0, a + ini.length) + '\n' + novo + '\n' + recuo + h.slice(b);
  };
  pag = entre(pag, 'css', linhas.join('\n'));
  pag = entre(pag, 'nav', '  ' + nav);
  pag = entre(pag, 'sumario', lista('          '));
  pag = entre(pag, 'conteudo', art);
  pag = entre(pag, 'rodape', '  ' + rodape);
  pag = pag.replace(/"dateModified": "\d{4}-\d{2}-\d{2}"/, `"dateModified": "${aaaa}-${mm}-${dd}"`);
  pag = pag.replace(/(<p class="reg-impressao"[^>]*>)[^<]*(<\/p>)/, `$1${cfg.impressao} ${dd}/${mm}/${aaaa}$2`);

  /* 7) JS da página: mesmo minify com hash da home */
  const tags = [...pag.matchAll(/<script([^>]*)\ssrc="\.\.\/(?:script\/([\w-]+)\.js[^"]*|dist\/script\/([\w-]+)\.[0-9a-f]{8}\.js)"([^>]*)><\/script>/g)];
  const js = {};
  for (const m of tags) {
    const nome = m[2] || m[3];
    const jsMin = (await transform(ler(`script/${nome}.js`), { loader: 'js', minify: true })).code;
    const h = hash8(jsMin);
    const novoRel = `dist/script/${nome}.${h}.js`;
    for (const f of fs.readdirSync(path.join(DIST, 'script'))) {
      if (new RegExp(`^${nome}\\.[0-9a-f]{8}\\.js$`).test(f) && f !== `${nome}.${h}.js`) fs.rmSync(path.join(DIST, 'script', f));
    }
    fs.writeFileSync(path.join(RAIZ, novoRel), jsMin);
    js[`script/${nome}.js`] = novoRel;
    pag = pag.replace(m[0], `<script${m[1]} src="../${novoRel}"${m[4]}></script>`);
  }

  fs.writeFileSync(path.join(RAIZ, PASTA, 'index.html'), pag);
  manifest[cfg.chave] = { pasta: PASTA, css: nomeCssReg, js, palavras, minutosDeLeitura: minutos, secoes: itens.length, preload: preloadar };
  return `${nomeCssReg} + ${tags.length} js, ${itens.length} seções, ${palavras} palavras (${minutos} min)`;
}

/* ── Páginas de obrigado: pedido-registrado/ e as 8 subpastas por plano ──
   O que elas têm em comum com a home — nav, #contato e o rodapé (footer,
   #pagamento e #author) — vem DA HOME a cada build, entre os marcadores
   <!-- build:nav|contato|rodape -->. Antes eram cópias à mão e ficaram
   para trás (botão Comunidade, card do WhatsApp, CNPJ, selo do RA sob
   demanda, .avif dos meios de pagamento, ano automático). O resto da
   página (head, #obrigado, scripts) continua editado à mão, com o CSS e o
   JS soltos e o ?v= de sempre (regra 25 do README) — só os blocos
   compartilhados passaram a ser do build.
   Adaptação: caminhos ./ viram ../ (ou ../../ nas subpastas), âncoras da
   home (#plan) apontam para a home, a nav perde a classe da tarja (aqui
   não há tarja) e o aria-current. O data-aos fica: estas páginas carregam
   o AOS. O fim de linha de cada arquivo é preservado (CRLF). */
function construirObrigado({ htmlHome }) {
  const PASTA = 'pedido-registrado';
  if (!fs.existsSync(path.join(RAIZ, PASTA))) return null;
  const paginas = [`${PASTA}/index.html`, ...fs.readdirSync(path.join(RAIZ, PASTA), { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(RAIZ, PASTA, d.name, 'index.html')))
    .map((d) => `${PASTA}/${d.name}/index.html`)];
  const home = htmlHome.replace(/\r\n/g, '\n');
  const blocos = {
    nav: (home.match(/<nav\b[^>]*\bid="navigation"[^>]*>[\s\S]*?<\/nav>/) || [])[0],
    contato: (home.match(/<section id="contato"[^>]*>[\s\S]*?\n {2}<\/section>/) || [])[0],
    rodape: (home.match(/<footer id="footer">[\s\S]*?<section id="author">[\s\S]*?\n {2}<\/section>/) || [])[0],
  };
  for (const [nome, b] of Object.entries(blocos)) if (!b) throw new Error(`obrigado: não achei o bloco ${nome} no index.html`);
  const adaptar = (h, pre) => h
    .replace(/ aria-current="page"/g, '')
    .replace(/href="#home"/g, `href="${pre}"`)
    .replace(/href="#([^"]+)"/g, `href="${pre}#$1"`)
    .replace(/(src|href|srcset)="\.\//g, `$1="${pre}`)
    .replace(/^<nav\b[^>]*>/, (tag) => tag.replace(/\s+class="([^"]*)"/, (m, c) => {
      const resto = c.split(/\s+/).filter((x) => x && !/^active/.test(x));
      return resto.length ? ` class="${resto.join(' ')}"` : '';
    }));
  for (const rel of paginas) {
    const arq = path.join(RAIZ, rel);
    const original = fs.readFileSync(arq, 'utf8');
    const crlf = original.includes('\r\n');
    const pre = '../'.repeat(rel.split('/').length - 1);
    let pag = original.replace(/\r\n/g, '\n');
    for (const [nome, bloco] of Object.entries(blocos)) {
      const ini = `<!-- build:${nome} -->`, fim = `<!-- /build:${nome} -->`;
      const a = pag.indexOf(ini), b = pag.indexOf(fim);
      if (a < 0 || b < a) throw new Error(`${rel}: marcador build:${nome} ausente`);
      const recuo = (pag.slice(0, a).match(/[ \t]*$/) || [''])[0];
      pag = pag.slice(0, a + ini.length) + '\n  ' + adaptar(bloco, pre) + '\n' + recuo + pag.slice(b);
    }
    if (crlf) pag = pag.replace(/\n/g, '\r\n');
    if (pag !== original) fs.writeFileSync(arq, pag);
  }
  return `${paginas.length} páginas (nav, contato, rodapé da home)`;
}

/* ── Página 404 do domínio: 404/index.html (regra 32) ──────────────────────
   Servida pelo ErrorDocument da raiz em QUALQUER endereço inexistente
   (/x/, /home/a/b/…), então tudo sai ABSOLUTO, com /home/ na frente:
     css     o bundle da home (dist/home.<h>.css, bloqueante — página sem
             crítico próprio) + as faces .sub completas (o texto tem ã, á,
             que os .hero não cobrem) com preload da TT Fors Regular.
     nav     o <nav> da home, sem data-aos (sem AOS aqui), sem a classe da
             tarja, sem aria-current, com .scroll fixa (sem o global.js
             ninguém alterna a classe), âncoras e assets em /home/.
     rodape  footer + #pagamento + #author da home, mesmo ajuste.
   <script src="/home/script/x.js"> vira /home/dist/script/x.<h>.js.
   Sem rastreamento: o build LANÇA se achar GTM, Pixel, Hotjar, RD,
   Zendesk ou Merlin, ou qualquer caminho relativo. */
async function construir404({ manifest, nomeCssHome, facesCompletas, htmlHome }) {
  const REL = '404/index.html';
  if (!fs.existsSync(path.join(RAIZ, REL))) return null;
  const P = '/home/';
  const original = fs.readFileSync(path.join(RAIZ, REL), 'utf8');
  const crlf = original.includes('\r\n');
  let pag = original.replace(/\r\n/g, '\n');
  const home = htmlHome.replace(/\r\n/g, '\n');
  const navHome = (home.match(/<nav\b[^>]*\bid="navigation"[^>]*>[\s\S]*?<\/nav>/) || [])[0];
  const rodapeHome = (home.match(/<footer id="footer">[\s\S]*?<section id="author">[\s\S]*?\n {2}<\/section>/) || [])[0];
  if (!navHome || !rodapeHome) throw new Error('404: não achei o nav ou o rodapé (footer…#author) no index.html');
  const adaptar = (h) => h
    .replace(/\s+data-aos(?:-[a-z-]+)?="[^"]*"/g, '')
    .replace(/ aria-current="page"/g, '')
    .replace(/href="#home"/g, `href="${P}"`)
    .replace(/href="#([^"]+)"/g, `href="${P}#$1"`)
    .replace(/(src|href|srcset)="\.\//g, `$1="${P}`);
  const nav = adaptar(navHome).replace(/^<nav\b[^>]*>/, (tag) => {
    const classes = ((tag.match(/class="([^"]*)"/) || [])[1] || '').split(/\s+/).filter((c) => c && !/^active/.test(c));
    classes.push('scroll');
    return tag.replace(/\s+class="[^"]*"/, '').replace(/>$/, ` class="${classes.join(' ')}">`);
  });
  const rodape = adaptar(rodapeHome);

  const faces = facesCompletas.map((f) => f.replace(/url\(\s*(['"]?)\.\/css\/fonts\//g, `url($1${P}css/fonts/`));
  const urlDe = (f) => (f.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/) || [])[1];
  const preload = faces.filter((f) => /font-family:\s*'TT Fors Trial'/.test(f) && /font-weight:\s*400\b/.test(f)).map(urlDe);
  if (preload.length !== 1) throw new Error(`404: esperava 1 face para preload (TT Regular), achei ${preload.length}`);
  const css = [
    `  <link rel="preload" href="${preload[0]}" as="font" type="font/woff2" crossorigin>`,
    `  <link rel="stylesheet" href="${P}${nomeCssHome}">`,
    `  <style id="fontes-404">${faces.join('\n')}</style>`,
  ].join('\n');

  const entre = (h, nome, novo) => {
    const ini = `<!-- build:${nome} -->`, fim = `<!-- /build:${nome} -->`;
    const a = h.indexOf(ini), b = h.indexOf(fim);
    if (a < 0 || b < a) throw new Error(`${REL}: marcador build:${nome} ausente`);
    const recuo = (h.slice(0, a).match(/[ \t]*$/) || [''])[0];
    return h.slice(0, a + ini.length) + '\n' + novo + '\n' + recuo + h.slice(b);
  };
  pag = entre(pag, 'css', css);
  pag = entre(pag, 'nav', '  ' + nav);
  pag = entre(pag, 'rodape', '  ' + rodape);

  const tags = [...pag.matchAll(/<script([^>]*)\ssrc="\/home\/(?:script\/([\w-]+)\.js[^"]*|dist\/script\/([\w-]+)\.[0-9a-f]{8}\.js)"([^>]*)><\/script>/g)];
  const js = {};
  for (const m of tags) {
    const nome = m[2] || m[3];
    const jsMin = (await transform(ler(`script/${nome}.js`), { loader: 'js', minify: true })).code;
    const novoRel = `dist/script/${nome}.${hash8(jsMin)}.js`;
    fs.writeFileSync(path.join(RAIZ, novoRel), jsMin);
    js[`script/${nome}.js`] = novoRel;
    pag = pag.replace(m[0], `<script${m[1]} src="${P}${novoRel}"${m[4]}></script>`);
  }

  /* guardas: nada relativo, nada de rastreamento */
  const relativos = [...pag.matchAll(/\s(?:src|href|srcset)="(?!\/|https?:|#|mailto:|tel:|data:)[^"]*"/g)].map((m) => m[0].trim());
  if (relativos.length) throw new Error(`404: caminho relativo no HTML final: ${relativos.slice(0, 5).join(' ')}`);
  const rastreio = pag.replace(/<!--[\s\S]*?-->/g, '').match(/googletagmanager|google-analytics|gtag\(|fbq\(|connect\.facebook|metaPixel553|hotjar|rdstation|zdassets|zendesk|gomerlin/i);
  if (rastreio) throw new Error(`404: rastreamento no HTML final (${rastreio[0]})`);

  if (crlf) pag = pag.replace(/\n/g, '\r\n');
  if (pag !== original) fs.writeFileSync(path.join(RAIZ, REL), pag);
  manifest['404'] = { pasta: '404', css: nomeCssHome, js, preload };
  return `${nomeCssHome} + ${tags.length} js, caminhos absolutos`;
}

await construir();

if (process.argv.includes('--watch')) {
  console.log('observando css/ e script/…');
  let agendado = null;
  const disparar = () => {
    clearTimeout(agendado);
    agendado = setTimeout(() => construir().catch((e) => console.error(e.message)), 120);
  };
  fs.watch(path.join(RAIZ, 'css'), { recursive: true }, disparar);
  fs.watch(path.join(RAIZ, 'script'), disparar);
  // o texto das secundárias também — só o arquivo-fonte: a pasta tem o
  // index.html que o próprio build reescreve
  for (const s of SECUNDARIAS) if (fs.existsSync(path.join(RAIZ, s.pasta, 'conteudo.html'))) fs.watch(path.join(RAIZ, s.pasta, 'conteudo.html'), disparar);
}
