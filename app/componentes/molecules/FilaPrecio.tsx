import { StyleSheet, View } from "react-native";
import { AppText } from "@componentes/atoms/AppText";
import { formatearBs } from "@componentes/formato";
import { colors, radius } from "@nucleo/theme";

interface Props {
  nombre: string;
  km: number;
  color: string;
  /** Lo que paga tu categoría hoy, en céntimos. */
  precio: number;
  /** Pasaje completo (general), si tu categoría tiene descuento. */
  completo?: number;
  /** Con el tabulador próximo, si cambia. */
  proximo?: number | null;
}

const bs = (c: number) => (c === 0 ? "Gratis" : formatearBs(c));

/** Un tramo en Precios: nombre, km y el precio de tu categoría (con lo que costará si viene un aumento). */
export function FilaPrecio({ nombre, km, color, precio, completo, proximo }: Props) {
  return (
    <View style={styles.fila}>
      <View style={[styles.barra, { backgroundColor: color }]} />
      <View style={styles.flex}>
        <AppText style={styles.nombre}>{nombre}</AppText>
        <AppText variant="etiqueta">{km} km{completo != null && completo !== precio ? ` · completo ${bs(completo)}` : ""}</AppText>
      </View>
      <View style={styles.montos}>
        <View style={styles.precio}>
          <AppText style={styles.monto}>{bs(precio)}</AppText>
        </View>
        {proximo != null && proximo !== precio && <AppText style={styles.proximo}>luego {bs(proximo)}</AppText>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  barra: { width: 4, alignSelf: "stretch", borderRadius: 2 },
  flex: { flex: 1, gap: 2 },
  nombre: { fontWeight: "600" },
  montos: { alignItems: "flex-end", gap: 2 },
  precio: { backgroundColor: colors.primarioClaro, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 6 },
  monto: { fontWeight: "800", color: colors.primarioOscuro },
  proximo: { fontSize: 12, color: colors.aviso, fontWeight: "600" },
});
