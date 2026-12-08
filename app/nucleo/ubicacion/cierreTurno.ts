import { codigoDeError, mensajeDeError } from "../api/errores";

// Contrato v3 §5.1 y §11: el backend cierra el turno y avisa con «turno:cerrado» `{ motivo }`.
// Si el aviso no llegó, `409 SIN_TURNO` trae el mismo motivo en `detalle.motivo` (`C:198`).
export const MOTIVOS_CIERRE: Record<string, string> = {
  sin_senal: "Tu turno se cerró porque la unidad estuvo 20 min sin enviar ubicación.",
  unidad_reasignada: "El administrador de tu línea te asignó otra unidad. Empieza el turno de nuevo.",
  eliminado: "Tu turno se cerró: el administrador de tu línea cambió tu cuenta o tu unidad.",
};

export const CIERRE_GENERICO = "Tu turno se cerró. Vuelve a empezarlo para aparecer en el mapa.";

/** Texto para el motivo de `turno:cerrado`. */
export function textoDeMotivo(motivo: string | null | undefined): string {
  return (motivo && MOTIVOS_CIERRE[motivo]) || CIERRE_GENERICO;
}

/** Sin turno abierto: `409 SIN_TURNO` (al mandar ubicación, cambiar el turno o poner paradas). */
export const esSinTurno = (e: unknown) => codigoDeError(e) === "SIN_TURNO";

/**
 * El texto de un `409 SIN_TURNO`: el mismo que con `turno:cerrado` si `detalle.motivo` es conocido;
 * si no, el `mensaje` del backend tal cual.
 */
export function motivoDeSinTurno(e: unknown): string {
  const detalle = (e as { response?: { data?: { error?: { detalle?: { motivo?: unknown } } } } }).response?.data?.error?.detalle;
  const motivo = typeof detalle?.motivo === "string" ? detalle.motivo : null;
  if (motivo && MOTIVOS_CIERRE[motivo]) return MOTIVOS_CIERRE[motivo];
  return mensajeDeError(e, CIERRE_GENERICO);
}
