import { useEffect, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { CampoFormulario } from "@componentes/molecules/CampoFormulario";
import { SelectorCategoria } from "@componentes/molecules/SelectorCategoria";
import { CENTRO_MERIDA, MapaUnidades, mapaDisponible } from "@componentes/organisms/MapaUnidades";
import { Pantalla } from "@componentes/templates/Pantalla";
import { mensajeDeError } from "@nucleo/api/errores";
import { obtenerLineas } from "@nucleo/api/lineasApi";
import { esSesionV3, useAuth } from "@nucleo/auth/AuthContext";
import { siguientePaso, sugerirTramos } from "@nucleo/auth/onboarding";
import { USE_MOCKS } from "@nucleo/config";
import { colors, radius } from "@nucleo/theme";
import type { Categoria } from "@nucleo/types/auth";
import type { Linea, TramoGuardado } from "@nucleo/types/lineas";
import type { Punto } from "@nucleo/types/mapa";

const PASOS = {
  telefono: { titulo: "Tu teléfono", motivo: "Tu número aparece en el pago móvil: así el chofer reconoce que el pago es tuyo." },
  ubicacion: { titulo: "Tu ubicación", motivo: "Para mostrarte primero los tramos que pasan cerca de ti." },
  tramos: { titulo: "Tus tramos", motivo: "Guarda los tramos que usas para verlos apenas abras la app." },
  categoria: {
    titulo: "Tu tarifa",
    motivo: "Si eres estudiante, adulto mayor o tienes una discapacidad, te mostramos el precio con descuento.",
  },
};

export function OnboardingScreen() {
  const { sesion, logout, recargarOnboarding } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const onboarding = esSesionV3(sesion) ? sesion.usuario.onboarding : undefined;
  const necesitaConsultar = !onboarding && esSesionV3(sesion);

  useEffect(() => {
    if (!necesitaConsultar) return;
    setCargando(true);
    recargarOnboarding()
      .catch((e) => setError(mensajeDeError(e, "No se pudo cargar tu perfil.")))
      .finally(() => setCargando(false));
  }, [necesitaConsultar, recargarOnboarding]);

  if (!esSesionV3(sesion)) return null;

  const paso = siguientePaso(onboarding);
  if (paso) return <FormularioPaso key={paso.id} paso={paso.id} usuario={sesion.usuario} />;
  if (onboarding) return null;

  return (
    <Pantalla titulo="Tu perfil">
      {error && <AppText style={styles.error}>{error}</AppText>}
      <Boton titulo={cargando ? "Cargando perfil" : "Reintentar"} cargando={cargando} deshabilitado={cargando} onPress={() => {
        setError(null);
        setCargando(true);
        void recargarOnboarding()
          .catch((e) => setError(mensajeDeError(e, "No se pudo cargar tu perfil.")))
          .finally(() => setCargando(false));
      }} />
      <Boton titulo="Cerrar sesión" secundario onPress={() => void logout()} />
    </Pantalla>
  );
}

type Paso = keyof typeof PASOS;

const TELEFONO_VALIDO = /^04\d{9}$/;

function FormularioPaso({ paso, usuario }: {
  paso: Paso;
  usuario: { categoria: Categoria; ubicacion: Punto | null; telefono: string | null };
}) {
  const { resolverOnboarding, logout } = useAuth();
  const [telefono, setTelefono] = useState(usuario.telefono ?? "");
  const [ubicacion, setUbicacion] = useState<Punto | null>(usuario.ubicacion);
  const [categoria, setCategoria] = useState(usuario.categoria);
  const [tramos, setTramos] = useState<TramoGuardado[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cargandoGps, setCargandoGps] = useState(false);

  const usarUbicacion = async () => {
    setError(null);
    setCargandoGps(true);
    try {
      if (USE_MOCKS) {
        setUbicacion(CENTRO_MERIDA);
        return;
      }
      if (!requireOptionalNativeModule("ExpoLocation")) {
        setError("El GPS no está disponible en esta versión.");
        return;
      }
      const gps: typeof import("expo-location") = require("expo-location");
      const permiso = await gps.requestForegroundPermissionsAsync();
      if (!permiso.granted) {
        setError("Puedes elegir tu ubicación en el mapa o saltar este paso.");
        return;
      }
      const { coords } = await gps.getCurrentPositionAsync({ accuracy: gps.Accuracy.Balanced });
      setUbicacion({ lat: coords.latitude, lng: coords.longitude });
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo obtener tu ubicación."));
    } finally {
      setCargandoGps(false);
    }
  };

  const avanzar = async (omitir: boolean) => {
    setError(null);
    setOcupado(true);
    try {
      if (omitir) await resolverOnboarding({ paso, omitir: true });
      else if (paso === "telefono" && TELEFONO_VALIDO.test(telefono)) await resolverOnboarding({ paso, perfil: { telefono } });
      else if (paso === "ubicacion" && ubicacion) await resolverOnboarding({ paso, perfil: { ubicacion } });
      else if (paso === "categoria") await resolverOnboarding({ paso, perfil: { categoria } });
      else if (paso === "tramos" && tramos.length) await resolverOnboarding({ paso, tramos });
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo guardar este paso."));
    } finally {
      setOcupado(false);
    }
  };

  let contenido: ReactNode;
  if (paso === "telefono") {
    contenido = (
      <CampoFormulario
        etiqueta="Teléfono"
        icono="call-outline"
        value={telefono}
        onChangeText={(t) => setTelefono(t.replace(/\D/g, ""))}
        placeholder="04141234567"
        keyboardType="phone-pad"
        maxLength={11}
        autoComplete="tel"
        editable={!ocupado}
        ayuda="11 dígitos, empieza por 04. Puedes darlo después: te lo pedimos antes de tu primer pago móvil."
      />
    );
  } else if (paso === "ubicacion") {
    contenido = (
      <>
        <Boton titulo={USE_MOCKS ? "Usar ubicación de prueba" : "Usar mi ubicación"} icono="locate-outline" secundario
          cargando={cargandoGps} deshabilitado={ocupado || cargandoGps} onPress={() => void usarUbicacion()} />
        {mapaDisponible && (
          <>
            <AppText variant="etiqueta">También puedes tocar el mapa y mover el pin.</AppText>
            <View style={styles.mapa}>
              <MapaUnidades unidades={[]} punto={ubicacion} onElegirPunto={ocupado ? undefined : setUbicacion} />
            </View>
          </>
        )}
      </>
    );
  } else if (paso === "tramos") {
    contenido = <SelectorTramos ubicacion={usuario.ubicacion} tramos={tramos} onChange={setTramos} />;
  } else {
    contenido = <SelectorCategoria valor={categoria} onChange={setCategoria} />;
  }

  const deshabilitado = ocupado || cargandoGps;
  const sinSeleccion = (paso === "telefono" && !TELEFONO_VALIDO.test(telefono))
    || (paso === "ubicacion" && !ubicacion) || (paso === "tramos" && !tramos.length);
  return (
    <Pantalla
      titulo={PASOS[paso].titulo}
      subtitulo={PASOS[paso].motivo}
      pie={
        <View style={styles.acciones}>
          {error && <AppText style={styles.error} accessibilityLiveRegion="polite">{error}</AppText>}
          <Boton titulo="Continuar" cargando={ocupado} deshabilitado={deshabilitado || sinSeleccion}
            onPress={() => void avanzar(false)} />
          <Boton titulo="Ahora no" secundario deshabilitado={deshabilitado} onPress={() => void avanzar(true)} />
        </View>
      }
    >
      {contenido}
      <Boton titulo="Cerrar sesión" secundario deshabilitado={deshabilitado} onPress={() => void logout()} />
    </Pantalla>
  );
}

function SelectorTramos({ ubicacion, tramos, onChange }: {
  ubicacion: Punto | null;
  tramos: TramoGuardado[];
  onChange: (tramos: TramoGuardado[]) => void;
}) {
  const [lineas, setLineas] = useState<Linea[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let activo = true;
    obtenerLineas()
      .then((resultado) => { if (activo) setLineas(resultado); })
      .catch((e) => { if (activo) setError(mensajeDeError(e, "No se pudieron cargar los tramos.")); });
    return () => { activo = false; };
  }, [intento]);

  if (error) return (
    <>
      <AppText style={styles.error} accessibilityLiveRegion="polite">{error}</AppText>
      <Boton titulo="Reintentar" secundario onPress={() => {
        setError(null);
        setIntento((anterior) => anterior + 1);
      }} />
    </>
  );
  if (!lineas) return <AppText>Cargando tramos…</AppText>;

  const opciones = sugerirTramos(lineas, ubicacion);
  if (!opciones.length) return <AppText>Todavía no hay tramos disponibles.</AppText>;
  return (
    <View style={styles.acciones}>
      <AppText variant="etiqueta">Puedes guardar hasta 10 tramos.</AppText>
      {opciones.map(({ linea, tramo }) => {
        const indice = tramos.findIndex((t) => t.lineaCodigo === linea.codigo && t.tramoCodigo === tramo.codigo);
        const seleccionado = indice !== -1;
        const deshabilitado = !seleccionado && tramos.length >= 10;
        return (
          <Pressable
            key={tramo.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: seleccionado, disabled: deshabilitado }}
            disabled={deshabilitado}
            onPress={() => {
              const nuevos = seleccionado
                ? tramos.filter((_, i) => i !== indice)
                : [...tramos, { lineaCodigo: linea.codigo, tramoCodigo: tramo.codigo, orden: tramos.length }];
              onChange(nuevos.map((t, orden) => ({ ...t, orden })));
            }}
            style={[styles.tramo, seleccionado && styles.seleccionado, deshabilitado && styles.deshabilitado]}
          >
            <AppText>{tramo.nombre}</AppText>
            <AppText variant="etiqueta">{linea.nombre}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  acciones: { gap: 8 },
  error: { color: colors.error },
  mapa: { height: 260, overflow: "hidden", borderRadius: radius.md },
  tramo: { padding: 12, borderWidth: 1, borderColor: colors.borde, borderRadius: radius.md, backgroundColor: colors.blanco },
  seleccionado: { borderColor: colors.primario, backgroundColor: colors.primarioClaro },
  deshabilitado: { opacity: 0.5 },
});
