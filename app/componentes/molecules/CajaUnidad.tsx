import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@componentes/atoms/AppText";
import { estadoUnidad, type TonoEstado } from "@nucleo/mapa/tramoEnVivo";
import { colors, radius, sombra } from "@nucleo/theme";
import type { UnidadEnVivo } from "@nucleo/types/lineas";

interface Props {
  unidad: UnidadEnVivo;
  /** Hora actual: «sale en N min» se cuenta contra ella. */
  ahora: number;
  resaltada: boolean;
  onPress?: () => void;
}

const TONOS: Record<TonoEstado, { color: string; fondo: string; icono: keyof typeof Ionicons.glyphMap }> = {
  ruta: { color: colors.exito, fondo: colors.exitoClaro, icono: "navigate" },
  parada: { color: colors.aviso, fondo: colors.avisoClaro, icono: "time-outline" },
  fin: { color: colors.textoSuave, fondo: colors.borde, icono: "moon-outline" },
};

/** Una caja por autobús (Inicio → Cajas): número, placa, «hacia …», estado y «sin señal». */
export function CajaUnidad({ unidad, ahora, resaltada, onPress }: Props) {
  const estado = estadoUnidad(unidad, ahora);
  const tono = TONOS[estado.tono];
  const apagada = estado.tono === "fin";
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityHint={onPress ? "Ver el recorrido de esta unidad en el mapa" : undefined}
      accessibilityLabel={`Unidad ${unidad.unidadCodigo}, ${unidad.placa}${unidad.hacia ? `, hacia ${unidad.hacia}` : ""}, ${estado.texto}${estado.sinSenal ? ", sin señal" : ""}`}
      style={({ pressed }) => [styles.caja, resaltada && styles.resaltada, pressed && { opacity: 0.85 }]}
    >
      <View style={[styles.numero, apagada && styles.numeroApagado]}>
        <AppText style={styles.numeroTexto} adjustsFontSizeToFit numberOfLines={1}>{unidad.unidadCodigo}</AppText>
      </View>
      <View style={styles.flex}>
        <View style={styles.fila}>
          <AppText style={styles.placa}>{unidad.placa}</AppText>
          {unidad.sentido && <AppText style={styles.hacia}>{unidad.sentido === "ida" ? "Ida" : "Vuelta"}</AppText>}
          {unidad.hacia && <AppText style={styles.hacia} numberOfLines={1}>Hacia {unidad.hacia}</AppText>}
        </View>
        <View style={styles.fila}>
          <View style={[styles.pastilla, { backgroundColor: tono.fondo }]}>
            <Ionicons name={tono.icono} size={12} color={tono.color} />
            <AppText style={[styles.pastillaTexto, { color: tono.color }]}>{estado.texto}</AppText>
          </View>
          {estado.sinSenal && (
            <View style={[styles.pastilla, { backgroundColor: colors.errorClaro }]}>
              <Ionicons name="cellular-outline" size={12} color={colors.error} />
              <AppText style={[styles.pastillaTexto, { color: colors.error }]}>Sin señal</AppText>
            </View>
          )}
        </View>
      </View>
      {!!onPress && <Ionicons name="map-outline" size={20} color={colors.primarioOscuro} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 6 },
  caja: {
    flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.blanco,
    borderRadius: radius.lg, padding: 12, borderWidth: 1, borderColor: colors.borde, ...sombra,
  },
  resaltada: { borderColor: colors.primario, backgroundColor: colors.primarioClaro },
  numero: { width: 48, height: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: 4, backgroundColor: colors.primarioClaro },
  numeroApagado: { backgroundColor: colors.fondo },
  numeroTexto: { color: colors.primarioOscuro, fontWeight: "800", fontSize: 17 },
  fila: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  placa: { fontWeight: "700", letterSpacing: 0.5 },
  hacia: { flexShrink: 1, color: colors.textoSuave },
  pastilla: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  pastillaTexto: { fontSize: 12, fontWeight: "700" },
});
