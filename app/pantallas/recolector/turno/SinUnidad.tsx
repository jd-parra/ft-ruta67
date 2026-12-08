import { Boton } from "@componentes/atoms/Boton";
import { EstadoVacio } from "@componentes/molecules/EstadoVacio";

/** `409 SIN_UNIDAD` en GET /turno (§8.5): espera a que el admin de la línea le asigne una unidad. */
export function SinUnidad({ onReintentar, cargando }: { onReintentar: () => void; cargando?: boolean }) {
  return (
    <EstadoVacio
      icono="bus-outline"
      titulo="Sin unidad asignada"
      mensaje="Todavía no tienes una unidad asignada. Pídesela al administrador de tu línea."
    >
      <Boton titulo="Reintentar" secundario icono="refresh" cargando={cargando} onPress={onReintentar} />
    </EstadoVacio>
  );
}
