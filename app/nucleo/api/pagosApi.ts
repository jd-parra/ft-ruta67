import { USE_MOCKS } from "@nucleo/config";
import { UNIDAD_MOCK } from "@nucleo/mocks/v3/chofer";
import { tramoEnVivoMock } from "@nucleo/mocks/v3/lineas";
import type { Categoria } from "@nucleo/types/auth";
import type { CotizacionPago } from "@nucleo/types/pagos";
import { api } from "./client";

export async function obtenerCotizacionPago(unidadCodigo: number, categoriaMock: Categoria = "general"): Promise<CotizacionPago> {
  if (!USE_MOCKS) return (await api.get<CotizacionPago>(`/unidades/${unidadCodigo}/pago`)).data;
  if (unidadCodigo !== UNIDAD_MOCK.codigo) {
    throw { response: { status: 422, data: { error: { codigo: "SIN_DATOS_PAGO", mensaje: "Esta unidad todavía no tiene datos de pago móvil." } } } };
  }
  const { tramo } = tramoEnVivoMock(UNIDAD_MOCK.lineaCodigo, 1)!;
  return {
    unidad: { ...UNIDAD_MOCK },
    tramo,
    monto: tramo.precios[categoriaMock],
    datosPago: { banco: "0102 - Banco de Venezuela", telefono: "04140000002", documento: "V-00000000", titular: "Cuenta de prueba" },
  };
}
