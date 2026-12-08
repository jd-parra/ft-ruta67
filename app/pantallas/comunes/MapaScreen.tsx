import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { Chip } from "@componentes/atoms/Chip";
import { Tarjeta } from "@componentes/atoms/Tarjeta";
import { formatearFechaHora } from "@componentes/formato";
import { BannerAviso } from "@componentes/molecules/BannerAviso";
import { EstadoCargando, EstadoVacio } from "@componentes/molecules/EstadoVacio";
import { FilaLista } from "@componentes/molecules/FilaLista";
import { MapaUnidades, mapaDisponible } from "@componentes/organisms/MapaUnidades";
import { useMiUbicacion } from "@hooks/useMiUbicacion";
import { useTurnoOpcional } from "@hooks/useTurno";
import { useUnidadesMapa } from "@hooks/useUnidadesMapa";
import { obtenerLineas as obtenerLineasV2 } from "@nucleo/api/lineasV2Api";
import { obtenerLineas } from "@nucleo/api/lineasApi";
import { PAGOS_V2, USE_MOCKS } from "@nucleo/config";
import { esSesionV3, useAuth } from "@nucleo/auth/AuthContext";
import { aplicarParadasMock } from "@nucleo/mocks/v3/chofer";
import { paradasDeLinea, trazosDeLinea } from "@nucleo/mapa/recorridos";
import { colors } from "@nucleo/theme";
import type { TrazoRuta, UnidadMapa } from "@nucleo/types/mapa";
import type { Linea as LineaV3 } from "@nucleo/types/lineas";
import type { Linea } from "@nucleo/types/paquete";

const TODAS = "Todas";

/** Línea v3 (§5) con la forma que dibuja el mapa (la del paquete v2). */
const aLineaMapa = (linea: LineaV3): Linea => ({
  ...linea,
  tramos: linea.tramos.map(({ tarifaManual, ...tramo }) => ({ ...tramo, tarifaManual: tarifaManual ?? undefined, frecuencia: 0 })),
});

/** Mapa de unidades (contrato sección 14), compartido por los dos modos. El pasajero puede filtrar por línea. */
export function MapaScreen() {
  const { sesion } = useAuth();
  const esPasajero = sesion?.usuario.rol === "pasajero";
  const usuarioV3 = esSesionV3(sesion) ? sesion.usuario : null;
  const { unidades, error, recargar } = useUnidadesMapa();
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [filtro, setFiltro] = useState(TODAS);
  const miUbicacion = useMiUbicacion();
  const [miUnidadV2, setMiUnidadV2] = useState<number | null>(null);

  // El chofer ve su propia unidad resaltada y el recorrido de su línea, con los datos de GET /turno
  // (contrato v3 §8.5). El pasajero, todas las líneas para filtrar y ver qué bus le sirve.
  const turno = useTurnoOpcional();
  const miUnidad = turno?.estado?.unidad.codigo ?? (esPasajero ? null : (usuarioV3?.unidad?.codigo ?? miUnidadV2));
  const lineaChofer = turno?.linea ?? null;

  useEffect(() => {
    if (esPasajero) {
      if (usuarioV3 || (USE_MOCKS && !PAGOS_V2)) {
        obtenerLineas()
          // Con mocks, las paradas que puso el chofer (backend simulado) también se ven aquí.
          .then((lista) => setLineas((USE_MOCKS ? aplicarParadasMock(lista) : lista).map(aLineaMapa)))
          .catch(() => undefined);
      } else {
        obtenerLineasV2().then(setLineas).catch(() => undefined);
      }
      return;
    }
    if (usuarioV3) {
      setLineas(lineaChofer ? [aLineaMapa(lineaChofer)] : []);
      return;
    }
    // Pagos v2: la unidad y la línea del paquete guardado (sin pedir nada al backend).
    const { leerPaquete } = require("@nucleo/almacen/paquete") as typeof import("@nucleo/almacen/paquete");
    leerPaquete()
      .then((p) => {
        setMiUnidadV2(p?.unidad.codigo ?? null);
        if (p) setLineas([p.linea]);
      })
      .catch(() => undefined);
  }, [esPasajero, usuarioV3, lineaChofer]);

  const lineasVisibles = useMemo(() => lineas.filter((l) => filtro === TODAS || l.nombre === filtro), [lineas, filtro]);
  const trazos = useMemo<TrazoRuta[]>(() => lineasVisibles.flatMap(trazosDeLinea), [lineasVisibles]);
  // Las paradas solo con una línea elegida (o la del chofer): con todas, el mapa se llena de puntos.
  const paradas = useMemo(
    () => (filtro === TODAS && esPasajero ? [] : lineasVisibles.flatMap(paradasDeLinea)),
    [lineasVisibles, filtro, esPasajero]
  );

  // /mapa/unidades trae el nombre de la línea, no su código: se filtra por nombre.
  const visibles = (unidades ?? []).filter((u) => filtro === TODAS || u.lineaNombre === filtro);
  const cantidad = unidades ? `${visibles.length} ${visibles.length === 1 ? "unidad en ruta" : "unidades en ruta"}` : "Buscando unidades…";

  return (
    <SafeAreaView style={styles.raiz} edges={["top"]}>
      <View style={styles.encabezado}>
        <AppText variant="titulo">Mapa</AppText>
        <AppText style={styles.suave}>{cantidad}</AppText>
      </View>

      {esPasajero && lineas.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filtros} contentContainerStyle={styles.filtrosFila}>
          {[TODAS, ...lineas.map((l) => l.nombre)].map((l) => (
            <Chip key={l} texto={l} activo={filtro === l} onPress={() => setFiltro(l)} />
          ))}
        </ScrollView>
      )}

      <View style={styles.cuerpo}>
        {error && !unidades ? (
          <EstadoVacio icono="cloud-offline-outline" titulo="Sin conexión" mensaje={error}>
            <Boton titulo="Reintentar" secundario icono="refresh" onPress={() => void recargar()} />
          </EstadoVacio>
        ) : !mapaDisponible ? (
          <SinMapa unidades={unidades ? visibles : null} />
        ) : (
          <>
            <MapaUnidades unidades={visibles} trazos={trazos} paradas={paradas} enfoque={filtro} miUnidad={miUnidad} miUbicacion={miUbicacion} />
            {unidades && visibles.length === 0 && (
              <View style={styles.aviso}>
                <BannerAviso
                  titulo="No hay unidades en ruta"
                  mensaje={filtro === TODAS ? "Aparecerán cuando un chofer empiece su turno." : `Ninguna unidad de ${filtro} está en ruta ahora.`}
                  icono="bus-outline"
                />
              </View>
            )}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

/** APK sin WebView (build viejo): la lista de unidades en lugar del mapa. */
function SinMapa({ unidades }: { unidades: UnidadMapa[] | null }) {
  return (
    <ScrollView contentContainerStyle={styles.sinMapa}>
      <BannerAviso tono="aviso" icono="map-outline" titulo="Actualiza la app para ver el mapa" mensaje="Esta versión no trae el mapa. Mientras tanto, estas son las unidades en ruta." />
      {!unidades ? (
        <EstadoCargando />
      ) : unidades.length === 0 ? (
        <EstadoVacio icono="bus-outline" titulo="No hay unidades en ruta" mensaje="Aparecerán cuando un chofer empiece su turno." />
      ) : (
        <Tarjeta style={styles.lista}>
          {unidades.map((u, i) => (
            <View key={u.unidadCodigo} style={i > 0 && styles.separador}>
              <FilaLista
                icono="bus-outline"
                titulo={u.placa}
                subtitulo={u.lineaNombre}
                valor={`${u.lat.toFixed(4)}, ${u.lng.toFixed(4)}`}
                detalleValor={formatearFechaHora(u.actualizadoEn)}
              />
            </View>
          ))}
        </Tarjeta>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colors.fondo },
  encabezado: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12, gap: 2 },
  suave: { color: colors.textoSuave },
  filtros: { flexGrow: 0 },
  filtrosFila: { gap: 8, paddingHorizontal: 20, paddingBottom: 12 },
  cuerpo: { flex: 1, paddingHorizontal: 20, paddingBottom: 16 },
  aviso: { position: "absolute", top: 12, left: 32, right: 32 },
  sinMapa: { gap: 16, paddingBottom: 16 },
  lista: { paddingVertical: 4 },
  separador: { borderTopWidth: 1, borderTopColor: colors.borde },
});
