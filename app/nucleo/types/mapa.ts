// GET /mapa/unidades (sección 6.6): unidades con ubicación de los últimos 5 min
export interface UnidadMapa {
  unidadCodigo: number;
  placa: string;
  lineaNombre: string;
  lineaCodigo?: number;
  tramoCodigo?: number | null;
  tramoNombre?: string;
  sentido?: Sentido | null;
  hacia?: string | null;
  estadoTexto?: string;
  lat: number;
  lng: number;
  actualizadoEn: string;
}

// Evento «unidad:ubicacion» (sección 11)
export interface UbicacionUnidad {
  unidadCodigo: number;
  lat: number;
  lng: number;
}

// ---- Contrato v3 §3: recorridos de ida y vuelta y paradas con id ----
export type Sentido = "ida" | "vuelta";

export interface Parada {
  id: string;
  sentido: Sentido;
  /** Posición en el recorrido de ese sentido (NUMERIC: una provisional puede ir en 2.5). */
  orden: number;
  nombre: string;
  lat: number;
  lng: number;
  tipo: "fija" | "provisional";
  /** Solo fijas: hoy no se para aquí. */
  suspendida?: { motivo: string; hasta: string } | null;
  /** Solo provisionales: se vence sola en `hasta`. */
  provisional?: { motivo: string; hasta: string; creadaPor: "chofer" | "recolector" | "admin_linea" | "central" } | null;
}

export interface Recorrido {
  sentido: Sentido;
  desde: string;
  /** La app lo muestra como "hacia …". */
  hasta: string;
  trazo: [number, number][] | null;
  paradas: Parada[];
}

export interface Punto {
  lat: number;
  lng: number;
}

/** Recorrido de un tramo en un sentido, listo para dibujar (MapaUnidades). */
export interface TrazoRuta {
  lineaNombre: string;
  tramoNombre: string;
  /** Pasaje completo según la gaceta, céntimos. */
  tarifa: number;
  trazo: [number, number][];
  /** Color del tramo (v3: lo manda el backend). Por defecto, el morado de la marca. */
  color?: string;
  /** Apariencia contextual o destacada del recorrido en el mapa de pasajeros. */
  enfasis?: "contexto" | "seleccionada";
  /** La vuelta se dibuja punteada y más oscura, para distinguirla de la ida. Sin sentido = ida. */
  sentido?: Sentido;
  /** "Ejido" → el popup dice "hacia Ejido". */
  hacia?: string;
}
