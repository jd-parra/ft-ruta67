import { requireOptionalNativeModule } from "expo";
import type { LocationObject } from "expo-location";
import { setAuthToken } from "@nucleo/api/client";
import { codigoDeError, mensajeDeError } from "@nucleo/api/errores";
import { enviarUbicacion } from "@nucleo/api/ubicacionesApi";
import { leerSesion } from "@nucleo/auth/tokenStorage";

/**
 * Ubicación del turno con el teléfono bloqueado (contrato v3 §7 y §13): una tarea de expo-task-manager
 * con servicio en primer plano en Android (la notificación fija «En turno»). Sin esto, la unidad queda
 * "sin señal" a los 5 min de bloquear el teléfono y "fuera de servicio" a los 20.
 *
 * La tarea puede correr con la app cerrada (sin pantallas montadas): por eso lee el token de SecureStore
 * y no depende de React.
 */
export const TAREA_UBICACION = "ruta67-ubicacion-turno";
const INTERVALO_MS = 30_000;
// Android puede entregar lecturas antes de tiempo o en lote: se envía una cada ~30 s.
const MINIMO_ENTRE_ENVIOS_MS = 25_000;

// Un APK compilado antes de expo-task-manager no trae la tarea: importarla lanzaría error.
export const segundoPlanoDisponible =
  requireOptionalNativeModule("ExpoLocation") != null && requireOptionalNativeModule("ExpoTaskManager") != null;
const cargarLocation = (): typeof import("expo-location") => require("expo-location");
const cargarTaskManager = (): typeof import("expo-task-manager") => require("expo-task-manager");

let ultimoEnvio = 0;

/** `turnoTerminado`: el backend ya no tiene turno abierto para la unidad y el envío se detuvo. */
export type ReporteTurno = { enviadoEn: Date } | { error: string } | { turnoTerminado: string };
const oyentes = new Set<(r: ReporteTurno) => void>();

/** Para que la pantalla muestre "último envío" y errores aunque el envío lo haga la tarea. */
export function alReportar(fn: (r: ReporteTurno) => void): () => void {
  oyentes.add(fn);
  return () => void oyentes.delete(fn);
}
const avisar = (r: ReporteTurno) => oyentes.forEach((fn) => fn(r));

/**
 * Contrato v3 §8.5: sin turno abierto, POST /ubicaciones responde 409 SIN_TURNO. Pasa si el backend
 * cerró el turno a los 20 min sin señal, o si se terminó desde otro lado. Seguir enviando no sirve.
 */
export const esSinTurno = (e: unknown) => codigoDeError(e) === "SIN_TURNO";

/** Se llama una vez al arrancar (index.ts), fuera de React: Android puede despertar la tarea sin la app abierta. */
export function registrarTareaUbicacion() {
  if (!segundoPlanoDisponible) return;
  cargarTaskManager().defineTask<{ locations: LocationObject[] }>(TAREA_UBICACION, async ({ data, error }) => {
    if (error) {
      avisar({ error: "No se pudo leer el GPS. Se reintenta en 30 s." });
      return;
    }
    const ultima = data?.locations?.at(-1);
    if (!ultima || Date.now() - ultimoEnvio < MINIMO_ENTRE_ENVIOS_MS) return;

    // Con la app cerrada el módulo de la API arranca sin token.
    const sesion = await leerSesion().catch(() => null);
    if (!sesion) {
      await detenerTurnoSegundoPlano(); // cerró sesión: no seguir enviando
      return;
    }
    setAuthToken(sesion.token);
    try {
      ultimoEnvio = Date.now();
      await enviarUbicacion(ultima.coords.latitude, ultima.coords.longitude);
      avisar({ enviadoEn: new Date() });
    } catch (e) {
      if ((e as { response?: { status?: number } }).response?.status === 401) {
        await detenerTurnoSegundoPlano();
        return;
      }
      if (esSinTurno(e)) {
        await detenerTurnoSegundoPlano();
        avisar({ turnoTerminado: mensajeDeError(e, "Tu turno se cerró. Vuelve a empezarlo para aparecer en el mapa.") });
        return;
      }
      avisar({ error: "No se pudo enviar tu ubicación. Revisa la conexión; se reintenta en 30 s." });
    }
  });
}

export type ResultadoInicio = "segundo_plano" | "sin_permiso_fondo";

/**
 * Pide los permisos y arranca la tarea. Si el chofer no da el permiso "Permitir todo el tiempo",
 * devuelve "sin_permiso_fondo": el turno sigue, pero solo con la app abierta (como en el v2).
 * Lanza si no hay permiso de ubicación en absoluto.
 */
export async function iniciarTurnoSegundoPlano(): Promise<ResultadoInicio> {
  const Location = cargarLocation();
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new Error("SIN_PERMISO");
  if (!segundoPlanoDisponible) return "sin_permiso_fondo";
  // En Android 11+ esto abre los ajustes de la app: el chofer tiene que elegir "Permitir todo el tiempo".
  const fondo = await Location.requestBackgroundPermissionsAsync();
  if (!fondo.granted) return "sin_permiso_fondo";

  ultimoEnvio = 0;
  await Location.startLocationUpdatesAsync(TAREA_UBICACION, {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: INTERVALO_MS,
    distanceInterval: 0, // también parado en la parada: si no, la unidad "pierde señal"
    deferredUpdatesInterval: INTERVALO_MS,
    activityType: Location.ActivityType.AutomotiveNavigation,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: "Ruta67 · En turno",
      notificationBody: "Tu unidad aparece en el mapa. Desactiva «En turno» en la app al terminar.",
      notificationColor: "#6D28D9",
      killServiceOnDestroy: false,
    },
  });
  return "segundo_plano";
}

export async function detenerTurnoSegundoPlano(): Promise<void> {
  if (!segundoPlanoDisponible) return;
  const Location = cargarLocation();
  if (await Location.hasStartedLocationUpdatesAsync(TAREA_UBICACION).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(TAREA_UBICACION).catch(() => undefined);
  }
}

/** Al abrir la app: ¿quedó un turno activo de antes (la tarea sobrevive a cerrar la app)? */
export async function turnoSegundoPlanoActivo(): Promise<boolean> {
  if (!segundoPlanoDisponible) return false;
  return cargarLocation().hasStartedLocationUpdatesAsync(TAREA_UBICACION).catch(() => false);
}
