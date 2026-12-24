import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { CompositeNavigationProp, NavigatorScreenParams } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { Sentido } from "../types/mapa";

export type AuthStackParams = { Login: undefined; Registro: undefined; Google: undefined; Onboarding: undefined };
// «¿A dónde vas?» abre un tramo en Inicio: `vez` cambia en cada toque, para abrirlo aunque sea el mismo.
export type AbrirTramo = { lineaCodigo: number; tramoCodigo: number; sentido?: Sentido; vez: number };
export type PasajeroTabsParams = {
  Inicio: { abrir?: AbrirTramo } | undefined;
  Destino: { elegirEnMapa: { vez: number } } | undefined;
  Precios: undefined;
  Pagar: undefined;
  Historial: undefined;
  Mapa: { abrir?: AbrirTramo } | undefined;
  Perfil: undefined;
};
// Recargar se abre encima de las pestañas.
export type PasajeroStackParams = { Tabs: NavigatorScreenParams<PasajeroTabsParams>; Recargar: undefined };
// Recolector con pagos v2 (Cobrar, Cobros, Mi línea), o con el backend v2 sin Google (Turno = interruptor de ubicación).
export type RecolectorTabsParams = { Turno: undefined; Cobrar: undefined; CobrosHoy: undefined; MiLinea: undefined; Mapa: undefined };
// Contrato v3 §13: el chofer maneja el turno; el recolector solo ve el de su unidad.
export type ChoferTabsParams = { Turno: undefined; Mapa: undefined };
export type RecolectorV3TabsParams = { MiUnidad: undefined; Mapa: undefined };

export type AuthNav = NativeStackNavigationProp<AuthStackParams>;
export type PasajeroNav = CompositeNavigationProp<
  BottomTabNavigationProp<PasajeroTabsParams>,
  NativeStackNavigationProp<PasajeroStackParams>
>;
