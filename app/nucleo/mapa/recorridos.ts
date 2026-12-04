import type { Parada, Recorrido, TrazoRuta } from "@nucleo/types/mapa";
import type { Linea, Tramo } from "@nucleo/types/paquete";

/**
 * Los recorridos de un tramo que hay que dibujar (contrato v3 §3.1):
 * - con `recorridos`: la ida y, si la vuelta es distinta, también la vuelta;
 * - sin `recorridos` (backend v2): el `trazo` único, como ida.
 * Si la vuelta es igual a la ida se dibuja uno solo.
 */
export function recorridosVisibles(tramo: Tramo): Recorrido[] {
  if (tramo.recorridos) {
    const { ida, vuelta } = tramo.recorridos;
    return tramo.vueltaIgualIda === false ? [ida, vuelta] : [ida];
  }
  return [{ sentido: "ida", desde: "", hasta: "", trazo: tramo.trazo ?? null, paradas: tramo.paradas ?? [] }];
}

/** Trazos de los tramos de una línea, con el color del tramo (o de la línea) y "hacia …". */
export function trazosDeLinea(linea: Linea): TrazoRuta[] {
  return linea.tramos.flatMap((t) =>
    recorridosVisibles(t)
      .filter((r): r is Recorrido & { trazo: [number, number][] } => (r.trazo?.length ?? 0) > 1)
      .map((r) => ({
        lineaNombre: linea.nombre,
        tramoNombre: t.nombre,
        tarifa: t.tarifaCompleta,
        trazo: r.trazo,
        color: t.color ?? linea.color,
        sentido: r.sentido,
        hacia: r.hasta || undefined,
      }))
  );
}

/**
 * Paradas de los tramos de una línea. Si la vuelta es igual a la ida, solo las de la ida:
 * las de vuelta están en los mismos puntos y se dibujarían encima.
 * Las provisionales y suspensiones se ponen por sentido (un accidente afecta un lado de la vía): las de la vuelta
 * sí se agregan, y una suspendida queda encima de la fija de la ida en el mismo punto.
 */
export function paradasDeLinea(linea: Linea): Parada[] {
  const vistas = new Set<string>();
  const salida: Parada[] = [];
  for (const t of linea.tramos) {
    const recorridos = recorridosVisibles(t);
    if (t.recorridos && t.vueltaIgualIda !== false) {
      recorridos.push({ ...t.recorridos.vuelta, paradas: t.recorridos.vuelta.paradas.filter((p) => p.tipo === "provisional" || p.suspendida) });
    }
    for (const p of recorridos.flatMap((r) => r.paradas)) {
      // Dos tramos de la misma línea suelen compartir paradas (mismo id).
      if (vistas.has(p.id)) continue;
      vistas.add(p.id);
      salida.push(p);
    }
  }
  return salida;
}
