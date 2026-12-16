/**
 * stickers.js — Stickers para pantallas anchas (tableta u ordenador).
 *
 * Se compran en la tienda con el saldo de XP (catálogo en shop.js, kind 'sticker') y se pegan
 * en los espacios vacíos a los lados de las cinco acciones. Nunca tapan las acciones ni el
 * calendario: viven en una capa por detrás, solo en los márgenes, y se apartan del encabezado.
 *
 * Datos: state.profile.stickers = [{ id, side: 'l'|'r', x: 0–1, y: 0–1, r: grados }]
 * - side: margen izquierdo o derecho de las acciones.
 * - x: posición dentro del ancho de ese margen; y: posición dentro del alto de la página.
 * Al ser proporciones, el mismo sticker cae en un sitio equivalente con cualquier ancho.
 * Viajan dentro del perfil, así que se guardan y sincronizan igual que el marco o el banner.
 * En el móvil no hay sitio: siguen guardados, pero no se dibujan.
 */
(function (F) {
  /** Ancho mínimo de pantalla para mostrarlos. */
  F.STICKER_MIN_WIDTH = 768;

  function star(x, y, r, fill) {
    return '<path d="M' + x + ' ' + (y - r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y + r) +
      'Q' + x + ' ' + y + ' ' + (x - r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y - r) + 'z" fill="' + fill + '"/>';
  }

  /** Arte propio, 100×100. El borde blanco de pegatina lo pone el CSS. */
  var ART = {
    's-brote':
      '<path d="M50 58V36" stroke="#3f9b5f" stroke-width="4.5" stroke-linecap="round" fill="none"/>' +
      '<path d="M50 44C35 46 26 36 28 22c14 0 23 8 22 22z" fill="#58cf98"/>' +
      '<path d="M50 39c2-13 12-20 25-18 0 13-10 20-25 18z" fill="#86e3b6"/>' +
      '<path d="M31 64h38l-5 26H36z" fill="#d9825b"/><rect x="27" y="56" width="46" height="11" rx="4" fill="#ec9a70"/>',
    's-gota':
      '<path d="M50 8C39 28 24 43 24 62a26 26 0 0 0 52 0C76 43 61 28 50 8z" fill="#4fb0e6"/>' +
      '<path d="M36 60c0 10 6 17 14 19" stroke="#cdeeff" stroke-width="5" stroke-linecap="round" fill="none"/>' +
      '<circle cx="62" cy="50" r="4" fill="#9fd8f6"/>',
    's-hoja':
      '<path d="M18 84C16 44 44 16 86 14c0 42-26 70-68 70z" fill="#6cc48a"/>' +
      '<path d="M20 82C38 62 56 44 76 26" stroke="#2f7f4f" stroke-width="3.5" stroke-linecap="round" fill="none"/>' +
      '<path d="M38 64l-2-15M51 51l-1-15M63 39l-1-12M38 64l15 1M51 51l15 1M63 39l12 1" stroke="#2f7f4f" stroke-width="2.6" stroke-linecap="round"/>',
    's-taza':
      '<path d="M37 34c-6-7 6-11 0-20M51 34c-6-7 6-11 0-20" stroke="#aab2c0" stroke-width="3.6" stroke-linecap="round" fill="none"/>' +
      '<path d="M68 50h5a10 10 0 0 1 0 20h-7" stroke="#e8ebf1" stroke-width="6.5" fill="none"/>' +
      '<path d="M20 42h50v24a20 20 0 0 1-20 20H40a20 20 0 0 1-20-20z" fill="#e8ebf1"/>' +
      '<rect x="20" y="42" width="50" height="8" fill="#c79a6b"/>' +
      '<path d="M45 74c-7-5-10-8-10-12a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 4-3 7-10 12z" fill="#ec6a5c"/>',
    's-luna':
      '<path d="M58 12A38 38 0 1 0 88 70 32 32 0 0 1 58 12z" fill="#f1d27a"/>' +
      '<circle cx="34" cy="58" r="4" fill="#e0bc5c"/><circle cx="46" cy="74" r="2.6" fill="#e0bc5c"/>' +
      star(78, 22, 9, '#fff3c4') + star(88, 44, 5, '#fff3c4'),
    's-sol':
      '<g stroke="#f0a64a" stroke-width="6" stroke-linecap="round">' +
        '<path d="M50 8v12M50 80v12M8 50h12M80 50h12M20 20l9 9M71 71l9 9M80 20l-9 9M29 71l-9 9"/></g>' +
      '<circle cx="50" cy="50" r="22" fill="#f7c548"/><circle cx="43" cy="43" r="6" fill="#fde38a"/>',
    's-ola':
      '<path d="M6 74c8-28 32-46 58-36-15 2-22 13-16 24 7 10 22 10 34 1 6 18-6 29-26 29H18C10 92 4 84 6 74z" fill="#3d93cf"/>' +
      '<path d="M48 62c7 10 22 10 34 1" stroke="#cdeeff" stroke-width="4" stroke-linecap="round" fill="none"/>' +
      '<circle cx="74" cy="30" r="4" fill="#9fd8f6"/><circle cx="84" cy="40" r="2.6" fill="#9fd8f6"/>',
    's-libro':
      '<path d="M50 30C40 21 24 19 10 21v54c14-2 29 0 40 9z" fill="#f3efe6"/>' +
      '<path d="M50 30c10-9 26-11 40-9v54c-14-2-29 0-40 9z" fill="#ded6c3"/>' +
      '<path d="M50 30v54" stroke="#9a88f2" stroke-width="3.5"/>' +
      '<path d="M18 36c8-1 16 0 24 4M18 46c8-1 16 0 24 4M18 56c8-1 16 0 24 4M58 40c8-4 16-5 24-4M58 50c8-4 16-5 24-4" stroke="#b9b1a0" stroke-width="2.4" stroke-linecap="round" fill="none"/>' +
      '<path d="M70 22v24l5-5 5 5V21z" fill="#ec6a5c"/>',
    's-latido':
      '<path d="M50 88C18 67 8 50 8 33a21 21 0 0 1 42-9 21 21 0 0 1 42 9c0 17-10 34-42 55z" fill="#ec6a5c"/>' +
      '<path d="M16 48h17l6-11 9 24 7-16 5 3h24" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
    's-pesa':
      '<g transform="rotate(-25 50 50)"><rect x="24" y="45" width="52" height="10" rx="3" fill="#aab2c0"/>' +
      '<rect x="10" y="30" width="13" height="40" rx="4" fill="#ec6a5c"/><rect x="77" y="30" width="13" height="40" rx="4" fill="#ec6a5c"/>' +
      '<rect x="21" y="36" width="7" height="28" rx="3" fill="#c24c40"/><rect x="72" y="36" width="7" height="28" rx="3" fill="#c24c40"/></g>',
    's-cumbre':
      '<path d="M4 86l30-46 12 16 16-30 34 60z" fill="#5c6a86"/>' +
      '<path d="M62 26l9 17-5-3-4 6-4-6-5 3z" fill="#f3efe6"/><path d="M34 40l7 11-4-2-3 4-3-4-4 2z" fill="#f3efe6"/>' +
      '<path d="M62 26V8" stroke="#e8ebf1" stroke-width="3" stroke-linecap="round"/><path d="M63 8h16l-4 6 4 6H63z" fill="#e3bd5f"/>',
    's-vela':
      '<path d="M50 12c9 11 12 18 12 24a12 12 0 0 1-24 0c0-6 3-13 12-24z" fill="#f7c548"/>' +
      '<path d="M50 26c4 6 5 9 5 12a5 5 0 0 1-10 0c0-3 1-6 5-12z" fill="#fff3c4"/>' +
      '<path d="M50 48v-4" stroke="#3a3f4b" stroke-width="2.5" stroke-linecap="round"/>' +
      '<rect x="36" y="48" width="28" height="42" rx="5" fill="#f3efe6"/><path d="M44 48v12a3 3 0 0 0 6 0v-6" fill="#ded6c3"/>',
    's-paloma':
      '<path d="M26 62L6 50l6 14-8 12 22-6z" fill="#dfe6f0"/>' +
      '<ellipse cx="46" cy="62" rx="28" ry="15" transform="rotate(-14 46 62)" fill="#f3efe6"/>' +
      '<circle cx="70" cy="45" r="11" fill="#f3efe6"/>' +
      '<path d="M80 42l11 4-11 4z" fill="#e3bd5f"/><circle cx="73" cy="42" r="2.2" fill="#3a3f4b"/>' +
      '<path d="M36 58C30 36 40 18 62 8c-1 18-6 36-18 52z" fill="#dfe6f0"/>' +
      '<path d="M44 50c2-12 8-22 16-30" stroke="#c4ccd8" stroke-width="2.4" stroke-linecap="round" fill="none"/>' +
      '<path d="M88 48c2 7 2 14-2 22" stroke="#3f9b5f" stroke-width="2.6" stroke-linecap="round" fill="none"/>' +
      '<ellipse cx="94" cy="58" rx="3" ry="6.5" transform="rotate(30 94 58)" fill="#58cf98"/>' +
      '<ellipse cx="82" cy="62" rx="3" ry="6.5" transform="rotate(-35 82 62)" fill="#58cf98"/>',
    's-loto':
      '<path d="M50 20c10 12 14 26 0 52-14-26-10-40 0-52z" fill="#f29bc4"/>' +
      '<path d="M50 72C34 62 22 50 22 32c14 4 24 16 28 40z" fill="#e57fb0"/>' +
      '<path d="M50 72c16-10 28-22 28-40-14 4-24 16-28 40z" fill="#e57fb0"/>' +
      '<path d="M50 74C30 72 14 64 6 52c16-4 32 4 44 22z" fill="#c9679a"/>' +
      '<path d="M50 74c20-2 36-10 44-22-16-4-32 4-44 22z" fill="#c9679a"/>' +
      '<path d="M20 84h60" stroke="#58cf98" stroke-width="5" stroke-linecap="round"/>',
    's-un-dia':
      '<rect x="6" y="26" width="88" height="48" rx="14" fill="#9a88f2" transform="rotate(-6 50 50)"/>' +
      '<g transform="rotate(-6 50 50)" fill="#0b0c10" font-family="system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif" font-weight="800" text-anchor="middle">' +
        '<text x="50" y="47" font-size="15" letter-spacing="1">UN DÍA</text><text x="50" y="64" font-size="12.5" letter-spacing="1">A LA VEZ</text></g>',
    's-sello-21':
      '<circle cx="50" cy="50" r="42" fill="#e3bd5f"/><circle cx="50" cy="50" r="34" fill="none" stroke="#0b0c10" stroke-width="2" stroke-dasharray="3 4"/>' +
      '<text x="50" y="58" font-size="30" font-weight="800" text-anchor="middle" fill="#0b0c10" font-family="ui-monospace,Menlo,Consolas,monospace">21</text>' +
      '<text x="50" y="72" font-size="9" font-weight="700" letter-spacing="2" text-anchor="middle" fill="#0b0c10" font-family="system-ui,Segoe UI,Roboto,Arial,sans-serif">DÍAS</text>' +
      star(50, 28, 6, '#0b0c10'),
    's-arcoiris':
      '<g fill="none" stroke-width="7" stroke-linecap="round">' +
        '<path d="M10 72a40 40 0 0 1 80 0" stroke="#ec6a5c"/><path d="M18 72a32 32 0 0 1 64 0" stroke="#e3bd5f"/>' +
        '<path d="M26 72a24 24 0 0 1 48 0" stroke="#58cf98"/><path d="M34 72a16 16 0 0 1 32 0" stroke="#4fb0e6"/>' +
        '<path d="M42 72a8 8 0 0 1 16 0" stroke="#9a88f2"/></g>' +
      '<path d="M4 80a9 9 0 0 1 12-10 10 10 0 0 1 18 4 7 7 0 0 1-2 14H10a7 7 0 0 1-6-8z" fill="#f3efe6"/>' +
      '<path d="M66 80a9 9 0 0 1 12-10 10 10 0 0 1 18 4 7 7 0 0 1-2 14H72a7 7 0 0 1-6-8z" fill="#f3efe6"/>',
    's-constante':
      '<rect x="8" y="8" width="84" height="84" rx="22" fill="#13151b"/>' +
      '<rect x="20" y="30" width="9" height="40" rx="4.5" fill="#e3bd5f"/><rect x="33" y="24" width="9" height="52" rx="4.5" fill="#4fb0e6"/>' +
      '<rect x="46" y="18" width="9" height="64" rx="4.5" fill="#ec6a5c"/><rect x="59" y="24" width="9" height="52" rx="4.5" fill="#9a88f2"/>' +
      '<rect x="72" y="30" width="9" height="40" rx="4.5" fill="#58cf98"/>'
  };

  F.stickerSvg = function (id) {
    return ART[id] ? '<svg viewBox="0 0 100 100" aria-hidden="true">' + ART[id] + '</svg>' : '';
  };

  // ── Datos (sin DOM) ───────────────────────────────────────
  function clamp01(n) { return Math.max(0, Math.min(1, +n || 0)); }

  /** Deja solo entradas válidas, una por sticker. */
  F.normalizeStickers = function (p) {
    var seen = {};
    p.stickers = (Array.isArray(p.stickers) ? p.stickers : []).filter(function (s) {
      if (!s || typeof s.id !== 'string' || seen[s.id]) return false;
      seen[s.id] = true;
      s.side = s.side === 'r' ? 'r' : 'l';
      s.x = clamp01(s.x); s.y = clamp01(s.y);
      s.r = Math.max(-20, Math.min(20, +s.r || 0));
      return true;
    });
  };

  F.stickerAt = function (state, id) {
    var list = state.profile.stickers;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  };

  /** Busca un hueco libre: el margen con menos stickers y la altura más alejada de los demás. */
  function freeSpot(list) {
    var count = { l: 0, r: 0 };
    list.forEach(function (s) { count[s.side]++; });
    var side = count.r < count.l ? 'r' : 'l';
    var best = 0.5, bestGap = -1;
    for (var y = 0.3; y <= 0.9; y += 0.075) {
      var gap = 1;
      list.forEach(function (s) { if (s.side === side) gap = Math.min(gap, Math.abs(s.y - y)); });
      if (gap > bestGap + 0.001) { bestGap = gap; best = y; }
    }
    return { side: side, x: 0.5, y: Math.round(best * 1000) / 1000 };
  }

  /** Pega el sticker en un hueco libre o lo quita si ya estaba pegado. */
  F.toggleSticker = function (state, id) {
    var p = state.profile, cur = F.stickerAt(state, id);
    if (cur) p.stickers.splice(p.stickers.indexOf(cur), 1);
    else {
      var spot = freeSpot(p.stickers);
      p.stickers.push({ id: id, side: spot.side, x: spot.x, y: spot.y, r: Math.round(Math.random() * 16 - 8) });
    }
    p.at = Date.now();
    return true;
  };

  // ── Dibujo ────────────────────────────────────────────────
  var picked = null;   // sticker tocado (muestra la × en pantallas táctiles)
  var drag = null;     // arrastre en curso
  var api = null;      // { state(), commit() } desde app.js

  function wideEnough() {
    return window.matchMedia('(min-width: ' + F.STICKER_MIN_WIDTH + 'px)').matches;
  }

  function pageRect(el) {
    var r = el.getBoundingClientRect();
    return { left: r.left + scrollX, right: r.right + scrollX, top: r.top + scrollY, bottom: r.bottom + scrollY };
  }

  /** Márgenes libres a cada lado de las acciones, en coordenadas de página. */
  function geometry() {
    var layer = document.getElementById('stickers');
    var center = document.querySelector('.center');
    if (!layer || !center) return null;
    layer.style.height = '0px'; // que la propia capa no estire el alto medido
    var W = document.documentElement.clientWidth, H = Math.max(document.body.scrollHeight, innerHeight);
    var c = pageRect(center), pad = 16, gap = 28;
    var gl = { left: pad, right: c.left - gap }, gr = { left: c.right + gap, right: W - pad };
    var gw = Math.min(gl.right - gl.left, gr.right - gr.left);
    var size = Math.round(Math.max(56, Math.min(120, gw * 0.55)));
    if (gw < size + 8) return null;
    // Lo que nunca deben tapar: la marca con sus paneles y el calendario.
    var avoid = ['.brand', '.cal'].map(function (q) { return document.querySelector(q); })
      .filter(Boolean).map(pageRect);
    return { W: W, H: H, size: size, gutter: { l: gl, r: gr }, avoid: avoid };
  }

  function hits(a, b, m) {
    return a.left < b.right + m && a.right > b.left - m && a.top < b.bottom + m && a.bottom > b.top - m;
  }

  /** ¿Choca con la marca o el calendario en su sitio guardado? */
  function pushedBy(g, s) {
    var gut = g.gutter[s.side], half = g.size / 2;
    var cx = gut.left + half + s.x * Math.max(0, gut.right - gut.left - g.size), cy = half + s.y * (g.H - g.size);
    var box = { left: cx - half, right: cx + half, top: cy - half, bottom: cy + half };
    return g.avoid.some(function (a) { return hits(box, a, 10); });
  }

  /** Posición en píxeles (esquina superior izquierda) de una entrada. */
  function place(g, s) {
    var gut = g.gutter[s.side], half = g.size / 2;
    var cx = gut.left + half + s.x * Math.max(0, gut.right - gut.left - g.size);
    var cy = half + s.y * (g.H - g.size);
    var box = { left: cx - half, right: cx + half, top: cy - half, bottom: cy + half };
    var pushed = false;
    g.avoid.forEach(function (a) {
      if (hits(box, a, 10)) { cy = a.bottom + 14 + half; box.top = cy - half; box.bottom = cy + half; pushed = true; }
    });
    // Si tuvo que bajar, que tampoco caiga encima de otro sticker.
    for (var n = 0; pushed && n < (g.taken || []).length + 1; n++) {
      var hit = (g.taken || []).filter(function (t) { return hits(box, t, 6); })[0];
      if (!hit) break;
      cy = hit.bottom + 10 + half; box.top = cy - half; box.bottom = cy + half;
    }
    cy = Math.min(cy, g.H - half);
    (g.taken = g.taken || []).push({ left: cx - half, right: cx + half, top: cy - half, bottom: cy + half });
    return { left: cx - half, top: cy - half };
  }

  F.renderStickers = function (state) {
    var layer = document.getElementById('stickers');
    if (!layer || drag) return;
    var owned = state.profile.stickers.filter(function (s) {
      var it = F.item(s.id);
      return it && ART[s.id] && F.owns(state, it);
    });
    var g = owned.length && wideEnough() ? geometry() : null;
    layer.hidden = !g;
    if (!g) { layer.innerHTML = ''; return; }
    layer.style.height = g.H + 'px';
    layer.style.setProperty('--stk', g.size + 'px');
    var pos = {};
    owned.forEach(function (s) { if (!pushedBy(g, s)) pos[s.id] = place(g, s); });
    owned.forEach(function (s) { if (!pos[s.id]) pos[s.id] = place(g, s); });
    layer.innerHTML = owned.map(function (s) {
      var p = pos[s.id];
      return '<div class="stk' + (picked === s.id ? ' picked' : '') + '" data-stk="' + s.id + '" title="' + F.item(s.id).name +
        ' · arrástralo para moverlo" style="left:' + p.left + 'px;top:' + p.top + 'px;--r:' + s.r + 'deg">' +
        F.stickerSvg(s.id) + '<button type="button" class="stk-x" data-stk-x="' + s.id + '" aria-label="Quitar sticker">×</button></div>';
    }).join('');
  };

  // ── Mover y quitar ────────────────────────────────────────
  function onDown(e) {
    var el = e.target.closest('.stk');
    if (!el || e.target.closest('.stk-x') || (e.button && e.button !== 0)) return;
    var r = el.getBoundingClientRect();
    drag = { el: el, id: el.getAttribute('data-stk'), x0: e.clientX, y0: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
    el.setPointerCapture && el.setPointerCapture(e.pointerId);
    e.preventDefault();
  }

  function onMove(e) {
    if (!drag) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) < 5) return;
    drag.moved = true;
    drag.el.classList.add('dragging');
    drag.el.style.left = (e.clientX - drag.dx + scrollX) + 'px';
    drag.el.style.top = (e.clientY - drag.dy + scrollY) + 'px';
  }

  function onUp(e) {
    if (!drag) return;
    var d = drag, state = api.state();
    drag = null;
    if (!d.moved) {
      picked = picked === d.id ? null : d.id;
      return F.renderStickers(state);
    }
    var g = geometry(), s = F.stickerAt(state, d.id);
    if (g && s) {
      var half = g.size / 2;
      var cx = e.clientX - d.dx + scrollX + half, cy = e.clientY - d.dy + scrollY + half;
      // Al soltarlo sobre las acciones, va al margen más cercano.
      var side = cx < g.W / 2 ? 'l' : 'r', gut = g.gutter[side], span = gut.right - gut.left - g.size;
      s.side = side;
      s.x = span > 0 ? Math.round(clamp01((cx - half - gut.left) / span) * 1000) / 1000 : 0.5;
      s.y = Math.round(clamp01((cy - half) / (g.H - g.size)) * 1000) / 1000;
      state.profile.at = Date.now();
      api.commit();
    }
    F.renderStickers(state);
  }

  F.initStickers = function (hooks) {
    api = hooks;
    var layer = document.getElementById('stickers');
    layer.addEventListener('pointerdown', onDown);
    layer.addEventListener('pointermove', onMove);
    layer.addEventListener('pointerup', onUp);
    layer.addEventListener('pointercancel', function () { drag = null; F.renderStickers(api.state()); });
    layer.addEventListener('click', function (e) {
      var x = e.target.closest('[data-stk-x]');
      if (!x) return;
      var state = api.state();
      F.toggleSticker(state, x.getAttribute('data-stk-x'));
      picked = null;
      api.commit();
      F.renderStickers(state);
    });
    // Tocar fuera de un sticker oculta su ×.
    document.addEventListener('pointerdown', function (e) {
      if (picked && !e.target.closest('.stk')) { picked = null; F.renderStickers(api.state()); }
    });
    var queued = false;
    window.addEventListener('resize', function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; F.renderStickers(api.state()); });
    });
  };
})(window.FIVE);
