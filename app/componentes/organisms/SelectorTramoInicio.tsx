import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@componentes/atoms/AppText";
import { formatearBs } from "@componentes/formato";
import { colors, radius, sombra } from "@nucleo/theme";
import type { Categoria } from "@nucleo/types/auth";
import type { Linea, Tramo } from "@nucleo/types/lineas";

/** Un tramo guardado con su línea y su «N en ruta» (null si todavía no se sabe). */
export interface OpcionGuardada {
  linea: Linea;
  tramo: Tramo;
  enRuta: number | null;
}

interface Props {
  lineas: Linea[];
  /** Los guardados, en su orden: van primero (contrato §13, pasajero 3). */
  guardados: OpcionGuardada[];
  /** Tramo abierto. */
  linea: Linea | null;
  tramo: Tramo | null;
  categoria: Categoria;
  onElegir: (linea: Linea, tramo: Tramo) => void;
}

const precioTexto = (montos: Tramo["precios"], c: Categoria) => (montos[c] === 0 ? "Gratis" : formatearBs(montos[c]));

/**
 * Selector de tramos de Inicio (contrato §13, pasajero 3): la barra con el tramo abierto y, al tocarla,
 * la lista: primero tus tramos guardados, cada uno con su «N en ruta», y luego «Todos los tramos»,
 * agrupados por línea y con el precio de tu categoría.
 */
export function SelectorTramoInicio({ lineas, guardados, linea, tramo, categoria, onElegir }: Props) {
  const [abierto, setAbierto] = useState(false);
  const insets = useSafeAreaInsets();

  return (
    <>
      <Pressable
        onPress={() => setAbierto(true)}
        accessibilityRole="button"
        accessibilityLabel="Elegir tramo"
        style={({ pressed }) => [styles.barra, pressed && { opacity: 0.85 }]}
      >
        <View style={[styles.punto, { backgroundColor: tramo?.color ?? linea?.color ?? colors.primario }]} />
        <View style={styles.flex}>
          {linea && tramo ? (
            <>
              <AppText variant="etiqueta" numberOfLines={1}>Línea {linea.codigo} · {linea.nombre}</AppText>
              <AppText style={styles.nombre} numberOfLines={1}>{tramo.nombre}</AppText>
            </>
          ) : (
            <AppText style={styles.nombre}>Elige un tramo</AppText>
          )}
        </View>
        {tramo && <AppText style={styles.precio}>{precioTexto(tramo.precios, categoria)}</AppText>}
        <Ionicons name="chevron-down" size={20} color={colors.primarioOscuro} />
      </Pressable>

      <Modal visible={abierto} transparent animationType="slide" onRequestClose={() => setAbierto(false)}>
        <Pressable style={styles.velo} onPress={() => setAbierto(false)} accessibilityLabel="Cerrar" />
        <View style={[styles.hoja, { paddingBottom: 16 + insets.bottom }]}>
          <View style={styles.asa} />
          <View style={styles.cabecera}>
            <AppText variant="subtitulo">Tramos</AppText>
            <Pressable onPress={() => setAbierto(false)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Cerrar">
              <Ionicons name="close" size={24} color={colors.textoSuave} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.lista}>
            <AppText variant="etiqueta" style={styles.seccion}>TUS TRAMOS</AppText>
            {guardados.length === 0 ? (
              <View style={styles.guardados}>
                <Ionicons name="star-outline" size={18} color={colors.textoSuave} />
                <AppText style={styles.suave}>Toca ⭐ junto al tramo abierto para guardarlo y verlo aquí primero.</AppText>
              </View>
            ) : (
              <View style={styles.grupo}>
                {guardados.map((g) => (
                  <FilaTramo
                    key={"g" + g.tramo.id}
                    linea={g.linea}
                    tramo={g.tramo}
                    categoria={categoria}
                    activo={linea?.codigo === g.linea.codigo && tramo?.codigo === g.tramo.codigo}
                    guardado
                    enRuta={g.enRuta}
                    onPress={() => {
                      onElegir(g.linea, g.tramo);
                      setAbierto(false);
                    }}
                  />
                ))}
              </View>
            )}

            <AppText variant="etiqueta" style={styles.seccion}>TODOS LOS TRAMOS</AppText>
            {lineas.map((l) => (
              <View key={l.id} style={styles.grupo}>
                <View style={styles.cabLinea}>
                  <View style={[styles.punto, { backgroundColor: l.color }]} />
                  <AppText style={styles.nombreLinea}>Línea {l.codigo} · {l.nombre}</AppText>
                </View>
                {l.tramos.map((t) => (
                  <FilaTramo
                    key={t.id}
                    linea={l}
                    tramo={t}
                    categoria={categoria}
                    activo={linea?.codigo === l.codigo && tramo?.codigo === t.codigo}
                    guardado={guardados.some((g) => g.linea.codigo === l.codigo && g.tramo.codigo === t.codigo)}
                    onPress={() => {
                      onElegir(l, t);
                      setAbierto(false);
                    }}
                  />
                ))}
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

interface PropsFila {
  linea: Linea;
  tramo: Tramo;
  categoria: Categoria;
  activo: boolean;
  guardado: boolean;
  /** Solo en «Tus tramos». */
  enRuta?: number | null;
  onPress: () => void;
}

function FilaTramo({ linea, tramo, categoria, activo, guardado, enRuta, onPress }: PropsFila) {
  const conEnRuta = enRuta !== undefined;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: activo }}
      accessibilityLabel={`${tramo.nombre}${conEnRuta && enRuta != null ? `, ${enRuta} en ruta` : ""}${guardado ? ", guardado" : ""}`}
      style={({ pressed }) => [styles.fila, activo && styles.filaActiva, pressed && { opacity: 0.8 }]}
    >
      <View style={[styles.barraColor, { backgroundColor: tramo.color ?? linea.color }]} />
      <View style={styles.flex}>
        <AppText style={styles.nombreTramo}>{tramo.nombre}</AppText>
        <AppText variant="etiqueta">
          {conEnRuta ? `Línea ${linea.codigo} · ${linea.nombre}` : `${tramo.km} km${tramo.vueltaIgualIda ? "" : " · la vuelta va por otro camino"}`}
        </AppText>
        {conEnRuta && enRuta != null && (
          <View style={styles.enRuta}>
            <Ionicons name="bus" size={12} color={colors.exito} />
            <AppText style={styles.enRutaTexto}>{enRuta} en ruta</AppText>
          </View>
        )}
      </View>
      {guardado && !conEnRuta && <Ionicons name="star" size={16} color={colors.aviso} />}
      <AppText style={styles.precio}>{precioTexto(tramo.precios, categoria)}</AppText>
      {activo && <Ionicons name="checkmark-circle" size={20} color={colors.primario} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  barra: {
    flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.blanco,
    borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10, ...sombra,
  },
  punto: { width: 12, height: 12, borderRadius: 6 },
  nombre: { fontWeight: "700" },
  precio: { fontWeight: "700", color: colors.primarioOscuro },
  velo: { flex: 1, backgroundColor: "rgba(0,0,0,.35)" },
  hoja: { maxHeight: "80%", backgroundColor: colors.fondo, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  asa: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borde, marginTop: 8 },
  cabecera: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, paddingVertical: 12 },
  lista: { paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  guardados: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: colors.primarioClaro, borderRadius: radius.md, padding: 12 },
  suave: { flex: 1, color: colors.textoSuave, fontSize: 13 },
  seccion: { marginTop: 4, letterSpacing: 0.5 },
  grupo: { gap: 6 },
  cabLinea: { flexDirection: "row", alignItems: "center", gap: 8 },
  nombreLinea: { fontWeight: "700", color: colors.primarioOscuro },
  fila: {
    flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.blanco,
    borderRadius: radius.md, padding: 12, borderWidth: 2, borderColor: "transparent",
  },
  filaActiva: { borderColor: colors.primario },
  barraColor: { width: 4, alignSelf: "stretch", borderRadius: 2 },
  nombreTramo: { fontWeight: "600" },
  enRuta: {
    flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", marginTop: 2,
    backgroundColor: colors.exitoClaro, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2,
  },
  enRutaTexto: { fontSize: 12, fontWeight: "700", color: colors.exito },
});
