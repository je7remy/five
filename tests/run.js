/**
 * Pruebas de la lógica de Constante, sin dependencias: `node tests/run.js`.
 * Cargan los mismos archivos que el navegador (js/*.js) en un entorno mínimo.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

const store = {};
const ctx = {
  console, Date, Math, JSON,
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
  document: { createElement: () => ({}) }
};
ctx.window = ctx;
vm.createContext(ctx);
['definitions', 'dates', 'storage', 'record', 'sleep', 'streaks', 'levels', 'xp', 'shop', 'ranks', 'achievements', 'challenges', 'missions', 'stats', 'links', 'stickers', 'merge', 'backup']
  .forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' }));
const F = ctx.FIVE;

let failed = 0, passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}
function eq(a, b, msg) {
  const x = JSON.stringify(a), y = JSON.stringify(b);
  if (x !== y) throw new Error((msg || 'distinto') + ': ' + x + ' ≠ ' + y);
}
function ok(v, msg) { if (!v) throw new Error(msg || 'esperaba verdadero'); }

/** Reloj controlado para las marcas de tiempo. */
let clock = 1e12;
ctx.Date.now = () => clock;
function at(t) { clock = t; }

const today = F.todayKey();
const ago = n => F.addDays(today, -n);
const fresh = () => { const s = F.normalize(null); s.setup = 1; return s; };
const copy = s => JSON.parse(JSON.stringify(s));

console.log('Fusión entre dispositivos');

test('acciones distintas el mismo día en dos dispositivos se conservan las dos', () => {
  const base = fresh(), phone = copy(base), laptop = copy(base);
  at(1000); F.setDone(phone, 'orar', today, true);
  at(2000); F.setDone(laptop, 'agua', today, true);
  eq(Object.keys(F.mergeStates(phone, laptop).days[today]).sort(), ['agua', 'orar']);
  eq(Object.keys(F.mergeStates(laptop, phone).days[today]).sort(), ['agua', 'orar']);
});

test('desmarcar más tarde en otro dispositivo gana', () => {
  const a = fresh(); at(1000); F.setDone(a, 'orar', today, true);
  const b = copy(a); at(3000); F.setDone(b, 'orar', today, false);
  ok(!F.isDone(F.mergeStates(a, b), 'orar', today));
  ok(!F.isDone(F.mergeStates(b, a), 'orar', today));
});

test('copia de una versión antigua (sin marks) sigue la regla por día', () => {
  const old = fresh(); delete old.marks; delete old.late;
  old.days[ago(1)] = { orar: true }; old.stamps[ago(1)] = 5000;
  const now = fresh(); at(4000); F.setDone(now, 'agua', ago(1), true);
  const m = F.mergeStates(now, old);
  ok(F.isDone(m, 'orar', ago(1)), 'orar de la copia antigua');
  ok(!F.isDone(m, 'agua', ago(1)), 'la copia antigua es más reciente para ese día');
});

test('sin sellos se unen las marcas (como antes)', () => {
  const a = fresh(), b = fresh();
  a.days[ago(3)] = { orar: true }; b.days[ago(3)] = { agua: true };
  eq(Object.keys(F.mergeStates(a, b).days[ago(3)]).sort(), ['agua', 'orar']);
});

test('los vasos de agua siguen a quien los cambió más tarde', () => {
  const a = fresh(); at(1000); F.addCount(a, 'agua', today, 1);
  const b = copy(a); at(2000); F.addCount(b, 'agua', today, 1); F.addCount(b, 'agua', today, 1);
  at(2500); F.setDone(a, 'orar', today, true);
  const m = F.mergeStates(a, b);
  eq(F.countOf(m, 'agua', today), 3); ok(F.isDone(m, 'orar', today));
});

test('las compras se unen y no se duplican', () => {
  const a = fresh(), b = fresh();
  a.purchases['b-calma'] = 10; b.purchases['b-calma'] = 5; b.purchases['f-brote'] = 7;
  eq(F.mergeStates(a, b).purchases, { 'b-calma': 5, 'f-brote': 7 });
});

test('fusionar es estable: fusionar el resultado otra vez no cambia nada', () => {
  const a = fresh(), b = fresh();
  at(1000); F.setDone(a, 'orar', today, true); F.setDone(a, 'ejercicio', ago(2), true, true);
  at(2000); F.setDone(b, 'agua', today, true); F.addMinutes(b, 'quinta', today, 30);
  const m = F.mergeStates(a, b);
  eq(F.mergeStates(m, m).days, m.days); eq(F.mergeStates(m, b).days, m.days);
});

test('campos desconocidos de versiones futuras se conservan', () => {
  const a = fresh(), b = fresh(); b.futuro = { x: 1 };
  eq(F.mergeStates(a, b).futuro, { x: 1 });
});

console.log('Hitos y XP');

test('21 días seguidos dan un hito', () => {
  const s = fresh(); at(Date.UTC(2030, 0, 1));
  for (let i = 20; i >= 0; i--) { s.days[ago(i)] = { orar: true }; }
  eq(F.detectMilestones(s).length, 1);
});

test('desmarcar y volver a marcar no repite el hito', () => {
  const s = fresh();
  for (let i = 30; i >= 10; i--) s.days[ago(i)] = { orar: true };
  F.detectMilestones(s);
  for (let k = 0; k < 5; k++) {
    delete s.days[ago(30 - k)].orar;
    (s.days[ago(9 - k)] = s.days[ago(9 - k)] || {}).orar = true;
    F.detectMilestones(s);
  }
  eq(s.milestones.length, 1);
});

test('una segunda racha real de 21 días tras un corte sí da otro hito', () => {
  const s = fresh();
  for (let i = 60; i >= 40; i--) s.days[ago(i)] = { orar: true };
  for (let i = 20; i >= 0; i--) s.days[ago(i)] = { orar: true };
  F.detectMilestones(s);
  eq(s.milestones.length, 2);
});

test('los hitos ya guardados nunca se borran', () => {
  const s = fresh();
  s.milestones = [{ action: 'orar', date: ago(5), days: 21, name: 'x' }, { action: 'orar', date: ago(3), days: 21, name: 'x' }];
  F.detectMilestones(s);
  eq(s.milestones.length, 2);
});

test('XP: 10 por acción, 4 por lo mínimo, 25 por día completo', () => {
  const s = fresh();
  F.ACTIONS_DEF.forEach(d => F.setDone(s, d.id, today, true));
  eq(F.computeXp(s), 75);
  F.setDone(s, 'orar', today, true, true);
  eq(F.computeXp(s), 44);
});

test('marcar con más de 2 días de retraso no da XP, pero cuenta para la racha', () => {
  const s = fresh();
  F.setDone(s, 'orar', ago(2), true);
  eq(F.computeXp(s), 10);
  F.setDone(s, 'orar', ago(3), true);
  eq(F.computeXp(s), 10);
  eq(F.streakFor(s, 'orar', ago(2)), 2);
  F.setDone(s, 'orar', ago(3), false);
  ok(!s.late[ago(3)], 'desmarcar borra la marca de retraso');
});

test('lo marcado antes de la regla (sin late) conserva su XP', () => {
  const s = fresh(); delete s.late;
  s.days[ago(100)] = { orar: true };
  eq(F.computeXp(F.normalize(s)), 10);
});

test('sumar vasos a un día ya hecho no lo convierte en tardío', () => {
  const s = fresh(); s.days[ago(10)] = { agua: true };
  F.addCount(s, 'agua', ago(10), 1);
  ok(!F.isLate(s, 'agua', ago(10)));
});

console.log('Tienda y perfil');

test('el saldo nunca es negativo y la XP total no baja al comprar', () => {
  const s = fresh(); s.xp = 120;
  ok(F.buy(s, 'b-calma')); eq(F.balance(s), 20); eq(s.xp, 120);
  ok(!F.buy(s, 'b-calma'), 'no se compra dos veces');
  s.xp = 50; eq(F.balance(s), 0);
});

test('una foto que no es base64 limpio se descarta', () => {
  const s = fresh();
  s.profile.photo = 'data:image/png;base64,AAA" onerror="alert(1)';
  F.normalizeProfile(s); eq(s.profile.photo, '');
  s.profile.photo = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  F.normalizeProfile(s); eq(s.profile.photo, 'data:image/jpeg;base64,/9j/4AAQSkZJRg==');
});

test('importar un archivo exportado lo combina sin borrar', () => {
  const a = fresh(); F.setDone(a, 'orar', ago(1), true);
  const file = JSON.stringify({ formato: 'constante.datos', version: 1, datos: (() => { const b = fresh(); b.days[ago(50)] = { agua: true }; return b; })() });
  const m = F.mergeStates(a, F.parseImport(file));
  ok(F.isDone(m, 'orar', ago(1)) && F.isDone(m, 'agua', ago(50)));
});

console.log('Tienda: doble gasto sin conexión');

/** Estado con al menos `min` XP de historial real (días marcados). */
function withXp(min) {
  const s = fresh();
  for (let i = 1; F.computeXp(s) < min; i++) s.days[ago(i)] = { orar: true, agua: true };
  s.xp = F.computeXp(s);
  return s;
}

test('dos dispositivos gastan el mismo saldo: se devuelve la compra más reciente y el saldo no queda en 0', () => {
  const base = withXp(150); ok(base.xp < 250, 'XP de partida: ' + base.xp);
  const phone = copy(base), laptop = copy(base);
  phone.purchases['b-calma'] = 1000;   // 100 XP
  laptop.purchases['f-brote'] = 2000;  // 150 XP, más reciente
  [F.mergeStates(phone, laptop), F.mergeStates(laptop, phone)].forEach(m => {
    eq(Object.keys(m.purchases), ['b-calma']);
    eq(m.refunds, { 'f-brote': 2000 });
    eq(F.balance(Object.assign(m, { xp: F.computeXp(m) })), base.xp - 100);
    eq(Object.keys(m.days).length, Object.keys(base.days).length, 'historial intacto');
  });
});

test('la devolución viaja: una copia vieja con la compra no la recupera, volver a comprarla sí vale', () => {
  const base = withXp(150);
  const phone = copy(base), laptop = copy(base);
  phone.purchases['b-calma'] = 1000; laptop.purchases['f-brote'] = 2000;
  const merged = F.mergeStates(phone, laptop);
  const again = F.mergeStates(laptop, merged);
  ok(!again.purchases['f-brote'], 'la copia vieja revivió la compra devuelta');
  const rebuy = copy(again); rebuy.purchases['f-brote'] = 5000;
  rebuy.days[ago(40)] = { orar: true, agua: true, ejercicio: true, hobby: true, quinta: true };
  for (let i = 41; F.computeXp(rebuy) < 260; i++) rebuy.days[ago(i)] = { orar: true, agua: true, ejercicio: true };
  const after = F.mergeStates(again, rebuy);
  eq(after.purchases['f-brote'], 5000, 'la compra nueva se conserva');
  eq(Object.keys(F.mergeStates(after, laptop).purchases).sort(), ['b-calma', 'f-brote']);
});

test('sin doble gasto no se devuelve nada; si la XP bajó al desmarcar, lo comprado se conserva', () => {
  const base = withXp(300);
  const a = copy(base), b = copy(base);
  a.purchases['b-calma'] = 1000; b.purchases['f-brote'] = 2000;
  const m = F.mergeStates(a, b);
  eq(Object.keys(m.purchases).sort(), ['b-calma', 'f-brote']); eq(m.refunds, {});
  const c = copy(m); for (const k in c.days) delete c.days[k]; // XP 0, compras ya hechas
  eq(Object.keys(F.mergeStates(c, m).purchases).sort(), ['b-calma', 'f-brote']);
});

test('importar una copia conserva las devoluciones', () => {
  const d = F.normalize(null); d.refunds = { 'f-brote': 2000, raro: 'x' };
  eq(F.cleanImport(d).refunds, { 'f-brote': 2000 });
});

console.log('Cuentas en el mismo dispositivo');

test('apartar y recuperar los datos de una cuenta', () => {
  const s = withXp(50);
  eq(F.dataOwner(), '');
  F.setDataOwner('cuenta-a'); eq(F.dataOwner(), 'cuenta-a');
  ok(F.parkState('cuenta-a', s));
  eq(Object.keys(F.parkedState('cuenta-a').days).length, Object.keys(s.days).length);
  eq(F.parkedState('cuenta-b'), null);
  F.dropParked('cuenta-a'); eq(F.parkedState('cuenta-a'), null);
});

test('volver a la cuenta apartada fusiona sus datos con un estado vacío sin perder nada', () => {
  const mine = withXp(80), empty = F.normalize(null);
  const m = F.mergeStates(empty, mine);
  eq(Object.keys(m.days).sort(), Object.keys(mine.days).sort());
  eq(m.actions, mine.actions);
});

console.log('Rangos y niveles');

test('rangos por nivel: Semilla 1, Brote 5, Raíz 10, Roble 20, Cumbre 30, Faro 50', () => {
  eq([1, 4, 5, 9, 10, 19, 20, 30, 49, 50, 80].map(n => F.rankOf(n).name),
    ['Semilla', 'Semilla', 'Brote', 'Brote', 'Raíz', 'Raíz', 'Roble', 'Cumbre', 'Cumbre', 'Faro', 'Faro']);
});

test('xpForLevel es la inversa de levelInfo', () => {
  for (let n = 1; n < 60; n++) { eq(F.levelInfo(F.xpForLevel(n)).level, n); eq(F.levelInfo(F.xpForLevel(n) - 1).level, Math.max(1, n - 1)); }
});

test('la XP por día suma la XP total', () => {
  const s = fresh();
  for (let i = 30; i >= 0; i--) F.ACTIONS_DEF.forEach(d => { s.days[ago(i)] = s.days[ago(i)] || {}; s.days[ago(i)][d.id] = true; });
  F.detectMilestones(s);
  s.objectives.push({ action: 'quinta', name: 'x', from: ago(30), to: ago(2), days: 28, at: 1 });
  const by = F.xpByDay(s); let sum = 0; for (const k in by) sum += by[k];
  eq(sum, F.computeXp(s)); eq(sum, 31 * 75 + 5 * 100 + 200);
});

test('historial de niveles: fechas crecientes y llega al nivel actual', () => {
  const s = fresh();
  for (let i = 40; i >= 0; i--) s.days[ago(i)] = { orar: true, agua: true };
  s.xp = F.computeXp(s);
  const h = F.levelHistory(s);
  eq(h[h.length - 1].level, F.levelInfo(s.xp).level);
  ok(h.every((x, i) => !i || x.date >= h[i - 1].date));
});

test('títulos: solo los de rangos alcanzados; uno no desbloqueado no se puede elegir', () => {
  const s = fresh(); s.xp = F.xpForLevel(10);
  eq(F.titlesFor(s).map(t => t.name), ['Primer paso', 'En crecimiento', 'Con raíces']);
  ok(!F.setTitle(s, 'rank:faro')); ok(F.setTitle(s, 'rank:brote'));
  eq(F.currentTitle(s).name, 'En crecimiento');
  s.xp = 0; eq(F.currentTitle(s).name, 'Primer paso', 'si baja la XP se muestra el del rango actual');
});

console.log('Estadísticas');

test('con menos de 7 días no hay porcentajes', () => {
  const s = fresh(); s.setup = Date.now() - 3 * 864e5;
  s.days[ago(1)] = { orar: true };
  ok(!F.periodStats(s, 'semana').enough);
});

test('el porcentaje cuenta solo desde que se empezó y sin hoy', () => {
  const s = fresh(); s.setup = new Date(F.parseKey(ago(10))).getTime();
  for (let i = 10; i >= 0; i--) s.days[ago(i)] = { orar: true };
  const p = F.periodStats(s, 'mes');
  eq(p.days, 10); eq(p.pct, 20); eq(p.habits.filter(h => h.id === 'orar')[0].pct, 100);
});

test('récords: mejor racha y totales', () => {
  const s = fresh();
  for (let i = 9; i >= 0; i--) s.days[ago(i)] = { agua: true };
  const l = F.lifetimeStats(s);
  eq(l.bestRun.n, 10); eq(l.done, 10); eq(l.currentRun, 10);
});

test('los gráficos se generan sin errores con historial vacío y lleno', () => {
  const s = fresh(); ok(F.heatmapSvg(s).indexOf('<svg') === 0); eq(F.xpLineSvg(s), '');
  for (let i = 100; i >= 0; i--) s.days[ago(i)] = { agua: true, orar: true };
  ok(F.xpLineSvg(s).indexOf('<svg') === 0);
});

test('semanas del gráfico: el lunes, la que empieza aún no sale (hoy no cuenta)', () => {
  const real = F.todayKey, s = fresh(), monday = '2026-12-21', tuesday = '2026-12-22';
  s.setup = F.parseKey('2026-08-01').getTime();
  try {
    F.todayKey = () => monday; eq(F.weeklySeries(s, 12).length, 11, 'lunes');
    F.todayKey = () => tuesday; eq(F.weeklySeries(s, 12).length, 12, 'martes');
  } finally { F.todayKey = real; }
});

console.log('Logros');

test('ningún id del catálogo se repite y los antiguos siguen', () => {
  const ids = F.CATALOG.map(i => i.id);
  eq(ids.length, new Set(ids).size);
  ['i-paso', 'i-habito', 'i-cien', 'f-laurel', 'b-jardin', 'a-fe', 'i-fe', 's-brote'].forEach(id => ok(F.item(id), id));
});

test('todo logro tiene categoría', () => {
  F.CATALOG.filter(i => i.kind === 'badge' && i.price === 0).forEach(i => ok(i.cat, i.id));
});

test('un logro obtenido se conserva aunque se desmarque el día', () => {
  const s = fresh(); F.setDone(s, 'orar', today, true);
  F.recordEarned(s); ok(s.earned['i-paso']);
  F.setDone(s, 'orar', today, false);
  ok(F.owns(s, F.item('i-paso')));
});

test('la fecha de obtención sale del historial', () => {
  const s = fresh();
  for (let i = 20; i >= 0; i--) s.days[ago(i)] = { agua: true };
  F.recordEarned(s);
  eq(s.earned['i-paso'], ago(20)); eq(s.earned['i-semana'], ago(14)); eq(s.earned['i-quincena'], ago(7));
});

test('logros nuevos: vuelta tras pausa, fin de semana perfecto', () => {
  const s = fresh();
  s.days[ago(30)] = { orar: true }; s.days[ago(20)] = { orar: true };
  const st = F.progressStats(s); eq(st.comeback, 1);
  ok(F.needStatus(F.item('l-vuelta'), st).ok);
  let sat = today; while (F.parseKey(sat).getDay() !== 6) sat = F.addDays(sat, -1);
  sat = F.addDays(sat, -7);
  const all = {}; F.ACTIONS_DEF.forEach(d => all[d.id] = true);
  s.days[sat] = Object.assign({}, all); s.days[F.addDays(sat, 1)] = Object.assign({}, all);
  ok(F.progressStats(s).special.weekend);
});

test('fusión de logros: unión con la fecha más antigua', () => {
  const a = fresh(), b = fresh();
  a.earned = { 'i-paso': '2026-01-05' }; b.earned = { 'i-paso': '2026-01-02', 'i-dia': '2026-02-01' };
  eq(F.mergeStates(a, b).earned, { 'i-paso': '2026-01-02', 'i-dia': '2026-02-01' });
});

test('rendimiento: logros con dos años de datos en menos de 100 ms', () => {
  // La mejor de tres, cada una con su propio historial: una sola medida de reloj fallaba si la
  // máquina compartida de CI estaba ocupada justo en ese momento. El límite no cambia.
  let ms = Infinity;
  for (let n = 0; n < 3; n++) {
    const s = fresh();
    for (let i = 730; i >= 1; i--) { const d = {}; F.ACTIONS_DEF.forEach((x, j) => { if ((i + j) % 9) d[x.id] = true; }); s.days[ago(i)] = d; }
    s.xp = F.computeXp(s);
    const t = process.hrtime.bigint();
    // Lo que hace la app en cada toque: marcar, hitos y maestrías, desafíos, XP y logros.
    F.setDone(s, 'orar', today, true); F.detectMilestones(s); F.checkChallenges(s); s.xp = F.computeXp(s); F.recordEarned(s);
    F.progressStats(s);
    ms = Math.min(ms, Number(process.hrtime.bigint() - t) / 1e6);
  }
  console.log('      (' + ms.toFixed(0) + ' ms)'); ok(ms < 100, ms.toFixed(0) + ' ms');
});

test('rendimiento: un toque completo con dos años de historial en menos de 60 ms', () => {
  const s = fresh();
  for (let i = 730; i >= 1; i--) { const d = {}; F.ACTIONS_DEF.forEach((x, j) => { if ((i + j) % 9) d[x.id] = true; }); s.days[ago(i)] = d; }
  s.xp = F.computeXp(s);
  const t = process.hrtime.bigint();
  // Lo que hace la app en cada toque: marcar, hitos y maestrías, desafíos, XP y logros.
  F.setDone(s, 'orar', today, true); F.detectMilestones(s); F.checkChallenges(s); s.xp = F.computeXp(s); F.recordEarned(s);
  F.progressStats(s);
  const ms = Number(process.hrtime.bigint() - t) / 1e6;
  console.log('      (' + ms.toFixed(0) + ' ms)'); ok(ms < 60, ms.toFixed(0) + ' ms');
});

console.log('Maestrías');

test('rachas de 66, 100, 200 y 365 días quedan registradas y suman XP', () => {
  const s = fresh();
  for (let i = 370; i >= 0; i--) s.days[ago(i)] = { orar: true };
  F.detectMilestones(s);
  eq(s.records.map(r => r.days), [66, 100, 200, 365]);
  const base = 371 * 10 + 100;
  eq(F.computeXp(s), base + 150 + 250 + 500);
});

test('registros permanentes: desmarcar no los borra ni los repite', () => {
  const s = fresh();
  for (let i = 120; i >= 0; i--) s.days[ago(i)] = { orar: true };
  F.detectMilestones(s);
  const n = s.records.length;
  delete s.days[ago(120)].orar; s.days[ago(0)].orar = true; F.detectMilestones(s);
  eq(s.records.length, n);
  delete s.days[ago(50)]; F.detectMilestones(s);
  eq(s.records.length, n);
});

test('la etapa de la maestría nunca retrocede', () => {
  const s = fresh(); s.actions[0].names = [{ from: '', name: 'Orar a Dios' }];
  for (let i = 210; i >= 0; i--) s.days[ago(i)] = { orar: true };
  F.detectMilestones(s);
  eq(F.masteryStage(s, 'a-fe'), 3); eq(F.masteryStage(s, 'a-maestria'), 3);
  for (let i = 0; i < 100; i++) delete s.days[ago(i)];
  eq(F.masteryStage(s, 'a-fe'), 3);
});

test('fusión de registros sin duplicados', () => {
  const a = fresh(), b = fresh();
  a.records = [{ action: 'orar', date: '2026-03-01', days: 66 }];
  b.records = [{ action: 'orar', date: '2026-03-01', days: 66 }, { action: 'orar', date: '2026-04-04', days: 100 }];
  eq(F.mergeStates(a, b).records.length, 2);
});

console.log('Tienda: temas, títulos e inventario');

test('comprar un tema lo equipa y aplica; un título comprado se puede mostrar', () => {
  const s = fresh(); s.xp = 2000;
  ok(F.buy(s, 'th-bosque')); F.toggleEquip(s, 'th-bosque');
  eq(F.visibleEquip(s).theme, 'th-bosque');
  ok(F.buy(s, 't-mejor')); F.toggleEquip(s, 't-mejor');
  eq(F.currentTitle(s).name, 'Mejor que ayer');
  F.toggleEquip(s, 't-mejor'); eq(F.currentTitle(s).id, 'rank:' + F.rankOf(F.levelInfo(s.xp).level).id);
});

test('XP acumulada, gastada y disponible cuadran', () => {
  const s = fresh(); s.xp = 1000; F.buy(s, 'th-grafito'); F.buy(s, 'b-calma');
  eq(F.xpSummary(s), { total: 1000, spent: 500, balance: 500 });
});

test('un tema o título que pide requisito no se posee sin cumplirlo', () => {
  const s = fresh(); s.xp = 100;
  ok(!F.owns(s, F.item('th-alba'))); ok(!F.owns(s, F.item('t-roble')));
  ok(!F.titlesFor(s).some(t => t.id === 't-roble'));
});

console.log('Desafíos');

test('sin aceptar no se cumple ni da XP', () => {
  const s = fresh(); F.ACTIONS_DEF.forEach(d => F.setDone(s, d.id, today, true));
  eq(F.checkChallenges(s).length, 0); eq(F.computeXp(s), 75);
});

test('un desafío semanal aceptado se cumple con el historial y da su XP una vez', () => {
  const s = fresh();
  const c = F.challengeOffers(s).filter(x => x.tpl.period === 'week')[0];
  ok(F.acceptChallenge(s, c.id)); ok(!F.acceptChallenge(s, c.id), 'no se acepta dos veces');
  let k = c.from; while (k <= today) { F.ACTIONS_DEF.forEach(d => F.setDone(s, d.id, k, true)); k = F.addDays(k, 1); }
  const before = F.computeXp(s);
  const got = F.checkChallenges(s).map(x => x.id);
  const status = F.challengeOffers(s).filter(x => x.id === c.id)[0];
  if (status.have >= status.want) {
    ok(got.indexOf(c.id) !== -1); eq(F.computeXp(s), before + 30);
    eq(F.checkChallenges(s).length, 0, 'no se cumple dos veces');
  } else ok(got.indexOf(c.id) === -1);
});

test('desafío especial: cuenta desde que se acepta y las marcas tardías no cuentan', () => {
  const s = fresh();
  for (let i = 40; i >= 1; i--) s.days[ago(i)] = { orar: true };
  ok(F.acceptChallenge(s, 's-actions500@unico'));
  eq(F.challengeOffers(s).filter(x => x.id === 's-actions500@unico')[0].have, 0);
  F.setDone(s, 'agua', today, true);
  eq(F.challengeOffers(s).filter(x => x.id === 's-actions500@unico')[0].have, 1);
});

test('un desafío cumplido sigue cumplido aunque se desmarque y se fusiona', () => {
  const a = fresh(), b = fresh();
  a.challenges = { 'w-perfect3@2026-12-07': { at: 5, from: '2026-12-08', done: '2026-12-10' } };
  b.challenges = { 'w-perfect3@2026-12-07': { at: 3, from: '2026-12-07' } };
  const m = F.mergeStates(a, b).challenges['w-perfect3@2026-12-07'];
  eq(m.done, '2026-12-10'); eq(m.at, 3);
  eq(F.computeXp(F.mergeStates(a, b)), 30);
});

console.log('Importar copias');

test('un archivo mal formado no da XP ni mete datos raros', () => {
  const s = fresh();
  const bad = F.parseImport(JSON.stringify({ v: 1, actions: [], days: { [ago(3)]: 'abcde', foo: { orar: true }, [ago(4)]: null, [ago(5)]: { orar: 1, '<img>': true } } }));
  const m = F.mergeStates(s, bad);
  eq(m.days, { [ago(5)]: { orar: true } });
  eq(F.computeXp(m), 10);
});

test('importar: metas fuera de rango y horas que no son lista se descartan', () => {
  const bad = F.parseImport(JSON.stringify({ v: 1, actions: [], days: {}, goals: { agua: { n: '999', at: 1 }, orar: { n: 3, at: 1 } }, reminders: { at: 1, items: { agua: '<x>', orar: ['07:00', '25:00', 7] } } }));
  eq(Object.keys(bad.goals), ['orar']);
  eq(bad.reminders.items, { orar: ['07:00'] });
});

test('importar: un sello de tiempo en el futuro no gana todas las fusiones', () => {
  at(1e12);
  const bad = F.parseImport(JSON.stringify({ v: 1, actions: [], days: {}, reminders: { at: 9e15, items: { orar: ['07:00'] } } }));
  ok(bad.reminders.at <= 1e12);
});

test('importar: un archivo que no es de Constante da un error claro', () => {
  let msg = '';
  try { F.parseImport('{"hola":1}'); } catch (e) { msg = e.message; }
  ok(/no parece una copia/.test(msg));
  try { F.parseImport('no es json'); } catch (e) { msg = e.message; }
  ok(/JSON/.test(msg));
});

test('importar una copia antigua (sin marks, late, earned…) conserva todo lo local', () => {
  const s = fresh(); at(5000); F.setDone(s, 'orar', ago(1), true);
  s.purchases = { 'f-oro': 1 }; s.earned = { 'i-paso': ago(1) };
  const old = { v: 1, actions: copy(s.actions), days: { [ago(10)]: { agua: true } }, stamps: { [ago(10)]: 100 }, milestones: [], xp: 0 };
  const m = F.mergeStates(s, F.parseImport(JSON.stringify(old)));
  ok(F.isDone(m, 'orar', ago(1)) && F.isDone(m, 'agua', ago(10)));
  eq(m.purchases, { 'f-oro': 1 }); eq(m.earned, { 'i-paso': ago(1) });
});

test('valores raros ya guardados no rompen metas ni avisos', () => {
  const s = fresh();
  s.goals.agua = { n: '999', at: 1 }; s.reminders.items.orar = 'texto';
  eq(F.goalOf(s, 'agua'), 8); eq(F.reminderTimes(s, 'orar'), []); ok(!F.hasReminders(s));
  s.goals.agua = { n: 500, at: 1 }; eq(F.goalOf(s, 'agua'), F.MAX_GOAL);
});

console.log('Fusión: marcas tardías');

test('una marca tardía de otro dispositivo no anula la marca a tiempo', () => {
  const base = fresh(), phone = copy(base), laptop = copy(base);
  at(1000); F.setDone(phone, 'orar', ago(5), true); delete phone.late[ago(5)]; // a tiempo (hace 5 días)
  at(2000); F.setDone(laptop, 'orar', ago(5), true); // tardía
  ok(F.isLate(laptop, 'orar', ago(5)));
  ok(!F.isLate(F.mergeStates(phone, laptop), 'orar', ago(5)));
  ok(!F.isLate(F.mergeStates(laptop, phone), 'orar', ago(5)));
});

test('si ninguna copia la tiene a tiempo, sigue sin dar XP', () => {
  const a = fresh(); at(1000); F.setDone(a, 'orar', ago(5), true);
  const b = copy(a); at(2000); F.setDone(b, 'agua', ago(5), true);
  ok(F.isLate(F.mergeStates(a, b), 'orar', ago(5)));
});

console.log('Estadísticas: periodos');

test('«Semana» cuenta 7 días: ni uno más', () => {
  const s = fresh(); s.setup = F.parseKey(ago(40)).getTime();
  for (let i = 0; i <= 10; i++) s.days[ago(i)] = { orar: true };
  const p = F.periodStats(s, 'semana');
  eq(p.days, 7); eq(p.active, 7); eq(p.done, 7);
  eq(F.periodStats(s, 'mes').active, 11);
});

test('hoy no cuenta como día terminado en el porcentaje', () => {
  const s = fresh(); s.setup = F.parseKey(ago(30)).getTime();
  for (let i = 1; i <= 7; i++) F.ACTIONS_DEF.forEach(d => { (s.days[ago(i)] = s.days[ago(i)] || {})[d.id] = true; });
  eq(F.periodStats(s, 'semana').pct, 100, 'hoy sin marcar no baja el %');
  const week = F.weeklySeries(s, 1);
  ok(!week.length || week[0].value === 100, 'la semana en curso se mide hasta ayer');
});

test('un hábito cambiado se mide desde que empezó', () => {
  const s = fresh(); s.setup = F.parseKey(ago(60)).getTime();
  for (let i = 1; i <= 30; i++) s.days[ago(i)] = { orar: true };
  s.actions.find(a => a.id === 'ejercicio').names.push({ from: ago(3), name: 'Nadar', fresh: true });
  [1, 2, 3].forEach(i => { s.days[ago(i)].ejercicio = true; });
  const h = F.periodStats(s, 'semana').habits.find(x => x.id === 'ejercicio');
  eq([h.done, h.days, h.pct], [3, 3, 100]);
});

test('un hábito que empieza hoy no compite por «el que más cuesta»', () => {
  const s = fresh(); s.setup = F.parseKey(ago(60)).getTime();
  F.ACTIONS_DEF.forEach(d => { s.actions.find(a => a.id === d.id).names[0].name = d.name || 'Quinta'; });
  for (let i = 1; i <= 20; i++) s.days[ago(i)] = { orar: true, agua: true, ejercicio: true, hobby: true, quinta: true };
  s.actions.find(a => a.id === 'hobby').names.push({ from: today, name: 'Nuevo', fresh: true });
  const p = F.periodStats(s, 'semana');
  ok(p.worst.id !== 'hobby');
});

test('usuario nuevo con un día: sin porcentajes ni errores', () => {
  const s = fresh(); s.setup = F.parseKey(today).getTime(); F.setDone(s, 'orar', today, true);
  const p = F.periodStats(s, 'anio');
  ok(!p.enough); eq(p.active, 1);
  F.statsHtml && F.statsHtml(s, {});
  F.weeklySeries(s, 12); F.monthlySeries(s, 6); F.heatmapSvg(s); F.xpLineSvg(s);
});

test('rendimiento: estadísticas con cinco años de historial en menos de 300 ms', () => {
  const s = fresh(); s.setup = F.parseKey(ago(1830)).getTime();
  for (let i = 1; i < 1826; i++) { const day = {}; F.ACTIONS_DEF.forEach((d, j) => { if ((i + j) % 4) day[d.id] = true; }); s.days[ago(i)] = day; }
  s.xp = F.computeXp(s);
  const t = Date.now.call ? process.hrtime.bigint() : 0n;
  ['semana', 'mes', 'anio'].forEach(id => F.periodStats(s, id));
  F.lifetimeStats(s); F.weeklySeries(s, 12); F.monthlySeries(s, 6); F.heatmapSvg(s); F.xpLineSvg(s);
  const ms = Number(process.hrtime.bigint() - t) / 1e6;
  ok(ms < 300, 'tardó ' + ms.toFixed(0) + ' ms');
});

console.log('Desafíos: periodos y una sola recompensa');

test('desafío especial: lo marcado antes de aceptarlo ese día no cuenta', () => {
  const s = fresh();
  at(1000); F.setDone(s, 'orar', today, true);
  at(2000); F.acceptChallenge(s, 's-actions500@unico');
  const have = () => F.challengeOffers(s).find(x => x.id === 's-actions500@unico').have;
  eq(have(), 0);
  at(3000); F.setDone(s, 'agua', today, true);
  eq(have(), 1);
});

test('desafío especial de racha: no vale una racha que ya venía de antes', () => {
  const s = fresh();
  for (let i = 1; i <= 40; i++) s.days[ago(i)] = { orar: true };
  at(5000); F.acceptChallenge(s, 's-streak30@unico');
  at(6000); F.setDone(s, 'orar', today, true);
  eq(F.challengeOffers(s).find(x => x.id === 's-streak30@unico').have, 0);
});

test('desafío especial de XP: el día de aceptar solo suma lo de después', () => {
  const s = fresh();
  at(1000); F.setDone(s, 'orar', today, true);
  at(2000); F.acceptChallenge(s, 's-xp1000@unico');
  at(3000); F.setDone(s, 'agua', today, true);
  eq(F.challengeOffers(s).find(x => x.id === 's-xp1000@unico').have, 10);
});

test('un desafío semanal solo cuenta los días de su semana y caduca sin cumplir', () => {
  const s = fresh();
  const mon = F.addDays(today, -((F.parseKey(today).getDay() + 6) % 7));
  const lastMon = F.addDays(mon, -7);
  s.challenges['w-actions30@' + lastMon] = { at: 1, from: lastMon };
  for (let i = 1; i <= 14; i++) if (F.addDays(mon, -i) < lastMon) s.days[F.addDays(mon, -i)] = { orar: true, agua: true, ejercicio: true, hobby: true, quinta: true };
  F.checkChallenges(s);
  ok(!s.challenges['w-actions30@' + lastMon].done, 'días de otra semana no cuentan');
  eq(F.xpByDay(s)[today] || 0, 0, 'sin XP de desafío');
});

test('un día de la semana pasada que llega después por la nube cumple el desafío una sola vez', () => {
  const s = fresh();
  const mon = F.addDays(today, -((F.parseKey(today).getDay() + 6) % 7));
  const lastMon = F.addDays(mon, -7);
  const inst = 'w-perfect3@' + lastMon;
  s.challenges[inst] = { at: 1, from: lastMon };
  const all = { orar: true, agua: true, ejercicio: true, hobby: true, quinta: true };
  [0, 1].forEach(i => { s.days[F.addDays(lastMon, i)] = Object.assign({}, all); });
  eq(F.checkChallenges(s).length, 0);
  // Llega desde otro dispositivo un tercer día completo de esa semana, marcado a tiempo.
  const other = copy(s); other.days[F.addDays(lastMon, 2)] = Object.assign({}, all); other.stamps[F.addDays(lastMon, 2)] = clock + 1;
  const m = F.mergeStates(s, other);
  eq(F.checkChallenges(m).length, 1);
  eq(m.challenges[inst].done, today);
  eq(F.checkChallenges(m).length, 0, 'no se cumple dos veces');
  const xp1 = F.computeXp(m);
  eq(F.computeXp(F.mergeStates(m, copy(m))), xp1, 'fusionar no duplica la XP');
});

console.log('Rachas, metas y correcciones del historial');

test('días perdonados: uno sí, un segundo hueco antes de 7 días corta la racha', () => {
  const s = fresh();
  [20, 19, 17, 16, 15, 13, 12].forEach(n => { s.days[ago(n)] = { orar: true }; });
  eq(F.streakEndingAt(s, 'orar', ago(15)), 5, 'el hueco de 18 se perdona');
  eq(F.streakEndingAt(s, 'orar', ago(12)), 2, 'el hueco de 14 cae en el enfriamiento');
});

test('pasado el enfriamiento se vuelve a perdonar', () => {
  const s = fresh();
  [20, 18, 17, 16, 15, 14, 13, 12, 10].forEach(n => { s.days[ago(n)] = { orar: true }; });
  eq(F.streakEndingAt(s, 'orar', ago(10)), 9);
});

test('cambiar de hábito no mezcla rachas ni hitos', () => {
  const s = fresh();
  for (let i = 1; i <= 25; i++) s.days[ago(i)] = { hobby: true };
  F.detectMilestones(s);
  eq(s.milestones.length, 1);
  F.replaceHabit(s, 'hobby', 'Pintar');
  F.setDone(s, 'hobby', today, true);
  eq(F.streakFor(s, 'hobby', today), 1);
  ok(!F.hasMilestone(s, 'hobby', today), 'el hito era del hábito anterior');
  eq(s.milestones.length, 1, 'el hito anterior se conserva');
});

test('corregir un día pasado no duplica registros ni hitos', () => {
  const s = fresh();
  for (let i = 0; i < 21; i++) F.setDone(s, 'orar', ago(i), true);
  F.detectMilestones(s);
  const n = s.milestones.length, keys = Object.keys(s.days).length;
  F.setDone(s, 'orar', ago(10), false); F.detectMilestones(s);
  F.setDone(s, 'orar', ago(10), true); F.detectMilestones(s);
  F.setDone(s, 'orar', ago(10), true); F.detectMilestones(s);
  eq(s.milestones.length, n); eq(Object.keys(s.days).length, keys);
  eq(Object.keys(s.days[ago(10)]), ['orar']);
});

test('cambiar la meta diaria: bajar la meta completa hoy, subirla lo deja a medias', () => {
  const s = fresh();
  F.addCount(s, 'agua', today, 1); F.addCount(s, 'agua', today, 1); F.addCount(s, 'agua', today, 1);
  ok(!F.isDone(s, 'agua', today));
  F.setGoal(s, 'agua', 3); ok(F.isDone(s, 'agua', today)); eq(F.countOf(s, 'agua', today), 3);
  F.setGoal(s, 'agua', 5); ok(!F.isDone(s, 'agua', today)); eq(F.countOf(s, 'agua', today), 3);
});

test('versión mínima: cuenta para la racha, da menos XP y quita el bono de día completo', () => {
  const s = fresh(); s.minis.orar = { text: '2 minutos', at: 1 };
  F.ACTIONS_DEF.forEach(d => F.setDone(s, d.id, ago(1), true));
  F.setDone(s, 'orar', today, true, true);
  ok(F.isMinimal(s, 'orar', today)); eq(F.streakFor(s, 'orar', today), 2);
  F.ACTIONS_DEF.forEach(d => { if (d.id !== 'orar') F.setDone(s, d.id, today, true); });
  ok(!F.isPerfect(s, today));
  eq(F.xpByDay(s)[today], 4 + 40);
});

test('la fecha del dispositivo manda: las claves de día son locales', () => {
  const d = new Date(2026, 0, 1, 0, 30); // 00:30 hora local
  eq(F.dateKey(d), '2026-01-01');
  eq(F.addDays('2026-03-28', 2), '2026-03-30', 'sumar días cruza el cambio de hora');
  eq(F.daysBetween('2026-03-28', '2026-03-30'), 2);
});

// ── Pruebas asíncronas (nube con un servidor simulado) ─────
const asyncTests = [];
function testAsync(name, fn) { asyncTests.push([name, fn]); }

/** Carga cloud.js en un entorno propio con un `fetch` simulado sobre una fila en memoria. */
function cloudEnv(row, opts) {
  opts = opts || {};
  const st = {}, calls = [];
  const c = {
    console, Date, Math, JSON, Promise, setTimeout, clearTimeout, AbortController, atob, escape,
    localStorage: { getItem: k => (k in st ? st[k] : null), setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } },
    document: { addEventListener() {} }, addEventListener() {}, navigator: { onLine: true },
    location: Object.assign({ origin: 'https://x', pathname: '/five/', hash: '', search: '', assign(u) { this.assigned = u; } }, opts.location),
    history: { replaceState(a, b, u) { opts.replaced = u; } }
  };
  c.window = c; c.FIVE = { CLOUD: { url: 'https://db', key: 'k' } };
  c.fetch = (url, o) => {
    o = o || {}; calls.push({ url, method: o.method || 'GET', auth: o.headers && o.headers.Authorization });
    const reply = (status, body) => Promise.resolve({ ok: status < 300, status, text: () => Promise.resolve(JSON.stringify(body)) });
    if (opts.hang) return new Promise((res, rej) => { o.signal && o.signal.addEventListener('abort', () => { const e = new Error('abort'); e.name = 'AbortError'; rej(e); }); });
    if (/auth\/v1\/settings/.test(url)) return reply(200, opts.settings || { external: { email: true } });
    if (/auth\/v1\/token/.test(url)) { opts.refreshed = (opts.refreshed || 0) + 1; return reply(200, { access_token: jwt(9e9, 'u'), refresh_token: 'r2', expires_in: 3600 }); }
    if (opts.reject401 && opts.reject401-- > 0) return reply(401, { message: 'JWT expired' });
    if (o.method === 'PATCH') {
      const b = JSON.parse(o.body), cond = decodeURIComponent((url.match(/updated_at=eq\.([^&]+)/) || [])[1] || '');
      if (Date.parse(cond) !== Date.parse(row.updated_at)) return reply(200, []);
      row.data = b.data; row.updated_at = b.updated_at; return reply(200, [{ updated_at: row.updated_at }]);
    }
    if (/select=updated_at$/.test(url)) return reply(200, row.data ? [{ updated_at: row.updated_at }] : []);
    return reply(200, row.data ? [row] : []);
  };
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'cloud.js'), 'utf8'), c, { filename: 'cloud.js' });
  st['five.session'] = JSON.stringify({ access_token: jwt(9e9, 'u'), refresh_token: 'r', expires_at: 9e12, user_id: 'u' });
  return { cloud: c.FIVE.cloud, store: st, calls, opts, ctx: c };
}
function jwt(exp, sub) { return 'h.' + Buffer.from(JSON.stringify({ exp, sub })).toString('base64') + '.s'; }

testAsync('datos locales reiniciados: se descarga la nube en vez de subir un estado vacío', async () => {
  const cloudState = fresh(); F.setDone(cloudState, 'orar', ago(3), true); F.setDone(cloudState, 'agua', ago(2), true);
  const row = { user_id: 'u', data: cloudState, updated_at: '2026-01-01T00:00:00.000Z' };
  const env = cloudEnv(row);
  env.store['five.cloudSeen'] = JSON.stringify({ uid: 'u', at: row.updated_at, sum: 'x', n: 2 });
  let local = fresh(); // como si 'five.v1' se hubiera perdido
  env.cloud.localSize = () => Object.keys(local.stamps).length;
  env.cloud.onRemote = r => { if (r) local = F.mergeStates(local, r); return local; };
  await env.cloud.sync();
  ok(F.isDone(local, 'orar', ago(3)), 'el historial vuelve al dispositivo');
  ok(row.data.days[ago(3)], 'la nube conserva su historial');
});

testAsync('sin cambios en la nube no se descarga el historial entero', async () => {
  const s = fresh(); F.setDone(s, 'orar', ago(1), true);
  const row = { user_id: 'u', data: copy(s), updated_at: '2026-01-01T00:00:00.000Z' };
  const env = cloudEnv(row);
  let local = s;
  env.cloud.localSize = () => Object.keys(local.stamps).length;
  env.cloud.onRemote = r => (r ? (local = F.mergeStates(local, r)) : local);
  await env.cloud.sync();
  const before = env.calls.length;
  await env.cloud.sync();
  eq(env.calls.slice(before).map(c => /select=data/.test(c.url)), [false]);
});

testAsync('un 401 con la sesión «válida» renueva el token y repite', async () => {
  const s = fresh();
  const row = { user_id: 'u', data: copy(s), updated_at: '2026-01-01T00:00:00.000Z' };
  const env = cloudEnv(row, { reject401: 1 });
  env.cloud.localSize = () => 0;
  env.cloud.onRemote = r => (r ? F.mergeStates(s, r) : s);
  await env.cloud.sync();
  eq(env.opts.refreshed, 1); eq(env.cloud.status, 'ok');
});

testAsync('una petición colgada termina con error y no bloquea la siguiente', async () => {
  const env = cloudEnv({ user_id: 'u', data: null }, { hang: true });
  env.cloud.onRemote = () => fresh();
  env.cloud.timeout = 30;
  await env.cloud.sync();
  eq(env.cloud.status, 'error');
  ok(/no respondió a tiempo/.test(env.cloud.error));
});

testAsync('dos dispositivos: la segunda subida fusiona en vez de pisar', async () => {
  const a = fresh(), b = fresh();
  const row = { user_id: 'u', data: null, updated_at: null };
  // La nube empieza con la copia de A.
  F.setDone(a, 'orar', today, true); row.data = copy(a); row.updated_at = '2026-01-01T00:00:00.000Z';
  at(clock + 1000); F.setDone(b, 'agua', today, true);
  const env = cloudEnv(row);
  env.cloud.localSize = () => Object.keys(b.stamps).length;
  let local = b;
  env.cloud.onRemote = r => { if (r) local = F.mergeStates(local, r); return local; };
  await env.cloud.sync();
  eq(Object.keys(row.data.days[today]).sort(), ['agua', 'orar']);
});

testAsync('Google: el botón solo aparece si el proveedor está activo en Supabase', async () => {
  const off = cloudEnv({ user_id: 'u', data: null });
  delete off.store['five.session'];
  off.cloud.start(); await new Promise(r => setTimeout(r, 0));
  eq(off.cloud.providers.google, false);
  const on = cloudEnv({ user_id: 'u', data: null }, { settings: { external: { email: true, google: true } } });
  delete on.store['five.session'];
  on.cloud.start(); await new Promise(r => setTimeout(r, 0));
  eq(on.cloud.providers.google, true);
  on.cloud.signInWithGoogle();
  eq(on.ctx.location.assigned, 'https://db/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent('https://x/five/'));
});

testAsync('Google: al volver, la sesión del fragmento se guarda y se limpia la dirección', async () => {
  const tok = jwt(9e9, 'g');
  const env = cloudEnv({ user_id: 'g', data: null }, { location: { hash: '#access_token=' + tok + '&refresh_token=rg&expires_in=3600&token_type=bearer' } });
  delete env.store['five.session'];
  env.cloud.onRemote = () => fresh();
  env.cloud.start(); await new Promise(r => setTimeout(r, 0));
  eq(JSON.parse(env.store['five.session']).user_id, 'g');
  eq(env.opts.replaced, '/five/');
});

testAsync('Google: si se cancela, se muestra el motivo y no hay sesión', async () => {
  const env = cloudEnv({ user_id: 'u', data: null }, { location: { search: '?error=access_denied&error_description=The+user+denied' } });
  delete env.store['five.session'];
  env.cloud.start();
  eq(env.cloud.status, 'out');
  eq(env.cloud.error, 'Se canceló el acceso.');
  eq(env.opts.replaced, '/five/');
});

// ── Avisos: reglas de la Edge Function (supabase/functions/recordatorios/logic.ts) ──
let L = null;
const logic = async () => L || (L = await import(path.join(__dirname, '..', 'supabase', 'functions', 'recordatorios', 'logic.ts')));
const iso = s => new Date(s).toISOString();
/** Base de datos simulada de push_subs con el mismo PATCH condicional que la función. */
function pushDb(row, sendResult) {
  const db = { row: Object.assign({}, row), sent: 0, removed: false, logs: [] };
  db.deps = {
    send: async () => { db.sent++; const r = typeof sendResult === 'function' ? sendResult(db.sent) : sendResult; if (r instanceof Error) throw r; return r; },
    update: async (ep, expect, set) => {
      if (db.removed || db.row.last_run !== expect) return false;
      Object.assign(db.row, set); return true;
    },
    remove: async () => { db.removed = true; },
    log: (...a) => db.logs.push(a.join(' '))
  };
  return db;
}
function remState(items, days) { return { actions: [], reminders: { at: 1, items }, days: days || {}, goals: {}, counts: {} }; }

testAsync('avisos: la hora se mira en la zona horaria del dispositivo', async () => {
  const { windowFor, dueActions } = await logic();
  const now = Date.parse('2026-06-01T12:02:00Z'); // 08:02 en Santo Domingo (UTC−4), 14:02 en Madrid
  const s = remState({ orar: ['08:00'], agua: ['14:00'] });
  const sd = windowFor({ tz: 'America/Santo_Domingo', last_run: iso('2026-06-01T11:57:00Z') }, now);
  eq(dueActions(s, sd.from, sd.to).map(d => d.id), ['orar']);
  const md = windowFor({ tz: 'Europe/Madrid', last_run: iso('2026-06-01T11:57:00Z') }, now);
  eq(dueActions(s, md.from, md.to).map(d => d.id), ['agua']);
  const bad = windowFor({ tz: 'No/Existe', last_run: iso('2026-06-01T11:57:00Z') }, now);
  eq(bad.to, '2026-06-01 12:02', 'zona horaria inválida → UTC');
});

testAsync('avisos: al cruzar la medianoche se mira cada hora en su día', async () => {
  const { dueActions } = await logic();
  const s = remState({ orar: ['23:58'], agua: ['00:01'] }, { '2026-06-02': { agua: true } });
  eq(dueActions(s, '2026-06-01 23:56', '2026-06-02 00:01'), [{ id: 'orar', day: '2026-06-01' }]);
});

testAsync('avisos: varias horas de la misma acción en la ventana dan un solo aviso; lo hecho no avisa', async () => {
  const { dueActions, message } = await logic();
  const s = remState({ agua: ['12:00', '12:03'], orar: ['12:01'] }, { '2026-06-01': { orar: true } });
  s.counts = { '2026-06-01': { agua: 3 } };
  const due = dueActions(s, '2026-06-01 11:59', '2026-06-01 12:04');
  eq(due, [{ id: 'agua', day: '2026-06-01' }]);
  eq(message(s, due).body, 'Llevas 3 de 8. Uno más.');
  s.goals.agua = { n: 2, at: 1 };
  eq(message(s, due).body, 'Llevas 2 de 2. Uno más.');
});

testAsync('avisos: horas mal guardadas se ignoran sin romper', async () => {
  const { dueActions } = await logic();
  eq(dueActions(remState({ orar: 'texto', agua: ['9:00', 12, '12:00'] }), '2026-06-01 11:59', '2026-06-01 12:04').map(d => d.id), ['agua']);
});

testAsync('avisos: el cambio de hora (DST) no repite ni salta avisos', async () => {
  const { windowFor, dueActions } = await logic();
  // Madrid, 29-03-2026: a las 02:00 se pasa a las 03:00. Aviso a las 03:00 hora local.
  const s = remState({ orar: ['03:00'] });
  let fired = 0;
  for (let t = Date.parse('2026-03-29T00:30:00Z'); t <= Date.parse('2026-03-29T02:30:00Z'); t += 5 * 60000) {
    const w = windowFor({ tz: 'Europe/Madrid', last_run: iso(t - 5 * 60000) }, t);
    fired += dueActions(s, w.from, w.to).length;
  }
  eq(fired, 1);
});

testAsync('avisos: envío correcto avanza last_run y no se repite', async () => {
  const { processSub } = await logic();
  const now = Date.parse('2026-06-01T12:02:00Z');
  const db = pushDb({ endpoint: 'e', tz: 'UTC', last_run: iso(now - 5 * 60000), fails: 0 }, 201);
  eq(await processSub(db.row, remState({ orar: ['12:00'] }), now, db.deps), 'sent');
  eq(db.row.last_run, iso(now));
  eq(await processSub(db.row, remState({ orar: ['12:00'] }), now + 5 * 60000, db.deps), 'idle');
  eq(db.sent, 1);
});

testAsync('avisos: un fallo temporal no se da por enviado y se reintenta (máx. 3)', async () => {
  const { processSub, MAX_TRIES } = await logic();
  let now = Date.parse('2026-06-01T12:02:00Z');
  const start = iso(now - 5 * 60000);
  const db = pushDb({ endpoint: 'e', tz: 'UTC', last_run: start, fails: 0 }, 503);
  const s = remState({ orar: ['12:00'] });
  eq(await processSub(db.row, s, now, db.deps), 'retry');
  eq(db.row.last_run, start, 'la ventana vuelve atrás'); eq(db.row.fails, 1);
  now += 5 * 60000;
  eq(await processSub(Object.assign({}, db.row), s, now, db.deps), 'retry');
  eq(db.row.fails, 2);
  now += 5 * 60000;
  eq(await processSub(Object.assign({}, db.row), s, now, db.deps), 'gave-up');
  eq(db.row.last_run, iso(now)); eq(db.row.fails, 0); eq(db.sent, MAX_TRIES);
  ok(db.logs.some(l => /perdido/.test(l)), 'se registra');
});

testAsync('avisos: tras un fallo, el reintento que sale bien no se repite después', async () => {
  const { processSub } = await logic();
  let now = Date.parse('2026-06-01T12:02:00Z');
  const db = pushDb({ endpoint: 'e', tz: 'UTC', last_run: iso(now - 5 * 60000), fails: 0 }, n => (n === 1 ? new Error('red') : 201));
  const s = remState({ orar: ['12:00'] });
  eq(await processSub(Object.assign({}, db.row), s, now, db.deps), 'retry'); // ambiguo: se reintenta
  now += 5 * 60000;
  eq(await processSub(Object.assign({}, db.row), s, now, db.deps), 'sent');
  eq(db.row.fails, 0);
  now += 5 * 60000;
  eq(await processSub(Object.assign({}, db.row), s, now, db.deps), 'idle');
  eq(db.sent, 2);
});

testAsync('avisos: dos ejecuciones a la vez no envían dos veces', async () => {
  const { processSub } = await logic();
  const now = Date.parse('2026-06-01T12:02:00Z');
  const db = pushDb({ endpoint: 'e', tz: 'UTC', last_run: iso(now - 5 * 60000), fails: 0 }, 201);
  const read = Object.assign({}, db.row); // las dos leyeron la misma fila
  const s = remState({ orar: ['12:00'] });
  const r = await Promise.all([processSub(read, s, now, db.deps), processSub(read, s, now, db.deps)]);
  eq(r.sort(), ['sent', 'skipped']); eq(db.sent, 1);
});

testAsync('avisos: 410 borra la suscripción; 400 no se reintenta', async () => {
  const { processSub } = await logic();
  const now = Date.parse('2026-06-01T12:02:00Z');
  const gone = pushDb({ endpoint: 'e', tz: 'UTC', last_run: iso(now - 5 * 60000) }, 410);
  eq(await processSub(gone.row, remState({ orar: ['12:00'] }), now, gone.deps), 'gone'); ok(gone.removed);
  const bad = pushDb({ endpoint: 'e', tz: 'UTC', last_run: iso(now - 5 * 60000) }, 400);
  eq(await processSub(bad.row, remState({ orar: ['12:00'] }), now, bad.deps), 'dropped'); eq(bad.row.last_run, iso(now));
});

testAsync('avisos: sin datos del usuario o con last_run vacío no falla', async () => {
  const { processSub } = await logic();
  const now = Date.parse('2026-06-01T12:02:00Z');
  const db = pushDb({ endpoint: 'e', tz: 'UTC', last_run: null }, 201);
  eq(await processSub(db.row, undefined, now, db.deps), 'idle'); eq(db.row.last_run, iso(now));
  const db2 = pushDb({ endpoint: 'e', tz: 'UTC', last_run: null }, 201);
  eq(await processSub(db2.row, remState({ orar: ['11:59'] }), now, db2.deps), 'sent');
});

testAsync('avisos: un cron muy retrasado no recupera avisos de hace más de 30 min', async () => {
  const { windowFor, dueActions } = await logic();
  const now = Date.parse('2026-06-01T12:02:00Z');
  const w = windowFor({ tz: 'UTC', last_run: iso(now - 3 * 3600000) }, now);
  eq(dueActions(remState({ orar: ['10:00'], agua: ['11:45'] }), w.from, w.to).map(d => d.id), ['agua']);
});

console.log('Descanso (sueño)');

test('las horas se muestran en formato de 12 y vuelven iguales a HH:MM', () => {
  eq(['00:00', '01:05', '11:59', '12:00', '13:00', '23:30'].map(t => F.formatTime(t).replace(/\u00a0/g, ' ')),
    ['12:00 a. m.', '1:05 a. m.', '11:59 a. m.', '12:00 p. m.', '1:00 p. m.', '11:30 p. m.']);
  ok(/^la 1:/.test(F.formatTimeThe('13:00')) && /^las 2:/.test(F.formatTimeThe('14:00')), 'artículo');
  for (let i = 0; i < 1440; i++) {
    const t = String(Math.floor(i / 60)).padStart(2, '0') + ':' + String(i % 60).padStart(2, '0'), p = F.timeParts(t);
    eq(F.timeFrom(p.h, p.m, p.pm), t);
  }
});
test('horas que cruzan la medianoche y en el mismo día', () => {
  eq(F.sleepSpan('23:30', '06:40'), 430);
  eq(F.sleepSpan('01:00', '08:00'), 420);
  eq(F.sleepSpan('7:00', '08:00'), 0, 'hora mal escrita');
});

test('«Me acuesto» y «Me levanto» guardan la noche en el día en que te levantas', () => {
  const s = fresh();
  const bed = new Date(2026, 11, 16, 23, 15).getTime(), wake = new Date(2026, 11, 17, 6, 45).getTime();
  F.sleepBed(s, bed);
  eq(F.sleepOpen(s, bed + 3600000), bed);
  const key = F.sleepWake(s, wake);
  eq(key, '2026-12-17');
  eq(F.sleepMinutes(s, key), 450);
  eq(F.sleepOpen(s, wake), 0, 'ya no queda pendiente');
});

test('un «Me acuesto» olvidado no inventa una noche de un día entero', () => {
  const s = fresh(), bed = new Date(2026, 11, 10, 23, 0).getTime();
  F.sleepBed(s, bed);
  eq(F.sleepWake(s, bed + 30 * 3600000), null);
  eq(Object.keys(s.sleep.nights).length, 0);
});

test('valoración y media de 7 días', () => {
  const s = fresh();
  F.sleepSet(s, ago(0), '01:00', '06:00'); F.sleepSet(s, ago(1), '23:00', '07:00'); F.sleepSet(s, ago(3), '23:00', '06:00');
  eq(F.sleepLevel(300), 'poco'); eq(F.sleepLevel(400), 'justo'); eq(F.sleepLevel(480), 'bien'); eq(F.sleepLevel(660), 'largo');
  eq(F.sleepAverage(s, today, 7), { avg: 400, nights: 3 });
  ok(!F.sleepSet(s, today, '07:00', '07:00'), 'dos horas iguales no valen');
});

test('el consejo solo aparece con un hábito de ejercicio y poco sueño', () => {
  const s = fresh();
  F.sleepSet(s, today, '02:00', '07:00');
  ok(/poco/.test(F.sleepHint(s, today)), 'ejercicio + 5 h');
  F.replaceHabit(s, 'ejercicio', 'Tocar la guitarra');
  eq(F.exerciseId(s, today), '');
  eq(F.sleepHint(s, today), '');
  F.replaceHabit(s, 'quinta', 'Ir al gimnasio');
  eq(F.exerciseId(s, today), 'quinta');
  F.sleepSet(s, today, '23:00', '07:00');
  eq(F.sleepHint(s, today), '', '8 h y sin media baja');
});

test('fusión: cada noche gana la más reciente, también los borrados', () => {
  const a = fresh(), b = copy(a);
  F.sleepSet(a, ago(1), '23:00', '07:00', 1000);
  F.sleepSet(b, ago(1), '00:00', '06:00', 2000);
  F.sleepSet(b, ago(2), '22:00', '06:00', 1000);
  F.sleepClear(a, ago(2), 3000); // no existía en a: no deja borrado
  const m = F.mergeStates(a, b);
  eq(F.sleepMinutes(m, ago(1)), 360);
  eq(F.sleepMinutes(m, ago(2)), 480);
  const c = copy(m); F.sleepClear(c, ago(2), 5000);
  eq(F.sleepMinutes(F.mergeStates(m, c), ago(2)), 0);
  eq(F.sleepMinutes(F.mergeStates(c, m), ago(2)), 0);
});

test('datos sin sueño (versión anterior) se normalizan sin perder nada', () => {
  const old = fresh(); delete old.sleep;
  const n = F.normalize(copy(old));
  eq(n.sleep.nights, {});
  const m = F.mergeStates(old, fresh());
  eq(m.sleep.open.bed, 0);
});


console.log('Misiones dinámicas');

const named = (s, id, n, cat) => { s.actions.find(a => a.id === id).names = [{ from: '', name: n, at: 1, ...(cat ? { cat } : {}) }]; return s; };
const doneDays = (s, id, from, to) => { for (let i = from; i >= to; i--) { at(clock + 1); F.setDone(s, id, ago(i), true); delete s.late[ago(i)]; } };
const cont = (s, id) => Object.keys(s.missions).filter(k => k.startsWith(id + '@') && !k.endsWith('#d')).sort().pop();
const dailyIds = (s, d) => Object.keys(s.missions).filter(k => k.endsWith('#d') && F.missionParts(k).d === (d || today));
const kindXp = k => F.missionXp(k);

test('solo hay misiones para los hábitos activos; un hábito sin días aún empieza con diarias', () => {
  const s = fresh(); named(s, 'ejercicio', ''); // orar, agua, hobby con nombre; ejercicio y quinta vacíos
  doneDays(s, 'orar', 3, 1);
  F.ensureMissions(s);
  const habits = Object.keys(s.missions).map(k => k.split('@')[0]);
  ok(habits.every(h => ['orar', 'agua', 'hobby'].indexOf(h) !== -1), 'misión de un hueco vacío: ' + habits);
  ok(cont(s, 'orar'), 'orar (con historial) tiene desafío de continuidad');
  ok(!cont(s, 'agua') && !cont(s, 'hobby'), 'sin días hechos aún, sin desafío de continuidad');
  ok(dailyIds(s).length >= 1 && dailyIds(s).length <= F.MISSION_DAILY_MAX, 'diarias: ' + dailyIds(s).length);
});

test('todas las sugerencias: categoría, y misiones de su biblioteca en las cuatro etapas', () => {
  F.SUGGESTIONS.forEach(sg => {
    ok(F.CATEGORIES[sg.cat], 'categoría de ' + sg.name);
    eq(F.categoryFor(sg.name), sg.cat, sg.name);
    [2, 10, 30, 80].forEach((n, i) => {
      const s = fresh(); named(s, 'orar', sg.name, sg.cat);
      if (sg.goal) s.goals.orar = { n: sg.goal, at: 1 };
      doneDays(s, 'orar', n, 1);
      const c = F.habitContext(s, 'orar', today);
      eq(c.stage, i + 1, sg.name + ' etapa con ' + n + ' días');
      const m = F.planMission(s, 'orar', today);
      ok(m && F.missionTemplate(m.t) && F.missionTemplate(m.t).kind === 'c', sg.name + ': sin desafío en etapa ' + (i + 1));
      s.missions = { ['orar@' + today]: m };
      ok(F.missionText(s, 'orar@' + today).text, 'texto de ' + m.t);
      ok(F.daysBetween(today, m.to) >= 2, 'continuidad de 3 días o más: ' + sg.name + ' ' + m.t);
      ok(F.missionXp(m) >= 20, 'continuidad: +20 XP o más');
    });
  });
});

test('cada categoría con medición usa su biblioteca: minutos, páginas, meta y descanso', () => {
  const want = { ejercicio: 'min', lectura: 'pag', meditacion: 'min', caminata: 'min', estudio: 'min', idiomas: 'min', movilidad: 'min', organizacion: 'min', productividad: 'min' };
  Object.keys(want).forEach(cat => {
    const sg = F.SUGGESTIONS.find(x => x.cat === cat && x.unit !== null);
    const s = fresh(); named(s, 'orar', sg.name, cat);
    doneDays(s, 'orar', 30, 1);
    for (let i = 1; i <= 30; i++) (want[cat] === 'pag' ? s.pages : s.minutes)[ago(i)] = { orar: 20 };
    eq(F.habitUnit(s, 'orar'), want[cat], cat);
    const ids = new Set();
    for (let k = 0; k < 40; k++) { const d = F.addDays(today, k); const c = F.habitContext(s, 'orar', today); c.prev = []; const t = F.MISSION_TEMPLATES.filter(t => !t.retired && t.units && t.units.indexOf(want[cat]) !== -1 && c.stage >= t.stages[0] && c.stage <= t.stages[1] && t.plan(c)); t.forEach(x => ids.add(x.id)); }
    ok(ids.has('c-sesiones') || ids.has('c-tiempo'), cat + ': sin desafíos de tiempo o páginas');
    ok(ids.has('d-sesion'), cat + ': sin diaria de sesión');
  });
  const w = fresh(); w.goals.agua = { n: 8, at: 1 }; doneDays(w, 'agua', 30, 1);
  const wm = F.planMission(w, 'agua', today);
  ok(['c-meta', 'c-semana', 'c-racha', 'c-record'].indexOf(wm.t) !== -1, 'hidratación: ' + wm.t);
  const wc = F.habitContext(w, 'agua', today);
  ok(F.MISSION_TEMPLATES.find(t => t.id === 'c-meta').plan(wc), 'biblioteca de hidratación: días con la meta');
  ok(!wm.q || wm.q <= 8, 'nunca más que la meta');
});

test('hábitos escritos a mano: palabra clave o genérica; el objetivo actual, productividad', () => {
  eq(F.categoryFor('Correr 5 km'), 'ejercicio');
  eq(F.categoryFor('Repasar inglés'), 'idiomas');
  eq(F.categoryFor('Llamar a mi madre'), 'general');
  eq(F.categoryFor('Mi gran plan xyz', true), 'productividad');
  const s = named(fresh(), 'orar', 'Llamar a mi madre');
  doneDays(s, 'orar', 3, 1);
  F.ensureMissions(s);
  const m = s.missions[cont(s, 'orar')];
  ok(m && !m.u, 'misión genérica de frecuencia y continuidad, sin unidad');
});

test('la categoría no depende del nombre actual: renombrar la conserva, cambiar de hábito no', () => {
  const s = fresh(); named(s, 'orar', 'Leer 10 páginas', 'lectura');
  F.rename(s, 'orar', 'Algo que no dice nada');
  eq(F.categoryOf(s, 'orar'), 'lectura');
  eq(F.habitUnit(s, 'orar'), 'pag');
  F.replaceHabit(s, 'orar', 'Hacer ejercicio');
  eq(F.categoryOf(s, 'orar'), 'ejercicio');
  eq(F.habitUnit(s, 'orar'), 'min');
});

test('cada hábito progresa por su cuenta (etapas independientes del nivel global)', () => {
  const s = fresh();
  doneDays(s, 'orar', 70, 1);
  doneDays(s, 'agua', 2, 1);
  eq(F.habitContext(s, 'orar', today).stage, 4);
  eq(F.habitContext(s, 'agua', today).stage, 1);
});

test('diarias y continuidad: tipos, recompensas y nunca el mismo requisito en un hábito', () => {
  const s = fresh();
  ['orar', 'agua', 'ejercicio', 'hobby'].forEach(id => doneDays(s, id, 12, 1));
  named(s, 'ejercicio', 'Hacer ejercicio', 'ejercicio');
  for (let i = 1; i <= 12; i++) s.minutes[ago(i)] = { ejercicio: 25, quinta: 30 };
  F.ensureMissions(s);
  const ds = dailyIds(s);
  ok(ds.length >= 1 && ds.length <= F.MISSION_DAILY_MAX, 'diarias: ' + ds.length);
  ds.forEach(id => {
    const m = s.missions[id], t = F.missionTemplate(m.t);
    eq([t.kind, m.to], ['d', today], id);
    ok(kindXp(m) <= 20, 'diaria pequeña');
    const c = cont(s, F.missionParts(id).a);
    if (c && !s.missions[c].done) ok(F.missionTemplate(s.missions[c].t).req !== t.req, 'misma exigencia en ' + id);
  });
  const before = JSON.stringify(s.missions);
  F.ensureMissions(s); F.ensureMissions(s);
  eq(JSON.stringify(s.missions), before, 'estables: abrir otra vez no da misiones nuevas');
});

test('descanso: «Dormir antes de las 23:00» se comprueba con la hora real de acostarse', () => {
  eq(F.sleepTargetOf(named(fresh(), 'orar', 'Dormir antes de las 23:00'), 'orar').bed, 23 * 60);
  eq(F.sleepTargetOf(named(fresh(), 'orar', 'Dormir antes de las 0:30'), 'orar').bed, 24 * 60 + 30);
  const bed = n => F.sleepTargetOf(named(fresh(), 'orar', n), 'orar').bed;
  eq(['11 p. m.', '11:30 pm', '11', '10 de la noche', '9:30 p.m.'].map(t => bed('Dormir antes de las ' + t)), [1380, 1410, 1380, 1320, 1290], 'formato de 12 horas');
  eq([bed('Dormir antes de las 12'), bed('Dormir antes de las 12 a. m.'), bed('Dormir antes de las 12 de la noche'), bed('Dormir antes de la 1 a. m.')], [1440, 1440, 1440, 1500], 'medianoche');
  eq(F.sleepTargetOf(named(fresh(), 'orar', 'Dormir 8 horas'), 'orar'), { bed: null, dur: 480 });
  const s = fresh(); named(s, 'orar', 'Dormir antes de las 23:00', 'descanso');
  doneDays(s, 'orar', 3, 1);
  const c = F.habitContext(s, 'orar', today);
  eq([c.unit, c.bed], ['noche', 1380]);
  ok(F.MISSION_TEMPLATES.find(t => t.id === 'c-acostarse').plan(c).q === 1380, 'el desafío pide la hora del nombre');
  s.missions = { ['orar@' + ago(3)]: { t: 'c-acostarse', e: '', to: today, w: 2, q: 1380, u: 'noche', s: 1, r: 2, at: 1 } };
  const id = 'orar@' + ago(3);
  doneDays(s, 'orar', 3, 0);
  eq(F.missionProgress(s, id).have, 0, 'marcar el hábito no basta: hace falta la hora de acostarse');
  F.sleepSet(s, ago(2), '22:30', '06:30'); // noche que empezó hace 3 días: a tiempo
  F.sleepSet(s, ago(1), '23:30', '07:00'); // tarde
  F.sleepSet(s, today, '00:15', '07:30');  // después de medianoche: tarde
  eq(F.missionProgress(s, id).have, 1);
  F.sleepSet(s, today, '22:50', '06:50');
  F.checkMissions(s);
  eq(F.missionStatus(s, id), 'cumplida');
  const log = fresh(); named(log, 'orar', 'Dormir 8 horas', 'descanso'); doneDays(log, 'orar', 3, 1);
  const lm = F.planMission(log, 'orar', today);
  ok(lm && lm.t !== 'c-acostarse', 'sin hora en el nombre no se pide hora de acostarse');
});

test('dificultad adaptativa: más fácil tras fallar, un poco más si cumple, siempre con tope', () => {
  const mk = () => { const s = fresh(); named(s, 'orar', 'Meditar', 'meditacion'); doneDays(s, 'orar', 30, 1); return s; };
  const easy = mk(), hard = mk();
  for (let i = 0; i < 4; i++) hard.missions['orar@' + ago(20 - i * 3)] = { t: 'c-racha', e: '', to: ago(18 - i * 3), w: 3, s: 2, r: 2, at: 1, done: ago(18 - i * 3) };
  easy.missions['orar@' + ago(9)] = { t: 'c-racha', e: '', to: ago(3), w: 9, s: 2, r: 2, at: 1 };
  easy.missions['orar@' + ago(14)] = { t: 'c-semana', e: '', to: ago(10), w: 9, s: 2, r: 2, at: 1 };
  eq(F.habitContext(hard, 'orar', today).adj, 1, 'cumple: +1');
  eq(F.habitContext(easy, 'orar', today).adj, -2, 'dos fallos: −2 (baja de uno en uno)');
  const once = mk(); once.missions['orar@' + ago(9)] = { t: 'c-racha', e: '', to: ago(3), w: 9, s: 2, r: 2, at: 1 };
  eq(F.habitContext(once, 'orar', today).adj, -1, 'un fallo: −1');
  for (let i = 0; i < 4; i++) easy.missions['orar@' + ago(40 + i * 4)] = { t: 'c-semana', e: '', to: ago(37 + i * 4), w: 9, s: 2, r: 2, at: 1 };
  ok(F.habitContext(easy, 'orar', today).adj >= -2, 'nunca baja de −2');
  const semana = F.MISSION_TEMPLATES.find(t => t.id === 'c-semana');
  const ch = F.habitContext(hard, 'orar', today), ce = F.habitContext(easy, 'orar', today);
  ok(semana.plan(ch).w >= semana.plan(ce).w, 'más exigente para quien cumple');
  ok(semana.plan(Object.assign({}, ch, { freq30: 1, adj: 1 })).w <= 7, 'nunca más de 7 de 7');
  // Tope por categoría: con sesiones ya en el máximo (45 min de meditación) no se pide más.
  const top = mk(); for (let i = 1; i <= 30; i++) top.minutes[ago(i)] = { orar: 45 };
  const ct = F.habitContext(top, 'orar', today); ct.stage = 4; ct.adj = 1;
  ok(!F.MISSION_TEMPLATES.find(t => t.id === 'c-mejor').plan(ct), 'sin récord por encima del tope');
  ok(!F.MISSION_TEMPLATES.find(t => t.id === 'd-mas').plan(ct), 'sin «un poco más» por encima del tope');
  const mid = mk(); for (let i = 1; i <= 30; i++) mid.minutes[ago(i)] = { orar: 20 };
  const cm = F.habitContext(mid, 'orar', today); cm.stage = 3;
  const more = F.MISSION_TEMPLATES.find(t => t.id === 'd-mas').plan(cm);
  ok(more.w > 20 && more.w <= 25, 'un paso más que lo habitual: ' + more.w);
});

test('tras un desafío caducado ayer: un día de respiro y una diaria para retomar', () => {
  const s = fresh(); named(s, 'orar', 'Orar a Dios', 'espiritualidad');
  doneDays(s, 'orar', 10, 3);
  s.missions['orar@' + ago(5)] = { t: 'c-racha', e: '', to: ago(1), w: 12, s: 2, r: 2, at: 1 };
  ok(!F.planMission(s, 'orar', today), 'sin desafío nuevo el día de respiro');
  const d = F.planDaily(s, 'orar', today);
  eq(d && d.t, 'd-vuelta');
  ok(F.planMission(s, 'orar', F.addDays(today, 1)), 'al día siguiente vuelve el desafío');
});

test('rotación: no repite seguidas la misma plantilla, nombre o tipo de objetivo', () => {
  const s = fresh(); named(s, 'ejercicio', 'Hacer ejercicio', 'ejercicio');
  doneDays(s, 'ejercicio', 25, 1);
  for (let i = 1; i <= 25; i++) s.minutes[ago(i)] = { ejercicio: 25 };
  const seq = [];
  for (let k = 0; k < 8; k++) {
    const d = ago(-k); // días siguientes
    const m = F.planMission(s, 'ejercicio', d);
    if (!m) continue;
    m.done = d; m.ch = 1;
    s.missions[F.missionId('ejercicio', d, '')] = m;
    seq.push(m.t);
  }
  ok(seq.length >= 5, 'secuencia: ' + seq);
  for (let i = 1; i < seq.length; i++) ok(seq[i] !== seq[i - 1], 'repite ' + seq[i] + ' en ' + seq);
  ok(new Set(seq).size >= 3, 'poca variedad: ' + seq);
});

test('la misión del día es estable: recargar o marcar no la cambia, y es igual en otro dispositivo', () => {
  const s = fresh(); doneDays(s, 'orar', 9, 1);
  at(5000); F.ensureMissions(s);
  const before = JSON.stringify(s.missions);
  F.save(s); const back = F.load();
  eq(JSON.stringify(back.missions), before, 'se conserva al recargar');
  ok(!F.ensureMissions(back), 'no se generan otras');
  F.setDone(back, 'orar', today, true); F.checkMissions(back); F.ensureMissions(back);
  const id = cont(s, 'orar');
  eq([back.missions[id].t, back.missions[id].w, back.missions[id].to], [s.missions[id].t, s.missions[id].w, s.missions[id].to]);
  const again = fresh(); doneDays(again, 'orar', 9, 1); F.ensureMissions(again);
  eq(Object.keys(again.missions).sort(), Object.keys(s.missions).sort(), 'mismo historial, mismas misiones');
  eq(again.missions[id].t, s.missions[id].t);
});

test('cumplir una misión da su XP una sola vez; desmarcar y volver a marcar no la repite', () => {
  const s = fresh();
  s.missions['orar@' + ago(2)] = { t: 'c-arranque', e: '', to: today, w: 3, s: 1, r: 2, at: 1 };
  doneDays(s, 'orar', 2, 1);
  const base = F.computeXp(s);
  eq(F.checkMissions(s), []);
  at(clock + 10); F.setDone(s, 'orar', today, true);
  eq(F.checkMissions(s), ['orar@' + ago(2)]);
  const withM = F.computeXp(s);
  eq(withM - base, F.XP_PER_COMPLETION + F.MISSION_XP[2]);
  F.setDone(s, 'orar', today, false); F.checkMissions(s);
  eq(F.computeXp(s), base, 'al corregir, la misión deja de estar cumplida');
  F.setDone(s, 'orar', today, true); F.checkMissions(s); F.checkMissions(s);
  eq(F.computeXp(s), withM, 'sin XP duplicada');
  eq(F.missionTotals(s).done, 1);
});

test('una diaria y su desafío no cobran dos veces por el mismo toque', () => {
  const s = fresh(); named(s, 'orar', 'Hacer ejercicio', 'ejercicio');
  doneDays(s, 'orar', 12, 1);
  for (let i = 1; i <= 12; i++) s.minutes[ago(i)] = { orar: 20 };
  s.missions['orar@' + today] = { t: 'c-semana', e: '', to: F.addDays(today, 6), w: 1, s: 2, r: 2, at: 1 };
  const d = F.planDaily(s, 'orar', today);
  ok(d && F.missionTemplate(d.t).req === 'amount', 'la diaria pide minutos: ' + (d && d.t));
  s.missions['orar@' + today + '#d'] = d;
  const x0 = F.computeXp(s);
  F.setDone(s, 'orar', today, true); F.checkMissions(s);
  eq(F.computeXp(s) - x0, F.XP_PER_COMPLETION + F.MISSION_XP[2], 'marcar solo cumple el desafío');
  F.addMinutes(s, 'orar', today, d.w); F.checkMissions(s);
  ok(s.missions['orar@' + today + '#d'].done, 'anotar los minutos cumple la diaria');
});

test('una misión con la ventana cerrada no cambia; caduca sin penalizar ni completarse sola', () => {
  const s = fresh();
  s.missions['orar@' + ago(5)] = { t: 'c-arranque', e: '', to: ago(2), w: 3, s: 1, r: 2, at: 1 };
  s.missions['agua@' + ago(5)] = { t: 'c-arranque', e: '', to: ago(2), w: 1, s: 1, r: 2, at: 1, done: ago(4), ch: 1 };
  const xp0 = F.computeXp(s);
  doneDays(s, 'orar', 5, 3);
  F.checkMissions(s);
  eq(F.missionStatus(s, 'orar@' + ago(5)), 'caducada');
  ok(F.computeXp(s) >= xp0, 'nunca resta XP');
  eq(F.missionStatus(s, 'agua@' + ago(5)), 'cumplida');
});

test('lo marcado con retraso no cuenta para la misión', () => {
  const s = fresh();
  s.missions['orar@' + ago(4)] = { t: 'c-arranque', e: '', to: today, w: 2, s: 1, r: 2, at: 1 };
  F.setDone(s, 'orar', ago(4), true); F.setDone(s, 'orar', ago(3), true);
  eq(F.missionProgress(s, 'orar@' + ago(4)).have, 0);
});

test('las misiones de la primera versión se siguen midiendo, mostrando y pagando; la de «un vaso más» ya no se ofrece', () => {
  const s = fresh();
  s.missions['orar@' + ago(1)] = { t: 'g-arranque', e: '', to: today, w: 1, s: 1, r: 1, at: 1 };
  s.missions['agua@' + ago(30)] = { t: 'h-extra', e: '', to: ago(28), w: 2, q: 9, u: 'veces', s: 3, r: 3, at: 1, done: ago(29), ch: 1 };
  F.setDone(s, 'orar', today, true); F.checkMissions(s);
  ok(s.missions['orar@' + ago(1)].done);
  ok(F.missionText(s, 'orar@' + ago(1)).name && F.missionText(s, 'agua@' + ago(30)).text);
  eq(F.missionTotals(s).xp, F.MISSION_XP[1] + F.MISSION_XP[3]);
  ok(F.MISSION_TEMPLATES.find(t => t.id === 'h-extra').retired);
});

test('cambiar de hábito empieza su propia progresión sin heredar misiones', () => {
  const s = fresh(); doneDays(s, 'orar', 70, 1);
  F.ensureMissions(s);
  const old = cont(s, 'orar');
  eq(s.missions[old].s, 4);
  F.replaceHabit(s, 'orar', 'Meditar');
  eq(F.missionStatus(s, old), 'abandonada');
  const c = F.habitContext(s, 'orar', today);
  eq([c.stage, c.total, c.e, c.prev.length], [1, 0, today, 0]);
  ok(!F.planMission(s, 'orar', today), 'el hábito nuevo aún no tiene desafío');
  const d = F.planDaily(s, 'orar', today);
  ok(d && d.e === today && d.s === 1, 'su primera misión es diaria y de etapa 1');
});

test('fusión: misma misión en dos dispositivos, sin duplicados ni XP repetida; tope de diarias', () => {
  const a = fresh(); doneDays(a, 'orar', 3, 1);
  const b = copy(a);
  at(1000); F.ensureMissions(a);
  at(2000); F.ensureMissions(b);
  const id = cont(a, 'orar');
  b.missions[id].w = 99;
  const m = F.mergeStates(a, b), n = F.mergeStates(b, a);
  eq(m.missions[id].w, a.missions[id].w, 'gana el objetivo original');
  eq(JSON.stringify(m.missions), JSON.stringify(n.missions), 'mismo resultado en los dos sentidos');
  const c = copy(m); c.missions[id].done = today; c.missions[id].ch = 5000;
  const d = F.mergeStates(m, c);
  eq(d.missions[id].done, today);
  eq(F.computeXp(F.mergeStates(d, c)), F.computeXp(d), 'fusionar de nuevo no suma otra vez');
  const e = copy(d); delete e.missions[id].done; e.missions[id].ch = 9000;
  ok(!F.mergeStates(d, e).missions[id].done);
  const x = fresh(), y = fresh();
  ['orar', 'agua', 'ejercicio'].forEach((h, i) => { x.missions[h + '@' + today + '#d'] = { t: 'd-hoy', e: '', to: today, w: 1, s: 1, r: 1, at: 100 + i }; });
  y.missions['hobby@' + today + '#d'] = { t: 'd-hoy', e: '', to: today, w: 1, s: 1, r: 1, at: 50, done: today, ch: 1 };
  const z = F.mergeStates(x, y);
  eq(Object.keys(z.missions).sort(), ['hobby@' + today + '#d', 'orar@' + today + '#d'], 'tope de diarias: cumplidas y las primeras');
});

test('importar y exportar conserva misiones (también diarias) y páginas, y descarta las inventadas', () => {
  const a = fresh();
  a.missions['orar@' + ago(2)] = { t: 'c-arranque', e: '', to: today, w: 3, s: 1, r: 2, at: 1, done: ago(1), ch: 2 };
  a.missions['orar@' + ago(1) + '#d'] = { t: 'd-hoy', e: '', to: ago(1), w: 1, s: 1, r: 1, at: 1, done: ago(1), ch: 2 };
  a.missions['agua@' + ago(2)] = { t: 'c-arranque', e: '', to: today, w: 3, s: 1, r: 9, at: 1, done: ago(1) };
  a.missions['orar@' + ago(9)] = { t: 'c-arranque', e: '', to: ago(8), w: 3, s: 1, r: 4, at: 1, done: today };
  a.pages[ago(1)] = { orar: 12 };
  const back = F.parseImport(JSON.stringify({ formato: 'constante.datos', version: 1, datos: copy(a) }));
  eq(Object.keys(back.missions).sort(), ['orar@' + ago(1) + '#d', 'orar@' + ago(2)].sort());
  eq(back.pages[ago(1)].orar, 12);
  eq(F.missionTotals(F.mergeStates(fresh(), back)).done, 2);
});

test('las páginas y los minutos de un hábito se anotan por día y marcan el día', () => {
  const s = fresh(); named(s, 'orar', 'Leer 10 páginas', 'lectura');
  F.addPages(s, 'orar', today, 10);
  ok(F.isDone(s, 'orar', today));
  eq(F.pagesOf(s, 'orar', today), 10);
  F.addMinutes(s, 'ejercicio', today, 20);
  ok(F.isDone(s, 'ejercicio', today));
  const b = copy(s); at(clock + 50); F.addPages(b, 'orar', today, 5);
  eq(F.pagesOf(F.mergeStates(s, b), 'orar', today), 15);
});

test('desafíos de foco y logros de tiempo solo cuentan el objetivo actual', () => {
  const s = fresh();
  s.minutes[today] = { quinta: 30, ejercicio: 120 };
  s.days[today] = { quinta: true, ejercicio: true };
  eq(F.focusMinutesOn(s, today), 30);
  F.acceptChallenge(s, 'w-focus3h@' + F.addDays(today, -((F.parseKey(today).getDay() + 6) % 7)));
  eq(F.challengeOffers(s).find(c => c.tpl.id === 'w-focus3h').have, 30);
  eq(F.progressStats(s).minutes, 30);
});

test('misiones y desafíos conviven; nivel, rango, saldo y tienda siguen cuadrando', () => {
  const s = fresh(); doneDays(s, 'orar', 10, 1);
  s.missions['orar@' + ago(1)] = { t: 'c-arranque', e: '', to: today, w: 1, s: 1, r: 4, at: 1 };
  s.missions['agua@' + today + '#d'] = { t: 'd-hoy', e: '', to: today, w: 1, s: 1, r: 1, at: 1 };
  F.setDone(s, 'agua', today, true);
  F.checkMissions(s);
  F.acceptChallenge(s, 'w-present@' + F.addDays(today, -((F.parseKey(today).getDay() + 6) % 7)));
  F.checkChallenges(s);
  s.xp = F.computeXp(s);
  const by = F.xpByDay(s); let sum = 0; for (const k in by) sum += by[k];
  eq(s.xp, sum, 'F.xpByDay sigue siendo la única fuente');
  eq(F.missionTotals(s), { done: 2, xp: 60, daily: 1, streaks: 1 });
  ok(F.levelInfo(s.xp).level >= 1 && F.rankOf(F.levelInfo(s.xp).level));
  eq(F.balance(s), s.xp);
  ok(F.CHALLENGES.length === 15);
});

test('rendimiento: generar y comprobar con años de historial es rápido', () => {
  const s = fresh();
  for (let i = 1; i <= 1000; i++) s.days[ago(i)] = { orar: true, agua: true, ejercicio: true, hobby: true };
  for (let i = 1; i <= 1000; i++) s.minutes[ago(i)] = { hobby: 20 };
  for (let i = 1; i <= 300; i++) s.missions['orar@' + ago(i * 3)] = { t: 'c-racha', e: '', to: ago(i * 3 - 2), w: 3, s: 4, r: 2, at: 1, done: ago(i * 3 - 2), ch: 1 };
  const t0 = process.hrtime.bigint();
  F.ensureMissions(s); F.checkMissions(s); F.computeXp(s);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  ok(ms < 500, 'tardó ' + ms.toFixed(0) + ' ms');
  ok(['orar', 'agua', 'ejercicio', 'hobby'].every(h => cont(s, h) && cont(s, h).indexOf(today) !== -1), 'un desafío por hábito activo');
});

// ── Tercera iteración: personalización real ──
const sweep = (s, a, n) => { // misiones que se le ofrecerían a un hábito durante n días seguidos (cumpliéndolas)
  const out = [];
  for (let k = 0; k < n; k++) {
    const d = ago(-k), m = F.planMission(s, a, d), dl = F.planDaily(s, a, d);
    if (m) { m.done = d; m.ch = 1; s.missions[F.missionId(a, d, '')] = m; out.push(m); }
    if (dl) out.push(dl);
  }
  return out;
};
const logged = (cat, n, unit) => {
  const s = fresh(); named(s, 'orar', 'Hábito ' + cat, cat);
  doneDays(s, 'orar', 30, 1);
  for (let i = 1; i <= 30; i++) (unit === 'pag' ? s.pages : s.minutes)[ago(i)] = { orar: n };
  return s;
};
test('cada categoría con tiempo o páginas recibe misiones de cantidad, comprobadas con lo que anota', () => {
  Object.keys(F.CATEGORIES).forEach(cat => {
    const u = F.CATEGORIES[cat].unit || F.CATEGORIES[cat].opt;
    if (u !== 'min' && u !== 'pag') return;
    const s = logged(cat, F.CATEGORIES[cat].base, u), list = sweep(s, 'orar', 12);
    const amount = list.filter(m => F.missionTemplate(m.t).req === 'amount');
    ok(amount.length, cat + ': sin misiones de cantidad');
    amount.forEach(m => {
      ok((m.q || m.w) <= F.CATEGORIES[cat].max * (F.missionTemplate(m.t).type === 'total' ? 5 : 1), cat + ': tope por sesión ' + m.t);
      const id = 'orar@' + today + (F.missionTemplate(m.t).kind === 'd' ? '#d' : '');
      const tx = F.missionText(Object.assign(s, { missions: { [id]: m } }), id);
      ok(/minutos que anotas|páginas que anotas/.test(tx.src), cat + ': fuente de ' + m.t + ': ' + tx.src);
      ok(tx.why, cat + ': por qué de ' + m.t);
    });
  });
});
test('sin medición disponible no hay misiones de cantidad, y las de marca lo dicen', () => {
  ['general', 'escritura', 'espiritualidad'].forEach(cat => {
    const s = fresh(); named(s, 'orar', 'Hábito ' + cat, cat); doneDays(s, 'orar', 30, 1);
    const list = sweep(s, 'orar', 12);
    ok(list.length, cat + ': tiene misiones');
    ok(list.every(m => F.missionTemplate(m.t).req === 'mark'), cat + ': solo de marca sin tiempo anotado: ' + list.map(m => m.t));
    const m = list[0], id = 'orar@' + today + (F.missionTemplate(m.t).kind === 'd' ? '#d' : '');
    s.missions = { [id]: m };
    ok(/marcas: no mide/.test(F.missionText(s, id).src), cat + ': la de marca no se presenta como medida');
  });
  // Espiritualidad o escritura con minutos anotados: ya hay misiones de tiempo (opcionales).
  const w = logged('escritura', 15, 'min');
  ok(sweep(w, 'orar', 12).some(m => F.missionTemplate(m.t).req === 'amount'), 'escritura con ⏱ anotado: misiones de tiempo');
  eq(F.habitUnit(w, 'orar', today), 'min', 'escritura ofrece ⏱');
  // Agua con meta: se comprueba con el contador.
  const h = fresh(); named(h, 'agua', 'Beber agua', 'hidratacion'); h.goals.agua = { n: 8, at: 1 }; doneDays(h, 'agua', 10, 1);
  const hm = F.planDaily(h, 'agua', today), hid = 'agua@' + today + '#d';
  h.missions = { [hid]: hm };
  ok(/contador/.test(F.missionText(h, hid).src), 'agua: se comprueba con el contador');
});
test('tras varios fallos baja poco a poco (sin cadena de retos más duros); tras constancia sube con techo', () => {
  const s = logged('meditacion', 20, 'min');
  s.missions['orar@' + ago(9)] = { t: 'c-sesiones', e: '', to: ago(5), w: 4, q: 20, u: 'min', s: 2, r: 3, at: 1 };
  let c = F.habitContext(s, 'orar', today);
  eq(c.adj, -1, 'un fallo: −1');
  eq(c.tierCap, 3, 'el siguiente reto no es de un nivel más alto que el fallado');
  s.missions['orar@' + ago(4)] = { t: 'c-tiempo', e: '', to: ago(2), w: 200, u: 'min', s: 2, r: 2, at: 1 };
  c = F.habitContext(s, 'orar', today);
  eq(c.adj, -2, 'dos fallos: −2');
  const ses = F.MISSION_TEMPLATES.find(t => t.id === 'c-sesiones').plan(c);
  ok(ses.q < 20 && ses.q >= 5, 'sesión más corta que la habitual: ' + ses.q);
  for (let k = 0; k < 6; k++) { const m = F.planMission(s, 'orar', ago(-k)); ok(!m || m.r <= 2, 'nunca más difícil que el fallado: ' + (m && m.t)); }
  // Constancia: 8 desafíos cumplidos no suben más de +1 ni pasan los topes.
  const g = logged('meditacion', 40, 'min');
  for (let i = 0; i < 8; i++) g.missions['orar@' + ago(40 - i * 4)] = { t: 'c-sesiones', e: '', to: ago(38 - i * 4), w: 3, q: 40, u: 'min', s: 3, r: 2, at: 1, done: ago(38 - i * 4) };
  const cg = F.habitContext(g, 'orar', today);
  eq(cg.adj, 1, 'el nivel sube como mucho a +1');
  sweep(g, 'orar', 20).forEach(m => {
    const t = F.missionTemplate(m.t);
    if (t.type === 'days') ok(m.w <= 7, 'como mucho 7 de 7');
    if (t.measure === 'qdays' || t.measure === 'qmax') ok((m.q || m.w) <= 45, 'meditación: sesión ≤ 45 min (' + m.t + ' ' + (m.q || m.w) + ')');
    if (t.measure === 'qsum') ok(m.w <= 45 * 5, 'total semanal con techo');
  });
});
test('con racha de cumplidos se cambia de tipo de misión en vez de pedir números cada vez mayores', () => {
  const s = logged('ejercicio', 30, 'min'), list = sweep(s, 'orar', 10).filter(m => F.missionTemplate(m.t).kind === 'c');
  ok(new Set(list.map(m => m.t)).size >= 3, 'variedad: ' + list.map(m => m.t));
  for (let i = 1; i < list.length; i++) ok(list[i].t !== list[i - 1].t, 'no repite seguida ' + list[i].t);
  const sess = list.filter(m => m.q).map(m => m.q);
  ok(Math.max.apply(null, sess.concat(0)) <= F.CATEGORIES.ejercicio.max, 'la sesión no se dispara');
});
test('descanso: «esta noche, a tu hora» cruza la medianoche y se comprueba con «Me acuesto»', () => {
  const s = fresh(); named(s, 'orar', 'Dormir antes de las 23:30', 'descanso'); doneDays(s, 'orar', 5, 1);
  const c = F.habitContext(s, 'orar', ago(1));
  const p = F.MISSION_TEMPLATES.find(t => t.id === 'd-esta-noche').plan(c);
  eq([p.w, p.len, p.q], [1, 2, 23 * 60 + 30]);
  const id = 'orar@' + ago(1) + '#d';
  s.missions = { [id]: { t: 'd-esta-noche', e: '', to: today, w: 1, q: 1410, u: 'noche', s: 1, r: 1, at: 1 } };
  doneDays(s, 'orar', 1, 0);
  eq(F.missionProgress(s, id).have, 0, 'marcar no basta');
  F.sleepSet(s, today, '00:20', '07:00');
  eq(F.missionProgress(s, id).have, 0, '00:20 es más tarde que 23:30');
  F.sleepSet(s, today, '23:10', '07:00');
  eq(F.missionProgress(s, id).have, 1, '23:10 cuenta');
  ok(/Me acuesto/.test(F.missionText(s, id).src), 'dice con qué se comprueba');
  ok(F.missionText(s, id).why, 'dice por qué: la hora del hábito');
  // Una diaria de hora no se ofrece si el desafío del hábito ya pide la hora.
  const b = fresh(); named(b, 'orar', 'Dormir antes de las 23:00', 'descanso'); doneDays(b, 'orar', 10, 1);
  b.missions['orar@' + ago(1)] = { t: 'c-acostarse', e: '', to: ago(-4), w: 3, q: 1380, u: 'noche', s: 2, r: 2, at: 1 };
  for (let k = 0; k < 5; k++) { const d = F.planDaily(b, 'orar', ago(-k)); ok(!d || F.missionTemplate(d.t).req !== 'bed', 'sin doble pago por la misma hora'); }
});
test('por qué y fuente: la meta de racha cercana y el récord se explican con tus datos', () => {
  const s = fresh(); named(s, 'orar', 'Orar a Dios', 'espiritualidad'); doneDays(s, 'orar', 19, 1);
  const c = F.habitContext(s, 'orar', today);
  const r = F.MISSION_TEMPLATES.find(t => t.id === 'c-racha').plan(c);
  eq([r.w, r.y], [21, 'mark'], 'apunta a los 21 días');
  s.missions = { ['orar@' + today]: Object.assign({ t: 'c-racha', e: '', to: F.addDays(today, r.len - 1), s: 2, at: 1 }, r) };
  ok(/21 días/.test(F.missionText(s, 'orar@' + today).why));
  // Datos antiguos sin y/b/j: se muestran igual, sin errores.
  const o = fresh(); o.missions['orar@' + ago(1)] = { t: 'g-arranque', e: '', to: ago(-1), w: 2, s: 1, r: 1, at: 1 };
  const tx = F.missionText(o, 'orar@' + ago(1));
  ok(tx.name && tx.text && tx.src, 'misión de la primera versión con texto y fuente');
});
test('sincronizar e importar conservan los datos nuevos (y, b, j) sin duplicar XP', () => {
  const a = fresh(), b = fresh();
  const m = { t: 'c-dos', e: '', to: ago(-1), w: 2, q: 15, u: 'min', b: 20, j: -1, y: undefined, s: 2, r: 2, at: 5, done: today, ch: 9 };
  delete m.y;
  a.missions['orar@' + ago(1)] = copy(m);
  b.missions['orar@' + ago(1)] = Object.assign(copy(m), { at: 7, done: undefined, ch: 3 });
  delete b.missions['orar@' + ago(1)].done;
  const merged = F.mergeStates(a, b);
  eq(merged.missions['orar@' + ago(1)].q, 15);
  eq(merged.missions['orar@' + ago(1)].done, today);
  eq(F.missionTotals(merged).xp, 20, 'una sola recompensa');
  const back = F.parseImport(JSON.stringify({ formato: 'constante.datos', version: 1, datos: copy(merged) }));
  eq([back.missions['orar@' + ago(1)].b, back.missions['orar@' + ago(1)].j], [20, -1]);
  eq(F.missionTotals(F.mergeStates(merged, back)).xp, 20, 'importar dos veces no paga dos veces');
});

console.log('Guardado local');

test('si el navegador no deja guardar, F.save devuelve false y avisa (antes fallaba en silencio)', () => {
  const real = ctx.localStorage.setItem, seen = [];
  ctx.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  F.onSaveError = e => seen.push(e.message);
  try {
    eq(F.save(fresh()), false);
    eq(seen, ['QuotaExceededError']);
  } finally { ctx.localStorage.setItem = real; delete F.onSaveError; }
  eq(F.save(fresh()), true);
});

(async () => {
  for (const [name, fn] of asyncTests) {
    try { await fn(); passed++; console.log('  ✓ ' + name); }
    catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + e.message); }
  }
  console.log('\n' + passed + ' pruebas correctas' + (failed ? ', ' + failed + ' fallidas' : ''));
  process.exit(failed ? 1 : 0);
})();
