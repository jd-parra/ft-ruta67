import type { Linea, Recorrido, Sentido, Tramo } from "../types/lineas";
import type { Parada, Punto, TrazoRuta } from "../types/mapa";

export interface ExtremoRuta extends Punto {
  tipo: "salida" | "llegada";
  nombre: string;
}

const sentidos: Sentido[] = ["ida", "vuelta"];

export function recorridoComoTexto(tramo: Tramo, sentido: Sentido = "ida") {
  const recorrido = tramo.recorridos[sentido];
  const desde = recorrido.desde.trim();
  const hasta = recorrido.hasta.trim();
  if (desde && hasta) return `${desde} → ${hasta}`;
  if (hasta) return `Hacia ${hasta}`;
  return desde ? `Desde ${desde}` : "";
}

export function opcionesDelRecorrido(tramo: Tramo | null) {
  if (!tramo) return [];
  return sentidos.map((valor) => {
    const destino = tramo.recorridos[valor].hasta.trim();
    return {
      valor,
      texto: destino ? recorridoComoTexto(tramo, valor) : "Destino no especificado",
    };
  });
}

export function nombresDelTramo(tramo: Tramo, sentido: Sentido = "ida") {
  const recorrido = tramo.recorridos[sentido];
  return {
    origen: recorrido.desde?.trim() || "",
    destino: recorrido.hasta?.trim() || "",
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
  const { origen, destino } = nombresDelTramo(tramo, sentido ?? "ida");
  const actual = sentido === "vuelta" ? vuelta : ida;

  // El fixture de integración 61001/1 tiene coordenadas esquemáticas.
  // Sirven para localizar sus extremos. Retirar esta excepción cuando se cargue su recorrido real.
  const esFixture = esTrazoEsquematico(linea.codigo, tramo.codigo);
  const recorridos = sentido ? [actual] : tramo.vueltaIgualIda ? [ida] : [ida, vuelta];
  for (const r of recorridos) {
    if (!esFixture && r.trazo && r.trazo.length > 1) {
      trazos.push({
        lineaNombre: linea.nombre, tramoNombre: tramo.nombre, tarifa: tramo.tarifaCompleta, trazo: r.trazo,
        color: tramo.color ?? linea.color, sentido: sentido ?? (tramo.vueltaIgualIda ? "ida" : r.sentido),
        hacia: (sentido ? destino : r.hasta) || undefined,
      });
    }
  }

  const salida = puntoDeParada(origen, actual) ?? actual.trazo?.[0];
  const llegada = puntoDeParada(destino, actual) ?? (actual.trazo && actual.trazo.length > 1 ? actual.trazo.at(-1) : undefined);
  if (origen && salida) extremos.push({ tipo: "salida", nombre: origen, lat: salida[0], lng: salida[1] });
  if (destino && llegada) extremos.push({ tipo: "llegada", nombre: destino, lat: llegada[0], lng: llegada[1] });

  const deVuelta = tramo.vueltaIgualIda ? vuelta.paradas.filter((p) => p.tipo === "provisional" || p.suspendida) : vuelta.paradas;
  const vistas = new Set<string>();
  const paradasDelSentido = actual.paradas;
  for (const parada of sentido ? paradasDelSentido : [...ida.paradas, ...deVuelta]) {
    if (!vistas.has(parada.id)) paradas.push(parada);
    vistas.add(parada.id);
  }
  return { extremos, trazos, paradas };
}
