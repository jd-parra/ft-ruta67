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
import { TurnoScreen } from "@pantallas/recolector/TurnoScreen";
import { colors } from "@nucleo/theme";
import { TurnoProvider } from "@hooks/useTurno";
import { GoogleScreen } from "@pantallas/auth/GoogleScreen";
import { OnboardingScreen } from "@pantallas/auth/OnboardingScreen";
import { LoginScreen } from "@pantallas/auth/LoginScreen";
import { RegistroScreen } from "@pantallas/auth/RegistroScreen";
import { MapaScreen } from "@pantallas/comunes/MapaScreen";
import { InicioScreen } from "@pantallas/pasajero/InicioScreen";
import type { AuthStackParams, PasajeroStackParams, PasajeroTabsParams, RecolectorTabsParams } from "./types";

const AuthStack = createNativeStackNavigator<AuthStackParams>();
const PasajeroStack = createNativeStackNavigator<PasajeroStackParams>();
const PasajeroTabs = createBottomTabNavigator<PasajeroTabsParams>();
const RecolectorTabs = createBottomTabNavigator<RecolectorTabsParams>();

type NombreIcono = keyof typeof Ionicons.glyphMap;
const ICONOS: Record<string, [NombreIcono, NombreIcono]> = {
  Inicio: ["home", "home-outline"],
  Pagar: ["phone-portrait", "phone-portrait-outline"],
  Historial: ["time", "time-outline"],
  Cobrar: ["scan-circle", "scan-circle-outline"],
  CobrosHoy: ["receipt", "receipt-outline"],
  MiLinea: ["bus", "bus-outline"],
  Turno: ["bus", "bus-outline"],
  Mapa: ["map", "map-outline"],
  Precios: ["pricetags", "pricetags-outline"],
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
          <PasajeroTabs.Screen name="Precios" getComponent={() => (require("@pantallas/pasajero/PreciosScreen")).PreciosScreen} />
        </>
      )}
      <PasajeroTabs.Screen name="Mapa" component={MapaScreen} />
    </PasajeroTabs.Navigator>
  );
}

function PasajeroNavigator() {
  return (
    <PasajeroStack.Navigator screenOptions={{ headerShown: false }}>
      <PasajeroStack.Screen name="Tabs" component={PasajeroTabsNavigator} />
      {PAGOS_V2 && (
        <PasajeroStack.Screen name="Recargar" getComponent={() => (require("@pantallas/pasajero/RecargarScreen")).RecargarScreen} options={{ animation: "slide_from_bottom" }} />
      )}
    </PasajeroStack.Navigator>
  );
}

// El turno envuelve las pestañas: la ubicación se sigue enviando al cambiar de pantalla.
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
      ) : sesion.usuario.rol === "recolector" || sesion.usuario.rol === "chofer" ? (
        <RecolectorNavigator />
      ) : sesion.usuario.rol === "pasajero" ? (
        <PasajeroNavigator />
      ) : (
        <SinAcceso />
      )}
    </NavigationContainer>
  );
}
