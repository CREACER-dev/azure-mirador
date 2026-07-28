import { descargarExcel } from '../lib/excel.js';
import { IconDescarga } from './Icons.jsx';

/**
 * Botón para bajar una tabla a Excel.
 * `hojas` puede ser una función: así los datos se arman solo al pulsar, no en
 * cada render.
 */
export default function BotonExcel({ nombre, hojas, texto = 'Excel', disabled, titulo }) {
  const bajar = () => {
    const hs = typeof hojas === 'function' ? hojas() : hojas;
    if (!hs || !hs.length) return;
    descargarExcel(nombre, hs);
  };
  return (
    <button
      className="btn ghost sm btn-excel"
      onClick={bajar}
      disabled={disabled}
      title={titulo || 'Descargar en Excel (.xlsx)'}
    >
      <IconDescarga />{texto}
    </button>
  );
}

/**
 * Convierte las columnas de una tabla en filas exportables.
 * Cada columna puede traer `exportar(fila)`; si no, se omite del Excel.
 */
export function filasDe(columnas, filas, incluirId = true) {
  const cols = columnas.filter((c) => typeof c.exportar === 'function');
  return {
    columnas: (incluirId ? [{ label: 'ID', ancho: 11 }] : [])
      .concat(cols.map((c) => ({ label: c.label, ancho: c.anchoExcel || 26 }))),
    filas: filas.map((f) => (incluirId ? [f.id] : []).concat(cols.map((c) => c.exportar(f)))),
  };
}
