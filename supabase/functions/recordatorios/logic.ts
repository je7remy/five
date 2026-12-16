// logic.ts — Reglas de los avisos, sin Deno ni red: se prueban con `node tests/run.js`.
//
// Un dispositivo (fila de push_subs) tiene `last_run`: hasta cuándo se le han procesado los avisos.
// En cada ejecución (cada 5 min) se miran las horas de aviso entre `last_run` y ahora, en la zona
// horaria del dispositivo, y se envía un solo mensaje con lo que siga sin hacer hoy.
//
// Envío seguro, sin duplicados y con reintentos limitados:
//  1. Reclamar: antes de enviar se avanza `last_run` a ahora con una condición (que siga valiendo
//     lo que se leyó). Si otra ejecución simultánea ya lo reclamó, esta no envía nada.
//  2. Enviar.
//  3. Si el servicio Push falla de forma temporal (429, 5xx, red), se devuelve `last_run` a su valor
//     anterior y se suma un fallo: la siguiente ejecución vuelve a intentarlo con la misma ventana.
//     Tras MAX_TRIES intentos se da por perdido (se registra) y se sigue adelante.
//  4. Un error de la red puede ser ambiguo (el aviso pudo llegar). El reintento usa el mismo `Topic`
//     y la misma etiqueta (`tag`): el servicio Push sustituye el mensaje pendiente y el móvil
//     sustituye la notificación, así que un reintento no se ve como dos avisos.
//  5. 404/410: la suscripción ya no existe y se borra.

export const ORDER = ['orar', 'agua', 'ejercicio', 'hobby', 'quinta'];
const DEFAULT_NAME: Record<string, string> = {
  orar: 'Orar a Dios', agua: 'Beber agua', ejercicio: 'Hacer ejercicio', hobby: 'Trabajar en el hobby actual', quinta: 'Quinta acción'
};
const DEFAULT_GOAL: Record<string, number> = { agua: 8 };

/** Si el cron se retrasa, no se recuperan avisos de hace más de 30 min. */
export const MAX_WINDOW = 30 * 60 * 1000;
/** Intentos de un mismo aviso ante errores temporales (con el cron cada 5 min: unos 15 min). */
export const MAX_TRIES = 3;

export type Row = { endpoint: string; user_id: string; p256dh: string; auth: string; tz: string; last_run: string | null; fails?: number | null };
// deno-lint-ignore no-explicit-any
export type State = any;
export type Message = { title: string; body: string; tag: string };
export type Due = { id: string; day: string };

/** 'YYYY-MM-DD HH:MM' de un instante en una zona horaria. */
export function localStamp(ms: number, tz: string): string {
  const p: Record<string, string> = {};
  for (const x of new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date(ms))) p[x.type] = x.value;
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

export function safeTz(tz: string): string {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return tz; } catch { return 'UTC'; }
}

export function nameOf(s: State, id: string): string {
  const a = (s.actions || []).find((x: State) => x && x.id === id);
  const names = (a && Array.isArray(a.names) && a.names) || [];
  const n = names.length ? names[names.length - 1].name : '';
  return (typeof n === 'string' && n) || DEFAULT_NAME[id];
}

export function goalOf(s: State, id: string): number {
  const g = s.goals && s.goals[id];
  return (g && typeof g.n === 'number' && g.n >= 1) ? Math.min(20, Math.round(g.n)) : (DEFAULT_GOAL[id] || 1);
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Acciones con un aviso entre `from` (excluido) y `to` (incluido), aún sin completar ese día. */
export function dueActions(s: State, from: string, to: string): Due[] {
  const items = (s.reminders && s.reminders.items) || {};
  const dates = Array.from(new Set([from.slice(0, 10), to.slice(0, 10)]));
  const due: Due[] = [];
  for (const id of ORDER) {
    const times = Array.isArray(items[id]) ? items[id] : [];
    for (const t of times) {
      if (typeof t !== 'string' || !TIME.test(t)) continue;
      for (const day of dates) {
        const at = day + ' ' + t;
        if (at > from && at <= to && !(s.days && s.days[day] && s.days[day][id])) due.push({ id, day });
      }
    }
  }
  return due.filter((d, i) => due.findIndex((x) => x.id === d.id) === i);
}

export function message(s: State, due: Due[]): Message {
  if (due.length === 1) {
    const { id, day } = due[0];
    const goal = goalOf(s, id);
    const n = (s.counts && s.counts[day] && s.counts[day][id]) || 0;
    const body = goal > 1 ? `Llevas ${Math.min(n, goal)} de ${goal}. Uno más.` : 'Aún te queda hoy. Márcala cuando la hagas.';
    return { title: nameOf(s, id), body, tag: 'constante-' + id };
  }
  return { title: 'Constante', body: 'Te quedan hoy: ' + due.map((d) => nameOf(s, d.id)).join(' · '), tag: 'constante-varias' };
}

/** Ventana de esta ejecución para un dispositivo: [desde, hasta] en su hora local. */
export function windowFor(sub: Row, now: number): { start: number; from: string; to: string } {
  const tz = safeTz(sub.tz);
  const last = sub.last_run ? Math.max(Date.parse(sub.last_run), now - MAX_WINDOW) : now - 5 * 60 * 1000;
  return { start: last, from: localStamp(last, tz), to: localStamp(now, tz) };
}

/** Qué hacer con la respuesta del servicio Push. `null` = error de red (resultado ambiguo). */
export function outcome(status: number | null): 'sent' | 'gone' | 'retry' | 'drop' {
  if (status === null) return 'retry';
  if (status >= 200 && status < 300) return 'sent';
  if (status === 404 || status === 410) return 'gone';
  if (status === 429 || status >= 500) return 'retry';
  return 'drop'; // 400, 401, 403, 413…: reintentar no lo arregla (se registra)
}

/** Lo que la función necesita del exterior; en las pruebas se simula. */
export type Deps = {
  /** Envía y devuelve el código HTTP, o lanza si falla la red. */
  send: (sub: Row, msg: Message) => Promise<number>;
  /** PATCH condicional: aplica `set` solo si `last_run` sigue valiendo `expect`. Devuelve si cambió una fila. */
  update: (endpoint: string, expect: string | null, set: Record<string, unknown>) => Promise<boolean>;
  remove: (endpoint: string) => Promise<void>;
  log: (...a: unknown[]) => void;
};

export type Result = 'idle' | 'skipped' | 'sent' | 'gone' | 'retry' | 'gave-up' | 'dropped';

/** Procesa un dispositivo en el instante `now`. */
export async function processSub(sub: Row, s: State | undefined, now: number, deps: Deps): Promise<Result> {
  const nowIso = new Date(now).toISOString();
  const fails = sub.fails || 0;
  const w = windowFor(sub, now);
  const due = s ? dueActions(s, w.from, w.to) : [];
  if (!due.length) {
    await deps.update(sub.endpoint, sub.last_run, { last_run: nowIso, fails: 0 });
    return 'idle';
  }
  // 1. Reclamar la ventana: si otra ejecución ya la tomó, no se envía (evita duplicados).
  if (!(await deps.update(sub.endpoint, sub.last_run, { last_run: nowIso }))) return 'skipped';
  // 2. Enviar.
  let status: number | null = null;
  try { status = await deps.send(sub, message(s, due)); } catch (e) { deps.log('push red', String(e)); }
  const what = outcome(status);
  if (what === 'sent') { if (fails) await deps.update(sub.endpoint, nowIso, { fails: 0 }); return 'sent'; }
  if (what === 'gone') { await deps.remove(sub.endpoint); return 'gone'; }
  if (what === 'drop') { deps.log('push rechazado', status, hostOf(sub.endpoint)); if (fails) await deps.update(sub.endpoint, nowIso, { fails: 0 }); return 'dropped'; }
  // 3. Error temporal: devolver la ventana para reintentar, con un límite.
  if (fails + 1 >= MAX_TRIES) {
    deps.log('push perdido tras', MAX_TRIES, 'intentos', status, hostOf(sub.endpoint));
    await deps.update(sub.endpoint, nowIso, { fails: 0 });
    return 'gave-up';
  }
  await deps.update(sub.endpoint, nowIso, { last_run: new Date(w.start).toISOString(), fails: fails + 1 });
  return 'retry';
}

function hostOf(u: string): string { try { return new URL(u).host; } catch { return '?'; } }
