import { USE_MOCKS } from "@nucleo/config";
import { buscarLugaresMock, destinoMock } from "@nucleo/mocks/v3/destino";
import type { Punto } from "@nucleo/types/mapa";
import type { LugarBuscado, ResultadoDestino } from "@nucleo/types/pasajero";
import { api } from "./client";

// Contrato v3 §8.3 y §9: ¿A dónde vas? La app nunca llama a Nominatim: lo hace el backend (§9.1).

/** GET /lugares/buscar?q=: paradas por nombre y direcciones de Mérida. */
export async function buscarLugares(q: string, confirmada = false): Promise<LugarBuscado[]> {
  if (USE_MOCKS) return buscarLugaresMock(q);
  return (await api.get<LugarBuscado[]>("/lugares/buscar", { params: { q, ...(confirmada && { confirmada }) } })).data;
}

/** GET /destino?lat=&lng=&origenLat=&origenLng= (el origen es opcional: «desde mi ubicación»). */
export async function resolverDestino(destino: Punto, origen: Punto | null = null, signal?: AbortSignal): Promise<ResultadoDestino> {
  if (USE_MOCKS) return destinoMock(destino, origen);
  const params = { lat: destino.lat, lng: destino.lng, ...(origen && { origenLat: origen.lat, origenLng: origen.lng }) };
  return (await api.get<ResultadoDestino>("/destino", { params, signal })).data;
}

export async function buscarRutasAlDestino(destino: Punto, origen: Punto | null, signal?: AbortSignal) {
  const resultado = await resolverDestino(destino, origen, signal);
  if (signal?.aborted || !origen || resultado.exactos.length || resultado.cercanos.length) return { resultado, soloDestino: false };
  return { resultado: await resolverDestino(destino, null, signal), soloDestino: true };
}
