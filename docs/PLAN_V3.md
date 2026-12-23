# Plan de trabajo v3 (app móvil)

Fecha: 2026-12-03 · Rama base: `feat/v3-base-mapa-turno` (`fab6dee`) · Fuente de verdad: `docs/CONTRATO_V3.md` (aprobado el 2026-12-03, `C:3`).
Apoyo: `docs/ANALISIS_V3.md`, sobre todo §6. Este documento no cambia código.

Las rutas de archivos son relativas a `app/`. «Contrato §N» y «`C:N`» son secciones y líneas de `docs/CONTRATO_V3.md`.

## Probar la app en un celular Android

### Desde un clon del frontend, con mocks

1. Abre Git Bash en la raíz del repositorio y sitúate en la rama v3 que indique el equipo. Con Node.js y pnpm 10.12.1 instalados, instala las dependencias fijadas por el proyecto.

   ```bash
   cd app
   pnpm install --frozen-lockfile
   ```

2. Crea el archivo `app/.env.local` con estos valores. Los mocks permiten probar la app con cuentas simuladas desde el propio frontend.

   ```dotenv
   EXPO_PUBLIC_USE_MOCKS=true
   EXPO_PUBLIC_PAGOS_V2=false
   ```

3. Instala en el teléfono el APK de **Ruta67 Development Build** que comparte el equipo. Si necesitas generarlo, ejecuta este comando desde `app/` con EAS CLI y acceso al proyecto de Expo del equipo.

   ```bash
   eas build --profile development --platform android
   ```

4. Desde `app/`, arranca Metro con el túnel. Si ya está corriendo para esta app, detenlo con `Ctrl+C` antes. Si Expo muestra `ngrok tunnel took too long to connect`, vuelve a ejecutar el comando.

   ```bash
   pnpm start --dev-client --tunnel --port 8098
   ```

5. Deja la terminal abierta. En el teléfono, abre **Ruta67 → Scan QR Code**, escanea el QR nuevo y elige una cuenta simulada en la pantalla de acceso.

### Con la API v3 real y Google

1. Pide al equipo la URL privada de la API v3 de prueba que el teléfono pueda alcanzar y el ID de cliente web de Google configurado en esa API. El APK debe incluir Google Sign-In y estar firmado con el certificado cuya huella SHA‑1 se registró para `com.ruta67.pasaje`. El detalle está en [la sección del dev build](#2-un-solo-dev-build-nuevo).
2. Actualiza `app/.env.local` con los valores que te dio el equipo. Usa la URL base de la API, sin el sufijo `/api/v1`.

   ```dotenv
   EXPO_PUBLIC_USE_MOCKS=false
   EXPO_PUBLIC_PAGOS_V2=false
   EXPO_PUBLIC_API_URL=https://api-v3.ejemplo.com
   EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=ID_WEB.apps.googleusercontent.com
   ```

3. Reinicia Metro con el comando del paso 4, escanea el QR nuevo y toca **Entrar con Google**. El túnel de Expo conecta el teléfono con Metro. Si la API escucha en `127.0.0.1` de la PC, el teléfono también necesita `adb reverse` por USB para el puerto de la API.

## Estado al 2026-12-18

- **Frontend implementado:** etapas 1-6 integradas y funcionando con mocks. La Etapa 3 entró a la rama `feat/ruta67_v3` mediante `541e840`; `pnpm typecheck` está verde y `pnpm test` pasa 67/67 pruebas.
- **Backend implementado, no desplegado:** `bk-ruta67/feat/ruta67_v3`, commit `1f0400b`, con 228 pruebas. `main` y el servidor siguen en v2; la publicación del v3 espera la integración y aceptación de la app contra la API real.
- **Falta en frontend:** conectar y validar contra la API real los flujos de las etapas 2-6. La autenticación Google requiere credenciales y dev build; el segundo plano de ubicación requiere prueba en teléfono real.
- **Pendiente de decisión/entrega:** la Etapa 7 (pago móvil y participación del recolector) espera la definición de §10 con Juan. La Etapa 8 requiere elegir teselas de producción y completar prueba de campo.

---

## 0. Punto de partida

**Lo que ya está hecho en `feat/v3-base-mapa-turno`:**

| Pieza | Dónde | Contrato |
|---|---|---|
| Ubicación en segundo plano del chofer: tarea de `expo-task-manager` con servicio en primer plano, cada 30 s | `nucleo/ubicacion/turnoSegundoPlano.ts`, `hooks/useTurno.tsx`, `index.ts:4-7`, `app.json:36-44` | §8.5, §13 (chofer 2) |
| Apagar el envío cuando el backend cierra el turno: **`turno:cerrado`** por socket, con el motivo en palabras, y **`409 SIN_TURNO`** en `POST /ubicaciones` si el aviso no llegó | `hooks/useTurno.tsx` (`MOTIVOS_CIERRE`), `turnoSegundoPlano.ts` (`esSinTurno`), `nucleo/api/errores.ts` (`codigoDeError`) | §5.1 (`C:198`), §11 (`C:461`), §12 |
| Socket: se desconecta al cerrar sesión, se arma de nuevo si cambia el token y vuelve a emitir `tramo:escuchar` al reconectar | `nucleo/realtime/socket.ts`, `nucleo/auth/AuthContext.tsx` | §11 (`C:453`) |
| Leaflet dentro de la app (sin unpkg) | `componentes/organisms/mapa/leaflet.generado.ts`, `scripts/empaquetarLeaflet.ts` | §16 (`C:579`) |
| Mapa: pin que se puede arrastrar, paradas fijas, provisionales y suspendidas, ida y vuelta, color por tramo | `componentes/organisms/MapaUnidades.tsx`, `nucleo/mapa/recorridos.ts` (con pruebas) | §5, §13 |

**Estado del turno:** el flujo v3 de `POST /turno`, `DELETE /turno` y ubicación está implementado en la Etapa 4 con mocks. Falta validarlo en un teléfono real con el dev build y el backend v3.

**El contrato ya respondió todas las preguntas** que dejaba el primer borrador de este plan (ver §6). El plan ya las incorpora.

---

## 1. Pagos del v2: se desactivan y se ocultan (no se borran)

**Decisión del equipo** (contrato §3 y §3.1): los pagos del v2 (boletos, saldo, recargas, NFC, HCE, QR, sincronización de cobros y el paquete del recolector) **no se borran**. Se apagan con una variable, se ocultan de la navegación y se conservan, para poder reactivarlos.

**Cómo:**
- Variable **`EXPO_PUBLIC_PAGOS_V2`** en `nucleo/config/index.ts`, por defecto `false` (también en `.env.example`).
- **Con el flag apagado:**
  - las pantallas de 1.A no se registran en `RootNavigator.tsx` y no hay accesos a ellas (ni el saldo de Inicio);
  - no arrancan sus tareas: renovar boletos, subir cobros y recibos, servicio HCE;
  - la app no llama a ningún endpoint del v2. El backend tampoco los atiende: con su `PAGOS_V2=false` responden `404`.
- **Carga perezosa:** lo de pagos v2 se importa solo con el flag encendido (`require` dentro de la condición), para que nada de eso se ejecute al abrir la app. Esto también protege las librerías que hoy se importan sin protección.
- **Nada se borra:** código, pruebas, mocks, tipos y módulos nativos se quedan. Las pruebas del v2 se siguen corriendo.
- **Los módulos nativos se quedan en el APK** (tabla de dependencias abajo): reactivar no necesita otro build. El HCE solo responde con la pantalla Pagar abierta, así que, oculta, nunca responde.
- **Reactivar** = encender `EXPO_PUBLIC_PAGOS_V2` y el `PAGOS_V2` del backend. Puede hacer falta adaptar ese código al v3 (entrar con Google, rol `chofer`), pero no reescribirlo.
- Opcional: marcar cada archivo de pagos v2 con un comentario `// Pagos v2: oculto por EXPO_PUBLIC_PAGOS_V2 (contrato §3.1)` para que nadie lo borre por error.

### 1.A Qué queda desactivado y oculto

Nada de lo que sigue lo usa el v3. Se conserva tal cual, detrás del flag.

**Módulos y lógica:**

| Qué | Archivos | Nota |
|---|---|---|
| Módulo nativo HCE (el teléfono del pasajero hacía de tarjeta) | `modules/pasaje-hce/` (8 archivos: `android/…/PasajeHceService.kt`, `PasajeHceModule.kt`, `EstadoHce.kt`, `AndroidManifest.xml`, `res/xml/pasaje_hce_apduservice.xml`, `expo-module.config.json`…) | Se queda en el APK. Solo responde con la pantalla Pagar abierta: oculta, no responde nunca |
| Lectura NFC y protocolo APDU | `nucleo/nfc/apdu.ts`, `ejecutarCobro.ts`, `lectorCobro.ts` (importa `react-native-nfc-manager` sin protección), `ejecutarCobro.test.ts` | |
| HCE en JS | `nucleo/hce/PasajeHce.ts`, `servicioPago.ts` | |
| Boletos firmados | `nucleo/boletos/` (`boleto.ts`, `boletoQr.ts`, `validar.ts`, `almacenBoletos.ts`, `renovarBoletos.ts`) | `boleto.ts` usa `tweetnacl` |
| QR de cobro | `nucleo/qr/cobroQr.ts`, `cobroQr.test.ts` | |
| Sincronización de cobros y recibos | `nucleo/sync/` (`cobros.ts`, `subirCobros.ts`, `subirRecibos.ts`, `corregirCobro.ts`, `sync.test.ts`), `nucleo/api/cobrosApi.ts` | |
| SQLite: cola de cobros y recibos | `nucleo/almacen/colaCobros.ts`, `nucleo/almacen/recibos.ts`, tablas `recibos` y `cola_cobros` de `nucleo/db/index.ts:8`, `:25` | La tabla `paquete` (`db/index.ts:19`) también se conserva |
| Billetera, recargas y movimientos | `nucleo/billetera/` (`movimientosVisibles.ts` + test), `nucleo/types/billetera.ts`, `hooks/useBilletera.ts`; en `nucleo/api/pasajeroApi.ts`: `obtenerBilletera` (`:12`), `recargar` (`:18`), `emitirBoletos` (`:24`), `listarBoletosActivos` (`:29`), `listarMovimientos` (`:34`), `listarViajes` (`:46`) | `obtenerLineas` (`:40`) se queda y pasa a `lineasApi.ts` |
| Sonido de cobro | `nucleo/avisos/avisoCobro.ts` | `expo-audio` y `assets/sonidos/*.wav` se guardan también para el aviso de pago del chofer (Etapa 7) |
| Tipos de cobros | `nucleo/types/cobros.ts`; de `nucleo/types/paquete.ts`, `PaqueteRecolector` y `CobroLocal` | `Linea`, `Tramo` y `Unidad` pasan a `nucleo/types/lineas.ts` con la forma del v3 (§5) |
| Pruebas y scripts del v2 | `nucleo/lector.test.ts`, `scripts/devBoleto.ts` (y `dev:boleto` en `package.json`) | Quedan las pruebas de `nucleo/mapa/` |
| Mocks del v2 | `nucleo/mocks/pasajero.ts` (billetera, viajes; menos `LINEAS_MOCK`, que se rehace con la forma v3), `nucleo/mocks/recolector.ts` | `nucleo/mocks/paquete.ts` también se conserva. Pueden pasar a `nucleo/mocks/v2/` |

**Pantallas, hooks y componentes:**

| Qué | Archivos | Nota |
|---|---|---|
| Pagar (NFC/QR) | `pantallas/pasajero/PagarScreen.tsx`, `hooks/usePagoHce.ts`, `componentes/organisms/QrPago.tsx`, `componentes/molecules/CirculoNfc.tsx` | El pago móvil de la Etapa 7 es una pantalla **nueva** (por ejemplo `PagoMovilScreen`): no reemplaza ni pisa este archivo |
| Recargar e Historial | `pantallas/pasajero/RecargarScreen.tsx`, `HistorialScreen.tsx`, `componentes/organisms/TarjetaSaldo.tsx` | «Mis pagos» (Etapa 7) es una pantalla nueva; el Historial queda oculto |
| Cobrar y Cobros de hoy | `pantallas/recolector/CobrarScreen.tsx`, `CobrosHoyScreen.tsx`, `hooks/useCobrador.ts`, `componentes/organisms/EscanerQr.tsx`, `componentes/molecules/TarjetaResultado.tsx`, `ContadorDia.tsx`, `ResumenCobros.tsx`, `SelectorDia.tsx`, `SelectorTramo.tsx` | ⚠️ «En turno» vive hoy en Cobrar (`CobrarScreen.tsx:63`). Al ocultarla, `InterruptorTurno` pasa a una pestaña **Turno** provisional, la misma que la Etapa 4 convierte en la pantalla real |
| Saldo y accesos de Inicio | En `pantallas/pasajero/InicioScreen.tsx`: `useBilletera` (`:15`, `:21`), `TarjetaSaldo` (`:55`), accesos a Recargar, Pagar e Historial (`:68-72`); `componentes/molecules/AccesoRapido.tsx`; `BannerDeAviso` en `componentes/molecules/BannerAviso.tsx:6`, `:45` | Con el flag apagado, Inicio no muestra saldo ni esos accesos: queda como saludo y cerrar sesión hasta la Etapa 3 |
| Navegación | `nucleo/navigation/RootNavigator.tsx:55-57` (Pagar, Historial), `:66` (Recargar), `:76-77` (Cobrar, Cobros); iconos `:31-34`; tipos en `nucleo/navigation/types.ts` | Estas entradas se registran solo con el flag encendido |

**Dependencias y configuración nativa** (se **quedan** en el dev build de §2, para reactivar sin otro build):

| Qué | Dónde | Para qué era |
|---|---|---|
| `react-native-nfc-manager` | `package.json:36`; plugin en `app.json:30-35`; permiso `android.permission.NFC` en `app.json:11-13` | Sin NFC |
| `expo-camera` | `package.json:24`; plugin en `app.json:23-29` | Solo servía para escanear el QR del pasajero. El pago móvil del v3 no usa cámara (§10, `C:409`) |
| `react-native-qrcode-svg` y `react-native-svg` | `package.json:37`, `:40` | `react-native-svg` solo lo usaba `QrPago` |
| `tweetnacl`, `tweetnacl-util` | `package.json:43-44` | Firmas de boletos |
| `react-native-get-random-values` | `package.json:35`; `index.ts:1` | Solo lo necesitaba `tweetnacl` |

### 1.B Lo que sí se reemplaza (no es de pagos)

| Qué | Archivos | Cuándo | Nota |
|---|---|---|---|
| Entrar con teléfono y clave | `pantallas/auth/LoginScreen.tsx`, `RegistroScreen.tsx`, `nucleo/api/authApi.ts` | **Etapa 2** (Google) | `SelectorCategoria.tsx` se reusa en el onboarding. El respaldo con clave para choferes sigue pendiente: si se aprueba, `LoginScreen` se queda solo para choferes |
| Mi línea | `pantallas/recolector/MiLineaScreen.tsx`, `componentes/molecules/FilaTramo.tsx` | **Etapa 1** se oculta con el flag; **Etapa 4** la reemplaza | Se arma con el paquete del v2 (`obtenerPaquete` → `GET /recolector/paquete`, `MiLineaScreen.tsx:30`), una ruta que el backend apaga con `PAGOS_V2=false` (`C:58`). Por eso se oculta junto con los pagos v2. Hasta la Etapa 4 su lugar lo ocupa la pestaña Turno provisional. `FilaTramo` se puede reusar en Precios (Etapa 3) |
| `enviarUbicacion` | `nucleo/api/recolectorApi.ts:28` | **Etapa 4** | Se **mueve** a `nucleo/api/choferApi.ts`. El resto de `recolectorApi` (paquete, cobros del día) queda oculto con los pagos v2 |
| Rol `recolector` | `nucleo/types/auth.ts:1`, `nucleo/types/authV3.ts:4`, `RootNavigator.tsx:146` | **Etapa 4** (Mi unidad) | **Se queda** al lado del nuevo `chofer` (contrato §1, §3.1, §8.5; cambio 2026-12-07): es opcional en cada unidad, tiene unidad fija y no maneja el turno. Su papel en el pago móvil está por definir (Etapa 7). `Rol` del v3 suma `recolector`, y la navegación separa al chofer (Turno, Paradas, Mapa) del recolector (Mi unidad). Sus pantallas del v2 (Cobrar, Cobros de hoy, Mi línea) siguen ocultas con los pagos v2 |

El paquete del recolector, `nucleo/db`, `expo-sqlite` y el cálculo de tarifas de la app (`nucleo/tarifas/`) **no se borran**: son parte del cobro offline del v2 y quedan ocultos con él (1.A). En el v3, los precios vienen ya calculados del backend (`Tramo.precios`).

**Tamaño:** desactivar y ocultar es **S-M** (flag, navegación condicional y carga perezosa, sin borrar archivos) y va en la Etapa 1. 1.B se hace en cada etapa.

---

## 2. Un solo dev build nuevo

Todo lo nativo va en **un único** `eas build --profile development --platform android`:

| Entra o sale | Qué | Estado |
|---|---|---|
| ➕ Entra | **Inicio de sesión con Google**: `@react-native-google-signin/google-signin`, la versión gratuita, con su plugin de Expo | Dependencia instalada; credenciales y dev build pendientes para probar el ingreso real |
| ➕ Entra | **Ubicación en segundo plano**: `expo-task-manager`, permiso «todo el tiempo» y servicio en primer plano (`app.json:36-44`) | ✅ Ya en la rama |
| = Quedan | NFC, HCE, cámara, QR, SVG, tweetnacl, get-random-values y el permiso NFC: pagos del v2 ocultos (§1), para reactivar sin otro build | — |
| ➕ Entra | **Notificaciones**: `expo-notifications`, para avisar al chofer de un pago con la pantalla bloqueada (recomendación del contrato, `C:439`) | Dependencia instalada; el uso para pagos depende de la definición de la Etapa 7 |
| = Queda | `expo-sqlite` (pagos del v2 ocultos) y `expo-audio` (para el sonido del aviso de pago) | |

**Sobre `expo-notifications`:** meter la librería en este build sirve para notificaciones **locales**, por ejemplo una notificación cuando llega `pago:reportado` con la app en segundo plano mientras el socket siga vivo. Las notificaciones **push** desde el servidor necesitan además un proyecto de Firebase y su `google-services.json` en `app.json` (`android.googleServicesFile`), y ese archivo también se compila en el APK. **Para no hacer otro build si después se decide usar push, conviene configurar Firebase ahora** (ver §5). Si no, la librería entra igual y el push queda para el build de producción.

**Cuándo:** al terminar la Etapa 1 y en cuanto lleguen las credenciales de Google. Como los módulos de los pagos v2 se quedan, el orden ya no importa por ellos. Hasta entonces se trabaja con el dev build actual: ocultar pantallas no necesita recompilar, y en modo mocks la entrada con Google se simula (Etapa 2).

**Librería de Google:** `@react-native-google-signin/google-signin`.
- Es la que recomienda Expo para dev builds. Usa el inicio de sesión nativo de Android (Credential Manager) y devuelve el **ID token** que pide `POST /auth/google` (`C:243-245`).
- No necesita Firebase ni `google-services.json`: basta `GoogleSignin.configure({ webClientId })`.
- Se descarta `expo-auth-session` para Google: abre el navegador, es una experiencia peor y Google la desaconseja en Android.
- El client ID web irá en `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (`app/.env`, `.env.example`).

**Lo que necesito del equipo** (Google Cloud Console, el mismo proyecto para la app y el panel):

1. **Pantalla de consentimiento OAuth** configurada, con el nombre Ruta67 y el correo de soporte. Mientras esté en modo «prueba», solo entran los correos agregados como testers: hay que agregar los del equipo y los choferes del piloto, o publicarla.
2. **Client ID de Android:** tipo «Android», paquete `com.ruta67.pasaje` (`app.json:10`) y la **huella SHA-1** del keystore con que EAS firma el build.
   - La SHA-1 sale de `eas credentials -p android` (perfil `development`). Hace falta acceso a la cuenta de Expo `josedev2004s-team` (`app.json:67`): si me dan acceso, la saco yo.
   - Si el build de producción o Google Play firman con otra llave, cada llave necesita su propio client ID de Android. Si no, Google responde `DEVELOPER_ERROR` en ese build.
3. **Client ID web:** tipo «Aplicación web». La app lo usa como `webClientId` y el backend valida el `aud` del token contra él (`GOOGLE_CLIENT_ID_WEB`, `C:245`). El panel web usa el mismo.
4. **Opcional, solo si se quiere push** (§2, `expo-notifications`): un proyecto de Firebase enlazado al mismo proyecto de Google Cloud, con la app Android `com.ruta67.pasaje`, su `google-services.json` y la llave de FCM V1 cargada en EAS (`eas credentials`).

Con el client ID web en `.env` y el de Android registrado (no va en la app: Google lo reconoce por el paquete y la SHA-1), el build queda listo.

---

## 3. Etapas en orden

Las etapas siguen el orden del backend (§15, `C:546-556`). Cada una se puede hacer y probar primero con mocks, y después se conecta a la API real cuando el backend entrega ese paso. «Con mocks» significa `EXPO_PUBLIC_USE_MOCKS=true` y los mocks de §4.

| # | Etapa | Paso del backend (§15) | Con mocks | Tamaño |
|---|---|---|---|---|
| 1 | Pagos v2 ocultos y base v3 | 1 (esquema v3, pagos v2 apagados) | Sí | **S-M** |
| 2 | Entrar con Google y onboarding | 2 | Sí (Google simulado) | **M** |
| 3 | Líneas, precios e Inicio (mapa de tramos) | 3 y 4 | Sí | **L** |
| 4 | Chofer: turno y paradas provisionales | 4 y 5 | Sí | **M-L** |
| 5 | Tramos guardados, `/inicio` y Perfil | 6 | Sí | **S-M** |
| 6 | ¿A dónde vas? | 7 | Sí | **M** |
| 7 | Pago móvil (pasajero y chofer) | 8 | Cuando se cierre §10 | **M** |
| 8 | Teselas de producción y prueba de campo | — | No | **S** + prueba |

### Etapa 1: Pagos v2 ocultos y base v3 · S-M · con mocks

**Incluye:**
- Desactivar y ocultar los pagos del v2 (§1): flag `EXPO_PUBLIC_PAGOS_V2`, navegación condicional y carga perezosa. **No se borra ningún archivo.**
- Tipos v3 en `nucleo/types/`, desde el contrato §5: `Usuario`, `Rol` con `chofer` y `admin_linea`, `Permisos`, `Linea`, `Tramo` (con `precios`, `color`, `recorridos`), `Recorrido`, `Parada`, `Unidad`, `EstadoServicio`, `UnidadEnVivo`, `TramoEnVivo`, `TramoGuardado`, `Turno`, `Onboarding`, `DatosPago` y `PagoMovil`.
- API por dominio, cada función con su rama de mocks como hoy: `authApi`, `lineasApi`, `choferApi`, `pagosApi`.
- **Simulador de socket para mocks:** como con mocks el socket no existe (`nucleo/realtime/socket.ts`), un emisor local mueve unidades sobre el trazo del mock y manda `unidad:ubicacion` y `unidad:estado` cada pocos segundos. Sin esto, el «en vivo» no se puede probar sin backend.
- La pestaña Turno provisional del chofer, con `InterruptorTurno` (ver 1.A).
- Pruebas: siguen todas, incluidas las de los pagos v2. Se agregan pruebas del simulador, de los mocks contra los tipos y de que con el flag apagado no se registra ninguna pantalla de pagos v2.

**Endpoints:** ninguno nuevo.

**Terminada cuando:**
- `pnpm typecheck` y `pnpm test` pasan.
- Con `EXPO_PUBLIC_PAGOS_V2=false` no aparece ninguna pantalla ni acceso de pagos v2 y la app no llama a sus endpoints. Con `true`, vuelven a aparecer.
- La app abre con mocks y con el backend v2: el pasajero ve Inicio (sin saldo) y Mapa, y el recolector ve Turno y Mapa (Mi línea queda oculta: usa `/recolector/paquete`). En el Mapa del recolector, su unidad solo se resalta si quedó un paquete guardado de antes (`MapaScreen.tsx:42` lo lee de SQLite, sin pedir nada al backend). Desde la Etapa 4 sale de `GET /turno`. **Cambio 2026-12-07:** el rol `recolector` no pasa a ser `chofer`: se queda en el v3 al lado del nuevo chofer, con una pantalla **Mi unidad** (solo ver el turno, Etapa 4). Su papel en el pago se define con la Etapa 7, que está por definir. La pestaña Turno provisional pasa a ser solo del chofer.
- Recién ahí se hace el dev build de §2 (si ya llegaron las credenciales).

### Etapa 2: Entrar con Google y onboarding · M · con mocks (Google simulado)

**Pantallas (§13 pasajero 1-2, `C:492-493`):**
- **Entrar:** un botón «Continuar con Google». En modo mocks, el botón abre un selector de usuarios de prueba (pasajero nuevo, pasajero con onboarding completo, chofer, chofer sin unidad), así no hace falta el build nativo para avanzar.
- **Onboarding paso a paso (§7.2, `C:251-278`):** una pantalla por paso, en el orden que manda el backend:
  - `telefono`, aplazado. El pasajero puede entrar a Inicio con Google aunque el teléfono siga pendiente. Se pedirá antes de reportar un pago móvil (Etapa 7). **Decidido el 2026-12-07: gana este criterio y el contrato ya lo dice (§7.2 y §16 de `CONTRATO_V3.md`)**;
  - `ubicacion`, con el permiso de ubicación o el pin del mapa, que ya existe;
  - `tramos`, con los tramos sugeridos cerca de la ubicación;
  - `categoria`, reusando `SelectorCategoria`.

  Cada paso explica para qué sirve y los opcionales tienen «Ahora no». En categoría, elegir «General» confirma la tarifa general; «Ahora no» omite ese paso y mantiene la tarifa general. El onboarding queda completo cuando cada paso está resuelto o expresamente omitido. Al reabrir la app se recuperan la sesión y el progreso. El teléfono pendiente no bloquea Inicio, pero sí el pago móvil.
- **Rutas por rol** en `RootNavigator.tsx`: `pasajero`, `chofer` y `recolector` usan la app; solo `admin_linea` y `central` acceden al panel web. Los roles sin acceso al panel reciben `403 SIN_ACCESO`.
- `LoginScreen` y `RegistroScreen` se reemplazan (1.B), salvo que se apruebe el respaldo con clave.

**Endpoints:**
- `POST /auth/google`, `GET /me`, `PATCH /me` (`409 CONFLICTO` si el teléfono está repetido) (§8.1, `C:282-286`);
- `GET /me/onboarding`, `POST /me/onboarding/omitir`;
- `GET /lineas`, para sugerir tramos;
- `PUT /me/tramos`, que se pide antes de tiempo: el backend lo entrega en su paso 6.

**Mocks o API:** todo con mocks. La entrada real con Google necesita el dev build y las credenciales.

**Terminada cuando:**
- Con mocks, un pasajero nuevo entra con Google y puede abrir Inicio sin registrar su teléfono. Los pasos opcionales del onboarding ofrecen «Ahora no».
- Al reabrir la app, se recuperan la sesión y el progreso del onboarding sin exigir el teléfono.
- Con el backend real y el build nuevo, un correo de Google entra, recibe su JWT y, si es chofer, cae en su modo.

### Etapa 3: Líneas, precios e Inicio · L · con mocks

**Pantallas (§13 pasajero 3 y 5, `C:494-502`):**
- **Inicio = mapa interactivo de tramos:**
  - un selector arriba: por ahora «Todos los tramos», agrupados por línea y con su precio; los guardados llegan en la Etapa 5;
  - el mapa con el recorrido (ida y vuelta si son distintas), las paradas (las provisionales en otro estilo, ya hecho) y «N en ruta»;
  - tu ubicación siempre visible;
  - un selector **Mapa / Cajas** (`Segmentado`). En Cajas, una tarjeta por autobús: número, placa, «hacia …», estado («sale en 10 min», «sin hora», «ya no sale hoy») y «sin señal» si `ubicacion` es `null`;
  - **al tocar un autobús**, en una caja o en el mapa, el mapa lo centra y lo resalta; está implementado en `InicioScreen` y `MapaUnidades`;
  - el botón ⭐ queda deshabilitado hasta la Etapa 5.
- **Precios:** las líneas y sus tramos con el precio de tu categoría (`Tramo.precios`) y el aviso de aumento (`tabulador próximo`, `tarifa:aviso`).
- **`useTramoEnVivo`:** pide `en-vivo` al elegir un tramo y emite `tramo:escuchar`/`tramo:dejar` al cambiar. Aplica `unidad:ubicacion`, `unidad:estado` y `tramo:actualizado`, y cuenta los minutos de salida contra la hora actual.
- Precios usa `Tramo.precios` del backend. `nucleo/tarifas/` queda oculto con los pagos v2 (§1), no se borra.

**Endpoints y eventos:**
- `GET /lineas` (§8.2), `GET /publico/tarifas`, `GET /lineas/:l/tramos/:t/en-vivo`, `GET /mapa/unidades?tramos=`;
- socket: `tramo:escuchar`/`tramo:dejar`, `unidad:ubicacion`, `unidad:estado`, `tramo:actualizado`, `tarifa:aviso` (§11, `C:449-465`).

**Estado:** implementada con mocks y el simulador de la Etapa 1. Los pasos 3 y 4 del backend están implementados; conectar la app a la API real sigue pendiente.

**Terminada cuando:**
- Con mocks, al elegir un tramo se ven sus dos recorridos (en el mock hay uno con la vuelta distinta), sus paradas de los tres estilos y sus unidades moviéndose.
- Cajas muestra los cuatro estados más «sin señal».
- Al tocar una unidad, el mapa la resalta.
- Al cambiar de tramo se deja de escuchar el anterior: hay que comprobar con el simulador que no llegan sus eventos.
- Precios muestra el precio de la categoría del usuario.
- Con 50 unidades simuladas el mapa no se traba en un teléfono de gama baja (riesgo 6 del análisis).

### Etapa 4: Chofer: turno y paradas provisionales · M-L · con mocks

**Pantallas (§13 chofer 1-3, `C:507-509`):**
- **Al entrar:** `GET /turno`.
  - Con `409 SIN_UNIDAD`: pantalla de espera «Todavía no tienes una unidad asignada. Pídesela al administrador de tu línea», con un botón de reintentar.
  - Con un turno abierto: va directo a En turno.
- **Empezar turno:** su unidad se muestra **solo para leer** (número y placa); elige el tramo de su línea y el sentido. `POST /turno`, y recién después arranca la ubicación en segundo plano.
- **En turno:** unidad, tramo y sentido. Botones para:
  - cambiar de tramo e invertir el sentido (`PUT /turno`);
  - marcar «en la parada» con «sale en 5 · 10 · 15 min · sin hora», o «en ruta»;
  - **Fuera de servicio** (`DELETE /turno`, y se apaga la ubicación);
  - **Terminé por hoy** (`DELETE /turno?finJornada=true`), solo si tiene `permisos.cerrarJornada`.

  El cierre por el backend (`turno:cerrado`, `SIN_TURNO`) está conectado a la pantalla y detiene la ubicación; el `409 SIN_TURNO` conserva el motivo para mostrarlo igual que el evento socket. La validación en teléfono real sigue pendiente.
- **Paradas:**
  - «Poner parada provisional»: pin en el mapa, nombre, motivo y horas (1-12). El backend la ubica sola en el recorrido (`C:322`);
  - «Hoy no paro aquí» sobre una fija, y quitar las provisionales propias.
- **Mapa del chofer:** su unidad resaltada, con los datos de `GET /turno` en vez del paquete (`MapaScreen.tsx:42`).
- **Recolector: Mi unidad (§13 «App: recolector» 1):** `GET /turno` responde `{ turno, unidad, permisos: null }`. Muestra su unidad y el turno actual (tramo, sentido, en parada o en ruta) **solo para ver**; sin turno, «La unidad no ha salido». Con `409 SIN_UNIDAD`, la misma espera que el chofer. Se actualiza con `unidad:estado`, que el backend le manda a su usuario. No ve Empezar turno, Paradas ni manda ubicación (el backend responde `403 ROL_INVALIDO`).
- **Navegación:** implementada por separado: el chofer ve Turno, Paradas y Mapa; el recolector ve Mi unidad.
- **1.B:** Mi línea se reemplaza, `enviarUbicacion` pasa a `choferApi` y el `Rol` del v3 suma `recolector` (se queda al lado de `chofer`, cambio 2026-12-07). El paquete, `nucleo/db`, `expo-sqlite` y el resto de `recolectorApi` **se quedan**, ocultos con los pagos v2 (§1).
- **Fuera de alcance:** editar el recorrido y las paradas fijas con `editarParadas` (`C:326`). Es **L** en la app; el admin de la línea lo hace desde el panel. Se puede agregar después.

**Endpoints y eventos:**
- `GET/POST/PUT/DELETE /turno`, `POST /ubicaciones` (§8.5, `C:306-338`);
- `POST /lineas/:l/tramos/:t/paradas/provisionales`, `PUT/DELETE /paradas/:id/suspension`, `DELETE /paradas/:id`;
- `turno:cerrado`, `unidad:estado` (también al recolector de la unidad);
- errores `SIN_UNIDAD`, `SIN_TURNO`, `SIN_PERMISO`, `TRAMO_INVALIDO`, `ROL_INVALIDO` (recolector que intenta manejar el turno).

**Mocks o API:** el flujo, con mocks. **La ubicación en segundo plano solo se prueba de verdad en un teléfono, con el build nuevo y el backend real.**

**Terminada cuando:**
- Con mocks: un chofer sin unidad ve la pantalla de espera; uno con unidad empieza el turno, cambia de tramo, pone una parada provisional que aparece en el mapa del pasajero (en el simulador) y termina con Fuera de servicio.
- «Terminé por hoy» solo aparece con el permiso.
- **En un teléfono:** con el turno activo y la pantalla bloqueada 30 minutos, la unidad sigue apareciendo en `/mapa/unidades`.
- Si el backend cierra el turno (simulando 20 min sin señal o cambiando la unidad desde el panel), la notificación se apaga y la app muestra el motivo.
- Con mocks, un recolector entra a Mi unidad y ve el turno de su unidad cambiar cuando el chofer cambia de tramo o de estado, sin poder tocarlo.

### Etapa 5: Tramos guardados, `/inicio` y Perfil · S-M · con mocks

**Pantallas:**
- **Inicio** abre con `GET /inicio`: los guardados van primero en el selector, cada uno con su «N en ruta», y `abierto` es el primero (`C:295`).
- ⭐ guarda o quita un tramo (`PUT /me/tramos`, máximo 10) y se pueden reordenar.
- **Perfil (§13 pasajero 7):** teléfono, categoría, ubicación (pin), tramos guardados y cerrar sesión.

**Endpoints:** `GET /inicio`, `GET/PUT /me/tramos`, `PATCH /me`.

**Estado:** implementada con mocks. El paso 6 del backend está implementado; conectar la app a la API real sigue pendiente.

**Terminada cuando:**
- Guardar un tramo lo pone en el selector y reabrir la app abre el primero.
- El undécimo tramo muestra el error del backend tal cual.
- Los cambios de Perfil se ven al volver.

### Etapa 6: ¿A dónde vas? · M · con mocks

**Pantalla (§13 pasajero 4, `C:501`; §9):**
- Buscador de direcciones (`GET /lugares/buscar`) o pin en el mapa, con «desde mi ubicación» opcional.
- Los resultados se muestran en `exactos` o, si no hay, en `cercanos`. Cada uno con línea, tramo, «hacia …», dónde bajarse (`bajarseEn`), la distancia a pie, el precio y las unidades que todavía no pasaron.
- Cada resultado abre el tramo en Inicio o se guarda.
- La app **no** llama a Nominatim: lo hace el backend (`C:371`).

**Endpoints:** `GET /lugares/buscar?q=`, `GET /destino?lat=&lng=&origenLat=&origenLng=`, y `tramo:escuchar` con los tramos del resultado.

**Estado:** implementada con mocks. El paso 7 del backend está implementado; conectar la app a la API real sigue pendiente.

**Terminada cuando:**
- Con mocks, una búsqueda con resultados exactos y otra sin ellos (que cae en `cercanos`) se muestran bien, en cajas y en el mapa.
- Las unidades del resultado se mueven en vivo.

### Etapa 7: Pago móvil · M · depende de §10

**Pantallas (§13 pasajero 6, chofer 4 y recolector 2):**
- **Pasajero:**
  - al tocar un autobús, «Pagar»: el monto de su categoría y los datos de pago móvil de esa buseta, con un botón para copiarlos;
  - después, reportar la referencia (últimos 6 dígitos) y el banco de origen;
  - si falta el teléfono, el backend responde `422 ONBOARDING_INCOMPLETO` y la app lleva al paso `telefono`;
  - si el precio cambió entre que lo vio y lo reportó, el backend responde `422 MONTO_INVALIDO` con el monto correcto en `detalle.monto` (`C:411`). La app muestra el monto nuevo y pide confirmar otra vez;
  - **Mis pagos**, con el estado de cada uno.
- **Chofer:** la pantalla Pagos con los pagos reportados (nombre, categoría, monto, referencia y teléfono) y los botones confirmar y rechazar (con motivo). La lista se pide con `GET /turno/pagos` **cada vez que se abre**, así ningún pago se pierde aunque el socket no estuviera conectado (`C:439`). Con la app abierta suena al llegar `pago:reportado` (`expo-audio`); con la pantalla bloqueada, una notificación local o push según lo que se decida con Juan.
- **Recolector:** cómo participa en el pago **está por definir**, junto con el resto del pago móvil (ver abajo).

> **Por definir (2026-12-07):** el flujo del pago móvil todavía no está decidido y no lo hace este equipo. Lo seguro: el pasajero ve los datos de pago móvil de la unidad y llena un formulario con su pago. Cómo le llega ese aviso al chofer o al recolector (qué mensaje, en qué formato, por qué canal) se define después. Esta etapa no se empieza hasta entonces, y lo de arriba es solo un borrador.

**Endpoints y eventos:**
- `GET /unidades/:codigo/pago` (`422 SIN_DATOS_PAGO`), `POST /pagos` (`409 CONFLICTO` si la referencia está repetida, `422 MONTO_INVALIDO`), `GET /me/pagos`;
- `GET /turno/pagos`, `PUT /pagos/:id`;
- `pago:reportado`, `pago:confirmado`, `pago:rechazado`.

**Mocks o API:** la pantalla se puede armar con mocks del contrato actual, pero **conviene esperar a que se cierre §10 con Juan** (`C:441-445`, `C:583`) para no rehacerla.

**Terminada cuando:**
- Con el backend real, un pasajero reporta un pago, al chofer de esa unidad le llega y lo confirma, y el pasajero ve «confirmado».- La misma referencia reportada dos veces muestra el error del backend.
- Con un monto viejo, la app muestra el monto correcto de `MONTO_INVALIDO` y el pago sale al confirmar.

### Etapa 8: Teselas de producción y prueba de campo · S + prueba

- Cambiar la URL de las teselas en `MapaUnidades.tsx` (`L.tileLayer`) al proveedor que elija el equipo (§16, `C:581`, ver §5).
- Hacer el build de producción y una prueba de campo en Mérida con 2 o 3 choferes:
  - el segundo plano en distintas marcas de teléfono, con ahorro de batería;
  - la señal en los recorridos suburbanos;
  - el consumo de batería en un turno completo.

**Terminada cuando:** el mapa ya no usa `tile.openstreetmap.org` y una jornada completa de prueba no deja unidades «fantasma» ni turnos colgados.

---

## 4. Mocks

**Cómo trabajo mientras tanto:** escribo yo los mocks en `nucleo/mocks/`, con la **forma exacta del contrato** (§5, §7-§11) y los tipos de la Etapa 1, así el compilador avisa si no coinciden. Cuando el backend publique los suyos en `/mocks` (§15 paso 9, `C:556`), la propuesta es que la app **importe esos JSON directamente**: hay que agregar `../mocks` a `watchFolders` en `metro.config.js`, como ya se hace con `../shared`. Así hay una sola fuente y no se separan.

**Formato de `/mocks` (acordado en el contrato, `C:558`):** un archivo por respuesta, con el método y la ruta en el nombre, más una variante por cada error. Por ejemplo `GET_turno.json`, `GET_turno.409_SIN_UNIDAD.json`, `GET_lineas_1_tramos_1_en-vivo.json`. Los eventos del socket van en `mocks/socket/` (`unidad-ubicacion.json`). Los míos en `nucleo/mocks/` siguen los mismos nombres, para que reemplazarlos sea directo.

**Qué hace falta, en orden (sigue las etapas):**

| Orden | Para la etapa | Respuestas | Casos que tienen que estar |
|---|---|---|---|
| 1 | 2 | `POST /auth/google`, `GET /me`, `PATCH /me`, `GET /me/onboarding`, `POST /me/onboarding/omitir` | Pasajero nuevo (`nuevo: true`, 4 pasos pendientes); pasajero completo; chofer **con** unidad; chofer **sin** unidad; `409 CONFLICTO` por teléfono repetido |
| 2 | 3 | `GET /lineas`, `GET /publico/tarifas` | Las líneas de la semilla con su `color`. Al menos **un tramo con `vueltaIgualIda: false`**. Paradas fijas, **una provisional** y **una suspendida**. `precios` de las tres categorías. Un tabulador `proximo` |
| 3 | 3 | `GET /lineas/:l/tramos/:t/en-vivo`, `GET /mapa/unidades` | Unidades en los cuatro estados: `en_ruta`; `en_parada` con `salidaEstimadaEn` y con `null`; `fin_de_jornada` con `finJornadaHasta`; una con `ubicacion: null` (sin señal). Y un tramo **sin** unidades |
| 4 | 3 | Socket: `unidad:ubicacion`, `unidad:estado`, `tramo:actualizado`, `tarifa:aviso` | Un ejemplo de cada payload (§11). El simulador de la app los genera en bucle |
| 5 | 4 | `GET /turno`, `POST/PUT/DELETE /turno`, `POST /ubicaciones`, paradas provisionales y suspensiones | `GET /turno` con turno `null` y con turno abierto; `409 SIN_UNIDAD`; `409 SIN_TURNO` con `detalle.motivo`; `403 SIN_PERMISO` (fin de jornada sin permiso); `422 TRAMO_INVALIDO`; `201 Parada` provisional |
| 6 | 4 | Socket: `turno:cerrado` | Los tres motivos: `sin_senal`, `unidad_reasignada`, `eliminado` |
| 7 | 5 | `GET /inicio`, `GET/PUT /me/tramos` | Con 0, 1 y 3 guardados; el error de más de 10 |
| 8 | 6 | `GET /lugares/buscar`, `GET /destino` | Resultados con `fuente: "parada"` y `"mapa"`; un destino con `exactos`; uno sin `exactos` (solo `cercanos`); uno con origen |
| 9 | 7 | `GET /unidades/:codigo/pago`, `POST /pagos`, `GET /me/pagos`, `GET /turno/pagos`, `PUT /pagos/:id`; socket `pago:*` | `422 SIN_DATOS_PAGO`; `422 ONBOARDING_INCOMPLETO`; `422 MONTO_INVALIDO` con `detalle.monto`; `409 CONFLICTO` por referencia repetida; los tres estados del pago |

Todos los errores con la forma de §4: `{ "error": { "codigo", "mensaje" } }`. La app muestra el `mensaje` tal cual, así que en los mocks tiene que estar escrito como lo leería el usuario.

---

## 5. Lo que depende de otros

| Qué | De quién | Bloquea | Mientras tanto |
|---|---|---|---|
| **Credenciales de Google**: pantalla de consentimiento, client ID de Android con la SHA-1 del keystore de EAS y client ID web (§2) | Equipo (dueño del proyecto de Google Cloud) y acceso a la cuenta de Expo `josedev2004s-team` para sacar la SHA-1 | El dev build único y la entrada real (Etapa 2) | Google simulado en modo mocks |
| **Respaldo con teléfono y clave** para choferes sin cuenta de Google (`C:249`, `C:582`) | Equipo | Si se reemplaza `LoginScreen` (1.B) | Se mantiene hasta que se decida |
| **Pago móvil** (§10, `C:441-445`, `C:583`) | Juan | La Etapa 7 | Se deja para el final. Las etapas 1-6 no dependen de él |
| **Proveedor de teselas para producción** (§16, `C:581`) | Equipo, antes del piloto | La Etapa 8 (no bloquea nada antes) | `tile.openstreetmap.org` solo en desarrollo. El contrato recomienda servir nosotros el mapa de Mérida (Protomaps en nuestro servidor o un CDN) o el plan gratuito de MapTiler. En la app es cambiar una URL; con MapTiler, además, su clave en `.env` |
| **Transición del backend** (`C:560`) | Backend | Nada | ✅ Resuelto: el v3 del backend va en su propia rama, y `main` y el servidor desplegado siguen en v2 hasta que la app también esté en v3. La app trabaja con mocks en las etapas 1-6 |
| **Push para el aviso de pago** (`C:439`, `C:444`) | Juan y equipo | Que el chofer se entere de un pago con la pantalla bloqueada (Etapa 7) | `GET /turno/pagos` al abrir Pagos garantiza que no se pierde ninguno. Si se decide push, hace falta Firebase (§2) |
| **Mocks del backend en `/mocks`** (§15 paso 9) | Backend | Nada: escribo los míos mientras tanto (§4) | Mocks en `nucleo/mocks/` |
| **Prueba en teléfonos reales** (segundo plano, batería, señal) | Equipo: 2 o 3 choferes con teléfonos distintos | El cierre de las etapas 4 y 8 | — |

---

## 6. Preguntas para el backend

**No queda ninguna.** El contrato aprobado respondió las seis del primer borrador de este plan:

| Pregunta | Respuesta del contrato |
|---|---|
| Transición: ¿qué pasa con la app instalada cuando el backend apague la billetera? | El v3 del backend va en su propia rama; `main` y el servidor desplegado siguen en v2 hasta que la app esté en v3. La app usa mocks mientras tanto (`C:560`) |
| Audiencia del token de Google | El `aud` se valida contra el client ID web (`GOOGLE_CLIENT_ID_WEB`); el de Android solo aparece en `azp` (`C:245`) |
| `SIN_TURNO` sin motivo | Trae el motivo en `mensaje` y en `detalle.motivo`, con los mismos valores de `turno:cerrado` (`C:198`) |
| Monto del pago | El backend lo recalcula; si no coincide, `422 MONTO_INVALIDO` con el monto correcto en `detalle.monto` (`C:411`) |
| Aviso de pago con la app en segundo plano | La pantalla Pagos pide `GET /turno/pagos` cada vez que se abre; el push se decide con Juan, y se recomienda meter `expo-notifications` en este dev build (`C:439`) |
| Formato de `/mocks` | Aceptado tal cual, con `mocks/socket/` para los eventos (`C:558`) |

Los dos detalles menores que señalaba este plan también se corrigieron: el push ya está en «Pendiente con Juan» (`C:444`) y la decisión del mapa vuelve a decir Leaflet con OpenStreetMap (`C:579`).
