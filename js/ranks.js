/**
 * ranks.js — Rangos, títulos e historial de niveles.
 *
 * Todo se deriva de la XP (que sale del historial, ver xp.js): no hay datos nuevos salvo el
 * título que la persona elige mostrar (`profile.title`). Nadie baja de rango por comprar: el
 * nivel usa la XP total, no el saldo.
 */
(function (F) {
  /**
   * Rangos por nivel. `title`: título que se desbloquea al llegar y se puede mostrar en el perfil.
   * `glyph`: emblema (trazos SVG en un cuadro de 24×24).
   */
  F.RANKS = [
    { id: 'semilla', name: 'Semilla', from: 1,  color: '#b8c4a8', title: 'Primer paso',
      text: 'Todo empieza aquí: una acción, un día.',
      glyph: '<path d="M12 20c-4 0-6-3-6-6 0-4 3-8 6-10 3 2 6 6 6 10 0 3-2 6-6 6z"/><path d="M12 20v-8"/>' },
    { id: 'brote',   name: 'Brote',   from: 5,  color: '#6fcf97', title: 'En crecimiento',
      text: 'Lo que riegas a diario empieza a asomar.',
      glyph: '<path d="M12 21v-9"/><path d="M12 12c0-4-3-6-7-6 0 4 3 6 7 6z"/><path d="M12 14c0-4 3-6 7-6 0 4-3 6-7 6z"/>' },
    { id: 'raiz',    name: 'Raíz',    from: 10, color: '#d4915c', title: 'Con raíces',
      text: 'Lo que no se ve es lo que sostiene.',
      glyph: '<path d="M12 3v9"/><path d="M12 12c-2 2-5 3-7 7"/><path d="M12 12c2 2 5 3 7 7"/><path d="M12 12v9"/><path d="M4 8h16"/>' },
    { id: 'roble',   name: 'Roble',   from: 20, color: '#c9a66b', title: 'Tronco firme',
      text: 'Meses de constancia: ya no te mueve cualquier viento.',
      glyph: '<circle cx="12" cy="9" r="6"/><path d="M12 15v6"/><path d="M9 21h6"/><path d="M12 15l-3-3M12 15l3-2"/>' },
    { id: 'cumbre',  name: 'Cumbre',  from: 30, color: '#8fb3e8', title: 'Mirada de cumbre',
      text: 'Un año de pasos pequeños se ve desde arriba.',
      glyph: '<path d="M3 20l6-11 4 6 2-3 6 8z"/><path d="M9 9l1.6 3"/>' },
    { id: 'faro',    name: 'Faro',    from: 50, color: '#f2d16b', title: 'Luz para otros',
      text: 'Tu constancia ya ilumina a quien te ve.',
      glyph: '<path d="M10 21l1-12h2l1 12z"/><path d="M9 9h6"/><path d="M12 9V6"/><path d="M5 5l3 2M19 5l-3 2M4 10h3M17 10h3"/>' }
  ];

  F.rankOf = function (level) {
    var r = F.RANKS[0];
    for (var i = 0; i < F.RANKS.length; i++) if (level >= F.RANKS[i].from) r = F.RANKS[i];
    return r;
  };

  F.nextRank = function (level) {
    for (var i = 0; i < F.RANKS.length; i++) if (F.RANKS[i].from > level) return F.RANKS[i];
    return null;
  };

  /** XP total necesaria para llegar a un nivel (inversa de F.levelInfo). */
  F.xpForLevel = function (level) {
    var xp = 0;
    for (var n = 1; n < level; n++) xp += 100 + 50 * (n - 1);
    return xp;
  };

  F.rankGlyph = function (rank, cls) {
    return '<svg class="rk-glyph' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" style="--rk:' + rank.color + '">' + rank.glyph + '</svg>';
  };

  /**
   * Fecha en que se alcanzó cada nivel, recorriendo la XP día a día (xpByDay).
   * Devuelve [{ level, date }] desde el nivel 2. Si luego se desmarcaron días, un nivel puede
   * haberse alcanzado más tarde de lo que se vivió: el historial refleja los datos actuales.
   */
  F.levelHistory = function (state) {
    var by = F.xpByDay(state), keys = Object.keys(by).sort(), xp = 0, level = 1, out = [];
    keys.forEach(function (k) {
      xp += by[k];
      var now = F.levelInfo(xp).level;
      while (level < now) { level++; out.push({ level: level, date: k }); }
    });
    return out;
  };

  /** Rangos alcanzados con su fecha (el primero, Semilla, desde el primer día con XP). */
  F.rankHistory = function (state) {
    var hist = F.levelHistory(state), first = Object.keys(F.xpByDay(state)).sort()[0];
    return F.RANKS.map(function (r) {
      if (r.from === 1) return first ? { rank: r, date: first } : null;
      var h = hist.filter(function (x) { return x.level === r.from; })[0];
      return h ? { rank: r, date: h.date } : null;
    }).filter(Boolean);
  };

  // ── Títulos ───────────────────────────────────────────────
  /**
   * Títulos que se pueden mostrar: el de cada rango alcanzado y los títulos especiales que se
   * poseen (tienda o logros). Un título especial lleva el emblema del rango actual en su color.
   */
  F.titlesFor = function (state) {
    var level = F.levelInfo(state.xp).level, cur = F.rankOf(level);
    var ranks = F.RANKS.filter(function (r) { return level >= r.from; })
      .map(function (r) { return { id: 'rank:' + r.id, name: r.title, rank: r }; });
    var stats = null;
    var items = F.CATALOG.filter(function (it) {
      if (it.kind !== 'title') return false;
      if (state.purchases[it.id] || (state.earned && state.earned[it.id])) return true;
      return it.price === 0 && F.owns(state, it, stats || (stats = F.progressStats(state)));
    }).map(function (it) {
      return { id: it.id, name: it.name, rank: { color: it.color, glyph: cur.glyph, name: cur.name } };
    });
    return ranks.concat(items);
  };

  /** Título que se muestra: el elegido si sigue desbloqueado; si no, el del rango actual. */
  F.currentTitle = function (state) {
    var all = F.titlesFor(state), id = state.profile.title;
    var t = all.filter(function (x) { return x.id === id; })[0];
    if (t) return t;
    var ranks = all.filter(function (x) { return x.id.indexOf('rank:') === 0; });
    return ranks[ranks.length - 1];
  };

  F.setTitle = function (state, id) {
    if (!F.titlesFor(state).some(function (t) { return t.id === id; })) return false;
    return F.setProfileField(state, 'title', id);
  };

  // ── Siguiente desbloqueo ──────────────────────────────────
  /**
   * Lo próximo que trae subir de nivel: el siguiente rango y los objetos de la tienda que piden
   * nivel. Devuelve [{ level, text }] ordenado, como mucho `max` entradas.
   */
  F.nextUnlocks = function (state, max) {
    var level = F.levelInfo(state.xp).level, out = [];
    var nr = F.nextRank(level);
    if (nr) out.push({ level: nr.from, text: 'Rango ' + nr.name + ' y el título «' + nr.title + '»' });
    F.CATALOG.forEach(function (it) {
      if (it.need && it.need.level > level) {
        var what = { frame: 'el marco', banner: 'el banner', badge: 'la insignia', sticker: 'el sticker', aura: 'la maestría' }[it.kind] || '';
        out.push({ level: it.need.level, text: (it.price ? 'Se puede comprar ' : 'Ganas ') + what + ' «' + it.name + '»' });
      }
    });
    out.sort(function (a, b) { return a.level - b.level; });
    return out.slice(0, max || 3);
  };
})(window.FIVE);
