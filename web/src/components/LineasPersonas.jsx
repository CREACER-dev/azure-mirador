import { useRef, useState } from 'react';
import { useAncho, techo, diaMes as dm, fechaLarga, PAD } from '../lib/chart.js';

// Serie temporal multi-línea: una línea por persona.
// fechas: ['YYYY-MM-DD', …]  ·  personas: [{ nombre, valores:[…], total }]
// Si dos personas comparten color (la paleta tiene 8 slots), la segunda se dibuja
// punteada: el color deja de ser el único distintivo.
const TRAZOS = [null, '6 4', '2 3', '9 3 2 3'];

export default function LineasPersonas({ fechas, personas, colorPersona, alto = 270 }) {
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
    return <div ref={ref} className="muted empty">Nadie registra ejecuciones en el rango.</div>;
  }

  // Color por persona + trazo alternativo si el color se repite.
  const usados = {};
  const series = personas.map((p) => {
    const color = colorPersona(p.nombre);
    const rep = (usados[color] = (usados[color] || 0));
    usados[color] = rep + 1;
    return { ...p, color, dash: TRAZOS[Math.min(rep, TRAZOS.length - 1)] };
  });

  const maxV = Math.max(1, ...series.flatMap((s) => s.valores));
  const yMax = techo(maxV);
  const x = (i) => P.l + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v) => P.t + plotH - (v / yMax) * plotH;
  const path = (vals) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');

  const ticksY = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(yMax * f));
  const pasoX = Math.max(1, Math.ceil(n / 7));

  const delDia = hover !== null
    ? series.map((s) => ({ ...s, valor: s.valores[hover] })).filter((s) => s.valor > 0).sort((a, b) => b.valor - a.valor)
    : [];

  return (
    <div className="lt" ref={ref}>
      {ancho > 0 && (
        <svg
          width={W} height={alto} viewBox={`0 0 ${W} ${alto}`} role="img"
          aria-label={`Casos ejecutados por día y persona: ${series.map((s) => `${s.nombre} ${s.total}`).join(', ')}`}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const i = Math.round(((e.clientX - r.left - P.l) / plotW) * (n - 1));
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

          {hover !== null && (
            <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={P.t + plotH}
              stroke="var(--muted)" strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />
          )}

          {series.map((s) => (
            <path
              key={s.nombre}
              d={path(s.valores)}
              fill="none"
              stroke={s.color}
              strokeWidth={foco === s.nombre ? 3 : 2}
              strokeDasharray={s.dash || undefined}
              strokeLinejoin="round"
              strokeLinecap="round"
              opacity={foco && foco !== s.nombre ? 0.18 : 1}
              style={{ transition: 'opacity .14s, stroke-width .14s' }}
            />
          ))}

          {hover !== null && series.map((s) => (s.valores[hover] > 0 ? (
            <circle key={s.nombre} cx={x(hover)} cy={y(s.valores[hover])} r="4"
              fill={s.color} stroke="var(--surface)" strokeWidth="2"
              opacity={foco && foco !== s.nombre ? 0.18 : 1} />
          ) : null))}
        </svg>
      )}

      {hover !== null && (
        <div className="lt-tip" style={{ left: Math.min(Math.max(x(hover), 100), W - 100), top: P.t }}>
          <span className="lt-tip-f">{fechaLarga(fechas[hover])}</span>
          {delDia.length ? delDia.map((s) => (
            <span key={s.nombre} className="lt-tip-p">
              <i style={{ background: s.color }} />
              <span className="lt-tip-n">{s.nombre}</span>
              <b>{s.valor}</b>
            </span>
          )) : <span className="lt-tip-d">Sin ejecuciones</span>}
        </div>
      )}

      <ul className="lt-leyenda">
        {series.map((s) => (
          <li
            key={s.nombre}
            className={foco === s.nombre ? 'on' : ''}
            onMouseEnter={() => setFoco(s.nombre)}
            onMouseLeave={() => setFoco(null)}
          >
            <svg width="18" height="8" aria-hidden="true">
              <line x1="0" y1="4" x2="18" y2="4" stroke={s.color} strokeWidth="2.5"
                strokeDasharray={s.dash || undefined} strokeLinecap="round" />
            </svg>
            <span className="lt-leyenda-n" title={s.nombre}>{s.nombre}</span>
            <b>{s.total}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
