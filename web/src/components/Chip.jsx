// Chip contador clicable: al pulsarlo activa/quita el filtro correspondiente.
export default function Chip({ label, corto, valor, color, activo, avatar, onClick }) {
  return (
    <button
      type="button"
      className={'chip' + (activo ? ' on' : '')}
      style={{ '--cc': color }}
      onClick={onClick}
      title={(activo ? 'Quitar filtro: ' : 'Filtrar por: ') + label}
    >
      {avatar ? <span className="avatar" style={{ background: color }}>{avatar}</span> : <i className="chip-dot" />}
      <span className="chip-label">{corto || label}</span>
      <b>{valor}</b>
    </button>
  );
}
