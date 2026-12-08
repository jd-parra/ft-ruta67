import type { Categoria } from "./auth";
import type { TramoGuardado, Unidad } from "./lineas";

export type Rol = "pasajero" | "chofer" | "recolector" | "admin_linea" | "central";

export interface Usuario {
  id: string;
  nombre: string;
  correo: string | null;           // de Google
  fotoUrl: string | null;          // de Google
  telefono: string | null;         // 11 dígitos, empieza por 04; sin verificar
  rol: Rol;
  categoria: Categoria;            // la declara el pasajero; el chofer la ve al validar un pago
  ubicacion: { lat: number; lng: number } | null;  // redondeada a 3 decimales (~100 m)
  lineas: number[];                // solo admin_linea: códigos de las líneas que administra
  unidad?: Unidad | null;          // chofer y recolector: su unidad fija, asignada por el admin de la línea
  permisos?: Permisos;             // solo chofer (§8.5)
  onboarding?: Onboarding;         // solo pasajero (§7.2)
  creadoEn: string;
}

export interface Permisos {
  cerrarJornada: boolean;          // puede marcar "terminé por hoy"
  editarParadas: boolean;          // puede editar el recorrido y las paradas fijas de los tramos de la línea de su unidad
}

export interface Onboarding {
  completo: boolean;               // no queda ningún paso obligatorio pendiente
  pasos: {
    id: "telefono" | "ubicacion" | "tramos" | "categoria";
    estado: "pendiente" | "listo" | "omitido";
    obligatorio: boolean;
  }[];
}

export interface SesionGoogle {
  token: string;
  usuario: Usuario;
  nuevo: boolean;
}

export type PasoOnboarding = Onboarding["pasos"][number]["id"];
/** `PATCH /me` (§8.1): `{ nombre?, telefono?, categoria?, ubicacion?: { lat, lng } | null }`. */
export type DatosPerfil = Partial<Pick<Usuario, "nombre" | "ubicacion" | "categoria">> & { telefono?: string };

export interface SesionV3 extends SesionGoogle {
  version: 3;
  tramosMock?: TramoGuardado[];
}
