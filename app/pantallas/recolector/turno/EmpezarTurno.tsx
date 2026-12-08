import { useEffect, useState } from "react";
import { View } from "react-native";
import { AppText } from "@componentes/atoms/AppText";
import { Boton } from "@componentes/atoms/Boton";
import { Chip } from "@componentes/atoms/Chip";
import { BannerAviso } from "@componentes/molecules/BannerAviso";
import { EstadoCargando } from "@componentes/molecules/EstadoVacio";
import { Segmentado } from "@componentes/molecules/Segmentado";
import { useTurno } from "@hooks/useTurno";
import type { Sentido } from "@nucleo/types/lineas";
import { styles, TarjetaUnidad, textoSentido } from "./comun";

/** «Empezar turno» (§13 chofer 1): la unidad ya viene asignada; elige el tramo de su línea y el sentido. */
export function EmpezarTurno() {
  const t = useTurno();
  const unidad = t.estado?.unidad;
  const tramos = t.linea?.tramos ?? [];
  const [tramoCodigo, setTramoCodigo] = useState<number | null>(null);
  const [sentido, setSentido] = useState<Sentido>("ida");
  const tramo = tramos.find((x) => x.codigo === tramoCodigo) ?? null;

  // Con un solo tramo no hay nada que elegir.
  useEffect(() => {
    if (tramoCodigo == null && tramos.length === 1) setTramoCodigo(tramos[0].codigo);
  }, [tramos, tramoCodigo]);

  if (!unidad) return null;

  return (
    <>
      {t.motivoCierre && <BannerAviso tono="aviso" icono="alert-circle-outline" titulo="Tu turno se cerró" mensaje={t.motivoCierre} />}

      <TarjetaUnidad unidad={unidad} lineaNombre={t.linea?.nombre} />

      <View style={styles.seccion}>
        <AppText variant="etiqueta">Tramo que vas a hacer</AppText>
        {t.linea ? (
          <View style={styles.fila}>
            {tramos.map((x) => (
              <Chip key={x.codigo} texto={x.nombre} activo={x.codigo === tramoCodigo} onPress={() => setTramoCodigo(x.codigo)} />
            ))}
          </View>
        ) : t.errorLinea ? (
          <>
            <AppText style={styles.error}>{t.errorLinea}</AppText>
            <Boton titulo="Reintentar" secundario icono="refresh" onPress={() => void t.recargarLinea()} />
          </>
        ) : (
          <EstadoCargando />
        )}
      </View>

      <View style={styles.seccion}>
        <AppText variant="etiqueta">Sentido</AppText>
        <Segmentado
          opciones={[
            { valor: "ida", texto: textoSentido(tramo, "ida") },
            { valor: "vuelta", texto: textoSentido(tramo, "vuelta") },
          ]}
          valor={sentido}
          onChange={setSentido}
        />
      </View>

      {t.error && <AppText style={styles.error}>{t.error}</AppText>}

      <Boton
        titulo="Empezar turno"
        icono="play"
        deshabilitado={tramoCodigo == null}
        cargando={t.ocupado || t.activando}
        onPress={() => tramoCodigo != null && void t.empezar(tramoCodigo, sentido)}
      />
      <AppText variant="etiqueta">
        Al empezar, tu unidad aparece en el mapa y la app envía tu ubicación cada 30 s, también con el teléfono bloqueado.
      </AppText>
    </>
  );
}
