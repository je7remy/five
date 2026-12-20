/**
 * backup.js — «Descargar mis datos» e «Importar».
 *
 * El archivo es un JSON legible con todo el historial (la misma forma que 'five.v1'),
 * para que la persona tenga siempre su propia copia, sin depender de la nube.
 * Importar nunca borra: el archivo se combina con lo que ya hay usando la misma fusión
 * por día que la nube (en un día que está en ambos, gana el cambio más reciente).
 */
(function (F) {
  var FORMAT = 'constante.datos';

  function fileName() {
    return 'constante-datos-' + F.todayKey() + '.json';
  }

  /** Descarga el estado como archivo .json. */
  F.exportData = function (state) {
    var payload = { formato: FORMAT, version: 1, exportado: new Date().toISOString(), datos: state };
    var blob = new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = fileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  };

  /**
   * Lee el texto de un archivo exportado y devuelve el estado que contiene.
   * Acepta también un 'five.v1' suelto. Lanza un error con un mensaje claro si no sirve.
   */
  F.parseImport = function (text) {
    var obj;
    try { obj = JSON.parse(text); } catch (_) { throw new Error('El archivo no es un JSON válido.'); }
    var data = obj && obj.formato === FORMAT ? obj.datos : obj;
    if (!data || typeof data !== 'object' || data.v !== 1 || !data.days || typeof data.days !== 'object' || !Array.isArray(data.actions)) {
      throw new Error('Este archivo no parece una copia de Constante.');
    }
    return F.cleanImport(data);
  };

  // ── Limpieza de una copia importada ──────────────────────
  // Un archivo puede venir editado a mano o dañado. Antes de fusionarlo se queda solo con lo que
  // tiene la forma que la app escribe: así un dato raro no da XP, no rompe la pantalla ni se sube a
  // la nube. Lo que no se entiende se descarta del archivo; los datos que ya hay nunca se tocan.
  var DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
  function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function known(id) { return F.ACTIONS_DEF.some(function (d) { return d.id === id; }); }
  function num(n) { return typeof n === 'number' && isFinite(n) && n >= 0; }
  /** Un sello de tiempo en el futuro ganaría todas las fusiones siguientes: se limita a ahora. */
  function stamp(n) { return num(n) ? Math.min(n, Date.now()) : 0; }

  /** { fecha: { acción: valor } } con fechas válidas, acciones conocidas y valores aceptados por `ok`. */
  function perDay(src, ok, fix) {
    var out = {};
    if (!isObj(src)) return out;
    for (var k in src) {
      if (!DATE.test(k) || !isObj(src[k])) continue;
      var day = {};
      for (var id in src[k]) if (known(id) && ok(src[k][id])) day[id] = fix ? fix(src[k][id]) : src[k][id];
      if (Object.keys(day).length) out[k] = day;
    }
    return out;
  }
  function byAction(src, ok) {
    var out = {};
    if (!isObj(src)) return out;
    for (var id in src) if (known(id) && isObj(src[id]) && ok(src[id])) out[id] = src[id];
    return out;
  }
  function list(src, ok) { return Array.isArray(src) ? src.filter(function (x) { return isObj(x) && ok(x); }) : []; }

  F.cleanImport = function (d) {
    var out = {};
    for (var k in d) out[k] = d[k]; // campos de versiones futuras: se conservan
    out.days = perDay(d.days, function (v) { return !!v; }, function () { return true; });
    out.minimal = perDay(d.minimal, function (v) { return v === true; });
    out.late = perDay(d.late, function (v) { return v === true; });
    out.counts = perDay(d.counts, function (v) { return num(v); }, function (v) { return Math.min(Math.round(v), F.MAX_GOAL + 30); });
    out.minutes = perDay(d.minutes, function (v) { return num(v); }, function (v) { return Math.min(Math.round(v), F.MAX_MINUTES); });
    out.pages = perDay(d.pages, function (v) { return num(v); }, function (v) { return Math.min(Math.round(v), F.MAX_PAGES); });
    out.marks = perDay(d.marks, num, stamp);
    out.stamps = {};
    if (isObj(d.stamps)) for (var s in d.stamps) if (DATE.test(s) && num(d.stamps[s])) out.stamps[s] = stamp(d.stamps[s]);
    out.actions = list(d.actions, function (a) {
      if (!known(a.id) || !Array.isArray(a.names)) return false;
      a.names = a.names.filter(function (n) { return isObj(n) && typeof n.name === 'string' && (n.from === '' || DATE.test(n.from)); });
      a.names.forEach(function (n) { n.name = n.name.slice(0, 60); if ('at' in n) n.at = stamp(n.at); });
      if ('colorAt' in a) a.colorAt = stamp(a.colorAt);
      return a.names.length > 0;
    });
    out.goals = byAction(d.goals, function (g) { return num(g.n) && g.n >= 1 && g.n <= F.MAX_GOAL && Math.round(g.n) === g.n; });
    out.minis = byAction(d.minis, function (m) { return typeof m.text === 'string'; });
    out.companions = byAction(d.companions, function (c) { return typeof c.url === 'string'; });
    ['goals', 'minis', 'companions'].forEach(function (f) { for (var id in out[f]) out[f][id].at = stamp(out[f][id].at); });
    if (isObj(d.reminders) && isObj(d.reminders.items)) {
      var items = {};
      for (var id in d.reminders.items) {
        var t = d.reminders.items[id];
        if (known(id) && Array.isArray(t)) items[id] = t.filter(function (x) { return typeof x === 'string' && TIME.test(x); }).slice(0, 8);
      }
      out.reminders = { at: stamp(d.reminders.at), items: items };
      if (d.reminders.defaults) out.reminders.defaults = 1;
    } else delete out.reminders;
    function dated(x) { return known(x.action) && DATE.test(x.date || ''); }
    out.milestones = list(d.milestones, function (m) { return dated(m) && m.days === F.MILESTONE_DAYS; });
    out.records = list(d.records, function (r) { return dated(r) && F.MASTERY_STAGES.indexOf(r.days) !== -1; });
    out.objectives = list(d.objectives, function (o) { return known(o.action) && DATE.test(o.to || '') && typeof o.name === 'string'; });
    out.earned = {};
    if (isObj(d.earned)) for (var e in d.earned) if (typeof d.earned[e] === 'string' && DATE.test(d.earned[e])) out.earned[e] = d.earned[e];
    out.purchases = {};
    if (isObj(d.purchases)) for (var p in d.purchases) if (num(d.purchases[p])) out.purchases[p] = stamp(d.purchases[p]);
    out.refunds = {};
    if (isObj(d.refunds)) for (var rf in d.refunds) if (num(d.refunds[rf])) out.refunds[rf] = stamp(d.refunds[rf]);
    out.challenges = {};
    if (isObj(d.challenges)) for (var c in d.challenges) {
      var ch = d.challenges[c];
      if (isObj(ch) && num(ch.at) && DATE.test(ch.from || '') && (!ch.done || DATE.test(ch.done))) out.challenges[c] = ch;
    }
    // Misiones: solo con la forma que escribe la app (la XP sale de las cumplidas, así que nada inventado).
    out.missions = {};
    if (isObj(d.missions)) for (var mi in d.missions) {
      var ms = d.missions[mi], mp = mi.replace(/#d$/, '').split('@'); // '#d' = misión diaria
      var okId = (mp.length === 2 || (mp.length === 3 && DATE.test(mp[2]))) && known(mp[0]) && DATE.test(mp[1] || '');
      if (!okId || !isObj(ms) || typeof ms.t !== 'string' || !DATE.test(ms.to || '') || ms.to < mp[1]) continue;
      if ((ms.e || '') !== (mp[2] || '')) continue;
      if (!num(ms.w) || ms.w < 1 || ms.w > 100000 || [1, 2, 3, 4].indexOf(ms.r) === -1 || [1, 2, 3, 4].indexOf(ms.s) === -1) continue;
      if (ms.done && (!DATE.test(ms.done) || ms.done < mp[1] || ms.done > ms.to)) continue;
      ms.at = stamp(ms.at);
      if ('ch' in ms) ms.ch = stamp(ms.ch);
      out.missions[mi] = ms;
    }
    if (isObj(d.profile)) out.profile = d.profile; else delete out.profile; // normalizeProfile ya lo valida
    if (out.profile && 'at' in out.profile) out.profile.at = stamp(out.profile.at);
    if ('setup' in d && !num(d.setup)) delete out.setup;
    return out;
  };
})(window.FIVE);
