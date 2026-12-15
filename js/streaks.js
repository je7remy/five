/**
 * streaks.js — Cálculo de continuidad por acción e hitos de 21 días.
 */
(function (F) {
  /** Días consecutivos completados que terminan exactamente en `key`. */
  F.streakEndingAt = function (state, actionId, key) {
    var n = 0, start = F.epochOf(state, actionId, key); // la racha no cruza el cambio de hábito
    while (key >= start && F.isDone(state, actionId, key)) { n++; key = F.addDays(key, -1); }
    return n;
  };

  /**
   * Racha visible para una fecha. Si la fecha es hoy y aún no se marcó,
   * la racha de ayer sigue viva: el día no ha terminado.
   */
  F.streakFor = function (state, actionId, key) {
    if (F.isDone(state, actionId, key)) return F.streakEndingAt(state, actionId, key);
    var prev = F.addDays(key, -1);
    // Si hoy empezó un hábito nuevo en este hueco, la racha de ayer era del anterior.
    if (key === F.todayKey() && F.sameEpoch(state, actionId, prev, key)) return F.streakEndingAt(state, actionId, prev);
    return 0;
  };

  /**
   * Recorre el historial y registra un hito cada vez que una racha llega a
   * MILESTONE_DAYS. Los hitos ya guardados nunca se borran (son permanentes),
   * y no se duplican. Devuelve los hitos nuevos.
   */
  F.detectMilestones = function (state) {
    var added = [];
    var dates = Object.keys(state.days).sort();
    state.actions.forEach(function (a) {
      var run = 0, prev = null;
      dates.forEach(function (key) {
        if (!state.days[key][a.id]) return;
        run = (prev && F.addDays(prev, 1) === key && F.sameEpoch(state, a.id, prev, key)) ? run + 1 : 1;
        prev = key;
        if (run !== F.MILESTONE_DAYS) return;
        var exists = state.milestones.some(function (m) { return m.action === a.id && m.date === key; });
        if (!exists) {
          var m = { action: a.id, date: key, days: F.MILESTONE_DAYS, name: F.nameOn(state, a.id, key) };
          state.milestones.push(m);
          added.push(m);
        }
      });
    });
    state.milestones.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
    return added;
  };

  /** ¿El hábito vigente en esa fecha había alcanzado algún hito en (o antes de) ella? */
  F.hasMilestone = function (state, actionId, key) {
    var start = F.epochOf(state, actionId, key);
    return state.milestones.some(function (m) { return m.action === actionId && m.date <= key && m.date >= start; });
  };
})(window.FIVE);
