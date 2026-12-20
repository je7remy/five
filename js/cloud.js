/**
 * cloud.js — Copia en la nube con Supabase, sin librerías (solo fetch).
 *
 * El dispositivo sigue siendo la fuente principal: todo se guarda primero en
 * localStorage y la app funciona sin conexión. Tras cada cambio se hace
 * "traer → fusionar → subir", de modo que varios dispositivos convergen.
 *
 * Acceso: enlace enviado al correo o «Continuar con Google» (sin contraseñas).
 * Supabase une las dos formas si el correo es el mismo (vinculación automática de
 * identidades), así que entrar con Google con el mismo Gmail abre la misma cuenta.
 * La sesión se guarda en localStorage ('five.session').
 */
(function (F) {
  var SESSION_KEY = 'five.session';
  var cfg = F.CLOUD || {};
  var base = (cfg.url || '').replace(/\/+$/, '');

  var cloud = F.cloud = {
    status: 'off',      // off | out | code | busy | ok | error | offline
    email: '',
    lastSync: 0,
    timeout: 20000,     // ms; una petición colgada no debe bloquear las sincronizaciones siguientes
    codeSent: false,
    error: '',
    onChange: function () {},
    onRemote: function () {}
  };

  cloud.enabled = function () { return !!(base && cfg.key); };
  cloud.hasSession = function () { return !!readSession(); };

  // ── Sesión ────────────────────────────────────────────────
  function readSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (_) { return null; }
  }
  function writeSession(s) {
    try {
      if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY);
    } catch (_) {}
  }
  function decodeJwt(token) {
    try {
      var p = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(decodeURIComponent(escape(atob(p))));
    } catch (_) { return {}; }
  }
  function sessionFrom(t) {
    var claims = decodeJwt(t.access_token);
    return {
      access_token: t.access_token,
      refresh_token: t.refresh_token,
      expires_at: claims.exp ? claims.exp * 1000 : Date.now() + (+t.expires_in || 3600) * 1000,
      user_id: claims.sub,
      email: claims.email || ''
    };
  }

  function set(status, extra) {
    cloud.status = status;
    if (extra && 'error' in extra) cloud.error = extra.error; else if (status !== 'error') cloud.error = '';
    cloud.onChange();
  }

  // ── Peticiones ────────────────────────────────────────────

  function request(path, opts, token) {
    opts = opts || {};
    var headers = { apikey: cfg.key, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    for (var h in opts.headers || {}) headers[h] = opts.headers[h];
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, cloud.timeout) : null;
    return fetch(base + path, { method: opts.method || 'GET', headers: headers, body: opts.body, signal: ctrl ? ctrl.signal : undefined })
      .then(function (res) {
        clearTimeout(timer);
        return res.text().then(function (text) {
          var data = null;
          try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
          if (!res.ok) {
            var msg = (data && (data.msg || data.message || data.error_description || data.error)) || ('Error ' + res.status);
            var err = new Error(msg); err.status = res.status; throw err;
          }
          return data;
        });
      }, function (err) {
        clearTimeout(timer);
        if (err && err.name === 'AbortError') throw new Error('La nube no respondió a tiempo');
        throw err;
      });
  }

  /**
   * Devuelve un token válido, renovándolo si está por caducar. Si ya hay una renovación en
   * marcha se reutiliza: dos renovaciones a la vez gastarían el mismo token de refresco y
   * la segunda podría cerrar la sesión.
   */
  var refreshing = null;
  function validToken(force) {
    var s = readSession();
    if (!s) return Promise.reject(new Error('Sin sesión'));
    if (!force && s.expires_at - Date.now() > 60000) return Promise.resolve(s);
    if (refreshing) return refreshing;
    refreshing = request('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', body: JSON.stringify({ refresh_token: s.refresh_token })
    }).then(function (t) {
      var ns = sessionFrom(t);
      writeSession(ns);
      return ns;
    }, function (err) {
      if (err.status === 400 || err.status === 401) { writeSession(null); set('out'); }
      throw err;
    }).then(function (ns) { refreshing = null; return ns; }, function (err) { refreshing = null; throw err; });
    return refreshing;
  }

  /** Petición a la API con la sesión del usuario (para otros módulos, como los avisos). */
  cloud.api = function (path, opts) {
    return withSession(function (s) { return request(path, opts, s.access_token).then(function (d) { return { data: d, session: s }; }); });
  };

  /**
   * Ejecuta `fn(sesión)`. Si el servidor rechaza el token (401: reloj del dispositivo desajustado
   * o token revocado aunque aún no «caducara»), lo renueva una vez y repite.
   */
  function withSession(fn) {
    return validToken().then(function (s) {
      return fn(s).catch(function (err) {
        if (!err || err.status !== 401) throw err;
        return validToken(true).then(fn);
      });
    });
  }
  cloud.userId = function () { var s = readSession(); return s ? s.user_id : null; };
  cloud.beforeLogout = function () { return Promise.resolve(); };

  // ── Acceso por correo ─────────────────────────────────────
  cloud.sendCode = function (email) {
    cloud.email = email;
    set('busy');
    var redirect = location.origin + location.pathname;
    return request('/auth/v1/otp?redirect_to=' + encodeURIComponent(redirect), {
      method: 'POST', body: JSON.stringify({ email: email, create_user: true })
    }).then(function () { cloud.codeSent = true; set('code'); }, function (err) { set('out', { error: err.message }); });
  };

  cloud.verifyCode = function (code) {
    set('busy');
    return request('/auth/v1/verify', {
      method: 'POST', body: JSON.stringify({ type: 'email', email: cloud.email, token: code })
    }).then(function (t) {
      writeSession(sessionFrom(t));
      cloud.codeSent = false;
      return cloud.sync();
    }, function (err) { set('code', { error: err.message }); });
  };

  // ── Acceso con Google ─────────────────────────────────────
  /** Proveedores activos en Supabase (se consulta al arrancar; el botón solo sale si Google está activo). */
  cloud.providers = {};
  function loadProviders() {
    return request('/auth/v1/settings').then(function (st) {
      var ext = (st && st.external) || {};
      cloud.providers = { google: !!ext.google };
      cloud.onChange();
    }, function () {});
  }

  /** Dirección a la que se envía al usuario: Supabase lo pasa a Google y lo devuelve aquí con la sesión. */
  cloud.googleUrl = function () {
    var redirect = location.origin + location.pathname;
    return base + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(redirect);
  };
  cloud.signInWithGoogle = function () {
    set('busy');
    location.assign(cloud.googleUrl());
  };

  function parseParams(str) {
    var p = {};
    (str || '').split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('=');
      if (i < 0) return;
      try { p[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); } catch (_) {}
    });
    return p;
  }

  /**
   * Al volver del enlace del correo o de Google, los tokens llegan en el fragmento (#).
   * Si algo falló (p. ej. se canceló en Google), llega `error` en el fragmento o en la
   * consulta (?): se devuelve un mensaje para mostrarlo.
   */
  function takeSessionFromUrl() {
    var p = parseParams(location.hash.slice(1)), q = parseParams(location.search.slice(1));
    var err = p.error || q.error, desc = (p.error_description || q.error_description || '').replace(/\+/g, ' ');
    if (p.access_token && p.refresh_token) {
      writeSession(sessionFrom(p));
      history.replaceState(null, '', location.pathname + location.search);
      return '';
    }
    if (!err) return '';
    history.replaceState(null, '', location.pathname);
    if (err === 'access_denied' && !/email/i.test(desc)) return 'Se canceló el acceso.';
    return 'No se pudo entrar' + (desc ? ': ' + desc : '.');
  }

  cloud.logout = function () {
    // Primero se da de baja este dispositivo de los avisos (necesita la sesión).
    return cloud.beforeLogout().catch(function () {}).then(logoutNow);
  };

  function logoutNow() {
    var s = readSession();
    writeSession(null);
    writeSeen(null);
    cloud.codeSent = false;
    cloud.lastSync = 0;
    set('out');
    if (s) request('/auth/v1/logout', { method: 'POST' }, s.access_token).catch(function () {});
  }

  // ── Sincronización ────────────────────────────────────────
  var running = null, again = false, timer = null;

  /**
   * Lo que este dispositivo sabe de la copia en la nube ('five.cloudSeen'):
   * { uid, at: updated_at de la última versión vista o subida, sum: huella de lo último subido,
   *   n: días con sello (`stamps`) que tenía el estado entonces }.
   * Sirve para no descargar el historial entero en cada toque (la transferencia es el límite
   * que antes se alcanza en el plan gratis): primero se pregunta solo la fecha de la copia,
   * y el historial se descarga únicamente si otro dispositivo lo cambió.
   */
  var SEEN_KEY = 'five.cloudSeen';
  function readSeen(uid) {
    try {
      var m = JSON.parse(localStorage.getItem(SEEN_KEY) || 'null');
      return m && m.uid === uid ? m : { uid: uid, at: null, sum: '' };
    } catch (_) { return { uid: uid, at: null, sum: '' }; }
  }
  function writeSeen(m) {
    try { if (m) localStorage.setItem(SEEN_KEY, JSON.stringify(m)); else localStorage.removeItem(SEEN_KEY); } catch (_) {}
  }
  /** Días con sello de un estado: nunca bajan (la fusión los une), salvo si los datos se reinician. */
  function sizeOf(st) { return st && st.stamps ? Object.keys(st.stamps).length : 0; }
  /** La app lo sustituye: prepara los datos locales para la cuenta `uid` (lanza un error si no puede). */
  cloud.onAccount = function () {};
  /** La app lo sustituye por el tamaño de su estado actual. */
  cloud.localSize = function () { return Infinity; };
  function sameTime(a, b) { return !!a && !!b && Date.parse(a) === Date.parse(b); }
  /** Huella corta del estado, para saber si hay algo nuevo que subir. */
  function checksum(obj) {
    var str = JSON.stringify(obj), h1 = 5381, h2 = 52711;
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      h1 = (h1 * 33) ^ c; h2 = (h2 * 33) ^ c;
    }
    return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36) + str.length.toString(36);
  }

  /**
   * Una ronda de sincronización:
   *  1. Pide solo la fecha de la copia en la nube (pocos bytes).
   *  2. Si cambió desde la última vez, descarga el historial y lo fusiona; si no, la copia
   *     local ya lo contiene todo.
   *  3. Si el resultado difiere de lo último subido, lo sube con una condición: que la nube
   *     siga en la versión que se fusionó. Si otro dispositivo subió entre medias, se repite.
   */
  function syncOnce(s, seen, attempt) {
    var path = '/rest/v1/five_state?user_id=eq.' + encodeURIComponent(s.user_id);
    return request(path + '&select=updated_at', {}, s.access_token).then(function (rows) {
      var head = rows && rows[0];
      // Saltarse la descarga solo es seguro si este dispositivo aún tiene todo lo que vio. Si sus datos
      // se reiniciaron (p. ej. 'five.v1' ilegible) tiene menos días con sello: entonces se descarga
      // siempre, para no subir un estado vacío encima de la nube.
      if (head && sameTime(head.updated_at, seen.at) && cloud.localSize() >= (seen.n || 0)) return { at: head.updated_at, remote: null };
      if (!head) return { at: null, remote: null };
      return request(path + '&select=data,updated_at', {}, s.access_token).then(function (full) {
        var row = full && full[0];
        return { at: row ? row.updated_at : null, remote: row ? row.data : null };
      });
    }).then(function (r) {
      var merged = cloud.onRemote(r.remote); // la app fusiona y guarda; devuelve el estado final
      var sum = checksum(merged), n = sizeOf(merged);
      if (r.at && sum === seen.sum) { seen.at = r.at; seen.n = n; return seen; } // nada nuevo que subir
      var now = new Date().toISOString();
      var body = JSON.stringify({ user_id: s.user_id, data: merged, updated_at: now });
      var up = r.at
        // Actualiza solo si la nube sigue en la versión fusionada; devuelve las filas tocadas.
        ? request(path + '&updated_at=eq.' + encodeURIComponent(r.at) + '&select=updated_at', {
            method: 'PATCH', headers: { Prefer: 'return=representation' }, body: body
          }, s.access_token)
        // Primera copia: se crea sin pisar nada. Si otro dispositivo la creó entre medias, no se
        // inserta nada (lista vacía) y se repite la ronda, que ya fusiona con la suya.
        : request('/rest/v1/five_state?select=updated_at', {
            method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: body
          }, s.access_token);
      return up.then(function (done) {
        if (done && done.length) { seen.at = done[0].updated_at || now; seen.sum = sum; seen.n = n; return seen; }
        // Otro dispositivo subió entre medias: se vuelve a fusionar con su versión.
        if (attempt >= 3) throw new Error('La nube cambió varias veces seguidas; reintentando más tarde');
        return syncOnce(s, seen, attempt + 1);
      });
    });
  }

  cloud.sync = function () {
    if (!cloud.enabled() || !readSession()) return Promise.resolve();
    if (running) { again = true; return running; }
    if (!navigator.onLine) { set('offline'); return Promise.resolve(); }
    set('busy');
    running = withSession(function (s) {
      cloud.email = s.email || cloud.email;
      cloud.onAccount(s.user_id); // separa los datos de otra cuenta antes de fusionar nada
      return syncOnce(s, readSeen(s.user_id), 1).then(writeSeen);
    }).then(function () {
      cloud.lastSync = Date.now();
      set('ok');
    }, function (err) {
      if (cloud.status !== 'out') set(navigator.onLine ? 'error' : 'offline', { error: err.message });
    }).then(function () {
      running = null;
      if (again) { again = false; return cloud.sync(); }
    });
    return running;
  };

  /** Sube los cambios poco después de cada modificación (agrupa toques seguidos). */
  cloud.schedule = function () {
    if (!cloud.enabled() || !readSession()) return;
    clearTimeout(timer);
    timer = setTimeout(cloud.sync, 1500);
  };

  cloud.start = function () {
    if (!cloud.enabled()) { set('off'); return; }
    var urlError = takeSessionFromUrl();
    loadProviders();
    window.addEventListener('online', function () { cloud.sync(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) cloud.sync(); });
    var s = readSession();
    if (!s) { set('out', urlError ? { error: urlError } : null); return; }
    cloud.email = s.email || '';
    cloud.sync();
  };
})(window.FIVE);
