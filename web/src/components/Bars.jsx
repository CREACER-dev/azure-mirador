// Gráfico de barras horizontales, single-hue (la identidad la da la etiqueta, no el color).
export default function Bars({ data, color }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="bars">
      {data.map((d, i) => (
        <div className="bar-row" key={i}>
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
