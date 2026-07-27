// Gráfico de barras horizontales, single-hue (la identidad la da la etiqueta, no el color).
// Si recibe onBarra, cada fila abre el detalle de ese grupo al pulsarla.
export default function Bars({ data, color, onBarra }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const clicable = typeof onBarra === 'function';
  return (
    <div className="bars">
      {data.map((d, i) => (
        <div
          className={'bar-row' + (clicable ? ' clicable' : '')}
          key={i}
          onClick={() => clicable && onBarra(d.label)}
          title={clicable ? `Ver los ${d.value} · ${d.label}` : d.label}
        >
          <div className="bar-label" title={d.label}>{d.label}</div>
          <div className="bar-track">
            <div
              className="bar-fill"
              style={{ width: (d.value / max) * 100 + '%', background: d.color || color || 'var(--accent)' }}
            />
          </div>
          <div className="bar-value">{d.value}</div>
        </div>
      ))}
    </div>
  );
}
