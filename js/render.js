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

  // ── Acciones ──────────────────────────────────────────────
  F.renderActions = function (state, ui) {
    var key = ui.selected;
    var html = F.ACTIONS_DEF.map(function (def) {
      var a = F.getAction(state, def.id);
      var done = F.isDone(state, def.id, key);
      var name = F.nameOn(state, def.id, key);
      var streak = F.streakFor(state, def.id, key);
      var reached = F.hasMilestone(state, def.id, key);
      var editing = ui.editing === def.id;
      var progress = Math.min(streak, F.MILESTONE_DAYS) / F.MILESTONE_DAYS * 100;

      var label;
      if (editing) {
        label = '<input class="name-input" id="nameInput" maxlength="40" value="' + esc(name) +
          '" placeholder="' + (def.id === 'quinta' ? 'Nombre de la quinta acción' : 'Nombre del hobby') +
          '" aria-label="Nombre de la acción">';
      } else if (name) {
        label = '<span class="name">' + esc(name) + '</span>';
      } else {
        label = '<span class="name empty">Quinta acción · sin definir</span>';
      }

      var meta = streak === 0 ? 'Sin racha' :
        streak >= F.MILESTONE_DAYS ? 'Día ' + streak :
        'Día ' + streak + ' de ' + F.MILESTONE_DAYS;

      var cls = 'action' + (done ? ' done' : '') + (reached ? ' reached' : '') +
        (ui.celebrate === def.id ? ' celebrate' : '');

      return '<div class="' + cls + '" data-id="' + def.id + '" role="button" tabindex="0" aria-pressed="' + done + '"' +
        ' style="--c:' + a.color + ';--c-soft:' + rgba(a.color, .10) + ';--c-line:' + rgba(a.color, .38) + '">' +
          '<span class="check" aria-hidden="true"></span>' +
          '<span class="body">' + label +
            '<span class="meta">' + meta + (reached ? ' <span class="mark" title="Hito de 21 días alcanzado">✦</span>' : '') + '</span>' +
            '<span class="track"><span class="fill" style="width:' + progress + '%"></span></span>' +
          '</span>' +
          (def.editable && !editing ? '<button class="edit" data-edit="' + def.id + '" aria-label="Editar nombre">✎</button>' : '') +
        '</div>';
    }).join('');
    $('actions').innerHTML = html;

    var today = F.todayKey();
    $('dayLabel').textContent = key === today ? 'Hoy' : F.longDate(key);
    $('daySub').textContent = key === today ? F.longDate(key) : 'Día anterior · puedes corregirlo';
    $('backToday').hidden = key === today;

    if (ui.editing) {
      var input = $('nameInput');
      if (input) { input.focus(); input.select(); }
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
        (n === 5 ? ' full' : '');
      cells.push('<button class="' + cls + '" data-date="' + key + '"' + (future ? ' disabled' : '') +
        ' style="--lvl:' + (n / 5) + '" aria-label="' + F.longDate(key) + ', ' + n + ' de 5">' + d + '</button>');
    }
    $('calGrid').innerHTML = cells.join('');
    $('calTitle').textContent = F.MONTHS[m] + ' ' + y;
    var now = new Date();
    $('calNext').disabled = y > now.getFullYear() || (y === now.getFullYear() && m >= now.getMonth());
  };

  // ── Experiencia ───────────────────────────────────────────
  F.renderXp = function (state, ui) {
    $('xpValue').textContent = state.xp;
    var panel = $('xpPanel');
    panel.hidden = !ui.xpOpen;
    $('xpToggle').setAttribute('aria-expanded', ui.xpOpen);
    if (!ui.xpOpen) return;
    var total = F.totalCompletions(state);
    var list = state.milestones.length
      ? state.milestones.slice().reverse().map(function (m) {
          return '<li><span class="ml-name">' + esc(m.name || 'Quinta acción') + '</span>' +
            '<span class="ml-date">' + m.days + ' días · ' + F.longDate(m.date) + '</span></li>';
        }).join('')
      : '<li class="ml-empty">Aún no hay hitos. El primero llega a los ' + F.MILESTONE_DAYS + ' días seguidos.</li>';
    panel.innerHTML =
      '<p class="xp-line">' + total + ' acciones completadas · ' + state.milestones.length +
        (state.milestones.length === 1 ? ' hito' : ' hitos') + '</p>' +
      '<ul class="ml">' + list + '</ul>';
  };

  // ── Nube ──────────────────────────────────────────────────
  var CLOUD_LABEL = {
    out: 'Sin copia en la nube', code: 'Esperando código', busy: 'Sincronizando…',
    ok: 'Guardado en la nube', error: 'Error de nube', offline: 'Sin conexión · guardado aquí'
  };

  function ago(ms) {
    var s = Math.round((Date.now() - ms) / 1000);
    if (s < 60) return 'hace un momento';
    var m = Math.round(s / 60);
    return m < 60 ? 'hace ' + m + ' min' : 'hace ' + Math.round(m / 60) + ' h';
  }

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
      html = '<form id="emailForm"><p class="cl-txt">Escribe tu correo y te enviaremos un código para entrar.</p>' +
        '<input name="email" type="email" required autocomplete="email" placeholder="tu@correo.com" value="' + esc(c.email) + '">' +
        '<button type="submit">' + (c.status === 'busy' ? 'Enviando…' : 'Enviar código') + '</button></form>' + err;
    } else if (!c.hasSession()) {
      html = '<form id="codeForm"><p class="cl-txt">Revisa ' + esc(c.email) +
        '. Escribe el código o abre el enlace del correo en este dispositivo.</p>' +
        '<input name="code" inputmode="numeric" autocomplete="one-time-code" required placeholder="Código">' +
        '<button type="submit">' + (c.status === 'busy' ? 'Comprobando…' : 'Entrar') + '</button></form>' + err +
        '<button class="cl-link" data-cloud="back">Cambiar correo</button>';
    } else {
      html = '<p class="cl-txt">' + esc(c.email || 'Sesión iniciada') + '</p>' +
        '<p class="cl-sub">' + (c.lastSync ? 'Última copia ' + ago(c.lastSync) : 'Aún sin copia') + '</p>' + err +
        '<div class="cl-row"><button data-cloud="sync">Sincronizar ahora</button>' +
        '<button class="cl-link" data-cloud="logout">Cerrar sesión</button></div>';
    }
    panel.innerHTML = html;
  };

  // ── Mensaje discreto ──────────────────────────────────────
  F.notify = function (text) {
    var t = $('notice');
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove('show'); }, 5200);
  };
})(window.FIVE);
