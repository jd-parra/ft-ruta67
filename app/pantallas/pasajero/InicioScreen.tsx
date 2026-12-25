import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useIsFocused, useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { Tarjeta } from "@componentes/atoms/Tarjeta";
import { BannerAviso } from "@componentes/molecules/BannerAviso";
import { CajaUnidad } from "@componentes/molecules/CajaUnidad";
import { EstadoCargando, EstadoVacio } from "@componentes/molecules/EstadoVacio";
import { Segmentado } from "@componentes/molecules/Segmentado";
import { mapaDisponible } from "@componentes/organisms/MapaUnidades";
import { SelectorTramoInicio, type OpcionGuardada } from "@componentes/organisms/SelectorTramoInicio";
import { MapaConUbicacion } from "@componentes/organisms/MapaConUbicacion";
import { useTramoEnVivo, type TramoElegido } from "@hooks/useTramoEnVivo";
import { useTramosGuardados } from "@hooks/useTramosGuardados";
import { mensajeDeError } from "@nucleo/api/errores";
import { obtenerLineas } from "@nucleo/api/lineasApi";
import { useAuth } from "@nucleo/auth/AuthContext";
import { USE_MOCKS } from "@nucleo/config";
import type { PasajeroNav, PasajeroTabsParams } from "@nucleo/navigation/types";
import { dibujoDelTramo, opcionesDelRecorrido } from "@nucleo/mapa/dibujoInicio";
import { sinSenal } from "@nucleo/mapa/tramoEnVivo";
import { claveGuardado, estaGuardado, guardadosConTramo } from "@nucleo/mapa/tramosGuardados";
import { aplicarParadasMock } from "@nucleo/mocks/v3/chofer";
import { colors, radius } from "@nucleo/theme";
import type { Linea, Sentido, Tramo, TramoEnVivo } from "@nucleo/types/lineas";
import type { UnidadMapa } from "@nucleo/types/mapa";

type Vista = "mapa" | "cajas";

/** Inicio del pasajero (contrato §13, pasajero 3): mapa interactivo del tramo elegido, o sus autobuses en cajas. */
export function InicioScreen() {
  const navigation = useNavigation<PasajeroNav>();
  const { sesion } = useAuth();
  const { guardados, enRuta: enRutaGuardados, guardando, cargarInicio, alternar } = useTramosGuardados();
  const enfocada = useIsFocused();
  const categoria = sesion?.usuario.categoria ?? "general";
  const primerNombre = sesion?.usuario.nombre.split(" ")[0] ?? "";

  const [lineas, setLineas] = useState<Linea[] | null>(null);
  const [errorLineas, setErrorLineas] = useState<string | null>(null);
  const [intentoLineas, setIntentoLineas] = useState(0);
  const [elegido, setElegido] = useState<TramoElegido | null>(null);
  const [vista, setVista] = useState<Vista>("mapa");
  const [sentido, setSentido] = useState<Sentido>("ida");
  const [resaltada, setResaltada] = useState<{ codigo: number; vez: number } | null>(null);
  const [errorEstrella, setErrorEstrella] = useState<string | null>(null);

  // Al abrir: GET /inicio (los guardados y el primero, `abierto`) junto con todas las líneas para el selector.
  useEffect(() => {
    let vigente = true;
    Promise.all([obtenerLineas(), cargarInicio()])
      .then(([lista, inicio]) => {
        if (!vigente) return;
        // Con mocks, las paradas que puso el chofer (backend simulado) también se ven aquí, como en el Mapa.
        setLineas(USE_MOCKS ? aplicarParadasMock(lista) : lista);
        setErrorLineas(null);
        // Abre `abierto` (el primero de los guardados); sin guardados, el primer tramo de la lista.
        const primera = lista.find((l) => l.tramos.length);
        const abierto = inicio.abierto
          ? { lineaCodigo: inicio.abierto.linea.codigo, tramoCodigo: inicio.abierto.tramo.codigo }
          : primera ? { lineaCodigo: primera.codigo, tramoCodigo: primera.tramos[0].codigo } : null;
        setElegido((prev) => prev ?? abierto);
      })
      .catch((e) => vigente && setErrorLineas(mensajeDeError(e, "No se pudieron cargar las líneas")));
    return () => {
      vigente = false;
    };
  }, [intentoLineas, cargarInicio]);

  // Al volver a Inicio (p. ej. desde Perfil) se actualizan los guardados y su «N en ruta», sin cambiar el tramo abierto.
  // «Ver en Inicio» desde ¿A dónde vas?: abre ese tramo.
  const abrir = useRoute<RouteProp<PasajeroTabsParams, "Inicio">>().params?.abrir;
  useEffect(() => {
    if (!abrir) return;
    setElegido({ lineaCodigo: abrir.lineaCodigo, tramoCodigo: abrir.tramoCodigo });
    setSentido(abrir.sentido ?? "ida");
    setVista("mapa");
    setResaltada(null);
    setErrorEstrella(null);
    // `vez` cambia en cada toque.
  }, [abrir?.vez]);

  const yaEnfocada = useRef(false);
  useEffect(() => {
    if (!enfocada) return;
    if (yaEnfocada.current) cargarInicio().catch(() => undefined);
    yaEnfocada.current = true;
  }, [enfocada, cargarInicio]);

  const { vivo, error, cargando, ahora, recargar } = useTramoEnVivo(elegido, { token: sesion?.token ?? null, activo: enfocada });

  const linea = lineas?.find((l) => l.codigo === elegido?.lineaCodigo) ?? null;
  // El tramo en vivo trae los cambios de `tramo:actualizado`; mientras carga, el de la lista.
  // Con mocks no llega `tramo:actualizado` y el en vivo no trae las paradas del chofer: se usa la lista.
  const tramoDeLista = linea?.tramos.find((t) => t.codigo === elegido?.tramoCodigo) ?? null;
  const tramo = (USE_MOCKS ? tramoDeLista : vivo?.tramo) ?? tramoDeLista;
  const { trazos, paradas, extremos } = useMemo(() => dibujoDelTramo(linea, tramo, sentido), [linea, tramo, sentido]);
  const unidadesMapa = useMemo(() => (vivo ? unidadesParaMapa(vivo, ahora) : []), [vivo, ahora]);

  const elegir = (l: Linea, t: Tramo, s: Sentido) => {
    setElegido({ lineaCodigo: l.codigo, tramoCodigo: t.codigo });
    setSentido(s);
    setResaltada(null);
    setErrorEstrella(null);
  };

  const guardado = Boolean(elegido && guardados && estaGuardado(guardados, elegido.lineaCodigo, elegido.tramoCodigo));
  const tocarEstrella = () => {
    if (!elegido) return;
    setErrorEstrella(null);
    // El límite de 10 lo pone el backend: su mensaje se muestra tal cual (§4).
    alternar(elegido.lineaCodigo, elegido.tramoCodigo).catch((e) => setErrorEstrella(mensajeDeError(e, "No se pudo guardar el tramo")));
  };

  // «Tus tramos» del selector: el abierto cuenta con lo que llega en vivo; los demás, con el último GET /inicio.
  const opcionesGuardadas = useMemo<OpcionGuardada[]>(
    () => (lineas && guardados ? guardadosConTramo(guardados, lineas) : []).map(({ guardado: g, linea: l, tramo: t }) => ({
      linea: l,
      tramo: t,
      enRuta: vivo && vivo.linea.codigo === l.codigo && vivo.tramo.codigo === t.codigo
        ? vivo.enRuta
        : enRutaGuardados[claveGuardado(g)] ?? null,
    })),
    [lineas, guardados, enRutaGuardados, vivo],
  );

  const tocarUnidad = (codigo: number) => {
    const unidad = vivo?.unidades.find((u) => u.unidadCodigo === codigo);
    if (unidad?.sentido) setSentido(unidad.sentido);
    setResaltada((prev) => ({ codigo, vez: (prev?.vez ?? 0) + 1 }));
    // Desde una caja: se va al mapa para verla, si tiene ubicación.
    if (mapaDisponible && unidadesMapa.some((u) => u.unidadCodigo === codigo)) setVista("mapa");
  };

  const clave = elegido ? `${elegido.lineaCodigo}-${elegido.tramoCodigo}-${sentido}` : "ninguno";
  const enRuta = vivo
    ? `${vivo.enRuta} ${vivo.enRuta === 1 ? "autobús" : "autobuses"} en ruta · ${vivo.enParada} en parada`
    : cargando ? "Actualizando actividad en vivo…" : "";
  const mostrandoMapa = mapaDisponible && vista === "mapa";

  return (
    <SafeAreaView style={styles.raiz} edges={["top"]}>
      <View style={styles.encabezado}>
        <AppText variant="subtitulo" style={styles.flex}>{primerNombre ? `Hola, ${primerNombre}` : "Inicio"}</AppText>
      </View>

      {errorLineas && !lineas ? (
        <EstadoVacio icono="cloud-offline-outline" titulo="Sin conexión" mensaje={errorLineas}>
          <Boton titulo="Reintentar" secundario icono="refresh" onPress={() => setIntentoLineas((n) => n + 1)} />
        </EstadoVacio>
      ) : !lineas ? (
        <EstadoCargando />
      ) : (
        <>
          <Tarjeta style={styles.controles}>
            <View style={styles.filaSelector}>
              <View style={styles.flex}>
                <SelectorTramoInicio lineas={lineas} guardados={opcionesGuardadas} linea={linea} tramo={tramo}
                  categoria={categoria} onElegir={elegir} sentido={sentido}
                  tramoEnVivo={vivo}
                  guardando={guardando || !guardados}
                  onGuardar={(l, t) => alternar(l.codigo, t.codigo)}
                  onVerMapa={mapaDisponible ? (l, t, s) => navigation.navigate("Mapa", {
                    abrir: { lineaCodigo: l.codigo, tramoCodigo: t.codigo, sentido: s, vez: Date.now() },
                  }) : undefined} />
              </View>
              <Pressable
                onPress={tocarEstrella}
                disabled={!elegido || !guardados || guardando}
                accessibilityRole="button"
                accessibilityLabel={guardado ? "Quitar de tus tramos" : "Guardar tramo"}
                accessibilityState={{ selected: guardado, disabled: !elegido || !guardados || guardando }}
                style={({ pressed }) => [styles.redondo, styles.estrella, (guardando || pressed) && { opacity: 0.6 }]}
              >
                <Ionicons name={guardado ? "star" : "star-outline"} size={22} color={guardado ? colors.aviso : colors.primarioOscuro} />
              </Pressable>
            </View>
            {errorEstrella && (
              <Pressable onPress={() => setErrorEstrella(null)} accessibilityRole="alert" accessibilityHint="Toca para cerrar">
                <BannerAviso tono="error" icono="star-outline" titulo="No se guardó el tramo" mensaje={errorEstrella} />
              </Pressable>
            )}
            {!!enRuta && <View style={styles.enRuta}>
              <Ionicons name="bus-outline" size={14} color={colors.primarioOscuro} />
              <AppText variant="etiqueta" style={styles.textoAccion} accessibilityLiveRegion="polite">{enRuta}</AppText>
            </View>}
            {mostrandoMapa && error && !vivo && <BannerAviso tono="error" icono="cloud-offline-outline" titulo="Sin conexión" mensaje={error} />}
          </Tarjeta>

          {mapaDisponible && <View style={styles.pestanas}>
            <Segmentado<Vista> opciones={[{ valor: "mapa", texto: "Mapa" }, { valor: "cajas", texto: "Autobuses" }]}
              valor={vista} onChange={setVista} />
          </View>}
          <View style={styles.cuerpo}>
            <View style={styles.flex}>
              {mapaDisponible && (
                <View
                  style={[StyleSheet.absoluteFill, !mostrandoMapa && styles.mapaOculto]}
                  pointerEvents={mostrandoMapa ? "auto" : "none"}
                  importantForAccessibility={mostrandoMapa ? "auto" : "no-hide-descendants"}
                  accessibilityElementsHidden={!mostrandoMapa}
                >
                  <MapaConUbicacion
                    unidades={unidadesMapa}
                    trazos={trazos.map((t) => ({ ...t, enfasis: "seleccionada" as const }))}
                    paradas={paradas}
                    extremos={extremos}
                    enfoque={clave}
                    colorUnidades={colors.primario}
                    resaltada={resaltada}
                    onTocarUnidad={tocarUnidad}
                    encuadrarSeleccion
                    controlesMapa={tramo && (
                      <View style={styles.filaVista}>
                        {opcionesDelRecorrido(tramo).map(({ valor, texto }) => (
                          <ChipDireccion key={valor} activo={sentido === valor} texto={texto}
                            onPress={() => { setSentido(valor); setResaltada(null); }} />
                        ))}
                      </View>
                    )}
                  />
                </View>
              )}

              {!mostrandoMapa && (
                <Cajas
                  vivo={vivo}
                  error={error}
                  cargando={cargando}
                  ahora={ahora}
                  resaltada={resaltada?.codigo ?? null}
                  onTocar={tocarUnidad}
                  onReintentar={recargar}
                />
              )}
            </View>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

function ChipDireccion({ activo, texto, onPress }: { activo: boolean; texto: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: activo }}
      style={[styles.chipDireccion, activo && styles.chipDireccionActivo]}
    >
      <AppText numberOfLines={1} adjustsFontSizeToFit style={[styles.textoDireccion, activo && styles.textoDireccionActivo]}>
        {texto}
      </AppText>
    </Pressable>
  );
}

interface PropsCajas {
  vivo: TramoEnVivo | null;
  error: string | null;
  cargando: boolean;
  ahora: number;
  resaltada: number | null;
  onTocar: (codigo: number) => void;
  onReintentar: () => void;
}

function Cajas({ vivo, error, cargando, ahora, resaltada, onTocar, onReintentar }: PropsCajas) {
  if (error && !vivo) {
    return (
      <EstadoVacio icono="cloud-offline-outline" titulo="Sin conexión" mensaje={error}>
        <Boton titulo="Reintentar" secundario icono="refresh" onPress={onReintentar} />
      </EstadoVacio>
    );
  }
  if (!vivo) return cargando ? <EstadoCargando /> : null;
  if (vivo.unidades.length === 0) {
    return (
      <ScrollView contentContainerStyle={styles.listaCajas}>
        <Tarjeta style={styles.vacio}>
          <EstadoVacio icono="bus-outline" titulo="Ningún autobús en este tramo" mensaje="Aparecerán aquí cuando un chofer empiece su turno." />
        </Tarjeta>
      </ScrollView>
    );
  }
  return (
    <ScrollView contentContainerStyle={styles.listaCajas}>
      {!mapaDisponible && (
        <BannerAviso tono="aviso" icono="map-outline" titulo="Actualiza la app para ver el mapa" mensaje="Esta versión no trae el mapa. Mientras tanto, estos son los autobuses del tramo." />
      )}
      {vivo.unidades.map((u) => (
        <CajaUnidad
          key={u.unidadCodigo}
          unidad={u}
          ahora={ahora}
          resaltada={u.unidadCodigo === resaltada}
          onPress={mapaDisponible && u.ubicacion && !sinSenal(u, ahora) ? () => onTocar(u.unidadCodigo) : undefined}
        />
      ))}
    </ScrollView>
  );
}

/** Unidades con ubicación reciente, con «hacia …» como texto del marcador (todas son de la misma línea). */
function unidadesParaMapa(vivo: TramoEnVivo, ahora: number): UnidadMapa[] {
  return vivo.unidades.flatMap((u) =>
    u.ubicacion && !sinSenal(u, ahora)
      ? [{
          unidadCodigo: u.unidadCodigo, placa: u.placa, lineaNombre: vivo.linea.nombre,
          tramoNombre: vivo.tramo.nombre, sentido: u.sentido, hacia: u.hacia,
          lat: u.ubicacion.lat, lng: u.ubicacion.lng, actualizadoEn: u.ubicacion.actualizadoEn,
        }]
      : []
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colors.fondo },
  flex: { flex: 1, minWidth: 0 },
  encabezado: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 6 },
  redondo: { padding: 8, borderRadius: radius.pill, backgroundColor: colors.primarioClaro },
  estrella: { padding: 11 },
  controles: { marginHorizontal: 12, padding: 8, gap: 6, marginBottom: 8 },
  filaSelector: { flexDirection: "row", alignItems: "center", gap: 6 },
  filaVista: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 6, maxWidth: "70%", minWidth: 0 },
  chipDireccion: {
    maxWidth: "100%", minWidth: 0, minHeight: 40, flexDirection: "row", alignItems: "center",
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.primarioClaro,
  },
  chipDireccionActivo: { backgroundColor: colors.primario },
  textoDireccion: { flexShrink: 1, fontSize: 12, fontWeight: "700", color: colors.primarioOscuro },
  textoDireccionActivo: { color: colors.blanco },
  pestanas: { marginHorizontal: 12, marginBottom: 8 },
  enRuta: { flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4 },
  cuerpo: { flex: 1, paddingHorizontal: 12, paddingBottom: 8 },
  textoAccion: { color: colors.primarioOscuro, fontWeight: "700" },
  vacio: { padding: 0 },
  mapaOculto: { opacity: 0 },
  listaCajas: { gap: 10, paddingBottom: 8 },
});
