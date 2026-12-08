import { useEffect, useRef, useState } from "react";
import { NativeModules, Pressable, StyleSheet, TurboModuleRegistry, View } from "react-native";
import type { WebView as WebViewType, WebViewMessageEvent } from "react-native-webview";
import { Ionicons } from "@expo/vector-icons";
import { formatearBs, formatearFechaHora } from "@componentes/formato";
import { colors, radius, sombra } from "@nucleo/theme";
import type { Parada, Punto, TrazoRuta, UnidadMapa } from "@nucleo/types/mapa";
import { LEAFLET_CSS, LEAFLET_JS } from "./mapa/leaflet.generado";

// Centro de Mérida (tarea 3 del frontend).
export const CENTRO_MERIDA = { lat: 8.5897, lng: -71.1561 };

// react-native-webview lanza error al importarse si el APK no lo trae (build viejo).
export const mapaDisponible = (TurboModuleRegistry.get("RNCWebViewModule") ?? NativeModules.RNCWebViewModule) != null;
const cargarWebView = (): typeof WebViewType => require("react-native-webview").WebView;

export type { TrazoRuta };

interface Props {
  unidades: UnidadMapa[];
  /** Recorridos a dibujar; al cambiar `enfoque` el mapa también se acerca a ellos. */
  trazos?: TrazoRuta[];
  /** Paradas fijas y provisionales (v3). Las provisionales y las suspendidas se ven distinto. */
  paradas?: Parada[];
  /** Cuando cambia, el mapa se acerca a las unidades visibles (p. ej. al elegir una línea). */
  enfoque?: string;
  /** Código de la unidad del recolector: se dibuja resaltada. */
  miUnidad?: number | null;
  /** Ubicación del teléfono (punto azul). */
  miUbicacion?: Punto | null;
  /** Pin elegido por el usuario (onboarding, «¿Qué pasa por aquí?», parada provisional). */
  punto?: Punto | null;
  /**
   * Con esta función, tocar el mapa pone el pin y se puede arrastrar. Recibe el punto nuevo;
   * quien usa el mapa decide si lo guarda en `punto` (el pin se mueve en el acto igual).
   */
  onElegirPunto?: (p: Punto) => void;
  /** Color de todas las unidades (el del tramo abierto). Sin él, un color por línea. */
  colorUnidades?: string;
  /**
   * Unidad tocada (en el mapa o en una caja): se pinta de otro color y el mapa la centra.
   * `vez` cambia en cada toque, para volver a centrarla aunque ya estuviera resaltada.
   */
  resaltada?: { codigo: number; vez: number } | null;
  /** Al tocar una unidad en el mapa. */
  onTocarUnidad?: (codigo: number) => void;
}

type MensajeMapa = { tipo: "listo" } | { tipo: "punto"; lat: number; lng: number } | { tipo: "unidad"; codigo: number };

/** Mapa Leaflet (incluido en la app, teselas de OpenStreetMap sin clave) dentro de un WebView. */
export function MapaUnidades({
  unidades,
  trazos = [],
  paradas = [],
  enfoque,
  miUnidad = null,
  miUbicacion = null,
  punto = null,
  onElegirPunto,
  colorUnidades,
  resaltada = null,
  onTocarUnidad,
}: Props) {
  const WebView = useRef(cargarWebView()).current;
  const web = useRef<WebViewType>(null);
  const [listo, setListo] = useState(false);
  const enfoqueAplicado = useRef<string | undefined>(undefined);
  const alElegir = useRef(onElegirPunto);
  alElegir.current = onElegirPunto;
  const alTocarUnidad = useRef(onTocarUnidad);
  alTocarUnidad.current = onTocarUnidad;
  const eligiendo = onElegirPunto != null;

  const js = (codigo: string) => web.current?.injectJavaScript(`${codigo}; true;`);

  useEffect(() => {
    if (!listo) return;
    const ajustar = enfoque !== enfoqueAplicado.current;
    enfoqueAplicado.current = enfoque;
    js(`window.actualizar(${JSON.stringify(unidades)}, ${ajustar}, ${JSON.stringify(miUnidad)}, ${JSON.stringify(colorUnidades ?? null)})`);
  }, [listo, unidades, enfoque, miUnidad, colorUnidades]);

  // Después de `actualizar`: el marcador de la unidad ya existe cuando se centra.
  useEffect(() => {
    if (!listo) return;
    js(`window.resaltar(${JSON.stringify(resaltada?.codigo ?? null)}, true)`);
  }, [listo, resaltada?.codigo, resaltada?.vez]);

  // Los recorridos van antes que las unidades: el encuadre de las unidades (si hay) manda.
  const enfoqueTrazos = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!listo) return;
    const ajustar = enfoque !== enfoqueTrazos.current && unidades.length === 0;
    enfoqueTrazos.current = enfoque;
    const lista = trazos.map((t) => ({
      trazo: t.trazo,
      color: t.color ?? COLOR_TRAZO,
      vuelta: t.sentido === "vuelta",
      titulo: t.lineaNombre,
      detalle: t.tramoNombre + (t.hacia ? ` · hacia ${t.hacia}` : ""),
      precio: formatearBs(t.tarifa),
    }));
    js(`window.trazos(${JSON.stringify(lista)}, ${ajustar})`);
  }, [listo, trazos, enfoque, unidades.length]);

  useEffect(() => {
    if (!listo) return;
    // Los textos se arman aquí: la hora va en el formato del resto de la app.
    const lista = paradas.map((p) => {
      const aviso = p.tipo === "provisional" ? p.provisional : p.suspendida;
      return {
        id: p.id,
        lat: p.lat,
        lng: p.lng,
        estilo: p.tipo === "provisional" ? "provisional" : p.suspendida ? "suspendida" : "fija",
        nombre: p.nombre,
        etiqueta: p.tipo === "provisional" ? "Parada provisional" : p.suspendida ? "Hoy no se para aquí" : "Parada",
        motivo: aviso?.motivo ?? null,
        hasta: aviso?.hasta ? `Hasta: ${formatearFechaHora(aviso.hasta)}` : null,
      };
    });
    js(`window.paradas(${JSON.stringify(lista)})`);
  }, [listo, paradas]);

  useEffect(() => {
    if (!listo || !miUbicacion) return;
    js(`window.miUbicacion(${miUbicacion.lat}, ${miUbicacion.lng})`);
  }, [listo, miUbicacion]);

  useEffect(() => {
    if (!listo) return;
    js(`window.modoPunto(${eligiendo})`);
  }, [listo, eligiendo]);

  useEffect(() => {
    if (!listo) return;
    js(punto ? `window.punto(${punto.lat}, ${punto.lng})` : "window.punto(null)");
  }, [listo, punto?.lat, punto?.lng]);

  const alMensaje = (e: WebViewMessageEvent) => {
    let m: MensajeMapa;
    try {
      m = JSON.parse(e.nativeEvent.data) as MensajeMapa;
    } catch {
      return;
    }
    if (m.tipo === "listo") setListo(true);
    else if (m.tipo === "punto") alElegir.current?.({ lat: m.lat, lng: m.lng });
    else if (m.tipo === "unidad") alTocarUnidad.current?.(m.codigo);
  };

  return (
    <View style={styles.contenedor}>
      <WebView
        ref={web}
        source={{ html: HTML, baseUrl: "https://pasaje.local/" }}
        originWhitelist={["*"]}
        onMessage={alMensaje}
        style={styles.web}
      />
      <View style={styles.botones}>
        {punto && (
          <BotonMapa icono="location" etiqueta="Centrar en el punto elegido" onPress={() => js("window.centrarEnPunto()")} />
        )}
        {miUbicacion && <BotonMapa icono="navigate" etiqueta="Centrar en mi ubicación" onPress={() => js("window.centrarEnMi()")} />}
        {miUnidad != null && <BotonMapa icono="bus" etiqueta="Centrar en mi unidad" onPress={() => js("window.centrarEnMiUnidad()")} />}
        <BotonMapa icono="locate-outline" etiqueta="Centrar en Mérida" onPress={() => js("window.centrar()")} />
      </View>
    </View>
  );
}

function BotonMapa({ icono, etiqueta, onPress }: { icono: keyof typeof Ionicons.glyphMap; etiqueta: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.boton, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={etiqueta}>
      <Ionicons name={icono} size={22} color={colors.primarioOscuro} />
    </Pressable>
  );
}

// Morado de la marca para los recorridos sin color propio (mismo que el panel).
const COLOR_TRAZO = "#7C3AED";

// Unidad tocada: naranja, para que se distinga del morado de los recorridos.
const COLOR_RESALTADO = "#EA580C";

// Un color fijo por línea (por nombre, que es lo que trae /mapa/unidades del v2).
const COLORES_LINEA = ["#6D28D9", "#0E7490", "#C2410C", "#15803D", "#BE185D", "#1D4ED8", "#A16207"];

// Leaflet va dentro del HTML (scripts/empaquetarLeaflet.ts): el mapa ya no depende de unpkg.
// Solo las teselas siguen viniendo de la red.
const HTML = `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>${LEAFLET_CSS}</style>
<script>${LEAFLET_JS}</script>
<style>
  html, body, #mapa { margin: 0; height: 100%; background: ${colors.fondo}; }
  .unidad { display: flex; align-items: center; gap: 6px; transform: translate(-16px, -16px); white-space: nowrap; }
  .bus { width: 32px; height: 32px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 1px 4px rgba(0,0,0,.35); box-sizing: border-box; display: flex; align-items: center; justify-content: center; }
  .bus svg { width: 16px; height: 16px; fill: #fff; }
  .mia .bus { width: 40px; height: 40px; border-width: 4px; box-shadow: 0 0 0 4px rgba(109,40,217,.35), 0 1px 6px rgba(0,0,0,.4); }
  .mia { transform: translate(-20px, -20px); }
  .resaltada .bus { width: 40px; height: 40px; border-width: 4px; background: ${COLOR_RESALTADO} !important; box-shadow: 0 0 0 5px rgba(234,88,12,.35), 0 1px 6px rgba(0,0,0,.4); }
  .resaltada { transform: translate(-20px, -20px); }
  .resaltada .etiqueta { border: 2px solid ${COLOR_RESALTADO}; }
  .etiqueta { background: #fff; border-radius: 10px; padding: 3px 8px; box-shadow: 0 1px 4px rgba(0,0,0,.2); font: 12px -apple-system, Roboto, sans-serif; color: ${colors.texto}; line-height: 1.25; }
  .etiqueta b { display: block; }
  .yo { width: 18px; height: 18px; border-radius: 50%; background: #2563EB; border: 3px solid #fff; box-shadow: 0 0 0 6px rgba(37,99,235,.25); box-sizing: border-box; }
  .parada { position: relative; box-sizing: border-box; width: 16px; height: 16px; border-radius: 50%; background: #fff; border: 3px solid ${colors.texto}; box-shadow: 0 1px 3px rgba(0,0,0,.3); }
  .parada.provisional { border-radius: 4px; transform: rotate(45deg); background: ${colors.avisoClaro}; border-color: ${colors.aviso}; border-style: dashed; }
  .parada.suspendida { background: #E5E7EB; border-color: #9CA3AF; opacity: .8; }
  .parada.suspendida::after { content: ''; position: absolute; left: -3px; right: -3px; top: 5px; height: 3px; background: ${colors.error}; transform: rotate(-45deg); }
  .pin { width: 34px; height: 34px; border-radius: 50% 50% 50% 0; background: ${colors.error}; transform: rotate(-45deg); border: 3px solid #fff; box-shadow: 0 2px 6px rgba(0,0,0,.4); box-sizing: border-box; }
  .pin::after { content: ''; position: absolute; width: 10px; height: 10px; border-radius: 50%; background: #fff; left: 9px; top: 9px; }
  .leaflet-popup-content { font: 13px -apple-system, Roboto, sans-serif; margin: 10px 12px; }
  .leaflet-popup-content b { font-size: 15px; }
  .suave { color: ${colors.textoSuave}; }
  .alerta { color: ${colors.aviso}; }
</style>
</head>
<body>
<div id="mapa"></div>
<script>
  var centro = [${CENTRO_MERIDA.lat}, ${CENTRO_MERIDA.lng}];
  var COLORES = ${JSON.stringify(COLORES_LINEA)};
  var BUS = '<svg viewBox="0 0 24 24"><path d="M4 16c0 .88.39 1.67 1 2.22V20a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h8v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm9 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm1.5-6H6V6h12v5z"/></svg>';
  function avisar(m) { window.ReactNativeWebView.postMessage(JSON.stringify(m)); }

  var mapa = L.map('mapa', { zoomControl: false }).setView(centro, 14);
  // Teselas oficiales de OpenStreetMap: sin clave (CARTO empezó a pedir una). Para producción falta
  // elegir proveedor (contrato v3 §12).
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(mapa);

  // Capas de abajo hacia arriba: recorridos, paradas, unidades (marcadores), pin.
  mapa.createPane('paradas').style.zIndex = 450;

  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  // Oscurece un color #RRGGBB (la vuelta va más oscura que la ida).
  function oscurecer(hex, k) {
    var n = parseInt(hex.slice(1), 16);
    var c = [n >> 16, (n >> 8) & 255, n & 255].map(function (v) { return Math.round(v * (1 - k)); });
    return '#' + c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }

  // Recorridos: la ida continua; la vuelta, si es distinta, punteada y más oscura.
  var capaTrazos = L.layerGroup().addTo(mapa);
  window.trazos = function (lista, ajustar) {
    capaTrazos.clearLayers();
    var puntos = [];
    lista.forEach(function (t) {
      var estilo = t.vuelta
        ? { color: oscurecer(t.color, 0.35), weight: 5, opacity: 0.9, dashArray: '10 8' }
        : { color: t.color, weight: 6, opacity: 0.8 };
      var linea = L.polyline(t.trazo, estilo).addTo(capaTrazos);
      linea.bindPopup('<b>' + esc(t.titulo) + '</b><br>' + esc(t.detalle) +
        '<br><span class="suave">Pasaje ' + esc(t.precio) + '</span>');
      puntos = puntos.concat(t.trazo);
    });
    if (ajustar && puntos.length) mapa.fitBounds(puntos, { padding: [40, 40], maxZoom: 15 });
  };

  // Paradas: fija = círculo, provisional = rombo punteado ámbar, suspendida = gris tachada.
  var capaParadas = L.layerGroup().addTo(mapa);
  window.paradas = function (lista) {
    capaParadas.clearLayers();
    lista.forEach(function (p) {
      var m = L.marker([p.lat, p.lng], {
        pane: 'paradas',
        icon: L.divIcon({ className: '', iconSize: [16, 16], html: '<div class="parada ' + p.estilo + '"></div>' }),
        keyboard: false
      }).addTo(capaParadas);
      m.bindPopup('<b>' + esc(p.nombre) + '</b><br><span class="' + (p.estilo === 'fija' ? 'suave' : 'alerta') + '">' + esc(p.etiqueta) + '</span>' +
        (p.motivo ? '<br>' + esc(p.motivo) : '') +
        (p.hasta ? '<br><span class="suave">' + esc(p.hasta) + '</span>' : ''));
    });
  };

  var marcadores = {};
  var datos = {};
  var miUnidad = null;
  var resaltada = null;
  var colorFijo = null;
  var yo = null;

  function colorDe(nombre) {
    if (colorFijo) return colorFijo;
    var h = 0;
    for (var i = 0; i < nombre.length; i++) h = (h * 31 + nombre.charCodeAt(i)) >>> 0;
    return COLORES[h % COLORES.length];
  }
  function haceCuanto(iso) {
    var s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
    if (s < 60) return 'hace ' + s + ' s';
    return 'hace ' + Math.round(s / 60) + ' min';
  }
  function icono(u) {
    var mia = u.unidadCodigo === miUnidad;
    var marcada = u.unidadCodigo === resaltada;
    return L.divIcon({
      className: '', iconSize: null,
      html: '<div class="unidad' + (mia ? ' mia' : '') + (marcada ? ' resaltada' : '') + '">' +
            '<div class="bus" style="background:' + colorDe(u.lineaNombre) + '">' + BUS + '</div>' +
            '<div class="etiqueta"><b>' + (mia ? 'Tu unidad' : esc(u.placa)) + '</b>' + esc(u.lineaNombre) + '</div></div>'
    });
  }
  function detalle(u) {
    return '<b>' + esc(u.placa) + '</b><br>' + esc(u.lineaNombre) +
           '<br><span class="suave">Unidad ' + u.unidadCodigo + ' · ' + haceCuanto(u.actualizadoEn) + '</span>';
  }

  // Desliza el marcador en 1 s en vez de saltar a la nueva posición.
  function mover(m, destino) {
    var origen = m.getLatLng();
    if (origen.lat === destino[0] && origen.lng === destino[1]) return;
    var inicio = performance.now();
    if (m._anim) cancelAnimationFrame(m._anim);
    function paso(t) {
      var k = Math.min(1, (t - inicio) / 1000);
      k = k * (2 - k);
      m.setLatLng([origen.lat + (destino[0] - origen.lat) * k, origen.lng + (destino[1] - origen.lng) * k]);
      if (k < 1) m._anim = requestAnimationFrame(paso);
    }
    m._anim = requestAnimationFrame(paso);
  }

  function zIndice(codigo) { return codigo === resaltada ? 1500 : codigo === miUnidad ? 1000 : 0; }

  window.actualizar = function (unidades, ajustar, codigoMiUnidad, color) {
    var cambioMia = codigoMiUnidad !== miUnidad || color !== colorFijo;
    miUnidad = codigoMiUnidad;
    colorFijo = color;
    var vivas = {};
    unidades.forEach(function (u) {
      vivas[u.unidadCodigo] = true;
      var previo = datos[u.unidadCodigo];
      datos[u.unidadCodigo] = u;
      var m = marcadores[u.unidadCodigo];
      if (m) {
        mover(m, [u.lat, u.lng]);
        if (cambioMia || !previo || previo.placa !== u.placa || previo.lineaNombre !== u.lineaNombre) m.setIcon(icono(u));
        if (cambioMia) m.setZIndexOffset(zIndice(u.unidadCodigo));
        m.setPopupContent(detalle(u));
      } else {
        m = L.marker([u.lat, u.lng], { icon: icono(u), zIndexOffset: zIndice(u.unidadCodigo) }).addTo(mapa);
        m.bindPopup(detalle(u));
        m.on('click', function () { avisar({ tipo: 'unidad', codigo: u.unidadCodigo }); });
        // El "hace cuánto" se calcula al abrir, no cuando llegó el dato.
        m.on('popupopen', function () { m.setPopupContent(detalle(datos[u.unidadCodigo])); });
        marcadores[u.unidadCodigo] = m;
      }
    });
    Object.keys(marcadores).forEach(function (k) {
      if (!vivas[k]) { mapa.removeLayer(marcadores[k]); delete marcadores[k]; delete datos[k]; }
    });
    if (ajustar && unidades.length) {
      mapa.fitBounds(unidades.map(function (u) { return [u.lat, u.lng]; }), { padding: [60, 60], maxZoom: 15 });
    }
  };

  // Unidad tocada: otro color, encima de las demás y, si se pide, centrada.
  window.resaltar = function (codigo, centrar) {
    var anterior = resaltada;
    resaltada = codigo;
    [anterior, codigo].forEach(function (c) {
      var m = c === null ? null : marcadores[c];
      if (m && datos[c]) { m.setIcon(icono(datos[c])); m.setZIndexOffset(zIndice(c)); }
    });
    var m = codigo === null ? null : marcadores[codigo];
    if (centrar && m) mapa.setView(m.getLatLng(), Math.max(mapa.getZoom(), 15));
  };

  // Pin para elegir un punto: con el modo activo, tocar el mapa lo pone y se puede arrastrar.
  // Se mueve en el acto y avisa a la app, que puede devolverlo por window.punto.
  var pin = null;
  var eligiendo = false;
  function ponerPin(lat, lng) {
    if (pin) { pin.setLatLng([lat, lng]); return; }
    pin = L.marker([lat, lng], {
      draggable: eligiendo,
      autoPan: true,
      zIndexOffset: 3000,
      icon: L.divIcon({ className: '', iconSize: [34, 34], iconAnchor: [17, 40], html: '<div class="pin"></div>' })
    }).addTo(mapa);
    pin.on('dragend', function () { var p = pin.getLatLng(); avisar({ tipo: 'punto', lat: p.lat, lng: p.lng }); });
  }
  window.modoPunto = function (activo) {
    eligiendo = activo;
    if (pin && pin.dragging) activo ? pin.dragging.enable() : pin.dragging.disable();
  };
  mapa.on('click', function (e) {
    if (!eligiendo) return;
    ponerPin(e.latlng.lat, e.latlng.lng);
    avisar({ tipo: 'punto', lat: e.latlng.lat, lng: e.latlng.lng });
  });
  window.punto = function (lat, lng) {
    if (lat === null) { if (pin) { mapa.removeLayer(pin); pin = null; } return; }
    ponerPin(lat, lng);
  };
  window.centrarEnPunto = function () { if (pin) mapa.setView(pin.getLatLng(), 16); };

  window.miUbicacion = function (lat, lng) {
    if (yo) { mover(yo, [lat, lng]); return; }
    yo = L.marker([lat, lng], { icon: L.divIcon({ className: '', iconSize: [18, 18], html: '<div class="yo"></div>' }), zIndexOffset: 2000, interactive: false }).addTo(mapa);
  };
  window.centrar = function () { mapa.setView(centro, 14); };
  window.centrarEnMi = function () { if (yo) mapa.setView(yo.getLatLng(), 16); };
  window.centrarEnMiUnidad = function () {
    var m = marcadores[miUnidad];
    if (m) { mapa.setView(m.getLatLng(), 16); m.openPopup(); }
  };
  avisar({ tipo: 'listo' });
</script>
</body>
</html>`;

const styles = StyleSheet.create({
  contenedor: { flex: 1, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.primarioClaro },
  web: { flex: 1, backgroundColor: colors.fondo },
  botones: { position: "absolute", right: 12, bottom: 12, gap: 10 },
  boton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.blanco,
    alignItems: "center",
    justifyContent: "center",
    ...sombra,
  },
});
