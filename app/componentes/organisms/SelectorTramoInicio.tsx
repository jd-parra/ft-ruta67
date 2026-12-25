import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Boton } from "@componentes/atoms/Boton";
import { AppText } from "@componentes/atoms/AppText";
import { formatearBs } from "@componentes/formato";
import { recorridoComoTexto } from "@nucleo/mapa/dibujoInicio";
import { estadoUnidad } from "@nucleo/mapa/tramoEnVivo";
import { obtenerTramoEnVivo } from "@nucleo/api/lineasApi";
import { colors, radius } from "@nucleo/theme";
import type { Categoria } from "@nucleo/types/auth";
import type { Linea, Sentido, Tramo, TramoEnVivo, UnidadEnVivo } from "@nucleo/types/lineas";

/** Un tramo guardado con su línea y su «N en ruta» (null si todavía no se sabe). */
export interface OpcionGuardada {
  linea: Linea;
  tramo: Tramo;
  enRuta: number | null;
}

interface Props {
  lineas: Linea[];
  /** Los guardados, en su orden: van primero (contrato §13, pasajero 3). */
  guardados?: OpcionGuardada[];
  /** Tramo abierto. */
  linea: Linea | null;
  tramo: Tramo | null;
  categoria: Categoria;
  onElegir: (linea: Linea, tramo: Tramo, sentido: Sentido) => void;
  onVerMapa?: (linea: Linea, tramo: Tramo, sentido: Sentido) => void;
  onGuardar?: (linea: Linea, tramo: Tramo) => Promise<void>;
  guardando?: boolean;
  onVerTodos?: () => void;
  sentido?: Sentido;
  tramoEnVivo?: TramoEnVivo | null;
}

const precioTexto = (montos: Tramo["precios"], c: Categoria) => (montos[c] === 0 ? "Gratis" : formatearBs(montos[c]));

/** Selector de guardados y catálogo de tramos. */
export function SelectorTramoInicio({ lineas, guardados, linea, tramo, categoria, onElegir, onVerMapa, onGuardar, guardando, onVerTodos, sentido, tramoEnVivo }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [catalogo, setCatalogo] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [expandido, setExpandido] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const mostrandoCatalogo = !guardados || catalogo;
  const libres = lineas.map((l) => ({
    linea: l,
    tramos: l.tramos.filter((t) => !guardados?.some((g) => g.linea.codigo === l.codigo && g.tramo.codigo === t.codigo)),
  })).filter((l) => l.tramos.length > 0);

  const fila = (l: Linea, t: Tramo, g?: OpcionGuardada) => (
    <FilaTramo
      key={t.id}
      linea={l}
      tramo={t}
      categoria={categoria}
      activo={linea?.codigo === l.codigo && tramo?.codigo === t.codigo}
      enRuta={g?.enRuta}
      textoElegir={guardados ? "Explorar en Inicio" : "Usar este recorrido"}
      modalAbierto={abierto}
      expandido={expandido === `${l.codigo}-${t.codigo}`}
      sentidoActivo={sentido}
      tramoEnVivo={tramoEnVivo?.linea.codigo === l.codigo && tramoEnVivo.tramo.codigo === t.codigo ? tramoEnVivo : null}
      onToggle={() => setExpandido((actual) => actual === `${l.codigo}-${t.codigo}` ? null : `${l.codigo}-${t.codigo}`)}
      onElegir={(sentidoRuta) => { onElegir(l, t, sentidoRuta); setAbierto(false); }}
      onVerMapa={onVerMapa ? (sentidoRuta) => { onVerMapa(l, t, sentidoRuta); setAbierto(false); } : undefined}
      guardando={guardando}
      onGuardar={!g && onGuardar ? () => {
        setMensaje("");
        onGuardar(l, t)
          .then(() => setMensaje("Tramo guardado en Mis tramos."))
          .catch((error: unknown) => setMensaje(error instanceof Error ? error.message : "No se pudo guardar el tramo."));
      } : undefined}
    />
  );

  return (
    <>
      <Pressable
        onPress={() => { setCatalogo(false); setMensaje(""); setAbierto(true); }}
        accessibilityRole="button"
        accessibilityLabel={tramo ? `Elegir tramo. ${extremosDelTramo(tramo)}. Tarifa ${precioTexto(tramo.precios, categoria)}` : "Explorar por tramo"}
        style={({ pressed }) => [styles.barra, pressed && { opacity: 0.85 }]}
      >
        <Ionicons name="git-branch-outline" size={20} color={colors.primario} />
        <View style={styles.flex}>
          {linea && tramo ? (
            <>
              <AppText variant="etiqueta" numberOfLines={1}>Línea {linea.codigo} · {linea.nombre}</AppText>
              <DireccionTramo tramo={tramo} sentido={sentido} />
            </>
          ) : (
            <AppText style={styles.nombre}>{onVerTodos ? "Explorar por tramo" : "Elige un tramo"}</AppText>
          )}
        </View>
        {tramo && <View style={styles.tarifa}>
          <AppText variant="etiqueta">Tarifa</AppText>
          <AppText style={styles.precio}>{precioTexto(tramo.precios, categoria)}</AppText>
        </View>}
        <Ionicons name="chevron-down" size={20} color={colors.primarioOscuro} />
      </Pressable>

      <Modal visible={abierto} transparent animationType="slide" onRequestClose={() => setAbierto(false)}>
        <Pressable style={styles.velo} onPress={() => setAbierto(false)} accessibilityLabel="Cerrar" />
        <View style={[styles.hoja, { paddingBottom: 16 + insets.bottom }]}>
          <View style={styles.asa} />
          <View style={styles.cabecera}>
            <AppText variant="subtitulo">{mostrandoCatalogo ? "Catálogo de tramos" : "Mis tramos"}</AppText>
            <Pressable onPress={() => setAbierto(false)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Cerrar">
              <Ionicons name="close" size={24} color={colors.textoSuave} />
            </Pressable>
          </View>
          <ScrollView key={mostrandoCatalogo ? "catalogo" : "guardados"} contentContainerStyle={styles.lista}>
            {onVerTodos && (
              <Pressable
                accessibilityRole="radio" accessibilityState={{ selected: !tramo }}
                style={[styles.fila, !tramo && styles.filaActiva]}
                onPress={() => { onVerTodos(); setAbierto(false); }}
              >
                <Ionicons name="map-outline" size={20} color={colors.primario} />
                <AppText style={styles.nombreTramo}>Ver todos los autobuses</AppText>
              </Pressable>
            )}
            {guardados && (
              <Boton titulo={mostrandoCatalogo ? "Volver a Mis tramos" : "Buscar más tramos"}
                icono={mostrandoCatalogo ? "arrow-back" : "search-outline"} secundario
                onPress={() => { setMensaje(""); setCatalogo(!catalogo); }} />
            )}
            {!!mensaje && <AppText accessibilityLiveRegion="polite">{mensaje}</AppText>}
            {mostrandoCatalogo ? (
              libres.length ? libres.map(({ linea: l, tramos }) => (
                <View key={l.id} style={styles.grupo}>
                  <View style={styles.cabLinea}>
                    <View style={[styles.punto, { backgroundColor: l.color }]} />
                    <AppText style={styles.nombreLinea}>{l.nombre}</AppText>
                  </View>
                  {tramos.map((t) => fila(l, t))}
                </View>
              )) : <AppText variant="etiqueta">No hay más tramos disponibles.</AppText>
            ) : guardados?.length ? (
              <View style={styles.grupo}>
                {guardados.map((g) => fila(g.linea, g.tramo, g))}
              </View>
            ) : (
              <View style={styles.guardados}>
                <Ionicons name="star-outline" size={18} color={colors.primarioOscuro} />
                <AppText style={styles.suave}>Aún no tienes tramos guardados. Explora el catálogo y guarda los que usas.</AppText>
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

interface PropsFila {
  linea: Linea;
  tramo: Tramo;
  categoria: Categoria;
  activo: boolean;
  enRuta?: number | null;
  textoElegir: string;
  modalAbierto: boolean;
  expandido: boolean;
  sentidoActivo?: Sentido;
  tramoEnVivo: TramoEnVivo | null;
  onToggle: () => void;
  onElegir: (sentido: Sentido) => void;
  guardando?: boolean;
  onVerMapa?: (sentido: Sentido) => void;
  onGuardar?: () => void;
}

function FilaTramo({
  linea, tramo, categoria, activo, enRuta, textoElegir, modalAbierto, expandido, sentidoActivo, tramoEnVivo,
  onToggle, onElegir, guardando, onVerMapa, onGuardar,
}: PropsFila) {
  const [tramoConsultado, setTramoConsultado] = useState<TramoEnVivo | null>(null);
  const [errorConsulta, setErrorConsulta] = useState<string | null>(null);
  const extremos = extremosDelTramo(tramo);
  useEffect(() => {
    if (!modalAbierto || !expandido || tramoEnVivo) return;
    let vigente = true;
    setTramoConsultado(null);
    setErrorConsulta(null);
    obtenerTramoEnVivo(linea.codigo, tramo.codigo)
      .then((vivo) => vigente && setTramoConsultado(vivo))
      .catch(() => vigente && setErrorConsulta("No se pudo consultar el estado de los autobuses."));
    return () => { vigente = false; };
  }, [modalAbierto, expandido, linea.codigo, tramo.codigo, tramoEnVivo]);

  return (
    <View style={[styles.ficha, activo && styles.filaActiva]}>
      <Pressable onPress={onToggle} accessibilityRole="button"
        accessibilityState={{ expanded: expandido, selected: activo }}
        accessibilityLabel={`${linea.nombre}, tramo ${extremos}, tarifa ${precioTexto(tramo.precios, categoria)}. ${expandido ? "Ocultar" : "Mostrar"} direcciones`}
        style={styles.tarjetaResumen}>
        <View style={styles.flex}>
          <AppText variant="etiqueta" numberOfLines={1}>{linea.nombre}</AppText>
          <AppText style={styles.nombreTramo} numberOfLines={2}>{extremos}</AppText>
        </View>
        <View style={styles.tarifa}>
          <AppText style={styles.precio}>{precioTexto(tramo.precios, categoria)}</AppText>
          {enRuta != null && <AppText variant="etiqueta">{enRuta} {enRuta === 1 ? "autobús" : "autobuses"} en ruta</AppText>}
        </View>
        <Ionicons name={expandido ? "chevron-up" : "chevron-down"} size={20} color={colors.primarioOscuro} />
      </Pressable>
      {expandido && (
        <View style={styles.direcciones}>
          {(["ida", "vuelta"] as const).map((sentidoRuta) => {
            const recorrido = tramo.recorridos[sentidoRuta];
            const datosVivos = tramoEnVivo ?? tramoConsultado;
            const unidades = datosVivos?.unidades.filter((u) => u.sentido === sentidoRuta && (u.estado === "en_ruta" || u.estado === "en_parada"));
            return (
              <View key={sentidoRuta} style={[styles.direccion, sentidoActivo === sentidoRuta && styles.direccionActiva]}>
                <View style={styles.filaDireccion}>
                  <AppText style={styles.tituloDireccion}>{sentidoRuta === "ida" ? "Ida" : "Vuelta"} · {recorridoComoTexto(tramo, sentidoRuta) || "Extremos sin definir"}</AppText>
                </View>
                <AppText variant="etiqueta">{estadoDireccion(unidades, datosVivos ? null : errorConsulta)}</AppText>
                {unidades?.length ? (
                  <View style={styles.autobuses}>
                    {unidades.map((unidad) => (
                      <EstadoAutobus key={unidad.unidadCodigo} unidad={unidad} />
                    ))}
                  </View>
                ) : null}
                <View style={styles.acciones}>
                  <AccionTramo texto={textoElegir} onPress={() => onElegir(sentidoRuta)} />
                  {onVerMapa && <AccionTramo texto="Ver en el mapa" onPress={() => onVerMapa(sentidoRuta)} />}
                  {onGuardar && sentidoRuta === "ida" && <AccionTramo texto="Guardar tramo" onPress={onGuardar} disabled={guardando} />}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

function EstadoAutobus({ unidad }: { unidad: UnidadEnVivo }) {
  const estado = estadoUnidad(unidad);
  return (
    <AppText style={styles.autobus}>
      Bus {unidad.unidadCodigo} · {estado.texto}{estado.sinSenal ? " · sin señal" : ""}
    </AppText>
  );
}

function estadoDireccion(unidades: UnidadEnVivo[] | undefined, error: string | null) {
  if (error) return error;
  if (!unidades) return "Consultando autobuses…";
  if (unidades.length === 0) return "0 autobuses activos en esta dirección";
  const enRuta = unidades.filter((u) => u.estado === "en_ruta").length;
  const enParada = unidades.length - enRuta;
  return `${unidades.length} ${unidades.length === 1 ? "autobús activo" : "autobuses activos"} · ${enRuta} en ruta, ${enParada} en parada`;
}

function AccionTramo({ texto, onPress, disabled }: { texto: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [styles.accion, (pressed || disabled) && { opacity: 0.65 }]}>
      <AppText style={styles.precio}>{texto}</AppText>
    </Pressable>
  );
}

function extremosDelTramo(tramo: Tramo) {
  const desde = tramo.recorridos.ida.desde.trim() || tramo.recorridos.vuelta.hasta.trim();
  const hasta = tramo.recorridos.ida.hasta.trim() || tramo.recorridos.vuelta.desde.trim();
  return desde && hasta ? `${desde} ⇄ ${hasta}` : recorridoComoTexto(tramo, "ida") || tramo.nombre;
}

function DireccionTramo({ tramo, sentido }: { tramo: Tramo; sentido?: Sentido }) {
  const recorrido = recorridoComoTexto(tramo, sentido);
  return (
    <View>
      <AppText style={styles.nombreTramo} numberOfLines={1}>{recorrido || tramo.nombre}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  barra: {
    flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.primarioClaro,
    borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 8,
  },
  punto: { width: 12, height: 12, borderRadius: 6 },
  nombre: { fontWeight: "700" },
  precio: { fontWeight: "700", color: colors.primarioOscuro },
  tarifa: { alignItems: "flex-end" },
  velo: { flex: 1, backgroundColor: "rgba(0,0,0,.35)" },
  hoja: { maxHeight: "80%", backgroundColor: colors.fondo, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  asa: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borde, marginTop: 8 },
  cabecera: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, paddingVertical: 12 },
  lista: { paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  guardados: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: colors.primarioClaro, borderRadius: radius.md, padding: 12 },
  suave: { flex: 1, color: colors.textoSuave, fontSize: 13 },
  seccion: { marginTop: 4, letterSpacing: 0.5 },
  grupo: { gap: 6 },
  cabLinea: { flexDirection: "row", alignItems: "center", gap: 8 },
  tarjetaResumen: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 8 },
  direcciones: { gap: 6 },
  direccion: { gap: 6, padding: 8, borderTopWidth: 1, borderTopColor: colors.borde },
  direccionActiva: { backgroundColor: colors.primarioClaro, borderRadius: radius.sm },
  filaDireccion: { flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 },
  tituloDireccion: { fontWeight: "600", flexShrink: 1 },
  autobuses: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  autobus: { color: colors.primarioOscuro, backgroundColor: colors.blanco, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 4, fontSize: 12 },
  nombreLinea: { fontWeight: "700", color: colors.primarioOscuro },
  fila: {
    flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.blanco,
    borderRadius: radius.md, padding: 12, borderWidth: 2, borderColor: "transparent",
  },
  filaActiva: { borderColor: colors.primario },
  barraColor: { width: 4, alignSelf: "stretch", borderRadius: 2 },
  nombreTramo: { fontWeight: "600" },
  ficha: { padding: 10, gap: 8, borderRadius: radius.md, backgroundColor: colors.blanco, borderWidth: 1, borderColor: colors.borde },
  acciones: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  accion: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8, borderRadius: radius.sm, backgroundColor: colors.primarioClaro },
});
