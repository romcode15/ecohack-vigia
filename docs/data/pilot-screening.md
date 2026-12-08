# Revisión inicial de cuenca y meteorología

**Fecha:** 6 de diciembre de 2026. **Estado:** selección preliminar, sin índices reales calculados.

La provincia sigue siendo el ámbito final. La primera cuenca se elige para integrar el recorrido completo antes de escalar.

## Candidato principal: río Damas, Alluriquín

La noticia de [Primicias publicada el 11 de marzo de 2025](https://www.primicias.ec/sociedad/lluvias-santo-domingo-rio-damas-alluriquin-agua-potable-91496/) describe un desbordamiento del río Damas el día anterior. Su referencia a una emergencia reportada después de las 21:00 no acredita la hora exacta de inicio.

Se localizaron referencias territoriales en el [PDOT parroquial](https://www.alluriquin.gob.ec/wp-content/uploads/2025/06/PDOT-RESOLUCIONES-ALLURIQUIN-signed-4.pdf) y una [publicación académica sobre la microcuenca](https://repositorio.ute.edu.ec/entities/publication/065ae8cf-8237-4654-b0c0-6ce16ebdaff5). La lectura completa y el contraste geográfico de esas referencias siguen pendientes; no se adoptaron sus límites o coordenadas como una delimitación verificada.

El [informe provincial del 19 de marzo de 2025](https://www.gestionderiesgos.gob.ec/wp-content/uploads/2025/03/Sitrep-Nro.3-Epoca-Lluviosa-SDT-19032025-rv1.pdf) incluye información del sistema de monitoreo Damas y un caso de deslizamiento en Los Libres. La lectura de texto no permite afirmar que ese deslizamiento pertenezca a la cuenca elegida ni que sea superficial. La revisión visual no pudo completarse mediante el acceso disponible y permanece pendiente.

El registro de candidatos está en [candidates.json](../../data/pilot/candidates.json); los sucesos están en [episodes.screening.json](../../data/validation/episodes.screening.json). Ninguno fue admitido todavía como referencia de evaluación.

## Alternativa: río Tanty

Se localizó una [publicación institucional de EPMAPA-SD](https://epmapasd.gob.ec/?p=484) sobre un desbordamiento el 23 de febrero de 2025. Su acceso directo y revisión completa siguen pendientes. Se conserva como alternativa sin asignarle una geometría ni una hora de ocurrencia inventadas.

## Prueba real de Open-Meteo

Se hicieron consultas al punto exploratorio (-0.3235, -78.9977), próximo a Alluriquín, usando el identificador de modelo ecmwf_ifs y precipitación horaria en UTC.

La [captura conservada](../../data/evidence/open-meteo/2026-12-06T22-40-41-364Z/summary.json) se obtuvo el 6 de diciembre de 2026 a las 22:40 UTC, 17:40 de Ecuador continental.

| Consulta | Respuesta | Muestras | Nulos | Ventanas comprobadas |
| --- | --- | --- | --- | --- |
| Operativa con historia reciente | HTTP 200 | 121 | 0 | Antecedentes de 24/72 h y futuras de 6/24 h |
| Ejecución del 9 de marzo de 2025 a las 12:00 UTC | HTTP 200 | 72 | 1 | Futuras de 6/24 h desde el 10 de marzo a las 12:00 UTC |
| Serie histórica del 6 al 10 de marzo de 2025 | HTTP 200 | 120 | 0 | Antecedentes de 24/72 h hasta el 10 de marzo a las 12:00 UTC |

La hora nula de la ejecución archivada es el 9 de marzo a las 12:00 UTC. Queda fuera de las ventanas elegidas para esta prueba; el código devuelve total nulo si un hueco cae dentro de una ventana.

La coordenada meteorológica devuelta fue (-0.2460457, -79.039825), aproximadamente **9,80 km** del punto solicitado. El resultado representa esa celda del producto meteorológico; no una estación en el punto ni una medición por hexágono.

La selección de celda y la resolución necesitan evaluación para la cuenca completa. No se ha comparado el selector predeterminado con otras opciones ni demostrado exactitud para tormentas locales.

### Qué acredita esta prueba

- Acceso programático a tres productos solicitados.
- Arrays alineados, unidades en mm y tiempos horarios UTC.
- Ventanas completas en los instantes técnicos indicados.
- Captura de URL, fecha, coordenadas devueltas y hash de cada respuesta.
- Reproducción local de los acumulados sin rellenar huecos con cero.

### Pendientes registrados en la prueba meteorológica inicial

- Cobertura meteorológica de toda la cuenca y aportes fuera del límite provincial.
- Vigencia y disponibilidad de cada entrada en el instante histórico real.
- Comprobar que la ejecución elegida sea la que habría estado disponible operativamente.
- Versiones físicas del modelo entre 2025 y 2026: compartir identificador de producto no prueba que no hayan cambiado.
- Verificación con estaciones; ninguna está seleccionada todavía.
- Delimitación y procesamiento hidrológico del DEM. El acceso y lectura de dos teselas se comprobaron en H04A, según la actualización siguiente.
- Drenaje, HAND, su calidad y tiempo real de procesamiento.
- Inventario de ambos fenómenos y separación de ajuste y prueba.

La serie antecedente histórica es ensamblada; no se presenta como observación de estación ni como prueba automática de disponibilidad histórica. La variable precipitation es precipitación total del modelo. La selección de la componente de lluvia que usará el motor debe quedar documentada.

## Convención temporal

Según la [documentación de Open-Meteo](https://open-meteo.com/en/docs), precipitation suma la hora precedente. Para un intervalo se toman etiquetas de fin de hora posteriores al inicio y hasta el final inclusive.

El ayudante actual exige ventanas alineadas a horas completas. No interpola intervalos parciales ni justifica por sí solo la ejecución a cualquier minuto. La política temporal del motor sigue pendiente.

## Reproducir sin nuevas consultas

~~~powershell
npm.cmd run validate:evidence
~~~

Comprueba hashes y vuelve a calcular las ventanas de la captura conservada.

## Criterio para cerrar la selección

El candidato Damas pasa a selección definitiva solo después de verificar salida, límite aportante, acceso al DEM, conectividad y cobertura. Si no supera esos controles, se documenta el motivo y se revisa la alternativa.

La primera integración no se presenta como validación provincial ni como prueba de capacidad predictiva.

## Actualización H04A: backend y DEM exploratorio

Se preparó el [backend FastAPI](../../apps/api/README.md), que importó las tres capturas anteriores y obtuvo una [captura actual adicional](../../data/evidence/backend-weather/weather-78d93b144676d96b370af2b1/capture.json). Los datos se conservan con sus fechas, naturaleza y respuesta cruda. Aún falta acreditar emisión y disponibilidad operativa antes de alimentar un índice.

La [prueba del terreno](../../data/evidence/terrain/2026-12-06T23-49-05Z-dem-access.json) descargó dos teselas del [Copernicus GLO-30](https://registry.opendata.aws/copernicus-dem/), S01/W080 y S01/W079. La [envolvente exploratoria](../../data/pilot/terrain-screening.json) cruza el límite entre ambas. Se verificaron hashes, CRS y lectura de 264.384 píxeles en los recortes, sin faltantes según sus máscaras. Esto no comprueba calidad hidrológica, presencia de quebradas pequeñas ni cobertura completa de la cuenca.

La envolvente no se adopta como cuenca, y el ancla no se adopta como salida. Drenaje, HAND y pendiente todavía no se calcularon. Las consultas de cauces de nombre Damas/Toachi no entregaron datos utilizables: se registró 406 en la instancia principal y contenido no JSON en la alternativa; [el intento conservado](../../data/evidence/drainage/2026-12-06T23-55-02.014288Z/attempt.json) queda como evidencia de esta limitación.

## Actualización H03A · Delimitación exploratoria

Una captura posterior de cauces incluye el tramo sin nombre que une el Damas con el Toachi. Se comprobó esa continuidad por nodos y se derivó una cuenca de 49,29 km² para una sección aguas arriba de la confluencia. El primer recorte del terreno omitía parte de la cuenca. La comparación entre dos recortes más amplios superó el criterio de estabilidad. Quedan la revisión local de la salida, la cobertura meteorológica y la selección definitiva del piloto. [Entrega, comandos y evidencia](../project/milestones/H03A-terreno-damas.md)
