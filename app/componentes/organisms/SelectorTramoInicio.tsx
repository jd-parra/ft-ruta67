import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Boton } from "@componentes/atoms/Boton";
import { Segmentado } from "@componentes/molecules/Segmentado";
import { AppText } from "@componentes/atoms/AppText";
import { formatearBs } from "@componentes/formato";
import { nombresDelTramo, sentidosDelTramo } from "@nucleo/mapa/dibujoInicio";
import { colors, radius } from "@nucleo/theme";
import type { Categoria } from "@nucleo/types/auth";
import type { Linea, Sentido, Tramo } from "@nucleo/types/lineas";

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
}

const precioTexto = (montos: Tramo["precios"], c: Categoria) => (montos[c] === 0 ? "Gratis" : formatearBs(montos[c]));

/** Selector de guardados y catálogo de tramos. */
export function SelectorTramoInicio({ lineas, guardados, linea, tramo, categoria, onElegir, onVerMapa, onGuardar, guardando, onVerTodos, sentido }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [catalogo, setCatalogo] = useState(false);
  const [sentidoLista, setSentidoLista] = useState<Sentido>("ida");
  const [mensaje, setMensaje] = useState("");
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
      sentido={sentidoLista}
      textoAccion={guardados ? "Usar en Inicio" : "Ver en el mapa"}
      onPress={() => { onElegir(l, t, sentidoLista); setAbierto(false); }}
      onVerMapa={onVerMapa ? () => { onVerMapa(l, t, sentidoLista); setAbierto(false); } : undefined}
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
        onPress={() => { setCatalogo(false); setMensaje(""); setSentidoLista(sentido ?? "ida"); setAbierto(true); }}
        accessibilityRole="button"
        accessibilityLabel={tramo ? `Elegir tramo. ${descripcionDelTramo(tramo, sentido)}. Tarifa ${precioTexto(tramo.precios, categoria)}` : "Explorar por tramo"}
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
            {(mostrandoCatalogo ? libres.length > 0 : !!guardados?.length) && (
              <Segmentado opciones={sentidosDelTramo} valor={sentidoLista} onChange={setSentidoLista} />
            )}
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
              <View style={styles.grupo}>{guardados.map((g) => fila(g.linea, g.tramo, g))}</View>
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
  sentido: Sentido;
  textoAccion: string;
  guardando?: boolean;
  onPress: () => void;
  onVerMapa?: () => void;
  onGuardar?: () => void;
}

function FilaTramo({ linea, tramo, categoria, activo, enRuta, sentido, textoAccion, guardando, onPress, onVerMapa, onGuardar }: PropsFila) {
  return (
    <View style={[styles.ficha, activo && styles.filaActiva]}>
      <View style={styles.cabLinea}>
        <View style={styles.flex}>
          <AppText variant="etiqueta">{linea.nombre} · {sentido === "ida" ? "Ida" : "Vuelta"}</AppText>
          <DireccionTramo tramo={tramo} sentido={sentido} />
        </View>
        <View style={styles.tarifa}>
          <AppText style={styles.precio}>{precioTexto(tramo.precios, categoria)}</AppText>
          {enRuta != null && <AppText variant="etiqueta">{enRuta} en ruta</AppText>}
        </View>
      </View>
      <View style={styles.acciones}>
        <AccionTramo texto={textoAccion} onPress={onPress} />
        {onVerMapa && <AccionTramo texto="Ver en el mapa" onPress={onVerMapa} />}
        {onGuardar && <AccionTramo texto="Guardar tramo" onPress={onGuardar} disabled={guardando} />}
      </View>
    </View>
  );
}

function AccionTramo({ texto, onPress, disabled }: { texto: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [styles.accion, (pressed || disabled) && { opacity: 0.65 }]}>
      <AppText style={styles.precio}>{texto}</AppText>
    </Pressable>
  );
}

function descripcionDelTramo(tramo: Tramo, sentido?: Sentido) {
  const { origen, destino } = nombresDelTramo(tramo, sentido);
  return [origen && `Desde ${origen}`, destino && `Hacia ${destino}`].filter(Boolean).join("\n") || tramo.nombre;
}

function DireccionTramo({ tramo, sentido }: { tramo: Tramo; sentido?: Sentido }) {
  const { origen, destino } = nombresDelTramo(tramo, sentido);
  return (
    <View>
      {origen && <AppText style={styles.nombreTramo} numberOfLines={1}>Desde {origen}</AppText>}
      {destino && <AppText style={styles.nombreTramo} numberOfLines={1}>Hacia {destino}</AppText>}
      {!origen && !destino && <AppText style={styles.nombreTramo} numberOfLines={1}>{tramo.nombre}</AppText>}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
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
