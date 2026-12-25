import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { Tarjeta } from "@componentes/atoms/Tarjeta";
import { Segmentado } from "@componentes/molecules/Segmentado";
import { mapaDisponible } from "@componentes/organisms/MapaUnidades";
import { MapaConUbicacion } from "@componentes/organisms/MapaConUbicacion";
import { SelectorTramoInicio } from "@componentes/organisms/SelectorTramoInicio";
import { useUnidadesMapa } from "@hooks/useUnidadesMapa";
import { obtenerLineas } from "@nucleo/api/lineasApi";
import { useAuth } from "@nucleo/auth/AuthContext";
import { USE_MOCKS } from "@nucleo/config";
import { dibujoDelTramo, opcionesDelRecorrido } from "@nucleo/mapa/dibujoInicio";
import { aplicarParadasMock } from "@nucleo/mocks/v3/chofer";
import type { PasajeroNav, PasajeroTabsParams } from "@nucleo/navigation/types";
import { colors } from "@nucleo/theme";
import type { Linea, Sentido } from "@nucleo/types/lineas";
import { MapaScreen } from "../comunes/MapaScreen";

export function MapaPasajeroScreen() {
  return mapaDisponible ? <MapaPasajero /> : <MapaScreen />;
}

function MapaPasajero() {
  const navigation = useNavigation<PasajeroNav>();
  const abrir = useRoute<RouteProp<PasajeroTabsParams, "Mapa">>().params?.abrir;
  const { sesion } = useAuth();
  const { unidades, error, recargar } = useUnidadesMapa();
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [errorLineas, setErrorLineas] = useState(false);
  const [intento, setIntento] = useState(0);
  const [seleccion, setSeleccion] = useState<{ lineaCodigo: number; tramoCodigo: number } | null>(null);
  const [sentido, setSentido] = useState<Sentido>("ida");
  const [resaltada, setResaltada] = useState<{ codigo: number; vez: number } | null>(null);
  useEffect(() => {
    if (!abrir) return;
    setSeleccion({ lineaCodigo: abrir.lineaCodigo, tramoCodigo: abrir.tramoCodigo });
    setSentido(abrir.sentido ?? "ida");
    setResaltada(null);
  }, [abrir]);

  useEffect(() => {
    let vigente = true;
    obtenerLineas().then((lista) => {
      if (!vigente) return;
      setLineas(USE_MOCKS ? aplicarParadasMock(lista) : lista);
      setErrorLineas(false);
    }).catch(() => vigente && setErrorLineas(true));
    return () => { vigente = false; };
  }, [intento]);

  const linea = lineas.find((l) => l.codigo === seleccion?.lineaCodigo) ?? null;
  const tramo = linea?.tramos.find((t) => t.codigo === seleccion?.tramoCodigo) ?? null;
  const trazosDeRed = useMemo(
    () => lineas.flatMap((l) => l.tramos.flatMap((t) => dibujoDelTramo(l, t).trazos)),
    [lineas],
  );
  const dibujo = useMemo(() => {
    if (tramo) return dibujoDelTramo(linea, tramo, sentido);
    return { trazos: trazosDeRed, paradas: [], extremos: [] };
  }, [linea, tramo, sentido, trazosDeRed]);
  const trazosMapa = useMemo(
    () => (tramo
      ? dibujo.trazos.map((t) => ({ ...t, enfasis: "seleccionada" as const }))
      : trazosDeRed.map((t) => ({ ...t, enfasis: "contexto" as const }))),
    [trazosDeRed, tramo, dibujo],
  );
  const visibles = useMemo(() => (unidades ?? [])
    .filter((u) => !seleccion || (u.lineaCodigo === seleccion.lineaCodigo && u.tramoCodigo === seleccion.tramoCodigo))
    .map((u) => ({
      ...u,
      tramoNombre: lineas.find((l) => l.codigo === u.lineaCodigo)?.tramos.find((t) => t.codigo === u.tramoCodigo)?.nombre,
    })), [unidades, seleccion, lineas]);
  const tocarUnidad = (codigo: number) => {
    const unidad = visibles.find((u) => u.unidadCodigo === codigo);
    if (unidad?.lineaCodigo != null && unidad.tramoCodigo != null && unidad.tramoNombre && unidad.sentido) {
      setSeleccion({ lineaCodigo: unidad.lineaCodigo, tramoCodigo: unidad.tramoCodigo });
      setSentido(unidad.sentido);
    }
    setResaltada((prev) => ({ codigo, vez: (prev?.vez ?? 0) + 1 }));
  };
  const cantidad = unidades
    ? `${visibles.length} ${visibles.length === 1 ? "autobús en ruta" : "autobuses en ruta"}`
    : "Buscando autobuses…";

  return (
    <SafeAreaView style={styles.raiz} edges={["top"]}>
      <View style={styles.contenido}>
        <View style={styles.fila}>
          <AppText variant="titulo" style={styles.flex}>Mapa</AppText>
          <AppText variant="etiqueta" accessibilityLiveRegion="polite">{error ? "Sin señal de unidades" : cantidad}</AppText>
        </View>
          <Tarjeta style={styles.panel}>
            <SelectorTramoInicio
              lineas={lineas}
              linea={linea}
              tramo={tramo}
              categoria={sesion?.usuario.categoria ?? "general"}
              onElegir={(l, t, s) => {
                setSeleccion({ lineaCodigo: l.codigo, tramoCodigo: t.codigo });
                setSentido(s);
                setResaltada(null);
              }}
              onVerTodos={() => { setSeleccion(null); setResaltada(null); }}
              sentido={sentido}
            />
            {tramo && (
              <Segmentado opciones={opcionesDelRecorrido(tramo)} valor={sentido}
                onChange={(s) => { setSentido(s); setResaltada(null); }} />
            )}
            <AppText variant="etiqueta">La selección solo explora el mapa; el trayecto asignado lo define el chofer.</AppText>
            {errorLineas && <Boton titulo="Reintentar carga de tramos" secundario onPress={() => setIntento((n) => n + 1)} />}
            {error && <Boton titulo="Actualizar autobuses" secundario onPress={() => void recargar()} />}
          </Tarjeta>
        <MapaConUbicacion
          {...dibujo}
          trazos={trazosMapa}
          extremos={tramo ? dibujo.extremos : undefined}
          enfoque={`${linea?.codigo}-${tramo?.codigo}-${sentido}`}
          unidades={visibles}
          resaltada={resaltada}
          onTocarUnidad={tocarUnidad}
          colorUnidades={colors.primario}
          encuadrarSeleccion
          controlesMapa={<LeyendaMapa />}
        />
        <Boton titulo="Explorar destino en el mapa" icono="location-outline"
          onPress={() => navigation.navigate("Destino", { elegirEnMapa: { vez: Date.now() } })} />
      </View>
    </SafeAreaView>
  );
}

function LeyendaMapa() {
  return (
    <View
      accessible
      accessibilityLabel="Leyenda del mapa: trayecto seleccionado, parada, autobús y tu ubicación."
      style={styles.leyenda}
    >
      <View style={styles.itemLeyenda}>
        <View style={styles.simboloLinea} />
        <AppText style={styles.textoLeyenda}>Trayecto seleccionado</AppText>
      </View>
      <View style={styles.itemLeyenda}>
        <View style={styles.simboloParada} />
        <AppText style={styles.textoLeyenda}>Parada</AppText>
      </View>
      <View style={styles.itemLeyenda}>
        <View style={styles.simboloBus}><Ionicons name="bus" size={12} color={colors.blanco} /></View>
        <AppText style={styles.textoLeyenda}>Autobús</AppText>
      </View>
      <View style={styles.itemLeyenda}>
        <View style={styles.simboloUbicacion} />
        <AppText style={styles.textoLeyenda}>Ubicación</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colors.fondo },
  contenido: { flex: 1, paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  panel: { padding: 8, gap: 4 },
  fila: { flexDirection: "row", alignItems: "center", gap: 8 },
  flex: { flex: 1 },
  leyenda: {
    maxWidth: 210, flexDirection: "row", flexWrap: "wrap", alignItems: "center",
    gap: 8, padding: 8, borderRadius: 12, backgroundColor: colors.blanco,
  },
  itemLeyenda: { flexDirection: "row", alignItems: "center", gap: 4 },
  textoLeyenda: { color: colors.texto, fontSize: 11, fontWeight: "600" },
  simboloLinea: { width: 18, height: 0, borderTopWidth: 2, borderStyle: "dashed", borderColor: colors.primario },
  simboloParada: { width: 12, height: 12, borderRadius: 6, borderWidth: 3, borderColor: colors.primario },
  simboloBus: {
    width: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center",
    backgroundColor: colors.primario,
  },
  simboloUbicacion: {
    width: 12, height: 12, borderRadius: 6, borderWidth: 3,
    borderColor: colors.blanco, backgroundColor: "#2563EB",
  },
});
