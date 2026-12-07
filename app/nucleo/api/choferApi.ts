import { USE_MOCKS } from "@nucleo/config";
import { SIN_UNIDAD_MOCK, turnoMock } from "@nucleo/mocks/v3/chofer";
import type { EstadoTurno } from "@nucleo/types/chofer";
import { api } from "./client";

export { enviarUbicacion } from "./ubicacionesApi";

export async function obtenerTurno(escenario: "disponible" | "abierto" | "sinUnidad" = "disponible"): Promise<EstadoTurno> {
  if (!USE_MOCKS) return (await api.get<EstadoTurno>("/turno")).data;
  if (escenario === "sinUnidad") throw SIN_UNIDAD_MOCK;
  return turnoMock(escenario === "abierto");
}
