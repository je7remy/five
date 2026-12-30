/**
 * app.js — Arranque y eventos. Une las piezas: estado → acciones → render.
 */
(function (F) {
  var state = F.load();
  var now = new Date();
  var ui = {
    selected: F.todayKey(),
    calYear: now.getFullYear(),
    calMonth: now.getMonth(),
    editing: null,
    focusName: false,
    celebrate: null,
    xpOpen: false,
    cloudOpen: false,
    profileOpen: false,
    profileEdit: false,
    focusProfile: false,
    confirmBuy: null,
    timing: null,
    addTime: null, // selector de hora de aviso abierto: { id, where: 'edit' | 'panel', value }
    replacing: false,
    setup: false,
    missionsOpen: (function () { try { return localStorage.getItem('five.missions') !== '0'; } catch (_) { return true; } })(),
    missionOpen: null,
    missionJust: null
  };

  // Si el navegador no deja guardar (almacenamiento lleno o bloqueado), se avisa una vez:
  // antes fallaba en silencio y lo marcado se perdía al cerrar.
  var saveWarned = false;
  F.onSaveError = function () {
    if (saveWarned) return;
    saveWarned = true;
    setTimeout(function () {
      F.notify('No se pudo guardar en este dispositivo: el almacenamiento está lleno o bloqueado. ' +
        (F.cloud.hasSession() ? 'Tu copia en la nube sigue guardándose.' : 'Lo que marques podría perderse al cerrar la app.'));
    }, 0);
  };

  function commit() {
    var done = F.checkChallenges(state);
    F.ensureMissions(state);
    var missions = F.checkMissions(state);
    state.xp = F.computeXp(state);
    F.recordEarned(state);
    if (missions.length) celebrateMissions(missions);
    if (done.length) {
      // Después de la celebración del toque, para no taparla.
      setTimeout(function () {
        F.notify('Desafío cumplido: ' + done.map(function (c) { return c.tpl.name; }).join(', ') + ' · +' +
          done.reduce(function (n, c) { return n + F.challengeXp(c.id); }, 0) + ' XP');
        F.buzz([15, 50, 30]);
      }, missions.length ? 5200 : 2600);
    }
    F.save(state);
    F.cloud.schedule();
  }

  /**
   * Misión cumplida: la fila brilla un momento y, tras la celebración del toque, un aviso con su
   * nombre y la XP. La XP ya está en el total (sale del estado, nunca se suma dos veces).
   */
  function celebrateMissions(ids) {
    ui.missionJust = ids[ids.length - 1];
    setTimeout(function () { ui.missionJust = null; }, 1500);
    setTimeout(function () {
      var row = document.querySelector('#missions [data-mid="' + ids[ids.length - 1] + '"]');
      if (row) F.burst(row, ids.map(function (id) { return F.getAction(state, id.split('@')[0]).color; }).concat(['#ffffff']), 18);
      F.notify('Misión cumplida: ' + ids.map(function (id) { return '«' + F.missionText(state, id).name + '»'; }).join(', ') + ' · +' +
        ids.reduce(function (n, id) { return n + F.missionXp(state.missions[id]); }, 0) + ' XP');
      F.buzz([12, 40, 24]);
    }, 2600);
  }

  function render() {
    F.applyTheme(state);
    F.renderActions(state, ui);
    F.renderMissions(state, ui);
    F.renderSleep(state, ui);
    F.renderCalendar(state, ui);
    F.renderXp(state, ui);
    F.renderCloud(ui);
    F.renderRem(state, ui);
    F.renderMe(state);
    F.renderProfile(state, ui);
    F.renderSetup(state, ui);
    F.renderStickers(state);
  }

  /** Logros (decoraciones que se ganan) que ya están desbloqueados. */
  function earnedIds() {
    // commit() anota cada logro al cumplirse (F.recordEarned), así que basta con mirar `earned`.
    return Object.keys(state.earned || {});
  }

  function selectDate(key) {
    ui.selected = key;
    ui.editing = null;
    ui.timing = null;
    ui.sleepEdit = null;
    var d = F.parseKey(key);
    ui.calYear = d.getFullYear();
    ui.calMonth = d.getMonth();
    render();
  }

  /**
   * Un toque: marca completa, desmarca, o (si solo se hizo lo mínimo) la completa.
   * `minimal`: marcar solo la versión mínima (botón «o lo mínimo»).
   */
  function toggle(id, minimal) {
    var key = ui.selected;
    if (key > F.todayKey()) return;
    var upgrading = !minimal && F.isMinimal(state, id, key);
    var marking = upgrading || !F.isDone(state, id, key);
    var levelBefore = F.levelInfo(state.xp).level;
    var xpBefore = state.xp;
    var earnedBefore = marking ? earnedIds() : [];
    var perfectBefore = F.isPerfect(state, key);

    F.setDone(state, id, key, marking, minimal);
    var added = F.detectMilestones(state);
    commit();
    ui.celebrate = added.length ? added[added.length - 1].action : null;
    render();
    ui.celebrate = null;
    if (marking) celebrate(id, key, added, levelBefore, state.xp - xpBefore, earnedBefore, { minimal: minimal, upgrading: upgrading, perfectBefore: perfectBefore });
  }

  /** Acciones de varias veces al día: cada toque suma (o resta) una vez. */
  function addOne(id, delta) {
    var key = ui.selected;
    if (key > F.todayKey()) return;
    var wasDone = F.isDone(state, id, key);
    var levelBefore = F.levelInfo(state.xp).level;
    var xpBefore = state.xp;
    var earnedBefore = earnedIds();

    var n = F.addCount(state, id, key, delta);
    var added = F.detectMilestones(state);
    commit();
    ui.celebrate = added.length ? added[added.length - 1].action : null;
    render();
    ui.celebrate = null;

    var card = list.querySelector('[data-id="' + id + '"]');
    if (!wasDone && F.isDone(state, id, key)) {
      celebrate(id, key, added, levelBefore, state.xp - xpBefore, earnedBefore);
    } else if (delta > 0) {
      F.replay(card, 'pop');
      F.floatText(card, n + ' / ' + F.goalOf(state, id), F.getAction(state, id).color);
      F.buzz(10);
    } else {
      F.buzz(6);
    }
  }

  /**
   * Tiempo o páginas de un hábito (el objetivo actual y los hábitos que se miden así):
   * abrir/cerrar el panel o sumar/restar.
   */
  function timeAction(id, what) {
    var key = ui.selected;
    if (what === 'open') { ui.timing = ui.timing === id ? null : id; return F.renderActions(state, ui); }
    if (what === 'close') { ui.timing = null; return F.renderActions(state, ui); }
    if (key > F.todayKey()) return;
    var delta = +what, wasDone = F.isDone(state, id, key);
    var levelBefore = F.levelInfo(state.xp).level, xpBefore = state.xp, earnedBefore = earnedIds();
    if (F.habitUnit(state, id, key) === 'pag') F.addPages(state, id, key, delta);
    else F.addMinutes(state, id, key, delta);
    var added = F.detectMilestones(state);
    commit();
    render();
    if (!wasDone && F.isDone(state, id, key)) celebrate(id, key, added, levelBefore, state.xp - xpBefore, earnedBefore);
    else F.buzz(8);
  }

  function tap(id) {
    if (F.goalOf(state, id) > 1) addOne(id, 1); else toggle(id, false);
  }

  /** Redibuja la tarjeta en edición sin perder lo escrito en el nombre. */
  /**
   * Redibuja sin perder lo que se está escribiendo en la tarjeta en edición (nombre, versión
   * mínima, enlace o nuevo hábito), ni el foco ni la posición del cursor.
   */
  var TYPING = ['nameInput', 'miniInput', 'compInput', 'replaceInput'];
  function keepTyping(draw) {
    var vals = {}, act = document.activeElement;
    var focused = act && TYPING.indexOf(act.id) !== -1 ? act.id : null, sel = null;
    if (focused) { try { sel = [act.selectionStart, act.selectionEnd]; } catch (_) {} }
    TYPING.forEach(function (id) { var el = document.getElementById(id); if (el) vals[id] = el.value; });
    draw();
    TYPING.forEach(function (id) { var el = document.getElementById(id); if (el && vals[id] !== undefined) el.value = vals[id]; });
    var again = focused && document.getElementById(focused);
    if (again && document.activeElement !== again) {
      again.focus({ preventScroll: true });
      // Los campos de tipo url no admiten selección: se ignora.
      try { if (sel && sel[0] !== null) again.setSelectionRange(sel[0], sel[1]); } catch (_) {}
    }
  }
  function rerenderEditing() { keepTyping(function () { F.renderActions(state, ui); }); }

  /** Reconocimiento al marcar: +XP, día completo, metas de racha y subida de nivel. */
  function celebrate(id, key, added, levelBefore, gained, earnedBefore, how) {
    how = how || {};
    var card = list.querySelector('[data-id="' + id + '"]');
    var color = F.getAction(state, id).color;
    var info = F.streakInfo(state, id, key), streak = info.n;
    var full = F.isPerfect(state, key) && !how.perfectBefore;
    var level = F.levelInfo(state.xp).level;
    var colors = state.actions.map(function (a) { return a.color; });
    var name = F.nameOn(state, id, key) || 'Tu hábito';
    var msgs = [];

    F.replay(card, 'pop');
    var late = F.isLate(state, id, key);
    F.floatText(card, late ? 'Sin XP' : '+' + gained + ' XP', color);
    F.buzz(how.minimal ? 8 : 12);
    if (late) msgs.push('Marcado con más de ' + F.LATE_XP_DAYS + ' días de retraso: cuenta para la racha y el historial, pero no da XP');

    // Lo mínimo cuenta: se reconoce sin hacer tanto ruido. Completarlo después sí se celebra.
    if (how.minimal) msgs.push(name + ': lo mínimo también cuenta. La racha sigue');
    else if (how.upgrading) { F.burst(card, [color], 12); msgs.push(name + ': completo'); }
    if (info.grace && key === F.todayKey()) msgs.push('Racha salvada: volviste a tiempo');
    else if (streak === 1 && !how.upgrading) {
      var total = F.totalDays(state, id, key);
      if (total > 1) msgs.push('Nueva racha · ya llevas ' + total + ' días en total');
    }

    var recs = (F.lastRecords || []).filter(function (r) { return r.action === id && r.date === key; });
    if (recs.length) {
      var r = recs[recs.length - 1], rx = F.RECORD_XP[r.days];
      F.burst(card, [color, '#fff1c1', '#ffffff'], 36);
      F.buzz([20, 60, 20, 60, 60]);
      msgs.push(name + ': ' + r.days + ' días seguidos. ' + (r.days === F.MASTERY_STAGES[0] ? 'Maestría conseguida' : 'Tu maestría evoluciona') +
        (rx ? ' · +' + rx + ' XP' : ''));
    }
    if (added.length) {
      F.burst(card, [color, '#ffffff'], 28);
      F.buzz([20, 60, 20, 60, 40]);
      msgs.push(name + ': ' + F.MARK_TEXT[F.MILESTONE_DAYS]);
    } else if (F.isMark(streak) && streak !== F.MILESTONE_DAYS && !how.upgrading && !recs.length) {
      F.burst(card, [color], 14);
      msgs.push(name + ': ' + streak + ' días. ' + (F.MARK_TEXT[streak] || ''));
    }
    if (full) {
      F.burst(document.getElementById('dayCount'), colors, 36);
      F.replay(document.getElementById('actions'), 'all-done');
      if (!added.length) F.buzz([15, 50, 15, 50, 30]);
      msgs.push('Día completo · +' + F.XP_PER_PERFECT_DAY + ' XP');
    }
    levelUp(levelBefore, level, msgs);
    var fresh = earnedIds().filter(function (x) { return earnedBefore.indexOf(x) === -1; });
    if (fresh.length) {
      msgs.push('Nuevo logro: ' + fresh.map(function (x) { return F.item(x).name; }).join(', ') + '. Míralo en tu perfil');
      F.replay(document.getElementById('meBtn'), 'level-up');
    }
    // Lo más grande que acaba de pasar se puede compartir como imagen.
    var aura = fresh.filter(function (x) { return F.item(x).kind === 'aura'; })[0];
    var spec = null;
    if (aura) spec = { kind: 'mastery', item: aura };
    else if (added.length) spec = { kind: 'streak', action: id, n: F.MILESTONE_DAYS, date: key };
    else if (!how.minimal && F.isMark(streak) && streak >= 7) spec = { kind: 'streak', action: id, n: streak, date: key };
    else if (level > levelBefore) spec = { kind: 'level', n: level };
    if (msgs.length) F.notify(msgs.join(' · '), shareAction(spec));
  }

  /** Subida de nivel y, si toca, de rango: animación y mensaje al principio. */
  function levelUp(levelBefore, level, msgs) {
    if (level <= levelBefore) return;
    var xpBtn = document.getElementById('xpToggle'), rank = F.rankOf(level);
    F.replay(xpBtn, 'level-up');
    if (rank !== F.rankOf(levelBefore)) {
      F.replay(xpBtn, 'rank-up');
      F.burst(xpBtn, [rank.color, '#ffffff'], 30);
      F.buzz([20, 60, 20, 60, 40]);
      msgs.unshift('Nuevo rango: ' + rank.name + '. Desbloqueas el título «' + rank.title + '».');
    }
    msgs.unshift('Subes al nivel ' + level + '.');
  }

  /** Botón «Compartir» del mensaje de celebración. */
  function shareAction(spec) {
    return spec ? { label: 'Compartir', run: function () { F.share.open(spec); } } : null;
  }

  function finishEdit(save) {
    var id = ui.editing;
    if (!id) return;
    var input = document.getElementById('nameInput');
    var mini = document.getElementById('miniInput');
    var comp = document.getElementById('compInput');
    if (save && comp && !F.isValidCompanion(comp.value)) {
      F.notify('Ese enlace no parece válido. Copia la dirección completa (https://…) desde la app de música o video.');
      comp.focus();
      return;
    }
    ui.editing = null;
    ui.replacing = false;
    if (save && input) {
      var value = input.value.trim().replace(/\s+/g, ' ');
      // Un nombre vacío deja el hábito «sin definir» (el historial conserva los nombres anteriores).
      var changed = F.rename(state, id, value);
      if (mini) changed = F.setMini(state, id, mini.value) || changed;
      if (comp) changed = F.setCompanion(state, id, comp.value) || changed;
      if (changed) commit();
    }
    render();
    // El foco vuelve al ✎ de la tarjeta (con teclado no se pierde al principio de la página).
    var pen = list.querySelector('[data-id="' + id + '"] [data-edit]');
    if (pen && document.activeElement === document.body) pen.focus({ preventScroll: true });
  }

  /** Abre, cancela o confirma «Cambiar por otro hábito» en la tarjeta en edición. */
  function replaceAction(what) {
    var id = ui.editing;
    if (!id) return;
    if (what === 'open' || what === 'achieve' || what === 'cancel') {
      ui.replacing = what === 'cancel' ? false : what === 'achieve' ? 'achieve' : 'replace';
      rerenderEditing();
      var ri = document.getElementById('replaceInput');
      if (ri) ri.focus();
      return;
    }
    var input = document.getElementById('replaceInput');
    var value = input ? input.value.trim().replace(/\s+/g, ' ') : '';
    if (!value) { if (input) input.focus(); return; }
    var old = F.nameOn(state, id, F.todayKey());
    var achieving = ui.replacing === 'achieve';
    var levelBefore = F.levelInfo(state.xp).level, earnedBefore = earnedIds();
    var rec = achieving ? F.achieveObjective(state, id, value) : (F.replaceHabit(state, id, value), null);
    F.detectMilestones(state);
    commit();
    ui.replacing = false;
    render(); // sin conservar lo escrito: el nombre ya es el nuevo
    F.renderXp(state, ui);
    var card = list.querySelector('.action.editing');
    F.replay(card, 'pop');
    if (!achieving) {
      F.buzz([15, 50, 30]);
      F.notify('Empiezas «' + value + '» hoy.' + (old ? ' «' + old + '» queda en tu historial.' : ''));
      return;
    }
    // Objetivo conseguido: la celebración más grande de la app.
    F.burst(card, state.actions.map(function (a) { return a.color; }).concat(['#ffffff']), 48);
    F.floatText(card, '+' + F.XP_PER_OBJECTIVE + ' XP', F.getAction(state, id).color);
    F.buzz([20, 60, 20, 60, 60]);
    var msgs = ['✦ Objetivo conseguido: «' + rec.name + '», ' + rec.days + (rec.days === 1 ? ' día' : ' días') + ' de trabajo. Ahora, «' + value + '».'];
    var level = F.levelInfo(state.xp).level;
    levelUp(levelBefore, level, msgs);
    var fresh = earnedIds().filter(function (x) { return earnedBefore.indexOf(x) === -1; });
    if (fresh.length) {
      msgs.push('Nuevo logro: ' + fresh.map(function (x) { return F.item(x).name; }).join(', '));
      F.replay(document.getElementById('meBtn'), 'level-up');
    }
    F.notify(msgs.join(' · '), shareAction({ kind: 'objective', rec: rec }));
  }

  /** Cambia el color al momento, sin redibujar la tarjeta (así no se pierde lo escrito). */
  function pickColor(id, color) {
    if (!F.setColor(state, id, color)) return;
    commit();
    var card = list.querySelector('.action.editing');
    if (card) {
      card.style.setProperty('--c', color);
      card.style.setProperty('--c-line', F.rgba(color, .38));
      card.style.setProperty('--c-soft', F.rgba(color, .10));
      card.querySelectorAll('.swatch').forEach(function (b) {
        var on = b.getAttribute('data-color') === color;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on);
      });
    }
    F.buzz(8);
  }

  // ── Eventos de las acciones ───────────────────────────────
  var list = document.getElementById('actions');

  list.addEventListener('click', function (e) {
    var edit = e.target.closest('[data-edit]');
    if (edit) {
      e.stopPropagation();
      if (ui.selected !== F.todayKey()) selectDate(F.todayKey()); // el nombre cambia desde hoy
      ui.editing = edit.getAttribute('data-edit');
      ui.replacing = false;
      ui.addTime = null;
      ui.focusName = true;
      render();
      return;
    }
    if (e.target.closest('.editing')) {
      if (addTimeClick(e, 'edit')) return;
      var sw = e.target.closest('[data-color]');
      if (sw) pickColor(ui.editing, sw.getAttribute('data-color'));
      var g = e.target.closest('[data-goal]');
      if (g && F.setGoal(state, ui.editing, F.goalOf(state, ui.editing) + +g.getAttribute('data-goal'))) {
        F.detectMilestones(state);
        commit();
        rerenderEditing();
        F.renderCalendar(state, ui);
        F.renderXp(state, ui);
        F.buzz(6);
      }
      var del = e.target.closest('[data-deltime]');
      if (del) {
        var id = ui.editing;
        if (F.setReminderTimes(state, id, F.reminderTimes(state, id).filter(function (t) { return t !== del.getAttribute('data-deltime'); }))) commit();
        rerenderEditing();
      }
      var pb = e.target.closest('[data-push]');
      if (pb) {
        var p = pb.getAttribute('data-push') === 'on' ? F.push.enable() : F.push.disable();
        rerenderEditing();
        p.then(function () { if (ui.editing) rerenderEditing(); });
      }
      var rp = e.target.closest('[data-replace]');
      if (rp) replaceAction(rp.getAttribute('data-replace'));
      var sug = e.target.closest('[data-sug]');
      if (sug && document.getElementById('replaceInput')) {
        var ri = document.getElementById('replaceInput');
        ri.value = sug.getAttribute('data-sug');
        ri.focus();
      }
      if (e.target.closest('[data-finish]')) finishEdit(true);
      return;
    }
    if (e.target.closest('.comp')) { e.stopPropagation(); return; } // ♪ abre el enlace y no marca
    var mb = e.target.closest('[data-mini]');
    if (mb) { e.stopPropagation(); toggle(mb.getAttribute('data-mini'), true); return; }
    var tb = e.target.closest('[data-time]');
    if (tb) { e.stopPropagation(); timeAction(tb.closest('.action').getAttribute('data-id'), tb.getAttribute('data-time')); return; }
    if (e.target.closest('.time-panel')) return;
    var minus = e.target.closest('[data-minus]');
    if (minus) { e.stopPropagation(); addOne(minus.getAttribute('data-minus'), -1); return; }
    var card = e.target.closest('.action');
    if (card) tap(card.getAttribute('data-id'));
  });

  // ── Misiones de hoy: plegar la sección o ver el detalle de una ──
  document.getElementById('missions').addEventListener('click', function (e) {
    if (e.target.closest('[data-missions]')) {
      ui.missionsOpen = ui.missionsOpen === false;
      try { localStorage.setItem('five.missions', ui.missionsOpen ? '1' : '0'); } catch (_) {}
      return F.renderMissions(state, ui);
    }
    var row = e.target.closest('[data-mission]');
    if (row) {
      var id = row.getAttribute('data-mission');
      ui.missionOpen = ui.missionOpen === id ? null : id;
      F.renderMissions(state, ui);
      var again = document.querySelector('#missions [data-mission="' + id + '"]');
      if (again) again.focus({ preventScroll: true });
    }
  });

  // ── Nueva hora de aviso: «+ Hora» abre el selector de 12 horas; «Añadir» la guarda ──
  function drawTimes(where) { if (where === 'edit') rerenderEditing(); else F.renderRem(state, ui); }
  function timesBox(where) { return where === 'edit' ? list : document.getElementById('remPanel'); }

  function addTimeClick(e, where) {
    var b = e.target.closest('[data-addtime]');
    if (!b) return false;
    var what = b.getAttribute('data-addtime'), id = b.getAttribute('data-rid');
    var first = false;
    if (what === 'open') ui.addTime = { id: id, where: where, value: '08:00' };
    else {
      if (what === 'save') {
        first = !F.hasReminders(state);
        var t = F.readTime(b.closest('.tp-row').querySelector('.tp'));
        if (F.setReminderTimes(state, id, F.reminderTimes(state, id).concat([t]))) commit();
      }
      ui.addTime = null;
    }
    drawTimes(where);
    var next = timesBox(where).querySelector(what === 'open' ? '.tp select' : '[data-addtime="open"][data-rid="' + id + '"]');
    if (next) next.focus({ preventScroll: what !== 'open' });
    // Primera hora en este dispositivo: se piden los permisos de una vez.
    if (where === 'edit' && first && F.push.status === 'off') F.push.enable().then(function () { if (ui.editing) rerenderEditing(); });
    return true;
  }
  /** Lo elegido se recuerda: si la pantalla se redibuja (p. ej. al sincronizar), no se pierde. */
  function addTimeDraft(e) {
    var box = e.target.closest('.tp');
    if (box && ui.addTime) ui.addTime.value = F.readTime(box);
  }
  list.addEventListener('change', addTimeDraft);

  list.addEventListener('keydown', function (e) {
    if (e.target.id === 'replaceInput') {
      if (e.key === 'Enter') { e.preventDefault(); replaceAction('go'); }
      if (e.key === 'Escape') { e.preventDefault(); replaceAction('cancel'); }
      return;
    }
    if (e.target.classList.contains('name-input')) {
      if (e.key === 'Enter') { e.preventDefault(); finishEdit(true); }
      if (e.key === 'Escape') { e.preventDefault(); finishEdit(false); }
      return;
    }
  });

  // Tocar fuera de la tarjeta en edición la cierra (guardando) y no hace nada más.
  document.addEventListener('click', function (e) {
    if (!ui.editing || e.target.closest('.action.editing')) return;
    e.preventDefault();
    e.stopPropagation();
    finishEdit(true);
  }, true);

  // ── Calendario ────────────────────────────────────────────
  document.getElementById('calGrid').addEventListener('click', function (e) {
    var b = e.target.closest('[data-date]');
    if (b && !b.disabled) selectDate(b.getAttribute('data-date'));
  });

  function shiftMonth(n) {
    var d = new Date(ui.calYear, ui.calMonth + n, 1);
    ui.calYear = d.getFullYear();
    ui.calMonth = d.getMonth();
    F.renderCalendar(state, ui);
  }
  document.getElementById('calPrev').addEventListener('click', function () { shiftMonth(-1); });
  document.getElementById('calNext').addEventListener('click', function () { shiftMonth(1); });
  document.getElementById('backToday').addEventListener('click', function () { selectDate(F.todayKey()); });

  // ── Descanso ──────────────────────────────────────────────
  var sleepBox = document.getElementById('sleep');
  function sleepSaved() { F.save(state); F.cloud.schedule(); F.renderSleep(state, ui); }
  sleepBox.addEventListener('click', function (e) {
    var b = e.target.closest('[data-sleep]');
    if (!b) return;
    var what = b.getAttribute('data-sleep');
    if (what === 'bed') { F.sleepBed(state); F.buzz(10); F.notify('Buenas noches. Al despertar, toca «Me levanto».'); }
    else if (what === 'cancel') F.sleepCancel(state);
    else if (what === 'wake') {
      var key = F.sleepWake(state);
      if (key) {
        var m = F.sleepMinutes(state, key);
        F.buzz(10);
        F.notify('Dormiste ' + F.formatSleep(m) + ' · ' + F.SLEEP_WORDS[F.sleepLevel(m)]);
        if (ui.selected !== key) return selectDate(key);
      } else ui.sleepEdit = ui.selected;
    }
    else if (what === 'edit') { ui.sleepEdit = ui.selected; F.renderSleep(state, ui); var i = sleepBox.querySelector('select'); if (i) i.focus(); return; }
    else if (what === 'close') { ui.sleepEdit = null; return F.renderSleep(state, ui); }
    else if (what === 'clear') { F.sleepClear(state, ui.selected); ui.sleepEdit = null; }
    sleepSaved();
  });
  sleepBox.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    function at(name) { return F.readTime(f.querySelector('[data-tp="' + name + '"]')); }
    if (!F.sleepSet(state, ui.selected, at('bed'), at('wake'))) return F.notify('Pon dos horas distintas.');
    ui.sleepEdit = null;
    sleepSaved();
  });
  sleepBox.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && ui.sleepEdit) { ui.sleepEdit = null; F.renderSleep(state, ui); }
  });

  // ── Experiencia ───────────────────────────────────────────
  document.getElementById('xpToggle').addEventListener('click', function () {
    ui.xpOpen = !ui.xpOpen;
    ui.cloudOpen = false;
    ui.remOpen = false;
    renderPanels();
  });

  // Escape cierra el panel abierto (nivel, nube o avisos) y devuelve el foco a su botón.
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || ui.profileOpen || ui.editing) return;
    var open = ui.xpOpen ? 'xpToggle' : ui.cloudOpen ? 'cloudToggle' : ui.remOpen ? 'remToggle' : null;
    if (!open) return;
    ui.xpOpen = ui.cloudOpen = ui.remOpen = false;
    renderPanels();
    document.getElementById(open).focus();
  });

  // ── Nube ──────────────────────────────────────────────────
  document.getElementById('cloudToggle').addEventListener('click', function () {
    ui.cloudOpen = !ui.cloudOpen;
    ui.xpOpen = false;
    ui.remOpen = false;
    renderPanels();
  });

  document.getElementById('cloudPanel').addEventListener('submit', function (e) {
    e.preventDefault();
    var form = e.target;
    if (form.id === 'emailForm') F.cloud.sendCode(form.email.value.trim());
    if (form.id === 'codeForm') F.cloud.verifyCode(form.code.value.replace(/\s/g, ''));
  });

  document.getElementById('cloudPanel').addEventListener('click', function (e) {
    var b = e.target.closest('[data-cloud]');
    if (!b) return;
    var what = b.getAttribute('data-cloud');
    if (what === 'google') F.cloud.signInWithGoogle();
    if (what === 'sync') F.cloud.sync();
    if (what === 'logout') F.cloud.logout();
    if (what === 'export') { F.exportData(state); F.notify('Copia descargada.'); }
    if (what === 'import') document.getElementById('importFile').click();
    if (what === 'back') { F.cloud.codeSent = false; F.cloud.error = ''; F.cloud.status = 'out'; F.renderCloud(ui); }
  });

  // Importar: se combina con lo actual (misma fusión por día que la nube) y se sube.
  document.getElementById('importFile').addEventListener('change', function (e) {
    var input = e.target, file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var data;
      try { data = F.parseImport(String(reader.result)); } catch (err) { F.notify(err.message); return; }
      state = F.mergeStates(state, data);
      F.detectMilestones(state);
      commit();
      render();
      F.notify('Datos importados y combinados con los tuyos.');
    };
    reader.onerror = function () { F.notify('No se pudo leer el archivo.'); };
    reader.readAsText(file);
  });

  // ── Avisos ────────────────────────────────────────────────
  function renderPanels() { F.renderXp(state, ui); F.renderCloud(ui); F.renderRem(state, ui); }

  document.getElementById('remToggle').addEventListener('click', function () {
    ui.remOpen = !ui.remOpen;
    ui.addTime = null;
    ui.xpOpen = false;
    ui.cloudOpen = false;
    F.push.info = '';
    renderPanels();
  });

  var remPanel = document.getElementById('remPanel');
  remPanel.addEventListener('click', function (e) {
    if (addTimeClick(e, 'panel')) return;
    var del = e.target.closest('[data-deltime]');
    if (del) {
      var rid = del.getAttribute('data-rid');
      if (F.setReminderTimes(state, rid, F.reminderTimes(state, rid).filter(function (t) { return t !== del.getAttribute('data-deltime'); }))) commit();
      return F.renderRem(state, ui);
    }
    var b = e.target.closest('[data-rem]');
    if (!b) return;
    var what = b.getAttribute('data-rem');
    F.push.info = '';
    if (what === 'login') { ui.remOpen = false; ui.cloudOpen = true; renderPanels(); return; }
    if (what === 'on') F.push.enable();
    if (what === 'off') F.push.disable();
    if (what === 'test') {
      b.disabled = true;
      b.textContent = 'Enviando…';
      commit(); // que la nube tenga las horas al día
      F.push.test().then(function (msg) { F.push.info = msg; F.renderRem(state, ui); });
    }
  });
  remPanel.addEventListener('change', addTimeDraft);

  // ── Perfil y tienda ───────────────────────────────────────
  var sheet = document.getElementById('profile');
  var buyTimer = null;

  function openProfile() {
    if (ui.profileOpen) return;
    ui.profileOpen = true;
    ui.xpOpen = false;
    ui.cloudOpen = false;
    try { history.pushState({ perfil: 1 }, ''); } catch (_) {}
    render();
    sheet.scrollTop = 0;
    // Lo de detrás queda `inert`: el foco pasa a la hoja (botón «Volver»).
    var back = sheet.querySelector('[data-p="close"]');
    if (back) back.focus({ preventScroll: true });
  }

  /** Cierra la vista. `fromHistory`: ya se volvió atrás (botón atrás de Android). */
  function closeProfile(fromHistory) {
    if (!ui.profileOpen) return;
    saveProfileFields();
    ui.profileOpen = false;
    ui.profileEdit = false;
    ui.profileTab = 'perfil';
    ui.tryItem = null;
    ui.confirmBuy = null;
    render();
    if (!fromHistory && history.state && history.state.perfil) history.back();
    // Tras quitar `inert` (lo hace un MutationObserver, después de este código).
    setTimeout(function () { document.getElementById('meBtn').focus({ preventScroll: true }); }, 0);
  }

  function saveProfileFields() {
    if (!ui.profileEdit) return;
    var n = document.getElementById('pfName'), m = document.getElementById('pfMotto');
    var changed = false;
    if (n) changed = F.setProfileField(state, 'name', n.value.trim().replace(/\s+/g, ' ')) || changed;
    if (m) changed = F.setProfileField(state, 'motto', m.value.trim().replace(/\s+/g, ' ')) || changed;
    sheet.querySelectorAll('[data-net]').forEach(function (inp) {
      changed = F.setLink(state, inp.getAttribute('data-net'), inp.value) || changed;
    });
    if (changed) commit();
  }

  /** Abre «Editar» del perfil con el cursor en la primera red. */
  function editProfileLinks() {
    if (!ui.profileOpen) openProfile();
    ui.profileEdit = true;
    rerenderProfile();
    var first = sheet.querySelector('[data-net]');
    if (first) { first.scrollIntoView({ block: 'center' }); first.focus(); }
  }

  function rerenderProfile() {
    var y = sheet.scrollTop;
    F.renderProfile(state, ui);
    F.renderMe(state);
    sheet.scrollTop = y;
  }

  document.getElementById('meBtn').addEventListener('click', openProfile);
  F.bindStatTips(sheet);
  window.addEventListener('popstate', function () { if (ui.profileOpen) closeProfile(true); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && ui.profileOpen && !F.share.isOpen() && !e.target.closest('input')) closeProfile();
  });

  sheet.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.matches('#pfName, #pfMotto, [data-net]')) {
      e.preventDefault();
      saveProfileFields();
      ui.profileEdit = false;
      rerenderProfile();
    }
  });

  sheet.addEventListener('click', function (e) {
    var cp = e.target.closest('[data-copy]');
    if (cp) {
      var who = cp.getAttribute('data-copy');
      var done = function () { F.notify('Usuario de Discord copiado: ' + who); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(who).then(done, function () { F.notify('Discord: ' + who); });
      else F.notify('Discord: ' + who);
      return;
    }
    var so = e.target.closest('[data-shareobj]');
    if (so) {
      var rec = state.objectives[+so.getAttribute('data-shareobj')];
      if (rec) F.share.open({ kind: 'objective', rec: rec });
      return;
    }
    var pt = e.target.closest('[data-ptab]');
    if (pt) {
      saveProfileFields();
      ui.profileTab = pt.getAttribute('data-ptab');
      ui.profileEdit = false;
      ui.confirmBuy = null;
      F.renderProfile(state, ui);
      sheet.scrollTop = 0;
      return;
    }
    var tr = e.target.closest('[data-try]');
    if (tr) {
      var tid = tr.getAttribute('data-try');
      ui.tryItem = tid && ui.tryItem !== tid ? tid : null;
      rerenderProfile();
      if (ui.tryItem) { var tv = sheet.querySelector('.try'); if (tv) tv.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' }); }
      return;
    }
    var sc = e.target.closest('[data-cat]');
    if (sc) { ui.shopCat = sc.getAttribute('data-cat'); return rerenderProfile(); }
    var acc = e.target.closest('[data-accept]');
    if (acc) {
      if (F.acceptChallenge(state, acc.getAttribute('data-accept'))) { commit(); F.buzz(10); }
      return rerenderProfile();
    }
    var af = e.target.closest('[data-ach]');
    if (af) { ui.achFilter = af.getAttribute('data-ach'); return rerenderProfile(); }
    var per = e.target.closest('[data-period]');
    if (per) { ui.statPeriod = per.getAttribute('data-period'); return rerenderProfile(); }
    if (e.target.closest('.stats')) return;
    var tt = e.target.closest('[data-title]');
    if (tt) {
      if (F.setTitle(state, tt.getAttribute('data-title'))) { commit(); F.buzz(8); }
      return rerenderProfile();
    }
    var b = e.target.closest('[data-p], [data-buy], [data-equip]');
    if (!b) {
      if (ui.confirmBuy) { ui.confirmBuy = null; rerenderProfile(); }
      return;
    }
    var p = b.getAttribute('data-p');
    if (p === 'close') return closeProfile();
    if (p === 'edit') {
      if (ui.profileEdit) saveProfileFields();
      ui.profileEdit = !ui.profileEdit;
      ui.focusProfile = ui.profileEdit;
      return rerenderProfile();
    }
    if (p === 'save') { saveProfileFields(); ui.profileEdit = false; return rerenderProfile(); }
    if (p === 'share') { saveProfileFields(); return F.share.open({ kind: 'profile' }); }
    if (p === 'links') return editProfileLinks();
    if (p === 'photo') { saveProfileFields(); return document.getElementById('photoInput').click(); }
    if (p === 'nophoto') {
      saveProfileFields();
      if (F.setProfileField(state, 'photo', '')) commit();
      return rerenderProfile();
    }

    var equip = b.getAttribute('data-equip');
    if (equip) {
      if (F.toggleEquip(state, equip)) { commit(); F.renderStickers(state); F.buzz(8); }
      ui.confirmBuy = null;
      return rerenderProfile();
    }

    var buy = b.getAttribute('data-buy');
    if (buy) {
      clearTimeout(buyTimer);
      if (ui.confirmBuy !== buy) {
        // Primer toque: pedir confirmación en el mismo botón (sin ventanas emergentes).
        ui.confirmBuy = buy;
        buyTimer = setTimeout(function () { ui.confirmBuy = null; if (ui.profileOpen) rerenderProfile(); }, 4000);
        return rerenderProfile();
      }
      ui.confirmBuy = null;
      if (!F.buy(state, buy)) return rerenderProfile();
      if (!F.isEquipped(state, buy)) F.toggleEquip(state, buy);
      commit();
      rerenderProfile();
      F.renderStickers(state);
      var it = F.item(buy);
      var card = sheet.querySelector('[data-item="' + buy + '"]');
      F.burst(card, state.actions.map(function (a) { return a.color; }), 30);
      F.replay(sheet.querySelector('.card'), 'pop');
      F.buzz([15, 50, 30]);
      F.notify(it.kind === 'sticker'
        ? it.name + ' es tuyo y ya está pegado a un lado de tus hábitos' +
          (window.matchMedia('(min-width: ' + F.STICKER_MIN_WIDTH + 'px)').matches ? '; arrástralo donde quieras.' : ' (se ve en tableta u ordenador).') +
          ' Te quedan ' + F.balance(state) + ' XP.'
        : it.name + ' es tuyo y ya lo llevas puesto. Te quedan ' + F.balance(state) + ' XP.');
    }
  });

  document.getElementById('photoInput').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    F.shrinkPhoto(file, function (url) {
      if (!url) { F.notify('No se pudo leer esa imagen.'); return; }
      saveProfileFields(); // no perder lo escrito en nombre y lema
      if (F.setProfileField(state, 'photo', url)) commit();
      rerenderProfile();
    });
  });

  // ── Bienvenida: elegir los cinco hábitos ─────────────────
  var setupSheet = document.getElementById('setup');

  function openSetupIfNeeded() {
    if (ui.setup || !F.needsSetup(state)) return;
    ui.setup = true;
    ui.setupValues = null;
    F.renderSetup(state, ui);
  }

  function closeSetup() {
    ui.setup = false;
    ui.setupValues = null;
    F.renderSetup(state, ui);
  }

  /** Redibuja la bienvenida sin perder lo escrito ni el foco. */
  function rerenderSetup(focusSlot) {
    ui.setupValues = F.readSetup();
    F.renderSetup(state, ui);
    var el = document.getElementById('setup' + focusSlot);
    if (el) { el.focus(); var n = el.value.length; try { el.setSelectionRange(n, n); } catch (_) {} }
  }

  var lastSlot = 0;
  setupSheet.addEventListener('focusin', function (e) {
    if (e.target.hasAttribute('data-slot')) lastSlot = +e.target.getAttribute('data-slot');
  });

  setupSheet.addEventListener('input', function (e) {
    if (!e.target.hasAttribute('data-slot')) return;
    var values = F.readSetup(), filled = values.filter(function (v) { return v.trim(); }).length;
    var go = setupSheet.querySelector('[data-setup="go"]');
    go.disabled = !filled;
    go.textContent = filled === 5 || !filled ? 'Empezar' : 'Empezar con ' + filled;
  });

  setupSheet.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !e.target.hasAttribute('data-slot')) return;
    e.preventDefault();
    var next = document.getElementById('setup' + (+e.target.getAttribute('data-slot') + 1));
    if (next) next.focus(); else e.target.blur();
  });

  setupSheet.addEventListener('click', function (e) {
    var sug = e.target.closest('[data-sug]');
    if (sug) {
      // Rellena el hueco que tenía el foco si está vacío; si no, el primer hueco vacío.
      var values = F.readSetup();
      var slot = values[lastSlot] && values[lastSlot].trim() ? values.findIndex(function (v) { return !v.trim(); }) : lastSlot;
      if (slot === -1) { F.notify('Ya tienes cinco. Borra uno para cambiarlo.'); return; }
      document.getElementById('setup' + slot).value = sug.getAttribute('data-sug');
      var after = F.readSetup().findIndex(function (v) { return !v.trim(); });
      lastSlot = after === -1 ? slot : after;
      rerenderSetup(lastSlot);
      F.buzz(8);
      return;
    }
    var b = e.target.closest('[data-setup]');
    if (!b) return;
    if (b.getAttribute('data-setup') === 'login') {
      // Quien ya tiene cuenta entra y recupera sus hábitos; la bienvenida vuelve si no había nada.
      closeSetup();
      ui.cloudOpen = true;
      ui.xpOpen = false;
      F.renderXp(state, ui);
      F.renderCloud(ui);
      var email = document.querySelector('#emailForm input');
      if (email) email.focus();
      return;
    }
    var names = F.readSetup();
    if (!names.some(function (v) { return v.trim(); })) return;
    F.applySetup(state, names);
    commit();
    closeSetup();
    selectDate(F.todayKey());
    if (!reducedMotion) {
      list.querySelectorAll('.action').forEach(function (card, i) {
        if (card.animate) card.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
          { duration: 500, delay: i * 60, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards' });
      });
    }
    F.buzz([15, 50, 30]);
    F.notify('Listo. Hoy empieza la racha de tus cinco hábitos.');
  });

  F.cloud.onChange = function () {
    F.renderCloud(ui);
    // Al entrar o salir de la nube cambia si se pueden activar avisos.
    var loggedIn = F.cloud.hasSession();
    if (loggedIn !== lastLoggedIn) { lastLoggedIn = loggedIn; F.push.refresh(); }
  };
  var lastLoggedIn = null;
  F.push.onChange = function () { if (ui.editing) rerenderEditing(); F.renderRem(state, ui); };

  /**
   * Antes de sincronizar con la cuenta `uid`: si los datos de este dispositivo son de otra cuenta,
   * se apartan (no se borran) y se empieza en limpio, para que la nube de `uid` no reciba el
   * historial de otra persona. Si `uid` tenía datos apartados aquí, vuelven y se fusionan.
   * Datos sin dueño (antes de entrar por primera vez) pasan a ser de esta cuenta, como siempre.
   */
  F.cloud.onAccount = function (uid) {
    var owner = F.dataOwner();
    if (owner === uid) return;
    var before = state;
    if (owner) {
      if (!F.parkState(owner, state)) throw new Error('No hay espacio para apartar los datos de la otra cuenta; no se ha mezclado nada');
      state = F.normalize(null);
    }
    var parked = F.parkedState(uid);
    if (parked) state = F.mergeStates(state, parked);
    F.setDataOwner(uid);
    if (state !== before) {
      state.xp = F.computeXp(state);
      F.save(state);
      if (parked) F.dropParked(uid); // ya está en five.v1
      if (owner) F.notify('Los datos de la otra cuenta quedan guardados en este dispositivo y vuelven cuando entre de nuevo.');
      if (!ui.editing && !ui.profileEdit && !ui.setup) render();
    }
  };

  /** Recibe la copia de la nube, la fusiona con la local y devuelve el resultado a subir. */
  F.cloud.localSize = function () { return Object.keys(state.stamps).length; };
  F.cloud.onRemote = function (remote) {
    if (remote) {
      var refunded = Object.keys(state.refunds || {}).map(function (id) { return id + '@' + state.refunds[id]; });
      state = F.mergeStates(state, remote);
      F.detectMilestones(state);
      var back = Object.keys(state.refunds).filter(function (id) {
        return refunded.indexOf(id + '@' + state.refunds[id]) === -1 && F.item(id);
      });
      if (back.length) F.notify('Gastaste el mismo saldo en dos dispositivos sin conexión. Se devolvió ' +
        back.map(function (id) { return '«' + F.item(id).name + '»'; }).join(', ') + ' (' +
        back.reduce(function (n, id) { return n + F.item(id).price; }, 0) + ' XP); puedes volver a comprarlo.');
    }
    // Con sesión, las horas por defecto se ponen solo después de ver la copia de la nube:
    // así nunca pisan las que la persona eligió en otro dispositivo.
    if (!F.needsSetup(state)) F.seedReminders(state);
    F.checkChallenges(state);
    F.ensureMissions(state);
    F.checkMissions(state);
    state.xp = F.computeXp(state);
    F.recordEarned(state);
    F.save(state);
    if (ui.setup && !F.needsSetup(state)) closeSetup(); // llegaron sus hábitos desde la nube
    if (!ui.editing && !ui.profileEdit && !ui.setup) render();
    if (!ui.setup) openSetupIfNeeded();
    return state;
  };

  // ── Entrada ───────────────────────────────────────────────
  /**
   * Portada breve al abrir (≈1,2 s, sin bloquear: se puede tocar desde el primer momento).
   * Usa los colores elegidos. Con «reducir movimiento» el CSS la oculta y no hay animación.
   * Las animaciones viven en CSS; aquí solo se colorea y se limpia al terminar.
   */
  function intro() {
    var el = document.getElementById('intro');
    if (!el) return;
    var order = F.slotOrder(state);
    el.querySelectorAll('i').forEach(function (bar, i) {
      var a = F.getAction(state, order[i]);
      if (a) bar.style.setProperty('--c', a.color);
    });
    setTimeout(function () {
      el.remove();
      document.body.classList.remove('booting');
    }, 1800);
    // Las tarjetas entran escalonadas. Con la API de animaciones (y no con CSS) para que un
    // redibujado durante la entrada (p. ej. llega la nube) no las vuelva a esconder.
    if (reducedMotion) return;
    list.querySelectorAll('.action').forEach(function (card, i) {
      if (!card.animate) return;
      card.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
        { duration: 550, delay: 800 + i * 50, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards' });
    });
  }
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── Cambio de día con la app abierta ──────────────────────
  var lastToday = F.todayKey();
  function checkDayChange() {
    var t = F.todayKey();
    if (t === lastToday) return;
    // Editando una tarjeta o el perfil: se espera a que termine (se vuelve a mirar cada 30 s).
    if (ui.editing || ui.profileEdit) return;
    var wasOnToday = ui.selected === lastToday;
    lastToday = t;
    commit(); // misiones del día nuevo (las de ayer sin cumplir caducan sin más)
    if (wasOnToday) selectDate(t); else render();
  }
  setInterval(checkDayChange, 30000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkDayChange(); });

  // ── Otras pestañas: mantener los datos sincronizados ──────
  window.addEventListener('storage', function (e) {
    if (e.key !== 'five.v1') return;
    state = F.load();
    if (ui.profileEdit) return;
    // Con una tarjeta en edición, lo que se está escribiendo no se pierde.
    if (ui.editing) keepTyping(render); else render();
  });

  // Pide al navegador que no borre estos datos por falta de espacio.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});

  F.initStickers({ state: function () { return state; }, commit: commit });
  F.share.init({ state: function () { return state; }, editProfile: editProfileLinks });

  // Guarda la forma normalizada y recalcula hitos y XP al abrir.
  F.detectMilestones(state);
  commit();
  render();
  intro();
  // Con sesión iniciada se espera a la nube: puede traer los hábitos de esta persona.
  if (!F.cloud.hasSession()) {
    openSetupIfNeeded();
    if (!F.needsSetup(state) && F.seedReminders(state)) { F.save(state); F.renderRem(state, ui); }
  }
  F.cloud.start();
  F.push.refresh();

  // Con una hoja abierta (perfil, bienvenida, compartir), lo que queda detrás no recibe el foco del teclado
  // ni lo lee el lector de pantalla: `inert` en todo menos la hoja de arriba. Orden: compartir > bienvenida > perfil.
  (function () {
    var layers = ['share', 'setup', 'profile'].map(function (id) { return document.getElementById(id); });
    var base = [document.querySelector('.top'), document.querySelector('.center')];
    function sync() {
      var top = null;
      layers.forEach(function (el) { if (!top && el && !el.hidden) top = el; });
      base.concat(layers).forEach(function (el) { if (el) el.inert = !!top && el !== top; });
    }
    var mo = new MutationObserver(sync);
    layers.forEach(function (el) { if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden'] }); });
    sync();
  })();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () {
      // Si ya había una versión controlando la página, el cambio de controlador significa que llegó otra nueva:
      // se avisa con discreción y se recarga solo si la persona lo pide (nunca a mitad de algo).
      var hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (!hadController) { hadController = true; return; }
        F.notify('Hay una versión nueva de Constante.', { label: 'Actualizar', run: function () { location.reload(); } });
      });
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        // Al volver a la app (p. ej. abierta desde ayer), busca si hay versión nueva.
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible') reg.update().catch(function () {});
        });
      }).catch(function () {});
    });
  }
})(window.FIVE);
