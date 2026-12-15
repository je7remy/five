/**
 * xp.js — Experiencia acumulada.
 * Se calcula siempre a partir del historial, así nunca se duplica al recargar
 * y desmarcar un error devuelve la experiencia correspondiente.
 */
(function (F) {
  F.totalCompletions = function (state) {
    return Object.keys(state.days).reduce(function (sum, k) { return sum + F.countDone(state, k); }, 0);
  };

  F.computeXp = function (state) {
    return F.totalCompletions(state) * F.XP_PER_COMPLETION -
      F.minimalCount(state) * (F.XP_PER_COMPLETION - F.XP_PER_MINIMAL) +
      F.perfectDays(state) * F.XP_PER_PERFECT_DAY +
      state.milestones.length * F.XP_PER_MILESTONE +
      state.objectives.length * F.XP_PER_OBJECTIVE;
  };
})(window.FIVE);
