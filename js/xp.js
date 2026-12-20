/**
 * xp.js — Experiencia acumulada.
 * Se calcula siempre a partir del historial, así nunca se duplica al recargar
 * y desmarcar un error devuelve la experiencia correspondiente.
 */
(function (F) {
  F.totalCompletions = function (state) {
    return Object.keys(state.days).reduce(function (sum, k) { return sum + F.countDone(state, k); }, 0);
  };

  /**
   * Única fuente de verdad de la XP, día por día: { 'YYYY-MM-DD': xp ganada ese día }.
   * Cada acción hecha da XP_PER_COMPLETION (o XP_PER_MINIMAL si fue lo mínimo) salvo que se
   * marcara tarde; un día completo da su bono si ninguna de las cinco se marcó tarde. Cada hito
   * suma en su fecha y cada objetivo conseguido en la fecha en que se cerró.
   * Sirve para la XP total (computeXp), el historial de niveles y la evolución de la XP.
   */
  F.xpByDay = function (state, noChallenges) {
    var out = {};
    function add(k, n) { if (n) out[k] = (out[k] || 0) + n; }
    Object.keys(state.days).forEach(function (k) {
      var anyLate = false, xp = 0;
      for (var id in state.days[k]) {
        if (F.isLate(state, id, k)) { anyLate = true; continue; }
        xp += F.isMinimal(state, id, k) ? F.XP_PER_MINIMAL : F.XP_PER_COMPLETION;
      }
      if (!anyLate && F.isPerfect(state, k)) xp += F.XP_PER_PERFECT_DAY;
      add(k, xp);
    });
    state.milestones.forEach(function (m) { add(m.date, F.XP_PER_MILESTONE); });
    state.objectives.forEach(function (o) { add(o.to, F.XP_PER_OBJECTIVE); });
    (state.records || []).forEach(function (r) { add(r.date, F.RECORD_XP[r.days] || 0); });
    // Desafíos cumplidos: XP pequeña, una sola vez por desafío y periodo (ver challenges.js).
    if (!noChallenges) for (var c in state.challenges || {}) {
      var ch = state.challenges[c];
      if (ch && ch.done && F.challengeXp) add(ch.done, F.challengeXp(c));
    }
    // Misiones dinámicas cumplidas: su XP en la fecha en que se cumplieron (ver missions.js).
    // Viene del estado, no de un contador: cumplirla, deshacerla y volver a cumplirla no la repite.
    if (F.missionXp) for (var mi in state.missions || {}) {
      var ms = state.missions[mi];
      if (ms && ms.done) add(ms.done, F.missionXp(ms));
    }
    return out;
  };

  F.computeXp = function (state) {
    var by = F.xpByDay(state), sum = 0;
    for (var k in by) sum += by[k];
    return sum;
  };
})(window.FIVE);
