/**
 * missions.js — Misiones dinámicas: un pequeño reto por hábito, adaptado a su propio historial.
 *
 * Reglas (todo determinista, sin red ni IA):
 * - Solo hay misiones para los hábitos con nombre (activos). Cada hábito tiene como mucho una
 *   misión pendiente; la siguiente llega al día siguiente de cumplir o de caducar la anterior.
 * - La misión de un día se genera con el historial hasta AYER y una semilla (hueco + fecha + inicio
 *   del hábito): dos dispositivos con los mismos datos generan la misma, y recargar no la cambia.
 *   Una vez guardada, su objetivo nunca se recalcula.
 * - Cada hábito tiene su etapa (Inicio, Constancia, Superación, Dominio) según sus días hechos y su
 *   mejor racha desde que empezó en su hueco (F.MISSION_STAGES), no según el nivel global.
 * - El progreso se mide siempre con el historial real (`days`, `counts`, `minutes`, `pages`,
 *   `sleep`, rachas). Lo marcado con retraso (sin XP) no cuenta.
 * - Mientras la ventana de la misión sigue abierta, cumplirla o dejar de cumplirla (al corregir) se
 *   recalcula; cuando termina, queda como esté: cumplida para siempre o caducada, sin penalización.
 * - La XP de las misiones cumplidas entra en F.xpByDay (fecha de cumplimiento), calculada desde
 *   el estado: desmarcar y volver a marcar nunca la duplica.
 * - Cambiar un hábito por otro (F.replaceHabit) empieza otra época: sus misiones son nuevas y las
 *   pendientes del anterior se abandonan sin más.
 *
 * Datos: state.missions = { '<acción>@<fecha>[@<inicio>]': { t, e, to, w, q?, u?, b?, s, r, at, done?, ch? } }
 *   t plantilla · e inicio del hábito ('' = desde siempre) · to último día · w objetivo · q umbral diario
 *   u unidad · b referencia (tu mejor sesión o semana) · s etapa · r dificultad (1–4, ver F.MISSION_XP)
 *   at creada (ms) · done fecha en que se cumplió · ch cuándo cambió por última vez su estado (ms).
 */
(function (F) {
  // ── Categoría de cada hábito ─────────────────────────────
  function suggestion(name) {
    var n = (name || '').trim().toLowerCase();
    for (var i = 0; i < F.SUGGESTIONS.length; i++) if (F.SUGGESTIONS[i].name.toLowerCase() === n) return F.SUGGESTIONS[i];
    return null;
  }

  /** Categoría para un nombre: sugerencia exacta, palabra clave o genérica (el objetivo actual: productividad). */
  F.categoryFor = function (name, isFocus) {
    var sg = suggestion(name);
    if (sg && sg.cat) return sg.cat;
    for (var i = 0; i < F.CATEGORY_KEYWORDS.length; i++) if (F.CATEGORY_KEYWORDS[i][0].test(name || '')) return F.CATEGORY_KEYWORDS[i][1];
    return isFocus ? 'productividad' : 'general';
  };

  /** Entradas de `names` de la actividad vigente en esa fecha (desde su inicio). */
  function epochNames(state, id, key) {
    var start = F.epochOf(state, id, key);
    return F.getAction(state, id).names.filter(function (n) { return n.from >= start && n.from <= key; });
  }

  /**
   * Categoría del hábito que ocupa el hueco en esa fecha. La guardada al empezar la actividad manda;
   * para datos anteriores se deduce del primer nombre que tuvo la actividad (no del actual), así que
   * renombrar «Leer» a «Leer novelas» no cambia nada.
   */
  F.categoryOf = function (state, id, key) {
    key = key || F.todayKey();
    var list = epochNames(state, id, key), first = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].cat && F.CATEGORIES[list[i].cat]) return list[i].cat;
      if (!first && (list[i].name || '').trim()) first = list[i].name;
    }
    return F.categoryFor(first || '', id === F.focusId(state));
  };

  /**
   * Qué se puede anotar en ese hábito: 'min', 'pag', 'veces' (meta de varias veces), 'noche' o ''.
   * El objetivo actual siempre anota minutos (su «Anotar tiempo» de siempre).
   */
  F.habitUnit = function (state, id, key) {
    key = key || F.todayKey();
    if (id === F.focusId(state)) return 'min';
    var cat = F.categoryOf(state, id, key), list = epochNames(state, id, key);
    var first = list.filter(function (n) { return (n.name || '').trim(); })[0];
    var sg = first && suggestion(first.name);
    if (sg && 'unit' in sg) return sg.unit || '';
    var u = F.CATEGORIES[cat].unit || '';
    if (u === 'veces' && F.goalOf(state, id) < 2) return '';
    return u;
  };

  // ── Medidas sobre el historial real ──────────────────────
  function onTime(state, id, k) { return F.isDone(state, id, k) && !F.isLate(state, id, k); }

  /** Cantidad anotada un día en una unidad (solo si ese día cuenta: hecho y a tiempo). */
  function amount(state, id, k, u) {
    if (u === 'noche') return F.sleepMinutes ? F.sleepMinutes(state, k) : 0;
    if (!onTime(state, id, k)) return 0;
    if (u === 'min') return F.minutesOf(state, id, k);
    if (u === 'pag') return F.pagesOf(state, id, k);
    if (u === 'veces') return F.countOf(state, id, k);
    return 1;
  }

  function eachDay(from, to, fn) { for (var k = from; k <= to; k = F.addDays(k, 1)) fn(k); }

  var MEASURE = {
    /** Días hechos (a tiempo) en la ventana. */
    days: function (state, a, m) { var n = 0; eachDay(m.d, m.to, function (k) { if (onTime(state, a, k)) n++; }); return n; },
    /** Mayor racha alcanzada en un día de la ventana (las rachas de siempre: F.eachRun). */
    streak: function (state, a, m) {
      var best = 0;
      F.eachRun(state, a, function (k, run) { if (k >= m.d && k >= m.e && onTime(state, a, k) && run > best) best = run; }, m.to);
      // Hoy sin marcar aún: la racha viva cuenta como progreso (nunca llega al objetivo sin marcar).
      var today = F.todayKey();
      if (today >= m.d && today <= m.to && !F.isDone(state, a, today)) best = Math.max(best, F.streakFor(state, a, today));
      return best;
    },
    /** Días de la ventana con al menos `q` en su unidad. */
    qdays: function (state, a, m) { var n = 0; eachDay(m.d, m.to, function (k) { if (amount(state, a, k, m.u) >= m.q) n++; }); return n; },
    /** Suma de la unidad en la ventana. */
    qsum: function (state, a, m) { var n = 0; eachDay(m.d, m.to, function (k) { n += amount(state, a, k, m.u); }); return n; },
    /** Mejor día (una sesión) de la ventana. */
    qmax: function (state, a, m) { var n = 0; eachDay(m.d, m.to, function (k) { n = Math.max(n, amount(state, a, k, m.u)); }); return n; }
  };

  // ── Plantillas ───────────────────────────────────────────
  function step(u) { return u === 'pag' ? 2 : 5; }
  function up(n, s) { return Math.ceil(n / s) * s; }
  /** Racha: cuántos días hacen falta y ventana con un día de margen (la racha que perdona también vale). */
  function streakPlan(c, w) { var need = w - c.cur; return need >= 1 && need <= 7 ? { w: w, len: need + 1 } : null; }

  /**
   * Cada plantilla: id estable (nunca se cambia ni se borra: las misiones guardadas lo nombran),
   * etapas [desde, hasta], categorías (o todas), unidad necesaria, medida, dificultad y `plan(c)`,
   * que devuelve { w, len, q?, b? } a partir del historial o null si no tiene sentido ahora.
   * `once`: se ofrece solo hasta cumplirla una vez en ese hábito.
   */
  F.MISSION_TEMPLATES = [
    // Inicio: crear regularidad.
    { id: 'g-arranque', stages: [1, 1], measure: 'days', tier: 1, name: 'Primeros pasos',
      plan: function () { return { w: 3, len: 4 }; } },
    { id: 'g-dos', stages: [1, 1], measure: 'streak', tier: 1, name: 'Dos seguidos',
      plan: function (c) { return c.cur < 2 ? streakPlan(c, 2) : null; } },
    { id: 'g-tres', stages: [1, 2], measure: 'days', tier: 1, name: 'Tres de tres',
      plan: function (c) { return c.goal > 1 || c.total >= 3 ? { w: 3, len: 3 } : null; } },
    // Constancia: sostenerlo.
    { id: 'g-cinco', stages: [2, 2], measure: 'days', tier: 2, name: 'flavor',
      plan: function () { return { w: 5, len: 7 }; } },
    { id: 'g-racha', stages: [2, 4], measure: 'streak', tier: 2, name: 'Racha de {w}',
      plan: function (c) {
        var k = { 2: 3, 3: 5, 4: 7 }[c.stage];
        var p = streakPlan(c, Math.max(c.cur + k, c.stage === 2 ? 5 : 0));
        if (p && c.stage > 2) p.r = 3;
        return p;
      } },
    { id: 'g-frecuencia', stages: [2, 3], measure: 'days', tier: 2, name: 'Un día más',
      plan: function (c) { return c.recent7 >= 3 && c.recent7 < 7 ? { w: c.recent7 + 1, len: 7, b: c.recent7 } : null; } },
    // Superación: un poco más.
    { id: 'g-seis', stages: [3, 3], measure: 'days', tier: 3, name: 'Seis de siete',
      plan: function () { return { w: 6, len: 7 }; } },
    { id: 'g-record', stages: [3, 4], measure: 'streak', tier: 4, name: 'Nuevo récord',
      plan: function (c) { return c.best >= 7 ? streakPlan(c, c.best + 1) : null; } },
    // Dominio.
    { id: 'g-impecable', stages: [4, 4], measure: 'days', tier: 3, name: 'Semana impecable',
      plan: function () { return { w: 7, len: 7 }; } },

    // Con minutos o páginas anotados (nunca se suponen: solo cuenta lo que anotas).
    { id: 'u-primera', stages: [1, 2], units: ['min', 'pag'], measure: 'qmax', tier: 1, once: true, name: 'Anota tu sesión',
      plan: function (c) { return c.day30 ? null : { w: c.base, len: 3 }; } },
    { id: 'u-sesion', stages: [2, 4], units: ['min', 'pag'], measure: 'qmax', tier: 2, name: 'Sesión más larga',
      plan: function (c) {
        if (!c.day30) return null;
        var s = step(c.unit), w = Math.min(up(c.day30 + s, s), Math.max(up(c.day30 * 1.25, s), c.day30 + s));
        return { w: w, len: 3, b: c.day30, r: c.stage > 2 ? 3 : 2 };
      } },
    { id: 'u-semana', stages: [2, 3], units: ['min', 'pag'], measure: 'qsum', tier: 2, name: 'Tu semana',
      plan: function (c) {
        var s = step(c.unit);
        return { w: c.week ? up(Math.max(c.week * 1.1, c.week + s), s) : c.base * 3, len: 7, b: c.week || 0 };
      } },
    { id: 'u-record', stages: [4, 4], units: ['min', 'pag'], measure: 'qsum', tier: 4, name: 'Semana récord',
      plan: function (c) { var s = step(c.unit); return c.bestWeek ? { w: up(c.bestWeek + s, s), len: 7, b: c.bestWeek } : null; } },

    // Hidratación: respetar la meta elegida; como mucho, una vez más.
    { id: 'h-meta', stages: [1, 1], units: ['veces'], measure: 'days', tier: 1, name: 'Meta de hoy',
      plan: function () { return { w: 1, len: 1 }; } },
    { id: 'h-extra', stages: [3, 4], units: ['veces'], measure: 'qdays', tier: 3, name: 'Una más',
      plan: function (c) {
        if (c.goal < 2 || c.goal + 1 > F.MAX_GOAL) return null;
        var w = c.stage > 3 ? 3 : 2;
        return { w: w, len: w + 1, q: c.goal + 1, b: c.goal };
      } },

    // Descanso: con el registro «Me acuesto / Me levanto».
    { id: 'n-registro', stages: [1, 4], units: ['noche'], measure: 'qdays', tier: 1, name: 'Registra tu descanso',
      plan: function (c) { var w = { 1: 3, 2: 4, 3: 5, 4: 6 }[c.stage]; return { w: w, len: 7, q: 1, r: c.stage > 2 ? 2 : 1 }; } },
    { id: 'n-completo', stages: [3, 4], units: ['noche'], measure: 'qdays', tier: 3, name: 'Noches completas',
      plan: function (c) { return { w: c.stage > 3 ? 5 : 4, len: 7, q: F.SLEEP_GOOD }; } }
  ];

  function tpl(id) { return F.MISSION_TEMPLATES.filter(function (t) { return t.id === id; })[0] || null; }
  F.missionTemplate = tpl;
  F.missionXp = function (m) { return F.MISSION_XP[m.r] || 0; };

  // ── Identificadores ──────────────────────────────────────
  F.missionId = function (a, d, e) { return a + '@' + d + (e ? '@' + e : ''); };
  /** { a, d } a partir del id (el resto de datos va en el registro). */
  function parts(id) { var p = id.split('@'); return { a: p[0], d: p[1] }; }

  /** Misiones de un hábito (hueco + época), con a y d, ordenadas por fecha. */
  function missionsOf(state, a, e) {
    var out = [];
    for (var id in state.missions) {
      var p = parts(id), m = state.missions[id];
      if (p.a === a && (m.e || '') === e) out.push(full(id, m));
    }
    return out.sort(function (x, y) { return x.d < y.d ? -1 : x.d > y.d ? 1 : 0; });
  }
  function full(id, m) { var p = parts(id), o = { id: id, a: p.a, d: p.d }; for (var k in m) o[k] = m[k]; o.e = m.e || ''; return o; }

  // ── Historial del hábito antes de un día ─────────────────
  /** Lo que se sabe del hábito hasta el día anterior a `d` (desde que empezó en su hueco). */
  F.habitContext = function (state, a, d) {
    var e = F.epochOf(state, a, d), y = F.addDays(d, -1);
    var total = 0, best = 0;
    var end = F.eachRun(state, a, function (k, run) { if (k >= e) { total++; if (run > best) best = run; } }, y);
    var cur = end.last && end.last >= e && F.linkStep(state, a, end.last, d, end.lastGrace) ? end.run : 0;
    var unit = F.habitUnit(state, a, d), recent7 = 0, week = 0, day30 = 0, daily = [];
    for (var i = 56; i >= 1; i--) {
      var k = F.addDays(d, -i), ok = k >= e;
      if (i <= 7 && ok && onTime(state, a, k)) recent7++;
      var v = ok && unit && unit !== 'veces' ? amount(state, a, k, unit) : 0;
      daily.push(v);
      if (i <= 7) week += v;
      if (i <= 30) day30 = Math.max(day30, v);
    }
    var bestWeek = 0;
    for (var j = 0; j + 7 <= daily.length; j++) {
      var s = 0;
      for (var x = j; x < j + 7; x++) s += daily[x];
      bestWeek = Math.max(bestWeek, s);
    }
    var cat = F.categoryOf(state, a, d), stage = 1;
    F.MISSION_STAGES.forEach(function (st) { if (total >= st.total && best >= st.best) stage = st.n; });
    return {
      e: e, cat: cat, unit: unit, goal: F.goalOf(state, a), total: total, best: best, cur: cur,
      recent7: recent7, week: unit === 'noche' ? 0 : week, day30: unit === 'noche' ? 0 : day30, bestWeek: unit === 'noche' ? 0 : bestWeek,
      base: F.CATEGORIES[cat].base || (unit === 'pag' ? 10 : 15), stage: stage, histStage: stage
    };
  };

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }

  /**
   * Elige la misión del día para un hábito. Considera las anteriores: no repite las dos últimas
   * plantillas si hay otras, no vuelve a ofrecer una «once» ya cumplida, y si la última caducó sin
   * cumplirse baja una etapa (y deja de pedir anotar si era de minutos o páginas).
   */
  F.planMission = function (state, a, d) {
    var c = F.habitContext(state, a, d), prev = missionsOf(state, a, c.e).filter(function (m) { return m.d < d; });
    var last = prev[prev.length - 1], failed = last && !last.done && last.to < d;
    if (failed) c.stage = Math.max(1, c.stage - 1);
    var recent = prev.slice(-2).map(function (m) { return m.t; });
    var doneOnce = {};
    prev.forEach(function (m) { if (m.done) doneOnce[m.t] = true; });
    var cands = [];
    F.MISSION_TEMPLATES.forEach(function (t) {
      if (c.stage < t.stages[0] || c.stage > t.stages[1]) return;
      if (t.units && t.units.indexOf(c.unit) === -1) return;
      if (t.once && doneOnce[t.id]) return;
      var p = t.plan(c);
      if (p) cands.push({ t: t, p: p, w: t.units ? 2 : 1 }); // las propias de su categoría, el doble de probables
    });
    var fresh = cands.filter(function (x) { return recent.indexOf(x.t.id) === -1; });
    if (fresh.length) cands = fresh;
    var lastTpl = failed && tpl(last.t);
    if (lastTpl && lastTpl.units) {
      var plain = cands.filter(function (x) { return !x.t.units; });
      if (plain.length) cands = plain;
    }
    if (!cands.length) return null;
    var sum = cands.reduce(function (n, x) { return n + x.w; }, 0), r = hash(a + '|' + d + '|' + c.e) % sum, pick = cands[0];
    for (var i = 0; i < cands.length; i++) { r -= cands[i].w; if (r < 0) { pick = cands[i]; break; } }
    var m = { t: pick.t.id, e: c.e, to: F.addDays(d, pick.p.len - 1), w: pick.p.w, s: c.stage, r: pick.p.r || pick.t.tier, at: Date.now() };
    if (pick.p.q) m.q = pick.p.q;
    if (pick.t.units) m.u = c.unit;
    if (pick.p.b) m.b = pick.p.b;
    return m;
  };

  // ── Generación diaria ────────────────────────────────────
  /** Hábitos activos hoy: los que tienen nombre. */
  F.activeHabits = function (state, key) {
    key = key || F.todayKey();
    return F.slotOrder(state).filter(function (id) { return (F.nameOn(state, id, key) || '').trim(); });
  };

  /**
   * Asegura la misión de hoy de cada hábito activo (una nueva solo si no tiene ninguna pendiente
   * ni recibió otra hoy). Olvida las caducadas sin cumplir de hace más de F.MISSION_KEEP_DAYS días
   * (las cumplidas se guardan siempre: son su historial y su XP). Devuelve true si cambió algo.
   */
  F.MISSION_KEEP_DAYS = 30;
  F.ensureMissions = function (state) {
    var today = F.todayKey(), changed = false;
    if (F.needsSetup && F.needsSetup(state)) return false; // aún no ha elegido sus hábitos
    F.activeHabits(state, today).forEach(function (a) {
      var e = F.epochOf(state, a, today), list = missionsOf(state, a, e);
      var busy = list.some(function (m) { return m.d === today || (!m.done && m.d <= today && m.to >= today); });
      if (busy) return;
      var m = F.planMission(state, a, today);
      if (m) { state.missions[F.missionId(a, today, e)] = m; changed = true; }
    });
    var old = F.addDays(today, -F.MISSION_KEEP_DAYS);
    for (var id in state.missions) {
      var m = state.missions[id];
      if (!m.done && m.to < old) { delete state.missions[id]; changed = true; }
    }
    return changed;
  };

  /** Progreso de una misión: { have, want, pct }. */
  F.missionProgress = function (state, id) {
    var m = full(id, state.missions[id]), t = tpl(m.t);
    var have = t && MEASURE[t.measure] ? MEASURE[t.measure](state, m.a, m) : 0;
    return { have: have, want: m.w, pct: Math.min(100, m.w ? have / m.w * 100 : 0) };
  };

  /**
   * Estado: 'pendiente', 'cumplida', 'caducada' o 'abandonada' (el hábito se cambió por otro).
   * `today` opcional.
   */
  F.missionStatus = function (state, id, today) {
    var m = full(id, state.missions[id]);
    today = today || F.todayKey();
    if (m.done) return 'cumplida';
    if (F.epochOf(state, m.a, today) !== m.e) return 'abandonada';
    return m.to < today ? 'caducada' : 'pendiente';
  };

  /**
   * Recalcula las misiones con la ventana abierta: se cumplen al llegar al objetivo y, si una
   * corrección las deja por debajo, dejan de estarlo (su XP también). Las de ventana cerrada, las
   * abandonadas y las que ya tienen una misión posterior del mismo hábito no se tocan.
   * Devuelve las recién cumplidas (para celebrarlas).
   */
  F.checkMissions = function (state) {
    var today = F.todayKey(), now = Date.now(), fresh = [];
    var latest = {};
    for (var id in state.missions) { var p = parts(id), k = p.a + '|' + (state.missions[id].e || ''); if (!latest[k] || p.d > latest[k]) latest[k] = p.d; }
    Object.keys(state.missions).sort().forEach(function (id) {
      var m = state.missions[id], p = parts(id);
      if (!tpl(m.t) || m.to < today || p.d > today) return;
      if (F.epochOf(state, p.a, today) !== (m.e || '')) return;
      if (latest[p.a + '|' + (m.e || '')] > p.d) return;
      var have = F.missionProgress(state, id).have;
      if (have >= m.w && !m.done) { m.done = today; m.ch = now; fresh.push(id); }
      else if (have < m.w && m.done) { delete m.done; m.ch = now; }
    });
    return fresh;
  };

  /** Totales: misiones cumplidas y XP ganada con ellas. */
  F.missionTotals = function (state) {
    var n = 0, xp = 0;
    for (var id in state.missions) if (state.missions[id].done) { n++; xp += F.missionXp(state.missions[id]); }
    return { done: n, xp: xp };
  };

  // ── Fusión entre dispositivos ────────────────────────────
  /**
   * Una misión con el mismo id en las dos copias: se conserva la creada primero (su objetivo
   * original) y, para saber si está cumplida, manda el cambio de estado más reciente (`ch`),
   * siempre que sea de esa misma misión. Lo demás se une. Nunca hay dos misiones iguales ni XP repetida.
   */
  F.mergeMissions = function (a, b) {
    var out = {};
    function clone(o) { return JSON.parse(JSON.stringify(o)); }
    [a || {}, b || {}].forEach(function (src) {
      for (var id in src) {
        var x = src[id], cur = out[id];
        if (!x || typeof x !== 'object') continue;
        if (!cur) { out[id] = clone(x); continue; }
        var older = (x.at || 0) < (cur.at || 0) || ((x.at || 0) === (cur.at || 0) && JSON.stringify(x) < JSON.stringify(cur)) ? x : cur;
        var status = (x.ch || 0) > (cur.ch || 0) ? x : (cur.ch || 0) > (x.ch || 0) ? cur
          : (x.done && (!cur.done || x.done < cur.done) ? x : cur);
        var res = clone(older);
        delete res.done; delete res.ch;
        var same = status.t === older.t && status.w === older.w && status.q === older.q && status.to === older.to;
        var src2 = same ? status : older;
        if (src2.done) res.done = src2.done;
        if (src2.ch) res.ch = src2.ch;
        out[id] = res;
      }
    });
    return out;
  };

  // ── Vista ────────────────────────────────────────────────
  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n, u) {
    if (u === 'min') return F.formatMinutes(n, true);
    if (u === 'pag') return n + (n === 1 ? ' página' : ' páginas');
    if (u === 'noche') return n + (n === 1 ? ' noche' : ' noches');
    return String(n);
  }
  function days(n) { return n + (n === 1 ? ' día' : ' días'); }

  /** Nombre y descripción de una misión para mostrarla. */
  F.missionText = function (state, id) {
    var m = full(id, state.missions[id]), t = tpl(m.t) || { name: 'Misión' };
    var h = F.nameOn(state, m.a, m.d) || 'tu hábito', q = '«' + h + '»';
    var len = F.daysBetween(m.d, m.to) + 1, cat = F.CATEGORIES[F.categoryOf(state, m.a, m.d)] || F.CATEGORIES.general;
    var name = t.name === 'flavor' ? cat.flavor : t.name.replace('{w}', m.w);
    var text = {
      'g-arranque': 'Haz ' + q + ' ' + m.w + ' de ' + len + ' días.',
      'g-dos': 'Llega a 2 días seguidos con ' + q + '.',
      'g-tres': 'Haz ' + q + ' los ' + len + ' días seguidos.',
      'g-cinco': 'Haz ' + q + ' ' + m.w + ' de ' + len + ' días.',
      'g-racha': 'Llega a ' + m.w + ' días seguidos con ' + q + '.',
      'g-frecuencia': 'Los últimos 7 días lo hiciste ' + days(m.b || m.w - 1) + '. Ahora, ' + m.w + ' de ' + len + '.',
      'g-seis': 'Haz ' + q + ' ' + m.w + ' de ' + len + ' días.',
      'g-record': 'Supera tu mejor racha (' + days(m.w - 1) + '): llega a ' + m.w + ' seguidos.',
      'g-impecable': 'Haz ' + q + ' los ' + len + ' días.',
      'u-primera': 'Anota ' + fmt(m.w, m.u) + ' o más en un día. Se anota en la tarjeta (' + (m.u === 'pag' ? '📖' : '⏱') + ').',
      'u-sesion': 'Un día con ' + fmt(m.w, m.u) + ' o más' + (m.b ? ' (tu mejor reciente: ' + fmt(m.b, m.u) + ')' : '') + '.',
      'u-semana': 'Suma ' + fmt(m.w, m.u) + ' en ' + len + ' días' + (m.b ? ' (la semana pasada: ' + fmt(m.b, m.u) + ')' : '') + '.',
      'u-record': 'Supera tu mejor semana (' + fmt(m.b || 0, m.u) + '): ' + fmt(m.w, m.u) + ' en ' + len + ' días.',
      'h-meta': 'Completa tu meta de hoy en ' + q + '.',
      'h-extra': 'Llega a ' + m.q + ' en ' + q + ' ' + m.w + ' de ' + len + ' días (tu meta es ' + (m.b || m.q - 1) + ').',
      'n-registro': 'Anota «Me acuesto» y «Me levanto» ' + m.w + ' de ' + len + ' noches.',
      'n-completo': 'Duerme 7 h o más ' + m.w + ' de ' + len + ' noches (según tu registro).'
    }[m.t] || '';
    return { name: name, text: text, habit: h };
  };

  /** «hoy», «mañana» o «quedan N días». */
  function left(to, today) {
    var n = F.daysBetween(today, to);
    return n <= 0 ? 'termina hoy' : n === 1 ? 'termina mañana' : 'quedan ' + (n + 1) + ' días';
  }

  /** Misiones que se ven hoy: la pendiente de cada hábito activo y las cumplidas hoy. */
  F.missionsToday = function (state) {
    var today = F.todayKey(), out = [], done = [];
    F.activeHabits(state, today).forEach(function (a) {
      var e = F.epochOf(state, a, today), list = missionsOf(state, a, e);
      var pend = list.filter(function (m) { return !m.done && m.d <= today && m.to >= today; }).pop();
      if (pend) out.push(pend.id);
      list.forEach(function (m) { if (m.done === today) done.push(m.id); });
    });
    return out.concat(done.filter(function (id) { return out.indexOf(id) === -1; }));
  };

  F.renderMissions = function (state, ui) {
    var box = document.getElementById('missions');
    if (!box) return;
    var today = F.todayKey();
    var ids = ui.selected === today ? F.missionsToday(state) : [];
    box.hidden = !ids.length;
    if (!ids.length) { box.innerHTML = ''; return; }
    var open = ui.missionsOpen !== false, pending = 0;
    var rows = ids.map(function (id) {
      var m = full(id, state.missions[id]), a = F.getAction(state, m.a), tx = F.missionText(state, id), pr = F.missionProgress(state, id);
      if (!m.done) pending++;
      var have = Math.min(pr.have, m.w);
      var num = m.done ? '✓' : m.u === 'min' ? F.formatMinutes(have, true) + '/' + F.formatMinutes(m.w, true)
        : have + '/' + m.w + (m.u === 'pag' ? ' pág' : '');
      var exp = ui.missionOpen === id, stage = F.MISSION_STAGES[(m.s || 1) - 1];
      return '<li class="ms' + (m.done ? ' done' : '') + (ui.missionJust === id ? ' just' : '') + '" data-mid="' + esc(id) + '" style="--c:' + a.color + '">' +
        '<button type="button" class="ms-row" data-mission="' + esc(id) + '" aria-expanded="' + exp + '">' +
          '<i class="ms-dot" aria-hidden="true"></i>' +
          '<span class="ms-name"><b>' + esc(tx.name) + '</b><small>' + esc(tx.habit) + '</small></span>' +
          '<span class="ms-num">' + num + '</span>' +
          '<span class="ms-xp">+' + F.missionXp(m) + ' XP</span>' +
        '</button>' +
        '<span class="ms-bar" aria-hidden="true"><span style="width:' + (m.done ? 100 : pr.pct) + '%"></span></span>' +
        (exp ? '<div class="ms-more"><p>' + esc(tx.text) + '</p><p class="ms-meta">' +
          (m.done ? 'Cumplida' : left(m.to, today)) + ' · ' + esc(F.MISSION_TIER[m.r] || '') + ' · etapa ' + esc(stage ? stage.name : '') + '</p></div>' : '') +
      '</li>';
    }).join('');
    var tot = F.missionTotals(state);
    box.innerHTML =
      '<button type="button" class="ms-head" data-missions="toggle" aria-expanded="' + open + '" aria-controls="msList">' +
        '<span>Misiones de hoy</span>' +
        '<small>' + (pending ? pending + (pending === 1 ? ' pendiente' : ' pendientes') : 'todas cumplidas') + '</small>' +
        '<i class="ms-chev" aria-hidden="true">' + (open ? '▾' : '▸') + '</i>' +
      '</button>' +
      (open ? '<ul class="ms-list" id="msList">' + rows + '</ul>' +
        (tot.done ? '<p class="ms-foot">' + tot.done + (tot.done === 1 ? ' misión cumplida' : ' misiones cumplidas') + ' · +' + tot.xp + ' XP en total</p>' : '') : '');
  };
})(window.FIVE);
