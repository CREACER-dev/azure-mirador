// Chip contador. Si recibe onClick filtra al pulsarlo; si no, es solo lectura
// (se usa así en los medidores, donde no hay nada que filtrar).
export default function Chip({ label, corto, valor, color, activo, avatar, onClick }) {
  const interactivo = typeof onClick === 'function';
  return (
    <button
      type="button"
      className={'chip' + (activo ? ' on' : '') + (interactivo ? '' : ' chip-fijo')}
      style={{ '--cc': color }}
      onClick={onClick}
      title={interactivo ? (activo ? 'Quitar filtro: ' : 'Filtrar por: ') + label : label}
    >
      {avatar ? <span className="avatar" style={{ background: color }}>{avatar}</span> : <i className="chip-dot" />}
      <span className="chip-label">{corto || label}</span>
      <b>{valor}</b>
    </button>
  );
}
