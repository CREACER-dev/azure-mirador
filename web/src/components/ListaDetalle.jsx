import { useEffect, useMemo, useState } from 'react';
import { IconX, IconSearch } from './Icons.jsx';
import WiLink from './WiLink.jsx';

/**
 * Modal con el listado que hay detrás de una porción de una gráfica.
 * Es genérico: cada gráfica decide qué columnas mostrar.
 *
 *   columnas: [{ label, ancho?, celda: (fila) => nodo, texto?: (fila) => string }]
 *   `texto` se usa para buscar; si no está, se busca en id y título.
 */
export default function ListaDetalle({ titulo, subtitulo, color, columnas, filas, cargando, onClose }) {
  const [q, setQ] = useState('');

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const visibles = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return filas || [];
    return (filas || []).filter((f) =>
      String(f.id || '').includes(t) || String(f.titulo || '').toLowerCase().includes(t));
  }, [filas, q]);

  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal ancho" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="modal-head">
          <div style={{ minWidth: 0 }}>
            <div className="modal-title">
              {color && <i className="lista-punto" style={{ background: color }} />}
              {titulo}
            </div>
            {subtitulo && <div className="modal-sub">{subtitulo}</div>}
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Cerrar"><IconX /></button>
        </div>

        <div className="modal-body">
          {cargando ? (
            <div className="loader" style={{ padding: '48px 0' }}>
              <div className="spinner" /><span>Cargando listado…</span>
            </div>
          ) : !filas || !filas.length ? (
            <p className="muted empty">No hay elementos en este grupo.</p>
          ) : (
            <>
              {filas.length > 8 && (
                <div className="filters" style={{ marginBottom: 12 }}>
                  <div className="search">
                    <IconSearch />
                    <input className="input" placeholder="Buscar por ID o título…"
                      value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
                    {q && <button className="clear-x" onClick={() => setQ('')} aria-label="Limpiar">×</button>}
                  </div>
                  <span className="muted" style={{ fontSize: 12 }}>
                    {visibles.length} de {filas.length}
                  </span>
                </div>
              )}

              <div className="table-wrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th style={{ width: 74 }}>ID</th>
                      {columnas.map((c) => <th key={c.label} style={c.ancho ? { width: c.ancho } : undefined}>{c.label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.length === 0 ? (
                      <tr><td colSpan={columnas.length + 1} className="muted empty"
                        style={{ textAlign: 'center', padding: '22px' }}>Sin resultados.</td></tr>
                    ) : visibles.map((f) => (
                      <tr key={f.id}>
                        <td>{f.id ? <WiLink id={f.id} /> : <span className="muted">—</span>}</td>
                        {columnas.map((c) => <td key={c.label}>{c.celda(f)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
