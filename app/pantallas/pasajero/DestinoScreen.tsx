import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useIsFocused, useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { BannerAviso } from "@componentes/molecules/BannerAviso";
import { CampoFormulario } from "@componentes/molecules/CampoFormulario";
import { EstadoCargando, EstadoVacio } from "@componentes/molecules/EstadoVacio";
import { Segmentado } from "@componentes/molecules/Segmentado";
import { TarjetaDestino } from "@componentes/molecules/TarjetaDestino";
import { mapaDisponible } from "@componentes/organisms/MapaUnidades";
import { MapaConUbicacion } from "@componentes/organisms/MapaConUbicacion";
import { useDestinoEnVivo } from "@hooks/useDestinoEnVivo";
import { useTramosGuardados } from "@hooks/useTramosGuardados";
import { buscarLugares, buscarRutasAlDestino } from "@nucleo/api/destinoApi";
import { mensajeDeError } from "@nucleo/api/errores";
import { obtenerLineas } from "@nucleo/api/lineasApi";
import { useAuth } from "@nucleo/auth/AuthContext";
import { opcionesDe, textoDistancia } from "@nucleo/mapa/destino";
import { dibujoDelTramo } from "@nucleo/mapa/dibujoInicio";
import { estadoUnidad, sinSenal } from "@nucleo/mapa/tramoEnVivo";
import { estaGuardado } from "@nucleo/mapa/tramosGuardados";
import type { PasajeroNav, PasajeroTabsParams } from "@nucleo/navigation/types";
import { colors, radius } from "@nucleo/theme";
import { ubicacionActual } from "@nucleo/ubicacion/ubicacionActual";
import type { Linea } from "@nucleo/types/lineas";
import type { Punto, UnidadMapa } from "@nucleo/types/mapa";
import type { LugarBuscado, OpcionDestino } from "@nucleo/types/pasajero";

type Vista = "rutas" | "mapa";
interface Destino {
  nombre: string;
  punto: Punto;
}

const ESPERA_BUSQUEDA_MS = 400;
const MIN_LETRAS = 3;
const RELOJ_MS = 30_000;
const claveOpcion = (o: OpcionDestino) => `${o.linea.codigo}-${o.tramo.codigo}-${o.sentido}`;

/**
 * ¿A dónde vas? (contrato §13 pasajero 4 y §9): una dirección (`GET /lugares/buscar`) o un pin en el mapa,
 * con «desde mi ubicación» opcional, y los tramos que van hacia allá (`GET /destino`) con sus autobuses en vivo.
 * La app nunca llama a Nominatim: lo hace el backend.
 */
export function DestinoScreen() {
  const { sesion } = useAuth();
  const navigation = useNavigation<PasajeroNav>();
  const entradaMapa = useRoute<RouteProp<PasajeroTabsParams, "Destino">>().params?.elegirEnMapa;
  const enfocada = useIsFocused();
  const categoria = sesion?.usuario.categoria ?? "general";
  const { guardados, guardando, alternar } = useTramosGuardados();

  const [texto, setTexto] = useState("");
  const [consultaConfirmada, setConsultaConfirmada] = useState<{ texto: string } | null>(null);
  const [lugares, setLugares] = useState<LugarBuscado[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState<string | null>(null);

  const [eligiendoPin, setEligiendoPin] = useState(false);
  const [pin, setPin] = useState<Punto | null>(null);
  const [destino, setDestino] = useState<Destino | null>(null);

  const [desdeMiUbicacion, setDesdeMiUbicacion] = useState(false);
  const [origen, setOrigen] = useState<Punto | null>(null);
  const [errorOrigen, setErrorOrigen] = useState<string | null>(null);

  const [intento, setIntento] = useState(0);
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null);
  const [vista, setVista] = useState<Vista>("rutas");
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [lineas, setLineas] = useState<Linea[] | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());

  useEffect(() => {
    if (!entradaMapa) return;
    if (destino) setPin(destino.punto);
    setTexto("");
    setConsultaConfirmada(null);
    setErrorGuardar(null);
    setEligiendoPin(true);
    setDestino(null);
  }, [entradaMapa?.vez]);

  // Los recorridos (GET /lineas): para dibujar los tramos del resultado y saber si un autobús ya pasó el destino.
  useEffect(() => {
    obtenerLineas().then(setLineas).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!enfocada) return;
    const reloj = setInterval(() => setAhora(Date.now()), RELOJ_MS);
    return () => clearInterval(reloj);
  }, [enfocada]);

  // Buscar mientras escribe, con una pausa para no pedir por cada letra.
  useEffect(() => {
    const q = texto.trim();
    if (destino || q.length < MIN_LETRAS) {
      setLugares(null);
      setBuscando(false);
      return;
    }
    let vigente = true;
    const confirmada = consultaConfirmada?.texto === q;
    setLugares(null);
    setBuscando(true);
    setErrorBusqueda(null);
    const espera = setTimeout(() => {
      buscarLugares(q, confirmada)
        .then((lista) => vigente && setLugares(lista))
        .catch((e) => vigente && setErrorBusqueda(mensajeDeError(e, "No se pudo buscar esa dirección")))
        .finally(() => vigente && setBuscando(false));
    }, confirmada ? 0 : ESPERA_BUSQUEDA_MS);
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [texto, destino, consultaConfirmada]);

  // «Desde mi ubicación»: el origen hace que solo salgan los tramos que pasan por donde estás antes que por el destino.
  useEffect(() => {
    if (!desdeMiUbicacion) {
      setOrigen(null);
      return;
    }
    let vigente = true;
    ubicacionActual()
      .then((p) => vigente && setOrigen(p))
      .catch((e) => {
        if (!vigente) return;
        setErrorOrigen(e instanceof Error ? e.message : "No se pudo obtener tu ubicación.");
        setDesdeMiUbicacion(false);
      });
    return () => {
      vigente = false;
    };
  }, [desdeMiUbicacion]);

  const origenElegido = desdeMiUbicacion ? origen : null;
  const consulta = useMemo(() => destino && (!desdeMiUbicacion || origenElegido)
    ? { punto: destino.punto, origen: origenElegido, intento }
    : null, [destino, desdeMiUbicacion, origenElegido, intento]);
  const [respuesta, setRespuesta] = useState<{
    consulta: typeof consulta;
    datos?: Awaited<ReturnType<typeof buscarRutasAlDestino>>;
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (!consulta) return;
    const control = new AbortController();
    buscarRutasAlDestino(consulta.punto, consulta.origen, control.signal)
      .then((datos) => !control.signal.aborted && setRespuesta({ consulta, datos }))
      .catch((e) => !control.signal.aborted && setRespuesta({ consulta, error: mensajeDeError(e, "No se pudo buscar cómo llegar") }));
    return () => control.abort();
  }, [consulta]);

  const actual = respuesta?.consulta === consulta ? respuesta : null;
  const soloDestino = actual?.datos?.soloDestino ?? false;
  const resultado = actual?.datos?.resultado ?? null;
  const enVivo = useDestinoEnVivo(soloDestino ? null : resultado, destino?.punto ?? null, lineas, { token: sesion?.token ?? null, activo: enfocada });
  const rutas = soloDestino ? resultado : enVivo;
  const soloCercanos = Boolean(rutas && !rutas.exactos.length && rutas.cercanos.length);
  const opciones = useMemo(() => {
    if (!rutas) return [];
    const lista = opcionesDe(rutas);
    return soloDestino || soloCercanos ? [...lista].sort((a, b) => a.distanciaDestinoM - b.distanciaDestinoM) : lista;
  }, [rutas, soloDestino, soloCercanos]);
  const seleccionada = opciones.find((o) => claveOpcion(o) === seleccion) ?? opciones[0];

  const elegirLugar = (l: LugarBuscado) => {
    setTexto(l.nombre);
    setPin(null);
    setDestino({ nombre: l.nombre, punto: { lat: l.lat, lng: l.lng } });
    setEligiendoPin(false);
  };

  const cambiarDestino = (editarPin = Boolean(destino?.punto === pin)) => {
    setDestino(null);
    setErrorGuardar(null);
    setEligiendoPin(editarPin);
    if (!editarPin) {
      setTexto("");
      setConsultaConfirmada(null);
    }
  };

  const verEnInicio = (o: OpcionDestino) =>
    navigation.navigate("Inicio", { abrir: { lineaCodigo: o.linea.codigo, tramoCodigo: o.tramo.codigo, sentido: o.sentido, vez: Date.now() } });

  const guardar = (o: OpcionDestino) => {
    setErrorGuardar(null);
    // El límite de 10 lo pone el backend: su mensaje se muestra tal cual (§4).
    alternar(o.linea.codigo, o.tramo.codigo).catch((e) => setErrorGuardar(mensajeDeError(e, "No se pudo guardar el tramo")));
  };

  const dibujo = useMemo(() => dibujoDelResultado(seleccionada, lineas, ahora, soloDestino), [seleccionada, lineas, ahora, soloDestino]);

  return (
    <SafeAreaView style={styles.raiz} edges={["top"]}>
      <View style={styles.encabezado}>
        <AppText variant="titulo">¿A dónde vas?</AppText>
      </View>

      <View style={styles.controles}>
        {destino ? (
          <Pressable onPress={() => cambiarDestino()} accessibilityRole="button" accessibilityHint="Toca para cambiar el destino" style={styles.destino}>
            <Ionicons name="location" size={20} color={colors.primario} />
            <View style={styles.flex}>
              <AppText variant="etiqueta">Vas a</AppText>
              <AppText style={styles.negrita} numberOfLines={1}>{destino.nombre}</AppText>
            </View>
            <AppText style={styles.enlace}>Cambiar</AppText>
          </Pressable>
        ) : (
          <CampoFormulario
            etiqueta="Dirección o lugar"
            icono="search"
            value={texto}
            onChangeText={(valor) => {
              setConsultaConfirmada(null);
              setTexto(valor);
            }}
            onSubmitEditing={() => setConsultaConfirmada({ texto: texto.trim() })}
            placeholder="Hospital, plaza, parada…"
            returnKeyType="search"
            autoCorrect={false}
          />
        )}
        <View style={styles.fila}>
          {!destino && !eligiendoPin && texto.trim().length >= MIN_LETRAS && (
            <Chip activo={false} icono="search" texto="Buscar dirección"
              onPress={() => setConsultaConfirmada({ texto: texto.trim() })} />
          )}
          <Chip
            activo={desdeMiUbicacion}
            icono="navigate-outline"
            texto={desdeMiUbicacion && !origen ? "Buscando tu ubicación…" : "Desde mi ubicación"}
            onPress={() => {
              setErrorOrigen(null);
              setDesdeMiUbicacion((v) => !v);
            }}
          />
          {!destino && mapaDisponible && (
            <Chip activo={eligiendoPin} icono="pin-outline" texto="Pin en el mapa" onPress={() => setEligiendoPin((v) => !v)} />
          )}
        </View>
        {errorOrigen && <AppText style={styles.error}>{errorOrigen}</AppText>}
      </View>

      <View style={styles.cuerpo}>
        {!destino ? (
          eligiendoPin && mapaDisponible ? (
            <View style={styles.flex}>
              <AppText variant="etiqueta">Toca el mapa para poner el pin donde vas y muévelo si hace falta.</AppText>
              <View style={[styles.mapa, styles.flex]}>
                <MapaConUbicacion unidades={[]} punto={pin} onElegirPunto={setPin} centrarPinInicial />
              </View>
              <Boton titulo="Buscar rutas hacia aquí" icono="bus-outline" deshabilitado={!pin}
                onPress={() => {
                  if (!pin) return;
                  setVista("rutas");
                  setDestino({ nombre: "Punto en el mapa", punto: pin });
                }} />
            </View>
          ) : (
            <ListaLugares texto={texto} lugares={lugares} buscando={buscando} error={errorBusqueda} onElegir={elegirLugar} />
          )
        ) : actual?.error ? (
          <EstadoVacio icono="cloud-offline-outline" titulo="No se pudo completar la búsqueda" mensaje={actual.error}>
            <Boton titulo="Reintentar" secundario icono="refresh" onPress={() => setIntento((n) => n + 1)} />
          </EstadoVacio>
        ) : !rutas ? (
          <EstadoCargando />
        ) : !seleccionada ? (
          <ScrollView>
            <EstadoVacio icono="bus-outline" titulo="Sin rutas cerca del destino" mensaje={soloDestino ? "La búsqueda con tu origen y la búsqueda solo por destino quedaron vacías." : "Prueba con un punto cercano o busca otra dirección."}>
              {mapaDisponible && <Boton titulo="Ajustar en el mapa" secundario icono="location-outline"
                onPress={() => { setPin(destino.punto); cambiarDestino(true); }} />}
              <Boton titulo="Buscar otra dirección" secundario onPress={() => cambiarDestino(false)} />
            </EstadoVacio>
          </ScrollView>
        ) : (
          <>
            <View style={styles.avisos}>
              {mapaDisponible && (
                <Segmentado<Vista> opciones={[{ valor: "rutas", texto: "Rutas" }, { valor: "mapa", texto: "Mapa" }]} valor={vista}
                  onChange={(v) => {
                    if (v === "mapa") setSeleccion(claveOpcion(seleccionada));
                    setVista(v);
                  }} />
              )}
              {soloDestino ? (
                <AppText variant="etiqueta">Rutas cerca del destino. La conexión desde tu ubicación está sin confirmar.</AppText>
              ) : soloCercanos && (
                <AppText variant="etiqueta">Rutas más cercanas al destino, ordenadas por distancia.</AppText>
              )}
              {errorGuardar && (
                <Pressable onPress={() => setErrorGuardar(null)} accessibilityRole="alert" accessibilityHint="Toca para cerrar">
                  <BannerAviso tono="error" icono="star-outline" titulo="No se guardó el tramo" mensaje={errorGuardar} />
                </Pressable>
              )}
            </View>
            {vista === "mapa" && mapaDisponible ? (
              <View style={[styles.mapa, styles.flex]}>
                {opciones.length > 1 && (
                  <SelectorRutaMapa opciones={opciones} seleccionada={seleccionada} onChange={setSeleccion} />
                )}
                <View>
                  <AppText style={styles.negrita} numberOfLines={1}>{seleccionada.tramo.nombre}</AppText>
                  <AppText variant="etiqueta" numberOfLines={2}>
                    {seleccionada.sentido === "ida" ? "Ida" : "Vuelta"} · Hacia {seleccionada.hacia}
                  </AppText>
                  <AppText variant="etiqueta" numberOfLines={2}>
                    {seleccionada.bajarseEn ? `Bajada: ${seleccionada.bajarseEn.nombre} · ` : "Distancia al destino: "}
                    {textoDistancia(seleccionada.distanciaDestinoM)}
                  </AppText>
                  <AppText variant="etiqueta">
                    {soloDestino ? "Conexión desde tu origen sin confirmar"
                      : !seleccionada.unidades.length ? "Sin autobuses activos hacia el destino"
                      : `${seleccionada.unidades.length} en camino · ${dibujo.unidades.length} con ubicación en el mapa`}
                  </AppText>
                  {!dibujo.trazos.length && <AppText variant="etiqueta">Recorrido sin trazado disponible</AppText>}
                </View>
                <MapaConUbicacion
                  unidades={dibujo.unidades}
                  trazos={dibujo.trazos}
                  extremos={dibujo.extremos}
                  paradaDescenso={seleccionada.bajarseEn}
                  punto={destino.punto}
                  etiquetaPunto="Destino"
                  encuadrarSeleccion
                  colorUnidades={colors.primario}
                  enfoque={`${destino.punto.lat},${destino.punto.lng},${claveOpcion(seleccionada)},${dibujo.trazos.length},${dibujo.extremos.length}`}
                />
              </View>
            ) : (
              <ScrollView contentContainerStyle={styles.lista}>
                {opciones.map((o) => (
                  <TarjetaDestino
                    key={claveOpcion(o)}
                    opcion={o}
                    categoria={categoria}
                    ahora={ahora}
                    guardado={Boolean(guardados && estaGuardado(guardados, o.linea.codigo, o.tramo.codigo))}
                    guardando={guardando}
                    soloDestino={soloDestino}
                    onVerEnInicio={soloDestino ? undefined : () => verEnInicio(o)}
                    onVerMapa={mapaDisponible ? () => { setSeleccion(claveOpcion(o)); setVista("mapa"); } : undefined}
                    onGuardar={() => guardar(o)}
                  />
                ))}
              </ScrollView>
            )}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

function ListaLugares({ texto, lugares, buscando, error, onElegir }: {
  texto: string;
  lugares: LugarBuscado[] | null;
  buscando: boolean;
  error: string | null;
  onElegir: (l: LugarBuscado) => void;
}) {
  if (error) return <EstadoVacio icono="cloud-offline-outline" titulo="Sin conexión" mensaje={error} />;
  if (texto.trim().length < MIN_LETRAS) {
    return (
      <EstadoVacio icono="search-outline" titulo="Busca tu destino"
        mensaje="Escribe una dirección o el nombre de un lugar, o pon un pin en el mapa. Te mostramos los autobuses que van hacia allá." />
    );
  }
  if (buscando || !lugares) return <EstadoCargando />;
  if (lugares.length === 0) {
    return <EstadoVacio icono="help-circle-outline" titulo="No encontramos ese lugar" mensaje="Prueba con otro nombre o pon el pin en el mapa." />;
  }
  return (
    <ScrollView contentContainerStyle={styles.lista} keyboardShouldPersistTaps="handled">
      {lugares.map((l) => (
        <Pressable key={`${l.fuente}-${l.nombre}-${l.lat}-${l.lng}`} onPress={() => onElegir(l)} accessibilityRole="button"
          style={({ pressed }) => [styles.lugar, pressed && { opacity: 0.8 }]}>
          <Ionicons name={l.fuente === "parada" ? "bus-outline" : "location-outline"} size={20} color={colors.primario} />
          <View style={styles.flex}>
            <AppText style={styles.negrita}>{l.nombre}</AppText>
            <AppText variant="etiqueta">{l.direccion}</AppText>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function Chip({ activo, icono, texto, onPress }: { activo: boolean; icono: keyof typeof Ionicons.glyphMap; texto: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: activo }}
      style={[styles.chip, activo && styles.chipActivo]}>
      <Ionicons name={icono} size={16} color={activo ? colors.blanco : colors.primarioOscuro} />
      <AppText style={[styles.chipTexto, activo && { color: colors.blanco }]}>{texto}</AppText>
    </Pressable>
  );
}

/** Lo que se dibuja en el mapa: el recorrido de cada opción en su sentido, dónde bajarse y los autobuses con señal. */
function dibujoDelResultado(o: OpcionDestino | undefined, lineas: Linea[] | null, ahora: number, soloDestino: boolean) {
  const linea = lineas?.find((l) => l.codigo === o?.linea.codigo) ?? null;
  const tramo = linea?.tramos.find((t) => t.codigo === o?.tramo.codigo) ?? null;
  const { trazos, extremos } = dibujoDelTramo(linea, tramo, o?.sentido);
  const unidades = soloDestino || !o ? [] : o.unidades.flatMap((u): UnidadMapa[] =>
      u.ubicacion && !sinSenal(u, ahora)
        ? [{
          unidadCodigo: u.unidadCodigo, placa: u.placa, lineaNombre: o.linea.nombre,
          tramoNombre: o.tramo.nombre, sentido: o.sentido, hacia: o.hacia,
          estadoTexto: estadoUnidad(u, ahora).texto, ...u.ubicacion,
        }]
        : []
  );
  return { trazos, extremos, unidades };
}

function SelectorRutaMapa({ opciones, seleccionada, onChange }: {
  opciones: OpcionDestino[]; seleccionada: OpcionDestino; onChange: (clave: string) => void;
}) {
  const indice = opciones.indexOf(seleccionada);
  const anterior = opciones[indice - 1];
  const siguiente = opciones[indice + 1];
  return (
    <View style={styles.rutaMapa}>
      <Pressable accessibilityRole="button" accessibilityLabel="Ruta anterior" disabled={!anterior}
        style={[styles.flecha, !anterior && styles.flechaInactiva]} onPress={() => anterior && onChange(claveOpcion(anterior))}>
        <Ionicons name="chevron-back" size={20} color={colors.primarioOscuro} />
      </Pressable>
      <AppText variant="etiqueta" accessibilityLiveRegion="polite">Ruta {indice + 1} de {opciones.length}</AppText>
      <Pressable accessibilityRole="button" accessibilityLabel="Ruta siguiente" disabled={!siguiente}
        style={[styles.flecha, !siguiente && styles.flechaInactiva]} onPress={() => siguiente && onChange(claveOpcion(siguiente))}>
        <Ionicons name="chevron-forward" size={20} color={colors.primarioOscuro} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colors.fondo },
  flex: { flex: 1, gap: 10 },
  encabezado: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6 },
  controles: { paddingHorizontal: 12, gap: 6, paddingBottom: 8 },
  fila: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  destino: {
    flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.blanco,
    borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1.5, borderColor: colors.primario,
  },
  negrita: { fontWeight: "700" },
  enlace: { fontWeight: "700", color: colors.primario },
  error: { color: colors.error },
  chip: {
    flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8,
    backgroundColor: colors.primarioClaro,
  },
  chipActivo: { backgroundColor: colors.primario },
  chipTexto: { fontWeight: "600", color: colors.primarioOscuro, fontSize: 13 },
  cuerpo: { flex: 1, paddingHorizontal: 12, paddingBottom: 8 },
  avisos: { gap: 6, paddingBottom: 6 },
  rutaMapa: { flexDirection: "row", alignItems: "center", gap: 10 },
  flecha: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, backgroundColor: colors.primarioClaro },
  flechaInactiva: { opacity: 0.4 },
  mapa: { overflow: "hidden", borderRadius: radius.md },
  lista: { gap: 10, paddingBottom: 8 },
  lugar: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.blanco, borderRadius: radius.md, padding: 12 },
});
