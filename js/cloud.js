/**
 * cloud.js — Copia en la nube con Supabase, sin librerías (solo fetch).
 *
 * El dispositivo sigue siendo la fuente principal: todo se guarda primero en
 * localStorage y la app funciona sin conexión. Tras cada cambio se hace
 * "traer → fusionar → subir", de modo que varios dispositivos convergen.
 *
 * Acceso: código o enlace enviado al correo (sin contraseñas).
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
    return fetch(base + path, { method: opts.method || 'GET', headers: headers, body: opts.body })
      .then(function (res) {
        return res.text().then(function (text) {
          var data = null;
          try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
          if (!res.ok) {
            var msg = (data && (data.msg || data.message || data.error_description || data.error)) || ('Error ' + res.status);
            var err = new Error(msg); err.status = res.status; throw err;
          }
          return data;
        });
      });
  }

  /**
   * Devuelve un token válido, renovándolo si está por caducar. Si ya hay una renovación en
   * marcha se reutiliza: dos renovaciones a la vez gastarían el mismo token de refresco y
   * la segunda podría cerrar la sesión.
   */
  var refreshing = null;
  function validToken() {
    var s = readSession();
    if (!s) return Promise.reject(new Error('Sin sesión'));
    if (s.expires_at - Date.now() > 60000) return Promise.resolve(s);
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
    return validToken().then(function (s) { return request(path, opts, s.access_token).then(function (d) { return { data: d, session: s }; }); });
  };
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

  /** Si se abrió el enlace del correo, los tokens llegan en el fragmento (#). */
  function takeSessionFromUrl() {
    if (!/access_token=/.test(location.hash)) return;
    var p = {};
    location.hash.slice(1).split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      p[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
    });
    if (p.access_token && p.refresh_token) writeSession(sessionFrom(p));
    history.replaceState(null, '', location.pathname + location.search);
  }

  cloud.logout = function () {
    // Primero se da de baja este dispositivo de los avisos (necesita la sesión).
    return cloud.beforeLogout().catch(function () {}).then(logoutNow);
  };

  function logoutNow() {
    var s = readSession();
    writeSession(null);
    cloud.codeSent = false;
    cloud.lastSync = 0;
    set('out');
    if (s) request('/auth/v1/logout', { method: 'POST' }, s.access_token).catch(function () {});
  }

  // ── Sincronización ────────────────────────────────────────
  var running = null, again = false, timer = null;

  cloud.sync = function () {
    if (!cloud.enabled() || !readSession()) return Promise.resolve();
    if (running) { again = true; return running; }
    if (!navigator.onLine) { set('offline'); return Promise.resolve(); }
    set('busy');
    running = validToken().then(function (s) {
      cloud.email = s.email || cloud.email;
      return request('/rest/v1/five_state?select=data&user_id=eq.' + encodeURIComponent(s.user_id), {}, s.access_token)
        .then(function (rows) {
          var remote = rows && rows[0] && rows[0].data;
          var merged = cloud.onRemote(remote || null); // la app fusiona y guarda; devuelve el estado final
          return request('/rest/v1/five_state', {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
            body: JSON.stringify({ user_id: s.user_id, data: merged, updated_at: new Date().toISOString() })
          }, s.access_token);
        });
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
    takeSessionFromUrl();
    window.addEventListener('online', function () { cloud.sync(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) cloud.sync(); });
    var s = readSession();
    if (!s) { set('out'); return; }
    cloud.email = s.email || '';
    cloud.sync();
  };
})(window.FIVE);
