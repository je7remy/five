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
  { name: 'Orar a Dios',                  remind: ['07:00', '21:00'] },
  { name: 'Beber agua', goal: 8,          remind: ['09:00', '12:00', '15:00', '18:00'] },
  { name: 'Hacer ejercicio',              remind: ['18:00'] },
  { name: 'Leer 10 páginas',              remind: ['21:30'] },
  { name: 'Meditar',                      remind: ['07:30'] },
  { name: 'Caminar 30 minutos',           remind: ['17:00'] },
  { name: 'Estudiar',                     remind: ['19:00'] },
  { name: 'Escribir un diario',           remind: ['22:00'] },
  { name: 'Dormir antes de las 23:00',    remind: ['22:30'] },
  { name: 'Sin redes antes de las 10:00', remind: ['08:00'] },
  { name: 'Comer fruta o verdura',        remind: ['13:00'] },
  { name: 'Estirar',                      remind: ['08:00'] },
  { name: 'Practicar un idioma',          remind: ['20:00'] },
  { name: 'Trabajar en mi proyecto',      remind: ['19:00'] },
  { name: 'Ordenar 10 minutos',           remind: ['19:30'] },
  { name: 'Agradecer tres cosas',         remind: ['21:30'] }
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
