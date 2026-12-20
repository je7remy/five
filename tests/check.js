/**
 * Comprobaciones estáticas, sin dependencias: `node tests/check.js`.
 * - Sintaxis de todo el JavaScript de la app (node --check).
 * - El Service Worker guarda todos los scripts que carga index.html (y nada que no exista).
 * - Ninguna ruta absoluta que se rompa bajo la subruta /five/ de GitHub Pages.
 * - Ninguna clave secreta en el repositorio.
 */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
let bad = 0;
const fail = m => { bad++; console.log('  ✗ ' + m); };
const pass = m => console.log('  ✓ ' + m);

const js = fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f).concat(['sw.js', 'tests/run.js', 'tests/e2e.js']);
js.forEach(f => {
  try { execFileSync(process.execPath, ['--check', path.join(root, f)], { stdio: 'pipe' }); }
  catch (e) { fail('sintaxis ' + f + ': ' + String(e.stderr).split('\n').slice(0, 4).join(' ')); }
});
if (!bad) pass('sintaxis de ' + js.length + ' archivos JavaScript');

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const shell = (sw.match(/const SHELL = \[([\s\S]*?)\];/) || [])[1] || '';
const cached = shell.match(/'[^']+'/g).map(s => s.slice(1, -1).replace(/^\.\//, ''));
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
const missing = scripts.filter(s => cached.indexOf(s) === -1);
missing.length ? fail('el SW no guarda: ' + missing.join(', ')) : pass('el SW guarda los ' + scripts.length + ' scripts de index.html');
const gone = cached.filter(f => f && !fs.existsSync(path.join(root, f)));
gone.length ? fail('el SW pide archivos que no existen: ' + gone.join(', ')) : pass('todo lo que guarda el SW existe');
if (!/const CACHE = 'five-v\d+'/.test(sw)) fail('sw.js sin versión de caché');

const vapidSw = (sw.match(/const VAPID = '([^']+)'/) || [])[1];
const vapidCfg = (fs.readFileSync(path.join(root, 'js/config.js'), 'utf8').match(/vapid: '([^']+)'/) || [])[1];
vapidSw && vapidSw === vapidCfg ? pass('la clave VAPID del SW coincide con config.js') : fail('la clave VAPID de sw.js no coincide con config.js');
/pushsubscriptionchange/.test(sw) ? pass('el SW renueva la suscripción de avisos (pushsubscriptionchange)') : fail('sw.js no maneja pushsubscriptionchange');

const abs = [...html.matchAll(/(?:src|href)="(\/[^"]*)"/g)].map(m => m[1]);
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
[manifest.start_url, manifest.scope, manifest.id].concat(manifest.icons.map(i => i.src)).forEach(u => { if (/^\//.test(u)) abs.push(u); });
abs.length ? fail('rutas absolutas (fallan bajo /five/): ' + abs.join(', ')) : pass('rutas relativas (funcionan bajo /five/)');
manifest.icons.forEach(i => { if (!fs.existsSync(path.join(root, i.src))) fail('icono del manifest no existe: ' + i.src); });

const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const imgs = [...readme.matchAll(/(?:src="|\]\()((?:docs|icons)\/[^")]+)/g)].map(m => m[1]);
const noImg = imgs.filter(f => !fs.existsSync(path.join(root, f)));
noImg.length ? fail('el README enlaza archivos que no existen: ' + noImg.join(', ')) : pass('las ' + imgs.length + ' capturas del README existen');

// Secretos: claves de servicio, privadas o JWT de service_role. La clave «publishable» es pública a propósito.
const SECRET = [/sb_secret_[A-Za-z0-9_-]{10,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /"role"\s*:\s*"service_role"/, /service_role[^\n]{0,40}eyJ[A-Za-z0-9_-]{20,}/];
const files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n')
  .filter(f => /\.(js|ts|json|sql|md|html|yml|yaml|env)$/.test(f) && f !== 'tests/check.js');
const leaks = files.filter(f => { const t = fs.readFileSync(path.join(root, f), 'utf8'); return SECRET.some(r => r.test(t)); });
leaks.length ? fail('posible secreto en: ' + leaks.join(', ')) : pass('sin claves secretas en ' + files.length + ' archivos');

console.log(bad ? '\n' + bad + ' comprobaciones fallidas' : '\nComprobaciones correctas');
process.exit(bad ? 1 : 0);
