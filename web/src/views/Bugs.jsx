import { useEffect, useMemo, useRef, useState } from 'react';
import { getBugs, getMembers, getStates, assignWorkItem, changeState,
         assignVarios, changeStateVarios } from '../api.js';
import Loader from '../components/Loader.jsx';
import DetalleBug from '../components/DetalleBug.jsx';
import EstadoBug, { colorEstadoBug as colorEstado, bugCerrado } from '../components/EstadoBug.jsx';
import Persona, { paletaPersonas, iniciales, nombreCorto } from '../components/Persona.jsx';
import Panel from '../components/Panel.jsx';
import Chip from '../components/Chip.jsx';
import WiLink from '../components/WiLink.jsx';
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

  // Selección múltiple para las acciones masivas.
  const [seleccion, setSeleccion] = useState(() => new Set());
  const refTodos = useRef(null);

  const load = () => {
    setBugs(null); setErr(null); setSeleccion(new Set());
    Promise.all([getBugs(), getMembers(), getStates('Bug')])
      .then(([b, m, s]) => { setBugs(b); setMembers(m); setStates(s); })
      .catch((e) => setErr(e.message));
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

  // Estado de la selección respecto a lo que se ve ahora mismo.
  const sel = useMemo(() => {
    const visibles = filtered.filter((b) => seleccion.has(b.id)).length;
    return {
      visibles,
      todos: filtered.length > 0 && visibles === filtered.length,
      ocultos: seleccion.size - visibles, // seleccionados que los filtros esconden
    };
  }, [filtered, seleccion]);

  // La casilla del encabezado queda "a medias" cuando hay selección parcial.
  useEffect(() => {
    if (refTodos.current) refTodos.current.indeterminate = sel.visibles > 0 && !sel.todos;
  }, [sel.visibles, sel.todos]);

  if (err) return <div className="banner error">{err}</div>;
  if (!bugs) return <Loader texto="Cargando bugs desde Azure…" />;

  const hayFiltro = q || fEstado.length || fResp.length;
  const limpiar = () => { setQ(''); setFEstado([]); setFResp([]); };

  async function reasignar(bug, email) {
    setEditing(null);
    if (!email) return;
    const p = members.find((m) => m.email === email);
    const nombre = p ? p.nombre : email;
    if (!window.confirm(`¿Reasignar el bug #${bug.id} a ${nombre}?\n\nSe escribirá en Azure DevOps.`)) return;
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
    if (!window.confirm(`¿Cambiar el estado del bug #${bug.id}\na "${nuevo}"?\n\nSe escribirá en Azure DevOps.`)) return;
    setBusy(true); setMsg(null);
    try {
      const r = await changeState(bug.id, nuevo);
      setBugs((prev) => prev.map((x) => (x.id === bug.id ? { ...x, estado: r.estado } : x)));
      setMsg({ tipo: 'ok', texto: `✔ Bug #${bug.id} cambiado a "${r.estado}".` });
    } catch (e) {
      setMsg({ tipo: 'error', texto: `No se pudo cambiar el estado de #${bug.id}: ${e.message}` });
    } finally { setBusy(false); }
  }

  // ── Selección ──
  const alternarUno = (id) => setSeleccion((prev) => {
    const s = new Set(prev);
    if (s.has(id)) s.delete(id); else s.add(id);
    return s;
  });

  // La casilla del encabezado actúa sobre lo VISIBLE, no sobre todo el listado.
  const alternarTodos = () => setSeleccion((prev) => {
    const s = new Set(prev);
    filtered.forEach((b) => (sel.todos ? s.delete(b.id) : s.add(b.id)));
    return s;
  });

  // ── Acciones masivas ──
  // Azure puede rechazar transiciones concretas, así que el backend aplica una
  // por una y devuelve qué funcionó; los que fallen quedan seleccionados para reintentar.
  function resumenMsg(r, accion) {
    if (!r.errores.length) {
      return { tipo: 'ok', texto: `✔ ${r.ok} bug${r.ok === 1 ? '' : 's'} ${accion}.` };
    }
    const detalle = r.errores.slice(0, 3)
      .map((e) => `#${e.id}: ${String(e.error).slice(0, 90)}`).join(' · ');
    return {
      tipo: 'error',
      texto: `⚠ ${r.ok} de ${r.total} ${accion}. Falló(aron) ${r.errores.length} → ${detalle}` +
             (r.errores.length > 3 ? ' …' : ''),
    };
  }

  async function tras(r, aplicar, accion) {
    setBugs((prev) => prev.map((b) => (aplicar[b.id] ? { ...b, ...aplicar[b.id] } : b)));
    setMsg(resumenMsg(r, accion));
    setSeleccion(new Set(r.errores.map((e) => e.id))); // solo quedan los que fallaron
  }

  async function estadoVarios(nuevo) {
    if (!nuevo || !seleccion.size) return;
    const ids = [...seleccion];
    if (!window.confirm(
      `¿Cambiar el estado de ${ids.length} bug${ids.length === 1 ? '' : 's'} a "${nuevo}"?` +
      `\n\nSe escribirá en Azure DevOps.`)) return;
    setBusy(true); setMsg(null);
    try {
      const r = await changeStateVarios(ids, nuevo);
      const aplicar = {};
      r.aplicados.forEach((a) => { aplicar[a.id] = { estado: a.estado }; });
      await tras(r, aplicar, `cambiado${r.ok === 1 ? '' : 's'} a "${nuevo}"`);
    } catch (e) {
      setMsg({ tipo: 'error', texto: 'No se pudo aplicar: ' + e.message });
    } finally { setBusy(false); }
  }

  async function asignarVarios(email) {
    if (!email || !seleccion.size) return;
    const p = members.find((m) => m.email === email);
    const nombre = p ? p.nombre : email;
    const ids = [...seleccion];
    if (!window.confirm(
      `¿Reasignar ${ids.length} bug${ids.length === 1 ? '' : 's'} a ${nombre}?` +
      `\n\nSe escribirá en Azure DevOps.`)) return;
    setBusy(true); setMsg(null);
    try {
      const r = await assignVarios(ids, email);
      const aplicar = {};
      r.aplicados.forEach((a) => { aplicar[a.id] = { asignado: a.asignado }; });
      await tras(r, aplicar, `reasignado${r.ok === 1 ? '' : 's'} a ${nombre}`);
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
        <button className="btn ghost" onClick={load} disabled={busy}>Actualizar</button>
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
        {hayFiltro ? <button className="btn ghost sm" onClick={limpiar}>Limpiar filtros</button> : null}
      </div>

      {seleccion.size > 0 && (
        <div className="bulk">
          <span className="bulk-n">
            {seleccion.size} seleccionado{seleccion.size === 1 ? '' : 's'}
          </span>
          {sel.ocultos > 0 && (
            <span className="bulk-aviso" title="Los filtros actuales esconden parte de la selección">
              ⚠ {sel.ocultos} no visible{sel.ocultos === 1 ? '' : 's'}
            </span>
          )}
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
          <button className="btn ghost sm" disabled={busy} onClick={() => setSeleccion(new Set())}>
            Limpiar selección
          </button>
          {busy && <span className="bulk-aviso">Aplicando…</span>}
        </div>
      )}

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
                <th style={{ width: 160 }}>Estado</th>
                <th style={{ width: 185 }}>Responsable</th>
                <th style={{ width: 132 }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="muted empty" style={{ textAlign: 'center', padding: '26px' }}>
                  Sin resultados para los filtros aplicados.
                </td></tr>
              ) : filtered.map((b) => (
                <tr key={b.id} className={seleccion.has(b.id) ? 'sel' : undefined}>
                  <td>
                    <input
                      type="checkbox"
                      className="chk"
                      checked={seleccion.has(b.id)}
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
                    />
                  </td>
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
    </div>
  );
}
