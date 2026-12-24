import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@componentes/atoms/AppText";
import { formatearBs } from "@componentes/formato";
import { textoDistancia } from "@nucleo/mapa/destino";
import { estadoUnidad } from "@nucleo/mapa/tramoEnVivo";
import { colors, radius, sombra } from "@nucleo/theme";
import type { Categoria } from "@nucleo/types/auth";
import type { OpcionDestino } from "@nucleo/types/pasajero";

interface Props {
  opcion: OpcionDestino;
  categoria: Categoria;
  /** Hora actual: «sale en N min» se cuenta contra ella. */
  ahora: number;
  guardado: boolean;
  guardando: boolean;
  soloDestino?: boolean;
  onVerEnInicio?: () => void;
  onVerMapa?: () => void;
  onGuardar: () => void;
}

/**
 * Un resultado de «¿A dónde vas?» (contrato §9.2): línea, tramo, «hacia …», dónde bajarse, distancia a pie,
 * el precio de tu categoría y los autobuses que todavía no pasaron. Se abre en Inicio o se guarda con ⭐.
 */
export function TarjetaDestino({ opcion, categoria, ahora, guardado, guardando, soloDestino, onVerEnInicio, onVerMapa, onGuardar }: Props) {
  const { linea, tramo, hacia, bajarseEn, distanciaDestinoM, unidades } = opcion;
  const precio = tramo.precios[categoria];
  return (
    <View style={styles.tarjeta}>
      <View style={[styles.barraColor, { backgroundColor: linea.color }]} />
      <View style={styles.cuerpo}>
        <View style={styles.fila}>
          <AppText variant="etiqueta" style={styles.flex} numberOfLines={1}>Línea {linea.codigo} · {linea.nombre}</AppText>
          <AppText style={styles.precio}>{precio === 0 ? "Gratis" : formatearBs(precio)}</AppText>
        </View>
        <AppText style={styles.tramo}>{tramo.nombre}</AppText>
        <AppText style={styles.hacia}>{opcion.sentido === "ida" ? "Ida" : "Vuelta"} · Hacia {hacia}</AppText>

        <View style={styles.fila}>
          <Ionicons name="flag-outline" size={16} color={colors.primarioOscuro} />
          <AppText style={styles.flex}>
            {bajarseEn ? `Parada cerca del destino: ${bajarseEn.nombre}` : "Distancia del recorrido al destino"} · {textoDistancia(distanciaDestinoM)}
          </AppText>
        </View>

        {soloDestino ? (
          <AppText variant="etiqueta">Conexión desde tu ubicación sin confirmar.</AppText>
        ) : unidades.length === 0 ? (
          <AppText variant="etiqueta">Ningún autobús en camino ahora.</AppText>
        ) : (
          <View style={styles.unidades}>
            {unidades.map((u) => {
              const estado = estadoUnidad(u, ahora);
              return (
                <View key={u.unidadCodigo} style={styles.unidad} accessibilityLabel={`Unidad ${u.unidadCodigo}, ${estado.texto}`}>
                  <Ionicons name="bus" size={12} color={estado.tono === "ruta" ? colors.exito : colors.aviso} />
                  <AppText style={styles.unidadTexto}>{u.unidadCodigo} · {estado.texto}</AppText>
                </View>
              );
            })}
          </View>
        )}

        <View style={styles.acciones}>
          {onVerMapa && <Pressable onPress={onVerMapa} accessibilityRole="button" style={({ pressed }) => [styles.accion, pressed && { opacity: 0.8 }]}>
            <Ionicons name="map-outline" size={16} color={colors.primarioOscuro} />
            <AppText style={styles.accionTexto}>Ver en mapa</AppText>
          </Pressable>}
          {onVerEnInicio && <Pressable onPress={onVerEnInicio} accessibilityRole="button" style={({ pressed }) => [styles.accion, pressed && { opacity: 0.8 }]}>
            <Ionicons name="home-outline" size={16} color={colors.primarioOscuro} />
            <AppText style={styles.accionTexto}>Ver en Inicio</AppText>
          </Pressable>}
          <Pressable
            onPress={onGuardar}
            disabled={guardando}
            accessibilityRole="button"
            accessibilityState={{ selected: guardado, disabled: guardando }}
            style={({ pressed }) => [styles.accion, (pressed || guardando) && { opacity: 0.6 }]}
          >
            <Ionicons name={guardado ? "star" : "star-outline"} size={16} color={guardado ? colors.aviso : colors.primarioOscuro} />
            <AppText style={styles.accionTexto}>{guardado ? "Guardado" : "Guardar"}</AppText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tarjeta: { flexDirection: "row", backgroundColor: colors.blanco, borderRadius: radius.md, overflow: "hidden", ...sombra },
  barraColor: { width: 6 },
  cuerpo: { flex: 1, padding: 12, gap: 6 },
  fila: { flexDirection: "row", alignItems: "center", gap: 6 },
  precio: { fontWeight: "700", color: colors.primarioOscuro },
  tramo: { fontWeight: "700", fontSize: 16 },
  hacia: { color: colors.textoSuave },
  unidades: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  unidad: {
    flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.fondo,
    borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3,
  },
  unidadTexto: { fontSize: 12, fontWeight: "600" },
  acciones: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  accion: {
    flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primarioClaro,
    borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8,
  },
  accionTexto: { fontWeight: "600", color: colors.primarioOscuro, fontSize: 13 },
});
