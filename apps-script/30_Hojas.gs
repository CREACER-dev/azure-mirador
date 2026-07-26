/**
 * 30_Hojas.gs — Vuelca los datos a las pestañas.
 * Todo se escribe de una sola vez con setValues(): escribir celda por celda
 * en Apps Script es lentísimo.
 */

const CABECERA_FONDO = '#5b46d6';

function _hoja(nombre) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(nombre) || ss.insertSheet(nombre);
}

function _escribir(nombre, encabezados, filas) {
  const h = _hoja(nombre);
  h.clearContents();
  h.clearFormats();
  h.getRange(1, 1, 1, encabezados.length).setValues([encabezados])
    .setFontWeight('bold').setFontColor('#ffffff').setBackground(CABECERA_FONDO);
  if (filas.length) {
    h.getRange(2, 1, filas.length, encabezados.length).setValues(filas);
  }
  h.setFrozenRows(1);
  if (h.getMaxColumns() >= encabezados.length) h.autoResizeColumns(1, encabezados.length);
  return h;
}

// ── HUs ─────────────────────────────────────────────────────────────────────

function escribirHUs_(cx, hus) {
  const enc = ['ID', 'TÍTULO', 'TEST PLAN', 'ESTADO QA', 'RESPONSABLE',
               'CASOS', 'EJECUTADOS', 'BUGS', 'BUGS ABIERTOS', 'ESTADO AZURE', 'ENLACE'];
  const filas = hus.map(function (h) {
    return [h.id, h.titulo, h.fase, h.estadoQa, h.responsable || 'Sin asignar',
            h.casos, h.ejecutados, h.bugs, h.bugsAbiertos, h.estadoAzure,
            azUrlWorkItem_(cx, h.id)];
  });
  const hoja = _escribir(HOJA_HUS, enc, filas);

  if (filas.length) {
    // Colorear el estado QA para que la tabla se lea de un vistazo
    const rango = hoja.getRange(2, 4, filas.length, 1);
    const colores = { 'Ok': '#d9f2d9', 'En progreso': '#d9e7fb', 'Bug pendiente': '#fdf1cf',
                      'Con fallos': '#fde3d4', 'CP con Bug': '#fbdcd0', 'Bloqueada': '#fbd4d4',
                      'Pendiente': '#eceef1', 'Sin CP': '#f4f5f6' };
    rango.setBackgrounds(hus.map(function (h) { return [colores[h.estadoQa] || '#ffffff']; }));
    hoja.getRange(2, 11, filas.length, 1).setFontColor('#5b46d6');
  }
  hoja.setColumnWidth(2, 380);
  return hoja;
}

// ── Bugs ────────────────────────────────────────────────────────────────────

function escribirBugs_(cx, bugs) {
  const enc = ['ID', 'TÍTULO', 'ESTADO', 'RESPONSABLE', 'HU PADRE',
               'PRIORIDAD', 'SEVERIDAD', 'ABIERTO', 'ENLACE'];
  const filas = bugs.map(function (b) {
    return [b.id, b.titulo, b.estado, b.responsable || 'Sin asignar', b.huPadre,
            b.prioridad, b.severidad, b.abierto ? 'Sí' : 'No', azUrlWorkItem_(cx, b.id)];
  });
  const hoja = _escribir(HOJA_BUGS, enc, filas);
  if (filas.length) {
    hoja.getRange(2, 3, filas.length, 1).setBackgrounds(bugs.map(function (b) {
      return [b.abierto ? '#fbdcd0' : '#d9f2d9'];
    }));
    hoja.getRange(2, 9, filas.length, 1).setFontColor('#5b46d6');
  }
  hoja.setColumnWidth(2, 380);
  return hoja;
}

// ── Serie diaria de ejecuciones ─────────────────────────────────────────────

function escribirEjecuciones_(porDia, eventosHus, dias) {
  const fechas = rangoDeFechas_(
    Object.keys(porDia).concat(eventosHus.map(function (e) { return e.fecha; })), dias);

  const husPorFecha = {};
  eventosHus.forEach(function (e) { husPorFecha[e.fecha] = (husPorFecha[e.fecha] || 0) + 1; });

  const enc = ['FECHA', 'CASOS EJECUTADOS', 'PASSED', 'NO PASSED', 'HUs COMPLETADAS'];
  const filas = fechas.map(function (f) {
    const d = porDia[f] || { ejec: 0, passed: 0 };
    return [f, d.ejec, d.passed, Math.max(0, d.ejec - d.passed), husPorFecha[f] || 0];
  });
  return { hoja: _escribir(HOJA_EJEC, enc, filas), fechas: fechas };
}

// ── HUs completadas por día y persona (para la columna apilada) ─────────────

function escribirHusPorPersona_(eventosHus, fechas) {
  // Personas ordenadas por aporte total (mayor primero)
  const totales = {};
  eventosHus.forEach(function (e) { totales[e.persona] = (totales[e.persona] || 0) + 1; });
  const personas = Object.keys(totales).sort(function (a, b) { return totales[b] - totales[a]; });

  const idx = {};
  fechas.forEach(function (f, i) { idx[f] = i; });

  const matriz = fechas.map(function (f) {
    const fila = [f];
    for (let i = 0; i < personas.length; i++) fila.push(0);
    return fila;
  });
  eventosHus.forEach(function (e) {
    const i = idx[e.fecha];
    const j = personas.indexOf(e.persona);
    if (i === undefined || j < 0) return;
    matriz[i][j + 1]++;
  });

  const enc = ['FECHA'].concat(personas);
  const hoja = _escribir(HOJA_PERSONAS, enc, matriz);
  return { hoja: hoja, personas: personas, totales: totales, filas: matriz.length };
}

// ── Tabla auxiliar con los agregados que alimentan los gráficos de torta ────

function escribirAgregados_(hus, bugs) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(HOJA_AGREG);
  if (!h) h = ss.insertSheet(HOJA_AGREG);
  h.clear();

  // A:B → HUs por estado QA (en el orden semántico)
  const porQa = {};
  hus.forEach(function (x) { porQa[x.estadoQa] = (porQa[x.estadoQa] || 0) + 1; });
  const filasQa = ORDEN_QA.filter(function (e) { return porQa[e]; })
    .map(function (e) { return [e, porQa[e]]; });

  // D:E → Bugs por estado
  const porBug = {};
  bugs.forEach(function (b) { porBug[b.estado] = (porBug[b.estado] || 0) + 1; });
  const filasBug = Object.keys(porBug).sort()
    .map(function (e) { return [e, porBug[e]]; });

  // G:H → HUs por Test Plan (conservando el orden de fases)
  const porFase = {}, ordenFase = [];
  hus.forEach(function (x) {
    if (!(x.fase in porFase)) { porFase[x.fase] = 0; ordenFase.push(x.fase); }
    porFase[x.fase]++;
  });
  const filasFase = ordenFase.map(function (f) { return [f, porFase[f]]; });

  const escribirBloque = function (col, titulo, filas) {
    h.getRange(1, col, 1, 2).setValues([[titulo, 'Cantidad']]).setFontWeight('bold');
    if (filas.length) h.getRange(2, col, filas.length, 2).setValues(filas);
    return filas.length;
  };
  const nQa = escribirBloque(1, 'Estado QA', filasQa);
  const nBug = escribirBloque(4, 'Estado del bug', filasBug);
  const nFase = escribirBloque(7, 'Test Plan', filasFase);

  h.hideSheet();
  return { hoja: h, nQa: nQa, nBug: nBug, nFase: nFase };
}
