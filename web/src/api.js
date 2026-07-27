// Cliente del backend local. Por defecto se llama al mismo origen (/api/...) y
// Vite reenvía al backend: así no hay peticiones entre orígenes distintos.
// VITE_API_URL permite apuntar a otro sitio si alguien lo necesita.
const BASE = import.meta.env.VITE_API_URL || '';

async function j(path, opts) {
  let res;
  try {
    res = await fetch(BASE + path, opts);
  } catch (e) {
    throw new Error('No hay conexión con el servidor local. Revisa que la ventana "Azure Mirador - servidor" siga abierta.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'HTTP ' + res.status);
  return data;
}

export const getHealth = () => j('/api/health');
export const getConfig = () => j('/api/config');
export const saveConfig = (datos) =>
  j('/api/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  });
export const getSummary = () => j('/api/summary');
export const getPhases = () => j('/api/phases');
export const getUserStories = () => j('/api/userstories');
export const getBugs = () => j('/api/bugs');
export const getMembers = () => j('/api/members');
export const getStates = (type = 'User Story') => j('/api/states?type=' + encodeURIComponent(type));
export const getDetalle = (id) => j('/api/workitems/' + id + '/detalle');
export const getBugDetalle = (id) => j('/api/workitems/' + id + '/bug-detalle');
export const getQaStatus = () => j('/api/qa-status');
export const getEjecuciones = (dias = 60) => j('/api/ejecuciones?dias=' + dias);
export const getHusCompletadas = (dias = 60) => j('/api/hus-completadas?dias=' + dias);
export const getBugsResueltos = (dias = 60) => j('/api/bugs-resueltos?dias=' + dias);
export const getCasos = (outcome) => j('/api/casos?outcome=' + encodeURIComponent(outcome));
export const getEjecucionesDia = (fecha) => j('/api/ejecuciones/dia?fecha=' + encodeURIComponent(fecha));
export const getCiclos = () => j('/api/bugs/ciclos');
export const getRegresiones = (dias = 60) => j('/api/regresiones?dias=' + dias);

export const assignWorkItem = (id, assignee) =>
  j('/api/workitems/' + id + '/assign', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ assignee }),
  });
export const changeState = (id, state) =>
  j('/api/workitems/' + id + '/state', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state }),
  });

// Responsable de ejecución (QA). Se guarda como etiqueta en Azure.
export const setResponsableQa = (id, persona) =>
  j('/api/workitems/' + id + '/responsable-qa', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ persona }),
  });
export const setResponsableQaVarios = (ids, persona) =>
  j('/api/workitems/responsable-qa', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, persona }),
  });

// Acciones sobre varios a la vez. Responden { total, ok, aplicados, errores }.
export const assignVarios = (ids, assignee) =>
  j('/api/workitems/assign', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, assignee }),
  });
export const changeStateVarios = (ids, state) =>
  j('/api/workitems/state', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, state }),
  });
