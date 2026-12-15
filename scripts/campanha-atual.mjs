// /home/campanha-atual.json — gera, encerra e confere (regra 30).
//
//   npm run campanha -- <pasta da campanha>   gera a partir do campanha.json
//                                             ("publico") e põe no stage
//   npm run campanha -- --encerrar            "nenhuma campanha ativa"
//   node scripts/campanha-atual.mjs --conferir   o que o npm run check roda
//
// O npm run tarja chama a mesma geração no passo 3. Nunca edite o arquivo à
// mão: o campo "integridade" denuncia, e o check reprova.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { conferirPaginaDosPlanos } from './lib/pagina-dos-planos.mjs';
import { conferirSelos } from './lib/planos-leva.mjs';
import { ARQUIVO, arquivoInativo, conferirCampanhaAtual, gerarCampanhaAtual, serializar } from './lib/campanha.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARQ = path.join(RAIZ, ARQUIVO);
const ler = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const argv = process.argv.slice(2);
const html = ler('index.html');
const planos = JSON.parse(ler('script/planos.json'));
const sai = (msg, cod = 1) => { console.error(msg); process.exit(cod); };

if (argv[0] === '--conferir') {
  const atual = fs.existsSync(ARQ) ? fs.readFileSync(ARQ, 'utf8') : null;
  const problemas = conferirCampanhaAtual(atual, html, planos);
  if (problemas.length) sai(`${ARQUIVO}:\n  ✗ ${problemas.join('\n  ✗ ')}`);
  const pp = conferirPaginaDosPlanos(planos, html);
  if (pp.length) sai(`script/planos.json:\n  ✗ ${pp.join('\n  ✗ ')}`);
  console.log(`config.paginaDosPlanos ok: ${planos.config.paginaDosPlanos}`);
  const ps = conferirSelos(html, planos);
  if (ps.length) sai(`index.html × planos.json:\n  ✗ ${ps.join('\n  ✗ ')}`);
  const a = JSON.parse(atual);
  console.log(`${ARQUIVO} ok: ${a.ativa ? `campanha "${a.campanha.slug}"${a.campanha.fim ? ` até ${a.campanha.fim}` : " (sem prazo comunicado)"}, ${a.campanha.condicoes.length} condição(ões)` : 'nenhuma campanha ativa'}`);
  process.exit(0);
}

let obj;
if (argv[0] === '--encerrar') {
  obj = arquivoInativo();
} else {
  if (!argv[0]) sai('uso: npm run campanha -- <pasta da campanha> | --encerrar');
  const arqCampanha = path.join(path.resolve(argv[0]), 'campanha.json');
  if (!fs.existsSync(arqCampanha)) sai(`não achei ${arqCampanha}`);
  try { obj = gerarCampanhaAtual(JSON.parse(fs.readFileSync(arqCampanha, 'utf8')), html, planos); } catch (e) { sai(`✗ ${e.message}`); }
}
fs.writeFileSync(ARQ, serializar(obj));
const problemas = conferirCampanhaAtual(fs.readFileSync(ARQ, 'utf8'), html, planos);
if (problemas.length) sai(`gerado, mas não confere:\n  ✗ ${problemas.join('\n  ✗ ')}`);
spawnSync('git', ['add', '--', ARQUIVO], { cwd: RAIZ });
console.log(obj.ativa
  ? `${ARQUIVO}: campanha "${obj.campanha.slug}" (${obj.campanha.fim || obj.campanha.inicio ? `${obj.campanha.inicio ?? "—"} → ${obj.campanha.fim ?? "—"}` : "sem prazo comunicado"}), ${obj.campanha.desconto_anunciado}, ${obj.campanha.condicoes.length} condição(ões): ${obj.campanha.condicoes.map((c) => (c.fim ? `${c.id} até ${c.fim}` : c.id)).join('; ')} — no stage`
  : `${ARQUIVO}: nenhuma campanha ativa — no stage`);
