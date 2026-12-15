/* Pixel 553 da Meta (553722946901869): PageView pelo navegador E pela API de
   conversões, com o MESMO event_id — o Meta deduplica os dois.

   Pedido da gestão de tráfego (dez/2026): o 553 sai do GTM e passa a ser
   instalado aqui, no código do site. Até então ele vinha de uma tag de HTML
   personalizado no GTM que fazia fbq('init', 553) + fbq('track', 'PageView')
   sem event_id; o 'track' (sem Single) manda o evento para TODOS os pixels já
   iniciados na página — por isso o 757 recebia dois PageViews por visita.
   Aqui é sempre trackSingle: o 757 continua só com a tag dele no GTM.

   ⚠ Esta troca só fica certa com a tag de HTML do 553 BLOQUEADA no /home/
   dentro do GTM (senão o 553 recebe dois PageViews). Não pausar: o mesmo
   contêiner roda no WordPress. Ver README, "Pixel 553".

   Quando o pixel do navegador entra:
   - padrão: já, no carregamento (páginas de obrigado, regulamento,
     política, cert — onde o GTM também entra direto);
   - data-quando="interacao" (só a home): junto com o GTM, na primeira
     interação (regra 15 da auditoria). O <head> da home marca
     window.__z7Interagiu e dispara 'z7:interacao' quando isso acontece.
   A API sai sempre no carregamento: cobre também quem não interage.

   Sem e-mail no corpo da API: não há e-mail real nestas páginas. */
(function () {
  'use strict';

  var PIXEL = '553722946901869';
  var API = 'https://backend-api-zero7.vercel.app/api/send-event';

  if (window.__z7Pixel553) return; // incluído duas vezes: não duplica
  window.__z7Pixel553 = true;

  var script = document.currentScript;
  var quando = (script && script.getAttribute('data-quando')) || 'ja';

  // um event_id por carregamento de página, o mesmo no navegador e na API
  var eventID = window.__eventID || ('_' + Math.random().toString(36).slice(2, 11));
  window.__eventID = eventID;

  function lerCookie(nome) {
    var m = document.cookie.match(new RegExp('(?:^|; )' + nome + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : '';
  }

  function gravarCookie(nome, valor) {
    // 90 dias, como o próprio pixel faz. O pixel lê e reaproveita.
    document.cookie = nome + '=' + valor + '; path=/; max-age=7776000; SameSite=Lax';
  }

  // _fbp: o do pixel, se já existe; senão cria AGORA no formato do Meta e
  // grava no cookie — quando o pixel carregar, usa o mesmo, e navegador e
  // API saem com o mesmo fbp (na home a API sai antes do pixel).
  function obterFbp() {
    var v = lerCookie('_fbp');
    if (v) return v;
    try { v = localStorage.getItem('_fbp') || ''; } catch (e) { v = ''; }
    if (!/^fb\.1\.\d+\.\d+$/.test(v)) v = 'fb.1.' + Date.now() + '.' + Math.floor(Math.random() * 1e10);
    gravarCookie('_fbp', v);
    return v;
  }

  // _fbc: o do pixel, se já existe; senão monta do fbclid da URL
  function obterFbc() {
    var v = lerCookie('_fbc');
    if (v) return v;
    var fbclid = new URLSearchParams(window.location.search).get('fbclid');
    if (!fbclid) return '';
    v = 'fb.1.' + Date.now() + '.' + fbclid;
    gravarCookie('_fbc', v);
    return v;
  }

  // código-base oficial do Meta (cria o fbq e baixa o fbevents.js, assíncrono)
  function codigoBase() {
    /* eslint-disable */
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0';
      n.queue = []; t = b.createElement(e); t.async = !0;
      t.src = v; s = b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t, s);
    }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
  }

  var pixelFeito = false;
  function pixel() {
    if (pixelFeito) return;
    pixelFeito = true;
    codigoBase();
    window.fbq('init', PIXEL);
    window.fbq('trackSingle', PIXEL, 'PageView', {}, { eventID: eventID });
  }

  function api() {
    try {
      fetch(API, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event_name: 'PageView',
          event_id: eventID,
          fbp: obterFbp(),
          fbc: obterFbc()
        })
      }).catch(function () { /* rede/bloqueador: o navegador já mandou o dele */ });
    } catch (e) { /* sem fetch: fica só o navegador */ }
  }

  // os cookies primeiro: o pixel e a API saem com os mesmos valores
  obterFbp();
  obterFbc();

  if (quando === 'interacao') {
    if (window.__z7Interagiu) pixel();
    else document.addEventListener('z7:interacao', pixel, { once: true });
  } else {
    pixel();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', api, { once: true });
  else api();
})();
