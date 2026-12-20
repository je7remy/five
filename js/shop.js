/**
 * shop.js — Perfil y tienda de decoraciones.
 *
 * Dos cantidades distintas:
 * - XP total (state.xp): se calcula desde el historial, define el nivel y nunca baja al comprar.
 * - Saldo: XP total menos el precio de lo comprado. Se deriva de `state.purchases`
 *   ({ idDecoración: ms }), así que una compra no puede duplicarse ni perderse al sincronizar.
 *
 * Algunas decoraciones no se compran: se ganan al cumplir un requisito (hitos, nivel, rachas).
 * Otras se compran pero piden antes un requisito.
 *
 * Perfil (state.profile): { name, motto, title (ver ranks.js), photo (dataURL pequeño), frame, banner, badges: [], stickers: [], links: {}, at }.
 * Las redes (`links`) se explican en links.js.
 * Los stickers pegados (posición incluida) se explican en stickers.js.
 */
(function (F) {
  F.MAX_BADGES = 3;
  F.PHOTO_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+\/]+={0,2}$/;
  F.DEFAULT_MOTTO = 'Un paso más para estar mejor que ayer.';

  /**
   * Catálogo. kind: frame (marco del avatar) | banner | badge (insignia).
   * price: XP que cuesta (0 = no se compra, se gana). need: requisito opcional.
   */
  F.CATALOG = [
    // ── Marcos ──
    { id: 'f-brote',    kind: 'frame', name: 'Brote',          price: 150,  text: 'Lo pequeño, regado a diario, crece.' },
    { id: 'f-amanecer', kind: 'frame', name: 'Amanecer',       price: 300,  text: 'Cada mañana es otra oportunidad.' },
    { id: 'f-marea',    kind: 'frame', name: 'Marea',          price: 450,  text: 'Agua, calma y constancia.' },
    { id: 'f-pulso',    kind: 'frame', name: 'Pulso',          price: 650,  text: 'Un corazón que entrena.' },
    { id: 'f-aurora',   kind: 'frame', name: 'Aurora',         price: 1200, text: 'Luz que se gana poco a poco.' },
    { id: 'f-sol',      kind: 'frame', name: 'Sol interior',   price: 2500, text: 'Brilla quien no se rinde.', need: { level: 10 } },
    { id: 'f-laurel',   kind: 'frame', name: 'Laurel',         price: 0,    text: 'Tu primer hábito formado.', need: { formed: 1 } },
    { id: 'f-cinco',    kind: 'frame', name: 'Cinco de cinco', price: 0,    text: 'Treinta días completos.', need: { perfect: 30 } },

    // ── Banners ──
    { id: 'b-calma',     kind: 'banner', name: 'Calma',        price: 100,  text: 'Respirar hondo antes de empezar.' },
    { id: 'b-bosque',    kind: 'banner', name: 'Bosque',       price: 300,  text: 'Raíces que no se ven, pero sostienen.' },
    { id: 'b-cumbre',    kind: 'banner', name: 'Cumbre',       price: 500,  text: 'Paso a paso también se sube.' },
    { id: 'b-oceano',    kind: 'banner', name: 'Océano',       price: 700,  text: 'Ola tras ola, sin prisa.' },
    { id: 'b-alba',      kind: 'banner', name: 'Alba',         price: 1000, text: 'Hoy un poco mejor que ayer.' },
    { id: 'b-estrellas', kind: 'banner', name: 'Noche serena', price: 1800, text: 'Descanso: también es progreso.' },
    { id: 'b-jardin',    kind: 'banner', name: 'Jardín',       price: 0,    text: 'Tres hábitos formados.', need: { formed: 3 } },

    // ── Maestrías: adorno sobre la foto al llevar 66 días seguidos en un tipo de hábito ──
    { id: 'a-fe',       kind: 'aura', name: 'Alas y aureola',   price: 0, text: 'Maestría en la oración: 66 días seguidos.', need: { master: 'fe' } },
    { id: 'a-agua',     kind: 'aura', name: 'Manantial',        price: 0, text: 'Maestría en beber agua: 66 días seguidos.', need: { master: 'agua' } },
    { id: 'a-cuerpo',   kind: 'aura', name: 'Fuerza viva',      price: 0, text: 'Maestría en el ejercicio: 66 días seguidos.', need: { master: 'cuerpo' } },
    { id: 'a-mente',    kind: 'aura', name: 'Loto',             price: 0, text: 'Maestría en la meditación: 66 días seguidos.', need: { master: 'mente' } },
    { id: 'a-lectura',  kind: 'aura', name: 'Páginas',          price: 0, text: 'Maestría en la lectura: 66 días seguidos.', need: { master: 'lectura' } },
    { id: 'a-maestria', kind: 'aura', name: 'Corona constante', price: 0, text: 'Maestría en cualquier hábito: 66 días seguidos.', need: { master: 'todos' } },

    // ── Stickers: solo se ven en tableta u ordenador, en los márgenes de las acciones (stickers.js) ──
    { id: 's-brote',      kind: 'sticker', name: 'Brote',            price: 80,   text: 'Todo empieza pequeño.' },
    { id: 's-gota',       kind: 'sticker', name: 'Gota',             price: 80,   text: 'Un vaso más.' },
    { id: 's-hoja',       kind: 'sticker', name: 'Hoja',             price: 120,  text: 'Crecer sin ruido.' },
    { id: 's-taza',       kind: 'sticker', name: 'Té caliente',      price: 150,  text: 'Una pausa también cuenta.' },
    { id: 's-sol',        kind: 'sticker', name: 'Sol',              price: 200,  text: 'Empezar con luz.' },
    { id: 's-luna',       kind: 'sticker', name: 'Luna',             price: 200,  text: 'Descansar para volver.' },
    { id: 's-ola',        kind: 'sticker', name: 'Ola',              price: 250,  text: 'Ir con calma, pero ir.' },
    { id: 's-libro',      kind: 'sticker', name: 'Libro abierto',    price: 300,  text: 'Una página cada día.' },
    { id: 's-latido',     kind: 'sticker', name: 'Latido',           price: 300,  text: 'Un corazón que entrena.' },
    { id: 's-pesa',       kind: 'sticker', name: 'Pesa',             price: 350,  text: 'Fuerza que se repite.' },
    { id: 's-cumbre',     kind: 'sticker', name: 'Cumbre',           price: 450,  text: 'Paso a paso se llega.' },
    { id: 's-vela',       kind: 'sticker', name: 'Vela',             price: 450,  text: 'Una luz encendida cada día.' },
    { id: 's-paloma',     kind: 'sticker', name: 'Paloma',           price: 600,  text: 'Paz para empezar el día.' },
    { id: 's-loto',       kind: 'sticker', name: 'Loto',             price: 700,  text: 'Calma que florece.' },
    { id: 's-un-dia',     kind: 'sticker', name: 'Un día a la vez',  price: 900,  text: 'El lema de quien no se rinde.' },
    { id: 's-arcoiris',   kind: 'sticker', name: 'Arcoíris',         price: 1500, text: 'Tus cinco colores juntos.' },
    { id: 's-sello-21',   kind: 'sticker', name: 'Sello 21 días',    price: 1200, text: 'Para quien ya formó un hábito.', need: { formed: 1 } },
    { id: 's-constante',  kind: 'sticker', name: 'Constante',        price: 2000, text: 'Cinco barras, cinco compromisos.', need: { level: 5 } },

    // ── Insignias ──
    { id: 'i-paso',    kind: 'badge', icon: '●', name: 'Primer paso',      price: 0,   text: 'Marcaste tu primera acción.', need: { done: 1 } },
    { id: 'i-dia',     kind: 'badge', icon: '◉', name: 'Día completo',     price: 0,   text: 'Las cinco en un mismo día.', need: { perfect: 1 } },
    { id: 'i-semana',  kind: 'badge', icon: '7', name: 'Siete días',       price: 0,   text: 'Una racha de una semana.', need: { streak: 7 } },
    { id: 'i-habito',  kind: 'badge', icon: '✦', name: 'Hábito formado',   price: 0,   text: '21 días seguidos en una acción.', need: { formed: 1 } },
    { id: 'i-cien',    kind: 'badge', icon: 'C', name: 'Cien días',        price: 0,   text: 'Una racha de cien días.', need: { streak: 100 } },
    // Logros generales: miden constancia, sirven para cualquier hábito.
    { id: 'i-tres',      kind: 'badge', icon: '3',  name: 'Arranque',          price: 0, text: 'Tres días seguidos en un hábito.', need: { streak: 3 } },
    { id: 'i-quincena',  kind: 'badge', icon: '14', name: 'Dos semanas',       price: 0, text: 'Una racha de catorce días.', need: { streak: 14 } },
    { id: 'i-mes',       kind: 'badge', icon: '30', name: 'Un mes',            price: 0, text: 'Treinta días seguidos en un hábito.', need: { streak: 30 } },
    { id: 'i-66',        kind: 'badge', icon: '66', name: 'Raíz profunda',     price: 0, text: 'Sesenta y seis días seguidos.', need: { streak: 66 } },
    { id: 'i-anio',      kind: 'badge', icon: '∞',  name: 'Un año',            price: 0, text: 'Una racha de 365 días.', need: { streak: 365 } },
    { id: 'i-activo',    kind: 'badge', icon: '◇',  name: 'Presente',          price: 0, text: 'Treinta días con al menos un hábito.', need: { active: 30 } },
    { id: 'i-activo100', kind: 'badge', icon: '◆',  name: 'Cien días activos', price: 0, text: 'Cien días con al menos un hábito.', need: { active: 100 } },
    { id: 'i-activo365', kind: 'badge', icon: '☼',  name: 'Un año presente',   price: 0, text: '365 días con al menos un hábito.', need: { active: 365 } },
    { id: 'i-semana5',   kind: 'badge', icon: '✓',  name: 'Siete completos',   price: 0, text: 'Siete días con los cinco hábitos.', need: { perfect: 7 } },
    { id: 'i-cien5',     kind: 'badge', icon: '✓✓', name: 'Cien completos',    price: 0, text: 'Cien días con los cinco hábitos.', need: { perfect: 100 } },
    { id: 'i-cinco',     kind: 'badge', icon: '✦5', name: 'Cinco hábitos',     price: 0, text: 'Cinco hábitos formados (21 días cada uno).', need: { formed: 5 } },
    { id: 'i-mil',       kind: 'badge', icon: 'M',  name: 'Mil acciones',      price: 0, text: 'Mil veces cumpliste lo que te propusiste.', need: { done: 1000 } },
    { id: 'i-nivel5',    kind: 'badge', icon: 'V',  name: 'Nivel 5',           price: 0, text: 'Llegaste al nivel 5.', need: { level: 5 } },
    { id: 'i-meta1',     kind: 'badge', icon: '◎',  name: 'Objetivo logrado',  price: 0, text: 'Conseguiste tu primer objetivo.', need: { objectives: 1 } },
    { id: 'i-meta3',     kind: 'badge', icon: '◎3', name: 'Tres objetivos',    price: 0, text: 'Tres objetivos conseguidos, uno tras otro.', need: { objectives: 3 } },
    { id: 'i-meta10',    kind: 'badge', icon: '◎10', name: 'Diez objetivos',   price: 0, text: 'Diez objetivos conseguidos.', need: { objectives: 10 } },
    { id: 'i-nivel20',   kind: 'badge', icon: 'XX', name: 'Nivel 20',          price: 0, text: 'Llegaste al nivel 20.', need: { level: 20 } },
    { id: 'i-mejor',   kind: 'badge', icon: '↑', name: 'Mejor que ayer',   price: 300, text: 'La única comparación que vale.' },
    { id: 'i-mente',   kind: 'badge', icon: '◐', name: 'Mente en calma',   price: 400, text: 'Cuidar lo que piensas.' },
    { id: 'i-cuerpo',  kind: 'badge', icon: '▲', name: 'Cuerpo fuerte',    price: 400, text: 'Cuidar lo que te sostiene.' },
    { id: 'i-fe',      kind: 'badge', icon: '✚', name: 'Fe constante',     price: 400, text: 'Volver cada día a lo esencial.' },

    // ── Temas: el tono de toda la app (siempre oscuro, legible) ──
    { id: 'th-grafito', kind: 'theme', name: 'Grafito',  price: 400,  text: 'Gris sereno, sin distracciones.', tone: ['#101114', '#191b20', '#272a31'] },
    { id: 'th-bosque',  kind: 'theme', name: 'Bosque',   price: 600,  text: 'Verde profundo, como una mañana en el monte.', tone: ['#0a110d', '#121c16', '#1f2d24'] },
    { id: 'th-oceano',  kind: 'theme', name: 'Océano',   price: 600,  text: 'Azul de mar abierto de noche.', tone: ['#080d14', '#0f1722', '#1c2736'] },
    { id: 'th-vino',    kind: 'theme', name: 'Vino',     price: 800,  text: 'Ciruela oscura y cálida.', tone: ['#110a10', '#1b1219', '#2c1f2a'] },
    { id: 'th-arena',   kind: 'theme', name: 'Arena',    price: 800,  text: 'Tierra tostada al caer el sol.', tone: ['#12100c', '#1c1914', '#2d2820'] },
    { id: 'th-alba',    kind: 'theme', name: 'Alba',     price: 0,    text: 'El tono de quien llegó a Cumbre.', tone: ['#0c0e15', '#151a26', '#232b3d'], need: { level: 30 } },

    // ── Títulos especiales (además de los de cada rango, ver ranks.js) ──
    { id: 't-paso',      kind: 'title', name: 'Paso a paso',          price: 300,  text: 'Sin prisa y sin pausa.', color: '#c0c6d2' },
    { id: 't-mejor',     kind: 'title', name: 'Mejor que ayer',       price: 500,  text: 'La única comparación que vale.', color: '#58cf98' },
    { id: 't-madrugada', kind: 'title', name: 'Constancia en silencio', price: 700, text: 'Lo que haces cuando nadie mira.', color: '#9a88f2' },
    { id: 't-roble',     kind: 'title', name: 'Corazón de roble',     price: 0,    text: 'Para quien llegó a 100 días seguidos.', color: '#c9a66b', need: { streak: 100 } },
    { id: 't-cinco',     kind: 'title', name: 'Cinco de cinco',       price: 0,    text: 'Para quien sumó 100 días completos.', color: '#e3bd5f', need: { perfect: 100 } }
  ];

  F.KIND_LABEL = { frame: 'Marcos', aura: 'Maestrías', banner: 'Banners', theme: 'Temas', title: 'Títulos', sticker: 'Stickers', badge: 'Insignias' };

  // ── Maestrías ─────────────────────────────────────────────
  /** Días seguidos en un mismo hábito para ganar su maestría (una de las metas de racha). */
  F.MASTERY_DAYS = 66;

  /**
   * Tipos de hábito con maestría propia. El tipo se reconoce por el nombre que tenía el hábito
   * durante la racha (no por el hueco), así que funciona con los hábitos de cualquier persona y
   * con «Cambiar por otro hábito»: si en el hueco de «Orar» ahora hay «Leer», la racha de leer
   * cuenta para la lectura. Cualquier hábito cuenta además para la maestría general («todos»).
   */
  F.MASTERY_TYPES = [
    { type: 'fe',      label: 'orando',      re: /\b(or(ar|o|aci[oó]n|ando)|rez|dios|biblia|devocional|misa|fe\b)/ },
    { type: 'agua',    label: 'con el agua', re: /(agua|hidrat)/ },
    { type: 'cuerpo',  label: 'entrenando',  re: /(ejercicio|entren|gimnasio|gym|correr|caminar|pesas|deporte|flexiones|estirar|yoga|nadar|bici)/ },
    { type: 'mente',   label: 'meditando',   re: /(medit|respir|mindful|calma|silencio)/ },
    { type: 'lectura', label: 'leyendo',     re: /(leer|lectura|libro|p[aá]ginas)/ }
  ];

  F.masteryType = function (name) {
    var n = (name || '').toLowerCase();
    for (var i = 0; i < F.MASTERY_TYPES.length; i++) if (F.MASTERY_TYPES[i].re.test(n)) return F.MASTERY_TYPES[i].type;
    return '';
  };

  /** Mejor racha por tipo de hábito: { fe: 70, agua: 12, todos: 70, … }. */
  F.masteryRuns = function (state) {
    var best = { todos: 0 };
    F.ACTIONS_DEF.forEach(function (def) {
      var run = 0, prev = null;
      function close() {
        if (!run) return;
        var t = F.masteryType(F.nameOn(state, def.id, prev));
        if (t) best[t] = Math.max(best[t] || 0, run);
        best.todos = Math.max(best.todos, run);
      }
      F.eachRun(state, def.id, function (key, r) {
        if (r === 1) close();
        run = r;
        prev = key;
      });
      close();
    });
    return best;
  };

  /**
   * Etapa de una maestría (1 a 4) según la racha más larga de su tipo: 66, 100, 200 o 365 días.
   * Cuenta lo registrado para siempre (`records`) y la racha actual: nunca retrocede.
   */
  F.masteryStage = function (state, auraId, runs) {
    var it = F.item(auraId), type = it && it.need && it.need.master;
    if (!type) return 0;
    var best = (runs || F.masteryRuns(state))[type] || 0;
    (state.records || []).forEach(function (r) {
      if (type === 'todos' || F.masteryType(r.name) === type) best = Math.max(best, r.days);
    });
    var stage = 0;
    F.MASTERY_STAGES.forEach(function (d, i) { if (best >= d) stage = i + 1; });
    return stage;
  };

  F.item = function (id) {
    for (var i = 0; i < F.CATALOG.length; i++) if (F.CATALOG[i].id === id) return F.CATALOG[i];
    return null;
  };

  // ── Datos ─────────────────────────────────────────────────
  F.freshProfile = function () {
    return { name: '', motto: '', title: '', theme: '', photo: '', frame: '', aura: '', banner: '', badges: [], stickers: [], links: {}, at: 0 };
  };

  /** Completa el perfil y las compras sin borrar nada (llamado desde normalize). */
  F.normalizeProfile = function (s) {
    var p = s.profile && typeof s.profile === 'object' ? s.profile : {};
    var base = F.freshProfile();
    for (var k in base) if (typeof p[k] !== typeof base[k]) p[k] = base[k];
    if (!Array.isArray(p.badges)) p.badges = [];
    if (!p.links || typeof p.links !== 'object' || Array.isArray(p.links)) p.links = {};
    F.normalizeStickers(p);
    // Solo una imagen en base64 (lo que produce shrinkPhoto): nada que pueda romper el HTML.
    if (p.photo && !F.PHOTO_RE.test(p.photo)) p.photo = '';
    s.profile = p;
    if (!s.purchases || typeof s.purchases !== 'object' || Array.isArray(s.purchases)) s.purchases = {};
    if (!s.refunds || typeof s.refunds !== 'object' || Array.isArray(s.refunds)) s.refunds = {};
  };

  /**
   * Fusión: el perfil editado más tarde gana; las compras se unen (nunca se pierde una), salvo
   * las devueltas (`refunds`: { id: hora de la compra devuelta }). Una compra posterior a su
   * devolución (volver a comprarla) vale de nuevo.
   */
  F.mergeProfile = function (out, local, remote) {
    out.profile = (remote.profile.at || 0) > (local.profile.at || 0) ? remote.profile : local.profile;
    out.refunds = {};
    [local.refunds, remote.refunds].forEach(function (r) {
      for (var id in r || {}) if (typeof r[id] === 'number') out.refunds[id] = Math.max(out.refunds[id] || 0, r[id]);
    });
    out.purchases = {};
    [local.purchases, remote.purchases].forEach(function (p) {
      for (var id in p) {
        if (out.refunds[id] && p[id] <= out.refunds[id]) continue;
        if (!out.purchases[id] || p[id] < out.purchases[id]) out.purchases[id] = p[id];
      }
    });
  };

  /**
   * Doble gasto sin conexión: dos dispositivos gastan el mismo saldo en cosas distintas y, al
   * unir las compras, lo gastado supera la XP. Si cada copia por separado podía pagar lo suyo,
   * el exceso viene solo de la fusión: se devuelven las compras más recientes que no estaban en
   * las dos copias hasta que el saldo vuelve a cuadrar. La XP y el historial no se tocan; la
   * decoración devuelta se puede volver a comprar. Si alguna copia ya gastaba más de lo que
   * tenía (p. ej. al desmarcar días), no se devuelve nada: lo comprado se conserva, como siempre.
   * Devuelve los ids devueltos.
   */
  F.settleSpending = function (out, local, remote) {
    var xp = F.computeXp(out), spent = F.spentXp(out);
    if (spent <= xp) return [];
    // Lo que pagaba cada copia, sin contar lo ya devuelto (la devolución puede venir de la otra).
    function paid(c) {
      var sum = 0;
      for (var id in c.purchases) if (F.item(id) && !(out.refunds[id] && c.purchases[id] <= out.refunds[id])) sum += F.item(id).price;
      return sum;
    }
    if (paid(local) > F.computeXp(local) || paid(remote) > F.computeXp(remote)) return [];
    var only = Object.keys(out.purchases).filter(function (id) {
      return F.item(id) && !(local.purchases[id] && remote.purchases[id]);
    }).sort(function (a, b) { return out.purchases[b] - out.purchases[a]; });
    var back = [];
    for (var i = 0; i < only.length && spent > xp; i++) {
      var id = only[i];
      spent -= F.item(id).price;
      out.refunds[id] = Math.max(out.refunds[id] || 0, out.purchases[id]);
      delete out.purchases[id];
      back.push(id);
    }
    return back;
  };

  // ── Saldo ─────────────────────────────────────────────────
  F.spentXp = function (state) {
    var sum = 0;
    for (var id in state.purchases) { var it = F.item(id); if (it) sum += it.price; }
    return sum;
  };

  /** XP disponible para gastar. Si al desmarcar baja la XP, el saldo se queda en 0 y lo comprado se conserva. */
  F.balance = function (state) { return Math.max(0, state.xp - F.spentXp(state)); };

  /** XP acumulada (define el nivel), gastada en la tienda y disponible. */
  F.xpSummary = function (state) {
    return { total: state.xp, spent: F.spentXp(state), balance: F.balance(state) };
  };

  // ── Requisitos ────────────────────────────────────────────
  /**
   * Todo se mide por constancia, nunca por el contenido del hábito: así cualquier persona,
   * con los hábitos que elija, puede ganar los mismos logros. Un hábito formado se cuenta
   * por hueco y por hábito (cambiar un hábito por otro permite formar uno nuevo).
   */
  F.progressStats = function (state) {
    var formed = {}, best = 0, today = F.todayKey();
    state.milestones.forEach(function (m) {
      if (F.getAction(state, m.action)) formed[m.action + '|' + F.epochOf(state, m.action, m.date)] = true;
    });
    F.ACTIONS_DEF.forEach(function (def) {
      if (F.isFormed(state, def.id, today)) formed[def.id + '|' + F.epochOf(state, def.id, today)] = true;
      best = Math.max(best, F.bestStreak(state, def.id));
    });
    return {
      level: F.levelInfo(state.xp).level,
      formed: Object.keys(formed).length,
      perfect: F.perfectDays(state),
      streak: best,
      done: F.totalCompletions(state),
      active: F.activeDays(state),
      objectives: state.objectives.length,
      master: F.masteryRuns(state)
    };
  };

  var NEED_TEXT = {
    level: function (n) { return 'Nivel ' + n; },
    formed: function (n) { return n === 1 ? 'Forma un hábito (21 días)' : 'Forma ' + n + ' hábitos'; },
    perfect: function (n) { return n === 1 ? 'Completa un día' : n + ' días completos'; },
    streak: function (n) { return 'Racha de ' + n + ' días'; },
    done: function (n) { return n === 1 ? 'Marca una acción' : n + ' acciones'; },
    active: function (n) { return n + ' días activos'; },
    objectives: function (n) { return n === 1 ? 'Consigue un objetivo' : n + ' objetivos'; }
  };

  /** ¿Se cumple el requisito? Devuelve { ok, text, have, want }. */
  F.needStatus = function (it, stats) {
    if (!it.need) return { ok: true };
    var k = Object.keys(it.need)[0], want = it.need[k], have = stats[k] || 0;
    if (k === 'master') {
      var t = F.MASTERY_TYPES.filter(function (m) { return m.type === want; })[0];
      have = stats.master[want] || 0;
      return { ok: have >= F.MASTERY_DAYS, have: Math.min(have, F.MASTERY_DAYS), want: F.MASTERY_DAYS,
        text: F.MASTERY_DAYS + ' días seguidos' + (t ? ' ' + t.label : '') };
    }
    return { ok: have >= want, text: NEED_TEXT[k](want), have: Math.min(have, want), want: want };
  };

  F.owns = function (state, it, stats) {
    if (state.purchases[it.id]) return true;
    return it.price === 0 && F.needStatus(it, stats || F.progressStats(state)).ok;
  };

  /** Compra si alcanza el saldo y se cumple el requisito. Devuelve true si se compró. */
  F.buy = function (state, id) {
    var it = F.item(id);
    if (!it || it.price === 0 || state.purchases[id]) return false;
    if (!F.needStatus(it, F.progressStats(state)).ok) return false;
    if (F.balance(state) < it.price) return false;
    state.purchases[id] = Date.now();
    return true;
  };

  /** Pone o quita una decoración. Las insignias admiten hasta MAX_BADGES a la vez. */
  F.toggleEquip = function (state, id) {
    var it = F.item(id), p = state.profile;
    if (!it || !F.owns(state, it)) return false;
    if (it.kind === 'sticker') return F.toggleSticker(state, id);
    if (it.kind === 'title') return F.setProfileField(state, 'title', F.isEquipped(state, id) ? '' : id);
    if (it.kind === 'badge') {
      var i = p.badges.indexOf(id);
      if (i !== -1) p.badges.splice(i, 1);
      else { p.badges.push(id); if (p.badges.length > F.MAX_BADGES) p.badges.shift(); }
    } else {
      p[it.kind] = p[it.kind] === id ? '' : id;
    }
    p.at = Date.now();
    return true;
  };

  F.isEquipped = function (state, id) {
    var it = F.item(id), p = state.profile;
    if (!it) return false;
    if (it.kind === 'sticker') return !!F.stickerAt(state, id);
    if (it.kind === 'title') return p.title === id && F.currentTitle(state).id === id;
    return it.kind === 'badge' ? p.badges.indexOf(id) !== -1 : p[it.kind] === id;
  };

  /** Lo equipado que ya no se posee (p. ej. tras desmarcar días) no se muestra, pero no se borra. */
  F.visibleEquip = function (state, stats) {
    var p = state.profile;
    function ok(id) { var it = F.item(id); return it && F.owns(state, it, stats) ? id : ''; }
    return {
      frame: ok(p.frame),
      aura: ok(p.aura),
      banner: ok(p.banner),
      theme: ok(p.theme),
      badges: p.badges.filter(function (id) { return ok(id); })
    };
  };

  F.setProfileField = function (state, field, value) {
    if (state.profile[field] === value) return false;
    state.profile[field] = value;
    state.profile.at = Date.now();
    return true;
  };

  /** Reduce una foto a 192×192 (recorte cuadrado centrado) para que ocupe pocos KB al sincronizar. */
  F.shrinkPhoto = function (file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var size = 192, c = document.createElement('canvas');
        c.width = c.height = size;
        var s = Math.min(img.width, img.height);
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        done(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = function () { done(''); };
      img.src = reader.result;
    };
    reader.onerror = function () { done(''); };
    reader.readAsDataURL(file);
  };
})(window.FIVE);
