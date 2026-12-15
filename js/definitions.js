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
 */
FIVE.SUGGESTIONS = [
  { name: 'Orar a Dios' },
  { name: 'Beber agua', goal: 8 },
  { name: 'Hacer ejercicio' },
  { name: 'Leer 10 páginas' },
  { name: 'Meditar' },
  { name: 'Caminar 30 minutos' },
  { name: 'Estudiar' },
  { name: 'Escribir un diario' },
  { name: 'Dormir antes de las 23:00' },
  { name: 'Sin redes antes de las 10:00' },
  { name: 'Comer fruta o verdura' },
  { name: 'Estirar' },
  { name: 'Practicar un idioma' },
  { name: 'Trabajar en mi proyecto' },
  { name: 'Ordenar 10 minutos' },
  { name: 'Agradecer tres cosas' }
];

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
/** Bono por completar las cinco acciones el mismo día. */
FIVE.XP_PER_PERFECT_DAY = 25;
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
