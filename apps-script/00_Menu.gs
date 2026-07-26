/**
 * ═══════════════════════════════════════════════════════════════════════════
 *  AZURE MIRADOR para Google Sheets
 *  Trae tu proyecto de Azure DevOps a esta hoja y arma el tablero.
 * ───────────────────────────────────────────────────────────────────────────
 *  Cada persona guarda SU propio token (UserProperties): aunque la hoja esté
 *  compartida, nadie ve el token de los demás.
 * ═══════════════════════════════════════════════════════════════════════════
 */

// Nombres de las pestañas que crea la app.
const HOJA_HUS      = 'HUs';
const HOJA_BUGS     = 'Bugs';
const HOJA_EJEC     = 'Ejecuciones';
const HOJA_PERSONAS = 'HUs por persona';
const HOJA_TABLERO  = 'Tablero';
const HOJA_AGREG    = '_agregados';   // auxiliar, oculta: alimenta los gráficos

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Azure Mirador')
    .addItem('🔄  Actualizar todo', 'actualizarTodo')
    .addSeparator()
    .addItem('👤  Reasignar la fila seleccionada', 'reasignarFila')
    .addItem('🚩  Cambiar estado de la fila seleccionada', 'cambiarEstadoFila')
    .addSeparator()
    .addItem('⚙️  Configurar conexión', 'abrirConfiguracion')
    .addItem('🔍  Probar conexión', 'probarConexionMenu')
    .addItem('🩺  Diagnóstico', 'diagnostico')
    .addSeparator()
    .addItem('🕗  Activar refresco diario', 'activarRefrescoDiario')
    .addItem('🛑  Desactivar refresco diario', 'desactivarRefrescoDiario')
    .addToUi();
}

// ── Conexión (por usuario) ──────────────────────────────────────────────────

function _props() { return PropertiesService.getUserProperties(); }

/** Devuelve {org, project, pat}. Lanza error si falta algo. */
function obtenerConexion() {
  const p = _props();
  const cx = {
    org: p.getProperty('AZDO_ORG') || '',
    project: p.getProperty('AZDO_PROJECT') || '',
    pat: p.getProperty('AZDO_PAT') || '',
  };
  if (!cx.org || !cx.project || !cx.pat) {
    throw new Error('SIN_CONFIGURAR: abre «Azure Mirador ▸ Configurar conexión» y completa tus datos.');
  }
  return cx;
}

/** Datos actuales para mostrar en el formulario (nunca devuelve el token). */
function leerConfiguracion() {
  const p = _props();
  return {
    org: p.getProperty('AZDO_ORG') || '',
    project: p.getProperty('AZDO_PROJECT') || '',
    patPuesto: Boolean(p.getProperty('AZDO_PAT')),
    zona: Session.getScriptTimeZone(),
  };
}

/**
 * Guarda la conexión, PERO solo si funciona: primero se prueba contra Azure.
 * Así una configuración mala nunca deja la hoja rota.
 */
function guardarConfiguracion(datos) {
  const org = String(datos.org || '').trim();
  const project = String(datos.project || '').trim();
  const patNuevo = String(datos.pat || '').trim();
  const p = _props();
  const pat = patNuevo || p.getProperty('AZDO_PAT') || '';

  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(org)) {
    throw new Error('La organización solo admite letras, números, punto, guion y guion bajo.');
  }
  if (!project) throw new Error('Escribe el nombre del proyecto.');
  if (!pat) throw new Error('Falta el token de acceso personal (PAT).');
  if (patNuevo && !/^[A-Za-z0-9+/=_-]{20,}$/.test(patNuevo)) {
    throw new Error('El token no parece válido. Revisa que lo hayas copiado completo.');
  }

  const quien = azProbarConexion_({ org: org, project: project, pat: pat });

  p.setProperty('AZDO_ORG', org);
  p.setProperty('AZDO_PROJECT', project);
  p.setProperty('AZDO_PAT', pat);
  return quien; // { usuario, project }
}

function abrirConfiguracion() {
  const html = HtmlService.createHtmlOutputFromFile('Configuracion')
    .setWidth(520).setHeight(560);
  SpreadsheetApp.getUi().showModalDialog(html, 'Conexión con Azure DevOps');
}

function probarConexionMenu() {
  const ui = SpreadsheetApp.getUi();
  try {
    const cx = obtenerConexion();
    const r = azProbarConexion_(cx);
    ui.alert('Conexión correcta',
      'Conectado como ' + r.usuario + '\nProyecto: ' + r.project, ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('No se pudo conectar', String(e.message), ui.ButtonSet.OK);
  }
}

// ── Diagnóstico ─────────────────────────────────────────────────────────────
// Comprueba uno por uno los servicios de Google que necesita la app, para
// saber exactamente cuál falla en vez de adivinar.

function diagnostico() {
  const lineas = [];
  const probar = function (nombre, fn) {
    try {
      const r = fn();
      lineas.push('✔ ' + nombre + (r ? ' → ' + r : ''));
    } catch (e) {
      lineas.push('✖ ' + nombre + ' → ' + (e && e.message ? e.message : e));
    }
  };

  probar('Cuenta que ejecuta', function () {
    return Session.getEffectiveUser().getEmail() || '(el navegador no la revela: suele indicar varias sesiones abiertas)';
  });
  probar('Zona horaria del script', function () { return Session.getScriptTimeZone(); });

  probar('Almacenamiento de tus datos (UserProperties)', function () {
    const p = PropertiesService.getUserProperties();
    p.setProperty('_prueba_mirador', '1');
    const v = p.getProperty('_prueba_mirador');
    p.deleteProperty('_prueba_mirador');
    if (v !== '1') throw new Error('escribió pero no leyó de vuelta');
    return 'lectura y escritura correctas';
  });

  probar('Salida a internet (UrlFetchApp)', function () {
    const r = UrlFetchApp.fetch('https://dev.azure.com/', { muteHttpExceptions: true });
    return 'Azure DevOps responde HTTP ' + r.getResponseCode();
  });

  probar('Acceso a esta hoja', function () {
    return '«' + SpreadsheetApp.getActiveSpreadsheet().getName() + '»';
  });

  probar('Disparadores (refresco diario)', function () {
    return ScriptApp.getProjectTriggers().length + ' configurado(s)';
  });

  probar('Conexión con Azure guardada', function () {
    const p = PropertiesService.getUserProperties();
    const org = p.getProperty('AZDO_ORG');
    const proj = p.getProperty('AZDO_PROJECT');
    const pat = p.getProperty('AZDO_PAT');
    if (!org || !proj || !pat) return 'todavía sin configurar';
    return org + ' / ' + proj + '  (token guardado)';
  });

  const texto = lineas.join('\n\n') +
    '\n\n— — —\nSi falla el ALMACENAMIENTO: cierra las demás cuentas de Google ' +
    '(o usa una ventana de incógnito con solo la cuenta corporativa) y vuelve a intentar.';

  try {
    SpreadsheetApp.getUi().alert('Diagnóstico de Azure Mirador', texto, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {
    Logger.log(texto);
  }
}

// ── Refresco automático ─────────────────────────────────────────────────────

function activarRefrescoDiario() {
  desactivarRefrescoDiario();
  ScriptApp.newTrigger('actualizarTodo').timeBased().atHour(7).everyDays(1).create();
  SpreadsheetApp.getUi().alert('Listo',
    'La hoja se actualizará sola cada día alrededor de las 7:00 a. m. (zona ' +
    Session.getScriptTimeZone() + ').', SpreadsheetApp.getUi().ButtonSet.OK);
}

function desactivarRefrescoDiario() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'actualizarTodo') ScriptApp.deleteTrigger(t);
  });
}

// ── Utilidades de aviso ─────────────────────────────────────────────────────

function _aviso(msg, titulo) {
  try { SpreadsheetApp.getActive().toast(msg, titulo || 'Azure Mirador', 8); } catch (e) {}
  Logger.log(msg);
}
