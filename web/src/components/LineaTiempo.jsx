import { useRef, useState } from 'react';
import { useAncho, techo, diaMes as dm, fechaLarga, PAD } from '../lib/chart.js';

// Serie temporal de una sola métrica: línea + área, con crosshair y tooltip.
// serie: [{ fecha:'YYYY-MM-DD', ejec, passed, noPassed }]
export default function LineaTiempo({ serie, alto = 250 }) {
  const ref = useRef(null);
  const ancho = useAncho(ref);
  const [hover, setHover] = useState(null);

  const n = (serie || []).length;
  const P = PAD;
  const W = Math.max(ancho, 320);
  const plotW = W - P.l - P.r;
  const plotH = alto - P.t - P.b;

  if (!n) return <div ref={ref} className="muted empty">Sin ejecuciones registradas.</div>;

  const maxV = Math.max(...serie.map((d) => d.ejec), 1);
  const yMax = techo(maxV);
  const x = (i) => P.l + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v) => P.t + plotH - (v / yMax) * plotH;

  const linea = serie.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.ejec).toFixed(1)}`).join(' ');
  const area = `${linea} L${x(n - 1).toFixed(1)},${y(0).toFixed(1)} L${x(0).toFixed(1)},${y(0).toFixed(1)} Z`;

  const ticksY = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(yMax * f));
  const pasoX = Math.max(1, Math.ceil(n / 7));
  const act = hover !== null ? serie[hover] : null;

  return (
    <div className="lt" ref={ref}>
      {ancho > 0 && (
        <svg
          width={W} height={alto} viewBox={`0 0 ${W} ${alto}`} role="img"
          aria-label={`Casos de prueba ejecutados por día, ${serie[0].fecha} a ${serie[n - 1].fecha}`}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const mx = e.clientX - r.left;
            const i = Math.round(((mx - P.l) / plotW) * (n - 1));
            setHover(Math.min(n - 1, Math.max(0, i)));
          }}
          onMouseLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id="lt-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.26" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Rejilla + eje Y */}
          {ticksY.map((t) => (
            <g key={t}>
              <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth="1" />
              <text x={P.l - 8} y={y(t) + 4} textAnchor="end" className="lt-tick">{t}</text>
            </g>
          ))}

          {/* Eje X */}
          {serie.map((d, i) => (i % pasoX === 0 || i === n - 1 ? (
            <text key={d.fecha} x={x(i)} y={alto - 9} textAnchor="middle" className="lt-tick">{dm(d.fecha)}</text>
          ) : null))}

          <path d={area} fill="url(#lt-area)" />
          <path d={linea} fill="none" stroke="var(--accent)" strokeWidth="2"
            strokeLinejoin="round" strokeLinecap="round" />

          {/* Crosshair + punto */}
          {act && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={P.t + plotH}
                stroke="var(--accent)" strokeWidth="1" strokeDasharray="3 3" opacity="0.55" />
              <circle cx={x(hover)} cy={y(act.ejec)} r="5" fill="var(--accent)"
                stroke="var(--surface)" strokeWidth="2" />
            </g>
          )}
        </svg>
      )}

      {act && (
        <div
          className="lt-tip"
          style={{ left: Math.min(Math.max(x(hover), 80), W - 80), top: y(act.ejec) }}
        >
          <span className="lt-tip-f">{fechaLarga(act.fecha)}</span>
          <span className="lt-tip-v">{act.ejec} caso{act.ejec === 1 ? '' : 's'} ejecutado{act.ejec === 1 ? '' : 's'}</span>
          {act.ejec > 0 && (
            <span className="lt-tip-d">
              <i style={{ background: 'var(--ok)' }} />{act.passed} passed
              <i style={{ background: 'var(--series-2)', marginLeft: 8 }} />{act.noPassed} no passed
            </span>
          )}
        </div>
      )}
    </div>
  );
}
