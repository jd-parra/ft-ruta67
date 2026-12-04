# Análisis v3: de «Pagar» a «Mis tramos»

Fecha: 2026-12-01 · Base: `main` en `d42e96c` · Sin cambios de código.
**Actualizado el 2026-12-02 con `docs/CONTRATO_V3.md`:** ver **§5**, que manda sobre las estimaciones y los riesgos de §4. **El contrato se reescribió el mismo día** (sin NFC ni saldo, entrada con Google, chofer con unidad fija): ver **§6**, que manda sobre §4 y §5. Las líneas citadas en §1-§3 son las de `d42e96c`; algunas cambiaron con el trabajo de §5.3.

**Alcance.** Este repo solo trae la **app** (`app/`, Expo 57 + React Native 0.86, dev build). **No están** el panel web (`/panel-central`) ni el backend, aunque el README los nombra. `/mocks` y `/shared` tienen solo un README. El contrato v3 ya está en `docs/CONTRATO_V3.md`, y su §13 responde las preguntas de §4.3.

Las rutas de este informe son relativas a `app/`.

---

## 1. Mapa

### 1.1 Librería, proveedor y clave

- **Leaflet 1.9.4 dentro de un `react-native-webview` 13.16.1.** No usa react-native-maps, MapLibre ni Mapbox.
  - WebView: `package.json:39`. Leaflet se carga desde el CDN unpkg: `componentes/organisms/MapaUnidades.tsx:106-107`.
  - El HTML completo del mapa va en un string: `MapaUnidades.tsx:102-239`. La comunicación es RN → web con `injectJavaScript` (`:48`, `:58`, `:63`) y web → RN con `postMessage`, que hoy solo manda `"listo"` (`:72`, `:236`).
- **Proveedor:** teselas oficiales de OpenStreetMap, `tile.openstreetmap.org` (`MapaUnidades.tsx:131-135`).
- **API key: no hace falta.** No hay nada que configurar en `app.json` ni en `eas.json`. El dev build actual ya trae el WebView. Si un APK viejo no lo trae, la pantalla lo detecta (`MapaUnidades.tsx:13`) y muestra una lista en lugar del mapa (`pantallas/comunes/MapaScreen.tsx:107-132`).
- ⚠️ **Riesgo para producción.** La política de uso de las teselas de OSM no admite una app con tráfico real. Además, el mapa depende de dos servicios externos: unpkg y OSM. Si cualquiera de los dos cae o va lento, no hay mapa, y no hay caché. Ver §4.2.

### 1.2 Qué dibuja hoy

| Elemento | ¿Existe? | Evidencia |
|---|---|---|
| Marcadores de unidades | ✅ Un `divIcon` con un autobús y una etiqueta (placa + línea), con un color por línea calculado a partir del nombre | `MapaUnidades.tsx:167-175`, `:157-161`, `:100` |
| Unidad propia resaltada (recolector) | ✅ | `MapaUnidades.tsx:113-114`, `:168` |
| Trazo (polyline) de un tramo | ✅ Todos los trazos en el mismo morado, con un popup (línea, tramo y precio) | `MapaUnidades.tsx:139-149`, `:97` |
| Dos trazos con colores distintos (ida y vuelta) | ❌ El color es fijo. El tipo `Tramo` tiene un solo `trazo` y no distingue sentido | `MapaUnidades.tsx:143`; `nucleo/types/paquete.ts:23` |
| Paradas | ❌ No hay tipo ni capa para paradas | — |
| Paradas provisionales (otro estilo) | ❌ | — |
| Ubicación del usuario | ✅ Un punto azul, que se mueve animado | `MapaUnidades.tsx:226-229`, `:117`; `hooks/useMiUbicacion.ts` |
| Botones: centrar en mí, en mi unidad y en Mérida | ✅ | `MapaUnidades.tsx:75-83`, `:230-235` |

En modo mocks no se ve ningún trazo, porque `LINEAS_MOCK` no trae `trazo` (`nucleo/mocks/pasajero.ts:13-30`).

### 1.3 Movimiento en vivo

- **Sí se mueven en vivo.** `useUnidadesMapa` pide `GET /mapa/unidades` cada vez que la pantalla recibe el foco y luego escucha `unidad:ubicacion` (`hooks/useUnidadesMapa.ts:29-33` y `:35-49`).
  - Si llega una unidad que no está en la lista, vuelve a pedirla completa, porque el evento no trae la placa ni la línea (`:39-42`).
  - Cada 30 s quita las unidades sin reporte de los últimos 5 minutos (`:10`, `:51-56`).
- **La transición es animada.** El marcador se desliza durante 1 s con `requestAnimationFrame` y un *ease-out* (`MapaUnidades.tsx:181-194`).
  - Los marcadores se comparan por `unidadCodigo`: se crean, se mueven o se borran sin redibujar todo (`:196-224`).
  - El icono solo se regenera si cambia la placa, la línea o la unidad propia (`:207`).
- **Límites:**
  - El socket recibe **todas** las unidades de la red y no hay suscripción por tramo. El v3 la hace con `tramo:escuchar`.
  - El evento solo trae `{unidadCodigo, lat, lng}` (`nucleo/types/mapa.ts:12-16`): no trae estado, sentido, tramo ni hora de salida.

### 1.4 Elegir un punto con un pin

- **No existe.** El mapa no escucha `click` ni `dragend` y no hay marcadores `draggable`. El único mensaje que la web manda a RN es `"listo"` (`MapaUnidades.tsx:72`).
- **Agregarlo es fácil.** En Leaflet son unas 20 líneas: `L.marker(..., {draggable:true})` más `postMessage(JSON.stringify({tipo:'punto', lat, lng}))`. En RN, `onMessage` tiene que interpretar ese JSON.
- **Permiso de ubicación: sí lo pide.**
  - El pasajero lo pide al enfocar el mapa (`hooks/useMiUbicacion.ts:21`) y luego sigue la ubicación con `watchPositionAsync` (`:23-26`).
  - El recolector lo pide al activar «En turno» (`hooks/useTurno.tsx:47`).
  - El texto del permiso está en `app.json` (plugin `expo-location`). Solo pide el permiso *when in use*, sin segundo plano.

### 1.5 Rendimiento con unas 50 unidades

- **Debería aguantar.** 50 `divIcon` en Leaflet es poco. Los marcadores se reutilizan y la animación es corta.
- **Puntos de cuidado:**
  1. Cada `unidad:ubicacion` cambia el estado en React y vuelve a inyectar **la lista entera** en el WebView (`MapaUnidades.tsx:44-49`). Con 50 unidades cada 30 s son unas 1,7 inyecciones por segundo de unos 5 KB cada una. Hoy es aceptable. Si crece, conviene agrupar los cambios cada 1 s o mandar solo la unidad que cambió.
  2. `fitBounds` solo se ejecuta al cambiar el `enfoque`, así que el mapa no salta solo (`:46`, `:221-223`).
  3. **No hay clustering.** Con 50 unidades en un solo tramo no hace falta. Para «toda la red» se puede agregar `Leaflet.markercluster`, con el mismo esquema de CDN.
- No se midió en un teléfono de gama baja. Conviene probarlo con unidades simuladas antes de cerrar esta decisión.

### 1.6 Lista junto al mapa, o alternar Cajas y Mapa

- **No hay bottom sheet.** No están `@gorhom/bottom-sheet`, `react-native-reanimated` ni `react-native-gesture-handler` en `package.json`. Agregarlos obliga a compilar un dev build nuevo.
- **Sí hay con qué alternar:**
  - `Segmentado`: un control de pestañas con roles de accesibilidad (`componentes/molecules/Segmentado.tsx:12`), que ya se usa en el Historial (`pantallas/pasajero/HistorialScreen.tsx:58`). Sirve para «Cajas | Mapa».
  - `MapaScreen` ya pone un banner encima del mapa con posición absoluta (`MapaScreen.tsx:91-98`). El mismo patrón sirve para una tarjeta fija abajo, sin librería.
- ⚠️ **No hay que desmontar el WebView al alternar.** Si se desmonta, recarga Leaflet desde el CDN y pierde el encuadre. Hay que ocultarlo con `display: 'none'` o con `opacity`.
- `Pantalla` es un `ScrollView` (`componentes/templates/Pantalla.tsx:34`): un mapa con `flex:1` no cabe dentro. `MapaScreen` ya resuelve esto con su propio layout (`MapaScreen.tsx:66-102`).

### 1.7 Veredicto

**Sirve como base, con cambios moderados. No hace falta cambiar de librería para probar.**

- **«Unidades de mi tramo en vivo»:** funciona casi tal cual si se filtra por tramo y se usa `GET /lineas/:l/tramos/:t/en-vivo` en lugar de `/mapa/unidades`. Falta:
  - dos trazos (ida y vuelta) con colores distintos: **S**;
  - una capa de paradas fijas y provisionales: **S**;
  - el sentido («hacia Ejido») y el estado en la etiqueta del marcador: **S**;
  - suscribirse con `tramo:escuchar` y aplicar `unidad:estado` y `tramo:recorridos`: **M**.
- **«¿Qué pasa por aquí?»:** falta el pin que se pone y se arrastra, con `postMessage` hacia RN: **S**. También falta mostrar varios tramos con colores por tramo (hoy el color es por línea): **S**.
- **Cambiar de librería:** solo se justifica para producción, por la política de OSM, el uso offline y la fluidez. Por ejemplo, MapLibre RN con teselas propias o con un proveedor con clave. Es **L**, porque hay que reescribir `MapaUnidades` y compilar un dev build. No bloquea el prototipo.

---

## 2. Navegación y pantallas

### 2.1 Pantallas actuales (`nucleo/navigation/RootNavigator.tsx`)

```
Sin sesión → AuthStack: Login, Registro                          (:110-113)
Pasajero   → Stack { Tabs, Recargar (modal) }                    (:62-69)
             Tabs: Inicio · Pagar · Historial · Mapa             (:51-60)
Recolector → TurnoProvider > Tabs: Cobrar · Cobros · Mi línea · Mapa  (:72-83)
Central    → SinAcceso («usa el panel web»)                      (:86-94)
```

- **La pantalla inicial después del login es Inicio, no Pagar.** Es la primera pestaña (`RootNavigator.tsx:54`) y no hay `initialRouteName`.
  - Inicio muestra el saldo, los accesos rápidos a Recargar, Pagar e Historial, y los avisos (`pantallas/pasajero/InicioScreen.tsx:18-90`).
  - Pagar es la segunda pestaña (`:55`).
- Al registrarse, el usuario entra directo a las pestañas: no hay ningún paso intermedio (`pantallas/auth/RegistroScreen.tsx:48-49`, `nucleo/auth/AuthContext.tsx:40-47`).
- Tipos de las rutas: `nucleo/navigation/types.ts:5-9`. Iconos de las pestañas: `RootNavigator.tsx:29-37`.

### 2.2 Qué mover para que Inicio sea «Mis tramos»

1. Crear `pantallas/pasajero/MisTramosScreen.tsx` y ponerla en la pestaña **Inicio** (`RootNavigator.tsx:54`).
2. Mover el contenido actual de Inicio (saldo, categoría y avisos) a una pestaña o pantalla **Billetera** o **Perfil**. Pagar y Recargar quedan como pantallas del stack que se abren desde ahí (`RootNavigator.tsx:64-67`).
3. Agregar al stack del pasajero `OtrosTramos` (buscador de la red), `QuePasaPorAqui` y `Onboarding*` (`types.ts:8`).
4. **Puerta de onboarding:** en `RootNavigator.tsx:116-117`, si el pasajero no tiene correo o no sigue ningún tramo (dato de `GET /inicio` o de `/me`), mostrar el stack de onboarding antes de las pestañas.
5. La pestaña **Mapa** puede quedarse para «toda la red» o pasar a ser «¿Qué pasa por aquí?».
6. Quitar `"android.permission.NFC"` y el HCE solo cuando se apague el pago NFC. Hasta entonces no hace falta tocar nada nativo.

Tamaño: **S** para la navegación en sí. Las pantallas nuevas se estiman en §4.

### 2.3 Componente para el selector de tramos

- **`Chip`** (`componentes/atoms/Chip.tsx:12`): una pastilla con estado activo. Ya se usa en una fila horizontal con scroll como filtro de líneas en el mapa (`MapaScreen.tsx:72-78`). **Es casi el selector pedido**: principal + seguidos + «+ Otros tramos».
  - Le falta una marca de «principal» (por ejemplo una estrella), `accessibilityRole`/`accessibilityState` y un icono opcional. Tamaño: **S**.
- **`Segmentado`** (`componentes/molecules/Segmentado.tsx`): para «Cajas | Mapa».
- **`SelectorTramo`** (`componentes/molecules/SelectorTramo.tsx:21`): son las tarjetas de tramo con el precio que usa el cobrador. No sirve como selector en una fila, pero su estilo de tarjeta sirve de referencia para las cajas de unidades.

### 2.4 Onboarding, perfil y buscador

- **Onboarding:** no existe. Para el formulario de correo se pueden reutilizar `CampoFormulario` (`componentes/molecules/CampoFormulario.tsx`), `Boton`, `BannerAviso`, `Pantalla` (con `onAtras` y `pie`) y el patrón de validación y errores por campo de `RegistroScreen.tsx:20-63`.
- **Perfil:** no existe. Solo hay una insignia de categoría y un botón de cerrar sesión en Inicio (`InicioScreen.tsx:31-43`).
- **Buscador:** no existe. `CampoTexto` y `CampoFormulario` sirven como caja de búsqueda; `FilaLista` (`componentes/molecules/FilaLista.tsx`) y `EstadoVacio`/`EstadoCargando` sirven para los resultados. No hay *debounce* ni lista virtualizada (`FlatList`), pero son fáciles de agregar.

### 2.5 Modo chofer / recolector

- **Pantallas actuales:** Cobrar (NFC + QR + selector de tramo + toggle de turno), Cobros de hoy, Mi línea (unidad, tramos y tarifas, sacados del paquete) y Mapa (`RootNavigator.tsx:72-83`).
- **El toggle «En turno» ya existe y funciona:**
  - `TurnoProvider` envuelve las pestañas para que el turno no se apague al cambiar de pantalla (`RootNavigator.tsx:71-74`).
  - Mientras está activo, `POST /ubicaciones` se envía **cada 30 s** (`hooks/useTurno.tsx:5`, `:57-81`, `nucleo/api/recolectorApi.ts:28-30`).
  - El componente visual es `InterruptorTurno` (`componentes/molecules/InterruptorTurno.tsx:15-48`) y se usa en Cobrar (`pantallas/recolector/CobrarScreen.tsx:63`).
  - Solo funciona con la app abierta: no hay ubicación en segundo plano (`useTurno.tsx:27`).
- **Lo que falta para la pantalla Turno del v3:**
  - estado (en camino, en parada, terminó), tramo, sentido y hora de salida;
  - `PUT /unidad/estado`;
  - paradas provisionales con un pin.

  El estado del turno vive en `TurnoProvider`, que es el lugar natural para el estado de la unidad. El mismo `InterruptorTurno` se mueve de Cobrar a una pestaña **Turno** nueva.

---

## 3. Datos

### 3.1 Mocks o API real; clientes

- **Por defecto usa la API real.** Los mocks solo se activan con `EXPO_PUBLIC_USE_MOCKS=true` (`nucleo/config/index.ts:3`, `.env.example`). Cada función de la API decide entre mock y real (por ejemplo `nucleo/api/mapaApi.ts:7-10`). Los mocks están en `nucleo/mocks/`, no en `/mocks` (que está vacío).
- **Cliente HTTP:** axios en `nucleo/api/client.ts:14`. Tiene base `${BASE}/api/v1` (`config/index.ts:12`), pone el *bearer* en un interceptor (`client.ts:16-19`) y cierra la sesión ante un 401 (`:21-27`).
- **Cliente del socket:** un `socket.io-client` único en `nucleo/realtime/socket.ts:6-10`, con transporte websocket y `auth.token`. Con mocks devuelve `null`.
  - ⚠️ `desconectarSocket` (`:12`) **no se llama en ningún lado**. Al cerrar sesión, el socket sigue abierto con el token anterior, y un segundo usuario en el mismo teléfono reutiliza ese socket. Hay que corregirlo antes de agregar suscripciones por tramo.
- **Eventos que se escuchan hoy:** `unidad:ubicacion` (`hooks/useUnidadesMapa.ts:46`) y `paquete:actualizado` (`hooks/useCobrador.ts:81`). La app no emite ningún evento.

### 3.2 Estado

- **Solo hay React puro:** `Context` para la sesión (`nucleo/auth/AuthContext.tsx`) y el turno (`hooks/useTurno.tsx`), y hooks por pantalla con `useState` que recargan al recibir el foco (`hooks/useBilletera.ts:30-34`, `useUnidadesMapa.ts:29-33`). No hay zustand, redux ni react-query. La persistencia local usa SecureStore (sesión) y SQLite (boletos y cobros, en `nucleo/db`).
- **Dónde encajaría lo nuevo**, siguiendo el estilo actual:

| Dato | Propuesta |
|---|---|
| Tramos seguidos y principal | `TramosProvider` (Context) por encima de las pestañas del pasajero, igual que `TurnoProvider`. Carga desde `GET /inicio` o `GET /me/tramos` y guarda con `PUT /me/tramos`. Conviene guardarlos en SecureStore o SQLite para abrir rápido sin red |
| Estado en vivo de las unidades | Un hook `useTramoEnVivo(linea, tramo)`, que evoluciona desde `useUnidadesMapa`: `GET .../en-vivo` + `emit('tramo:escuchar')` + aplicar `unidad:ubicacion`, `unidad:estado` y `tramo:recorridos`. Un `Map<unidadCodigo, Unidad>` en un `useReducer` para no recrear el arreglo en cada evento |
| Resultados de búsqueda y de «por punto» | Estado local de la pantalla (`useState`), con *debounce* en `GET /paradas/buscar`. No hace falta un store global |
| Datos del onboarding | Estado local del flujo y luego `PATCH /me` + `PUT /me/tramos`. Al terminar, actualizar `sesion.usuario` en `AuthContext` |

- Con varios tramos abiertos y la vuelta entre pestañas, **react-query** ahorraría la caché y la deduplicación a mano. No es imprescindible: es una decisión del equipo. Agregarlo es **S** (JS puro, sin build nativo).

### 3.3 Endpoints

**Endpoints v2 que usa la app hoy:**

| Endpoint | Dónde |
|---|---|
| `POST /auth/login`, `POST /auth/registro` | `nucleo/api/authApi.ts:33`, `:65` |
| `GET /billetera`, `POST /recargas` | `nucleo/api/pasajeroApi.ts:14`, `:20` |
| `POST /boletos`, `GET /boletos` | `pasajeroApi.ts:25`, `:30` |
| `GET /movimientos` | `pasajeroApi.ts:36` |
| `GET /lineas` (con `trazo` por tramo) | `pasajeroApi.ts:40-43`, usado en `MapaScreen.tsx:38` y en el Historial |
| `GET /mapa/unidades` | `nucleo/api/mapaApi.ts:9` |
| `GET /recolector/paquete`, `GET /recolector/cobros` | `nucleo/api/recolectorApi.ts:13`, `:24` |
| `POST /ubicaciones` | `recolectorApi.ts:30` |
| `POST /sync/cobros`, `DELETE /sync/cobros/:bid`, `POST /sync/recibos` | `nucleo/api/cobrosApi.ts:13`, `:21`; `nucleo/sync/subirRecibos.ts:23` |
| Socket: `unidad:ubicacion`, `paquete:actualizado` | §3.1 |

**Endpoints v3 que harían falta:**

| v3 | Para qué | ¿Reemplaza algo? |
|---|---|---|
| `GET /inicio` | Arranque: perfil, tramos seguidos, principal, ¿onboarding pendiente? | Reemplaza `GET /billetera` en el Inicio |
| `GET/PUT /me/tramos` | Seguir y dejar de seguir tramos, y elegir el principal | Nuevo |
| `PATCH /me` | Correo y ubicación del onboarding | Nuevo |
| `GET /lineas/:l/tramos/:t/en-vivo` | Unidades, estado, sentido, hora de salida, trazos de ida y vuelta, y paradas de un tramo | Reemplaza `/mapa/unidades` + `/lineas` en esta vista |
| `GET /tramos/por-punto` | «¿Qué pasa por aquí?» y las sugerencias del onboarding | Nuevo |
| `GET /paradas/buscar` | Buscar parada por nombre | Nuevo |
| `GET /mapa/unidades` | Toda la red (se mantiene) | Ya existe; habría que ampliar su forma |
| `PUT /unidad/estado` | Turno del chofer: estado, tramo, sentido y salida | Complementa `POST /ubicaciones` |
| Socket `tramo:escuchar`, `unidad:estado`, `tramo:recorridos` | Vivo por tramo | Amplían `unidad:ubicacion` |
| (Por definir) paradas provisionales y pago móvil | Chofer y pago | No están en la lista del pedido |

---

## 4. Resumen (versión del 2026-12-01; la vigente está en §5)

### 4.1 Reutilizar, cambiar o hacer desde cero

| Pieza | Acción | Tamaño | Nota |
|---|---|---|---|
| `MapaUnidades` (Leaflet en WebView) | Cambiar | **M** | Trazos de ida y vuelta, capa de paradas (fijas y provisionales), etiqueta con sentido y estado, color por tramo, pin arrastrable con `postMessage`, actualización solo de la unidad que cambió |
| `useUnidadesMapa` → `useTramoEnVivo` | Cambiar | **M** | `en-vivo` + `tramo:escuchar` + 3 eventos; cambio de suscripción al cambiar de tramo; reconexión |
| `socket.ts` | Cambiar | **S** | Desconectar al cerrar sesión; volver a suscribirse al reconectar |
| Navegación (Inicio = Mis tramos, onboarding como puerta, Pagar secundaria) | Cambiar | **S** | `RootNavigator.tsx`, `types.ts` |
| Selector de tramos (`Chip` en una fila horizontal) | Reutilizar y ampliar | **S** | Marca de principal y accesibilidad |
| `Segmentado` (Cajas \| Mapa) | Reutilizar | — | |
| Pantalla Mis tramos (selector + cajas de unidades con sus estados + mapa) | Desde cero | **M** | Estados: en camino, en parada («sale en 10 min» o «sin hora»), terminó, ninguna |
| `TramosProvider` (seguidos y principal) | Desde cero | **S** | Context + `GET/PUT /me/tramos` |
| «+ Otros tramos» (buscador de la red, seguir) | Desde cero | **S-M** | `FilaLista`, `CampoTexto` |
| «¿Qué pasa por aquí?» (pin o búsqueda → tramos → unidades) | Desde cero | **M** | Depende del pin del mapa |
| Onboarding (correo → pin → tramos sugeridos) | Desde cero | **M** | Reutiliza los formularios del registro y el pin del mapa |
| Chofer: pantalla Turno (estado, tramo, sentido, salida) | Reutilizar `TurnoProvider` e `InterruptorTurno`, más pantalla nueva | **M** | `PUT /unidad/estado` |
| Chofer: paradas provisionales con pin | Desde cero | **S-M** | Endpoint aún no definido |
| Pago móvil | Desde cero | **?** | Sin definir. NFC, HCE y QR siguen funcionando mientras tanto |
| Inicio actual (saldo y avisos) | Mover a Billetera o Perfil | **S** | |
| Bottom sheet de verdad (opcional) | Desde cero | **M** | Reanimated + gesture-handler + dev build nuevo |
| Migrar a MapLibre o a teselas propias (producción) | Desde cero | **L** | No bloquea el prototipo |

**Orden sugerido para probar rápido:**

1. Pin y paradas en `MapaUnidades`.
2. `useTramoEnVivo` contra el endpoint `en-vivo` (o contra un mock).
3. Mis tramos con selector y Cajas/Mapa.
4. «¿Qué pasa por aquí?».
5. Onboarding.
6. Turno del chofer.

### 4.2 Riesgos

1. **Teselas de OSM y CDN de unpkg en producción.** La política de uso de OSM limita el tráfico de apps, y sin conexión con el CDN no hay mapa. Hay que alojar `leaflet.js` y `leaflet.css` dentro de la app y elegir un proveedor de teselas (con o sin clave) antes de un piloto con usuarios.
2. **El turno solo funciona en primer plano.** Si el chofer bloquea el teléfono, la unidad desaparece del mapa a los 5 minutos (`useUnidadesMapa.ts:10`). Para el v3, donde el vivo es lo principal, probablemente haga falta ubicación en segundo plano: `expo-location` + `expo-task-manager`, servicio en primer plano en Android, permisos nuevos y dev build. Tamaño **M-L**.
3. **Socket sin desconexión al cerrar sesión** (§3.1). Puede mezclar usuarios y suscripciones.
4. **El tipo `Tramo` tiene un solo `trazo`** (`nucleo/types/paquete.ts:23`). Pasar a ida y vuelta toca el paquete del recolector, `GET /lineas`, el panel que dibuja los trazos y los mocks.
5. **El color por línea se calcula a partir del nombre** (`MapaUnidades.tsx:157-161`). Con muchos tramos se repiten colores. Conviene que el backend mande un color por tramo o por línea.
6. **Rendimiento del WebView en gama baja** con varios tramos a la vez: no se midió. Hay que probarlo con unas 50 unidades simuladas.
7. Si se desmonta el WebView al alternar Cajas/Mapa, recarga Leaflet desde la red (§1.6).
8. La puerta de onboarding afecta a los usuarios que ya existen. El backend tiene que decir qué se considera «onboarding completo».

### 4.3 Preguntas para el backend

1. ¿Pueden compartir **`CONTRATO_V3.md`**? No está en este repo.
2. **`en-vivo`:** ¿qué forma tiene exactamente?
   - ¿Trae `trazoIda` y `trazoVuelta`, o una lista de recorridos con `sentido`?
   - ¿Trae las paradas con `tipo: fija | provisional` y su vigencia?
   - ¿Cómo viene «hacia Ejido»: el destino del sentido o un texto libre?
   - ¿La hora de salida viene en ISO (hora de Mérida) o puede ser `null` para «sin hora»?
3. **Socket:**
   - ¿`tramo:escuchar` acepta varios tramos? ¿Hay un `tramo:dejar`?
   - ¿`unidad:ubicacion` pasará a traer `tramo`, `sentido` y `estado`, para no tener que volver a pedir la lista con cada unidad nueva?
   - ¿Qué trae `tramo:recorridos`: un cambio de trazo o de paradas?
   - ¿Hay que volver a suscribirse al reconectar?
4. ¿Cuándo una unidad pasa a «terminó por hoy» y cuándo a «ninguna en servicio»? ¿Lo decide el chofer (`PUT /unidad/estado`) o el backend por inactividad, con los 5 minutos de hoy?
5. **`/tramos/por-punto`:** ¿qué radio usa? ¿Lo manda el cliente? ¿Devuelve también las unidades de cada tramo o hay que pedir `en-vivo` por cada uno?
6. **`PATCH /me`:** ¿la «ubicación» es un solo punto (casa)? ¿Se guarda con precisión completa? (Es un dato sensible.)
7. **`/me/tramos`:** ¿el principal es un campo (`principal: true`) o el orden de la lista? ¿Hay un máximo de tramos seguidos?
8. **Paradas provisionales:** ¿qué endpoint se usa, quién las puede crear, cuánto duran y quién las aprueba?
9. **Chofer y recolector:** ¿es el mismo rol (`recolector`) o habrá un rol `chofer`? ¿El paquete actual sigue haciendo falta si se apaga el cobro NFC?
10. **Pago móvil:** ¿de dónde salen los datos de pago del autobús y cómo se le avisa al chofer (socket o push)? Si es por push, hacen falta `expo-notifications` y un build nuevo.
11. ¿`GET /mapa/unidades` se mantiene para «toda la red»? ¿Con qué campos nuevos?
12. ¿Qué proveedor de teselas se usará en producción? ¿Hay presupuesto para uno con clave?

---

## 5. Actualización con el contrato v3 (2026-12-02)

### 5.1 Qué responde el contrato y qué cambia para la app

| Tema | Lo que dice el contrato | Efecto en la app |
|---|---|---|
| Ida y vuelta | `Tramo.recorridos.{ida,vuelta}` con `trazo`, `paradas`, `desde` y `hasta`, más `vueltaIgualIda` (§3, §3.1). Durante la transición, `/lineas` y `/recolector/paquete` siguen mandando `trazo` y `paradas` de la ida (§13) | Riesgo 4 resuelto. La app lee `recorridos` si vienen y si no, usa el `trazo` (hecho, §5.3) |
| Colores | `Linea.color` y `Tramo.color` vienen del backend (§3, §12) | Riesgo 5 resuelto. Los trazos ya usan el color del tramo o de la línea. Las unidades siguen con el color calculado por nombre hasta que `/mapa/unidades` traiga `lineaCodigo` |
| Socket | Salas `tramo:<l>-<t>`; `tramo:escuchar`/`tramo:dejar` con varios tramos; `unidad:ubicacion` trae placa, tramo, sentido, `hacia` y estado; `tramo:recorridos` trae el estado completo; al reconectar, el cliente vuelve a emitir (§5) | `useTramoEnVivo` queda más simple: ya no hay que volver a pedir la lista cuando aparece una unidad nueva. Sigue siendo **M**, por el cambio de salas al cambiar de tramo |
| Estados | `fuera_de_servicio`, `en_parada`, `en_ruta`, `fin_de_jornada`; `ubicacion: null` a los 5 min (= "sin señal", no se dibuja); `fuera_de_servicio` a los 20 min; `salida.estimadaEn` en **UTC**, `null` = "sin hora" (§3, §7, §13) | Las cajas muestran "sin señal". "Sale en N min" se calcula en el teléfono contra la hora actual, con un reloj que refresca cada ~30 s |
| `/inicio` | Trae el usuario, el principal completo (`TramoEnVivo`) y el resumen de los demás. **No reemplaza** `/billetera` (§4.2) | Inicio arranca con una sola llamada. El saldo pasa a la pantalla Billetera |
| `/tramos/por-punto` | Ya trae las unidades de cada tramo; `radioM` de 400 a 1500; origen opcional (§6) | «¿Qué pasa por aquí?» baja de **M** a **S-M**: no hay que pedir `en-vivo` por cada resultado |
| Onboarding | `PATCH /me` con `correo`, `ubicacion` (redondeada a ~100 m) y `onboardingOmitido`; `onboardingCompleto` en `Usuario`; `PUT /me/tramos` reemplaza la lista (máx. 10, un principal) (§4.1) | La puerta de onboarding usa `usuario.onboardingCompleto` de `/inicio`. Sigue siendo **M** |
| Rol `chofer` | Rol nuevo, con `GET /unidad`, `PUT /unidad/estado` y permisos `cerrarJornada` y `editarParadas` (§2, §4.3) | ⚠️ **Hoy un chofer no puede entrar**: `RootNavigator` solo conoce `recolector` y `pasajero`, y el resto cae en «usa el panel web» (`nucleo/navigation/RootNavigator.tsx:114-119`; `Rol` en `nucleo/types/auth.ts:1`). Hay que agregar el rol y un navegador Turno · Paradas · Pagos · Mapa sin Cobrar, y el chofer no tiene `paquete`: usa `GET /unidad`. **S-M** |
| Paradas del chofer | Provisionales (sin permiso, 1-12 h, por sentido), suspensión de una fija, y edición de recorridos con `editarParadas` (§4.3) | Provisionales y suspensión: **S-M** (el pin ya está). **Editar el recorrido y las fijas desde el teléfono es L** (dibujar un trazo y reordenar paradas en un WebView). Propuesta: dejarlo para después y que lo haga la central desde el panel |
| Pago móvil | Flujo propuesto: `GET /unidades/:codigo/pago`, `POST /pagos`, `pago:reportado`/`pago:confirmado`, confirmación del chofer (§8, borrador) | **M** para la app cuando se cierre. Si el aviso al chofer va por push: `expo-notifications`, dev build nuevo y un backend que mande pushes: **+M** |
| Teselas | Decisión pendiente del equipo (§12, §13) | Sigue siendo el riesgo 1, ahora solo por las teselas: Leaflet ya va dentro de la app |
| Mocks | El backend publica en `/mocks` un JSON por endpoint nuevo, y la app los copia a `nucleo/mocks/` (§13) | Va después, como se pidió |

### 5.2 Estimaciones revisadas

| Pieza | Antes | Ahora | Por qué |
|---|---|---|---|
| Socket: desconectar al cerrar sesión y volver a emitir al reconectar | S | ✅ **Hecho** | §5.3 |
| Ubicación en segundo plano del chofer | M-L (riesgo 2) | ✅ **Hecho en código**, falta probarlo en un teléfono | §5.3. Necesita un dev build nuevo |
| Leaflet dentro de la app | parte de L | ✅ **Hecho** | §5.3. Las teselas siguen viniendo de la red |
| `MapaUnidades`: pin, paradas, ida y vuelta, color por tramo | M | ✅ **Hecho** (componente). Falta la etiqueta con sentido y estado en la unidad: **S** | §5.3 |
| `useTramoEnVivo` (salas + 3 eventos) | M | **M** (más simple por dentro) | `unidad:ubicacion` trae todo |
| Mis tramos (selector + cajas + mapa) | M | **M** | Arranca con `/inicio` |
| `TramosProvider` | S | **S** | |
| «+ Otros tramos» | S-M | **S-M** | Lista de `/lineas` + `en-vivo` + «Seguir» |
| «¿Qué pasa por aquí?» | M | **S-M** | El pin está hecho y `por-punto` trae las unidades |
| Onboarding | M | **M** | Pin hecho; falta la pantalla de tramos sugeridos |
| Rol `chofer` y su navegación | — | **S-M** | Nuevo, ver §5.1 |
| Pantalla Turno (estado, tramo, sentido, «sale en 5·10·15·20·sin hora», permiso `cerrarJornada`) | M | **M** | `GET /unidad` + `PUT /unidad/estado` |
| Paradas provisionales y suspensión | S-M | **S-M** | Pin hecho |
| Editar el recorrido y las fijas desde el teléfono (`editarParadas`) | — | **L** | Nuevo en el contrato. Propuesta: panel primero |
| Pago móvil | ? | **M** (+M con push) | Flujo en borrador |
| Proveedor de teselas para producción | L (si se migraba a MapLibre) | **S** si se cambia de proveedor dentro de Leaflet; **L** solo si se quiere uso offline o MapLibre | Leaflet ya es local |

### 5.3 Lo que ya quedó hecho (sin commit, en `main`)

**1. Socket** (`nucleo/realtime/socket.ts`)
- `desconectarSocket()` se llama al cerrar sesión, también cuando llega un 401 (`nucleo/auth/AuthContext.tsx:25-30`).
- Si cambia el token, la conexión se arma de nuevo (`socket.ts:17`).
- `escucharTramos`, `dejarTramos` y `claveTramo` guardan los tramos pedidos y los vuelven a emitir en cada `connect` (`socket.ts:22-24`, `:39-50`). Todavía no los usa ninguna pantalla: esperan a `useTramoEnVivo`.

**2. Leaflet dentro de la app**
- `pnpm leaflet` (`scripts/empaquetarLeaflet.ts`) copia `leaflet.js` y `leaflet.css` del paquete `leaflet@1.9.4` (devDependency) a `componentes/organisms/mapa/leaflet.generado.ts` (159 KB, con la licencia BSD-2).
- El HTML del mapa los pone en línea (`MapaUnidades.tsx:173-174`). Ya no se carga nada de unpkg; solo las teselas usan la red.
- Las imágenes de Leaflet no hacen falta porque el mapa solo usa `divIcon`.

**3. Ubicación en segundo plano** (`nucleo/ubicacion/turnoSegundoPlano.ts`)
- La tarea de `expo-task-manager` se define al arrancar, fuera de React (`index.ts`, `turnoSegundoPlano.ts:37`). Usa `startLocationUpdatesAsync` cada 30 s con un servicio en primer plano y la notificación «Ruta67 · En turno» (`:85-100`).
- Con la app cerrada, la tarea lee el token de SecureStore (`:48`). Si la sesión ya no existe o el backend responde 401, se apaga sola.
- `TurnoProvider` (`hooks/useTurno.tsx`):
  - usa el segundo plano si el chofer da el permiso «Permitir todo el tiempo»;
  - si no, vuelve al intervalo con la app abierta del v2 y muestra un aviso;
  - al abrir la app, detecta si quedó un turno activo;
  - recibe de la tarea el «último envío» y los errores.
- El turno se apaga al cerrar sesión.
- `app.json`: `expo-location` con `isAndroidBackgroundLocationEnabled`, `isAndroidForegroundServiceEnabled` y el texto del permiso «todo el tiempo». Nueva dependencia: `expo-task-manager ~57.0.24`.
- ⚠️ **Hace falta un dev build nuevo** (`eas build --profile development --platform android`). Con un APK viejo, la app detecta que falta el módulo y sigue como antes.

**4. Pin y paradas en el mapa** (`componentes/organisms/MapaUnidades.tsx`)
- Props nuevas: `paradas`, `punto` y `onElegirPunto` (`:24`, `:32`, `:37`).
- Con `onElegirPunto`, tocar el mapa pone un pin rojo que se puede arrastrar (`:336-361`). El pin se mueve en el acto y avisa a RN con `postMessage` en JSON (`:121-129`).
- Paradas en su propia capa (`:244-258`):
  - fija: círculo;
  - provisional: rombo ámbar punteado;
  - suspendida: gris y tachada.

  El popup muestra el motivo y «Hasta: …».
- Trazos: el color del tramo, o el morado por defecto. La vuelta distinta va punteada y un 35 % más oscura (`:227-240`). El popup dice «hacia …».
- `nucleo/mapa/recorridos.ts` saca los trazos y las paradas de una línea, sea v2 (un `trazo`) o v3 (`recorridos`). Las paradas de la vuelta solo se agregan si es distinta o si son provisionales o suspendidas. Tiene pruebas en `recorridos.test.ts`.
- `MapaScreen` ya usa estas funciones. Muestra las paradas solo con una línea elegida o en el modo recolector (`pantallas/comunes/MapaScreen.tsx:53-57`, `:86`).
- Tipos v3 en `nucleo/types/mapa.ts` (`Sentido`, `Parada`, `Recorrido`, `Punto`, `TrazoRuta`) y campos opcionales en `Tramo` y `Linea` (`nucleo/types/paquete.ts`).
- **Ninguna pantalla usa todavía el pin.** Lo van a usar el onboarding, «¿Qué pasa por aquí?» y las paradas provisionales. Con el backend v2 y con los mocks no se ven paradas: `LINEAS_MOCK` no las trae. Eso va con los mocks.

**Verificación:**
- `pnpm typecheck` ✅
- `pnpm test` ✅ 50/50, con las 3 pruebas nuevas
- `expo export --platform android` ✅: el bundle compila con Leaflet en línea

**No se probó en un teléfono:** el mapa con el pin, ni el segundo plano con el teléfono bloqueado.

### 5.4 Riesgos (vigentes)

1. **Teselas de OSM en producción.** Sigue pendiente la decisión del equipo. Cambiar de proveedor dentro de Leaflet es una línea (`MapaUnidades.tsx`, `L.tileLayer`) más la clave, si el proveedor la pide.
2. **El segundo plano en teléfonos reales:**
   - En Android 11 o más nuevo, el permiso «todo el tiempo» se da en los Ajustes, así que hay que explicarle al chofer qué elegir.
   - Algunas marcas (Xiaomi, Huawei, Samsung con ahorro de batería) matan los servicios igual. Puede hacer falta pedir que excluyan la app de la optimización de batería.
   - Hay que probarlo con el teléfono bloqueado al menos 30 minutos.
3. **Google Play.** Si la app se publica en la Play Store, la ubicación en segundo plano exige una declaración y un video del uso. Con APK interno no aplica. Una salida es que el modo chofer viva en una app aparte.
4. **Chofer sin acceso** hasta que se agregue el rol (§5.1).
5. **Hora de salida en UTC.** El teléfono calcula «sale en N min» con su propio reloj, así que un reloj mal puesto muestra minutos falsos. Se puede comparar con `generadoEn` de `/inicio` para corregir el desfase.
6. El rendimiento del WebView en gama baja sigue sin medirse (riesgo 6 de §4.2).

### 5.5 Preguntas que quedan

1. **Editar recorridos desde el teléfono (`editarParadas`):** ¿hace falta en la primera versión, o basta con el panel? En la app es **L**.
2. **`/mapa/unidades`:** ¿agrega también `color` (o `lineaCodigo`, para tomarlo de `/lineas`)? Así las unidades usan el color de la línea, como los trazos.
3. **Paradas provisionales:** ¿quién elige `despuesDeParadaId`? ¿Lo calcula el backend como la parada más cercana en el recorrido, o lo elige el chofer? Calcularlo en el backend le ahorra un paso al chofer.
4. **Al cambiar de tramo en Inicio:** ¿`tramo:escuchar` para un tramo que ya se sigue es inofensivo? (La app no lo emite, pero conviene saberlo.)
5. **Pago móvil:** ¿socket o push? Si es push, cambia el build y el backend (§8 del contrato).

---

## 6. Revisión con el contrato v3 reescrito (2026-12-02)

El contrato se reescribió entero (`docs/CONTRATO_V3.md`). **Esta sección manda sobre §4 y §5** cuando no coinciden. Las líneas citadas son las del contrato.

### 6.1 Chofer: unidad fija

**La regla nueva:** el chofer **no elige ni cambia de unidad**. Trabaja siempre en la unidad fija que le asigna el admin de su línea, y lo único que puede cambiar es el **tramo** (y el sentido) ante un imprevisto (`CONTRATO_V3.md:17`, `:287`, `:543`, `:550`).

- **Cambiar la unidad de un chofer** solo lo hace el admin de la línea, desde el panel (`PUT /admin/choferes/:id { unidadCodigo }`, `:327`). En la base es «un chofer, una unidad»: `unidades.chofer_id UNIQUE` (`:505`).
- **La unidad llega con el usuario** (`Usuario.unidad`, `:78`) y con `GET /turno → { turno, unidad, permisos }` (`:289`). Un chofer sin unidad recibe `409 SIN_UNIDAD` (`:289`, `:452`).
- **El turno es explícito:**
  - `POST /turno { tramoCodigo, sentido }` lo empieza; el tramo tiene que ser de la línea de su unidad, si no `422 TRAMO_INVALIDO` (`:290`);
  - `PUT /turno` cambia el tramo, el sentido, el estado o la salida (`:291`);
  - `DELETE /turno` es «Fuera de servicio» y `DELETE /turno?finJornada=true` es «Terminé por hoy» (`:292-293`);
  - `POST /ubicaciones` sin turno abierto responde `409 SIN_TURNO` (`:294`).
- **El backend también cierra el turno** a los 20 min sin señal, si el admin le cambia la unidad a un chofer que está trabajando o si borra al chofer o la unidad. En todos los casos avisa con el evento `turno:cerrado { motivo: "sin_senal" | "unidad_reasignada" | "eliminado" }`, y si la app no recibió el aviso, `POST /ubicaciones` responde `SIN_TURNO` (`:178`, `:437`).
- El glosario ya define el turno como «en **su unidad fija**, desde que lo empieza» (`:32`).

**Qué cambia en la app:**

| Antes (§5) | Ahora |
|---|---|
| «En turno» era un interruptor que solo mandaba la ubicación | **Empezar turno** = `POST /turno` con tramo y sentido, y recién ahí arranca el envío de ubicación. **Fuera de servicio** = `DELETE /turno`, y el envío se apaga |
| No había pantalla para elegir la unidad, y ya no hace falta | La pantalla «Empezar turno» muestra la unidad **solo para leer** (número y placa, de `GET /turno`) y deja elegir el tramo de su línea y el sentido |
| Sin unidad asignada: no estaba previsto | Con `SIN_UNIDAD`, pantalla de espera: «Todavía no tienes una unidad asignada. Pídesela al administrador de tu línea», con un botón para reintentar. No muestra «Empezar turno» |
| Cambiar de tramo: no estaba | En turno: «Cambiar de tramo» e «Invertir sentido» con `PUT /turno`. El backend manda `unidad:estado` a las salas del tramo viejo y del nuevo (`:433`) |
| El turno solo terminaba al apagar el interruptor | El backend cierra el turno a los 20 min sin señal (`:177`). La app tiene que darse cuenta y apagar el envío (hecho, ver abajo) |

**Ya está hecho en esta rama:** el envío de ubicación se apaga cuando el backend cierra el turno, por las dos vías del contrato:
- **`turno:cerrado` por socket:** `TurnoProvider` apaga «En turno», detiene la tarea de segundo plano y muestra el motivo en palabras («te asignaron otra unidad», «20 min sin señal»…) (`hooks/useTurno.tsx`, `MOTIVOS_CIERRE`).
- **`409 SIN_TURNO` en `POST /ubicaciones`**, para cuando la app estaba cerrada o sin socket: la tarea se detiene sola y avisa a la pantalla (`nucleo/ubicacion/turnoSegundoPlano.ts`, `esSinTurno`; `codigoDeError` en `nucleo/api/errores.ts`).

Antes, la notificación fija quedaba encendida enviando ubicaciones que el backend rechazaba.

**Estimación del modo chofer:**

| Pieza | Tamaño |
|---|---|
| Rol `chofer` en la navegación (hoy cae en «usa el panel web») + `GET /turno` al entrar + pantalla de `SIN_UNIDAD` | **S** |
| Empezar turno (unidad de solo lectura + tramo + sentido) y En turno (cambiar tramo, invertir sentido, en parada «sale en 5·10·15 · sin hora» / en ruta, fuera de servicio, terminé por hoy con permiso) | **M** |
| Atar el envío de ubicación al turno: arranca después de `POST /turno` y se apaga con `DELETE /turno` o `SIN_TURNO` | **S** (la tarea ya existe) |
| Paradas provisionales y «hoy no paro aquí» | **S-M** (el pin ya existe) |
| Pagos del chofer (`GET /turno/pagos`, confirmar o rechazar, `pago:reportado`) | **M** |
| Editar el recorrido y las paradas fijas con `editarParadas` | **L** (sigue la propuesta de dejarlo para el panel) |

Al no elegir unidad, el modo chofer queda **más simple** que en §5: no hay selector de unidades ni conflicto entre dos choferes por la misma buseta. El índice único de `turnos` (`:511`) lo impide igual del lado del backend.

### 6.2 Otros cambios del contrato que mueven la estimación

| Tema | Contrato | Efecto en la app | Tamaño |
|---|---|---|---|
| **Se va todo el v2 de pago** | Sin boletos, saldo, NFC, HCE, QR ni sincronización (`:3`, `:37-46`) | Hay que **borrar** `modules/pasaje-hce`, `nucleo/nfc`, `nucleo/hce`, `nucleo/boletos`, `nucleo/sync`, `nucleo/almacen`, `nucleo/qr`, la billetera, las pantallas Pagar (NFC), Recargar, Historial, Cobrar y CobrosHoy, más sus pruebas, el permiso NFC y `react-native-nfc-manager`/`expo-camera` de `app.json`. Los riesgos y tareas de NFC de §2 y §4 dejan de aplicar | **M** (mucho código, poco riesgo) + dev build |
| **Entrar con Google** | `POST /auth/google { idToken }`; choferes y admins los da de alta su admin; queda pendiente un respaldo con teléfono y clave (`:220-228`) | Login nuevo con una librería nativa de Google Sign-In, client IDs de Android (SHA-1 del keystore de EAS) y web. Desaparece el registro con clave | **M** + dev build |
| **Onboarding guiado** | El backend dice qué pasos faltan (`telefono` obligatorio, `ubicacion`, `tramos`, `categoria`) (`:230-255`) | Una pantalla por paso, en el orden que diga `GET /me/onboarding`. El pin sirve para `ubicacion` | **M** |
| **Tramos guardados** | `TramoGuardado { lineaCodigo, tramoCodigo, orden }`; ya **no hay «principal»**: abre el primero (`:166-170`, `:274`) | `TramosProvider` más simple | **S** |
| **Inicio** | Selector (guardados + «Todos los tramos») + mapa + «N en ruta» + Mapa/Cajas + autobús tocado resaltado con otro color + ⭐ (`:467-473`) | Casi lo mismo que Mis tramos. Nuevo: resaltar la unidad tocada (una clase CSS en `MapaUnidades`) | **M** |
| **«¿A dónde vas?»** reemplaza a «¿Qué pasa por aquí?» | `GET /lugares/buscar` (paradas + Nominatim desde el backend) y `GET /destino` con `exactos`/`cercanos`, sentido, `bajarseEn` y unidades que todavía no pasaron (`:276-278`, `:340-380`) | Buscador + pin + resultados. La app no llama a Nominatim | **M** |
| **Socket** | `unidad:ubicacion` trae placa, tramo, sentido, `hacia` y estado (`:433`); `tramo:recorridos` pasa a ser `tramo:actualizado` con el `Tramo` completo (`:435`); nuevos `tarifa:aviso`, `turno:cerrado` y `pago:rechazado`; emitir `tramo:escuchar` dos veces no duplica eventos (`:428`) | Una unidad nueva se pinta directo con `unidad:ubicacion`, sin pedir la lista otra vez | `useTramoEnVivo` sigue **M** |
| **Precios** | `Tramo.precios` por categoría ya calculados (`:105`); pantalla Precios (`:475`) | La app deja de calcular tarifas. `nucleo/tarifas` se puede borrar o quedar solo para mostrar el aviso de aumento | **S** |
| **Pago móvil** | Por unidad: `GET /unidades/:codigo/pago`, `POST /pagos`, `GET /me/pagos` (`:384-415`) | Pagar desde un autobús, copiar los datos, reportar la referencia, Mis pagos | **M** |
| **Mapa** | Decisión: Leaflet + teselas de OpenStreetMap (`:346`, `:547`) | Ya es lo que usa la app. ⚠️ La política de uso de las teselas de OSM sigue sin admitir una app con tráfico real: el riesgo 1 de §5.4 sigue vigente aunque el contrato lo marque como decidido | — |

### 6.3 Preguntas para el backend

Respondidas en el contrato del 2026-12-02:
- ✅ El glosario ya no dice «desde que la elige» (`:32`).
- ✅ Si el admin le cambia la unidad a un chofer en turno, el backend cierra el turno y avisa con `turno:cerrado { motivo: "unidad_reasignada" }` (`:178`, `:437`).
- ✅ El motivo del cierre llega en `turno:cerrado`; la app lo muestra en palabras.
- ✅ `unidad:ubicacion` vuelve a traer `placa`, `hacia` y `estado` (`:433`).
- ✅ Una parada provisional sin `despuesDeParadaId` la ubica el backend según el trazo (`:302`).

Siguen abiertas:
1. **Chofer sin cuenta de Google** (`:229`): mientras no se decida el respaldo con clave, ¿cómo entran los choferes del piloto?
2. **`SIN_TURNO` sin motivo:** si la app estaba cerrada cuando se cerró el turno, solo recibe el `409`. ¿El `mensaje` del error puede decir el motivo, como `turno:cerrado`?
