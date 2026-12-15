/**
 * levels.js — Niveles y marcas de continuidad.
 *
 * Todo se deriva de la XP y del historial: no se guarda nada nuevo, así que
 * los datos existentes (y la copia en la nube) no cambian de forma.
 */
(function (F) {
  /**
   * XP necesaria para pasar del nivel n al n+1: 100, 150, 200, 250…
   * Al principio se sube rápido (un par de días); después, más despacio.
   */
  function stepFor(n) { return 100 + 50 * (n - 1); }

  /** { level, into, need, pct, floor } a partir de la XP total. */
  F.levelInfo = function (xp) {
    var level = 1, floor = 0;
    while (xp >= floor + stepFor(level)) { floor += stepFor(level); level++; }
    var need = stepFor(level), into = xp - floor;
    return { level: level, into: into, need: need, pct: Math.min(100, into / need * 100), floor: floor };
  };

  /**
   * Marcas de una racha. 21 es el hito simbólico de «hábito formado»;
   * las demás solo sirven para reconocer el avance y dar la siguiente meta.
   */
  F.STREAK_MARKS = [3, 7, 14, 21, 30, 50, 66, 100, 150, 200, 365, 500, 730, 1000];

  F.MARK_TEXT = {
    3: 'Ya hay un comienzo.',
    7: 'Una semana entera.',
    14: 'Dos semanas.',
    21: '21 días seguidos: hábito formado ✦ Una meta simbólica; lo que cuenta es seguir.',
    30: 'Un mes sin fallar.',
    50: '50 días.',
    66: '66 días seguidos.',
    100: '100 días. Esto ya es parte de ti.',
    365: 'Un año entero.'
  };

  /** Próxima meta para una racha dada (la primera marca mayor que la racha). */
  F.nextMark = function (streak) {
    for (var i = 0; i < F.STREAK_MARKS.length; i++) if (F.STREAK_MARKS[i] > streak) return F.STREAK_MARKS[i];
    return Math.ceil((streak + 1) / 365) * 365;
  };

  /** Marca anterior (o 0), para dibujar el avance entre dos metas. */
  F.prevMark = function (streak) {
    var p = 0;
    for (var i = 0; i < F.STREAK_MARKS.length; i++) if (F.STREAK_MARKS[i] <= streak) p = F.STREAK_MARKS[i];
    return p;
  };

  F.isMark = function (streak) { return F.STREAK_MARKS.indexOf(streak) !== -1; };

  /** ¿El hábito está formado? Racha actual de 21+ o hito de 21 ya ganado. */
  F.isFormed = function (state, actionId, key) {
    return F.streakFor(state, actionId, key) >= F.MILESTONE_DAYS || F.hasMilestone(state, actionId, key);
  };

  /**
   * Mejor racha de una acción. Con `onlyCurrent`, solo la del hábito que ocupa ahora el hueco
   * (para el panel); sin él, la mejor de todos los hábitos que pasaron por ahí (para los logros).
   */
  F.bestStreak = function (state, actionId, onlyCurrent) {
    var best = 0, run = 0, prev = null;
    var from = onlyCurrent ? F.epochOf(state, actionId, F.todayKey()) : '';
    Object.keys(state.days).sort().forEach(function (key) {
      if (key < from || !state.days[key][actionId]) return;
      run = (prev && F.addDays(prev, 1) === key && F.sameEpoch(state, actionId, prev, key)) ? run + 1 : 1;
      prev = key;
      if (run > best) best = run;
    });
    return best;
  };

  /** Días con al menos una acción hecha. */
  F.activeDays = function (state) {
    return Object.keys(state.days).filter(function (k) { return F.countDone(state, k) > 0; }).length;
  };

  /** Días con las cinco acciones completadas. */
  F.perfectDays = function (state) {
    return Object.keys(state.days).filter(function (k) { return F.countDone(state, k) === F.ACTIONS_DEF.length; }).length;
  };
})(window.FIVE);
