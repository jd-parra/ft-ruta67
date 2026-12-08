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
  color: string;
  resaltada: boolean;
  onPress: () => void;
}

const TONOS: Record<TonoEstado, { color: string; fondo: string; icono: keyof typeof Ionicons.glyphMap }> = {
  ruta: { color: colors.exito, fondo: colors.exitoClaro, icono: "navigate" },
  parada: { color: colors.aviso, fondo: colors.avisoClaro, icono: "time-outline" },
  fin: { color: colors.textoSuave, fondo: colors.borde, icono: "moon-outline" },
};

/** Una caja por autobús (Inicio → Cajas): número, placa, «hacia …», estado y «sin señal». */
export function CajaUnidad({ unidad, ahora, color, resaltada, onPress }: Props) {
  const estado = estadoUnidad(unidad, ahora);
  const tono = TONOS[estado.tono];
  const apagada = estado.tono === "fin";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Unidad ${unidad.unidadCodigo}, ${estado.texto}${estado.sinSenal ? ", sin señal" : ""}`}
      style={({ pressed }) => [styles.caja, resaltada && styles.resaltada, pressed && { opacity: 0.85 }]}
    >
      <View style={[styles.numero, { backgroundColor: apagada ? colors.textoSuave : color }]}>
        <AppText style={styles.numeroTexto} adjustsFontSizeToFit numberOfLines={1}>{unidad.unidadCodigo}</AppText>
      </View>
      <View style={styles.flex}>
        <View style={styles.fila}>
          <AppText style={styles.placa}>{unidad.placa}</AppText>
          {unidad.hacia && <AppText style={styles.hacia} numberOfLines={1}>hacia {unidad.hacia}</AppText>}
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
      <Ionicons name={unidad.ubicacion ? "locate" : "chevron-forward"} size={20} color={colors.textoSuave} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 6 },
  caja: {
    flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.blanco,
    borderRadius: radius.md, padding: 12, borderWidth: 2, borderColor: "transparent", ...sombra,
  },
  resaltada: { borderColor: "#EA580C" },
  numero: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  numeroTexto: { color: colors.blanco, fontWeight: "800", fontSize: 17 },
  fila: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  placa: { fontWeight: "700", letterSpacing: 0.5 },
  hacia: { flexShrink: 1, color: colors.textoSuave },
  pastilla: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  pastillaTexto: { fontSize: 12, fontWeight: "700" },
});
