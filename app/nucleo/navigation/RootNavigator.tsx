import { ActivityIndicator, View } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator, type BottomTabNavigationOptions } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { esSesionV3, useAuth } from "@nucleo/auth/AuthContext";
import { siguientePaso } from "@nucleo/auth/onboarding";
import { AUTH_GOOGLE, PAGOS_V2 } from "@nucleo/config";
import { MiUnidadScreen } from "@pantallas/recolector/MiUnidadScreen";
import { TurnoScreen } from "@pantallas/recolector/TurnoScreen";
import { colors } from "@nucleo/theme";
import { TurnoProvider } from "@hooks/useTurno";
import { TramosGuardadosProvider } from "@hooks/useTramosGuardados";
import { GoogleScreen } from "@pantallas/auth/GoogleScreen";
import { OnboardingScreen } from "@pantallas/auth/OnboardingScreen";
import { LoginScreen } from "@pantallas/auth/LoginScreen";
import { RegistroScreen } from "@pantallas/auth/RegistroScreen";
import { MapaScreen } from "@pantallas/comunes/MapaScreen";
import { MapaPasajeroScreen } from "@pantallas/pasajero/MapaPasajeroScreen";
import { DestinoScreen } from "@pantallas/pasajero/DestinoScreen";
import { InicioScreen } from "@pantallas/pasajero/InicioScreen";
import { PerfilScreen } from "@pantallas/pasajero/PerfilScreen";
import type {
  AuthStackParams,
  ChoferTabsParams,
  PasajeroStackParams,
  PasajeroTabsParams,
  RecolectorTabsParams,
  RecolectorV3TabsParams,
} from "./types";

const AuthStack = createNativeStackNavigator<AuthStackParams>();
const PasajeroStack = createNativeStackNavigator<PasajeroStackParams>();
const PasajeroTabs = createBottomTabNavigator<PasajeroTabsParams>();
const RecolectorTabs = createBottomTabNavigator<RecolectorTabsParams>();
const ChoferTabs = createBottomTabNavigator<ChoferTabsParams>();
const RecolectorV3Tabs = createBottomTabNavigator<RecolectorV3TabsParams>();

type NombreIcono = keyof typeof Ionicons.glyphMap;
const ICONOS: Record<string, [NombreIcono, NombreIcono]> = {
  Inicio: ["home", "home-outline"],
  Pagar: ["phone-portrait", "phone-portrait-outline"],
  Historial: ["time", "time-outline"],
  Cobrar: ["scan-circle", "scan-circle-outline"],
  CobrosHoy: ["receipt", "receipt-outline"],
  MiLinea: ["bus", "bus-outline"],
  Turno: ["bus", "bus-outline"],
  MiUnidad: ["bus", "bus-outline"],
  Mapa: ["map", "map-outline"],
  Precios: ["pricetags", "pricetags-outline"],
  Destino: ["navigate-circle", "navigate-circle-outline"],
  Perfil: ["person-circle", "person-circle-outline"],
};

const opcionesTabs = ({ route }: { route: { name: string } }): BottomTabNavigationOptions => ({
  headerShown: false,
  tabBarActiveTintColor: colors.primario,
  tabBarInactiveTintColor: colors.textoSuave,
  tabBarLabelStyle: { fontWeight: "600" },
  tabBarStyle: { borderTopColor: colors.borde },
  tabBarIcon: ({ focused, color, size }) => (
    <Ionicons name={ICONOS[route.name]?.[focused ? 0 : 1] ?? "ellipse"} color={color} size={size} />
  ),
});

// Navegación separada por rol: cada modo tiene su propio árbol.
function PasajeroTabsNavigator() {
  return (
    <PasajeroTabs.Navigator screenOptions={opcionesTabs}>
      {PAGOS_V2 ? (
        <>
          <PasajeroTabs.Screen name="Inicio" getComponent={() => (require("@pantallas/pasajero/InicioPagosV2Screen")).InicioPagosV2Screen} />
          <PasajeroTabs.Screen name="Pagar" getComponent={() => (require("@pantallas/pasajero/PagarScreen")).PagarScreen} />
          <PasajeroTabs.Screen name="Historial" getComponent={() => (require("@pantallas/pasajero/HistorialScreen")).HistorialScreen} />
        </>
      ) : (
        <>
          <PasajeroTabs.Screen name="Inicio" component={InicioScreen} />
          <PasajeroTabs.Screen name="Destino" component={DestinoScreen} options={{ title: "¿A dónde vas?" }} />
          <PasajeroTabs.Screen name="Precios" getComponent={() => (require("@pantallas/pasajero/PreciosScreen")).PreciosScreen} />
        </>
      )}
      <PasajeroTabs.Screen name="Mapa" component={PAGOS_V2 ? MapaScreen : MapaPasajeroScreen} />
      {!PAGOS_V2 && <PasajeroTabs.Screen name="Perfil" component={PerfilScreen} />}
    </PasajeroTabs.Navigator>
  );
}

// Los tramos guardados envuelven las pestañas: Inicio y Perfil ven la misma lista.
function PasajeroNavigator() {
  return (
    <TramosGuardadosProvider>
      <PasajeroStack.Navigator screenOptions={{ headerShown: false }}>
        <PasajeroStack.Screen name="Tabs" component={PasajeroTabsNavigator} />
        {PAGOS_V2 && (
          <PasajeroStack.Screen name="Recargar" getComponent={() => (require("@pantallas/pasajero/RecargarScreen")).RecargarScreen} options={{ animation: "slide_from_bottom" }} />
        )}
      </PasajeroStack.Navigator>
    </TramosGuardadosProvider>
  );
}

// Chofer v3. El turno envuelve las pestañas: la ubicación se sigue enviando al cambiar de pantalla.
function ChoferNavigator() {
  return (
    <TurnoProvider>
      <ChoferTabs.Navigator screenOptions={opcionesTabs}>
        <ChoferTabs.Screen name="Turno" component={TurnoScreen} />
        <ChoferTabs.Screen name="Mapa" component={MapaScreen} />
      </ChoferTabs.Navigator>
    </TurnoProvider>
  );
}

// Recolector v3 (§13): solo ve el turno de su unidad. Sin TurnoProvider: no manda ubicación.
function RecolectorV3Navigator() {
  return (
    <RecolectorV3Tabs.Navigator screenOptions={opcionesTabs}>
      <RecolectorV3Tabs.Screen name="MiUnidad" component={MiUnidadScreen} options={{ title: "Mi unidad" }} />
      <RecolectorV3Tabs.Screen name="Mapa" component={MapaScreen} />
    </RecolectorV3Tabs.Navigator>
  );
}

// Recolector del v2: con pagos v2, sus pantallas de cobro; sin ellos y con el backend v2 (sin Google),
// el interruptor de ubicación. El turno envuelve las pestañas para no apagarse al cambiar de pantalla.
function RecolectorNavigator() {
  return (
    <TurnoProvider>
      <RecolectorTabs.Navigator screenOptions={opcionesTabs}>
        {PAGOS_V2 ? (
          <>
            <RecolectorTabs.Screen name="Cobrar" getComponent={() => (require("@pantallas/recolector/CobrarScreen")).CobrarScreen} />
            <RecolectorTabs.Screen name="CobrosHoy" getComponent={() => (require("@pantallas/recolector/CobrosHoyScreen")).CobrosHoyScreen} options={{ title: "Cobros" }} />
            <RecolectorTabs.Screen name="MiLinea" getComponent={() => (require("@pantallas/recolector/MiLineaScreen")).MiLineaScreen} options={{ title: "Mi línea" }} />
          </>
        ) : (
          <RecolectorTabs.Screen name="Turno" component={TurnoScreen} />
        )}
        <RecolectorTabs.Screen name="Mapa" component={MapaScreen} />
      </RecolectorTabs.Navigator>
    </TurnoProvider>
  );
}

// La central usa el panel web, no la app.
function SinAcceso() {
  const { logout } = useAuth();
  return (
    <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 12 }}>
      <AppText>Usa el panel web para entrar a esta cuenta.</AppText>
      <Boton titulo="Cerrar sesión" onPress={() => void logout()} secundario />
    </View>
  );
}

export function RootNavigator() {
  const { sesion, cargando } = useAuth();

  if (cargando) {
    return (
      <View style={{ flex: 1, justifyContent: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  const usuarioV3 = esSesionV3(sesion) ? sesion.usuario : null;
  const mostrarOnboarding = usuarioV3?.rol === "pasajero" &&
    (!usuarioV3.onboarding || Boolean(siguientePaso(usuarioV3.onboarding)));

  return (
    <NavigationContainer>
      {!sesion ? (
        <AuthStack.Navigator screenOptions={{ headerShown: false }}>
          {AUTH_GOOGLE ? (
            <AuthStack.Screen name="Google" component={GoogleScreen} />
          ) : (
            <>
              <AuthStack.Screen name="Login" component={LoginScreen} />
              <AuthStack.Screen name="Registro" component={RegistroScreen} />
            </>
          )}
        </AuthStack.Navigator>
      ) : mostrarOnboarding ? (
        <AuthStack.Navigator screenOptions={{ headerShown: false }}>
          <AuthStack.Screen name="Onboarding" component={OnboardingScreen} />
        </AuthStack.Navigator>
      ) : sesion.usuario.rol === "chofer" ? (
        <ChoferNavigator />
      ) : sesion.usuario.rol === "recolector" ? (
        usuarioV3 && !PAGOS_V2 ? <RecolectorV3Navigator /> : <RecolectorNavigator />
      ) : sesion.usuario.rol === "pasajero" ? (
        <PasajeroNavigator />
      ) : (
        <SinAcceso />
      )}
    </NavigationContainer>
  );
}
