import { useState } from "react";
import { View } from "react-native";
import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { CampoTexto } from "@componentes/atoms/CampoTexto";
import { Tarjeta } from "@componentes/atoms/Tarjeta";
import { BannerAviso } from "@componentes/molecules/BannerAviso";
import { FilaLista } from "@componentes/molecules/FilaLista";
import { MapaUnidades, mapaDisponible } from "@componentes/organisms/MapaUnidades";
import { useMiUbicacion } from "@hooks/useMiUbicacion";
import { useParadasProvisionales } from "@hooks/useParadasProvisionales";
import { useTurno } from "@hooks/useTurno";
import { colors } from "@nucleo/theme";
import type { Parada } from "@nucleo/types/lineas";
import type { Punto } from "@nucleo/types/mapa";
import { horaCorta, SelectorHoras, styles, textoSentido, trazoDe } from "./comun";

/**
 * Paradas del tramo y sentido del turno (§13 chofer 3): «Poner parada provisional» y «Hoy no paro aquí».
 * Editar el recorrido y las fijas (`editarParadas`) queda fuera de esta etapa.
 */
export function Paradas() {
  const p = useParadasProvisionales();
  const [poniendo, setPoniendo] = useState(false);
  const turno = useTurno().estado?.turno;
  if (!turno || !p.tramo || !p.recorrido) return null;

  return (
    <View style={styles.seccion}>
      <AppText variant="subtitulo">Paradas {textoSentido(p.tramo, turno.sentido)}</AppText>
      {p.error && <AppText style={styles.error}>{p.error}</AppText>}

      {poniendo ? (
        <NuevaParada onListo={() => setPoniendo(false)} />
      ) : (
        <Boton titulo="Poner parada provisional" icono="add-circle-outline" onPress={() => setPoniendo(true)} />
      )}

      {p.provisionales.length > 0 && (
        <Tarjeta>
          {p.provisionales.map((parada) => (
            <View key={parada.id} style={estilos.parada}>
              <FilaLista
                icono="flag-outline"
                colorIcono={colors.aviso}
                fondoIcono={colors.avisoClaro}
                titulo={parada.nombre}
                subtitulo={parada.provisional?.motivo}
                valor="Provisional"
                detalleValor={parada.provisional ? `hasta las ${horaCorta(parada.provisional.hasta)}` : undefined}
              />
              {p.esPropia(parada) && (
                <Boton titulo="Quitar" secundario icono="trash-outline" cargando={p.ocupado === parada.id} onPress={() => void p.quitar(parada.id)} />
              )}
            </View>
          ))}
        </Tarjeta>
      )}

      {p.fijas.length > 0 && (
        <Tarjeta>
          {p.fijas.map((parada) => (
            <ParadaFija key={parada.id} parada={parada} />
          ))}
        </Tarjeta>
      )}
    </View>
  );
}

function ParadaFija({ parada }: { parada: Parada }) {
  const p = useParadasProvisionales();
  const [abierta, setAbierta] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [horas, setHoras] = useState(2);
  const ocupado = p.ocupado === parada.id;

  return (
    <View style={estilos.parada}>
      <FilaLista
        icono={parada.suspendida ? "close-circle-outline" : "location-outline"}
        colorIcono={parada.suspendida ? colors.error : undefined}
        titulo={parada.nombre}
        subtitulo={parada.suspendida ? `Hoy no se para: ${parada.suspendida.motivo}` : "Parada fija"}
        valor={parada.suspendida ? `hasta las ${horaCorta(parada.suspendida.hasta)}` : ""}
      />
      {p.error && <AppText style={styles.error}>{p.error}</AppText>}
      {parada.suspendida ? (
        <Boton titulo="Volver a parar aquí" secundario icono="refresh" cargando={ocupado} onPress={() => void p.reanudar(parada.id)} />
      ) : abierta ? (
        <>
          <CampoTexto placeholder="Motivo (p. ej. obras en la vía)" value={motivo} onChangeText={setMotivo} />
          <SelectorHoras valor={horas} onChange={setHoras} />
          <Boton
            titulo="Hoy no paro aquí"
            icono="close-circle-outline"
            deshabilitado={!motivo.trim()}
            cargando={ocupado}
            onPress={() => void p.suspender(parada.id, motivo.trim(), horas).then((ok) => ok && setAbierta(false))}
          />
          <Boton titulo="Cancelar" secundario onPress={() => setAbierta(false)} />
        </>
      ) : (
        <Boton titulo="Hoy no paro aquí" secundario icono="close-circle-outline" onPress={() => setAbierta(true)} />
      )}
    </View>
  );
}

/** Pin en el mapa (o la ubicación del teléfono), nombre, motivo y horas. El backend la ubica en el recorrido. */
function NuevaParada({ onListo }: { onListo: () => void }) {
  const p = useParadasProvisionales();
  const linea = useTurno().linea;
  const miUbicacion = useMiUbicacion();
  const [punto, setPunto] = useState<Punto | null>(null);
  const [nombre, setNombre] = useState("");
  const [motivo, setMotivo] = useState("");
  const [horas, setHoras] = useState(4);
  if (!p.tramo || !p.recorrido) return null;
  const listo = punto && nombre.trim() && motivo.trim();

  return (
    <Tarjeta style={estilos.formulario}>
      <AppText variant="etiqueta">
        {mapaDisponible ? "Toca el mapa donde vas a parar (puedes arrastrar el pin)." : "Usa tu ubicación actual como punto de la parada."}
      </AppText>
      {mapaDisponible && (
        <View style={styles.mapa}>
          <MapaUnidades
            unidades={[]}
            trazos={trazoDe(linea?.nombre ?? "", p.tramo, p.recorrido)}
            paradas={p.recorrido.paradas}
            enfoque={`parada-${p.tramo.codigo}-${p.recorrido.sentido}`}
            miUbicacion={miUbicacion}
            punto={punto}
            onElegirPunto={setPunto}
          />
        </View>
      )}
      <Boton
        titulo="Usar mi ubicación"
        secundario
        icono="locate"
        deshabilitado={!miUbicacion}
        onPress={() => miUbicacion && setPunto(miUbicacion)}
      />
      {punto && <AppText variant="etiqueta">Punto: {punto.lat.toFixed(5)}, {punto.lng.toFixed(5)}</AppText>}
      <CampoTexto placeholder="Nombre (p. ej. Frente a la panadería)" value={nombre} onChangeText={setNombre} />
      <CampoTexto placeholder="Motivo (p. ej. Accidente en la Av. Las Américas)" value={motivo} onChangeText={setMotivo} />
      <SelectorHoras valor={horas} onChange={setHoras} />
      {!mapaDisponible && !miUbicacion && (
        <BannerAviso tono="aviso" titulo="Sin ubicación" mensaje="Activa el GPS para poner la parada donde estás." />
      )}
      {p.error && <AppText style={styles.error}>{p.error}</AppText>}
      <Boton
        titulo="Poner parada"
        icono="flag"
        deshabilitado={!listo}
        cargando={p.ocupado === "nueva"}
        onPress={() =>
          punto &&
          void p.poner({ nombre: nombre.trim(), motivo: motivo.trim(), horas, lat: punto.lat, lng: punto.lng }).then((ok) => ok && onListo())
        }
      />
      <Boton titulo="Cancelar" secundario onPress={onListo} />
    </Tarjeta>
  );
}

const estilos = {
  parada: { gap: 8, paddingVertical: 6 },
  formulario: { gap: 12, padding: 12 },
} as const;
