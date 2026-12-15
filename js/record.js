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
