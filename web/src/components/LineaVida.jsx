import { duracion, fechaHora } from '../lib/tiempo.js';

// Recorrido de un bug: cada momento con lo que pasó, quién lo hizo y cuánto
// tardó desde el momento anterior.
// Los hitos que ocurren en el mismo instante (crear + asignar + estado inicial)
// se agrupan: son un solo momento, no tres.
function agrupar(hitos) {
  const grupos = [];
  (hitos || []).forEach((h) => {
    const clave = String(h.cuando || '').slice(0, 16); // hasta el minuto
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.clave === clave) ultimo.eventos.push(h);
    else grupos.push({ clave, cuando: h.cuando, quien: h.quien, eventos: [h] });
  });
  return grupos;
}

const COLOR = (evs) => {
  const t = evs.map((e) => (e.texto || '').toLowerCase()).join(' ');
  if (/creado/.test(t)) return 'var(--series-1)';
  if (/resuelto/.test(t)) return 'var(--ok)';
  if (/cerrado/.test(t)) return 'var(--muted)';
  if (/devuelto/.test(t)) return 'var(--err)';
  if (/desarrollo/.test(t)) return 'var(--warn)';
  return 'var(--series-7)';
};

export default function LineaVida({ hitos, tiempos }) {
  const grupos = agrupar(hitos);
  if (!grupos.length) return <p className="muted empty">Sin historial disponible.</p>;

  return (
    <div className="vida">
      {tiempos && (
        <div className="vida-resumen">
          {[
            ['Espera hasta empezar', tiempos.espera],
            ['Desarrollo', tiempos.desarrollo],
            ['Verificación QA', tiempos.verificacion],
            ['Ciclo completo', tiempos.total],
          ].filter(([, v]) => v != null).map(([t, v]) => (
            <div key={t} className="vida-dato">
              <span className="vida-dato-v">{duracion(v)}</span>
              <span className="vida-dato-t">{t}</span>
            </div>
          ))}
        </div>
      )}

      <ol className="vida-lista">
        {grupos.map((g, i) => {
          const anterior = i > 0 ? grupos[i - 1] : null;
          const transcurrido = anterior
            ? (new Date(g.cuando) - new Date(anterior.cuando)) / 36e5
            : null;
          return (
            <li key={g.clave + i}>
              {transcurrido != null && (
                <span className="vida-tramo">{duracion(transcurrido)}</span>
              )}
              <span className="vida-punto" style={{ background: COLOR(g.eventos) }} />
              <div className="vida-caja">
                <div className="vida-titulo">
                  {g.eventos.map((e, k) => (
                    <span key={k} className={'vida-ev vida-ev-' + e.tipo}>{e.texto}</span>
                  ))}
                </div>
                <div className="vida-meta">
                  {fechaHora(g.cuando)}{g.quien ? ' · ' + g.quien : ''}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
