/**
 * profile.js — Dibujo del perfil (avatar, banner, insignias) y de la tienda.
 * No modifica el estado; los eventos están en app.js.
 */
(function (F) {
  function $(id) { return document.getElementById(id); }

  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function initial(state) {
    var n = (state.profile.name || '').trim();
    return n ? esc(n.charAt(0).toUpperCase()) : '';
  }

  /** Capas de una maestría: cada una se anima por separado en CSS (ver «Maestrías» en style.css). */
  var AURA_LAYERS = '<i class="g"></i><i class="r1"></i><i class="r2"></i><i class="p"></i><i class="q"></i><i class="t"></i>' +
    '<i class="s s1"></i><i class="s s2"></i><i class="s s3"></i><i class="s s4"></i><i class="s s5"></i>';

  /** Avatar con su marco. `frame` permite dibujar otro marco (vista previa en la tienda). */
  F.avatarHtml = function (state, frame, cls, aura) {
    var p = state.profile;
    var inner = p.photo && F.PHOTO_RE.test(p.photo)
      ? '<img src="' + esc(p.photo) + '" alt="">'
      : (initial(state) || '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="4"/><path d="M4 21c1-4.5 4.2-6.5 8-6.5s7 2 8 6.5"/></svg>');
    var lv = aura ? F.masteryStage(state, aura) : 0;
    var halo = aura ? '<span class="aura ' + aura + (lv > 1 ? ' lv' + lv : '') + '" aria-hidden="true">' + AURA_LAYERS + '</span>' : '';
    return '<span class="av' + (frame ? ' fr ' + frame : '') + (aura ? ' has-aura' : '') + (cls ? ' ' + cls : '') + '">' + halo +
      '<span class="av-in">' + inner + '</span></span>';
  };

  F.bannerHtml = function (state, banner, cls) {
    var style = '';
    if (banner === 'b-jardin') {
      // Colinas con los colores de tus cinco acciones.
      style = ' style="' + state.actions.map(function (a, i) { return '--a' + (i + 1) + ':' + a.color; }).join(';') + '"';
    }
    return '<div class="banner' + (banner ? ' ' + banner : '') + (cls ? ' ' + cls : '') + '"' + style + '></div>';
  };

  function badgeHtml(it) {
    return '<span class="bdg ' + it.id + '" title="' + esc(it.text) + '"><i>' + esc(it.icon) + '</i>' + esc(it.name) + '</span>';
  }

  /** Aplica el tema equipado a toda la app (variables de color y color de la barra del sistema). */
  F.applyTheme = function (state) {
    var it = F.item(F.visibleEquip(state).theme), root = document.documentElement.style;
    ['--bg', '--surface', '--border'].forEach(function (v, i) { if (it) root.setProperty(v, it.tone[i]); else root.removeProperty(v); });
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', it ? it.tone[0] : '#0b0c10');
  };

  /** Avatar pequeño del encabezado. */
  F.renderMe = function (state) {
    var eq = F.visibleEquip(state);
    $('meBtn').innerHTML = F.avatarHtml(state, eq.frame, 'av-sm', eq.aura);
  };

  // ── Vista de perfil ───────────────────────────────────────
  F.renderProfile = function (state, ui) {
    var sheet = $('profile');
    sheet.hidden = !ui.profileOpen;
    document.body.classList.toggle('sheet-open', !!ui.profileOpen);
    if (!ui.profileOpen) return;

    var stats = F.progressStats(state);
    var eq = F.visibleEquip(state, stats);
    var p = state.profile;
    var bal = F.balance(state);

    var badges = eq.badges.map(function (id) { return badgeHtml(F.item(id)); }).join('');

    var card =
      '<section class="card">' +
        F.bannerHtml(state, eq.banner) +
        '<div class="card-body">' +
          F.avatarHtml(state, eq.frame, 'av-lg', eq.aura) +
          '<div class="card-id">' +
            '<p class="pf-name' + (p.name ? '' : ' empty') + '">' + esc(p.name || 'Tu nombre') + '</p>' +
            titleHtml(state) +
            '<p class="pf-motto">' + esc(p.motto || F.DEFAULT_MOTTO) + '</p>' +
          '</div>' +
          (badges ? '<div class="bdgs">' + badges + '</div>' : '') +
          F.linksHtml(state) +
          '<div class="pf-stats">' +
            '<span><b>' + stats.level + '</b>Nivel</span>' +
            '<span><b>' + state.xp + '</b>XP total</span>' +
            '<span><b>' + stats.formed + '</b>' + (stats.formed === 1 ? 'Hábito' : 'Hábitos') + '</span>' +
            '<span><b>' + stats.streak + '</b>Mejor racha</span>' +
          '</div>' +
        '</div>' +
      '</section>' +
      '<div class="pf-share"><button type="button" class="pill solid" data-p="share">Compartir mi perfil</button>' +
        (F.profileLinks(state).length || ui.profileEdit ? '' : '<button type="button" class="pill" data-p="links">Añadir mis redes</button>') + '</div>';

    var edit = '';
    if (ui.profileEdit) {
      edit =
        '<section class="pf-edit">' +
          '<div class="pf-photo">' + F.avatarHtml(state, '', 'av-md') +
            '<button type="button" class="pill" data-p="photo">' + (p.photo ? 'Cambiar foto' : 'Subir foto') + '</button>' +
            (p.photo ? '<button type="button" class="pill ghost" data-p="nophoto">Quitar</button>' : '') +
          '</div>' +
          '<label>Nombre<input id="pfName" maxlength="32" autocomplete="nickname" value="' + esc(p.name) + '" placeholder="¿Cómo te llamas?"></label>' +
          '<label>Lema<input id="pfMotto" maxlength="70" value="' + esc(p.motto) + '" placeholder="' + esc(F.DEFAULT_MOTTO) + '"></label>' +
          titlePicker(state) +
          F.linksEditorHtml(state) +
          '<button type="button" class="pill solid" data-p="save">Listo</button>' +
        '</section>';
    }

    var tab = ui.profileTab || 'perfil';
    var tabs = '<nav class="seg tabs" role="tablist" aria-label="Tu progreso">' + F.PROFILE_TABS.map(function (t) {
      var on = t.id === tab;
      return '<button type="button" role="tab" aria-selected="' + on + '" class="' + (on ? 'on' : '') + '" data-ptab="' + t.id + '">' + t.label + '</button>';
    }).join('') + '</nav>';
    var body = tab === 'stats' ? F.statsHtml(state, ui)
      : tab === 'logros' ? F.challengesHtml(state) + F.achievementsHtml(state, ui)
      : tab === 'tienda' ? shopHtml(state, ui, stats, bal)
      : card + edit + objectivesHtml(state);

    $('profileIn').innerHTML =
      '<header class="sh-top">' +
        '<button type="button" class="sh-btn" data-p="close" aria-label="Cerrar">‹ Volver</button>' +
        '<span class="sh-title">Tu progreso</span>' +
        (tab === 'perfil' ? '<button type="button" class="sh-btn" data-p="edit">' + (ui.profileEdit ? 'Cerrar' : 'Editar') + '</button>' : '<span class="sh-btn" aria-hidden="true"></span>') +
      '</header>' + tabs + '<div class="tab-body" role="tabpanel">' + body + '</div>';

    if (ui.profileEdit && ui.focusProfile) { var n = $('pfName'); if (n) n.focus(); }
    ui.focusProfile = false;
  };

  /** Secciones de la vista «Tu progreso»: la pantalla principal no cambia. */
  F.PROFILE_TABS = [
    { id: 'perfil', label: 'Perfil' },
    { id: 'logros', label: 'Logros' }, // con los desafíos arriba
    { id: 'stats', label: 'Estadísticas' },
    { id: 'tienda', label: 'Tienda' }
  ];

  var SHOP_KINDS = ['aura', 'frame', 'banner', 'theme', 'title', 'sticker', 'badge'];

  /** Notas que acompañan a una categoría de la tienda. */
  var KIND_NOTE = {
    aura: 'Se ganan con 66 días seguidos y evolucionan a los 100, 200 y 365 días (+150, +250 y +500 XP). Lo ganado se queda aunque la racha se corte.',
    theme: 'Cambian el tono de toda la app. Siempre oscuros y legibles; tus cinco colores no cambian.',
    title: 'Se muestran bajo tu nombre. Los de cada rango están en Editar perfil → Título.',
    sticker: 'Se pegan en los espacios vacíos a los lados de tus hábitos y se mueven arrastrándolos. Nunca tapan tus acciones ni el calendario. En el móvil no hay sitio: se quedan guardados para cuando abras Constante en una pantalla grande.'
  };

  /**
   * Tienda: resumen de XP, vista previa del objeto elegido, filtros y objetos.
   * «Míos» es el inventario: todo lo que tienes, comprado o ganado.
   */
  function shopHtml(state, ui, stats, bal) {
    var cat = ui.shopCat || 'todo', xp = F.xpSummary(state);
    function visible(it) {
      if (it.kind === 'badge' && it.price === 0) return false; // las insignias que se ganan viven en «Logros»
      if (cat === 'mios') return F.owns(state, it, stats);
      return cat === 'todo' || it.kind === cat;
    }
    var cats = [['todo', 'Todo'], ['mios', 'Míos']].concat(SHOP_KINDS.map(function (k) { return [k, F.KIND_LABEL[k]]; }));
    var chips = '<div class="shop-cats" role="tablist" aria-label="Categorías">' + cats.map(function (c) {
      var on = c[0] === cat;
      return '<button type="button" role="tab" aria-selected="' + on + '" class="chip' + (on ? ' on' : '') + '" data-cat="' + c[0] + '">' + c[1] + '</button>';
    }).join('') + '</div>';

    var sections = SHOP_KINDS.map(function (kind) {
      var items = F.CATALOG.filter(function (it) { return it.kind === kind && visible(it); });
      if (!items.length) return '';
      return '<h4>' + F.KIND_LABEL[kind] + (kind === 'badge' ? ' <small>hasta ' + F.MAX_BADGES + ' a la vez</small>' : '') +
        (kind === 'sticker' ? ' <small>para tableta u ordenador</small>' : '') + '</h4>' +
        (KIND_NOTE[kind] && cat !== 'mios' ? '<p class="shop-note">' + KIND_NOTE[kind] + '</p>' : '') +
        '<div class="items items-' + kind + '">' + items.map(function (it) { return itemHtml(state, it, stats, bal, ui); }).join('') + '</div>';
    }).join('');
    if (!sections) sections = '<p class="st-few">' + (cat === 'mios' ? 'Aún no tienes nada aquí. Cada acción suma XP para tu primera compra.' : 'Nada en esta categoría.') + '</p>';

    return '<section class="shop">' +
        '<div class="shop-head"><h3>Tienda</h3><span class="bal" id="balance">◆ ' + bal + ' <small>XP para gastar</small></span></div>' +
        '<dl class="xp-sum"><div><dt>Acumulada</dt><dd>' + xp.total + '</dd></div><div><dt>Gastada</dt><dd>' + xp.spent + '</dd></div>' +
          '<div><dt>Disponible</dt><dd>' + xp.balance + '</dd></div></dl>' +
        '<p class="shop-note">Gastar no baja tu nivel ni tu XP acumulada. Toca un objeto para verlo puesto antes de comprarlo.</p>' +
        previewHtml(state, ui, stats, bal) + chips + sections +
      '</section>';
  }

  /** Vista previa: tu tarjeta con el objeto elegido puesto (sin comprarlo ni equiparlo). */
  function previewHtml(state, ui, stats, bal) {
    var it = ui.tryItem && F.item(ui.tryItem);
    if (!it || ['frame', 'banner', 'aura', 'theme', 'title'].indexOf(it.kind) === -1) return '';
    var eq = F.visibleEquip(state, stats);
    var frame = it.kind === 'frame' ? it.id : eq.frame, banner = it.kind === 'banner' ? it.id : eq.banner;
    var aura = it.kind === 'aura' ? it.id : eq.aura, theme = it.kind === 'theme' ? it : F.item(eq.theme);
    var t = it.kind === 'title' ? { name: it.name, rank: { color: it.color, glyph: F.rankOf(F.levelInfo(state.xp).level).glyph } } : F.currentTitle(state);
    var style = theme ? ' style="--bg:' + theme.tone[0] + ';--surface:' + theme.tone[1] + ';--border:' + theme.tone[2] + '"' : '';
    return '<section class="try"' + style + '><div class="try-head"><span>Vista previa · ' + esc(it.name) + '</span>' +
        '<button type="button" class="link" data-try="">Cerrar</button></div>' +
        '<div class="card mini">' + F.bannerHtml(state, banner) +
          '<div class="card-body">' + F.avatarHtml(state, frame, 'av-md', aura) +
            '<div class="card-id"><p class="pf-name">' + esc(state.profile.name || 'Tu nombre') + '</p>' +
            '<p class="pf-title" style="--rk:' + t.rank.color + '">' + F.rankGlyph(t.rank) + esc(t.name) + '</p></div></div></div>' +
        '<div class="try-act">' + buttonHtml(state, it, stats, bal, ui) + '</div></section>';
  }

  /** Título y rango bajo el nombre. */
  function titleHtml(state) {
    var t = F.currentTitle(state), rank = F.rankOf(F.levelInfo(state.xp).level);
    return '<p class="pf-title" style="--rk:' + t.rank.color + '">' + F.rankGlyph(t.rank) + esc(t.name) +
      '<span> · ' + esc(rank.name) + '</span></p>';
  }

  /** Elegir qué título mostrar entre los desbloqueados. */
  function titlePicker(state) {
    var cur = F.currentTitle(state).id;
    return '<div class="pf-titles"><span class="lbl">Título</span><div class="chips">' +
      F.titlesFor(state).map(function (t) {
        var on = t.id === cur;
        return '<button type="button" class="chip' + (on ? ' on' : '') + '" data-title="' + t.id + '" aria-pressed="' + on + '" style="--rk:' + t.rank.color + '">' + esc(t.name) + '</button>';
      }).join('') + '</div></div>';
  }

  /** Objetivo actual y objetivos conseguidos (los más recientes primero). */
  function objectivesHtml(state) {
    var today = F.todayKey(), id = F.focusId(state), a = F.getAction(state, id);
    var current = F.nameOn(state, id, today);
    var since = F.epochOf(state, id, today);
    var days = Object.keys(state.days).filter(function (k) { return k >= since && state.days[k][id]; }).length;
    var mins = F.totalMinutes(state, id, today);
    var now = current
      ? '<li class="ob-now" style="--c:' + a.color + '"><span class="ob-name">' + esc(current) + '</span>' +
          '<span class="ob-meta">En curso · ' + days + (days === 1 ? ' día dedicado' : ' días dedicados') +
          (mins ? ' · ' + F.formatMinutes(mins) : '') +
          (since ? ' desde el ' + F.longDate(since) : '') + '</span></li>'
      : '';
    var n = state.objectives.length;
    var done = state.objectives.slice().reverse().map(function (o, i) {
      return '<li><button type="button" class="ob-share" data-shareobj="' + (n - 1 - i) + '" aria-label="Compartir este objetivo">Compartir</button>' +
        '<span class="ob-name">✦ ' + esc(o.name || 'Objetivo') + '</span>' +
        '<span class="ob-meta">' + F.longDate(o.from) + ' → ' + F.longDate(o.to) + ' · ' + o.days + (o.days === 1 ? ' día' : ' días') +
        (o.minutes ? ' · ' + F.formatMinutes(o.minutes) : '') + ' · +' + F.XP_PER_OBJECTIVE + ' XP</span></li>';
    }).join('');
    if (!now && !done) return '';
    return '<section class="objs"><h4>Objetivos <small>' + state.objectives.length +
      (state.objectives.length === 1 ? ' conseguido' : ' conseguidos') + '</small></h4>' +
      '<ul class="ob-list">' + now + (done || '<li class="ob-empty">Cuando consigas tu objetivo actual, ciérralo con ✎ → «Lo conseguí» y aparecerá aquí.</li>') + '</ul></section>';
  }

  /** Línea bajo el objeto: etapa de la maestría, progreso del requisito o XP que falta. */
  function subHtml(state, it, stats, bal, owned, need) {
    if (owned && it.kind === 'aura') {
      var lv = F.masteryStage(state, it.id, stats.master), nextD = F.MASTERY_STAGES[lv];
      return '<span class="it-sub">Etapa ' + lv + ' de ' + F.MASTERY_STAGES.length +
        (nextD ? ' · evoluciona a los ' + nextD + ' días' : ' · completa') + '</span>';
    }
    if (owned) return '';
    if (!need.ok) return '<span class="it-need"><span style="width:' + (need.have / need.want * 100) + '%"></span></span>';
    if (bal < it.price) return '<span class="it-sub">Te faltan ' + (it.price - bal) + ' XP</span>';
    return '';
  }

  /** Botón del objeto: usar/quitar, requisito, precio o confirmar compra. */
  function buttonHtml(state, it, stats, bal, ui) {
    var owned = F.owns(state, it, stats), on = owned && F.isEquipped(state, it.id), need = F.needStatus(it, stats);
    if (owned) {
      var lbl = it.kind === 'sticker' ? (on ? 'Pegado ✓ · Quitar' : 'Pegar') : (on ? 'En uso ✓ · Quitar' : 'Usar');
      return '<button type="button" class="it-btn' + (on ? ' on' : '') + '" data-equip="' + it.id + '" aria-pressed="' + on + '">' + lbl + '</button>';
    }
    if (!need.ok) return '<button type="button" class="it-btn lock" disabled>' + esc(need.text) + '</button>';
    if (bal < it.price) return '<button type="button" class="it-btn" disabled>◆ ' + it.price + '</button>';
    var confirm = ui.confirmBuy === it.id;
    return '<button type="button" class="it-btn buy' + (confirm ? ' confirm' : '') + '" data-buy="' + it.id + '">' +
      (confirm ? 'Confirmar ◆ ' + it.price : '◆ ' + it.price) + '</button>';
  }

  function itemHtml(state, it, stats, bal, ui) {
    var owned = F.owns(state, it, stats);
    var on = owned && F.isEquipped(state, it.id);
    var need = F.needStatus(it, stats);
    var sub = subHtml(state, it, stats, bal, owned, need), btn = buttonHtml(state, it, stats, bal, ui);
    var preview;
    if (it.kind === 'frame') preview = '<div class="pv pv-frame">' + F.avatarHtml(state, it.id, 'av-pv') + '</div>';
    else if (it.kind === 'aura') preview = '<div class="pv pv-frame pv-aura">' + F.avatarHtml(state, '', 'av-pv', it.id) + '</div>';
    else if (it.kind === 'sticker') preview = '<div class="pv pv-sticker"><span class="stk-pv">' + F.stickerSvg(it.id) + '</span></div>';
    else if (it.kind === 'banner') preview = '<div class="pv pv-banner">' + F.bannerHtml(state, it.id, 'bn-pv') + '</div>';
    else if (it.kind === 'theme') preview = '<div class="pv pv-theme" style="--t0:' + it.tone[0] + ';--t1:' + it.tone[1] + ';--t2:' + it.tone[2] + '"><span class="th-card">' + state.actions.map(function (x) { return '<i style="--c:' + x.color + '"></i>'; }).join('') + '</span></div>';
    else if (it.kind === 'title') preview = '<div class="pv pv-title" style="--rk:' + it.color + '">' + esc(it.name) + '</div>';
    else preview = '<div class="pv pv-badge">' + badgeHtml(it) + '</div>';

    var cls = 'it' + (owned ? ' owned' : '') + (on ? ' on' : '') + (!owned && !need.ok ? ' locked' : '') +
      (it.price === 0 ? ' earned' : '');
    var tryable = ['frame', 'banner', 'aura', 'theme', 'title'].indexOf(it.kind) !== -1;
    if (ui.tryItem === it.id) cls += ' trying';
    if (tryable) preview = '<button type="button" class="pv-btn" data-try="' + it.id + '" aria-label="Ver ' + esc(it.name) + ' puesto">' + preview + '</button>';
    return '<div class="' + cls + '" data-item="' + it.id + '">' + preview +
      '<div class="it-info"><span class="it-name">' + esc(it.name) + (it.price === 0 ? ' <em>logro</em>' : '') + '</span>' +
      '<span class="it-text">' + esc(it.text) + '</span></div>' + sub + btn + '</div>';
  }
})(window.FIVE);
