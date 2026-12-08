import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { Tarjeta } from "@componentes/atoms/Tarjeta";
import { CATEGORIAS } from "@componentes/formato";
import { BannerAviso } from "@componentes/molecules/BannerAviso";
import { EstadoCargando, EstadoVacio } from "@componentes/molecules/EstadoVacio";
import { FilaPrecio } from "@componentes/molecules/FilaPrecio";
import { Pantalla } from "@componentes/templates/Pantalla";
import { mensajeDeError } from "@nucleo/api/errores";
import { obtenerLineas, obtenerTarifas } from "@nucleo/api/lineasApi";
import { useAuth } from "@nucleo/auth/AuthContext";
import { USE_MOCKS } from "@nucleo/config";
import { precioConTabulador } from "@nucleo/mapa/tramoEnVivo";
import { conectarSocket } from "@nucleo/realtime/socket";
import { colors, radius } from "@nucleo/theme";
import type { Linea } from "@nucleo/types/lineas";
import type { Tabulador } from "@nucleo/types/paquete";

const fecha = (iso: string) => new Date(iso).toLocaleDateString("es-VE", { day: "numeric", month: "long" });

/** Precios (contrato §13, pasajero 5): líneas y tramos con el precio de tu categoría, y el aviso de aumento. */
export function PreciosScreen() {
  const { sesion } = useAuth();
  const categoria = sesion?.usuario.categoria ?? "general";
  const [lineas, setLineas] = useState<Linea[] | null>(null);
  const [proximo, setProximo] = useState<Tabulador | null>(null);
  const [aviso, setAviso] = useState<{ mensaje: string; vigenteDesde: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refrescando, setRefrescando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [lista, tarifas] = await Promise.all([obtenerLineas(), obtenerTarifas()]);
      setLineas(lista);
      setProximo(tarifas.proximo && Date.parse(tarifas.proximo.vigenteDesde) > Date.now() ? tarifas.proximo : null);
      setError(null);
    } catch (e) {
      setError(mensajeDeError(e, "No se pudieron cargar los precios"));
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // «tarifa:aviso» (§11): se cargó un tabulador nuevo. Se muestra el mensaje y se piden los precios otra vez.
  const token = sesion?.token ?? null;
  useEffect(() => {
    if (USE_MOCKS || !token) return;
    const socket = conectarSocket(token);
    if (!socket) return;
    const alAviso = (datos: { mensaje: string; vigenteDesde: string }) => {
      setAviso(datos);
      void cargar();
    };
    socket.on("tarifa:aviso", alAviso);
    return () => void socket.off("tarifa:aviso", alAviso);
  }, [token, cargar]);

  const refrescar = async () => {
    setRefrescando(true);
    await cargar();
    setRefrescando(false);
  };

  const cat = CATEGORIAS[categoria];

  return (
    <Pantalla titulo="Precios" subtitulo="El pasaje de hoy en cada tramo" refrescando={refrescando} onRefrescar={() => void refrescar()}>
      <View style={styles.categoria}>
        <Ionicons name={cat.icono} size={18} color={colors.primarioOscuro} />
        <AppText style={styles.categoriaTexto}>
          Precios para <AppText style={styles.negrita}>{cat.nombre}</AppText> · {cat.detalle}
        </AppText>
      </View>

      {aviso && <BannerAviso tono="aviso" icono="pricetag-outline" titulo="Cambio de tarifa" mensaje={`${aviso.mensaje} Desde el ${fecha(aviso.vigenteDesde)}.`} />}
      {!aviso && proximo && (
        <BannerAviso
          tono="aviso"
          icono="trending-up-outline"
          titulo={`A partir del ${fecha(proximo.vigenteDesde)} sube el pasaje`}
          mensaje={`Nueva gaceta: ${proximo.fuente}. Al lado de cada precio ves cuánto costará.`}
        />
      )}

      {error && !lineas ? (
        <EstadoVacio icono="cloud-offline-outline" titulo="Sin conexión" mensaje={error}>
          <Boton titulo="Reintentar" secundario icono="refresh" onPress={() => void cargar()} />
        </EstadoVacio>
      ) : !lineas ? (
        <EstadoCargando />
      ) : (
        lineas.map((l) => (
          <View key={l.id} style={styles.grupo}>
            <View style={styles.cabLinea}>
              <View style={[styles.punto, { backgroundColor: l.color }]} />
              <AppText variant="subtitulo" style={styles.flex}>Línea {l.codigo} · {l.nombre}</AppText>
              <AppText variant="etiqueta">{l.tipo === "urbana" ? "Urbana" : "Suburbana"}</AppText>
            </View>
            <Tarjeta style={styles.tarjeta}>
              {l.tramos.map((t, i) => (
                <View key={t.id} style={i > 0 && styles.separador}>
                  <FilaPrecio
                    nombre={t.nombre}
                    km={t.km}
                    color={t.color ?? l.color}
                    precio={t.precios[categoria]}
                    completo={t.precios.general}
                    proximo={proximo ? precioConTabulador(l, t, proximo, categoria) : null}
                  />
                </View>
              ))}
            </Tarjeta>
          </View>
        ))
      )}
    </Pantalla>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  categoria: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.primarioClaro, borderRadius: radius.md, padding: 12 },
  categoriaTexto: { flex: 1, fontSize: 13 },
  negrita: { fontWeight: "700", fontSize: 13 },
  grupo: { gap: 8 },
  cabLinea: { flexDirection: "row", alignItems: "center", gap: 8 },
  punto: { width: 12, height: 12, borderRadius: 6 },
  tarjeta: { paddingVertical: 4 },
  separador: { borderTopWidth: 1, borderTopColor: colors.borde },
});
