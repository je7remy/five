/**
 * sleep.js — Descanso: marcar «Me acuesto» y «Me levanto» (o anotar las horas) para saber cuánto
 * se durmió cada noche.
 *
 * Estructura (dentro del estado, ver storage.js):
 *   sleep: {
 *     nights: { 'YYYY-MM-DD': { bed: 'HH:MM', wake: 'HH:MM', at } },  // clave = día en que te levantas
 *     open: { bed: ms, at }                                            // «Me acuesto» sin «Me levanto» aún (bed 0 = nada)
 *   }
 * Una noche borrada queda como { at, off: true } para que la nube no la resucite (ver merge.js).
 *
 * Valoración: las guías de salud de adultos (p. ej. la American Academy of Sleep Medicine y los CDC)
 * recomiendan dormir 7 horas o más. La app solo orienta; no es una evaluación médica.
 */
(function (F) {
  F.SLEEP_GOOD = 7 * 60;      // minutos: desde aquí, «bien»
  F.SLEEP_SHORT = 6 * 60;     // por debajo, «poco»
  F.SLEEP_LONG = 10 * 60;     // por encima, «largo»
  F.SLEEP_MAX_OPEN = 20 * 60; // minutos: un «Me acuesto» más antiguo se da por olvidado

  /** Palabras que delatan un hábito de ejercicio (los hábitos se pueden cambiar por otros). */
  var EXERCISE = /ejercicio|gimnasio|gym|entren|correr|corr[eí]|deporte|camin|pesas|yoga|nadar|nataci|bici|ciclis|fútbol|futbol|crossfit|calistenia|cardio|flexiones|pasos/i;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ms) { var d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function valid(t) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(t || ''); }
  function mins(t) { return +t.slice(0, 2) * 60 + +t.slice(3, 5); }

  F.normalizeSleep = function (s) {
    var z = s.sleep;
    if (!z || typeof z !== 'object' || Array.isArray(z)) z = s.sleep = {};
    if (!z.nights || typeof z.nights !== 'object' || Array.isArray(z.nights)) z.nights = {};
    if (!z.open || typeof z.open !== 'object' || typeof z.open.bed !== 'number') z.open = { bed: 0, at: 0 };
  };

  /** Minutos dormidos entre dos horas 'HH:MM' (cruza la medianoche si hace falta). */
  F.sleepSpan = function (bed, wake) {
    if (!valid(bed) || !valid(wake)) return 0;
    var d = mins(wake) - mins(bed);
    return d <= 0 ? d + 1440 : d;
  };

  /** La noche que termina ese día, o null. */
  F.sleepOf = function (state, key) {
    var n = state.sleep && state.sleep.nights[key];
    return n && !n.off && valid(n.bed) && valid(n.wake) ? n : null;
  };

  F.sleepMinutes = function (state, key) {
    var n = F.sleepOf(state, key);
    return n ? F.sleepSpan(n.bed, n.wake) : 0;
  };

  /** Hora de «Me acuesto» pendiente (ms) o 0. Pasadas F.SLEEP_MAX_OPEN se da por olvidada. */
  F.sleepOpen = function (state, now) {
    var o = state.sleep && state.sleep.open;
    if (!o || !o.bed) return 0;
    var age = ((now || Date.now()) - o.bed) / 60000;
    return age >= 0 && age <= F.SLEEP_MAX_OPEN ? o.bed : 0;
  };

  F.sleepBed = function (state, now) {
    now = now || Date.now();
    state.sleep.open = { bed: now, at: now };
  };

  /** Deshace un «Me acuesto» marcado por error. */
  F.sleepCancel = function (state, now) {
    state.sleep.open = { bed: 0, at: now || Date.now() };
  };

  /**
   * «Me levanto»: guarda la noche en el día de hoy con las dos horas. Devuelve la clave del día,
   * o null si no había un «Me acuesto» reciente (entonces hay que anotar las horas a mano).
   */
  F.sleepWake = function (state, now) {
    now = now || Date.now();
    var bed = F.sleepOpen(state, now);
    state.sleep.open = { bed: 0, at: now };
    if (!bed || now - bed < 60000) return null;
    var key = F.dateKey(new Date(now));
    state.sleep.nights[key] = { bed: hm(bed), wake: hm(now), at: now };
    return key;
  };

  /** Anota o corrige las horas de la noche que termina en `key`. */
  F.sleepSet = function (state, key, bed, wake, now) {
    if (!valid(bed) || !valid(wake) || bed === wake) return false;
    state.sleep.nights[key] = { bed: bed, wake: wake, at: now || Date.now() };
    return true;
  };

  F.sleepClear = function (state, key, now) {
    if (!state.sleep.nights[key]) return;
    state.sleep.nights[key] = { off: true, at: now || Date.now() };
  };

  /** Media de las noches anotadas en los `days` días que terminan en `key`. */
  F.sleepAverage = function (state, key, days) {
    var total = 0, n = 0;
    for (var i = 0; i < days; i++) {
      var m = F.sleepMinutes(state, F.addDays(key, -i));
      if (m) { total += m; n++; }
    }
    return { avg: n ? Math.round(total / n) : 0, nights: n };
  };

  /** 'poco' | 'justo' | 'bien' | 'largo' según los minutos dormidos. */
  F.sleepLevel = function (m) {
    if (m < F.SLEEP_SHORT) return 'poco';
    if (m < F.SLEEP_GOOD) return 'justo';
    if (m > F.SLEEP_LONG) return 'largo';
    return 'bien';
  };
  F.SLEEP_WORDS = { poco: 'poco', justo: 'algo corto', bien: 'bien', largo: 'largo' };

  F.formatSleep = function (m) {
    var h = Math.floor(m / 60), r = m % 60;
    return h + ' h' + (r ? ' ' + pad(r) : '');
  };

  /** ¿Alguno de los cinco hábitos de ese día es de ejercicio? Devuelve su id o ''. */
  F.exerciseId = function (state, key) {
    for (var i = 0; i < F.ACTIONS_DEF.length; i++) {
      var id = F.ACTIONS_DEF[i].id;
      if (EXERCISE.test(F.nameOn(state, id, key) || '')) return id;
    }
    return '';
  };

  /**
   * Consejo suave para quien tiene un hábito de ejercicio y ha dormido poco, o ''.
   * Se basa en la última noche y, si hay al menos 3 noches anotadas, en la media de 7 días.
   */
  F.sleepHint = function (state, key) {
    if (!F.exerciseId(state, key)) return '';
    var last = F.sleepMinutes(state, key);
    if (last && last < F.SLEEP_SHORT) return 'Dormiste poco: el cuerpo se recupera mientras duermes. Si entrenas hoy, mejor algo suave.';
    var week = F.sleepAverage(state, key, 7);
    if (week.nights >= 3 && week.avg < F.SLEEP_GOOD) return 'Esta semana duermes menos de 7 h de media. El descanso también es parte del entrenamiento.';
    return '';
  };
})(window.FIVE);
