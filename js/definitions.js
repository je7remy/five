/**
 * definitions.js — Definición de las cinco acciones.
 *
 * Cada acción tiene un id estable que nunca cambia. El historial se guarda
 * por id, así que renombrar una acción no altera los registros pasados.
 * El nombre y el color de las cinco se pueden cambiar desde la interfaz (✎).
 * Los ids son solo «huecos» internos: cada persona pone sus propios hábitos en la bienvenida
 * (setup.js) y puede cambiar uno por otro sin perder el historial (ver F.replaceHabit).
 * Los nombres de aquí son los de quien ya usaba la app antes de la bienvenida.
 * `goal`: veces al día para darla por hecha (agua empieza en 8 vasos; el resto en 1).
 */
var FIVE = window.FIVE || {};
window.FIVE = FIVE;

FIVE.ACTIONS_DEF = [
  { id: 'orar',      name: 'Orar a Dios',                 color: '#e3bd5f' },
  { id: 'agua',      name: 'Beber agua',                  color: '#4fb0e6', goal: 8 },
  { id: 'ejercicio', name: 'Hacer ejercicio',             color: '#ec6a5c' },
  { id: 'hobby',     name: 'Trabajar en el hobby actual', color: '#9a88f2' },
  { id: 'quinta',    name: '',                            color: '#58cf98' }
];

/**
 * Sugerencias para elegir hábitos (bienvenida y «Cambiar por otro hábito»). Son solo ideas:
 * el nombre se puede escribir libremente. `goal`: veces al día con que empieza.
 * `remind`: horas de aviso con que empieza (se pueden cambiar o quitar en «Avisos»).
 */
FIVE.SUGGESTIONS = [
  { name: 'Orar a Dios',                  cat: 'espiritualidad', remind: ['07:00', '21:00'] },
  { name: 'Beber agua', goal: 8,          cat: 'hidratacion',    remind: ['09:00', '12:00', '15:00', '18:00'] },
  { name: 'Hacer ejercicio',              cat: 'ejercicio',      remind: ['18:00'] },
  { name: 'Leer 10 páginas',              cat: 'lectura',        remind: ['21:30'] },
  { name: 'Meditar',                      cat: 'meditacion',     remind: ['07:30'] },
  { name: 'Caminar 30 minutos',           cat: 'caminata',       remind: ['17:00'] },
  { name: 'Estudiar',                     cat: 'estudio',        remind: ['19:00'] },
  { name: 'Escribir un diario',           cat: 'escritura',      remind: ['22:00'] },
  { name: 'Dormir antes de las 23:00',    cat: 'descanso',       remind: ['22:30'] },
  { name: 'Sin redes antes de las 10:00', cat: 'productividad',  remind: ['08:00'] },
  { name: 'Comer fruta o verdura',        cat: 'alimentacion',   remind: ['13:00'] },
  { name: 'Estirar',                      cat: 'movilidad',      remind: ['08:00'] },
  { name: 'Practicar un idioma',          cat: 'idiomas',        remind: ['20:00'] },
  { name: 'Trabajar en mi proyecto',      cat: 'productividad',  remind: ['19:00'] },
  { name: 'Ordenar 10 minutos',           cat: 'organizacion',   remind: ['19:30'] },
  { name: 'Agradecer tres cosas',         cat: 'escritura',      remind: ['21:30'] }
];

/**
 * Categorías de hábito (misiones dinámicas, ver missions.js). La categoría se decide una vez, cuando
 * empieza la actividad del hueco (bienvenida o «Cambiar por otro hábito»), y se guarda en esa
 * entrada de `names` (`cat`): renombrar no la cambia; cambiar de hábito empieza otra.
 * `unit`: qué se puede anotar cada día además de marcarlo ('min' = minutos, 'pag' = páginas,
 * 'veces' = la meta de varias veces al día, 'noche' = el registro de sueño; sin unidad = solo marcar).
 * `base`: cantidad de partida para la primera misión con unidad (gradual, nunca excesiva).
 * `max`: tope de una sesión (minutos o páginas): las misiones nunca piden más, por mucho que se progrese.
 * `opt`: medición opcional (espiritualidad y escritura pueden anotar tiempo con ⏱, sin obligación):
 *   sus misiones de tiempo solo aparecen si la persona ya anotó minutos en los últimos 30 días.
 * 'veces' solo vale si la meta diaria es de 2 o más (agua, raciones de fruta…); con 1 se queda en marcar.
 * `flavor`: nombre propio de la misión semanal de esa categoría.
 */
FIVE.CATEGORIES = {
  hidratacion:    { name: 'Hidratación',                 unit: 'veces', flavor: 'Semana hidratada' },
  ejercicio:      { name: 'Ejercicio físico',            unit: 'min', base: 20, max: 90,  flavor: 'Semana activa' },
  lectura:        { name: 'Lectura',                     unit: 'pag', base: 10, max: 100, flavor: 'Semana lectora' },
  meditacion:     { name: 'Meditación',                  unit: 'min', base: 5,  max: 45,  flavor: 'Semana en calma' },
  espiritualidad: { name: 'Espiritualidad',              opt: 'min', base: 10, max: 60, flavor: 'Semana de fe' },
  caminata:       { name: 'Caminata y actividad física', unit: 'min', base: 20, max: 120, flavor: 'Semana en marcha' },
  estudio:        { name: 'Estudio y aprendizaje',       unit: 'min', base: 25, max: 180, flavor: 'Semana de estudio' },
  escritura:      { name: 'Escritura y reflexión',       opt: 'min', base: 10, max: 60, flavor: 'Semana escrita' },
  descanso:       { name: 'Descanso y sueño',            unit: 'noche', flavor: 'Semana descansada' },
  alimentacion:   { name: 'Alimentación',                unit: 'veces', flavor: 'Semana nutritiva' },
  movilidad:      { name: 'Movilidad y estiramientos',   unit: 'min', base: 5,  max: 30,  flavor: 'Semana flexible' },
  idiomas:        { name: 'Idiomas',                     unit: 'min', base: 10, max: 90,  flavor: 'Semana de práctica' },
  productividad:  { name: 'Productividad y proyectos',   unit: 'min', base: 30, max: 240, flavor: 'Semana productiva' },
  organizacion:   { name: 'Organización',                unit: 'min', base: 10, max: 60,  flavor: 'Semana en orden' },
  general:        { name: 'Hábito general',              flavor: 'Semana constante' }
};
/**
 * Excepción: «Sin redes antes de las 10:00» es de productividad, pero no tiene tiempo que anotar.
 * Las sugerencias con `unit` propia la usan en lugar de la de su categoría (null = solo marcar).
 */
FIVE.SUGGESTIONS.forEach(function (sg) { if (sg.name === 'Sin redes antes de las 10:00') sg.unit = null; });

/** Palabras clave para hábitos escritos a mano (se mira la primera que coincida; si ninguna, `general`). */
FIVE.CATEGORY_KEYWORDS = [
  [/agua|hidrat|vasos?\b/i, 'hidratacion'],
  [/orar|oraci|rezar|biblia|dios|misa|devocional|salmo|rosario|fe\b/i, 'espiritualidad'],
  [/medit|respir|mindful|silencio/i, 'meditacion'],
  [/camin|pasos|pasear|senderis/i, 'caminata'],
  [/estir|yoga|movilidad|flexib|pilates/i, 'movilidad'],
  [/ejercicio|gimnasio|gym|entren|correr|deporte|pesas|nadar|bici|cardio|flexiones|fútbol|futbol|crossfit|calistenia/i, 'ejercicio'],
  [/leer|lectura|libro|páginas|paginas/i, 'lectura'],
  [/idioma|inglés|ingles|francés|frances|alemán|aleman|italiano|portugués|portugues|japonés|japones|chino|duolingo/i, 'idiomas'],
  [/estudi|curso|aprender|repasar|clase|examen/i, 'estudio'],
  [/diario|escrib|agradec|gratitud|reflexi|journal/i, 'escritura'],
  [/dormir|sueño|sueno|descans|acostar/i, 'descanso'],
  [/fruta|verdura|comer|comida|dieta|azúcar|azucar|desayun|cocinar|proteína|proteina/i, 'alimentacion'],
  [/ordenar|limpi|organiz|recoger/i, 'organizacion'],
  [/proyecto|trabajar|hobby|program|app\b|guitarra|piano|dibuj|pintar|negocio|redes|enfoque|foco/i, 'productividad']
];

// ── Misiones dinámicas (ajustables, ver missions.js) ─────────
/** XP de cada misión según su dificultad: 1 sencilla, 2 intermedia, 3 avanzada, 4 excepcional. */
FIVE.MISSION_XP = { 1: 10, 2: 20, 3: 30, 4: 50 };
FIVE.MISSION_TIER = { 1: 'Sencilla', 2: 'Intermedia', 3: 'Avanzada', 4: 'Excepcional' };
/**
 * Etapas de cada hábito, calculadas solo con su propio historial (desde que empezó en su hueco):
 * se llega a una etapa con al menos `total` días hechos y una mejor racha de `best` días.
 */
/**
 * Dos tipos de misión: las diarias (se hacen en el día, +10 o +20) y los desafíos de continuidad
 * (3, 5 o 7 días, +20 a +50). Como mucho MISSION_DAILY_MAX diarias al día, repartidas entre hábitos.
 */
FIVE.MISSION_DAILY_MAX = 2;
FIVE.MISSION_STAGES = [
  { n: 1, name: 'Inicio',     total: 0,  best: 0 },
  { n: 2, name: 'Constancia', total: 7,  best: 3 },
  { n: 3, name: 'Superación', total: 21, best: 7 },
  { n: 4, name: 'Dominio',    total: 60, best: 21 }
];

/**
 * Horas de aviso por defecto cuando el nombre no es una sugerencia exacta: se busca una palabra
 * clave. El objetivo actual usa FOCUS_REMIND y cualquier otro hábito, OTHER_REMIND.
 */
FIVE.REMIND_KEYWORDS = [
  [/agua|hidrat/i, ['09:00', '12:00', '15:00', '18:00']],
  [/orar|oraci|rezar|biblia|dios/i, ['07:00', '21:00']],
  [/ejercicio|gimnasio|gym|entren|correr|deporte/i, ['18:00']],
  [/medit|respir/i, ['07:30']],
  [/leer|lectura|libro/i, ['21:30']],
  [/camin|pasos/i, ['17:00']],
  [/estudi|idioma|ingl/i, ['19:00']],
  [/diario|escrib/i, ['22:00']],
  [/dormir|sueño/i, ['22:30']]
];
FIVE.FOCUS_REMIND = ['19:00'];
FIVE.OTHER_REMIND = ['20:00'];

/** Colores que se pueden elegir para cada acción (los cinco originales primero). */
FIVE.PALETTE = [
  '#e3bd5f', '#4fb0e6', '#ec6a5c', '#9a88f2', '#58cf98',
  '#f2994a', '#f08fc0', '#5fd0d0', '#b6d65a', '#c0c6d2'
];

/** Máximo de veces al día que se puede fijar como meta de una acción. */
FIVE.MAX_GOAL = 20;

/** Días consecutivos del hito simbólico. */
FIVE.MILESTONE_DAYS = 21;

/** Experiencia: cada acción completada, cada día completo y cada hito alcanzado. */
FIVE.XP_PER_COMPLETION = 10;
FIVE.XP_PER_MILESTONE = 100;
/**
 * Maestrías a largo plazo: rachas de 66, 100, 200 y 365 días quedan registradas para siempre
 * (`records`) y hacen evolucionar la maestría. XP única por cada registro (66 no da XP).
 */
FIVE.MASTERY_STAGES = [66, 100, 200, 365];
FIVE.RECORD_XP = { 100: 150, 200: 250, 365: 500 };
/** Bono por completar las cinco acciones el mismo día. */
FIVE.XP_PER_PERFECT_DAY = 25;
/**
 * Corregir días pasados está permitido, pero una acción marcada más de LATE_XP_DAYS días después
 * de su fecha no da XP (sí cuenta para rachas, hitos e historial). Lo marcado antes de esta regla no cambia.
 */
FIVE.LATE_XP_DAYS = 2;
/** Por cada objetivo (hobby o proyecto del hueco de foco) que se da por conseguido. */
FIVE.XP_PER_OBJECTIVE = 200;

// ── Racha amable, versión mínima (ajustables) ───────────────
/**
 * Racha que perdona: si fallas hasta GRACE_DAYS días seguidos y vuelves, la racha sigue
 * (los días fallados no suman). Solo se perdona una vez cada GRACE_COOLDOWN días.
 * GRACE_DAYS = 0 vuelve a la regla estricta: un día sin marcar corta la racha.
 */
FIVE.GRACE_DAYS = 1;
FIVE.GRACE_COOLDOWN = 7;

/**
 * Versión mínima: marcar «lo mínimo» mantiene la racha y da menos XP que hacerlo completo.
 * MINIMAL_FULL_DAY: ¿un día con alguna acción en su versión mínima cuenta como «día completo»?
 */
FIVE.XP_PER_MINIMAL = 4;
FIVE.MINIMAL_FULL_DAY = false;
