import type { Linea, Recorrido, Sentido, Tramo } from "../types/lineas";
import type { Parada, Punto, TrazoRuta } from "../types/mapa";

export interface ExtremoRuta extends Punto {
  tipo: "salida" | "llegada";
  nombre: string;
}

export const sentidosDelTramo = [{ valor: "ida", texto: "Ida" }, { valor: "vuelta", texto: "Vuelta" }] satisfies { valor: Sentido; texto: string }[];

export function nombresDelTramo(tramo: Tramo, sentido: Sentido = "ida") {
  const { ida, vuelta } = tramo.recorridos;
  const nombres = {
    origen: ida.desde?.trim() || vuelta.hasta?.trim() || "",
    destino: ida.hasta?.trim() || vuelta.desde?.trim() || "",
  };
  return sentido === "ida" ? nombres : {
    origen: vuelta.desde?.trim() || nombres.destino,
    destino: vuelta.hasta?.trim() || nombres.origen,
  };
}

function puntoDeParada(nombre: string, recorrido: Recorrido): [number, number] | undefined {
  if (!nombre) return;
  const parada = recorrido.paradas.find((p) => p.tipo === "fija" && p.nombre.trim().toLowerCase() === nombre.toLowerCase());
  return parada && [parada.lat, parada.lng];
}

export const esTrazoEsquematico = (lineaCodigo: number, tramoCodigo: number) => lineaCodigo === 61001 && tramoCodigo === 1;

export function dibujoDelTramo(linea: Linea | null, tramo: Tramo | null, sentido?: Sentido) {
  const extremos: ExtremoRuta[] = [];
  const trazos: TrazoRuta[] = [];
  const paradas: Parada[] = [];
  if (!linea || !tramo) return { extremos, trazos, paradas };

  const { ida, vuelta } = tramo.recorridos;
  const { origen, destino } = nombresDelTramo(tramo, sentido);
  const actual = sentido === "vuelta" ? vuelta : ida;
  const opuesto = sentido === "vuelta" ? ida : vuelta;

  // El fixture de integración 61001/1 tiene coordenadas esquemáticas.
  // Sirven para localizar sus extremos. Retirar esta excepción cuando se cargue su recorrido real.
  const esFixture = esTrazoEsquematico(linea.codigo, tramo.codigo);
  const recorridoComun = ida.trazo && ida.trazo.length > 1 ? ida : vuelta;
  const recorridos = tramo.vueltaIgualIda ? [recorridoComun] : sentido ? [actual] : [ida, vuelta];
  for (const r of recorridos) {
    if (!esFixture && r.trazo && r.trazo.length > 1) {
      trazos.push({
        lineaNombre: linea.nombre, tramoNombre: tramo.nombre, tarifa: tramo.tarifaCompleta, trazo: r.trazo,
        color: tramo.color ?? linea.color, sentido: sentido ?? (tramo.vueltaIgualIda ? "ida" : r.sentido),
        hacia: (sentido ? destino : r.hasta) || undefined,
      });
    }
  }

  const coincide = (a: string, b: string) => a.trim().length > 0 && a.trim().toLowerCase() === b.trim().toLowerCase();
  const salida = puntoDeParada(origen, actual) ?? actual.trazo?.[0] ?? puntoDeParada(origen, opuesto) ??
    ((tramo.vueltaIgualIda || coincide(origen, opuesto.hasta)) && opuesto.trazo && opuesto.trazo.length > 1 ? opuesto.trazo.at(-1) : undefined);
  const llegada = puntoDeParada(destino, actual) ?? (actual.trazo && actual.trazo.length > 1 ? actual.trazo.at(-1) : undefined) ??
    puntoDeParada(destino, opuesto) ?? (tramo.vueltaIgualIda || coincide(destino, opuesto.desde) ? opuesto.trazo?.[0] : undefined);
  if (salida) extremos.push({ tipo: "salida", nombre: origen, lat: salida[0], lng: salida[1] });
  if (llegada) extremos.push({ tipo: "llegada", nombre: destino, lat: llegada[0], lng: llegada[1] });

  const deVuelta = tramo.vueltaIgualIda ? vuelta.paradas.filter((p) => p.tipo === "provisional" || p.suspendida) : vuelta.paradas;
  const vistas = new Set<string>();
  const paradasDelSentido = sentido && tramo.vueltaIgualIda && !actual.paradas.some((p) => p.tipo === "fija")
    ? [...actual.paradas, ...opuesto.paradas.filter((p) => p.tipo === "fija" && !p.suspendida)]
    : actual.paradas;
  for (const parada of sentido ? paradasDelSentido : [...ida.paradas, ...deVuelta]) {
    if (!vistas.has(parada.id)) paradas.push(parada);
    vistas.add(parada.id);
  }
  return { extremos, trazos, paradas };
}
