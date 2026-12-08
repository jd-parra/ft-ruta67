import { USE_MOCKS } from "@nucleo/config";
import { guardarTramosMock, obtenerInicioMock, obtenerTramosMock } from "@nucleo/mocks/v3/pasajero";
import type { TramoGuardado } from "@nucleo/types/lineas";
import type { Inicio } from "@nucleo/types/pasajero";
import { api } from "./client";

// Contrato v3 §8.2: los tramos guardados del pasajero y lo que abre Inicio.
// Con EXPO_PUBLIC_USE_MOCKS=true pasa por el backend simulado de `mocks/v3/pasajero`.

/** GET /inicio → `{ usuario, guardados: { tramo, enRuta }[], abierto }`. `abierto` es el primero de los guardados. */
export async function obtenerInicio(): Promise<Inicio> {
  if (USE_MOCKS) return obtenerInicioMock();
  return (await api.get<Inicio>("/inicio")).data;
}

/** GET /me/tramos */
export async function obtenerTramosGuardados(): Promise<TramoGuardado[]> {
  if (USE_MOCKS) return obtenerTramosMock();
  return (await api.get<TramoGuardado[]>("/me/tramos")).data;
}

/** PUT /me/tramos `{ tramos }`: reemplaza la lista (máximo 10; el error del backend se muestra tal cual). */
export async function guardarTramos(tramos: TramoGuardado[]): Promise<TramoGuardado[]> {
  if (USE_MOCKS) return guardarTramosMock(tramos);
  return (await api.put<TramoGuardado[]>("/me/tramos", { tramos })).data;
}
