import { ScrollView, StyleSheet, View } from "react-native";
import { AppText } from "@componentes/atoms/AppText";
import { Chip } from "@componentes/atoms/Chip";
import { Tarjeta } from "@componentes/atoms/Tarjeta";
import { FilaLista } from "@componentes/molecules/FilaLista";
import { colors } from "@nucleo/theme";
import type { Recorrido, Sentido, Tramo, Unidad } from "@nucleo/types/lineas";
import type { TrazoRuta } from "@nucleo/types/mapa";

/** "hacia Ejido" (o "Ida"/"Vuelta" si el tramo no trae recorrido). */
export function textoSentido(tramo: Tramo | null | undefined, sentido: Sentido): string {
  const hasta = tramo?.recorridos?.[sentido]?.hasta;
  return hasta ? `hacia ${hasta}` : sentido === "ida" ? "Ida" : "Vuelta";
}

export const horaCorta = (iso: string) => new Date(iso).toLocaleTimeString("es-VE", { hour: "2-digit", minute: "2-digit" });

/** El recorrido de un sentido, listo para MapaUnidades. */
export function trazoDe(lineaNombre: string, tramo: Tramo, recorrido: Recorrido): TrazoRuta[] {
  if (!recorrido.trazo || recorrido.trazo.length < 2) return [];
  return [{
    lineaNombre, tramoNombre: tramo.nombre, tarifa: tramo.tarifaCompleta, trazo: recorrido.trazo,
    color: tramo.color, sentido: recorrido.sentido, hacia: recorrido.hasta || undefined,
  }];
}

/** La unidad que le asignó el admin de la línea: solo para leer (§13 chofer 1). */
export function TarjetaUnidad({ unidad, lineaNombre }: { unidad: Unidad; lineaNombre?: string }) {
  return (
    <Tarjeta>
      <FilaLista
        icono="bus-outline"
        titulo={`Unidad ${unidad.codigo}`}
        subtitulo={lineaNombre ?? `Línea ${unidad.lineaCodigo}`}
        valor={unidad.placa}
        detalleValor="Placa"
      />
    </Tarjeta>
  );
}

/** Horas de 1 a 12 (paradas provisionales y suspensiones). */
export function SelectorHoras({ valor, onChange }: { valor: number; onChange: (h: number) => void }) {
  return (
    <View style={styles.seccion}>
      <AppText variant="etiqueta">Por cuántas horas</AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fila} keyboardShouldPersistTaps="handled">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
          <Chip key={h} texto={`${h} h`} activo={valor === h} onPress={() => onChange(h)} />
        ))}
      </ScrollView>
    </View>
  );
}

export const styles = StyleSheet.create({
  seccion: { gap: 8 },
  fila: { gap: 8, flexDirection: "row", flexWrap: "wrap" },
  suave: { color: colors.textoSuave },
  error: { color: colors.error },
  mapa: { height: 260, borderRadius: 12, overflow: "hidden" },
});
