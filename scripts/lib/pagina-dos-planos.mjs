// config.paginaDosPlanos (script/planos.json): o endereço que o robô de
// suporte manda ao cliente que quer comprar. É a seção de planos da home com
// a UTM do link do suporte da campanha vigente. O robô lê o planos.json e
// recusa outro domínio; a estrutura e a URL do arquivo são contrato com ele.
//
// Regras (aprovadas pelo chat de arquitetura do robô, dez/2026):
// - https://zero7.com.br, caminho /home/, âncora = id da <section> de planos
//   do index.html (se a âncora mudar, o campo muda no mesmo commit). Em
//   campanha com página própria, o link do suporte pode ir para ela; este
//   campo não: só os parâmetros de UTM acompanham o suporte.
// - exatamente utm_source, utm_medium, utm_campaign, utm_term e utm_content,
//   cada um uma vez e não vazio;
// - tudo minúsculo, sem espaço, sem acento; um único "?" e um único "#", com
//   o "#" depois do "?" (antes, a UTM vira parte da âncora e não chega ao
//   checkout);
// - utm_campaign no padrão da planilha: AAAA-MM-slug.
//
// O valor da UTM (igual ao do link do suporte) a máquina não confere: é passo
// da troca de campanha (README, "Como trocar a tarja em vídeo").

export const CAMPO = 'config.paginaDosPlanos';
export const ORIGEM = 'https://zero7.com.br';
export const CAMINHO = '/home/';
export const UTMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
export const RE_CAMPANHA = /^\d{4}-(0[1-9]|1[0-2])-[a-z0-9-]+$/;

// id da <section> cuja class tem "planos" (hoje: plan)
export function ancoraDosPlanos(html) {
  for (const m of html.matchAll(/<section\b[^>]*>/g)) {
    const tag = m[0];
    const cls = /\sclass="([^"]*)"/.exec(tag);
    const id = /\sid="([^"]+)"/.exec(tag);
    if (cls && id && cls[1].split(/\s+/).includes('planos')) return id[1];
  }
  return null;
}

// lista de problemas (vazia = ok)
export function conferirPaginaDosPlanos(planos, html) {
  const v = planos && planos.config ? planos.config.paginaDosPlanos : undefined;
  if (v === undefined) return [`${CAMPO} não existe no script/planos.json`];
  if (typeof v !== 'string' || !v) return [`${CAMPO} tem de ser um texto`];
  const p = [];
  if (v !== v.toLowerCase()) p.push(`${CAMPO}: tem maiúscula`);
  if (/\s/.test(v)) p.push(`${CAMPO}: tem espaço`);
  // só ASCII visível: barra acento e o invisível que vem colado de planilha
  // ou WhatsApp (zero-width, NBSP, BOM)
  if (/[^\x21-\x7e]/.test(v)) p.push(`${CAMPO}: tem acento, caractere invisível ou fora do ASCII visível`);
  if (v.includes('\\')) p.push(`${CAMPO}: tem barra invertida`);
  // forma canônica: o robô recusa endereço que o new URL() reescreveria
  let canon = null;
  try { canon = new URL(v).href; } catch { p.push(`${CAMPO}: não é um endereço válido`); }
  if (canon !== null && canon !== v) p.push(`${CAMPO}: fora da forma canônica — new URL().href dá ${JSON.stringify(canon)}`);
  const nQ = v.split('?').length - 1, nH = v.split('#').length - 1;
  if (nQ !== 1 || nH !== 1) p.push(`${CAMPO}: precisa de exatamente um "?" e um "#" (tem ${nQ} e ${nH})`);
  else if (v.indexOf('#') < v.indexOf('?')) p.push(`${CAMPO}: o "#" vem antes do "?" — a UTM vira parte da âncora e não chega ao checkout`);
  if (p.length) return p;

  const [semAncora, ancora] = v.split('#');
  const [base, query] = semAncora.split('?');
  if (base !== ORIGEM + CAMINHO) p.push(`${CAMPO}: o destino é ${ORIGEM}${CAMINHO} (está ${JSON.stringify(base)}); só a UTM acompanha o link do suporte`);
  const esperada = ancoraDosPlanos(html);
  if (!esperada) p.push(`${CAMPO}: não achei a <section class="planos" id="…"> no index.html`);
  else if (ancora !== esperada) p.push(`${CAMPO}: a âncora é "#${ancora}", mas a seção de planos do index.html é "#${esperada}" — mude os dois no mesmo commit`);

  const pares = query.split('&').map((s) => { const i = s.indexOf('='); return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)]; });
  const nomes = pares.map(([k]) => k);
  for (const k of UTMS) {
    const n = nomes.filter((x) => x === k).length;
    if (n === 0) p.push(`${CAMPO}: falta ${k}`);
    else if (n > 1) p.push(`${CAMPO}: ${k} aparece ${n} vezes`);
  }
  for (const k of nomes) if (!UTMS.includes(k)) p.push(`${CAMPO}: parâmetro ${JSON.stringify(k)} não é de UTM`);
  for (const [k, val] of pares) {
    if (UTMS.includes(k) && !val) p.push(`${CAMPO}: ${k} vazio`);
    if (val && !/^[a-z0-9._~-]+$/.test(val)) p.push(`${CAMPO}: ${k}=${JSON.stringify(val)} só aceita a-z, 0-9, "-", "_", "." e "~"`);
  }
  const camp = (pares.find(([k]) => k === 'utm_campaign') || [])[1];
  if (camp && !RE_CAMPANHA.test(camp)) p.push(`${CAMPO}: utm_campaign "${camp}" fora do padrão AAAA-MM-slug da planilha`);
  return p;
}
