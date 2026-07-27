// Panel de resumen compacto: cifra grande + barra de proporción + filas de chips.
// Sirve tanto de cabecera filtrable (Bugs, Historias) como de medidor de avance.
export default function Panel({ titulo, valor, sub, sub2, segmentos, children }) {
  const total = (segmentos || []).reduce((s, x) => s + x.valor, 0) || 1;
  return (
    <section className="panel">
      {titulo && <h2 className="panel-titulo">{titulo}</h2>}

      <div className="panel-fila">
        <div className="panel-hero">
          <div className="panel-total">{valor}</div>
          <div className="panel-sub">
            {sub}
            {sub2 ? <span className="panel-abiertos">{sub2}</span> : null}
          </div>
        </div>

        <div className="panel-body">
          {segmentos && segmentos.length ? (
            <div className="stack" role="img" aria-label="Distribución">
              {segmentos.map((s) => (
                <span key={s.label} className="stack-seg" title={`${s.label}: ${s.valor}`}
                  style={{ width: (s.valor / total) * 100 + '%', background: s.color }} />
              ))}
            </div>
          ) : null}
          {children}
        </div>
      </div>
    </section>
  );
}
