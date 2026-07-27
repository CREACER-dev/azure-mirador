import { useRef, useState } from 'react';
import { useAncho, techo, diaMes as dm, fechaLarga, PAD } from '../lib/chart.js';

// Serie temporal apilada: la altura de cada barra es el total del día y los
// segmentos muestran quién aportó. Un solo gráfico responde "¿cuántas?" y
// "¿de quién?" sin repetir la información en dos sitios.
// fechas: ['YYYY-MM-DD', …]  ·  personas: [{ nombre, valores:[…], total }]
export default function BarrasApiladas({ fechas, personas, colorPersona, alto = 280, unidad = '', onSegmento }) {
  const clicable = typeof onSegmento === 'function';
  const ref = useRef(null);
  const ancho = useAncho(ref);
  const [hover, setHover] = useState(null);
  const [foco, setFoco] = useState(null); // persona resaltada desde la leyenda

  const n = (fechas || []).length;
  const P = PAD;
  const W = Math.max(ancho, 320);
  const plotW = W - P.l - P.r;
  const plotH = alto - P.t - P.b;

  if (!n || !personas || !personas.length) {
    return <div ref={ref} className="muted empty">Sin datos en el periodo.</div>;
  }

  const series = personas.map((p) => ({ ...p, color: colorPersona(p.nombre) }));
  const totales = fechas.map((_, i) => series.reduce((s, p) => s + (p.valores[i] || 0), 0));
  const yMax = techo(Math.max(1, ...totales));

  const banda = plotW / n;
  const barW = Math.max(3, Math.min(banda - 3, 26));
  const x = (i) => P.l + banda * i + banda / 2;
  const y = (v) => P.t + plotH - (v / yMax) * plotH;

  const ticksY = [...new Set([0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(yMax * f)))];
  const pasoX = Math.max(1, Math.ceil(n / 7));

  const delDia = hover !== null
    ? series.map((p) => ({ ...p, valor: p.valores[hover] || 0 })).filter((p) => p.valor > 0).sort((a, b) => b.valor - a.valor)
    : [];

  return (
    <div className="lt" ref={ref}>
      {ancho > 0 && (
        <svg
          width={W} height={alto} viewBox={`0 0 ${W} ${alto}`} role="img"
          aria-label={`${unidad} por día y persona: ${series.map((p) => `${p.nombre} ${p.total}`).join(', ')}`}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const i = Math.floor((e.clientX - r.left - P.l) / banda);
            setHover(Math.min(n - 1, Math.max(0, i)));
          }}
          onMouseLeave={() => setHover(null)}
        >
          {ticksY.map((t) => (
            <g key={t}>
              <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth="1" />
              <text x={P.l - 8} y={y(t) + 4} textAnchor="end" className="lt-tick">{t}</text>
            </g>
          ))}

          {fechas.map((f, i) => (i % pasoX === 0 || i === n - 1 ? (
            <text key={f} x={x(i)} y={alto - 9} textAnchor="middle" className="lt-tick">{dm(f)}</text>
          ) : null))}

          {/* Franja del día bajo el cursor */}
          {hover !== null && totales[hover] > 0 && (
            <rect x={x(hover) - banda / 2} y={P.t} width={banda} height={plotH}
              fill="var(--accent)" opacity="0.07" />
          )}

          {/* Barras apiladas: se dibuja de abajo hacia arriba */}
          {fechas.map((f, i) => {
            if (!totales[i]) return null;
            let acumulado = 0;
            return (
              <g key={f}>
                {series.map((p) => {
                  const v = p.valores[i] || 0;
                  if (!v) return null;
                  const yTop = y(acumulado + v);
                  const h = y(acumulado) - yTop;
                  acumulado += v;
                  return (
                    <rect
                      key={p.nombre}
                      x={x(i) - barW / 2} y={yTop} width={barW} height={Math.max(h - 2, 1)}
                      rx="2"
                      fill={p.color}
                      opacity={foco && foco !== p.nombre ? 0.15 : (hover !== null && hover !== i ? 0.55 : 1)}
                      onClick={() => clicable && onSegmento(f, p.nombre)}
                      style={{ transition: 'opacity .12s', cursor: clicable ? 'pointer' : 'default' }}
                    />
                  );
                })}
                {/* Total encima de la barra del día señalado */}
                {hover === i && (
                  <text x={x(i)} y={y(totales[i]) - 6} textAnchor="middle" className="lt-total">{totales[i]}</text>
                )}
              </g>
            );
          })}
        </svg>
      )}

      {hover !== null && (
        <div className="lt-tip" style={{ left: Math.min(Math.max(x(hover), 100), W - 100), top: P.t }}>
          <span className="lt-tip-f">{fechaLarga(fechas[hover])}</span>
          <span className="lt-tip-v">
            {totales[hover]} {totales[hover] === 1 ? unidad.replace(/s$/, '') : unidad}
          </span>
          {delDia.map((p) => (
            <span key={p.nombre} className="lt-tip-p">
              <i style={{ background: p.color }} />
              <span className="lt-tip-n">{p.nombre}</span>
              <b>{p.valor}</b>
            </span>
          ))}
          {clicable && delDia.length > 0 && (
            <span className="donut-tip-c">Clic en un color para ver el listado</span>
          )}
        </div>
      )}

      <ul className="lt-leyenda">
        {series.map((p) => (
          <li
            key={p.nombre}
            className={foco === p.nombre ? 'on' : ''}
            onMouseEnter={() => setFoco(p.nombre)}
            onMouseLeave={() => setFoco(null)}
          >
            <span className="lt-cuadro" style={{ background: p.color }} />
            <span className="lt-leyenda-n" title={p.nombre}>{p.nombre}</span>
            <b>{p.total}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
