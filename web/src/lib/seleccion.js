import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * Selección múltiple sobre una lista ya filtrada.
 *
 * Dos decisiones que van en el hook para que todas las tablas se comporten igual:
 *  · «Seleccionar todo» actúa sobre lo VISIBLE, no sobre el listado completo.
 *  · La selección NO se pierde al cambiar los filtros, pero se informa cuántos
 *    elementos quedaron escondidos, para que nadie escriba a ciegas.
 */
export function useSeleccion(filtrados) {
  const [seleccion, setSeleccion] = useState(() => new Set());
  const refTodos = useRef(null);

  const sel = useMemo(() => {
    const visibles = filtrados.filter((x) => seleccion.has(x.id)).length;
    return {
      n: seleccion.size,
      ids: [...seleccion],
      visibles,
      todos: filtrados.length > 0 && visibles === filtrados.length,
      ocultos: seleccion.size - visibles,
    };
  }, [filtrados, seleccion]);

  // La casilla del encabezado queda «a medias» cuando la selección es parcial.
  useEffect(() => {
    if (refTodos.current) refTodos.current.indeterminate = sel.visibles > 0 && !sel.todos;
  }, [sel.visibles, sel.todos]);

  const alternarUno = (id) => setSeleccion((prev) => {
    const s = new Set(prev);
    if (s.has(id)) s.delete(id); else s.add(id);
    return s;
  });

  const alternarTodos = () => setSeleccion((prev) => {
    const s = new Set(prev);
    filtrados.forEach((x) => (sel.todos ? s.delete(x.id) : s.add(x.id)));
    return s;
  });

  return {
    sel,
    refTodos,
    alternarUno,
    alternarTodos,
    estaSeleccionado: (id) => seleccion.has(id),
    limpiar: () => setSeleccion(new Set()),
    // Tras aplicar: deja marcados solo los que fallaron, para reintentar sin
    // tener que volver a buscarlos.
    dejarSoloFallidos: (errores) => setSeleccion(new Set(errores.map((e) => e.id))),
  };
}

/** «#123 · Título» para cada id, para listar lo afectado en la confirmación. */
export function etiquetasDe(ids, lista) {
  return ids.map((id) => {
    const x = lista.find((y) => y.id === id);
    return '#' + id + (x && x.titulo ? ' · ' + x.titulo : '');
  });
}

/**
 * Mensaje uniforme tras una acción masiva.
 * `r` viene del backend: { total, ok, aplicados, errores }.
 */
export function resumenMasivo(r, accion, unidad, unidadPlural) {
  const nombre = (n) => (n === 1 ? unidad : (unidadPlural || unidad + 's'));
  if (!r.errores.length) {
    return { tipo: 'ok', texto: `✔ ${r.ok} ${nombre(r.ok)} ${accion}.` };
  }
  const detalle = r.errores.slice(0, 3)
    .map((e) => `#${e.id}: ${String(e.error).slice(0, 90)}`)
    .join(' · ');
  return {
    tipo: 'error',
    texto: `⚠ ${r.ok} de ${r.total} ${accion}. Falló(aron) ${r.errores.length} → ${detalle}` +
           (r.errores.length > 3 ? ' …' : ''),
  };
}
