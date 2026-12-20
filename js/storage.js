/**
 * storage.js — Persistencia en localStorage.
 *
 * Estructura (versión 1):
 * {
 *   v: 1,
 *   actions: [{ id, color, colorAt?, names: [{ from: 'YYYY-MM-DD', name }] }],
 *   days: { 'YYYY-MM-DD': { <actionId>: true } },
 *   stamps: { 'YYYY-MM-DD': ms },   // última modificación de cada día
 *   marks: { 'YYYY-MM-DD': { <actionId>: ms } },  // última modificación de cada acción ese día (fusión por acción)
 *   records: [{ action, date, days, name }],      // rachas de 66/100/200/365 días (maestrías), permanentes
 *   challenges: { '<plantilla>@<periodo>': { at, from, done? } }, // desafíos aceptados y cumplidos (challenges.js)
 *   earned: { <idLogro>: 'YYYY-MM-DD' },          // fecha en que se obtuvo cada logro (ver achievements.js)
 *   late: { 'YYYY-MM-DD': { <actionId>: true } },  // marcada con más de LATE_XP_DAYS de retraso: sin XP
 *   milestones: [{ action, date, days, name }],
 *   xp: number,
 *   profile: { name, motto, photo, frame, banner, badges: [], at },   // ver shop.js
 *   purchases: { <idDecoración>: ms },                                 // compras con XP
 *   refunds: { <idDecoración>: ms },     // compras devueltas por doble gasto sin conexión (hora de la compra devuelta)
 *   counts: { 'YYYY-MM-DD': { <actionId>: n } },   // veces hechas ese día (acciones con meta > 1)
 *   minutes: { 'YYYY-MM-DD': { <actionId>: n } },  // tiempo dedicado ese día (objetivo actual y hábitos con minutos)
 *   pages: { 'YYYY-MM-DD': { <actionId>: n } },    // páginas leídas ese día (hábitos de lectura)
 *   missions: { '<acción>@<fecha>[@<inicio del hábito>][#d]': { t, e, to, w, q?, u?, b?, j?, s, r, at, done?, ch? } }, // misiones dinámicas (missions.js); '#d' = diaria
 *   goals: { <actionId>: { n, at } },               // meta diaria (veces) de cada acción
 *   reminders: { at, items: { <actionId>: ['HH:MM', …] } },  // horas de aviso
 *   objectives: [{ action, name, from, to, days, minutes, at }],      // objetivos conseguidos (hueco de foco)
 *   minimal: { 'YYYY-MM-DD': { <actionId>: true } },  // hecha solo en su versión mínima ese día
 *   minis: { <actionId>: { text, at } },              // texto de la versión mínima de cada hábito
 *   companions: { <actionId>: { url, at } },          // enlace «Acompañar» (música, video…), ver links.js
 *   sleep: { nights: { 'YYYY-MM-DD': { bed, wake, at } }, open: { bed, at } }  // descanso, ver sleep.js
 * }
 *
 * `days` sigue siendo la fuente de verdad de lo completado (rachas, XP, calendario):
 * una acción con meta de varias veces se marca en `days` al llegar a la meta. Así las
 * versiones antiguas de la app leen el historial sin cambios.
 *
 * `names` guarda cada nombre con la fecha desde la que rige ('' = desde siempre), para que un día
 * pasado se muestre con el nombre que la acción tenía entonces.
 * Si localStorage no está disponible, los datos viven en memoria.
 */
(function (F) {
  var KEY = 'five.v1';

  function fresh() {
    return {
      v: 1,
      actions: F.ACTIONS_DEF.map(function (a) {
        return { id: a.id, color: a.color, names: [{ from: '', name: a.name }] };
      }),
      days: {},
      stamps: {},
      marks: {},
      late: {},
      earned: {},
      records: [],
      challenges: {},
      milestones: [],
      xp: 0,
      counts: {},
      minutes: {},
      pages: {},
      missions: {},
      goals: {},
      objectives: [],
      minimal: {},
      minis: {},
      companions: {},
      sleep: { nights: {}, open: { bed: 0, at: 0 } },
      reminders: { at: 0, items: {} }
    };
  }

  function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }

  /** Completa datos incompletos sin borrar nada de lo existente. */
  function normalize(s) {
    if (!s || typeof s !== 'object' || s.v !== 1) { s = fresh(); F.normalizeProfile(s); return s; }
    if (!s.days || typeof s.days !== 'object') s.days = {};
    if (!s.stamps || typeof s.stamps !== 'object') s.stamps = {};
    if (!isObj(s.marks)) s.marks = {};
    if (!isObj(s.late)) s.late = {};
    if (!isObj(s.earned)) s.earned = {};
    if (!Array.isArray(s.records)) s.records = [];
    if (!isObj(s.challenges)) s.challenges = {};
    if (!Array.isArray(s.milestones)) s.milestones = [];
    if (!Array.isArray(s.actions)) s.actions = [];
    var base = fresh();
    s.actions = F.ACTIONS_DEF.map(function (def, i) {
      var found = s.actions.filter(function (a) { return a && a.id === def.id; })[0];
      if (!found || !Array.isArray(found.names) || !found.names.length) return base.actions[i];
      if (!/^#[0-9a-f]{6}$/i.test(found.color || '')) found.color = def.color;
      return found;
    });
    if (typeof s.xp !== 'number') s.xp = 0;
    if (!isObj(s.counts)) s.counts = {};
    if (!isObj(s.minutes)) s.minutes = {};
    if (!isObj(s.pages)) s.pages = {};
    if (!isObj(s.missions)) s.missions = {};
    if (!isObj(s.goals)) s.goals = {};
    if (!Array.isArray(s.objectives)) s.objectives = [];
    if (!isObj(s.minimal)) s.minimal = {};
    if (!isObj(s.minis)) s.minis = {};
    if (!isObj(s.companions)) s.companions = {};
    if (!isObj(s.reminders) || !isObj(s.reminders.items)) s.reminders = { at: 0, items: {} };
    if (F.normalizeSleep) F.normalizeSleep(s);
    F.normalizeProfile(s);
    return s;
  }

  F.normalize = normalize;

  F.load = function () {
    var raw = null, text = null;
    try { text = localStorage.getItem(KEY); raw = JSON.parse(text || 'null'); } catch (_) {
      raw = null;
      // Datos ilegibles: se apartan en otra clave en vez de perderlos.
      try { if (text) localStorage.setItem(KEY + '.corrupt.' + Date.now(), text); } catch (_) {}
    }
    return normalize(raw);
  };

  /**
   * Guarda en este dispositivo. Devuelve false si el navegador no lo permitió (almacenamiento lleno
   * o bloqueado): los datos siguen en memoria y `F.onSaveError` (app.js) avisa a la persona.
   */
  F.save = function (state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) {
      if (F.onSaveError) F.onSaveError(e);
      return false;
    }
  };

  // ── Dueño de los datos de este dispositivo ───────────────
  /**
   * 'five.owner' = id de la cuenta de la nube a la que pertenecen los datos locales (se fija al
   * sincronizar). Si otra cuenta entra en el mismo dispositivo, los datos locales no se mezclan
   * con los suyos: se apartan en 'five.v1.account.<id>' y vuelven cuando su cuenta entra otra vez.
   */
  var OWNER = 'five.owner', PARK = KEY + '.account.';
  F.dataOwner = function () { try { return localStorage.getItem(OWNER) || ''; } catch (_) { return ''; } };
  F.setDataOwner = function (uid) { try { localStorage.setItem(OWNER, uid); } catch (_) {} };
  /** Aparta los datos de una cuenta. Devuelve false si no se pudieron guardar (entonces no se cambia nada). */
  F.parkState = function (uid, state) {
    try {
      var text = JSON.stringify(state);
      localStorage.setItem(PARK + uid, text);
      return localStorage.getItem(PARK + uid) === text;
    } catch (_) { return false; }
  };
  /** Datos apartados de una cuenta (o null). */
  F.parkedState = function (uid) {
    try { var raw = JSON.parse(localStorage.getItem(PARK + uid) || 'null'); return raw ? normalize(raw) : null; } catch (_) { return null; }
  };
  F.dropParked = function (uid) { try { localStorage.removeItem(PARK + uid); } catch (_) {} };
})(window.FIVE);
