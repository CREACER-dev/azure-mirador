import { useEffect, useMemo, useState } from 'react';
import { getUserStories, getMembers, getStates, getQaStatus, assignWorkItem,
         assignVarios, changeStateVarios, setResponsableQa, setResponsableQaVarios } from '../api.js';
import { useSeleccion, resumenMasivo, etiquetasDe } from '../lib/seleccion.js';
import BarraSeleccion from '../components/BarraSeleccion.jsx';
import { useDialogo } from '../components/Confirmacion.jsx';
import Loader from '../components/Loader.jsx';
import DetalleHU from '../components/DetalleHU.jsx';
import QaChip, { colorEstadoQa, ORDEN_QA } from '../components/QaChip.jsx';
import Persona, { paletaPersonas, iniciales, nombreCorto } from '../components/Persona.jsx';
import Panel from '../components/Panel.jsx';
import Chip from '../components/Chip.jsx';
import WiLink, { urlWorkItem } from '../components/WiLink.jsx';
import BotonExcel from '../components/BotonExcel.jsx';
import { IconSearch, IconEye, IconUser, IconUserCheck } from '../components/Icons.jsx';

const SIN_ASIGNAR = '__none__';
const SIN_FASE = 'Sin fase';

// Colores de fase: paleta categórica en el orden de los Test Plans.
const COLOR_FASE = ['var(--series-1)', 'var(--series-3)', 'var(--series-4)',
  'var(--series-2)', 'var(--series-5)', 'var(--series-7)', 'var(--series-6)'];
const faseCorta = (f) => { const m = (f || '').match(/Fase\s*\d+/i); return m ? m[0] : f; };

export default function Historias() {
  const [hus, setHus] = useState(null);
  const [members, setMembers] = useState([]);
  const [states, setStates] = useState([]);
  const [qa, setQa] = useState(null); // { [huId]: { estado, casos, bugs } } — 2a fase
  const [err, setErr] = useState(null);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [detalle, setDetalle] = useState(null);

  // Filtros
  const [q, setQ] = useState('');
  const [fFase, setFFase] = useState([]);
  const [fEstado, setFEstado] = useState([]);
  const [fResp, setFResp] = useState([]);
  const [fQa, setFQa] = useState([]);   // responsable de ejecución (QA)

  const load = () => {
    setHus(null); setErr(null); setQa(null); limpiar();
    Promise.all([getUserStories(), getMembers(), getStates('User Story')])
      .then(([h, m, s]) => { setHus(h); setMembers(m); setStates(s); })
      .catch((e) => setErr(e.message));
    getQaStatus().then(setQa).catch(() => setQa({}));
  };
  useEffect(load, []);

  // Color estable por persona (mismo criterio que en Bugs).
  const colorPersona = useMemo(
    () => paletaPersonas((members || []).map((m) => m.nombre).concat(
      (hus || []).map((h) => (h.asignado ? h.asignado.nombre : null)))),
    [members, hus],
  );

  // Contadores sobre el total (no sobre lo filtrado), para no perder el panorama.
  const stats = useMemo(() => {
    if (!hus) return null;
    const porFase = {}, porResp = {}, porQa = {}, ordenFase = [];
    hus.forEach((h) => {
      if (!(h.fase in porFase)) { porFase[h.fase] = 0; ordenFase.push(h.fase); }
      porFase[h.fase]++;
      const k = h.asignado ? h.asignado.nombre : SIN_ASIGNAR;
      porResp[k] = (porResp[k] || 0) + 1;
      const kq = h.responsableQa || SIN_ASIGNAR;
      porQa[kq] = (porQa[kq] || 0) + 1;
    });
    const porEstado = {};
    if (qa) hus.forEach((h) => {
      const e = qa[h.id] ? qa[h.id].estado : null;
      if (e) porEstado[e] = (porEstado[e] || 0) + 1;
    });
    return {
      fases: ordenFase.map((f, i) => [f, porFase[f], f === SIN_FASE ? 'var(--muted)' : COLOR_FASE[i % COLOR_FASE.length]]),
      resp: Object.entries(porResp).sort((a, b) => b[1] - a[1]),
      qa: Object.entries(porQa).sort((a, b) => b[1] - a[1]),
      estados: ORDEN_QA.filter((e) => porEstado[e]).map((e) => [e, porEstado[e]]),
      ok: porEstado['Ok'] || 0,
    };
  }, [hus, qa]);

  const filtered = useMemo(() => {
    if (!hus) return [];
    const t = q.trim().toLowerCase();
    return hus.filter((h) => {
      if (t && !(String(h.id).includes(t) || (h.titulo || '').toLowerCase().includes(t))) return false;
      if (fFase.length && !fFase.includes(h.fase)) return false;
      if (fEstado.length) {
        const e = qa && qa[h.id] ? qa[h.id].estado : null;
        if (!e || !fEstado.includes(e)) return false;
      }
      if (fResp.length) {
        const key = h.asignado ? h.asignado.nombre : SIN_ASIGNAR;
        if (!fResp.includes(key)) return false;
      }
      if (fQa.length && !fQa.includes(h.responsableQa || SIN_ASIGNAR)) return false;
      return true;
    });
  }, [hus, qa, q, fFase, fEstado, fResp, fQa]);

  const { sel, refTodos, alternarUno, alternarTodos, estaSeleccionado, limpiar, dejarSoloFallidos } =
    useSeleccion(filtered);
  const { confirmar, dialogo } = useDialogo();

  if (err) return <div className="banner error">{err}</div>;
  if (!hus) return <Loader texto="Cargando historias desde Azure…" />;

  const hayFiltro = q || fFase.length || fEstado.length || fResp.length || fQa.length;
  const limpiarFiltros = () => { setQ(''); setFFase([]); setFEstado([]); setFResp([]); setFQa([]); };
  const toggle = (lista, set, valor) =>
    set(lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor]);

  // Responsable de ejecución (QA). Vive en Azure como etiqueta, así que el
  // cambio lo ven los tres al instante.
  async function cambiarQa(hu, nombre) {
    setEditing(null);
    if (!nombre) return;
    const quitar = nombre === SIN_ASIGNAR;
    if (!await confirmar({
      titulo: `Responsable QA de la historia #${hu.id}`,
      mensaje: quitar
        ? <>Se le quitará el responsable de ejecución.</>
        : <>La ejecución quedará a cargo de <b>{nombre}</b>.</>,
      items: [hu.titulo],
      detalle: 'Se guarda en Azure como etiqueta, así que el resto del equipo lo ve enseguida.',
      textoOk: quitar ? 'Quitar' : 'Asignar',
    })) return;
    setBusy(true); setMsg(null);
    try {
      const r = await setResponsableQa(hu.id, quitar ? '' : nombre);
      setHus((prev) => prev.map((x) => (x.id === hu.id ? { ...x, responsableQa: r.responsableQa } : x)));
      setMsg({ tipo: 'ok', texto: `✔ HU #${hu.id}: responsable QA ${quitar ? 'quitado' : '→ ' + r.responsableQa}.` });
    } catch (e) {
      setMsg({ tipo: 'error', texto: `No se pudo cambiar el responsable QA de #${hu.id}: ${e.message}` });
    } finally { setBusy(false); }
  }

  async function qaVarios(nombre) {
    if (!nombre || !sel.n) return;
    const ids = sel.ids;
    const quitar = nombre === SIN_ASIGNAR;
    if (!await confirmar({
      titulo: `Responsable QA de ${ids.length} historia${ids.length === 1 ? '' : 's'}`,
      mensaje: quitar
        ? <>Se les quitará el responsable de ejecución.</>
        : <>La ejecución quedará a cargo de <b>{nombre}</b>.</>,
      items: etiquetasDe(ids, hus),
      detalle: 'Se guarda en Azure como etiqueta. Si Azure rechaza alguna, el resto sí se aplica.',
      textoOk: `Aplicar a ${ids.length}`,
    })) return;
    setBusy(true); setMsg(null);
    try {
      const r = await setResponsableQaVarios(ids, quitar ? '' : nombre);
      const aplicar = {};
      r.aplicados.forEach((a) => { aplicar[a.id] = { responsableQa: a.responsableQa }; });
      tras(r, aplicar, quitar ? 'sin responsable QA' : `a cargo de ${nombre}`);
    } catch (e) {
      setMsg({ tipo: 'error', texto: 'No se pudo aplicar: ' + e.message });
    } finally { setBusy(false); }
  }

  async function reasignar(hu, email) {
    setEditing(null);
    if (!email) return;
    const p = members.find((m) => m.email === email);
    const nombre = p ? p.nombre : email;
    if (!await confirmar({
      titulo: `Reasignar la historia #${hu.id}`,
      mensaje: <>Pasará a <b>{nombre}</b>.</>,
      items: [hu.titulo],
      detalle: 'Se escribirá en Azure DevOps con tu identidad.',
      textoOk: 'Reasignar',
    })) return;
    setBusy(true); setMsg(null);
    try {
      const r = await assignWorkItem(hu.id, email);
      setHus((prev) => prev.map((x) => (x.id === hu.id ? { ...x, asignado: r.asignado } : x)));
      setMsg({ tipo: 'ok', texto: `✔ HU #${hu.id} reasignada a ${r.asignado ? r.asignado.nombre : nombre}.` });
    } catch (e) {
      setMsg({ tipo: 'error', texto: `No se pudo reasignar #${hu.id}: ${e.message}` });
    } finally { setBusy(false); }
  }

  // ── Acciones masivas ──
  // Ojo: el estado que se cambia aquí es el de Azure (el flujo del proyecto),
  // NO el estado QA de la columna, que es calculado y no se puede escribir.
  function tras(r, aplicar, accion) {
    setHus((prev) => prev.map((h) => (aplicar[h.id] ? { ...h, ...aplicar[h.id] } : h)));
    setMsg(resumenMasivo(r, accion, 'historia'));
    dejarSoloFallidos(r.errores);
  }

  async function estadoVarios(nuevo) {
    if (!nuevo || !sel.n) return;
    const ids = sel.ids;
    if (!await confirmar({
      titulo: `Cambiar el estado de ${ids.length} historia${ids.length === 1 ? '' : 's'}`,
      mensaje: <>Todas pasarán al estado de Azure <b>«{nuevo}»</b>.</>,
      items: etiquetasDe(ids, hus),
      detalle: 'Es el estado del flujo del proyecto, no el estado QA calculado que ves en la tabla. ' +
               'Si Azure rechaza alguno, el resto sí se aplica.',
      textoOk: `Aplicar a ${ids.length}`,
    })) return;
    setBusy(true); setMsg(null);
    try {
      const r = await changeStateVarios(ids, nuevo);
      const aplicar = {};
      r.aplicados.forEach((a) => { aplicar[a.id] = { estado: a.estado }; });
      tras(r, aplicar, `cambiada${r.ok === 1 ? '' : 's'} a «${nuevo}»`);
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
      titulo: `Reasignar ${ids.length} historia${ids.length === 1 ? '' : 's'}`,
      mensaje: <>Todas pasarán a <b>{nombre}</b>.</>,
      items: etiquetasDe(ids, hus),
      detalle: 'Se escribirá en Azure DevOps. Si Azure rechaza alguna, el resto sí se aplica y te digo cuáles fallaron.',
      textoOk: `Reasignar ${ids.length}`,
    })) return;
    setBusy(true); setMsg(null);
    try {
      const r = await assignVarios(ids, email);
      const aplicar = {};
      r.aplicados.forEach((a) => { aplicar[a.id] = { asignado: a.asignado }; });
      tras(r, aplicar, `reasignada${r.ok === 1 ? '' : 's'} a ${nombre}`);
    } catch (e) {
      setMsg({ tipo: 'error', texto: 'No se pudo aplicar: ' + e.message });
    } finally { setBusy(false); }
  }

  return (
    <div className="view">
      <div className="view-head">
        <h1>Historias de Usuario</h1>
        <div className="row-actions">
          <BotonExcel
            nombre="Historias"
            disabled={busy || !filtered.length}
            titulo={`Descargar las ${filtered.length} historias que se están viendo`}
            hojas={() => [{
              nombre: 'Historias',
              columnas: [
                { label: 'ID', ancho: 11 }, { label: 'Título', ancho: 58 },
                { label: 'Test Plan', ancho: 30 }, { label: 'Estado QA', ancho: 18 },
                { label: 'Estado Azure', ancho: 28 }, { label: 'Responsable Azure', ancho: 26 },
                { label: 'Responsable QA', ancho: 26 }, { label: 'Casos', ancho: 8 },
                { label: 'Ejecutados', ancho: 11 }, { label: 'Passed', ancho: 9 },
                { label: 'Failed', ancho: 9 }, { label: 'Blocked', ancho: 9 },
                { label: 'N/A', ancho: 8 }, { label: 'Enlace', ancho: 62 },
              ],
              filas: filtered.map((h) => {
                const c = (qa && qa[h.id] && qa[h.id].casos) || {};
                const ejec = c.total ? (c.passed + c.failed + c.blocked + c.na) : null;
                return [
                  h.id, h.titulo, h.fase === SIN_FASE ? '' : h.fase,
                  qa && qa[h.id] ? qa[h.id].estado : '', h.estado,
                  h.asignado ? h.asignado.nombre : '', h.responsableQa || '',
                  c.total ?? null, ejec, c.passed ?? null, c.failed ?? null,
                  c.blocked ?? null, c.na ?? null, urlWorkItem(h.id),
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
          valor={hayFiltro ? filtered.length : hus.length}
          sub={hayFiltro ? `de ${hus.length} HUs` : 'historias'}
          sub2={qa ? `${stats.ok} en Ok` : 'calculando estado QA…'}
          segmentos={stats.estados.map(([e, n]) => ({ label: e, valor: n, color: colorEstadoQa(e) }))}
        >
          {qa && (
            <div className="chips">
              {stats.estados.map(([estado, n]) => (
                <Chip key={estado} label={estado} valor={n} color={colorEstadoQa(estado)}
                  activo={fEstado.includes(estado)} onClick={() => toggle(fEstado, setFEstado, estado)} />
              ))}
            </div>
          )}

          <div className="chips">
            {stats.fases.map(([fase, n, color]) => (
              <Chip key={fase} label={fase} corto={faseCorta(fase)} valor={n} color={color}
                activo={fFase.includes(fase)} onClick={() => toggle(fFase, setFFase, fase)} />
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

          <div className="chips">
            <span className="chips-rotulo">Ejecuta:</span>
            {stats.qa.map(([nombre, n]) => (
              <Chip key={'qa-' + nombre}
                label={nombre === SIN_ASIGNAR ? 'Sin responsable QA' : nombre}
                corto={nombre === SIN_ASIGNAR ? 'Sin asignar' : nombreCorto(nombre)}
                valor={n}
                color={nombre === SIN_ASIGNAR ? 'var(--muted)' : colorPersona(nombre)}
                avatar={nombre === SIN_ASIGNAR ? '—' : iniciales(nombre)}
                activo={fQa.includes(nombre)} onClick={() => toggle(fQa, setFQa, nombre)} />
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
        etiqueta={{ singular: 'seleccionada', plural: 'seleccionadas' }}
        nota="«Estado Azure» es el del flujo del proyecto; la columna Estado muestra el estado QA calculado."
      >
        <select className="select" value="" disabled={busy}
          onChange={(e) => estadoVarios(e.target.value)}>
          <option value="">Cambiar estado Azure a…</option>
          {states.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
        </select>
        <select className="select" value="" disabled={busy}
          onChange={(e) => asignarVarios(e.target.value)}>
          <option value="">Responsable Azure a…</option>
          {members.map((m) => <option key={m.email} value={m.email}>{m.nombre}</option>)}
        </select>
        <select className="select" value="" disabled={busy}
          onChange={(e) => qaVarios(e.target.value)}>
          <option value="">Responsable QA a…</option>
          {members.map((m) => <option key={'qa-' + m.email} value={m.nombre}>{m.nombre}</option>)}
          <option value={SIN_ASIGNAR}>— Quitar responsable QA —</option>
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
                    aria-label="Seleccionar todas las historias visibles"
                  />
                </th>
                <th style={{ width: 70 }}>ID</th>
                <th style={{ minWidth: 260 }}>Título</th>
                <th style={{ width: 190 }}>Test Plan</th>
                <th style={{ width: 145 }}>Estado</th>
                <th style={{ width: 155 }}>Responsable Azure</th>
                <th style={{ width: 155 }}>Responsable QA</th>
                <th style={{ width: 128 }}>Acción</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={8} className="muted empty" style={{ textAlign: 'center', padding: '26px' }}>
                  Sin resultados para los filtros aplicados.
                </td></tr>
              ) : filtered.map((h) => (
                <tr key={h.id} className={estaSeleccionado(h.id) ? 'sel' : undefined}>
                  <td>
                    <input
                      type="checkbox"
                      className="chk"
                      checked={estaSeleccionado(h.id)}
                      disabled={busy}
                      onChange={() => alternarUno(h.id)}
                      aria-label={'Seleccionar historia ' + h.id}
                    />
                  </td>
                  <td><WiLink id={h.id} /></td>
                  <td>{h.titulo}</td>
                  <td>
                    {h.fase === SIN_FASE ? <span className="muted">Sin fase</span> : <span className="estado">{h.fase}</span>}
                  </td>
                  <td><QaChip info={qa ? (qa[h.id] || null) : undefined} /></td>
                  <td>
                    <Persona
                      nombre={h.asignado ? h.asignado.nombre : null}
                      color={h.asignado ? colorPersona(h.asignado.nombre) : null}
                      corto
                    />
                  </td>
                  <td>
                    {h.responsableQa
                      ? <Persona nombre={h.responsableQa} color={colorPersona(h.responsableQa)} corto />
                      : <span className="muted">Sin asignar</span>}
                  </td>
                  <td>
                    {editing && editing.id === h.id && editing.tipo === 'qa' ? (
                      <select className="select" autoFocus defaultValue=""
                        onChange={(e) => cambiarQa(h, e.target.value)} onBlur={() => setEditing(null)}>
                        <option value="">Responsable QA…</option>
                        {members.map((m) => <option key={m.email} value={m.nombre}>{m.nombre}</option>)}
                        <option value={SIN_ASIGNAR}>— Quitar —</option>
                      </select>
                    ) : editing && editing.id === h.id ? (
                      <select className="select" autoFocus defaultValue=""
                        onChange={(e) => reasignar(h, e.target.value)} onBlur={() => setEditing(null)}>
                        <option value="">Elegir persona…</option>
                        {members.map((m) => <option key={m.email} value={m.email}>{m.nombre}</option>)}
                      </select>
                    ) : (
                      <div className="row-actions">
                        <button className="icon-act" title="Ver detalle (casos y bugs)" disabled={busy}
                          onClick={() => setDetalle(h)}><IconEye /></button>
                        <button className="icon-act" title="Cambiar responsable de Azure" disabled={busy}
                          onClick={() => setEditing({ id: h.id, tipo: 'azure' })}><IconUser /></button>
                        <button className="icon-act" title="Cambiar responsable QA (quién ejecuta)" disabled={busy}
                          onClick={() => setEditing({ id: h.id, tipo: 'qa' })}><IconUserCheck /></button>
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
        <DetalleHU
          hu={detalle}
          states={states}
          colorPersona={colorPersona}
          onClose={() => setDetalle(null)}
          onEstadoChange={(id, est) => setHus((prev) => prev.map((x) => (x.id === id ? { ...x, estado: est } : x)))}
        />
      )}

      {dialogo}
    </div>
  );
}
