# Constante

Cinco acciones. Todos los días. (Antes se llamaba FIVE; los datos y el enlace no cambian.)

Una sola pantalla: las cinco acciones en el centro y un calendario pequeño arriba a la derecha.
Toca una acción para marcarla; vuelve a tocar para desmarcarla. Todo se guarda solo.

## Uso

- Abre `index.html` en el navegador (funciona sin servidor).
- Para instalarla como app (PWA) y usarla sin conexión, sírvela por HTTPS, por ejemplo con GitHub Pages
  (Settings → Pages → Branch `main` / root).
- El ✎ de cada acción permite cambiar su nombre y su color. El nombre rige desde hoy:
  los días anteriores conservan el nombre que tenían. El color se aplica a toda la acción.

## Reglas

- Cada acción lleva su propia racha. Un día sin marcar la interrumpe; el día de hoy no la rompe hasta que termina.
- Al llegar a 21 días seguidos se registra un hito permanente (objetivo simbólico, no una garantía científica).
  La racha sigue contando después.
- XP = 10 por acción completada + 25 por día completo (las cinco) + 100 por hito. Se recalcula desde el historial, así nunca se duplica.
- Niveles: se derivan de la XP (100 XP para el nivel 2, y cada nivel pide 50 más que el anterior). No se guardan aparte.
- Cada tarjeta muestra la racha actual; con 21 días aparece «✦ Hábito» (meta simbólica) y la barra pasa a la siguiente meta
  (30, 50, 66, 100, 150, 200, 365…). Al marcar hay un +XP flotante, y destellos al completar el día, al llegar a una meta o al subir de nivel.
- Los días pasados se pueden corregir desde el calendario. Los días futuros no.
- Los datos se guardan primero en `localStorage` del dispositivo (clave `five.v1`), y la app funciona sin conexión.
  Si configuras la nube, cada cambio se copia también en Supabase.

## Perfil y tienda

- El avatar junto al nivel abre tu perfil: banner, foto (o inicial), nombre, lema e insignias, con tu nivel, XP total,
  hábitos formados y mejor racha. «Editar» cambia foto, nombre y lema. La foto se reduce a 192×192 antes de guardarse.
- La tienda vende marcos de avatar, banners e insignias con XP. **Gastar no baja el nivel ni la XP total**:
  el saldo es XP total − precio de lo comprado, y se deriva de `purchases`, así que no se duplica ni se pierde.
  Si al desmarcar días la XP queda por debajo de lo gastado, el saldo se queda en 0 y lo comprado se conserva.
- Comprar pide dos toques (el botón cambia a «Confirmar»), sin ventanas emergentes. Lo comprado se pone al momento.
- Algunas decoraciones son logros: no se compran, se ganan (primer hábito de 21 días, 30 días completos, rachas…).
- Todas las decoraciones son propias, en CSS y SVG (`js/shop.js` tiene el catálogo y los precios).

## Copia en la nube (Supabase)

Opcional. Sin configurar, la app funciona igual, pero solo en ese dispositivo.

1. Crea un proyecto gratuito en supabase.com.
2. **SQL Editor → New query**: pega `supabase/schema.sql` y pulsa **Run**. Esto crea la tabla y la protege para que cada usuario solo vea lo suyo.
3. **Authentication → URL Configuration**: en *Site URL* (y en *Redirect URLs*) pon la dirección donde abres la app.
4. (Recomendado para el móvil instalado) **Authentication → Emails**: en las plantillas *Magic link* y *Confirm signup* añade
   `{{ .Token }}`, para recibir un código de 6 dígitos además del enlace.
5. **Project Settings → API**: copia la *Project URL* y la clave pública (*publishable* o *anon*) en `js/config.js`.
   Nunca pongas ahí la clave secreta (*service_role* / *secret*).
6. En la app, toca «Sin copia en la nube» bajo la XP, escribe tu correo y abre el enlace que te llega (en el mismo dispositivo).

Cómo se fusionan los datos entre dispositivos: cada día gana su versión más reciente; los nombres se conservan
por fecha; los hitos nunca se borran. Cerrar sesión no borra nada del dispositivo.

Nota: en el plan gratuito, Supabase puede pausar un proyecto tras 7 días sin actividad. Los datos se conservan y se reactiva
desde el panel. Con uso diario no debería ocurrir.

Al publicar cambios en los archivos, sube el número de `CACHE` en `sw.js` para que la app instalada se actualice.

## Estructura

```
index.html
css/style.css
js/definitions.js  definición de las cinco acciones y constantes
js/dates.js        fechas locales del dispositivo
js/storage.js      persistencia (localStorage)
js/record.js       registro diario y nombres por fecha
js/streaks.js      rachas e hitos de 21 días
js/levels.js       niveles, metas de racha y «hábito formado» (derivados)
js/xp.js           experiencia acumulada
js/effects.js      celebraciones visuales (+XP, destellos, vibración)
js/config.js       URL y clave pública de Supabase (opcional)
js/merge.js        fusión de datos entre dispositivos
js/cloud.js        acceso por correo y sincronización con Supabase
supabase/schema.sql  tabla y políticas de seguridad
js/render.js       interfaz
js/app.js          arranque y eventos
manifest.json, sw.js, icons/   preparación PWA
```

Sin dependencias externas (Supabase se usa con `fetch`, sin su librería).
