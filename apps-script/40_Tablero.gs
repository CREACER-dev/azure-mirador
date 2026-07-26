/**
 * 40_Tablero.gs — Arma la pestaña «Tablero»: indicadores + gráficos nativos.
 * Los gráficos se borran y se vuelven a crear en cada actualización para que
 * no se dupliquen ni queden apuntando a rangos viejos.
 */

const ACENTO = '#5b46d6';

// Mismos colores que la app de escritorio, para que se lea igual.
const COLOR_QA = {
  'Ok': '#0ca30c', 'En progreso': '#2a78d6', 'Bug pendiente': '#d99a00',
  'Con fallos': '#eb6834', 'CP con Bug': '#e0622f', 'Bloqueada': '#d03b3b',
  'Pendiente': '#8a94a6', 'Sin CP': '#b6bac0',
};
const PALETA_PERSONAS = ['#2a78d6', '#1baf7a', '#4a3aa7', '#eb6834',
                         '#e87ba4', '#eda100', '#008300', '#e34948'];

function construirTablero_(cx, ctx) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let t = ss.getSheetByName(HOJA_TABLERO);
  if (!t) t = ss.insertSheet(HOJA_TABLERO, 0);
  ss.setActiveSheet(t);
  ss.moveActiveSheet(1);

  t.getCharts().forEach(function (c) { t.removeChart(c); });
  t.clear();
  t.setHiddenGridlines(true);

  // ── Encabezado ───────────────────────────────────────────────────────────
  t.getRange('A1').setValue('Azure Mirador')
    .setFontSize(20).setFontWeight('bold').setFontColor(ACENTO);
  t.getRange('A2').setValue(
    cx.org + ' · ' + cx.project + '   —   actualizado el ' +
    Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "d 'de' MMMM 'a las' HH:mm"))
    .setFontSize(10).setFontColor('#6b7280');

  // ── Indicadores ──────────────────────────────────────────────────────────
  const kpis = [
    ['Historias de usuario', ctx.hus.length],
    ['Historias en Ok', ctx.husOk],
    ['Historias completadas', ctx.eventosHus.length],
    ['Casos de prueba', ctx.totalCasos],
    ['Bugs', ctx.bugs.length],
    ['Bugs abiertos', ctx.bugsAbiertos],
  ];
  t.getRange(4, 1, 1, kpis.length).setValues([kpis.map(function (k) { return k[0]; })])
    .setFontSize(9).setFontColor('#6b7280').setFontWeight('bold');
  t.getRange(5, 1, 1, kpis.length).setValues([kpis.map(function (k) { return k[1]; })])
    .setFontSize(22).setFontWeight('bold').setFontColor('#1f232a');
  t.getRange(4, 1, 2, kpis.length).setHorizontalAlignment('center');
  for (let c = 1; c <= kpis.length; c++) t.setColumnWidth(c, 150);

  // ── Gráficos ─────────────────────────────────────────────────────────────
  const agr = ctx.agregados;
  const hojaAgr = agr.hoja;

  // 1) Historias completadas por día y persona — columna apilada
  if (ctx.personas.personas.length && ctx.personas.filas) {
    const rango = ctx.personas.hoja.getRange(1, 1, ctx.personas.filas + 1,
                                             ctx.personas.personas.length + 1);
    t.insertChart(t.newChart()
      .setChartType(Charts.ChartType.COLUMN)
      .addRange(rango)
      .setNumHeaders(1)
      .setOption('title', 'Historias completadas por día (quién aportó)')
      .setOption('isStacked', true)
      .setOption('legend', { position: 'right' })
      .setOption('colors', ctx.personas.personas.map(function (_, i) {
        return PALETA_PERSONAS[i % PALETA_PERSONAS.length];
      }))
      .setOption('height', 300)
      .setOption('width', 900)
      .setPosition(7, 1, 0, 0)
      .build());
  }

  // 2) Casos de prueba ejecutados por día — línea
  if (ctx.filasEjec) {
    t.insertChart(t.newChart()
      .setChartType(Charts.ChartType.LINE)
      .addRange(ctx.hojaEjec.getRange(1, 1, ctx.filasEjec + 1, 2))
      .setNumHeaders(1)
      .setOption('title', 'Casos de prueba ejecutados por día')
      .setOption('colors', [ACENTO])
      .setOption('legend', { position: 'none' })
      .setOption('height', 300)
      .setOption('width', 900)
      .setPosition(23, 1, 0, 0)
      .build());
  }

  // 3) HUs por estado QA — torta
  if (agr.nQa) {
    t.insertChart(t.newChart()
      .setChartType(Charts.ChartType.PIE)
      .addRange(hojaAgr.getRange(1, 1, agr.nQa + 1, 2))
      .setNumHeaders(1)
      .setOption('title', 'Historias por estado QA')
      .setOption('pieHole', 0.45)
      .setOption('colors', _coloresDe(hojaAgr, 2, 1, agr.nQa, COLOR_QA))
      .setOption('height', 300)
      .setOption('width', 440)
      .setPosition(39, 1, 0, 0)
      .build());
  }

  // 4) Bugs por estado — torta
  if (agr.nBug) {
    t.insertChart(t.newChart()
      .setChartType(Charts.ChartType.PIE)
      .addRange(hojaAgr.getRange(1, 4, agr.nBug + 1, 2))
      .setNumHeaders(1)
      .setOption('title', 'Bugs por estado')
      .setOption('pieHole', 0.45)
      .setOption('height', 300)
      .setOption('width', 440)
      .setPosition(39, 4, 0, 0)
      .build());
  }

  // 5) Historias por Test Plan — barras
  if (agr.nFase) {
    t.insertChart(t.newChart()
      .setChartType(Charts.ChartType.BAR)
      .addRange(hojaAgr.getRange(1, 7, agr.nFase + 1, 2))
      .setNumHeaders(1)
      .setOption('title', 'Historias por Test Plan')
      .setOption('colors', [ACENTO])
      .setOption('legend', { position: 'none' })
      .setOption('height', 300)
      .setOption('width', 900)
      .setPosition(55, 1, 0, 0)
      .build());
  }

  // ── Nota al pie ──────────────────────────────────────────────────────────
  t.getRange(72, 1).setValue(
    'El «estado QA» no es un campo de Azure: se calcula con las ejecuciones de los casos de prueba y los bugs. ' +
    'Una historia cuenta como completada el día en que se ejecutó su último caso pendiente, ' +
    'sin importar el resultado, y se atribuye a quien ejecutó más casos de ella.')
    .setFontSize(9).setFontColor('#6b7280').setWrap(true);
  t.getRange(72, 1, 1, 6).merge();

  return t;
}

/** Lee las etiquetas de un bloque y devuelve el color que le toca a cada una. */
function _coloresDe(hoja, fila, col, n, mapa) {
  const etiquetas = hoja.getRange(fila, col, n, 1).getValues();
  return etiquetas.map(function (r) { return mapa[r[0]] || '#9aa0a6'; });
}
