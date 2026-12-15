/**
 * definitions.js — Definición de las cinco acciones.
 *
 * Cada acción tiene un id estable que nunca cambia. El historial se guarda
 * por id, así que renombrar una acción no altera los registros pasados.
 * `editable: true` permite cambiar el nombre desde la interfaz.
 * La quinta acción empieza sin nombre a propósito: la define el usuario.
 */
var FIVE = window.FIVE || {};
window.FIVE = FIVE;

FIVE.ACTIONS_DEF = [
  { id: 'orar',      name: 'Orar a Dios',                 color: '#e3bd5f', editable: false },
  { id: 'agua',      name: 'Beber agua',                  color: '#4fb0e6', editable: false },
  { id: 'ejercicio', name: 'Hacer ejercicio',             color: '#ec6a5c', editable: false },
  { id: 'hobby',     name: 'Trabajar en el hobby actual', color: '#9a88f2', editable: true  },
  { id: 'quinta',    name: '',                            color: '#58cf98', editable: true  }
];

/** Días consecutivos del hito simbólico. */
FIVE.MILESTONE_DAYS = 21;

/** Experiencia: cada acción completada, cada día completo y cada hito alcanzado. */
FIVE.XP_PER_COMPLETION = 10;
FIVE.XP_PER_MILESTONE = 100;
/** Bono por completar las cinco acciones el mismo día. */
FIVE.XP_PER_PERFECT_DAY = 25;
