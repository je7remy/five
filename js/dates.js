/**
 * dates.js — Fechas locales del dispositivo en formato 'YYYY-MM-DD'.
 * Nunca se usa toISOString(): esa función trabaja en UTC y desplazaría el día.
 */
(function (F) {
  function pad(n) { return (n < 10 ? '0' : '') + n; }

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

  /** Días de `a` a `b` (b − a). Redondea para no fallar en los cambios de hora. */
  F.daysBetween = function (a, b) {
    return Math.round((F.parseKey(b) - F.parseKey(a)) / 86400000);
  };

  F.MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
    'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  F.WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

  F.longDate = function (key) {
    var d = F.parseKey(key);
    return F.WEEKDAYS[d.getDay()] + ' ' + d.getDate() + ' de ' + F.MONTHS[d.getMonth()];
  };
})(window.FIVE);
