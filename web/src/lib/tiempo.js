// Formato de duraciones en horas, con la unidad que mejor se lea.
export function duracion(h) {
  if (h == null || !isFinite(h)) return '—';
  if (h < 1) return Math.round(h * 60) + ' min';
  if (h < 48) return (Math.round(h * 10) / 10) + ' h';
  return (Math.round((h / 24) * 10) / 10) + ' d';
}

// '2026-06-12T16:57:25Z' → '12 jun, 4:57 p. m.'
export function fechaHora(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

// Color según lo que tardó: verde rápido, ámbar medio, rojo lento.
export function colorDuracion(h, umbrales = [24, 72]) {
  if (h == null) return 'var(--muted)';
  if (h < umbrales[0]) return 'var(--ok)';
  if (h < umbrales[1]) return 'var(--warn)';
  return 'var(--err)';
}
