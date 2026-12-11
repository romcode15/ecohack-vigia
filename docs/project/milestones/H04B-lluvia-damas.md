# H04B · Lluvia por área aportante y zona local

La primera ejecución territorial tiene referencia **7 de diciembre de 2026, 17:00 de Ecuador continental**. Para las 49,2858 km² de H03A, las medias ponderadas de precipitación del modelo fueron **6,83 mm** en las 24 horas antecedentes, **130,70 mm** en las 72 antecedentes, **0,27 mm** en las 6 siguientes y **16,35 mm** en las 24 siguientes. Son resultados de una captura fechada. La hora de emisión de las series permanece desconocida. [Dataset](../../../data/evidence/basin-weather/20261207T224525645332Z/inputs.json) · [Procedencia, horas de recuperación y hashes](../../../data/evidence/basin-weather/20261207T224525645332Z/capture.json)

## Qué representa la cuadrícula

Se asignó el centro de cada uno de los 54.762 píxeles válidos de 30 m a su hexágono H3 de resolución 8. Para los 78 hexágonos resultantes se consultó el centro con el modelo ECMWF IFS, precipitación horaria en mm, UTC, selección de la celda más cercana y sin ajuste por elevación. Open-Meteo devolvió cuatro centros diferentes. Se comprobó que las consultas repetidas a cada centro devolvieran la misma serie. Es una aproximación por centro de hexágono. En los bordes del piloto únicamente se contabiliza la parte cubierta por los píxeles del terreno. [Parámetros de la fuente](https://open-meteo.com/en/docs)

| Centro devuelto (latitud, longitud) | Superficie asignada | Peso en la cuenca |
| --- | ---: | ---: |
| −0,31634 / −78,96094 | 7,8399 km² | 15,91 % |
| −0,31634 / −79,03125 | 4,3956 km² | 8,92 % |
| −0,38664 / −78,95230 | 14,6799 km² | 29,79 % |
| −0,38664 / −79,02268 | 22,3704 km² | 45,39 % |

Para laderas se consulta `local_zones[H3].grid` y se leen las ventanas de ese centro en `grids`. Para ríos, cada elemento de `reaches` tiene geometría, sección de control, área, pesos, cobertura y acumulados. La sección se sitúa en el último píxel propio antes de la confluencia compartida o en la salida del piloto para el tramo final. El drenaje D8 determina los píxeles aguas arriba de cada sección. Sus áreas se contrastaron con el ráster original de acumulación. Las áreas de tramos sucesivos se superponen. Para la cuenca completa se usa `basin`.

Las ventanas incluyen la hora final y excluyen la inicial. Un dato horario faltante invalida el acumulado de ese centro y periodo. Si ese centro tiene peso en un tramo, el total del tramo pasa a nulo y se informa la fracción de superficie con datos completos. El 100 % de cobertura temporal de esta captura expresa disponibilidad de datos del modelo. La estimación tiene cuatro series espaciales para todo el piloto.

## Contraste territorial pendiente

El estudio local de 2023 identifica la unión Damas–Toachi en Alluriquín y registra **56 km²** de microcuenca en la tabla 95. La sección piloto está aguas arriba y su área difiere en **6,71 km²**. Queda por contrastar el polígono de referencia y la posición exacta de ambas secciones antes de explicar esa diferencia. [Estudio, tabla 95 y figuras 155–156](https://cityadapt.com/download/ecuador-modelamientos-y-metodologia-para-deslizamientos-e-inundaciones/?wpdmdl=10783)

Se muestreó cada tramo derivado cada 30 m y se registró la fracción de muestras a 90 m o menos de un cauce de la captura OSM de H03A. Seis tramos dieron cero coincidencias dentro de esa distancia. Sus identificadores de sección son 32318, 29518, 32540, 34819, 34600 y 29076. La métrica depende de la cobertura de OSM y de su ventana de descarga. Todos conservan el estado de revisión pendiente. Antes de publicar un índice en esos sectores corresponde revisar la cartografía y documentar la causa de cualquier estado gris.

## Reproducir desde la raíz

```powershell
npm.cmd run api:setup -- --group geo
npm.cmd run api:weather:basin -- --replay data/evidence/basin-weather/20261207T224525645332Z
npm.cmd run api:test:geo
```

La reproducción utiliza los lotes conservados, comprueba sus hashes, recalcula la correspondencia y compara el dataset completo con el guardado. Se incluyen copias verificables de los dos rásteres necesarios para quien retome el proyecto sin el directorio local de derivados. Para una captura nueva, ejecutar `npm.cmd run api:weather:basin` con internet. Cada intento usa su propia carpeta y el dataset terminado se identifica por `inputs.json`. El backend de riesgo sigue separado de estas capturas exploratorias.
