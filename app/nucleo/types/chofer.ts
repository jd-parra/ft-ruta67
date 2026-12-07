import type { Permisos } from "./authV3";
import type { Sentido, Unidad } from "./lineas";

export interface Turno {
  id: string;
  unidad: Unidad;
  tramoCodigo: number;
  sentido: Sentido;
  estado: "en_parada" | "en_ruta";
  salidaEstimadaEn: string | null;
  iniciadoEn: string;
}

export interface EstadoTurno {
  turno: Turno | null;
  unidad: Unidad;
  permisos: Permisos;
}
