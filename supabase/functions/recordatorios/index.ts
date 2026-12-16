// recordatorios — Edge Function que envía los avisos de Constante.
//
// La llama pg_cron cada 5 minutos (ver supabase/push.sql). Para cada dispositivo suscrito
// mira las horas de aviso del usuario (five_state.data.reminders) en la zona horaria de ese
// dispositivo y, si ha llegado una hora y la acción sigue sin completar hoy, envía un Web Push.
// No avisa de lo que ya está hecho.
//
// Las claves VAPID y el secreto del cron están en Vault y se leen con la función SQL
// recordatorios_config(), que solo puede ejecutar la clave de servicio (ver supabase/push.sql).
// SUPABASE_URL y la clave secreta los pone Supabase.

import { sendPush, type Vapid } from './webpush.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SERVICE = (() => {
  try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default; if (k) return k as string; } catch { /* sin claves nuevas */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
})();
const SUBJECT = 'https://je7remy.github.io/five/';
const MAX_WINDOW = 30 * 60 * 1000; // si el cron se retrasa, no se recuperan avisos de hace más de 30 min

const ORDER = ['orar', 'agua', 'ejercicio', 'hobby', 'quinta'];
const DEFAULT_NAME: Record<string, string> = {
  orar: 'Orar a Dios', agua: 'Beber agua', ejercicio: 'Hacer ejercicio', hobby: 'Trabajar en el hobby actual', quinta: 'Quinta acción'
};
const DEFAULT_GOAL: Record<string, number> = { agua: 8 };

type Row = { endpoint: string; user_id: string; p256dh: string; auth: string; tz: string; last_run: string | null };
// deno-lint-ignore no-explicit-any
type State = any;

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

/** 'YYYY-MM-DD HH:MM' de un instante en una zona horaria. */
function localStamp(ms: number, tz: string): string {
  const p: Record<string, string> = {};
  for (const x of new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date(ms))) p[x.type] = x.value;
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

function safeTz(tz: string): string {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return tz; } catch { return 'UTC'; }
}

function nameOf(s: State, id: string): string {
  const a = (s.actions || []).find((x: State) => x && x.id === id);
  const names = (a && a.names) || [];
  return (names.length && names[names.length - 1].name) || DEFAULT_NAME[id];
}

function goalOf(s: State, id: string): number {
  const g = s.goals && s.goals[id];
  return (g && g.n >= 1) ? g.n : (DEFAULT_GOAL[id] || 1);
}

/** Acciones con un aviso entre `from` (excluido) y `to` (incluido), aún sin completar ese día. */
function dueActions(s: State, from: string, to: string) {
  const items = (s.reminders && s.reminders.items) || {};
  const dates = Array.from(new Set([from.slice(0, 10), to.slice(0, 10)]));
  const due: { id: string; day: string }[] = [];
  for (const id of ORDER) {
    for (const t of items[id] || []) {
      for (const day of dates) {
        const at = day + ' ' + t;
        if (at > from && at <= to && !(s.days && s.days[day] && s.days[day][id])) due.push({ id, day });
      }
    }
  }
  return due.filter((d, i) => due.findIndex((x) => x.id === d.id) === i);
}

function message(s: State, due: { id: string; day: string }[]) {
  if (due.length === 1) {
    const { id, day } = due[0];
    const goal = goalOf(s, id);
    const n = (s.counts && s.counts[day] && s.counts[day][id]) || 0;
    const body = goal > 1 ? `Llevas ${Math.min(n, goal)} de ${goal}. Uno más.` : 'Aún te queda hoy. Márcala cuando la hagas.';
    return { title: nameOf(s, id), body, tag: 'constante-' + id };
  }
  return { title: 'Constante', body: 'Te quedan hoy: ' + due.map((d) => nameOf(s, d.id)).join(' · '), tag: 'constante-varias' };
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

/** Aviso de prueba: lo pide la propia persona desde la app, con su sesión. Solo a sus dispositivos. */
async function testPush(req: Request, cfg: { vapid: Vapid }) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const who = await fetch(URL_ + '/auth/v1/user', { headers: { apikey: SERVICE, Authorization: 'Bearer ' + token } });
  if (!who.ok) return Response.json({ error: 'sesión no válida' }, { status: 401, headers: CORS });
  const user = await who.json();
  const subs: Row[] = await (await rest('push_subs?select=endpoint,user_id,p256dh,auth,tz,last_run&user_id=eq.' + user.id)).json();
  let sent = 0;
  const errors: string[] = [];
  for (const sub of subs) {
    try {
      const status = await sendPush(sub, { title: 'Constante', body: 'Aviso de prueba: así te llegarán los recordatorios.', tag: 'constante-prueba' }, cfg.vapid);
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
  if (!cfg.cron || given !== cfg.cron) return new Response('no', { status: 401, headers: CORS });

  const now = Date.now();
  const subsRes = await rest('push_subs?select=endpoint,user_id,p256dh,auth,tz,last_run');
  const subs: Row[] = await subsRes.json();
  // Un error (p. ej. sin permiso) no debe parecer «no hay dispositivos».
  if (!subsRes.ok || !Array.isArray(subs)) {
    console.error('push_subs', subsRes.status, JSON.stringify(subs));
    return Response.json({ error: 'push_subs ' + subsRes.status }, { status: 500 });
  }
  if (!subs.length) return Response.json({ subs: 0 });

  const users = Array.from(new Set(subs.map((r) => r.user_id)));
  const states: { user_id: string; data: State }[] =
    await (await rest('five_state?select=user_id,data&user_id=in.(' + users.join(',') + ')')).json();
  const byUser = new Map(states.map((r) => [r.user_id, r.data]));

  let sent = 0, gone = 0;
  for (const sub of subs) {
    const s = byUser.get(sub.user_id);
    const last = sub.last_run ? Math.max(Date.parse(sub.last_run), now - MAX_WINDOW) : now - 5 * 60 * 1000;
    if (s) {
      const tz = safeTz(sub.tz);
      const due = dueActions(s, localStamp(last, tz), localStamp(now, tz));
      if (due.length) {
        try {
          const status = await sendPush(sub, message(s, due), cfg.vapid);
          if (status === 404 || status === 410) {
            gone++;
            await rest('push_subs?endpoint=eq.' + encodeURIComponent(sub.endpoint), { method: 'DELETE' });
            continue;
          }
          if (status < 300) sent++; else console.error('push', status, new URL(sub.endpoint).host);
        } catch (e) { console.error('push error', String(e)); }
      }
    }
    await rest('push_subs?endpoint=eq.' + encodeURIComponent(sub.endpoint), {
      method: 'PATCH', body: JSON.stringify({ last_run: new Date(now).toISOString() })
    });
  }
  return Response.json({ subs: subs.length, sent, gone });
});
