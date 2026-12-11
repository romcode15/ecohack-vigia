# 0010 · Procedencia y vigencia operativas de F1

Fecha: 10 de diciembre de 2026. Implementación local de la ruta F1 de la [release](../project/release-v1/README.md).

## Fuente y significado

El recorrido operativo utiliza `/v1/forecast` de Open-Meteo con `models=ecmwf_ifs`, precipitación horaria, GMT, 73 pasos pasados y 48 futuros. Las ventanas siguen interpretando cada precipitación como la suma de la hora precedente: antecedentes hasta la referencia, futuro desde la hora siguiente. El producto permite consultar ambos periodos; los datos pasados del modelo no se presentan como estaciones. [Documentación de Open-Meteo](https://open-meteo.com/en/docs).

La respuesta capturada no identifica una emisión meteorológica comprobable para este recorrido. Se conserva `issued_at=null`. Se registra cuándo empezó la captura y cuándo terminó la recuperación de sus lotes. Recuperar de nuevo no demuestra que exista una corrida meteorológica nueva, y no demuestra que esos mismos valores estuvieran disponibles antes de la recuperación.

Se añade `live_model_series` al contrato 0.1.3, con significado limitado a **serie de modelo recuperada en el ciclo operativo actual**. `captured_model_series` conserva su obligación de reconstrucción bajo 0.1.2. No se sustituyen por `forecast`, cuyo contrato exige emisión conocida. Una reconstrucción antigua no adquiere uso operativo por cambiar su indicador.

## Política `live-hourly-v1`

- Referencia alineada a la hora UTC de inicio. Inicio, recuperación de todos los lotes y generación deben pertenecer a esa misma hora, en orden temporal.
- Únicamente capturas nuevas del producto/modelo/ventanas admitidos, con huellas de originales y entradas. Las capturas antiguas sin el registro de procedencia se conservan como reconstrucciones.
- Vencimiento al terminar esa hora de referencia. Las cuatro capas, sus celdas y el descriptor comparten esa caducidad, aunque evalúen horizontes de 6 o 24 h. No se concede una hora adicional desde la recepción o publicación.
- La política es provisional de frescura, no un umbral de aviso ni una afirmación de actualización horaria del proveedor. Un retraso puede dejar un intervalo sin estimación vigente.
- Fuera de vigencia, descriptor y consulta operativa responden indisponible. Una copia conservada en el teléfono mantiene sus fechas y se muestra sin nivel actual al vencer. Gris no cambia a bajo.

El diseño operativo se guarda en `data/pilot/index-design.operational.v0.1.json`, separado del diseño exploratorio congelado. Reutiliza sus factores y escalas como parámetros provisionales, sin afirmar calibración, probabilidad o anticipación demostradas. La vigencia operativa es de una hora; no se reescriben las vigencias históricas de 6/24 h que ya existen en archivos de reconstrucción.

## Publicación y lectura

PostgreSQL conserva sus tablas y migraciones 0001–0003. F1 utiliza `engine_runs`, `run_outputs` y el único puntero `latest_publication`; no añade otra colección de instantáneas operativas. Una publicación de reconstrucción no desplaza un puntero operativo. El ciclo operativo tiene su propia clave idempotente para que un ciclo histórico de la misma hora no lo marque completado.

`GET /api/v1/risk/current` devuelve el run vigente y cuatro hashes. La app fija la ruta `/api/v1/publications/{run}/risk-cells` para su selección. Cambiar el puntero después de consultar el descriptor no cambia la capa solicitada. `/api/v1/risk-cells` resuelve esa misma publicación; las rutas de replay sirven únicamente reconstrucciones. La capa recibida debe coincidir con run, amenaza, horizonte, referencia y vencimiento del descriptor.

`/ready` requiere publicación operativa vigente; una reconstrucción reciente no basta. `/health` indica vida del proceso e implementación disponible, no calidad científica o vigencia. Los avisos y push siguen deshabilitados: corresponden a F3/F6.

El worker PostgreSQL ejecuta modo operativo por defecto. Reconstrucción es una opción explícita; SQLite conserva únicamente esa vía histórica. [Guía F1](../team/F1_OPERATIONAL_LOCAL.md) · [Contrato 0.1.3](../contracts/risk-cells-v0.1.3.md).
