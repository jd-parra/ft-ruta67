import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { login as loginApi, loginGoogle, registrar as registrarApi, type Credenciales, type DatosRegistro } from "@nucleo/api/authApi";
import { setAuthToken, setOnUnauthorized } from "@nucleo/api/client";
import { actualizarPerfil, guardarTramos, obtenerOnboarding, omitirPaso } from "@nucleo/api/perfilApi";
import { USE_MOCKS } from "@nucleo/config";
import type { CuentaMock } from "@nucleo/mocks/v3/auth";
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
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function esSesionV3(sesion: SesionApp | null): sesion is SesionV3 {
  return sesion !== null && "version" in sesion && sesion.version === 3;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<SesionApp | null>(null);
  const [cargando, setCargando] = useState(true);

  const limpiarSesion = useCallback(async () => {
    setAuthToken(null);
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
    setSesion(s);
  }, []);

  const login = useCallback(async (c: Credenciales) => iniciar(await loginApi(c)), [iniciar]);
  const registrar = useCallback(async (d: DatosRegistro) => iniciar(await registrarApi(d)), [iniciar]);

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
      await guardarTramos(accion.tramos);
      usuario = { ...usuario, onboarding: await obtenerOnboarding() };
    } else {
      usuario = await actualizarPerfil(accion.perfil);
      if (!usuario.onboarding) usuario = { ...usuario, onboarding: await obtenerOnboarding() };
    }
    await iniciar({ ...sesion, usuario });
  }, [iniciar, sesion]);

  const logout = useCallback(async () => {
    await limpiarSesion();
    if (esSesionV3(sesion) && !USE_MOCKS) await salirDeGoogle().catch(() => undefined);
  }, [limpiarSesion, sesion]);

  const value = useMemo(
    () => ({ sesion, cargando, login, registrar, entrarConGoogle, resolverOnboarding, recargarOnboarding, logout }),
    [sesion, cargando, login, registrar, entrarConGoogle, resolverOnboarding, recargarOnboarding, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
