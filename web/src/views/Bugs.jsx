import { useEffect, useMemo, useState } from 'react';
import { getBugs, getMembers, getStates, assignWorkItem, changeState,
         assignVarios, changeStateVarios, getCiclos } from '../api.js';
import { duracion, colorDuracion } from '../lib/tiempo.js';
import { useSeleccion, resumenMasivo, etiquetasDe } from '../lib/seleccion.js';
import BarraSeleccion from '../components/BarraSeleccion.jsx';
import { useDialogo } from '../components/Confirmacion.jsx';
import Loader from '../components/Loader.jsx';
import DetalleBug from '../components/DetalleBug.jsx';
import EstadoBug, { colorEstadoBug as colorEstado, bugCerrado } from '../components/EstadoBug.jsx';
import Persona, { paletaPersonas, iniciales, nombreCorto } from '../components/Persona.jsx';
import Panel from '../components/Panel.jsx';
import Chip from '../components/Chip.jsx';
import WiLink, { urlWorkItem } from '../components/WiLink.jsx';
import BotonExcel from '../components/BotonExcel.jsx';
import { IconSearch, IconEye, IconFlag, IconUser } from '../components/Icons.jsx';

const SIN_ASIGNAR = '__none__';

export default function Bugs() {
  const [bugs, setBugs] = useState(null);
  const [members, setMembers] = useState([]);
  const [states, setStates] = useState([]);
  const [err, setErr] = useState(null);
  const [editing, setEditing] = useState(null); // { id, tipo: 'estado' | 'asignar' }
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [detalle, setDetalle] = useState(null);

  const [q, setQ] = useState('');
  const [fEstado, setFEstado] = useState([]);
  const [fResp, setFResp] = useState([]);
  const [ciclos, setCiclos] = useState(null);   // tiempos del ciclo de vida
  const [orden, setOrden] = useState(null);     // { campo, dir }

  const load = () => {
    setBugs(null); setErr(null); limpiar();
    Promise.all([getBugs(), getMembers(), getStates('Bug')])
      .then(([b, m, s]) => { setBugs(b); setMembers(m); setStates(s); })
      .catch((e) => setErr(e.message));
    // 2a fase: los tiempos salen del historial de cada bug y tardan un poco más.
    setCiclos(null);
    getCiclos().then(setCiclos).catch(() => setCiclos({ tiempos: {} }));
  };
  useEffect(load, []);

  // Color estable por persona (alfabético sobre todo el equipo, no por ranking).
  const colorPersona = useMemo(
    () => paletaPersonas((members || []).map((m) => m.nombre).concat(
      (bugs || []).map((b) => (b.asignado ? b.asignado.nombre : null)))),
    [members, bugs],
  );

  // Contadores sobre el total (no sobre lo filtrado), para no perder el panorama.
  const stats = useMemo(() => {
    if (!bugs) return null;
    const porEstado = {}, porResp = {};
    bugs.forEach((b) => {
      porEstado[b.estado] = (porEstado[b.estado] || 0) + 1;
      const k = b.asignado ? b.asignado.nombre : SIN_ASIGNAR;
      porResp[k] = (porResp[k] || 0) + 1;
    });
    const estados = Object.entries(porEstado).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
    const resp = Object.entries(porResp).sort((a, b) => b[1] - a[1]);
    return { estados, resp };
  }, [bugs]);

  const filtered = useMemo(() => {
    if (!bugs) return [];
    const t = q.trim().toLowerCase();
    return bugs.filter((b) => {
      if (t && !(String(b.id).includes(t) || (b.titulo || '').toLowerCase().includes(t))) return false;
      if (fEstado.length && !fEstado.includes(b.estado)) return false;
      if (fResp.length) {
        const key = b.asignado ? b.asignado.nombre : SIN_ASIGNAR;
        if (!fResp.includes(key)) return false;
      }
      return true;
    });
  }, [bugs, q, fEstado, fResp]);

  // Ordenamiento por las columnas de tiempo (los vacíos siempre al final).
  const ordenado = useMemo(() => {
    if (!orden) return filtered;
    const t = (b) => (ciclos && ciclos.tiempos[b.id]) || {};
    const arr = [...filtered];
    arr.sort((a, b) => {
      const va = t(a)[orden.campo], vb = t(b)[orden.campo];
      if (va == null && vb == null) return a.id - b.id;
      if (va == null) return 1;
      if (vb == null) return -1;
      return orden.dir === 'asc' ? va - vb : vb - va;
    });
    return arr;
  }, [filtered, orden, ciclos]);

  const ordenarPor = (campo) => setOrden((o) => (
    o && o.campo === campo ? (o.dir === 'desc' ? { campo, dir: 'asc' } : null) : { campo, dir: 'desc' }
  ));
  const flecha = (campo) => (!orden || orden.campo !== campo ? '' : orden.dir === 'desc' ? ' ↓' : ' ↑');

  const { sel, refTodos, alternarUno, alternarTodos, estaSeleccionado, limpiar, dejarSoloFallidos } =
    useSeleccion(filtered);
  const { confirmar, dialogo } = useDialogo();

  if (err) return <div className="banner error">{err}</div>;
  if (!bugs) return <Loader texto="Cargando bugs desde Azure…" />;

  const hayFiltro = q || fEstado.length || fResp.length;
  const limpiarFiltros = () => { setQ(''); setFEstado([]); setFResp([]); };

  async function reasignar(bug, email) {
    setEditing(null);
    if (!email) return;
    const p = members.find((m) => m.email === email);
    const nombre = p ? p.nombre : email;
    if (!await confirmar({
      titulo: `Reasignar el bug #${bug.id}`,
      mensaje: <>Pasará a <b>{nombre}</b>.</>,
      items: [bug.titulo],
      detalle: 'Se escribirá en Azure DevOps con tu identidad.',
      textoOk: 'Reasignar',
    })) return;
    setBusy(true); setMsg(null);
    try {
      const r = await assignWorkItem(bug.id, email);
      setBugs((prev) => prev.map((x) => (x.id === bug.id ? { ...x, asignado: r.asignado } : x)));
      setMsg({ tipo: 'ok', texto: `✔ Bug #${bug.id} reasignado a ${r.asignado ? r.asignado.nombre : nombre}.` });
    } catch (e) {
      setMsg({ tipo: 'error', texto: `No se pudo reasignar #${bug.id}: ${e.message}` });
    } finally { setBusy(false); }
  }

  async function cambiarEstado(bug, nuevo) {
    setEditing(null);
    if (!nuevo || nuevo === bug.estado) return;
    if (!await confirmar({
      titulo: `Cambiar el estado del bug #${bug.id}`,
      mensaje: <>De «{bug.estado}» a <b>«{nuevo}»</b>.</>,
      items: [bug.titulo],
      detalle: 'Se escribirá en Azure DevOps con tu identidad.',
      textoOk: 'Cambiar estado',
    })) return;
    setBusy(true); setMsg(null);
    try {
      const r = await changeState(bug.id, nuevo);
      setBugs((prev) => prev.map((x) => (x.id === bug.id ? { ...x, estado: r.estado } : x)));
      setMsg({ tipo: 'ok', texto: `✔ Bug #${bug.id} cambiado a "${r.estado}".` });
    } catch (e) {
      setMsg({ tipo: 'error', texto: `No se pudo cambiar el estado de #${bug.id}: ${e.message}` });
    } finally { setBusy(false); }
  }

  // ── Acciones masivas ──
  // Azure puede rechazar transiciones concretas, así que el backend aplica una
  // por una y devuelve qué funcionó; los que fallen quedan marcados para reintentar.
  function tras(r, aplicar, accion) {
    setBugs((prev) => prev.map((b) => (aplicar[b.id] ? { ...b, ...aplicar[b.id] } : b)));
    setMsg(resumenMasivo(r, accion, 'bug'));
    dejarSoloFallidos(r.errores);
  }

  async function estadoVarios(nuevo) {
    if (!nuevo || !sel.n) return;
    const ids = sel.ids;
    if (!await confirmar({
      titulo: `Cambiar el estado de ${ids.length} bug${ids.length === 1 ? '' : 's'}`,
      mensaje: <>Todos pasarán a <b>«{nuevo}»</b>.</>,
      items: etiquetasDe(ids, bugs),
      detalle: 'Se escribirá en Azure DevOps. Si Azure rechaza alguno, el resto sí se aplica y te digo cuáles fallaron.',
      textoOk: `Aplicar a ${ids.length}`,
    })) return;
    setBusy(true); setMsg(null);
    try {
      const r = await changeStateVarios(ids, nuevo);
      const aplicar = {};
      r.aplicados.forEach((a) => { aplicar[a.id] = { estado: a.estado }; });
      tras(r, aplicar, `cambiado${r.ok === 1 ? '' : 's'} a «${nuevo}»`);
    } catch (e) {
      setMsg({ tipo: 'error', texto: 'No se pudo aplicar: ' + e.message });
    } finally { setBusy(false); }
  }

  async function asignarVarios(email) {
    if (!email || !sel.n) return;
    const p = members.find((m) => m.email === email);
    const nombre = p ? p.nombre : email;
    const ids = sel.ids;
    if (!await confirmar({
      titulo: `Reasignar ${ids.length} bug${ids.length === 1 ? '' : 's'}`,
      mensaje: <>Todos pasarán a <b>{nombre}</b>.</>,
      items: etiquetasDe(ids, bugs),
      detalle: 'Se escribirá en Azure DevOps. Si Azure rechaza alguno, el resto sí se aplica y te digo cuáles fallaron.',
      textoOk: `Reasignar ${ids.length}`,
    })) return;
    setBusy(true); setMsg(null);
    try {
      const r = await assignVarios(ids, email);
      const aplicar = {};
      r.aplicados.forEach((a) => { aplicar[a.id] = { asignado: a.asignado }; });
      tras(r, aplicar, `reasignado${r.ok === 1 ? '' : 's'} a ${nombre}`);
    } catch (e) {
      setMsg({ tipo: 'error', texto: 'No se pudo aplicar: ' + e.message });
    } finally { setBusy(false); }
  }

  const toggle = (lista, set, valor) =>
    set(lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor]);

  const abiertos = bugs.filter((b) => !bugCerrado(b.estado)).length;

  return (
    <div className="view">
      <div className="view-head">
        <h1>Bugs</h1>
        <div className="row-actions">
          <BotonExcel
            nombre="Bugs"
            disabled={busy || !ordenado.length}
            titulo={`Descargar los ${ordenado.length} bugs que se están viendo`}
            hojas={() => [{
              nombre: 'Bugs',
              columnas: [
                { label: 'ID', ancho: 11 }, { label: 'Título', ancho: 58 },
                { label: 'Estado', ancho: 24 }, { label: 'Sin cerrar', ancho: 11 },
                { label: 'Responsable', ancho: 26 }, { label: 'Prioridad', ancho: 10 },
                { label: 'Creado', ancho: 12 },
                { label: 'Espera (h)', ancho: 12 }, { label: 'Resolución (h)', ancho: 14 },
                { label: 'Verificación (h)', ancho: 15 }, { label: 'Total (h)', ancho: 11 },
                { label: 'Devoluciones', ancho: 13 }, { label: 'Enlace', ancho: 62 },
              ],
              filas: ordenado.map((b) => {
                const t = (ciclos && ciclos.tiempos[b.id]) || {};
                return [
                  b.id, b.titulo, b.estado, bugCerrado(b.estado) ? 'No' : 'Sí',
                  b.asignado ? b.asignado.nombre : '', b.prioridad ?? null,
                  t.creado ? new Date(t.creado).toLocaleDateString('es-CO') : '',
                  t.espera ?? null, t.resolucion ?? null, t.verificacion ?? null, t.total ?? null,
                  t.devoluciones ?? null, urlWorkItem(b.id),
                ];
              }),
            }]}
          />
          <button className="btn ghost" onClick={load} disabled={busy}>Actualizar</button>
        </div>
      </div>

      {msg && <div className={'banner ' + (msg.tipo === 'ok' ? 'ok' : 'error')}>{msg.texto}</div>}

      {stats && (
        <Panel
          valor={hayFiltro ? filtered.length : bugs.length}
          sub={hayFiltro ? `de ${bugs.length} bugs` : 'bugs'}
          sub2={`${abiertos} sin cerrar`}
          segmentos={stats.estados.map(([estado, n]) => ({ label: estado, valor: n, color: colorEstado(estado) }))}
        >
          <div className="chips">
            {stats.estados.map(([estado, n]) => (
              <Chip key={estado} label={estado} valor={n} color={colorEstado(estado)}
                activo={fEstado.includes(estado)} onClick={() => toggle(fEstado, setFEstado, estado)} />
            ))}
          </div>

          <div className="chips">
            {stats.resp.map(([nombre, n]) => (
              <Chip key={nombre}
                label={nombre === SIN_ASIGNAR ? 'Sin asignar' : nombre}
                corto={nombre === SIN_ASIGNAR ? 'Sin asignar' : nombreCorto(nombre)}
                valor={n}
                color={nombre === SIN_ASIGNAR ? 'var(--muted)' : colorPersona(nombre)}
                avatar={nombre === SIN_ASIGNAR ? '—' : iniciales(nombre)}
                activo={fResp.includes(nombre)} onClick={() => toggle(fResp, setFResp, nombre)} />
            ))}
          </div>
        </Panel>
      )}

      <div className="filters">
        <div className="search">
          <IconSearch />
          <input className="input" placeholder="Buscar por ID o título…" value={q} onChange={(e) => setQ(e.target.value)} />
          {q && <button className="clear-x" onClick={() => setQ('')} aria-label="Limpiar búsqueda">×</button>}
        </div>
        {hayFiltro ? <button className="btn ghost sm" onClick={limpiarFiltros}>Limpiar filtros</button> : null}
      </div>

      <BarraSeleccion
        sel={sel} busy={busy} onLimpiar={limpiar}
        etiqueta={{ singular: 'seleccionado', plural: 'seleccionados' }}
      >
        <select className="select" value="" disabled={busy}
          onChange={(e) => estadoVarios(e.target.value)}>
          <option value="">Cambiar estado a…</option>
          {states.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
        </select>
        <select className="select" value="" disabled={busy}
          onChange={(e) => asignarVarios(e.target.value)}>
          <option value="">Reasignar a…</option>
          {members.map((m) => <option key={m.email} value={m.email}>{m.nombre}</option>)}
        </select>
      </BarraSeleccion>

      <section className="card" style={{ padding: 0 }}>
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th style={{ width: 40 }}>
                  <input
                    ref={refTodos}
                    type="checkbox"
                    className="chk"
                    checked={sel.todos}
                    disabled={busy || !filtered.length}
                    onChange={alternarTodos}
                    title={sel.todos ? 'Quitar la selección de lo visible' : 'Seleccionar todo lo visible'}
                    aria-label="Seleccionar todos los bugs visibles"
                  />
                </th>
                <th style={{ width: 74 }}>ID</th>
                <th style={{ minWidth: 280 }}>Título</th>
                <th style={{ width: 150 }}>Estado</th>
                <th style={{ width: 170 }}>Responsable</th>
                <th className="th-orden" style={{ width: 88 }} onClick={() => ordenarPor('espera')}
                  title="Desde que se creó hasta que empezaron a trabajarlo">Espera{flecha('espera')}</th>
                <th className="th-orden" style={{ width: 96 }} onClick={() => ordenarPor('resolucion')}
                  title="Desde que se creó hasta que el desarrollador lo resolvió">Resolución{flecha('resolucion')}</th>
                <th className="th-orden" style={{ width: 82 }} onClick={() => ordenarPor('total')}
                  title="Ciclo completo: desde que se creó hasta que se cerró">Total{flecha('total')}</th>
                <th style={{ width: 132 }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {ordenado.length === 0 ? (
                <tr><td colSpan={9} className="muted empty" style={{ textAlign: 'center', padding: '26px' }}>
                  Sin resultados para los filtros aplicados.
                </td></tr>
              ) : ordenado.map((b) => (
                <tr key={b.id} className={estaSeleccionado(b.id) ? 'sel' : undefined}>
                  <td>
                    <input
                      type="checkbox"
                      className="chk"
                      checked={estaSeleccionado(b.id)}
                      disabled={busy}
                      onChange={() => alternarUno(b.id)}
                      aria-label={'Seleccionar bug ' + b.id}
                    />
                  </td>
                  <td><WiLink id={b.id} /></td>
                  <td>{b.titulo}</td>
                  <td><EstadoBug estado={b.estado} /></td>
                  <td>
                    <Persona
                      nombre={b.asignado ? b.asignado.nombre : null}
                      color={b.asignado ? colorPersona(b.asignado.nombre) : null}
                      corto
                    />
                  </td>
                  {['espera', 'resolucion', 'total'].map((campo) => {
                    const v = ciclos && ciclos.tiempos[b.id] ? ciclos.tiempos[b.id][campo] : undefined;
                    return (
                      <td key={campo} className="celda-dur">
                        {!ciclos ? <span className="muted">…</span>
                          : <span style={{ color: colorDuracion(v) }}>{duracion(v)}</span>}
                      </td>
                    );
                  })}
                  <td>
                    {editing && editing.id === b.id && editing.tipo === 'estado' ? (
                      <select className="select" autoFocus defaultValue=""
                        onChange={(e) => cambiarEstado(b, e.target.value)} onBlur={() => setEditing(null)}>
                        <option value="">Nuevo estado…</option>
                        {states.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
                      </select>
                    ) : editing && editing.id === b.id && editing.tipo === 'asignar' ? (
                      <select className="select" autoFocus defaultValue=""
                        onChange={(e) => reasignar(b, e.target.value)} onBlur={() => setEditing(null)}>
                        <option value="">Elegir persona…</option>
                        {members.map((m) => <option key={m.email} value={m.email}>{m.nombre}</option>)}
                      </select>
                    ) : (
                      <div className="row-actions">
                        <button className="icon-act" title="Ver detalle" disabled={busy}
                          onClick={() => setDetalle(b)}><IconEye /></button>
                        <button className="icon-act" title="Cambiar estado" disabled={busy}
                          onClick={() => setEditing({ id: b.id, tipo: 'estado' })}><IconFlag /></button>
                        <button className="icon-act" title="Reasignar" disabled={busy}
                          onClick={() => setEditing({ id: b.id, tipo: 'asignar' })}><IconUser /></button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {detalle && (
        <DetalleBug
          bug={detalle}
          states={states}
          colorPersona={colorPersona}
          onClose={() => setDetalle(null)}
          onEstadoChange={(id, est) => setBugs((prev) => prev.map((x) => (x.id === id ? { ...x, estado: est } : x)))}
        />
      )}

      {dialogo}
    </div>
  );
}
