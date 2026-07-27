'use strict';
// index.js — API local (Express).
//
// SEGURIDAD: esta API no pide autenticación porque actúa con TU token de Azure.
// Por eso se blinda para que solo la pueda usar la interfaz que corre en tu equipo:
//   1) escucha únicamente en 127.0.0.1 (no en la red local),
//   2) rechaza peticiones cuyo Host no sea local (anti DNS-rebinding),
//   3) CORS limitado a los orígenes locales conocidos (una web externa no puede llamarla),
//   4) valida todo lo que entra antes de tocar Azure.
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const az = require('./azure');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '127.0.0.1';

const ORIGENES_PERMITIDOS = new Set([
  'http://localhost:5173', 'http://127.0.0.1:5173',   // vite dev
  'http://localhost:4173', 'http://127.0.0.1:4173',   // vite preview
  `http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`,
]);
const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

const app = express();
app.disable('x-powered-by');

// (2) Solo se atienden peticiones dirigidas a esta máquina.
app.use((req, res, next) => {
  const host = String(req.headers.host || '').replace(/:\d+$/, '');
  if (!HOSTS_LOCALES.has(host)) {
    return res.status(403).json({ error: 'Esta API solo atiende peticiones locales.' });
  }
  next();
});

// (3) CORS restringido. Sin Origin (curl, mismo origen vía proxy) también se permite.
app.use(cors({
  origin: (origin, cb) =>
    (!origin || ORIGENES_PERMITIDOS.has(origin))
      ? cb(null, true)
      : cb(new Error('Origen no permitido: ' + origin)),
  methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
}));

app.use(express.json({ limit: '64kb' }));

// ── Errores y validación ──
class HttpError extends Error {
  constructor(status, mensaje) { super(mensaje); this.status = status; }
}

function estadoDeError(e) {
  if (e.status) return e.status;
  if (/^SIN_CONFIGURAR/.test(e.message)) return 428;      // falta configurar la conexión
  if (/Autenticación fallida|token no es válido/i.test(e.message)) return 401;
  if (/No encontré el proyecto/i.test(e.message)) return 404;
  return 502;                                             // fallo hablando con Azure
}

const h = (fn) => async (req, res) => {
  try {
    res.json(await fn(req));
  } catch (e) {
    const status = estadoDeError(e);
    if (status >= 500) console.error('[error]', req.method, req.path, '→', e.message);
    res.status(status).json({ error: e.message });
  }
};

// Texto seguro: sin saltos de línea (romperían el .env) y con tope de longitud.
const texto = (v, max) => String(v == null ? '' : v).replace(/[\r\n\t]/g, ' ').trim().slice(0, max);

const pedirId = (v) => {
  if (!/^\d{1,12}$/.test(String(v))) throw new HttpError(400, 'Id de work item inválido.');
  return String(v);
};

const pedirEntero = (v, def, min, max) => {
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, n));
};

// ── Conexión (pantalla de Configuración) ──
app.get('/api/config', h(async () => ({ ...az.conexionActual(), configurado: az.hayConexion() })));

app.post('/api/config', h(async (req) => {
  const org = texto(req.body && req.body.org, 100);
  const project = texto(req.body && req.body.project, 200);
  const pat = texto(req.body && req.body.pat, 500);

  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(org)) {
    throw new HttpError(400, 'La organización solo admite letras, números, punto, guion y guion bajo.');
  }
  if (!project) throw new HttpError(400, 'Escribe el nombre del proyecto.');
  if (pat && !/^[A-Za-z0-9+/=_-]{20,}$/.test(pat)) {
    throw new HttpError(400, 'El token no parece válido. Revisa que lo hayas copiado completo.');
  }
  // Prueba contra Azure ANTES de guardar: si falla, la configuración anterior se conserva.
  return az.configurar({ org, project, pat });
}));

// ── Lectura ──
app.get('/api/health', h(() => az.whoami()));
app.get('/api/summary', h(() => az.summary()));
app.get('/api/phases', h(() => az.phases()));
app.get('/api/userstories', h(() => az.userStories()));
app.get('/api/bugs', h(() => az.bugs()));
app.get('/api/members', h(() => az.members()));
app.get('/api/states', h((req) => az.stateOptions(texto(req.query.type, 100) || undefined)));
app.get('/api/workitems/:id/detalle', h((req) => az.detalle(pedirId(req.params.id))));
app.get('/api/workitems/:id/bug-detalle', h((req) => az.bugDetalle(pedirId(req.params.id))));
app.get('/api/qa-status', h(() => az.qaStatuses()));
app.get('/api/ejecuciones', h((req) => az.ejecucionesPorDia(pedirEntero(req.query.dias, 60, 1, 365))));
app.get('/api/hus-completadas', h((req) => az.husCompletadasPorDia(pedirEntero(req.query.dias, 60, 1, 365))));
app.get('/api/bugs-resueltos', h((req) => az.bugsResueltosPorDia(pedirEntero(req.query.dias, 60, 1, 365))));

app.get('/api/bugs/ciclos', h(() => az.ciclosDeVida()));
app.get('/api/regresiones', h((req) => az.regresionesPorDia(pedirEntero(req.query.dias, 60, 1, 365))));

app.get('/api/ejecuciones/dia', h((req) => {
  const f = texto(req.query.fecha, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) throw new HttpError(400, 'Fecha no válida (se espera AAAA-MM-DD).');
  return az.ejecucionesDelDia(f);
}));

const OUTCOMES = ['passed', 'failed', 'blocked', 'inprogress', 'na', 'none', 'sin-plan'];
app.get('/api/casos', h((req) => {
  const o = texto(req.query.outcome, 20);
  if (!OUTCOMES.includes(o)) throw new HttpError(400, 'Resultado no válido: ' + o);
  return az.casosPorOutcome(o);
}));

// ── Escritura (requiere PAT con permisos de escritura) ──
app.patch('/api/workitems/:id/assign', h((req) => {
  const assignee = texto(req.body && req.body.assignee, 320);
  return az.assignWorkItem(pedirId(req.params.id), assignee);
}));

app.patch('/api/workitems/:id/state', h((req) => {
  const state = texto(req.body && req.body.state, 200);
  if (!state) throw new HttpError(400, 'Falta el estado destino.');
  return az.changeState(pedirId(req.params.id), state);
}));

// Acciones sobre varios a la vez. Devuelven qué se aplicó y qué falló.
const MAX_LOTE = 200;
const pedirIds = (v) => {
  if (!Array.isArray(v) || !v.length) throw new HttpError(400, 'No hay elementos seleccionados.');
  if (v.length > MAX_LOTE) throw new HttpError(400, 'Demasiados elementos a la vez (máximo ' + MAX_LOTE + ').');
  return v.map(pedirId);
};

app.patch('/api/workitems/assign', h((req) => {
  const ids = pedirIds(req.body && req.body.ids);
  const assignee = texto(req.body && req.body.assignee, 320);
  return az.assignVarios(ids, assignee);
}));

// Responsable de ejecución (QA). Se guarda como etiqueta «QA: Nombre».
app.patch('/api/workitems/:id/responsable-qa', h((req) => {
  const persona = texto(req.body && req.body.persona, 120);
  return az.setResponsableQa(pedirId(req.params.id), persona);
}));

app.patch('/api/workitems/responsable-qa', h((req) => {
  const ids = pedirIds(req.body && req.body.ids);
  const persona = texto(req.body && req.body.persona, 120);
  return az.setResponsableQaVarios(ids, persona);
}));

app.patch('/api/workitems/state', h((req) => {
  const ids = pedirIds(req.body && req.body.ids);
  const state = texto(req.body && req.body.state, 200);
  if (!state) throw new HttpError(400, 'Falta el estado destino.');
  return az.changeStateVarios(ids, state);
}));

// Las rutas /api que no existan responden JSON (nunca la página).
app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada: ' + req.path }));

// ── La interfaz se sirve desde aquí mismo ──
// Así el usuario final abre UNA sola dirección y corre UN solo proceso.
// En desarrollo (npm run dev) esto no existe y Vite sirve la interfaz con proxy.
const DIST = path.join(__dirname, '..', '..', 'web', 'dist');
const HAY_INTERFAZ = fs.existsSync(path.join(DIST, 'index.html'));

if (HAY_INTERFAZ) {
  app.use(express.static(DIST, { index: 'index.html' }));
  app.get('*', (req, res) => res.sendFile(path.join(DIST, 'index.html')));
} else {
  app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada: ' + req.path }));
}

// Último recurso (p. ej. CORS rechazado o JSON malformado)
app.use((err, req, res, _next) => {
  const status = /Origen no permitido/.test(err.message) ? 403 : (err.status || 400);
  res.status(status).json({ error: err.message });
});

app.listen(PORT, HOST, () => {
  const url = 'http://localhost:' + PORT;
  console.log(new Date().toISOString() + '  Azure Mirador listo en ' + url + '  (solo local)');
  if (!HAY_INTERFAZ) console.log('  ⓘ Solo API: la interfaz no está compilada (usa "npm run dev" en web/).');
  if (!az.hayConexion()) console.log('  ⓘ Sin configurar: abre la app y completa los datos de Azure.');
});
