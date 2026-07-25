import { useEffect, useState } from 'react';

// Utilidades compartidas por los gráficos de línea.

// Ancho real del contenedor, para dibujar en píxeles exactos (texto nítido).
export function useAncho(ref) {
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setAncho(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return ancho;
}

// Techo "redondo" para el eje Y (1, 2, 2.5 o 5 × potencia de 10).
export function techo(v) {
  if (!Number.isFinite(v) || v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

// '2026-07-24' → '24/07'
export const diaMes = (f) => {
  const p = String(f || '').split('-');
  return p.length === 3 ? `${p[2]}/${p[1]}` : String(f || '');
};

// '2026-07-24' → 'vie, 24 jul'
export const fechaLarga = (f) => {
  const d = new Date(String(f) + 'T12:00:00');
  if (Number.isNaN(d.getTime())) return String(f || '');
  return d.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' });
};

// Márgenes y alto por defecto del área de dibujo.
export const PAD = { t: 14, r: 14, b: 28, l: 42 };
