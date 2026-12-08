import { useState } from "react";
import { Modal, StyleSheet, View } from "react-native";
import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { EncabezadoMarca } from "@componentes/molecules/EncabezadoMarca";
import { Pantalla } from "@componentes/templates/Pantalla";
import { mensajeDeError } from "@nucleo/api/errores";
import { useAuth } from "@nucleo/auth/AuthContext";
import { ErrorAccesoGoogle } from "@nucleo/auth/google";
import { USE_MOCKS } from "@nucleo/config";
import type { CuentaMock } from "@nucleo/mocks/v3/auth";
import { colors, radius } from "@nucleo/theme";

const CUENTAS: { id: CuentaMock; titulo: string }[] = [
  { id: "pasajeroNuevo", titulo: "Pasajero nuevo" },
  { id: "pasajeroCompleto", titulo: "Pasajero con perfil listo (1 tramo guardado)" },
  { id: "pasajeroConTramos", titulo: "Pasajero con 3 tramos guardados" },
  { id: "chofer", titulo: "Chofer con unidad" },
  { id: "choferSinUnidad", titulo: "Chofer sin unidad" },
  { id: "recolector", titulo: "Recolector con unidad" },
  { id: "recolectorSinUnidad", titulo: "Recolector sin unidad" },
];

export function GoogleScreen() {
  const { entrarConGoogle } = useAuth();
  const [selector, setSelector] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const entrar = async (cuenta?: CuentaMock) => {
    setSelector(false);
    setError(null);
    setEnviando(true);
    try {
      await entrarConGoogle(cuenta);
    } catch (e) {
      setError(e instanceof ErrorAccesoGoogle ? e.message : mensajeDeError(e, "No se pudo iniciar sesión con Google."));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Pantalla>
      <EncabezadoMarca titulo="Bienvenido a Ruta67" subtitulo="Encuentra tu ruta y ve qué autobuses están en camino." />
      {error && <AppText style={styles.error} accessibilityLiveRegion="polite">{error}</AppText>}
      <Boton
        titulo="Continuar con Google"
        icono="logo-google"
        cargando={enviando}
        deshabilitado={enviando}
        onPress={() => {
          if (USE_MOCKS) {
            setError(null);
            setSelector(true);
          } else void entrar();
        }}
      />
      {USE_MOCKS && (
        <Modal visible={selector} transparent animationType="fade" onRequestClose={() => setSelector(false)}>
          <View style={styles.fondo}>
            <View style={styles.dialogo} accessibilityViewIsModal>
              <AppText variant="subtitulo">Elige una cuenta de prueba</AppText>
              {CUENTAS.map(({ id, titulo }) => (
                <Boton key={id} titulo={titulo} secundario onPress={() => void entrar(id)} />
              ))}
              <Boton titulo="Cancelar" secundario onPress={() => setSelector(false)} />
            </View>
          </View>
        </Modal>
      )}
    </Pantalla>
  );
}

const styles = StyleSheet.create({
  error: { color: colors.error },
  fondo: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: "#0008" },
  dialogo: { width: "100%", maxWidth: 440, alignSelf: "center", gap: 10, padding: 20, borderRadius: radius.md, backgroundColor: colors.blanco },
});
