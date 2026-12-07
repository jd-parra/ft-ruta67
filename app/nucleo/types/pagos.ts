import type { Categoria } from "./auth";
import type { Tramo, Unidad } from "./lineas";

export interface DatosPago {
  banco: string;                   // "0102 - Banco de Venezuela"
  telefono: string;                // 11 dígitos
  documento: string;               // cédula o RIF: "V-12345678"
  titular: string;
}

export interface PagoMovil {
  id: string;
  pasajero: { nombre: string; telefono: string; categoria: Categoria };
  unidadCodigo: number;
  lineaCodigo: number;
  tramoCodigo: number;
  monto: number;
  referencia: string;              // últimos 6 dígitos
  bancoOrigen: string;
  estado: "reportado" | "confirmado" | "rechazado";
  motivoRechazo: string | null;
  creadoEn: string;
  resueltoEn: string | null;
}

export interface CotizacionPago {
  unidad: Unidad;
  tramo: Tramo;
  monto: number;
  datosPago: DatosPago;
}
