import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { login as loginApi, loginGoogle, registrar as registrarApi, type Credenciales, type DatosRegistro } from "@nucleo/api/authApi";
import { setAuthToken, setOnUnauthorized } from "@nucleo/api/client";
import { actualizarPerfil as actualizarPerfilApi, guardarTramos as guardarTramosApi, obtenerOnboarding, obtenerPerfil, omitirPaso } from "@nucleo/api/perfilApi";
import { API_V3, USE_MOCKS } from "@nucleo/config";
import type { CuentaMock } from "@nucleo/mocks/v3/auth";
import { configurarPasajeroMock } from "@nucleo/mocks/v3/pasajero";
import { desconectarSocket } from "@nucleo/realtime/socket";
import type { Sesion } from "@nucleo/types/auth";
import type { DatosPerfil, PasoOnboarding, SesionV3 } from "@nucleo/types/authV3";
import type { TramoGuardado } from "@nucleo/types/lineas";
import { detenerTurnoSegundoPlano } from "@nucleo/ubicacion/turnoSegundoPlano";
import { obtenerIdTokenGoogle, salirDeGoogle } from "./google";
import { resolverPasoMock } from "./onboarding";
import { borrarSesion, guardarSesion, leerSesion, type SesionApp } from "./tokenStorage";

type AccionOnboarding =
  | { paso: PasoOnboarding; omitir: true }
  | { paso: "telefono" | "ubicacion" | "categoria"; perfil: DatosPerfil }
  | { paso: "tramos"; tramos: TramoGuardado[] };

interface AuthValue {
  sesion: SesionApp | null;
  cargando: boolean;
  login: (c: Credenciales) => Promise<void>;
  registrar: (d: DatosRegistro) => Promise<void>;
  entrarConGoogle: (cuentaMock?: CuentaMock) => Promise<void>;
  resolverOnboarding: (accion: AccionOnboarding) => Promise<void>;
  recargarOnboarding: () => Promise<void>;
  /** PATCH /me (Perfil): la sesión se queda con el usuario que devuelve el backend. */
  actualizarPerfil: (datos: DatosPerfil) => Promise<void>;
  /** PUT /me/tramos. Con mocks, la lista también se guarda en la sesión para recuperarla al reabrir. */
  guardarTramos: (tramos: TramoGuardado[]) => Promise<TramoGuardado[]>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function esSesionV3(sesion: SesionApp | null): sesion is SesionV3 {
  return sesion !== null && "version" in sesion && sesion.version === 3;
}

// Con mocks, el backend simulado del pasajero trabaja sobre el usuario y los tramos de la sesión.
// Se configura antes de publicar la sesión: las pantallas que se montan con ella ya lo encuentran listo.
function prepararMocks(s: SesionApp | null) {
  if (!USE_MOCKS) return;
  configurarPasajeroMock(esSesionV3(s) && s.usuario.rol === "pasajero" ? s.usuario : null, esSesionV3(s) ? s.tramosMock : undefined);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<SesionApp | null>(null);
  const [cargando, setCargando] = useState(true);

  const limpiarSesion = useCallback(async () => {
    setAuthToken(null);
    prepararMocks(null);
    setSesion(null);
    desconectarSocket();
    await Promise.all([borrarSesion(), detenerTurnoSegundoPlano()]);
  }, []);

  useEffect(() => {
    let activo = true;
    setOnUnauthorized(() => void limpiarSesion().catch(() => undefined));
    leerSesion()
      .then((s) => {
        if (activo && s) {
          setAuthToken(s.token);
          prepararMocks(s);
          setSesion(s);
        }
      })
      .catch(() => undefined)
      .finally(() => activo && setCargando(false));
    return () => {
      activo = false;
      setOnUnauthorized(null);
    };
  }, [limpiarSesion]);

  const iniciar = useCallback(async (s: Sesion | SesionV3) => {
    await guardarSesion(s);
    setAuthToken(s.token);
    prepararMocks(s);
    setSesion(s);
  }, []);

  const iniciarPorTelefono = useCallback(async (s: Sesion, nuevo: boolean) => {
    if (!API_V3) return iniciar(s);
    const usuario = await obtenerPerfil(s.token);
    await iniciar({ version: 3, token: s.token, usuario, nuevo });
  }, [iniciar]);

  const login = useCallback(async (c: Credenciales) => iniciarPorTelefono(await loginApi(c), false), [iniciarPorTelefono]);
  const registrar = useCallback(async (d: DatosRegistro) => iniciarPorTelefono(await registrarApi(d), true), [iniciarPorTelefono]);

  const entrarConGoogle = useCallback(async (cuentaMock?: CuentaMock) => {
    const idToken = USE_MOCKS ? "" : await obtenerIdTokenGoogle();
    if (idToken === null) return;
    const respuesta = await loginGoogle(idToken, cuentaMock);
    await iniciar({ ...respuesta, version: 3 });
  }, [iniciar]);

  const recargarOnboarding = useCallback(async () => {
    if (!esSesionV3(sesion) || USE_MOCKS) return;
    const onboarding = await obtenerOnboarding();
    await iniciar({ ...sesion, usuario: { ...sesion.usuario, onboarding } });
  }, [iniciar, sesion]);

  const resolverOnboarding = useCallback(async (accion: AccionOnboarding) => {
    if (!esSesionV3(sesion)) return;
    if (USE_MOCKS) {
      const actualizada = "omitir" in accion
        ? resolverPasoMock(sesion, accion.paso, "omitido")
        : "tramos" in accion
          ? resolverPasoMock(sesion, accion.paso, "listo", undefined, accion.tramos)
          : resolverPasoMock(sesion, accion.paso, "listo", accion.perfil);
      await iniciar(actualizada);
      return;
    }
    let usuario = sesion.usuario;
    if ("omitir" in accion) {
      usuario = { ...usuario, onboarding: await omitirPaso(accion.paso) };
    } else if ("tramos" in accion) {
      await guardarTramosApi(accion.tramos);
      usuario = { ...usuario, onboarding: await obtenerOnboarding() };
    } else {
      usuario = await actualizarPerfilApi(accion.perfil);
      if (!usuario.onboarding) usuario = { ...usuario, onboarding: await obtenerOnboarding() };
    }
    await iniciar({ ...sesion, usuario });
  }, [iniciar, sesion]);

  const actualizarPerfil = useCallback(async (datos: DatosPerfil) => {
    if (!esSesionV3(sesion)) return;
    const usuario = await actualizarPerfilApi(datos);
    // Si el backend no manda el onboarding en la respuesta, se conserva el que había.
    await iniciar({ ...sesion, usuario: { ...usuario, onboarding: usuario.onboarding ?? sesion.usuario.onboarding } });
  }, [iniciar, sesion]);

  const guardarTramos = useCallback(async (tramos: TramoGuardado[]) => {
    const guardados = await guardarTramosApi(tramos);
    if (USE_MOCKS && esSesionV3(sesion)) await iniciar({ ...sesion, tramosMock: guardados });
    return guardados;
  }, [iniciar, sesion]);

  const logout = useCallback(async () => {
    await limpiarSesion();
    if (esSesionV3(sesion) && !USE_MOCKS) await salirDeGoogle().catch(() => undefined);
  }, [limpiarSesion, sesion]);

  const value = useMemo(
    () => ({ sesion, cargando, login, registrar, entrarConGoogle, resolverOnboarding, recargarOnboarding, actualizarPerfil, guardarTramos, logout }),
    [sesion, cargando, login, registrar, entrarConGoogle, resolverOnboarding, recargarOnboarding, actualizarPerfil, guardarTramos, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
