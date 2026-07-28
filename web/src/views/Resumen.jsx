import { useEffect, useMemo, useState } from 'react';
import { getSummary, getPhases, getQaStatus, getUserStories, getBugs, getMembers,
         getEjecuciones, getHusCompletadas, getBugsResueltos, getCasos,
         getEjecucionesDia, getCiclos, getRegresiones } from '../api.js';
import { duracion, colorDuracion } from '../lib/tiempo.js';
import Kpi from '../components/Kpi.jsx';
import Bars from '../components/Bars.jsx';
import Donut from '../components/Donut.jsx';
import LineaTiempo from '../components/LineaTiempo.jsx';
import LineasPersonas from '../components/LineasPersonas.jsx';
import BarrasApiladas from '../components/BarrasApiladas.jsx';
import Loader from '../components/Loader.jsx';
import QaChip, { colorEstadoQa, ORDEN_QA } from '../components/QaChip.jsx';
import EstadoBug, { colorEstadoBug } from '../components/EstadoBug.jsx';
import OutcomeChip from '../components/Outcome.jsx';
import Persona from '../components/Persona.jsx';
import WiLink from '../components/WiLink.jsx';
import ListaDetalle from '../components/ListaDetalle.jsx';
import { paletaPersonas } from '../components/Persona.jsx';
import { OUTCOME, ORDEN_OUTCOME, COLOR_SIN_PLAN } from '../components/Outcome.jsx';

const SIN_ASIGNAR = 'Sin asignar';

// Agrupa una lista de work items por responsable, ordenado de mayor a menor.
function porResponsable(items, colorPersona) {
  const conteo = {};
  (items || []).forEach((x) => {
    const k = x.asignado ? x.asignado.nombre : SIN_ASIGNAR;
    conteo[k] = (conteo[k] || 0) + 1;
  });
  return Object.entries(conteo)
    .sort((a, b) => b[1] - a[1])
    .map(([nombre, n]) => ({
      label: nombre,
      valor: n,
      color: nombre === SIN_ASIGNAR ? 'var(--muted)' : colorPersona(nombre),
    }));
}

export default function Resumen() {
  const [data, setData] = useState(null);
  const [qa, setQa] = useState(null); // 2a fase: estado QA (más lento)
  const [ejec, setEjec] = useState(null); // 2a fase: ejecuciones por día
  const [husDia, setHusDia] = useState(null); // 2a fase: HUs completadas por día
  const [devDia, setDevDia] = useState(null); // 2a fase: bugs resueltos por dev
  const [ciclos, setCiclos] = useState(null); // 2a fase: tiempos del ciclo de vida
  const [regres, setRegres] = useState(null); // 2a fase: regresiones por día
  const [err, setErr] = useState(null);

  const load = () => {
    setData(null); setErr(null); setQa(null); setEjec(null); setHusDia(null); setDevDia(null); setCiclos(null); setRegres(null);
    Promise.all([getSummary(), getPhases(), getUserStories(), getBugs(), getMembers()])
      .then(([s, p, hus, bugs, members]) => setData({ s, p, hus, bugs, members }))
      .catch((e) => setErr(e.message));
    getQaStatus().then(setQa).catch(() => setQa({}));
    getEjecuciones(60).then(setEjec).catch(() => setEjec({ serie: [], total: 0 }));
    getHusCompletadas(60).then(setHusDia).catch(() => setHusDia({ fechas: [], personas: [], total: 0 }));
    getBugsResueltos(60).then(setDevDia).catch(() => setDevDia({ fechas: [], personas: [], total: 0 }));
    getCiclos().then(setCiclos).catch(() => setCiclos(null));
    getRegresiones(60).then(setRegres).catch(() => setRegres({ fechas: [], personas: [], total: 0 }));
  };
  useEffect(load, []);

  // Color estable por persona, igual que en Historias y Bugs.
  const colorPersona = useMemo(
    () => paletaPersonas((data ? data.members : []).map((m) => m.nombre)),
    [data],
  );

  // HUs por estado QA
  const husQa = useMemo(() => {
    if (!qa) return null;
    const conteo = {};
    Object.values(qa).forEach((x) => { conteo[x.estado] = (conteo[x.estado] || 0) + 1; });
    return ORDEN_QA.filter((e) => conteo[e])
      .map((e) => ({ label: e, valor: conteo[e], color: colorEstadoQa(e) }));
  }, [qa]);

  // Bugs por estado (viene del resumen, sin llamadas extra)
  const bugsEstado = useMemo(() => {
    if (!data) return [];
    const porEstado = data.s.porTipoEstado['Bug'] || {};
    return Object.entries(porEstado)
      .sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))
      .map(([estado, n]) => ({ label: estado, valor: n, color: colorEstadoBug(estado) }));
  }, [data]);

  // Casos de prueba por resultado de ejecución (suma de los test points de todas las HUs).
  // Los casos que no están en ningún plan se muestran aparte para cuadrar con el total.
  const casosOutcome = useMemo(() => {
    if (!qa || !data) return null;
    const acc = { passed: 0, failed: 0, blocked: 0, inprogress: 0, na: 0, none: 0 };
    Object.values(qa).forEach((x) => {
      ORDEN_OUTCOME.forEach((k) => { acc[k] += (x.casos && x.casos[k]) || 0; });
    });
    const enPlanes = ORDEN_OUTCOME.reduce((s, k) => s + acc[k], 0);
    const sinPlan = Math.max(0, (data.s.porTipo['Test Case'] || 0) - enPlanes);
    const arr = ORDEN_OUTCOME
      .filter((k) => acc[k] > 0)
      .map((k) => ({ label: OUTCOME[k].label, valor: acc[k], color: OUTCOME[k].color }));
    if (sinPlan) arr.push({ label: 'Sin plan de pruebas', valor: sinPlan, color: COLOR_SIN_PLAN });
    return arr;
  }, [qa, data]);

  // Series para los gráficos de línea "generales" (una sola métrica por día).
  const serieEjec = useMemo(() => (ejec && ejec.serie ? ejec.serie.map((d) => ({
    fecha: d.fecha,
    valor: d.ejec,
    detalle: [
      { label: 'passed', valor: d.passed, color: 'var(--ok)' },
      { label: 'no passed', valor: d.noPassed, color: 'var(--series-2)' },
    ],
  })) : []), [ejec]);

  // Resultado de la ejecución de cada historia. Los casos marcados N/A se
  // ignoran a la hora de decidir si "todo pasó": no son un fallo ni un pendiente.
  // El orden importa, porque un fallo pesa más que un bloqueo.
  const COLORES_RESULTADO = {
    'Todo Passed': '#0ca30c',
    'Con algún Failed': '#d03b3b',
    'Con algún Blocked': '#e0622f',
    'Solo casos N/A': '#9aa0a6',
    'Ejecución incompleta': '#8a94a6',
    'Sin casos de prueba': '#b6bac0',
  };

  function grupoResultado(c) {
    if (!c || !c.total) return 'Sin casos de prueba';
    const conResultado = (c.passed || 0) + (c.failed || 0) + (c.blocked || 0) + (c.na || 0);
    if (conResultado < c.total || c.inprogress > 0) return 'Ejecución incompleta';
    if (c.failed > 0) return 'Con algún Failed';
    if (c.blocked > 0) return 'Con algún Blocked';
    if (!c.passed) return 'Solo casos N/A'; // todo N/A: no se validó nada
    return 'Todo Passed';
  }

  const resultado = useMemo(() => {
    if (!qa) return null;
    const cuenta = {};
    Object.values(qa).forEach((x) => {
      const g = grupoResultado(x.casos);
      cuenta[g] = (cuenta[g] || 0) + 1;
    });
    const total = Object.values(cuenta).reduce((s, x) => s + x, 0);
    const aprobadas = cuenta['Todo Passed'] || 0;
    return {
      aprobadas, total,
      pct: total ? Math.round((aprobadas / total) * 100) : 0,
      segmentos: Object.keys(COLORES_RESULTADO)
        .filter((k) => cuenta[k])
        .map((k) => ({ label: k, valor: cuenta[k], color: COLORES_RESULTADO[k] })),
    };
  }, [qa]);

  const husResp = useMemo(() => (data ? porResponsable(data.hus, colorPersona) : []), [data, colorPersona]);

  // ── Detalle al hacer clic en una porción ──
  // Cada torta sabe qué elementos hay detrás de cada grupo.
  const [lista, setLista] = useState(null);

  const colorDe = (segmentos, label) => {
    const s = (segmentos || []).find((x) => x.label === label);
    return s ? s.color : 'var(--muted)';
  };

  // Columnas por tipo de elemento
  const COLS_HUS = [
    { label: 'Título', celda: (f) => f.titulo, exportar: (f) => f.titulo, anchoExcel: 58 },
    { label: 'Test Plan', ancho: 180, celda: (f) => (f.fase === 'Sin fase'
      ? <span className="muted">Sin fase</span> : <span className="estado">{f.fase}</span>),
      exportar: (f) => (f.fase === 'Sin fase' ? '' : f.fase) },
    { label: 'Estado QA', ancho: 150, celda: (f) => <QaChip info={qa ? (qa[f.id] || null) : undefined} />,
      exportar: (f) => (qa && qa[f.id] ? qa[f.id].estado : ''), anchoExcel: 18 },
    { label: 'Responsable', ancho: 170, celda: (f) => (
      <Persona nombre={f.asignado ? f.asignado.nombre : null}
        color={f.asignado ? colorPersona(f.asignado.nombre) : null} corto />),
      exportar: (f) => (f.asignado ? f.asignado.nombre : '') },
    { label: 'Responsable QA', exportar: (f) => f.responsableQa || '', soloExcel: true },
  ];
  const COLS_BUGS = [
    { label: 'Título', celda: (f) => f.titulo, exportar: (f) => f.titulo, anchoExcel: 58 },
    { label: 'Estado', ancho: 160, celda: (f) => <EstadoBug estado={f.estado} />,
      exportar: (f) => f.estado, anchoExcel: 24 },
    { label: 'Responsable', ancho: 170, celda: (f) => (
      <Persona nombre={f.asignado ? f.asignado.nombre : null}
        color={f.asignado ? colorPersona(f.asignado.nombre) : null} corto />),
      exportar: (f) => (f.asignado ? f.asignado.nombre : '') },
  ];

  // Desglose de casos de una historia: explica por qué quedó en su grupo.
  const desgloseCasos = (h) => {
    const c = (qa && qa[h.id] && qa[h.id].casos) || null;
    if (!c || !c.total) return <span className="muted">Sin casos</span>;
    const pendientes = c.total - (c.passed + c.failed + c.blocked + c.na);
    const partes = [
      ['Passed', c.passed, 'var(--ok)'],
      ['Failed', c.failed, 'var(--err)'],
      ['Blocked', c.blocked, '#e0622f'],
      ['N/A', c.na, 'var(--muted)'],
      ['sin ejecutar', pendientes, '#8a94a6'],
    ].filter(([, n]) => n > 0);
    return (
      <span className="desglose">
        {partes.map(([t, n, color]) => (
          <span key={t} className="desglose-p" title={t}>
            <i style={{ background: color }} />{n}
          </span>
        ))}
        <span className="desglose-tot">de {c.total}</span>
      </span>
    );
  };

  // El desglose que en pantalla son puntos de colores, en la hoja son números:
  // así se puede filtrar y sumar («muéstrame las que tienen algún Failed»).
  const casosDe = (f) => (qa && qa[f.id] && qa[f.id].casos) || {};
  const sinEjecutar = (c) => (c.total
    ? c.total - ((c.passed || 0) + (c.failed || 0) + (c.blocked || 0) + (c.na || 0))
    : null);

  const COLS_HUS_CASOS = [
    { label: 'Título', celda: (f) => f.titulo, exportar: (f) => f.titulo, anchoExcel: 58 },
    { label: 'Test Plan', ancho: 150, celda: (f) => (f.fase === 'Sin fase'
      ? <span className="muted">Sin fase</span> : <span className="estado">{f.fase}</span>),
      exportar: (f) => (f.fase === 'Sin fase' ? '' : f.fase) },
    { label: 'Casos de prueba', ancho: 210, celda: desgloseCasos },
    { label: 'Responsable QA', ancho: 150, celda: (f) => (f.responsableQa
      ? <Persona nombre={f.responsableQa} color={colorPersona(f.responsableQa)} corto />
      : <span className="muted">Sin asignar</span>),
      exportar: (f) => f.responsableQa || '' },
    { label: 'Casos', soloExcel: true, anchoExcel: 8, exportar: (f) => casosDe(f).total ?? null },
    { label: 'Passed', soloExcel: true, anchoExcel: 9, exportar: (f) => casosDe(f).passed ?? null },
    { label: 'Failed', soloExcel: true, anchoExcel: 9, exportar: (f) => casosDe(f).failed ?? null },
    { label: 'Blocked', soloExcel: true, anchoExcel: 9, exportar: (f) => casosDe(f).blocked ?? null },
    { label: 'N/A', soloExcel: true, anchoExcel: 8, exportar: (f) => casosDe(f).na ?? null },
    { label: 'Sin ejecutar', soloExcel: true, anchoExcel: 12, exportar: (f) => sinEjecutar(casosDe(f)) },
  ];

  // Para el detalle de «Bugs resueltos»: interesa cuánto tardó cada uno.
  const tiempoDe = (id, campo) => (ciclos && ciclos.tiempos[id] ? ciclos.tiempos[id][campo] : null);
  // En pantalla el tiempo se lee («2,4 d»), pero en la hoja hace falta el número
  // crudo en horas para poder promediar y ordenar. Van las dos columnas.
  const horas = (id, campo) => {
    const h = tiempoDe(id, campo);
    return h == null || !isFinite(h) ? null : Math.round(h * 10) / 10;
  };
  const COLS_BUGS_TIEMPO = [
    { label: 'Título', celda: (f) => f.titulo, exportar: (f) => f.titulo, anchoExcel: 58 },
    { label: 'Estado', ancho: 150, celda: (f) => <EstadoBug estado={f.estado} />,
      exportar: (f) => f.estado, anchoExcel: 24 },
    { label: 'Espera', ancho: 88, celda: (f) => (
      <span className="celda-dur" style={{ color: colorDuracion(tiempoDe(f.id, 'espera')) }}>
        {duracion(tiempoDe(f.id, 'espera'))}</span>),
      exportar: (f) => duracion(tiempoDe(f.id, 'espera')), anchoExcel: 12 },
    { label: 'Resolución', ancho: 96, celda: (f) => (
      <span className="celda-dur" style={{ color: colorDuracion(tiempoDe(f.id, 'resolucion')) }}>
        {duracion(tiempoDe(f.id, 'resolucion'))}</span>),
      exportar: (f) => duracion(tiempoDe(f.id, 'resolucion')), anchoExcel: 12 },
    { label: 'Total', ancho: 82, celda: (f) => (
      <span className="celda-dur" style={{ color: colorDuracion(tiempoDe(f.id, 'total')) }}>
        {duracion(tiempoDe(f.id, 'total'))}</span>),
      exportar: (f) => duracion(tiempoDe(f.id, 'total')), anchoExcel: 12 },
    { label: 'Espera (h)', soloExcel: true, anchoExcel: 12, exportar: (f) => horas(f.id, 'espera') },
    { label: 'Resolución (h)', soloExcel: true, anchoExcel: 14, exportar: (f) => horas(f.id, 'resolucion') },
    { label: 'Total (h)', soloExcel: true, anchoExcel: 12, exportar: (f) => horas(f.id, 'total') },
  ];
  const tituloHu = (id) => {
    const h = id && data ? data.hus.find((x) => x.id === id) : null;
    return h ? h.titulo : '';
  };
  const COLS_CASOS = [
    { label: 'Título', celda: (f) => f.titulo, exportar: (f) => f.titulo, anchoExcel: 58 },
    { label: 'Resultado', ancho: 130, celda: (f) => <OutcomeChip outcome={f.outcome || 'none'} texto={f.resultado} />,
      exportar: (f) => f.resultado || '', anchoExcel: 16 },
    { label: 'Historia', ancho: 210, celda: (f) => {
      if (!f.hu) return <span className="muted">Sin historia</span>;
      const h = data.hus.find((x) => x.id === f.hu);
      return <span title={h ? h.titulo : ''}><WiLink id={f.hu}>#{f.hu}</WiLink>{h ? ' · ' + h.titulo.slice(0, 28) : ''}</span>;
    }, exportar: (f) => (f.hu ? '#' + f.hu : ''), anchoExcel: 11 },
    { label: 'Título de la historia', soloExcel: true, anchoExcel: 52, exportar: (f) => tituloHu(f.hu) },
  ];


  function abrirHus(label, filtro, segmentos, tituloBase, columnas) {
    setLista({
      titulo: `${tituloBase} · ${label}`,
      color: colorDe(segmentos, label),
      columnas: columnas || COLS_HUS,
      filas: data.hus.filter(filtro),
    });
  }

  function abrirBugs(label, filtro, segmentos, tituloBase) {
    setLista({
      titulo: `${tituloBase} · ${label}`,
      color: colorDe(segmentos, label),
      columnas: COLS_BUGS,
      filas: data.bugs.filter(filtro),
    });
  }

  const fechaLarga = (f) => new Date(f + 'T12:00:00')
    .toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });

  // ── Detalle de un día en las líneas de tiempo ──
  const COLS_CASOS_DIA = [
    { label: 'Título', celda: (f) => f.titulo, exportar: (f) => f.titulo, anchoExcel: 58 },
    { label: 'Resultado', ancho: 130, celda: (f) => <OutcomeChip outcome={f.outcome} texto={f.resultado} />,
      exportar: (f) => f.resultado || '', anchoExcel: 16 },
    { label: 'Ejecutado por', ancho: 200, celda: (f) => (
      <Persona nombre={f.ejecutadoPor || null}
        color={f.ejecutadoPor ? colorPersona(f.ejecutadoPor) : null} corto />),
      exportar: (f) => f.ejecutadoPor || '', anchoExcel: 28 },
  ];

  async function abrirDiaEjecuciones(fecha) {
    setLista({
      titulo: `Casos ejecutados · ${fechaLarga(fecha)}`,
      color: 'var(--accent)', columnas: COLS_CASOS_DIA, filas: [], cargando: true,
    });
    try {
      const filas = await getEjecucionesDia(fecha);
      setLista((prev) => (prev ? { ...prev, filas, cargando: false } : prev));
    } catch (e) {
      setLista((prev) => (prev ? { ...prev, filas: [], cargando: false } : prev));
    }
  }

  // Las dos gráficas de barras traen sus eventos, así que el detalle es inmediato.
  function abrirDiaEventos(fecha, persona, eventos, fuente, columnas, tituloBase) {
    const ids = new Set((eventos || [])
      .filter((e) => e.fecha === fecha && e.persona === persona)
      .map((e) => e.id));
    setLista({
      titulo: `${tituloBase} · ${persona}`,
      subtituloFijo: fechaLarga(fecha),
      color: colorPersona(persona),
      columnas,
      filas: fuente.filter((x) => ids.has(x.id)),
    });
  }

  // Detalle de las regresiones de una persona en un día, con el resultado de cada una.
  function abrirRegresiones(fecha, persona) {
    const evs = (regres.eventos || []).filter((e) => e.fecha === fecha && e.persona === persona);
    const porId = {};
    evs.forEach((e) => { porId[e.id] = e.resultado; });
    const cols = [
      { label: 'Título', celda: (f) => f.titulo, exportar: (f) => f.titulo, anchoExcel: 58 },
      { label: 'Resultado de la revisión', ancho: 180, celda: (f) => (
        porId[f.id] === 'devuelto'
          ? <span className="estado con-color" style={{ '--cc': 'var(--err)' }}><i className="chip-dot" />Devuelto al dev</span>
          : <span className="estado con-color" style={{ '--cc': 'var(--ok)' }}><i className="chip-dot" />Aprobado</span>),
        exportar: (f) => (porId[f.id] === 'devuelto' ? 'Devuelto al dev' : 'Aprobado'), anchoExcel: 20 },
      { label: 'Estado actual', ancho: 150, celda: (f) => <EstadoBug estado={f.estado} />,
        exportar: (f) => f.estado, anchoExcel: 24 },
      { label: 'Revisado por', soloExcel: true, anchoExcel: 28, exportar: () => persona },
      { label: 'Fecha de revisión', soloExcel: true, anchoExcel: 16, exportar: () => fecha },
    ];
    setLista({
      titulo: `Regresiones · ${persona}`,
      subtituloFijo: fechaLarga(fecha),
      color: colorPersona(persona),
      columnas: cols,
      filas: data.bugs.filter((b) => porId[b.id] !== undefined),
    });
  }

  // Los casos de prueba se piden al servidor: no están cargados en la vista.
  async function abrirCasos(label) {
    const clave = Object.keys(OUTCOME).find((k) => OUTCOME[k].label === label) ||
      (label.startsWith('Sin plan') ? 'sin-plan' : null);
    if (!clave) return;
    setLista({
      titulo: `Casos de prueba · ${label}`,
      color: colorDe(casosOutcome, label),
      columnas: COLS_CASOS,
      filas: [],
      cargando: true,
    });
    try {
      const filas = await getCasos(clave);
      setLista((prev) => (prev ? { ...prev, filas, cargando: false } : prev));
    } catch (e) {
      setLista((prev) => (prev ? { ...prev, filas: [], cargando: false } : prev));
    }
  }
  const bugsResp = useMemo(() => (data ? porResponsable(data.bugs, colorPersona) : []), [data, colorPersona]);

  if (err) return <div className="banner error">{err}</div>;
  if (!data) return <Loader />;

  const { s, p } = data;
  const tipos = Object.entries(s.porTipo)
    .sort((a, b) => b[1] - a[1])
    .map(([label, value]) => ({ label, value }));
  const fases = Object.entries(p.conteo).map(([label, value]) => ({
    label: label.replace(/^Fase /, 'F').replace(/ - .*/, '').replace(/:.*/, '').trim(),
    value,
  }));

  return (
    <div className="view">
      <div className="view-head">
        <h1>Resumen</h1>
        <button className="btn ghost" onClick={load}>Actualizar</button>
      </div>

      <div className="kpi-row">
        <Kpi label="Work items" value={s.total} />
        <Kpi label="Test Plans (Fases)" value={s.porTipo['Test Plan'] || 0} />
      </div>

      <div className="grid-2" style={{ marginBottom: 14 }}>
        <section className="card">
          <div className="card-head">
            <h2>Historias de Usuario · resultado de ejecución</h2>
            {resultado ? (
              <span className="card-sub">
                {resultado.aprobadas} con todo Passed · {resultado.pct}%
              </span>
            ) : null}
          </div>
          {resultado
            ? <Donut data={resultado.segmentos} unidad="historias"
                onSegmento={(l) => abrirHus(
                  l, (h) => grupoResultado((qa[h.id] || {}).casos) === l,
                  resultado.segmentos, 'Historias', COLS_HUS_CASOS)} />
            : <div className="loader" style={{ padding: '52px 0' }}><div className="spinner" /><span>Calculando ejecuciones…</span></div>}
        </section>

        <section className="card">
          <h2>Casos de prueba · por outcome</h2>
          {casosOutcome
            ? <Donut data={casosOutcome} unidad="casos" onSegmento={abrirCasos} />
            : <div className="loader" style={{ padding: '52px 0' }}><div className="spinner" /><span>Calculando ejecuciones…</span></div>}
        </section>
      </div>

      <section className="card" style={{ marginBottom: 14 }}>
        <div className="card-head">
          <h2>Casos de prueba ejecutados por día</h2>
          {ejec && ejec.serie.length ? (
            <span className="card-sub">
              {ejec.total} ejecuciones · últimos {ejec.dias} días
            </span>
          ) : null}
        </div>
        {ejec
          ? <LineaTiempo serie={serieEjec} unidadSingular="caso ejecutado" unidadPlural="casos ejecutados"
              onPunto={abrirDiaEjecuciones} />
          : <div className="loader" style={{ padding: '78px 0' }}><div className="spinner" /><span>Cargando ejecuciones…</span></div>}
      </section>

      <section className="card" style={{ marginBottom: 14 }}>
        <div className="card-head">
          <h2>Casos ejecutados por día · por persona</h2>
          {ejec && ejec.personas ? (
            <span className="card-sub">{ejec.personas.length} personas con ejecuciones</span>
          ) : null}
        </div>
        {ejec
          ? <LineasPersonas fechas={ejec.fechas} personas={ejec.personas} colorPersona={colorPersona} />
          : <div className="loader" style={{ padding: '78px 0' }}><div className="spinner" /><span>Cargando ejecuciones…</span></div>}
      </section>

      <section className="card" style={{ marginBottom: 14 }}>
        <div className="card-head">
          <h2>Historias completadas por día</h2>
          {husDia ? (
            <span className="card-sub">
              {husDia.total} completadas · {husDia.personas.length} personas · últimos {husDia.dias} días
            </span>
          ) : null}
        </div>
        <p className="muted" style={{ marginTop: -6, marginBottom: 14, fontSize: 12, lineHeight: 1.55 }}>
          La altura de cada barra es el total del día y los colores muestran quién aportó.
          Una HU cuenta el día en que se ejecutó su <b>último caso pendiente</b>, sin importar el
          resultado (Passed, Failed, Blocked o N/A); si a algún caso le falta ejecutarse, todavía
          no cuenta. Cada historia se atribuye a quien ejecutó más casos de ella.
        </p>
        {husDia
          ? <BarrasApiladas fechas={husDia.fechas} personas={husDia.personas}
              colorPersona={colorPersona} unidad="historias completadas"
              onSegmento={(f, p) => abrirDiaEventos(f, p, husDia.eventos, data.hus, COLS_HUS, 'Historias completadas')} />
          : <div className="loader" style={{ padding: '86px 0' }}><div className="spinner" /><span>Calculando historias completadas…</span></div>}
      </section>

      <section className="card" style={{ marginBottom: 14 }}>
        <div className="card-head">
          <h2>Bugs resueltos por día · desarrollo</h2>
          {devDia ? (
            <span className="card-sub">
              {devDia.total} resueltos · {devDia.personas.length} persona{devDia.personas.length === 1 ? '' : 's'}
            </span>
          ) : null}
        </div>
        <p className="muted" style={{ marginTop: -6, marginBottom: 14, fontSize: 12, lineHeight: 1.55 }}>
          Cuenta el día en que el bug pasó a <b>«Resuelto por DEV»</b>. Si un bug se devuelve y se
          vuelve a resolver, cuenta cada vez: es trabajo hecho de nuevo.
        </p>
        {devDia
          ? <BarrasApiladas fechas={devDia.fechas} personas={devDia.personas}
              colorPersona={colorPersona} unidad="bugs resueltos"
              onSegmento={(f, p) => abrirDiaEventos(f, p, devDia.eventos, data.bugs, COLS_BUGS_TIEMPO, 'Bugs resueltos')} />
          : <div className="loader" style={{ padding: '86px 0' }}><div className="spinner" /><span>Leyendo el historial de los bugs…</span></div>}
      </section>

      <section className="card" style={{ marginBottom: 14 }}>
        <div className="card-head">
          <h2>Regresiones por día · QA</h2>
          {regres ? (
            <span className="card-sub">
              {regres.total} revisadas · {regres.aprobadas} aprobadas · {regres.devueltas} devueltas
            </span>
          ) : null}
        </div>
        <p className="muted" style={{ marginTop: -6, marginBottom: 14, fontSize: 12, lineHeight: 1.55 }}>
          Cuenta cada vez que alguien revisa un bug que el desarrollador dejó en <b>«Resuelto por DEV»</b> y
          decide: lo <b>aprueba</b> (Cerrado) o lo <b>devuelve</b>. Cerrar un bug que nunca se arregló
          (duplicado, no aplica) no cuenta como regresión.
        </p>
        {regres
          ? <BarrasApiladas fechas={regres.fechas} personas={regres.personas}
              colorPersona={colorPersona} unidad="regresiones"
              onSegmento={(f, p) => abrirRegresiones(f, p)} />
          : <div className="loader" style={{ padding: '86px 0' }}><div className="spinner" /><span>Leyendo el historial de los bugs…</span></div>}
      </section>

      <div className="grid-2" style={{ marginBottom: 14 }}>
        <section className="card">
          <div className="card-head">
            <h2>Tiempos de resolución de bugs</h2>
            {ciclos ? <span className="card-sub">medianas · {ciclos.total} bugs</span> : null}
          </div>
          {!ciclos ? (
            <div className="loader" style={{ padding: '52px 0' }}><div className="spinner" /><span>Leyendo el historial…</span></div>
          ) : (
            <>
              <div className="tiempos">
                {[
                  ['Espera hasta empezar', 'espera', 'Desde que se creó hasta que empezaron a trabajarlo'],
                  ['Desarrollo', 'desarrollo', 'Desde que pasó a «En Desarrollo» hasta que se resolvió'],
                  ['Verificación QA', 'verificacion', 'Desde que se resolvió hasta que QA lo cerró'],
                  ['Ciclo completo', 'total', 'Desde que se creó hasta que se cerró'],
                ].map(([t, k, ayuda]) => (
                  <div key={k} className="tiempo" title={ayuda}>
                    <span className="tiempo-v" style={{ color: colorDuracion(ciclos.medianas[k]) }}>
                      {duracion(ciclos.medianas[k])}
                    </span>
                    <span className="tiempo-t">{t}</span>
                    <span className="tiempo-n">{ciclos.muestras[k]} bugs</span>
                  </div>
                ))}
              </div>

              <h3 className="sub-h">Por desarrollador · creado → resuelto</h3>
              <div className="bars">
                {ciclos.porDev.map((d) => {
                  const max = Math.max(...ciclos.porDev.map((x) => x.resolucion || 0), 1);
                  return (
                    <div className="bar-row" key={d.nombre}>
                      <span className="bar-label" title={d.nombre}>{d.nombre.split(' ').slice(0, 2).join(' ')}</span>
                      <div className="bar-track">
                        <div className="bar-fill" style={{
                          width: ((d.resolucion || 0) / max) * 100 + '%',
                          background: colorPersona(d.nombre),
                        }} />
                      </div>
                      <span className="bar-value">{duracion(d.resolucion)}</span>
                    </div>
                  );
                })}
              </div>
              <p className="muted" style={{ fontSize: 11.5, marginTop: 10, marginBottom: 0, lineHeight: 1.5 }}>
                Son tiempos de calendario, no horas hábiles. {ciclos.conDevoluciones} bug
                {ciclos.conDevoluciones === 1 ? '' : 's'} tuvo que rehacerse
                ({ciclos.devoluciones} devolución{ciclos.devoluciones === 1 ? '' : 'es'} en total).
              </p>
            </>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Bugs abiertos · por antigüedad</h2>
            {ciclos ? <span className="card-sub">{ciclos.abiertos} sin cerrar</span> : null}
          </div>
          {!ciclos ? (
            <div className="loader" style={{ padding: '52px 0' }}><div className="spinner" /><span>Leyendo el historial…</span></div>
          ) : !ciclos.antiguedad.length ? (
            <p className="muted empty">No hay bugs abiertos. 🎉</p>
          ) : (
            <Bars
              data={ciclos.antiguedad.map((a, i) => ({
                label: a.label, value: a.valor,
                color: ['#0ca30c', '#d99a00', '#eb6834', '#e0622f', '#d03b3b'][i] || 'var(--err)',
              }))}
              onBarra={(label) => {
                const g = ciclos.antiguedad.find((a) => a.label === label);
                if (!g) return;
                const ids = new Set(g.ids);
                setLista({
                  titulo: `Bugs abiertos · ${label}`,
                  color: '#e0622f',
                  columnas: COLS_BUGS_TIEMPO,
                  filas: data.bugs.filter((b) => ids.has(b.id)),
                });
              }}
            />
          )}
        </section>
      </div>

      {/* Col. izquierda: Historias · Col. derecha: Bugs (2 filas: estado / responsable) */}
      <div className="grid-2">
        <section className="card">
          <h2>Historias de Usuario · por estado QA</h2>
          {husQa
            ? <Donut data={husQa} unidad="HUs"
                onSegmento={(l) => abrirHus(l, (h) => qa[h.id] && qa[h.id].estado === l, husQa, 'Historias')} />
            : <div className="loader" style={{ padding: '52px 0' }}><div className="spinner" /><span>Calculando estado QA…</span></div>}
        </section>

        <section className="card">
          <h2>Bugs · por estado</h2>
          <Donut data={bugsEstado} unidad="bugs"
            onSegmento={(l) => abrirBugs(l, (b) => b.estado === l, bugsEstado, 'Bugs')} />
        </section>

        <section className="card">
          <h2>Historias de Usuario · por responsable</h2>
          <Donut data={husResp} unidad="HUs"
            onSegmento={(l) => abrirHus(l, (h) => (h.asignado ? h.asignado.nombre : SIN_ASIGNAR) === l, husResp, 'Historias')} />
        </section>

        <section className="card">
          <h2>Bugs · por responsable</h2>
          <Donut data={bugsResp} unidad="bugs"
            onSegmento={(l) => abrirBugs(l, (b) => (b.asignado ? b.asignado.nombre : SIN_ASIGNAR) === l, bugsResp, 'Bugs')} />
        </section>
      </div>

      <div className="grid-2" style={{ marginTop: 14 }}>
        <section className="card">
          <h2>Distribución por tipo</h2>
          <Bars data={tipos} />
        </section>
        <section className="card">
          <h2>Historias de Usuario por Fase</h2>
          <Bars data={fases} color="var(--series-7)" />
        </section>
      </div>

      {lista && (
        <ListaDetalle
          titulo={lista.titulo}
          subtitulo={lista.cargando ? null
            : [lista.subtituloFijo, `${(lista.filas || []).length} elemento${(lista.filas || []).length === 1 ? '' : 's'}`]
                .filter(Boolean).join(' · ')}
          color={lista.color}
          columnas={lista.columnas}
          filas={lista.filas}
          cargando={lista.cargando}
          onClose={() => setLista(null)}
        />
      )}
    </div>
  );
}
