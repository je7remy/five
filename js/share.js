/**
 * share.js — Tarjetas para compartir (WhatsApp, historias de Instagram…).
 *
 * Dibuja en un <canvas> una imagen con tu perfil (foto, marco, banner, nombre, lema), el logro
 * y, si quieres, tus redes. Dos formatos: historia (1080×1920) y cuadrado (1080×1080).
 * Se comparte con la Web Share API (archivo PNG) o, si el navegador no puede, se descarga.
 *
 * Privacidad: la imagen solo se crea en este dispositivo y solo sale si tocas «Compartir» o
 * «Descargar». El perfil nunca muestra los nombres de tus hábitos. En los logros de un hábito
 * el nombre se puede ocultar, y si es de oración/fe va oculto salvo que lo actives.
 *
 * Logros que se pueden compartir (spec.kind):
 * - profile                      → tu perfil (nivel, XP, hábitos formados, mejor racha)
 * - streak    { action, n, date } → una racha (21 = hábito formado)
 * - level     { n }               → subes de nivel
 * - objective { rec }             → objetivo conseguido
 * - mastery   { item }            → una maestría (66 días)
 */
(function (F) {
  var SITE = 'je7remy.github.io/five';
  var SIZES = { story: [1080, 1920], square: [1080, 1080] };
  var GOLD = '#e3bd5f';

  /** Colores del marco (los mismos que en style.css, sin animación). '' = sin marco. */
  var FRAME_RING = {
    'f-brote': ['#d8ec8a', '#58cf98', '#2f8f62'],
    'f-amanecer': ['#fff1c1', '#f7c873', '#f2994a', '#ec6a5c'],
    'f-marea': ['#0f2a44', '#4fb0e6', '#9ad6f2', '#4fb0e6', '#1f6f9a', '#0f2a44'],
    'f-pulso': ['#ff9a8b', '#ec6a5c', '#b83a3a'],
    'f-aurora': ['#58cf98', '#4fb0e6', '#9a88f2', '#f08fc0', '#e3bd5f', '#58cf98'],
    'f-sol': ['#fff3c4', '#f7c873', '#e3a63a', '#fff3c4', '#f7c873', '#e3a63a', '#fff3c4'],
    'f-laurel': ['#fff1c1', '#e3bd5f', '#a07a26'],
    'f-cinco': 'actions'
  };

  var ui = { spec: null, format: 'story', showLinks: true, showName: true, file: null, url: '', busy: false, token: 0 };
  var getState = function () { return null; };

  function $(id) { return document.getElementById(id); }

  // ── Datos de la tarjeta ───────────────────────────────────
  function hidesByDefault(name) { return F.masteryType(name) === 'fe'; }

  function cardData(state, spec) {
    var stats = F.progressStats(state), eq = F.visibleEquip(state, stats), p = state.profile;
    var colors = F.slotOrder(state).map(function (id) { return F.getAction(state, id).color; });
    var d = {
      name: p.name || 'Constante', motto: p.motto || F.DEFAULT_MOTTO, photo: p.photo,
      initial: (p.name || '').trim().charAt(0).toUpperCase(),
      frame: eq.frame, banner: eq.banner, colors: colors, accent: GOLD,
      stats: [[stats.level, 'Nivel'], [state.xp, 'XP total'], [stats.formed, stats.formed === 1 ? 'Hábito' : 'Hábitos'], [stats.streak, 'Mejor racha']],
      links: ui.showLinks ? F.profileLinks(state) : [],
      kicker: '', big: '', unit: '', title: '', sub: '', text: ''
    };
    var hide = !ui.showName;
    if (spec.kind === 'profile') {
      d.kicker = 'MI CONSTANCIA';
      d.big = String(stats.level); d.unit = 'nivel';
      d.title = stats.formed ? stats.formed + (stats.formed === 1 ? ' hábito formado' : ' hábitos formados') : state.xp + ' XP de constancia';
      d.sub = stats.streak ? 'Mejor racha: ' + stats.streak + (stats.streak === 1 ? ' día' : ' días seguidos') : 'Un día a la vez';
      d.text = 'Mi constancia en Constante: nivel ' + stats.level + '.';
    } else if (spec.kind === 'streak') {
      var a = F.getAction(state, spec.action), hname = F.nameOn(state, spec.action, spec.date || F.todayKey());
      d.accent = a.color;
      var formed = spec.n === F.MILESTONE_DAYS;
      d.kicker = formed ? '✦ HÁBITO FORMADO' : spec.n >= 100 ? 'RACHA LEGENDARIA' : 'RACHA';
      d.big = String(spec.n); d.unit = 'días seguidos';
      d.title = hide || !hname ? 'en uno de mis hábitos' : hname;
      d.sub = formed ? 'Una meta simbólica. Lo que cuenta es seguir.' : (F.MARK_TEXT[spec.n] || 'Un día a la vez.');
      d.text = spec.n + ' días seguidos' + (hide || !hname ? '' : ' con «' + hname + '»') + '. Un día a la vez.';
    } else if (spec.kind === 'level') {
      d.kicker = 'SUBO DE NIVEL';
      d.big = String(spec.n); d.unit = 'nivel';
      d.title = state.xp + ' XP de constancia';
      d.sub = 'Cada acción marcada suma.';
      d.text = '¡Nivel ' + spec.n + ' en Constante!';
    } else if (spec.kind === 'objective') {
      var r = spec.rec, oa = F.getAction(state, r.action);
      if (oa) d.accent = oa.color;
      d.kicker = '✦ OBJETIVO CONSEGUIDO';
      d.big = String(r.days); d.unit = r.days === 1 ? 'día dedicado' : 'días dedicados';
      d.title = hide ? 'Mi objetivo' : (r.name || 'Mi objetivo');
      d.sub = F.longDate(r.from) + ' → ' + F.longDate(r.to) + (r.minutes ? ' · ' + F.formatMinutes(r.minutes) : '');
      d.text = 'Objetivo conseguido' + (hide ? '' : ': «' + r.name + '»') + '. ' + r.days + (r.days === 1 ? ' día' : ' días') + ' de trabajo.';
    } else if (spec.kind === 'mastery') {
      var it = F.item(spec.item);
      d.kicker = '✦ MAESTRÍA';
      d.big = String(F.MASTERY_DAYS); d.unit = 'días seguidos';
      d.title = it.name;
      d.sub = hide ? 'Maestría en uno de mis hábitos.' : it.text;
      d.text = 'Maestría desbloqueada en Constante: ' + F.MASTERY_DAYS + ' días seguidos.';
    }
    d.text += ' ' + 'https://' + SITE;
    return d;
  }

  /** ¿Este logro lleva un nombre que conviene poder ocultar? */
  function hasName(state, spec) {
    if (spec.kind === 'streak') return !!F.nameOn(state, spec.action, spec.date || F.todayKey());
    return spec.kind === 'objective' || (spec.kind === 'mastery' && spec.item === 'a-fe');
  }

  function defaultShowName(state, spec) {
    if (spec.kind === 'streak') return !hidesByDefault(F.nameOn(state, spec.action, spec.date || F.todayKey()));
    if (spec.kind === 'objective') return !hidesByDefault(spec.rec.name);
    if (spec.kind === 'mastery') return spec.item !== 'a-fe';
    return true;
  }

  // ── Imágenes ──────────────────────────────────────────────
  function loadImg(src) {
    return new Promise(function (ok) {
      if (!src) return ok(null);
      var im = new Image();
      im.onload = function () { ok(im); };
      im.onerror = function () { ok(null); };
      im.src = src;
    });
  }

  /** Capas SVG del banner, leídas del CSS (la primera capa va encima). */
  function bannerLayers(id) {
    if (!id) return [];
    var el = document.createElement('div');
    el.className = 'banner ' + id;
    el.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px';
    document.body.appendChild(el);
    var bg = getComputedStyle(el).backgroundImage || '';
    el.remove();
    var out = [], re = /url\("(data:image\/svg\+xml[^"]+)"\)/g, m;
    while ((m = re.exec(bg))) out.push(m[1]);
    return out.reverse();
  }

  // ── Dibujo ────────────────────────────────────────────────
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  var SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  var MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  function font(ctx, weight, size, mono) { ctx.font = weight + ' ' + size + 'px ' + (mono ? MONO : SANS); }

  /** Escribe una línea; si no cabe, reduce la letra hasta `min` y, al final, corta con «…». */
  function fitText(ctx, text, x, y, maxW, weight, size, min, mono) {
    font(ctx, weight, size, mono);
    while (ctx.measureText(text).width > maxW && size > min) { size -= 2; font(ctx, weight, size, mono); }
    var t = text;
    while (ctx.measureText(t).width > maxW && t.length > 1) t = t.slice(0, -2) + '…';
    ctx.fillText(t, x, y);
    return size;
  }

  /** Texto con espaciado entre letras (para las etiquetas en mayúsculas). */
  function spaced(ctx, text, x, y, gap, align) {
    var chars = Array.from(text), w = 0;
    chars.forEach(function (c) { w += ctx.measureText(c).width + gap; });
    w -= gap;
    var cx = align === 'center' ? x - w / 2 : x;
    var prev = ctx.textAlign;
    ctx.textAlign = 'left';
    chars.forEach(function (c) { ctx.fillText(c, cx, y); cx += ctx.measureText(c).width + gap; });
    ctx.textAlign = prev;
  }

  function rgba(hex, a) { return F.rgba(hex, a); }

  function drawBanner(ctx, d, imgs, x, y, w, h, r) {
    ctx.save();
    rr(ctx, x, y, w, h, r);
    ctx.clip();
    var g = ctx.createLinearGradient(x, y, x + w, y + h);
    if (d.banner === 'b-calma') { g.addColorStop(0, '#18213f'); g.addColorStop(.55, '#2c3466'); g.addColorStop(1, '#4a4a86'); }
    else if (d.banner === 'b-jardin') { g = ctx.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#1e2a3a'); g.addColorStop(1, '#39516a'); }
    else { g.addColorStop(0, '#1b1e28'); g.addColorStop(.6, '#12141a'); g.addColorStop(1, '#1b1e28'); }
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    if (d.banner === 'b-calma') {
      var rg = ctx.createRadialGradient(x + w * .8, y, 0, x + w * .8, y, w * .6);
      rg.addColorStop(0, '#6a5a9e'); rg.addColorStop(1, 'rgba(106,90,158,0)');
      ctx.fillStyle = rg; ctx.fillRect(x, y, w, h);
    }
    if (d.banner === 'b-jardin') {
      var hills = [[.08, 1.12, .6], [.32, 1.18, .55], [.55, 1.16, .55], [.78, 1.18, .55], [.98, 1.12, .6]];
      hills.forEach(function (hl, i) {
        ctx.fillStyle = d.colors[i] || GOLD;
        ctx.beginPath();
        ctx.ellipse(x + w * hl[0], y + h * hl[1], w * hl[2] * .6, h * .45, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    if (!d.banner) {
      // Sin banner: una franja suave con tus cinco colores.
      d.colors.forEach(function (c, i) {
        var cg = ctx.createRadialGradient(x + w * (i + .5) / 5, y + h * 1.1, 0, x + w * (i + .5) / 5, y + h * 1.1, h * 1.1);
        cg.addColorStop(0, rgba(c, .55)); cg.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = cg; ctx.fillRect(x, y, w, h);
      });
    }
    (imgs.banner || []).forEach(function (im) {
      // Como «cover» anclado abajo (igual que en el perfil).
      var s = Math.max(w / im.width, h / im.height), iw = im.width * s, ih = im.height * s;
      ctx.drawImage(im, x + (w - iw) / 2, y + h - ih, iw, ih);
    });
    ctx.restore();
  }

  function ringStyle(ctx, d, cx, cy, r) {
    var stops = FRAME_RING[d.frame];
    if (stops === 'actions') stops = d.colors.concat([d.colors[0]]);
    if (!stops) return null;
    var g = ctx.createConicGradient ? ctx.createConicGradient(-Math.PI / 2, cx, cy) : ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    stops.forEach(function (c, i) { g.addColorStop(i / (stops.length - 1), c); });
    return g;
  }

  function drawAvatar(ctx, d, imgs, cx, cy, r, bg) {
    var ring = ringStyle(ctx, d, cx, cy, r);
    ctx.save();
    if (ring) {
      ctx.shadowColor = rgba(d.accent, .55); ctx.shadowBlur = r * .35;
      ctx.fillStyle = ring;
      ctx.beginPath(); ctx.arc(cx, cy, r + r * .13, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(cx, cy, r + r * .05, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
    if (imgs.photo) {
      ctx.drawImage(imgs.photo, cx - r, cy - r, r * 2, r * 2);
    } else {
      var g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      g.addColorStop(0, d.colors[0] || GOLD); g.addColorStop(1, d.colors[3] || '#9a88f2');
      ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.fillStyle = '#0b0c10';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      font(ctx, 750, r * 1.05);
      ctx.fillText(d.initial || '✦', cx, cy + r * .06);
      ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();
  }

  /** Icono de red (rutas de 24×24) en trazo. */
  function drawIcon(ctx, net, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 24, size / 24);
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    net.icon.forEach(function (dd) { ctx.stroke(new Path2D(dd)); });
    ctx.restore();
  }

  /** Fichas de redes centradas en una o dos filas. Devuelve la altura usada. */
  function drawLinks(ctx, links, cx, y, maxW, scale, maxRows) {
    if (!links.length) return 0;
    var h = 64 * scale, pad = 22 * scale, icon = 34 * scale, gap = 14 * scale, fs = 28 * scale;
    font(ctx, 600, fs);
    var chips = links.slice(0, F.MAX_LINKS_SHOWN).map(function (l) {
      var t = l.text;
      while (ctx.measureText(t).width > maxW * .5 && t.length > 4) t = t.slice(0, -2) + '…';
      return { l: l, t: t, w: pad + icon + 12 * scale + ctx.measureText(t).width + pad };
    });
    var rows = [[]], rw = [0];
    chips.forEach(function (c) {
      var r = rows.length - 1;
      if (rw[r] && rw[r] + gap + c.w > maxW) { if (rows.length >= maxRows) return; rows.push([]); rw.push(0); r++; }
      rows[r].push(c); rw[r] += (rw[r] ? gap : 0) + c.w;
    });
    rows.forEach(function (row, ri) {
      var x = cx - rw[ri] / 2, yy = y + ri * (h + gap);
      row.forEach(function (c) {
        ctx.fillStyle = 'rgba(255,255,255,.06)';
        rr(ctx, x, yy, c.w, h, h / 2); ctx.fill();
        ctx.strokeStyle = rgba(c.l.net.color, .45); ctx.lineWidth = 2 * scale; ctx.stroke();
        drawIcon(ctx, c.l.net, x + pad, yy + (h - icon) / 2, icon, c.l.net.color);
        ctx.fillStyle = '#e8ebf1'; ctx.textAlign = 'left'; font(ctx, 600, fs);
        ctx.fillText(c.t, x + pad + icon + 12 * scale, yy + h / 2 + fs * .36);
        x += c.w + gap;
      });
    });
    return rows.length * h + (rows.length - 1) * gap;
  }

  function drawLogo(ctx, d, cx, y, scale) {
    var bw = 9 * scale, bh = 30 * scale, gap = 6 * scale, word = 'CONSTANTE';
    font(ctx, 700, 26 * scale);
    var tw = 0;
    Array.from(word).forEach(function (c) { tw += ctx.measureText(c).width + 7 * scale; });
    var total = 5 * bw + 4 * gap + 18 * scale + tw;
    var x = cx - total / 2;
    d.colors.forEach(function (c, i) {
      ctx.fillStyle = c;
      var hh = bh * (.6 + .4 * ((i % 2) ? .7 : 1));
      rr(ctx, x + i * (bw + gap), y - hh, bw, hh, bw / 2); ctx.fill();
    });
    ctx.fillStyle = '#e8ebf1';
    spaced(ctx, word, x + 5 * bw + 4 * gap + 18 * scale, y - 2 * scale, 7 * scale, 'left');
    ctx.fillStyle = '#8a92a1'; ctx.textAlign = 'center';
    font(ctx, 500, 22 * scale, true);
    ctx.fillText(SITE, cx, y + 40 * scale);
  }

  function background(ctx, d, W, H) {
    ctx.fillStyle = '#0b0c10';
    ctx.fillRect(0, 0, W, H);
    var g1 = ctx.createRadialGradient(W * .85, H * .08, 0, W * .85, H * .08, W * .9);
    g1.addColorStop(0, rgba(d.accent, .28)); g1.addColorStop(1, rgba(d.accent, 0));
    ctx.fillStyle = g1; ctx.fillRect(0, 0, W, H);
    var c2 = d.colors[1] || '#4fb0e6';
    var g2 = ctx.createRadialGradient(W * .1, H * .95, 0, W * .1, H * .95, W * .9);
    g2.addColorStop(0, rgba(c2, .18)); g2.addColorStop(1, rgba(c2, 0));
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
  }

  function drawStory(ctx, d, imgs) {
    var W = 1080, H = 1920, P = 80, cx = W / 2;
    background(ctx, d, W, H);
    drawBanner(ctx, d, imgs, P, 150, W - 2 * P, 360, 44);
    drawAvatar(ctx, d, imgs, cx, 510, 128, '#0b0c10');

    ctx.textAlign = 'center';
    ctx.fillStyle = '#e8ebf1';
    fitText(ctx, d.name, cx, 744, W - 2 * P, 750, 76, 44);
    ctx.fillStyle = '#8a92a1';
    fitText(ctx, d.motto, cx, 804, W - 2 * P, 400, 36, 26);

    // Logro
    ctx.fillStyle = d.accent;
    font(ctx, 700, 30, true);
    spaced(ctx, d.kicker, cx, 948, 6, 'center');
    ctx.save();
    ctx.shadowColor = rgba(d.accent, .45); ctx.shadowBlur = 60;
    ctx.fillStyle = d.accent;
    fitText(ctx, d.big, cx, 1196, W - 2 * P, 800, 290, 120);
    ctx.restore();
    ctx.fillStyle = '#e8ebf1';
    font(ctx, 600, 44);
    ctx.fillText(d.unit, cx, 1270);
    ctx.fillStyle = '#e8ebf1';
    fitText(ctx, d.title, cx, 1360, W - 2 * P, 750, 54, 32);
    ctx.fillStyle = '#8a92a1';
    fitText(ctx, d.sub, cx, 1416, W - 2 * P, 400, 34, 24);

    // Números del perfil
    var sy = 1480, cw = (W - 2 * P) / 4;
    ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(P, sy); ctx.lineTo(W - P, sy); ctx.stroke();
    d.stats.forEach(function (s, i) {
      var x = P + cw * i + cw / 2;
      ctx.fillStyle = '#e8ebf1'; font(ctx, 750, 52);
      ctx.fillText(String(s[0]), x, sy + 78);
      ctx.fillStyle = '#8a92a1'; font(ctx, 600, 22, true);
      spaced(ctx, s[1].toUpperCase(), x, sy + 116, 3, 'center');
    });

    drawLinks(ctx, d.links, cx, 1640, W - 2 * P, 1, 2);
    drawLogo(ctx, d, cx, 1850, 1);
  }

  function drawSquare(ctx, d, imgs) {
    var W = 1080, H = 1080, P = 60, cx = W / 2;
    background(ctx, d, W, H);
    drawBanner(ctx, d, imgs, P, P, W - 2 * P, 220, 36);
    var ar = 92, ax = P + 40 + ar, ay = P + 220;
    drawAvatar(ctx, d, imgs, ax, ay, ar, '#0b0c10');
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8ebf1';
    var tx = ax + ar + 36, tw = W - P - tx;
    fitText(ctx, d.name, tx, ay + 58, tw, 750, 54, 32);
    ctx.fillStyle = '#8a92a1';
    fitText(ctx, d.motto, tx, ay + 102, tw, 400, 28, 20);

    ctx.textAlign = 'center';
    ctx.fillStyle = d.accent;
    font(ctx, 700, 26, true);
    spaced(ctx, d.kicker, cx, 520, 5, 'center');
    ctx.save();
    ctx.shadowColor = rgba(d.accent, .45); ctx.shadowBlur = 50;
    ctx.fillStyle = d.accent;
    fitText(ctx, d.big, cx, 720, W - 2 * P, 800, 220, 100);
    ctx.restore();
    ctx.fillStyle = '#e8ebf1';
    font(ctx, 600, 36);
    ctx.fillText(d.unit, cx, 778);
    fitText(ctx, d.title, cx, 846, W - 2 * P, 750, 44, 28);
    ctx.fillStyle = '#8a92a1';
    fitText(ctx, d.sub, cx, 892, W - 2 * P, 400, 28, 20);

    drawLinks(ctx, d.links, cx, 926, W - 2 * P, .8, 1);
    drawLogo(ctx, d, cx, 1022, .8);
  }

  /** Dibuja la tarjeta y devuelve un Blob PNG. Si el navegador no deja exportar con el banner, lo quita. */
  F.makeShareImage = function (state, spec, format) {
    var d = cardData(state, spec), size = SIZES[format];
    var layers = bannerLayers(d.banner);
    return Promise.all([loadImg(d.photo)].concat(layers.map(loadImg))).then(function (res) {
      var imgs = { photo: res[0], banner: res.slice(1).filter(Boolean) };
      function paint(withBanner) {
        var c = document.createElement('canvas');
        c.width = size[0]; c.height = size[1];
        var ctx = c.getContext('2d');
        (format === 'story' ? drawStory : drawSquare)(ctx, d, withBanner ? imgs : { photo: imgs.photo, banner: [] });
        return new Promise(function (ok, fail) {
          try { c.toBlob(function (b) { b ? ok(b) : fail(new Error('toBlob')); }, 'image/png'); } catch (e) { fail(e); }
        });
      }
      return paint(true).catch(function () { return paint(false); }).then(function (blob) { return { blob: blob, text: d.text }; });
    });
  };

  // ── Hoja de compartir ─────────────────────────────────────
  function fileName() {
    var k = ui.spec.kind;
    return 'constante-' + (k === 'profile' ? 'perfil' : k === 'streak' ? 'racha-' + ui.spec.n : k === 'level' ? 'nivel-' + ui.spec.n : k === 'objective' ? 'objetivo' : 'maestria') +
      (ui.format === 'square' ? '-cuadrado' : '') + '.png';
  }

  function canShareFiles(file) {
    try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [file] })); } catch (_) { return false; }
  }

  function render() {
    var el = $('share');
    el.hidden = !ui.spec;
    document.body.classList.toggle('share-open', !!ui.spec);
    if (!ui.spec) return;
    var state = getState();
    var linksN = F.profileLinks(state).length;
    var named = hasName(state, ui.spec);
    var nativeShare = ui.file ? canShareFiles(ui.file) : !!navigator.share;
    $('shareIn').innerHTML =
      '<header class="sh-top"><span class="sh-title">Compartir</span>' +
        '<button type="button" class="sh-btn" data-s="close" aria-label="Cerrar">Cerrar</button></header>' +
      '<div class="sh-preview ' + ui.format + (ui.busy ? ' busy' : '') + '">' +
        (ui.url ? '<img src="' + ui.url + '" alt="Vista previa de la imagen para compartir">' : '') + '</div>' +
      '<div class="seg" role="group" aria-label="Formato">' +
        '<button type="button" data-s="story" aria-pressed="' + (ui.format === 'story') + '">Historia 9:16</button>' +
        '<button type="button" data-s="square" aria-pressed="' + (ui.format === 'square') + '">Cuadrado</button>' +
      '</div>' +
      '<div class="sh-opts">' +
        (named ? '<label class="tog"><input type="checkbox" data-s="name"' + (ui.showName ? ' checked' : '') + '> Mostrar el nombre del hábito</label>' : '') +
        (linksN ? '<label class="tog"><input type="checkbox" data-s="links"' + (ui.showLinks ? ' checked' : '') + '> Mostrar mis redes</label>'
          : '<button type="button" class="link" data-s="addlinks">Añadir tus redes al perfil</button>') +
      '</div>' +
      '<div class="sh-actions">' +
        (nativeShare ? '<button type="button" class="pill solid" data-s="share"' + (ui.file ? '' : ' disabled') + '>Compartir…</button>' : '') +
        '<button type="button" class="pill' + (nativeShare ? '' : ' solid') + '" data-s="download"' + (ui.file ? '' : ' disabled') + '>Descargar imagen</button>' +
      '</div>' +
      '<p class="fine">' + (nativeShare
        ? 'Elige WhatsApp, Instagram u otra app en el menú de tu teléfono. La imagen se crea aquí y solo sale si la compartes.'
        : 'Este navegador no permite enviar la imagen directamente: descárgala y súbela a tu estado de WhatsApp o a tus historias.') + '</p>';
  }

  function build() {
    var state = getState(), token = ++ui.token;
    ui.busy = true;
    ui.file = null;
    render();
    F.makeShareImage(state, ui.spec, ui.format).then(function (r) {
      if (token !== ui.token || !ui.spec) return;
      if (ui.url) URL.revokeObjectURL(ui.url);
      ui.url = URL.createObjectURL(r.blob);
      ui.text = r.text;
      try { ui.file = new File([r.blob], fileName(), { type: 'image/png' }); } catch (_) { ui.file = r.blob; ui.file.name = fileName(); }
      ui.busy = false;
      render();
    }).catch(function () {
      ui.busy = false;
      render();
      F.notify('No se pudo crear la imagen en este navegador.');
    });
  }

  function download() {
    var a = document.createElement('a');
    a.href = ui.url;
    a.download = fileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  F.share = {
    init: function (hooks) {
      getState = hooks.state;
      var el = $('share');
      el.addEventListener('click', function (e) {
        if (e.target === el) return F.share.close();
        var b = e.target.closest('[data-s]');
        if (!b || b.tagName === 'INPUT') return;
        var s = b.getAttribute('data-s');
        if (s === 'close') return F.share.close();
        if (s === 'story' || s === 'square') { if (ui.format !== s) { ui.format = s; build(); } return; }
        if (s === 'addlinks') { F.share.close(); if (hooks.editProfile) hooks.editProfile(); return; }
        if (s === 'download' && ui.url) { download(); F.buzz(8); return; }
        if (s === 'share' && ui.file) {
          // Se llama dentro del mismo toque (la imagen ya está hecha): Safari lo exige.
          navigator.share({ files: [ui.file], text: ui.text }).then(function () { F.buzz([10, 40, 10]); })
            .catch(function (err) { if (err && err.name !== 'AbortError') download(); });
        }
      });
      el.addEventListener('change', function (e) {
        var s = e.target.getAttribute('data-s');
        if (s === 'name') { ui.showName = e.target.checked; build(); }
        if (s === 'links') { ui.showLinks = e.target.checked; build(); }
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ui.spec) F.share.close(); });
    },
    open: function (spec) {
      var state = getState();
      ui.spec = spec;
      ui.showName = defaultShowName(state, spec);
      ui.showLinks = true;
      build();
    },
    close: function () {
      ui.spec = null;
      ui.token++;
      if (ui.url) { URL.revokeObjectURL(ui.url); ui.url = ''; }
      ui.file = null;
      render();
    },
    isOpen: function () { return !!ui.spec; }
  };
})(window.FIVE);
