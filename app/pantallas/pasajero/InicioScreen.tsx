import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet } from "react-native";
import { Pantalla } from "@componentes/templates/Pantalla";
import { useAuth } from "@nucleo/auth/AuthContext";
import { colors, radius } from "@nucleo/theme";

export function InicioScreen() {
  const { sesion, logout } = useAuth();
  const primerNombre = sesion!.usuario.nombre.split(" ")[0];

  return (
    <Pantalla
      titulo={`Hola, ${primerNombre}`}
      derecha={
        <Pressable onPress={() => void logout()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Cerrar sesión" style={styles.salir}>
          <Ionicons name="log-out-outline" size={22} color={colors.primarioOscuro} />
        </Pressable>
      }
    >
      {null}
    </Pantalla>
  );
}

const styles = StyleSheet.create({
  salir: { padding: 8, borderRadius: radius.pill, backgroundColor: colors.primarioClaro },
});
