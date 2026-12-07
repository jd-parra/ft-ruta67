import type { Categoria } from "./auth";

export type Sentido = "ida" | "vuelta";

export interface Linea {
  id: string;
  codigo: number;                  // 1–65535
  nombre: string;
  tipo: "urbana" | "suburbana";    // decide cómo se calcula el precio (§6)
  color: string;                   // "#6D28D9", para el mapa
  tramos: Tramo[];
}

export interface Tramo {
  id: string;
  codigo: number;                  // único dentro de la línea
  nombre: string;                  // "Centro – Ejido"
  km: number;
  tarifaManual: number | null;     // céntimos; si existe, gana sobre la gaceta (§6)
  tarifaCompleta: number;          // céntimos, la que se aplica hoy (gaceta o manual)
  precios: Record<Categoria, number>;  // lo que paga cada categoría ahora mismo (con recargo si es domingo o feriado)
  color: string;                   // por defecto el de la línea
  vueltaIgualIda: boolean;
  recorridos: { ida: Recorrido; vuelta: Recorrido };
}

export interface Recorrido {
  sentido: Sentido;
  desde: string;                   // "Centro"
  hasta: string;                   // "Ejido": la app lo muestra como "hacia Ejido"
  trazo: [number, number][] | null;  // [lat, lng] en orden de este sentido
  paradas: Parada[];               // en orden de este sentido, fijas y provisionales vigentes
}

export interface Parada {
  id: string;
  sentido: Sentido;
  orden: number;
  nombre: string;
  lat: number;
  lng: number;
  tipo: "fija" | "provisional";
  suspendida: { motivo: string; hasta: string } | null;   // solo fijas: hoy no se para aquí
  provisional: {                                         // solo provisionales
    motivo: string;                // "Accidente en la Av. Las Américas"
    hasta: string;                 // se vence sola
    creadaPor: "chofer" | "admin_linea" | "central";
  } | null;
}

export interface Unidad {
  id: string;
  codigo: number;                  // número visible en la buseta
  placa: string;
  lineaCodigo: number;
}

export type EstadoServicio = "en_parada" | "en_ruta" | "fuera_de_servicio" | "fin_de_jornada";

export interface UnidadEnVivo {
  unidadCodigo: number;
  placa: string;
  lineaCodigo: number;
  tramoCodigo: number | null;
  sentido: Sentido | null;
  hacia: string | null;            // `hasta` del recorrido de su sentido
  estado: EstadoServicio;
  salidaEstimadaEn: string | null; // solo en_parada; null = sin hora definida
  finJornadaHasta: string | null;  // solo fin_de_jornada
  chofer: { nombre: string } | null;
  ubicacion: { lat: number; lng: number; actualizadoEn: string } | null;  // null = sin señal hace > 5 min
}

export interface TramoEnVivo {
  linea: { codigo: number; nombre: string; color: string };
  tramo: Tramo;
  enRuta: number;                  // cuántas unidades en ruta ahora
  enParada: number;
  unidades: UnidadEnVivo[];        // en ruta, luego en parada, luego las que terminaron por hoy
}

export interface TramoGuardado {
  lineaCodigo: number;
  tramoCodigo: number;
  orden: number;                   // el primero es el que abre la app
}
