import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { requireOptionalNativeModule } from "expo";
import { mensajeDeError } from "@nucleo/api/errores";
import { useAuth } from "@nucleo/auth/AuthContext";
import { conectarSocket } from "@nucleo/realtime/socket";
import { enviarUbicacion } from "@nucleo/api/ubicacionesApi";
import {
  alReportar,
  detenerTurnoSegundoPlano,
  esSinTurno,
  iniciarTurnoSegundoPlano,
  turnoSegundoPlanoActivo,
} from "@nucleo/ubicacion/turnoSegundoPlano";

const INTERVALO_MS = 30_000;

// Un APK compilado antes de instalar expo-location no trae el GPS: importarlo lanzaría error.
// Por eso se comprueba el módulo nativo y la librería se carga solo si existe.
const gpsDisponible = requireOptionalNativeModule("ExpoLocation") != null;
const cargarLocation = (): typeof import("expo-location") => require("expo-location");

// Contrato v3 §5.1 y §11: el backend cierra el turno y avisa con «turno:cerrado».
const MOTIVOS_CIERRE: Record<string, string> = {
  sin_senal: "Tu turno se cerró porque la unidad estuvo 20 min sin enviar ubicación.",
  unidad_reasignada: "El administrador de tu línea te asignó otra unidad. Empieza el turno de nuevo.",
  eliminado: "Tu turno se cerró: el administrador de tu línea cambió tu cuenta o tu unidad.",
};

/** "segundo_plano" = sigue enviando con el teléfono bloqueado; "primer_plano" = solo con la app abierta. */
export type ModoTurno = "segundo_plano" | "primer_plano";

interface Turno {
  /** false = hace falta un dev build nuevo. */
  disponible: boolean;
  enTurno: boolean;
  modo: ModoTurno | null;
  activando: boolean;
  error: string | null;
  ultimoEnvio: Date | null;
  cambiar: (activar: boolean) => void;
}

const TurnoContext = createContext<Turno | null>(null);

/**
 * «En turno» (contrato 6.3, v3 §7): mientras esté activo, POST /ubicaciones cada 30 s.
 * Con permiso "todo el tiempo", lo envía la tarea de segundo plano (nucleo/ubicacion/turnoSegundoPlano),
 * que sigue con el teléfono bloqueado y sobrevive a cerrar la app. Sin ese permiso, un intervalo
 * mientras la app está abierta, como en el v2.
 * Vive por encima de las pestañas del recolector para no apagarse al cambiar de pantalla.
 */
export function TurnoProvider({ children }: { children: ReactNode }) {
  const [modo, setModo] = useState<ModoTurno | null>(null);
  const [activando, setActivando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ultimoEnvio, setUltimoEnvio] = useState<Date | null>(null);
  const enTurno = modo !== null;
  const { sesion } = useAuth();

  // Si el turno quedó activo en segundo plano (se cerró la app), la pantalla lo muestra encendido.
  useEffect(() => {
    void turnoSegundoPlanoActivo().then((activo) => activo && setModo("segundo_plano"));
  }, []);

  useEffect(
    () =>
      alReportar((r) => {
        if ("turnoTerminado" in r) {
          setModo(null);
          setError(r.turnoTerminado);
        } else if ("error" in r) setError(r.error);
        else {
          setUltimoEnvio(r.enviadoEn);
          setError(null);
        }
      }),
    []
  );

  // El aviso llega por socket con la app abierta; si no llega, POST /ubicaciones responde SIN_TURNO (ver esSinTurno).
  useEffect(() => {
    const socket = sesion ? conectarSocket(sesion.token) : null;
    if (!socket) return;
    const alCerrar = ({ motivo }: { motivo: string }) => {
      setModo(null);
      setError(MOTIVOS_CIERRE[motivo] ?? "Tu turno se cerró. Vuelve a empezarlo para aparecer en el mapa.");
      void detenerTurnoSegundoPlano();
    };
    socket.on("turno:cerrado", alCerrar);
    return () => void socket.off("turno:cerrado", alCerrar);
  }, [sesion]);

  const cambiar = useCallback(async (activar: boolean) => {
    setError(null);
    if (!activar) {
      setModo(null);
      await detenerTurnoSegundoPlano();
      return;
    }
    if (!gpsDisponible) {
      setError("Esta versión de la app no trae el GPS. Instala el build nuevo.");
      return;
    }
    setActivando(true);
    try {
      const r = await iniciarTurnoSegundoPlano();
      if (r === "segundo_plano") setModo("segundo_plano");
      else {
        setModo("primer_plano");
        setError("Sin permiso «Permitir todo el tiempo»: tu unidad sale del mapa si bloqueas el teléfono.");
      }
    } catch (e) {
      setError(
        (e as Error).message === "SIN_PERMISO"
          ? "Sin permiso de ubicación. Actívalo en los ajustes del teléfono."
          : "No se pudo activar la ubicación."
      );
    } finally {
      setActivando(false);
    }
  }, []);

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
        if (esSinTurno(e)) {
          setModo(null);
          setError(mensajeDeError(e, "Tu turno se cerró. Vuelve a empezarlo para aparecer en el mapa."));
        } else setError("No se pudo enviar tu ubicación. Revisa el GPS y la conexión; se reintenta en 30 s.");
      }
    };

    void enviar();
    const id = setInterval(() => void enviar(), INTERVALO_MS);
    return () => {
      cancelado = true;
      clearInterval(id);
    };
  }, [modo]);

  return (
    <TurnoContext.Provider
      value={{ disponible: gpsDisponible, enTurno, modo, activando, error, ultimoEnvio, cambiar: (a) => void cambiar(a) }}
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
