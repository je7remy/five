/**
 * merge.js — Fusión de dos copias del estado (este dispositivo y la nube).
 *
 * Nada se pierde:
 * - Cada día se resuelve por separado: gana la versión modificada más tarde.
 * - Los nombres se combinan por fecha de vigencia; si chocan, gana el más reciente.
 * - Los hitos se unen (son permanentes).
 * - Los colores: gana el cambiado más tarde (`colorAt`); sin fecha, el local.
 * - El perfil: gana el editado más tarde; las compras se unen (ver shop.js).
 * - Las veces (`counts`), los minutos dedicados (`minutes`) y la marca de versión mínima (`minimal`) de cada día siguen al día ganador. Si la otra copia viene de una
 *   versión antigua de la app (sin `counts`), se conservan las de esta.
 * - Metas, recordatorios, textos de versión mínima (`minis`) y enlaces «Acompañar» (`companions`): gana el cambiado más tarde (`at`).
 * - Si solo una de las dos copias tiene historial (p. ej. alguien pasó por la bienvenida en un
 *   dispositivo nuevo antes de entrar en su cuenta), sus hábitos y metas mandan: así nadie
 *   sobrescribe sus hábitos de verdad con los de una bienvenida vacía.
 * - Los objetivos conseguidos se unen (nunca se pierde uno).
 * - Campos que esta versión no conoce (de versiones futuras) se conservan, no se borran.
 */
(function (F) {
  function mergeNames(a, b) {
    var byFrom = {};
    a.concat(b).forEach(function (n) {
      var cur = byFrom[n.from];
      if (!cur || (n.at || 0) > (cur.at || 0)) byFrom[n.from] = n;
    });
    return Object.keys(byFrom).sort().map(function (k) { return byFrom[k]; });
  }

  var KNOWN = ['v', 'actions', 'days', 'stamps', 'milestones', 'xp', 'profile', 'purchases', 'counts', 'minutes', 'goals', 'reminders', 'setup', 'objectives', 'minimal', 'minis', 'companions'];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  F.mergeStates = function (local, remote) {
    // Datos por día que acompañan a `days` (veces de agua, minutos dedicados). Una copia de una
    // versión que aún no conocía el campo no lo trae: entonces se conserva el de la otra copia.
    var PER_DAY = ['counts', 'minutes', 'minimal'];
    var has = { local: {}, remote: {} };
    PER_DAY.forEach(function (f) { has.local[f] = !!(local && local[f]); has.remote[f] = !!(remote && remote[f]); });
    var extra = {};
    [remote, local].forEach(function (s) { // lo local gana si ambos traen el mismo campo desconocido
      for (var k in s || {}) if (KNOWN.indexOf(k) === -1) extra[k] = clone(s[k]);
    });
    local = F.normalize(clone(local));
    remote = F.normalize(clone(remote));
    var out = { v: 1, objectives: [], actions: [], days: {}, stamps: {}, milestones: [], xp: 0, counts: {}, minutes: {}, minimal: {}, minis: {}, companions: {}, goals: {}, reminders: null };
    for (var x in extra) out[x] = extra[x];

    /** Datos por día de `k` según la copia ganadora (o la otra, si la ganadora es de una versión sin ese campo). */
    function takePerDay(k, src) {
      PER_DAY.forEach(function (f) {
        var c = src[f][k];
        if (src === remote && !has.remote[f]) c = local[f][k];
        if (src === local && !has.local[f]) c = remote[f][k];
        if (c) out[f][k] = clone(c);
      });
    }

    var dates = {};
    Object.keys(local.days).concat(Object.keys(local.stamps), Object.keys(remote.days), Object.keys(remote.stamps))
      .forEach(function (k) { dates[k] = true; });
    Object.keys(dates).forEach(function (k) {
      var ls = local.stamps[k] || 0, rs = remote.stamps[k] || 0;
      var src;
      if (ls === rs) {
        // Sin información de quién es más reciente: unir lo marcado.
        var day = {};
        [local.days[k], remote.days[k]].forEach(function (d) { for (var id in d || {}) day[id] = true; });
        if (Object.keys(day).length) out.days[k] = day;
        if (ls) out.stamps[k] = ls;
        PER_DAY.forEach(function (f) {
          var cnt = {};
          [local[f][k], remote[f][k]].forEach(function (c) {
            for (var id in c || {}) cnt[id] = c[id] === true ? true : Math.max(cnt[id] || 0, c[id]);
          });
          if (Object.keys(cnt).length) out[f][k] = cnt;
        });
        return;
      }
      src = ls > rs ? local : remote;
      if (src.days[k]) out.days[k] = clone(src.days[k]);
      out.stamps[k] = Math.max(ls, rs);
      takePerDay(k, src);
    });

    out.actions = local.actions.map(function (a) {
      var r = remote.actions.filter(function (x) { return x.id === a.id; })[0];
      var useRemote = r && (r.colorAt || 0) > (a.colorAt || 0);
      var out = { id: a.id, color: useRemote ? r.color : a.color, names: r ? mergeNames(a.names, r.names) : a.names };
      var at = useRemote ? r.colorAt : a.colorAt;
      if (at) out.colorAt = at;
      return out;
    });

    var seen = {};
    local.milestones.concat(remote.milestones).forEach(function (m) {
      var k = m.action + '|' + m.date;
      if (!seen[k]) { seen[k] = true; out.milestones.push(m); }
    });
    out.milestones.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
    F.ACTIONS_DEF.forEach(function (def) {
      var a = local.goals[def.id], b = remote.goals[def.id];
      var g = !a ? b : !b ? a : ((b.at || 0) > (a.at || 0) ? b : a);
      if (g) out.goals[def.id] = clone(g);
      var ma = local.minis[def.id], mb = remote.minis[def.id];
      var mm = !ma ? mb : !mb ? ma : ((mb.at || 0) > (ma.at || 0) ? mb : ma);
      if (mm) out.minis[def.id] = clone(mm);
      var ca = local.companions[def.id], cb = remote.companions[def.id];
      var cc = !ca ? cb : !cb ? ca : ((cb.at || 0) > (ca.at || 0) ? cb : ca);
      if (cc) out.companions[def.id] = clone(cc);
    });
    var lh = Object.keys(local.days).length, rh = Object.keys(remote.days).length;
    if (!lh !== !rh) {
      var withHistory = rh ? remote : local;
      out.actions = clone(withHistory.actions);
      out.goals = clone(withHistory.goals);
      out.minis = clone(withHistory.minis);
      out.companions = clone(withHistory.companions);
    }
    var seenObj = {};
    out.objectives = [];
    local.objectives.concat(remote.objectives).forEach(function (o) {
      var k = o.action + '|' + o.from + '|' + o.to;
      if (!seenObj[k]) { seenObj[k] = true; out.objectives.push(clone(o)); }
    });
    out.objectives.sort(function (x, y) { return x.to < y.to ? -1 : x.to > y.to ? 1 : 0; });
    var setup = Math.max(local.setup || 0, remote.setup || 0);
    if (setup) out.setup = setup;
    out.reminders = clone((remote.reminders.at || 0) > (local.reminders.at || 0) ? remote.reminders : local.reminders);

    F.mergeProfile(out, local, remote);
    return out;
  };
})(window.FIVE);
