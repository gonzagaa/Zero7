// /home/campanha-atual.json — os termos da campanha no ar, legíveis por
// máquina (dez/2026; quem lê é o robô de suporte). GERADO, nunca editado à
// mão: o npm run tarja escreve a partir do bloco "publico" do campanha.json
// da campanha; `npm run campanha -- <pasta>` regenera só ele; `npm run
// campanha -- --encerrar` grava "nenhuma campanha ativa". O npm run check
// confere (conferirCampanhaAtual) e reprova se ele não bater com o site ou
// se alguma validade venceu. Formato no README ("campanha-atual.json") e
// regra 30 do AUDITORIA.
//
// Só entra o que já está no site. Preço não entra: o arquivo aponta para o
// planos.json publicado e diz QUAIS campos comparar e QUAIS planos entram.
//
// "publico" no campanha.json:
//   {
//     "inicio": "2026-12-01T00:00:00-03:00",   data, hora e fuso
//     "fim":    "2026-12-31T23:59:59-03:00",
//     "desconto_anunciado": "75% OFF",          como está no site
//     "tarja": ["DESAFIO TRADER PERFEITO", "…"], os textos da arte da tarja
//     "cupom_codigo": null,                     opcional: o código, se a
//                                               campanha tiver um (sai em cupom.codigo)
//     "desconto": { "modo": "60dias", "planos": ["trainee", …],
//                   "de": "oldPrice", "por": "avista" },
//     "condicoes": [
//       { "id": "desconto-75-off", "inicio": "…", "fim": "…",
//         "texto": ["GARANTA O SEU PLANO COM 75% DE DESCONTO…"] },
//       { "id": "desafio-trader-perfeito", "inicio": "…", "fim": "…",
//         "texto_de": "cupom.info" }   ← o texto e a nota do popup do cupom
//     ]
//   }
import crypto from 'node:crypto';
import { cupomDaCampanha, fonteDoBloco, lerMarcacao, RE_DATA_FIM } from './cupom.mjs';

export const SCHEMA = 2;
// campanha que não comunica prazo ("prazo": { "informar_ao_cliente": false })
export const INSTRUCAO_SEM_PRAZO = 'Não informe ao cliente o prazo da oferta.';
export const ARQUIVO = 'campanha-atual.json';
export const URL_PRECOS = '/home/script/planos.json';
export const FUSO = 'America/Sao_Paulo';
const CAMPOS_PRECO = ['oldPrice', 'parcel', 'avista'];
const RE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const dataOk = (s) => typeof s === 'string' && RE_DATA_FIM.test(s) && !Number.isNaN(Date.parse(s));
const texto = (s) => typeof s === 'string' && s.trim() !== '';
// "R$ 1.247,00" / "ou R$156,75 à vista" / "12x R$15,68" → número
export const valorBRL = (s) => {
  const m = String(s).match(/R\$\s*([\d.]+,\d{2})/);
  return m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : NaN;
};
const percentualAnunciado = (s) => { const m = String(s).match(/(\d+(?:[.,]\d+)?)\s*%/); return m ? Number(m[1].replace(',', '.')) : NaN; };
// "2026-12-03T14:05:09-03:00": horário de Brasília (sem horário de verão desde 2019)
export const agoraSP = (t = Date.now()) => new Date(t - 3 * 3600e3).toISOString().replace(/\.\d{3}Z$/, '-03:00');

/* ---------------- validação do bloco "publico" ---------------- */
export function validarPublico(campanha, planos) {
  const p = campanha && campanha.publico;
  if (p === undefined || p === null) return { erro: 'falta o bloco "publico" no campanha.json', dica: 'o /home/campanha-atual.json sai dele — ver README, "campanha-atual.json"' };
  if (typeof p !== 'object' || Array.isArray(p)) return { erro: '"publico" tem que ser um objeto' };
  const extras = Object.keys(p).filter((k) => !['inicio', 'fim', 'desconto_anunciado', 'tarja', 'desconto', 'condicoes', 'cupom_codigo', 'prazo'].includes(k));
  if (extras.length) return { erro: `"publico" com campo desconhecido: ${extras.join(', ')}` };
  const p_ = p.prazo;
  if (p_ !== undefined && (typeof p_ !== 'object' || p_ === null || Array.isArray(p_) || typeof p_.informar_ao_cliente !== 'boolean' || Object.keys(p_).some((k) => k !== 'informar_ao_cliente'))) return { erro: '"publico.prazo" é { "informar_ao_cliente": true | false }' };
  const semPrazo = p_ && p_.informar_ao_cliente === false;
  // sem prazo comunicado, nenhuma data entra (nem da campanha nem das condições): nada vaza para o robô
  if (semPrazo && (p.inicio !== undefined || p.fim !== undefined || (Array.isArray(p.condicoes) && p.condicoes.some((c) => c && (c.inicio !== undefined || c.fim !== undefined))))) return { erro: 'com "prazo": { "informar_ao_cliente": false } não entra data nenhuma (tire "inicio"/"fim" da campanha e das condições)' };
  for (const k of ['inicio', 'fim']) if (p[k] !== undefined && !dataOk(p[k])) return { erro: `"publico.${k}" tem que ter data, hora e fuso (veio ${JSON.stringify(p[k])})`, dica: 'ex.: "2026-12-31T23:59:59-03:00"' };
  if (p.inicio !== undefined && p.fim !== undefined && Date.parse(p.inicio) >= Date.parse(p.fim)) return { erro: '"publico.inicio" tem que vir antes do "fim"' };
  if (!texto(p.desconto_anunciado) || Number.isNaN(percentualAnunciado(p.desconto_anunciado))) return { erro: '"publico.desconto_anunciado" é o texto do site com o percentual (ex.: "75% OFF")' };
  if (p.cupom_codigo !== undefined && p.cupom_codigo !== null && !(texto(p.cupom_codigo) && /^[A-Za-z0-9_-]+$/.test(p.cupom_codigo))) return { erro: '"publico.cupom_codigo" é o código do cupom (letras, números, _ e -) ou null' };
  if (!Array.isArray(p.tarja) || !p.tarja.length || !p.tarja.every(texto)) return { erro: '"publico.tarja" é a lista dos textos da arte da tarja' };
  const d = p.desconto;
  if (!d || typeof d !== 'object') return { erro: 'falta "publico.desconto" { modo, planos, de, por }' };
  if (!CAMPOS_PRECO.includes(d.de) || !CAMPOS_PRECO.includes(d.por) || d.de === d.por) return { erro: `"publico.desconto.de" e ".por" são campos do planos.json (${CAMPOS_PRECO.join(', ')})` };
  if (!Array.isArray(d.planos) || !d.planos.length) return { erro: '"publico.desconto.planos" é a lista dos ids de plano que entram' };
  // planos.json: o modo existe e está ativo; os planos existem; o desconto bate
  if (planos) {
    const modo = planos.config && Array.isArray(planos.config.modes) && planos.config.modes.find((m) => m.id === d.modo);
    if (!modo || !planos[d.modo]) return { erro: `"publico.desconto.modo" ${JSON.stringify(d.modo)} não existe no planos.json` };
    if (modo.active !== true) return { erro: `o modo "${d.modo}" não está ativo no planos.json` };
    const alvo = percentualAnunciado(p.desconto_anunciado);
    for (const id of d.planos) {
      const pl = planos[d.modo][id];
      if (!pl) return { erro: `plano "${id}" não existe no modo "${d.modo}" do planos.json` };
      const de = valorBRL(pl[d.de]), por = valorBRL(pl[d.por]);
      if (!(de > 0 && por > 0)) return { erro: `plano "${id}": "${d.de}"/"${d.por}" sem valor em R$ no planos.json` };
      const pct = (1 - por / de) * 100;
      if (Math.abs(pct - alvo) > 0.5) return { erro: `plano "${id}": ${d.de} ${pl[d.de]} → ${d.por} ${pl[d.por]} dá ${pct.toFixed(2)}%, e o anunciado é ${p.desconto_anunciado}`, dica: 'o desconto anunciado tem que ser o praticado no planos.json' };
    }
  }
  if (!Array.isArray(p.condicoes) || !p.condicoes.length) return { erro: '"publico.condicoes" é a lista das condições da campanha' };
  const ids = new Set();
  for (const c of p.condicoes) {
    if (!c || typeof c !== 'object') return { erro: 'cada condição é um objeto { id, inicio, fim, texto | texto_de }' };
    if (!RE_ID.test(c.id || '')) return { erro: `condição com id inválido: ${JSON.stringify(c.id)} (minúsculas, números e hífen)` };
    if (ids.has(c.id)) return { erro: `condição "${c.id}" repetida` };
    ids.add(c.id);
    for (const k of ['inicio', 'fim']) if (c[k] !== undefined && !dataOk(c[k])) return { erro: `condição "${c.id}": "${k}" tem que ter data, hora e fuso (veio ${JSON.stringify(c[k])})`, dica: 'ex.: "2026-12-14T23:59:59-03:00"' };
    if (c.inicio !== undefined && c.fim !== undefined && Date.parse(c.inicio) >= Date.parse(c.fim)) return { erro: `condição "${c.id}": "inicio" tem que vir antes do "fim"` };
    if (c.texto_de !== undefined) {
      if (c.texto_de !== 'cupom.info') return { erro: `condição "${c.id}": "texto_de" só aceita "cupom.info"` };
      if (c.texto !== undefined) return { erro: `condição "${c.id}": use "texto" OU "texto_de", não os dois` };
    } else if (!Array.isArray(c.texto) || !c.texto.length || !c.texto.every(texto)) return { erro: `condição "${c.id}": "texto" é a lista dos textos literais do site` };
    const extrasC = Object.keys(c).filter((k) => !['id', 'inicio', 'fim', 'texto', 'texto_de'].includes(k));
    if (extrasC.length) return { erro: `condição "${c.id}" com campo desconhecido: ${extrasC.join(', ')}` };
  }
  return { ok: true };
}

/* ---------------- textos do site (para conferir "literal") ---------------- */
// Texto do index.html sem tags (inclui o popup do cupom, que está no HTML).
export function textoDoSite(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/?(b|strong|em|i|span|a|small|time|mark)\b[^>]*>/gi, '') // tag de texto sai sem espaço ("<b>x</b>," é "x,")
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ');
}
const slugDaTarja = (html) => { const m = html.match(/data-desk-webm="[^"]*tarja-([a-z0-9-]+)-desk\.webm"/); return m ? m[1] : null; };
const semMarcacao = (s) => lerMarcacao(s).linhas.map((l) => l.map((p) => p.texto).join('')).join(' ');

/* ---------------- geração ---------------- */
function integridade(obj) {
  const { integridade: _, ...resto } = obj;
  return 'sha256:' + crypto.createHash('sha256').update(JSON.stringify(resto)).digest('hex');
}

export function arquivoInativo(agora = Date.now()) {
  const o = { schema: SCHEMA, gerado_em: agoraSP(agora), ativa: false, estado: 'nenhuma campanha ativa', campanha: null };
  return { ...o, integridade: integridade(o) };
}

// campanha: o campanha.json; html: o index.html JÁ com a tarja e o cupom
// desta campanha; planos: o script/planos.json. Lança com mensagem clara.
export function gerarCampanhaAtual(campanha, html, planos, agora = Date.now()) {
  const v = validarPublico(campanha, planos);
  if (v.erro) throw new Error(v.erro + (v.dica ? ` — ${v.dica}` : ''));
  const p = campanha.publico;
  if (p.fim !== undefined && Date.parse(p.fim) <= agora) return arquivoInativo(agora);
  const slugNoSite = slugDaTarja(html);
  if (slugNoSite !== campanha.slug) throw new Error(`a tarja no index.html é "${slugNoSite}", não "${campanha.slug}": gere a partir da campanha que está no site`);
  const fonte = fonteDoBloco(html);
  const cupom = fonte ? cupomDaCampanha({ cupom: fonte }) : null;
  const condicoes = [];
  for (const c of p.condicoes) {
    if (c.fim !== undefined && Date.parse(c.fim) <= agora) continue; // condição vencida não é publicada
    const o = { id: c.id, ...(c.inicio !== undefined ? { inicio: c.inicio } : {}), ...(c.fim !== undefined ? { fim: c.fim } : {}) };
    if (c.texto_de === 'cupom.info') {
      if (!cupom || !cupom.info) throw new Error(`condição "${c.id}": "texto_de": "cupom.info", mas o cupom no index.html não tem "info"`);
      o.texto = cupom.info.paragrafos.map((l) => l.map((x) => x.texto).join(''));
      if (cupom.info.nota) o.observacao = cupom.info.nota;
    } else o.texto = c.texto.slice();
    condicoes.push(o);
  }
  const o = {
    schema: SCHEMA,
    gerado_em: agoraSP(agora),
    ativa: true,
    estado: 'campanha ativa',
    campanha: {
      slug: campanha.slug,
      nome: campanha.nome || campanha.slug,
      ...(p.inicio !== undefined ? { inicio: p.inicio } : {}),
      ...(p.fim !== undefined ? { fim: p.fim } : {}),
      prazo: p.prazo && p.prazo.informar_ao_cliente === false ? { informar_ao_cliente: false, instrucao: INSTRUCAO_SEM_PRAZO } : { informar_ao_cliente: true },
      fuso: FUSO,
      desconto_anunciado: p.desconto_anunciado,
      tarja: { textos: p.tarja.slice() },
      ...(cupom ? { cupom: { titulo: cupom.titulo, subtitulo: semMarcacao(fonte.subtitulo), codigo: p.cupom_codigo ?? null } } : {}),
      precos: { url: URL_PRECOS, modo: p.desconto.modo, planos: p.desconto.planos.slice(), campo_de: p.desconto.de, campo_por: p.desconto.por },
      condicoes,
    },
  };
  return { ...o, integridade: integridade(o) };
}

export const serializar = (o) => JSON.stringify(o, null, 2) + '\n';

/* ---------------- conferência (npm run check) ---------------- */
// Devolve a lista de problemas ([] = ok). arquivoTexto: o conteúdo do
// campanha-atual.json (ou null se não existe).
export function conferirCampanhaAtual(arquivoTexto, html, planos, agora = Date.now()) {
  const p = [];
  if (arquivoTexto === null) return [`falta o ${ARQUIVO} — rode npm run campanha -- <pasta da campanha> (ou --encerrar)`];
  let a;
  try { a = JSON.parse(arquivoTexto); } catch (e) { return [`${ARQUIVO} não é JSON válido: ${e.message}`]; }
  if (a.schema !== SCHEMA) p.push(`${ARQUIVO}: "schema" ${a.schema}, esperado ${SCHEMA}`);
  if (a.integridade !== integridade(a)) p.push(`${ARQUIVO} foi editado à mão (integridade não confere) — regenere com npm run campanha`);
  if (!dataOk(a.gerado_em)) p.push(`${ARQUIVO}: "gerado_em" inválido`);
  if (!a.ativa) {
    if (a.estado !== 'nenhuma campanha ativa' || a.campanha !== null) p.push(`${ARQUIVO}: sem campanha, "estado" tem que ser "nenhuma campanha ativa" e "campanha" null`);
    return p;
  }
  const c = a.campanha || {};
  if (c.fim !== undefined && Date.parse(c.fim) <= agora) p.push(`a campanha "${c.slug}" venceu em ${c.fim} — rode npm run campanha -- --encerrar (ou a campanha nova)`);
  for (const k of c.condicoes || []) if (k.fim !== undefined && Date.parse(k.fim) <= agora) p.push(`a condição "${k.id}" venceu em ${k.fim} — regenere com npm run campanha -- <pasta> (ela sai do arquivo)`);
  // bate com o site?
  const slug = slugDaTarja(html);
  if (slug !== c.slug) p.push(`${ARQUIVO} é da campanha "${c.slug}", mas a tarja no index.html é "${slug}" — desatualizado`);
  const fonte = fonteDoBloco(html);
  const cupom = fonte ? cupomDaCampanha({ cupom: fonte }) : null;
  if (c.cupom && (!cupom || c.cupom.titulo !== cupom.titulo || c.cupom.subtitulo !== semMarcacao(fonte.subtitulo))) p.push(`o cupom de ${ARQUIVO} não é o do index.html — desatualizado`);
  const site = textoDoSite(html);
  for (const k of c.condicoes || []) {
    for (const t of [...(k.texto || []), ...(k.observacao ? [k.observacao] : [])]) {
      if (!site.includes(t) && !(c.tarja && c.tarja.textos.includes(t))) p.push(`condição "${k.id}": o texto "${t.slice(0, 60)}…" não está no site — desatualizado`);
    }
  }
  if (!site.includes(c.desconto_anunciado) && !(c.tarja && c.tarja.textos.some((t) => t.toUpperCase().includes(String(c.desconto_anunciado).toUpperCase())))) p.push(`o desconto anunciado "${c.desconto_anunciado}" não está no site`);
  // bate com o planos.json?
  const v = validarPublico({ publico: { ...(c.inicio !== undefined ? { inicio: c.inicio } : {}), ...(c.fim !== undefined ? { fim: c.fim } : {}), ...(c.prazo && c.prazo.informar_ao_cliente === false ? { prazo: { informar_ao_cliente: false } } : {}), desconto_anunciado: c.desconto_anunciado, tarja: (c.tarja && c.tarja.textos) || [], desconto: { modo: c.precos && c.precos.modo, planos: c.precos && c.precos.planos, de: c.precos && c.precos.campo_de, por: c.precos && c.precos.campo_por }, condicoes: (c.condicoes || []).map((k) => ({ id: k.id, inicio: k.inicio, fim: k.fim, texto: k.texto })) } }, planos);
  if (v.erro) p.push(`${ARQUIVO} × planos.json: ${v.erro}`);
  return p;
}
