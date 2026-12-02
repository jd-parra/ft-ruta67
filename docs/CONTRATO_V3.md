# Pasaje: contrato v3 (propuesta)

> **Estado: borrador para discutir con Juan y Andy.** Mientras no se apruebe, sigue valiendo `CONTRATO.md` (v2).
> Este documento solo trae **lo que cambia o se agrega**. Todo lo que no aparece aquí sigue igual que en el v2: convenciones (§4), dinero en céntimos, errores, tabuladores, boletos firmados, NFC y paleta.

---

## 1. Qué cambia en la visión

| | v2 | v3 |
|---|---|---|
| Lo principal de la app | Pagar acercando el teléfono (NFC) | **Mis tramos**: los tramos que tomas siempre y qué unidades están en camino, cuáles están en la parada y si no hay ninguna |
| Pantalla al entrar | Pagar | **Inicio = tu tramo principal**, con sus unidades en cajas o en el mapa, y acceso rápido a tus otros tramos y a cualquier tramo de la red |
| Buscar | — | **"¿Qué pasa por aquí?"**: marcas en el mapa a dónde quieres ir y ves los tramos y unidades que pasan por ese punto (§6) |
| Pago | Boletos firmados por NFC/QR | **Pago móvil al autobús**: la app muestra los datos de pago de la unidad, el pasajero paga y el chofer o el recolector recibe el aviso (§8, **se define con Juan**). NFC y boletos quedan como método secundario |
| Registro | Nombre, teléfono, clave y categoría | Lo mismo, más **onboarding**: correo, tu ubicación en el mapa y los tramos que sueles tomar |
| Quién maneja la unidad | Solo el `recolector` | `chofer` y/o `recolector`. Cualquiera de los dos reporta la ubicación, el estado, la hora de salida y las paradas provisionales |

**La idea para el pasajero:** como una app de fútbol en la que sigues a tus equipos, aquí sigues tus tramos. Un tramo es el **principal** (el que abre al entrar) y los demás quedan a un toque. Cada tramo muestra sus unidades: 🟢 en camino, 🟡 en la parada (sale en 10 min, o "sin hora"), 🌙 ya terminó por hoy, ⚫ ninguna en servicio. También se puede abrir cualquier otro tramo de la red, o buscar qué pasa por un punto del mapa.

**Por ahora no hay "tiempo de llegada" ni "mi parada"** (§11, pendientes). El pasajero ve qué unidades de su tramo están en camino y dónde van en el mapa, y con eso juzga él mismo.

---

## 1.1 Glosario: línea, tramo, sentido y unidad

| Término | Qué es | Ejemplo (semilla) |
|---|---|---|
| **Línea** | La ruta como servicio: el nombre que todos conocen, la cooperativa que la trabaja y si es urbana o suburbana. **Las unidades pertenecen a una línea.** | "Mérida – Ejido" (suburbana) |
| **Tramo** | Un recorrido concreto dentro de la línea, de un punto a otro, con sus **km** (de ahí sale la tarifa), su trazo y sus paradas. Una línea tiene uno o varios tramos. | Dentro de "Mérida – Ejido": "Centro – Ejido" (9 km) y "Centro – La Parroquia" (6 km) |
| **Sentido** | La dirección en que la unidad hace el tramo: **ida** (del primer nombre al segundo) o **vuelta**. Lo define la central al dibujar el tramo y lo dice el chofer en su turno. **El pasajero no elige sentido**: ve todas las unidades de su tramo y cada una dice hacia dónde va. | Ida: Centro → Ejido · Vuelta: Ejido → Centro |
| **Unidad** | Un autobús concreto (placa y código). Está asignada a una línea y tiene un tramo habitual, pero en cada viaje dice qué tramo está haciendo y hacia dónde va. | Unidad 102, placa AC456EF |

El pasajero **sigue tramos** porque es lo que realmente toma: "Centro – La Parroquia" no le sirve a quien va hasta Ejido, aunque sea de la misma línea. Una línea con un solo tramo (por ejemplo, "San Benito") se ve igual que si fueran lo mismo.

---

## 2. Roles y permisos

| Rol | Cambio |
|---|---|
| `pasajero` | Sigue tramos, ve sus unidades en vivo, busca qué pasa por un punto, paga por pago móvil |
| `chofer` | **Nuevo.** Va asignado a una unidad. Reporta ubicación, estado, sentido y hora de salida, y recibe los avisos de pago |
| `recolector` | Igual que el chofer, más el cobro por NFC del v2 |
| `central` | Define líneas, tramos, recorridos y paradas. Puede fijar el estado y la salida de cualquier unidad. Da permisos a choferes y recolectores. Define los datos de pago móvil |

Una unidad puede tener chofer, recolector o los dos. A los choferes también los crea la central (igual que a los recolectores en el v2 §19).

**Permisos que da la central** a cada chofer o recolector (por defecto, todos apagados):

| Permiso | Qué deja hacer |
|---|---|
| `cerrarJornada` | Marcar su unidad como "terminó por hoy" (§3, estado `fin_de_jornada`) |
| `editarParadas` | Editar el recorrido y las paradas **fijas** de los tramos de su línea |

Las **paradas provisionales** (§4.3) las puede poner cualquier chofer o recolector en turno, sin permiso, porque son por un imprevisto y se vencen solas.

---

## 3. Modelos nuevos o cambiados

```ts
type Rol = "pasajero" | "chofer" | "recolector" | "central";
type Sentido = "ida" | "vuelta";

interface Usuario {
  // ...lo del v2
  correo: string | null;               // nuevo, opcional, único
  ubicacion: { lat: number; lng: number } | null;  // el punto que marcó en el onboarding, redondeado a 3 decimales (~100 m)
  onboardingCompleto: boolean;         // true si sigue al menos 1 tramo o si omitió el onboarding
  permisos?: {                         // solo chofer y recolector
    cerrarJornada: boolean;
    editarParadas: boolean;
  };
}

// ---- Línea: color para el mapa ----
interface Linea {
  // ...lo del v2
  color: string;                       // "#6D28D9"; lo elige la central, la semilla trae uno por línea
}

// ---- Tramo con ida y vuelta (§3.1) ----
interface Tramo {
  // ...lo del v2 (id, codigo, nombre, km, tarifaCompleta, tarifaManual, frecuencia)
  vueltaIgualIda: boolean;             // true = la vuelta usa el mismo camino al revés
  recorridos: {
    ida: Recorrido;
    vuelta: Recorrido;                 // si vueltaIgualIda, el backend la arma invirtiendo la ida
  };
  color: string;                       // por defecto el de su línea; la central lo puede cambiar
  // `trazo` y `paradas` del v2 pasan a vivir dentro de cada recorrido.
  // Compatibilidad (§13): mientras la app vieja siga en uso, los endpoints del v2
  // (`/lineas`, `/recolector/paquete`) también mandan `trazo` y `paradas` = los de la ida.
}

interface Recorrido {
  sentido: Sentido;
  desde: string;                       // "Centro"
  hasta: string;                       // "Ejido": la app lo muestra como "hacia Ejido"
  trazo: [number, number][] | null;    // [lat, lng] en orden de este sentido
  paradas: Parada[];                   // en orden de este sentido
}

// ---- Paradas ----
// En el v2 eran un JSON dentro del tramo, sin id. Pasan a tener id estable para poder
// suspenderlas, meter provisionales entre dos y, más adelante, elegir "mi parada".
interface Parada {
  id: string;
  sentido: Sentido;
  orden: number;                       // posición en el recorrido de ese sentido
  nombre: string;
  lat: number;
  lng: number;
  tipo: "fija" | "provisional";
  suspendida?: {                       // solo fijas: hoy no se para aquí (accidente, obra…)
    motivo: string;
    hasta: string;                     // ISO
  } | null;
  provisional?: {                      // solo provisionales
    motivo: string;                    // "Accidente en la Av. Las Américas"
    hasta: string;                     // ISO; se vence sola
    creadaPor: "chofer" | "recolector" | "central";
  } | null;
}

// ---- Tramos seguidos ("mis equipos") ----
interface TramoSeguido {
  id: string;
  lineaCodigo: number;
  lineaNombre: string;
  tramoCodigo: number;
  tramoNombre: string;
  principal: boolean;                  // exactamente uno es principal
  orden: number;                       // orden en el selector de Inicio
}

// ---- Estado de servicio de la unidad ----
type EstadoServicio =
  | "fuera_de_servicio"                // por ahora no está (o el sistema la apagó por no reportar)
  | "en_parada"                        // en la parada inicial, esperando para salir
  | "en_ruta"                          // haciendo el recorrido
  | "fin_de_jornada";                  // ya no sale más hoy (requiere permiso cerrarJornada)

interface EstadoUnidad {
  unidadCodigo: number;
  placa: string;
  lineaCodigo: number;
  tramoHabitualCodigo: number;         // el tramo que hace normalmente; la central lo asigna
  estado: EstadoServicio;
  tramoCodigo: number | null;          // qué tramo está haciendo ahora (si no se dice, el habitual)
  sentido: Sentido | null;             // lo dice el chofer; null = no lo indicó
  hacia: string | null;                // `hasta` del recorrido de ese sentido, listo para mostrar
  salida: {                            // solo con estado "en_parada"
    estimadaEn: string | null;         // ISO; null = sin hora definida
    fijadaPor: "chofer" | "recolector" | "central";
  } | null;
  ubicacion: { lat: number; lng: number; actualizadoEn: string } | null;  // null si lleva > 5 min sin reportar (la app muestra "sin señal")
  actualizadoEn: string;
}

interface ResumenTramo {
  enRuta: number;
  enParada: number;
  proximaSalida: string | null;        // ISO de la salida más próxima en la parada
  sinServicio: boolean;                // true = ninguna unidad en ruta ni en parada
}

interface TramoEnVivo {
  linea: { codigo: number; nombre: string; tipo: "urbana" | "suburbana" };
  tramo: Tramo;                        // los dos recorridos, con paradas fijas y provisionales vigentes
  resumen: ResumenTramo;
  unidades: EstadoUnidad[];            // en ruta, luego en parada (por salida más próxima), luego las demás
}
```

**Qué unidades salen en un tramo:** las que lo tienen como `tramoCodigo` actual, en cualquier sentido, y, si no están en servicio, las que lo tienen como `tramoHabitualCodigo`. Así el tramo puede mostrar "ninguna en servicio, la hacen 3 unidades" en vez de quedar vacío.

### 3.1 Ida y vuelta (lo define la central)

Al crear o editar un tramo, la central (o el chofer con `editarParadas`) elige:

- **"La vuelta es igual a la ida"** (`vueltaIgualIda: true`, por defecto): se dibuja un solo trazo y una sola lista de paradas. La vuelta es el mismo camino al revés, con las paradas en orden inverso. Las paradas de vuelta las genera el backend con su propio id.
- **"La vuelta es distinta"** (`vueltaIgualIda: false`): la vuelta tiene **su propio trazo y sus propias paradas** (otra calle, paradas en la acera de enfrente, un desvío por una vía de un solo sentido).

Reglas:
- Pasar de igual a distinta copia la vuelta generada como punto de partida, para editarla. Pasar de distinta a igual borra la vuelta propia.
- Una parada provisional o una suspensión se pone en un solo sentido (un accidente suele afectar solo un lado de la vía).
- Los km y la tarifa son los mismos en los dos sentidos.
- En el mapa del pasajero se dibujan los dos recorridos. Si son distintos, cada uno con su color; si son iguales, uno solo.

---

## 4. Endpoints nuevos

### 4.1 Registro y onboarding
- `POST /auth/registro`: acepta además `correo?`. Si el correo ya existe: `409 CONFLICTO`.
- `PATCH /me` `{ nombre?, correo?, ubicacion?: { lat, lng } | null, onboardingOmitido?: true }` → `Usuario`
  `ubicacion` se guarda redondeada a 3 decimales: alcanza para sugerir tramos y no guarda la casa exacta. `onboardingOmitido: true` es lo que manda el botón "Saltar"; así los usuarios que ya existen ven el onboarding una sola vez.
- `GET /me/tramos` → `TramoSeguido[]`
- `PUT /me/tramos` `{ tramos: { lineaCodigo, tramoCodigo, principal, orden }[] }` → `TramoSeguido[]`
  Reemplaza la lista completa (máximo 10, exactamente uno `principal`; si no viene ninguno, el primero queda como principal). Así el onboarding, el cambio de principal y el reordenamiento son una sola llamada.
- Para sugerir tramos en el onboarding se usa la búsqueda por punto (§6) con la ubicación del pin.

### 4.2 Inicio y consulta de tramos (pasajero)
- `GET /inicio` → `{ usuario: Usuario, principal: TramoEnVivo | null, otros: { tramo: TramoSeguido, resumen: ResumenTramo }[], generadoEn }`
  El tramo principal viene completo; de los demás seguidos solo el resumen, para pintar el selector ("Centro – Ejido · 🟢 2 en camino"). Si `usuario.onboardingCompleto` es false, la app manda al onboarding. **No reemplaza** `GET /billetera`: el saldo se sigue pidiendo aparte, en la pantalla Billetera.
- `GET /lineas/:lineaCodigo/tramos/:tramoCodigo/en-vivo` → `TramoEnVivo`
  Cualquier tramo, lo siga o no. Es lo que se pide al tocar otro tramo del selector, al elegir uno en "Otros tramos" o al tocar un resultado de la búsqueda.
- `GET /lineas` (ya existe): cada tramo trae `vueltaIgualIda` y `recorridos` (ida y vuelta, con trazo y paradas con id, las provisionales vigentes incluidas). Sirve para el buscador de "Otros tramos".
- `GET /mapa/unidades` (ya existe): se agregan `lineaCodigo`, `tramoCodigo`, `sentido`, `hacia` y `estado`, y el filtro opcional `?tramos=1-1,3-2` (`linea-tramo`).

### 4.3 Chofer y recolector
- `GET /unidad` → `EstadoUnidad` de su unidad y sus `permisos` (para los dos roles).
- `PUT /unidad/estado` `{ estado, tramoCodigo?, sentido?, salidaEnMin?: number | null }` → `EstadoUnidad`
  - `salidaEnMin: 10` = sale en 10 min · `null` = sin hora definida · se ignora si el estado no es `en_parada`.
  - `estado: "fin_de_jornada"` sin el permiso `cerrarJornada` → `403 SIN_PERMISO`.
- `POST /ubicaciones` (ya existe): ahora lo puede usar también el `chofer`. Si la unidad tiene chofer y recolector, vale el último reporte.
- **Paradas provisionales** (sin permiso, solo en turno y en los tramos de su línea):
  - `POST /lineas/:lineaCodigo/tramos/:tramoCodigo/paradas/provisionales` `{ sentido, nombre, lat, lng, despuesDeParadaId?, motivo, horas }` → `201 Parada`. `horas` va de 1 a 12, por defecto hasta el fin del día.
  - `PUT /paradas/:id/suspension` `{ motivo, horas }` → `Parada` (hoy no se para en una fija) · `DELETE /paradas/:id/suspension` → `204`
  - `DELETE /paradas/:id` → `204` (solo provisionales; las puede quitar quien la creó o la central)
- **Recorrido y paradas fijas** (con permiso `editarParadas`, o central):
  - `PUT /lineas/:lineaCodigo/tramos/:tramoCodigo/recorridos` `{ vueltaIgualIda, ida: { desde, hasta, trazo, paradas: { id?, nombre, lat, lng }[] }, vuelta?: { ... } }` → `Tramo`
    `vuelta` solo se manda con `vueltaIgualIda: false`. Reemplaza el trazo y las paradas fijas de cada sentido en ese orden: con `id` se conserva, sin `id` es nueva, y la que falte se borra.

### 4.4 Central
- `PUT /central/unidades/:id/estado`: el mismo body que `/unidad/estado`, con `fijadaPor: "central"`. Puede usar `fin_de_jornada` siempre.
- `GET /central/unidades` (ya existe): agrega `estado`, `tramoHabitualCodigo`, `chofer` y `ubicacion`.
- `POST/PUT /central/unidades` (ya existe): acepta `tramoHabitualCodigo` y `chofer: { nombre, telefono, clave }` o `choferId`, igual que con el recolector.
- `PUT /central/usuarios/:id/permisos` `{ cerrarJornada?, editarParadas? }` → `Usuario`
- `PUT /central/lineas/:id` (ya existe): los tramos ya no traen `trazo` ni `paradas`; los recorridos se editan con el endpoint de §4.3.

### 4.5 Público
- `GET /publico/lineas`, `GET /publico/lineas/:lineaCodigo/tramos/:tramoCodigo/en-vivo` y `GET /publico/tramos/por-punto`, sin auth (**a decidir**): permiten ver tramos y unidades antes de registrarse, lo que ayuda a enganchar usuarios.

---

## 5. Tiempo real (Socket.IO)

Salas nuevas: `tramo:<lineaCodigo>-<tramoCodigo>`. Al conectarse, el servidor mete al pasajero en las salas de sus tramos seguidos. Para ver otro tramo (desde "Otros tramos" o desde una búsqueda), el cliente emite `tramo:escuchar { tramos: ["1-1", "3-2"] }` / `tramo:dejar { tramos: [...] }`. Máximo 20 salas por conexión. **Al reconectar**, el servidor vuelve a meter al pasajero en sus tramos seguidos, pero los de `tramo:escuchar` **el cliente los tiene que volver a emitir** (escuchando `connect`). Al cerrar sesión, el cliente debe desconectar el socket.

| Evento | Payload | Sala |
|---|---|---|
| `unidad:ubicacion` | `{ unidadCodigo, placa, lineaCodigo, tramoCodigo, sentido, hacia, estado, lat, lng, actualizadoEn }` (trae lo necesario para pintar una unidad nueva sin volver a pedir la lista) | `tramo:<l>-<t>` + `central` (antes iba a todos) |
| `unidad:estado` | `EstadoUnidad` | `tramo:<l>-<t>` + `central`. Si la unidad cambió de tramo, va a los dos |
| `tramo:recorridos` | `{ lineaCodigo, tramoCodigo, vueltaIgualIda, recorridos }` (siempre el estado completo de los dos recorridos, no un cambio parcial: la app lo reemplaza tal cual) | `tramo:<l>-<t>` + `central`, cuando se crea, vence o edita una parada o el recorrido |
| `pago:reportado` | `PagoMovil` (§8) | `usuario:<chofer>` + `usuario:<recolector>` |
| `pago:confirmado` | `PagoMovil` | `usuario:<pasajero>` |

---

## 6. "¿Qué pasa por aquí?": búsqueda por punto

Para quien quiere ir a un sitio por el que no pasa su tramo de siempre, o toma un tramo que pasa poco: marca en el mapa **a dónde quiere ir** y ve qué tramos pasan por ahí y sus unidades, en cajas o en el mapa.

- `GET /tramos/por-punto?lat=&lng=&radioM=400&origenLat=&origenLng=` → `ResultadoPorPunto[]`

```ts
interface ResultadoPorPunto {
  linea: { codigo: number; nombre: string; tipo: "urbana" | "suburbana" };
  tramo: { codigo: number; nombre: string; km: number; tarifaCompleta: number };
  distanciaM: number;                  // del punto buscado al trazo o parada más cercana del tramo
  paradaCercana: Parada | null;        // la parada más cercana al punto (cualquier sentido)
  sentidos: Sentido[];                 // en qué sentido(s) pasa cerca del punto
  resumen: ResumenTramo;
  unidades: EstadoUnidad[];            // en servicio (en ruta o en parada); para pintar cajas y mapa
  seguido: boolean;                    // si ya está en Mis tramos
}
```

Reglas:
- **Pasa por el punto** si alguna parada vigente o algún punto del trazo (de cualquier sentido) queda a menos de `radioM` (por defecto 400 m, máximo 1500 m).
- **Origen opcional:** si se manda `origenLat` y `origenLng` (por ejemplo, la ubicación actual), solo salen los tramos que pasan **cerca de los dos puntos**. Comprobar que el tramo vaya del origen al destino en el sentido correcto queda pendiente (§11).
- Orden: primero los que tienen unidades en ruta, luego los que tienen unidades en la parada, luego por `distanciaM`.
- Los tramos sin ninguna unidad en servicio también salen (con `sinServicio: true`), porque saber "pasa, pero ahora no hay" también sirve.
- La misma búsqueda, sin origen, es la que usa el onboarding para sugerir tramos a partir del pin.
- Después de buscar, la app emite `tramo:escuchar` con los tramos del resultado para que las unidades se muevan en vivo.
- Las cuentas de distancia (punto contra trazo y contra paradas) viven en **`/shared/geo.js`** (JS puro, con pruebas).

**Buscar el destino por nombre:**
- `GET /paradas/buscar?q=hechicera` → `{ parada: Parada, linea, tramo }[]` (por nombre de parada, sin servicios externos). El pasajero elige una y la app hace la búsqueda por punto con sus coordenadas.
- Buscar por dirección o lugar cualquiera ("Hospital Universitario") necesita un servicio de geocodificación externo: queda pendiente (§11).

---

## 7. Reglas del estado de la unidad

- **5 min sin ubicación:** la unidad sigue en su estado, pero con `ubicacion: null` (la app muestra "sin señal" y no la pinta en el mapa).
- **20 min sin ubicación ni cambio de estado:** pasa sola a `fuera_de_servicio` (job cada minuto). Así no quedan autobuses "fantasma".
- `fin_de_jornada` **solo lo pone una persona** (chofer con permiso o central), nunca el backend por inactividad.
- Para que esto funcione con el teléfono bloqueado, la app del chofer necesita **ubicación en segundo plano** (tarea del frontend, ver §13).
- `fin_de_jornada` dura hasta las **04:00 hora de Venezuela** del día siguiente. A esa hora pasa a `fuera_de_servicio`, o antes si el chofer pone otro estado.
- La salida la pueden fijar el chofer, el recolector o la central, y vale la última. **A decidir:** ¿la central debe poder bloquearla?
- Las paradas provisionales y las suspensiones se vencen solas en su `hasta`. El mismo job las limpia y emite `tramo:recorridos`.
- **Solo en vivo:** se guarda la última ubicación de cada unidad (como hoy). No se guarda historial.

---

## 8. Pago móvil al autobús (**borrador: se define con Juan**)

Flujo propuesto:

1. El pasajero elige la unidad en la que va (desde su tramo o escaneando un QR pegado en el autobús).
2. `GET /unidades/:codigo/pago` → `{ banco, telefono, documento, titular, monto }`. El monto sale del tabulador del v2, según el tramo y la categoría.
3. El pasajero paga desde la app de su banco y reporta: `POST /pagos` `{ unidadCodigo, tramoCodigo, monto, referencia, bancoOrigen, telefonoOrigen }` → `201 PagoMovil (estado: "reportado")`.
4. El chofer y/o el recolector reciben `pago:reportado` y lo ven en "Pagos de hoy". Confirman o rechazan con `PUT /pagos/:id` `{ estado: "confirmado" | "rechazado" }`.
5. Más adelante: verificación automática contra el banco (conciliación por referencia), sin intervención del chofer.

```ts
interface PagoMovil {
  id: string;
  pasajeroNombre: string;
  categoriaAplicada: Categoria;
  unidadCodigo: number;
  tramoCodigo: number;
  monto: number;
  referencia: string;              // últimos dígitos de la referencia bancaria
  estado: "reportado" | "confirmado" | "rechazado";
  creadoEn: string;
  resueltoEn: string | null;
  resueltoPor: "chofer" | "recolector" | "central" | "banco" | null;
}
```

**Preguntas abiertas para Juan:**
- ¿Los datos de pago móvil van por unidad, por línea o por cooperativa?
- ¿El saldo y los boletos del v2 se mantienen como otra forma de pago, o se congelan?
- ¿Qué pasa si nadie confirma un pago? ¿Vence? ¿Se escala a la central?
- ¿Hace falta evitar referencias repetidas (el mismo pago reportado dos veces)?
- ¿El aviso al chofer va solo por socket (tiene que tener la app abierta) o también por notificación push (`expo-notifications`, build nuevo)?

---

## 9. Cambios en la base de datos

Migraciones nuevas (el v2 no se toca):

| Migración | Qué hace |
|---|---|
| `usuarios-v3` | `usuarios.correo TEXT UNIQUE NULL`; `ubicacion_lat`, `ubicacion_lng` (NULL, redondeadas); `onboarding_omitido BOOLEAN DEFAULT false`; agrega `chofer` al CHECK de `rol`; `usuarios.permisos JSONB NOT NULL DEFAULT '{}'` |
| `unidades-chofer-tramo` | `unidades.chofer_id UUID UNIQUE REFERENCES usuarios`; `unidades.tramo_habitual_id UUID REFERENCES tramos` (en la semilla, el primer tramo de su línea) |
| `colores` | `lineas.color TEXT NOT NULL` (la semilla asigna uno distinto a cada línea), `tramos.color TEXT NULL` (null = el de la línea) |
| `tramos-ida-vuelta` | `tramos.vuelta_igual_ida BOOLEAN NOT NULL DEFAULT true`, `ida_desde`, `ida_hasta`, `trazo_vuelta JSONB NULL` (el `trazo` actual pasa a ser el de ida) |
| `paradas` | Tabla `paradas (id, tramo_id, sentido, orden NUMERIC, nombre, lat, lng, tipo, motivo, hasta, suspendida_motivo, suspendida_hasta, creada_por, creado_en)`, migrando el JSON de `tramos.paradas` como sentido `ida`. `orden` es NUMERIC para poder meter una provisional entre dos (por ejemplo, 2.5). La columna JSON se borra después. Índice por nombre para `/paradas/buscar` |
| `tramos-seguidos` | Tabla `tramos_seguidos (id, usuario_id, tramo_id, principal, orden, creado_en)`, `UNIQUE (usuario_id, tramo_id)` y un índice único parcial `(usuario_id) WHERE principal` |
| `estado-unidad` | Tabla `estados_unidad (unidad_id PK, estado, tramo_id, sentido, salida_estimada_en, salida_fijada_por, fin_jornada_hasta, actualizado_por, actualizado_en)` |
| `pagos-movil` (cuando se cierre §8) | `datos_pago`, `pagos_movil` |

Código de error nuevo: `403 SIN_PERMISO` (el chofer o recolector no tiene el permiso que pide la acción).

La búsqueda por punto se hace en JS sobre las líneas en memoria (son pocas y ya se cachean). Si la red crece mucho, se evalúa PostGIS.

---

## 10. Pantallas

**Modo pasajero:**
1. **Onboarding** (después de registrarse, con opción de saltarlo): correo → "¿Dónde vives o de dónde sales?" con un pin en el mapa y la ubicación actual → tramos que pasan cerca del pin: marca los que usa y cuál es el principal → listo.
2. **Inicio**:
   - Arriba, un **selector de tramos** (chips o pestañas): el principal primero y seleccionado, luego los demás seguidos con su resumen ("🟢 2 en camino", "🟡 sale en 10 min", "⚫"), y al final **"+ Otros tramos"**.
   - Debajo, todas las unidades del tramo seleccionado, cada una con su estado y "hacia Ejido" / "hacia Centro", con un selector **Cajas / Mapa**. En el mapa salen el recorrido (los dos sentidos si son distintos), las paradas (las provisionales marcadas distinto) y las unidades moviéndose.
   - "+ Otros tramos" abre un buscador de todos los tramos de la red. Al elegir uno se ve igual que los tuyos, con un botón **"Seguir"**.
3. **¿Qué pasa por aquí?** (botón en Inicio o pestaña propia): mapa con un pin para el destino (o búsqueda por nombre de parada), y opcionalmente "desde mi ubicación". Debajo, los tramos que pasan por ahí con sus unidades, en **Cajas / Mapa**. Cada resultado se puede abrir o seguir.
4. **Pagar**: pago móvil (§8). NFC queda como opción dentro de Pagar.
5. Historial, Recargar (si se mantiene el saldo) y Perfil (ubicación, mis tramos y principal).

**Modo chofer/recolector:**
- **Turno**: estado (fuera de servicio / en parada / en ruta / terminé por hoy, este último solo con permiso), tramo y sentido ("hacia Ejido" / "hacia Centro"; al llegar al final del recorrido la app sugiere cambiarlo), "sale en: 5 · 10 · 15 · 20 min · sin hora", y "En turno" (envía la ubicación).
- **Paradas**: "Poner parada provisional" (pin en el mapa, motivo, por cuántas horas) y "Hoy no paro aquí" sobre una fija. Con el permiso `editarParadas`, también editar el recorrido y las fijas.
- **Pagos de hoy** con los avisos. Cobrar (NFC), solo para el recolector.

**Panel web:** el mapa muestra el estado de cada unidad y las paradas provisionales. En Unidades se fija la salida, el tramo habitual y el chofer. En Líneas y tramos se dibujan el trazo y las paradas de ida, y se marca si la vuelta es igual o distinta (si es distinta, se dibuja aparte). En Usuarios se dan permisos.

---

## 11. Orden sugerido (backend) y pendientes

1. Ida y vuelta en tramos, tabla `paradas` con id y sentido, migración del JSON.
2. `/shared/geo.js` (distancia de un punto a un trazo y a paradas) con pruebas.
3. Rol `chofer`, permisos, `chofer_id` y `tramo_habitual_id` en unidades.
4. Tramos seguidos (con principal), correo, ubicación y `onboardingCompleto`.
5. Estado de unidad, `PUT /unidad/estado`, `fin_de_jornada` y el job de vencimientos ("fantasmas", fin de jornada, paradas provisionales).
6. `/inicio` y `/lineas/:l/tramos/:t/en-vivo`.
7. `/tramos/por-punto` y `/paradas/buscar`.
8. Paradas provisionales, suspensiones y edición de recorridos.
9. Salas `tramo:<l>-<t>`, `tramo:escuchar` y los eventos `unidad:estado` y `tramo:recorridos`.
10. Mocks en `/mocks` para cada endpoint nuevo, para que el frontend avance sin esperar.
11. Pago móvil, cuando se cierre con Juan.

**Pendientes para después** (se definen más adelante):
- **Tiempo estimado de llegada.** Falta decidir contra qué se calcula: la ubicación actual del pasajero, una parada elegida o el final del tramo. Cuando se defina, la función va en `/shared/geo.js` y las unidades ganan un campo `llegada`.
- **Lugares con sentido** ("ida = salgo de casa, vuelta = regreso del trabajo"), para mostrar primero las unidades que van hacia donde vas.
- **Búsqueda con dirección correcta:** en "¿Qué pasa por aquí?" con origen, comprobar que el tramo pase primero por el origen y después por el destino.
- **Buscar destino por dirección o lugar** (geocodificación externa).
- **Historial de recorridos** (ubicaciones guardadas en el tiempo), para tiempos de llegada y reportes de la central.

---

## 12. Decisiones

- ✅ Lo principal es seguir tramos y ver sus unidades en vivo; el pago pasa a pago móvil.
- ✅ Inicio abre el tramo principal; los demás seguidos y "Otros tramos" quedan en un selector arriba.
- ✅ Búsqueda "¿Qué pasa por aquí?": el pasajero marca un destino en el mapa y ve los tramos y unidades que pasan por ahí.
- ✅ Las paradas fijas las define la central, o un chofer con permiso. Las provisionales (imprevistos) las pone cualquier chofer en turno y se vencen solas.
- ✅ El chofer puede marcar "terminé por hoy" si la central le da el permiso.
- ✅ Cada tramo tiene ida y vuelta, definidas por la central: la vuelta puede ser igual a la ida o distinta. El pasajero no elige sentido: ve todas las unidades del tramo y hacia dónde va cada una.
- ✅ Solo ubicación en vivo, sin historial.
- ⏳ Tiempo de llegada y lugares con sentido (§11).
- ⏳ Pago móvil (§8), con Juan.
- ⏳ Ver tramos y buscar sin registrarse (§4.5).
- ⏳ ¿La central puede bloquear la hora de salida?
- ✅ Línea y tramo traen `color` desde el backend (el frontend deja de calcularlo por nombre).
- ✅ La ubicación del onboarding se guarda redondeada (~100 m).
- ⏳ Proveedor de teselas del mapa para producción (decisión del equipo; ver §13).
- ⏳ Aviso de pago al chofer: ¿socket solamente, o también notificación push? (§8)

---

## 13. Respuestas al análisis del frontend (2026-12-01)

El análisis está en `docs/ANALISIS_V3.md` del repo de la app. Respuestas a sus preguntas (§4.3 de ese documento):

| # | Pregunta | Respuesta |
|---|---|---|
| 1 | ¿Dónde está el contrato? | Este archivo. Hay que copiarlo al repo de la app (o enlazarlo) |
| 2 | Forma de `en-vivo` | `TramoEnVivo` (§3): `tramo.recorridos.ida` / `.vuelta`, cada uno con `trazo`, `paradas` (con `tipo` fija o provisional, `suspendida` y `provisional.hasta`), `desde` y `hasta`. "Hacia Ejido" = `unidad.hacia`, que es el `hasta` del recorrido de su sentido. `salida.estimadaEn` en ISO **UTC** (convención del v2), `null` = sin hora |
| 3 | Socket | `tramo:escuchar` y `tramo:dejar` aceptan varios tramos. `unidad:ubicacion` ahora trae placa, tramo, sentido y estado. `tramo:recorridos` trae el estado completo. Al reconectar, el cliente vuelve a emitir `tramo:escuchar` (§5) |
| 4 | "Terminó por hoy" vs. "ninguna en servicio" | `fin_de_jornada` solo lo pone el chofer (con permiso) o la central. El backend apaga una unidad a `fuera_de_servicio` a los 20 min sin señal; a los 5 min solo deja de tener ubicación (§7). "Ninguna en servicio" = `resumen.sinServicio` |
| 5 | `/tramos/por-punto` | El cliente manda `radioM` (por defecto 400, máximo 1500). Ya trae las unidades de cada tramo: no hace falta pedir `en-vivo` por cada uno (§6) |
| 6 | `PATCH /me` y la ubicación | Un solo punto, guardado redondeado a ~100 m |
| 7 | `/me/tramos` | El principal es un campo (`principal: true`) y el orden va aparte (`orden`). Máximo 10 |
| 8 | Paradas provisionales | §4.3: cualquier chofer o recolector en turno, sin aprobación, de 1 a 12 h, por sentido. La quita quien la creó o la central |
| 9 | ¿Rol `chofer`? | Sí, un rol nuevo (§2). `/recolector/paquete` sigue mientras exista el cobro NFC. El chofer usa `GET /unidad` |
| 10 | Pago móvil | Por definir con Juan (§8). Se agregó la pregunta de socket vs. push |
| 11 | `GET /mapa/unidades` | Se mantiene para "toda la red", con `lineaCodigo`, `tramoCodigo`, `sentido`, `hacia` y `estado` (§4.2) |
| 12 | Teselas en producción | Decisión pendiente del equipo (no es del backend) |

**Compatibilidad durante la transición.** El análisis señala que el tipo `Tramo` de la app tiene un solo `trazo` (su riesgo 4). Para no romper la app actual mientras se migra, `/lineas` y `/recolector/paquete` siguen mandando `trazo` y `paradas` (los de la ida) además de `recorridos`. Se quitan cuando la app ya use `recorridos`.

**Tareas del frontend** (no cambian el contrato, pero el backend depende de ellas):
- Desconectar el socket al cerrar sesión (hoy no se hace) y volver a emitir `tramo:escuchar` al reconectar.
- **Ubicación en segundo plano** para el chofer en turno (`expo-location` + `expo-task-manager`). Sin eso, la unidad queda "sin señal" a los 5 min de bloquear el teléfono y "fuera de servicio" a los 20.
- Alojar `leaflet.js` y `leaflet.css` dentro de la app en vez de cargarlos de unpkg, y elegir un proveedor de teselas antes del piloto.

**Mocks.** La app usa sus propios mocks en `nucleo/mocks/`. El backend publica en `/mocks` un JSON por cada endpoint nuevo (paso 10 de §11), con la forma exacta de la API, para que la app los copie.
