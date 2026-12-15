// Selo "Você leva N planos. Cada um sai por R$ Z" nos cards do #plan
// (natal-do-trader-cupom, dez/2026: compre um plano e ganhe outro igual).
//
// Liga pelo campanha.json: "planos": { "quantidade": 2 }. O npm run tarja
// injeta o selo nos 8 cards, logo abaixo do "ou R$ Y à vista", com Z
// calculado do planos.json (modo ativo). Sem o campo, os selos saem e o
// index.html volta exatamente ao de antes. O blackPlanos.js mantém o valor
// em dia quando o planos.json muda; o check (campanha-atual --conferir) trava
// se o valor do HTML não bater com o planos.json.
//
// Z = à vista ÷ N, cortando os centavos como a LP (lp-natal, precos.js:
// metadeEmReais): conta em centavos inteiros, para baixo. 761,75 → 380,87.

export const CLASSE = 'plano-leva';
const RE_SELO = / *<p class="plano-leva"[^>]*>[\s\S]*?<\/p>\r?\n/g;
const RE_AVISTA = /( *)<p class="js-price-avista">.*<\/p>(\r?\n)/g;

// ícone de presente da LP (pcard__presente), traço em currentColor
const SVG_PRESENTE = '<svg class="plano-leva__ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>';

// "planos" do campanha.json → { quantidade } | null | { erro }
export function levaDaCampanha(campanha) {
  const p = campanha && campanha.planos;
  if (p === undefined || p === null) return null;
  if (typeof p !== 'object' || Array.isArray(p) || Object.keys(p).some((k) => k !== 'quantidade')) return { erro: '"planos" no campanha.json é { "quantidade": N }' };
  if (!Number.isInteger(p.quantidade) || p.quantidade < 2 || p.quantidade > 9) return { erro: '"planos.quantidade" é um inteiro de 2 a 9 (quantos planos o cliente leva)' };
  return { quantidade: p.quantidade };
}

// "ou R$761,75 à vista" (ou "R$ 761,75") → "R$ 380,87" para N = 2; fora do formato: ''
export function valorPorPlano(texto, quantidade) {
  const m = /R\$\s*([\d.]+),(\d{2})/.exec(String(texto ?? ''));
  if (!m || !(quantidade >= 1)) return '';
  const centavos = Math.floor((Number(m[1].replaceAll('.', '')) * 100 + Number(m[2])) / quantidade);
  const reais = Math.floor(centavos / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `R$ ${reais},${String(centavos % 100).padStart(2, '0')}`;
}

export const textoDoSelo = (quantidade, valor) => `Você leva ${quantidade} planos. Cada um sai por ${valor}`;

export function markupSelo(quantidade, valor) {
  return `<p class="${CLASSE}" data-quantidade="${quantidade}">${SVG_PRESENTE}<span>Você leva ${quantidade} planos. Cada um sai por <span class="js-cada">${valor}</span></span></p>`;
}

// a chave do card (data-plan) em que está cada posição do HTML
function planoNaPosicao(html, pos) {
  const ini = html.lastIndexOf('data-plan="', pos);
  if (ini < 0) return null;
  return html.slice(ini + 11, html.indexOf('"', ini + 11));
}

// Tira os selos e, com quantidade, põe um abaixo de cada "à vista" dos cards,
// com o valor do modo ativo do planos.json. Devolve { html, mudou, selos }.
export function trocarSelos(html, planos, quantidade) {
  let h = html.replace(RE_SELO, '');
  const selos = [];
  if (quantidade) {
    const modo = planos && planos.config && planos.config.defaultMode;
    const tabela = planos && planos[modo];
    if (!tabela) throw new Error(`planos.json sem o modo padrão "${modo}"`);
    h = h.replace(RE_AVISTA, (linha, ind, eol, pos) => {
      const id = planoNaPosicao(h, pos);
      const cfg = id && tabela[id];
      const valor = cfg && valorPorPlano(cfg.avista, quantidade);
      if (!valor) throw new Error(`card "${id}": sem "avista" em R$ no modo "${modo}" do planos.json`);
      selos.push({ id, valor });
      return `${linha}${ind}${markupSelo(quantidade, valor)}${eol}`;
    });
    if (!selos.length) throw new Error('não achei o "ou R$ … à vista" (js-price-avista) dos cards no index.html');
  }
  return { html: h, mudou: h !== html, selos };
}

// O check: com selos no HTML, cada valor tem de bater com o planos.json.
export function conferirSelos(html, planos) {
  const p = [];
  const modo = planos && planos.config && planos.config.defaultMode;
  for (const m of html.matchAll(/<p class="plano-leva" data-quantidade="(\d+)">[\s\S]*?<span class="js-cada">([^<]*)<\/span>/g)) {
    const id = planoNaPosicao(html, m.index);
    const cfg = planos && planos[modo] && planos[modo][id];
    const certo = cfg ? valorPorPlano(cfg.avista, Number(m[1])) : '';
    if (m[2] !== certo) p.push(`selo do card "${id}": "${m[2]}", mas o planos.json (${modo}) dá "${certo}" — rode o npm run tarja da campanha de novo`);
  }
  return p;
}
