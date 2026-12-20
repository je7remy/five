/**
 * challenges.js — Desafíos personales opcionales.
 *
 * Un desafío se acepta con un toque y se mide solo con el historial (nada que anotar aparte).
 * No aceptarlo o no cumplirlo no tiene ninguna consecuencia: simplemente caduca.
 * - Semanales (lunes a domingo) y mensuales: cuentan todo el periodo, aunque se acepten a mitad.
 * - Especiales: una sola vez en la vida, cuentan desde el día en que se aceptan.
 * Al cumplirse dan una XP pequeña, una sola vez por desafío y periodo (F.CHALLENGE_XP), y quedan
 * cumplidos para siempre. Las acciones marcadas con retraso (sin XP) no cuentan.
 *
 * Datos: state.challenges = { 'plantilla@periodo': { at: ms, from: 'YYYY-MM-DD', done?: 'YYYY-MM-DD' } }.
 */
(function (F) {
  F.CHALLENGE_XP = { week: 30, month: 100, special: 150 };

  // ── Medidas (solo acciones a tiempo) ──────────────────────
  /**
   * `cut` (desafíos especiales): { day, at }. El día de la aceptación solo cuenta lo marcado
   * después de aceptar (según `marks`), no lo que ya estaba hecho antes del toque.
   */
  function counts(state, k, id, cut) {
    if (!state.days[k] || !state.days[k][id] || F.isLate(state, id, k)) return false;
    if (cut && k === cut.day) return ((state.marks[k] && state.marks[k][id]) || 0) >= cut.at;
    return true;
  }
  function each(state, from, to, fn) {
    for (var k in state.days) if (k >= from && k <= to) fn(k, state.days[k]);
  }
  function onTime(state, k, cut) {
    var n = 0;
    for (var id in state.days[k]) if (counts(state, k, id, cut)) n++;
    return n;
  }
  var M = {
    actions: function (state, from, to, cut) { var n = 0; each(state, from, to, function (k) { n += onTime(state, k, cut); }); return n; },
    active: function (state, from, to, cut) { var n = 0; each(state, from, to, function (k) { if (onTime(state, k, cut)) n++; }); return n; },
    perfect: function (state, from, to, cut) {
      var n = 0;
      each(state, from, to, function (k) { if (F.isPerfect(state, k) && onTime(state, k, cut) === F.ACTIONS_DEF.length) n++; });
      return n;
    },
    /** Días del periodo en que se hizo el hábito más constante (para «todos los días»). */
    habitDays: function (state, from, to) {
      var best = 0;
      F.ACTIONS_DEF.forEach(function (d) {
        var n = 0;
        each(state, from, to, function (k) { if (counts(state, k, d.id)) n++; });
        best = Math.max(best, n);
      });
      return best;
    },
    minutes: function (state, from, to) {
      var n = 0;
      for (var k in state.minutes) if (k >= from && k <= to) n += F.focusMinutesOn(state, k); // solo el objetivo actual
      return n;
    },
    xp: function (state, from, to, cut) {
      var by = F.xpByDay(state, true), n = 0;
      for (var k in by) if (k >= from && k <= to && !(cut && k === cut.day)) n += by[k];
      if (cut && cut.day >= from && cut.day <= to && state.days[cut.day]) {
        // El día de la aceptación: solo la XP de lo marcado después (y su bono si fue completo).
        var all = 0;
        for (var id in state.days[cut.day]) if (counts(state, cut.day, id, cut)) {
          all++;
          n += F.isMinimal(state, id, cut.day) ? F.XP_PER_MINIMAL : F.XP_PER_COMPLETION;
        }
        if (all === F.ACTIONS_DEF.length && F.isPerfect(state, cut.day)) n += F.XP_PER_PERFECT_DAY;
      }
      return n;
    },
    /** Racha más larga que empezó después de aceptar (el día de aceptar, si se marcó después). */
    streak: function (state, from, to, cut) {
      var best = 0;
      F.ACTIONS_DEF.forEach(function (d) {
        var ok = false;
        F.eachRun(state, d.id, function (k, run) {
          if (run === 1) ok = k > from || (k === from && counts(state, k, d.id, cut));
          if (ok && run > best) best = run;
        });
      });
      return best;
    }
  };

  /**
   * Plantillas. `want` puede depender del periodo (días del mes). `measure` usa M.
   * Ids estables: no se cambian ni se borran (los cumplidos los nombran).
   */
  F.CHALLENGES = [
    { id: 'w-perfect3', period: 'week', name: 'Tres días completos', text: 'Tres días con los cinco esta semana.', want: 3, measure: 'perfect' },
    { id: 'w-perfect7', period: 'week', name: 'Semana perfecta', text: 'Los cinco, los siete días de esta semana.', want: 7, measure: 'perfect' },
    { id: 'w-habit7', period: 'week', name: 'Siete de siete', text: 'Un mismo hábito todos los días de esta semana.', want: 7, measure: 'habitDays' },
    { id: 'w-actions30', period: 'week', name: 'Treinta acciones', text: 'Treinta acciones cumplidas esta semana.', want: 30, measure: 'actions' },
    { id: 'w-focus3h', period: 'week', name: 'Tres horas de foco', text: 'Tres horas dedicadas a tu objetivo esta semana.', want: 180, measure: 'minutes', unit: 'min' },
    { id: 'w-present', period: 'week', name: 'Sin días en blanco', text: 'Al menos una acción cada día de esta semana.', want: 7, measure: 'active' },
    { id: 'm-active25', period: 'month', name: 'Presente todo el mes', text: 'Veinticinco días activos este mes.', want: 25, measure: 'active' },
    { id: 'm-perfect15', period: 'month', name: 'Quince completos', text: 'Quince días con los cinco este mes.', want: 15, measure: 'perfect' },
    { id: 'm-habitall', period: 'month', name: 'Un mes sin fallar', text: 'Un mismo hábito todos los días de este mes.', want: 'days', measure: 'habitDays' },
    { id: 'm-actions120', period: 'month', name: 'Ciento veinte', text: '120 acciones cumplidas este mes.', want: 120, measure: 'actions' },
    { id: 'm-focus10h', period: 'month', name: 'Diez horas de foco', text: 'Diez horas dedicadas a tu objetivo este mes.', want: 600, measure: 'minutes', unit: 'min' },
    { id: 's-xp1000', period: 'special', name: 'Mil de experiencia', text: 'Gana 1.000 XP desde que lo aceptas.', want: 1000, measure: 'xp' },
    { id: 's-actions500', period: 'special', name: 'Quinientas acciones', text: '500 acciones desde que lo aceptas.', want: 500, measure: 'actions' },
    { id: 's-streak30', period: 'special', name: 'Treinta seguidos', text: 'Un hábito 30 días seguidos, empezando después de aceptarlo.', want: 30, measure: 'streak' },
    { id: 's-perfect21', period: 'special', name: 'Veintiún completos', text: '21 días completos desde que lo aceptas.', want: 21, measure: 'perfect' }
  ];
  F.CHALLENGE_PERIOD = { week: 'Esta semana', month: 'Este mes', special: 'Especiales' };

  function tpl(id) { return F.CHALLENGES.filter(function (c) { return c.id === id; })[0] || null; }
  F.challengeXp = function (instId) { var t = tpl(instId.split('@')[0]); return t ? F.CHALLENGE_XP[t.period] : 0; };

  /** Periodo de una plantilla para hoy: { key, from, to }. */
  function periodOf(t, today) {
    var d = F.parseKey(today);
    if (t.period === 'week') {
      var from = F.addDays(today, -((d.getDay() + 6) % 7));
      return { key: from, from: from, to: F.addDays(from, 6) };
    }
    if (t.period === 'month') {
      return { key: today.slice(0, 7), from: today.slice(0, 8) + '01', to: F.dateKey(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
    }
    return { key: 'unico', from: null, to: null };
  }

  /** Periodo a partir de la clave guardada ('2026-12-07' para una semana, '2026-12' para un mes). */
  function periodFromKey(t, key) {
    if (t.period === 'week' && /^\d{4}-\d{2}-\d{2}$/.test(key)) return periodOf(t, key);
    if (t.period === 'month' && /^\d{4}-\d{2}$/.test(key)) return periodOf(t, key + '-01');
    if (t.period === 'special' && key === 'unico') return periodOf(t, F.todayKey());
    return null;
  }

  /** Elige `n` plantillas de un tipo, distintas cada periodo pero iguales en todos los dispositivos. */
  function rotate(list, key, n) {
    var h = 0;
    for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    var out = [];
    for (var j = 0; j < Math.min(n, list.length); j++) out.push(list[(h + j * 2) % list.length]);
    return out;
  }

  /** Estado de un desafío concreto. */
  function status(state, t, p, today) {
    var inst = t.id + '@' + p.key, rec = state.challenges[inst];
    var special = t.period === 'special';
    var from = special ? (rec ? rec.from : today) : p.from;
    var to = special ? today : (p.to < today ? p.to : today);
    var cut = special && rec ? { day: rec.from, at: rec.at || 0 } : null;
    var want = t.want === 'days' ? F.daysBetween(p.from, p.to) + 1 : t.want;
    var have = rec || !special ? M[t.measure](state, from, to, cut) : 0;
    return { tpl: t, id: inst, accepted: !!rec, done: rec && rec.done, have: Math.min(have, want), want: want, from: p.from, to: p.to };
  }

  /** Desafíos que se ofrecen hoy: 3 semanales, 2 mensuales y los especiales sin cumplir. */
  F.challengeOffers = function (state) {
    var today = F.todayKey(), out = [];
    ['week', 'month'].forEach(function (period) {
      var list = F.CHALLENGES.filter(function (c) { return c.period === period; });
      var p = periodOf(list[0], today);
      // Los aceptados este periodo siempre se muestran; el resto, por rotación.
      var shown = list.filter(function (c) { return state.challenges[c.id + '@' + p.key]; });
      rotate(list, p.key, period === 'week' ? 3 : 2).forEach(function (c) { if (shown.indexOf(c) === -1) shown.push(c); });
      shown.forEach(function (c) { out.push(status(state, c, p, today)); });
    });
    F.CHALLENGES.filter(function (c) { return c.period === 'special'; }).forEach(function (c) {
      out.push(status(state, c, periodOf(c, today), today));
    });
    return out;
  };

  F.acceptChallenge = function (state, instId) {
    if (state.challenges[instId]) return false;
    var t = tpl(instId.split('@')[0]);
    if (!t) return false;
    state.challenges[instId] = { at: Date.now(), from: F.todayKey() };
    return true;
  };

  /** Marca como cumplidos los aceptados que llegaron a su meta. Devuelve los recién cumplidos. */
  F.checkChallenges = function (state) {
    var today = F.todayKey(), fresh = [];
    // Todos los aceptados sin cumplir, también los de periodos ya terminados: un día del periodo
    // marcado a tiempo puede llegar después desde otro dispositivo. Solo cuentan los días del periodo.
    Object.keys(state.challenges).sort().forEach(function (inst) {
      var rec = state.challenges[inst];
      if (!rec || rec.done) return;
      var i = inst.indexOf('@'), t = tpl(inst.slice(0, i)), p = t && periodFromKey(t, inst.slice(i + 1));
      if (!p) return;
      var c = status(state, t, p, today);
      if (c.have < c.want) return;
      rec.done = today;
      fresh.push(c);
    });
    return fresh;
  };

  /** Cuántos desafíos cumplidos hay, en total y por tipo. */
  F.challengeCounts = function (state) {
    var n = { all: 0, week: 0, month: 0, special: 0 };
    for (var id in state.challenges) {
      var t = tpl(id.split('@')[0]);
      if (t && state.challenges[id].done) { n.all++; n[t.period]++; }
    }
    return n;
  };

  // ── Insignias exclusivas (logros de la categoría «Especiales») ──
  [
    { id: 'd-semana', icon: '◷', name: 'Primer desafío', text: 'Cumpliste un desafío semanal.', need: { chWeek: 1 } },
    { id: 'd-mes', icon: '◶', name: 'Desafío del mes', text: 'Cumpliste un desafío mensual.', need: { chMonth: 1 } },
    { id: 'd-diez', icon: '◈', name: 'Diez desafíos', text: 'Diez desafíos cumplidos.', need: { chAll: 10 } },
    { id: 'd-especial', icon: '✷', name: 'A lo grande', text: 'Cumpliste los cuatro desafíos especiales.', need: { chSpecial: 4 } }
  ].forEach(function (it) { it.kind = 'badge'; it.price = 0; it.cat = 'especial'; F.CATALOG.push(it); });

  var baseStats = F.progressStats;
  F.progressStats = function (state) {
    var s = baseStats(state), n = F.challengeCounts(state);
    s.chAll = n.all; s.chWeek = n.week; s.chMonth = n.month; s.chSpecial = n.special;
    return s;
  };
  var CH_TEXT = {
    chWeek: function () { return 'Cumple un desafío semanal'; },
    chMonth: function () { return 'Cumple un desafío mensual'; },
    chAll: function (n) { return n + ' desafíos cumplidos'; },
    chSpecial: function (n) { return n + ' desafíos especiales'; }
  };
  var baseNeed = F.needStatus;
  F.needStatus = function (it, stats) {
    var k = it.need && Object.keys(it.need)[0];
    if (k && CH_TEXT[k]) {
      var want = it.need[k], have = stats[k] || 0;
      return { ok: have >= want, have: Math.min(have, want), want: want, text: CH_TEXT[k](want) };
    }
    return baseNeed(it, stats);
  };

  // ── Vista (dentro de «Logros») ────────────────────────────
  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function amount(c, n) { return c.tpl.unit === 'min' ? F.formatMinutes(n, true) : n; }

  F.challengesHtml = function (state) {
    var offers = F.challengeOffers(state), today = F.todayKey(), n = F.challengeCounts(state);
    var groups = ['week', 'month', 'special'].map(function (period) {
      var list = offers.filter(function (c) { return c.tpl.period === period && (period !== 'special' || !c.done); });
      if (!list.length) return '';
      var left = period === 'special' ? '' : F.daysBetween(today, list[0].to);
      return '<div class="ch-group"><h5>' + F.CHALLENGE_PERIOD[period] +
        ' <small>+' + F.CHALLENGE_XP[period] + ' XP cada uno' + (left !== '' ? ' · ' + (left === 0 ? 'termina hoy' : 'quedan ' + (left + 1) + ' días') : '') + '</small></h5>' +
        '<ul class="ch-list">' + list.map(function (c) {
          var pct = c.want ? c.have / c.want * 100 : 0;
          var right = c.done ? '<span class="ch-done">✓ Cumplido</span>'
            : c.accepted ? '<span class="ch-num">' + amount(c, c.have) + ' / ' + amount(c, c.want) + '</span>'
            : '<button type="button" class="it-btn" data-accept="' + esc(c.id) + '">Aceptar</button>';
          return '<li class="ch' + (c.accepted ? ' on' : '') + (c.done ? ' done' : '') + '">' +
            '<span class="ch-tx"><b>' + esc(c.tpl.name) + '</b><span>' + esc(c.tpl.text) + '</span>' +
            (c.accepted && !c.done ? '<span class="it-need"><span style="width:' + pct + '%"></span></span>' : '') + '</span>' + right + '</li>';
        }).join('') + '</ul></div>';
    }).join('');
    return '<section class="chs"><div class="ch-head"><h4>Desafíos <small>opcionales · ' + n.all + (n.all === 1 ? ' cumplido' : ' cumplidos') + '</small></h4>' +
      '<p class="shop-note">Acepta los que te apetezcan. Si no llegas, caducan sin más: no se pierde nada.</p></div>' + groups + '</section>';
  };
})(window.FIVE);
