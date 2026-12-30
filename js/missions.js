/**
 * missions.js — Misiones dinámicas: retos por hábito, adaptados a su propio historial.
 *
 * Reglas (todo determinista, sin red ni IA):
 * - Solo hay misiones para los hábitos con nombre (activos). Dos tipos: desafíos de continuidad
 *   (3 a 7 días, uno en curso por hábito; el siguiente llega al día siguiente de cumplir o caducar)
 *   y misiones diarias (hasta F.MISSION_DAILY_MAX al día, repartidas entre hábitos). Una diaria
 *   nunca exige lo mismo que el desafío en curso de su hábito.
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
 * Datos: state.missions = { '<acción>@<fecha>[@<inicio>][#d]': { t, e, to, w, q?, u?, b?, j?, s, r, at, done?, ch? } }
 *   '#d' al final = diaria · j ajuste aplicado (−1 más accesible, +1 un poco más)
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
    var u = F.CATEGORIES[cat].unit || F.CATEGORIES[cat].opt || '';
    if (u === 'veces' && F.goalOf(state, id) < 2) return '';
    return u;
  };

  /** Primer nombre con texto de la actividad vigente (lo que la persona eligió al empezarla). */
  function firstName(state, id, key) {
    var n = epochNames(state, id, key).filter(function (x) { return (x.name || '').trim(); })[0];
    return n ? n.name : '';
  }

  /**
   * Descanso: lo que pide el propio hábito, leído del nombre con que empezó.
   * «Dormir antes de las 23:00» → bed: 23:00 (en minutos; después de medianoche cuenta como más tarde).
   * También «las 11 p. m.» o «las 11 de la noche»; sin más datos, de 6 a 11 es de la noche y 12 es medianoche.
   * «Dormir 8 horas» → dur: 480. Sin hora ni duración: dur = F.SLEEP_GOOD (7 h) y sin hora.
   */
  F.sleepTargetOf = function (state, id, key) {
    var name = firstName(state, id, key || F.todayKey()), out = { bed: null, dur: F.SLEEP_GOOD };
    var b = /antes de (?:las |la )?(\d{1,2})(?:[:.h](\d{2}))?(?:\s*(?:([ap])\.?\s*m\b|de la (mañana|madrugada|tarde|noche)))?/i.exec(name);
    if (b && +b[1] <= 24 && +(b[2] || 0) < 60) {
      var h12 = +b[1], pm = b[3] ? /p/i.test(b[3]) : b[4] ? /tarde|noche/i.test(b[4]) && h12 !== 12 : h12 >= 6 && h12 < 12;
      if (h12 <= 12 && h12) h12 = h12 % 12 + (pm ? 12 : 0);
      out.bed = bedMinutes((h12 % 24) * 60 + +(b[2] || 0));
    }
    var d = /(\d{1,2}(?:[.,]\d)?)\s*h(?:oras?)?\b/i.exec(name.replace(/antes de[^0-9]*\d{1,2}(?:[:.h]\d{2})?/i, ''));
    if (d) { var h = parseFloat(d[1].replace(',', '.')); if (h >= 4 && h <= 12) out.dur = Math.round(h * 60); }
    return out;
  };
  /** Minutos de una hora de acostarse en una escala que sigue después de medianoche (00:30 → 24:30). */
  function bedMinutes(m) { return m < 12 * 60 ? m + 1440 : m; }
  function hmMinutes(t) { return +t.slice(0, 2) * 60 + +t.slice(3, 5); }
  function fmtBed(m) { m = m % 1440; return F.formatTimeThe(F.timeFrom(Math.floor(m / 60) % 12, m % 60, m >= 720)); }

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
    qmax: function (state, a, m) { var n = 0; eachDay(m.d, m.to, function (k) { n = Math.max(n, amount(state, a, k, m.u)); }); return n; },
    /**
     * Noches en que te acostaste a tu hora (`q`, en la escala de bedMinutes), según el registro de
     * sueño, no según la marca del hábito. La noche que empieza el día k se guarda con la fecha en
     * que te levantas (k + 1): la ventana cubre las noches que empiezan de `d` a `to − 1`.
     */
    bedBy: function (state, a, m) {
      var n = 0;
      eachDay(F.addDays(m.d, 1), m.to, function (k) { var x = F.sleepOf(state, k); if (x && bedMinutes(hmMinutes(x.bed)) <= m.q) n++; });
      return n;
    }
  };

  // ── Bibliotecas de misiones ──────────────────────────────
  function step(u) { return u === 'pag' ? 2 : 5; }
  function up(n, s) { return Math.ceil(n / s) * s; }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  /** Racha: cuántos días hacen falta y ventana con un día de margen (la racha que perdona también vale). */
  function streakPlan(c, w) { var need = w - c.cur; return need >= 2 && need <= 7 ? { w: w, len: need + 1 } : null; }
  /** Tope de una sesión en esa categoría (minutos o páginas). */
  function cap(c) { return (F.CATEGORIES[c.cat] && F.CATEGORIES[c.cat].max) || (c.unit === 'pag' ? 100 : 120); }
  /** Un poco más que `n`: un paso o un 10 %, lo que sea mayor, sin pasar del tope. */
  function nudge(n, c) { var s = step(c.unit); return Math.min(cap(c), up(Math.max(n + s, n * 1.1), s)); }

  /**
   * Plantillas. Ids estables: nunca se cambian ni se borran (las misiones guardadas los nombran).
   * - kind 'd' = diaria (un día, +10 o +20) · 'c' = desafío de continuidad (3 a 7 días, +20 a +50).
   * - req: qué exige ('mark' marcar el hábito, 'amount' minutos o páginas, 'log' anotar la noche,
   *   'bed' acostarte a tu hora, 'dur' dormir lo que pide). Una diaria nunca exige lo mismo que el
   *   desafío de continuidad del mismo hábito: así un mismo toque no cobra dos recompensas.
   * - kindOf: 'days', 'streak', 'amount', 'night'… para no repetir el mismo tipo de objetivo seguido.
   * - cats / units: a qué categorías o unidades se ofrece (sin ellas: a todas).
   * - retired: ya no se ofrece (se sigue midiendo y mostrando si había alguna guardada).
   */
  F.MISSION_TEMPLATES = [
    // ── Desafíos de continuidad (para todos los hábitos) ──
    { id: 'c-arranque', kind: 'c', req: 'mark', type: 'days', stages: [1, 1], measure: 'days', tier: 2,
      plan: function (c) { return { w: c.adj > 0 ? 3 : 2, len: 3 }; } },
    { id: 'c-tres-cinco', kind: 'c', req: 'mark', type: 'days', stages: [1, 2], measure: 'days', tier: 2,
      plan: function (c) { return { w: c.adj < 0 ? 3 : 4, len: 5 }; } },
    { id: 'c-racha', kind: 'c', req: 'mark', type: 'streak', stages: [1, 4], measure: 'streak', tier: 2,
      plan: function (c) {
        // Si una meta de racha (7, 14, 21…) está a 3 días o menos, el reto es llegar a ella.
        var mark = F.nextMark ? F.nextMark(c.cur) : 0;
        var need = mark && c.cur >= 2 && mark - c.cur >= 2 && mark - c.cur <= 3 ? mark - c.cur : clamp({ 1: 2, 2: 3, 3: 4, 4: 5 }[c.stage] + c.adj, 2, 6);
        var p = streakPlan(c, c.cur + need);
        if (p) { p.r = need >= 5 ? 3 : 2; p.b = c.cur; if (mark === c.cur + need) p.y = 'mark'; }
        return p;
      } },
    { id: 'c-semana', kind: 'c', req: 'mark', type: 'days', stages: [2, 4], measure: 'days', tier: 2,
      plan: function (c) {
        // Un día más de lo que sueles (últimos 30 días), entre 3 y 7: progresión gradual con techo.
        var w = clamp(Math.round(c.freq30 * 7) + 1 + c.adj, 3, 7);
        return { w: w, len: 7, b: Math.round(c.freq30 * 7), r: w >= 6 ? 3 : 2, y: 'freq' };
      } },
    { id: 'c-record', kind: 'c', req: 'mark', type: 'record', stages: [3, 4], measure: 'streak', tier: 4,
      plan: function (c) { var p = c.best >= 7 && c.adj >= 0 ? streakPlan(c, Math.max(c.best + 1, c.cur + 2)) : null; if (p) p.b = c.best; return p; } },
    // Con minutos o páginas (ejercicio, lectura, meditación, caminata, estudio, idiomas, movilidad, proyectos, orden).
    { id: 'c-sesiones', kind: 'c', req: 'amount', type: 'sessions', units: ['min', 'pag'], stages: [1, 3], measure: 'qdays', tier: 2,
      plan: function (c) {
        if (!c.day30) return null; // primero se aprende a anotar con la diaria «Sesión de hoy»
        var q = c.adj < 0 ? Math.max(step(c.unit), up(c.usual * 0.75, step(c.unit))) : Math.min(cap(c), c.usual);
        var w = clamp(c.sessions7 + 1 + Math.min(0, c.adj), 2, 5);
        return { w: w, len: 7, q: q, b: c.usual, r: w >= 5 ? 3 : 2 };
      } },
    { id: 'c-tiempo', kind: 'c', req: 'amount', type: 'total', units: ['min', 'pag'], stages: [2, 4], measure: 'qsum', tier: 3,
      plan: function (c) {
        if (!c.day30) return null;
        var s = step(c.unit), wk = c.week || c.base * 3;
        var w = Math.max(s * 2, Math.min(cap(c) * 5, up(wk * (c.adj < 0 ? 1 + 0.1 * c.adj : 1 + 0.1 * (1 + c.adj)), s)));
        return { w: w, len: 7, b: c.week || 0 };
      } },
    { id: 'c-mejor', kind: 'c', req: 'amount', type: 'best', units: ['min', 'pag'], stages: [3, 4], measure: 'qmax', tier: 4,
      plan: function (c) {
        if (!c.day30 || c.day30 >= cap(c) || c.adj < 0) return null;
        return { w: nudge(c.day30, c), len: 5, b: c.day30 };
      } },
    // Hidratación y otras metas de varias veces: cumplir la meta que eligió la persona, nunca más.
    { id: 'c-meta', kind: 'c', req: 'mark', type: 'goal', units: ['veces'], stages: [1, 4], measure: 'days', tier: 2,
      plan: function (c) { var len = c.stage === 1 ? 3 : c.stage === 2 ? 5 : 7; var w = clamp(len - (c.adj < 0 ? 1 : 0) - (c.stage === 1 ? 1 : 0), 2, 7); return { w: w, len: len, r: len === 7 ? 3 : 2 }; } },
    // Descanso, con el registro «Me acuesto / Me levanto».
    { id: 'c-acostarse', kind: 'c', req: 'bed', type: 'bed', units: ['noche'], stages: [1, 4], measure: 'bedBy', tier: 2, needsBed: true,
      plan: function (c) {
        var len = { 1: 3, 2: 5, 3: 7, 4: 7 }[c.stage], w = clamp(len - (c.stage < 4 ? 1 : 0) + Math.min(0, c.adj), 2, len);
        return { w: w, len: len + 1, q: c.bed, r: len === 7 ? (w === 7 ? 4 : 3) : 2 };
      } },
    { id: 'c-noches', kind: 'c', req: 'log', type: 'night', units: ['noche'], stages: [1, 3], measure: 'qdays', tier: 2,
      plan: function (c) { return { w: clamp({ 1: 3, 2: 4, 3: 5 }[c.stage] + c.adj, 2, 6), len: 7, q: 1 }; } },
    { id: 'c-duermes', kind: 'c', req: 'dur', type: 'duration', units: ['noche'], stages: [2, 4], measure: 'qdays', tier: 3,
      plan: function (c) { return { w: clamp((c.stage > 3 ? 5 : 4) + Math.min(0, c.adj), 3, 6), len: 7, q: c.dur }; } },

    // ── Misiones diarias ──
    { id: 'd-hoy', kind: 'd', req: 'mark', type: 'today', stages: [1, 4], measure: 'days', tier: 1,
      plan: function () { return { w: 1, len: 1 }; } },
    { id: 'd-vuelta', kind: 'd', req: 'mark', type: 'comeback', stages: [1, 4], measure: 'days', tier: 1,
      plan: function (c) { return c.total && !c.cur ? { w: 1, len: 1 } : null; } },
    { id: 'd-sesion', kind: 'd', req: 'amount', type: 'session', units: ['min', 'pag'], stages: [1, 4], measure: 'qmax', tier: 1,
      plan: function (c) {
        var w = c.usual || c.base, s = step(c.unit);
        if (c.adj < 0) w = Math.max(s, up(w * (c.adj < -1 ? 0.5 : 0.75), s)); // más asequible, sin bajar de un paso
        return { w: Math.min(cap(c), w), len: 1, b: c.usual || 0 };
      } },
    { id: 'd-mas', kind: 'd', req: 'amount', type: 'more', units: ['min', 'pag'], stages: [2, 4], measure: 'qmax', tier: 2,
      plan: function (c) {
        if (!c.usual || c.usual >= cap(c) || c.adj < 0) return null;
        return { w: nudge(c.usual, c), len: 1, b: c.usual };
      } },
    { id: 'd-noche', kind: 'd', req: 'log', type: 'night', units: ['noche'], stages: [1, 4], measure: 'qdays', tier: 1,
      plan: function () { return { w: 1, len: 1, q: 1 }; } },

    // Variación de la misma exigencia: dos sesiones de tu duración habitual en tres días.
    { id: 'c-dos', kind: 'c', req: 'amount', type: 'pair', units: ['min', 'pag'], stages: [1, 4], measure: 'qdays', tier: 2,
      plan: function (c) {
        if (!c.day30) return null;
        var s = step(c.unit), q = c.adj < 0 ? Math.max(s, up(c.usual * 0.75, s)) : c.adj > 0 ? Math.min(cap(c), nudge(c.usual, c)) : c.usual;
        return { w: 2, len: 3, q: q, b: c.usual };
      } },
    // Descanso: esta noche, a tu hora (se comprueba mañana con la hora de «Me acuesto»).
    { id: 'd-esta-noche', kind: 'd', req: 'bed', type: 'tonight', units: ['noche'], stages: [1, 4], measure: 'bedBy', tier: 1, needsBed: true,
      plan: function (c) { return { w: 1, len: 2, q: c.bed }; } },

    // ── Primera versión (retiradas: solo para medir y mostrar las que ya estaban guardadas) ──
    { id: 'g-arranque', retired: true, measure: 'days', tier: 1, plan: function () { return null; } },
    { id: 'g-dos', retired: true, measure: 'streak', tier: 1, plan: function () { return null; } },
    { id: 'g-tres', retired: true, measure: 'days', tier: 1, plan: function () { return null; } },
    { id: 'g-cinco', retired: true, measure: 'days', tier: 2, plan: function () { return null; } },
    { id: 'g-racha', retired: true, measure: 'streak', tier: 2, plan: function () { return null; } },
    { id: 'g-frecuencia', retired: true, measure: 'days', tier: 2, plan: function () { return null; } },
    { id: 'g-seis', retired: true, measure: 'days', tier: 3, plan: function () { return null; } },
    { id: 'g-record', retired: true, measure: 'streak', tier: 4, plan: function () { return null; } },
    { id: 'g-impecable', retired: true, measure: 'days', tier: 3, plan: function () { return null; } },
    { id: 'u-primera', retired: true, measure: 'qmax', tier: 1, plan: function () { return null; } },
    { id: 'u-sesion', retired: true, measure: 'qmax', tier: 2, plan: function () { return null; } },
    { id: 'u-semana', retired: true, measure: 'qsum', tier: 2, plan: function () { return null; } },
    { id: 'u-record', retired: true, measure: 'qsum', tier: 4, plan: function () { return null; } },
    { id: 'h-meta', retired: true, measure: 'days', tier: 1, plan: function () { return null; } },
    { id: 'h-extra', retired: true, measure: 'qdays', tier: 3, plan: function () { return null; } }, // pedía un vaso más que la meta: ya no
    { id: 'n-registro', retired: true, measure: 'qdays', tier: 1, plan: function () { return null; } },
    { id: 'n-completo', retired: true, measure: 'qdays', tier: 3, plan: function () { return null; } }
  ];

  function tpl(id) { return F.MISSION_TEMPLATES.filter(function (t) { return t.id === id; })[0] || null; }
  F.missionTemplate = tpl;
  F.missionXp = function (m) { return F.MISSION_XP[m.r] || 0; };

  // ── Identificadores ──────────────────────────────────────
  /**
   * Continuidad: '<acción>@<fecha>[@<inicio>]' (como en la primera versión). Diaria: lo mismo + '#d'.
   * Así un hábito puede tener el mismo día su desafío y su diaria sin chocar.
   */
  F.missionId = function (a, d, e, kind) { return a + '@' + d + (e ? '@' + e : '') + (kind === 'd' ? '#d' : ''); };
  function parts(id) { var k = id.indexOf('#d') !== -1, p = id.replace('#d', '').split('@'); return { a: p[0], d: p[1], e: p[2] || '', k: k ? 'd' : '' }; }
  F.missionParts = parts;

  /** Tipo de una misión: 'd' diaria o 'c' continuidad (las de la primera versión, por su duración). */
  function kindOf(id, m) {
    if (parts(id).k === 'd') return 'd';
    var t = tpl(m.t);
    if (t && t.kind) return t.kind;
    return m.to === parts(id).d ? 'd' : 'c';
  }

  function full(id, m) {
    var p = parts(id), o = { id: id, a: p.a, d: p.d };
    for (var k in m) o[k] = m[k];
    o.e = m.e || ''; o.k = kindOf(id, m);
    return o;
  }

  /** Misiones de un hábito (hueco + época), con a, d y k, ordenadas por fecha. */
  function missionsOf(state, a, e) {
    var out = [];
    for (var id in state.missions) {
      var p = parts(id), m = state.missions[id];
      if (p.a === a && (m.e || '') === e) out.push(full(id, m));
    }
    return out.sort(function (x, y) { return x.d < y.d ? -1 : x.d > y.d ? 1 : x.k < y.k ? -1 : x.k > y.k ? 1 : 0; });
  }

  // ── Historial del hábito antes de un día ─────────────────
  function median(list) { if (!list.length) return 0; var s = list.slice().sort(function (x, y) { return x - y; }); return s[Math.floor((s.length - 1) / 2)]; }

  /**
   * Lo que se sabe del hábito hasta el día anterior a `d` (desde que empezó en su hueco):
   * días hechos, mejor racha y racha viva, frecuencia de 7 y 30 días, mediciones (sesión habitual
   * y mejor, semana) y cómo le fue en sus misiones. De ahí salen la etapa y el ajuste `adj`
   * (−1 más accesible, 0, +1 un poco más exigente).
   */
  F.habitContext = function (state, a, d) {
    var e = F.epochOf(state, a, d), y = F.addDays(d, -1);
    var total = 0, best = 0, first = null;
    var end = F.eachRun(state, a, function (k, run) { if (k >= e) { total++; if (!first) first = k; if (run > best) best = run; } }, y);
    var cur = end.last && end.last >= e && F.linkStep(state, a, end.last, d, end.lastGrace) ? end.run : 0;
    var unit = F.habitUnit(state, a, d), recent7 = 0, recent30 = 0, week = 0, day30 = 0, sessions7 = 0, daily = [], amounts = [];
    for (var i = 56; i >= 1; i--) {
      var k = F.addDays(d, -i), ok = k >= e;
      var done = ok && onTime(state, a, k);
      if (i <= 7 && done) recent7++;
      if (i <= 30 && done) recent30++;
      var v = ok && unit && unit !== 'veces' && unit !== 'noche' ? amount(state, a, k, unit) : 0;
      daily.push(v);
      if (i <= 7) { week += v; if (v) sessions7++; }
      if (i <= 30) { day30 = Math.max(day30, v); if (v) amounts.push(v); }
    }
    var bestWeek = 0;
    for (var j = 0; j + 7 <= daily.length; j++) {
      var sum = 0;
      for (var x = j; x < j + 7; x++) sum += daily[x];
      bestWeek = Math.max(bestWeek, sum);
    }
    // Frecuencia de 30 días sobre los días que lleva el hábito (un hábito de 10 días no se mide sobre 30).
    var span = first ? Math.min(30, F.daysBetween(first < F.addDays(d, -30) ? F.addDays(d, -30) : first, d)) : 0;
    var freq30 = span ? Math.min(1, recent30 / span) : 0;
    var cat = F.categoryOf(state, a, d), stage = 1;
    F.MISSION_STAGES.forEach(function (st) { if (total >= st.total && best >= st.best) stage = st.n; });
    // Resultados de sus misiones anteriores (las resueltas: cumplidas o caducadas; las de un hábito
    // anterior del hueco son de otra época y no cuentan).
    var prev = missionsOf(state, a, e).filter(function (m) { return m.d < d; });
    var resolved = prev.filter(function (m) { return m.done || m.to < d; });
    var won = resolved.slice(-6).filter(function (m) { return m.done; }).length;
    var lastC = prev.filter(function (m) { return m.k === 'c'; }).pop();
    var failedC = !!(lastC && !lastC.done && lastC.to < d);
    var rate = resolved.length ? won / Math.min(6, resolved.length) : 0;
    /*
     * Nivel de exigencia, paso a paso con sus últimos resultados (de −2 a +1):
     * - una misión caducada baja un paso (nunca más de dos: no se castiga, se facilita);
     * - hacen falta dos cumplidas seguidas para subir uno, y el techo es +1: al ir bien se busca
     *   variedad, no números cada vez más grandes.
     */
    var adj = 0, wins = 0;
    resolved.slice(-8).forEach(function (m) {
      if (m.done) { wins++; if (wins >= 2) { adj = Math.min(1, adj + 1); wins = 0; } }
      else { wins = 0; adj = Math.max(-2, adj - 1); }
    });
    var streakWins = 0;
    for (var r = resolved.length - 1; r >= 0 && resolved[r].done; r--) streakWins++;
    // Tras un fallo, la siguiente nunca es más difícil que la que no salió (sin cadenas de retos crecientes).
    var lastRes = resolved[resolved.length - 1];
    var tierCap = lastRes && !lastRes.done ? (lastRes.r || 4) : 4;
    var optional = !!F.CATEGORIES[cat].opt && !F.CATEGORIES[cat].unit;
    var sl = unit === 'noche' ? F.sleepTargetOf(state, a, d) : null;
    var meas = unit !== 'veces' && unit !== 'noche';
    return {
      e: e, cat: cat, unit: unit, goal: F.goalOf(state, a), total: total, best: best, cur: cur,
      recent7: recent7, freq30: freq30, week: meas ? week : 0, day30: meas ? day30 : 0, bestWeek: meas ? bestWeek : 0,
      usual: meas ? median(amounts) : 0, sessions7: sessions7,
      base: F.CATEGORIES[cat].base || (unit === 'pag' ? 10 : 15), stage: stage, histStage: stage,
      adj: adj, rate: rate, resolved: resolved.length, failed: failedC, lastC: lastC || null, prev: prev,
      streakWins: streakWins, tierCap: tierCap, optional: optional,
      bed: sl ? sl.bed : null, dur: sl ? sl.dur : F.SLEEP_GOOD
    };
  };

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }

  /** Nombre que tendría la plantilla en este hábito (para no repetir nombres seguidos). */
  function nameFor(t, c, m) { return F.missionName(t.id, c.cat, c.unit, m || {}); }

  /**
   * Elige entre plantillas aplicables evitando repetir: misma plantilla, mismo nombre o mismo tipo
   * de objetivo que la última de ese tipo de misión, y cualquiera de las tres últimas. Las propias de
   * la categoría (con unidad) pesan el doble; si hay pocas, las genéricas sirven de alternativa.
   */
  function choose(c, kind, list, seed) {
    var mine = c.prev.filter(function (m) { return m.k === kind; }), last = mine[mine.length - 1];
    var last3 = mine.slice(-3).map(function (m) { return m.t; });
    var lastT = last && tpl(last.t), lastName = last ? F.missionName(last.t, c.cat, last.u || c.unit, last) : '';
    // Racha de retos cumplidos: se prefiere algo que no haya hecho en sus cinco últimas (variedad en vez de más números).
    var last5 = c.streakWins >= 3 ? mine.slice(-5).map(function (m) { return m.t; }) : [];
    var scored = list.map(function (x) {
      var pen = 0;
      if (last5.indexOf(x.t.id) !== -1) pen += 1;
      if (last && x.t.id === last.t) pen += 4;
      if (last3.indexOf(x.t.id) !== -1) pen += 1;
      if (lastName && nameFor(x.t, c, x.p) === lastName) pen += 2;
      if (lastT && lastT.type && lastT.type === x.t.type) pen += 2;
      if (lastT && lastT.measure === x.t.measure) pen += 1;
      return { x: x, pen: pen };
    });
    var min = Math.min.apply(null, scored.map(function (s) { return s.pen; }));
    var pool = scored.filter(function (s) { return s.pen === min; }).map(function (s) { return s.x; });
    var sum = pool.reduce(function (n, x) { return n + x.w; }, 0), r = (hash(seed) % 10000) / 10000 * sum;
    for (var i = 0; i < pool.length; i++) { r -= pool[i].w; if (r < 0) return pool[i]; }
    return pool[0];
  }

  function candidates(c, kind, extra) {
    var out = [];
    F.MISSION_TEMPLATES.forEach(function (t) {
      if (t.retired || t.kind !== kind) return;
      if (c.stage < t.stages[0] || c.stage > t.stages[1]) return;
      if (t.units && t.units.indexOf(c.unit) === -1) return;
      if (t.needsBed && c.bed === null) return;
      if (t.units && c.optional && !c.day30) return; // tiempo opcional: solo si ya lo anota
      if (extra && !extra(t)) return;
      var p = t.plan(c);
      if (p) out.push({ t: t, p: p, w: weight(t, p, c) });
    });
    // Tras un fallo, nada más difícil que lo que no salió (si queda alguna opción así).
    var capped = out.filter(function (x) { return (x.p.r || x.t.tier) <= c.tierCap; });
    return capped.length ? capped : out;
  }

  /**
   * Preferencias (pesos) para elegir: lo propio de la actividad, lo que tiene que ver con su
   * progreso actual (una meta de racha o su récord a un paso) y, en hábitos que ya anotan minutos
   * o páginas, retos medidos antes que simples días marcados.
   */
  function weight(t, p, c) {
    var w = t.units ? 2 : 1;
    if (p.y === 'mark') w *= 3;
    if (t.id === 'c-record' && c.best - c.cur <= 3) w *= 3;
    var measured = (c.unit === 'min' || c.unit === 'pag') && c.day30;
    if (measured && !t.units) w *= t.type === 'streak' && p.y !== 'mark' ? 0.25 : 0.5;
    if (measured && t.units && c.sessions7) w *= 1.5;
    return w;
  }

  function build(pick, c, d) {
    var m = { t: pick.t.id, e: c.e, to: F.addDays(d, pick.p.len - 1), w: pick.p.w, s: c.stage, r: pick.p.r || pick.t.tier, at: Date.now() };
    if (pick.p.q) m.q = pick.p.q;
    if (pick.t.units) m.u = c.unit;
    if (pick.p.b) m.b = pick.p.b;
    if (c.adj) m.j = c.adj; // ajuste aplicado (para mostrar «más accesible» o «un poco más»)
    if (pick.p.y) m.y = pick.p.y; // motivo especial: 'mark' (una meta de racha cerca), 'freq'…
    return m;
  }

  /**
   * Desafío de continuidad del día para un hábito, o null. Un hábito que aún no se ha hecho nunca
   * empieza con misiones diarias; tras un desafío caducado ayer hay un día de respiro (sin desafío),
   * y el siguiente es más accesible.
   */
  F.planMission = function (state, a, d, c) {
    c = c || F.habitContext(state, a, d);
    if (!c.total) return null;
    if (c.failed && c.lastC.to === F.addDays(d, -1)) return null;
    var list = candidates(c, 'c');
    if (!list.length) return null;
    return build(choose(c, 'c', list, 'c|' + a + '|' + d + '|' + c.e), c, d);
  };

  /** Requisito del desafío de continuidad activo ese día (o ''), para que la diaria no pida lo mismo. */
  function activeReq(state, a, e, d) {
    var act = missionsOf(state, a, e).filter(function (m) { return m.k === 'c' && m.d <= d && m.to >= d && !m.done; }).pop();
    var t = act && tpl(act.t);
    if (!t) return act ? 'mark' : '';
    return t.req || (t.measure === 'qdays' || t.measure === 'qsum' || t.measure === 'qmax' ? 'amount' : 'mark');
  }

  /**
   * Misión diaria para un hábito, o null. Nunca exige lo mismo que su desafío de continuidad en
   * curso (si el desafío cuenta días marcados, la diaria pide minutos, páginas o anotar la noche;
   * si no hay nada distinto que pedir, ese hábito no tiene diaria hoy y la recibe otro).
   */
  F.planDaily = function (state, a, d, c) {
    c = c || F.habitContext(state, a, d);
    var busy = activeReq(state, a, c.e, d);
    var list = candidates(c, 'd', function (t) { return t.req !== busy; });
    // Volver después de un corte es lo más útil: si aplica, se prefiere.
    var back = list.filter(function (x) { return x.t.id === 'd-vuelta'; });
    if (back.length) list = back;
    else list = list.filter(function (x) { return x.t.id !== 'd-hoy' || !list.some(function (y) { return y.t.req !== 'mark'; }); });
    if (!list.length) return null;
    return build(choose(c, 'd', list, 'd|' + a + '|' + d + '|' + c.e), c, d);
  };

  // ── Generación diaria ────────────────────────────────────
  /** Hábitos activos hoy: los que tienen nombre. */
  F.activeHabits = function (state, key) {
    key = key || F.todayKey();
    return F.slotOrder(state).filter(function (id) { return (F.nameOn(state, id, key) || '').trim(); });
  };

  /**
   * Asegura las misiones de hoy:
   * 1. Un desafío de continuidad por hábito activo, si no tiene uno en curso ni recibió otro hoy.
   * 2. Hasta F.MISSION_DAILY_MAX misiones diarias, una vez al día y para todos los hábitos a la vez
   *    (repartidas por una semilla de la fecha; se evita repetir el hábito de ayer si hay otros).
   * Olvida las caducadas sin cumplir de hace más de F.MISSION_KEEP_DAYS días (las cumplidas se
   * guardan siempre: son su historial y su XP). Devuelve true si cambió algo.
   */
  F.MISSION_KEEP_DAYS = 30;
  F.ensureMissions = function (state) {
    var today = F.todayKey(), changed = false;
    if (F.needsSetup && F.needsSetup(state)) return false; // aún no ha elegido sus hábitos
    var habits = F.activeHabits(state, today), ctx = {};
    habits.forEach(function (a) {
      var e = F.epochOf(state, a, today), list = missionsOf(state, a, e).filter(function (m) { return m.k === 'c'; });
      var busy = list.some(function (m) { return m.d === today || (!m.done && m.d <= today && m.to >= today); });
      if (busy) return;
      var c = ctx[a] = F.habitContext(state, a, today);
      var m = F.planMission(state, a, today, c), id = F.missionId(a, today, e);
      if (m && !state.missions[id]) { state.missions[id] = m; changed = true; } // nunca pisa una guardada (p. ej. de la primera versión)
    });
    var hasDaily = false, yesterday = {};
    for (var id in state.missions) {
      var p = parts(id), k = kindOf(id, state.missions[id]);
      if (k !== 'd') continue;
      if (p.d === today) hasDaily = true;
      if (p.d === F.addDays(today, -1)) yesterday[p.a] = true;
    }
    if (!hasDaily && habits.length) {
      var order = habits.slice().sort(function (x, y) {
        var dx = (yesterday[x] ? 1 : 0) - (yesterday[y] ? 1 : 0);
        return dx || hash(today + '|' + x) - hash(today + '|' + y);
      });
      var n = 0;
      order.forEach(function (a) {
        if (n >= F.MISSION_DAILY_MAX) return;
        var c = ctx[a] || F.habitContext(state, a, today);
        var m = F.planDaily(state, a, today, c);
        if (m) { state.missions[F.missionId(a, today, c.e, 'd')] = m; n++; changed = true; }
      });
    }
    var old = F.addDays(today, -F.MISSION_KEEP_DAYS);
    for (var mid in state.missions) {
      var x = state.missions[mid];
      if (!x.done && x.to < old) { delete state.missions[mid]; changed = true; }
    }
    return changed;
  };

  /** Progreso de una misión: { have, want, pct }. */
  F.missionProgress = function (state, id) {
    var m = full(id, state.missions[id]), t = tpl(m.t);
    var have = t && MEASURE[t.measure] ? MEASURE[t.measure](state, m.a, m) : 0;
    return { have: have, want: m.w, pct: Math.min(100, m.w ? have / m.w * 100 : 0) };
  };

  /** Estado: 'pendiente', 'cumplida', 'caducada' o 'abandonada' (el hábito se cambió por otro). */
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
   * abandonadas y las que ya tienen una posterior del mismo hábito y tipo no se tocan.
   * Devuelve las recién cumplidas (para celebrarlas).
   */
  F.checkMissions = function (state) {
    var today = F.todayKey(), now = Date.now(), fresh = [];
    var latest = {};
    for (var id in state.missions) {
      var p = parts(id), key = p.a + '|' + (state.missions[id].e || '') + '|' + kindOf(id, state.missions[id]);
      if (!latest[key] || p.d > latest[key]) latest[key] = p.d;
    }
    Object.keys(state.missions).sort().forEach(function (id) {
      var m = state.missions[id], p = parts(id);
      if (!tpl(m.t) || m.to < today || p.d > today) return;
      if (F.epochOf(state, p.a, today) !== (m.e || '')) return;
      if (kindOf(id, m) === 'c' && latest[p.a + '|' + (m.e || '') + '|c'] > p.d) return;
      var have = F.missionProgress(state, id).have;
      if (have >= m.w && !m.done) { m.done = today; m.ch = now; fresh.push(id); }
      else if (have < m.w && m.done) { delete m.done; m.ch = now; }
    });
    return fresh;
  };

  /** Totales: misiones cumplidas y XP ganada con ellas (y por tipo). */
  F.missionTotals = function (state) {
    var out = { done: 0, xp: 0, daily: 0, streaks: 0 };
    for (var id in state.missions) if (state.missions[id].done) {
      out.done++; out.xp += F.missionXp(state.missions[id]);
      if (kindOf(id, state.missions[id]) === 'd') out.daily++; else out.streaks++;
    }
    return out;
  };

  // ── Fusión entre dispositivos ────────────────────────────
  /**
   * Una misión con el mismo id en las dos copias: se conserva la creada primero (su objetivo
   * original) y, para saber si está cumplida, manda el cambio de estado más reciente (`ch`),
   * siempre que sea de esa misma misión. Lo demás se une. Nunca hay dos misiones iguales ni XP repetida.
   * Si dos dispositivos sin conexión generaron cada uno las diarias del mismo día para hábitos
   * distintos, se quedan solo las del dispositivo que las creó primero (el tope diario se respeta).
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
    // Tope de diarias por día: si sobran, se quedan las creadas antes (las cumplidas nunca se quitan).
    var byDay = {};
    for (var id2 in out) { var p = parts(id2); if (p.k === 'd') (byDay[p.d] = byDay[p.d] || []).push(id2); }
    for (var day in byDay) {
      var ids = byDay[day].sort(function (x, y) { return (out[x].at || 0) - (out[y].at || 0) || (x < y ? -1 : 1); });
      var keep = ids.filter(function (i) { return out[i].done; }).length;
      ids.forEach(function (i) {
        if (out[i].done) return;
        if (keep < F.MISSION_DAILY_MAX) keep++; else delete out[i];
      });
    }
    return out;
  };

  // ── Textos (biblioteca de nombres por categoría) ─────────
  /** Nombres propios de cada categoría para las plantillas que lo merecen. */
  var NAMES = {
    'd-hoy': { hidratacion: 'Meta de agua de hoy', ejercicio: 'Sesión de hoy', lectura: 'Lectura de hoy', meditacion: 'Pausa de hoy',
      espiritualidad: 'Momento de hoy', caminata: 'Paseo de hoy', estudio: 'Estudio de hoy', escritura: 'Página de hoy',
      descanso: 'Descanso de hoy', alimentacion: 'Hoy, bien', movilidad: 'Estirar hoy', idiomas: 'Práctica de hoy',
      productividad: 'Avance de hoy', organizacion: 'Orden de hoy', general: 'Hoy cuenta' },
    'c-sesiones': { ejercicio: 'Varias sesiones', lectura: 'Lecturas de la semana', meditacion: 'Sesiones de calma', caminata: 'Salidas de la semana',
      estudio: 'Sesiones de estudio', idiomas: 'Práctica constante', movilidad: 'Estiramientos de la semana', productividad: 'Bloques de trabajo',
      organizacion: 'Orden constante', general: 'Varias sesiones' },
    'c-meta': { hidratacion: 'Días hidratado', alimentacion: 'Días con tu meta', general: 'Días con tu meta' },
    'c-dos': { ejercicio: 'Dos entrenos', lectura: 'Dos lecturas', meditacion: 'Dos pausas', caminata: 'Dos salidas', estudio: 'Dos repasos',
      idiomas: 'Dos prácticas', movilidad: 'Dos estiramientos', productividad: 'Dos bloques', organizacion: 'Dos ratos de orden',
      espiritualidad: 'Dos momentos', escritura: 'Dos ratos de escritura', general: 'Dos sesiones' },
    'c-semana': { escritura: 'Entradas de la semana' }
  };
  var BASE = {
    'c-arranque': 'Primeros días', 'c-tres-cinco': 'Cogiendo ritmo', 'c-racha': 'Racha de {w}', 'c-semana': 'flavor',
    'c-record': 'Nuevo récord', 'c-sesiones': 'Varias sesiones', 'c-tiempo': '{total} de la semana', 'c-mejor': '{best}',
    'c-meta': 'Días con tu meta', 'c-acostarse': 'A tu hora', 'c-noches': 'Registra tu descanso', 'c-duermes': 'Noches completas',
    'd-hoy': 'Hoy cuenta', 'd-vuelta': 'Vuelve hoy', 'd-sesion': '{session} de hoy', 'd-mas': 'Un poco más', 'd-noche': 'Anota tu noche',
    'c-dos': 'Dos sesiones', 'd-esta-noche': 'Esta noche, a tu hora',
    'g-arranque': 'Primeros pasos', 'g-dos': 'Dos seguidos', 'g-tres': 'Tres de tres', 'g-cinco': 'flavor', 'g-racha': 'Racha de {w}',
    'g-frecuencia': 'Un día más', 'g-seis': 'Seis de siete', 'g-record': 'Nuevo récord', 'g-impecable': 'Semana impecable',
    'u-primera': 'Anota tu sesión', 'u-sesion': 'Sesión más larga', 'u-semana': 'Tu semana', 'u-record': 'Semana récord',
    'h-meta': 'Meta de hoy', 'h-extra': 'Una más', 'n-registro': 'Registra tu descanso', 'n-completo': 'Noches completas'
  };

  /** Nombre visible de una plantilla en una categoría. */
  F.missionName = function (tid, cat, unit, m) {
    var n = (NAMES[tid] && (NAMES[tid][cat] || NAMES[tid].general)) || BASE[tid] || 'Misión';
    var c = F.CATEGORIES[cat] || F.CATEGORIES.general;
    if (n === 'flavor') n = c.flavor;
    return n.replace('{w}', m && m.w || '')
      .replace('{total}', unit === 'pag' ? 'Páginas' : 'Tiempo')
      .replace('{best}', unit === 'pag' ? 'Mejor lectura' : 'Mejor sesión')
      .replace('{session}', unit === 'pag' ? 'Lectura' : 'Sesión');
  };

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

  /** Nombre, descripción y hábito de una misión para mostrarla. */
  F.missionText = function (state, id) {
    var m = full(id, state.missions[id]);
    var h = F.nameOn(state, m.a, m.d) || 'tu hábito', q = '«' + h + '»';
    var len = F.daysBetween(m.d, m.to) + 1, cat = F.categoryOf(state, m.a, m.d), unit = m.u || F.habitUnit(state, m.a, m.d);
    var name = F.missionName(m.t, cat, unit, m), goal = F.goalOf(state, m.a);
    var text = {
      'c-arranque': 'Haz ' + q + ' ' + m.w + ' de estos ' + len + ' días.',
      'c-tres-cinco': 'Haz ' + q + ' ' + m.w + ' de estos ' + len + ' días.',
      'c-racha': 'Llega a ' + m.w + ' días seguidos con ' + q + '.',
      'c-semana': m.b >= m.w ? 'Mantén tu ritmo: ' + q + ' ' + m.w + ' de ' + len + ' días.'
        : 'Haz ' + q + ' ' + m.w + ' de ' + len + ' días' + (m.b ? ' (sueles hacerlo ' + days(m.b) + ' por semana)' : '') + '.',
      'c-record': 'Supera tu mejor racha (' + days(m.b || m.w - 1) + '): llega a ' + m.w + ' seguidos.',
      'c-sesiones': m.w + ' días con al menos ' + fmt(m.q, unit) + ' en ' + len + ' días.',
      'c-tiempo': 'Suma ' + fmt(m.w, unit) + ' en ' + len + ' días' + (m.b ? ' (los últimos 7: ' + fmt(m.b, unit) + ')' : '') + '.',
      'c-mejor': 'Un día con ' + fmt(m.w, unit) + ' (tu mejor reciente: ' + fmt(m.b || 0, unit) + ').',
      'c-meta': 'Llega a tu meta (' + goal + ') ' + m.w + ' de estos ' + len + ' días.',
      'c-acostarse': 'Acuéstate antes de ' + fmtBed(m.q || 0) + ' ' + m.w + ' de ' + (len - 1) + ' noches. Cuenta la hora de «Me acuesto» (o la que anotes), no la marca del hábito.',
      'c-noches': 'Anota «Me acuesto» y «Me levanto» ' + m.w + ' de ' + len + ' noches.',
      'c-duermes': 'Duerme ' + F.formatMinutes(m.q || F.SLEEP_GOOD) + ' o más ' + m.w + ' de ' + len + ' noches (según tu registro).',
      'd-hoy': cat === 'hidratacion' || goal > 1 ? 'Llega hoy a tu meta en ' + q + ' (' + goal + ').' : 'Haz ' + q + ' hoy.',
      'd-vuelta': 'Retoma ' + q + ' hoy: un día basta para empezar otra racha.',
      'd-sesion': unit === 'pag' ? 'Lee ' + fmt(m.w, unit) + ' hoy y anótalas en la tarjeta de ' + q + ' (📖).'
        : 'Dedica ' + fmt(m.w, unit) + ' hoy a ' + q + ' y anótalo en su tarjeta (⏱).',
      'd-mas': 'Hoy, ' + fmt(m.w, unit) + ' en ' + q + ' (lo habitual: ' + fmt(m.b || 0, unit) + ').',
      'd-noche': 'Anota cómo dormiste anoche (arriba, en «Descanso»).',
      'c-dos': '2 días con al menos ' + fmt(m.q, unit) + ' en ' + len + ' días.',
      'd-esta-noche': 'Acuéstate esta noche antes de ' + fmtBed(m.q || 0) + '. Se comprueba mañana con la hora de «Me acuesto».',
      // Primera versión
      'g-arranque': 'Haz ' + q + ' ' + m.w + ' de ' + len + ' días.', 'g-dos': 'Llega a 2 días seguidos con ' + q + '.',
      'g-tres': 'Haz ' + q + ' los ' + len + ' días seguidos.', 'g-cinco': 'Haz ' + q + ' ' + m.w + ' de ' + len + ' días.',
      'g-racha': 'Llega a ' + m.w + ' días seguidos con ' + q + '.', 'g-frecuencia': 'Haz ' + q + ' ' + m.w + ' de ' + len + ' días.',
      'g-seis': 'Haz ' + q + ' ' + m.w + ' de ' + len + ' días.', 'g-record': 'Llega a ' + m.w + ' días seguidos.',
      'g-impecable': 'Haz ' + q + ' los ' + len + ' días.', 'u-primera': 'Anota ' + fmt(m.w, m.u) + ' o más en un día.',
      'u-sesion': 'Un día con ' + fmt(m.w, m.u) + ' o más.', 'u-semana': 'Suma ' + fmt(m.w, m.u) + ' en ' + len + ' días.',
      'u-record': 'Suma ' + fmt(m.w, m.u) + ' en ' + len + ' días.', 'h-meta': 'Completa tu meta de hoy en ' + q + '.',
      'h-extra': 'Llega a ' + m.q + ' en ' + q + ' ' + m.w + ' de ' + len + ' días.', 'n-registro': 'Anota tus noches: ' + m.w + ' de ' + len + '.',
      'n-completo': 'Duerme 7 h o más ' + m.w + ' de ' + len + ' noches.'
    }[m.t] || '';
    return { name: name, text: text, habit: h, kind: m.k, why: why(m, unit, goal), src: source(m, unit, goal) };
  };

  /** Por qué esta misión encaja con el hábito, con los datos que la generaron (b, y, j). */
  function why(m, unit, goal) {
    var out = [], t = tpl(m.t) || {};
    if (m.y === 'mark') out.push('Te deja en tu próxima meta de racha (' + days(m.w) + ').');
    else if (t.type === 'record') out.push('Tu mejor racha es de ' + days(m.b || m.w - 1) + '.');
    else if (m.y === 'freq' && m.b) out.push('Los últimos 30 días lo hiciste unos ' + days(m.b) + ' por semana.');
    else if ((t.type === 'sessions' || t.type === 'pair' || t.type === 'session' || t.type === 'more') && m.b) out.push('Tu sesión habitual: ' + fmt(m.b, unit) + '.');
    else if (t.type === 'best' && m.b) out.push('Tu mejor día reciente: ' + fmt(m.b, unit) + '.');
    else if (t.type === 'total' && m.b) out.push('Los últimos 7 días sumaste ' + fmt(m.b, unit) + '.');
    else if (t.type === 'session') out.push('Aún no hay tiempo anotado: con lo que anotes, las próximas se ajustan a ti.');
    else if (t.type === 'comeback') out.push('Retomar cuenta más que la cantidad.');
    else if (t.req === 'bed') out.push('Es la hora que dice tu hábito.');
    else if (t.type === 'goal' || (t.type === 'today' && goal > 1)) out.push('Es la meta diaria que pusiste (' + goal + ').');
    if (m.j < 0) out.push('Más accesible porque el último reto no salió.');
    else if (m.j > 0) out.push('Un poco más porque vienes cumpliendo.');
    return out.join(' ');
  }

  /** Con qué dato se comprueba. Las de marca lo dicen: no miden cuánto hiciste. */
  function source(m, unit, goal) {
    var t = tpl(m.t) || {};
    if (t.measure === 'bedBy') return 'Se comprueba con la hora de «Me acuesto».';
    if (t.req === 'log' || /^n-/.test(m.t)) return 'Se comprueba con tu registro de sueño.';
    if (t.req === 'dur') return 'Se comprueba con las horas de tu registro de sueño.';
    if (unit === 'min' && t.measure !== 'days' && t.measure !== 'streak') return 'Se comprueba con los minutos que anotas (⏱).';
    if (unit === 'pag' && t.measure !== 'days' && t.measure !== 'streak') return 'Se comprueba con las páginas que anotas (📖).';
    if (goal > 1) return 'Se comprueba con tu contador: el día cuenta al llegar a ' + goal + '.';
    return 'Se basa en tus marcas: no mide cuánto hiciste.';
  }

  /** «hoy», «mañana» o «quedan N días». */
  function left(to, today) {
    var n = F.daysBetween(today, to);
    return n <= 0 ? 'termina hoy' : n === 1 ? 'termina mañana' : 'quedan ' + (n + 1) + ' días';
  }

  /** Misiones que se ven hoy: diarias de hoy, el desafío en curso de cada hábito y los cumplidos hoy. */
  F.missionsToday = function (state) {
    var today = F.todayKey(), daily = [], cont = [], done = [];
    F.activeHabits(state, today).forEach(function (a) {
      var e = F.epochOf(state, a, today), list = missionsOf(state, a, e);
      list.forEach(function (m) { if (m.k === 'd' && (m.d === today || (!m.done && m.d < today && m.to >= today))) daily.push(m.id); });
      var pend = list.filter(function (m) { return m.k === 'c' && !m.done && m.d <= today && m.to >= today; }).pop();
      if (pend) cont.push(pend.id);
      list.forEach(function (m) { if (m.k === 'c' && m.done === today) done.push(m.id); });
    });
    return daily.concat(cont, done.filter(function (id) { return cont.indexOf(id) === -1; }));
  };

  /** Tiempo que queda, corto, junto al nombre del hábito. */
  function short(m, today) {
    if (m.k === 'd') return m.to > m.d ? (m.d === today ? ' · esta noche' : ' · anota «Me levanto»') : '';
    var n = F.daysBetween(today, m.to);
    return n <= 0 ? ' · último día' : ' · ' + (n + 1) + ' días';
  }

  function row(state, id, ui, today) {
    var m = full(id, state.missions[id]), a = F.getAction(state, m.a), tx = F.missionText(state, id), pr = F.missionProgress(state, id);
    var have = Math.min(pr.have, m.w), unit = m.u;
    var byDays = (tpl(m.t) || {}).measure === 'qdays' && (unit === 'min' || unit === 'pag'); // cuenta días, no minutos ni páginas
    var num = m.done ? '✓' : byDays ? have + '/' + m.w + ' días' : unit === 'min' ? (m.w < 60 ? have + '/' + m.w + ' min' : F.formatMinutes(have, true) + '/' + F.formatMinutes(m.w, true))
      : have + '/' + m.w + (unit === 'pag' ? ' pág' : '');
    var exp = ui.missionOpen === id, stage = F.MISSION_STAGES[(m.s || 1) - 1];
    // Continuidad: una marca por día de la ventana (las hechas, rellenas) en lugar de la barra.
    var len = F.daysBetween(m.d, m.to) + 1;
    var bar = m.k === 'c' && m.w <= 8 && !unit
      ? '<span class="ms-pips" aria-hidden="true">' + Array.apply(null, Array(m.w)).map(function (_, i) { return '<i' + (i < have || m.done ? ' class="on"' : '') + '></i>'; }).join('') + '</span>'
      : '<span class="ms-bar" aria-hidden="true"><span style="width:' + (m.done ? 100 : pr.pct) + '%"></span></span>';
    return '<li class="ms ms-' + m.k + (m.done ? ' done' : '') + (ui.missionJust === id ? ' just' : '') + '" data-mid="' + esc(id) + '" style="--c:' + a.color + '">' +
      '<button type="button" class="ms-row" data-mission="' + esc(id) + '" aria-expanded="' + exp + '">' +
        '<i class="ms-dot" aria-hidden="true"></i>' +
        '<span class="ms-name"><b>' + esc(tx.name) + '</b><small>' + esc(tx.habit) + (m.done ? '' : short(m, today)) + '</small></span>' +
        '<span class="ms-num">' + num + '</span>' +
        '<span class="ms-xp">+' + F.missionXp(m) + ' XP</span>' +
      '</button>' + bar +
      (exp ? '<div class="ms-more"><p>' + esc(tx.text) + '</p><p class="ms-meta">' +
        (m.done ? 'Cumplida' : m.k === 'd' ? (m.to > m.d ? (m.d === today ? 'Esta noche' : 'Se comprueba hoy') : 'Solo hoy') : left(m.to, today) + ' · ' + days(len)) + ' · ' + esc(F.MISSION_TIER[m.r] || '') + ' · etapa ' + esc(stage ? stage.name : '') + '</p>' +
        (tx.why ? '<p class="ms-why">' + esc(tx.why) + '</p>' : '') + '<p class="ms-src">' + esc(tx.src) + '</p></div>' : '') +
    '</li>';
  }

  F.renderMissions = function (state, ui) {
    var box = document.getElementById('missions');
    if (!box) return;
    var today = F.todayKey();
    var ids = ui.selected === today ? F.missionsToday(state) : [];
    box.hidden = !ids.length;
    if (!ids.length) { box.innerHTML = ''; return; }
    var open = ui.missionsOpen !== false, pending = 0;
    var daily = [], cont = [];
    ids.forEach(function (id) {
      var m = state.missions[id];
      if (!m.done) pending++;
      (kindOf(id, m) === 'd' ? daily : cont).push(row(state, id, ui, today));
    });
    var tot = F.missionTotals(state);
    box.innerHTML =
      '<button type="button" class="ms-head" data-missions="toggle" aria-expanded="' + open + '" aria-controls="msList">' +
        '<span>Misiones de hoy</span>' +
        '<small>' + (pending ? pending + (pending === 1 ? ' pendiente' : ' pendientes') : 'todas cumplidas') + '</small>' +
        '<i class="ms-chev" aria-hidden="true">' + (open ? '▾' : '▸') + '</i>' +
      '</button>' +
      (open ? '<div id="msList">' +
        (daily.length ? '<p class="ms-sub">Para hoy</p><ul class="ms-list">' + daily.join('') + '</ul>' : '') +
        (cont.length ? '<p class="ms-sub">Continuidad <small>varios días</small></p><ul class="ms-list">' + cont.join('') + '</ul>' : '') +
        '</div>' +
        (tot.done ? '<p class="ms-foot">' + tot.done + (tot.done === 1 ? ' misión cumplida' : ' misiones cumplidas') + ' · +' + tot.xp + ' XP en total</p>' : '') : '');
  };
})(window.FIVE);
