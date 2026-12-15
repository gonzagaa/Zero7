// Cupom da seção #plan em HTML/CSS (nov/2026). Uma fonte só para o markup:
// o bloco que está no index.html sai desta função, e o npm run tarja usa a
// mesma para injetar o "cupom" do campanha.json.
//
//   "cupom": {
//     "titulo": "Evolua no seu ritmo.",
//     "subtitulo": "==Sem prazo== para provar seu potencial\ne com ==75% OFF== em todos os planos.",
//     "cor": "#36DCC4",           (opcional; sem ela fica a paleta Água do CSS)
//     "codigo": "NATALZERO7"      (opcional; widget "Use o cupom no checkout:" + Copiar)
//   }
//
// Marcação no subtítulo: ==destaque== (cor + brilho, no máximo 2, porque o
// loop tem um tempo para cada), **negrito** (só peso), \n quebra a linha no
// desktop (no celular estreito o texto quebra sozinho). Texto, nunca HTML:
// < > & " são escapados.
//
// Sinal colado num ==destaque== (". , ; : ! ? ) %" depois, "( « “" antes)
// vai junto com ele, sem quebra de linha entre os dois (colarPontuacao).
//
// No index.html o componente fica entre <!-- cupom:inicio --> e
// <!-- cupom:fim -->; trocarCupom mexe só ali. A 1ª linha do bloco é
// <!-- cupom:fonte {…} --> com o "cupom" que o gerou: o teste:tarja
// regenera a partir dela e acusa edição à mão.

export const MARCA_INICIO = '<!-- cupom:inicio -->';
export const MARCA_FIM = '<!-- cupom:fim -->';
export const MAX_DESTAQUES = 2;

// Fundos medidos na área do cupom (bg2-1920.webp e "bg planos white.webp",
// faixa do topo central): escuro rgb(2,7,14), claro rgb(236,244,253).
// O alvo no claro é 5,5:1 sobre a MÉDIA, para sobrar folga até o pior pixel
// (medido: a média passa o pior pixel por ~0,2).
export const FUNDO_ESCURO = [2, 7, 14];
export const FUNDO_CLARO = [236, 244, 253];
export const CONTRASTE_MIN = 4.5;
const ALVO_CLARO = 5.5;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ---------------- cor ---------------- */
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbHex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const mistura = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
export const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

// Paleta dos dois temas a partir de uma cor. Devolve as variáveis que o
// css/cupom.css lê (--cze-* no escuro, --czc-* no claro) e os contrastes.
export function paletaDaCor(cor) {
  const c = hexRgb(cor);
  const branco = [255, 255, 255], preto = [0, 0, 0];
  // escuro: clareia até passar o alvo (dez/2026; simétrico ao claro). Cor que
  // já passa não muda (o #BEF227 da trader-perfeito sai igual)
  let s = 0, ce = c;
  while (contraste(ce, FUNDO_ESCURO) < ALVO_CLARO && s < 1) { s += 0.01; ce = mistura(c, branco, s); }
  const e = { d1: mistura(ce, branco, 0.45), d2: ce, f0: mistura(ce, preto, 0.15), f1: ce, f2: mistura(ce, branco, 0.45) };
  // claro: escurece até passar o alvo; o d2 vem um degrau abaixo
  let t = 0, d1 = c;
  while (contraste(d1, FUNDO_CLARO) < ALVO_CLARO && t < 1) { t += 0.01; d1 = mistura(c, preto, t); }
  const k = { d1, d2: mistura(c, preto, Math.min(1, t + 0.08)), f0: mistura(c, preto, 0.3), f1: mistura(c, preto, 0.12), f2: mistura(c, branco, 0.35) };
  const contrastes = {
    escuro: Math.min(contraste(e.d1, FUNDO_ESCURO), contraste(e.d2, FUNDO_ESCURO)),
    claro: Math.min(contraste(k.d1, FUNDO_CLARO), contraste(k.d2, FUNDO_CLARO)),
  };
  const rgba = (v, a) => `rgb(${v.map(Math.round).join(' ')} / ${a})`;
  const vars = {
    '--cze-d1': rgbHex(e.d1), '--cze-d2': rgbHex(e.d2), '--cze-f0': rgbHex(e.f0), '--cze-f1': rgbHex(e.f1), '--cze-f2': rgbHex(e.f2),
    '--cze-glow': rgba(c, 0.55), '--cze-glow2': rgba(c, 0.25),
    '--czc-d1': rgbHex(k.d1), '--czc-d2': rgbHex(k.d2), '--czc-f0': rgbHex(k.f0), '--czc-f1': rgbHex(k.f1), '--czc-f2': rgbHex(k.f2),
    '--czc-glow': rgba(k.f1, 0.45), '--czc-glow2': rgba(k.f1, 0.18),
  };
  return { vars, contrastes };
}

/* ---------------- texto com **negrito** e ==destaque== ---------------- */
// Devolve as linhas como listas de pedaços { tipo: 'texto'|'negrito'|'destaque', texto }.
export function lerMarcacao(s) {
  const linhas = [];
  let destaques = 0;
  for (const bruta of s.split('\n')) {
    const linha = bruta.trim();
    if (!linha) continue;
    const pedacos = [];
    const re = /(\*\*|==)([\s\S]*?)\1/g;
    let ult = 0, m;
    while ((m = re.exec(linha))) {
      if (m.index > ult) pedacos.push({ tipo: 'texto', texto: linha.slice(ult, m.index) });
      if (!m[2].trim()) return { erro: `marcação vazia em "${linha}"` };
      if (/\*\*|==/.test(m[2])) return { erro: `marcação dentro de marcação em "${linha}"` };
      pedacos.push({ tipo: m[1] === '==' ? 'destaque' : 'negrito', texto: m[2] });
      if (m[1] === '==') destaques++;
      ult = re.lastIndex;
    }
    if (ult < linha.length) pedacos.push({ tipo: 'texto', texto: linha.slice(ult) });
    if (pedacos.some((p) => p.tipo === 'texto' && /\*\*|==/.test(p.texto))) return { erro: `** ou == sem fechar em "${linha}"` };
    linhas.push(pedacos);
  }
  if (!linhas.length) return { erro: 'subtítulo vazio' };
  if (destaques > MAX_DESTAQUES) return { erro: `${destaques} destaques (==...==); o máximo é ${MAX_DESTAQUES}`, dica: 'o loop do brilho tem um tempo para cada destaque (0,9 s e 1,25 s, como no vídeo)' };
  return { linhas, destaques };
}

/* ---------------- campanha.json ---------------- */
// null quando não há bloco (nada muda); { erro } quando o bloco é inválido.
export function cupomDaCampanha(campanha) {
  const c = campanha ? campanha.cupom : undefined;
  if (c === undefined || c === null) return null;
  if (typeof c !== 'object' || Array.isArray(c)) return { erro: '"cupom" no campanha.json tem que ser um objeto { "titulo", "subtitulo", "cor" }' };
  const extras = Object.keys(c).filter((k) => !['titulo', 'subtitulo', 'cor', 'info', 'codigo'].includes(k));
  if (extras.length) return { erro: `"cupom" com campo desconhecido: ${extras.join(', ')}`, dica: 'campos aceitos: titulo, subtitulo, cor, info, codigo' };
  if (typeof c.titulo !== 'string' || !c.titulo.trim()) return { erro: '"cupom.titulo" tem que ser um texto não vazio' };
  if (/\n|\*\*|==/.test(c.titulo)) return { erro: '"cupom.titulo" é uma linha de texto puro (sem \\n, ** ou ==)' };
  if (typeof c.subtitulo !== 'string' || !c.subtitulo.trim()) return { erro: '"cupom.subtitulo" tem que ser um texto não vazio' };
  const sub = lerMarcacao(c.subtitulo);
  if (sub.erro) return { erro: `"cupom.subtitulo": ${sub.erro}`, dica: sub.dica };
  let paleta = null;
  if (c.cor !== undefined && c.cor !== null) {
    if (typeof c.cor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(c.cor)) return { erro: `"cupom.cor" tem que ser #RRGGBB (veio ${JSON.stringify(c.cor)})` };
    paleta = paletaDaCor(c.cor);
    if (paleta.contrastes.escuro < CONTRASTE_MIN) return { erro: `"cupom.cor" ${c.cor} é escura demais para o tema escuro (contraste ${paleta.contrastes.escuro.toFixed(2)}:1, mínimo ${CONTRASTE_MIN})`, dica: 'use uma cor mais clara; o tema claro é escurecido automaticamente' };
    if (paleta.contrastes.claro < CONTRASTE_MIN) return { erro: `"cupom.cor" ${c.cor} não chega a ${CONTRASTE_MIN}:1 no tema claro` };
  }
  let info = null;
  if (c.info !== undefined && c.info !== null) {
    info = infoDoCupom(c.info);
    if (info.erro) return { erro: `"cupom.info": ${info.erro}`, dica: info.dica };
  }
  let codigo = null;
  if (c.codigo !== undefined && c.codigo !== null) {
    if (typeof c.codigo !== 'string' || !RE_CODIGO.test(c.codigo)) return { erro: `"cupom.codigo" tem que ser o código do cupom, 3 a 30 letras maiúsculas, números, - ou _ (veio ${JSON.stringify(c.codigo)})`, dica: 'ex.: "NATALZERO7"' };
    codigo = c.codigo;
    if (c.subtitulo.toUpperCase().includes(codigo)) return { erro: `"cupom.subtitulo" repete o código ${codigo}, que já aparece no widget de copiar`, dica: 'tire a frase do cupom do subtítulo (o widget mostra "Use o cupom no checkout: ' + codigo + '")' };
  }
  const fonte = { titulo: c.titulo.trim(), subtitulo: c.subtitulo, ...(c.cor ? { cor: c.cor } : {}), ...(c.info ? { info: c.info } : {}), ...(codigo ? { codigo } : {}) };
  return { titulo: c.titulo.trim(), linhas: sub.linhas, cor: c.cor || null, paleta, info, codigo, fonte };
}

export const RE_CODIGO = /^[A-Z0-9][A-Z0-9_-]{2,29}$/;

/* ---------------- "info": botão + popup que explica a campanha ----------------
   "info": { "rotulo", "titulo", "texto", "nota", "fim" } dentro de "cupom".
   rotulo  — texto do botão abaixo do cupom ("Como funciona o desafio")
   titulo  — título do popup
   texto   — corpo; \n separa parágrafos, **negrito** destaca (sem ==)
   nota    — opcional, bloco de observação no fim (texto puro)
   fim     — OPCIONAL. Data, hora e fuso (2026-12-14T23:59:59-03:00): depois dela o
             botão e o popup somem sozinhos (inline antes da 1ª pintura e,
             com a página aberta, por um setTimeout no script/cupom.js). */
export const RE_DATA_FIM = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$/;
function infoDoCupom(i) {
  if (typeof i !== 'object' || Array.isArray(i)) return { erro: 'tem que ser um objeto { "rotulo", "titulo", "texto", "nota", "fim" }' };
  const extras = Object.keys(i).filter((k) => !['rotulo', 'titulo', 'texto', 'nota', 'fim'].includes(k));
  if (extras.length) return { erro: `campo desconhecido: ${extras.join(', ')}`, dica: 'campos aceitos: rotulo, titulo, texto, nota, fim' };
  for (const k of ['rotulo', 'titulo', 'texto']) if (typeof i[k] !== 'string' || !i[k].trim()) return { erro: `"${k}" tem que ser um texto não vazio` };
  for (const k of ['rotulo', 'titulo']) if (/\n|\*\*|==/.test(i[k])) return { erro: `"${k}" é uma linha de texto puro (sem \\n, ** ou ==)` };
  if (i.nota !== undefined && (typeof i.nota !== 'string' || !i.nota.trim() || /\n|\*\*|==/.test(i.nota))) return { erro: '"nota" é opcional; se vier, é uma linha de texto puro (sem \\n, ** ou ==)' };
  if (i.fim !== undefined && (typeof i.fim !== 'string' || !RE_DATA_FIM.test(i.fim) || Number.isNaN(Date.parse(i.fim)))) return { erro: `"fim" tem que ter data, hora e fuso (veio ${JSON.stringify(i.fim)})`, dica: 'ex.: "2026-12-14T23:59:59-03:00"' };
  if (/==/.test(i.texto)) return { erro: '"texto" aceita **negrito** e \\n, não ==destaque==' };
  const t = lerMarcacao(i.texto);
  if (t.erro) return { erro: `"texto": ${t.erro}` };
  return { rotulo: i.rotulo.trim(), titulo: i.titulo.trim(), paragrafos: t.linhas, nota: i.nota ? i.nota.trim() : null, fim: i.fim || null };
}

// O texto corrido do "info", sem a marcação: é o que o leitor lê (o teste
// confere palavra por palavra contra o texto aprovado).
export const textoDoInfo = (info) => info.paragrafos.map((l) => l.map((p) => p.texto).join('')).join(' ');

/* ---------------- pontuação colada num destaque ---------------- */
// O destaque é inline-block: entre ele e um "." colado o navegador pode
// quebrar a linha, e o sinal descia sozinho para o começo da linha seguinte
// (trader-perfeito, dez/2026: ". Conquiste até…"). Sinal colado ANTES
// (abre) ou DEPOIS (fecha) de um ==destaque==, sem espaço, vai junto com
// ele num span sem quebra (.cupom-z7__cola, white-space: nowrap).
const COLA_ANTES = /[(\[«“"'‘¿¡]+$/;
const COLA_DEPOIS = /^[.,;:!?…)\]»”"'’%]+/;
export function colarPontuacao(pedacos) {
  const out = pedacos.map((p) => ({ ...p }));
  for (let k = 0; k < out.length; k++) {
    if (out[k].tipo !== 'destaque') continue;
    const ant = out[k - 1], prox = out[k + 1];
    const antes = ant && ant.tipo === 'texto' ? (ant.texto.match(COLA_ANTES) || [''])[0] : '';
    const depois = prox && prox.tipo === 'texto' ? (prox.texto.match(COLA_DEPOIS) || [''])[0] : '';
    if (antes) ant.texto = ant.texto.slice(0, -antes.length);
    if (depois) prox.texto = prox.texto.slice(depois.length);
    out[k].antes = antes;
    out[k].depois = depois;
  }
  return out.filter((p) => p.tipo !== 'texto' || p.texto);
}

// A fonte do cupom vai num comentário no começo do bloco: o teste regenera o
// bloco a partir dela e acusa edição à mão, com qualquer campanha no ar.
const MARCA_FONTE = 'cupom:fonte';
// < > & viram \u003c \u003e \u0026 (texto nunca vira HTML, nem no comentário)
// e "--" vira "-\u002d" (não fecha o comentário antes da hora)
const fonteComentario = (f) => `<!-- ${MARCA_FONTE} ${JSON.stringify(f).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/--/g, '-\\u002d')} -->`;
export function fonteDoBloco(html) {
  const ini = html.indexOf(MARCA_INICIO), fim = html.indexOf(MARCA_FIM);
  if (ini < 0 || fim < ini) return null;
  const m = html.slice(ini, fim).match(/<!-- cupom:fonte (\{[\s\S]*?\}) -->/);
  return m ? JSON.parse(m[1]) : null;
}

/* ---------------- número + unidade sem quebra ---------------- */
// "75% / OFF" partido no celular (natal-do-trader-cupom, dez/2026). Ao gerar
// o HTML, número + unidade separados por espaço ("75% OFF", "R$ 60 mil",
// "R$ 1.247,00", "60 dias", "12 x") vão num span com white-space: nowrap
// (.cupom-z7__sq). Só tags: o TEXTO não ganha caractere nenhum (nem NBSP),
// então campanha.json, campanha-atual.json e o texto lido no site seguem
// iguais. Sem espaço dentro ("12x", "75%") não há o que proteger.
const UNIDADES = '%\\s?OFF|OFF|mil|milh(?:ão|ões)|bi|reais|dias?|horas?|h|min|meses|mês|anos?|contratos?|pontos?|vezes|x';
const RE_NUM_UNIDADE = new RegExp(`(?:R\\$\\s)?(?<![\\p{L}\\d.,])\\d[\\d.,]*(?:\\s?(?:${UNIDADES})(?![\\p{L}\\d]))?`, 'giu');
export function semQuebraNumero(textoEscapado) {
  return textoEscapado.replace(RE_NUM_UNIDADE, (m) => (/\s/.test(m) ? `<span class="cupom-z7__sq">${m}</span>` : m));
}

/* ---------------- markup ---------------- */
export function markupCupom(cupom, indent = '          ') {
  let n = 0;
  const pedaco = (p) => {
    const t = esc(p.texto);
    if (p.tipo === 'texto') return semQuebraNumero(t);
    if (p.tipo === 'negrito') return `<b class="cupom-z7__b">${semQuebraNumero(t)}</b>`;
    n++;
    const d = `<strong class="cupom-z7__d cupom-z7__d--${n}"><span class="cupom-z7__dt">${t}</span><span class="cupom-z7__br" aria-hidden="true"><span class="cupom-z7__brt" data-t="${t}"></span></span></strong>`;
    return p.antes || p.depois ? `<span class="cupom-z7__cola">${esc(p.antes || '')}${d}${esc(p.depois || '')}</span>` : d;
  };
  const estilo = cupom.paleta ? ` style="${[...Object.entries(cupom.paleta.vars), ['--cz-cor', cupom.cor.toUpperCase()]].map(([k, v]) => `${k}:${v}`).join(';')}"` : '';
  const i = indent;
  return [
    ...(cupom.fonte ? [`${i}${fonteComentario(cupom.fonte)}`] : []),
    `${i}<div class="cupom-z7" data-cupom${estilo}>`,
    `${i}  <p class="cupom-z7__titulo"><span class="cupom-z7__mask"><span class="cupom-z7__mi">${semQuebraNumero(esc(cupom.titulo))}</span></span></p>`,
    `${i}  <span class="cupom-z7__filete" aria-hidden="true"><span class="cupom-z7__luz"></span></span>`,
    `${i}  <p class="cupom-z7__sub">`,
    ...cupom.linhas.map((l) => `${i}    <span class="cupom-z7__linha">${colarPontuacao(l).map(pedaco).join('')}</span>`),
    `${i}  </p>`,
    ...(cupom.codigo ? markupCopiar(cupom.codigo, `${i}  `) : []),
    ...(cupom.info ? markupInfo(cupom.info, `${i}  `) : []),
    // marcado antes da primeira pintura (quem chega por /home/#plan veria o
    // cupom pronto sumir para entrar); com movimento reduzido nada fica pendente.
    // Com "info", o mesmo inline esconde botão e popup se a data já passou
    // (window.__cupomInfoNow: a data mockada do harness, como o __veuNow).
    `${i}  <script>(function(c){${cupom.info && cupom.info.fim ? INLINE_FIM : ''}if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&'IntersectionObserver' in window)c.setAttribute('data-anim','pendente')})(document.currentScript.parentNode)</script>`,
    `${i}</div>`,
  ].join('\n');
}

const INLINE_FIM = "var b=c.querySelector('[data-cupom-info]');if(b&&(window.__cupomInfoNow||Date.now())>Date.parse(b.getAttribute('data-fim'))){b.hidden=true;var d=c.querySelector('dialog');if(d)d.remove()}";

const SVG_INFO = '<svg class="cupom-z7__info-ico" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="8.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 8.6v5.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="10" cy="5.9" r="1.1" fill="currentColor"/></svg>';
const SVG_FECHAR = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

// Botão (<button> de verdade, aria-haspopup="dialog") + <dialog>. O X e o
// "Entendi" fecham por <form method="dialog">, sem JS; o Esc é do navegador;
// o clique fora, o bloqueio do scroll e a volta do foco ficam no script/cupom.js
// (o mesmo padrão do modal da Central de Ajuda). data-lenis-prevent: a
// rolagem suave não sequestra o texto do popup.
function markupInfo(info, i) {
  const par = (l) => l.map((p) => (p.tipo === 'negrito' ? `<b>${esc(p.texto)}</b>` : esc(p.texto))).join('');
  return [
    `${i}<button type="button" class="cupom-z7__info" data-cupom-info${info.fim ? ` data-fim="${esc(info.fim)}"` : ''} aria-haspopup="dialog" aria-controls="cupom-info">${SVG_INFO}<span>${esc(info.rotulo)}</span></button>`,
    `${i}<dialog class="cupom-info" id="cupom-info" aria-labelledby="cupom-info-titulo">`,
    `${i}  <div class="cupom-info__painel" data-lenis-prevent>`,
    `${i}    <form method="dialog" class="cupom-info__fechar"><button type="submit" class="cupom-info__x" aria-label="Fechar">${SVG_FECHAR}</button></form>`,
    `${i}    <h2 class="cupom-info__titulo" id="cupom-info-titulo">${esc(info.titulo)}</h2>`,
    `${i}    <div class="cupom-info__texto">`,
    ...info.paragrafos.map((l) => `${i}      <p>${par(l)}</p>`),
    `${i}    </div>`,
    ...(info.nota ? [`${i}    <p class="cupom-info__nota">${esc(info.nota)}</p>`] : []),
    `${i}    <form method="dialog" class="cupom-info__rodape"><button type="submit" class="cupom-info__ok">Entendi</button></form>`,
    `${i}  </div>`,
    `${i}</dialog>`,
  ];
}

/* ---------------- "codigo": copiar o cupom (dez/2026, igual ao da LP) ----------------
   "Use o cupom no checkout:" + o código num ticket tracejado + botão "Copiar".
   O rótulo do botão vira "Copiado!" por 2 s (aria-live); a palavra mais
   longa fica invisível na mesma célula do grid, então a largura não muda
   (sem shift na volta). Se o navegador recusar a cópia, o script/cupom.js
   deixa o código selecionado para a pessoa copiar na mão. */
const SVG_COPIAR = '<svg class="cupom-z7__btn-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
function markupCopiar(codigo, i) {
  return [
    `${i}<div class="cupom-z7__copiar" data-cupom-copiar>`,
    `${i}  <span class="cupom-z7__copiar-rot">Use o cupom no checkout:</span>`,
    `${i}  <span class="cupom-z7__ticket"><strong class="cupom-z7__codigo" id="cupom-z7-codigo" data-cupom-codigo>${esc(codigo)}</strong><button type="button" class="cupom-z7__btn" aria-describedby="cupom-z7-codigo" data-cupom-btn>${SVG_COPIAR}<span class="cupom-z7__btn-txt"><span data-cupom-rotulo aria-live="polite">Copiar</span><span class="cupom-z7__btn-medida" aria-hidden="true">Copiado!</span></span></button></span>`,
    `${i}</div>`,
  ];
}

// Troca o que está entre as marcas. Lança se não houver exatamente um par.
export function trocarCupom(html, markup) {
  const ini = html.indexOf(MARCA_INICIO);
  const fim = html.indexOf(MARCA_FIM);
  if (ini < 0 || fim < 0 || fim < ini) throw new Error(`não achei ${MARCA_INICIO} … ${MARCA_FIM} no index.html`);
  if (html.indexOf(MARCA_INICIO, ini + 1) >= 0 || html.indexOf(MARCA_FIM, fim + 1) >= 0) throw new Error('mais de um par de marcas do cupom no index.html');
  const eol = html.includes('\r\n') ? '\r\n' : '\n';
  const antes = html.slice(ini + MARCA_INICIO.length, fim);
  const depois = eol + markup.replace(/\r?\n/g, eol) + eol + html.slice(html.lastIndexOf('\n', fim) + 1, fim);
  return { html: html.slice(0, ini + MARCA_INICIO.length) + depois + html.slice(fim), mudou: antes !== depois };
}

// O cupom aprovado em 23/11 (página de teste): é o que está no index.html.
export const CUPOM_APROVADO = {
  titulo: 'Evolua no seu ritmo.',
  subtitulo: '==Sem prazo== para provar seu potencial\ne com ==75% OFF== em todos os planos.',
};
