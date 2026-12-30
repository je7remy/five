# Constante

**Cinco acciones. Todos los días. Un paso más para estar mejor que ayer.**

Constante es una aplicación web mínima para cumplir cinco acciones diarias y ver cómo la constancia se acumula.
Antes se llamaba FIVE: los datos guardados y el enlace no cambiaron.

👉 Abrir la app: **https://je7remy.github.io/five/**

<p align="center">
  <img src="docs/capturas/inicio.png" width="260" alt="Pantalla principal en el móvil">
  <img src="docs/capturas/perfil-movil-perfil.png" width="260" alt="Perfil con banner, marco e insignias">
</p>

## Índice

- [La pantalla principal](#la-pantalla-principal)
- [Rachas, hábito a los 21 días y metas](#rachas-hábito-a-los-21-días-y-metas)
- [Experiencia (XP) y niveles](#experiencia-xp-y-niveles)
- [Rangos y títulos](#rangos-y-títulos)
- [Tu progreso: estadísticas, logros y desafíos](#tu-progreso-estadísticas-logros-y-desafíos)
- [Misiones dinámicas por hábito](#misiones-dinámicas-por-hábito)
- [Bienvenida: cada persona elige sus cinco](#bienvenida-cada-persona-elige-sus-cinco)
- [Objetivo actual](#objetivo-actual)
- [Personalizar las cinco acciones](#personalizar-las-cinco-acciones)
- [Perfil y tienda de decoraciones](#perfil-y-tienda-de-decoraciones)
- [Agua y acciones de varias veces al día](#agua-y-acciones-de-varias-veces-al-día)
- [Descanso: cuánto dormiste](#descanso-cuánto-dormiste)
- [Avisos (notificaciones)](#avisos-notificaciones)
- [Maestrías](#maestrías)
- [Compartir logros y tus redes](#compartir-logros-y-tus-redes)
- [Copia en la nube (Supabase)](#copia-en-la-nube-supabase)
- [Uso e instalación](#uso-e-instalación)
- [Accesibilidad](#accesibilidad)
- [Pruebas](#pruebas)
- [Datos y reglas](#datos-y-reglas)
- [Estructura del código](#estructura-del-código)

## La pantalla principal

Una sola pantalla: las cinco acciones en el centro y un calendario pequeño arriba a la derecha.

- **Al abrir**, una portada breve (≈1 s) dibuja las cinco barras con tus colores y la pantalla entra escalonada.
  No bloquea nada y, si el teléfono tiene activado «reducir movimiento», no se muestra.
- **Toca una acción** para marcarla: cambia a una tonalidad llena de su color al momento. Vuelve a tocarla para desmarcarla.
  No hay ventanas de confirmación y todo se guarda solo.
- Cada persona elige sus cinco en la [bienvenida](#bienvenida-cada-persona-elige-sus-cinco): cuatro hábitos y,
  el último y destacado, su [objetivo actual](#objetivo-actual). Quien ya usaba la app conserva los suyos
  (Orar a Dios, Beber agua, Hacer ejercicio, una quinta acción y el hobby actual como objetivo).
- El **agua** y cualquier acción con meta de varias veces al día se marcan con un [contador](#agua-y-acciones-de-varias-veces-al-día).
- Junto a «Hoy», cinco puntos de colores muestran cuántas llevas en el día.
- **El calendario** pinta cada día según cuántas acciones se cumplieron (más claro = más completas; blanco = las cinco).
  Toca un día pasado para verlo o corregirlo. «Volver a hoy» te devuelve. Los días futuros no se pueden marcar.
- Bajo el nombre de la app están tu **avatar** (abre el perfil), tu **nivel** (abre el resumen), el estado de la **nube**
  y el botón de **avisos**.

| Entrada | Al marcar | Día completo |
|---|---|---|
| <img src="docs/capturas/entrada.png" width="230"> | <img src="docs/capturas/inicio.png" width="230"> | <img src="docs/capturas/dia-completo.png" width="230"> |

| Escritorio |
|---|
| <img src="docs/capturas/escritorio.png" width="640"> |

## Rachas, hábito a los 21 días y metas

- Cada acción lleva **su propia racha** de días seguidos, en grande a la derecha de la tarjeta.
- **La racha perdona un día.** Si un día se te pasa y vuelves al siguiente, la racha sigue (el día fallado no suma).
  Dos días seguidos sin marcar la cortan, y solo se perdona una vez cada 7 días. **Hoy no la rompe** hasta que termina:
  mientras no la marques, la tarjeta dice «Márcala y suma el día N» (o «Ayer se quedó sin marcar: hazla hoy y la racha sigue»).
- **Versión mínima.** Cada hábito de un toque puede tener una versión mínima para los días difíciles («2 minutos»,
  «5 flexiones»). El botón «o lo mínimo» la marca: mantiene la racha y da menos XP; tocar la tarjeta después la completa.
- **Total de días.** Si la racha se cortó alguna vez, la tarjeta muestra también los días hechos en total
  («Márcala y suma el día 7 · 38 en total»), y el panel de nivel enseña actual · mejor · total.
- Todo es ajustable en `js/definitions.js`: `GRACE_DAYS` (0 = regla estricta), `GRACE_COOLDOWN`, `XP_PER_MINIMAL`,
  `MINIMAL_FULL_DAY`.
- La barra de cada tarjeta avanza hacia los **21 días**. Al llegar se registra un **hito permanente** (no se borra aunque
  después desmarques) y la acción muestra **«✦ Hábito»**, con borde y halo.
- Los 21 días son una **meta simbólica y motivadora**, no una garantía científica de que el hábito quede formado.
  La racha sigue contando después y la barra pasa a la siguiente meta: 30, 50, 66, 100, 150, 200, 365…
- Al alcanzar una meta (3, 7, 14, 21, 30…) aparece un mensaje breve de reconocimiento con destellos.

| Hito de 21 días | Racha que perdona |
|---|---|
| <img src="docs/capturas/hito-21.png" width="260"> | <img src="docs/capturas/racha-amable/1-inicio.png" width="260"> |

| Marcar lo mínimo | Racha salvada | Escribir la versión mínima |
|---|---|---|
| <img src="docs/capturas/racha-amable/2-lo-minimo.png" width="230"> | <img src="docs/capturas/racha-amable/3-racha-salvada.png" width="230"> | <img src="docs/capturas/racha-amable/4-editar-minimo.png" width="230"> |

## Experiencia (XP) y niveles

| Qué | XP |
|---|---|
| Cada acción completada | +10 |
| Acción hecha solo en su versión mínima | +4 |
| Día completo (las cinco el mismo día, completas) | +25 |
| Cada hito de 21 días seguidos | +100 |
| Cada objetivo conseguido («Lo conseguí») | +200 |
| Récord de 100 / 200 / 365 días seguidos en un hábito | +150 / +250 / +500 |
| Desafío cumplido (semanal / mensual / especial) | +30 / +100 / +150 |

- La XP **se recalcula siempre desde el historial** (`F.xpByDay` en `js/xp.js` es la única fuente): recargar no la
  duplica y desmarcar un error la devuelve.
- **Marcas tardías**: corregir días pasados siempre está permitido y cuenta para la racha, pero una acción marcada
  **más de 2 días después** de su fecha no da XP (`F.LATE_XP_DAYS`). Así el calendario sirve para corregir, no para
  sumar XP rellenando el pasado. Al marcarla, el aviso lo dice.
- Un hito de 21 días no se repite si la racha anterior del mismo hábito terminó hace menos de 21 días.
- **Niveles**: el nivel 2 pide 100 XP y cada nivel siguiente pide 50 más que el anterior (100, 150, 200, 250…).
- Al marcar aparece un **+XP flotante**. Al completar el día hay una ola de brillo sobre las cinco, y al subir de nivel,
  una animación en el nivel. En móviles compatibles hay una vibración corta.
- Toca el **nivel** para ver el resumen: XP total, lo que falta para el siguiente nivel, acciones, días completos,
  la racha actual, la mejor y el total de días de cada acción, y los hábitos formados con su fecha.

| Resumen del nivel |
|---|
| <img src="docs/capturas/panel-nivel.png" width="260"> |

## Rangos y títulos

Cada tramo de niveles es un **rango**, con su color, su símbolo y un título que puedes mostrar en el perfil:

| Rango | Niveles |
|---|---|
| Semilla | 1–4 |
| Brote | 5–9 |
| Raíz | 10–19 |
| Roble | 20–29 |
| Cumbre | 30–49 |
| Faro | 50 o más |

- El símbolo del rango va junto al nivel, arriba. Al subir de rango hay una animación propia (más discreta con
  «reducir movimiento»).
- El panel del nivel muestra el camino de rangos, lo próximo que se desbloquea y los últimos niveles alcanzados con su fecha.
- Los **títulos** se eligen en el perfil: los de cada rango alcanzado y los que se compran o se ganan en la tienda.

| Panel del nivel | Subida de rango |
|---|---|
| <img src="docs/capturas/rangos/rango-panel-movil.jpg" width="230"> | <img src="docs/capturas/rangos/rango-subida-movil.jpg" width="230"> |

## Tu progreso: estadísticas, logros y desafíos

El perfil se abre en una vista aparte con pestañas: **Perfil**, **Estadísticas**, **Logros** y **Tienda**.
La pantalla principal sigue siendo solo las cinco acciones.

**Estadísticas** (semana, mes o año): mapa de calor de las últimas 26 semanas, barras por semana o por mes,
cumplimiento de cada hábito y XP acumulada. Toca una barra o un día para ver su detalle. El día de hoy no cuenta
hasta que termina, y con menos de 7 días registrados se avisa en vez de sacar conclusiones con pocos datos.

**Logros**: galería por categorías (primeros pasos, constancia, disciplina, experiencia, objetivos, colección, especiales y
secretos). Cada logro muestra cómo se consigue, el progreso, la fecha en que se ganó y su recompensa. Un logro ganado
queda guardado para siempre (`earned`), aunque luego se corrija el historial.

**Desafíos** (arriba de Logros, opcionales): cada semana se ofrecen 3 y cada mes 2, por rotación igual en todos los
dispositivos, más 4 especiales que se ofrecen una vez. Se aceptan con un toque; si no se cumplen, caducan sin ninguna
consecuencia. Se miden solo con el historial (las marcas tardías no cuentan) y dan XP una sola vez por periodo.

| Estadísticas | Logros | Desafíos |
|---|---|---|
| <img src="docs/capturas/estadisticas/stats-movil.jpg" width="200"> | <img src="docs/capturas/logros/logros-movil.jpg" width="200"> | <img src="docs/capturas/desafios/desafios-movil.jpg" width="200"> |

## Misiones dinámicas por hábito

Debajo de las cinco tarjetas, «Misiones de hoy» tiene dos grupos compactos (toca una para ver el detalle;
toca el título para plegar la sección, y se recuerda):

- **Para hoy** (punto hueco): hasta 2 misiones diarias repartidas entre tus hábitos, +10 o +20 XP.
  Por ejemplo, 20 minutos de ejercicio, 10 páginas, anotar cómo dormiste o retomar un hábito tras un corte.
- **Continuidad** (punto lleno y una marca por día): un desafío de 3 a 7 días por hábito, +20 a +50 XP.
  Por ejemplo, días con tu meta de agua, una racha, una semana con un día más de lo habitual, tiempo
  o páginas de la semana, acostarte a tu hora o superar tu mejor racha.

Cómo se adapta:

- **Categoría**: cada sugerencia tiene la suya y su biblioteca de misiones (hidratación, ejercicio, lectura,
  meditación, espiritualidad, caminata, estudio, escritura, descanso, alimentación, movilidad, idiomas,
  productividad, organización). Un hábito escrito a mano se clasifica por palabras clave o queda como «general».
  Se guarda al empezar la actividad: renombrar no la cambia; «Cambiar por otro hábito» empieza otra.
- **Etapas por hábito**: Inicio, Constancia (7 días y racha de 3), Superación (21 y 7) y Dominio (60 y 21).
- **Tu ritmo**: mira tus últimos 7 y 30 días, tu sesión habitual y la mejor, tu racha y cómo te fue en tus
  misiones. Un nivel por hábito (−2 a +1) baja un paso con cada reto fallado y sube uno solo tras dos cumplidos
  seguidos. Tras un fallo, el siguiente reto nunca es de un grado más alto que el fallado (sin cadenas de retos
  cada vez más duros), y tras un desafío caducado hay un día de respiro con una diaria para retomar.
  Nunca pasa de un tope por categoría (p. ej. 90 min de ejercicio, 45 de meditación, 7 de 7 días) ni pide más
  agua que tu meta.
- **Variedad en vez de números cada vez mayores**: con una racha de cumplidos cambia de tipo de misión
  (dos sesiones en tres días, tiempo de la semana, tu mejor sesión, la próxima meta de racha…). No encadena la
  misma misión, el mismo nombre ni el mismo tipo de objetivo, y prefiere lo que está cerca: si te faltan 2 o 3
  días para 7, 14 o 21 seguidos, el desafío es llegar a esa meta.
- **Por qué y con qué se comprueba**: al abrir una misión se ve por qué encaja con tus datos («tu sesión habitual:
  20 min», «tu mejor racha es de 25 días», «más accesible porque el último reto no salió») y con qué se comprueba:
  minutos anotados (⏱), páginas (📖), el contador de tu meta, la hora de «Me acuesto», o «se basa en tus marcas:
  no mide cuánto hiciste». Junto al hábito se ve el tiempo que queda (`· 3 días`, `· esta noche`).
- **Sin cobrar dos veces**: la diaria de un hábito nunca pide lo mismo que su desafío en curso (si el
  desafío cuenta días marcados, la diaria pide minutos, páginas o anotar la noche).
- **Descanso de verdad**: «Dormir antes de las 11 p. m.» se comprueba con la hora de «Me acuesto» del registro
  de sueño (pasada la medianoche cuenta como más tarde), no con la marca del hábito; «Dormir 8 horas», con
  las horas dormidas. La diaria «Esta noche, a tu hora» se comprueba a la mañana siguiente.
- **Medición opcional**: espiritualidad y escritura tienen ⏱ para anotar tiempo si quieres; sus misiones de
  tiempo solo aparecen cuando ya anotaste minutos en los últimos 30 días.
- **Estables**: se generan con tu historial hasta ayer; no cambian al recargar y salen iguales en tus dispositivos.
- **XP** (`F.MISSION_XP`: 10 / 20 / 30 / 50) dentro de `F.xpByDay`: corregir un día con la misión abierta la
  deshace y volver a marcar no la repite. Las caducadas no restan nada.

Limitaciones de medición: no se registran palabras escritas, distancia, tareas ni la hora a la que haces cada
hábito. Escritura y espiritualidad sin tiempo anotado, alimentación (con meta de 1) y los hábitos generales solo
tienen misiones de días y rachas, y lo dicen («se basa en tus marcas»). No hay misiones de palabras ni de kilómetros.

| Misiones de hoy |
|---|
| <img src="docs/capturas/misiones/misiones-movil.jpg" width="260"> |

## Bienvenida: cada persona elige sus cinco

- Quien abre la app por primera vez (sin nada guardado) ve una pantalla para elegir **sus cinco hábitos**.
  Hay ideas para tocar (orar, beber agua, leer, meditar, caminar, estudiar, dormir temprano…) y el nombre es libre.
  Se puede empezar con menos de cinco y definir el resto luego con ✎.
- «Ya tengo cuenta» lleva a entrar en la nube: si esa cuenta ya tiene hábitos, se recuperan y la bienvenida no vuelve.
  Si un dispositivo nuevo pasó por la bienvenida antes de entrar, los hábitos de la copia con historial mandan.
- Quien ya usaba la app no la ve.
- Siempre son cinco: es la idea de la app.

| Bienvenida |
|---|
| <img src="docs/capturas/bienvenida.png" width="260"> |

## Objetivo actual

- De los cinco, uno es el **objetivo actual**: el hobby o proyecto en el que te enfocas ahora. Va siempre el último,
  destacado, y se marca cada día como los demás (racha incluida).
- Cuando lo consigues, en su ✎ pulsas **«✦ Lo conseguí»** y escribes el siguiente. El terminado se guarda en el perfil
  (nombre, desde, hasta y días dedicados), suma **+200 XP** y cuenta para los logros «Objetivo logrado», «Tres objetivos»
  y «Diez objetivos». El nuevo empieza hoy con la racha en cero.
- «Cambiar de objetivo sin terminarlo» también existe: guarda el historial pero no cuenta como conseguido.
- Para quien pasó por la bienvenida es el quinto. Para quien ya usaba la app es el del hobby (id `hobby`), que pasa a
  mostrarse en último lugar.
- **Tiempo dedicado**: el botón **⏱** de la tarjeta abre −15 / +15 / +30 / +1 h para anotar cuánto trabajaste ese día
  (también en días anteriores desde el calendario). Muestra el tiempo del día y el total del objetivo. Anotar tiempo
  marca el día como hecho. Al pulsar «Lo conseguí», el total queda guardado con el objetivo en el perfil.
- Las horas de aviso del objetivo se conservan al pasar al siguiente objetivo.

| Tiempo dedicado |
|---|
| <img src="docs/capturas/tiempo-objetivo.png" width="260"> |

| Objetivo actual | Lo conseguí | Objetivos en el perfil |
|---|---|---|
| <img src="docs/capturas/objetivo-inicio.png" width="230"> | <img src="docs/capturas/objetivo-lo-consegui.png" width="230"> | <img src="docs/capturas/objetivo-perfil.png" width="230"> |

## Personalizar las cinco acciones

- El **✎** de cada tarjeta abre la edición dentro de la misma tarjeta: **nombre** y **color** (paleta de 10 colores).
- El nombre nuevo rige **desde hoy**: los días anteriores conservan el nombre que tenían. El historial nunca se pierde
  porque cada acción tiene un identificador fijo.
- El color se aplica a toda la acción al momento.
- Toca «Listo», pulsa Intro o toca fuera de la tarjeta para guardar.
- **Cambiar por otro hábito** (dentro del ✎) es distinto de renombrar: el hábito nuevo empieza hoy con la racha en cero.
  El anterior se queda en el historial con sus días, su nombre y sus hitos, y la XP ganada no se pierde. Renombrar, en
  cambio, es corregir el nombre del mismo hábito y conserva la racha.
- En el móvil, la app respeta la muesca y la barra de inicio, los botones miden al menos 40 px y los campos no hacen zoom al escribir.

| Editar nombre y color | Cambiar por otro hábito | Los hábitos de otra persona |
|---|---|---|
| <img src="docs/capturas/editar.png" width="230"> | <img src="docs/capturas/cambiar-habito.png" width="230"> | <img src="docs/capturas/otros-habitos.png" width="230"> |

## Agua y acciones de varias veces al día

- **Beber agua** empieza con una meta de **8 vasos**. Cada toque suma uno; el anillo muestra cuántos llevas.
  Al llegar a la meta la acción queda completada (racha, XP y calendario cuentan igual que antes).
- El botón **−** de la tarjeta quita uno si tocaste de más.
- Cualquier acción puede tener su meta: ✎ → «Veces al día» (de 1 a 20). Con 1 vuelve a ser un toque simple.
- Cambiar la meta rige desde hoy; los días pasados conservan si se completaron o no.
- Las veces de cada día se guardan y se sincronizan. Al elegir un día anterior en el calendario se ve cuántas fueron
  («Ese día: 5 de 8») y se puede corregir.

| Contador de agua | Agua en un día anterior |
|---|---|
| <img src="docs/capturas/agua-contador.png" width="260"> | <img src="docs/capturas/dia-anterior-agua.png" width="260"> |

## Descanso: cuánto dormiste

Bajo la fecha hay una línea de sueño. Por la noche tocas **☾ Me acuesto** y al despertar **Me levanto**: la app guarda las dos horas en el día en que te levantas. Si se te olvidó, toca **Anotar cómo dormiste** (o la línea de un día anterior) y escribe las horas; también sirve para corregirlas o borrarlas.

- Muestra lo dormido (p. ej. «Dormiste 6 h 30 · algo corto») y, con dos noches o más, la media de 7 días.
- Valoración orientativa: menos de 6 h «poco», de 6 a 7 h «algo corto», de 7 a 10 h «bien», más de 10 h «largo». Las guías para adultos suelen recomendar 7 horas o más; no es una evaluación médica.
- Si uno de tus cinco hábitos es de ejercicio (se reconoce por el nombre: ejercicio, gimnasio, correr, caminar, yoga…), aparece un consejo suave cuando dormiste menos de 6 h o la media de la semana baja de 7 h.
- Un «Me acuesto» de hace más de 20 horas se da por olvidado y no inventa una noche.
- El sueño no da XP ni cuenta para rachas. Se sincroniza con la nube noche por noche.

## Avisos (notificaciones)

- Arriba, bajo «Guardado en la nube», está **«Activar avisos»**: abre un panel con todas las horas de aviso de los cinco,
  el botón para activarlos en ese dispositivo y **«Enviarme un aviso de prueba»** para comprobar que llegan.
- **Horas por defecto**: cada hábito empieza con horas según su tipo (orar 7 a. m. y 9 p. m.; agua 9 a. m., 12, 3 y
  6 p. m.; ejercicio 6 p. m.; meditar 7:30 a. m.; leer 9:30 p. m.; objetivo actual 7 p. m.; cualquier otro 8 p. m.…, ver `SUGGESTIONS`
  y `REMIND_KEYWORDS` en `js/definitions.js`). Se ponen una sola vez y nunca pisan horas ya elegidas; se cambian o quitan
  en el panel. Hasta que el móvil activa los avisos, el botón se ve resaltado: «Activa los avisos aquí».
- Todas las horas se eligen y se ven en formato de 12 horas (a. m. / p. m.), sea cual sea el ajuste del dispositivo;
  por dentro se guardan como `HH:MM` de 24 h, que es lo que lee la Edge Function.
- También desde ✎ → «Avisos»: añade una o varias horas por acción (por ejemplo, agua a las 10:00 a. m., 1:00 p. m. y 4:00 p. m.).
- Solo avisa **si la acción aún no está hecha** ese día. Para el agua dice cuántos llevas.
- Hace falta la copia en la nube con sesión iniciada. La primera vez, la app pide permiso de notificaciones en ese
  dispositivo («Activar avisos en este dispositivo»). Se pueden desactivar con «desactivar» o desde los ajustes del teléfono.
- Cómo funciona: Chrome no permite programar notificaciones locales con la app cerrada, así que las envía el servidor.
  Una tarea de `pg_cron` llama cada 5 minutos a la Edge Function `recordatorios`
  (`supabase/functions/recordatorios`), que mira las horas en la zona horaria de cada dispositivo y envía un
  Web Push cifrado (RFC 8291, sin librerías). Puede llegar hasta unos 5 minutos después de la hora elegida.
- Envío fiable: antes de enviar, la función «reclama» el aviso con una actualización condicional de `last_run`, así
  que dos ejecuciones a la vez no lo mandan dos veces. Si el servicio Push falla de forma temporal (429, 5xx, red),
  el aviso no se da por enviado: se reintenta en las siguientes ejecuciones, hasta 3 intentos (`push_subs.fails`).
  Un reintento lleva la misma etiqueta y el mismo `Topic`, así que no aparece como dos notificaciones. Las reglas
  están en `supabase/functions/recordatorios/logic.ts` y tienen pruebas en `tests/run.js`.
- Si el navegador renueva o caduca la suscripción (`pushsubscriptionchange`), el Service Worker se vuelve a suscribir
  solo. La nueva se guarda en la nube en cuanto se abre la app (y se borra la antigua); si el navegador la perdió sin
  renovarla, la app la recrea al abrirse, sin volver a pedir permiso.
- Configuración en Supabase (una vez):
  1. Crea en Vault los secretos `vapid_public`, `vapid_private` y `recordatorios_secret` (instrucciones al principio
     de `supabase/push.sql`). Las claves VAPID y el secreto del cron viven en Vault, nunca en el repositorio.
  2. Ejecuta `supabase/push.sql` en el SQL Editor (tabla `push_subs`, función de configuración y tarea cada 5 min).
     Cambia en él la dirección del proyecto (`https://<ref>.supabase.co/functions/v1/recordatorios`) si usas otro.
  3. Despliega la Edge Function con sus tres archivos (`index.ts`, `logic.ts`, `webpush.ts`) y **sin verificación
     de JWT**, porque la protege el secreto del cron: `supabase functions deploy recordatorios --no-verify-jwt`.
  4. Pon la clave **pública** VAPID en `js/config.js` (`vapid`).

| Botón y panel de avisos | Aviso de prueba | Horas por defecto | Desde ✎ |
|---|---|---|---|
| <img src="docs/capturas/avisos-panel.png" width="200"> | <img src="docs/capturas/avisos-prueba.png" width="200"> | <img src="docs/capturas/avisos-defecto.png" width="200"> | <img src="docs/capturas/avisos-editar.png" width="200"> |

- Si no llegan: la función necesita permiso de lectura sobre `push_subs` y `five_state` para `service_role`
  (incluido en `supabase/push.sql`). Si no lo tiene, responde 500 y lo deja en los logs en vez de fingir que no hay dispositivos.

## Perfil y tienda de decoraciones

Toca tu **avatar**, junto al nivel, para abrir tu perfil. Se abre en una vista aparte: las cinco acciones siguen siendo la pantalla principal.

**El perfil** muestra banner, foto (o tu inicial), nombre, lema, hasta 3 insignias y tus números: nivel, XP total,
hábitos formados y mejor racha. Con **Editar** cambias la foto, el nombre y el lema. La foto se recorta en cuadrado y se
reduce a 192×192 antes de guardarse, para que sincronice rápido.

**La tienda** vende decoraciones con XP. Todas son diseño propio, en CSS y SVG:

| Tipo | Se compran | Se ganan (logros) |
|---|---|---|
| Marcos del avatar | Brote 150 · Amanecer 300 · Marea 450 · Pulso 650 · Aurora 1200 · Sol interior 2500 (pide nivel 10) | Laurel (primer hábito de 21 días) · Cinco de cinco (30 días completos) |
| Banners | Calma 100 · Bosque 300 · Cumbre 500 · Océano 700 · Alba 1000 · Noche serena 1800 | Jardín (3 hábitos formados, con los colores de tus acciones) |
| Stickers (tableta u ordenador) | Brote 80 · Gota 80 · Hoja 120 · Té caliente 150 · Sol 200 · Luna 200 · Ola 250 · Libro abierto 300 · Latido 300 · Pesa 350 · Cumbre 450 · Vela 450 · Paloma 600 · Loto 700 · Un día a la vez 900 · Sello 21 días 1200 (pide un hábito formado) · Arcoíris 1500 · Constante 2000 (pide nivel 5) | — |
| Insignias (hasta 3 a la vez) | Mejor que ayer 300 · Mente en calma 400 · Cuerpo fuerte 400 · Fe constante 400 | Primer paso · Día completo · Siete días · Hábito formado · Cien días · Arranque (3) · Dos semanas (14) · Un mes (30) · Raíz profunda (66) · Un año (365) · Presente / Cien días activos / Un año presente (30, 100, 365 días con al menos un hábito) · Siete y Cien completos · Cinco hábitos (los cinco formados) · Mil acciones · Nivel 5 · Nivel 20 |

- **Gastar no baja tu nivel ni tu XP total.** Lo que baja es el **saldo para gastar**: XP total menos el precio de lo comprado.
  Cada acción que marcas suma al saldo.
- Si al desmarcar días la XP queda por debajo de lo gastado, el saldo se queda en 0 y **lo comprado se conserva**.
- **Doble gasto sin conexión**: si dos dispositivos gastan el mismo saldo en cosas distintas antes de sincronizar, al
  fusionar se devuelve la compra más reciente que sobra (la app avisa) y el saldo vuelve a cuadrar. La XP y el historial
  no cambian, y la decoración devuelta se puede volver a comprar.
- Para comprar hay que tocar dos veces: la primera vez el botón cambia a «Confirmar». Lo comprado se pone al momento.
- Toca **Usar** o **En uso** para poner o quitar una decoración.
- Arriba se ven por separado la **XP acumulada**, la **disponible** y la **gastada**. Los filtros separan por tipo y
  «Míos» muestra solo lo que ya tienes. Tocar la vista previa de un artículo lo enseña puesto en tu perfil antes de comprarlo.
- **Temas**: cambian los tonos de fondo de toda la app (Grafito 400, Bosque 600, Océano 600, Vino 800, Arena 800,
  Alba pide nivel 30). Los colores de tus cinco acciones no cambian.
- **Títulos** comprables o ganados: Paso a paso 300, Mejor que ayer 500, Constancia en silencio 700, Corazón de roble (racha de 100)
  y Cinco de cinco (100 días completos).
- Nunca se cambia el precio ni el id de algo ya publicado: el saldo se calcula con el precio actual.
- **Stickers**: en pantallas de 768 px o más se pegan en los espacios vacíos a los lados de tus hábitos.
  Se mueven arrastrándolos (con el ratón o el dedo) y se quitan con la × o desde la tienda. Viven por detrás de todo,
  así que nunca tapan las acciones ni el calendario. La posición se guarda en proporción al margen, así que se adapta
  a cualquier ancho. En el móvil siguen guardados, pero no se dibujan.

  ![Stickers en escritorio](docs/capturas/stickers/escritorio.png)
- Los logros se desbloquean solos al cumplir su requisito, y un aviso te lo dice al marcar.
- También hay logros por objetivos conseguidos: Objetivo logrado (1), Tres objetivos (3) y Diez objetivos (10).
- El perfil muestra además el objetivo en curso y la lista de objetivos conseguidos (fechas, días, tiempo dedicado y XP).

| Logros generales |
|---|
| <img src="docs/capturas/logros-generales.png" width="260"> |

| Perfil | Tras comprar | Marcos | Banners |
|---|---|---|---|
| <img src="docs/capturas/perfil-movil-perfil.png" width="200"> | <img src="docs/capturas/perfil-movil-compra.png" width="200"> | <img src="docs/capturas/perfil-movil-marcos.png" width="200"> | <img src="docs/capturas/perfil-movil-banners.png" width="200"> |

| Perfil en escritorio |
|---|
| <img src="docs/capturas/perfil-escritorio-perfil.png" width="640"> |

## Maestrías

Un adorno especial que va **sobre tu foto** cuando llevas **66 días seguidos** en un mismo hábito. No se compran: se ganan,
y se ponen o se quitan desde el perfil (uno a la vez).

Son **animados** (SVG propio y CSS, no GIF: nítidos a cualquier tamaño, fondo transparente y ligeros): alas que aletean
y aureola que flota, corrientes de agua que giran, llamas vivas con un rayo que estalla, ondas de calma que se expanden,
un libro que pasa sus páginas y una corona con rayos y gemas en órbita. Solo se animan `transform` y `opacity`, y con
«reducir movimiento» se quedan quietos. [Vídeo](docs/capturas/maestrias-animadas.mp4).

| Maestría | Hábito | Adorno |
|---|---|---|
| Alas y aureola | orar, rezar, leer la Biblia… | alas que aletean, aureola que flota, haces de luz y destellos |
| Manantial | beber agua | corrientes que giran en sentidos opuestos, gota y burbujas |
| Fuerza viva | ejercicio, correr, caminar, gimnasio, yoga… | llamas vivas, rayo que estalla, anillo de energía y chispas |
| Loto | meditar, respirar | loto que respira, ondas que se expanden, luces flotantes |
| Páginas | leer, libros | libro con una página que pasa sola, anillo y destellos |
| Corona constante | cualquier hábito | corona brillante, dos capas de rayos y gemas en órbita |

El tipo se reconoce por el **nombre** que tenía el hábito durante la racha (no por el hueco), así que funciona con los
hábitos de cualquier persona y con «Cambiar por otro hábito». Todas las insignias, marcos y banners anteriores (incluidos
Fe constante, Cuerpo fuerte y Mente en calma) se mantienen.

**Etapas**: la misma maestría crece con la racha. A los 100, 200 y 365 días seguidos se añade un anillo más
alrededor de la foto, y cada récord da XP una vez (+150, +250, +500). Quedan guardados en `records`.

| Etapas de la maestría |
|---|
| <img src="docs/capturas/maestrias-etapas/maestria-etapas.jpg" width="320"> |

| Maestría puesta | En la tienda |
|---|---|
| <img src="docs/capturas/maestria-perfil.png" width="230"> | <img src="docs/capturas/maestrias.png" width="230"> |

## Compartir logros y tus redes

Cuando pasa algo grande (hábito formado a los 21 días, una racha de 7, 14, 30… días, subir de nivel, conseguir un
objetivo o ganar una maestría), el mensaje de celebración trae un botón **Compartir**. También se comparte desde el
perfil («Compartir mi perfil») y desde cada objetivo conseguido.

- Crea una **imagen** con tu foto, marco, banner, nombre, lema, el logro y tus números, en formato **historia 9:16**
  (estados de WhatsApp, historias de Instagram) o **cuadrado**.
- En el móvil abre el menú de compartir del sistema (Web Share API) para elegir WhatsApp, Instagram u otra app.
  Si el navegador no puede enviar archivos, la imagen se **descarga**.
- La imagen se crea en el dispositivo y solo sale si la compartes. El perfil nunca muestra los nombres de tus hábitos;
  en un logro de un hábito el nombre se puede ocultar, y si es de oración va **oculto por defecto**.

**Tus redes**: en «Editar» del perfil puedes añadir Instagram, TikTok, YouTube, X, WhatsApp, Spotify, Strava, GitHub,
Discord o una web. Se ven como fichas en el perfil y, si quieres, en las imágenes. Son **enlaces que escribes tú**:
a diferencia de Discord, que verifica cada cuenta iniciando sesión en esa red, Constante no se conecta a ellas ni comprueba
que sean tuyas (no hay servidor ni permisos). Los iconos son dibujos propios y genéricos, no los logotipos de las marcas.

**Acompañar**: en ✎ de cada hábito puedes pegar un enlace (tu playlist de Spotify para orar, un video de YouTube para
entrenar…). Aparece ♪ en la tarjeta de hoy y lo abre con un toque, sin marcar el hábito. No usa la API de Spotify ni pide cuenta.

| Celebración | Compartir | Historia 9:16 | Cuadrado |
|---|---|---|---|
| <img src="docs/capturas/compartir/1-celebracion-compartir.png" width="190"> | <img src="docs/capturas/compartir/2-hoja-compartir.png" width="190"> | <img src="docs/capturas/compartir/3-tarjeta-historia.png" width="190"> | <img src="docs/capturas/compartir/4-tarjeta-cuadrada.png" width="190"> |

| Perfil con redes | Editar redes | Acompañar |
|---|---|---|
| <img src="docs/capturas/compartir/5-perfil-redes.png" width="190"> | <img src="docs/capturas/compartir/6-editar-redes.png" width="190"> | <img src="docs/capturas/compartir/8-acompanar.png" width="300"> |

## Copia en la nube (Supabase)

Es opcional: sin configurar, la app funciona igual, pero solo en ese dispositivo. La app publicada ya está conectada.

- Todo se guarda **primero en el dispositivo** y la app funciona sin conexión. Tras cada cambio se hace
  «traer → fusionar → subir», así que varios dispositivos acaban con los mismos datos.
- Para gastar poca transferencia, primero se pregunta solo la fecha de la copia en la nube; el historial se
  descarga únicamente si otro dispositivo lo cambió. La subida es condicional: si otro dispositivo subió entre medias,
  se vuelve a fusionar con su versión en lugar de pisarla.
- **Entrar**: toca «Sin copia en la nube» bajo el nivel y elige **«Continuar con Google»** o escribe tu correo y abre
  el enlace que te llega **en el mismo dispositivo**. No hay contraseñas. El botón de Google solo aparece si el proveedor
  está activo en Supabase (la app lo consulta al abrir).
- **Correo y Google son la misma cuenta** si el correo es el mismo: Supabase vincula las dos formas de entrar al mismo
  usuario (vinculación automática de identidades), así que el historial no se separa. Si entras con Google con un correo
  distinto al que usabas, será otra cuenta.
- El indicador muestra el estado: guardado en la nube, sincronizando, sin conexión o error.
- **Fusión sin pérdidas**: cada acción de cada día gana su versión modificada más tarde (`marks`), con sus veces,
  minutos y marca de versión mínima; si una copia la tiene hecha a tiempo, una marca tardía de otro dispositivo no le
  quita la XP; los nombres se conservan por fecha; los hitos nunca se borran; el perfil, las metas, los avisos y
  las versiones mínimas editados más tarde ganan; las compras y los objetivos conseguidos se unen. Si solo una copia
  tiene historial, sus hábitos mandan. Los campos que una versión antigua no conoce se conservan.
- Si los datos del dispositivo se pierden o se reinician, la app descarga la nube antes de subir nada: nunca sube un
  estado vacío encima de tu historial. Cada petición tiene un tiempo límite de 20 s y, si el servidor rechaza la sesión,
  se renueva una vez y se repite.
- Cerrar sesión no borra nada del dispositivo. Si después entras con **otra** cuenta en ese mismo dispositivo, su historial
  **no** se mezcla con el de la cuenta anterior: los datos de la anterior se apartan en el dispositivo
  (`five.v1.account.<id>`) y vuelven en cuanto esa cuenta entra de nuevo. Los datos creados antes de entrar por primera
  vez pasan a la primera cuenta con la que entras.
- **Tus datos**: en el mismo panel, «Descargar mis datos» guarda todo el historial en un archivo `.json` que es tuyo
  (puedes guardarlo en Drive, en el correo o donde quieras). «Importar» lo combina con lo que ya hay, con la misma
  fusión sin pérdidas; no hace falta sesión. Antes de combinar, la copia se revisa: fechas, hábitos, metas y horas que
  no tengan la forma correcta se descartan del archivo (nunca de lo que ya hay).

| Entrar a la nube |
|---|
| <img src="docs/capturas/nube.png" width="260"> |

### Configurar tu propio proyecto de Supabase

1. Crea un proyecto gratuito en supabase.com.
2. **SQL Editor → New query**: pega `supabase/schema.sql` y pulsa **Run**. Esto crea la tabla `five_state`, la protege
   para que cada usuario solo vea lo suyo (RLS) y da los permisos de la API.
3. **Authentication → URL Configuration**: en *Site URL* y en *Redirect URLs* pon la dirección donde abres la app
   (por ejemplo `https://je7remy.github.io/five/` y `https://je7remy.github.io/five/**`).
4. *(Opcional)* **Continuar con Google**: en Google Cloud Console crea un cliente OAuth de tipo *Aplicación web* con
   el origen JavaScript `https://je7remy.github.io` y el URI de redirección `https://<tu-proyecto>.supabase.co/auth/v1/callback`
   (lo muestra Supabase en *Authentication → Sign In / Providers → Google*). Pega ahí el *Client ID* y el *Client secret*
   y activa Google. Guía oficial: https://supabase.com/docs/guides/auth/social-sign-in/auth-google
5. **Project Settings → API**: copia la *Project URL* y la clave pública (*publishable* o *anon*) en `js/config.js`.
   Nunca pongas ahí la clave secreta (*service_role* / *secret*).

Notas:
- En el plan gratuito sin SMTP propio no se pueden editar las plantillas de correo, así que el correo trae solo un enlace, no un código.
- Supabase puede pausar un proyecto gratuito tras unos días sin actividad. Los datos se conservan y se reactiva desde el panel.
  Con uso diario no debería ocurrir. Conviene comprobar las condiciones actuales del plan gratuito en supabase.com, porque pueden cambiar.

## Uso e instalación

- **En línea**: abre https://je7remy.github.io/five/. GitHub Pages publica automáticamente la rama `main`.
- **Como app (PWA)**: desde el navegador del móvil, «Añadir a pantalla de inicio». Funciona sin conexión.
- **En local**: abre `index.html` en el navegador (funciona sin servidor, aunque la PWA necesita HTTPS).
- Al publicar cambios en los archivos, sube el número de `CACHE` en `sw.js` para que la app instalada se actualice.
  Cuando hay una versión nueva, la app la descarga en segundo plano y muestra un aviso discreto
  «Hay una versión nueva · Actualizar». No recarga sola: tú eliges cuándo, para no cortar nada a medias.
  Si lo ignoras, la versión nueva se usa la próxima vez que abras la app.

## Accesibilidad

- Cada acción tiene un botón real (el círculo) con su nombre, estado y racha para el lector de pantalla; se marca con
  Espacio o Intro. Tocar cualquier parte de la tarjeta sigue marcándola.
- Con el perfil, la bienvenida o la hoja de compartir abiertos, lo de detrás queda inerte: el foco del teclado no se escapa.
- Los avisos se anuncian (`role="status"`), y los filtros indican cuál está activo (`aria-pressed`).
- Con «reducir movimiento» del sistema, las animaciones (entrada, celebraciones, maestrías, rangos) se quedan quietas.

## Pruebas

La app no tiene dependencias. Las pruebas usan Node 22 o posterior:

```
node tests/check.js   # sintaxis, archivos del Service Worker, rutas bajo /five/ y que no haya secretos
node tests/run.js     # lógica, sin dependencias
```

`tests/run.js` cubre la fusión entre dispositivos, la importación, la nube con un servidor simulado (datos
reiniciados, sesión rechazada, peticiones colgadas), las rachas con días perdonados, los hitos, la XP tardía,
los rangos, las estadísticas por periodo, los logros, las maestrías, la tienda, los desafíos y las reglas de
los avisos de la Edge Function (zonas horarias, medianoche, cambio de hora, reintentos y envíos duplicados).

Pruebas en un navegador real (Chromium con Playwright, solo para desarrollo):

```
npm install
npx playwright install chromium   # la primera vez
npm run e2e
```

GitHub Actions (`.github/workflows/pruebas.yml`) ejecuta todo lo anterior y `deno check` de la Edge Function
en cada push y pull request.

## Datos y reglas

- Cada día empieza con las cinco acciones pendientes y cada fecha conserva su propio registro.
- Las rachas se calculan por acción con una sola definición (`F.eachRun` en `js/streaks.js`) para tarjetas, hitos,
  logros y maestrías: un día fallado se perdona una vez cada 7 días; dos seguidos la cortan.
  Los días pasados se pueden corregir desde el calendario.
- Se usa la fecha local del dispositivo. Si la app sigue abierta a medianoche, pasa sola al día nuevo.
- Los datos viven en `localStorage`, clave **`five.v1`** (no cambiar: ahí está todo el historial):

```
{
  v: 1,
  actions:   [{ id, color, colorAt?, names: [{ from: 'YYYY-MM-DD', name, at?, fresh? }] }],
  days:      { 'YYYY-MM-DD': { <idAcción>: true } },
  stamps:    { 'YYYY-MM-DD': ms },           // última modificación de cada día (para fusionar)
  milestones:[{ action, date, days, name }], // hitos de 21 días, permanentes
  xp:        number,                         // derivada del historial
  profile:   { name, motto, photo, frame, aura, banner, badges: [], stickers: [{ id, side, x, y, r }], at },  // aura = maestría puesta; stickers en stickers.js
  purchases: { <idDecoración>: ms },         // compras con XP
  counts:    { 'YYYY-MM-DD': { <idAcción>: n } },  // veces hechas (acciones con meta > 1)
  minutes:   { 'YYYY-MM-DD': { <idAcción>: n } },  // minutos dedicados (objetivo actual)
  goals:     { <idAcción>: { n, at } },             // meta diaria de veces
  reminders: { at, items: { <idAcción>: ['HH:MM'] }, defaults? }, // horas de aviso (defaults: ya se pusieron las de por defecto)
  setup:     ms,                             // cuándo se pasó por la bienvenida
  objectives:[{ action, name, from, to, days, minutes, at }], // objetivos conseguidos (suman XP)
  minimal:   { 'YYYY-MM-DD': { <idAcción>: true } },  // hecha solo en su versión mínima
  minis:     { <idAcción>: { text, at } },            // texto de la versión mínima
  marks:     { 'YYYY-MM-DD': { <idAcción>: ms } },    // cuándo se tocó cada acción (fusión por acción)
  late:      { 'YYYY-MM-DD': { <idAcción>: true } },  // marcada más de 2 días después: sin XP
  earned:    { <idLogro>: 'YYYY-MM-DD' },             // logros ganados, permanentes
  records:   [{ action, date, days, name }],          // récords de 100, 200 y 365 días (maestrías)
  challenges:{ <idDesafío@periodo>: { at, from, done? } } // desafíos aceptados (done = fecha en que se cumplió)
}
```

- `days` sigue siendo la fuente de verdad de lo completado; `counts` es un detalle aparte. Así las versiones antiguas
  de la app siguen leyendo el historial, y al fusionar se conservan los campos que una versión no conoce.
- Ids fijos de los cinco huecos: `orar`, `agua`, `ejercicio`, `hobby`, `quinta`. Son internos: cada persona pone sus
  propios hábitos. Una entrada de `names` con `fresh: true` marca el día en que empezó otro hábito en ese hueco; rachas,
  hitos y logros no cruzan esa fecha. Las versiones antiguas la leen como un cambio de nombre.
- Los logros miden constancia (rachas, días activos, días completos, hábitos formados, acciones, nivel), nunca el
  contenido del hábito, así que cualquiera puede ganarlos con sus propios hábitos.
- Niveles, rangos, saldo y estadísticas no se guardan: se calculan a partir de estos datos. Los logros se calculan
  y además se anota la fecha en `earned` para que no se pierdan. `profile` guarda también `title` y `theme`.
- Todos los campos nuevos son aditivos: una versión antigua de la app los ignora y la fusión los conserva.
- Si los datos guardados no se pueden leer, se apartan en otra clave en vez de borrarse.

## Estructura del código

```
index.html
css/style.css        estilos (incluye el arte SVG de marcos y banners)
js/definitions.js    los cinco huecos, sugerencias de hábitos, paleta y constantes de XP
js/config.js         URL y clave pública de Supabase (opcional)
js/dates.js          fechas locales del dispositivo
js/storage.js        persistencia (localStorage)
js/record.js         registro diario, nombres por fecha y colores
js/sleep.js          descanso: me acuesto / me levanto, horas dormidas y consejo
js/streaks.js        rachas e hitos de 21 días
js/levels.js         niveles, metas de racha y «hábito formado» (derivados)
js/xp.js             experiencia acumulada (F.xpByDay: única fuente de XP)
js/ranks.js          rangos, títulos e historial de niveles
js/stats.js          estadísticas y gráficas SVG
js/achievements.js   galería de logros por categorías y logros permanentes
js/challenges.js     desafíos semanales, mensuales y especiales
js/missions.js       misiones dinámicas por hábito: categorías, etapas, plantillas, progreso y fusión
js/backup.js         descargar e importar tus datos
js/shop.js           catálogo, saldo, compras, logros y datos del perfil
js/stickers.js       stickers: arte, posición en los márgenes, mover y quitar
js/links.js          tus redes en el perfil y el enlace «Acompañar» de cada hábito
js/share.js          imágenes para compartir (canvas) y hoja de compartir
js/effects.js        celebraciones visuales (+XP, destellos, vibración)
js/push.js           avisos: permiso y suscripción Web Push de este dispositivo
js/merge.js          fusión de datos entre dispositivos
js/cloud.js          acceso por correo o Google y sincronización con Supabase
js/render.js         interfaz: acciones, calendario, nivel y nube
js/profile.js        interfaz: perfil y tienda
js/setup.js          bienvenida: elegir los cinco hábitos
js/app.js            arranque y eventos
supabase/schema.sql  tabla y políticas de seguridad
supabase/push.sql    avisos: tabla push_subs, configuración y tarea cada 5 min
supabase/functions/recordatorios/  Edge Function que envía los avisos (Web Push)
manifest.json, sw.js, icons/   preparación PWA
docs/capturas/       capturas de este README
tests/run.js         pruebas (node, sin dependencias)
```

JavaScript sin dependencias externas ni módulos (funciona también abriendo el archivo). Supabase se usa con `fetch`, sin su librería.
