import type { Categoria } from "../types/auth";
import type { EstadoServicio, Linea, Sentido, Tramo, TramoEnVivo, UnidadEnVivo } from "../types/lineas";
import type { Tabulador } from "../types/paquete";

/** Payload de «unidad:ubicacion» (contrato §11): trae lo necesario para pintar una unidad nueva. */
export interface UbicacionEnVivo {
  unidadCodigo: number;
  placa: string;
  lineaCodigo: number;
  tramoCodigo: number | null;
  sentido: Sentido | null;
  hacia: string | null;
  estado: EstadoServicio;
  lat: number;
  lng: number;
  actualizadoEn: string;
}

export type EventoTramo =
  | { nombre: "unidad:ubicacion"; datos: UbicacionEnVivo }
  | { nombre: "unidad:estado"; datos: UnidadEnVivo }
  | { nombre: "tramo:actualizado"; datos: Tramo };

/** Igual que el backend (§5.1): sin ubicación en 5 min, la unidad sale «sin señal». */
export const SIN_SENAL_MS = 5 * 60_000;

export function gpsReciente(actualizadoEn: string, ahora = Date.now()) {
  const timestamp = Date.parse(actualizadoEn);
  const edad = ahora - timestamp;
  return Number.isFinite(timestamp) && edad >= 0 && edad < SIN_SENAL_MS;
}

export const claveDe = (lineaCodigo: number, tramoCodigo: number) => `${lineaCodigo}-${tramoCodigo}`;

const ORDEN_ESTADO: Record<EstadoServicio, number> = { en_ruta: 0, en_parada: 1, fuera_de_servicio: 2, fin_de_jornada: 3 };

/** En ruta, luego en parada, luego las que terminaron por hoy (§5); dentro de cada grupo, por número. */
function ordenar(unidades: UnidadEnVivo[]): UnidadEnVivo[] {
  return [...unidades].sort((a, b) => ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado] || a.unidadCodigo - b.unidadCodigo);
}

function conUnidades(vivo: TramoEnVivo, unidades: UnidadEnVivo[]): TramoEnVivo {
  const lista = ordenar(unidades);
  return {
    ...vivo,
    unidades: lista,
    enRuta: lista.filter((u) => u.estado === "en_ruta").length,
    enParada: lista.filter((u) => u.estado === "en_parada").length,
  };
}

const esDeEsteTramo = (vivo: TramoEnVivo, u: { lineaCodigo: number; tramoCodigo: number | null }) =>
  u.lineaCodigo === vivo.linea.codigo && u.tramoCodigo === vivo.tramo.codigo;

/**
 * Aplica un evento del socket al tramo abierto. Devuelve el mismo objeto si el evento no le toca
 * (así React no vuelve a pintar).
 */
export function aplicarEvento(vivo: TramoEnVivo, evento: EventoTramo): TramoEnVivo {
  switch (evento.nombre) {
    case "unidad:estado": {
      const u = evento.datos;
      const resto = vivo.unidades.filter((x) => x.unidadCodigo !== u.unidadCodigo);
      // Cambió de tramo o cerró el turno: llega también a la sala del tramo anterior (§11) y sale de la lista.
      if (!esDeEsteTramo(vivo, u) || u.estado === "fuera_de_servicio") {
        return resto.length === vivo.unidades.length ? vivo : conUnidades(vivo, resto);
      }
      return conUnidades(vivo, [...resto, u]);
    }
    case "unidad:ubicacion": {
      const d = evento.datos;
      if (!esDeEsteTramo(vivo, d)) return vivo;
      const previa = vivo.unidades.find((x) => x.unidadCodigo === d.unidadCodigo);
      const ubicacion = { lat: d.lat, lng: d.lng, actualizadoEn: d.actualizadoEn };
      const unidad: UnidadEnVivo = previa
        ? { ...previa, sentido: d.sentido, hacia: d.hacia, estado: d.estado, ubicacion }
        : {
            unidadCodigo: d.unidadCodigo, placa: d.placa, lineaCodigo: d.lineaCodigo, tramoCodigo: d.tramoCodigo,
            sentido: d.sentido, hacia: d.hacia, estado: d.estado, salidaEstimadaEn: null, finJornadaHasta: null,
            chofer: null, ubicacion,
          };
      if (unidad.estado !== "en_parada") unidad.salidaEstimadaEn = null;
      return conUnidades(vivo, [...vivo.unidades.filter((x) => x !== previa), unidad]);
    }
    case "tramo:actualizado":
      return evento.datos.id === vivo.tramo.id ? { ...vivo, tramo: evento.datos } : vivo;
  }
}

/** Para dejar de mostrar la ubicación vieja sin esperar al backend (5 min sin reportar = «sin señal»). */
export const sinSenal = (u: UnidadEnVivo, ahora = Date.now()) =>
  u.estado !== "fin_de_jornada" && (!u.ubicacion || ahora - Date.parse(u.ubicacion.actualizadoEn) > SIN_SENAL_MS);

export type TonoEstado = "ruta" | "parada" | "fin";

/** Texto de la caja de un autobús: «en ruta», «sale en 10 min», «sin hora», «ya no sale hoy». */
export function estadoUnidad(u: UnidadEnVivo, ahora = Date.now()): { texto: string; tono: TonoEstado; sinSenal: boolean } {
  const senal = sinSenal(u, ahora);
  switch (u.estado) {
    case "en_ruta":
      return { texto: "En ruta", tono: "ruta", sinSenal: senal };
    case "en_parada": {
      if (!u.salidaEstimadaEn) return { texto: "En parada · sin hora", tono: "parada", sinSenal: senal };
      const min = Math.ceil((Date.parse(u.salidaEstimadaEn) - ahora) / 60_000);
      return { texto: min > 0 ? `Sale en ${min} min` : "Saliendo", tono: "parada", sinSenal: senal };
    }
    case "fin_de_jornada":
      return { texto: "Ya no sale hoy", tono: "fin", sinSenal: false };
    case "fuera_de_servicio":
      return { texto: "Fuera de servicio", tono: "fin", sinSenal: senal };
  }
}

/** Quién reparte los eventos: el socket real (`escucharTramos`/`dejarTramos`) o el simulador de los mocks. */
export interface FuenteTramos {
  escuchar(claves: string[]): void;
  dejar(claves: string[]): void;
}

/**
 * Un solo tramo escuchado a la vez: al cambiar, primero `tramo:dejar` del anterior y luego
 * `tramo:escuchar` del nuevo. `null` deja de escuchar (pantalla sin foco).
 */
export function crearSuscripcionTramo(fuente: FuenteTramos) {
  let actual: string | null = null;
  return {
    get actual() {
      return actual;
    },
    cambiar(clave: string | null) {
      if (clave === actual) return;
      if (actual) fuente.dejar([actual]);
      actual = clave;
      if (clave) fuente.escuchar([clave]);
    },
  };
}

/** Clave del tramo al que pertenece un evento (para descartar los que llegan tarde de otro tramo). */
export function claveDeEvento(evento: EventoTramo, lineaDelTramo?: number): string | null {
  if (evento.nombre === "tramo:actualizado") return lineaDelTramo == null ? null : claveDe(lineaDelTramo, evento.datos.codigo);
  const { lineaCodigo, tramoCodigo } = evento.datos;
  return tramoCodigo == null ? null : claveDe(lineaCodigo, tramoCodigo);
}

/**
 * Precio de un tramo con otro tabulador (el `proximo`), para el aviso «a partir del X sube a Y» (§6).
 * La tarifa manual gana sobre la gaceta. Sin recargo de domingo: es el precio de un día normal.
 */
export function precioConTabulador(linea: Pick<Linea, "tipo">, tramo: Pick<Tramo, "km" | "tarifaManual">, tab: Tabulador, categoria: Categoria): number {
  const completa = tramo.tarifaManual
    ?? (linea.tipo === "urbana"
      ? tab.urbanoMinimo
      : ([...tab.suburbano].sort((a, b) => a.hastaKm - b.hastaKm).find((r) => tramo.km <= r.hastaKm) ?? tab.suburbano.at(-1))?.monto ?? 0);
  return Math.round(completa * (1 - tab.descuentos[categoria]));
}
