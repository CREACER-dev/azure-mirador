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
