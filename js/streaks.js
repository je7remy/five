/**
 * streaks.js — Cálculo de continuidad por acción e hitos de 21 días.
 * La racha perdona huecos cortos (F.GRACE_DAYS, F.GRACE_COOLDOWN en definitions.js).
 */
(function (F) {
  /**
   * ¿Sigue la racha de `prev` (último día hecho) a `key` (siguiente día hecho)?
   * Devuelve 'next' (día siguiente), 'grace' (hubo un hueco perdonado) o null (se corta).
   * `lastGrace`: último día en que se perdonó un hueco dentro de esta racha.
   * Nunca cruza el cambio de un hábito por otro en el mismo hueco.
   */
  F.linkStep = function (state, actionId, prev, key, lastGrace, epochChecked) {
    if (!prev || (!epochChecked && !F.sameEpoch(state, actionId, prev, key))) return null;
    var missed = F.daysBetween(prev, key) - 1;
    if (missed === 0) return 'next';
    if (missed < 1 || missed > F.GRACE_DAYS) return null;
    if (lastGrace && F.daysBetween(lastGrace, key) < F.GRACE_COOLDOWN) return null;
    return 'grace';
  };

  /**
   * Recorre los días hechos de una acción en orden y llama a `each(key, run, step)` con la
   * racha que termina en cada uno. `upTo` (opcional): solo hasta esa fecha incluida.
   * Devuelve el estado final: { run, last, lastGrace, step }.
   * Es la única definición de «racha»: la usan la tarjeta, los hitos, los logros y las maestrías.
   */
  F.eachRun = function (state, actionId, each, upTo) {
    var run = 0, prev = null, lastGrace = null, step = null;
    // Fechas en que empezó un hábito nuevo en este hueco: se calculan una vez (antes, en cada paso),
    // porque esta función se llama muchas veces en cada toque y con años de historial pesaba.
    var starts = F.getAction(state, actionId).names.filter(function (n) { return n.fresh; }).map(function (n) { return n.from; });
    function sameEpoch(a, b) {
      for (var i = 0; i < starts.length; i++) if (starts[i] > a && starts[i] <= b) return false;
      return true;
    }
    Object.keys(state.days).sort().forEach(function (key) {
      if ((upTo && key > upTo) || !state.days[key][actionId]) return;
      step = !prev || !sameEpoch(prev, key) ? null : F.linkStep(state, actionId, prev, key, lastGrace, true);
      if (step === 'grace') lastGrace = key;
      if (step) run++; else { run = 1; lastGrace = null; }
      if (each) each(key, run, step, prev);
      prev = key;
    });
    return { run: run, last: prev, lastGrace: lastGrace, step: step };
  };

  /** Racha que termina exactamente en `key` (0 si ese día no está hecho). */
  F.streakEndingAt = function (state, actionId, key) {
    if (!F.isDone(state, actionId, key)) return 0;
    return F.eachRun(state, actionId, null, key).run;
  };

  /**
   * Racha visible para una fecha, con detalle: { n, alive, grace }.
   * - Día hecho: la racha que termina en él (`grace`: ese día salvó un hueco perdonado).
   * - Hoy sin marcar: si marcarlo continuaría la racha, sigue viva (`alive`); `grace` indica
   *   que ayer (o los días perdonables) se quedó sin marcar y hoy la salva.
   */
  F.streakInfo = function (state, actionId, key) {
    if (F.isDone(state, actionId, key)) {
      var c = F.eachRun(state, actionId, null, key);
      return { n: c.run, alive: true, grace: c.step === 'grace' };
    }
    if (key !== F.todayKey()) return { n: 0, alive: false, grace: false };
    var before = F.eachRun(state, actionId, null, F.addDays(key, -1));
    var step = F.linkStep(state, actionId, before.last, key, before.lastGrace);
    if (!step) return { n: 0, alive: false, grace: false };
    return { n: before.run, alive: true, grace: step === 'grace' };
  };

  F.streakFor = function (state, actionId, key) {
    return F.streakInfo(state, actionId, key).n;
  };

  /** Días hechos en total por el hábito que ocupa el hueco en esa fecha (desde que empezó), hasta ella. */
  F.totalDays = function (state, actionId, key) {
    var start = F.epochOf(state, actionId, key), n = 0;
    for (var k in state.days) if (k >= start && k <= key && state.days[k][actionId]) n++;
    return n;
  };

  /**
   * Recorre el historial y registra un hito cada vez que una racha llega a
   * MILESTONE_DAYS. Los hitos ya guardados nunca se borran (son permanentes),
   * y no se duplican. Devuelve los hitos nuevos.
   */
  F.detectMilestones = function (state) {
    var added = [];
    state.actions.forEach(function (a) {
      F.eachRun(state, a.id, function (key, run) {
        if (run !== F.MILESTONE_DAYS) return;
        // Una racha nueva de verdad necesita un corte y otros 21 días: nunca hay dos hitos de la misma
        // acción a menos de MILESTONE_DAYS días. Así desmarcar y volver a marcar no repite el hito.
        var exists = state.milestones.some(function (m) {
          return m.action === a.id && Math.abs(F.daysBetween(m.date, key)) < F.MILESTONE_DAYS;
        });
        if (!exists) {
          var m = { action: a.id, date: key, days: F.MILESTONE_DAYS, name: F.nameOn(state, a.id, key) };
          state.milestones.push(m);
          added.push(m);
        }
      });
    });
    state.milestones.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
    F.lastRecords = F.detectRecords(state); // maestrías de 66/100/200/365 (para la celebración)
    return added;
  };

  /**
   * Registra para siempre cada racha que llega a 66, 100, 200 o 365 días (F.MASTERY_STAGES).
   * Igual que los hitos: nunca se borran ni se repiten (dos registros iguales de la misma acción
   * necesitan al menos esa cantidad de días entre ellos). Devuelve los nuevos.
   */
  F.detectRecords = function (state) {
    var added = [];
    if (!state.records) state.records = [];
    state.actions.forEach(function (a) {
      F.eachRun(state, a.id, function (key, run) {
        if (F.MASTERY_STAGES.indexOf(run) === -1) return;
        var exists = state.records.some(function (r) {
          return r.action === a.id && r.days === run && Math.abs(F.daysBetween(r.date, key)) < run;
        });
        if (exists) return;
        var r = { action: a.id, date: key, days: run, name: F.nameOn(state, a.id, key) };
        state.records.push(r);
        added.push(r);
      });
    });
    state.records.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
    return added;
  };

  /** ¿El hábito vigente en esa fecha había alcanzado algún hito en (o antes de) ella? */
  F.hasMilestone = function (state, actionId, key) {
    var start = F.epochOf(state, actionId, key);
    return state.milestones.some(function (m) { return m.action === actionId && m.date <= key && m.date >= start; });
  };
})(window.FIVE);
