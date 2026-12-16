/**
 * push.js — Avisos en este dispositivo (Web Push).
 *
 * El navegador no deja programar notificaciones locales con la app cerrada, así que los
 * avisos los envía el servidor (Edge Function «recordatorios» en Supabase, cada 5 min).
 * Aquí solo se pide permiso, se suscribe el dispositivo y se guarda la suscripción en la
 * tabla push_subs. Las horas de aviso viajan con el resto de datos (state.reminders).
 * Requiere haber iniciado sesión en la nube.
 */
(function (F) {
  var push = F.push = {
    status: 'unknown',   // unsupported | needs-login | denied | off | on | busy
    error: '',
    onChange: function () {}
  };

  push.supported = function () {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window &&
      location.protocol !== 'file:' && !!(F.CLOUD && F.CLOUD.vapid);
  };

  function set(st, err) { push.status = st; push.error = err || ''; push.onChange(); }

  function keyBytes(b64) {
    var s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - b64.length % 4) % 4));
    var out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  function registration() {
    return navigator.serviceWorker.getRegistration().then(function (r) {
      return r || navigator.serviceWorker.register('sw.js');
    }).then(function () { return navigator.serviceWorker.ready; });
  }

  function timeZone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (_) { return 'UTC'; }
  }

  /** Guarda (o actualiza) la suscripción de este dispositivo en la nube. */
  function save(sub) {
    var j = sub.toJSON();
    return F.cloud.api('/rest/v1/push_subs', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        endpoint: j.endpoint, user_id: F.cloud.userId(), p256dh: j.keys.p256dh, auth: j.keys.auth,
        tz: timeZone(), updated_at: new Date().toISOString()
      })
    });
  }

  /** Mira el estado real (permiso + suscripción) sin pedir nada. */
  push.refresh = function () {
    if (!push.supported()) return Promise.resolve(set('unsupported'));
    if (!F.cloud.hasSession()) return Promise.resolve(set('needs-login'));
    if (Notification.permission === 'denied') return Promise.resolve(set('denied'));
    return registration().then(function (reg) { return reg.pushManager.getSubscription(); })
      .then(function (sub) {
        if (!sub || Notification.permission !== 'granted') return set('off');
        set('on');
        return save(sub).catch(function () {}); // mantiene al día la zona horaria
      }, function () { set('off'); });
  };

  /** Pide permiso y suscribe este dispositivo. Debe llamarse desde un toque del usuario. */
  push.enable = function () {
    if (!push.supported()) return Promise.resolve(set('unsupported'));
    if (!F.cloud.hasSession()) return Promise.resolve(set('needs-login'));
    set('busy');
    return Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') return set(perm === 'denied' ? 'denied' : 'off');
      return registration().then(function (reg) {
        return reg.pushManager.getSubscription().then(function (sub) {
          return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(F.CLOUD.vapid) });
        });
      }).then(save).then(function () { set('on'); });
    }).catch(function (err) { set('off', 'No se pudieron activar: ' + (err && err.message || err)); });
  };

  /** Deja de recibir avisos en este dispositivo (las horas guardadas se conservan). */
  push.disable = function () {
    if (!push.supported()) return Promise.resolve();
    set('busy');
    return registration().then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      if (!sub) return;
      var endpoint = sub.endpoint;
      return F.cloud.api('/rest/v1/push_subs?endpoint=eq.' + encodeURIComponent(endpoint), { method: 'DELETE' })
        .catch(function () {})
        .then(function () { return sub.unsubscribe(); });
    }).then(function () { set('off'); }, function () { set('off'); });
  };

  /** Pide al servidor un aviso de prueba a los dispositivos de esta cuenta. Devuelve un texto para mostrar. */
  push.info = '';
  push.test = function () {
    return F.cloud.sync().then(function () {
      return F.cloud.api('/functions/v1/recordatorios', { method: 'POST', body: JSON.stringify({ test: true }) });
    }).then(function (r) {
      var d = r.data || {};
      if (!d.subs) return 'El servidor no encuentra este dispositivo. Desactiva y vuelve a activar los avisos.';
      if (!d.sent) return 'El servidor no pudo entregar el aviso (' + (d.errors || 'sin detalle') + ').';
      return 'Aviso enviado. Debería llegarte en unos segundos.';
    }, function (err) { return 'No se pudo pedir la prueba: ' + (err && err.message || err); });
  };

  F.cloud.beforeLogout = function () { return push.status === 'on' ? push.disable() : Promise.resolve(); };
})(window.FIVE);
