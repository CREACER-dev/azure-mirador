// Estado QA calculado: color por estado (el rótulo siempre acompaña al color).
// El orden de las claves es el orden semántico usado en toda la app
// (de "listo" a "problemático", y al final lo que no se ha ejecutado).
export const COLOR_QA = {
  'Ok': '#0ca30c',
  'En progreso': '#2a78d6',
  'Bug pendiente': '#d99a00',
  'Con fallos': '#eb6834',
  'CP con Bug': '#e0622f',
  'Bloqueada': '#d03b3b',
  'Pendiente': '#8a94a6',
  'Sin CP': '#b6bac0',
};

export const ORDEN_QA = Object.keys(COLOR_QA);
export const colorEstadoQa = (estado) => COLOR_QA[estado] || 'var(--muted)';

// info: undefined = cargando, null = sin dato, objeto = { estado, casos, bugs }
export default function QaChip({ info }) {
  if (info === undefined) return <span className="qa qa-muted"><i className="qa-dot" />…</span>;
  if (info === null) return <span className="qa qa-muted"><i className="qa-dot" />—</span>;
  const c = info.casos, b = info.bugs;
  const tip =
    `${c.total} caso(s): ${c.passed} passed · ${c.failed} failed · ${c.blocked} blocked · ${c.none} sin ejecutar` +
    `\n${b.total} bug(s), ${b.abiertos} abierto(s)`;
  return (
    <span className="qa" style={{ '--qc': colorEstadoQa(info.estado) }} title={tip}>
      <i className="qa-dot" />{info.estado}
    </span>
  );
}
