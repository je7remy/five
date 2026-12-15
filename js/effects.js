/**
 * effects.js — Celebraciones breves: +XP flotante, destellos y vibración.
 * Solo efectos visuales; no tocan el estado. Se desactivan con
 * «reducir movimiento» del sistema (salvo el texto, que se muestra quieto).
 */
(function (F) {
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function layer() {
    var l = document.getElementById('fx');
    if (!l) { l = document.createElement('div'); l.id = 'fx'; l.setAttribute('aria-hidden', 'true'); document.body.appendChild(l); }
    return l;
  }

  function centerOf(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r };
  }

  /** Texto «+10 XP» que sube y se desvanece sobre un elemento. */
  F.floatText = function (el, text, color, delay) {
    if (!el) return;
    var c = centerOf(el);
    var s = document.createElement('span');
    s.className = 'fx-float';
    s.textContent = text;
    s.style.left = (c.r.right - 64) + 'px';
    s.style.top = (c.r.top - 6) + 'px';
    if (color) s.style.setProperty('--fc', color);
    if (delay) s.style.animationDelay = delay + 'ms';
    layer().appendChild(s);
    setTimeout(function () { s.remove(); }, 1400 + (delay || 0));
  };

  /** Destello de partículas desde un elemento, en uno o varios colores. */
  F.burst = function (el, colors, count) {
    if (!el || reduced) return;
    var c = centerOf(el), l = layer();
    count = count || 18;
    for (var i = 0; i < count; i++) {
      var p = document.createElement('i');
      var ang = Math.random() * Math.PI * 2;
      var dist = 40 + Math.random() * (count > 20 ? 140 : 70);
      p.className = 'fx-dot';
      p.style.left = (c.x + (Math.random() - .5) * c.r.width * .6) + 'px';
      p.style.top = c.y + 'px';
      p.style.background = colors[i % colors.length];
      p.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      p.style.setProperty('--dy', Math.sin(ang) * dist - 30 + 'px');
      p.style.animationDelay = Math.random() * 120 + 'ms';
      l.appendChild(p);
      (function (n) { setTimeout(function () { n.remove(); }, 1300); })(p);
    }
  };

  /** Pulso corto en móviles que lo admiten. */
  F.buzz = function (pattern) {
    if (reduced) return;
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (_) {}
  };

  /** Repite una animación CSS en un elemento (quita y vuelve a poner la clase). */
  F.replay = function (el, cls) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  };
})(window.FIVE);
