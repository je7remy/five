// recordatorios — Edge Function que envía los avisos de Constante.
//
// La llama pg_cron cada 5 minutos (ver supabase/push.sql). Las reglas (ventana de horas, zona
// horaria, mensaje, reclamación sin duplicados y reintentos limitados) están en logic.ts, que se
// prueba sin red con `node tests/run.js`.
//
// Las claves VAPID y el secreto del cron están en Vault y se leen con la función SQL
// recordatorios_config(), que solo puede ejecutar la clave de servicio (ver supabase/push.sql).
// SUPABASE_URL y la clave secreta los pone Supabase.

import { sendPush, type Vapid } from './webpush.ts';
import { processSub, type Row, type State, type Deps } from './logic.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SERVICE = (() => {
  try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default; if (k) return k as string; } catch { /* sin claves nuevas */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
})();
const SUBJECT = 'https://je7remy.github.io/five/';
const COLS = 'endpoint,user_id,p256dh,auth,tz,last_run,fails';

function rest(path: string, init: RequestInit = {}) {
  return fetch(URL_ + '/rest/v1/' + path, {
    ...init,
    headers: { ...auth(), 'Content-Type': 'application/json', ...(init.headers || {}) }
  });
}

/** Las claves nuevas (sb_secret_…) van solo en `apikey`; las antiguas (JWT) también como Bearer. */
function auth(): Record<string, string> {
  return SERVICE.startsWith('sb_') ? { apikey: SERVICE } : { apikey: SERVICE, Authorization: 'Bearer ' + SERVICE };
}

let config: { vapid: Vapid; cron: string } | null = null;
async function getConfig() {
  if (config) return config;
  const res = await rest('rpc/recordatorios_config', { method: 'POST', body: '{}' });
  if (!res.ok) throw new Error('config ' + res.status);
  const c = await res.json();
  config = { vapid: { publicKey: c.vapid_public, privateKey: c.vapid_private, subject: SUBJECT }, cron: c.cron_secret };
  return config;
}

/** Comparación en tiempo constante del secreto del cron. */
function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function deps(vapid: Vapid): Deps {
  return {
    send: (sub, msg) => sendPush(sub, msg, vapid, 3600, msg.tag),
    // PATCH condicional: solo si last_run sigue igual (o sigue vacío). return=representation dice si cambió.
    update: async (endpoint, expect, set) => {
      const cond = expect === null ? 'last_run=is.null' : 'last_run=eq.' + encodeURIComponent(expect);
      const res = await rest('push_subs?endpoint=eq.' + encodeURIComponent(endpoint) + '&' + cond + '&select=endpoint', {
        method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(set)
      });
      if (!res.ok) { console.error('push_subs patch', res.status, await res.text()); return false; }
      const rows = await res.json();
      return Array.isArray(rows) && rows.length > 0;
    },
    remove: async (endpoint) => { await rest('push_subs?endpoint=eq.' + encodeURIComponent(endpoint), { method: 'DELETE' }); },
    log: (...a) => console.error(...a)
  };
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

/** Aviso de prueba: lo pide la propia persona desde la app, con su sesión. Solo a sus dispositivos. */
async function testPush(req: Request, cfg: { vapid: Vapid }) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return Response.json({ error: 'sin sesión' }, { status: 401, headers: CORS });
  const who = await fetch(URL_ + '/auth/v1/user', { headers: { apikey: SERVICE, Authorization: 'Bearer ' + token } });
  if (!who.ok) return Response.json({ error: 'sesión no válida' }, { status: 401, headers: CORS });
  const user = await who.json();
  const res = await rest('push_subs?select=' + COLS + '&user_id=eq.' + encodeURIComponent(user.id));
  if (!res.ok) return Response.json({ error: 'push_subs ' + res.status }, { status: 500, headers: CORS });
  const subs: Row[] = await res.json();
  let sent = 0;
  const errors: string[] = [];
  for (const sub of subs.slice(0, 10)) {
    try {
      const status = await sendPush(sub, { title: 'Constante', body: 'Aviso de prueba: así te llegarán los recordatorios.', tag: 'constante-prueba' }, cfg.vapid, 600, 'constante-prueba');
      if (status === 404 || status === 410) {
        await rest('push_subs?endpoint=eq.' + encodeURIComponent(sub.endpoint), { method: 'DELETE' });
        errors.push('suscripción caducada');
      } else if (status < 300) sent++;
      else errors.push('servicio push ' + status);
    } catch (e) { errors.push(String(e)); }
  }
  console.log('test', subs.length, sent, errors.join('; '));
  return Response.json({ subs: subs.length, sent, errors: errors.join('; ') }, { headers: CORS });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const cfg = await getConfig();
  const given = req.headers.get('x-cron-secret') || '';
  if (!given) {
    let body: { test?: boolean } = {};
    try { body = await req.json(); } catch { /* sin cuerpo */ }
    if (body.test) return testPush(req, cfg);
  }
  if (!cfg.cron || !sameSecret(given, cfg.cron)) return new Response('no', { status: 401, headers: CORS });

  const now = Date.now();
  const subsRes = await rest('push_subs?select=' + COLS);
  const subs: Row[] = await subsRes.json();
  // Un error (p. ej. sin permiso) no debe parecer «no hay dispositivos».
  if (!subsRes.ok || !Array.isArray(subs)) {
    console.error('push_subs', subsRes.status, JSON.stringify(subs));
    return Response.json({ error: 'push_subs ' + subsRes.status }, { status: 500 });
  }
  if (!subs.length) return Response.json({ subs: 0 });

  const users = Array.from(new Set(subs.map((r) => r.user_id)));
  const statesRes = await rest('five_state?select=user_id,data&user_id=in.(' + users.join(',') + ')');
  const states: { user_id: string; data: State }[] = await statesRes.json();
  // Sin los datos no se sabe qué está hecho: mejor no tocar nada y reintentar en la siguiente ejecución.
  if (!statesRes.ok || !Array.isArray(states)) {
    console.error('five_state', statesRes.status, JSON.stringify(states));
    return Response.json({ error: 'five_state ' + statesRes.status }, { status: 500 });
  }
  const byUser = new Map(states.map((r) => [r.user_id, r.data]));

  const d = deps(cfg.vapid);
  const count: Record<string, number> = {};
  for (const sub of subs) {
    let r: string;
    try { r = await processSub(sub, byUser.get(sub.user_id), now, d); } catch (e) { r = 'error'; console.error('sub', String(e)); }
    count[r] = (count[r] || 0) + 1;
  }
  return Response.json({ subs: subs.length, ...count });
});
