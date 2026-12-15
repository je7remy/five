/**
 * merge.js — Fusión de dos copias del estado (este dispositivo y la nube).
 *
 * Nada se pierde:
 * - Cada día se resuelve por separado: gana la versión modificada más tarde.
 * - Los nombres se combinan por fecha de vigencia; si chocan, gana el más reciente.
 * - Los hitos se unen (son permanentes).
 * - Los colores: gana el cambiado más tarde (`colorAt`); sin fecha, el local.
 * - El perfil: gana el editado más tarde; las compras se unen (ver shop.js).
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

  F.mergeStates = function (local, remote) {
    local = F.normalize(JSON.parse(JSON.stringify(local)));
    remote = F.normalize(JSON.parse(JSON.stringify(remote)));
    var out = { v: 1, actions: [], days: {}, stamps: {}, milestones: [], xp: 0 };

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
        return;
      }
      src = ls > rs ? local : remote;
      if (src.days[k]) out.days[k] = JSON.parse(JSON.stringify(src.days[k]));
      out.stamps[k] = Math.max(ls, rs);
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
    F.mergeProfile(out, local, remote);
    return out;
  };
})(window.FIVE);
