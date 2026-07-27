import { useState } from 'react';

// Gráfico de dona (parte-de-todo). El total va al centro; el tooltip da el dato
// exacto al pasar el cursor y la leyenda lleva los valores, para no depender del ángulo.
// data: [{ label, valor, color }]
export default function Donut({ data, unidad = '', size = 172, grosor = 30, onSegmento }) {
  const clicable = typeof onSegmento === 'function';
  const [hover, setHover] = useState(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  const items = (data || []).filter((d) => d.valor > 0);
  const total = items.reduce((s, d) => s + d.valor, 0);
  const R = size / 2;
  const rMid = R - grosor / 2;
  const C = 2 * Math.PI * rMid;
  const pct = (v) => {
    const p = total ? (v / total) * 100 : 0;
    return (p >= 10 ? Math.round(p) : Math.round(p * 10) / 10) + '%';
  };

  let offset = 0;
  const segmentos = items.map((d, i) => {
    const len = (d.valor / total) * C;
    const seg = { ...d, i, len, offset, pct: pct(d.valor) };
    offset += len;
    return seg;
  });

  const activo = hover !== null ? segmentos[hover] : null;

  return (
    <div className="donut-wrap">
      <div
        className="donut"
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setPos({ x: e.clientX - r.left, y: e.clientY - r.top });
        }}
        onMouseLeave={() => setHover(null)}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
          aria-label={`Distribución: ${items.map((d) => `${d.label} ${d.valor}`).join(', ')}`}>
          {total === 0 ? (
            <circle cx={R} cy={R} r={rMid} fill="none" stroke="var(--track)" strokeWidth={grosor} />
          ) : (
            segmentos.map((s) => (
              <circle
                key={s.label}
                cx={R} cy={R} r={rMid}
                fill="none"
                stroke={s.color}
                strokeWidth={hover === s.i ? grosor + 5 : grosor}
                strokeDasharray={`${Math.max(s.len - 2, 0.6)} ${C - s.len + 2}`}
                strokeDashoffset={-s.offset}
                transform={`rotate(-90 ${R} ${R})`}
                onMouseEnter={() => setHover(s.i)}
                onClick={() => clicable && onSegmento(s.label)}
                style={{ transition: 'stroke-width .12s', cursor: clicable ? 'pointer' : 'default' }}
              />
            ))
          )}
        </svg>

        <div className="donut-centro">
          <span className="donut-total">{activo ? activo.valor : total}</span>
          <span className="donut-unidad">{activo ? activo.pct : unidad}</span>
        </div>

        {activo && (
          <div className="donut-tip" style={{ left: pos.x, top: pos.y }}>
            <span className="donut-tip-t"><i style={{ background: activo.color }} />{activo.label}</span>
            <span className="donut-tip-v">{activo.valor} {unidad} · {activo.pct} del total</span>
            {clicable && <span className="donut-tip-c">Clic para ver el listado</span>}
          </div>
        )}
      </div>

      <ul className="donut-leyenda">
        {items.map((d, i) => (
          <li
            key={d.label}
            className={(hover === i ? 'on' : '') + (clicable ? ' clicable' : '')}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onClick={() => clicable && onSegmento(d.label)}
            title={clicable ? `Ver los ${d.valor} · ${d.label}` : d.label}
          >
            <i style={{ background: d.color }} />
            <span className="donut-lab" title={d.label}>{d.label}</span>
            <b>{d.valor}</b>
            <span className="donut-pct">{pct(d.valor)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
