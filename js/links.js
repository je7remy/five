/**
 * links.js — Tus redes en el perfil y el enlace «Acompañar» de cada hábito.
 *
 * Redes: profile.links = { <red>: 'usuario o enlace' }. Viajan con el perfil (gana el editado más
 * tarde, como el nombre o el lema). Son enlaces que la persona escribe: Constante no se conecta
 * a esas cuentas ni comprueba que sean suyas (Discord sí lo hace, con el inicio de sesión de
 * cada red; aquí no hay servidor ni permisos que pedir).
 *
 * Iconos: dibujos propios y genéricos (cámara, nota, etc.), no los logotipos de las marcas.
 * Los trazos son rutas SVG simples para poder dibujarlos también en la tarjeta para compartir.
 *
 * Acompañar: state.companions = { <idAcción>: { url, at } }. Un enlace (playlist, video,
 * podcast) que se abre al tocar ♪ en la tarjeta. Sin API: solo abre el enlace.
 */
(function (F) {
  var HANDLE = /^[A-Za-z0-9._-]{1,40}$/;

  /** Red → nombre, color de acento, icono (rutas de 24×24) y cómo se arma el enlace. */
  F.NETS = [
    { id: 'instagram', name: 'Instagram', color: '#f08fc0', hint: 'tu_usuario',
      icon: ['M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z', 'M12 10a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4z'],
      url: function (h) { return 'https://instagram.com/' + h; } },
    { id: 'tiktok', name: 'TikTok', color: '#e8ebf1', hint: 'tu_usuario',
      icon: ['M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5', 'M14 4c.4 2.6 2.2 4.3 5 4.6'],
      url: function (h) { return 'https://www.tiktok.com/@' + h; } },
    { id: 'youtube', name: 'YouTube', color: '#ec6a5c', hint: 'tu_canal',
      icon: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z', 'M10 8.8v6.4l5.2-3.2z'],
      url: function (h) { return 'https://youtube.com/@' + h; } },
    { id: 'x', name: 'X', color: '#c9ced8', hint: 'tu_usuario',
      icon: ['M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z', 'M15.5 9v4.2c0 1.6 1 2.6 2.3 2.6S20 14.7 20 12a8 8 0 1 0-3.2 6.4'],
      url: function (h) { return 'https://x.com/' + h; } },
    { id: 'whatsapp', name: 'WhatsApp', color: '#58cf98', hint: 'enlace de tu canal o wa.me/…',
      icon: ['M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-4 3v-3H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M8 10h8', 'M8 13h5'],
      url: null },
    { id: 'spotify', name: 'Spotify', color: '#58cf98', hint: 'enlace a tu perfil o playlist',
      icon: ['M4 14v-2a8 8 0 0 1 16 0v2', 'M4 14h3v6H5a1 1 0 0 1-1-1z', 'M20 14h-3v6h2a1 1 0 0 0 1-1z'],
      url: null },
    { id: 'strava', name: 'Strava', color: '#f2994a', hint: 'enlace a tu perfil',
      icon: ['M3 19l6-11 4 7 2.5-4L21 19z', 'M9 8l1.6 3'],
      url: null },
    { id: 'github', name: 'GitHub', color: '#9a88f2', hint: 'tu_usuario',
      icon: ['M8.5 8L4.5 12l4 4', 'M15.5 8l4 4-4 4', 'M13.5 6l-3 12'],
      url: function (h) { return 'https://github.com/' + h; } },
    { id: 'discord', name: 'Discord', color: '#8f9bf2', hint: 'tu_usuario (se copia al tocarlo)',
      icon: ['M7 8h10a4 4 0 0 1 4 4v1.5a3 3 0 0 1-5.4 1.8L14.5 14h-5l-1.1 1.3A3 3 0 0 1 3 13.5V12a4 4 0 0 1 4-4z', 'M7.5 10.5v3', 'M6 12h3', 'M15.5 11.5h.01', 'M17.5 12.5h.01'],
      url: false },
    { id: 'web', name: 'Web', color: '#4fb0e6', hint: 'https://…',
      icon: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z', 'M3.5 12h17', 'M12 3.5c2.4 2.3 3.5 5.2 3.5 8.5s-1.1 6.2-3.5 8.5c-2.4-2.3-3.5-5.2-3.5-8.5S9.6 5.8 12 3.5z'],
      url: null }
  ];
  F.MAX_LINKS_SHOWN = 6;

  F.net = function (id) {
    for (var i = 0; i < F.NETS.length; i++) if (F.NETS[i].id === id) return F.NETS[i];
    return null;
  };

  /** Solo enlaces https bien formados (nada de javascript: ni similares). */
  function safeUrl(v) {
    if (!/^https:\/\//i.test(v)) v = /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(v) ? 'https://' + v : '';
    if (!v) return '';
    try { var u = new URL(v); return u.protocol === 'https:' ? u.href : ''; } catch (_) { return ''; }
  }

  /**
   * Lo que escribió la persona → { text, url } para mostrar. url '' = no es un enlace (Discord).
   * Devuelve null si el valor no sirve para esa red.
   */
  F.linkInfo = function (netId, raw) {
    var n = F.net(netId), v = String(raw || '').trim();
    if (!n || !v) return null;
    var handle = v.replace(/^@/, '');
    if (n.url === false) return HANDLE.test(handle) ? { text: handle, url: '' } : null;
    if (typeof n.url === 'function' && HANDLE.test(handle)) return { text: '@' + handle, url: n.url(handle) };
    var url = safeUrl(v);
    if (!url) return null;
    var u = new URL(url), path = u.pathname.replace(/\/+$/, '').split('/').pop();
    var text = typeof n.url === 'function' && path ? '@' + path.replace(/^@/, '') : n.name;
    if (n.id === 'web') text = u.host.replace(/^www\./, '');
    return { text: text.slice(0, 28), url: url };
  };

  /** Redes rellenas y válidas, en el orden de F.NETS. */
  F.profileLinks = function (state) {
    var links = state.profile.links || {};
    return F.NETS.map(function (n) {
      var info = F.linkInfo(n.id, links[n.id]);
      return info ? { net: n, text: info.text, url: info.url } : null;
    }).filter(Boolean);
  };

  F.setLink = function (state, netId, raw) {
    var p = state.profile, v = String(raw || '').trim().slice(0, 200);
    if (!F.net(netId) || (p.links[netId] || '') === v) return false;
    if (v) p.links[netId] = v; else delete p.links[netId];
    p.at = Date.now();
    return true;
  };

  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  F.netIcon = function (n) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + n.icon.map(function (d) { return '<path d="' + d + '"/>'; }).join('') + '</svg>';
  };

  /** Fila de redes del perfil (enlaces que abren en otra pestaña; Discord copia el usuario). */
  F.linksHtml = function (state) {
    var list = F.profileLinks(state);
    if (!list.length) return '';
    return '<div class="nets">' + list.map(function (l) {
      var inner = F.netIcon(l.net) + '<span>' + esc(l.text) + '</span>';
      var attrs = ' class="net" style="--n:' + l.net.color + '" title="' + esc(l.net.name) + '"';
      return l.url
        ? '<a' + attrs + ' href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + inner + '</a>'
        : '<button type="button"' + attrs + ' data-copy="' + esc(l.text) + '">' + inner + '</button>';
    }).join('') + '</div>';
  };

  /** Campos para editar las redes (dentro de «Editar» del perfil). */
  F.linksEditorHtml = function (state) {
    var links = state.profile.links || {};
    return '<div class="nets-edit"><span class="ed-label">Tus redes <small>opcional · se ven en tu perfil y en lo que compartas</small></span>' +
      F.NETS.map(function (n) {
        var v = links[n.id] || '', bad = v && !F.linkInfo(n.id, v);
        return '<label class="net-field' + (bad ? ' bad' : '') + '" style="--n:' + n.color + '">' + F.netIcon(n) +
          '<span class="sr">' + n.name + '</span>' +
          '<input data-net="' + n.id + '" maxlength="200" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(v) +
            '" placeholder="' + esc(n.name + ' · ' + n.hint) + '"></label>';
      }).join('') +
      '<p class="ed-note">Son enlaces que escribes tú: Constante no entra en esas cuentas ni comprueba que sean tuyas. ' +
        'No pongas tu número de teléfono si no quieres que lo vea quien reciba tus imágenes.</p></div>';
  };

  // ── Acompañar ─────────────────────────────────────────────
  F.companionOf = function (state, actionId) {
    var c = state.companions[actionId];
    return c && c.url ? c.url : '';
  };

  /** Guarda el enlace (o lo borra si va vacío). Devuelve false si no cambió o no es un enlace válido. */
  F.setCompanion = function (state, actionId, raw) {
    var v = String(raw || '').trim(), url = v ? safeUrl(v) : '';
    if (v && !url) return false;
    if (F.companionOf(state, actionId) === url) return false;
    state.companions[actionId] = { url: url, at: Date.now() };
    return true;
  };

  F.isValidCompanion = function (raw) { var v = String(raw || '').trim(); return !v || !!safeUrl(v); };

  /** Nombre corto del servicio para el botón (por el dominio). */
  F.companionLabel = function (url) {
    var host = '';
    try { host = new URL(url).host.replace(/^www\./, ''); } catch (_) { return 'Abrir'; }
    var known = { 'open.spotify.com': 'Spotify', 'spotify.link': 'Spotify', 'youtube.com': 'YouTube', 'm.youtube.com': 'YouTube',
      'music.youtube.com': 'YouTube Music', 'youtu.be': 'YouTube', 'music.apple.com': 'Apple Music', 'podcasts.apple.com': 'Podcasts',
      'soundcloud.com': 'SoundCloud', 'deezer.com': 'Deezer', 'tidal.com': 'Tidal' };
    return known[host] || host;
  };
})(window.FIVE);
