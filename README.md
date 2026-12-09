# FIVE — Minimal Daily System

Cinco acciones. Todos los días.

Una sola pantalla: las cinco acciones en el centro y un calendario pequeño arriba a la derecha.
Toca una acción para marcarla; vuelve a tocar para desmarcarla. Todo se guarda solo.

## Uso

- Abre `index.html` en el navegador (funciona sin servidor).
- Para instalarla como app (PWA) y usarla sin conexión, sírvela por HTTPS, por ejemplo con GitHub Pages
  (Settings → Pages → Branch `main` / root).
- El ✎ de «Trabajar en el hobby actual» y de la quinta acción cambia su nombre desde hoy;
  los días anteriores conservan el nombre que tenían.

## Reglas

- Cada acción lleva su propia racha. Un día sin marcar la interrumpe; el día de hoy no la rompe hasta que termina.
- Al llegar a 21 días seguidos se registra un hito permanente (objetivo simbólico, no una garantía científica).
  La racha sigue contando después.
- XP = 10 por acción completada + 100 por hito. Se recalcula desde el historial, así nunca se duplica.
- Los días pasados se pueden corregir desde el calendario. Los días futuros no.
- Los datos viven en `localStorage` de ese navegador y dispositivo (clave `five.v1`).

## Estructura

```
index.html
css/style.css
js/definitions.js  definición de las cinco acciones y constantes
js/dates.js        fechas locales del dispositivo
js/storage.js      persistencia (localStorage)
js/record.js       registro diario y nombres por fecha
js/streaks.js      rachas e hitos de 21 días
js/xp.js           experiencia acumulada
js/render.js       interfaz
js/app.js          arranque y eventos
manifest.json, sw.js, icons/   preparación PWA
```

Sin dependencias externas.
