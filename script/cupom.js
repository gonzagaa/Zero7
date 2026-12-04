/* Cupom da seção #plan (css/cupom.css, markup de scripts/lib/cupom.mjs).
   - Entrada na primeira vez que o cupom aparece (data-anim="entrou"); o
     "pendente" já foi marcado inline, antes da primeira pintura.
   - Loop de 7 s (data-loop) depois que o subtítulo assenta, rodando só com o
     cupom na tela E a aba visível (senão .cupom-z7--pausado).
   - Movimento reduzido ou sem IntersectionObserver: nada roda, o cupom fica
     estático (o inline também não marca "pendente"). */
(function () {
  "use strict";

  var cupom = document.querySelector("[data-cupom]");
  if (!cupom) return;

  /* Botão "info" + popup (dez/2026, campanha.json "cupom.info"). Na carga só
     entram o listener do botão e o timer de expiração; nada mais roda antes
     da interação. O X e o "Entendi" fecham por <form method="dialog"> e o
     Esc é do navegador; aqui ficam o clique fora, o bloqueio do scroll do
     fundo e a volta do foco ao botão — o mesmo padrão do modal da Central
     de Ajuda (sectionFaq.js). A data: o inline do cupom já esconde tudo se
     ela passou antes da carga; com a página aberta, um setTimeout derruba
     na hora (só se faltar menos de 24 dias — o teto do setTimeout; além
     disso uma recarga pega a virada). window.__cupomInfoNow = data mockada
     do harness, como o __veuNow do véu (regra 29). */
  var botaoInfo = cupom.querySelector("[data-cupom-info]");
  var popup = document.getElementById("cupom-info");
  if (botaoInfo && popup && !botaoInfo.hidden) {
    var agora = function () { return window.__cupomInfoNow || Date.now(); };
    var expirar = function () {
      if (popup.open) popup.close();
      botaoInfo.hidden = true;
      popup.remove();
    };
    // sem data-fim (campanha que não comunica prazo, dez/2026): não expira —
    // o botão sai por commit
    var dataFim = botaoInfo.getAttribute("data-fim");
    if (dataFim) {
      var falta = Date.parse(dataFim) - agora();
      if (!(falta > 0)) expirar();
      else if (falta < 24 * 864e5) setTimeout(expirar, falta);
    }

    var travar = function (sim) {
      var barra = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = sim ? "hidden" : "";
      document.body.style.paddingRight = sim && barra > 0 ? barra + "px" : "";
    };
    botaoInfo.addEventListener("click", function () {
      if (!popup.isConnected || popup.open) return;
      popup.showModal();
      travar(true);
    });
    popup.addEventListener("close", function () {
      travar(false);
      botaoInfo.focus();
    });
    // clique fora: o ::backdrop entrega o clique no próprio <dialog>
    popup.addEventListener("click", function (e) {
      if (e.target === popup) popup.close();
    });
  }

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
    cupom.removeAttribute("data-anim");
    return;
  }

  var visivel = false;
  var primeira = true;

  function estado() {
    cupom.classList.toggle("cupom-z7--pausado", !(visivel && !document.hidden));
  }

  function entrar() {
    cupom.setAttribute("data-anim", "entrou");
    // 0,3 s de atraso + 0,55 s do subtítulo
    setTimeout(function () { cupom.setAttribute("data-loop", ""); }, 850);
  }

  new IntersectionObserver(function (entradas) {
    visivel = entradas[0].isIntersecting;
    if (visivel && primeira) {
      primeira = false;
      entrar();
    }
    estado();
  }, { threshold: 0.35 }).observe(cupom);

  document.addEventListener("visibilitychange", estado);
})();
