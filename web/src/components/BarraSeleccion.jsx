// Barra que aparece cuando hay elementos marcados. Los controles concretos
// (cambiar estado, reasignar…) los pone cada vista como children.
export default function BarraSeleccion({ sel, busy, etiqueta, onLimpiar, nota, children }) {
  if (!sel.n) return null;
  const uno = sel.n === 1;
  return (
    <div className="bulk">
      <span className="bulk-n">
        {sel.n} {uno ? etiqueta.singular : etiqueta.plural}
      </span>

      {sel.ocultos > 0 && (
        <span className="bulk-aviso" title="Los filtros actuales esconden parte de la selección">
          ⚠ {sel.ocultos} no visible{sel.ocultos === 1 ? '' : 's'}
        </span>
      )}

      {children}

      <button className="btn ghost sm" disabled={busy} onClick={onLimpiar}>
        Limpiar selección
      </button>

      {busy && <span className="bulk-aviso">Aplicando…</span>}
      {nota && <span className="bulk-nota">{nota}</span>}
    </div>
  );
}
