# Publicación del dataset compartido

Fecha: 9 de diciembre de 2026. Base: `b76118f`; rama `feat/dataset-compartido`.

El líder solicitó conservar en Git los datos locales relevantes y permitir aportes de otros integrantes. La política anterior dejaba las ejecuciones nuevas locales hasta seleccionarlas; no significaba que las 80 rutas fueran copias o datos descartables.

## Inventario publicado

Las 80 rutas iniciales contienen 6 archivos de metadatos/entradas meteorológicas, 70 archivos de siete ejecuciones, 1 comprobación de integración y 3 revisiones técnicas. Se añaden las 12 respuestas originales de las tres capturas, antes ignoradas, para no publicar entradas procesadas sin sus originales.

Se incorporan además al índice del dataset las dos ejecuciones de referencia que ya estaban versionadas. Hay 9 ejecuciones conservadas y 5 muestras distintas por contenido. Las cuatro repeticiones son:

| Ejecución repetida | Ejecución representativa |
| --- | --- |
| `20261209T151144850413Z` | `20261209T011036980836Z` |
| `20261209T151145025574Z` | `20261209T011300048329Z` |
| `20261209T151154408902Z` | `20261209T032358831810Z` |
| `20261209T151200566205Z` | `20261209T142400584660Z` |

Se conservan los siete originales de ejecución, incluidas esas repeticiones, como evidencia. Las tablas agrupan por entrada/diseño/terreno/contenido de capas; no añaden filas por cambiar solamente el ID u hora del cálculo. No son cinco episodios independientes de evaluación.

## Resultado y continuación

El [dataset](../../../data/datasets/pilot/README.md) contiene 1560 filas de resultados y 80 de lluvia, con índice, versión, procedencia y aportes separados por ejecución. Se construye sin base de datos ni descargas. Los faltantes siguen `null` y la lluvia conserva su naturaleza de modelo; no se publican reportes, credenciales ni etiquetas de incidentes.

`dataset:add` verifica un aporte y actualiza las tablas locales; `dataset:build` las regenera después de integrar aportes paralelos. `dataset:check -- --tracked` exige originales versionados y tablas vigentes. GitHub Actions ejecuta comprobaciones en PR/dev, sin publicar automáticamente archivos ajenos ni escribir commits. El flujo completo está en el README del dataset.

Las pruebas específicas cubren repetición, reejecución con otro ID/fecha, originales alterados o ausentes, tablas manipuladas y rutas fuera del conjunto público. La integridad no demuestra precisión científica. Los rásteres completos y la base local siguen fuera de Git; el cálculo completo del terreno requiere el procedimiento existente.

H08/H10 siguen pendientes de aceptación física; H09 conserva su cierre local. Esta publicación no cambia índices, umbrales, pantallas ni el modo exploratorio del motor.
