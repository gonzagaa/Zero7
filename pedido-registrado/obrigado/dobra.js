/* Dobra nova de obrigado (#obrigado.ob2): luz que segue o cursor no símbolo
   "07" do fundo. Só em aparelho com mouse (hover); grava --mx/--my na seção
   e o dobra.css usa numa máscara. É o único JS da dobra — a abertura e as
   entradas são CSS puro. Carrega com defer. */
(function () {
  var s = document.getElementById('obrigado');
  if (!s || !s.classList.contains('ob2') || !window.matchMedia('(hover: hover)').matches) return;
  s.addEventListener('pointermove', function (e) {
    var r = s.getBoundingClientRect();
    s.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    s.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });
})();
