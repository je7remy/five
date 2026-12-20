/**
 * merge.js — Fusión de dos copias del estado (este dispositivo y la nube).
 *
 * Nada se pierde:
 * - Cada acción de cada día se resuelve por separado: gana la modificada más tarde (`marks`).
 *   Con datos sin sello por acción, decide el sello del día (`stamps`), como antes.
 * - Los nombres se combinan por fecha de vigencia; si chocan, gana el más reciente.
 * - Los hitos se unen (son permanentes).
 * - Los colores: gana el cambiado más tarde (`colorAt`); sin fecha, el local.
 * - El perfil: gana el editado más tarde; las compras se unen (ver shop.js). Si dos dispositivos
 *   gastaron el mismo saldo sin conexión, se devuelven las compras más recientes que sobran
 *   (F.settleSpending): el saldo nunca queda en negativo por la fusión.
 * - Las veces (`counts`), los minutos dedicados (`minutes`) y la marca de versión mínima (`minimal`) de cada día siguen al día ganador. Si la otra copia viene de una
 *   versión antigua de la app (sin `counts`), se conservan las de esta.
 * - Metas, recordatorios, textos de versión mínima (`minis`) y enlaces «Acompañar» (`companions`): gana el cambiado más tarde (`at`).
 * - Si solo una de las dos copias tiene historial (p. ej. alguien pasó por la bienvenida en un
 *   dispositivo nuevo antes de entrar en su cuenta), sus hábitos y metas mandan: así nadie
 *   sobrescribe sus hábitos de verdad con los de una bienvenida vacía.
 * - Los objetivos conseguidos se unen (nunca se pierde uno). Los logros (`earned`) también, con la fecha más antigua.
 * - El sueño (`sleep`): cada noche por separado, gana la anotada o borrada más tarde (`at`); igual el «Me acuesto» pendiente.
 * - Las páginas leídas (`pages`) siguen al día ganador, como los minutos.
 * - Misiones dinámicas (`missions`): una por id; gana la creada primero (su objetivo original) y su
 *   estado de cumplida lo decide el cambio más reciente. Ver F.mergeMissions.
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

  var KNOWN = ['v', 'actions', 'days', 'stamps', 'milestones', 'xp', 'profile', 'purchases', 'counts', 'minutes', 'goals', 'reminders', 'setup', 'objectives', 'minimal', 'minis', 'companions', 'marks', 'late', 'earned', 'records', 'challenges', 'sleep', 'pages', 'missions', 'refunds'];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  F.mergeStates = function (local, remote) {
    // Datos por día que acompañan a `days` (veces de agua, minutos dedicados). Una copia de una
    // versión que aún no conocía el campo no lo trae: entonces se conserva el de la otra copia.
    var PER_DAY = ['counts', 'minutes', 'pages', 'minimal', 'late'];
    var has = { local: {}, remote: {} };
    PER_DAY.forEach(function (f) { has.local[f] = !!(local && local[f]); has.remote[f] = !!(remote && remote[f]); });
    var extra = {};
    [remote, local].forEach(function (s) { // lo local gana si ambos traen el mismo campo desconocido
      for (var k in s || {}) if (KNOWN.indexOf(k) === -1) extra[k] = clone(s[k]);
    });
    local = F.normalize(clone(local));
    remote = F.normalize(clone(remote));
    var out = { v: 1, objectives: [], actions: [], days: {}, stamps: {}, marks: {}, late: {}, milestones: [], xp: 0, counts: {}, minutes: {}, pages: {}, minimal: {}, minis: {}, companions: {}, goals: {}, reminders: null };
    for (var x in extra) out[x] = extra[x];

    var dates = {};
    Object.keys(local.days).concat(Object.keys(local.stamps), Object.keys(remote.days), Object.keys(remote.stamps))
      .forEach(function (k) { dates[k] = true; });

    /**
     * Cuándo cambió una acción ese día en una copia. Con sello por acción (`marks`) se usa ese;
     * si la copia tiene sellos de ese día pero no de esta acción, la acción no se tocó desde que
     * existen (0); sin ningún sello por acción (datos antiguos o versión antigua), el del día.
     */
    function actionTime(s, k, id) {
      var m = s.marks[k];
      if (m && m[id]) return m[id];
      return m && Object.keys(m).length ? 0 : (s.stamps[k] || 0);
    }
    /** Copia lo de la acción `id` el día `k` desde `src` (o la otra copia si `src` no conoce el campo). */
    function takeAction(k, id, src) {
      if (src.days[k] && src.days[k][id]) (out.days[k] = out.days[k] || {})[id] = true;
      PER_DAY.forEach(function (f) {
        var from = src;
        if (src === remote && !has.remote[f]) from = local;
        if (src === local && !has.local[f]) from = remote;
        var c = from[f][k];
        if (c && c[id] !== undefined) (out[f][k] = out[f][k] || {})[id] = clone(c[id]);
      });
    }

    Object.keys(dates).forEach(function (k) {
      var ids = {};
      [local, remote].forEach(function (s) {
        ['days', 'marks'].concat(PER_DAY).forEach(function (f) { for (var id in (s[f] && s[f][k]) || {}) ids[id] = true; });
      });
      Object.keys(ids).forEach(function (id) {
        var lt = actionTime(local, k, id), rt = actionTime(remote, k, id);
        if (lt !== rt) {
          var win = lt > rt ? local : remote, lose = win === local ? remote : local;
          takeAction(k, id, win);
          // Si la otra copia la tiene hecha a tiempo (y conoce `late`), no se pierde la XP por una
          // marca tardía hecha después en otro dispositivo sin haber visto la primera.
          var loseKnows = lose === local ? has.local.late : has.remote.late;
          if (loseKnows && out.late[k] && out.late[k][id] && lose.days[k] && lose.days[k][id] && !(lose.late[k] && lose.late[k][id])) {
            delete out.late[k][id];
            if (!Object.keys(out.late[k]).length) delete out.late[k];
          }
          return;
        }
        // Sin saber cuál es más reciente: unir lo marcado y quedarse con el mayor recuento.
        if ((local.days[k] && local.days[k][id]) || (remote.days[k] && remote.days[k][id])) (out.days[k] = out.days[k] || {})[id] = true;
        PER_DAY.forEach(function (f) {
          [local[f][k], remote[f][k]].forEach(function (c) {
            if (!c || c[id] === undefined) return;
            var cur = out[f][k] && out[f][k][id];
            (out[f][k] = out[f][k] || {})[id] = c[id] === true ? true : Math.max(cur || 0, c[id]);
          });
        });
      });
      var ls = local.stamps[k] || 0, rs = remote.stamps[k] || 0;
      if (ls || rs) out.stamps[k] = Math.max(ls, rs);
      var mk = {};
      [local.marks[k], remote.marks[k]].forEach(function (m) { for (var id in m || {}) mk[id] = Math.max(mk[id] || 0, m[id]); });
      if (Object.keys(mk).length) out.marks[k] = mk;
    });
    // `late` y `minimal` solo valen para acciones hechas.
    ['minimal', 'late'].forEach(function (f) {
      for (var k in out[f]) {
        for (var id in out[f][k]) if (!(out.days[k] && out.days[k][id])) delete out[f][k][id];
        if (!Object.keys(out[f][k]).length) delete out[f][k];
      }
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

    // Registros de maestría: se unen, sin repetir acción + fecha + días.
    var seenRec = {};
    out.records = [];
    local.records.concat(remote.records).forEach(function (r) {
      var k = r.action + '|' + r.date + '|' + r.days;
      if (!seenRec[k]) { seenRec[k] = true; out.records.push(clone(r)); }
    });
    out.records.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
    // Desafíos: se unen; uno cumplido en cualquier copia queda cumplido (con la fecha más antigua).
    out.challenges = {};
    [local.challenges, remote.challenges].forEach(function (c) {
      for (var id in c || {}) {
        var cur = out.challenges[id], x = c[id];
        if (!cur) { out.challenges[id] = clone(x); continue; }
        if (x.at && (!cur.at || x.at < cur.at)) { cur.at = x.at; cur.from = x.from; }
        if (x.done && (!cur.done || x.done < cur.done)) cur.done = x.done;
      }
    });
    // Misiones dinámicas: por id, se conserva el objetivo original y el estado más reciente (missions.js).
    out.missions = F.mergeMissions ? F.mergeMissions(local.missions, remote.missions) : clone(local.missions);
    // Logros: se unen; si los dos lo tienen, vale la fecha más antigua.
    out.earned = {};
    [local.earned, remote.earned].forEach(function (e) {
      for (var id in e || {}) if (!out.earned[id] || e[id] < out.earned[id]) out.earned[id] = e[id];
    });
    // Sueño: noche por noche, gana la más reciente (también si es un borrado).
    if (F.normalizeSleep) {
      F.normalizeSleep(local); F.normalizeSleep(remote);
      out.sleep = { nights: {}, open: clone((remote.sleep.open.at || 0) > (local.sleep.open.at || 0) ? remote.sleep.open : local.sleep.open) };
      [local.sleep.nights, remote.sleep.nights].forEach(function (ns) {
        for (var k in ns) {
          var cur = out.sleep.nights[k];
          if (ns[k] && typeof ns[k] === 'object' && (!cur || (ns[k].at || 0) > (cur.at || 0))) out.sleep.nights[k] = clone(ns[k]);
        }
      });
    }
    F.mergeProfile(out, local, remote);
    if (F.settleSpending && F.computeXp) F.settleSpending(out, local, remote);
    return out;
  };
})(window.FIVE);
