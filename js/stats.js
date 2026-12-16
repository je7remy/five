/**
 * stats.js — Estadísticas personales y sus gráficos (SVG propio, sin librerías).
 *
 * Todo se calcula desde el historial en el momento: no se guarda nada. Los porcentajes solo
 * cuentan días desde que la persona empezó (bienvenida o primer día marcado), así un usuario
 * nuevo no ve un 3 % por días en los que la app ni existía para él. Hoy no entra en los
 * porcentajes de un periodo (aún está en curso); sí en los totales.
 */
(function (F) {
  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  var N = function () { return F.ACTIONS_DEF.length; };

  F.STAT_PERIODS = [
    { id: 'semana', label: 'Semana', days: 7, text: 'los últimos 7 días' },
    { id: 'mes', label: 'Mes', days: 30, text: 'los últimos 30 días' },
    { id: 'anio', label: 'Año', days: 365, text: 'los últimos 365 días' }
  ];
  /** Con menos días que esto no se muestran porcentajes ni «hábito más constante». */
  F.STATS_MIN_DAYS = 7;

  /** Primer día que cuenta: el de la bienvenida o el primer día con algo marcado. */
  F.trackingStart = function (state) {
    var first = Object.keys(state.days).sort()[0] || null;
    var setup = state.setup ? F.dateKey(new Date(state.setup)) : null;
    if (first && setup) return first < setup ? first : setup;
    return first || setup || F.todayKey();
  };

  /** Lunes de la semana de una fecha. */
  function monday(key) { var d = F.parseKey(key); return F.addDays(key, -((d.getDay() + 6) % 7)); }

  /** Cumplimiento entre dos fechas (incluidas), recortado al inicio del seguimiento. */
  function span(state, from, to, start) {
    if (from < start) from = start;
    var days = from > to ? 0 : F.daysBetween(from, to) + 1, done = 0, per = {};
    F.ACTIONS_DEF.forEach(function (d) { per[d.id] = 0; });
    for (var k in state.days) {
      if (k < from || k > to) continue;
      for (var id in state.days[k]) { done++; if (id in per) per[id]++; }
    }
    return { from: from, to: to, days: days, done: done, per: per, pct: pct(done, days * N()) };
  }

  /** Resumen de un periodo: { period, days, enough, pct, perHabit[], best, worst, … }. */
  F.periodStats = function (state, periodId) {
    var p = F.STAT_PERIODS.filter(function (x) { return x.id === periodId; })[0] || F.STAT_PERIODS[0];
    var today = F.todayKey(), yest = F.addDays(today, -1), start = F.trackingStart(state);
    var s = span(state, F.addDays(today, -p.days), yest, start);
    var prev = span(state, F.addDays(today, -2 * p.days), F.addDays(today, -p.days - 1), start);
    var habits = F.slotOrder(state).map(function (id) {
      // Un hábito que empezó dentro del periodo (cambio de hábito) se mide desde su primer día.
      var h = span(state, s.from, s.to, F.epochOf(state, id, today) > start ? F.epochOf(state, id, today) : start);
      return { id: id, name: F.nameOn(state, id, today) || 'Sin definir', color: F.getAction(state, id).color,
        done: h.per[id], days: h.days, pct: pct(h.per[id], h.days) };
    });
    // Un hueco sin nombre no compite por «más constante» ni «el que más cuesta».
    var ranked = habits.filter(function (h) { return F.nameOn(state, h.id, today) && h.days > 0; }).sort(function (a, b) { return b.pct - a.pct; });
    var active = 0, perfect = 0, minutes = 0, xp = 0, xpBy = F.xpByDay(state);
    // Totales del periodo: los últimos `p.days` días contando hoy (lo hecho hoy se ve al momento).
    var from = F.addDays(today, -(p.days - 1));
    var done = 0;
    for (var k in state.days) if (k >= from && k <= today) { var c = F.countDone(state, k); done += c; if (c) active++; if (F.isPerfect(state, k)) perfect++; }
    for (var m in state.minutes) if (m >= from && m <= today) for (var id in state.minutes[m]) minutes += state.minutes[m][id];
    for (var x in xpBy) if (x >= from && x <= today) xp += xpBy[x];
    var levels = F.levelHistory(state).filter(function (h) { return h.date >= from; }).length;
    return {
      period: p, days: s.days, enough: s.days >= F.STATS_MIN_DAYS, pct: s.pct, done: done,
      prevPct: prev.days >= F.STATS_MIN_DAYS ? prev.pct : null,
      habits: habits, best: ranked[0], worst: ranked[ranked.length - 1],
      active: active, perfect: perfect, minutes: minutes, xp: xp, levels: levels
    };
  };

  /** Totales de siempre y récords personales. */
  F.lifetimeStats = function (state) {
    var today = F.todayKey(), bestRun = { n: 0 }, cur = 0;
    F.ACTIONS_DEF.forEach(function (d) {
      F.eachRun(state, d.id, function (key, run) {
        if (run > bestRun.n) bestRun = { n: run, id: d.id, date: key, name: F.nameOn(state, d.id, key) };
      });
      cur = Math.max(cur, F.streakFor(state, d.id, today));
    });
    var weeks = {}, months = {};
    for (var k in state.days) {
      var n = F.countDone(state, k), w = monday(k), mo = k.slice(0, 7);
      weeks[w] = (weeks[w] || 0) + n; months[mo] = (months[mo] || 0) + n;
    }
    function top(o) { var b = null; for (var key in o) if (!b || o[key] > b.n) b = { key: key, n: o[key] }; return b; }
    var minutes = 0;
    for (var m in state.minutes) for (var id in state.minutes[m]) minutes += state.minutes[m][id];
    return {
      done: F.totalCompletions(state), active: F.activeDays(state), perfect: F.perfectDays(state),
      bestRun: bestRun, currentRun: cur, bestWeek: top(weeks), bestMonth: top(months),
      minutes: minutes, objectives: state.objectives.length, level: F.levelInfo(state.xp).level, xp: state.xp
    };
  };

  // ── Gráficos ──────────────────────────────────────────────
  /** Cada marca lleva `data-tip`: al pasar o tocar, su texto aparece bajo el gráfico. */
  function tip(t) { return ' data-tip="' + esc(t) + '"><title>' + esc(t) + '</title'; }

  /** Mapa de calor: 26 semanas × 7 días, un solo tono más intenso cuantas más acciones. */
  F.heatmapSvg = function (state, weeks) {
    weeks = weeks || 26;
    var today = F.todayKey(), first = F.addDays(monday(today), -7 * (weeks - 1));
    var c = 11, g = 3, top = 14, left = 0, out = [], lastMonth = '';
    for (var w = 0; w < weeks; w++) {
      var wk = F.addDays(first, 7 * w), mo = wk.slice(5, 7);
      if (mo !== lastMonth && F.parseKey(wk).getDate() <= 7) {
        out.push('<text x="' + (left + w * (c + g)) + '" y="9" class="ax">' + F.MONTHS[+mo - 1].slice(0, 3) + '</text>');
      }
      lastMonth = mo;
      for (var d = 0; d < 7; d++) {
        var k = F.addDays(wk, d);
        if (k > today) continue;
        var n = F.countDone(state, k);
        out.push('<rect x="' + (left + w * (c + g)) + '" y="' + (top + d * (c + g)) + '" width="' + c + '" height="' + c +
          '" rx="2.5" class="hm hm' + n + (k === today ? ' now' : '') + '"' + tip(F.longDate(k) + ': ' + n + ' de ' + N()) + '></rect>');
      }
    }
    var W = weeks * (c + g) - g, H = top + 7 * (c + g) - g;
    return '<svg class="chart heat" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Actividad de las últimas ' + weeks + ' semanas">' + out.join('') + '</svg>';
  };

  /**
   * Barras verticales de porcentaje (0–100) con su etiqueta debajo. `items`: [{ label, value, tip, partial }].
   * La última se resalta; una barra parcial (periodo en curso) va más tenue.
   */
  F.barsSvg = function (items, aria) {
    var W = 300, L = 30, H = 116, base = 100, step = (W - L) / items.length, bw = Math.min(28, step - 4), out = [];
    var every = items.length > 8 ? 2 : 1;
    [0, 50, 100].forEach(function (v) {
      var y = base - v * .9;
      out.push('<line x1="' + L + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" class="grid"/><text x="' + (L - 6) + '" y="' + (y + 3) + '" class="ax" text-anchor="end">' + v + ' %</text>');
    });
    items.forEach(function (it, i) {
      var h = Math.max(it.value ? 2 : 0, it.value * .9), x = L + i * step + (step - bw) / 2;
      out.push('<path class="bar' + (i === items.length - 1 ? ' last' : '') + (it.partial ? ' partial' : '') + '" d="' + roundTop(x, base - h, bw, h) + '"' + tip(it.tip) + '></path>');
      out.push('<rect class="hit" x="' + (L + i * step) + '" y="0" width="' + step + '" height="' + base + '"' + tip(it.tip) + '></rect>');
      if ((items.length - 1 - i) % every === 0) out.push('<text x="' + (x + bw / 2) + '" y="' + (base + 13) + '" class="ax" text-anchor="middle">' + esc(it.label) + '</text>');
    });
    var last = items[items.length - 1];
    if (last) out.push('<text x="' + (L + (items.length - 1) * step + step / 2) + '" y="' + (base - last.value * .9 - 5) + '" class="val" text-anchor="middle">' + last.value + ' %</text>');
    return '<svg class="chart bars" viewBox="0 -8 ' + W + ' ' + (H + 8) + '" role="img" aria-label="' + esc(aria) + '">' + out.join('') + '</svg>';
  };

  /** Rectángulo con las esquinas de arriba redondeadas (4 px) y apoyado en la base. */
  function roundTop(x, y, w, h) {
    var r = Math.min(4, w / 2, h);
    return 'M' + x + ',' + (y + h) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y +
      'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + h) + 'Z';
  }

  /** Cumplimiento de las últimas `n` semanas (lunes a domingo; la actual, hasta ayer: hoy aún no ha terminado). */
  F.weeklySeries = function (state, n) {
    var today = F.todayKey(), yest = F.addDays(today, -1), start = F.trackingStart(state), out = [];
    for (var i = n - 1; i >= 0; i--) {
      var from = F.addDays(monday(today), -7 * i), to = F.addDays(from, 6);
      var s = span(state, from, to > yest ? yest : to, start);
      if (!s.days) continue;
      var d = F.parseKey(from);
      out.push({ label: d.getDate() + '/' + (d.getMonth() + 1), value: s.pct, partial: to > yest,
        tip: 'Semana del ' + F.longDate(from) + ': ' + s.pct + ' % (' + s.done + ' acciones)' });
    }
    return out;
  };

  /** Cumplimiento de los últimos `n` meses (el actual, hasta ayer). */
  F.monthlySeries = function (state, n) {
    var now = new Date(), start = F.trackingStart(state), today = F.todayKey(), yest = F.addDays(today, -1), out = [];
    for (var i = n - 1; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      var from = F.dateKey(d), to = F.dateKey(new Date(d.getFullYear(), d.getMonth() + 1, 0));
      var s = span(state, from, to > yest ? yest : to, start);
      if (!s.days) continue;
      out.push({ label: F.MONTHS[d.getMonth()].slice(0, 3), value: s.pct, partial: to > yest,
        tip: F.MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ': ' + s.pct + ' % (' + s.done + ' acciones)' });
    }
    return out;
  };

  /** XP acumulada, un punto por semana desde el primer día con XP. */
  F.xpLineSvg = function (state) {
    var by = F.xpByDay(state), keys = Object.keys(by).sort();
    if (keys.length < 2) return '';
    var today = F.todayKey(), w = monday(keys[0]), sum = 0, pts = [], i = 0;
    while (w <= today) {
      var end = F.addDays(w, 6);
      while (i < keys.length && keys[i] <= end) sum += by[keys[i++]];
      pts.push({ w: w, xp: sum });
      w = F.addDays(w, 7);
    }
    if (pts.length < 2) return '';
    var W = 300, H = 110, max = pts[pts.length - 1].xp || 1;
    var X = function (j) { return j / (pts.length - 1) * (W - 8) + 4; }, Y = function (v) { return H - 8 - v / max * (H - 24); };
    var line = pts.map(function (p, j) { return (j ? 'L' : 'M') + X(j).toFixed(1) + ',' + Y(p.xp).toFixed(1); }).join('');
    var hits = pts.map(function (p, j) {
      var x0 = j ? (X(j - 1) + X(j)) / 2 : 0, x1 = j < pts.length - 1 ? (X(j) + X(j + 1)) / 2 : W;
      return '<rect class="hit" x="' + x0.toFixed(1) + '" y="0" width="' + (x1 - x0).toFixed(1) + '" height="' + H + '"' +
        tip('Semana del ' + F.longDate(p.w) + ': ' + fmt(p.xp) + ' XP') + '></rect>';
    }).join('');
    var last = pts[pts.length - 1];
    return '<svg class="chart xpline" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="XP acumulada: ' + fmt(last.xp) + ' XP">' +
      '<line x1="0" x2="' + W + '" y1="' + (H - 8) + '" y2="' + (H - 8) + '" class="grid"/>' +
      '<path class="area" d="' + line + 'L' + X(pts.length - 1).toFixed(1) + ',' + (H - 8) + 'L4,' + (H - 8) + 'Z"/>' +
      '<path class="line" d="' + line + '"/>' +
      '<circle class="dot" cx="' + X(pts.length - 1).toFixed(1) + '" cy="' + Y(last.xp).toFixed(1) + '" r="4"/>' +
      '<text class="val" x="' + (X(pts.length - 1) - 8).toFixed(1) + '" y="' + (Y(last.xp) - 8).toFixed(1) + '" text-anchor="end">' + fmt(last.xp) + ' XP</text>' +
      hits + '</svg>';
  };

  // ── Vista ─────────────────────────────────────────────────
  function tile(value, label) { return '<div class="st-tile"><b>' + value + '</b><span>' + label + '</span></div>'; }

  F.statsHtml = function (state, ui) {
    var period = ui.statPeriod || 'semana', ps = F.periodStats(state, period), lt = F.lifetimeStats(state);
    var seg = '<div class="seg" role="group" aria-label="Periodo">' + F.STAT_PERIODS.map(function (p) {
      var on = p.id === period;
      return '<button type="button" aria-pressed="' + on + '" class="' + (on ? 'on' : '') + '" data-period="' + p.id + '">' + p.label + '</button>';
    }).join('') + '</div>';

    var head;
    if (ps.enough) {
      var diff = ps.prevPct === null ? '' : ps.pct - ps.prevPct;
      head = '<div class="st-hero"><b>' + ps.pct + ' %</b><span>de tus acciones en ' + ps.period.text + ' (hasta ayer)' +
        (diff === '' ? '' : ' · ' + (diff > 0 ? '+' : diff < 0 ? '−' : '±') + Math.abs(diff) + ' puntos frente al periodo anterior') + '</span></div>';
    } else {
      head = '<p class="st-few">Aún hay pocos datos para porcentajes: llevas ' + ps.days + (ps.days === 1 ? ' día' : ' días') +
        ' en este periodo y hacen falta ' + F.STATS_MIN_DAYS + '. Sigue marcando y aquí verás tu evolución.</p>';
    }
    var tiles = '<div class="st-tiles">' +
      tile(fmt(ps.done), 'acciones') + tile(ps.active, 'días activos') + tile(ps.perfect, 'días completos') +
      tile('+' + fmt(ps.xp), 'XP ganada') +
      (ps.minutes ? tile(F.formatMinutes(ps.minutes, true), 'en tu objetivo') : '') +
      (ps.levels ? tile(ps.levels, ps.levels === 1 ? 'nivel subido' : 'niveles subidos') : '') + '</div>';

    var habits = '<ul class="st-habits">' + ps.habits.map(function (h) {
      return '<li style="--c:' + h.color + '" data-tip="' + esc(h.name + ': ' + h.done + ' de ' + h.days + ' días') + '">' +
        '<span class="st-hn">' + esc(h.name) + '</span><span class="st-hv">' + (ps.enough ? h.pct + ' %' : h.done + ' d') + '</span>' +
        '<span class="st-track"><span style="width:' + (ps.enough ? h.pct : 0) + '%"></span></span></li>';
    }).join('') + '</ul>' +
      (ps.enough && ps.best && ps.best.pct !== ps.worst.pct
        ? '<p class="st-note">Más constante: <b>' + esc(ps.best.name) + '</b>. El que más te cuesta: <b>' + esc(ps.worst.name) + '</b>.</p>' : '');

    var weekly = F.weeklySeries(state, 12), monthly = F.monthlySeries(state, 6), xpline = F.xpLineSvg(state);
    var charts =
      '<section class="st-card"><h5>Actividad <small>últimas 26 semanas</small></h5>' + F.heatmapSvg(state, 26) +
        '<div class="hm-key" aria-hidden="true">menos <i class="hm hm0"></i><i class="hm hm1"></i><i class="hm hm2"></i><i class="hm hm3"></i><i class="hm hm4"></i><i class="hm hm5"></i> más</div>' +
        '<p class="st-tip" aria-live="polite"></p></section>' +
      (weekly.length >= 2 ? '<section class="st-card"><h5>Por semana <small>% de acciones</small></h5>' + F.barsSvg(weekly, 'Cumplimiento por semana') + '<p class="st-tip" aria-live="polite"></p></section>' : '') +
      (monthly.length >= 2 ? '<section class="st-card"><h5>Por mes <small>% de acciones</small></h5>' + F.barsSvg(monthly, 'Cumplimiento por mes') + '<p class="st-tip" aria-live="polite"></p></section>' : '') +
      (xpline ? '<section class="st-card"><h5>XP acumulada</h5>' + xpline + '<p class="st-tip" aria-live="polite"></p></section>' : '');

    var rec = [];
    if (lt.bestRun.n) rec.push(['Mejor racha', lt.bestRun.n + ' días · ' + esc(lt.bestRun.name || 'un hábito') + ' (hasta el ' + F.longDate(lt.bestRun.date) + ')']);
    rec.push(['Racha actual más larga', lt.currentRun + (lt.currentRun === 1 ? ' día' : ' días')]);
    if (lt.bestWeek) rec.push(['Mejor semana', lt.bestWeek.n + ' acciones · semana del ' + F.longDate(lt.bestWeek.key)]);
    if (lt.bestMonth) rec.push(['Mejor mes', lt.bestMonth.n + ' acciones · ' + F.MONTHS[+lt.bestMonth.key.slice(5) - 1] + ' ' + lt.bestMonth.key.slice(0, 4)]);
    rec.push(['Desde el principio', fmt(lt.done) + ' acciones · ' + lt.active + ' días activos · ' + lt.perfect + ' completos']);
    if (lt.minutes) rec.push(['Tiempo en objetivos', F.formatMinutes(lt.minutes)]);
    rec.push(['Objetivos conseguidos', lt.objectives]);
    var records = '<section class="st-card"><h5>Récords y totales</h5><dl class="st-rec">' +
      rec.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl></section>';

    return '<section class="stats">' + seg + head + tiles + habits + charts + records + '</section>';
  };

  /** Muestra el texto de la marca bajo su gráfico (al pasar el ratón o tocar). */
  F.bindStatTips = function (root) {
    function show(e) {
      var m = e.target.closest('[data-tip]'), card = e.target.closest('.st-card');
      if (!m || !card) return;
      var p = card.querySelector('.st-tip');
      if (p) p.textContent = m.getAttribute('data-tip');
      card.querySelectorAll('.sel').forEach(function (x) { x.classList.remove('sel'); });
      m.classList.add('sel');
    }
    root.addEventListener('pointerover', show);
    root.addEventListener('click', show);
  };
})(window.FIVE);
