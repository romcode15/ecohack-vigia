# Contrato GeoJSON de celdas preventivas v0.1.1

**Estado:** primera versión de integración, comprobable mediante JSON Schema y validación semántica. No está congelada para una evaluación científica.

## Unidad de respuesta

Cada FeatureCollection corresponde a **una amenaza, un horizonte y una instantánea**. La app solicita las cuatro combinaciones cuando necesita la ficha completa.

| Parámetro | Valores |
| --- | --- |
| hazard | flood / landslide |
| horizon_hours | 6 / 24 |

La ruta de desarrollo es GET /api/v1/risk-cells. Los dos parámetros son obligatorios, sin duplicados. La ruta es una propuesta de integración; el futuro backend puede implementarla sin utilizar Node.js.

## Geometría

- GeoJSON según [RFC 7946](https://www.rfc-editor.org/rfc/rfc7946).
- Coordenadas en orden **longitud, latitud**, en grados WGS84.
- Una Feature por celda H3, con su identificador en id.
- Polygon con un anillo exterior cerrado y sin agujeros.
- Misma resolución H3 dentro de la colección.
- No se admiten geometrías intercambiadas entre identificadores.

La validación geográfica corresponde a este contrato de celdas H3 en el piloto. No pretende validar cualquier GeoJSON del mundo, ni delimita por sí sola una cuenca.

## Metadatos de la colección

| Campo | Significado |
| --- | --- |
| schema_version | Versión del contrato; actualmente 0.1.1; se admite 0.1.0 |
| run_id | Identificador de la instantánea |
| execution_mode | demo, operational o historical_replay |
| notice | Texto público de contexto; DEMOSTRACIÓN es obligatorio en modo demo |
| hazard / horizon_hours | Combinación representada |
| reference_time | Instante al que corresponde la evaluación |
| generated_at | Momento en que se generó la colección |
| forecast_window | Inicio y fin del periodo evaluado; su duración debe coincidir con el horizonte |
| h3_resolution | Resolución geográfica utilizada |
| model_version | Versión del procedimiento productor |
| parameters.version | Versión de los parámetros |
| parameters.provisional | Indica si los parámetros se presentan como provisionales |
| sources | Catálogo de fuentes utilizadas |

La ventana de pronóstico y la vigencia de una estimación **son conceptos distintos**. Un cálculo para las próximas 24 horas puede necesitar una actualización mucho antes de que terminen esas 24 horas.

Todas las fechas incluyen zona horaria. Se recomienda emitir UTC con Z y convertir solo para mostrar.

En una reconstrucción, reference_time y la vigencia pertenecen al reloj histórico; calculated_at, generated_at y retrieved_at registran la ejecución actual. No se retrocede artificialmente la fecha del cálculo para simular que el programa existía entonces. La emisión de un pronóstico debe preceder a la referencia histórica, y su disponibilidad real entonces requiere comprobación adicional.

Los escenarios hipotéticos tendrán un contrato propio o una ampliación explícita. Esta versión no representa escenarios con un parámetro de lluvia suelto.

## Fuentes

Cada fuente tiene id, provider, nature, uri, retrieved_at e issued_at.

Tipos: synthetic, station_observation, satellite_estimate, reanalysis, forecast, archived_forecast, terrain_model y vector_dataset.

La URI puede ser nula para una fuente sintética. La fecha de emisión puede ser nula si no aplica; para pronósticos se exige una emisión conocida y no posterior a reference_time.

La recepción actual de un archivo histórico no equivale a la disponibilidad histórica del producto. El protocolo debe comprobar también latencia y qué ejecución estaba disponible entonces.

Una fuente synthetic no puede publicarse como operational o historical_replay. Esto comprueba consistencia de las etiquetas; no certifica que un productor haya declarado honestamente la naturaleza del dato.

## Propiedades de cada celda

| Campo | Contenido |
| --- | --- |
| label | Nombre público de la celda; no es el nombre personal de una favorita |
| subscription_cell | Opcional: identificador H3 de una celda antecesora más amplia, para guardar favoritas |
| index | Número entre 0 y 100, o null cuando falta estimación |
| level | low, moderate, high o unknown |
| quality.status | complete, partial o unavailable |
| quality.valid_area_fraction | Fracción de superficie de la celda con estimación utilizable |
| quality.reason_codes | Causas de calidad o falta de estimación |
| calculated_at | Instante del cálculo actual; null si no existe uno utilizable |
| valid_from / valid_until | Intervalo de vigencia; límite final exclusivo |
| source_ids | Referencias al catálogo de fuentes |
| hydrology | Atribución fluvial, o null |
| last_known | Estimación anterior vencida, solo como contexto separado |

Representación:

| Estado | Índice | Calidad | Color |
| --- | --- | --- | --- |
| low | Numérico | Completa o parcial | Verde |
| moderate | Numérico | Completa o parcial | Amarillo |
| high | Numérico | Completa o parcial | Rojo |
| unknown | null | No disponible | Gris |

La calidad parcial es independiente del nivel: una parte evaluada puede ser roja mientras el resto siga sin estimación. Debe marcarse como parcial; no se interpreta como que toda la celda es roja.

Una fracción de superficie no es una probabilidad ni una medida de confianza. Su cálculo real queda pendiente del procesamiento geográfico.

## Reglas importantes

1. Gris no se representa mediante índice cero.
2. Una celda sin estimación incluye una causa; no conserva un nivel bajo actual.
3. Completa exige fracción 1; parcial exige una fracción estrictamente entre 0 y 1; no disponible exige 0.
4. Una limitación esencial sin resolver no produce un nivel actual.
5. La parte evaluada de inundación identifica sus tramos y cuencas aportantes completas.
6. Deslizamiento no atribuye su resultado a un tramo fluvial.
7. last_known nunca sustituye al nivel actual ni permite comunicar un descenso.
8. Las fuentes y celdas no se repiten; todas las referencias deben existir.
9. La validación no asigna niveles a partir del índice: esos cortes pertenecen al motor y a la versión de parámetros, todavía pendientes.
10. El contrato no autoriza notificaciones. Los destinatarios y disparadores se comprobarán en el backend operativo.

## Reloj y datos vencidos

validateRiskCells comprueba por defecto la instantánea en reference_time. Esto hace reproducibles los ejemplos y reconstrucciones.

Para comprobar utilización en el presente, el consumidor debe pasar explícitamente su reloj UTC de servidor mediante asOf. El cliente debe degradar la visualización al vencer; displayLevel es una ayuda de presentación que conserva intacto el registro anterior.

No se utiliza la hora de descarga HTTP como nueva hora del cálculo.

## Ejemplos incluidos

Los cuatro archivos contienen seis celdas: bajo, intermedio, alto, falta de cobertura, lluvia vencida con contexto anterior y cobertura parcial.

Las geometrías H3 se sitúan alrededor de un ancla aproximada de Alluriquín. **No son un límite de cuenca ni un mapa real de susceptibilidad.** Índices, calidad, tramos, cuencas y fuentes se inventaron para probar la interfaz.

La resolución 8 pertenece al ejemplo y no fija la resolución provincial.

## Ampliación v0.1.1: favoritas

Se incorpora `properties.subscription_cell` como dato opcional. El productor calcula y valida la relación H3: debe ser un antecesor de la celda de cálculo, con una resolución menor. No basta con que ambas cadenas tengan aspecto de identificadores H3.

Los ejemplos usan cálculo en resolución 8 y favoritas en resolución 7. Son valores provisionales de integración. Guardar una favorita no implica una suscripción activa ni seguimiento de una persona. El nombre que le dé el usuario permanece en almacenamiento local.

Sin ese campo, el mapa sigue funcionando y la app deshabilita guardar esa celda como favorita. La app acepta documentos v0.1.0 sin este campo. Los clientes anteriores que validen con su esquema estricto deben actualizar el contrato antes de recibir la ampliación.

Un conjunto de seis celdas de ejemplo no cubre todos los hijos de una favorita. La app resume únicamente las celdas cargadas y lo etiqueta como muestra parcial; no infiere cobertura completa por contar sus elementos.

## Verificación

El esquema usa [JSON Schema 2020-12](https://json-schema.org/draft/2020-12). El validador añade comprobaciones de tiempo, referencias y geometría que no cubre por sí solo el esquema.

Las pruebas no acreditan calidad del DEM, fuentes meteorológicas, calibración, exactitud del modelo ni recepción de notificaciones.
## Extensión 0.1.2

La naturaleza de fuente `captured_model_series` identifica la serie meteorológica conservada de H04B, cuya hora de emisión y disponibilidad histórica son desconocidas. El esquema admite esta naturaleza exclusivamente en documentos 0.1.2 de modo `historical_replay`. Los documentos anteriores siguen siendo válidos. El contrato conserva los requisitos de emisión de `forecast` y `archived_forecast`.
