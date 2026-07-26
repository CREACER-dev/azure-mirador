/**
 * 10_Azure.gs — Cliente de la API REST de Azure DevOps.
 *
 * Apps Script corta cada ejecución a los 6 minutos, así que todo lo que se
 * pueda pedir en paralelo va por UrlFetchApp.fetchAll(). Un refresco completo
 * ronda las 130 llamadas y tarda ~30-60 s.
 */

const LOTE_PARALELO = 40;   // peticiones simultáneas por tanda
const LOTE_CAMPOS   = 200;  // máximo de ids que acepta /workitems?ids=

// ── Construcción de URLs ────────────────────────────────────────────────────

function _base(cx, scope) {
  const org = 'https://dev.azure.com/' + encodeURIComponent(cx.org);
  return scope === 'org' ? org : org + '/' + encodeURIComponent(cx.project);
}

function _url(cx, path, scope, apiVersion) {
  const sep = path.indexOf('?') >= 0 ? '&' : '?';
  return _base(cx, scope) + path + sep + 'api-version=' + (apiVersion || '7.0');
}

function _auth(cx) {
  return 'Basic ' + Utilities.base64Encode(':' + cx.pat);
}

function _revisar(res, path) {
  const code = res.getResponseCode();
  const txt = res.getContentText();
  if (code === 203 || /<html|_signin|sign in/i.test(txt.slice(0, 400))) {
    throw new Error('Autenticación fallida: el token es inválido o venció.');
  }
  if (code === 404) throw new Error('Azure no encontró: ' + path + ' (revisa organización y proyecto).');
  if (code >= 400) throw new Error('Azure HTTP ' + code + ' en ' + path + ' → ' + txt.slice(0, 200));
  return txt ? JSON.parse(txt) : null;
}

// ── Llamadas ────────────────────────────────────────────────────────────────

/** Una llamada. opts: {method, payload, scope:'project'|'org', apiVersion, contentType} */
function azFetch_(cx, path, opts) {
  opts = opts || {};
  const params = {
    method: opts.method || 'get',
    headers: { Authorization: _auth(cx) },
    muteHttpExceptions: true,
  };
  if (opts.payload !== undefined) {
    params.contentType = opts.contentType || 'application/json';
    params.payload = (typeof opts.payload === 'string') ? opts.payload : JSON.stringify(opts.payload);
  }
  const res = UrlFetchApp.fetch(_url(cx, path, opts.scope, opts.apiVersion), params);
  return _revisar(res, path);
}

/** Muchas llamadas GET en paralelo. Devuelve los JSON en el mismo orden. */
function azFetchAll_(cx, paths, scope) {
  const auth = _auth(cx);
  const salida = [];
  for (let i = 0; i < paths.length; i += LOTE_PARALELO) {
    const tanda = paths.slice(i, i + LOTE_PARALELO);
    const reqs = tanda.map(function (p) {
      return { url: _url(cx, p, scope), headers: { Authorization: auth }, muteHttpExceptions: true };
    });
    const res = UrlFetchApp.fetchAll(reqs);
    res.forEach(function (r, k) { salida.push(_revisar(r, tanda[k])); });
  }
  return salida;
}

/** Prueba la conexión sin guardar nada. Devuelve {usuario, project}. */
function azProbarConexion_(cx) {
  // 1) ¿existe el proyecto y el token tiene acceso?
  azFetch_(cx, '/_apis/projects/' + encodeURIComponent(cx.project), { scope: 'org' });
  // 2) ¿quién soy?
  let usuario = '(desconocido)';
  try {
    const d = azFetch_(cx, '/_apis/connectionData', { scope: 'org', apiVersion: '7.0-preview' });
    const u = d.authenticatedUser || {};
    usuario = u.providerDisplayName || u.customDisplayName || u.id || usuario;
  } catch (e) { /* no es crítico */ }
  return { usuario: usuario, project: cx.project };
}

// ── Consultas de work items ─────────────────────────────────────────────────

/** Escapa un literal para WIQL (las comillas simples se duplican). */
function _wq(s) { return String(s == null ? '' : s).replace(/'/g, "''"); }

function azWiqlIds_(cx, condicionExtra) {
  const q = "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject]='" + _wq(cx.project) + "'" +
            (condicionExtra ? ' ' + condicionExtra : '');
  const j = azFetch_(cx, '/_apis/wit/wiql', { method: 'post', payload: { query: q } });
  return (j.workItems || []).map(function (w) { return w.id; });
}

/** Trae campos de muchos work items, en lotes de 200. */
function azCampos_(cx, ids, campos) {
  if (!ids.length) return [];
  const paths = [];
  for (let i = 0; i < ids.length; i += LOTE_CAMPOS) {
    paths.push('/_apis/wit/workitems?ids=' + ids.slice(i, i + LOTE_CAMPOS).join(',') +
               '&fields=' + campos.join(','));
  }
  const resp = azFetchAll_(cx, paths, 'org');
  const salida = [];
  resp.forEach(function (j) { (j.value || []).forEach(function (w) { salida.push(w); }); });
  return salida;
}

// ── Tipos de work item (autodetectados) ─────────────────────────────────────
// Cada proceso de Azure los nombra distinto: Agile → User Story,
// Scrum → Product Backlog Item, CMMI → Requirement.

const CANDIDATOS_HISTORIA = ['User Story', 'Product Backlog Item', 'Requirement',
                             'Historia de usuario', 'Historia de Usuario'];
const CANDIDATOS_BUG = ['Bug', 'Error', 'Defecto', 'Incidencia'];

let _tiposCache = null;

function azTipos_(cx) {
  if (_tiposCache) return _tiposCache;
  let disponibles = [];
  try {
    disponibles = (azFetch_(cx, '/_apis/wit/workitemtypes').value || []).map(function (t) { return t.name; });
  } catch (e) { /* si falla, se usan los valores por defecto */ }
  const elegir = function (candidatos, porDefecto) {
    for (let i = 0; i < candidatos.length; i++) {
      if (disponibles.indexOf(candidatos[i]) >= 0) return candidatos[i];
    }
    return porDefecto;
  };
  _tiposCache = {
    historia: elegir(CANDIDATOS_HISTORIA, 'User Story'),
    bug: elegir(CANDIDATOS_BUG, 'Bug'),
  };
  return _tiposCache;
}

// ── Escritura (necesita PAT con Work Items Read & Write) ────────────────────

function azReasignar_(cx, id, correo) {
  return azFetch_(cx, '/_apis/wit/workitems/' + encodeURIComponent(id), {
    method: 'patch', scope: 'org', contentType: 'application/json-patch+json',
    payload: [{ op: 'add', path: '/fields/System.AssignedTo', value: correo || '' }],
  });
}

function azCambiarEstado_(cx, id, estado) {
  return azFetch_(cx, '/_apis/wit/workitems/' + encodeURIComponent(id), {
    method: 'patch', scope: 'org', contentType: 'application/json-patch+json',
    payload: [{ op: 'add', path: '/fields/System.State', value: estado }],
  });
}

// ── Utilidades ──────────────────────────────────────────────────────────────

/** URL para abrir un work item en Azure. */
function azUrlWorkItem_(cx, id) {
  return 'https://dev.azure.com/' + encodeURIComponent(cx.org) + '/' +
         encodeURIComponent(cx.project) + '/_workitems/edit/' + id;
}

/**
 * Azure entrega las fechas en UTC. Hay que pasarlas a la zona de la hoja antes
 * de agrupar por día: si no, lo ejecutado de noche cuenta como del día siguiente.
 */
function diaLocal_(iso) {
  if (!iso || String(iso).indexOf('0001') === 0) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function persona_(a) {
  return a ? (a.displayName || a.uniqueName || null) : null;
}
