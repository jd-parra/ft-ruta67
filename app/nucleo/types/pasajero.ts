import type { Categoria } from "./auth";
import type { Usuario } from "./authV3";
import type { Parada, Sentido, TramoEnVivo, TramoGuardado, UnidadEnVivo } from "./lineas";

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

// ---- ¿A dónde vas? (contrato §8.3 y §9) ----

/** Un resultado de `GET /lugares/buscar?q=`: una parada (sin servicio externo) o una dirección (Nominatim, desde el backend). */
export interface LugarBuscado {
  nombre: string;
  direccion: string;
  lat: number;
  lng: number;
  fuente: "parada" | "mapa";
}

/** Un tramo que lleva al destino en un sentido (§9.2). */
export interface OpcionDestino {
  linea: { codigo: number; nombre: string; color: string };
  tramo: { codigo: number; nombre: string; precios: Record<Categoria, number> };
  sentido: Sentido;                // el sentido que va hacia el destino
  hacia: string;
  bajarseEn: Parada | null;        // la parada más cercana al destino en ese sentido
  distanciaDestinoM: number;       // de esa parada (o del trazo) al destino, a pie
  unidades: UnidadEnVivo[];        // en ruta en ese sentido y que todavía no pasaron por el destino
}

/** `GET /destino?lat=&lng=&origenLat=&origenLng=` (§9.2). */
export interface ResultadoDestino {
  exactos: OpcionDestino[];        // tramos que pasan a menos de 400 m del destino
  cercanos: OpcionDestino[];       // si no hay exactos: los 5 que pasan más cerca, con su distancia
}
