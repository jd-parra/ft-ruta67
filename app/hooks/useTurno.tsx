import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { requireOptionalNativeModule } from "expo";
import {
  actualizarTurno,
  empezarTurno,
  enviarUbicacion,
  obtenerMiLinea,
  obtenerTurno,
  obtenerTurnoRecolector,
  terminarTurno,
  turnoConUnidadEnVivo,
  type CambiosTurno,
  type EstadoTurnoRecolector,
} from "@nucleo/api/choferApi";
import { codigoDeError, mensajeDeError } from "@nucleo/api/errores";
import { esSesionV3, useAuth } from "@nucleo/auth/AuthContext";
import { USE_MOCKS } from "@nucleo/config";
import { alCambiarUnidadMock, alCerrarTurnoMock, configurarChoferMock, configurarRecolectorMock } from "@nucleo/mocks/v3/chofer";
import { conectarSocket } from "@nucleo/realtime/socket";
import type { EstadoTurno } from "@nucleo/types/chofer";
import type { Linea, Sentido, UnidadEnVivo } from "@nucleo/types/lineas";
import { esSinTurno, motivoDeSinTurno, textoDeMotivo } from "@nucleo/ubicacion/cierreTurno";
import {
  alReportar,
  detenerTurnoSegundoPlano,
  iniciarTurnoSegundoPlano,
  turnoSegundoPlanoActivo,
} from "@nucleo/ubicacion/turnoSegundoPlano";

const INTERVALO_MS = 30_000;

// Un APK compilado antes de instalar expo-location no trae el GPS: importarlo lanzaría error.
// Por eso se comprueba el módulo nativo y la librería se carga solo si existe.
const gpsDisponible = requireOptionalNativeModule("ExpoLocation") != null;
const cargarLocation = (): typeof import("expo-location") => require("expo-location");

/** "segundo_plano" = sigue enviando con el teléfono bloqueado; "primer_plano" = solo con la app abierta. */
export type ModoTurno = "segundo_plano" | "primer_plano";

/**
 * - `cargando`: esperando GET /turno.
 * - `sin_unidad`: `409 SIN_UNIDAD`, el admin de la línea todavía no le asignó unidad.
 * - `error`: GET /turno falló (sin conexión…), se puede reintentar.
 * - `libre`: tiene unidad y no hay turno abierto → «Empezar turno».
 * - `en_turno`: hay turno abierto → «En turno».
 */
export type FaseTurno = "cargando" | "sin_unidad" | "error" | "libre" | "en_turno";

interface Turno {
  /** false = hace falta un dev build nuevo. */
  disponible: boolean;
  /** La ubicación se está enviando (también lo usa «Cobrar» de pagos v2). */
  enTurno: boolean;
  modo: ModoTurno | null;
  activando: boolean;
  /** Error de la ubicación o de la última acción. */
  error: string | null;
  ultimoEnvio: Date | null;
  /** Pagos v2: prende o apaga solo la ubicación, sin POST /turno. */
  cambiar: (activar: boolean) => void;

  // ---- Contrato v3 §8.5 ----
  fase: FaseTurno;
  /** Lo último de GET /turno (unidad, permisos y el turno abierto, si hay). */
  estado: EstadoTurno | null;
  /** La línea de su unidad, con tramos, recorridos y paradas. */
  linea: Linea | null;
  errorLinea: string | null;
  /** Por qué se cerró el turno sin que el chofer lo pidiera (`turno:cerrado` o `SIN_TURNO`). */
  motivoCierre: string | null;
  /** Hay una petición del turno en curso. */
  ocupado: boolean;
  recargar: () => void;
  recargarLinea: () => Promise<void>;
  empezar: (tramoCodigo: number, sentido: Sentido) => Promise<boolean>;
  actualizar: (cambios: CambiosTurno) => Promise<boolean>;
  /** `false` = «Fuera de servicio»; `true` = «Terminé por hoy». */
  terminar: (finJornada: boolean) => Promise<boolean>;
  /** Reintenta arrancar la ubicación (p. ej. después de dar el permiso). */
  activarUbicacion: () => void;
  /** Una acción recibió `409 SIN_TURNO`: el backend ya cerró el turno. */
  turnoCerrado: (e: unknown) => void;
}

const TurnoContext = createContext<Turno | null>(null);

/**
 * El turno del chofer (contrato v3 §8.5 y §13 «App: chofer»). Al entrar, GET /turno decide si muestra
 * la espera (sin unidad), «Empezar turno» o «En turno». La ubicación (POST /ubicaciones cada 30 s) arranca
 * después de POST /turno y se apaga con DELETE /turno o cuando el backend cierra el turno.
 *
 * Con permiso "todo el tiempo", la envía la tarea de segundo plano (nucleo/ubicacion/turnoSegundoPlano),
 * que sigue con el teléfono bloqueado y sobrevive a cerrar la app. Sin ese permiso, un intervalo
 * mientras la app está abierta.
 * Vive por encima de las pestañas del chofer para no apagarse al cambiar de pantalla.
 */
export function TurnoProvider({ children }: { children: ReactNode }) {
  const [modo, setModo] = useState<ModoTurno | null>(null);
  const [activando, setActivando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ultimoEnvio, setUltimoEnvio] = useState<Date | null>(null);
  const [fase, setFase] = useState<FaseTurno>("cargando");
  const [estado, setEstado] = useState<EstadoTurno | null>(null);
  const [linea, setLinea] = useState<Linea | null>(null);
  const [errorLinea, setErrorLinea] = useState<string | null>(null);
  const [motivoCierre, setMotivoCierre] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const { sesion } = useAuth();
  const usuario = esSesionV3(sesion) ? sesion.usuario : null;
  const esChoferV3 = usuario?.rol === "chofer";
  const modoRef = useRef(modo);
  modoRef.current = modo;

  // ---- Ubicación ----

  const iniciarUbicacion = useCallback(async () => {
    if (modoRef.current) return;
    if (!gpsDisponible) {
      setError("Esta versión de la app no trae el GPS. Instala el build nuevo.");
      return;
    }
    if (await turnoSegundoPlanoActivo()) {
      setModo("segundo_plano");
      return;
    }
    setActivando(true);
    try {
      const r = await iniciarTurnoSegundoPlano();
      if (r === "segundo_plano") {
        setModo("segundo_plano");
        setError(null);
      } else {
        setModo("primer_plano");
        setError("Sin permiso «Permitir todo el tiempo»: tu unidad sale del mapa si bloqueas el teléfono.");
      }
    } catch (e) {
      setError(
        (e as Error).message === "SIN_PERMISO"
          ? "Sin permiso de ubicación. Actívalo en los ajustes del teléfono y toca «Activar ubicación»."
          : "No se pudo activar la ubicación."
      );
    } finally {
      setActivando(false);
    }
  }, []);

  const apagarUbicacion = useCallback(async () => {
    setModo(null);
    await detenerTurnoSegundoPlano();
  }, []);

  /** El turno terminó (lo pidió el chofer o lo cerró el backend): vuelve a «Empezar turno». */
  const cerrar = useCallback(
    (motivo: string | null) => {
      setFase((f) => (f === "en_turno" || f === "cargando" ? "libre" : f));
      setEstado((e) => (e ? { ...e, turno: null } : e));
      setMotivoCierre(motivo);
      setError(null);
      void apagarUbicacion();
    },
    [apagarUbicacion]
  );

  const turnoCerrado = useCallback((e: unknown) => cerrar(motivoDeSinTurno(e)), [cerrar]);

  // ---- GET /turno y la línea ----

  const cargarLinea = useCallback(async (lineaCodigo: number) => {
    try {
      const l = await obtenerMiLinea(lineaCodigo);
      setLinea(l);
      setErrorLinea(l ? null : "No se encontró la línea de tu unidad.");
    } catch (e) {
      setErrorLinea(mensajeDeError(e, "No se pudieron cargar los tramos de tu línea."));
    }
  }, []);

  const cargar = useCallback(async () => {
    try {
      const e = await obtenerTurno();
      setEstado(e);
      void cargarLinea(e.unidad.lineaCodigo);
      if (e.turno) {
        setFase("en_turno");
        void iniciarUbicacion();
      } else {
        // Si la tarea quedó prendida, el backend ya cerró el turno: seguir enviando no sirve.
        setFase("libre");
        if (modoRef.current || (await turnoSegundoPlanoActivo())) void apagarUbicacion();
      }
    } catch (e) {
      if (codigoDeError(e) === "SIN_UNIDAD") {
        setEstado(null);
        setFase("sin_unidad");
        void apagarUbicacion();
      } else {
        setFase((f) => (f === "cargando" || f === "error" ? "error" : f));
        setError(mensajeDeError(e, "No se pudo consultar tu turno."));
      }
    }
  }, [cargarLinea, iniciarUbicacion, apagarUbicacion]);

  useEffect(() => {
    if (!esChoferV3) {
      // Pagos v2 (recolector): solo el interruptor de ubicación. Si quedó activa de antes, se muestra encendida.
      setFase("libre");
      void turnoSegundoPlanoActivo().then((activo) => activo && setModo("segundo_plano"));
      return;
    }
    if (USE_MOCKS) configurarChoferMock(usuario?.unidad ?? null, usuario?.permisos);
    setFase("cargando");
    void cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [esChoferV3, usuario?.id, usuario?.unidad?.codigo, cargar]);

  // Al volver a la app, el backend pudo haber cerrado el turno mientras estaba en segundo plano.
  useEffect(() => {
    if (!esChoferV3) return;
    const sub = AppState.addEventListener("change", (s) => s === "active" && void cargar());
    return () => sub.remove();
  }, [esChoferV3, cargar]);

  // ---- Cierre por el backend (§5.1): «turno:cerrado» por socket o 409 SIN_TURNO al enviar ----

  useEffect(
    () =>
      alReportar((r) => {
        if ("turnoTerminado" in r) cerrar(r.turnoTerminado);
        else if ("error" in r) setError(r.error);
        else {
          setUltimoEnvio(r.enviadoEn);
          setError(null);
        }
      }),
    [cerrar]
  );

  useEffect(() => {
    const socket = sesion ? conectarSocket(sesion.token) : null;
    if (!socket) return;
    const alCerrar = ({ motivo }: { motivo: string }) => cerrar(textoDeMotivo(motivo));
    socket.on("turno:cerrado", alCerrar);
    return () => void socket.off("turno:cerrado", alCerrar);
  }, [sesion, cerrar]);

  // En mocks no hay socket: el backend simulado avisa directo.
  useEffect(() => (USE_MOCKS ? alCerrarTurnoMock((motivo) => cerrar(textoDeMotivo(motivo))) : undefined), [cerrar]);

  // ---- Acciones ----

  const empezar = useCallback(
    async (tramoCodigo: number, sentido: Sentido) => {
      if (!gpsDisponible) {
        setError("Esta versión de la app no trae el GPS. Instala el build nuevo.");
        return false;
      }
      setOcupado(true);
      setError(null);
      try {
        const turno = await empezarTurno(tramoCodigo, sentido);
        setEstado((e) => (e ? { ...e, turno } : { turno, unidad: turno.unidad, permisos: { cerrarJornada: false, editarParadas: false } }));
        setMotivoCierre(null);
        setFase("en_turno");
        // Recién con el turno abierto arranca la ubicación (§8.5).
        await iniciarUbicacion();
        return true;
      } catch (e) {
        if (codigoDeError(e) === "SIN_UNIDAD") setFase("sin_unidad");
        setError(mensajeDeError(e, "No se pudo empezar el turno."));
        return false;
      } finally {
        setOcupado(false);
      }
    },
    [iniciarUbicacion]
  );

  const actualizar = useCallback(
    async (cambios: CambiosTurno) => {
      setOcupado(true);
      setError(null);
      try {
        const turno = await actualizarTurno(cambios);
        setEstado((e) => (e ? { ...e, turno } : e));
        return true;
      } catch (e) {
        if (esSinTurno(e)) turnoCerrado(e);
        else setError(mensajeDeError(e, "No se pudo cambiar el turno."));
        return false;
      } finally {
        setOcupado(false);
      }
    },
    [turnoCerrado]
  );

  const terminar = useCallback(
    async (finJornada: boolean) => {
      setOcupado(true);
      setError(null);
      try {
        await terminarTurno(finJornada);
        cerrar(null);
        return true;
      } catch (e) {
        if (esSinTurno(e)) {
          turnoCerrado(e);
          return true;
        }
        setError(mensajeDeError(e, "No se pudo terminar el turno. Revisa la conexión."));
        return false;
      } finally {
        setOcupado(false);
      }
    },
    [cerrar, turnoCerrado]
  );

  /** Pagos v2: el interruptor de «Cobrar», sin turno del backend. */
  const cambiar = useCallback(
    async (activar: boolean) => {
      setError(null);
      if (activar) await iniciarUbicacion();
      else await apagarUbicacion();
    },
    [iniciarUbicacion, apagarUbicacion]
  );

  // Solo primer plano: el intervalo del v2.
  useEffect(() => {
    if (modo !== "primer_plano") return;
    const Location = cargarLocation();
    let cancelado = false;

    const enviar = async () => {
      try {
        const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (cancelado) return;
        await enviarUbicacion(coords.latitude, coords.longitude);
        if (cancelado) return;
        setUltimoEnvio(new Date());
      } catch (e) {
        if (cancelado) return;
        if (esSinTurno(e)) turnoCerrado(e);
        else setError("No se pudo enviar tu ubicación. Revisa el GPS y la conexión; se reintenta en 30 s.");
      }
    };

    void enviar();
    const id = setInterval(() => void enviar(), INTERVALO_MS);
    return () => {
      cancelado = true;
      clearInterval(id);
    };
  }, [modo, turnoCerrado]);

  const lineaCodigo = estado?.unidad.lineaCodigo;
  const recargarLinea = useCallback(async () => {
    if (lineaCodigo != null) await cargarLinea(lineaCodigo);
  }, [lineaCodigo, cargarLinea]);

  return (
    <TurnoContext.Provider
      value={{
        disponible: gpsDisponible,
        enTurno: modo !== null,
        modo,
        activando,
        error,
        ultimoEnvio,
        cambiar: (a) => void cambiar(a),
        fase,
        estado,
        linea,
        errorLinea,
        motivoCierre,
        ocupado,
        recargar: () => {
          setError(null);
          void cargar();
        },
        recargarLinea,
        empezar,
        actualizar,
        terminar,
        activarUbicacion: () => void iniciarUbicacion(),
        turnoCerrado,
      }}
    >
      {children}
    </TurnoContext.Provider>
  );
}

export function useTurno(): Turno {
  const t = useContext(TurnoContext);
  if (!t) throw new Error("useTurno debe usarse dentro de TurnoProvider");
  return t;
}

/** Para pantallas compartidas (el Mapa): null fuera del TurnoProvider (pasajero). */
export function useTurnoOpcional(): Turno | null {
  return useContext(TurnoContext);
}

// ---- Recolector: Mi unidad (contrato v3 §8.5 y §13 «App: recolector» 1) ----

/** Como `FaseTurno`, pero el recolector no maneja el turno: `listo` = ya se sabe si la unidad salió o no. */
export type FaseMiUnidad = "cargando" | "sin_unidad" | "error" | "listo";

export interface MiUnidad {
  fase: FaseMiUnidad;
  /** Lo último de GET /turno (`permisos: null`), con los `unidad:estado` que llegaron después. */
  estado: EstadoTurnoRecolector | null;
  linea: Linea | null;
  error: string | null;
  recargar: () => void;
}

/**
 * El turno de la unidad del recolector, solo para ver: GET /turno al entrar y al volver a la app, y
 * `unidad:estado` (que el backend manda a su usuario, §11) para seguir los cambios del chofer.
 * No envía ubicación ni toca el turno: eso es del chofer (`403 ROL_INVALIDO`).
 */
export function useMiUnidad(): MiUnidad {
  const { sesion } = useAuth();
  const usuario = esSesionV3(sesion) ? sesion.usuario : null;
  const [fase, setFase] = useState<FaseMiUnidad>("cargando");
  const [estado, setEstado] = useState<EstadoTurnoRecolector | null>(null);
  const [linea, setLinea] = useState<Linea | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const e = await obtenerTurnoRecolector();
      setEstado(e);
      setError(null);
      setFase("listo");
      // Solo para poner nombre a la línea y al tramo: si falla, se muestran los códigos.
      obtenerMiLinea(e.unidad.lineaCodigo).then(setLinea, () => undefined);
    } catch (e) {
      if (codigoDeError(e) === "SIN_UNIDAD") {
        setEstado(null);
        setFase("sin_unidad");
      } else {
        setFase((f) => (f === "listo" ? f : "error"));
        setError(mensajeDeError(e, "No se pudo consultar el turno de tu unidad."));
      }
    }
  }, []);

  useEffect(() => {
    if (USE_MOCKS) configurarRecolectorMock(usuario?.unidad ?? null);
    setFase("cargando");
    void cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario?.id, usuario?.unidad?.codigo, cargar]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => s === "active" && void cargar());
    return () => sub.remove();
  }, [cargar]);

  const alCambiar = useCallback((u: UnidadEnVivo) => {
    setEstado((e) => (e ? turnoConUnidadEnVivo(e, u) : e));
  }, []);

  useEffect(() => {
    if (USE_MOCKS) return alCambiarUnidadMock(alCambiar);
    const socket = sesion ? conectarSocket(sesion.token) : null;
    if (!socket) return;
    socket.on("unidad:estado", alCambiar);
    return () => void socket.off("unidad:estado", alCambiar);
  }, [sesion, alCambiar]);

  return {
    fase,
    estado,
    linea,
    error,
    recargar: () => {
      setError(null);
      void cargar();
    },
  };
}
