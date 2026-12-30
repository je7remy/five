/**
 * render.js — Renderizado de la interfaz: acciones, calendario y experiencia.
 * No modifica el estado; solo lo dibuja.
 */
(function (F) {
  function $(id) { return document.getElementById(id); }

  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  F.rgba = rgba;

  // ── Editor: veces al día y avisos ─────────────────────────
  function goalEditor(state, id) {
    var g = F.goalOf(state, id);
    return '<div class="ed-sec"><span class="ed-label">Veces al día</span>' +
      '<div class="stepper" role="group" aria-label="Veces al día">' +
        '<button type="button" data-goal="-1" aria-label="Una vez menos"' + (g <= 1 ? ' disabled' : '') + '>−</button>' +
        '<b aria-live="polite">' + g + '</b>' +
        '<button type="button" data-goal="1" aria-label="Una vez más"' + (g >= F.MAX_GOAL ? ' disabled' : '') + '>+</button>' +
      '</div></div>';
  }

  /** Versión mínima: solo para hábitos de un toque. Se guarda al cerrar la edición. */
  function miniEditor(state, id) {
    if (F.goalOf(state, id) > 1) return '';
    return '<div class="ed-sec col"><span class="ed-label">Versión mínima <small>para los días difíciles</small></span>' +
      '<input class="name-input mini-input" id="miniInput" maxlength="40" enterkeyhint="done" autocomplete="off" value="' + esc(F.miniOf(state, id)) +
        '" placeholder="Ej.: 2 minutos, 5 flexiones, una página" aria-label="Versión mínima del hábito">' +
      '<span class="ed-note">Hacer lo mínimo mantiene la racha y da +' + F.XP_PER_MINIMAL + ' XP. Completo da +' + F.XP_PER_COMPLETION + '.</span></div>';
  }

  /** Acompañar: un enlace (música, video, podcast) que se abre con ♪ desde la tarjeta. */
  function companionEditor(state, id) {
    return '<div class="ed-sec col"><span class="ed-label">Acompañar <small>música, video o podcast</small></span>' +
      '<input class="name-input mini-input" id="compInput" type="url" inputmode="url" maxlength="300" enterkeyhint="done" autocomplete="off" autocapitalize="off" spellcheck="false" value="' +
        esc(F.companionOf(state, id)) + '" placeholder="Pega el enlace de una playlist o un video" aria-label="Enlace para acompañar el hábito">' +
      '<span class="ed-note">Por ejemplo, tu playlist de Spotify para orar o un video de YouTube para entrenar. Aparece ♪ en la tarjeta para abrirlo con un toque.</span></div>';
  }

  var PUSH_TEXT = {
    'needs-login': 'Para recibir avisos, activa la copia en la nube (arriba).',
    denied: 'Las notificaciones están bloqueadas para esta app en los ajustes del teléfono.',
    unsupported: 'Este navegador no admite avisos. En Android, instala la app desde Chrome.'
  };

  /**
   * Selector de hora de 12 horas (1–12, minutos y a. m./p. m.). No se usa <input type="time"> porque
   * su formato (12 o 24 h) lo decide el dispositivo. El valor se lee con F.readTime, en 'HH:MM'.
   */
  function timePicker(name, value, label) {
    var p = F.timeParts(value), hours = '', mins = '';
    function opt(v, on) { return '<option' + (on ? ' selected' : '') + '>' + v + '</option>'; }
    for (var h = 1; h <= 12; h++) hours += opt(h, h === p.h);
    for (var m = 0; m < 60; m++) { var mm = (m < 10 ? '0' : '') + m; mins += opt(mm, mm === p.m); }
    return '<span class="tp" role="group" data-tp="' + name + '" aria-label="' + esc(label) + '">' +
      '<select data-part="h" aria-label="Hora">' + hours + '</select><i aria-hidden="true">:</i>' +
      '<select data-part="m" aria-label="Minutos">' + mins + '</select>' +
      '<select data-part="p" aria-label="Mañana o tarde"><option value="am"' + (p.pm ? '' : ' selected') + '>a. m.</option>' +
        '<option value="pm"' + (p.pm ? ' selected' : '') + '>p. m.</option></select></span>';
  }
  F.readTime = function (box) {
    function v(part) { return box.querySelector('[data-part="' + part + '"]').value; }
    return F.timeFrom(v('h'), v('m'), v('p') === 'pm');
  };

  /**
   * Horas de aviso de un hábito y «+ Hora». `adding`: { id, where, value } del selector abierto, o null
   * (`where`: 'edit' en la tarjeta con ✎, 'panel' en el panel de avisos).
   */
  function reminderChips(state, id, name, adding, where) {
    var times = F.reminderTimes(state, id), rid = ' data-rid="' + id + '"';
    var open = adding && adding.id === id && adding.where === where && times.length < 8;
    return '<div class="chips">' + times.map(function (t) {
      return '<span class="chip">' + F.formatTime(t) + '<button type="button" data-deltime="' + t + '"' + rid +
        ' aria-label="Quitar aviso de ' + F.formatTimeThe(t) + '">×</button></span>';
    }).join('') +
      (times.length < 8 && !open ? '<button type="button" class="chip add" data-addtime="open"' + rid + ' aria-label="Añadir hora de aviso para ' + esc(name) + '">+ Hora</button>' : '') +
      '</div>' +
      (open ? '<div class="tp-row">' + timePicker('remind', adding.value, 'Nueva hora de aviso para ' + name) +
        '<span class="tp-btns"><button type="button" class="tp-ok" data-addtime="save"' + rid + '>Añadir</button>' +
        '<button type="button" class="tp-no" data-addtime="cancel"' + rid + '>Cancelar</button></span></div>' : '');
  }

  function reminderEditor(state, id, name, adding) {
    var times = F.reminderTimes(state, id);
    var st = F.push.status, note = '';
    if (times.length || F.hasReminders(state)) {
      if (st === 'off') note = '<button type="button" class="push-on" data-push="on">Activar avisos en este dispositivo</button>';
      else if (st === 'busy') note = '<span class="ed-note">Activando…</span>';
      else if (st === 'on') note = '<span class="ed-note ok">Avisos activos en este dispositivo · <button type="button" class="link" data-push="off">desactivar</button></span>';
      else if (PUSH_TEXT[st]) note = '<span class="ed-note">' + PUSH_TEXT[st] + '</span>';
      if (F.push.error) note += '<span class="ed-note err">' + esc(F.push.error) + '</span>';
    }
    return '<div class="ed-sec col"><span class="ed-label">Avisos <small>si aún no está hecha</small></span>' +
      reminderChips(state, id, name || 'este hábito', adding, 'edit') + note + '</div>';
  }

  /** Sugerencias de hábitos (para la bienvenida y para cambiar un hábito). Todas editables. */
  function suggestionChips(exclude) {
    return F.SUGGESTIONS.filter(function (sg) { return exclude.indexOf(sg.name) === -1; }).map(function (sg) {
      return '<button type="button" class="chip sug" data-sug="' + esc(sg.name) + '">' + esc(sg.name) + '</button>';
    }).join('');
  }
  F.suggestionChips = suggestionChips;

  /** Cambiar por otro hábito: distinto de renombrar, la racha empieza de cero. */
  function replaceEditor(ui, current, isFocus) {
    if (!ui.replacing) {
      return '<div class="ed-sec col replace"><button type="button" class="link" data-replace="open">' +
        (isFocus ? 'Cambiar de objetivo sin terminarlo' : 'Cambiar por otro hábito') + '</button></div>';
    }
    if (ui.replacing === 'achieve') {
      return '<div class="ed-sec col replace open achieve">' +
        '<span class="ed-label">✦ ¡Lo conseguiste!</span>' +
        '<p class="ed-note">«' + esc(current || 'Tu objetivo') + '» se guarda en tu perfil como objetivo logrado, con sus fechas y los días que le dedicaste. ' +
          'Suma +' + F.XP_PER_OBJECTIVE + ' XP. ¿Cuál es tu siguiente objetivo?</p>' +
        '<input class="name-input" id="replaceInput" maxlength="40" enterkeyhint="done" autocomplete="off" placeholder="Tu siguiente objetivo o hobby" aria-label="Siguiente objetivo">' +
        '<div class="editor-row"><button type="button" class="link" data-replace="cancel">Cancelar</button>' +
          '<button type="button" class="done-btn" data-replace="go">Guardar y empezar</button></div>' +
      '</div>';
    }
    return '<div class="ed-sec col replace open">' +
      '<span class="ed-label">' + (isFocus ? 'Otro objetivo' : 'Nuevo hábito') + '</span>' +
      '<p class="ed-note">' + (current ? '«' + esc(current) + '» se queda en tu historial con sus días e hitos' + (isFocus ? ', pero no cuenta como conseguido' : '') + '. ' : '') +
        'El nuevo empieza hoy con la racha en cero. La XP ganada no se pierde.</p>' +
      '<input class="name-input" id="replaceInput" maxlength="40" enterkeyhint="done" autocomplete="off" placeholder="' + (isFocus ? 'Tu nuevo objetivo o hobby' : '¿Qué hábito quieres empezar?') + '" aria-label="Nombre del nuevo hábito">' +
      (isFocus ? '' : '<div class="chips">' + suggestionChips([current]) + '</div>') +
      '<div class="editor-row"><button type="button" class="link" data-replace="cancel">Cancelar</button>' +
        '<button type="button" class="done-btn" data-replace="go">Empezar de cero</button></div>' +
    '</div>';
  }

  // ── Tiempo dedicado (objetivo actual y hábitos con minutos) o páginas leídas ──
  function timeButton(state, id, key, ui, isFocus) {
    if (F.habitUnit(state, id, key) === 'pag') {
      var p = F.pagesOf(state, id, key);
      var ptext = p ? '📖 ' + p + (p === 1 ? ' página' : ' páginas') + (key === F.todayKey() ? ' hoy' : ' ese día') : '📖 Anotar páginas';
      return '<button type="button" class="time-btn" data-time="open" aria-expanded="' + (ui.timing === id) + '">' + ptext + '</button>';
    }
    var m = F.minutesOf(state, id, key), total = isFocus ? F.totalMinutes(state, id, key) : 0;
    var isToday = key === F.todayKey();
    var text = m ? '⏱ ' + F.formatMinutes(m, true) + (isToday ? ' hoy' : ' ese día') : '⏱ Anotar tiempo';
    if (total) text += ' · total ' + F.formatMinutes(total, true);
    return '<button type="button" class="time-btn" data-time="open" aria-expanded="' + (ui.timing === id) + '">' + text + '</button>';
  }

  function timePanel(state, id, key) {
    if (F.habitUnit(state, id, key) === 'pag') {
      var p = F.pagesOf(state, id, key);
      return '<div class="time-panel" role="group" aria-label="Páginas leídas">' +
        '<button type="button" data-time="-5" aria-label="Quitar 5 páginas"' + (p ? '' : ' disabled') + '>−5</button>' +
        '<b aria-live="polite">' + p + ' pág.</b>' +
        '<button type="button" data-time="5">+5</button>' +
        '<button type="button" data-time="10">+10</button>' +
        '<button type="button" data-time="20">+20</button>' +
      '</div>';
    }
    var m = F.minutesOf(state, id, key);
    return '<div class="time-panel" role="group" aria-label="Tiempo dedicado">' +
      '<button type="button" data-time="-15" aria-label="Quitar 15 minutos"' + (m ? '' : ' disabled') + '>−15</button>' +
      '<b aria-live="polite">' + (m ? F.formatMinutes(m) : '0 min') + '</b>' +
      (id !== F.focusId(state) ? '<button type="button" data-time="5">+5</button>' : '') +
      '<button type="button" data-time="15">+15</button>' +
      '<button type="button" data-time="30">+30</button>' +
      '<button type="button" data-time="60">+1 h</button>' +
    '</div>';
  }
  /** ¿Se anota tiempo o páginas en este hábito? (objetivo actual, ejercicio, estudio, lectura…). */
  function measured(state, id, key) { var u = F.habitUnit(state, id, key); return u === 'min' || u === 'pag'; }

  /** Solo en el objetivo actual: darlo por conseguido. */
  function achieveButton(isFocus, name) {
    if (!isFocus || !name) return '';
    return '<div class="ed-sec col achieve-sec"><span class="ed-label">Objetivo actual</span>' +
      '<button type="button" class="achieve-btn" data-replace="achieve">✦ Lo conseguí</button>' +
      '<span class="ed-note">Cuando lo termines, ciérralo aquí y elige el siguiente. Se guarda en tu perfil.</span></div>';
  }

  // ── Acciones ──────────────────────────────────────────────
  F.renderActions = function (state, ui) {
    var key = ui.selected;
    var focusId = F.focusId(state);
    var html = F.slotOrder(state).map(function (id) {
      var def = { id: id }, isFocus = id === focusId;
      var a = F.getAction(state, def.id);
      var done = F.isDone(state, def.id, key);
      var name = F.nameOn(state, def.id, key);
      var info = F.streakInfo(state, def.id, key), streak = info.n;
      var minimal = F.isMinimal(state, def.id, key);
      var total = F.totalDays(state, def.id, key);
      var formed = F.isFormed(state, def.id, key);
      var editing = ui.editing === def.id;
      var isToday = key === F.todayKey();
      // Hoy sin marcar: la racha de ayer sigue viva y se muestra «en juego».
      var pending = !done && streak > 0;

      // Avance: hasta 21 mientras el hábito se forma; después, entre una meta y la siguiente.
      var goal, from, progress;
      if (!formed) { goal = F.MILESTONE_DAYS; from = 0; }
      else { goal = F.nextMark(streak); from = F.prevMark(streak); }
      progress = Math.max(0, Math.min(100, (streak - from) / (goal - from) * 100));

      var style = ' style="--c:' + a.color + ';--c-soft:' + rgba(a.color, .10) + ';--c-line:' + rgba(a.color, .38) + ';--c-glow:' + rgba(a.color, .28) + '"';

      // Modo edición: nombre y color de la acción, dentro de la misma tarjeta.
      if (editing) {
        var swatches = F.PALETTE.map(function (c) {
          var on = c.toLowerCase() === a.color.toLowerCase();
          return '<button type="button" class="swatch' + (on ? ' on' : '') + '" data-color="' + c + '" style="--s:' + c + '"' +
            ' aria-label="Color ' + c + '" aria-pressed="' + on + '"></button>';
        }).join('');
        return '<div class="action editing" data-id="' + def.id + '"' + style + '>' +
          '<div class="editor">' + (ui.replacing ? replaceEditor(ui, name, isFocus) :
            '<input class="name-input" id="nameInput" maxlength="40" enterkeyhint="done" autocomplete="off" value="' + esc(name) +
              '" placeholder="Nombre del hábito' +
              '" aria-label="Nombre de la acción">' +
            '<div class="swatches" role="group" aria-label="Color">' + swatches + '</div>' +
            goalEditor(state, def.id) +
            miniEditor(state, def.id) +
            companionEditor(state, def.id) +
            reminderEditor(state, def.id, name, ui.addTime) +
            '<div class="editor-row"><span class="hint">Renombrar conserva la racha</span>' +
              '<button type="button" class="done-btn" data-finish="1">Listo</button></div>' +
            achieveButton(isFocus, name) +
            replaceEditor(ui, name, isFocus)) +
          '</div>' +
        '</div>';
      }

      var label = name
        ? '<span class="name">' + esc(name) + '</span>'
        : '<span class="name empty">' + (isFocus ? 'Tu objetivo o hobby actual' : 'Sin definir') + '</span>';

      var goalN = F.goalOf(state, def.id), multi = goalN > 1;
      var cnt = multi ? F.countOf(state, def.id, key) : 0;
      var meta;
      if (multi && !isToday) meta = 'Ese día: ' + cnt + ' de ' + goalN;
      else if (multi && !done) meta = 'Llevas ' + cnt + ' de ' + goalN + (isToday && !cnt ? ' · toca para sumar' : '');
      else if (minimal) meta = 'Hiciste lo mínimo · toca para completarlo';
      else if (pending && isToday && info.grace) meta = 'Ayer se quedó sin marcar: hazla hoy y la racha sigue';
      else if (pending && isToday) meta = 'Márcala y suma el día ' + (streak + 1);
      else if (streak === 0 && total) meta = (isToday ? 'Empieza otra racha' : 'Sin racha') + ' · llevas ' + total + (total === 1 ? ' día' : ' días') + ' en total';
      else if (streak === 0) meta = isToday ? 'Hoy empieza la racha' : 'Sin racha';
      else if (!formed) meta = 'Faltan ' + (F.MILESTONE_DAYS - streak) + ' para el hábito';
      else meta = 'Siguiente meta: ' + goal;
      // Si hubo cortes, el total recuerda que el progreso no se ha perdido.
      if (streak > 0 && total > streak && !minimal && !(multi && !done)) meta += ' · ' + total + ' en total';

      var cls = 'action' + (isFocus ? ' focus' : '') + (ui.timing === def.id ? ' timing' : '') + (done ? ' done' : '') + (formed ? ' formed' : '') + (pending ? ' pending' : '') + (minimal ? ' minimal' : '') +
        (ui.celebrate === def.id ? ' celebrate' : '');

      var badge = formed ? '<span class="badge" title="21 días seguidos alcanzados: meta simbólica">✦ Hábito</span>' : '';
      var count = streak > 0
        ? '<span class="streak" aria-label="' + streak + ' días seguidos"><b>' + streak + '</b><small>' + (streak === 1 ? 'día' : 'días') + '</small></span>'
        : '';

      // El círculo es el botón accesible (teclado y lector de pantalla); tocar cualquier parte de la tarjeta también marca.
      var ariaName = esc(name || 'Hábito sin definir');
      var check = multi
        ? '<button type="button" class="check ring" style="--p:' + Math.min(100, cnt / goalN * 100) + '%" aria-label="' + ariaName + ': ' + cnt + ' de ' + goalN + '. Sumar uno"><b aria-hidden="true">' + cnt + '</b></button>'
        : '<button type="button" class="check" aria-pressed="' + done + '" aria-label="' + ariaName + (minimal ? ' (lo mínimo)' : '') + (streak ? ', ' + streak + ' días seguidos' : '') + '"></button>';
      var minus = multi && cnt > 0
        ? '<button class="minus" data-minus="' + def.id + '" aria-label="Quitar uno (llevas ' + cnt + ')">−</button>'
        : '';
      var comp = isToday ? F.companionOf(state, def.id) : '';
      return '<div class="' + cls + (multi ? ' multi' : '') + '" data-id="' + def.id + '"' + style + '>' +
          check +
          '<span class="body">' + (isFocus ? '<span class="focus-tag">Objetivo actual</span>' : '') +
            '<span class="title">' + label + badge + '</span>' +
            '<span class="meta">' + meta + '</span>' +
            '<span class="track"><span class="fill" style="width:' + progress + '%"></span></span>' +
            (!done && !multi && key <= F.todayKey() && F.canMinimal(state, def.id)
              ? '<button type="button" class="mini-btn" data-mini="' + def.id + '">o lo mínimo: ' + esc(F.miniOf(state, def.id)) + '</button>' : '') +
            (name && measured(state, def.id, key) ? timeButton(state, def.id, key, ui, isFocus) : '') +
          '</span>' +
          count + minus +
          (comp ? '<a class="comp" href="' + esc(comp) + '" target="_blank" rel="noopener noreferrer" aria-label="Abrir ' + esc(F.companionLabel(comp)) + ' para acompañar «' + esc(name || 'este hábito') + '»" title="' + esc(F.companionLabel(comp)) + '">♪</a>' : '') +
          '<button class="edit" data-edit="' + def.id + '" aria-label="Editar ' + (name ? '«' + esc(name) + '»' : 'este hábito') + ': nombre, color y avisos">✎</button>' +
          (ui.timing === def.id && name && measured(state, def.id, key) ? timePanel(state, def.id, key) : '') +
        '</div>';
    }).join('');
    $('actions').innerHTML = html;

    var today = F.todayKey();
    $('dayLabel').textContent = key === today ? 'Hoy' : F.longDate(key);
    $('daySub').textContent = key === today ? F.longDate(key) : 'Día anterior · puedes corregirlo';
    $('backToday').hidden = key === today;

    var n = F.countDone(state, key), total = F.ACTIONS_DEF.length, perfect = F.isPerfect(state, key);
    $('dayCount').className = 'day-count' + (perfect ? ' full' : '');
    $('dayCount').innerHTML = F.slotOrder(state).map(function (id) {
      var a = F.getAction(state, id);
      return '<i class="' + (F.isDone(state, id, key) ? 'on' : '') + (F.isMinimal(state, id, key) ? ' min' : '') + '" style="--c:' + a.color + '"></i>';
    }).join('') + '<span>' + (perfect ? 'Día completo' : n === total ? '5 / 5 · con mínimos' : n + ' / ' + total) + '</span>';

    if (ui.editing) {
      var input = $('nameInput');
      if (input && ui.focusName) { input.focus(); input.select(); }
      ui.focusName = false;
    }
  };

  // ── Calendario ────────────────────────────────────────────
  F.renderCalendar = function (state, ui) {
    var y = ui.calYear, m = ui.calMonth;
    var today = F.todayKey();
    var first = new Date(y, m, 1);
    var offset = (first.getDay() + 6) % 7; // semana empieza en lunes
    var days = new Date(y, m + 1, 0).getDate();

    var cells = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(function (d) { return '<span class="wd">' + d + '</span>'; });
    for (var i = 0; i < offset; i++) cells.push('<span></span>');
    for (var d = 1; d <= days; d++) {
      var key = F.dateKey(new Date(y, m, d));
      var n = F.countDone(state, key);
      var future = key > today;
      var cls = 'day' + (key === today ? ' today' : '') + (key === ui.selected ? ' sel' : '') +
        (n === 5 ? ' full' : n >= 2 ? ' hi' : ''); // `hi`: fondo más claro, el número pasa a texto claro (contraste AA)
      cells.push('<button class="' + cls + '" data-date="' + key + '"' + (future ? ' disabled' : '') +
        (key === today ? ' aria-current="date"' : '') + (future ? '' : ' aria-pressed="' + (key === ui.selected) + '"') +
        ' style="--lvl:' + (n / 5) + '" aria-label="' + F.longDate(key) + ', ' + n + ' de 5">' + d + '</button>');
    }
    $('calGrid').innerHTML = cells.join('');
    $('calTitle').textContent = F.MONTHS[m] + ' ' + y;
    var now = new Date();
    $('calNext').disabled = y > now.getFullYear() || (y === now.getFullYear() && m >= now.getMonth());
  };

  // ── Experiencia ───────────────────────────────────────────
  F.renderXp = function (state, ui) {
    var info = F.levelInfo(state.xp);
    var rank = F.rankOf(info.level), next = F.nextRank(info.level);
    $('lvlValue').textContent = info.level;
    $('rkGlyph').innerHTML = F.rankGlyph(rank);
    $('lvlFill').style.width = info.pct + '%';
    $('xpValue').textContent = info.into;
    $('xpNext').textContent = info.need;
    $('xpToggle').setAttribute('aria-label', 'Nivel ' + info.level + ', rango ' + rank.name + ', ' + state.xp + ' XP en total');
    var panel = $('xpPanel');
    panel.hidden = !ui.xpOpen;
    $('xpToggle').setAttribute('aria-expanded', ui.xpOpen);
    if (!ui.xpOpen) return;
    var total = F.totalCompletions(state);
    var list = state.milestones.length
      ? state.milestones.slice().reverse().map(function (m) {
          return '<li><span class="ml-name">' + esc(m.name || 'Hábito sin nombre') + '</span>' +
            '<span class="ml-date">' + m.days + ' días · ' + F.longDate(m.date) + '</span></li>';
        }).join('')
      : '<li class="ml-empty">Aún ninguno. Llega con ' + F.MILESTONE_DAYS + ' días seguidos.</li>';
    var perfect = F.perfectDays(state);
    var habits = F.ACTIONS_DEF.map(function (def) {
      var best = F.bestStreak(state, def.id, true);
      var now = F.streakFor(state, def.id, F.todayKey());
      var all = F.totalDays(state, def.id, F.todayKey());
      var a = F.getAction(state, def.id);
      var name = F.nameOn(state, def.id, F.todayKey()) || 'Sin definir';
      return '<li style="--c:' + a.color + '"><span class="hb-name">' + esc(name) +
        (F.isFormed(state, def.id, F.todayKey()) ? ' <span class="hb-star">✦</span>' : '') + '</span>' +
        '<span class="hb-num">' + now + ' <small>· mejor ' + best + ' · total ' + all + '</small></span></li>';
    }).join('');
    var unlocks = F.nextUnlocks(state, 3).map(function (u) {
      return '<li><span class="nu-lv">Nivel ' + u.level + '</span><span>' + esc(u.text) + '</span></li>';
    }).join('');
    var hist = F.levelHistory(state).slice(-5).reverse().map(function (h) {
      return '<li><span class="ml-name">Nivel ' + h.level + (F.rankOf(h.level).from === h.level ? ' · ' + F.rankOf(h.level).name : '') + '</span>' +
        '<span class="ml-date">' + F.longDate(h.date) + '</span></li>';
    }).join('');
    var ranks = F.RANKS.map(function (r) {
      var on = info.level >= r.from;
      return '<li class="rk-step' + (on ? ' on' : '') + (r === rank ? ' cur' : '') + '" style="--rk:' + r.color + '" title="' + esc(r.name + ' · desde el nivel ' + r.from) + '">' +
        F.rankGlyph(r) + '<span>' + r.name + '</span></li>';
    }).join('');
    panel.innerHTML =
      '<div class="rk-head" style="--rk:' + rank.color + '">' + F.rankGlyph(rank, 'big') +
        '<div><p class="lv-big">' + rank.name + ' · Nivel ' + info.level + '</p>' +
        '<p class="xp-line">' + esc(rank.text) + '</p></div></div>' +
      '<ol class="rk-path" aria-label="Rangos">' + ranks + '</ol>' +
      '<p class="xp-line">' + state.xp + ' XP en total · faltan ' + (info.need - info.into) + ' para el nivel ' + (info.level + 1) +
        (next ? ' · ' + (F.xpForLevel(next.from) - state.xp) + ' para ' + next.name : '') + '</p>' +
      '<p class="xp-line">' + total + ' acciones · ' + perfect + (perfect === 1 ? ' día completo' : ' días completos') + ' · ' +
        state.milestones.length + (state.milestones.length === 1 ? ' hito' : ' hitos') + '</p>' +
      (unlocks ? '<p class="sec">Próximos desbloqueos</p><ul class="nu">' + unlocks + '</ul>' : '') +
      '<p class="sec">Rachas (actual · mejor · días en total)</p><ul class="hb">' + habits + '</ul>' +
      '<p class="sec">Hábitos formados</p><ul class="ml">' + list + '</ul>' +
      (hist ? '<p class="sec">Últimos niveles</p><ul class="ml">' + hist + '</ul>' : '') +
      '<p class="fine">+' + F.XP_PER_COMPLETION + ' por acción · +' + F.XP_PER_PERFECT_DAY + ' por día completo · +' +
        F.XP_PER_MILESTONE + ' por cada ' + F.MILESTONE_DAYS + ' días seguidos · +' + F.XP_PER_MINIMAL + ' por hacer lo mínimo. ' +
        (F.GRACE_DAYS ? 'Si un día se te pasa y vuelves al siguiente, la racha sigue (una vez cada ' + F.GRACE_COOLDOWN + ' días). ' : '') +
        'Los 21 días son una meta simbólica.</p>';
  };

  // ── Nube ──────────────────────────────────────────────────
  var CLOUD_LABEL = {
    out: 'Sin copia en la nube', code: 'Revisa tu correo', busy: 'Sincronizando…',
    ok: 'Guardado en la nube', error: 'Error de nube', offline: 'Sin conexión · guardado aquí'
  };

  function ago(ms) {
    var s = Math.round((Date.now() - ms) / 1000);
    if (s < 60) return 'hace un momento';
    var m = Math.round(s / 60);
    return m < 60 ? 'hace ' + m + ' min' : 'hace ' + Math.round(m / 60) + ' h';
  }

  // ── Avisos: botón visible y panel con todas las horas ─────
  F.renderRem = function (state, ui) {
    var btn = $('remToggle'), panel = $('remPanel');
    if (!F.cloud.enabled() || !F.push.supported()) { btn.hidden = true; panel.hidden = true; return; }
    var st = F.push.status, n = 0;
    for (var k in state.reminders.items) n += F.reminderTimes(state, k).length;
    btn.hidden = false;
    var on = st === 'on' && n;
    var need = n && st !== 'on' && st !== 'unsupported';
    btn.className = 'cloud-btn rem-btn' + (on ? ' st-ok' : need ? ' need' : st === 'on' ? ' st-code' : '');
    btn.textContent = on ? 'Avisos activos (' + n + ')'
      : st === 'on' ? 'Avisos: elige las horas' : need ? 'Activa los avisos aquí' : 'Activar avisos';
    btn.setAttribute('aria-expanded', !!ui.remOpen);
    panel.hidden = !ui.remOpen;
    if (!ui.remOpen) return;

    var head;
    if (st === 'needs-login') head = '<p class="cl-txt">Para recibir avisos, primero entra en la copia en la nube.</p>' +
      '<button class="push-on" data-rem="login">Entrar con mi correo</button>';
    else if (st === 'denied') head = '<p class="cl-txt">Las notificaciones están bloqueadas para Constante.</p>' +
      '<p class="cl-sub">Ajustes del teléfono → Apps → Constante (o Chrome) → Notificaciones → Permitir. Luego vuelve aquí.</p>';
    else if (st === 'unsupported') head = '<p class="cl-txt">' + PUSH_TEXT.unsupported + '</p>';
    else if (st === 'busy') head = '<p class="cl-txt">Activando…</p>';
    else if (st === 'on') head = '<p class="cl-txt">Avisos activos en este dispositivo.</p>' +
      '<p class="cl-sub">Llegan a la hora elegida (hasta 5 min después) solo si ese hábito aún no está hecho.</p>' +
      '<div class="cl-row"><button data-rem="test">Enviarme un aviso de prueba</button>' +
      '<button class="cl-link" data-rem="off">Desactivar en este dispositivo</button></div>';
    else head = '<p class="cl-txt">' + (n ? 'Tus hábitos ya tienen horas de aviso, pero en este móvil aún no están activados: no te llegará nada hasta que los actives.'
        : 'Te avisamos a la hora que elijas si un hábito sigue sin hacer.') + '</p>' +
      '<button class="push-on" data-rem="on">Activar avisos en este dispositivo</button>';
    if (F.push.error) head += '<p class="cl-err">' + esc(F.push.error) + '</p>';
    if (F.push.info) head += '<p class="cl-sub ok">' + esc(F.push.info) + '</p>';

    var rows = F.slotOrder(state).map(function (id) {
      var a = F.getAction(state, id), name = F.nameOn(state, id, F.todayKey());
      if (!name) return '';
      return '<li style="--c:' + a.color + ';--c-line:' + rgba(a.color, .38) + '"><span class="rm-name">' + esc(name) + '</span>' +
        reminderChips(state, id, name, ui.addTime, 'panel') + '</li>';
    }).join('');
    panel.innerHTML = head + '<p class="sec">Horas de aviso</p><ul class="rm-list">' + rows + '</ul>';
  };

  /** Logotipo «G» de Google (colores oficiales), para el botón de acceso. */
  var GOOGLE_G = '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">' +
    '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>' +
    '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>' +
    '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>' +
    '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

  F.renderCloud = function (ui) {
    var c = F.cloud, btn = $('cloudToggle'), panel = $('cloudPanel');
    if (!c.enabled()) { btn.hidden = true; panel.hidden = true; return; }
    btn.hidden = false;
    btn.className = 'cloud-btn st-' + c.status;
    btn.textContent = CLOUD_LABEL[c.status] || '';
    btn.setAttribute('aria-expanded', ui.cloudOpen);
    panel.hidden = !ui.cloudOpen;
    if (!ui.cloudOpen) return;

    var err = c.error ? '<p class="cl-err">' + esc(c.error) + '</p>' : '';
    var html;
    if (!c.hasSession() && !c.codeSent) {
      var google = c.providers && c.providers.google;
      html = (google
        ? '<button type="button" class="cl-google" data-cloud="google">' + GOOGLE_G + 'Continuar con Google</button>' +
          '<p class="cl-or"><span>o con tu correo</span></p>'
        : '') +
        '<form id="emailForm"><p class="cl-txt">' + (google ? 'Te enviaremos un enlace para entrar.' : 'Escribe tu correo y te enviaremos un enlace para entrar.') + '</p>' +
        '<input name="email" type="email" required autocomplete="email" placeholder="tu@correo.com" value="' + esc(c.email) + '">' +
        '<button type="submit">' + (c.status === 'busy' ? 'Enviando…' : 'Enviar enlace') + '</button></form>' + err;
    } else if (!c.hasSession()) {
      html = '<p class="cl-txt">Abre el enlace que te enviamos a ' + esc(c.email) + '.</p>' +
        '<p class="cl-sub">Ábrelo en este mismo dispositivo. Si no llega en unos minutos, revisa la carpeta de spam.</p>' + err +
        '<button class="cl-link" data-cloud="back">Cambiar correo</button>';
    } else {
      html = '<p class="cl-txt">' + esc(c.email || 'Sesión iniciada') + '</p>' +
        '<p class="cl-sub">' + (c.lastSync ? 'Última copia ' + ago(c.lastSync) : 'Aún sin copia') + '</p>' + err +
        '<div class="cl-row"><button data-cloud="sync">Sincronizar ahora</button>' +
        '<button class="cl-link" data-cloud="logout">Cerrar sesión</button></div>';
    }
    html += '<p class="sec">Tus datos</p>' +
      '<p class="cl-sub">Una copia en un archivo, para guardarla donde quieras. Importar la combina con lo que ya tienes, sin borrar nada.</p>' +
      '<div class="cl-data"><button class="pill ghost" data-cloud="export">Descargar mis datos</button>' +
      '<button class="pill ghost" data-cloud="import">Importar</button></div>';
    panel.innerHTML = html;
  };

  // ── Descanso (sueño) ──────────────────────────────────────
  /** Línea de sueño bajo la fecha: «Me acuesto / Me levanto», lo dormido y un consejo suave. */
  F.renderSleep = function (state, ui) {
    var key = ui.selected, today = F.todayKey(), box = $('sleep');
    if (key > today) { box.innerHTML = ''; return; }
    var night = F.sleepOf(state, key), m = F.sleepMinutes(state, key);
    var open = key === today ? F.sleepOpen(state) : 0;
    var html = '';
    if (ui.sleepEdit === key) {
      var o = F.sleepOpen(state);
      var bed = night ? night.bed : o ? F.timeOf(o) : '23:00';
      var wake = night ? night.wake : '07:00';
      html = '<form class="sl-form" id="sleepForm">' +
        '<div class="sl-time">Me acosté ' + timePicker('bed', bed, 'Me acosté') + '</div>' +
        '<div class="sl-time">Me levanté ' + timePicker('wake', wake, 'Me levanté') + '</div>' +
        '<div class="sl-btns"><button type="submit" class="sl-go">Guardar</button>' +
        (night ? '<button type="button" data-sleep="clear">Borrar</button>' : '') +
        '<button type="button" data-sleep="close">Cancelar</button></div>' +
        '<p class="sl-note">La noche que termina ' + (key === today ? 'hoy' : 'ese día') + '. Para adultos se suelen recomendar 7 horas o más; esto orienta, no es una evaluación médica.</p>' +
      '</form>';
    } else {
      var main;
      if (open) {
        main = '<span class="sl-sum sl-open">☾ En la cama desde ' + F.formatTimeThe(F.timeOf(open)) + '</span>';
      } else if (night) {
        var lvl = F.sleepLevel(m);
        main = '<button type="button" class="sl-sum lv-' + lvl + '" data-sleep="edit" aria-label="Sueño: ' + F.formatSleep(m) + ', ' + F.SLEEP_WORDS[lvl] + '. Cambiar las horas">' +
          '☾ Dormiste <b>' + F.formatSleep(m) + '</b> · ' + F.SLEEP_WORDS[lvl] + ' <span>' + F.formatTime(night.bed) + ' – ' + F.formatTime(night.wake) + '</span></button>';
      } else {
        main = '<button type="button" class="sl-sum sl-empty" data-sleep="edit">☾ ' + (key === today ? 'Anotar cómo dormiste' : 'Anotar el sueño de esa noche') + '</button>';
      }
      var btn = key !== today ? '' : open
        ? '<button type="button" class="sl-act" data-sleep="wake">Me levanto</button><button type="button" class="sl-x" data-sleep="cancel" aria-label="Quitar «Me acuesto»">×</button>'
        : '<button type="button" class="sl-act" data-sleep="bed">☾ Me acuesto</button>';
      html = '<div class="sl-row">' + main + btn + '</div>';
      var week = F.sleepAverage(state, key, 7);
      if (night && week.nights >= 2) html += '<p class="sl-line">Media de 7 días: ' + F.formatSleep(week.avg) + ' (' + week.nights + ' noches)</p>';
      var hint = F.sleepHint(state, key);
      if (hint) html += '<p class="sl-line sl-hint">' + esc(hint) + '</p>';
    }
    box.innerHTML = html;
  };

  // ── Mensaje discreto ──────────────────────────────────────
  /** Mensaje breve abajo. `action` opcional: { label, run } añade un botón (p. ej. «Compartir»). */
  F.notify = function (text, action) {
    var t = $('notice');
    t.textContent = '';
    var msg = document.createElement('span');
    msg.textContent = text;
    t.appendChild(msg);
    t.classList.toggle('has-action', !!action);
    if (action) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'notice-btn';
      b.textContent = action.label;
      b.addEventListener('click', function () { t.classList.remove('show'); action.run(); });
      t.appendChild(b);
    }
    t.classList.add('show');
    // Tiempo para leerlo: más largo si el mensaje es largo (las celebraciones juntan varias frases).
    t._left = Math.max(action ? 9000 : 5200, String(text).length * 70);
    t._from = Date.now();
    clearTimeout(t._timer);
    if (!t._paused) t._timer = setTimeout(hideNotice, t._left);
    if (!t._bound) {
      t._bound = true;
      // Con el puntero o el foco encima, el mensaje espera (WCAG 2.2.1: tiempo ajustable).
      var pause = function () {
        if (t._paused) return;
        t._paused = true;
        clearTimeout(t._timer);
        t._left = Math.max(1500, t._left - (Date.now() - t._from));
      };
      var resume = function () {
        if (!t._paused || t.matches(':hover') || t.contains(document.activeElement)) return;
        t._paused = false;
        t._from = Date.now();
        if (t.classList.contains('show')) t._timer = setTimeout(hideNotice, t._left);
      };
      t.addEventListener('mouseenter', pause);
      t.addEventListener('focusin', pause);
      t.addEventListener('mouseleave', resume);
      t.addEventListener('focusout', function () { setTimeout(resume, 0); });
    }
  };
  function hideNotice() { $('notice').classList.remove('show'); }
})(window.FIVE);
