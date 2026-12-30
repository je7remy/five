/**
 * dates.js — Fechas locales del dispositivo en formato 'YYYY-MM-DD'.
 * Nunca se usa toISOString(): esa función trabaja en UTC y desplazaría el día.
 */
(function (F) {
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // ── Horas: se guardan como 'HH:MM' (24 h) y se muestran siempre en formato de 12 horas ──
  /** 'HH:MM' → { h: 1–12, m: 'MM', pm }. */
  F.timeParts = function (t) {
    var h = +t.slice(0, 2);
    return { h: h % 12 || 12, m: t.slice(3, 5), pm: h >= 12 };
  };
  /** Hora de 1 a 12, minutos y tarde/mañana → 'HH:MM'. */
  F.timeFrom = function (h, m, pm) { return pad(+h % 12 + (pm ? 12 : 0)) + ':' + pad(+m); };
  /** '15:05' → «3:05 p. m.» (con espacios duros, para que no se parta). */
  F.formatTime = function (t) {
    if (!/^\d\d:\d\d/.test(t || '')) return '';
    var p = F.timeParts(t);
    return p.h + ':' + p.m + '\u00a0' + (p.pm ? 'p.' : 'a.') + '\u00a0m.';
  };
  /** Con artículo: «las 3:05 p. m.», «la 1:00 a. m.». */
  F.formatTimeThe = function (t) { return (F.timeParts(t).h === 1 ? 'la ' : 'las ') + F.formatTime(t); };
  /** 'HH:MM' local de un instante (ms). */
  F.timeOf = function (ms) { var d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };

  F.dateKey = function (d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  };

  F.parseKey = function (key) {
    var p = key.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]); // medianoche local
  };

  F.todayKey = function () { return F.dateKey(new Date()); };

  F.addDays = function (key, n) {
    var d = F.parseKey(key);
    d.setDate(d.getDate() + n);
    return F.dateKey(d);
  };

  /**
   * Número de día de una fecha 'YYYY-MM-DD' (días desde 1970). Se calcula en UTC, así que los
   * cambios de hora no lo afectan, y se recuerda: las rachas lo piden miles de veces por toque.
   */
  var dayNums = {}, dayCount = 0;
  function dayNum(key) {
    var n = dayNums[key];
    if (n === undefined) {
      if (++dayCount > 20000) { dayNums = {}; dayCount = 1; }
      n = dayNums[key] = Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) / 86400000;
    }
    return n;
  }

  /** Días de `a` a `b` (b − a). */
  F.daysBetween = function (a, b) {
    return dayNum(b) - dayNum(a);
  };

  F.MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
    'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  F.WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

  F.longDate = function (key) {
    var d = F.parseKey(key);
    return F.WEEKDAYS[d.getDay()] + ' ' + d.getDate() + ' de ' + F.MONTHS[d.getMonth()];
  };
})(window.FIVE);
