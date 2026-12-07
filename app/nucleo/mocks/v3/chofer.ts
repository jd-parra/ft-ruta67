import type { Permisos } from "../../types/authV3";
import type { EstadoTurno } from "../../types/chofer";
import type { Unidad } from "../../types/lineas";
import { idMock } from "./lineas";

export const UNIDAD_MOCK: Unidad = { id: idMock(102), codigo: 102, placa: "AC456EF", lineaCodigo: 3 };
export const PERMISOS_MOCK: Permisos = { cerrarJornada: true, editarParadas: false };

export function turnoMock(abierto: boolean): EstadoTurno {
  const unidad = { ...UNIDAD_MOCK };
  return {
    unidad,
    permisos: { ...PERMISOS_MOCK },
    turno: abierto ? {
      id: idMock(201), unidad, tramoCodigo: 1, sentido: "ida", estado: "en_ruta",
      salidaEstimadaEn: null, iniciadoEn: new Date().toISOString(),
    } : null,
  };
}

export const SIN_UNIDAD_MOCK = {
  response: {
    status: 409,
    data: { error: { codigo: "SIN_UNIDAD", mensaje: "Todavía no tienes una unidad asignada." } },
  },
};
