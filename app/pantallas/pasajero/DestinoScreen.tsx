import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { BannerAviso } from "@componentes/molecules/BannerAviso";
import { CampoFormulario } from "@componentes/molecules/CampoFormulario";
import { EstadoCargando, EstadoVacio } from "@componentes/molecules/EstadoVacio";
import { Segmentado } from "@componentes/molecules/Segmentado";
import { TarjetaDestino } from "@componentes/molecules/TarjetaDestino";
import { MapaUnidades, mapaDisponible } from "@componentes/organisms/MapaUnidades";
import { useDestinoEnVivo } from "@hooks/useDestinoEnVivo";
import { useTramosGuardados } from "@hooks/useTramosGuardados";
import { buscarLugares, resolverDestino } from "@nucleo/api/destinoApi";
import { mensajeDeError } from "@nucleo/api/errores";
import { obtenerLineas } from "@nucleo/api/lineasApi";
import { useAuth } from "@nucleo/auth/AuthContext";
import { opcionesDe, trazoDe } from "@nucleo/mapa/destino";
import { sinSenal } from "@nucleo/mapa/tramoEnVivo";
import { estaGuardado } from "@nucleo/mapa/tramosGuardados";
import type { PasajeroNav } from "@nucleo/navigation/types";
import { colors, radius } from "@nucleo/theme";
import { ubicacionActual } from "@nucleo/ubicacion/ubicacionActual";
import type { Linea } from "@nucleo/types/lineas";
import type { Parada, Punto, TrazoRuta, UnidadMapa } from "@nucleo/types/mapa";
import type { LugarBuscado, OpcionDestino } from "@nucleo/types/pasajero";

type Vista = "cajas" | "mapa";
interface Destino {
  nombre: string;
  punto: Punto;
}

const ESPERA_BUSQUEDA_MS = 400;
const MIN_LETRAS = 3;
const RELOJ_MS = 30_000;

/**
 * ¿A dónde vas? (contrato §13 pasajero 4 y §9): una dirección (`GET /lugares/buscar`) o un pin en el mapa,
 * con «desde mi ubicación» opcional, y los tramos que van hacia allá (`GET /destino`) con sus autobuses en vivo.
 * La app nunca llama a Nominatim: lo hace el backend.
 */
export function DestinoScreen() {
  const { sesion } = useAuth();
  const navigation = useNavigation<PasajeroNav>();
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

  const [resultado, setResultado] = useState<Awaited<ReturnType<typeof resolverDestino>> | null>(null);
  const [cargando, setCargando] = useState(false);
  const [errorDestino, setErrorDestino] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null);
  const [vista, setVista] = useState<Vista>("cajas");
  const [lineas, setLineas] = useState<Linea[] | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());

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
      setErrorOrigen(null);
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

  // GET /destino al elegir el destino (o al cambiar el origen).
  const esperandoOrigen = desdeMiUbicacion && !origen;
  useEffect(() => {
    if (!destino || esperandoOrigen) return;
    let vigente = true;
    setCargando(true);
    setErrorDestino(null);
    setResultado(null);
    resolverDestino(destino.punto, origen)
      .then((r) => vigente && setResultado(r))
      .catch((e) => vigente && setErrorDestino(mensajeDeError(e, "No se pudo buscar cómo llegar")))
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
  }, [destino, origen, esperandoOrigen, intento]);

  const enVivo = useDestinoEnVivo(resultado, destino?.punto ?? null, lineas, { token: sesion?.token ?? null, activo: enfocada });
  const opciones = useMemo(() => (enVivo ? opcionesDe(enVivo) : []), [enVivo]);
  const soloCercanos = Boolean(enVivo && enVivo.exactos.length === 0 && enVivo.cercanos.length > 0);

  const elegirLugar = (l: LugarBuscado) => {
    setTexto(l.nombre);
    setDestino({ nombre: l.nombre, punto: { lat: l.lat, lng: l.lng } });
    setEligiendoPin(false);
  };

  const cambiarDestino = () => {
    setDestino(null);
    setResultado(null);
    setErrorDestino(null);
    setErrorGuardar(null);
  };

  const verEnInicio = (o: OpcionDestino) =>
    navigation.navigate("Inicio", { abrir: { lineaCodigo: o.linea.codigo, tramoCodigo: o.tramo.codigo, vez: Date.now() } });

  const guardar = (o: OpcionDestino) => {
    setErrorGuardar(null);
    // El límite de 10 lo pone el backend: su mensaje se muestra tal cual (§4).
    alternar(o.linea.codigo, o.tramo.codigo).catch((e) => setErrorGuardar(mensajeDeError(e, "No se pudo guardar el tramo")));
  };

  const dibujo = useMemo(() => dibujoDelResultado(opciones, lineas, ahora), [opciones, lineas, ahora]);

  return (
    <SafeAreaView style={styles.raiz} edges={["top"]}>
      <View style={styles.encabezado}>
        <AppText variant="titulo">¿A dónde vas?</AppText>
      </View>

      <View style={styles.controles}>
        {destino ? (
          <Pressable onPress={cambiarDestino} accessibilityRole="button" accessibilityHint="Toca para buscar otro destino" style={styles.destino}>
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
            onPress={() => setDesdeMiUbicacion((v) => !v)}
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
                <MapaUnidades unidades={[]} punto={pin} miUbicacion={origen} onElegirPunto={setPin} />
              </View>
              <Boton titulo="Buscar autobuses hacia aquí" icono="bus-outline" deshabilitado={!pin}
                onPress={() => pin && setDestino({ nombre: "Punto en el mapa", punto: pin })} />
            </View>
          ) : (
            <ListaLugares texto={texto} lugares={lugares} buscando={buscando} error={errorBusqueda} onElegir={elegirLugar} />
          )
        ) : errorDestino ? (
          <EstadoVacio icono="cloud-offline-outline" titulo="Sin conexión" mensaje={errorDestino}>
            <Boton titulo="Reintentar" secundario icono="refresh" onPress={() => setIntento((n) => n + 1)} />
          </EstadoVacio>
        ) : cargando || !enVivo ? (
          <EstadoCargando />
        ) : opciones.length === 0 ? (
          <EstadoVacio icono="bus-outline" titulo="Ningún tramo te lleva" mensaje={origen ? "Ningún tramo pasa por donde estás y luego por tu destino. Prueba sin «Desde mi ubicación»." : "Todavía no hay tramos cerca de ese lugar."} />
        ) : (
          <>
            <View style={styles.avisos}>
              {soloCercanos && (
                <BannerAviso tono="aviso" icono="walk-outline" titulo="Ningún tramo llega justo ahí"
                  mensaje="Estos son los que pasan más cerca. Mira cuánto te toca caminar." />
              )}
              {errorGuardar && (
                <Pressable onPress={() => setErrorGuardar(null)} accessibilityRole="alert" accessibilityHint="Toca para cerrar">
                  <BannerAviso tono="error" icono="star-outline" titulo="No se guardó el tramo" mensaje={errorGuardar} />
                </Pressable>
              )}
              {mapaDisponible && (
                <Segmentado<Vista> opciones={[{ valor: "cajas", texto: "Cajas" }, { valor: "mapa", texto: "Mapa" }]} valor={vista} onChange={setVista} />
              )}
            </View>
            {vista === "mapa" && mapaDisponible ? (
              <View style={[styles.mapa, styles.flex]}>
                <MapaUnidades
                  unidades={dibujo.unidades}
                  trazos={dibujo.trazos}
                  paradas={dibujo.paradas}
                  punto={destino.punto}
                  miUbicacion={origen}
                  enfoque={`${destino.punto.lat},${destino.punto.lng}`}
                />
              </View>
            ) : (
              <ScrollView contentContainerStyle={styles.lista}>
                {opciones.map((o) => (
                  <TarjetaDestino
                    key={`${o.linea.codigo}-${o.tramo.codigo}-${o.sentido}`}
                    opcion={o}
                    categoria={categoria}
                    ahora={ahora}
                    guardado={Boolean(guardados && estaGuardado(guardados, o.linea.codigo, o.tramo.codigo))}
                    guardando={guardando}
                    onVerEnInicio={() => verEnInicio(o)}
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
function dibujoDelResultado(opciones: OpcionDestino[], lineas: Linea[] | null, ahora: number): { trazos: TrazoRuta[]; paradas: Parada[]; unidades: UnidadMapa[] } {
  const trazos = opciones.flatMap((o): TrazoRuta[] => {
    const trazo = lineas ? trazoDe(lineas, o.linea.codigo, o.tramo.codigo, o.sentido) : null;
    return trazo && trazo.length > 1
      ? [{ lineaNombre: o.linea.nombre, tramoNombre: o.tramo.nombre, tarifa: o.tramo.precios.general, trazo, color: o.linea.color, sentido: o.sentido, hacia: o.hacia }]
      : [];
  });
  const vistas = new Set<string>();
  const paradas = opciones.flatMap((o) => (o.bajarseEn && !vistas.has(o.bajarseEn.id) && vistas.add(o.bajarseEn.id) ? [o.bajarseEn] : []));
  const unidades = opciones.flatMap((o) =>
    o.unidades.flatMap((u): UnidadMapa[] =>
      u.ubicacion && !sinSenal(u, ahora)
        ? [{ unidadCodigo: u.unidadCodigo, placa: u.placa, lineaNombre: `hacia ${o.hacia}`, lat: u.ubicacion.lat, lng: u.ubicacion.lng, actualizadoEn: u.ubicacion.actualizadoEn }]
        : []
    )
  );
  return { trazos, paradas, unidades };
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colors.fondo },
  flex: { flex: 1, gap: 10 },
  encabezado: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 },
  controles: { paddingHorizontal: 20, gap: 10, paddingBottom: 12 },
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
  cuerpo: { flex: 1, paddingHorizontal: 20, paddingBottom: 16 },
  avisos: { gap: 10, paddingBottom: 10 },
  mapa: { overflow: "hidden", borderRadius: radius.md },
  lista: { gap: 10, paddingBottom: 8 },
  lugar: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.blanco, borderRadius: radius.md, padding: 12 },
});
