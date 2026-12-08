import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { BannerAviso } from "@componentes/molecules/BannerAviso";
import { CampoFormulario } from "@componentes/molecules/CampoFormulario";
import { SelectorCategoria } from "@componentes/molecules/SelectorCategoria";
import { MapaUnidades, mapaDisponible } from "@componentes/organisms/MapaUnidades";
import { Pantalla } from "@componentes/templates/Pantalla";
import { useTramosGuardados } from "@hooks/useTramosGuardados";
import { mensajeDeError } from "@nucleo/api/errores";
import { obtenerLineas } from "@nucleo/api/lineasApi";
import { esSesionV3, useAuth } from "@nucleo/auth/AuthContext";
import { USE_MOCKS } from "@nucleo/config";
import { guardadosConTramo } from "@nucleo/mapa/tramosGuardados";
import { colors, radius } from "@nucleo/theme";
import { ubicacionActual } from "@nucleo/ubicacion/ubicacionActual";
import type { Categoria } from "@nucleo/types/auth";
import type { DatosPerfil } from "@nucleo/types/authV3";
import type { Linea } from "@nucleo/types/lineas";
import type { Punto } from "@nucleo/types/mapa";

const TELEFONO_VALIDO = /^04\d{9}$/;
const mismoPunto = (a: Punto | null, b: Punto | null) => a === b || (a !== null && b !== null && a.lat === b.lat && a.lng === b.lng);

/**
 * Perfil del pasajero (contrato §13, pasajero 7): teléfono (opcional), categoría, ubicación (pin),
 * tramos guardados y cerrar sesión. Los datos se guardan con `PATCH /me`; los tramos, con `PUT /me/tramos`.
 */
export function PerfilScreen() {
  const { sesion, actualizarPerfil, logout } = useAuth();
  const usuario = esSesionV3(sesion) ? sesion.usuario : null;

  const [telefono, setTelefono] = useState(usuario?.telefono ?? "");
  const [categoria, setCategoria] = useState<Categoria>(usuario?.categoria ?? "general");
  const [ubicacion, setUbicacion] = useState<Punto | null>(usuario?.ubicacion ?? null);
  const [guardandoPerfil, setGuardandoPerfil] = useState(false);
  const [resultado, setResultado] = useState<{ tono: "exito" | "error"; mensaje: string } | null>(null);
  const [cargandoGps, setCargandoGps] = useState(false);

  // Al volver a la pantalla, el formulario muestra lo que quedó guardado.
  useFocusEffect(
    useCallback(() => {
      setTelefono(usuario?.telefono ?? "");
      setCategoria(usuario?.categoria ?? "general");
      setUbicacion(usuario?.ubicacion ?? null);
      setResultado(null);
    }, [usuario])
  );

  if (!usuario) return null;

  const cambios: DatosPerfil = {};
  if (telefono && telefono !== (usuario.telefono ?? "")) cambios.telefono = telefono;
  if (categoria !== usuario.categoria) cambios.categoria = categoria;
  if (!mismoPunto(ubicacion, usuario.ubicacion)) cambios.ubicacion = ubicacion;
  const hayCambios = Object.keys(cambios).length > 0;
  const errorTelefono = telefono && !TELEFONO_VALIDO.test(telefono)
    ? "11 dígitos, empieza por 04."
    : !telefono && usuario.telefono ? "Para cambiarlo, escribe el número nuevo." : null;

  const guardar = async () => {
    setResultado(null);
    setGuardandoPerfil(true);
    try {
      await actualizarPerfil(cambios);
      setResultado({ tono: "exito", mensaje: "Cambios guardados." });
    } catch (e) {
      // Teléfono repetido → 409 CONFLICTO: el mensaje del backend tal cual (§4).
      setResultado({ tono: "error", mensaje: mensajeDeError(e, "No se pudieron guardar los cambios.") });
    } finally {
      setGuardandoPerfil(false);
    }
  };

  const usarMiUbicacion = async () => {
    setResultado(null);
    setCargandoGps(true);
    try {
      setUbicacion(await ubicacionActual());
    } catch (e) {
      setResultado({ tono: "error", mensaje: e instanceof Error ? e.message : "No se pudo obtener tu ubicación." });
    } finally {
      setCargandoGps(false);
    }
  };

  const ocupado = guardandoPerfil || cargandoGps;

  return (
    <Pantalla
      titulo="Perfil"
      subtitulo={[usuario.nombre, usuario.correo].filter(Boolean).join(" · ")}
      pie={
        <View style={styles.pie}>
          {resultado && (
            <AppText style={{ color: resultado.tono === "exito" ? colors.exito : colors.error }} accessibilityLiveRegion="polite">
              {resultado.mensaje}
            </AppText>
          )}
          <Boton titulo="Guardar cambios" icono="checkmark" cargando={guardandoPerfil}
            deshabilitado={!hayCambios || Boolean(errorTelefono) || ocupado} onPress={() => void guardar()} />
        </View>
      }
    >
      <CampoFormulario
        etiqueta="Teléfono (opcional)"
        icono="call-outline"
        value={telefono}
        onChangeText={(t) => setTelefono(t.replace(/\D/g, ""))}
        placeholder="04141234567"
        keyboardType="phone-pad"
        maxLength={11}
        autoComplete="tel"
        editable={!ocupado}
        error={errorTelefono}
        ayuda="Aparece en tus pagos móviles para que el chofer los reconozca. Te lo pedimos antes del primero."
      />

      <View style={styles.seccion}>
        <AppText style={styles.titulo}>Tu tarifa</AppText>
        <SelectorCategoria valor={categoria} onChange={setCategoria} />
      </View>

      <View style={styles.seccion}>
        <AppText style={styles.titulo}>Tu ubicación</AppText>
        <AppText variant="etiqueta">
          {ubicacion ? "Te mostramos primero los tramos que pasan cerca de este punto." : "Sin ubicación. Toca el mapa para poner el pin."}
        </AppText>
        {mapaDisponible && (
          <View style={styles.mapa}>
            <MapaUnidades unidades={[]} punto={ubicacion} onElegirPunto={ocupado ? undefined : setUbicacion} />
          </View>
        )}
        <View style={styles.fila}>
          <View style={styles.flex}>
            <Boton titulo={USE_MOCKS ? "Ubicación de prueba" : "Usar mi ubicación"} icono="locate-outline" secundario
              cargando={cargandoGps} deshabilitado={ocupado} onPress={() => void usarMiUbicacion()} />
          </View>
          {ubicacion && (
            <View style={styles.flex}>
              <Boton titulo="Quitar" icono="close" secundario deshabilitado={ocupado} onPress={() => setUbicacion(null)} />
            </View>
          )}
        </View>
      </View>

      <TusTramos />

      <Boton titulo="Cerrar sesión" icono="log-out-outline" secundario deshabilitado={ocupado} onPress={() => void logout()} />
    </Pantalla>
  );
}

/** Los tramos guardados: subir, bajar (el primero es el que abre la app) y quitar. Cada cambio va con `PUT /me/tramos`. */
function TusTramos() {
  const { guardados, guardando, recargar, mover, quitar } = useTramosGuardados();
  const [lineas, setLineas] = useState<Linea[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vigente = true;
    setError(null);
    Promise.all([obtenerLineas(), guardados ? null : recargar()])
      .then(([lista]) => vigente && setLineas(lista))
      .catch((e) => vigente && setError(mensajeDeError(e, "No se pudieron cargar tus tramos.")));
    return () => {
      vigente = false;
    };
    // Solo al montar o al reintentar: los cambios de la lista llegan por el contexto.
  }, [intento]);

  const accion = (promesa: Promise<void>) => {
    setError(null);
    promesa.catch((e) => setError(mensajeDeError(e, "No se pudieron guardar tus tramos.")));
  };

  const filas = lineas && guardados ? guardadosConTramo(guardados, lineas) : null;

  return (
    <View style={styles.seccion}>
      <AppText style={styles.titulo}>Tus tramos</AppText>
      {error && (
        <>
          <BannerAviso tono="error" icono="star-outline" titulo="Tus tramos" mensaje={error} />
          {!filas && <Boton titulo="Reintentar" secundario icono="refresh" onPress={() => setIntento((n) => n + 1)} />}
        </>
      )}
      {!filas ? (
        !error && <AppText variant="etiqueta">Cargando tus tramos…</AppText>
      ) : filas.length === 0 ? (
        <AppText variant="etiqueta">Todavía no guardas ningún tramo. En Inicio, toca ⭐ para guardar el que tienes abierto.</AppText>
      ) : (
        <>
          <AppText variant="etiqueta">El primero es el que se abre al entrar a la app.</AppText>
          {filas.map(({ linea, tramo }, i) => (
            <View key={tramo.id} style={styles.tramo}>
              <View style={[styles.barraColor, { backgroundColor: tramo.color ?? linea.color }]} />
              <View style={styles.flex}>
                <AppText style={styles.nombreTramo}>{tramo.nombre}</AppText>
                <AppText variant="etiqueta">Línea {linea.codigo} · {linea.nombre}{i === 0 ? " · se abre primero" : ""}</AppText>
              </View>
              <BotonIcono icono="arrow-up" etiqueta={`Subir ${tramo.nombre}`} deshabilitado={guardando || i === 0}
                onPress={() => accion(mover(i, -1))} />
              <BotonIcono icono="arrow-down" etiqueta={`Bajar ${tramo.nombre}`} deshabilitado={guardando || i === filas.length - 1}
                onPress={() => accion(mover(i, 1))} />
              <BotonIcono icono="trash-outline" etiqueta={`Quitar ${tramo.nombre}`} deshabilitado={guardando}
                onPress={() => accion(quitar(linea.codigo, tramo.codigo))} />
            </View>
          ))}
        </>
      )}
    </View>
  );
}

function BotonIcono({ icono, etiqueta, deshabilitado, onPress }: {
  icono: keyof typeof Ionicons.glyphMap;
  etiqueta: string;
  deshabilitado: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} disabled={deshabilitado} hitSlop={6} accessibilityRole="button" accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: deshabilitado }} style={({ pressed }) => [styles.icono, (deshabilitado || pressed) && { opacity: 0.4 }]}>
      <Ionicons name={icono} size={20} color={colors.primarioOscuro} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pie: { gap: 8 },
  seccion: { gap: 8 },
  titulo: { fontWeight: "700", color: colors.primarioOscuro },
  mapa: { height: 220, overflow: "hidden", borderRadius: radius.md },
  fila: { flexDirection: "row", gap: 8 },
  tramo: {
    flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.blanco,
    borderRadius: radius.md, padding: 12,
  },
  barraColor: { width: 4, alignSelf: "stretch", borderRadius: 2 },
  nombreTramo: { fontWeight: "600" },
  icono: { padding: 6, borderRadius: radius.pill, backgroundColor: colors.primarioClaro },
});
