// Color semántico del estado de un Bug. El rótulo siempre acompaña al color,
// así que el color nunca carga el significado por sí solo.
// Las palabras de "cerrado"/"removido" vienen de la configuración del servidor,
// para que funcione igual si el proyecto usa estados en inglés u otros nombres.
let CERRADOS = ['cerrado', 'closed', 'done', 'completado', 'completed'];
let REMOVIDOS = ['removido', 'removed', 'eliminado', 'descartado', 'cut'];
export const setEstadosConfig = (c) => {
  if (c && Array.isArray(c.cerrados) && c.cerrados.length) CERRADOS = c.cerrados;
  if (c && Array.isArray(c.removidos) && c.removidos.length) REMOVIDOS = c.removidos;
};
const incluye = (lista, e) => lista.some((x) => e.includes(String(x).toLowerCase()));

export function colorEstadoBug(estado) {
  const e = (estado || '').toLowerCase();
  if (incluye(REMOVIDOS, e)) return 'var(--muted)';
  if (incluye(CERRADOS, e)) return 'var(--ok)';
  if (/nuevo|new|devuelto|reopen|reabierto/.test(e)) return 'var(--err)';
  if (/resuelto|resolved|fixed/.test(e)) return 'var(--warn)';
  if (/desarrollo|progress|activo|active/.test(e)) return 'var(--series-1)';
  return 'var(--series-7)';
}

// ¿El bug ya no está abierto? (cerrado o removido)
export const bugCerrado = (estado) => {
  const e = (estado || '').toLowerCase();
  return incluye(CERRADOS, e) || incluye(REMOVIDOS, e);
};

export default function EstadoBug({ estado }) {
  if (!estado) return <span className="muted">—</span>;
  return (
    <span className="estado con-color" style={{ '--cc': colorEstadoBug(estado) }}>
      <i className="chip-dot" />{estado}
    </span>
  );
}
