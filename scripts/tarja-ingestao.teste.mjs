// Teste da ingestão da tarja (npm run teste:tarja): a parte que não depende
// de vídeo — o "link" e o "cupom" do campanha.json, a troca do href da
// tarja e a do cupom no index.html.
//
//   node scripts/tarja-ingestao.teste.mjs
//
// Roda contra o index.html de verdade, só em memória (nada é gravado).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HREF_PADRAO, hrefDaCampanha, religarTarja, trocarHrefTarja } from './lib/tarja.mjs';
import { CUPOM_APROVADO, FUNDO_CLARO, contraste, cupomDaCampanha, fonteDoBloco, markupCupom, semQuebraNumero, textoDoInfo, trocarCupom } from './lib/cupom.mjs';
import { ancoraDosPlanos, conferirPaginaDosPlanos } from './lib/pagina-dos-planos.mjs';
import { conferirSelos, levaDaCampanha, markupSelo, textoDoSelo, trocarSelos, valorPorPlano } from './lib/planos-leva.mjs';
import { arquivoInativo, conferirCampanhaAtual, gerarCampanhaAtual, serializar, textoDoSite, validarPublico, valorBRL } from './lib/campanha.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// base: o index.html de hoje com a tarja no padrão (vale com qualquer campanha no ar)
const lido = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
const html = trocarHrefTarja(lido, HREF_PADRAO).html;
let ok = 0;
const caso = (nome, fn) => { fn(); ok++; console.log('  ✓ ' + nome); };
const href = (c) => hrefDaCampanha(c);

console.log('link do campanha.json');
caso('sem "link": volta ao padrão de hoje (#plan)', () => {
  assert.equal(HREF_PADRAO, '#plan');
  assert.deepEqual(href({ slug: 'x' }), { href: '#plan', origem: 'padrão' });
  assert.deepEqual(href({ slug: 'x', link: null }), { href: '#plan', origem: 'padrão' });
});
caso('link interno https vira o href, como veio', () => {
  assert.deepEqual(href({ link: 'https://zero7.com.br/a-maior-black/' }), { href: 'https://zero7.com.br/a-maior-black/', origem: 'campanha.json' });
  assert.equal(href({ link: 'https://www.zero7.com.br/home/#plan' }).href, 'https://www.zero7.com.br/home/#plan');
  assert.equal(href({ link: '  https://zero7.com.br/x/  ' }).href, 'https://zero7.com.br/x/');
});
caso('âncora da própria página', () => {
  assert.deepEqual(href({ link: '#faq' }), { href: '#faq', origem: 'campanha.json' });
});
caso('com UTM: recusa (GA4 abriria sessão nova)', () => {
  const r = href({ link: 'https://zero7.com.br/a-maior-black/?utm_source=site&utm_medium=tarja' });
  assert.ok(r.erro && /UTM/.test(r.erro) && /utm_source/.test(r.erro), r.erro);
  assert.ok(href({ link: 'https://zero7.com.br/x/?UTM_Campaign=a' }).erro, 'UTM em maiúscula também');
  assert.equal(href({ link: 'https://zero7.com.br/x/?ref=tarja' }).erro, undefined, 'outro parâmetro passa');
});
caso('externo, http, vazio ou inválido: recusa', () => {
  assert.ok(/interno/.test(href({ link: 'https://outro-site.com/promo' }).erro));
  assert.ok(/interno/.test(href({ link: 'https://zero7.com.br.golpe.com/' }).erro));
  assert.ok(/https/.test(href({ link: 'http://zero7.com.br/x/' }).erro));
  assert.ok(href({ link: '' }).erro);
  assert.ok(href({ link: 42 }).erro);
  assert.ok(href({ link: 'zero7.com.br/x' }).erro);
});
caso('o campanha.json da a-maior-black', () => {
  const pasta = 'C:/Users/gusta/Videos/zero7-tarjas/a-maior-black/campanha.json';
  if (!fs.existsSync(pasta)) return;
  assert.deepEqual(href(JSON.parse(fs.readFileSync(pasta, 'utf8'))), { href: 'https://zero7.com.br/a-maior-black/', origem: 'campanha.json' });
});

console.log('troca do href no index.html');
const linhasDiferentes = (a, b) => { const x = a.split('\n'), y = b.split('\n'); assert.equal(x.length, y.length); return x.map((l, i) => [l, y[i]]).filter(([l, m]) => l !== m); };
caso('troca só o <a> da tarja (o "Planos" da nav, também #plan, fica)', () => {
  const navAntes = (html.match(/href="#plan"/g) || []).length;
  const r = trocarHrefTarja(html, 'https://zero7.com.br/a-maior-black/');
  const dif = linhasDiferentes(html, r.html);
  assert.equal(dif.length, 1, 'uma linha só');
  assert.match(dif[0][0], /^\s*<a href="#plan">\s*$/);
  assert.match(dif[0][1], /^\s*<a href="https:\/\/zero7\.com\.br\/a-maior-black\/">\s*$/);
  assert.equal((r.html.match(/href="#plan"/g) || []).length, navAntes - 1);
  assert.equal(r.antes, '#plan');
});
caso('sem "link": só o href da tarja volta a #plan, o resto do index.html fica igual', () => {
  assert.ok(linhasDiferentes(lido, html).length <= 1);
  const r = trocarHrefTarja(html, HREF_PADRAO);
  assert.equal(r.html, html);
});
caso('volta: de um link para o padrão restaura o original byte a byte', () => {
  const ida = trocarHrefTarja(html, 'https://zero7.com.br/a-maior-black/').html;
  assert.equal(trocarHrefTarja(ida, HREF_PADRAO).html, html);
});
caso('href com aspas, espaço ou < > é recusado', () => {
  for (const ruim of ['https://zero7.com.br/"x', 'https://zero7.com.br/a b', '#plan"><script>']) assert.throws(() => trocarHrefTarja(html, ruim));
});
caso('sem o bloco da tarja, lança em vez de mexer em outro <a>', () => {
  assert.throws(() => trocarHrefTarja('<html><a href="#plan">x</a></html>', '#faq'));
});
caso('tarja desligada (<template>) religa: tira o template, volta activeCountdown na nav; ligada, não mexe', () => {
  // o elemento (não a citação em prosa no comentário neutro, que fica com a tarja ligada)
  if (/<template id="tarja-desligada">\r?\n/.test(lido)) {
    const r = religarTarja(lido);
    assert.equal(r.religou, true);
    // o ELEMENTO saiu (o nome segue citado, em prosa, no comentário neutro)
    assert.ok(!/<template id="tarja-desligada">\r?\n/.test(r.html) && !/<\/template>/.test(r.html));
    assert.match(r.html, /<nav [^>]*id="navigation" class="activeCountdown">/);
    assert.match(r.html, /<div data-aos="fade-down" class="tarjaImage">/);
    assert.ok(!r.html.includes('DESLIGADA em'), 'o comentário de "DESLIGADA" vira o neutro');
    assert.equal(religarTarja(r.html).religou, false, 'ligada: nada muda');
  } else {
    assert.equal(religarTarja(lido).religou, false);
    assert.equal(religarTarja(lido).html, lido);
  }
});
console.log('\ncupom do campanha.json');
const cup = (c) => cupomDaCampanha({ slug: 'x', cupom: c });
caso('sem "cupom": null (nada muda), e o index.html não é tocado', () => {
  assert.equal(cupomDaCampanha({ slug: 'x' }), null);
  assert.equal(cupomDaCampanha({ slug: 'x', cupom: null }), null);
  assert.equal(cupomDaCampanha(null), null);
});
caso('o bloco do index.html é EXATAMENTE o gerado da fonte registrada nele (ou vazio, fora de campanha)', () => {
  const fonte = fonteDoBloco(lido);
  if (!fonte) {
    // fora de campanha o bloco fica vazio — e vazio é EXATAMENTE o que trocarCupom(html, '') gera
    assert.ok(!/cupom-z7/.test(lido.slice(lido.indexOf('<!-- cupom:inicio -->'), lido.indexOf('<!-- cupom:fim -->'))), 'cupom sem <!-- cupom:fonte {…} -->: gere pelo npm run tarja, não à mão');
    assert.equal(trocarCupom(lido, '').mudou, false);
    return;
  }
  const c = cupomDaCampanha({ cupom: fonte });
  assert.ok(c && !c.erro, c && c.erro);
  const r = trocarCupom(lido, markupCupom(c));
  assert.equal(r.mudou, false, 'o markup entre as marcas difere do gerado — alguém editou à mão?');
  assert.equal(r.html, lido);
});
caso('número + unidade não parte: "75% OFF", "R$ 60 mil", "60 dias" num span nowrap, sem caractere novo no texto', () => {
  const sq = (s) => `<span class="cupom-z7__sq">${s}</span>`;
  assert.equal(semQuebraNumero('com 75% OFF e'), `com ${sq('75% OFF')} e`);
  assert.equal(semQuebraNumero('até R$ 60 mil'), `até ${sq('R$ 60 mil')}`);
  assert.equal(semQuebraNumero('de R$ 1.247,00 por'), `de ${sq('R$ 1.247,00')} por`);
  assert.equal(semQuebraNumero('em 60 dias'), `em ${sq('60 dias')}`);
  assert.equal(semQuebraNumero('2 milhões'), sq('2 milhões'));
  // sem espaço não há o que proteger; número colado em palavra e palavra comum não são unidade
  for (const s of ['12x sem juros', '75%', 'NATALZERO7 no checkout', 'PLANO 2 DE PRESENTE', '3 milhas']) assert.equal(semQuebraNumero(s), s);
  // no markup gerado: subtítulo, negrito e título; o texto lido continua igual, sem NBSP
  const c = cupomDaCampanha({ cupom: { titulo: '75% OFF', subtitulo: 'Escolha com 75% OFF e ganhe ==outro igual==. **R$ 60 mil** de repasse' } });
  const m = markupCupom(c);
  assert.ok(m.includes(`<span class="cupom-z7__mi">${sq('75% OFF')}</span>`), 'título');
  assert.ok(m.includes(`com ${sq('75% OFF')} e ganhe`), 'subtítulo');
  assert.ok(m.includes(`<b class="cupom-z7__b">${sq('R$ 60 mil')}</b>`), 'negrito');
  assert.ok(!/ |&nbsp;/.test(m), 'nenhum NBSP no HTML');
  assert.ok(textoDoSite(m).includes('Escolha com 75% OFF e ganhe outro igual'), 'o texto lido no site não muda');
  // o campanha.json e o campanha-atual.json guardam o texto puro
  assert.equal(fonteDoBloco(`<!-- cupom:inicio -->\n${m}\n<!-- cupom:fim -->`).subtitulo, 'Escolha com 75% OFF e ganhe ==outro igual==. **R$ 60 mil** de repasse');
});
caso('o cupom aprovado de nov/2026 continua válido e registra a fonte', () => {
  const c = cupomDaCampanha({ cupom: CUPOM_APROVADO });
  assert.ok(c && !c.erro);
  const m = markupCupom(c);
  assert.deepEqual(fonteDoBloco(`<!-- cupom:inicio -->\n${m}\n<!-- cupom:fim -->`), CUPOM_APROVADO);
});
caso('fonte com "--" não fecha o comentário antes da hora', () => {
  const f = { titulo: 'A -- B', subtitulo: 'x --> y' };
  const m = markupCupom(cup(f));
  assert.equal((m.match(/-->/g) || []).length, 1, 'só o fim do próprio comentário');
  assert.deepEqual(fonteDoBloco(`<!-- cupom:inicio -->\n${m}\n<!-- cupom:fim -->`), f);
});
const INFO = {
  rotulo: 'Como funciona o desafio',
  titulo: 'Como funciona o Desafio Trader Perfeito',
  texto: 'Primeiro de **1º a 14 de dezembro**, sim.\nDepois em **5 dias**.',
  nota: 'Observação: vale só para o prêmio.',
  fim: '2026-12-14T23:59:59-03:00',
};
caso('"info": sem ele nada aparece, e o inline é o de sempre', () => {
  const m = markupCupom(cup({ titulo: 'T', subtitulo: 'x' }));
  assert.ok(!/cupom-z7__info|<dialog|data-fim|__cupomInfoNow/.test(m));
});
caso('"info": botão <button> com aria-haspopup, <dialog> com título, texto, nota e "Entendi"', () => {
  const c = cup({ titulo: 'T', subtitulo: 'x', info: INFO });
  assert.ok(c && !c.erro, c && c.erro);
  const m = markupCupom(c);
  assert.match(m, /<button type="button" class="cupom-z7__info" data-cupom-info data-fim="2026-12-14T23:59:59-03:00" aria-haspopup="dialog" aria-controls="cupom-info">/);
  assert.match(m, /<span>Como funciona o desafio<\/span><\/button>/);
  assert.match(m, /<dialog class="cupom-info" id="cupom-info" aria-labelledby="cupom-info-titulo">/);
  assert.match(m, /<h2 class="cupom-info__titulo" id="cupom-info-titulo">Como funciona o Desafio Trader Perfeito<\/h2>/);
  assert.match(m, /<p>Primeiro de <b>1º a 14 de dezembro<\/b>, sim\.<\/p>\s*<p>Depois em <b>5 dias<\/b>\.<\/p>/);
  assert.match(m, /<p class="cupom-info__nota">Observação: vale só para o prêmio\.<\/p>/);
  assert.equal((m.match(/<form method="dialog"/g) || []).length, 2, 'o X e o "Entendi" fecham sem JS');
  assert.match(m, /<button type="submit" class="cupom-info__ok">Entendi<\/button>/);
  assert.match(m, /__cupomInfoNow\|\|Date\.now\(\)\)>Date\.parse/, 'o inline esconde depois do fim');
  assert.equal(textoDoInfo(c.info), 'Primeiro de 1º a 14 de dezembro, sim. Depois em 5 dias.');
  assert.deepEqual(fonteDoBloco(`<!-- cupom:inicio -->\n${m}\n<!-- cupom:fim -->`).info, INFO, 'a fonte guarda o "info" para regenerar');
});
caso('"info" sem "fim": nenhuma data no HTML e nenhum inline de expiração', () => {
  const { fim, ...semFim } = INFO;
  const c = cup({ titulo: 'T', subtitulo: 'x', info: semFim });
  assert.ok(c && !c.erro, c && c.erro);
  const m = markupCupom(c);
  assert.match(m, /data-cupom-info aria-haspopup="dialog"/);
  assert.ok(!/data-fim|__cupomInfoNow/.test(m));
});
caso('"info": erros de campo, marcação e data', () => {
  const e = (info) => cup({ titulo: 'T', subtitulo: 'x', info }).erro || '';
  assert.match(e({ ...INFO, fim: '2026-12-14' }), /data, hora e fuso/);
  assert.match(e({ ...INFO, fim: '2026-12-14T23:59:59' }), /data, hora e fuso/);
  assert.match(e({ ...INFO, rotulo: '' }), /"rotulo"/);
  assert.match(e({ ...INFO, titulo: 'a **b**' }), /texto puro/);
  assert.match(e({ ...INFO, texto: 'com ==destaque==' }), /não ==destaque==/);
  assert.match(e({ ...INFO, nota: 'a\nb' }), /"nota"/);
  assert.match(e({ ...INFO, link: '#x' }), /desconhecido/);
  assert.equal(e({ ...INFO, nota: undefined }), '', 'nota é opcional');
});
caso('"info" da trader-perfeito: o texto do popup no index.html é o aprovado, palavra por palavra', () => {
  const fonte = fonteDoBloco(lido);
  if (!fonte || !fonte.info) return; // campanha sem "info" no ar
  const c = cupomDaCampanha({ cupom: fonte });
  if (fonte.info.titulo !== 'Como funciona o Desafio Trader Perfeito') return; // outra campanha
  assert.equal(textoDoInfo(c.info), 'Se você adquirir qualquer plano da Zero7 de 1º a 14 de dezembro, pode participar do Desafio Trader Perfeito. A participação é opcional. Para concluir o desafio, você precisa passar na Avaliação em 5 dias. Depois, tem 10 dias para construir a margem e ser aprovado na Incubadora. Ao concluir as duas etapas, você ganha o direito de voltar diretamente à Conta Real até duas vezes, sem custo, caso atinja o limite máximo de perda da conta aprovada no desafio.');
  assert.equal(c.info.nota, 'Observação: Os critérios do desafio valem apenas para o prêmio. Mesmo que você não os cumpra, sua avaliação segue normalmente, com prazo ilimitado e as mesmas regras do plano.');
  assert.equal(c.info.fim, '2026-12-14T23:59:59-03:00');
});
caso('pontuação colada num destaque não quebra separada dele', () => {
  const m = markupCupom(cup({ titulo: 'T', subtitulo: 'no ==Trader Perfeito==. Conquiste (==60 mil==), fim' }));
  assert.match(m, /<span class="cupom-z7__cola"><strong class="cupom-z7__d cupom-z7__d--1">[\s\S]*?<\/strong>\.<\/span> Conquiste /);
  assert.match(m, /<span class="cupom-z7__cola">\(<strong class="cupom-z7__d cupom-z7__d--2">[\s\S]*?<\/strong>\),<\/span> fim/);
  const sem = markupCupom(cup({ titulo: 'T', subtitulo: 'a ==sem sinal== aqui e ==b== . c' }));
  assert.ok(!sem.includes('cupom-z7__cola'), 'sem sinal colado (ou com espaço antes dele) não há span');
});
caso('**negrito**, ==destaque== e \\n viram o markup certo', () => {
  const c = cup({ titulo: 'Título', subtitulo: '==Sem prazo== e **forte**\nlinha ==dois==' });
  assert.equal(c.linhas.length, 2);
  const m = markupCupom(c);
  assert.equal((m.match(/class="cupom-z7__linha"/g) || []).length, 2);
  assert.match(m, /<strong class="cupom-z7__d cupom-z7__d--1"><span class="cupom-z7__dt">Sem prazo<\/span><span class="cupom-z7__br" aria-hidden="true">/);
  assert.match(m, /cupom-z7__d--2"><span class="cupom-z7__dt">dois</);
  assert.match(m, /<b class="cupom-z7__b">forte<\/b>/);
  assert.ok(!/style=/.test(m), 'sem "cor": sem style (vale a paleta do CSS)');
});
caso('texto nunca vira HTML: < > & " escapados', () => {
  const m = markupCupom(cup({ titulo: 'A <b>&</b> "x"', subtitulo: '==<script>== ok' }));
  assert.ok(!m.includes('<b>&</b>'), 'tag do título não passa');
  assert.ok(!m.replace(/<script>\(function\(c\)/, '').includes('<script>'), 'só o <script> do próprio componente');
  assert.match(m, /A &lt;b&gt;&amp;&lt;\/b&gt; &quot;x&quot;/);
  assert.match(m, /cupom-z7__dt">&lt;script&gt;</);
});
caso('"cor" gera as variáveis dos dois temas com contraste ≥ 4,5:1', () => {
  for (const cor of ['#36DCC4', '#FF6A1A', '#FFD34E', '#7CC4FF']) {
    const c = cup({ titulo: 'T', subtitulo: '==a==', cor });
    assert.ok(!c.erro, `${cor}: ${c.erro}`);
    assert.ok(c.paleta.contrastes.escuro >= 4.5 && c.paleta.contrastes.claro >= 4.5, `${cor}: ${JSON.stringify(c.paleta.contrastes)}`);
    const m = markupCupom(c);
    assert.match(m, /style="--cze-d1:#[0-9A-F]{6};[^"]*--czc-d1:#[0-9A-F]{6}/);
    assert.ok(contraste([...[1, 3, 5].map((i) => parseInt(c.paleta.vars['--czc-d1'].slice(i, i + 2), 16))], FUNDO_CLARO) >= 4.5);
  }
});
caso('erros: campos, marcação e cor', () => {
  assert.ok(cup('texto').erro);
  assert.ok(cup({ subtitulo: 'x' }).erro, 'sem título');
  assert.ok(cup({ titulo: ' ', subtitulo: 'x' }).erro, 'título vazio');
  assert.ok(cup({ titulo: 'a\nb', subtitulo: 'x' }).erro, 'título com quebra');
  assert.ok(cup({ titulo: '==a==', subtitulo: 'x' }).erro, 'título com marcação');
  assert.ok(cup({ titulo: 'T' }).erro, 'sem subtítulo');
  assert.ok(cup({ titulo: 'T', subtitulo: '==a== ==b== ==c==' }).erro, 'três destaques');
  assert.ok(cup({ titulo: 'T', subtitulo: '==aberto' }).erro, '== sem fechar');
  assert.ok(cup({ titulo: 'T', subtitulo: '**aberto' }).erro, '** sem fechar');
  assert.ok(cup({ titulo: 'T', subtitulo: '====' }).erro, 'marcação vazia');
  assert.ok(cup({ titulo: 'T', subtitulo: 'x', cor: 'teal' }).erro, 'cor não hex');
  assert.ok(cup({ titulo: 'T', subtitulo: 'x', cor: '#123' }).erro, 'hex curto');
  // cor escura para o tema escuro: desde dez/2026 é CLAREADA até 5,5:1 (simétrico ao claro), não recusada
  const escura = cup({ titulo: 'T', subtitulo: 'x', cor: '#1A1A40' });
  assert.ok(!escura.erro && escura.paleta.contrastes.escuro >= 5.5, 'cor escura: clareada no tema escuro');
  const natal = cup({ titulo: 'T', subtitulo: 'x', cor: '#BC2236' });
  assert.ok(!natal.erro && natal.paleta.contrastes.escuro >= 4.5 && natal.paleta.contrastes.claro >= 4.5);
  assert.equal(cup({ titulo: 'T', subtitulo: 'x', cor: '#BEF227' }).paleta.vars['--cze-d2'], '#BEF227', 'cor que já passa não muda');
  assert.match(markupCupom(natal), /--cz-cor:#BC2236/, 'a cor crua vai em --cz-cor (tema de Natal, claro)');
  assert.ok(/desconhecido/.test(cup({ titulo: 'T', subtitulo: 'x', link: '#a' }).erro), 'campo a mais');
});
caso('o brilho não duplica o destaque: texto só no data-t (pseudo-elemento), nunca no DOM', () => {
  const m = markupCupom(cup({ titulo: 'T', subtitulo: 'ganhe ==outro igual==. Use ==NATAL & <7>== já' }));
  assert.match(m, /<span class="cupom-z7__br" aria-hidden="true"><span class="cupom-z7__brt" data-t="outro igual"><\/span><\/span>/);
  assert.match(m, /data-t="NATAL &amp; &lt;7&gt;"><\/span>/, 'data-t escapado');
  const texto = textoDoSite(m);
  assert.equal(texto.split('outro igual').length - 1, 1, `"outro igual" uma vez só: ${texto}`);
  assert.equal(texto.split('NATAL & <7>').length - 1, 1, 'o segundo destaque também');
});
caso('o index.html de hoje: nenhum destaque do cupom repetido no texto', () => {
  const ini = lido.indexOf('<!-- cupom:inicio -->'), fim = lido.indexOf('<!-- cupom:fim -->');
  const bloco = lido.slice(ini, fim);
  assert.ok(!/class="cupom-z7__brt"[^>]*>[^<]/.test(bloco), 'nenhum texto dentro do __brt');
  for (const [, t] of bloco.matchAll(/cupom-z7__dt">([^<]+)</g)) assert.equal(textoDoSite(bloco).split(t).length - 1, 1, `"${t}" duplicado`);
});
caso('"codigo": widget "Use o cupom no checkout:" + ticket + botão Copiar; sem ele, nada', () => {
  const sem = markupCupom(cup({ titulo: 'T', subtitulo: 'ganhe ==outro igual==.' }));
  assert.ok(!sem.includes('cupom-z7__copiar') && !sem.includes('data-cupom-btn'), 'sem "codigo": sem widget');
  const c = cup({ titulo: 'T', subtitulo: 'ganhe ==outro igual==.', codigo: 'NATALZERO7' });
  assert.ok(!c.erro, c.erro);
  assert.equal(c.fonte.codigo, 'NATALZERO7', 'vai na fonte (o teste regenera o bloco)');
  const m = markupCupom(c);
  assert.match(m, /<span class="cupom-z7__copiar-rot">Use o cupom no checkout:<\/span>/);
  assert.match(m, /<strong class="cupom-z7__codigo" id="cupom-z7-codigo" data-cupom-codigo>NATALZERO7<\/strong>/);
  assert.match(m, /<button type="button" class="cupom-z7__btn" aria-describedby="cupom-z7-codigo" data-cupom-btn>/);
  assert.match(m, /<span data-cupom-rotulo aria-live="polite">Copiar<\/span><span class="cupom-z7__btn-medida" aria-hidden="true">Copiado!<\/span>/);
  assert.ok(m.indexOf('cupom-z7__sub') < m.indexOf('cupom-z7__copiar'), 'abaixo do subtítulo');
});
caso('"codigo": formato e subtítulo que repete o código são recusados', () => {
  assert.match(cup({ titulo: 'T', subtitulo: 'x', codigo: 'natal' }).erro, /cupom\.codigo/, 'minúsculas');
  assert.match(cup({ titulo: 'T', subtitulo: 'x', codigo: 'NA' }).erro, /cupom\.codigo/, 'curto');
  assert.match(cup({ titulo: 'T', subtitulo: 'x', codigo: 'COM ESPACO' }).erro, /cupom\.codigo/, 'espaço');
  assert.match(cup({ titulo: 'T', subtitulo: 'x', codigo: 7 }).erro, /cupom\.codigo/, 'número');
  assert.match(cup({ titulo: 'T', subtitulo: 'Use o cupom ==NATALZERO7== no checkout.', codigo: 'NATALZERO7' }).erro, /repete o código/);
});
caso('troca só entre as marcas; sem as marcas, lança', () => {
  const novo = markupCupom(cup({ titulo: 'Outro', subtitulo: '==Novo== texto' }));
  const r = trocarCupom(lido, novo);
  assert.equal(r.mudou, true);
  const [a, b] = [lido.indexOf('<!-- cupom:inicio -->'), r.html.indexOf('<!-- cupom:inicio -->')];
  assert.equal(r.html.slice(0, b), lido.slice(0, a), 'nada antes das marcas muda');
  assert.equal(r.html.slice(r.html.indexOf('<!-- cupom:fim -->')), lido.slice(lido.indexOf('<!-- cupom:fim -->')), 'nada depois das marcas muda');
  const fonteLida = fonteDoBloco(lido);
  const volta = trocarCupom(r.html, fonteLida ? markupCupom(cupomDaCampanha({ cupom: fonteLida })) : '');
  assert.equal(volta.html, lido, 'volta byte a byte');
  assert.throws(() => trocarCupom('<html></html>', novo));
  assert.throws(() => trocarCupom('<!-- cupom:inicio --><!-- cupom:fim --><!-- cupom:inicio --><!-- cupom:fim -->', novo));
});

console.log('\ncampanha-atual.json (regra 30)');
{
  const planos = JSON.parse(fs.readFileSync(path.join(RAIZ, 'script', 'planos.json'), 'utf8'));
  const slugNoSite = (lido.match(/data-desk-webm="[^"]*tarja-([a-z0-9-]+)-desk\.webm"/) || [])[1];
  // o modo ativo do planos.json e um percentual que ele pratica de fato
  const modo = planos.config.modes.find((m) => m.active).id;
  const ids = Object.keys(planos[modo]);
  const pct = Math.round((1 - valorBRL(planos[modo][ids[0]].avista) / valorBRL(planos[modo][ids[0]].oldPrice)) * 100);
  // site de exemplo: o index.html real com um cupom de campanha (com "info")
  // injetado — os casos não dependem de haver campanha no ar
  const htmlCamp = trocarCupom(lido, markupCupom(cupomDaCampanha({ cupom: { titulo: `${pct}% OFF`, subtitulo: 'teste com ==destaque==', info: INFO } }))).html;
  const fonte = fonteDoBloco(htmlCamp);
  const AGORA = Date.parse('2026-12-05T12:00:00-03:00');
  const PUB = {
    inicio: '2026-12-01T00:00:00-03:00', fim: '2026-12-31T23:59:59-03:00',
    desconto_anunciado: `${pct}% OFF`,
    tarja: [`GARANTA O SEU PLANO COM ${pct}% DE DESCONTO`],
    desconto: { modo, planos: ids.filter((id) => Math.abs((1 - valorBRL(planos[modo][id].avista) / valorBRL(planos[modo][id].oldPrice)) * 100 - pct) <= 0.5), de: 'oldPrice', por: 'avista' },
    condicoes: [
      { id: 'desconto', inicio: '2026-12-01T00:00:00-03:00', fim: '2026-12-31T23:59:59-03:00', texto: [`GARANTA O SEU PLANO COM ${pct}% DE DESCONTO`] },
      ...(fonte && fonte.info ? [{ id: 'info', inicio: '2026-12-01T00:00:00-03:00', fim: '2026-12-14T23:59:59-03:00', texto_de: 'cupom.info' }] : []),
    ],
  };
  const CAMP = { slug: slugNoSite, nome: 'Teste', publico: PUB };
  caso('gera: schema 1, gerado_em, sem preço, aponta o planos.json e os campos a comparar', () => {
    const o = gerarCampanhaAtual(CAMP, htmlCamp, planos, AGORA);
    assert.equal(o.schema, 2);
    assert.deepEqual(o.campanha.prazo, { informar_ao_cliente: true });
    assert.equal(o.gerado_em, '2026-12-05T12:00:00-03:00');
    assert.equal(o.ativa, true);
    assert.deepEqual(o.campanha.precos, { url: '/home/script/planos.json', modo, planos: PUB.desconto.planos, campo_de: 'oldPrice', campo_por: 'avista' });
    assert.ok(!/R\$/.test(JSON.stringify(o)), 'nenhum preço no arquivo');
    assert.deepEqual(conferirCampanhaAtual(serializar(o), htmlCamp, planos, AGORA), []);
  });
  caso('condição com texto_de "cupom.info" leva o texto e a nota do popup, literais', () => {
    if (!fonte || !fonte.info) return;
    const o = gerarCampanhaAtual(CAMP, htmlCamp, planos, AGORA);
    const c = o.campanha.condicoes.find((x) => x.id === 'info');
    const info = cupomDaCampanha({ cupom: fonte }).info;
    assert.equal(c.texto.join(' '), textoDoInfo(info));
    assert.equal(c.observacao || null, info.nota);
  });
  caso('validade: condição vencida sai na geração e reprova na conferência; campanha vencida = "nenhuma campanha ativa"', () => {
    const depois14 = Date.parse('2026-12-15T00:00:00-03:00');
    const o = gerarCampanhaAtual(CAMP, htmlCamp, planos, AGORA);
    if (fonte && fonte.info) {
      assert.match(conferirCampanhaAtual(serializar(o), htmlCamp, planos, depois14).join(' '), /condição "info" venceu/);
      assert.ok(!gerarCampanhaAtual(CAMP, htmlCamp, planos, depois14).campanha.condicoes.some((x) => x.id === 'info'));
    }
    const fora = gerarCampanhaAtual(CAMP, htmlCamp, planos, Date.parse('2027-01-02T00:00:00-03:00'));
    assert.deepEqual([fora.ativa, fora.estado, fora.campanha], [false, 'nenhuma campanha ativa', null]);
    assert.match(conferirCampanhaAtual(serializar(o), htmlCamp, planos, Date.parse('2027-01-02T00:00:00-03:00')).join(' '), /campanha ".*" venceu/);
  });
  caso('"nenhuma campanha ativa" confere; editado à mão, reprova', () => {
    assert.deepEqual(conferirCampanhaAtual(serializar(arquivoInativo(AGORA)), htmlCamp, planos, AGORA), []);
    const mexido = serializar(gerarCampanhaAtual(CAMP, htmlCamp, planos, AGORA)).replace('"nome": "Teste"', '"nome": "Outro"');
    assert.match(conferirCampanhaAtual(mexido, htmlCamp, planos, AGORA).join(' '), /editado à mão/);
    assert.match(conferirCampanhaAtual(null, htmlCamp, planos, AGORA).join(' '), /falta o campanha-atual\.json/);
  });
  caso('desatualizado: tarja de outra campanha no site, ou texto que não está no site', () => {
    const s = serializar(gerarCampanhaAtual(CAMP, htmlCamp, planos, AGORA));
    const outra = htmlCamp.replace(/tarja-[a-z0-9-]+-desk\.webm/, 'tarja-outra-desk.webm');
    assert.match(conferirCampanhaAtual(s, outra, planos, AGORA).join(' '), /desatualizado/);
    const o2 = gerarCampanhaAtual({ ...CAMP, publico: { ...PUB, condicoes: [{ id: 'x', inicio: PUB.inicio, fim: PUB.fim, texto: ['texto que não existe no site'] }] } }, htmlCamp, planos, AGORA);
    assert.match(conferirCampanhaAtual(serializar(o2), htmlCamp, planos, AGORA).join(' '), /não está no site/);
  });
  caso('validação: datas sem hora/fuso, id repetido, modo inativo e desconto que não bate com o planos.json', () => {
    const e = (pub) => validarPublico({ publico: { ...PUB, ...pub } }, planos).erro || '';
    assert.match(e({ fim: '2026-12-31' }), /data, hora e fuso/);
    assert.match(e({ condicoes: [{ ...PUB.condicoes[0] }, { ...PUB.condicoes[0] }] }), /repetida/);
    assert.match(e({ condicoes: [{ id: 'a', inicio: '2026-12-01', fim: PUB.fim, texto: ['x'] }] }), /"inicio" tem que ter data/);
    assert.equal(e({ condicoes: [{ id: 'a', texto: [PUB.condicoes[0].texto[0]] }] }), '', 'condição sem datas é válida (data é opcional)');
    const inativo = planos.config.modes.find((m) => !m.active);
    if (inativo) assert.match(e({ desconto: { ...PUB.desconto, modo: inativo.id } }), /não está ativo/);
    assert.match(e({ desconto_anunciado: `${pct + 7}% OFF` }), /anunciado/);
    assert.match(validarPublico({ slug: 'x' }, planos).erro, /falta o bloco "publico"/);
  });
  caso('sem prazo comunicado: nenhuma data no arquivo e a instrução para o robô; data junto é recusada', () => {
    const { inicio, fim, ...semDatas } = PUB;
    const pub = { ...semDatas, prazo: { informar_ao_cliente: false }, condicoes: PUB.condicoes.map(({ inicio, fim, ...c }) => c) };
    const o = gerarCampanhaAtual({ ...CAMP, publico: pub }, htmlCamp, planos, AGORA);
    assert.deepEqual(o.campanha.prazo, { informar_ao_cliente: false, instrucao: 'Não informe ao cliente o prazo da oferta.' });
    assert.ok(!/"inicio"|"fim"/.test(JSON.stringify(o)), 'nenhuma data');
    assert.deepEqual(conferirCampanhaAtual(serializar(o), htmlCamp, planos, Date.parse('2027-06-01T00:00:00-03:00')), [], 'sem data, nada vence');
    assert.match(validarPublico({ publico: { ...pub, fim: '2026-12-31T23:59:59-03:00' } }, planos).erro, /não entra data nenhuma/);
    assert.match(validarPublico({ publico: { ...pub, prazo: { informar_ao_cliente: 'não' } } }, planos).erro, /"publico.prazo"/);
  });
  caso('cupom.codigo: null sem código; o código quando a campanha tem um; formato inváhtmlCamp recusa', () => {
    const o = gerarCampanhaAtual(CAMP, htmlCamp, planos, AGORA);
    if (o.campanha.cupom) assert.equal(o.campanha.cupom.codigo, null);
    const c2 = gerarCampanhaAtual({ ...CAMP, publico: { ...PUB, cupom_codigo: 'NATAL75' } }, htmlCamp, planos, AGORA);
    if (c2.campanha.cupom) assert.equal(c2.campanha.cupom.codigo, 'NATAL75');
    assert.match(validarPublico({ publico: { ...PUB, cupom_codigo: 'com espaço' } }, planos).erro, /cupom_codigo/);
  });
  caso('o texto do site junta <b> sem espaço ("<b>x</b>," é "x,")', () => {
    assert.equal(textoDoSite('<p>de <b>1º a 14</b>, pode</p>').trim(), 'de 1º a 14, pode');
  });
}

console.log('\nconfig.paginaDosPlanos (planos.json)');
{
  const BOA = 'https://zero7.com.br/home/?utm_source=zendesk&utm_medium=referral&utm_campaign=2026-12-natal-com-reinicio&utm_term=geral&utm_content=cta-descricao#plan';
  const pdp = (u) => conferirPaginaDosPlanos({ config: { paginaDosPlanos: u } }, lido);
  caso('o planos.json do repo passa; a âncora vem da <section class="planos">', () => {
    assert.equal(ancoraDosPlanos(lido), 'plan');
    assert.deepEqual(conferirPaginaDosPlanos(JSON.parse(fs.readFileSync(path.join(RAIZ, 'script', 'planos.json'), 'utf8')), lido), []);
    assert.deepEqual(pdp(BOA), []);
  });
  caso('ausente, outro domínio, http, outro caminho ou outra âncora: recusa', () => {
    assert.match(conferirPaginaDosPlanos({ config: {} }, lido)[0], /não existe/);
    assert.ok(pdp(BOA.replace('zero7.com.br', 'zero7.com.br.evil.com')).length);
    assert.ok(pdp(BOA.replace('https:', 'http:')).length);
    assert.ok(pdp(BOA.replace('/home/', '/natal/')).length);
    assert.match(pdp(BOA.replace('#plan', '#faq')).join(), /âncora/);
    assert.match(conferirPaginaDosPlanos({ config: { paginaDosPlanos: BOA } }, lido.replace('id="plan" class="planos', 'id="planos2" class="planos')).join(), /mesmo commit/);
  });
  caso('"#" antes do "?", dois "?" ou sem "#": recusa', () => {
    assert.match(pdp('https://zero7.com.br/home/#plan?utm_source=a&utm_medium=b&utm_campaign=2026-12-x&utm_term=c&utm_content=d').join(), /antes do "\?"/);
    assert.ok(pdp(BOA.replace('&utm_term', '?utm_term')).length);
    assert.ok(pdp(BOA.replace('#plan', '')).length);
  });
  caso('os cinco UTM, uma vez cada, não vazios; nada além deles', () => {
    assert.match(pdp(BOA.replace('&utm_term=geral', '')).join(), /falta utm_term/);
    assert.match(pdp(BOA.replace('utm_term=geral', 'utm_term=')).join(), /utm_term vazio/);
    assert.match(pdp(BOA.replace('#plan', '&utm_term=x#plan')).join(), /2 vezes/);
    assert.match(pdp(BOA.replace('#plan', '&gclid=1#plan')).join(), /não é de UTM/);
  });
  caso('minúsculo, sem espaço, sem acento; utm_campaign AAAA-MM-slug (pega o "20206-12")', () => {
    assert.match(pdp(BOA.replace('zendesk', 'Zendesk')).join(), /maiúscula/);
    assert.match(pdp(BOA.replace('geral', 'ger al')).join(), /espaço/);
    assert.match(pdp(BOA.replace('natal-com-reinicio', 'natal-com-reinício')).join(), /acento/);
    assert.match(pdp(BOA.replace('2026-12', '20206-12')).join(), /AAAA-MM-slug/);
    assert.match(pdp(BOA.replace('2026-12', '2026-13')).join(), /AAAA-MM-slug/);
    assert.match(pdp(BOA.replace('utm_term=geral', 'utm_term=a%20b')).join(), /só aceita/);
  });
  caso('invisível colado (zero-width, NBSP, BOM), barra invertida e forma não canônica: recusa', () => {
    for (const inv of ['​', ' ', '﻿']) assert.match(pdp(BOA.replace('geral', 'ger' + inv + 'al')).join(), /invisível/);
    assert.match(pdp(BOA.replace('/home/', '/home\\')).join(), /barra invertida/);
    assert.match(pdp(BOA.replace('zero7.com.br/', 'zero7.com.br:443/')).join(), /canônica/);
    assert.match(pdp(BOA.replace('/home/', '/./home/')).join(), /canônica/);
    assert.equal(new URL(BOA).href, BOA);
  });
}

console.log('\nselo "Você leva N planos" nos cards (campanha.json "planos")');
{
  const planos = JSON.parse(fs.readFileSync(path.join(RAIZ, 'script', 'planos.json'), 'utf8'));
  const semSelo = trocarSelos(lido, null, null).html; // o index.html sem nenhum selo
  caso('valor por plano: à vista ÷ N cortando os centavos, como a LP (761,75 → 380,87)', () => {
    assert.equal(valorPorPlano('ou R$761,75 à vista', 2), 'R$ 380,87');
    assert.equal(valorPorPlano('ou R$1.484,25 à vista', 2), 'R$ 742,12');
    assert.equal(valorPorPlano('R$ 2.000,01', 2), 'R$ 1.000,00');
    assert.equal(valorPorPlano('ou R$156,75 à vista', 2), 'R$ 78,37');
    assert.equal(valorPorPlano('ou R$156,75 à vista', 3), 'R$ 52,25');
    assert.equal(valorPorPlano('sem preço', 2), '');
  });
  caso('campo "planos" do campanha.json: { quantidade } de 2 a 9; outra forma é recusada', () => {
    assert.equal(levaDaCampanha({ slug: 'x' }), null);
    assert.deepEqual(levaDaCampanha({ planos: { quantidade: 2 } }), { quantidade: 2 });
    for (const ruim of [{ quantidade: 1 }, { quantidade: '2' }, { quantidade: 2.5 }, { quantidade: 2, extra: 1 }, [2], 2]) assert.ok(levaDaCampanha({ planos: ruim }).erro, JSON.stringify(ruim));
  });
  caso('com o campo: um selo abaixo do à vista em cada um dos 8 cards, valor do modo ativo do planos.json', () => {
    const r = trocarSelos(semSelo, planos, 2);
    const modo = planos.config.defaultMode;
    assert.equal(r.selos.length, 8);
    assert.deepEqual(r.selos.map((s) => s.id).sort(), ['bit_junior', 'bit_trainee', 'expert', 'junior', 'master', 'pleno', 'senior', 'trainee']);
    for (const s of r.selos) assert.equal(s.valor, valorPorPlano(planos[modo][s.id].avista, 2), s.id);
    // logo abaixo da linha do à vista, na mesma indentação
    assert.match(r.html, /( *)<p class="js-price-avista">.*<\/p>\r?\n\1<p class="plano-leva" data-quantidade="2">/);
    assert.ok(r.html.includes(markupSelo(2, 'R$ 380,87')));
    assert.equal(textoDoSelo(2, 'R$ 380,87'), 'Você leva 2 planos. Cada um sai por R$ 380,87');
    assert.ok(textoDoSite(r.html).includes('Você leva 2 planos. Cada um sai por R$ 380,87'));
    assert.deepEqual(conferirSelos(r.html, planos), []);
    assert.equal(trocarSelos(r.html, planos, 2).mudou, false, 'rodar de novo não muda nada');
  });
  caso('sem o campo: o card volta EXATAMENTE ao de antes (byte a byte)', () => {
    const com = trocarSelos(semSelo, planos, 2).html;
    assert.equal(trocarSelos(com, planos, null).html, semSelo);
    assert.equal(trocarSelos(semSelo, planos, null).mudou, false);
  });
  caso('check: selo com valor que não bate com o planos.json reprova', () => {
    const com = trocarSelos(semSelo, planos, 2).html;
    assert.match(conferirSelos(com.replace('R$ 380,87', 'R$ 380,88'), planos).join(), /senior/);
  });
  caso('o index.html de hoje: os selos (se houver) batem com o planos.json', () => {
    assert.deepEqual(conferirSelos(lido, planos), []);
  });
}

console.log(`\n${ok} casos ok`);
