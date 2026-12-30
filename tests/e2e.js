/**
 * Pruebas en un navegador real (Chromium con Playwright, solo para desarrollo): `npm run e2e`.
 * Sirve el repositorio bajo /five/, como GitHub Pages, sin red externa (Supabase queda bloqueado).
 * Necesita `npm install` y, la primera vez, `npx playwright install chromium`.
 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };

function serve() {
  const srv = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (!url.startsWith('/five/')) { res.writeHead(404); return res.end('fuera de /five/'); }
    let file = path.join(root, url.slice('/five/'.length) || 'index.html');
    if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end('no existe'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

let failed = 0, passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + (e && e.message || e).split('\n')[0]); }
}
function eqText(list, want) { if (list.join() !== want) throw new Error(list.join() + ' ≠ ' + want); }
async function pickTime(page, box, h, m, p) {
  await page.selectOption(box + ' [data-part="h"]', h);
  await page.selectOption(box + ' [data-part="m"]', m);
  await page.selectOption(box + ' [data-part="p"]', p);
}
function ok(v, msg) { if (!v) throw new Error(msg || 'esperaba verdadero'); }

(async () => {
  const srv = await serve();
  const BASE = 'http://127.0.0.1:' + srv.address().port + '/five/';
  const browser = await chromium.launch();

  /** Página nueva con datos opcionales en five.v1 y la nube bloqueada. */
  async function open(opts) {
    opts = opts || {};
    const ctx = await browser.newContext({ viewport: opts.viewport || { width: 390, height: 844 }, reducedMotion: opts.reducedMotion || 'no-preference', serviceWorkers: opts.sw ? 'allow' : 'block' });
    await ctx.route(/supabase\.co/, r => r.abort());
    if (opts.routes) await opts.routes(ctx); // las rutas añadidas después tienen prioridad
    const page = await ctx.newPage();
    page.errors = [];
    page.on('pageerror', e => page.errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) page.errors.push(m.text()); });
    if (opts.state) await page.addInitScript(s => { if (!localStorage.getItem('five.v1')) localStorage.setItem('five.v1', s); }, JSON.stringify(opts.state));
    await page.goto(BASE);
    await page.waitForSelector('.action');
    await page.waitForTimeout(opts.wait || 300);
    return page;
  }
  function seeded(days) {
    const ids = ['orar', 'agua', 'ejercicio', 'hobby', 'quinta'], s = { v: 1, setup: Date.now() - days * 864e5, days: {}, stamps: {} };
    s.actions = ids.map((id, i) => ({ id, color: ['#e3bd5f', '#4fb0e6', '#ec6a5c', '#9a88f2', '#58cf98'][i], names: [{ from: '', name: ['Orar', 'Beber agua', 'Ejercicio', 'Un hábito con un nombre bastante largo', 'Leer'][i] }] }));
    const d = new Date();
    for (let i = 1; i < days; i++) {
      const x = new Date(d); x.setDate(d.getDate() - i);
      const k = x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
      const day = {}; ids.forEach((id, j) => { if ((i * 7 + j * 3) % 11) day[id] = true; });
      s.days[k] = day;
    }
    return s;
  }
  async function overflow(page) {
    return page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  }

  console.log('Navegador (Chromium) bajo /five/');

  await test('carga sin errores y sin desbordamiento, en móvil y escritorio', async () => {
    for (const vp of [{ width: 360, height: 740 }, { width: 1280, height: 800 }]) {
      const page = await open({ viewport: vp, state: seeded(400) });
      ok(!(await overflow(page)), 'desborda a ' + vp.width + ' px');
      ok(!page.errors.length, page.errors.join(' | '));
      await page.context().close();
    }
  });

  await test('marcar una acción se guarda y sobrevive a recargar; desmarcar la quita', async () => {
    const page = await open({ state: seeded(3) });
    const card = page.locator('.action').first();
    const id = await card.getAttribute('data-id');
    await card.locator('.check').click();
    const done = () => page.evaluate(i => { const s = JSON.parse(localStorage.getItem('five.v1')); const d = new Date(); const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); return !!(s.days[k] && s.days[k][i]); }, id);
    ok(await done(), 'no se guardó');
    await page.reload(); await page.waitForSelector('.action');
    ok(await done(), 'se perdió al recargar');
    await page.locator('.action').first().locator('.check').click();
    ok(!(await done()), 'no se desmarcó');
    ok(!page.errors.length, page.errors.join(' | '));
    await page.context().close();
  });

  await test('las vistas de «Tu progreso» abren sin errores ni desbordamiento', async () => {
    for (const vp of [{ width: 360, height: 740 }, { width: 1280, height: 800 }]) {
      const page = await open({ viewport: vp, state: seeded(800) });
      await page.click('#meBtn');
      for (const tab of ['perfil', 'logros', 'stats', 'tienda']) {
        await page.click('[data-ptab="' + tab + '"]');
        await page.waitForTimeout(100);
        ok(!(await overflow(page)), tab + ' desborda a ' + vp.width + ' px');
      }
      ok(!page.errors.length, page.errors.join(' | '));
      await page.context().close();
    }
  });

  await test('un nombre con HTML se muestra como texto (no se ejecuta)', async () => {
    const s = seeded(2); s.actions[0].names[0].name = '<img src=x onerror="window.__xss=1">';
    s.profile = { name: '<b onmouseover=alert(1)>x</b>', motto: '<script>window.__xss=2</script>', at: 1 };
    const page = await open({ state: s });
    await page.click('#xpToggle'); await page.click('#meBtn'); await page.waitForTimeout(200);
    ok(!(await page.evaluate(() => window.__xss)), 'se ejecutó HTML del nombre');
    ok(await page.locator('.action', { hasText: '<img src=x' }).count(), 'el nombre no se ve como texto');
    await page.context().close();
  });

  await test('teclado: las acciones se alcanzan con Tab y se marcan con Enter, con foco visible', async () => {
    const page = await open({ state: seeded(2) });
    let found = false;
    for (let i = 0; i < 40 && !found; i++) {
      await page.keyboard.press('Tab');
      found = await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('check'));
    }
    ok(found, 'no se llega a una acción con Tab');
    const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
    ok(outline !== 'none', 'sin foco visible');
    const before = await page.evaluate(() => localStorage.getItem('five.v1'));
    await page.keyboard.press('Enter');
    ok(before !== await page.evaluate(() => localStorage.getItem('five.v1')), 'Enter no marcó');
    await page.context().close();
  });

  await test('teclado: Escape cierra paneles y hojas y el foco vuelve a su botón', async () => {
    const page = await open({ state: seeded(2) });
    await page.focus('#xpToggle'); await page.keyboard.press('Enter');
    ok(await page.isVisible('#xpPanel'), 'el panel no abrió');
    await page.keyboard.press('Escape');
    ok(!(await page.isVisible('#xpPanel')), 'Escape no cerró el panel de nivel');
    ok(await page.evaluate(() => document.activeElement.id) === 'xpToggle', 'el foco no volvió al nivel');
    await page.focus('#meBtn'); await page.keyboard.press('Enter'); await page.waitForTimeout(100);
    ok(await page.evaluate(() => document.getElementById('profile').contains(document.activeElement)), 'el foco no entra en «Tu progreso»');
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    ok(await page.evaluate(() => document.activeElement.id) === 'meBtn', 'el foco no vuelve al abrir perfil');
    await page.focus('[data-edit]'); await page.keyboard.press('Enter'); await page.waitForTimeout(100);
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    ok(await page.evaluate(() => document.activeElement.hasAttribute('data-edit')), 'el foco se pierde al cerrar ✎');
    await page.context().close();
  });

  await test('contraste: el texto secundario cumple 4,5:1 (WCAG AA)', async () => {
    const page = await open({ state: seeded(2) });
    const ratio = await page.evaluate(() => {
      const css = getComputedStyle(document.documentElement);
      const hex = v => css.getPropertyValue(v).trim();
      const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
      const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
      return Math.min(cr(hex('--muted2'), hex('--bg')), cr(hex('--muted2'), hex('--surface')), cr(hex('--muted'), hex('--surface')));
    });
    ok(ratio >= 4.5, 'contraste ' + ratio.toFixed(2));
    await page.context().close();
  });

  await test('botones con nombre accesible en la pantalla principal', async () => {
    const page = await open({ state: seeded(2) });
    const nameless = await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => !b.closest('[hidden]') && b.offsetParent && !(b.getAttribute('aria-label') || b.textContent.trim() || b.title)).map(b => b.outerHTML.slice(0, 80)));
    ok(!nameless.length, nameless.join(' | '));
    // Los cinco ✎ dicen qué hábito editan (antes los cinco se llamaban igual).
    const pens = await page.$$eval('[data-edit]', bs => bs.map(b => b.getAttribute('aria-label')));
    ok(new Set(pens).size === pens.length, 'nombres repetidos: ' + pens.join(' | '));
    await page.context().close();
  });

  await test('«reducir movimiento»: sin portada animada', async () => {
    const page = await open({ state: seeded(2), reducedMotion: 'reduce' });
    const shown = await page.evaluate(() => { const el = document.getElementById('intro'); return !!el && getComputedStyle(el).display !== 'none'; });
    ok(!shown, 'la portada se muestra');
    await page.context().close();
  });

  await test('importar un archivo que no es de Constante avisa y no cambia nada', async () => {
    const page = await open({ state: seeded(5) });
    const before = await page.evaluate(() => localStorage.getItem('five.v1'));
    await page.setInputFiles('#importFile', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hola":1}') });
    await page.waitForTimeout(200);
    ok(/no parece una copia/.test(await page.locator('#notice').textContent()), 'sin aviso');
    ok(before === await page.evaluate(() => localStorage.getItem('five.v1')), 'cambió los datos');
    await page.context().close();
  });

  await test('Continuar con Google: botón visible si Supabase lo activa, va a Google y vuelve con el motivo si se cancela', async () => {
    let authorize = '';
    const page = await open({
      state: seeded(3), reducedMotion: 'reduce',
      routes: async ctx => {
        await ctx.route(/supabase\.co\/auth\/v1\/settings/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"external":{"email":true,"google":true}}' }));
        await ctx.route(/supabase\.co\/auth\/v1\/authorize/, r => {
          authorize = r.request().url();
          const back = decodeURIComponent(authorize.split('redirect_to=')[1]);
          r.fulfill({ status: 302, headers: { Location: back + '#error=access_denied&error_code=403&error_description=The+user+denied' } });
        });
      }
    });
    await page.click('#cloudToggle');
    await page.waitForSelector('.cl-google');
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/google-panel.png' });
    await page.click('.cl-google');
    await page.waitForSelector('.action');
    await page.waitForTimeout(300);
    ok(/provider=google/.test(authorize), 'no fue a Google: ' + authorize);
    ok(!/#|error/.test(page.url()), 'la dirección no se limpió: ' + page.url());
    await page.click('#cloudToggle');
    ok(/Se canceló/.test(await page.locator('.cl-err').textContent()), 'sin motivo');
    ok(!page.errors.length, page.errors.join(' | '));
    await page.context().close();
  });

  await test('sueño: anotar las horas, ver la valoración y el consejo con ejercicio', async () => {
    const page = await open({ state: seeded(3) });
    await page.click('#sleep [data-sleep="edit"]');
    await pickTime(page, '#sleepForm [data-tp="bed"]', '1', '30', 'am');
    await pickTime(page, '#sleepForm [data-tp="wake"]', '6', '45', 'am');
    await page.click('#sleepForm .sl-go');
    const text = await page.textContent('#sleep');
    ok(/5 h 15/.test(text) && /poco/.test(text), 'muestra lo dormido: ' + text);
    ok(/1:30\sa\.\sm\. – 6:45\sa\.\sm\./.test(text), 'horas en formato de 12: ' + text);
    ok(/entrenas/.test(text), 'consejo por el hábito de ejercicio');
    await page.reload(); await page.waitForSelector('.action');
    ok(/5 h 15/.test(await page.textContent('#sleep')), 'se guarda al recargar');
    await page.click('#sleep [data-sleep="bed"]');
    ok(await page.isVisible('#sleep [data-sleep="wake"]'), 'tras «Me acuesto» aparece «Me levanto»');
    ok(!page.errors.length, page.errors.join(' | '));
    await page.context().close();
  });

  await test('avisos: la hora se elige y se ve en formato de 12 horas, y se guarda en HH:MM', async () => {
    const page = await open({ state: seeded(3) });
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('five.v1')).reminders.items.ejercicio);
    await page.click('[data-edit="ejercicio"]');
    await page.click('.editing [data-addtime="open"]');
    eqText(await page.locator('.editing [data-part="h"] option').allTextContents(), '1,2,3,4,5,6,7,8,9,10,11,12');
    await pickTime(page, '.editing .tp', '3', '05', 'pm');
    await page.click('.editing [data-addtime="save"]');
    ok((await saved()).includes('15:05'), 'guardado: ' + await saved());
    const chips = await page.locator('.editing .chips').first().textContent();
    ok(/3:05\sp\.\sm\./.test(chips) && !/15:05/.test(chips), 'pastilla: ' + chips);
    await page.click('.editing [data-addtime="open"]');
    await page.click('.editing [data-addtime="cancel"]');
    ok(await page.locator('.editing .tp').count() === 0, 'cancelar cierra el selector');
    await page.click('.editing [data-deltime="15:05"]');
    ok(!(await saved() || []).includes('15:05'), 'se quita');
    await page.click('[data-finish]');
    // Mismo selector en el panel de avisos; lo elegido sobrevive a un redibujado.
    await page.click('#remToggle');
    await page.click('#remPanel [data-addtime="open"][data-rid="ejercicio"]');
    await pickTime(page, '#remPanel .tp', '12', '00', 'am');
    await page.evaluate(() => window.FIVE.push.onChange());
    await page.click('#remPanel [data-addtime="save"]');
    ok((await saved()).includes('00:00'), 'medianoche: ' + await saved());
    ok(!page.errors.length, page.errors.join(' | '));
    await page.context().close();
  });

  await test('sin Google activo en Supabase no aparece el botón', async () => {
    const page = await open({ state: seeded(3) });
    await page.click('#cloudToggle');
    await page.waitForSelector('#emailForm');
    ok(await page.locator('.cl-google').count() === 0, 'apareció el botón');
    await page.context().close();
  });

  await test('datos ilegibles en five.v1 se apartan, no se pierden', async () => {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    await ctx.route(/supabase\.co/, r => r.abort());
    const page = await ctx.newPage();
    await page.addInitScript(() => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', 1); localStorage.setItem('five.v1', '{roto'); } });
    await page.goto(BASE); await page.waitForSelector('.action');
    const kept = await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('five.v1.corrupt.')).map(k => localStorage.getItem(k)));
    ok(kept.indexOf('{roto') !== -1, 'no se guardó la copia ilegible');
    await ctx.close();
  });

  await test('sin conexión: tras la primera visita la app abre desde la caché del Service Worker', async () => {
    const page = await open({ sw: true, state: seeded(3), wait: 200 });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); await page.waitForSelector('.action'); // ya controlada por el SW
    await page.context().setOffline(true);
    await page.reload(); await page.waitForSelector('.action', { timeout: 5000 });
    ok(await page.locator('.action').count() === 5, 'no abrió sin conexión');
    const missing = await page.evaluate(async () => {
      const r = await fetch('js/no-existe.js').catch(() => null);
      return r ? r.headers.get('content-type') || '' : 'error de red';
    });
    ok(!/text\/html/.test(missing), 'un recurso que falta devolvió la página HTML');
    await page.context().close();
  });

  await test('el SW se instala pidiendo cada archivo sin la caché HTTP y guarda toda la app', async () => {
    const page = await open({ sw: true, state: seeded(2), wait: 200 });
    await page.evaluate(() => navigator.serviceWorker.ready);
    // Peticiones que hace el SW al instalarse: todas deben saltarse la caché HTTP.
    const modes = await page.evaluate(async () => {
      const src = await (await fetch('sw.js')).text();
      return /cache: 'reload'/.test(src);
    });
    ok(modes, 'el SW no pide los archivos con cache: reload');
    const cached = await page.evaluate(async () => {
      const keys = await caches.keys();
      const c = await caches.open(keys[0]);
      return (await c.keys()).length;
    });
    ok(cached >= 25, 'la caché del SW tiene ' + cached + ' archivos');
    await page.context().close();
  });

  await test('misiones de hoy: una por hábito activo, estables al recargar, compactas y plegables', async () => {
    for (const vp of [{ width: 360, height: 740 }, { width: 1280, height: 800 }]) {
      const page = await open({ viewport: vp, state: seeded(30) });
      const ids = await page.locator('#missions .ms').evaluateAll(els => els.map(e => e.getAttribute('data-mid')));
      const info = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('five.v1')); return { active: FIVE.activeHabits(s), max: FIVE.MISSION_DAILY_MAX }; });
      const daily = ids.filter(i => i.endsWith('#d')), cont = ids.filter(i => !i.endsWith('#d'));
      ok(cont.length === info.active.length, cont.length + ' desafíos para ' + info.active.length + ' hábitos activos');
      ok(daily.length >= 1 && daily.length <= info.max, daily.length + ' diarias');
      ok(ids.every(i => info.active.indexOf(i.split('@')[0]) !== -1), 'misión de un hábito inactivo');
      ok(await page.locator('#missions .ms-sub').count() === 2, 'sin separar «Para hoy» y «Continuidad»');
      ok(!(await overflow(page)), 'desborda a ' + vp.width + ' px');
      await page.reload(); await page.waitForSelector('#missions .ms');
      const again = await page.locator('#missions .ms').evaluateAll(els => els.map(e => e.getAttribute('data-mid')));
      ok(JSON.stringify(again) === JSON.stringify(ids), 'cambiaron al recargar');
      await page.locator('#missions .ms-row').first().click();
      ok(await page.locator('#missions .ms-more').count() === 1, 'no se ve el detalle');
      ok(/Se (comprueba|basa)/.test(await page.locator('#missions .ms-src').innerText()), 'el detalle no dice con qué se comprueba');
      ok(!(await overflow(page)), 'el detalle desborda a ' + vp.width + ' px');
      await page.click('#missions .ms-head');
      ok(!(await page.locator('#missions .ms').count()), 'no se pliega');
      await page.reload(); await page.waitForSelector('#missions .ms-head');
      ok(!(await page.locator('#missions .ms').count()), 'no recuerda que está plegada');
      ok(!page.errors.length, page.errors.join(' | '));
      await page.context().close();
    }
  });

  await test('cumplir una misión al marcar: aviso con su nombre y XP, sin repetir al desmarcar y marcar', async () => {
    const s = seeded(2);
    const d = new Date(), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    s.actions[0].names[0].name = 'Orar a Dios';
    s.missions = { ['orar@' + k]: { t: 'g-arranque', e: '', to: k, w: 1, s: 1, r: 2, at: 1 } };
    const page = await open({ state: s });
    const xp = () => page.evaluate(() => JSON.parse(localStorage.getItem('five.v1')).xp);
    const card = page.locator('.action[data-id="orar"]');
    if (await card.evaluate(c => c.classList.contains('done'))) await card.locator('.check').click();
    const x0 = await xp();
    await card.locator('.check').click();
    const x1 = await xp();
    ok(x1 - x0 === 10 + 20, 'XP: ' + (x1 - x0));
    await page.waitForFunction(() => /Misión cumplida/.test(document.getElementById('notice').textContent), null, { timeout: 5000 });
    ok(await page.locator('#missions .ms.done[data-mid^="orar@"]').count() === 1, 'no se ve cumplida');
    await card.locator('.check').click(); await card.locator('.check').click();
    ok(await xp() === x1, 'XP repetida');
    ok(!page.errors.length, page.errors.join(' | '));
    await page.context().close();
  });

  await test('misión diaria de minutos: se cumple al anotar el tiempo en la tarjeta, una sola vez', async () => {
    const s = seeded(2);
    const d = new Date(), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    s.actions[2].names = [{ from: '', name: 'Hacer ejercicio', cat: 'ejercicio' }];
    s.missions = { ['ejercicio@' + k + '#d']: { t: 'd-sesion', e: '', to: k, w: 20, u: 'min', s: 1, r: 1, at: 1 } };
    if (s.days[k]) delete s.days[k].ejercicio;
    const page = await open({ state: s });
    ok(await page.locator('#missions .ms-d[data-mid$="#d"]').count() >= 1, 'no se ve como diaria');
    const card = page.locator('.action[data-id="ejercicio"]');
    await card.locator('[data-time="open"]').click();
    await card.locator('[data-time="15"]').click();
    const st = () => page.evaluate(id => JSON.parse(localStorage.getItem('five.v1')).missions[id], 'ejercicio@' + k + '#d');
    ok(!(await st()).done, 'cumplida con 15 de 20 min');
    await card.locator('[data-time="5"]').click();
    ok((await st()).done, 'no se cumplió con 20 min');
    const xp = await page.evaluate(() => JSON.parse(localStorage.getItem('five.v1')).xp);
    await card.locator('[data-time="-15"]').click(); await card.locator('[data-time="15"]').click();
    ok(await page.evaluate(() => JSON.parse(localStorage.getItem('five.v1')).xp) === xp, 'XP repetida');
    ok(!page.errors.length, page.errors.join(' | '));
    await page.context().close();
  });

  await test('anotar tiempo en un hábito de ejercicio y páginas en uno de lectura', async () => {
    const s = seeded(2);
    s.actions[2].names = [{ from: '', name: 'Hacer ejercicio', cat: 'ejercicio' }];
    s.actions[1].names = [{ from: '', name: 'Leer 10 páginas', cat: 'lectura' }];
    const page = await open({ state: s });
    await page.locator('.action[data-id="ejercicio"] [data-time="open"]').click();
    await page.locator('.action[data-id="ejercicio"] [data-time="15"]').click();
    await page.locator('.action[data-id="agua"] [data-time="open"]').click();
    await page.locator('.action[data-id="agua"] [data-time="10"]').click();
    const st = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('five.v1')); const t = FIVE.todayKey(); return [s.minutes[t] && s.minutes[t].ejercicio, s.pages[t] && s.pages[t].agua, !!s.days[t].agua]; });
    ok(JSON.stringify(st) === '[15,10,true]', JSON.stringify(st));
    ok(!page.errors.length, page.errors.join(' | '));
    await page.context().close();
  });

  /** Nube simulada: una cuenta con sesión y, opcionalmente, su copia en five_state. Guarda lo subido. */
  function fakeCloud(uid, row, uploads) {
    return async ctx => {
      await ctx.addInitScript(u => {
        localStorage.setItem('five.session', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 36e5, user_id: u, email: u + '@x.test' }));
      }, uid);
      await ctx.route(/supabase\.co\/auth\/v1\/settings/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"external":{}}' }));
      await ctx.route(/supabase\.co\/rest\/v1\/five_state/, r => {
        const req = r.request(), url = req.url();
        if (req.method() === 'GET') {
          if (!row) return r.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
          return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([/select=data/.test(url) ? row : { updated_at: row.updated_at }]) });
        }
        uploads.push(JSON.parse(req.postData()));
        r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ updated_at: new Date().toISOString() }]) });
      });
    };
  }

  await test('otra cuenta en el mismo dispositivo: no recibe el historial local, que queda apartado y vuelve con su cuenta', async () => {
    const uploads = [], mine = seeded(6);
    const page = await open({
      state: mine, wait: 1500,
      routes: async ctx => {
        await ctx.addInitScript(() => { if (!localStorage.getItem('five.owner')) localStorage.setItem('five.owner', 'cuenta-a'); });
        await fakeCloud('cuenta-b', null, uploads)(ctx);
      }
    });
    await page.waitForFunction(() => localStorage.getItem('five.owner') === 'cuenta-b', null, { timeout: 5000 });
    const st = await page.evaluate(() => ({
      local: Object.keys(JSON.parse(localStorage.getItem('five.v1')).days).length,
      parked: Object.keys(JSON.parse(localStorage.getItem('five.v1.account.cuenta-a') || '{"days":{}}').days).length
    }));
    ok(st.local === 0, 'la cuenta B ve días de A: ' + st.local);
    ok(st.parked === Object.keys(mine.days).length, 'los datos de A no se apartaron: ' + st.parked);
    ok(uploads.every(u => !Object.keys(u.data.days || {}).length), 'se subieron días de A a la cuenta B');
    // Vuelve la cuenta A: sus datos regresan y se suben a su nube.
    const back = [];
    await page.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
    await page.context().unrouteAll({ behavior: 'ignoreErrors' });
    await page.context().route(/supabase\.co/, r => r.abort());
    await fakeCloud('cuenta-a', null, back)(page.context());
    await page.evaluate(() => localStorage.setItem('five.session', JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: Date.now() + 36e5, user_id: 'cuenta-a', email: 'a@x.test' })));
    await page.reload();
    await page.waitForFunction(() => localStorage.getItem('five.owner') === 'cuenta-a', null, { timeout: 5000 });
    await page.waitForTimeout(800);
    const days = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('five.v1')).days).length);
    ok(days === Object.keys(mine.days).length, 'los datos de A no volvieron: ' + days);
    ok(back.some(u => Object.keys(u.data.days).length === days), 'no se subieron a la cuenta A');
    ok(!page.errors.length, page.errors.join(' | '));
    await page.context().close();
  });

  await test('doble gasto sin conexión: al fusionar se devuelve la compra sobrante y se avisa', async () => {
    const local = seeded(4), remote = JSON.parse(JSON.stringify(local)), uploads = [];
    const xp = await (async () => { const p = await open({ state: local }); const x = await p.evaluate(() => FIVE.computeXp(JSON.parse(localStorage.getItem('five.v1')))); await p.context().close(); return x; })();
    // Dos decoraciones (100 y 150 XP) que por separado se pueden pagar y juntas no.
    local.purchases = { 'b-calma': 1000 };
    remote.purchases = { 'f-brote': 2000 };
    ok(xp >= 150 && xp < 250, 'XP de partida fuera de rango: ' + xp);
    const page = await open({
      state: local, wait: 1500,
      routes: async ctx => {
        await ctx.addInitScript(() => localStorage.setItem('five.owner', 'cuenta-a'));
        await fakeCloud('cuenta-a', { data: remote, updated_at: '2026-01-01T00:00:00.000Z' }, uploads)(ctx);
      }
    });
    await page.waitForFunction(() => /Se devolvió/.test(document.getElementById('notice').textContent), null, { timeout: 5000 });
    const st = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('five.v1')); return { p: Object.keys(s.purchases), bal: FIVE.balance(s), xp: s.xp }; });
    ok(JSON.stringify(st.p) === '["b-calma"]', 'compras: ' + st.p);
    ok(st.bal === st.xp - 100, 'saldo: ' + st.bal);
    ok(uploads.length && uploads[uploads.length - 1].data.refunds['f-brote'] === 2000, 'la devolución no se subió');
    ok(!page.errors.length, page.errors.join(' | '));
    await page.context().close();
  });

  /** Contraste de texto (WCAG): color de un elemento sobre su fondo, mezclando los fondos semitransparentes. */
  async function contrastOf(page, selector) {
    return page.$$eval(selector, els => els.map(el => {
      const rgb = c => (c.match(/[\d.]+/g) || []).map(Number);
      const mix = (top, under) => { const a = top[3] === undefined ? 1 : top[3]; return [0, 1, 2].map(i => top[i] * a + under[i] * (1 - a)); };
      const layers = []; let n = el;
      while (n && n.nodeType === 1) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length && (c[3] === undefined || c[3] > 0)) layers.push(c); n = n.parentElement; }
      let bg = rgb(getComputedStyle(document.body).backgroundColor).slice(0, 3);
      for (let i = layers.length - 1; i >= 0; i--) bg = mix(layers[i], bg);
      const fg = mix(rgb(getComputedStyle(el).color), bg);
      const lum = c => { const v = c.map(x => x / 255).map(x => x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4)); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
      const a = lum(fg), b = lum(bg);
      return { t: el.getAttribute('aria-label') || el.textContent.trim(), r: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
    }));
  }

  await test('contraste AA en los días del calendario y en los rangos del panel de nivel', async () => {
    const page = await open({ state: seeded(40) });
    const days = (await contrastOf(page, '#calGrid .day:not(:disabled)')).filter(x => x.r < 4.5);
    ok(!days.length, days.map(x => x.t + ' ' + x.r.toFixed(2)).join(' | '));
    await page.click('#xpToggle');
    const ranks = (await contrastOf(page, '.rk-step > span')).filter(x => x.r < 4.5);
    ok(!ranks.length, ranks.map(x => x.t + ' ' + x.r.toFixed(2)).join(' | '));
    ok(await page.getAttribute('#calGrid [aria-current="date"]', 'aria-pressed') === 'true', 'hoy sin aria-current o sin aria-pressed');
    // Hoy, la racha en juego («días» legible) y, en un día pasado, el texto de las tarjetas hechas.
    const pending = (await contrastOf(page, '.action.pending .streak small')).filter(x => x.r < 4.5);
    ok(!pending.length, 'racha en juego: ' + pending.map(x => x.r.toFixed(2)).join(' | '));
    await page.keyboard.press('Escape');
    await page.locator('#calGrid .day.hi').first().click();
    const done = (await contrastOf(page, '.action.done .meta, .action.done .streak small')).filter(x => x.r < 4.5);
    ok(done.length === 0 && await page.locator('.action.done').count(), 'tarjetas hechas: ' + done.map(x => x.t + ' ' + x.r.toFixed(2)).join(' | '));
    await page.context().close();
  });

  await test('editando una tarjeta, un cambio desde otra pestaña no borra lo escrito ni quita el foco', async () => {
    const page = await open({ state: seeded(5) });
    await page.locator('[data-edit]').first().click();
    await page.fill('#nameInput', 'Orar al amanecer');
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('five.v1'));
      s.days[FIVE.todayKey()] = { agua: true };
      const v = JSON.stringify(s);
      localStorage.setItem('five.v1', v);
      window.dispatchEvent(new StorageEvent('storage', { key: 'five.v1', newValue: v }));
    });
    ok(await page.inputValue('#nameInput') === 'Orar al amanecer', 'se perdió lo escrito');
    ok(await page.evaluate(() => document.activeElement.id) === 'nameInput', 'se perdió el foco');
    await page.keyboard.press('Enter');
    ok(await page.locator('.action', { hasText: 'Orar al amanecer' }).count(), 'no se guardó el nombre');
    ok(!page.errors.length, page.errors.join(' | '));
    await page.context().close();
  });

  await test('mensajes: oculto no deja su botón al teclado; con el foco encima no se cierra', async () => {
    const page = await open({ state: seeded(2) });
    await page.evaluate(() => FIVE.notify('Prueba', { label: 'Compartir', run() {} }));
    await page.focus('.notice-btn');
    await page.waitForTimeout(9600);
    ok(await page.evaluate(() => document.getElementById('notice').classList.contains('show')), 'se cerró con el foco encima');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(9300);
    ok(!(await page.evaluate(() => document.getElementById('notice').classList.contains('show'))), 'no se cerró después');
    ok(await page.evaluate(() => getComputedStyle(document.querySelector('.notice-btn')).visibility) === 'hidden', 'el botón oculto sigue accesible');
    await page.context().close();
  });

  await test('si el navegador no deja guardar, se avisa en vez de fallar en silencio', async () => {
    const page = await open({ state: seeded(2) });
    await page.evaluate(() => { Storage.prototype.setItem = function () { throw new DOMException('lleno', 'QuotaExceededError'); }; });
    await page.locator('.action').first().locator('.check').click();
    await page.waitForFunction(() => /No se pudo guardar/.test(document.getElementById('notice').textContent), null, { timeout: 3000 });
    ok(await page.locator('.action.done').count() === 1, 'la marca no se ve en pantalla');
    ok(!page.errors.length, page.errors.join(' | '));
    await page.context().close();
  });

  await browser.close();
  srv.close();
  console.log('\n' + passed + ' pruebas de navegador correctas' + (failed ? ', ' + failed + ' fallidas' : ''));
  process.exit(failed ? 1 : 0);
})();
