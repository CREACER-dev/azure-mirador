import { useEffect, useState } from 'react';
import { getBugDetalle, changeState } from '../api.js';
import { IconX } from './Icons.jsx';
import EstadoBug from './EstadoBug.jsx';
import Persona from './Persona.jsx';
import WiLink from './WiLink.jsx';
import { useDialogo } from './Confirmacion.jsx';
import LineaVida from './LineaVida.jsx';

const fecha = (f) => (f ? new Date(f).toLocaleDateString('es-CO') : '—');

export default function DetalleBug({ bug, states = [], colorPersona, onClose, onEstadoChange }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [estado, setEstado] = useState(bug.estado);
  const [editEstado, setEditEstado] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errEstado, setErrEstado] = useState(null);
  const { confirmar, dialogo } = useDialogo();

  useEffect(() => {
    setData(null); setErr(null);
    getBugDetalle(bug.id).then((d) => { setData(d); setEstado(d.estado); }).catch((e) => setErr(e.message));
  }, [bug.id]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function cambiar(nuevo) {
    setEditEstado(false);
    if (!nuevo || nuevo === estado) return;
    if (!await confirmar({
      titulo: `Cambiar el estado del bug #${bug.id}`,
      mensaje: <>De «{estado}» a <b>«{nuevo}»</b>.</>,
      detalle: 'Se escribirá en Azure DevOps con tu identidad.',
      textoOk: 'Cambiar estado',
    })) return;
    setSaving(true); setErrEstado(null);
    try {
      const r = await changeState(bug.id, nuevo);
      setEstado(r.estado);
      if (onEstadoChange) onEstadoChange(bug.id, r.estado);
    } catch (e) {
      setErrEstado('No se pudo cambiar el estado: ' + e.message);
    } finally { setSaving(false); }
  }

  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={'Detalle bug ' + bug.id}>
        <div className="modal-head">
          <div style={{ minWidth: 0 }}>
            <div className="modal-title">🐞 {bug.titulo}</div>
            <div className="modal-sub">
              <WiLink id={bug.id}>#{bug.id} ↗</WiLink>
            </div>
            <div className="modal-estado">
              <span className="muted" style={{ fontSize: 12 }}>Estado:</span>
              {editEstado ? (
                <select className="select" autoFocus defaultValue=""
                  onChange={(e) => cambiar(e.target.value)} onBlur={() => setEditEstado(false)}>
                  <option value="">Nuevo estado…</option>
                  {states.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
                </select>
              ) : (
                <>
                  <EstadoBug estado={estado} />
                  <button className="btn ghost sm" disabled={saving} onClick={() => setEditEstado(true)}>
                    {saving ? 'Guardando…' : 'Cambiar'}
                  </button>
                </>
              )}
            </div>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Cerrar"><IconX /></button>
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
                <h3>📋 Información</h3>
                <dl className="kv">
                  <dt>Historia (padre)</dt>
                  <dd>{data.padre ? <><WiLink id={data.padre.id}>#{data.padre.id}</WiLink> {data.padre.titulo}</> : <span className="muted">Sin HU padre</span>}</dd>
                  <dt>Prioridad</dt><dd>{data.prioridad ?? '—'}</dd>
                  <dt>Severidad</dt><dd>{data.severidad || '—'}</dd>
                  <dt>Responsable</dt>
                  <dd>
                    <Persona
                      nombre={data.asignado ? data.asignado.nombre : null}
                      color={data.asignado && colorPersona ? colorPersona(data.asignado.nombre) : null}
                    />
                  </dd>
                  <dt>Creado</dt><dd>{fecha(data.creadoEl)}{data.creadoPor ? ' · ' + data.creadoPor : ''}</dd>
                  {data.cerradoEl && <><dt>Cerrado</dt><dd>{fecha(data.cerradoEl)}{data.cerradoPor ? ' · ' + data.cerradoPor : ''}</dd></>}
                </dl>
              </section>

              <section className="detalle-sec">
                <h3>
                  ⏱️ Vida del bug
                  {data.devoluciones > 0 && (
                    <span className="pill-count" title="Veces que se devolvió al desarrollador">
                      {data.devoluciones} devolución{data.devoluciones === 1 ? '' : 'es'}
                    </span>
                  )}
                </h3>
                <LineaVida hitos={data.hitos} tiempos={data.tiempos} />
              </section>

              <section className="detalle-sec">
                <h3>🔁 Pasos para reproducir</h3>
                {data.pasos ? <pre className="pasos">{data.pasos}</pre> : <p className="muted empty">Sin pasos registrados.</p>}
              </section>
            </>
          )}
        </div>
      </div>

      {dialogo}
    </div>
  );
}
