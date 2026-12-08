import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useIsFocused } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { BannerAviso } from "@componentes/molecules/BannerAviso";
import { CajaUnidad } from "@componentes/molecules/CajaUnidad";
import { EstadoCargando, EstadoVacio } from "@componentes/molecules/EstadoVacio";
import { Segmentado } from "@componentes/molecules/Segmentado";
import { MapaUnidades, mapaDisponible } from "@componentes/organisms/MapaUnidades";
import { SelectorTramoInicio } from "@componentes/organisms/SelectorTramoInicio";
import { useMiUbicacion } from "@hooks/useMiUbicacion";
import { useTramoEnVivo, type TramoElegido } from "@hooks/useTramoEnVivo";
import { mensajeDeError } from "@nucleo/api/errores";
import { obtenerLineas } from "@nucleo/api/lineasApi";
import { useAuth } from "@nucleo/auth/AuthContext";
import { USE_MOCKS } from "@nucleo/config";
import { sinSenal } from "@nucleo/mapa/tramoEnVivo";
import { aplicarParadasMock } from "@nucleo/mocks/v3/chofer";
import { colors, radius } from "@nucleo/theme";
import type { Linea, Tramo, TramoEnVivo } from "@nucleo/types/lineas";
import type { Parada, TrazoRuta, UnidadMapa } from "@nucleo/types/mapa";

type Vista = "mapa" | "cajas";

/** Inicio del pasajero (contrato §13, pasajero 3): mapa interactivo del tramo elegido, o sus autobuses en cajas. */
export function InicioScreen() {
  const { sesion, logout } = useAuth();
  const enfocada = useIsFocused();
  const categoria = sesion?.usuario.categoria ?? "general";
  const primerNombre = sesion?.usuario.nombre.split(" ")[0] ?? "";
  const miUbicacion = useMiUbicacion();

  const [lineas, setLineas] = useState<Linea[] | null>(null);
  const [errorLineas, setErrorLineas] = useState<string | null>(null);
  const [intentoLineas, setIntentoLineas] = useState(0);
  const [elegido, setElegido] = useState<TramoElegido | null>(null);
  const [vista, setVista] = useState<Vista>("mapa");
  const [resaltada, setResaltada] = useState<{ codigo: number; vez: number } | null>(null);

  useEffect(() => {
    let vigente = true;
    obtenerLineas()
      .then((lista) => {
        if (!vigente) return;
        // Con mocks, las paradas que puso el chofer (backend simulado) también se ven aquí, como en el Mapa.
        setLineas(USE_MOCKS ? aplicarParadasMock(lista) : lista);
        setErrorLineas(null);
        // Sin tramos guardados (Etapa 5), abre el primero.
        const primera = lista.find((l) => l.tramos.length);
        setElegido((prev) => prev ?? (primera ? { lineaCodigo: primera.codigo, tramoCodigo: primera.tramos[0].codigo } : null));
      })
      .catch((e) => vigente && setErrorLineas(mensajeDeError(e, "No se pudieron cargar las líneas")));
    return () => {
      vigente = false;
    };
  }, [intentoLineas]);

  const { vivo, error, cargando, ahora, recargar } = useTramoEnVivo(elegido, { token: sesion?.token ?? null, activo: enfocada });

  const linea = lineas?.find((l) => l.codigo === elegido?.lineaCodigo) ?? null;
  // El tramo en vivo trae los cambios de `tramo:actualizado`; mientras carga, el de la lista.
  // Con mocks no llega `tramo:actualizado` y el en vivo no trae las paradas del chofer: se usa la lista.
  const tramoDeLista = linea?.tramos.find((t) => t.codigo === elegido?.tramoCodigo) ?? null;
  const tramo = (USE_MOCKS ? tramoDeLista : vivo?.tramo) ?? tramoDeLista;
  const color = tramo?.color ?? linea?.color ?? colors.primario;

  const { trazos, paradas } = useMemo(() => dibujoDelTramo(linea, tramo), [linea, tramo]);
  const unidadesMapa = useMemo(() => (vivo ? unidadesParaMapa(vivo, ahora) : []), [vivo, ahora]);

  const elegir = (l: Linea, t: Tramo) => {
    setElegido({ lineaCodigo: l.codigo, tramoCodigo: t.codigo });
    setResaltada(null);
  };

  const tocarUnidad = (codigo: number) => {
    setResaltada((prev) => ({ codigo, vez: (prev?.vez ?? 0) + 1 }));
    // Desde una caja: se va al mapa para verla, si tiene ubicación.
    if (mapaDisponible && unidadesMapa.some((u) => u.unidadCodigo === codigo)) setVista("mapa");
  };

  const clave = elegido ? `${elegido.lineaCodigo}-${elegido.tramoCodigo}` : "ninguno";
  const enRuta = vivo ? `${vivo.enRuta} en ruta` : cargando ? "Buscando autobuses…" : "";

  return (
    <SafeAreaView style={styles.raiz} edges={["top"]}>
      <View style={styles.encabezado}>
        <AppText variant="titulo" style={styles.flex}>Hola, {primerNombre}</AppText>
        <Pressable onPress={() => void logout()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Cerrar sesión" style={styles.redondo}>
          <Ionicons name="log-out-outline" size={22} color={colors.primarioOscuro} />
        </Pressable>
      </View>

      {errorLineas && !lineas ? (
        <EstadoVacio icono="cloud-offline-outline" titulo="Sin conexión" mensaje={errorLineas}>
          <Boton titulo="Reintentar" secundario icono="refresh" onPress={() => setIntentoLineas((n) => n + 1)} />
        </EstadoVacio>
      ) : !lineas ? (
        <EstadoCargando />
      ) : (
        <>
          <View style={styles.controles}>
            <View style={styles.filaSelector}>
              <View style={styles.flex}>
                <SelectorTramoInicio lineas={lineas} linea={linea} tramo={tramo} categoria={categoria} onElegir={elegir} />
              </View>
              {/* Guardar tramos llega con la Etapa 5. */}
              <Pressable disabled accessibilityRole="button" accessibilityLabel="Guardar tramo (muy pronto)" accessibilityState={{ disabled: true }} style={[styles.redondo, styles.estrella]}>
                <Ionicons name="star-outline" size={22} color={colors.textoSuave} />
              </Pressable>
            </View>
            <View style={styles.filaVista}>
              <View style={[styles.enRuta, { backgroundColor: colors.exitoClaro }]}>
                <Ionicons name="bus" size={14} color={colors.exito} />
                <AppText style={styles.enRutaTexto}>{enRuta || "—"}</AppText>
              </View>
              <View style={styles.flex}>
                <Segmentado<Vista>
                  opciones={[{ valor: "mapa", texto: "Mapa" }, { valor: "cajas", texto: "Cajas" }]}
                  valor={mapaDisponible ? vista : "cajas"}
                  onChange={setVista}
                />
              </View>
            </View>
          </View>

          <View style={styles.cuerpo}>
            {mapaDisponible && (
              <MapaUnidades
                unidades={unidadesMapa}
                trazos={trazos}
                paradas={paradas}
                enfoque={clave}
                miUbicacion={miUbicacion}
                colorUnidades={color}
                resaltada={resaltada}
                onTocarUnidad={tocarUnidad}
              />
            )}
            {mapaDisponible && vista === "mapa" && vivo && vivo.unidades.length === 0 && (
              <View style={styles.aviso}>
                <BannerAviso titulo="Ningún autobús en este tramo" mensaje="Aparecerán aquí cuando un chofer empiece su turno." icono="bus-outline" />
              </View>
            )}

            {/* Las cajas van encima del mapa para no recargarlo al cambiar de vista. */}
            {(vista === "cajas" || !mapaDisponible) && (
              <View style={[StyleSheet.absoluteFill, styles.cajas]}>
                <Cajas
                  vivo={vivo}
                  error={error}
                  cargando={cargando}
                  ahora={ahora}
                  color={color}
                  resaltada={resaltada?.codigo ?? null}
                  onTocar={tocarUnidad}
                  onReintentar={recargar}
                />
              </View>
            )}
            {vista === "mapa" && error && !vivo && (
              <View style={styles.aviso}>
                <BannerAviso tono="error" icono="cloud-offline-outline" titulo="Sin conexión" mensaje={error} />
              </View>
            )}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

interface PropsCajas {
  vivo: TramoEnVivo | null;
  error: string | null;
  cargando: boolean;
  ahora: number;
  color: string;
  resaltada: number | null;
  onTocar: (codigo: number) => void;
  onReintentar: () => void;
}

function Cajas({ vivo, error, cargando, ahora, color, resaltada, onTocar, onReintentar }: PropsCajas) {
  if (error && !vivo) {
    return (
      <EstadoVacio icono="cloud-offline-outline" titulo="Sin conexión" mensaje={error}>
        <Boton titulo="Reintentar" secundario icono="refresh" onPress={onReintentar} />
      </EstadoVacio>
    );
  }
  if (!vivo) return cargando ? <EstadoCargando /> : null;
  if (vivo.unidades.length === 0) {
    return <EstadoVacio icono="bus-outline" titulo="Ningún autobús en este tramo" mensaje="Aparecerán aquí cuando un chofer empiece su turno." />;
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
          color={color}
          resaltada={u.unidadCodigo === resaltada}
          onPress={() => onTocar(u.unidadCodigo)}
        />
      ))}
    </ScrollView>
  );
}

/** Recorrido de ida (y la vuelta si es distinta, §5.2) y sus paradas en los tres estilos. */
function dibujoDelTramo(linea: Linea | null, tramo: Tramo | null): { trazos: TrazoRuta[]; paradas: Parada[] } {
  if (!linea || !tramo) return { trazos: [], paradas: [] };
  const { ida, vuelta } = tramo.recorridos;
  const recorridos = tramo.vueltaIgualIda ? [ida] : [ida, vuelta];
  const trazos = recorridos.flatMap((r): TrazoRuta[] =>
    r.trazo && r.trazo.length > 1
      ? [{
          lineaNombre: linea.nombre, tramoNombre: tramo.nombre, tarifa: tramo.tarifaCompleta, trazo: r.trazo,
          color: tramo.color ?? linea.color, sentido: r.sentido, hacia: r.hasta || undefined,
        }]
      : []
  );
  // Con la vuelta igual a la ida, sus paradas fijas caen encima de las de ida: solo se agregan
  // las provisionales y las suspendidas, que son de un solo lado de la vía.
  const deVuelta = tramo.vueltaIgualIda ? vuelta.paradas.filter((p) => p.tipo === "provisional" || p.suspendida) : vuelta.paradas;
  const vistas = new Set<string>();
  const paradas = [...ida.paradas, ...deVuelta].filter((p) => !vistas.has(p.id) && Boolean(vistas.add(p.id)));
  return { trazos, paradas };
}

/** Unidades con ubicación reciente, con «hacia …» como texto del marcador (todas son de la misma línea). */
function unidadesParaMapa(vivo: TramoEnVivo, ahora: number): UnidadMapa[] {
  return vivo.unidades.flatMap((u) =>
    u.ubicacion && !sinSenal(u, ahora)
      ? [{
          unidadCodigo: u.unidadCodigo, placa: u.placa, lineaNombre: u.hacia ? `hacia ${u.hacia}` : vivo.linea.nombre,
          lat: u.ubicacion.lat, lng: u.ubicacion.lng, actualizadoEn: u.ubicacion.actualizadoEn,
        }]
      : []
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colors.fondo },
  flex: { flex: 1 },
  encabezado: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 },
  redondo: { padding: 8, borderRadius: radius.pill, backgroundColor: colors.primarioClaro },
  estrella: { opacity: 0.5, padding: 12 },
  controles: { paddingHorizontal: 20, gap: 10, paddingBottom: 12 },
  filaSelector: { flexDirection: "row", alignItems: "center", gap: 10 },
  filaVista: { flexDirection: "row", alignItems: "center", gap: 10 },
  enRuta: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8 },
  enRutaTexto: { fontWeight: "700", color: colors.exito },
  cuerpo: { flex: 1, paddingHorizontal: 20, paddingBottom: 16 },
  aviso: { position: "absolute", top: 12, left: 32, right: 32 },
  cajas: { left: 20, right: 20, bottom: 16, backgroundColor: colors.fondo },
  listaCajas: { gap: 10, paddingBottom: 8 },
});
