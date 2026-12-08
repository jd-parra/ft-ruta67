import { USE_MOCKS } from "@nucleo/config";
import {
  actualizarTurnoMock,
  aplicarParadasMock,
  crearParadaProvisionalMock,
  empezarTurnoMock,
  enviarUbicacionMock,
  obtenerTurnoMock,
  obtenerTurnoRecolectorMock,
  quitarParadaMock,
  reanudarParadaMock,
  suspenderParadaMock,
  terminarTurnoMock,
  type CambiosTurno,
  type EstadoTurnoRecolector,
  type NuevaParadaProvisional,
} from "@nucleo/mocks/v3/chofer";
import type { EstadoTurno, Turno } from "@nucleo/types/chofer";
import type { Linea, Parada, Sentido, UnidadEnVivo } from "@nucleo/types/lineas";
import { api } from "./client";
import { obtenerLineas } from "./lineasApi";

export type { CambiosTurno, EstadoTurnoRecolector, NuevaParadaProvisional };

// Contrato v3 §8.5: el turno del chofer, su ubicación y las paradas provisionales.
// Con EXPO_PUBLIC_USE_MOCKS=true todo pasa por el backend simulado de `mocks/v3/chofer`.

/** GET /turno. Sin unidad asignada → `409 SIN_UNIDAD`. */
export async function obtenerTurno(): Promise<EstadoTurno> {
  if (USE_MOCKS) return obtenerTurnoMock();
  return (await api.get<EstadoTurno>("/turno")).data;
}

/**
 * GET /turno del recolector (§8.5): el turno de su unidad, solo para ver (`permisos: null`).
 * Sin unidad asignada → `409 SIN_UNIDAD`. Lo demás del turno es del chofer (`403 ROL_INVALIDO`).
 */
export async function obtenerTurnoRecolector(): Promise<EstadoTurnoRecolector> {
  if (USE_MOCKS) return obtenerTurnoRecolectorMock();
  return (await api.get<EstadoTurnoRecolector>("/turno")).data;
}

/**
 * Aplica un `unidad:estado` (§11) al turno que ve el recolector. Otra unidad → sin cambios;
 * fuera de servicio o «terminé por hoy» → sin turno. El evento no trae id ni inicio: se conservan.
 */
export function turnoConUnidadEnVivo(estado: EstadoTurnoRecolector, u: UnidadEnVivo, ahora = Date.now()): EstadoTurnoRecolector {
  if (u.unidadCodigo !== estado.unidad.codigo) return estado;
  if ((u.estado !== "en_ruta" && u.estado !== "en_parada") || u.tramoCodigo == null || u.sentido == null) {
    return { ...estado, turno: null };
  }
  const previo = estado.turno;
  return {
    ...estado,
    turno: {
      id: previo?.id ?? "", unidad: estado.unidad, tramoCodigo: u.tramoCodigo, sentido: u.sentido, estado: u.estado,
      salidaEstimadaEn: u.estado === "en_parada" ? u.salidaEstimadaEn : null,
      iniciadoEn: previo?.iniciadoEn ?? new Date(ahora).toISOString(),
    },
  };
}

/** POST /turno: empieza a trabajar en su unidad. Tramo de otra línea → `422 TRAMO_INVALIDO`. */
export async function empezarTurno(tramoCodigo: number, sentido: Sentido): Promise<Turno> {
  if (USE_MOCKS) return empezarTurnoMock(tramoCodigo, sentido);
  return (await api.post<Turno>("/turno", { tramoCodigo, sentido })).data;
}

/** PUT /turno: tramo, sentido, «en la parada» (con `salidaEnMin`, `null` = sin hora) o «en ruta». */
export async function actualizarTurno(cambios: CambiosTurno): Promise<Turno> {
  if (USE_MOCKS) return actualizarTurnoMock(cambios);
  return (await api.put<Turno>("/turno", cambios)).data;
}

/**
 * DELETE /turno: «Fuera de servicio». Con `finJornada`, «Terminé por hoy»
 * (sin el permiso `cerrarJornada` → `403 SIN_PERMISO`).
 */
export async function terminarTurno(finJornada = false): Promise<void> {
  if (USE_MOCKS) return terminarTurnoMock(finJornada);
  await api.delete("/turno", { params: finJornada ? { finJornada: true } : undefined });
}

/** POST /ubicaciones (cada 30 s mientras hay turno). Sin turno → `409 SIN_TURNO` con `detalle.motivo`. */
export async function enviarUbicacion(lat: number, lng: number): Promise<void> {
  if (USE_MOCKS) return enviarUbicacionMock();
  await api.post("/ubicaciones", { lat, lng });
}

/** La línea de su unidad, con el recorrido y las paradas vigentes de cada tramo (GET /lineas). */
export async function obtenerMiLinea(lineaCodigo: number): Promise<Linea | null> {
  const lineas = await obtenerLineas();
  const vistas = USE_MOCKS ? aplicarParadasMock(lineas) : lineas;
  return vistas.find((l) => l.codigo === lineaCodigo) ?? null;
}

/** POST /lineas/:l/tramos/:t/paradas/provisionales. Sin `despuesDeParadaId`, el backend la ubica sola. */
export async function crearParadaProvisional(lineaCodigo: number, tramoCodigo: number, datos: NuevaParadaProvisional): Promise<Parada> {
  if (USE_MOCKS) return crearParadaProvisionalMock(lineaCodigo, tramoCodigo, datos);
  return (await api.post<Parada>(`/lineas/${lineaCodigo}/tramos/${tramoCodigo}/paradas/provisionales`, datos)).data;
}

/** PUT /paradas/:id/suspension: «Hoy no paro aquí» en una fija. */
export async function suspenderParada(paradaId: string, motivo: string, horas: number): Promise<Parada> {
  if (USE_MOCKS) return suspenderParadaMock(paradaId, motivo, horas);
  return (await api.put<Parada>(`/paradas/${paradaId}/suspension`, { motivo, horas })).data;
}

/** DELETE /paradas/:id/suspension: vuelve a parar en la fija. */
export async function reanudarParada(paradaId: string): Promise<void> {
  if (USE_MOCKS) return reanudarParadaMock(paradaId);
  await api.delete(`/paradas/${paradaId}/suspension`);
}

/** DELETE /paradas/:id: quita una provisional (la quita quien la creó, el admin de la línea o la central). */
export async function quitarParada(paradaId: string): Promise<void> {
  if (USE_MOCKS) return quitarParadaMock(paradaId);
  await api.delete(`/paradas/${paradaId}`);
}
