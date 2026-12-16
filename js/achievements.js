/**
 * achievements.js — Logros: categorías, logros nuevos, fecha de obtención y galería.
 *
 * Un logro es una insignia que se gana (precio 0 en el catálogo de shop.js). Aquí se les da
 * categoría, se añaden logros nuevos (nunca se quita un id existente) y se guarda la fecha en
 * que se obtuvo cada uno en `state.earned` ({ id: 'YYYY-MM-DD' }).
 *
 * Una vez obtenido, un logro se conserva aunque luego se desmarquen días (ver F.owns): las
 * insignias no se pierden. La fecha es la del día del historial en que se cumplió el requisito
 * cuando se puede saber; si no, la del día en que la app lo detectó.
 */
(function (F) {
  F.ACH_CATS = [
    { id: 'inicio',      name: 'Primeros pasos' },
    { id: 'constancia',  name: 'Constancia' },
    { id: 'disciplina',  name: 'Disciplina' },
    { id: 'experiencia', name: 'Experiencia' },
    { id: 'objetivos',   name: 'Objetivos' },
    { id: 'coleccion',   name: 'Colección' },
    { id: 'especial',    name: 'Especiales' },
    { id: 'secreto',     name: 'Secretos' }
  ];

  /** Logros nuevos (insignias que se ganan). `reward`: decoración que se gana con el mismo requisito. */
  var NEW = [
    { id: 'l-perfect5',  cat: 'disciplina',  icon: '5✓', name: 'Cinco perfectos',    text: 'Cinco días con los cinco hábitos.', need: { perfect: 5 } },
    { id: 'l-perfect30', cat: 'disciplina',  icon: '30✓', name: 'Mes perfecto',      text: 'Treinta días completos.', need: { perfect: 30 }, reward: 'f-cinco' },
    { id: 'l-formed3',   cat: 'constancia',  icon: '✦3', name: 'Tres raíces',        text: 'Tres hábitos formados (21 días cada uno).', need: { formed: 3 }, reward: 'b-jardin' },
    { id: 'l-racha200',  cat: 'constancia',  icon: '200', name: 'Doscientos días',   text: 'Una racha de 200 días.', need: { streak: 200 } },
    { id: 'l-acc100',    cat: 'experiencia', icon: '100', name: 'Cien acciones',     text: 'Cien veces cumpliste.', need: { done: 100 } },
    { id: 'l-acc5000',   cat: 'experiencia', icon: '5K', name: 'Cinco mil acciones', text: 'Cinco mil acciones cumplidas.', need: { done: 5000 } },
    { id: 'l-nivel10',   cat: 'experiencia', icon: 'X',  name: 'Raíz',               text: 'Llegaste al nivel 10.', need: { level: 10 } },
    { id: 'l-nivel30',   cat: 'experiencia', icon: 'XXX', name: 'Cumbre',            text: 'Llegaste al nivel 30.', need: { level: 30 } },
    { id: 'l-nivel50',   cat: 'experiencia', icon: 'L',  name: 'Faro',               text: 'Llegaste al nivel 50.', need: { level: 50 } },
    { id: 'l-tiempo10',  cat: 'objetivos',   icon: '10h', name: 'Diez horas',        text: 'Diez horas dedicadas a tus objetivos.', need: { minutes: 600 } },
    { id: 'l-tiempo100', cat: 'objetivos',   icon: '100h', name: 'Cien horas',       text: 'Cien horas dedicadas a tus objetivos.', need: { minutes: 6000 } },
    { id: 'l-col5',      cat: 'coleccion',   icon: '◇5', name: 'Coleccionista',      text: 'Cinco decoraciones compradas.', need: { bought: 5 } },
    { id: 'l-colframe',  cat: 'coleccion',   icon: '◯', name: 'Todos los marcos',    text: 'Compraste todos los marcos de la tienda.', need: { set: 'frame' } },
    { id: 'l-colbanner', cat: 'coleccion',   icon: '▭', name: 'Todos los banners',   text: 'Compraste todos los banners de la tienda.', need: { set: 'banner' } },
    { id: 'l-colsticker', cat: 'coleccion',  icon: '✿', name: 'Álbum completo',      text: 'Compraste todos los stickers.', need: { set: 'sticker' } },
    { id: 'l-vuelta',    cat: 'especial',    icon: '↺', name: 'De vuelta',           text: 'Volviste después de una pausa de 7 días o más.', need: { comeback: 1 } },
    { id: 'l-salvada',   cat: 'especial',    icon: '⟲', name: 'Racha salvada',       text: 'Un día se te pasó y al siguiente volviste: la racha siguió.', need: { grace: 1 } },
    { id: 'l-anual',     cat: 'especial',    icon: '365', name: 'Un año contigo',    text: 'Un año desde tu primer día.', need: { since: 365 } },
    { id: 'l-nuevo',     cat: 'secreto', secret: true, icon: '✶', name: 'Año nuevo, mismo compromiso', text: 'Un día completo el 1 de enero.', need: { special: 'newyear' } },
    { id: 'l-finde',     cat: 'secreto', secret: true, icon: '◐◑', name: 'Fin de semana entero', text: 'Sábado y domingo seguidos con los cinco.', need: { special: 'weekend' } },
    { id: 'l-cinco21',   cat: 'secreto', secret: true, icon: '✦✦', name: 'Los cinco a la vez', text: 'Los cinco hábitos con 21 días seguidos el mismo día.', need: { special: 'all21' } }
  ];
  NEW.forEach(function (it) { it.kind = 'badge'; it.price = 0; F.CATALOG.push(it); });

  /** Categoría de los logros que ya existían (sus ids no cambian). */
  var CAT = {
    'i-paso': 'inicio', 'i-dia': 'inicio', 'i-tres': 'inicio',
    'i-semana': 'constancia', 'i-quincena': 'constancia', 'i-mes': 'constancia', 'i-66': 'constancia',
    'i-cien': 'constancia', 'i-anio': 'constancia', 'i-habito': 'constancia', 'i-cinco': 'constancia',
    'i-semana5': 'disciplina', 'i-cien5': 'disciplina', 'i-activo': 'disciplina', 'i-activo100': 'disciplina', 'i-activo365': 'disciplina',
    'i-mil': 'experiencia', 'i-nivel5': 'experiencia', 'i-nivel20': 'experiencia',
    'i-meta1': 'objetivos', 'i-meta3': 'objetivos', 'i-meta10': 'objetivos'
  };
  var REWARD = { 'i-habito': 'f-laurel' };
  F.CATALOG.forEach(function (it) {
    if (CAT[it.id]) it.cat = CAT[it.id];
    if (REWARD[it.id]) it.reward = REWARD[it.id];
  });

  /** Los logros: insignias que se ganan, en el orden de sus categorías. */
  F.achievements = function () {
    return F.ACH_CATS.reduce(function (all, c) {
      return all.concat(F.CATALOG.filter(function (it) { return it.kind === 'badge' && it.price === 0 && it.cat === c.id; }));
    }, []);
  };

  // ── Requisitos nuevos ─────────────────────────────────────
  var baseStats = F.progressStats;
  F.progressStats = function (state) {
    var s = baseStats(state), today = F.todayKey();
    var minutes = 0;
    for (var m in state.minutes) for (var id in state.minutes[m]) minutes += state.minutes[m][id];
    s.minutes = minutes;
    s.bought = Object.keys(state.purchases).filter(function (id) { var it = F.item(id); return it && it.price > 0; }).length;
    s.set = {};
    ['frame', 'banner', 'sticker'].forEach(function (kind) {
      var forSale = F.CATALOG.filter(function (it) { return it.kind === kind && it.price > 0; });
      s.set[kind] = forSale.length && forSale.every(function (it) { return state.purchases[it.id]; }) ? 1 : 0;
    });
    var active = Object.keys(state.days).filter(function (k) { return F.countDone(state, k) > 0; }).sort();
    s.comeback = active.some(function (k, i) { return i && F.daysBetween(active[i - 1], k) > 7; }) ? 1 : 0;
    var grace = 0;
    F.ACTIONS_DEF.forEach(function (d) { F.eachRun(state, d.id, function (k, run, step) { if (step === 'grace') grace++; }); });
    s.grace = grace;
    var start = F.trackingStart ? F.trackingStart(state) : active[0];
    s.since = start ? F.daysBetween(start, today) : 0;
    s.special = {
      newyear: Object.keys(state.days).some(function (k) { return k.slice(5) === '01-01' && F.isPerfect(state, k); }),
      weekend: Object.keys(state.days).some(function (k) { return F.parseKey(k).getDay() === 6 && F.isPerfect(state, k) && F.isPerfect(state, F.addDays(k, 1)); }),
      all21: allTogether(state)
    };
    return s;
  };

  /** ¿Hubo un día en que los cinco hábitos llevaban 21+ días seguidos? */
  function allTogether(state) {
    var runs = {};
    F.ACTIONS_DEF.forEach(function (d) {
      runs[d.id] = {};
      F.eachRun(state, d.id, function (k, run) { if (run >= F.MILESTONE_DAYS) runs[d.id][k] = true; });
    });
    return Object.keys(runs[F.ACTIONS_DEF[0].id]).some(function (k) {
      return F.ACTIONS_DEF.every(function (d) { return runs[d.id][k]; });
    });
  }

  var NEED_TEXT = {
    minutes: function (n) { return n / 60 + ' h dedicadas'; },
    bought: function (n) { return n + ' decoraciones compradas'; },
    set: function (k) { return 'Compra todos los ' + ({ frame: 'marcos', banner: 'banners', sticker: 'stickers' })[k]; },
    comeback: function () { return 'Vuelve tras una pausa de 7 días'; },
    grace: function () { return 'Salva una racha'; },
    since: function (n) { return n + ' días desde tu primer día'; },
    special: function () { return 'Secreto'; }
  };
  var baseNeed = F.needStatus;
  F.needStatus = function (it, stats) {
    if (!it.need) return { ok: true };
    var k = Object.keys(it.need)[0], want = it.need[k];
    if (k === 'set') return { ok: !!stats.set[want], have: stats.set[want] ? 1 : 0, want: 1, text: NEED_TEXT.set(want) };
    if (k === 'special') return { ok: !!stats.special[want], have: stats.special[want] ? 1 : 0, want: 1, text: NEED_TEXT.special() };
    if (NEED_TEXT[k]) {
      var have = stats[k] || 0;
      return { ok: have >= want, have: Math.min(have, want), want: want, text: NEED_TEXT[k](want) };
    }
    return baseNeed(it, stats);
  };

  /** Un logro (o decoración ganada) ya obtenido se conserva aunque cambie el historial. */
  var baseOwns = F.owns;
  F.owns = function (state, it, stats) {
    if (it.price === 0 && state.earned && state.earned[it.id]) return true;
    return baseOwns(state, it, stats);
  };

  // ── Fecha de obtención ────────────────────────────────────
  /** Día del historial en que se cumplió el requisito, si se puede saber; si no, null. */
  function dateFromHistory(state, it) {
    var k = Object.keys(it.need || {})[0], want = it.need && it.need[k];
    var days = Object.keys(state.days).sort();
    function nth(pred) {
      var n = 0;
      for (var i = 0; i < days.length; i++) { n += pred(days[i]); if (n >= want) return days[i]; }
      return null;
    }
    if (k === 'done') return nth(function (d) { return F.countDone(state, d); });
    if (k === 'active') return nth(function (d) { return F.countDone(state, d) ? 1 : 0; });
    if (k === 'perfect') return nth(function (d) { return F.isPerfect(state, d) ? 1 : 0; });
    if (k === 'level') { var h = F.levelHistory(state).filter(function (x) { return x.level === want; })[0]; return h ? h.date : null; }
    if (k === 'objectives') { var o = state.objectives.slice().sort(function (a, b) { return a.to < b.to ? -1 : 1; })[want - 1]; return o ? o.to : null; }
    if (k === 'formed') { var ms = state.milestones.map(function (m) { return m.date; }).sort()[want - 1]; return ms || null; }
    if (k === 'streak') {
      var first = null;
      F.ACTIONS_DEF.forEach(function (d) {
        F.eachRun(state, d.id, function (key, run) { if (run === want && (!first || key < first)) first = key; });
      });
      return first;
    }
    return null;
  }

  /**
   * Guarda la fecha de los logros y decoraciones ganadas que acaban de cumplirse. Se llama al
   * guardar (commit). Devuelve true si añadió alguno.
   */
  F.recordEarned = function (state) {
    if (!state.earned) state.earned = {};
    var stats = F.progressStats(state), added = false, today = F.todayKey();
    F.CATALOG.forEach(function (it) {
      if (it.price !== 0 || state.earned[it.id] || !F.needStatus(it, stats).ok) return;
      var d = dateFromHistory(state, it);
      state.earned[it.id] = d && d <= today ? d : today;
      added = true;
    });
    return added;
  };

  // ── Galería ───────────────────────────────────────────────
  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  F.achievementsHtml = function (state, ui) {
    var stats = F.progressStats(state), list = F.achievements(), filter = ui.achFilter || 'todos';
    var got = list.filter(function (it) { return F.owns(state, it, stats); });
    var seg = '<div class="seg" role="tablist" aria-label="Filtrar logros">' + [['todos', 'Todos'], ['si', 'Obtenidos'], ['no', 'Pendientes']].map(function (f) {
      var on = f[0] === filter;
      return '<button type="button" role="tab" aria-selected="' + on + '" class="' + (on ? 'on' : '') + '" data-ach="' + f[0] + '">' + f[1] + '</button>';
    }).join('') + '</div>';
    var head = '<div class="ach-head"><p><b>' + got.length + '</b> de ' + list.length + ' logros</p>' +
      '<span class="ach-bar"><span style="width:' + (got.length / list.length * 100) + '%"></span></span></div>';

    var groups = F.ACH_CATS.map(function (c) {
      var items = list.filter(function (it) { return it.cat === c.id; });
      var have = items.filter(function (it) { return F.owns(state, it, stats); }).length;
      var shown = items.filter(function (it) {
        var own = F.owns(state, it, stats);
        return filter === 'todos' || (filter === 'si' ? own : !own);
      });
      if (!shown.length) return '';
      return '<section class="ach-cat"><h5>' + c.name + ' <small>' + have + '/' + items.length + '</small></h5>' +
        '<ul class="ach-list">' + shown.map(function (it) { return tileHtml(state, it, stats); }).join('') + '</ul></section>';
    }).join('');

    return '<section class="ach">' + head + seg + (groups || '<p class="st-few">Nada por aquí todavía.</p>') +
      '<p class="shop-note">Las insignias que consigues se quedan para siempre, aunque luego cambies algún día. Elige hasta ' + F.MAX_BADGES + ' para mostrar en tu perfil.</p></section>';
  };

  function tileHtml(state, it, stats) {
    var own = F.owns(state, it, stats), need = F.needStatus(it, stats), hidden = it.secret && !own;
    var on = own && F.isEquipped(state, it.id);
    var date = own && state.earned && state.earned[it.id];
    var reward = it.reward && F.item(it.reward);
    var meta;
    if (own) meta = date ? 'Conseguido el ' + F.longDate(date) : 'Conseguido';
    else if (hidden) meta = 'Logro secreto: se revela al conseguirlo';
    else meta = need.text + (need.want > 1 ? ' · ' + need.have + ' / ' + need.want : '');
    return '<li class="ach-it' + (own ? ' own' : '') + (hidden ? ' secret' : '') + '">' +
      '<span class="ach-ic ' + it.id + '"><i>' + (hidden ? '?' : esc(it.icon)) + '</i></span>' +
      '<span class="ach-tx"><b>' + (hidden ? '???' : esc(it.name)) + '</b>' +
        '<span>' + (hidden ? 'Sigue marcando tus cinco.' : esc(it.text)) + '</span>' +
        '<small>' + esc(meta) + (reward && !hidden ? ' · Recompensa: ' + ({ frame: 'marco', banner: 'banner', aura: 'maestría', sticker: 'sticker', badge: 'insignia' })[reward.kind] + ' «' + esc(reward.name) + '»' : '') + '</small>' +
        (!own && !hidden && need.want > 1 ? '<span class="it-need"><span style="width:' + (need.have / need.want * 100) + '%"></span></span>' : '') +
      '</span>' +
      (own ? '<button type="button" class="it-btn' + (on ? ' on' : '') + '" data-equip="' + it.id + '" aria-pressed="' + on + '">' + (on ? 'En perfil ✓' : 'Mostrar') + '</button>' : '') +
    '</li>';
  }
})(window.FIVE);
