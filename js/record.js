/**
 * record.js — Registro diario y nombres de las acciones.
 * Un día se representa como { actionId: true }; marcar dos veces no duplica nada.
 * `stamps[fecha]` guarda cuándo se modificó ese día por última vez y `marks[fecha][acción]`, cuándo
 * se modificó cada acción ese día: así la fusión entre dispositivos decide acción por acción y
 * marcar «Orar» en el móvil no se pierde porque otro dispositivo marcó «Agua» ese mismo día.
 */
(function (F) {
  /** Anota que la acción cambió ese día (sello por acción y sello del día, para versiones antiguas). */
  F.touch = function (state, key, actionId, now) {
    now = now || Date.now();
    state.stamps[key] = now;
    if (!state.marks) state.marks = {};
    var m = state.marks[key] || (state.marks[key] = {});
    m[actionId] = now;
  };

  F.isDone = function (state, actionId, key) {
    var day = state.days[key];
    return !!(day && day[actionId]);
  };

  /**
   * Marca o desmarca. Con `minimal`, queda hecha en su versión mínima (cuenta para la racha,
   * da menos XP). Marcar sin `minimal` la deja completa; desmarcar borra ambas cosas.
   */
  F.setDone = function (state, actionId, key, done, minimal) {
    var day = state.days[key] || {};
    var wasDone = !!day[actionId];
    if (done) day[actionId] = true; else delete day[actionId];
    // Marcada con retraso (ver F.LATE_XP_DAYS): cuenta para la racha y el historial, sin XP.
    if (!state.late) state.late = {};
    var late = state.late[key] || {};
    if (!done) delete late[actionId];
    else if (!wasDone && F.daysBetween(key, F.todayKey()) > F.LATE_XP_DAYS) late[actionId] = true;
    if (Object.keys(late).length) state.late[key] = late; else delete state.late[key];
    if (Object.keys(day).length) state.days[key] = day; else delete state.days[key];
    var mins = state.minimal[key] || {};
    if (done && minimal) mins[actionId] = true; else delete mins[actionId];
    if (Object.keys(mins).length) state.minimal[key] = mins; else delete state.minimal[key];
    F.touch(state, key, actionId);
  };

  /** ¿Se marcó ese día con más de F.LATE_XP_DAYS días de retraso? (no da XP). */
  F.isLate = function (state, actionId, key) {
    return F.isDone(state, actionId, key) && !!(state.late[key] && state.late[key][actionId]);
  };

  // ── Versión mínima ───────────────────────────────────────
  /** ¿Se hizo ese día solo en su versión mínima? (`days` manda: si no está hecha, no cuenta). */
  F.isMinimal = function (state, actionId, key) {
    return F.isDone(state, actionId, key) && !!(state.minimal[key] && state.minimal[key][actionId]);
  };

  /** Texto de la versión mínima del hábito («2 minutos», «5 flexiones»), o ''. */
  F.miniOf = function (state, actionId) {
    var m = state.minis[actionId];
    return (m && m.text) || '';
  };

  /** ¿Se puede marcar «lo mínimo»? Solo hábitos de un toque con versión mínima escrita. */
  F.canMinimal = function (state, actionId) {
    return !!F.miniOf(state, actionId) && F.goalOf(state, actionId) === 1;
  };

  F.setMini = function (state, actionId, text) {
    text = (text || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (text === F.miniOf(state, actionId)) return false;
    state.minis[actionId] = { text: text, at: Date.now() };
    return true;
  };

  /** Acciones hechas en versión mínima en todo el historial. */
  F.minimalCount = function (state) {
    var n = 0;
    for (var k in state.minimal) for (var id in state.minimal[k]) if (F.isDone(state, id, k)) n++;
    return n;
  };

  /** Día completo: las cinco hechas (y, según F.MINIMAL_FULL_DAY, ninguna solo en su mínimo). */
  F.isPerfect = function (state, key) {
    if (F.countDone(state, key) !== F.ACTIONS_DEF.length) return false;
    if (F.MINIMAL_FULL_DAY) return true;
    return !F.ACTIONS_DEF.some(function (d) { return F.isMinimal(state, d.id, key); });
  };

  // ── Acciones de varias veces al día (agua: vasos) ────────
  /** Veces al día que pide la acción (1 = un solo toque). */
  F.goalOf = function (state, actionId) {
    var g = state.goals[actionId];
    if (g && typeof g.n === 'number' && g.n >= 1) return Math.min(F.MAX_GOAL, Math.round(g.n));
    var def = F.ACTIONS_DEF.filter(function (d) { return d.id === actionId; })[0];
    return (def && def.goal) || 1;
  };

  /**
   * Veces hechas ese día. `days` manda: si está completada cuenta al menos la meta;
   * si no lo está, nunca la alcanza (por si otro dispositivo la desmarcó).
   */
  F.countOf = function (state, actionId, key) {
    var c = (state.counts[key] && state.counts[key][actionId]) || 0;
    var goal = F.goalOf(state, actionId);
    return F.isDone(state, actionId, key) ? Math.max(c, goal) : Math.min(c, goal - 1);
  };

  /** Suma o resta una vez. Al llegar a la meta la acción queda completada; al bajar, deja de estarlo. */
  F.addCount = function (state, actionId, key, delta) {
    var goal = F.goalOf(state, actionId);
    var n = Math.max(0, Math.min(goal + 30, F.countOf(state, actionId, key) + delta));
    var day = state.counts[key] || {};
    if (n) day[actionId] = n; else delete day[actionId];
    if (Object.keys(day).length) state.counts[key] = day; else delete state.counts[key];
    F.setDone(state, actionId, key, n >= goal); // también actualiza la marca de tiempo del día
    return n;
  };

  /** Cambia la meta diaria desde hoy; el día de hoy se recalcula con lo que lleva. */
  F.setGoal = function (state, actionId, n) {
    n = Math.max(1, Math.min(F.MAX_GOAL, Math.round(n)));
    if (F.goalOf(state, actionId) === n) return false;
    var today = F.todayKey();
    var had = F.countOf(state, actionId, today);
    state.goals[actionId] = { n: n, at: Date.now() };
    if (had) {
      var day = state.counts[today] || {};
      day[actionId] = had;
      state.counts[today] = day;
      F.setDone(state, actionId, today, had >= n);
    }
    return true;
  };

  // ── Recordatorios ────────────────────────────────────────
  F.reminderTimes = function (state, actionId) {
    var t = state.reminders.items[actionId];
    return Array.isArray(t) ? t.filter(function (x) { return typeof x === 'string'; }) : [];
  };

  /** Guarda las horas de aviso de una acción ('HH:MM', ordenadas, sin repetir, máx. 8). */
  F.setReminderTimes = function (state, actionId, times) {
    var clean = times.filter(function (t, i) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(t) && times.indexOf(t) === i; })
      .sort().slice(0, 8);
    if (clean.join() === F.reminderTimes(state, actionId).join()) return false;
    if (clean.length) state.reminders.items[actionId] = clean; else delete state.reminders.items[actionId];
    state.reminders.at = Date.now();
    return true;
  };

  /** Horas de aviso por defecto para el hábito que ocupa un hueco (según su nombre). */
  F.defaultTimesFor = function (state, actionId) {
    var name = (F.nameOn(state, actionId, F.todayKey()) || '').trim();
    if (!name) return [];
    for (var i = 0; i < F.SUGGESTIONS.length; i++) {
      if (F.SUGGESTIONS[i].name.toLowerCase() === name.toLowerCase()) return F.SUGGESTIONS[i].remind.slice();
    }
    if (actionId === F.focusId(state)) return F.FOCUS_REMIND.slice();
    for (var j = 0; j < F.REMIND_KEYWORDS.length; j++) {
      if (F.REMIND_KEYWORDS[j][0].test(name)) return F.REMIND_KEYWORDS[j][1].slice();
    }
    return F.OTHER_REMIND.slice();
  };

  /**
   * Pone las horas por defecto (una sola vez por cuenta: marca `reminders.defaults`) en cada
   * hábito con nombre que aún no tenga horas. Nunca toca las horas que la persona ya eligió.
   * Devuelve true si cambió algo.
   */
  F.seedReminders = function (state) {
    if (state.reminders.defaults) return false;
    F.ACTIONS_DEF.forEach(function (def) {
      if (F.reminderTimes(state, def.id).length) return;
      var t = F.defaultTimesFor(state, def.id);
      if (t.length) state.reminders.items[def.id] = t;
    });
    state.reminders.defaults = 1;
    state.reminders.at = Date.now();
    return true;
  };

  F.hasReminders = function (state) {
    return Object.keys(state.reminders.items).some(function (id) { return F.reminderTimes(state, id).length; });
  };

  F.countDone = function (state, key) {
    var day = state.days[key];
    return day ? Object.keys(day).length : 0;
  };

  F.getAction = function (state, actionId) {
    return state.actions.filter(function (a) { return a.id === actionId; })[0];
  };

  /** Nombre vigente de la acción en una fecha dada. */
  F.nameOn = function (state, actionId, key) {
    var names = F.getAction(state, actionId).names;
    var current = names[0].name;
    for (var i = 0; i < names.length; i++) {
      if (names[i].from <= key) current = names[i].name; else break;
    }
    return current;
  };

  /** Renombra desde hoy en adelante; los días anteriores conservan su nombre. */
  F.rename = function (state, actionId, newName) {
    var names = F.getAction(state, actionId).names;
    var today = F.todayKey();
    var last = names[names.length - 1];
    if (last.name === newName) return false;
    if (last.from === today) {
      last.name = newName; last.at = Date.now();
      // Corregir el nombre el mismo día en que empezó la actividad: aún se está eligiendo qué es.
      if (last.fresh && F.categoryFor) last.cat = F.categoryFor(newName, actionId === F.focusId(state));
    } else names.push({ from: today, name: newName, at: Date.now() });
    return true;
  };

  // ── Cambiar un hábito por otro ───────────────────────────
  /**
   * Cada hueco (id) puede alojar distintos hábitos a lo largo del tiempo. Una entrada de
   * `names` con `fresh: true` marca el día en que empezó un hábito nuevo en ese hueco:
   * las rachas, los hitos y los logros no cruzan esa fecha. Los días anteriores siguen
   * guardados con el nombre del hábito de entonces. Versiones antiguas de la app ven
   * esa entrada como un simple cambio de nombre, así que nada se rompe.
   */
  F.epochOf = function (state, actionId, key) {
    var names = F.getAction(state, actionId).names, start = '';
    for (var i = 0; i < names.length; i++) {
      if (names[i].from > key) break;
      if (names[i].fresh) start = names[i].from;
    }
    return start;
  };

  /** ¿Pertenecen las dos fechas al mismo hábito del hueco? */
  F.sameEpoch = function (state, actionId, a, b) {
    return F.epochOf(state, actionId, a) === F.epochOf(state, actionId, b);
  };

  /**
   * Sustituye el hábito desde hoy: nombre nuevo, racha desde cero, meta de 1 vez, sin versión mínima y sin avisos.
   * Si hoy ya estaba marcado el hábito anterior, esa marca de hoy se quita (el día empieza
   * limpio para el nuevo). Todo lo anterior a hoy queda intacto.
   */
  F.replaceHabit = function (state, actionId, newName) {
    var a = F.getAction(state, actionId), today = F.todayKey(), now = Date.now();
    var names = a.names, last = names[names.length - 1];
    if (last.from === today) { last.name = newName; last.fresh = true; last.at = now; }
    else names.push({ from: today, name: newName, fresh: true, at: now });
    // La categoría (misiones dinámicas) se decide al empezar la actividad y no cambia al renombrar.
    if (F.categoryFor) names[names.length - 1].cat = F.categoryFor(newName, actionId === F.focusId(state));
    if (F.isDone(state, actionId, today)) F.setDone(state, actionId, today, false);
    if (state.counts[today] && state.counts[today][actionId]) {
      delete state.counts[today][actionId];
      if (!Object.keys(state.counts[today]).length) delete state.counts[today];
      F.touch(state, today, actionId, now);
    }
    ['minutes', 'pages'].forEach(function (f) {
      if (state[f][today] && state[f][today][actionId]) {
        delete state[f][today][actionId];
        if (!Object.keys(state[f][today]).length) delete state[f][today];
        F.touch(state, today, actionId, now);
      }
    });
    state.goals[actionId] = { n: 1, at: now };
    if (F.miniOf(state, actionId)) state.minis[actionId] = { text: '', at: now }; // la versión mínima era del hábito anterior
    // El objetivo actual conserva sus horas de aviso: el siguiente objetivo también se trabaja a diario.
    // Los demás empiezan con las horas por defecto del hábito nuevo.
    if (actionId !== F.focusId(state)) F.setReminderTimes(state, actionId, F.defaultTimesFor(state, actionId));
  };

  // ── Tiempo dedicado (objetivo actual) ────────────────────
  F.MAX_MINUTES = 24 * 60;

  F.minutesOf = function (state, actionId, key) {
    return (state.minutes[key] && state.minutes[key][actionId]) || 0;
  };

  /**
   * Suma (o resta) minutos a un día. Anotar tiempo marca el día como hecho (si trabajaste en
   * ello, cuenta); quitar tiempo no lo desmarca, eso se hace tocando la tarjeta.
   */
  F.addMinutes = function (state, actionId, key, delta) {
    var n = Math.max(0, Math.min(F.MAX_MINUTES, F.minutesOf(state, actionId, key) + delta));
    var day = state.minutes[key] || {};
    if (n) day[actionId] = n; else delete day[actionId];
    if (Object.keys(day).length) state.minutes[key] = day; else delete state.minutes[key];
    if (n && delta > 0 && !F.isDone(state, actionId, key)) F.setDone(state, actionId, key, true);
    F.touch(state, key, actionId);
    return n;
  };

  // ── Páginas leídas (hábitos de lectura) ──────────────────
  F.MAX_PAGES = 2000;

  F.pagesOf = function (state, actionId, key) {
    return (state.pages[key] && state.pages[key][actionId]) || 0;
  };

  /** Suma (o resta) páginas a un día. Como con los minutos: anotar marca el día; quitar no lo desmarca. */
  F.addPages = function (state, actionId, key, delta) {
    var n = Math.max(0, Math.min(F.MAX_PAGES, F.pagesOf(state, actionId, key) + delta));
    var day = state.pages[key] || {};
    if (n) day[actionId] = n; else delete day[actionId];
    if (Object.keys(day).length) state.pages[key] = day; else delete state.pages[key];
    if (n && delta > 0 && !F.isDone(state, actionId, key)) F.setDone(state, actionId, key, true);
    F.touch(state, key, actionId);
    return n;
  };

  /**
   * Minutos del objetivo actual en un día. Los minutos de otros hábitos (ejercicio, estudio…) se
   * anotan en la misma estructura, pero los totales «en tu objetivo» (estadísticas, logros y
   * desafíos de foco) solo cuentan los del hueco de foco, como siempre.
   */
  F.focusMinutesOn = function (state, key) {
    var day = state.minutes[key], id = F.focusId(state);
    return (day && day[id]) || 0;
  };

  /** Minutos dedicados al hábito u objetivo que ocupa el hueco en esa fecha (desde que empezó). */
  F.totalMinutes = function (state, actionId, key) {
    var start = F.epochOf(state, actionId, key), sum = 0;
    for (var k in state.minutes) {
      if (k >= start && k <= key && state.minutes[k][actionId]) sum += state.minutes[k][actionId];
    }
    return sum;
  };

  /** «1 h 15 min», «45 min», «3 h». Con `short`: «1h 15m», «45 min», «3h». */
  F.formatMinutes = function (m, short) {
    var h = Math.floor(m / 60), r = m % 60;
    if (!h) return r + ' min';
    if (short) return h + 'h' + (r ? ' ' + r + 'm' : '');
    return h + ' h' + (r ? ' ' + r + ' min' : '');
  };

  // ── Objetivo actual (hueco de foco) ──────────────────────
  /**
   * Uno de los cinco huecos es el «objetivo actual»: el hobby o proyecto en el que la persona
   * se enfoca hasta conseguirlo. Para quien pasó por la bienvenida es el quinto (`quinta`);
   * para quien ya usaba la app antes, el del hobby (`hobby`). Siempre se muestra el último.
   */
  F.focusId = function (state) {
    return state.focus || (state.setup ? 'quinta' : 'hobby');
  };

  /** Orden en pantalla: los cuatro hábitos y, al final, el objetivo actual. */
  F.slotOrder = function (state) {
    var focus = F.focusId(state);
    return F.ACTIONS_DEF.map(function (d) { return d.id; }).filter(function (id) { return id !== focus; }).concat([focus]);
  };

  /**
   * «Lo conseguí»: guarda el objetivo en `state.objectives` (nombre, desde, hasta, días dedicados)
   * y empieza el siguiente desde hoy con F.replaceHabit. Devuelve el registro guardado.
   */
  F.achieveObjective = function (state, actionId, nextName) {
    var today = F.todayKey(), start = F.epochOf(state, actionId, today);
    var worked = Object.keys(state.days).filter(function (k) {
      return k >= start && k <= today && state.days[k][actionId];
    }).sort();
    var rec = {
      action: actionId,
      name: F.nameOn(state, actionId, today),
      from: start || worked[0] || today,
      to: today,
      days: worked.length,
      minutes: F.totalMinutes(state, actionId, today),
      at: Date.now()
    };
    state.objectives.push(rec);
    F.replaceHabit(state, actionId, nextName);
    return rec;
  };

  /** Cambia el color de la acción (no afecta al historial). `colorAt` permite fusionar entre dispositivos. */
  F.setColor = function (state, actionId, color) {
    var a = F.getAction(state, actionId);
    if (a.color === color) return false;
    a.color = color;
    a.colorAt = Date.now();
    return true;
  };
})(window.FIVE);
