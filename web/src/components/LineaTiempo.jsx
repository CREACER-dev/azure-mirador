import { useId, useRef, useState } from 'react';
import { useAncho, techo, diaMes as dm, fechaLarga, PAD } from '../lib/chart.js';

// Serie temporal de una sola métrica: línea + área, con crosshair y tooltip.
// serie: [{ fecha:'YYYY-MM-DD', valor, detalle?: [{ label, valor, color }] }]
export default function LineaTiempo({ serie, unidadSingular = '', unidadPlural = '', alto = 250, onPunto }) {
  const clicable = typeof onPunto === 'function';
  const ref = useRef(null);
  const ancho = useAncho(ref);
  const [hover, setHover] = useState(null);
  const gradId = 'lt-area-' + useId().replace(/:/g, ''); // único por instancia

  const n = (serie || []).length;
  const P = PAD;
  const W = Math.max(ancho, 320);
  const plotW = W - P.l - P.r;
  const plotH = alto - P.t - P.b;

  if (!n) return <div ref={ref} className="muted empty">Sin datos en el periodo.</div>;

  const maxV = Math.max(...serie.map((d) => d.valor), 1);
  const yMax = techo(maxV);
  const x = (i) => P.l + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v) => P.t + plotH - (v / yMax) * plotH;

  const linea = serie.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.valor).toFixed(1)}`).join(' ');
  const area = `${linea} L${x(n - 1).toFixed(1)},${y(0).toFixed(1)} L${x(0).toFixed(1)},${y(0).toFixed(1)} Z`;

  const ticksY = [...new Set([0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(yMax * f)))];
  const pasoX = Math.max(1, Math.ceil(n / 7));
  const act = hover !== null ? serie[hover] : null;

  return (
    <div className="lt" ref={ref}>
      {ancho > 0 && (
        <svg
          width={W} height={alto} viewBox={`0 0 ${W} ${alto}`} role="img"
          aria-label={`${unidadPlural} por día, de ${serie[0].fecha} a ${serie[n - 1].fecha}`}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const i = Math.round(((e.clientX - r.left - P.l) / plotW) * (n - 1));
            setHover(Math.min(n - 1, Math.max(0, i)));
          }}
          onMouseLeave={() => setHover(null)}
          onClick={() => {
            if (!clicable || hover === null) return;
            const d = serie[hover];
            if (d && d.valor > 0) onPunto(d.fecha);
          }}
          style={clicable ? { cursor: 'pointer' } : undefined}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.26" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {ticksY.map((t) => (
            <g key={t}>
              <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth="1" />
              <text x={P.l - 8} y={y(t) + 4} textAnchor="end" className="lt-tick">{t}</text>
            </g>
          ))}

          {serie.map((d, i) => (i % pasoX === 0 || i === n - 1 ? (
            <text key={d.fecha} x={x(i)} y={alto - 9} textAnchor="middle" className="lt-tick">{dm(d.fecha)}</text>
          ) : null))}

          <path d={area} fill={`url(#${gradId})`} />
          <path d={linea} fill="none" stroke="var(--accent)" strokeWidth="2"
            strokeLinejoin="round" strokeLinecap="round" />

          {act && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={P.t + plotH}
                stroke="var(--accent)" strokeWidth="1" strokeDasharray="3 3" opacity="0.55" />
              <circle cx={x(hover)} cy={y(act.valor)} r="5" fill="var(--accent)"
                stroke="var(--surface)" strokeWidth="2" />
            </g>
          )}
        </svg>
      )}

      {act && (
        <div className="lt-tip" style={{ left: Math.min(Math.max(x(hover), 90), W - 90), top: y(act.valor) }}>
          <span className="lt-tip-f">{fechaLarga(act.fecha)}</span>
          <span className="lt-tip-v">
            {act.valor} {act.valor === 1 ? unidadSingular : unidadPlural}
          </span>
          {clicable && act.valor > 0 && <span className="donut-tip-c">Clic para ver el listado</span>}
          {act.valor > 0 && act.detalle && act.detalle.length > 0 && (
            <span className="lt-tip-d">
              {act.detalle.map((d, k) => (
                <span key={d.label} style={{ marginLeft: k ? 10 : 0, display: 'inline-flex', alignItems: 'center' }}>
                  <i style={{ background: d.color }} />{d.valor} {d.label}
                </span>
              ))}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
