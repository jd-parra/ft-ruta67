import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { CompositeNavigationProp, NavigatorScreenParams } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

export type AuthStackParams = { Login: undefined; Registro: undefined; Google: undefined; Onboarding: undefined };
export type PasajeroTabsParams = { Inicio: undefined; Precios: undefined; Pagar: undefined; Historial: undefined; Mapa: undefined };
// Recargar se abre encima de las pestañas.
export type PasajeroStackParams = { Tabs: NavigatorScreenParams<PasajeroTabsParams>; Recargar: undefined };
export type RecolectorTabsParams = { Turno: undefined; Cobrar: undefined; CobrosHoy: undefined; MiLinea: undefined; Mapa: undefined };

export type AuthNav = NativeStackNavigationProp<AuthStackParams>;
export type PasajeroNav = CompositeNavigationProp<
  BottomTabNavigationProp<PasajeroTabsParams>,
  NativeStackNavigationProp<PasajeroStackParams>
>;
