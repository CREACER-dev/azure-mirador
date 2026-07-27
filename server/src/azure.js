'use strict';
// azure.js — Cliente de Azure DevOps (solo la lógica). Lee la conexión del .env.
// Todo pasa por la máquina del usuario: su PAT nunca sale de aquí.
const fs = require('fs');
const path_ = require('path');

// Ruta absoluta al .env: el servidor puede arrancarse desde cualquier carpeta
// (el lanzador lo hace desde la raíz del proyecto), así que NO se puede depender
// del directorio actual.
const RUTA_ENV = path_.join(__dirname, '..', '.env');
require('dotenv').config({ path: RUTA_ENV });

const { cfg, CANDIDATOS_HISTORIA, CANDIDATOS_BUG, esCerrado, esRemovido, rxFase, rxConsecutivo } = require('./config');

// La conexión es recargable: la pantalla de Configuración puede cambiarla sin reiniciar.
let ORG, PROJECT, PAT, AUTH, ORG_URL, PROJ_URL;
function aplicarConexion({ org, project, pat }) {
  ORG = org; PROJECT = project; PAT = pat;
  AUTH = 'Basic ' + Buffer.from(':' + (PAT || '')).toString('base64');
  ORG_URL = 'https://dev.azure.com/' + ORG;
  PROJ_URL = ORG_URL + '/' + encodeURIComponent(PROJECT || '');
  _limpiarCaches();
}

const hayConexion = () => Boolean(ORG && PROJECT && PAT);
const conexionActual = () => ({ org: ORG || '', project: PROJECT || '', patPuesto: Boolean(PAT) });

// Guarda la conexión en .env y la aplica en caliente.
function guardarConexion({ org, project, pat }) {
  const patFinal = pat || PAT; // si no mandan PAT nuevo, se conserva el actual
  if (!org || !project || !patFinal) throw new Error('Faltan la organización, el proyecto o el token.');
  const contenido =
    'AZDO_ORG=' + org + '\n' +
    'AZDO_PROJECT=' + project + '\n' +
    'AZDO_PAT=' + patFinal + '\n' +
    'PORT=' + (process.env.PORT || 3000) + '\n';
  fs.writeFileSync(RUTA_ENV, contenido, 'utf8');
  aplicarConexion({ org, project, pat: patFinal });
  return conexionActual();
}

function assertConfig() {
  if (!hayConexion()) {
    throw new Error('SIN_CONFIGURAR: falta la organización, el proyecto o el token de Azure DevOps.');
  }
}

// Escapa un literal para WIQL (las comillas simples se duplican).
const wq = (s) => String(s == null ? '' : s).replace(/'/g, "''");

// Prueba una conexión SIN guardarla. Se usa para validar antes de persistir.
async function probarConexion({ org, project, pat }) {
  const auth = 'Basic ' + Buffer.from(':' + pat).toString('base64');
  const url = 'https://dev.azure.com/' + encodeURIComponent(org) +
    '/_apis/projects/' + encodeURIComponent(project) + '?api-version=7.0';
  let res, text;
  try {
    res = await fetch(url, { headers: { Authorization: auth } });
    text = await res.text();
  } catch (e) {
    throw new Error('No hay conexión a internet o Azure DevOps no responde.');
  }
  if (res.status === 401 || res.status === 203 || /<html|_signin|sign in/i.test(text.slice(0, 400))) {
    throw new Error('El token no es válido, venció, o no tiene permiso sobre la organización "' + org + '".');
  }
  if (res.status === 404) {
    throw new Error('No encontré el proyecto "' + project + '" en la organización "' + org + '". Revisa que estén escritos exactamente igual que en Azure.');
  }
  if (res.status >= 400) throw new Error('Azure respondió ' + res.status + ': ' + text.slice(0, 200));
  return true;
}

// Prueba y, solo si funciona, guarda. Así una configuración mala nunca deja la app rota.
async function configurar({ org, project, pat }) {
  const patFinal = pat || PAT;
  if (!patFinal) throw new Error('Falta el token de acceso personal (PAT).');
  await probarConexion({ org, project, pat: patFinal });
  guardarConexion({ org, project, pat: patFinal });
  return whoami();
}

// Llamada genérica a la REST API. scope: 'project' (por defecto) u 'org'.
async function api(path, opts = {}) {
  assertConfig();
  const { method = 'GET', body, scope = 'project', apiVersion = '7.0',
          contentType = 'application/json' } = opts;
  const base = scope === 'org' ? ORG_URL : PROJ_URL;
  const sep = path.includes('?') ? '&' : '?';
  const url = base + path + sep + 'api-version=' + apiVersion;
  const headers = { Authorization: AUTH };
  const init = { method, headers };
  if (body !== undefined) {
    headers['Content-Type'] = contentType;
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await fetch(url, init);
  const text = await res.text();
  if (res.status === 203 || /<html|_signin|sign in/i.test(text.slice(0, 400))) {
    throw new Error('Autenticación fallida: el PAT es inválido o venció.');
  }
  if (res.status >= 400) throw new Error('Azure HTTP ' + res.status + ' en ' + path + ' → ' + text.slice(0, 300));
  return text ? JSON.parse(text) : null;
}

// ── Helpers de work items ──
async function wiqlIds(query) {
  const j = await api('/_apis/wit/wiql', { method: 'POST', body: { query } });
  return (j.workItems || []).map((w) => w.id);
}

async function fetchFields(ids, fields) {
  const out = [];
  for (let i = 0; i < ids.length; i += 200) {
    const lote = ids.slice(i, i + 200);
    const j = await api('/_apis/wit/workitems?ids=' + lote.join(',') + '&fields=' + fields.join(','), { scope: 'org' });
    (j.value || []).forEach((w) => out.push(w));
  }
  return out;
}

// ── Tipos de work item del proyecto (autodetectados) ──
// Cada proceso de Azure nombra distinto la "historia": Agile → User Story,
// Scrum → Product Backlog Item, CMMI → Requirement. Se detecta una sola vez.
let _tipos = null;
async function tipos() {
  if (_tipos) return _tipos;
  let disponibles = [];
  try {
    disponibles = ((await api('/_apis/wit/workitemtypes')).value || []).map((t) => t.name);
  } catch (e) { /* si falla, se usan los candidatos por defecto */ }
  const elegir = (preferido, candidatos, fallback) => {
    if (preferido && preferido !== 'auto') return preferido;
    const hit = candidatos.find((c) => disponibles.includes(c));
    return hit || fallback;
  };
  _tipos = {
    historia: elegir(cfg.tipoHistoria, CANDIDATOS_HISTORIA, 'User Story'),
    bug: elegir(cfg.tipoBug, CANDIDATOS_BUG, 'Bug'),
    disponibles,
  };
  return _tipos;
}

function numFase(nombre) {
  const m = (nombre || '').match(rxFase);
  return m ? parseInt(m[1], 10) : 999;
}
function consecutivo(titulo) {
  const m = (titulo || '').match(rxConsecutivo);
  return m ? parseInt(m[1], 10) : 999999;
}
function persona(a) {
  return a ? { nombre: a.displayName || a.uniqueName, email: a.uniqueName || null } : null;
}

// ── Responsable de EJECUCIÓN (QA) ──
// Azure no trae un campo para esto, así que se guarda como etiqueta del work
// item con el prefijo «QA:». Se eligió etiqueta porque es un campo nativo, es
// compartido con todo el equipo al instante, queda en el historial de Azure y
// se ve también desde el backlog, sin depender de ningún archivo.
const TAG_QA = 'QA: ';
const RX_TAG_QA = /^QA:\s*(.+)$/i;

const _tags = (s) => String(s || '').split(';').map((t) => t.trim()).filter(Boolean);

function responsableQaDeTags(tags) {
  for (const t of _tags(tags)) {
    const m = RX_TAG_QA.exec(t);
    if (m) return m[1].trim();
  }
  return null;
}

// Reemplaza la etiqueta QA conservando cualquier otra que tenga el work item.
//
// OJO con el campo Tags: la operación «add» NO reemplaza, ACUMULA — se queda con
// las etiquetas que ya había más las nuevas, así que reasignar dejaría dos
// «QA:» y vaciar no haría nada. Para dejar exactamente la lista que queremos
// (y para poder quitarla) hay que usar «replace»; «add» solo sirve cuando el
// work item aún no tiene ninguna etiqueta.
async function setResponsableQa(id, nombre) {
  const w = await api('/_apis/wit/workitems/' + encodeURIComponent(id) + '?fields=System.Tags', { scope: 'org' });
  const actuales = (w.fields && w.fields['System.Tags']) || '';
  const otras = _tags(actuales).filter((t) => !RX_TAG_QA.test(t));
  if (nombre) otras.push(TAG_QA + nombre);

  const r = await api('/_apis/wit/workitems/' + encodeURIComponent(id), {
    method: 'PATCH', scope: 'org', contentType: 'application/json-patch+json',
    body: [{ op: actuales ? 'replace' : 'add', path: '/fields/System.Tags', value: otras.join('; ') }],
  });
  return { id: r.id, responsableQa: responsableQaDeTags(r.fields && r.fields['System.Tags']) };
}

async function setResponsableQaVarios(ids, nombre) {
  const res = await _unoPorUno(ids, 6, (id) => setResponsableQa(id, nombre));
  _invalidarDerivados();
  return _resumen(res, (r) => r.dato);
}

// ── Endpoints de datos ──
async function whoami() {
  const d = await api('/_apis/connectionData', { scope: 'org', apiVersion: '7.0-preview' });
  const u = d.authenticatedUser || {};
  const T = await tipos();
  return {
    org: ORG, project: PROJECT,
    usuario: u.providerDisplayName || u.customDisplayName || u.id,
    urlWorkItem: _urlWorkItem(''), // base para abrir work items en Azure
    tipos: { historia: T.historia, bug: T.bug },
    estados: { cerrados: cfg.estadosCerrados, removidos: cfg.estadosRemovidos },
  };
}

async function summary() {
  const ids = await wiqlIds("SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject]='" + wq(PROJECT) + "'");
  const items = await fetchFields(ids, ['System.WorkItemType', 'System.State']);
  const porTipo = {}, porTipoEstado = {};
  items.forEach((w) => {
    const t = w.fields['System.WorkItemType'], s = w.fields['System.State'];
    porTipo[t] = (porTipo[t] || 0) + 1;
    (porTipoEstado[t] = porTipoEstado[t] || {})[s] = (porTipoEstado[t][s] || 0) + 1;
  });
  return { total: ids.length, porTipo, porTipoEstado };
}

// Índice de planes/suites: HU→Fase, HU→suites de requerimiento. Cacheado 60 s.
const _suiteCache = { at: 0, data: null };
async function _faseIndex(force) {
  if (!force && _suiteCache.data && Date.now() - _suiteCache.at < 60000) return _suiteCache.data;
  const plans = ((await api('/_apis/testplan/plans')).value || []).sort((a, b) => numFase(a.name) - numFase(b.name));
  const huFase = {};
  const huSuites = {};
  const suitesPorPlan = await Promise.all(plans.map((pl) =>
    api('/_apis/testplan/Plans/' + pl.id + '/suites').then((r) => ({ pl, suites: r.value || [] }))));
  suitesPorPlan.forEach(({ pl, suites }) => {
    suites.forEach((s) => {
      if (!s.requirementId) return;
      huFase[s.requirementId] = pl.name;
      (huSuites[s.requirementId] = huSuites[s.requirementId] || []).push({ planId: pl.id, suiteId: s.id, planName: pl.name });
    });
  });
  const idxFase = {};
  plans.forEach((p, i) => (idxFase[p.name] = i));
  const data = { plans, huFase, huSuites, idxFase };
  _suiteCache.data = data; _suiteCache.at = Date.now();
  return data;
}

async function phases() {
  const { plans, huFase, idxFase } = await _faseIndex();
  const SIN = 'Sin fase';
  const ids = await wiqlIds("SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject]='" + wq(PROJECT) +
    "' AND [System.WorkItemType]='" + (await tipos()).historia + "'");
  const items = await fetchFields(ids, ['System.Id', 'System.Title', 'System.State']);
  const hus = items.map((w) => {
    const f = w.fields;
    const fase = huFase[f['System.Id']] || SIN;
    return {
      id: f['System.Id'], titulo: f['System.Title'], estado: f['System.State'],
      fase, faseIdx: fase === SIN ? plans.length : idxFase[fase], cons: consecutivo(f['System.Title']),
    };
  });
  hus.sort((a, b) => (a.faseIdx !== b.faseIdx ? a.faseIdx - b.faseIdx : a.cons - b.cons));
  const grupos = {};
  plans.forEach((p) => (grupos[p.name] = []));
  grupos[SIN] = [];
  hus.forEach((h) => grupos[h.fase].push(h));
  const conteo = Object.fromEntries(Object.entries(grupos).map(([k, v]) => [k, v.length]));
  return { fases: plans.map((p) => ({ id: p.id, name: p.name })), grupos, conteo, total: hus.length };
}

async function bugs() {
  const ids = await wiqlIds("SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject]='" + wq(PROJECT) +
    "' AND [System.WorkItemType]='" + (await tipos()).bug + "' ORDER BY [System.Id]");
  const items = await fetchFields(ids, ['System.Id', 'System.Title', 'System.State', 'System.AssignedTo', 'Microsoft.VSTS.Common.Priority']);
  return items.map((w) => {
    const f = w.fields;
    return {
      id: f['System.Id'], titulo: f['System.Title'], estado: f['System.State'],
      asignado: persona(f['System.AssignedTo']), prioridad: f['Microsoft.VSTS.Common.Priority'] || null,
    };
  });
}

// Personas para el selector de reasignación (distintas de los work items del proyecto).
async function members() {
  const ids = await wiqlIds("SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject]='" + wq(PROJECT) + "'");
  const items = await fetchFields(ids.slice(0, 800), ['System.AssignedTo']);
  const map = {};
  items.forEach((w) => { const a = w.fields['System.AssignedTo']; if (a && a.uniqueName) map[a.uniqueName] = a.displayName; });
  return Object.entries(map).map(([email, nombre]) => ({ email, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre));
}

// Lista plana de HUs con su Fase (Test Plan) y responsable, ordenada por fase y consecutivo.
async function userStories() {
  const { plans, huFase, idxFase } = await _faseIndex();
  const SIN = 'Sin fase';
  const ids = await wiqlIds("SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject]='" + wq(PROJECT) +
    "' AND [System.WorkItemType]='" + (await tipos()).historia + "'");
  const items = await fetchFields(ids, ['System.Id', 'System.Title', 'System.State', 'System.AssignedTo', 'System.Tags']);
  const hus = items.map((w) => {
    const f = w.fields;
    const fase = huFase[f['System.Id']] || SIN;
    return {
      id: f['System.Id'], titulo: f['System.Title'], fase, estado: f['System.State'],
      asignado: persona(f['System.AssignedTo']),
      responsableQa: responsableQaDeTags(f['System.Tags']),
      faseIdx: fase === SIN ? plans.length : idxFase[fase], cons: consecutivo(f['System.Title']),
    };
  });
  hus.sort((a, b) => (a.faseIdx !== b.faseIdx ? a.faseIdx - b.faseIdx : a.cons - b.cons));
  return hus;
}

// Estados válidos para un tipo de work item (para el selector de "cambiar estado").
async function stateOptions(type) {
  const t = type || (await tipos()).historia;
  const j = await api('/_apis/wit/workitemtypes/' + encodeURIComponent(t) + '/states');
  return (j.value || []).map((s) => ({ name: s.name, category: s.stateCategory, color: s.color }));
}

// ── ESCRITURA (requiere PAT con Work Items Read & Write) ──
// Reasigna un work item. `assignee` = uniqueName/email de la persona (o vacío para desasignar).
async function assignWorkItem(id, assignee) {
  const r = await _patchCampo(id, 'System.AssignedTo', assignee || '');
  _invalidarDerivados(); // lo cacheado quedó desactualizado
  return { id: r.id, asignado: persona(r.fields && r.fields['System.AssignedTo']) };
}

// Escribe un campo de un work item. Base de las acciones individuales y masivas.
async function _patchCampo(id, campo, valor) {
  return api('/_apis/wit/workitems/' + encodeURIComponent(id), {
    method: 'PATCH',
    body: [{ op: 'add', path: '/fields/' + campo, value: valor }],
    scope: 'org',
    contentType: 'application/json-patch+json',
  });
}

// ── Acciones sobre VARIOS elementos ──
// Se aplican de a pocos en paralelo y nunca se detiene todo por uno que falle:
// Azure puede rechazar una transición de estado concreta y el resto debe seguir.
async function _unoPorUno(ids, tamLote, fn) {
  const salida = [];
  for (let i = 0; i < ids.length; i += tamLote) {
    const lote = ids.slice(i, i + tamLote);
    const r = await Promise.all(lote.map(async (id) => {
      try { return { id, ok: true, dato: await fn(id) }; }
      catch (e) { return { id, ok: false, error: e.message }; }
    }));
    salida.push(...r);
  }
  return salida;
}

function _resumen(resultados, mapear) {
  const ok = resultados.filter((r) => r.ok);
  return {
    total: resultados.length,
    ok: ok.length,
    aplicados: ok.map(mapear),
    errores: resultados.filter((r) => !r.ok).map((r) => ({ id: r.id, error: r.error })),
  };
}

async function assignVarios(ids, assignee) {
  const res = await _unoPorUno(ids, 6, (id) => _patchCampo(id, 'System.AssignedTo', assignee || ''));
  _invalidarDerivados();
  return _resumen(res, (r) => ({
    id: r.id, asignado: persona(r.dato.fields && r.dato.fields['System.AssignedTo']),
  }));
}

async function changeStateVarios(ids, state) {
  const res = await _unoPorUno(ids, 6, (id) => _patchCampo(id, 'System.State', state));
  _invalidarDerivados();
  return _resumen(res, (r) => ({
    id: r.id, estado: r.dato.fields && r.dato.fields['System.State'],
  }));
}

// Etiquetas legibles del resultado de ejecución (outcome del test point).
const OUTCOME_ES = {
  passed: 'Passed', failed: 'Failed', blocked: 'Blocked', notapplicable: 'N/A',
  inprogress: 'En ejecución', paused: 'Pausado', none: 'Sin ejecutar', unspecified: 'Sin ejecutar',
};

// Detalle de una HU: casos de prueba (con su OUTCOME de ejecución) y bugs enlazados.
async function detalle(id) {
  const huId = Number(id);
  const wi = await api('/_apis/wit/workitems/' + encodeURIComponent(id) + '?$expand=relations', { scope: 'org' });
  const rels = (wi.relations || []).filter((r) => /workItems\/\d+$/.test(r.url || ''));
  const relPorId = {};
  rels.forEach((r) => { relPorId[parseInt(r.url.split('/').pop(), 10)] = r.rel; });
  const ids = [...new Set(Object.keys(relPorId).map(Number))];

  // 1) Ejecuciones (test points) de las suites de requerimiento de esta HU.
  const { huSuites } = await _faseIndex();
  const porCaso = {};
  await Promise.all((huSuites[huId] || []).map(async (s) => {
    const pts = (await api('/_apis/testplan/Plans/' + s.planId + '/Suites/' + s.suiteId + '/TestPoint')).value || [];
    pts.forEach((pt) => {
      const ref = pt.testCaseReference || {};
      const res = pt.results || {};
      const det = res.lastResultDetails || {};
      porCaso[ref.id] = {
        id: Number(ref.id), titulo: ref.name || '', estadoWi: ref.state || null,
        outcome: _normOutcome(pt),
        resultado: OUTCOME_ES[(res.outcome || '').toLowerCase()] || OUTCOME_ES[_normOutcome(pt)] || 'Sin ejecutar',
        ejecutadoPor: det.runBy ? det.runBy.displayName : null,
        fecha: det.dateCompleted && !/^0001/.test(det.dateCompleted) ? det.dateCompleted : null,
        plan: s.planName, configuracion: pt.configuration ? pt.configuration.name : null,
      };
    });
  }));

  // 2) Bugs enlazados + casos vinculados que no estén en ninguna suite.
  const bugs = [];
  const T = await tipos();
  if (ids.length) {
    const items = await fetchFields(ids, [
      'System.Id', 'System.Title', 'System.State', 'System.WorkItemType',
      'System.AssignedTo', 'Microsoft.VSTS.Common.Priority',
    ]);
    items.forEach((w) => {
      const f = w.fields;
      const wid = f['System.Id'];
      const tipo = f['System.WorkItemType'];
      if (tipo === T.bug) {
        const rel = relPorId[wid] || '';
        bugs.push({
          id: wid, titulo: f['System.Title'], estado: f['System.State'], asignado: persona(f['System.AssignedTo']),
          prioridad: f['Microsoft.VSTS.Common.Priority'] || null,
          relacion: /Hierarchy/.test(rel) ? 'Hijo' : 'Relacionado',
        });
      } else if (tipo === 'Test Case' && !porCaso[wid]) {
        // Caso vinculado a la HU pero sin test point (no está en ningún plan).
        porCaso[wid] = {
          id: wid, titulo: f['System.Title'], estadoWi: f['System.State'],
          outcome: 'none', resultado: 'Sin suite', ejecutadoPor: null, fecha: null, plan: null, configuracion: null,
        };
      }
    });
  }

  const casos = Object.values(porCaso).sort((a, b) => a.id - b.id);
  bugs.sort((a, b) => a.id - b.id);
  return { id: huId, titulo: wi.fields ? wi.fields['System.Title'] : '', casos, bugs };
}

// Cambia el estado de un work item.
async function changeState(id, state) {
  const r = await _patchCampo(id, 'System.State', state);
  _invalidarDerivados(); // el estado QA depende de los estados de los bugs
  return { id: r.id, estado: r.fields && r.fields['System.State'] };
}

// HTML de Azure → texto plano legible (los <img> apuntan a Azure y requieren auth).
function _htmlATexto(html) {
  if (!html) return '';
  return String(html)
    .replace(/<\s*(br|\/li|\/p|\/div|\/tr)\s*\/?>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '• ')
    .replace(/<img[^>]*>/gi, '[imagen]')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .split('\n').map((l) => l.trim()).join('\n')
    .trim();
}

function _urlWorkItem(id) {
  return 'https://dev.azure.com/' + ORG + '/' + encodeURIComponent(PROJECT) + '/_workitems/edit/' + id;
}

// Detalle de un Bug: datos clave, HU padre y pasos para reproducir.
async function bugDetalle(id) {
  const wi = await api('/_apis/wit/workitems/' + encodeURIComponent(id) + '?$expand=relations', { scope: 'org' });
  const f = wi.fields || {};
  let padre = null;
  const parentId = f['System.Parent'];
  if (parentId) {
    try {
      const p = await api('/_apis/wit/workitems/' + parentId + '?fields=System.Id,System.Title,System.State', { scope: 'org' });
      padre = { id: parentId, titulo: p.fields['System.Title'], estado: p.fields['System.State'] };
    } catch (e) { padre = { id: parentId, titulo: '(sin acceso)', estado: null }; }
  }
  return {
    id: Number(id),
    titulo: f['System.Title'] || '',
    estado: f['System.State'] || '',
    asignado: persona(f['System.AssignedTo']),
    prioridad: f['Microsoft.VSTS.Common.Priority'] || null,
    severidad: f['Microsoft.VSTS.Common.Severity'] || null,
    creadoPor: f['System.CreatedBy'] ? f['System.CreatedBy'].displayName : null,
    creadoEl: f['System.CreatedDate'] || null,
    cerradoPor: f['Microsoft.VSTS.Common.ClosedBy'] ? f['Microsoft.VSTS.Common.ClosedBy'].displayName : null,
    cerradoEl: f['Microsoft.VSTS.Common.ClosedDate'] || null,
    pasos: _htmlATexto(f['Microsoft.VSTS.TCM.ReproSteps']),
    padre,
    url: _urlWorkItem(id),
    // Recorrido del bug: creado → asignaciones → cambios de estado → cerrado.
    ...(await _cicloDeUnBug(id)),
  };
}

// Hitos y tiempos de UN bug. Si el historial general ya está cacheado se toma de
// ahí; si no, se leen solo las revisiones de este bug.
async function _cicloDeUnBug(id) {
  const cache = _histCache.data;
  if (cache && cache[id]) {
    const v = cache[id];
    return { hitos: v.hitos, tiempos: v.tiempos, devoluciones: v.devoluciones };
  }
  try {
    const j = await api('/_apis/wit/workItems/' + encodeURIComponent(id) + '/updates', { scope: 'org' });
    const v = _vidaDeBug(Number(id), j.value || []);
    return { hitos: v.hitos, tiempos: v.tiempos, devoluciones: v.devoluciones };
  } catch (e) {
    return { hitos: [], tiempos: {}, devoluciones: 0 };
  }
}

// ── SERIE TEMPORAL: casos de prueba ejecutados por día ──
// Fuente: historial de Test Runs (incluye re-ejecuciones), no el "última ejecución"
// de cada caso. Los días sin actividad se rellenan con 0 para no falsear el ritmo.
const _ejecCache = { at: 0, key: '', data: null };

// Azure entrega las fechas en UTC: hay que pasarlas a la hora local del usuario
// antes de agrupar por día (si no, lo ejecutado después de las 19:00 en Colombia
// se contaría como del día siguiente).
function _diaLocal(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function ejecucionesPorDia(dias = 60) {
  const key = String(dias);
  if (_ejecCache.data && _ejecCache.key === key && Date.now() - _ejecCache.at < 60000) {
    return Promise.resolve(_ejecCache.data);
  }
  return _unaVez(_enVueloEjec, () => _ejecucionesPorDia(dias));
}

async function _ejecucionesPorDia(dias) {
  const key = String(dias);
  const porDia = {};
  const porPersona = {}; // nombre -> { fecha: nEjecutados }
  const runsPorDia = {}; // fecha -> [idRun] · para poder abrir el detalle del día
  for (let skip = 0; skip < 5000; skip += 200) {
    const p = await api('/_apis/test/runs?$top=200&$skip=' + skip + '&includeRunDetails=true');
    const arr = p.value || [];
    if (!arr.length) break;
    arr.forEach((run) => {
      const f = _diaLocal(run.completedDate || run.startedDate);
      if (!f) return;
      // OJO: totalTests incluye los casos que quedaron SIN ejecutar dentro del
      // run (incompleteTests). Contarlos infla la cifra, así que se restan.
      // Azure cumple: totalTests = passed + unanalyzed + notApplicable + incomplete.
      const n = Math.max(0, (run.totalTests || 0) - (run.incompleteTests || 0));
      const d = porDia[f] || (porDia[f] = { ejec: 0, passed: 0 });
      d.ejec += n;
      d.passed += run.passedTests || 0;
      const quien = run.owner && (run.owner.displayName || run.owner.uniqueName);
      if (quien && n) {
        const pp = porPersona[quien] || (porPersona[quien] = {});
        pp[f] = (pp[f] || 0) + n;
      }
      if (n) (runsPorDia[f] = runsPorDia[f] || []).push(run.id);
    });
    if (arr.length < 200) break;
  }

  const conDatos = Object.keys(porDia).sort();
  if (!conDatos.length) return (_ejecCache.data = { serie: [], total: 0 });

  // Rango: desde el máximo entre (hoy - dias) y el primer día con datos, hasta hoy.
  const hoy = new Date();
  const desdeLimite = new Date(hoy); desdeLimite.setDate(desdeLimite.getDate() - dias);
  const primero = new Date(conDatos[0] + 'T12:00:00');
  const inicio = primero > desdeLimite ? primero : desdeLimite;
  const ultimo = new Date(conDatos[conDatos.length - 1] + 'T12:00:00');
  const fin = ultimo > hoy ? ultimo : hoy;

  const serie = [];
  const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  for (const cur = new Date(inicio); cur <= fin; cur.setDate(cur.getDate() + 1)) {
    const f = fmt(cur);
    const d = porDia[f] || { ejec: 0, passed: 0 };
    serie.push({ fecha: f, ejec: d.ejec, passed: d.passed, noPassed: Math.max(0, d.ejec - d.passed) });
  }

  // Una serie por persona que registre al menos una ejecución en el rango.
  const fechas = serie.map((s) => s.fecha);
  const personas = Object.entries(porPersona)
    .map(([nombre, mapa]) => {
      const valores = fechas.map((f) => mapa[f] || 0);
      return { nombre, valores, total: valores.reduce((a, b) => a + b, 0) };
    })
    .filter((p) => p.total > 0)
    .sort((a, b) => b.total - a.total);

  const data = { serie, fechas, personas, total: serie.reduce((s, x) => s + x.ejec, 0), dias: serie.length };
  _ejecCache.data = data; _ejecCache.key = key; _ejecCache.at = Date.now();
  _ejecCache.runs = runsPorDia; // se guarda aparte: no viaja al navegador
  return data;
}

// Casos de prueba ejecutados un día concreto. Alimenta el detalle al hacer clic
// en un punto de la gráfica «Casos de prueba ejecutados por día».
async function ejecucionesDelDia(fecha) {
  await ejecucionesPorDia(60); // asegura que la caché de runs esté lista
  const ids = (_ejecCache.runs || {})[fecha] || [];
  const salida = [];
  await _chunkForEach(ids, 25, async (runId) => {
    const r = await api('/_apis/test/Runs/' + runId + '/results');
    (r.value || []).forEach((x) => {
      const outcome = String(x.outcome || '').toLowerCase();
      // Se omiten los que quedaron sin ejecutar, para que el listado cuadre
      // exactamente con el número que muestra la gráfica.
      if (!outcome || outcome === 'unspecified' || outcome === 'none') return;
      salida.push({
        id: Number(x.testCase && x.testCase.id) || null,
        titulo: x.testCaseTitle || (x.testCase && x.testCase.name) || '',
        outcome: outcome === 'notapplicable' ? 'na' : (outcome || 'none'),
        resultado: OUTCOME_ES[outcome] || x.outcome || 'Sin ejecutar',
        ejecutadoPor: x.runBy ? x.runBy.displayName : null,
        fecha: x.completedDate || null,
      });
    });
  });
  salida.sort((a, b) => String(a.fecha || '').localeCompare(String(b.fecha || '')));
  return salida;
}

// ── ESTADO QA calculado (por ejecuciones de casos de prueba + bugs) ──
const _qaCache = { at: 0, data: null };
let _qaEnVuelo = null;

// Si dos vistas piden lo mismo a la vez, se hace UNA sola pasada y ambas esperan.
function _unaVez(refEnVuelo, fabricar) {
  if (refEnVuelo.p) return refEnVuelo.p;
  refEnVuelo.p = fabricar().finally(() => { refEnVuelo.p = null; });
  return refEnVuelo.p;
}
const _enVueloQa = { p: null };
const _enVueloEjec = { p: null };

function _normOutcome(pt) {
  const o = ((pt.results && pt.results.outcome) || '').toLowerCase();
  const st = ((pt.results && pt.results.lastResultState) || '').toLowerCase();
  if (o === 'passed') return 'passed';
  if (o === 'failed') return 'failed';
  if (o === 'blocked') return 'blocked';
  if (o === 'notapplicable') return 'na';
  if (st === 'inprogress' || st === 'paused' || o === 'inprogress') return 'inprogress';
  return 'none'; // no ejecutado / unspecified
}

// Reglas del estado QA (prioridad: primera que aplica). Ver README/documentación.
function _calcularEstadoQA(c, b) {
  const ejecutados = c.passed + c.failed + c.blocked + c.na;
  if (c.total === 0) return 'Sin CP';                                  // sin casos ejecutables
  if (c.blocked > 0) return 'Bloqueada';                              // algún caso bloqueado
  if (c.failed > 0) return b.total > 0 ? 'CP con Bug' : 'Con fallos'; // fallo con/sin bug
  if (ejecutados === 0 && c.inprogress === 0) return 'Pendiente';     // nada ejecutado
  if (ejecutados < c.total || c.inprogress > 0) return 'En progreso'; // faltan casos
  return b.abiertos > 0 ? 'Bug pendiente' : 'Ok';                     // todo passed
}

async function _chunkForEach(items, size, fn) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

// Mapa { [huId]: { estado, casos:{...}, bugs:{...} } } para todas las HUs. Cache 60s.
function qaStatuses(force) {
  if (!force && _qaCache.data && Date.now() - _qaCache.at < 60000) return Promise.resolve(_qaCache.data);
  return _unaVez(_enVueloQa, () => _qaStatuses(force));
}

// ── Lectura de test points, compartida ──
// Es la parte cara (~6 s: una llamada por suite de requerimiento), así que se lee
// UNA vez y de ahí salen tanto el estado QA como las HUs completadas por día.
const _ptsCache = { at: 0, data: null };
const _enVueloPts = { p: null };

function testPointsPorHu(force) {
  if (!force && _ptsCache.data && Date.now() - _ptsCache.at < 60000) return Promise.resolve(_ptsCache.data);
  return _unaVez(_enVueloPts, () => _leerTestPoints(force));
}

async function _leerTestPoints(force) {
  const { huSuites } = await _faseIndex(force);
  const refs = [];
  Object.entries(huSuites).forEach(([hu, arr]) => arr.forEach((s) => refs.push({ hu: Number(hu), ...s })));

  const porHu = {};
  await _chunkForEach(refs, 25, async (r) => {
    const pts = (await api('/_apis/testplan/Plans/' + r.planId + '/Suites/' + r.suiteId + '/TestPoint')).value || [];
    const h = porHu[r.hu] || (porHu[r.hu] = {
      casos: { total: 0, passed: 0, failed: 0, blocked: 0, na: 0, inprogress: 0, none: 0 },
      puntos: [],
    });
    pts.forEach((pt) => {
      const o = _normOutcome(pt);
      const det = (pt.results && pt.results.lastResultDetails) || {};
      const ref = pt.testCaseReference || {};
      h.casos.total++; h.casos[o]++;
      h.puntos.push({
        outcome: o,
        iso: det.dateCompleted && !/^0001/.test(det.dateCompleted) ? det.dateCompleted : null,
        quien: det.runBy ? det.runBy.displayName : null,
        caso: { id: Number(ref.id), titulo: ref.name || '' },
      });
    });
  });
  _ptsCache.data = porHu; _ptsCache.at = Date.now();
  return porHu;
}

async function _qaStatuses(force) {
  const porHu = await testPointsPorHu(force);
  const casos = {};
  Object.entries(porHu).forEach(([hu, h]) => { casos[hu] = h.casos; });

  // Bugs por HU (hijos, vía System.Parent)
  const bugs = {};
  const bugIds = await wiqlIds("SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject]='" + wq(PROJECT) + "' AND [System.WorkItemType]='" + (await tipos()).bug + "'");
  if (bugIds.length) {
    const items = await fetchFields(bugIds, ['System.State', 'System.Parent']);
    items.forEach((w) => {
      const p = w.fields['System.Parent']; if (!p) return;
      const b = (bugs[p] = bugs[p] || { total: 0, abiertos: 0 });
      b.total++; if (!esCerrado(w.fields['System.State'])) b.abiertos++;
    });
  }

  const huIds = await wiqlIds("SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject]='" + wq(PROJECT) + "' AND [System.WorkItemType]='" + (await tipos()).historia + "'");
  const out = {};
  const vacio = { total: 0, passed: 0, failed: 0, blocked: 0, na: 0, inprogress: 0, none: 0 };
  huIds.forEach((hu) => {
    const c = casos[hu] || vacio;
    const b = bugs[hu] || { total: 0, abiertos: 0 };
    out[hu] = { estado: _calcularEstadoQA(c, b), casos: c, bugs: b };
  });
  _qaCache.data = out; _qaCache.at = Date.now();
  return out;
}

// ── SERIE TEMPORAL: Historias COMPLETADAS por día y por persona ──
// Una HU cuenta como completada cuando TODOS sus casos están ejecutados, sin
// importar el resultado (passed, failed, blocked o N/A). Si a alguno le falta
// ejecutarse —o está a medias— la HU no cuenta todavía.
//   · Día      = cuando se ejecutó el último caso que faltaba.
//   · Persona  = quien ejecutó MÁS casos de esa HU (empate → quien la cerró).
const OUTCOME_EJECUTADO = new Set(['passed', 'failed', 'blocked', 'na']);
const _husCache = { at: 0, key: '', data: null };
const _enVueloHus = { p: null };

function husCompletadasPorDia(dias = 60) {
  const key = String(dias);
  if (_husCache.data && _husCache.key === key && Date.now() - _husCache.at < 60000) {
    return Promise.resolve(_husCache.data);
  }
  return _unaVez(_enVueloHus, () => _husCompletadasPorDia(dias));
}

async function _husCompletadasPorDia(dias) {
  const porHu = await testPointsPorHu();

  // Un "evento" por cada HU que quedó completa: qué día y de quién es.
  const eventos = [];
  Object.entries(porHu).forEach(([hu, h]) => {
    const pts = h.puntos;
    if (!pts.length) return;
    if (!pts.every((p) => OUTCOME_EJECUTADO.has(p.outcome))) return; // falta ejecutar alguno

    const conFecha = pts.filter((p) => p.iso).sort((a, b) => new Date(b.iso) - new Date(a.iso));
    const fecha = conFecha.length ? _diaLocal(conFecha[0].iso) : null;
    if (!fecha) return;
    const cerroLa = conFecha[0].quien;

    const cuenta = {};
    pts.forEach((p) => { if (p.quien) cuenta[p.quien] = (cuenta[p.quien] || 0) + 1; });
    let persona = null, max = -1;
    Object.keys(cuenta).sort((a, b) => a.localeCompare(b)).forEach((n) => {
      const c = cuenta[n];
      if (c > max || (c === max && n === cerroLa)) { max = c; persona = n; }
    });
    if (!persona) return;

    eventos.push({ id: Number(hu), fecha, persona });
  });

  const data = _serieDeEventos(eventos, dias);
  _husCache.data = data; _husCache.key = String(dias); _husCache.at = Date.now();
  return data;
}

// Convierte una lista de eventos { fecha, persona } en la serie diaria por
// persona que consumen las gráficas. Rellena los días sin actividad con 0.
function _serieDeEventos(eventos, dias) {
  if (!eventos.length) return { fechas: [], personas: [], eventos: [], total: 0, dias: 0 };

  const ordenadas = eventos.map((e) => e.fecha).sort();
  const hoy = new Date();
  const desdeLimite = new Date(hoy); desdeLimite.setDate(desdeLimite.getDate() - dias);
  const primero = new Date(ordenadas[0] + 'T12:00:00');
  const inicio = primero > desdeLimite ? primero : desdeLimite;
  const ultimo = new Date(ordenadas[ordenadas.length - 1] + 'T12:00:00');
  const fin = ultimo > hoy ? ultimo : hoy;

  const fechas = [];
  const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  for (const cur = new Date(inicio); cur <= fin; cur.setDate(cur.getDate() + 1)) fechas.push(fmt(cur));
  const idx = Object.fromEntries(fechas.map((f, i) => [f, i]));

  const porPersona = {};
  eventos.forEach((e) => {
    if (!(e.fecha in idx)) return; // quedó fuera del rango pedido
    const v = porPersona[e.persona] || (porPersona[e.persona] = new Array(fechas.length).fill(0));
    v[idx[e.fecha]]++;
  });

  const personas = Object.entries(porPersona)
    .map(([nombre, valores]) => ({ nombre, valores, total: valores.reduce((a, b) => a + b, 0) }))
    .filter((p) => p.total > 0)
    .sort((a, b) => b.total - a.total);

  return {
    fechas, personas,
    // Los eventos viajan al navegador para poder abrir el detalle de un día sin
    // volver a preguntar: son pocos (un par de cientos como mucho).
    eventos: eventos.filter((e) => e.fecha in idx),
    total: personas.reduce((s, p) => s + p.total, 0),
    dias: fechas.length,
  };
}

// Lista los casos de prueba que están en un resultado concreto. Alimenta el
// detalle al hacer clic en la torta «Casos de prueba · por outcome».
// `outcome`: passed | failed | blocked | inprogress | na | none | sin-plan
async function casosPorOutcome(outcome) {
  const porHu = await testPointsPorHu();
  const enPlanes = new Set();
  const salida = [];

  Object.entries(porHu).forEach(([hu, h]) => {
    h.puntos.forEach((p) => {
      const caso = p.caso || {};
      if (caso.id) enPlanes.add(caso.id);
      if (p.outcome !== outcome) return;
      salida.push({
        id: caso.id || null,
        titulo: caso.titulo || '',
        hu: Number(hu),
        outcome: p.outcome,
        resultado: OUTCOME_ES[p.outcome] || p.outcome,
        ejecutadoPor: p.quien,
        fecha: p.iso,
      });
    });
  });

  // Casos que existen como work item pero no están en ningún plan.
  if (outcome === 'sin-plan') {
    const ids = await wiqlIds("SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject]='" + wq(PROJECT) +
      "' AND [System.WorkItemType]='Test Case'");
    const fuera = ids.filter((id) => !enPlanes.has(id));
    if (fuera.length) {
      const items = await fetchFields(fuera, ['System.Id', 'System.Title']);
      items.forEach((w) => salida.push({
        id: w.fields['System.Id'], titulo: w.fields['System.Title'] || '', hu: null,
        outcome: 'none', resultado: 'Sin plan de pruebas', ejecutadoPor: null, fecha: null,
      }));
    }
  }

  salida.sort((a, b) => (a.id || 0) - (b.id || 0));
  return salida;
}

// ── SERIE TEMPORAL: bugs resueltos por DEV, por día y persona ──
// Se lee el HISTORIAL de cada bug y se cuenta cada vez que alguien lo pasó a
// «Resuelto por DEV». Detalles que importan:
//   · La comparación es insensible a mayúsculas: en el historial conviven
//     «Resuelto por DEV» y «Resuelto por Dev» (el estado se renombró y las
//     revisiones viejas conservan el nombre anterior).
//   · Se cuentan EVENTOS, no bugs únicos: si un bug se devuelve y se vuelve a
//     resolver, es trabajo hecho dos veces.
const RX_RESUELTO_DEV = /resuelto\s+por\s+dev/i;
const RX_EN_DESARROLLO = /en\s+desarrollo/i;
const RX_DEVUELTO = /devuelto/i;
const _devCache = { at: 0, key: '', data: null };
const _enVueloDev = { p: null };

// ── HISTORIAL DE LOS BUGS (lectura única, compartida) ──
// Leer las revisiones de cada bug es lo caro (una llamada por bug), así que se
// hace UNA vez y de ahí salen la gráfica de resueltos por día, los tiempos del
// ciclo de vida y la antigüedad de los abiertos.
const _histCache = { at: 0, data: null };
const _enVueloHist = { p: null };

function historialBugs(force) {
  if (!force && _histCache.data && Date.now() - _histCache.at < 60000) return Promise.resolve(_histCache.data);
  return _unaVez(_enVueloHist, () => _leerHistorialBugs());
}

async function _leerHistorialBugs() {
  const ids = await wiqlIds("SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject]='" + wq(PROJECT) +
    "' AND [System.WorkItemType]='" + (await tipos()).bug + "'");
  const porBug = {};
  await _chunkForEach(ids, 25, async (id) => {
    const j = await api('/_apis/wit/workItems/' + id + '/updates', { scope: 'org' });
    porBug[id] = _vidaDeBug(id, j.value || []);
  });
  _histCache.data = porBug; _histCache.at = Date.now();
  return porBug;
}

// Reconstruye la vida de un bug a partir de sus revisiones.
function _vidaDeBug(id, updates) {
  const v = {
    id, creado: null, creadoPor: null, aDev: null, enDesarrollo: null,
    resuelto: null, resueltoPor: null, cerrado: null, cerradoPor: null,
    estadoActual: null, devoluciones: 0, resoluciones: [], regresiones: [], hitos: [],
  };

  updates.forEach((u) => {
    const f = u.fields || {};
    const cuando = (f['System.ChangedDate'] && f['System.ChangedDate'].newValue) || u.revisedDate;
    const quien = (u.revisedBy && (u.revisedBy.displayName || u.revisedBy.uniqueName)) || null;

    if (f['System.CreatedDate']) {
      v.creado = f['System.CreatedDate'].newValue;
      v.creadoPor = (f['System.CreatedBy'] && f['System.CreatedBy'].newValue &&
        f['System.CreatedBy'].newValue.displayName) || quien;
      v.hitos.push({ tipo: 'creado', texto: 'Creado', cuando: v.creado, quien: v.creadoPor });
    }

    const asig = f['System.AssignedTo'];
    if (asig && asig.newValue) {
      const nombre = asig.newValue.displayName || asig.newValue.uniqueName || '';
      v.hitos.push({ tipo: 'asignado', texto: 'Asignado a ' + nombre, cuando, quien, persona: nombre });
    }

    const st = f['System.State'];
    if (st && st.newValue) {
      const estado = String(st.newValue);
      const anterior = String(st.oldValue || '');
      v.estadoActual = estado;
      v.hitos.push({ tipo: 'estado', texto: estado, cuando, quien });

      // Regresión: QA revisa lo que el desarrollador dejó resuelto y decide.
      // Solo cuenta si VIENE de «Resuelto por DEV»; cerrar un bug que nunca se
      // arregló (duplicado, no aplica) no es trabajo de verificación.
      if (RX_RESUELTO_DEV.test(anterior) && (esCerrado(estado) || RX_DEVUELTO.test(estado))) {
        v.regresiones.push({
          cuando, quien,
          resultado: RX_DEVUELTO.test(estado) ? 'devuelto' : 'aprobado',
        });
      }
      if (RX_EN_DESARROLLO.test(estado) && !v.enDesarrollo) v.enDesarrollo = cuando;
      if (RX_RESUELTO_DEV.test(estado)) {
        if (!v.resuelto) { v.resuelto = cuando; v.resueltoPor = quien; }
        v.resoluciones.push({ cuando, quien });
      }
      if (esCerrado(estado) && !v.cerrado) { v.cerrado = cuando; v.cerradoPor = quien; }
      if (RX_DEVUELTO.test(estado)) v.devoluciones++;
    }
  });

  v.hitos.sort((a, b) => new Date(a.cuando) - new Date(b.cuando));
  v.tiempos = _tiemposDe(v);
  return v;
}

const _horas = (a, b) => {
  if (!a || !b) return null;
  const h = (new Date(b) - new Date(a)) / 36e5;
  return isFinite(h) && h >= 0 ? Math.round(h * 10) / 10 : null;
};

function _tiemposDe(v) {
  return {
    // Espera: desde que se creó hasta que alguien empezó a trabajarlo. Si nunca
    // pasó por «En Desarrollo» (mitad de los casos), se toma hasta que se resolvió.
    espera: _horas(v.creado, v.enDesarrollo || v.resuelto),
    desarrollo: _horas(v.enDesarrollo, v.resuelto),
    resolucion: _horas(v.creado, v.resuelto),   // lo que tardó el equipo de desarrollo
    verificacion: _horas(v.resuelto, v.cerrado), // lo que tardó QA en verificar
    total: _horas(v.creado, v.cerrado),
  };
}

function _mediana(xs) {
  const a = xs.filter((x) => x != null && isFinite(x)).sort((p, q) => p - q);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : Math.round(((a[m - 1] + a[m]) / 2) * 10) / 10;
}

// ── SERIE TEMPORAL: regresiones por día y persona ──
// Es el trabajo de QA sobre lo que desarrollo dejó resuelto: revisar y decidir
// si se aprueba (Cerrado) o se devuelve.
const _regCache = { at: 0, key: '', data: null };
const _enVueloReg = { p: null };

function regresionesPorDia(dias = 60) {
  const key = String(dias);
  if (_regCache.data && _regCache.key === key && Date.now() - _regCache.at < 60000) {
    return Promise.resolve(_regCache.data);
  }
  return _unaVez(_enVueloReg, () => _regresionesPorDia(dias));
}

async function _regresionesPorDia(dias) {
  const hist = await historialBugs();
  const eventos = [];
  Object.values(hist).forEach((v) => {
    v.regresiones.forEach((r) => {
      const fecha = _diaLocal(r.cuando);
      if (r.quien && fecha) eventos.push({ id: v.id, fecha, persona: r.quien, resultado: r.resultado });
    });
  });

  const data = _serieDeEventos(eventos, dias);
  data.aprobadas = data.eventos.filter((e) => e.resultado === 'aprobado').length;
  data.devueltas = data.eventos.filter((e) => e.resultado === 'devuelto').length;
  _regCache.data = data; _regCache.key = String(dias); _regCache.at = Date.now();
  return data;
}

// Tiempos del ciclo de vida: por bug, medianas del equipo, comparación por
// desarrollador y antigüedad de los que siguen abiertos.
const RANGOS_EDAD = [
  { label: '0–1 días', min: 0, max: 2 },
  { label: '2–3 días', min: 2, max: 4 },
  { label: '4–7 días', min: 4, max: 8 },
  { label: '8–14 días', min: 8, max: 15 },
  { label: 'Más de 14 días', min: 15, max: Infinity },
];

async function ciclosDeVida() {
  const hist = await historialBugs();
  const vidas = Object.values(hist);

  const tiempos = {};
  vidas.forEach((v) => {
    tiempos[v.id] = { ...v.tiempos, devoluciones: v.devoluciones, creado: v.creado };
  });

  const campos = ['espera', 'desarrollo', 'resolucion', 'verificacion', 'total'];
  const medianas = {};
  const muestras = {};
  campos.forEach((c) => {
    const xs = vidas.map((v) => v.tiempos[c]).filter((x) => x != null);
    medianas[c] = _mediana(xs);
    muestras[c] = xs.length;
  });

  // Comparación por desarrollador (quien marcó «Resuelto por DEV»)
  const porDevMap = {};
  vidas.forEach((v) => {
    if (!v.resuelto || !v.resueltoPor) return;
    const d = porDevMap[v.resueltoPor] || (porDevMap[v.resueltoPor] = { nombre: v.resueltoPor, n: 0, resolucion: [], desarrollo: [] });
    d.n++;
    if (v.tiempos.resolucion != null) d.resolucion.push(v.tiempos.resolucion);
    if (v.tiempos.desarrollo != null) d.desarrollo.push(v.tiempos.desarrollo);
  });
  const porDev = Object.values(porDevMap)
    .map((d) => ({ nombre: d.nombre, n: d.n, resolucion: _mediana(d.resolucion), desarrollo: _mediana(d.desarrollo) }))
    .sort((a, b) => b.n - a.n);

  // Antigüedad de los bugs que siguen abiertos
  const ahora = Date.now();
  const abiertos = vidas.filter((v) => v.creado && !esCerrado(v.estadoActual) && !esRemovido(v.estadoActual));
  const antiguedad = RANGOS_EDAD.map((r) => ({ label: r.label, valor: 0, ids: [] }));
  abiertos.forEach((v) => {
    const dias = (ahora - new Date(v.creado)) / 864e5;
    const i = RANGOS_EDAD.findIndex((r) => dias >= r.min && dias < r.max);
    if (i >= 0) { antiguedad[i].valor++; antiguedad[i].ids.push(v.id); }
  });

  return {
    tiempos,
    medianas,
    muestras,
    porDev,
    antiguedad: antiguedad.filter((a) => a.valor > 0),
    abiertos: abiertos.length,
    conDevoluciones: vidas.filter((v) => v.devoluciones > 0).length,
    devoluciones: vidas.reduce((s, v) => s + v.devoluciones, 0),
    total: vidas.length,
  };
}

function bugsResueltosPorDia(dias = 60) {
  const key = String(dias);
  if (_devCache.data && _devCache.key === key && Date.now() - _devCache.at < 60000) {
    return Promise.resolve(_devCache.data);
  }
  return _unaVez(_enVueloDev, () => _bugsResueltosPorDia(dias));
}

async function _bugsResueltosPorDia(dias) {
  const hist = await historialBugs();
  const eventos = [];
  Object.values(hist).forEach((v) => {
    v.resoluciones.forEach((r) => {
      const fecha = _diaLocal(r.cuando);
      if (r.quien && fecha) eventos.push({ id: v.id, fecha, persona: r.quien });
    });
  });

  const data = _serieDeEventos(eventos, dias);
  _devCache.data = data; _devCache.key = String(dias); _devCache.key = String(dias); _devCache.at = Date.now();
  return data;
}

// Datos derivados que caducan cuando se escribe en Azure (estado QA, ejecuciones).
function _invalidarDerivados() {
  _qaCache.at = 0; _qaCache.data = null;
  _ejecCache.at = 0; _ejecCache.key = ''; _ejecCache.data = null;
  _husCache.at = 0; _husCache.key = ''; _husCache.data = null;
  _ptsCache.at = 0; _ptsCache.data = null;
  _devCache.at = 0; _devCache.key = ''; _devCache.data = null;
  _histCache.at = 0; _histCache.data = null;
  _regCache.at = 0; _regCache.key = ''; _regCache.data = null;
}

// Al cambiar de proyecto/organización hay que botar TODO lo cacheado.
function _limpiarCaches() {
  _tipos = null;
  _suiteCache.at = 0; _suiteCache.data = null;
  _invalidarDerivados();
}

// Conexión inicial (al final: las cachés ya están declaradas).
aplicarConexion({ org: process.env.AZDO_ORG, project: process.env.AZDO_PROJECT, pat: process.env.AZDO_PAT });

module.exports = {
  api, whoami, summary, phases, userStories, bugs, members, stateOptions, detalle, bugDetalle,
  qaStatuses, ejecucionesPorDia, husCompletadasPorDia, bugsResueltosPorDia, regresionesPorDia,
  casosPorOutcome, ejecucionesDelDia, ciclosDeVida, tipos,
  assignWorkItem, changeState, assignVarios, changeStateVarios,
  setResponsableQa, setResponsableQaVarios,
  hayConexion, conexionActual, guardarConexion, probarConexion, configurar, cfg,
};
