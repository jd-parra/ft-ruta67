import type { Usuario } from "./authV3";
import type { TramoEnVivo, TramoGuardado } from "./lineas";

/** Un tramo guardado en `GET /inicio`, con cuántas unidades van en ruta ahora (contrato §8.2). */
export interface GuardadoInicio {
  tramo: TramoGuardado;
  enRuta: number;
}

/** `GET /inicio` (§8.2): `abierto` es el primero de los guardados, o null si no hay ninguno. */
export interface Inicio {
  usuario: Usuario;
  guardados: GuardadoInicio[];
  abierto: TramoEnVivo | null;
}
