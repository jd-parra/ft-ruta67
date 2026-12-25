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
  opciones: OpcionDestino[];
  categoria: Categoria;
  /** Hora actual: «sale en N min» se cuenta contra ella. */
  ahora: number;
  guardado: (opcion: OpcionDestino) => boolean;
  guardando: boolean;
  soloDestino?: boolean;
  seleccion: string | null;
  expandida: boolean;
  trayecto: (opcion: OpcionDestino) => { desde: string; hasta: string } | null;
  onToggle: () => void;
  onVerEnInicio?: (opcion: OpcionDestino) => void;
  onVerMapa?: (opcion: OpcionDestino) => void;
  onGuardar: (opcion: OpcionDestino) => void;
}

/**
 * Un tramo padre con sus sentidos disponibles; cada dirección conserva sus autobuses asociados.
 */
export function TarjetaDestino({
  opciones, categoria, ahora, guardado, guardando, soloDestino, seleccion, expandida, trayecto,
  onToggle, onVerEnInicio, onVerMapa, onGuardar,
}: Props) {
  const primera = opciones[0];
  if (!primera) return null;
  const { linea, tramo } = primera;
  const seleccionada = opciones.some((opcion) => claveOpcion(opcion) === seleccion);
  const precio = tramo.precios[categoria];
  const textoDirecciones = `${opciones.length} ${opciones.length === 1 ? "dirección disponible" : "direcciones disponibles"}`;

  return (
    <View style={[styles.tarjeta, seleccionada && styles.seleccionada]}>
      <View style={[styles.barraColor, { backgroundColor: linea.color }]} />
      <View style={styles.contenido}>
        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityState={{ expanded: expandida, selected: seleccionada }}
          accessibilityLabel={`${linea.nombre}, tramo ${tramo.nombre}, ${textoDirecciones}. ${expandida ? "Ocultar" : "Mostrar"} direcciones`}
          style={({ pressed }) => [styles.encabezado, pressed && { opacity: 0.8 }]}
        >
          <View style={styles.flex}>
            <AppText variant="etiqueta" numberOfLines={1}>Línea {linea.codigo} · {linea.nombre}</AppText>
            <AppText style={styles.tramo}>{tramo.nombre}</AppText>
            <AppText variant="etiqueta">{textoDirecciones}</AppText>
          </View>
          <View style={styles.tarifa}>
            <AppText style={styles.precio}>{precio === 0 ? "Gratis" : formatearBs(precio)}</AppText>
            <Ionicons name={expandida ? "chevron-up" : "chevron-down"} size={20} color={colors.primarioOscuro} />
          </View>
        </Pressable>

        {expandida && opciones.map((opcion) => (
          <DireccionDestino
            key={claveOpcion(opcion)}
            opcion={opcion}
            ahora={ahora}
            soloDestino={soloDestino}
            seleccionada={claveOpcion(opcion) === seleccion}
            guardado={guardado(opcion)}
            guardando={guardando}
            trayecto={trayecto(opcion)}
            onVerEnInicio={onVerEnInicio ? () => onVerEnInicio(opcion) : undefined}
            onVerMapa={onVerMapa ? () => onVerMapa(opcion) : undefined}
            onGuardar={() => onGuardar(opcion)}
          />
        ))}
      </View>
    </View>
  );
}

function DireccionDestino({ opcion, ahora, soloDestino, seleccionada, guardado, guardando, trayecto, onVerEnInicio, onVerMapa, onGuardar }: {
  opcion: OpcionDestino;
  ahora: number;
  soloDestino?: boolean;
  seleccionada: boolean;
  guardado: boolean;
  guardando: boolean;
  trayecto: { desde: string; hasta: string } | null;
  onVerEnInicio?: () => void;
  onVerMapa?: () => void;
  onGuardar: () => void;
}) {
  const { bajarseEn, distanciaDestinoM, unidades } = opcion;
  const desde = trayecto?.desde.trim();
  const hasta = trayecto?.hasta.trim() || opcion.hacia.trim();
  const textoTrayecto = desde && hasta ? `${desde} → ${hasta}`
    : hasta ? `Hacia ${hasta}`
      : desde ? `Desde ${desde} · destino no especificado`
        : "Destino del autobús no especificado";

  return (
    <View style={[styles.direccion, seleccionada && styles.direccionSeleccionada]}>
      <View style={styles.cabeceraDireccion}>
        <View style={styles.sentido}>
          <AppText style={styles.sentidoTexto}>{opcion.sentido === "ida" ? "Ida" : "Vuelta"}</AppText>
        </View>
        <AppText style={styles.hacia} numberOfLines={2}>{textoTrayecto}</AppText>
      </View>

      <View style={styles.fila}>
        <Ionicons name="flag-outline" size={16} color={colors.primarioOscuro} />
        <AppText style={styles.flex}>Parada para bajar: {bajarseEn?.nombre ?? "No especificada"}</AppText>
      </View>
      <View style={styles.fila}>
        <Ionicons name="walk-outline" size={16} color={colors.primarioOscuro} />
        <AppText style={styles.flex}>Caminata hasta el destino: {textoDistancia(distanciaDestinoM)}</AppText>
      </View>

      <View style={styles.disponibilidad}>
        <AppText variant="etiqueta">Autobuses activos en esta dirección</AppText>
        {soloDestino ? (
          <AppText variant="etiqueta">Disponibilidad sin confirmar; esta opción solo usa la cercanía al destino.</AppText>
        ) : unidades.length === 0 ? (
          <AppText variant="etiqueta">0 autobuses activos en esta dirección.</AppText>
        ) : (
          <View style={styles.unidades}>
            {unidades.map((u) => {
              const estado = estadoUnidad(u, ahora);
              return (
                <View key={u.unidadCodigo} style={styles.unidad} accessibilityLabel={`Autobús ${u.unidadCodigo}, ${estado.texto}`}>
                  <Ionicons name="bus" size={12} color={estado.tono === "ruta" ? colors.exito : colors.aviso} />
                  <AppText style={styles.unidadTexto}>{u.unidadCodigo} · {estado.texto}</AppText>
                </View>
              );
            })}
          </View>
        )}
      </View>

      <View style={styles.acciones}>
        {onVerMapa && <Pressable onPress={onVerMapa} accessibilityRole="button"
            accessibilityState={{ selected: seleccionada }}
            accessibilityLabel="Centrar esta opción en el mapa"
            style={({ pressed }) => [styles.accion, pressed && { opacity: 0.8 }]}>
          <Ionicons name="map-outline" size={16} color={colors.primarioOscuro} />
          <AppText style={styles.accionTexto}>Centrar mapa</AppText>
        </Pressable>}
        {onVerEnInicio && <Pressable onPress={onVerEnInicio} accessibilityRole="button" style={({ pressed }) => [styles.accion, pressed && { opacity: 0.8 }]}>
          <Ionicons name="home-outline" size={16} color={colors.primarioOscuro} />
          <AppText style={styles.accionTexto}>Explorar en Inicio</AppText>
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
  );
}

const claveOpcion = (opcion: OpcionDestino) => `${opcion.linea.codigo}-${opcion.tramo.codigo}-${opcion.sentido}`;

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  tarjeta: { flexDirection: "row", backgroundColor: colors.blanco, borderRadius: radius.md, overflow: "hidden", borderWidth: 2, borderColor: "transparent", ...sombra },
  seleccionada: { borderColor: colors.primario },
  barraColor: { width: 6 },
  contenido: { flex: 1, minWidth: 0 },
  encabezado: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, minHeight: 72 },
  tarifa: { alignItems: "flex-end", gap: 4 },
  precio: { fontWeight: "700", color: colors.primarioOscuro },
  tramo: { fontWeight: "700", fontSize: 16 },
  direccion: { gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: colors.borde },
  direccionSeleccionada: { backgroundColor: colors.primarioClaro },
  cabeceraDireccion: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  sentido: { borderRadius: radius.pill, backgroundColor: colors.primarioClaro, paddingHorizontal: 10, paddingVertical: 5 },
  sentidoTexto: { color: colors.primarioOscuro, fontWeight: "700", fontSize: 12 },
  hacia: { flex: 1, minWidth: 0, color: colors.textoSuave, fontWeight: "600" },
  fila: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  disponibilidad: { gap: 4 },
  unidades: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  unidad: {
    flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.fondo,
    borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3,
  },
  unidadTexto: { fontSize: 12, fontWeight: "600" },
  acciones: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 2 },
  accion: {
    minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primarioClaro,
    borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 8,
  },
  accionTexto: { fontWeight: "600", color: colors.primarioOscuro, fontSize: 13 },
});
