/**
 * setup.js — Bienvenida: cada persona elige sus cinco hábitos.
 *
 * Solo aparece cuando no hay nada guardado todavía (sin días, sin hitos y sin haber pasado
 * por aquí). Quien ya usaba la app no la ve. Las sugerencias son ideas: el nombre es libre.
 * Al terminar se guarda `state.setup` (ms) para no volver a mostrarla.
 */
(function (F) {
  function $(id) { return document.getElementById(id); }

  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /** ¿Hace falta la bienvenida? Nada marcado, ningún hito, nada renombrado y sin bienvenida previa. */
  F.needsSetup = function (state) {
    if (state.setup) return false;
    if (Object.keys(state.days).length || Object.keys(state.stamps).length || state.milestones.length) return false;
    return !state.actions.some(function (a) { return a.names.length > 1 || a.names[0].at; });
  };

  function suggestion(name) {
    for (var i = 0; i < F.SUGGESTIONS.length; i++) {
      if (F.SUGGESTIONS[i].name.toLowerCase() === name.toLowerCase()) return F.SUGGESTIONS[i];
    }
    return null;
  }

  /** Guarda los cinco nombres elegidos (vacío = «sin definir», se puede poner luego con ✎). */
  F.applySetup = function (state, names) {
    var now = Date.now();
    F.ACTIONS_DEF.forEach(function (def, i) {
      var a = F.getAction(state, def.id);
      var name = (names[i] || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      a.names = [{ from: '', name: name, at: now }];
      if (name && F.categoryFor) a.names[0].cat = F.categoryFor(name, def.id === 'quinta'); // quinta = objetivo actual tras la bienvenida
      var sg = name && suggestion(name);
      state.goals[def.id] = { n: (sg && sg.goal) || 1, at: now };
    });
    state.setup = now;
    // Cada hábito elegido empieza con sus horas de aviso por defecto (se cambian en «Avisos»).
    state.reminders = { at: now, items: {}, defaults: 1 };
    F.ACTIONS_DEF.forEach(function (def) {
      var t = F.defaultTimesFor(state, def.id);
      if (t.length) state.reminders.items[def.id] = t;
    });
  };

  /** Valores escritos (se conservan al redibujar). */
  F.readSetup = function () {
    return F.ACTIONS_DEF.map(function (_, i) { var el = $('setup' + i); return el ? el.value : ''; });
  };

  F.renderSetup = function (state, ui) {
    var sheet = $('setup');
    sheet.hidden = !ui.setup;
    document.body.classList.toggle('setup-open', !!ui.setup);
    if (!ui.setup) return;
    var values = ui.setupValues || F.ACTIONS_DEF.map(function () { return ''; });
    var used = values.map(function (v) { return v.trim(); });
    var filled = used.filter(Boolean).length;
    var focus = 'quinta'; // tras la bienvenida, el objetivo actual es el quinto (F.focusId)
    var rows = F.ACTIONS_DEF.map(function (def, i) {
      var a = F.getAction(state, def.id), isFocus = def.id === focus;
      return (isFocus ? '<p class="su-label su-focus">Tu objetivo o hobby actual <small>en lo que te enfocas ahora; cuando lo consigas, lo cierras y eliges el siguiente</small></p>' : '') +
        '<label class="su-row" style="--c:' + a.color + ';--c-line:' + F.rgba(a.color, .38) + '">' +
        '<span class="su-dot">' + (i + 1) + '</span>' +
        '<input class="name-input" id="setup' + i + '" data-slot="' + i + '" maxlength="40" autocomplete="off" enterkeyhint="next"' +
          ' placeholder="' + (isFocus ? 'Ej.: terminar mi app, aprender guitarra' : 'Hábito ' + (i + 1)) + '" value="' + esc(values[i] || '') + '" aria-label="Hábito ' + (i + 1) + '">' +
      '</label>';
    }).join('');
    var chips = F.SUGGESTIONS.filter(function (sg) { return used.indexOf(sg.name) === -1; }).map(function (sg) {
      return '<button type="button" class="chip sug" data-sug="' + esc(sg.name) + '">' + esc(sg.name) + '</button>';
    }).join('');

    $('setupIn').innerHTML =
      '<div class="su-head">' +
        '<p class="su-kicker">Constante</p>' +
        '<h2 class="su-title">Elige tus cinco</h2>' +
        '<p class="su-sub">Cuatro hábitos para cada día y un objetivo en el que enfocarte. Cada uno lleva su racha, sus hitos y su experiencia.</p>' +
      '</div>' +
      '<div class="su-rows">' + rows + '</div>' +
      '<p class="su-label">Ideas <small>toca una para usarla y cámbiala si quieres</small></p>' +
      '<div class="chips su-chips">' + chips + '</div>' +
      '<p class="su-note">Puedes cambiar el nombre, el color, las veces al día y los avisos con ✎. ' +
        'Si más adelante cambias un hábito por otro, el anterior se queda en tu historial.</p>' +
      '<div class="su-foot">' +
        (F.cloud.enabled() ? '<button type="button" class="link" data-setup="login">Ya tengo cuenta</button>' : '<span></span>') +
        '<button type="button" class="su-go" data-setup="go"' + (filled ? '' : ' disabled') + '>' +
          (filled === 5 || !filled ? 'Empezar' : 'Empezar con ' + filled) + '</button>' +
      '</div>';
  };
})(window.FIVE);
