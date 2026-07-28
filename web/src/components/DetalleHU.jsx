import { useEffect, useState } from 'react';
import { getDetalle, changeState } from '../api.js';
import { IconX } from './Icons.jsx';
import EstadoBug from './EstadoBug.jsx';
import Persona from './Persona.jsx';
import WiLink, { urlWorkItem } from './WiLink.jsx';
import { useDialogo } from './Confirmacion.jsx';
import OutcomeChip from './Outcome.jsx';
import BotonExcel from './BotonExcel.jsx';

export default function DetalleHU({ hu, states = [], colorPersona, onClose, onEstadoChange }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [estado, setEstado] = useState(hu.estado);
  const [editEstado, setEditEstado] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errEstado, setErrEstado] = useState(null);
  const { confirmar, dialogo } = useDialogo();

  useEffect(() => {
    setData(null); setErr(null);
    getDetalle(hu.id).then(setData).catch((e) => setErr(e.message));
  }, [hu.id]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function cambiar(nuevo) {
    setEditEstado(false);
    if (!nuevo || nuevo === estado) return;
    if (!await confirmar({
      titulo: `Cambiar el estado de la historia #${hu.id}`,
      mensaje: <>Del estado de Azure «{estado}» a <b>«{nuevo}»</b>.</>,
      detalle: 'Es el estado del flujo del proyecto, no el estado QA calculado. Se escribirá en Azure DevOps.',
      textoOk: 'Cambiar estado',
    })) return;
    setSaving(true); setErrEstado(null);
    try {
      const r = await changeState(hu.id, nuevo);
      setEstado(r.estado);
      if (onEstadoChange) onEstadoChange(hu.id, r.estado);
    } catch (e) {
      setErrEstado('No se pudo cambiar el estado: ' + e.message);
    } finally { setSaving(false); }
  }

  // El archivo lleva las dos tablas del detalle, cada una en su hoja.
  function hojasDeLaHu() {
    if (!data) return [];
    const fecha = (f) => (f ? new Date(f).toLocaleDateString('es-CO') : '');
    return [
      {
        nombre: 'Casos de prueba',
        columnas: [
          { label: 'ID', ancho: 11 }, { label: 'Título', ancho: 58 },
          { label: 'Resultado', ancho: 16 }, { label: 'Estado del work item', ancho: 22 },
          { label: 'Última ejecución', ancho: 16 }, { label: 'Ejecutado por', ancho: 28 },
          { label: 'Enlace', ancho: 62 },
        ],
        filas: data.casos.map((c) => [
          c.id, c.titulo, c.resultado || '', c.estadoWi || '',
          fecha(c.fecha), c.ejecutadoPor || '', urlWorkItem(c.id),
        ]),
      },
      {
        nombre: 'Bugs',
        columnas: [
          { label: 'ID', ancho: 11 }, { label: 'Título', ancho: 58 },
          { label: 'Vínculo', ancho: 16 }, { label: 'Estado', ancho: 24 },
          { label: 'Responsable', ancho: 28 }, { label: 'Enlace', ancho: 62 },
        ],
        filas: data.bugs.map((b) => [
          b.id, b.titulo, b.relacion || '', b.estado || '',
          b.asignado ? b.asignado.nombre : '', urlWorkItem(b.id),
        ]),
      },
    ];
  }

  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={'Detalle HU ' + hu.id}>
        <div className="modal-head">
          <div style={{ minWidth: 0 }}>
            <div className="modal-title">{hu.titulo}</div>
            <div className="modal-sub">
              <WiLink id={hu.id}>#{hu.id} ↗</WiLink>{hu.fase ? <> · {hu.fase}</> : null}
            </div>
            <div className="modal-estado">
              <span className="muted" style={{ fontSize: 12 }}>Estado Azure:</span>
              {editEstado ? (
                <select className="select" autoFocus defaultValue=""
                  onChange={(e) => cambiar(e.target.value)} onBlur={() => setEditEstado(false)}>
                  <option value="">Nuevo estado…</option>
                  {states.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
                </select>
              ) : (
                <>
                  <span className="estado">{estado}</span>
                  <button className="btn ghost sm" disabled={saving} onClick={() => setEditEstado(true)}>
                    {saving ? 'Guardando…' : 'Cambiar'}
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="row-actions" style={{ marginLeft: 'auto' }}>
            <BotonExcel
              nombre={`HU ${hu.id}`}
              disabled={!data}
              titulo="Descargar los casos de prueba y los bugs de esta historia"
              hojas={hojasDeLaHu}
            />
            <button className="modal-close" onClick={onClose} aria-label="Cerrar"><IconX /></button>
          </div>
        </div>

        <div className="modal-body">
          {errEstado && <div className="banner error">{errEstado}</div>}
          {err && <div className="banner error">{err}</div>}
          {!data && !err && (
            <div className="loader" style={{ padding: '46px 0' }}><div className="spinner" /><span>Cargando detalle…</span></div>
          )}
          {data && (
            <>
              <section className="detalle-sec">
                <h3>🧪 Casos de prueba <span className="pill-count">{data.casos.length}</span></h3>
                {data.casos.length ? (
                  <div className="table-wrap">
                    <table className="tbl">
                      <thead><tr>
                        <th style={{ width: 74 }}>ID</th><th>Título</th>
                        <th style={{ width: 118 }}>Resultado</th><th style={{ width: 168 }}>Última ejecución</th>
                      </tr></thead>
                      <tbody>
                        {data.casos.map((c) => (
                          <tr key={c.id}>
                            <td><WiLink id={c.id} /></td>
                            <td title={'Estado del work item: ' + (c.estadoWi || '—')}>{c.titulo}</td>
                            <td><OutcomeChip outcome={c.outcome} texto={c.resultado} /></td>
                            <td className="muted" style={{ fontSize: 12 }}>
                              {c.fecha ? (
                                <>{new Date(c.fecha).toLocaleDateString('es-CO')}{c.ejecutadoPor ? <> · {c.ejecutadoPor}</> : null}</>
                              ) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <p className="muted empty">Sin casos de prueba enlazados.</p>}
              </section>

              <section className="detalle-sec">
                <h3>🐞 Bugs <span className="pill-count">{data.bugs.length}</span></h3>
                {data.bugs.length ? (
                  <div className="table-wrap">
                    <table className="tbl">
                      <thead><tr>
                        <th style={{ width: 74 }}>ID</th><th>Título</th><th style={{ width: 92 }}>Vínculo</th>
                        <th style={{ width: 120 }}>Estado</th><th style={{ width: 150 }}>Responsable</th>
                      </tr></thead>
                      <tbody>
                        {data.bugs.map((b) => (
                          <tr key={b.id}>
                            <td><WiLink id={b.id} /></td>
                            <td>{b.titulo}</td>
                            <td><span className="tag-rel">{b.relacion}</span></td>
                            <td><EstadoBug estado={b.estado} /></td>
                            <td>
                              <Persona
                                nombre={b.asignado ? b.asignado.nombre : null}
                                color={b.asignado && colorPersona ? colorPersona(b.asignado.nombre) : null}
                                corto
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <p className="muted empty">Sin bugs enlazados. 🎉</p>}
              </section>
            </>
          )}
        </div>
      </div>

      {dialogo}
    </div>
  );
}
