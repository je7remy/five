/**
 * record.js — Registro diario y nombres de las acciones.
 * Un día se representa como { actionId: true }; marcar dos veces no duplica nada.
 * `stamps[fecha]` guarda cuándo se modificó ese día por última vez: sirve para
 * fusionar sin pérdidas los cambios hechos en distintos dispositivos.
 */
(function (F) {
  F.isDone = function (state, actionId, key) {
    var day = state.days[key];
    return !!(day && day[actionId]);
  };

  F.setDone = function (state, actionId, key, done) {
    var day = state.days[key] || {};
    if (done) day[actionId] = true; else delete day[actionId];
    if (Object.keys(day).length) state.days[key] = day; else delete state.days[key];
    state.stamps[key] = Date.now();
  };

  // ── Acciones de varias veces al día (agua: vasos) ────────
  /** Veces al día que pide la acción (1 = un solo toque). */
  F.goalOf = function (state, actionId) {
    var g = state.goals[actionId];
    if (g && g.n >= 1) return g.n;
    var def = F.ACTIONS_DEF.filter(function (d) { return d.id === actionId; })[0];
    return (def && def.goal) || 1;
  };

  /**
   * Veces hechas ese día. `days` manda: si está completada cuenta al menos la meta;
   * si no lo está, nunca la alcanza (por si otro dispositivo la desmarcó).
   */
  F.countOf = function (state, actionId, key) {
    var c = (state.counts[key] && state.counts[key][actionId]) || 0;
    var goal = F.goalOf(state, actionId);
    return F.isDone(state, actionId, key) ? Math.max(c, goal) : Math.min(c, goal - 1);
  };

  /** Suma o resta una vez. Al llegar a la meta la acción queda completada; al bajar, deja de estarlo. */
  F.addCount = function (state, actionId, key, delta) {
    var goal = F.goalOf(state, actionId);
    var n = Math.max(0, Math.min(goal + 30, F.countOf(state, actionId, key) + delta));
    var day = state.counts[key] || {};
    if (n) day[actionId] = n; else delete day[actionId];
    if (Object.keys(day).length) state.counts[key] = day; else delete state.counts[key];
    F.setDone(state, actionId, key, n >= goal); // también actualiza la marca de tiempo del día
    return n;
  };

  /** Cambia la meta diaria desde hoy; el día de hoy se recalcula con lo que lleva. */
  F.setGoal = function (state, actionId, n) {
    n = Math.max(1, Math.min(F.MAX_GOAL, Math.round(n)));
    if (F.goalOf(state, actionId) === n) return false;
    var today = F.todayKey();
    var had = F.countOf(state, actionId, today);
    state.goals[actionId] = { n: n, at: Date.now() };
    if (had) {
      var day = state.counts[today] || {};
      day[actionId] = had;
      state.counts[today] = day;
      F.setDone(state, actionId, today, had >= n);
    }
    return true;
  };

  // ── Recordatorios ────────────────────────────────────────
  F.reminderTimes = function (state, actionId) {
    return (state.reminders.items[actionId] || []).slice();
  };

  /** Guarda las horas de aviso de una acción ('HH:MM', ordenadas, sin repetir, máx. 8). */
  F.setReminderTimes = function (state, actionId, times) {
    var clean = times.filter(function (t, i) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(t) && times.indexOf(t) === i; })
      .sort().slice(0, 8);
    if (clean.join() === F.reminderTimes(state, actionId).join()) return false;
    if (clean.length) state.reminders.items[actionId] = clean; else delete state.reminders.items[actionId];
    state.reminders.at = Date.now();
    return true;
  };

  F.hasReminders = function (state) {
    return Object.keys(state.reminders.items).some(function (id) { return state.reminders.items[id].length; });
  };

  F.countDone = function (state, key) {
    var day = state.days[key];
    return day ? Object.keys(day).length : 0;
  };

  F.getAction = function (state, actionId) {
    return state.actions.filter(function (a) { return a.id === actionId; })[0];
  };

  /** Nombre vigente de la acción en una fecha dada. */
  F.nameOn = function (state, actionId, key) {
    var names = F.getAction(state, actionId).names;
    var current = names[0].name;
    for (var i = 0; i < names.length; i++) {
      if (names[i].from <= key) current = names[i].name; else break;
    }
    return current;
  };

  /** Renombra desde hoy en adelante; los días anteriores conservan su nombre. */
  F.rename = function (state, actionId, newName) {
    var names = F.getAction(state, actionId).names;
    var today = F.todayKey();
    var last = names[names.length - 1];
    if (last.name === newName) return false;
    if (last.from === today) { last.name = newName; last.at = Date.now(); }
    else names.push({ from: today, name: newName, at: Date.now() });
    return true;
  };

  /** Cambia el color de la acción (no afecta al historial). `colorAt` permite fusionar entre dispositivos. */
  F.setColor = function (state, actionId, color) {
    var a = F.getAction(state, actionId);
    if (a.color === color) return false;
    a.color = color;
    a.colorAt = Date.now();
    return true;
  };
})(window.FIVE);
