import type { Linea, Sentido, UnidadEnVivo } from "../types/lineas";
import type { Punto } from "../types/mapa";
import type { OpcionDestino, ResultadoDestino } from "../types/pasajero";
import { proyectarEnTrazo } from "./geo";
import { claveDe, type EventoTramo } from "./tramoEnVivo";

// ¿A dónde vas? (contrato §9.2): las unidades de cada resultado se mantienen en vivo con los eventos
// de los tramos del resultado (`tramo:escuchar`). Una unidad cuenta si va en el sentido de la opción
// y todavía no pasó por el destino.

/** «Los que tienen unidades en camino primero, luego por distancia al destino» (§9.2). */
export function ordenarOpciones(opciones: OpcionDestino[]): OpcionDestino[] {
  return [...opciones].sort((a, b) => Number(b.unidades.length > 0) - Number(a.unidades.length > 0) || a.distanciaDestinoM - b.distanciaDestinoM);
}

/** Las opciones que se muestran: las exactas o, si no hay, las cercanas. */
export const opcionesDe = (r: ResultadoDestino) => (r.exactos.length ? r.exactos : r.cercanos);

/** Tramos del resultado para `tramo:escuchar` ("linea-tramo"), sin repetir y hasta 20 (§11). */
export function tramosDelResultado(r: ResultadoDestino): string[] {
  return [...new Set(opcionesDe(r).map((o) => claveDe(o.linea.codigo, o.tramo.codigo)))].slice(0, 20);
}

/** El trazo de un tramo en un sentido, desde `GET /lineas`. */
export function trazoDe(lineas: Linea[], lineaCodigo: number, tramoCodigo: number, sentido: Sentido): [number, number][] | null {
  return lineas.find((l) => l.codigo === lineaCodigo)?.tramos.find((t) => t.codigo === tramoCodigo)?.recorridos[sentido].trazo ?? null;
}

/** Va en ese sentido, está en servicio, tiene señal y su posición sobre el trazo queda antes del destino. */
export function vaHaciaDestino(u: UnidadEnVivo, sentido: Sentido, trazo: [number, number][] | null, destino: Punto): boolean {
  if (u.sentido !== sentido || (u.estado !== "en_ruta" && u.estado !== "en_parada") || !u.ubicacion) return false;
  // Sin trazo no se puede saber si ya pasó: se deja.
  if (!trazo || trazo.length < 2) return true;
  return proyectarEnTrazo(u.ubicacion, trazo).avanceM < proyectarEnTrazo(destino, trazo).avanceM;
}

/**
 * Aplica `unidad:ubicacion` o `unidad:estado` a las opciones del resultado: mueve la unidad, la agrega
 * si empezó a ir hacia el destino y la saca si ya pasó, cambió de tramo o de sentido, o dejó el servicio.
 * Devuelve el mismo objeto si nada cambió.
 */
export function aplicarEventoDestino(
  r: ResultadoDestino,
  evento: EventoTramo,
  destino: Punto,
  trazo: (lineaCodigo: number, tramoCodigo: number, sentido: Sentido) => [number, number][] | null,
): ResultadoDestino {
  if (evento.nombre === "tramo:actualizado") return r;
  const d = evento.datos;
  const cambiar = (opciones: OpcionDestino[]) => {
    let cambio = false;
    const nuevas = opciones.map((o) => {
      const previa = o.unidades.find((u) => u.unidadCodigo === d.unidadCodigo);
      const esDeEsta = d.lineaCodigo === o.linea.codigo && d.tramoCodigo === o.tramo.codigo;
      if (!previa && !esDeEsta) return o;
      const unidad: UnidadEnVivo = evento.nombre === "unidad:estado"
        ? { ...evento.datos }
        : {
            ...(previa ?? {
              unidadCodigo: d.unidadCodigo, placa: d.placa, lineaCodigo: d.lineaCodigo, salidaEstimadaEn: null,
              finJornadaHasta: null, chofer: null,
            }),
            tramoCodigo: d.tramoCodigo, sentido: d.sentido, hacia: d.hacia, estado: d.estado,
            ubicacion: { lat: evento.datos.lat, lng: evento.datos.lng, actualizadoEn: evento.datos.actualizadoEn },
          };
      if (unidad.estado !== "en_parada") unidad.salidaEstimadaEn = null;
      const sigue = esDeEsta && vaHaciaDestino(unidad, o.sentido, trazo(o.linea.codigo, o.tramo.codigo, o.sentido), destino);
      if (!sigue && !previa) return o;
      cambio = true;
      const resto = o.unidades.filter((u) => u.unidadCodigo !== d.unidadCodigo);
      return { ...o, unidades: sigue ? [...resto, unidad].sort((a, b) => a.unidadCodigo - b.unidadCodigo) : resto };
    });
    return cambio ? nuevas : opciones;
  };
  const exactos = cambiar(r.exactos);
  const cercanos = cambiar(r.cercanos);
  return exactos === r.exactos && cercanos === r.cercanos ? r : { exactos, cercanos };
}

/** "350 m a pie" · "1,2 km a pie". */
export function textoDistancia(metros: number): string {
  if (metros < 1000) return `${Math.max(10, Math.round(metros / 10) * 10)} m a pie`;
  return `${(metros / 1000).toLocaleString("es-VE", { maximumFractionDigits: 1 })} km a pie`;
}
