/**
 * definitions.js — Definición de las cinco acciones.
 *
 * Cada acción tiene un id estable que nunca cambia. El historial se guarda
 * por id, así que renombrar una acción no altera los registros pasados.
 * El nombre y el color de las cinco se pueden cambiar desde la interfaz (✎).
 * La quinta acción empieza sin nombre a propósito: la define el usuario.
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
