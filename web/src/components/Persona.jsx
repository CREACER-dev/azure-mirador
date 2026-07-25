// Identidad visual de las personas: color estable por persona (NO por ranking),
// para que nadie cambie de color cuando cambian los conteos o los filtros.
const SERIES = [
  'var(--series-1)', 'var(--series-3)', 'var(--series-7)', 'var(--series-2)',
  'var(--series-5)', 'var(--series-4)', 'var(--series-6)', 'var(--series-8)',
];

export const iniciales = (nombre) =>
  (nombre || '?').split(' ').filter(Boolean).slice(0, 2).map((s) => s[0]).join('').toUpperCase();

export const nombreCorto = (nombre) => (nombre || '').split(' ').slice(0, 2).join(' ');

// Devuelve una función nombre → color. El orden alfabético fija el slot de cada
// persona; si aparece alguien fuera de la lista, cae en un color determinista.
export function paletaPersonas(nombres) {
  const orden = [...new Set((nombres || []).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const map = {};
  orden.forEach((n, i) => { map[n] = SERIES[i % SERIES.length]; });
  return (nombre) => {
    if (!nombre) return 'var(--muted)';
    if (map[nombre]) return map[nombre];
    let h = 0;
    for (let i = 0; i < nombre.length; i++) h = (h * 31 + nombre.charCodeAt(i)) >>> 0;
    return SERIES[h % SERIES.length];
  };
}

export default function Persona({ nombre, color, corto }) {
  if (!nombre) return <span className="muted">Sin asignar</span>;
  return (
    <span className="assignee">
      <span className="avatar" style={{ background: color }}>{iniciales(nombre)}</span>
      {corto ? nombreCorto(nombre) : nombre}
    </span>
  );
}
