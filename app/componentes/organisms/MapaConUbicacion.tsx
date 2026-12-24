import { useState, type ComponentProps, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@componentes/atoms/AppText";
import { useEstadoMiUbicacion } from "@hooks/useMiUbicacion";
import { colors, radius, sombra } from "@nucleo/theme";
import { MapaUnidades } from "./MapaUnidades";

const mensajes = {
  buscando: "Buscando tu posición…",
  sinPermiso: "Activa el permiso de ubicación en los ajustes del teléfono.",
  sinPosicion: "No encontramos tu posición. Activa la ubicación e inténtalo de nuevo.",
  noDisponible: "La ubicación no está disponible en esta versión.",
  lista: "",
};

export function MapaConUbicacion({ controlesMapa, ...props }: Omit<ComponentProps<typeof MapaUnidades>, "miUbicacion"> & { controlesMapa?: ReactNode }) {
  const { ubicacion, estado, reintentar } = useEstadoMiUbicacion(true, true);
  const [encuadre, setEncuadre] = useState(0);
  const [solicitada, setSolicitada] = useState(false);
  const centrar = () => {
    setSolicitada(true);
    setEncuadre((n) => n + 1);
    if ((!ubicacion && !solicitada) || estado === "sinPermiso" || estado === "sinPosicion") reintentar();
  };
  const mensaje = (solicitada || estado === "noDisponible") && mensajes[estado];
  return (
    <View style={styles.contenedor}>
      <MapaUnidades {...props} miUbicacion={ubicacion} centrarUbicacion={encuadre} />
      <View style={styles.controles} pointerEvents="box-none">
        <View style={[styles.fila, !!controlesMapa && styles.filaConAcciones]} pointerEvents="box-none">
          {controlesMapa}
          <Pressable onPress={centrar} accessibilityRole="button" disabled={estado === "noDisponible"} style={styles.boton}>
            <Ionicons name="navigate-outline" size={16} color={colors.primarioOscuro} />
            <AppText style={styles.texto}>Mi ubicación</AppText>
          </Pressable>
        </View>
        {!!mensaje && <AppText variant="etiqueta" style={styles.mensaje} accessibilityLiveRegion="polite">{mensaje}</AppText>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1 },
  controles: { position: "absolute", top: 8, left: 8, right: 8, alignItems: "flex-start", gap: 4 },
  fila: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 4 },
  filaConAcciones: { alignSelf: "stretch", justifyContent: "space-between" },
  boton: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.blanco, ...sombra },
  texto: { color: colors.primarioOscuro, fontWeight: "700", fontSize: 13 },
  mensaje: { padding: 8, borderRadius: radius.sm, backgroundColor: colors.blanco, ...sombra },
});
