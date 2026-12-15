// Troca da tarja em vídeo num comando só (regra 26).
//
//   npm run tarja -- <pasta> [--contador] [--cargas N] [--regua-troca N]
//   npm run tarja -- <pasta> --ensaio <saída>     (só passos 1 e 2, fora do site)
//
// <pasta> é a da campanha, como o designer entrega:
//   desktop.mp4    3160×126, 15 s, sem áudio
//   mobile.mp4     2080×284, 15 s, sem áudio
//   campanha.json  { "slug": "profit-pro", "nome": "...", "fim": "2026-11-30",
//                    "link": "https://zero7.com.br/pagina/" }
//                  ("fim" e "inicio" opcionais, AAAA-MM-DD: prazos do contador;
//                   "link" opcional: href do <a> da tarja, desktop e mobile.
//                   Só interno e sem UTM; sem "link", volta a HREF_PADRAO,
//                   "#plan" — ver scripts/lib/tarja.mjs)
//                  "cupom" opcional: { "titulo", "subtitulo", "cor" }, o cupom
//                   em HTML da seção #plan; no subtítulo, **negrito**,
//                   ==destaque== (máx. 2) e \n para quebrar a linha; "cor"
//                   #RRGGBB opcional. "info" opcional dentro de "cupom":
//                   { "rotulo", "titulo", "texto", "nota", "fim" } — botão
//                   abaixo do cupom que abre um popup; some sozinho depois de
//                   "fim" (data, hora e fuso). Sem o bloco, o cupom do
//                   index.html não muda — ver scripts/lib/cupom.mjs)
//                  "publico" OBRIGATÓRIO: os termos da campanha no ar, de onde
//                   sai o /home/campanha-atual.json (regra 30; formato em
//                   scripts/lib/campanha.mjs e no README)
//
// Passos, nesta ordem, abortando com mensagem clara em qualquer falha:
//   1. valida a pasta: tamanhos (a razão tem que bater com a do CSS — a
//      escala até o tamanho de saída pode cortar no máximo 1 px), sem áudio,
//      15 s ± 0,1, campanha.json com slug, emenda do loop (quadro 0 × último,
//      escala cheia) ≤ 1%;
//   2. encoda com scripts/tarja-video.mjs (parâmetros aprovados em
//      scripts/lib/tarja.mjs) para assets/tarjapopup/tarja-<slug>-{desk,mob}
//      .{webm,mp4} + -poster.avif. Recusa slug já usado — o cache dos assets
//      é immutable de 1 ano, nome NUNCA se reaproveita;
//   3. index.html: troca os pôsteres (srcset/src + width/height), os quatro
//      data-* do <video> e o href do <a> da tarja ("link" ou o padrão). O
//      aspect-ratio do CSS não muda (validado no 1). Com "cupom", troca o
//      componente entre <!-- cupom:inicio --> e <!-- cupom:fim -->.
//      Com "fim", mostra o diff proposto em prazosPromo (só as datas; a
//      lógica do contador é intocada — regra 5) e só aplica com --contador;
//   4. npm run build, git add do que mudou, npm run check,
//      scripts/tarja-video-prova.mjs (rede, cenários, visual com shots em
//      390/1079/1366/1920 — pôster e vídeo rodando —, iphone);
//   5. resumo: pesos, emenda, o que mudou no index.html. O COMMIT É DE QUEM
//      RODOU: nada aqui commita nem faz push.
//
// --regua-troca N: amplia a régua do diff pôster × quadro 0 na troca (passo 4,
// visual) de 1% para N%, com 1 < N ≤ 2, SÓ nesta rodada. Existe para arte
// de cor chapada muito saturada (o verde-limão da trader-perfeito, dez/2026),
// em que o Chromium mostra o VP9 alguns níveis fora do AVIF mesmo com o
// arquivo certo. Use só com a troca conferida a olho e aprovada; fica no
// resumo. Ver AUDITORIA, regra 26.
//
// --ensaio <saída>: valida e encoda para <saída>, sem tocar no site e sem a
// recusa de slug (serve para provar que o encode reproduz o que está no ar).
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import sharp from 'sharp';
import { DURACAO, VARIANTES, cobertura, hrefDaCampanha, religarTarja, trocarHrefTarja } from './lib/tarja.mjs';
import { cupomDaCampanha, markupCupom, trocarCupom } from './lib/cupom.mjs';
import { levaDaCampanha, textoDoSelo, trocarSelos } from './lib/planos-leva.mjs';
import { ARQUIVO as ARQ_CAMPANHA, gerarCampanhaAtual, serializar, validarPublico } from './lib/campanha.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(RAIZ, 'assets', 'tarjapopup');
const argv = process.argv.slice(2);
const opc = (nome, padrao) => { const i = argv.indexOf(nome); return i >= 0 ? argv.splice(i, 2)[1] : padrao; };
const flag = (nome) => { const i = argv.indexOf(nome); if (i >= 0) { argv.splice(i, 1); return true; } return false; };
const ENSAIO = opc('--ensaio', null);
const CARGAS = opc('--cargas', '5');
const CONTADOR = flag('--contador');
const REGUA_TROCA_ARG = opc('--regua-troca', null);
const PASTA = argv[0] ? path.resolve(argv[0]) : null;

const passo = (n, titulo) => console.log(`\n━━ ${n}. ${titulo}`);
const linha = (s) => console.log('   ' + s);
let limpar = null; // desfaz o que o passo 2 criou, se algo falhar depois dele
function aborta(msg, dica = '') {
  console.error(`\n✗ ABORTADO: ${msg}${dica ? '\n  ' + dica.split('\n').join('\n  ') : ''}`);
  if (limpar) limpar();
  process.exit(1);
}
function rodar(bin, args, { binario = false, herda = false } = {}) {
  const r = spawnSync(bin, args, { cwd: RAIZ, maxBuffer: 1 << 30, encoding: binario ? 'buffer' : 'utf8', stdio: herda ? 'inherit' : 'pipe' });
  return { ok: r.status === 0, status: r.status, out: r.stdout, err: String(r.stderr || '') };
}
const git = (...a) => rodar('git', a);
const kb = (b) => (b / 1024).toFixed(1) + ' KB';

if (!PASTA) aborta('falta a pasta da campanha', 'uso: npm run tarja -- <pasta> [--contador] [--cargas N] [--regua-troca N] | npm run tarja -- <pasta> --ensaio <saída>');

// régua da troca pôster → vídeo: 1% sempre; --regua-troca só amplia, até 2%
const REGUA_TROCA = REGUA_TROCA_ARG === null ? 1 : Number(String(REGUA_TROCA_ARG).replace(',', '.'));
if (REGUA_TROCA_ARG !== null && !(REGUA_TROCA > 1 && REGUA_TROCA <= 2)) aborta(`--regua-troca ${REGUA_TROCA_ARG}: tem que ser maior que 1 e no máximo 2 (%)`, 'a régua padrão é 1%; ver AUDITORIA, regra 26');

/* ================================ 1 ================================ */
passo(1, `valida ${PASTA}`);
if (!fs.existsSync(PASTA) || !fs.statSync(PASTA).isDirectory()) aborta(`a pasta não existe: ${PASTA}`);

const arqCampanha = path.join(PASTA, 'campanha.json');
if (!fs.existsSync(arqCampanha)) aborta('falta campanha.json na pasta', 'mínimo: { "slug": "nome-da-campanha" }');
let campanha;
try { campanha = JSON.parse(fs.readFileSync(arqCampanha, 'utf8')); } catch (e) { aborta(`campanha.json não é JSON válido: ${e.message}`); }
const slug = String(campanha.slug || '');
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) aborta(`slug inválido: "${slug}"`, 'só minúsculas, números e hífen (vira nome de arquivo: tarja-<slug>-desk.webm)');
const reData = /^\d{4}-\d{2}-\d{2}$/;
for (const k of ['inicio', 'fim']) if (campanha[k] !== undefined && !reData.test(campanha[k])) aborta(`"${k}" no campanha.json tem que ser AAAA-MM-DD (veio "${campanha[k]}")`);
if (CONTADOR && !campanha.fim) aborta('--contador sem "fim" no campanha.json', 'acrescente "fim": "AAAA-MM-DD" (o último dia da campanha)');
const link = hrefDaCampanha(campanha);
if (link.erro) aborta(link.erro, link.dica || '');
// cupom validado aqui, antes do encode: erro de texto não pode custar minutos de vídeo
const cupom = cupomDaCampanha(campanha);
if (cupom && cupom.erro) aborta(cupom.erro, cupom.dica || '');
// o código do widget "Copiar" e o que o robô lê têm que ser o mesmo
const codigoRobo = campanha.publico && campanha.publico.cupom_codigo;
if (cupom && cupom.codigo && codigoRobo && codigoRobo !== cupom.codigo) aborta(`"cupom.codigo" (${cupom.codigo}) diferente de "publico.cupom_codigo" (${codigoRobo})`, 'o site mostraria um código e o robô de suporte outro');
// "planos": { "quantidade": N } liga o selo "Você leva N planos" nos cards
const leva = levaDaCampanha(campanha);
if (leva && leva.erro) aborta(leva.erro);
// "publico" (o /home/campanha-atual.json, regra 30) validado aqui também,
// contra o planos.json: o desconto anunciado tem que ser o praticado
const planosJson = JSON.parse(fs.readFileSync(path.join(RAIZ, 'script', 'planos.json'), 'utf8'));
if (!ENSAIO) { const pub = validarPublico(campanha, planosJson); if (pub.erro) aborta(pub.erro, pub.dica || ''); }
linha(`campanha.json: slug "${slug}"${campanha.nome ? ` (${campanha.nome})` : ''}${campanha.fim ? `, fim ${campanha.fim}` : ''}, link ${link.href} (${link.origem})${cupom ? `, cupom "${cupom.titulo}"` : ''}`);

// as razões que o CSS reserva (regras 17/21) têm que ser as do encoder
const css = fs.readFileSync(path.join(RAIZ, 'css', 'tarjaImage.css'), 'utf8');
const razaoCss = {
  mob: /\n\.tarjaImage \.tarjaMidia \{\s*aspect-ratio:\s*(\d+)\s*\/\s*(\d+)/.exec(css),
  desk: /div\.tarjaImage \.tarjaMidia \{\s*aspect-ratio:\s*(\d+)\s*\/\s*(\d+)/.exec(css),
};
for (const [nome, v] of Object.entries(VARIANTES)) {
  const m = razaoCss[nome];
  if (!m) aborta(`não achei o aspect-ratio ${nome} do .tarjaMidia em css/tarjaImage.css`);
  if (Number(m[1]) * v.h !== Number(m[2]) * v.w) aborta(`o CSS reserva ${m[1]}/${m[2]} para ${nome}, mas o encoder gera ${v.w}×${v.h}`, 'CSS e scripts/lib/tarja.mjs divergem — acerte os dois juntos (regras 17/21) antes de trocar campanha');
}

// HEAD de quando começou: um commit feito NO MEIO da execução (o encode leva
// minutos) leva arquivos pela metade — já aconteceu, um .mp4 de 0 bytes
const HEAD_INICIAL = String(git('rev-parse', 'HEAD').out).trim();
const conferirHead = () => {
  const agora = String(git('rev-parse', 'HEAD').out).trim();
  if (agora !== HEAD_INICIAL) aborta(`houve commit durante a execução (HEAD ${HEAD_INICIAL.slice(0, 7)} → ${agora.slice(0, 7)})`,
    'não commite enquanto o npm run tarja roda: o commit pode levar vídeo pela metade.\nConfira o commit novo (git show --stat HEAD) e rode de novo.');
};

if (!ENSAIO) {
  // index.html limpo: o passo 4 dá git add nele, e alteração de outra mão
  // entraria junto sem ninguém ver
  if (!git('diff', '--quiet', 'HEAD', '--', 'index.html').ok) aborta('index.html tem alterações não commitadas', 'commit ou descarte antes de trocar a tarja — o passo 4 põe o index.html no stage');
  // nome nunca reaproveitado: nem no disco, nem no histórico, nem no HTML
  const noDisco = fs.readdirSync(ASSETS).filter((f) => f.startsWith(`tarja-${slug}-`));
  const noGit = String(git('log', '--all', '--format=%h', '--', `assets/tarjapopup/tarja-${slug}-*`).out).trim();
  const noHtml = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8').includes(`tarja-${slug}-`);
  if (noDisco.length || noGit || noHtml) aborta(`o slug "${slug}" já foi usado (${[noDisco.length && 'arquivos em assets/tarjapopup', noGit && 'histórico do git', noHtml && 'index.html'].filter(Boolean).join(', ')})`, 'o cache dos assets é immutable de 1 ano: um nome repetido serviria o vídeo ANTIGO a quem já visitou.\nUse um slug novo no campanha.json (ex.: ' + slug + '-2).');
}

function sondar(arquivo) {
  const r = rodar(ffprobeStatic.path, ['-v', 'error', '-count_frames', '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,nb_read_frames:format=duration', '-of', 'json', arquivo]);
  if (!r.ok) aborta(`não consegui ler ${path.basename(arquivo)} (ffprobe): ${r.err.slice(-200)}`);
  const j = JSON.parse(r.out);
  const v = j.streams.find((s) => s.codec_type === 'video');
  return { video: v, audio: j.streams.filter((s) => s.codec_type === 'audio'), duracao: Number(j.format.duration) };
}
function quadroPng(arquivo, n) {
  const r = rodar(ffmpeg, ['-v', 'error', '-i', arquivo, '-vf', `select=eq(n\\,${n})`, '-vsync', '0', '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-'], { binario: true });
  if (!r.ok || !r.out.length) aborta(`não consegui extrair o quadro ${n} de ${path.basename(arquivo)}`);
  return r.out;
}
async function maePct(a, b) {
  const [ra, rb] = await Promise.all([sharp(a).removeAlpha().raw().toBuffer(), sharp(b).removeAlpha().raw().toBuffer()]);
  let s = 0;
  for (let i = 0; i < ra.length; i++) s += Math.abs(ra[i] - rb[i]);
  return +(s / ra.length / 255 * 100).toFixed(3);
}

const validacao = {};
for (const [nome, v] of Object.entries(VARIANTES)) {
  const arq = v.masters.map((n) => path.join(PASTA, n)).find((f) => fs.existsSync(f));
  if (!arq) aborta(`falta ${v.masters[0]} na pasta`, `esperado: ${v.masters[0]} ${v.entrega.join('×')}, ${DURACAO} s, sem áudio`);
  const s = sondar(arq);
  const rot = `${path.basename(arq)}`;
  if (!s.video) aborta(`${rot} não tem trilha de vídeo`);
  if (s.audio.length) aborta(`${rot} tem trilha de áudio (${s.audio.map((a) => a.codec_name).join(', ')})`, 'reexporte sem áudio — a tarja é muda e a trilha só pesa');
  const { width: mw, height: mh } = s.video;
  const [ew, eh] = v.entrega;
  const cob = cobertura(mw, mh, v.w, v.h);
  const razao = (a, b) => (a / b).toFixed(4);
  // abaixo do tamanho de entrega, o encode perde a nitidez que justificou a
  // resolução de saída (texto num iPhone a 3×); acima, só reduz
  if (mw < ew || mh < eh) aborta(`${rot} é ${mw}×${mh}, abaixo do tamanho de entrega ${ew}×${eh}`, `reexporte em ${ew}×${eh} — a saída é ${v.w}×${v.h} e precisa de master com folga para reduzir`);
  if (cob.cortaX > 1 || cob.cortaY > 1) {
    aborta(`${rot} é ${mw}×${mh} (razão ${razao(mw, mh)}), e o CSS reserva ${v.w}/${v.h} (razão ${razao(v.w, v.h)})`,
      `para virar ${v.w}×${v.h} a escala cortaria ${cob.cortaX} px na largura e ${cob.cortaY} px na altura — a arte tem outra proporção\ne o vídeo ficaria cortado (ou a tarja mudaria de altura e quebraria o --tarja-offset).\nReexporte em ${ew}×${eh}. Mudar a proporção da tarja é outra tarefa: CSS (regras 17/21) + scripts/lib/tarja.mjs.`);
  }
  const avisoTamanho = mw !== ew || mh !== eh ? ` (não é o ${ew}×${eh} de entrega, mas a razão bate com a do CSS: a escala corta ${Math.max(cob.cortaX, cob.cortaY)} px)` : '';
  if (Math.abs(s.duracao - DURACAO) > 0.1) aborta(`${rot} tem ${s.duracao.toFixed(3)} s; o loop é de ${DURACAO} s ± 0,1`);
  const n = Number(s.video.nb_read_frames);
  const emenda = await maePct(quadroPng(arq, 0), quadroPng(arq, n - 1));
  if (emenda > 1) aborta(`${rot}: o último quadro difere ${emenda}% do quadro 0 (régua ≤ 1%)`, 'o loop vai dar um pulo visível na volta — a animação tem que terminar onde começa');
  const [fn, fd] = s.video.r_frame_rate.split('/').map(Number);
  validacao[nome] = { arquivo: path.basename(arq), w: mw, h: mh, fps: +(fn / fd).toFixed(3), quadros: n, duracao: s.duracao, emendaMaster: emenda };
  linha(`${nome}: ${rot} ${mw}×${mh}${avisoTamanho}, ${validacao[nome].fps} fps, ${n} quadros, ${s.duracao.toFixed(3)} s, sem áudio, emenda 0×último ${emenda}% ✓`);
}

/* ================================ 2 ================================ */
const destino = ENSAIO ? path.resolve(ENSAIO) : ASSETS;
const arquivosNovos = Object.keys(VARIANTES).flatMap((n) => ['.webm', '.mp4', '-poster.avif'].map((e) => path.join(destino, `tarja-${slug}-${n}${e}`)));
passo(2, `encode → ${path.relative(RAIZ, destino) || destino}`);
const relatorio = ENSAIO ? path.join(destino, `tarja-video-encode-${slug}.json`) : path.join(RAIZ, 'medidas', `tarja-video-encode-${slug}.json`);
if (!ENSAIO) limpar = () => { for (const f of arquivosNovos) fs.rmSync(f, { force: true }); console.error('  (arquivos novos da tarja removidos)'); };
const enc = rodar(process.execPath, ['scripts/tarja-video.mjs', slug, '--masters', PASTA, '--destino', destino, '--relatorio', relatorio], { herda: true });
if (!enc.ok) aborta(enc.status === 2 ? 'o encode saiu fora da régua (peso acima do alvo ou emenda > 1%) — ver acima' : `o encode falhou (código ${enc.status}) — ver acima`,
  enc.status === 2 ? 'a arte é mais pesada que a aprovada (grão, movimento). Simplifique a animação ou fale com quem aprovou os parâmetros\n(scripts/lib/tarja.mjs) antes de afrouxar.' : '');
const rel = JSON.parse(fs.readFileSync(relatorio, 'utf8'));
for (const f of arquivosNovos) if (!fs.existsSync(f)) aborta(`o encode não gerou ${path.basename(f)}`);

if (ENSAIO) {
  console.log('\nensaio: passos 1 e 2 ok, nada no site foi tocado');
  for (const f of arquivosNovos) linha(`${path.basename(f).padEnd(36)} ${String(fs.statSync(f).size).padStart(7)} B  sha256 ${crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 16)}`);
  process.exit(0);
}

/* ================================ 3 ================================ */
conferirHead();
passo(3, 'index.html');
const arqHtml = path.join(RAIZ, 'index.html');
let html = fs.readFileSync(arqHtml, 'utf8');
// fora de campanha a tarja fica num <template> e a nav sem activeCountdown:
// a campanha nova religa as duas coisas (regra 17)
{ const r = religarTarja(html); html = r.html; if (r.religou) linha('tarja estava DESLIGADA (<template id="tarja-desligada">): religada, e a nav voltou a ter activeCountdown'); }
const ini = html.indexOf('<span class="tarjaMidia">');
const fimBloco = html.indexOf('</video>', ini);
if (ini < 0 || fimBloco < 0) aborta('não achei o bloco <span class="tarjaMidia"> … </video> no index.html');
let bloco = html.slice(ini, fimBloco);
const antigo = (/tarja-([a-z0-9-]+)-desk\.webm/.exec(bloco) || [])[1] || '?';
const url = (n, e) => `./assets/tarjapopup/tarja-${slug}-${n}${e}`;
const troca = (re, novo, oque) => {
  const achados = bloco.match(new RegExp(re.source, 'g')) || [];
  if (achados.length !== 1) aborta(`index.html: esperava 1 ${oque} no bloco da tarja, achei ${achados.length}`);
  bloco = bloco.replace(re, novo);
};
const D = VARIANTES.desk, M = VARIANTES.mob;
troca(/<source media="\(min-width: 1080px\)" srcset="[^"]*" width="\d+" height="\d+">/, `<source media="(min-width: 1080px)" srcset="${url('desk', '-poster.avif')}" width="${D.w}" height="${D.h}">`, 'pôster desk (<source>)');
troca(/<img decoding="async" width="\d+" height="\d+" src="[^"]*"/, `<img decoding="async" width="${M.w}" height="${M.h}" src="${url('mob', '-poster.avif')}"`, 'pôster mob (<img>)');
for (const [attr, n, e] of [['data-desk-webm', 'desk', '.webm'], ['data-desk-mp4', 'desk', '.mp4'], ['data-mob-webm', 'mob', '.webm'], ['data-mob-mp4', 'mob', '.mp4']]) {
  troca(new RegExp(`${attr}="[^"]*"`), `${attr}="${url(n, e)}"`, attr);
}
html = html.slice(0, ini) + bloco + html.slice(fimBloco);
linha(`tarja: ${antigo} → ${slug} (2 pôsteres com width/height ${D.w}×${D.h} e ${M.w}×${M.h}, 4 data-* do <video>)`);

// href do <a> da tarja: o "link" do campanha.json ou o padrão (sem UTM)
let trocaHref;
try { trocaHref = trocarHrefTarja(html, link.href); } catch (e) { aborta(`index.html: ${e.message}`); }
html = trocaHref.html;
const hrefResumo = `href da tarja: ${trocaHref.depois} (${link.origem}${trocaHref.antes === trocaHref.depois ? ', igual ao que já estava' : `; antes ${trocaHref.antes}`})`;
linha(hrefResumo);

// cupom em HTML do #plan: só com o bloco "cupom"; sem ele o index.html fica como está
let cupomResumo = 'sem "cupom" no campanha.json — cupom do #plan intocado';
if (cupom) {
  let trocaCupom;
  try { trocaCupom = trocarCupom(html, markupCupom(cupom)); } catch (e) { aborta(`index.html: ${e.message}`); }
  html = trocaCupom.html;
  const cores = cupom.paleta ? `cor ${cupom.cor} (contraste escuro ${cupom.paleta.contrastes.escuro.toFixed(1)}:1, claro ${cupom.paleta.contrastes.claro.toFixed(1)}:1)` : 'paleta Água do CSS';
  cupomResumo = `cupom: "${cupom.titulo}", ${cupom.linhas.length} linha(s) de subtítulo, ${cores}${cupom.info ? `, botão "${cupom.info.rotulo}" + popup${cupom.info.fim ? ` até ${cupom.info.fim}` : " (sem data: sai por commit)"}` : ''}${trocaCupom.mudou ? '' : ' — igual ao que já estava'}`;
}
linha(cupomResumo);

// selo "Você leva N planos. Cada um sai por R$ Z" nos cards: com "planos"
// no campanha.json entra; sem ele sai (o card volta ao de antes)
let levaResumo;
{
  let tr;
  try { tr = trocarSelos(html, planosJson, leva ? leva.quantidade : null); } catch (e) { aborta(`index.html: ${e.message}`); }
  html = tr.html;
  levaResumo = leva
    ? `selo dos cards: "${textoDoSelo(leva.quantidade, 'R$ …')}" em ${tr.selos.length} card(s) (${tr.selos.map((s) => `${s.id} ${s.valor}`).join(', ')})`
    : `sem "planos" no campanha.json — cards sem o selo${tr.mudou ? ' (selos da campanha anterior removidos)' : ''}`;
}
linha(levaResumo);

// contador: só as datas de prazosPromo (regra 5)
let contadorResumo = 'sem "fim" no campanha.json — prazos do contador intocados';
if (campanha.fim) {
  const eol = html.includes('\r\n') ? '\r\n' : '\n';
  const re = /(const prazosPromo = \[\r?\n)([\s\S]*?)(\];)/;
  const m = re.exec(html);
  if (!m) aborta('não achei "const prazosPromo = [" no index.html');
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const inicio = campanha.inicio || hoje;
  if (campanha.fim < inicio) aborta(`"fim" (${campanha.fim}) é antes de ${campanha.inicio ? '"inicio"' : 'hoje'} (${inicio})`);
  const dias = [];
  for (let t = Date.parse(inicio + 'T12:00:00Z'); t <= Date.parse(campanha.fim + 'T12:00:00Z'); t += 864e5) dias.push(new Date(t).toISOString().slice(0, 10));
  const novo = dias.map((d) => `  new Date("${d}T23:59:59-03:00"),`).join(eol) + eol;
  if (novo === m[2]) contadorResumo = `prazosPromo já é ${inicio} → ${campanha.fim}`;
  else {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tarja-contador-'));
    fs.writeFileSync(path.join(tmp, 'atual'), m[2]);
    fs.writeFileSync(path.join(tmp, 'proposto'), novo);
    const d = rodar('git', ['diff', '--no-index', '--no-color', '-U1', path.join(tmp, 'atual'), path.join(tmp, 'proposto')]);
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(`\n   contador — diff proposto em prazosPromo (${dias.length} prazos diários, ${inicio} → ${campanha.fim}, 23:59:59 -03:00):`);
    console.log(String(d.out).split('\n').filter((l) => /^[-+@ ]/.test(l) && !/^(---|\+\+\+)/.test(l)).map((l) => '     ' + l).join('\n'));
    if (CONTADOR) {
      html = html.replace(re, `$1${novo}$3`);
      contadorResumo = `prazosPromo APLICADO: ${dias.length} prazos, ${inicio} → ${campanha.fim} (lógica intocada)`;
    } else contadorResumo = `prazosPromo NÃO aplicado (diff acima) — rode de novo com --contador para aplicar`;
  }
  linha(contadorResumo);
}
fs.writeFileSync(arqHtml, html);
// /home/campanha-atual.json a partir do "publico" + o index.html já trocado
let campanhaResumo;
try {
  const ca = gerarCampanhaAtual(campanha, html, planosJson);
  fs.writeFileSync(path.join(RAIZ, ARQ_CAMPANHA), serializar(ca));
  campanhaResumo = ca.ativa
    ? `${ARQ_CAMPANHA}: ${ca.campanha.prazo && ca.campanha.prazo.informar_ao_cliente === false ? "sem prazo comunicado (instrução ao robô: não informar)" : `${ca.campanha.inicio ?? "—"} → ${ca.campanha.fim ?? "—"}`}, ${ca.campanha.desconto_anunciado}, condições: ${ca.campanha.condicoes.map((c) => (c.fim ? `${c.id} até ${c.fim}` : c.id)).join('; ')}`
    : `${ARQ_CAMPANHA}: nenhuma campanha ativa (o "fim" do "publico" já passou)`;
} catch (e) {
  git('restore', '--worktree', '--', 'index.html');
  aborta(`${ARQ_CAMPANHA}: ${e.message}`);
}
limpar = () => {
  // tira do stage ANTES de apagar: sem isto os arquivos novos ficavam no
  // índice como "AD" depois de um aborto no passo 4
  git('reset', '-q', '--', ...arquivosNovos.map((f) => path.relative(RAIZ, f)));
  for (const f of arquivosNovos) fs.rmSync(f, { force: true });
  git('restore', '--staged', '--worktree', '--', 'index.html', 'dist');
  git('clean', '-fdq', '--', 'dist');
  // o campanha-atual.json volta ao do HEAD (ou some, se ainda não existia lá)
  if (git('ls-files', '--error-unmatch', ARQ_CAMPANHA).ok) git('restore', '--staged', '--worktree', '--', ARQ_CAMPANHA);
  else { git('reset', '-q', '--', ARQ_CAMPANHA); fs.rmSync(path.join(RAIZ, ARQ_CAMPANHA), { force: true }); }
  console.error('  (desfeito: arquivos novos removidos, index.html e dist/ de volta ao HEAD)');
};

/* ================================ 4 ================================ */
passo(4, 'build, check e prova');
// comando inteiro numa string: com shell (o npm do Windows é .cmd), args em
// array é depreciado no Node (DEP0190)
const npm = (s) => ({ ok: spawnSync(`npm run ${s}`, { cwd: RAIZ, shell: true, stdio: 'inherit' }).status === 0 });
conferirHead();
if (!npm('build').ok) aborta('npm run build falhou — ver acima');
const add = git('add', '-A', '--', 'index.html', 'dist', ARQ_CAMPANHA, ...arquivosNovos.map((f) => path.relative(RAIZ, f)));
if (!add.ok) aborta(`git add falhou: ${add.err}`);
if (!npm('check').ok) aborta('npm run check falhou — ver acima');
const rotulo = `tarja-${slug}`;
const prova = rodar(process.execPath, ['scripts/tarja-video-prova.mjs', rotulo, 'tudo', CARGAS, String(REGUA_TROCA)], { herda: true });
if (!prova.ok) aborta('a prova da tarja reprovou — ver acima', `shots em shots/tarja-video-${rotulo}/, medidas em medidas/tarja-video-${rotulo}-*.json`);
conferirHead();
limpar = null;

/* ================================ 5 ================================ */
passo(5, 'resumo');
console.log('\n   arquivo                                 bytes        peso     parâmetros');
for (const [nome, r] of Object.entries(rel.variantes)) {
  for (const [tipo, extra] of [['webm', `VP9 CRF ${r.webm.crf}`], ['mp4', `H.264 CRF ${r.mp4.crf}`], ['poster', `AVIF q${r.poster.quality}, diff × quadro 0 ${r.poster.diff}%`]]) {
    const f = path.join(ASSETS, `tarja-${slug}-${nome}${tipo === 'poster' ? '-poster.avif' : '.' + tipo}`);
    const b = fs.statSync(f).size;
    linha(`${path.basename(f).padEnd(38)} ${String(b).padStart(7)}  ${kb(b).padStart(9)}   ${extra}`);
  }
  linha(`  ${nome}: ${r.saida.w}×${r.saida.h} ${r.saida.fps} fps, alvo ${VARIANTES[nome].alvoKB} KB | emenda master ${validacao[nome].emendaMaster}% | no .webm: fase ${r.loop.fase.finalX0}%, cheio ${r.loop.cheio.finalX0}% (≤ 1%)`);
}
console.log('\n   index.html (stage):');
const dif = String(git('diff', '--cached', '-U0', '--', 'index.html').out).split('\n').filter((l) => /^[-+]\s/.test(l) && !/^(---|\+\+\+)/.test(l) && l.length < 400);
console.log(dif.map((l) => '     ' + l.trim()).join('\n'));
linha(hrefResumo);
linha(cupomResumo);
linha(levaResumo);
linha(contadorResumo);
linha(campanhaResumo);
linha(REGUA_TROCA === 1 ? 'régua da troca pôster → vídeo: 1% (padrão)' : `régua da troca pôster → vídeo: ${REGUA_TROCA}% (AMPLIADA por --regua-troca; padrão 1% — AUDITORIA, regra 26)`);

const referenciados = new Set([...html.matchAll(/tarjapopup\/(tarja-[^"']+)/g)].map((m) => m[1]));
const orfaos = fs.readdirSync(ASSETS).filter((f) => /^tarja-.+-(desk|mob)(\.webm|\.mp4|-poster\.avif)$/.test(f) && !referenciados.has(f));
if (orfaos.length) {
  console.log(`\n   arquivos de tarja que o site não usa mais (${orfaos.map((f) => f).join(', ')}).`);
  console.log(`   Para tirar do repo junto: git rm ${orfaos.map((f) => `"assets/tarjapopup/${f}"`).join(' ')}`);
}
console.log(`\n   shots: shots/tarja-video-${rotulo}/ (pôster, vídeo rodando e quadro 0 em 390/1079/1366/1920)`);
console.log(`   medidas: ${path.relative(RAIZ, relatorio)}, medidas/tarja-video-${rotulo}-*.json`);
console.log(`\n⚠ confira: a UTM de config.paginaDosPlanos (script/planos.json) é a do link do suporte desta campanha? hoje: ${planosJson.config && planosJson.config.paginaDosPlanos}`);
console.log(`\n✓ pronto para commit (tudo no stage — confira com git status). Sugestão:\n   git commit -m "feat: tarja ${slug} em vídeo"\n   depois: push → TurboCloud + purge → node scripts/producao.mjs https://zero7.com.br/home/`);
