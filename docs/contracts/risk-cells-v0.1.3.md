# GeoJSON 0.1.3 · Captura operativa de modelo

Implementado en F1, 10 de diciembre de 2026. Extensión del [contrato inicial](risk-cells-v0.1.md); las versiones 0.1.0–0.1.2 continúan admitidas con sus significados anteriores. El esquema compartido es [risk-cells.schema.json](../../contracts/risk-cells.schema.json).

## Campos adicionales

0.1.3 requiere `execution_mode=operational`, parámetros provisionales y al menos una fuente `live_model_series`. No sirve para relabelar demo o reconstrucción. `metadata.operational_context` es obligatorio y solo se permite en esta versión:

| Campo | Valor o regla |
| --- | --- |
| `policy_version` | `live-hourly-v1` |
| `capture_started_at` | Comienzo de la captura en la hora de referencia |
| `capture_completed_at` | Máxima recuperación de los lotes; coincide con `retrieved_at` de la fuente viva |
| `valid_until` | Referencia + 1 h, independiente del horizonte 6/24 h |
| `issuance_known` | `false`; `issued_at` de la fuente viva debe ser `null` |
| `antecedent_kind` | `model_estimate`, nunca medición de estación por inferencia |
| `historical_availability` | `not_established`: la captura actual no acredita disponibilidad en una fecha pasada |

Referencia ≤ inicio ≤ recuperación ≤ generación < vencimiento. La referencia se alinea a horas completas. Celdas con estimación usan la referencia como inicio, el vencimiento común y la generación como fecha de cálculo; incluyen la fuente de lluvia reciente. Las celdas sin estimación conservan índice/fechas nulos y causa explícita de gris. Python, JavaScript y el guard de TypeScript aplican estas reglas.

El validador de archivo usa por defecto la referencia para permitir inspección reproducible. Servir una capa operativa exige además el reloj real: no puede estar vencida ni generada en el futuro. Una descarga no modifica fechas.

## Descriptor y rutas

`GET /api/v1/risk/current` devuelve `run`, `reference_time`, `valid_until`, `execution_mode`, `risk_cells_path` y `layers`. La colección `layers` contiene exactamente inundación/deslizamiento × 6/24 h, cada una con `hazard`, `horizon_hours` y `sha256`.

`risk_cells_path` tiene la forma `/api/v1/publications/{run}/risk-cells`. Se añaden únicamente `hazard` y `horizon_hours` a la consulta, sin duplicados. El run queda fijo aunque entre consultas se publique otro. El backend comprueba hash y metadatos contra el registro almacenado; el cliente comprueba que la capa corresponde al descriptor y a su selección. La [aceptación HTTP](../../scripts/check-f1-local.mjs) contrasta además los cuatro hashes descargados.

`GET /api/v1/risk-cells` sirve la misma publicación operativa vigente en PostgreSQL. Las instantáneas demo de SQLite mantienen su ruta para herramientas internas; no se usan como sustitución en canal público. Un run operativo no se sirve bajo `/api/v1/replays/{run}/risk-cells` ni se anuncia como `latest-replay`.

Sin publicación vigente, el descriptor y la ruta actual devuelven 503. Una ruta fijada inexistente o de otro modo devuelve 404; un objeto vencido, corrupto o inválido devuelve 503. Los errores de integridad no producen un fallback silencioso a otra publicación. El diagnóstico conserva modo y fecha; `/ready` pasa a 503 cuando la prevención operativa no está disponible.

## Compatibilidad y límites

Las reconstrucciones existentes conservan archivos, hashes, fuentes, fechas y diseño. El cambio de contrato no cambia su índice ni su naturaleza. La nueva política no calcula avisos, no obtiene observaciones de estaciones ni valida predicciones contra incidentes. [Decisión de procedencia](../decisions/0010-procedencia-operativa-f1.md).
