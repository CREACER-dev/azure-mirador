/**
 * 20_Datos.gs — La lógica de negocio, igual que en la app de escritorio.
 *
 *  · FASE       = nombre del Test Plan al que pertenece la HU.
 *  · ESTADO QA  = NO es un campo de Azure: se calcula con las ejecuciones de sus
 *                 casos de prueba y sus bugs.
 *  · Una HU se considera COMPLETADA cuando todos sus casos están ejecutados,
 *    sin importar el resultado.
 */

// Cómo se ordenan los Test Plans y las historias. Cámbialos si tu equipo usa
// otra nomenclatura (p. ej. 'Sprint\\s*(\\d+)').
const PATRON_FASE = /Fase\s*(\d+)/i;
const PATRON_CONSECUTIVO = /HU-[0-9A-Za-z]+-[A-Za-z]+-(\d+)/i;

// Qué palabras indican que un bug ya no está abierto.
const ESTADOS_CERRADOS = ['cerrado', 'closed', 'done', 'completado', 'completed'];
const ESTADOS_REMOVIDOS = ['removido', 'removed', 'eliminado', 'descartado', 'cut'];

const SIN_FASE = 'Sin fase';
const OUTCOME_EJECUTADO = ['passed', 'failed', 'blocked', 'na'];

function _incluye(lista, valor) {
  const v = String(valor || '').toLowerCase();
  return lista.some(function (x) { return v.indexOf(x) >= 0; });
}
function esCerrado_(estado) { return _incluye(ESTADOS_CERRADOS, estado); }
function esRemovido_(estado) { return _incluye(ESTADOS_REMOVIDOS, estado); }

function numFase_(nombre) {
  const m = String(nombre || '').match(PATRON_FASE);
  return m ? parseInt(m[1], 10) : 999;
}
function consecutivo_(titulo) {
  const m = String(titulo || '').match(PATRON_CONSECUTIVO);
  return m ? parseInt(m[1], 10) : 999999;
}

// ── Planes y suites: qué HU pertenece a qué fase ────────────────────────────

function datosFaseIndex_(cx) {
  const plans = (azFetch_(cx, '/_apis/testplan/plans').value || [])
    .sort(function (a, b) { return numFase_(a.name) - numFase_(b.name); });

  const paths = plans.map(function (p) { return '/_apis/testplan/Plans/' + p.id + '/suites'; });
  const resp = paths.length ? azFetchAll_(cx, paths) : [];

  const huFase = {}, huSuites = {}, idxFase = {};
  plans.forEach(function (pl, i) {
    idxFase[pl.name] = i;
    ((resp[i] || {}).value || []).forEach(function (s) {
      if (!s.requirementId) return;
      huFase[s.requirementId] = pl.name;
      if (!huSuites[s.requirementId]) huSuites[s.requirementId] = [];
      huSuites[s.requirementId].push({ planId: pl.id, suiteId: s.id });
    });
  });
  return { plans: plans, huFase: huFase, huSuites: huSuites, idxFase: idxFase };
}

// ── Ejecuciones de cada caso (test points) ──────────────────────────────────
// Es la parte cara: una llamada por suite. De aquí salen tanto el estado QA
// como las historias completadas, así que se lee UNA sola vez.

function normOutcome_(pt) {
  const r = pt.results || {};
  const o = String(r.outcome || '').toLowerCase();
  const st = String(r.lastResultState || '').toLowerCase();
  if (o === 'passed' || o === 'failed' || o === 'blocked') return o;
  if (o === 'notapplicable') return 'na';
  if (st === 'inprogress' || st === 'paused' || o === 'inprogress') return 'inprogress';
  return 'none'; // sin ejecutar
}

function datosTestPoints_(cx, idx) {
  const refs = [];
  Object.keys(idx.huSuites).forEach(function (hu) {
    idx.huSuites[hu].forEach(function (s) {
      refs.push({ hu: Number(hu), planId: s.planId, suiteId: s.suiteId });
    });
  });
  const paths = refs.map(function (r) {
    return '/_apis/testplan/Plans/' + r.planId + '/Suites/' + r.suiteId + '/TestPoint';
  });
  const resp = paths.length ? azFetchAll_(cx, paths) : [];

  const porHu = {};
  refs.forEach(function (r, i) {
    if (!porHu[r.hu]) {
      porHu[r.hu] = {
        casos: { total: 0, passed: 0, failed: 0, blocked: 0, na: 0, inprogress: 0, none: 0 },
        puntos: [],
      };
    }
    const h = porHu[r.hu];
    ((resp[i] || {}).value || []).forEach(function (pt) {
      const o = normOutcome_(pt);
      const det = (pt.results || {}).lastResultDetails || {};
      h.casos.total++;
      h.casos[o]++;
      h.puntos.push({
        outcome: o,
        iso: (det.dateCompleted && String(det.dateCompleted).indexOf('0001') !== 0) ? det.dateCompleted : null,
        quien: det.runBy ? det.runBy.displayName : null,
      });
    });
  });
  return porHu;
}

// ── Bugs por HU (hijos, vía System.Parent) ──────────────────────────────────

function datosBugsPorHu_(cx) {
  const ids = azWiqlIds_(cx, "AND [System.WorkItemType]='" + _wq(azTipos_(cx).bug) + "'");
  const items = azCampos_(cx, ids, ['System.State', 'System.Parent']);
  const porHu = {};
  items.forEach(function (w) {
    const p = w.fields['System.Parent'];
    if (!p) return;
    if (!porHu[p]) porHu[p] = { total: 0, abiertos: 0 };
    porHu[p].total++;
    if (!esCerrado_(w.fields['System.State'])) porHu[p].abiertos++;
  });
  return porHu;
}

// ── Estado QA (gana la primera regla que aplica) ────────────────────────────

function estadoQa_(c, b) {
  const ejecutados = c.passed + c.failed + c.blocked + c.na;
  if (c.total === 0) return 'Sin CP';
  if (c.blocked > 0) return 'Bloqueada';
  if (c.failed > 0) return b.total > 0 ? 'CP con Bug' : 'Con fallos';
  if (ejecutados === 0 && c.inprogress === 0) return 'Pendiente';
  if (ejecutados < c.total || c.inprogress > 0) return 'En progreso';
  return b.abiertos > 0 ? 'Bug pendiente' : 'Ok';
}

const ORDEN_QA = ['Ok', 'En progreso', 'Bug pendiente', 'Con fallos',
                  'CP con Bug', 'Bloqueada', 'Pendiente', 'Sin CP'];

// ── Historias de usuario ────────────────────────────────────────────────────

function datosHistorias_(cx, idx, pts, bugsPorHu) {
  const ids = azWiqlIds_(cx, "AND [System.WorkItemType]='" + _wq(azTipos_(cx).historia) + "'");
  const items = azCampos_(cx, ids, ['System.Id', 'System.Title', 'System.State', 'System.AssignedTo']);
  const vacio = { total: 0, passed: 0, failed: 0, blocked: 0, na: 0, inprogress: 0, none: 0 };

  const hus = items.map(function (w) {
    const f = w.fields;
    const id = f['System.Id'];
    const fase = idx.huFase[id] || SIN_FASE;
    const c = (pts[id] || {}).casos || vacio;
    const b = bugsPorHu[id] || { total: 0, abiertos: 0 };
    return {
      id: id,
      titulo: f['System.Title'] || '',
      fase: fase,
      estadoQa: estadoQa_(c, b),
      estadoAzure: f['System.State'] || '',
      responsable: persona_(f['System.AssignedTo']) || '',
      casos: c.total,
      ejecutados: c.passed + c.failed + c.blocked + c.na,
      bugs: b.total,
      bugsAbiertos: b.abiertos,
      faseIdx: fase === SIN_FASE ? idx.plans.length : idx.idxFase[fase],
      cons: consecutivo_(f['System.Title']),
    };
  });

  hus.sort(function (a, b) {
    return a.faseIdx !== b.faseIdx ? a.faseIdx - b.faseIdx : a.cons - b.cons;
  });
  return hus;
}

// ── Bugs (listado) ──────────────────────────────────────────────────────────

function datosBugs_(cx) {
  const ids = azWiqlIds_(cx, "AND [System.WorkItemType]='" + _wq(azTipos_(cx).bug) + "' ORDER BY [System.Id]");
  const items = azCampos_(cx, ids, ['System.Id', 'System.Title', 'System.State', 'System.AssignedTo',
                                    'System.Parent', 'Microsoft.VSTS.Common.Priority',
                                    'Microsoft.VSTS.Common.Severity']);
  return items.map(function (w) {
    const f = w.fields;
    return {
      id: f['System.Id'],
      titulo: f['System.Title'] || '',
      estado: f['System.State'] || '',
      responsable: persona_(f['System.AssignedTo']) || '',
      huPadre: f['System.Parent'] || '',
      prioridad: f['Microsoft.VSTS.Common.Priority'] || '',
      severidad: f['Microsoft.VSTS.Common.Severity'] || '',
      abierto: !esCerrado_(f['System.State']) && !esRemovido_(f['System.State']),
    };
  }).sort(function (a, b) { return a.id - b.id; });
}

// ── Serie diaria: casos ejecutados (historial de Test Runs) ─────────────────

function datosEjecuciones_(cx) {
  const porDia = {};
  for (let skip = 0; skip < 5000; skip += 200) {
    const j = azFetch_(cx, '/_apis/test/runs?$top=200&$skip=' + skip + '&includeRunDetails=true');
    const arr = j.value || [];
    if (!arr.length) break;
    arr.forEach(function (run) {
      const f = diaLocal_(run.completedDate || run.startedDate);
      if (!f) return;
      if (!porDia[f]) porDia[f] = { ejec: 0, passed: 0 };
      porDia[f].ejec += run.totalTests || 0;
      porDia[f].passed += run.passedTests || 0;
    });
    if (arr.length < 200) break;
  }
  return porDia;
}

// ── Serie diaria: historias completadas, por persona ────────────────────────
// Una HU cuenta el día en que se ejecutó su último caso pendiente, y se
// atribuye a quien ejecutó MÁS casos de ella (si empatan, a quien la cerró).

function datosHusCompletadas_(pts) {
  const eventos = [];
  Object.keys(pts).forEach(function (hu) {
    const puntos = pts[hu].puntos;
    if (!puntos.length) return;
    const todosEjecutados = puntos.every(function (p) {
      return OUTCOME_EJECUTADO.indexOf(p.outcome) >= 0;
    });
    if (!todosEjecutados) return;

    const conFecha = puntos.filter(function (p) { return p.iso; })
      .sort(function (a, b) { return new Date(b.iso) - new Date(a.iso); });
    if (!conFecha.length) return;

    const fecha = diaLocal_(conFecha[0].iso);
    if (!fecha) return;
    const cerroLa = conFecha[0].quien;

    const cuenta = {};
    puntos.forEach(function (p) { if (p.quien) cuenta[p.quien] = (cuenta[p.quien] || 0) + 1; });

    let persona = null, max = -1;
    Object.keys(cuenta).sort().forEach(function (n) {
      const c = cuenta[n];
      if (c > max || (c === max && n === cerroLa)) { max = c; persona = n; }
    });
    if (!persona) return;

    eventos.push({ hu: Number(hu), fecha: fecha, persona: persona });
  });
  return eventos;
}

// ── Calendario común para las series (rellena los días sin actividad) ───────

function rangoDeFechas_(fechas, diasAtras) {
  if (!fechas.length) return [];
  const ordenadas = fechas.slice().sort();
  const hoy = new Date();
  const limite = new Date(hoy.getTime() - diasAtras * 86400000);
  const primera = new Date(ordenadas[0] + 'T12:00:00');
  const inicio = primera > limite ? primera : limite;
  const ultima = new Date(ordenadas[ordenadas.length - 1] + 'T12:00:00');
  const fin = ultima > hoy ? ultima : hoy;

  const salida = [];
  const cur = new Date(inicio);
  while (cur <= fin) {
    salida.push(Utilities.formatDate(cur, Session.getScriptTimeZone(), 'yyyy-MM-dd'));
    cur.setDate(cur.getDate() + 1);
  }
  return salida;
}
