/**
 * 50_Actualizar.gs — La función principal: trae todo de Azure y rearma la hoja.
 * Es la que corre el menú «Actualizar todo» y el disparador diario.
 */

const DIAS_SERIE = 60;   // ventana de las gráficas de línea/columna

function actualizarTodo() {
  const inicio = Date.now();
  let cx;
  try {
    cx = obtenerConexion();
  } catch (e) {
    _aviso('Falta configurar la conexión.', 'Azure Mirador');
    try { abrirConfiguracion(); } catch (e2) { /* el disparador no tiene interfaz */ }
    return;
  }

  try {
    _aviso('Trayendo datos de Azure… (puede tardar un minuto)');

    // 1) Planes y suites: qué historia pertenece a qué fase
    const idx = datosFaseIndex_(cx);

    // 2) Ejecuciones de cada caso. Es lo más lento; se lee una sola vez y de
    //    aquí salen tanto el estado QA como las historias completadas.
    const pts = datosTestPoints_(cx, idx);

    // 3) Bugs y historias
    const bugsPorHu = datosBugsPorHu_(cx);
    const hus = datosHistorias_(cx, idx, pts, bugsPorHu);
    const bugs = datosBugs_(cx);

    // 4) Series temporales
    const porDia = datosEjecuciones_(cx);
    const eventosHus = datosHusCompletadas_(pts);

    // 5) Volcado a las pestañas
    escribirHUs_(cx, hus);
    escribirBugs_(cx, bugs);
    const ejec = escribirEjecuciones_(porDia, eventosHus, DIAS_SERIE);
    const personas = escribirHusPorPersona_(eventosHus, ejec.fechas);
    const agregados = escribirAgregados_(hus, bugs);

    // 6) Tablero
    let totalCasos = 0;
    Object.keys(pts).forEach(function (hu) { totalCasos += pts[hu].casos.total; });

    construirTablero_(cx, {
      hus: hus,
      bugs: bugs,
      husOk: hus.filter(function (h) { return h.estadoQa === 'Ok'; }).length,
      bugsAbiertos: bugs.filter(function (b) { return b.abierto; }).length,
      totalCasos: totalCasos,
      eventosHus: eventosHus,
      personas: personas,
      agregados: agregados,
      hojaEjec: ejec.hoja,
      filasEjec: ejec.fechas.length,
    });

    const seg = Math.round((Date.now() - inicio) / 1000);
    _aviso('✔ Listo: ' + hus.length + ' historias, ' + bugs.length + ' bugs y ' +
           eventosHus.length + ' completadas. (' + seg + ' s)');
  } catch (e) {
    const msg = String(e && e.message ? e.message : e);
    _aviso('✖ ' + msg, 'Azure Mirador — error');
    Logger.log(e);
    try {
      SpreadsheetApp.getUi().alert('No se pudo actualizar', msg, SpreadsheetApp.getUi().ButtonSet.OK);
    } catch (e2) { /* sin interfaz (disparador) */ }
  }
}

/**
 * Reasigna la historia o el bug de la fila donde tengas el cursor.
 * Funciona en las pestañas «HUs» y «Bugs».
 */
function reasignarFila() {
  const ui = SpreadsheetApp.getUi();
  try {
    const cx = obtenerConexion();
    const hoja = SpreadsheetApp.getActiveSheet();
    if ([HOJA_HUS, HOJA_BUGS].indexOf(hoja.getName()) < 0) {
      ui.alert('Sitúate en una fila de las pestañas «' + HOJA_HUS + '» o «' + HOJA_BUGS + '».');
      return;
    }
    const fila = hoja.getActiveRange().getRow();
    if (fila < 2) { ui.alert('Selecciona una fila con datos.'); return; }

    const id = hoja.getRange(fila, 1).getValue();
    const titulo = hoja.getRange(fila, 2).getValue();
    if (!id) { ui.alert('Esa fila no tiene un elemento.'); return; }

    const r = ui.prompt('Reasignar #' + id,
      String(titulo).slice(0, 90) + '\n\nEscribe el correo de la persona (vacío = quitar asignación):',
      ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) return;

    const correo = r.getResponseText().trim();
    azReasignar_(cx, id, correo);
    ui.alert('Listo', '#' + id + ' quedó asignado a: ' + (correo || 'nadie') +
             '\n\nUsa «Actualizar todo» para refrescar la hoja.', ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('No se pudo reasignar', String(e.message), ui.ButtonSet.OK);
  }
}

/** Cambia el estado en Azure del elemento de la fila activa. */
function cambiarEstadoFila() {
  const ui = SpreadsheetApp.getUi();
  try {
    const cx = obtenerConexion();
    const hoja = SpreadsheetApp.getActiveSheet();
    if ([HOJA_HUS, HOJA_BUGS].indexOf(hoja.getName()) < 0) {
      ui.alert('Sitúate en una fila de las pestañas «' + HOJA_HUS + '» o «' + HOJA_BUGS + '».');
      return;
    }
    const fila = hoja.getActiveRange().getRow();
    if (fila < 2) { ui.alert('Selecciona una fila con datos.'); return; }

    const id = hoja.getRange(fila, 1).getValue();
    if (!id) { ui.alert('Esa fila no tiene un elemento.'); return; }

    const tipo = hoja.getName() === HOJA_BUGS ? azTipos_(cx).bug : azTipos_(cx).historia;
    const estados = (azFetch_(cx, '/_apis/wit/workitemtypes/' + encodeURIComponent(tipo) + '/states').value || [])
      .map(function (s) { return s.name; });

    const r = ui.prompt('Cambiar estado de #' + id,
      'Estados disponibles:\n· ' + estados.join('\n· ') + '\n\nEscribe el estado destino:',
      ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) return;

    const destino = r.getResponseText().trim();
    if (!destino) return;
    if (estados.indexOf(destino) < 0) {
      ui.alert('Ese estado no existe', 'Escríbelo tal cual aparece en la lista.', ui.ButtonSet.OK);
      return;
    }
    azCambiarEstado_(cx, id, destino);
    ui.alert('Listo', '#' + id + ' quedó en «' + destino + '».\n\nUsa «Actualizar todo» para refrescar.',
             ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('No se pudo cambiar el estado', String(e.message), ui.ButtonSet.OK);
  }
}
