import { useCallback, useEffect, useRef, useState } from 'react';
import { IconX } from './Icons.jsx';

/**
 * Diálogo de confirmación propio, en vez de los del navegador.
 *
 * Se usa como una promesa, así el código se lee igual que antes:
 *
 *   const { confirmar, avisar, dialogo } = useDialogo();
 *   if (!await confirmar({ titulo: '…', mensaje: '…' })) return;
 *   …
 *   return (<>{dialogo} … </>);
 */
export function useDialogo() {
  const [opciones, setOpciones] = useState(null);
  const resolver = useRef(null);

  const abrir = useCallback((opts) => new Promise((resolve) => {
    resolver.current = resolve;
    setOpciones(opts || {});
  }), []);

  const cerrar = useCallback((valor) => {
    const r = resolver.current;
    resolver.current = null;
    setOpciones(null);
    if (r) r(valor);
  }, []);

  const confirmar = useCallback((opts) => abrir(opts), [abrir]);
  const avisar = useCallback((opts) => abrir({ ...opts, soloAceptar: true }), [abrir]);

  const dialogo = opciones ? <Dialogo {...opciones} onCerrar={cerrar} /> : null;
  return { confirmar, avisar, dialogo };
}

function Dialogo({
  titulo,
  mensaje,
  detalle,
  items,
  textoOk = 'Confirmar',
  textoCancelar = 'Cancelar',
  soloAceptar = false,
  tono = 'accent',      // 'accent' | 'peligro'
  onCerrar,
}) {
  const refOk = useRef(null);

  useEffect(() => {
    if (refOk.current) refOk.current.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onCerrar(false); }
      if (e.key === 'Enter') { e.preventDefault(); onCerrar(true); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onCerrar]);

  return (
    <div
      className="dlg-overlay"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(false); }}
    >
      <div className={'dlg dlg-' + tono} role="alertdialog" aria-modal="true" aria-label={titulo}>
        <div className="dlg-head">
          <h3>{titulo}</h3>
          <button className="dlg-x" onClick={() => onCerrar(false)} aria-label="Cerrar">
            <IconX size={16} />
          </button>
        </div>

        <div className="dlg-cuerpo">
          {mensaje && <p className="dlg-msg">{mensaje}</p>}

          {items && items.length > 0 && (
            <ul className="dlg-items">
              {items.slice(0, 8).map((t, i) => <li key={i}>{t}</li>)}
              {items.length > 8 && <li className="muted">…y {items.length - 8} más</li>}
            </ul>
          )}

          {detalle && <p className="dlg-detalle">{detalle}</p>}
        </div>

        <div className="dlg-pie">
          {!soloAceptar && (
            <button className="btn ghost" onClick={() => onCerrar(false)}>{textoCancelar}</button>
          )}
          <button ref={refOk} className="btn primary" onClick={() => onCerrar(true)}>
            {soloAceptar ? 'Entendido' : textoOk}
          </button>
        </div>
      </div>
    </div>
  );
}
