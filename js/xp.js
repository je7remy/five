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
   * Única fuente de verdad de la XP. Cada acción hecha da XP_PER_COMPLETION (o XP_PER_MINIMAL si
   * fue lo mínimo) salvo que se marcara tarde; un día completo da su bono si ninguna de las cinco
   * se marcó tarde. Hitos y objetivos suman aparte.
   */
  F.computeXp = function (state) {
    var xp = 0;
    Object.keys(state.days).forEach(function (k) {
      var anyLate = false;
      for (var id in state.days[k]) {
        if (F.isLate(state, id, k)) { anyLate = true; continue; }
        xp += F.isMinimal(state, id, k) ? F.XP_PER_MINIMAL : F.XP_PER_COMPLETION;
      }
      if (!anyLate && F.isPerfect(state, k)) xp += F.XP_PER_PERFECT_DAY;
    });
    return xp + state.milestones.length * F.XP_PER_MILESTONE + state.objectives.length * F.XP_PER_OBJECTIVE;
  };
})(window.FIVE);
