/* /home/404/dobra.js — luz que segue o cursor no símbolo 07 do fundo da
   #erro404 (só em aparelho com mouse). Único JS da dobra (regra 32). */
(function () {
  var s = document.getElementById('erro404');
  if (!s || !window.matchMedia('(hover: hover)').matches) return;
  s.addEventListener('pointermove', function (e) {
    var r = s.getBoundingClientRect();
    s.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    s.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });
})();
