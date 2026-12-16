/**
 * backup.js — «Descargar mis datos» e «Importar».
 *
 * El archivo es un JSON legible con todo el historial (la misma forma que 'five.v1'),
 * para que la persona tenga siempre su propia copia, sin depender de la nube.
 * Importar nunca borra: el archivo se combina con lo que ya hay usando la misma fusión
 * por día que la nube (en un día que está en ambos, gana el cambio más reciente).
 */
(function (F) {
  var FORMAT = 'constante.datos';

  function fileName() {
    return 'constante-datos-' + F.todayKey() + '.json';
  }

  /** Descarga el estado como archivo .json. */
  F.exportData = function (state) {
    var payload = { formato: FORMAT, version: 1, exportado: new Date().toISOString(), datos: state };
    var blob = new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = fileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  };

  /**
   * Lee el texto de un archivo exportado y devuelve el estado que contiene.
   * Acepta también un 'five.v1' suelto. Lanza un error con un mensaje claro si no sirve.
   */
  F.parseImport = function (text) {
    var obj;
    try { obj = JSON.parse(text); } catch (_) { throw new Error('El archivo no es un JSON válido.'); }
    var data = obj && obj.formato === FORMAT ? obj.datos : obj;
    if (!data || typeof data !== 'object' || data.v !== 1 || !data.days || typeof data.days !== 'object' || !Array.isArray(data.actions)) {
      throw new Error('Este archivo no parece una copia de Constante.');
    }
    return data;
  };
})(window.FIVE);
