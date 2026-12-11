# Vigía · Backend FastAPI

**Candidato HTTPS F5:** https://ecohack-vigia.vercel.app, API/web bajo un mismo origen, Supabase privado y worker en Actions. [Operación, despliegue y recuperación](../../docs/team/F5_CLOUD_OPERATIONS.md) · [Entrega](../../docs/project/milestones/F5-despliegue-entrega.md). El desarrollo local conserva su perfil y base. No ejecutar pytest contra la conexión cloud; los Secret/roles de ejecución se administran por separado. F6–F7 siguen pendientes.

**Versión vigente 0.1.2:** PostgreSQL **0007** o SQLite **9**; añade comprobantes privados de reportes y avisos internos con la app activa. [Contrato y transición cloud en dos fases](../../docs/contracts/report-receipts-v1.md) · [Entrega y pruebas](../../docs/project/milestones/avisos-internos-v012.md). Actualizar API y móvil juntos, con respaldo previo. Conserva la evidencia aceptada, coordinación, atención/vigencia y avisos `alerts-2` de [F4](../../docs/team/F4_INCIDENTS_LOCAL.md). Aprobar contenido no verifica hechos ni activa por sí solo un incidente. [F5](../../docs/team/F5_CLOUD_OPERATIONS.md) ya desplegó el servicio; push con app cerrada sigue pendiente. Las entradas siguientes conservan el alcance histórico de cada incorporación.

**F3 local:** bandeja privada `alerts-1`, estados/episodios/versiones, evaluación durable y outbox con adaptador exclusivamente de prueba. Requiere PostgreSQL **0005** o SQLite 7. `api:refresh` recupera evaluaciones; `api:alerts` las procesa sin capturar lluvia. [Guía F3](../../docs/team/F3_ALERTS_LOCAL.md) · [Contrato](../../docs/contracts/alerts-v1.md). Push/proveedores y aceptación física nuevos continúan pendientes.

**F2 local:** instalaciones anónimas, consentimiento, zonas aproximadas, preferencias, baja y rotación. Requiere PostgreSQL **0004** (o SQLite 6 automático); respaldar antes de migrar y actualizar el cliente móvil. Se comprobó front/API/PostgreSQL por HTTP real; avisos/push continúan pendientes. [Guía F2](../../docs/team/F2_INSTALLATIONS_LOCAL.md) · [Contrato](../../docs/contracts/installations-v1.md).

**F1 local:** motor operativo PostgreSQL, contrato 0.1.3, descriptor `/api/v1/risk/current` y capas fijadas por ejecución. Captura reciente de modelo con emisión desconocida y parámetros provisionales; vencimiento común al terminar la hora de referencia. `api:refresh` opera por defecto; `--execution-mode historical_replay` conserva la vía histórica. [Arranque y aceptación F1](../../docs/team/F1_OPERATIONAL_LOCAL.md). Sin nuevas migraciones; sin avisos/push o despliegue cloud por esta entrega.

**Preparación remota, antecedente:** perfil estricto, objetos externos, reclamaciones del worker con token/vencimiento, diagnóstico y paquetes API/worker. Esa entrega introdujo PostgreSQL 0003; el código actual requiere también **0004–0007**. La configuración cloud ya está activa según F5 y no se copia al repositorio. [Guía histórica de preparación](../../docs/team/REMOTE_PREPARATION_LOCAL.md).

**Canales (issue 33):** `VIGIA_CHANNEL=publico` exige riesgo `operational`, no siembra demos y rechaza su lectura/escritura. `interno` conserva las herramientas locales. El cliente público exige URL explícita y no hace fallback sintético. No son permisos: `/admin` y los endpoints de personal siguen autenticados. [Configuración y pruebas aisladas](../../docs/team/CITIZEN_LOCAL.md) · [Decisión 0007](../../docs/decisions/0007-canales-ciudadanos.md).

**Usuarios y moderación:** los reportes reales nuevos quedan privados hasta aprobar su contenido. El panel `/admin` requiere Administrador o Moderador; el primer administrador se crea por CLI. Gemini está preparado para configuración posterior, sin clave ni llamadas reales de prueba. [Arranque, migración y aceptación](../../docs/team/MODERATION_LOCAL.md). La descripción sigue privada y una aprobación no verifica el hecho.

API de lectura, persistencia SQLite/PostgreSQL local, validación GeoJSON, captura meteorológica y cálculo territorial exploratorio para el Damas. La API responde 503 cuando falta una estimación utilizable.

**H09 local:** incluye PostgreSQL, importación controlada de SQLite v3/v4, reintentos de reportes sin duplicados, fuentes/resultados en objetos y exportación versionada del dataset. Empezar por [la guía H09_LOCAL](../../docs/team/H09_LOCAL.md). La nube queda aplazada por la [decisión 0004](../../docs/decisions/0004-h09-cierre-local.md).

**Entrada operativa del equipo:** [LOCAL_SETUP](../../docs/team/LOCAL_SETUP.md) reúne primera instalación, actualización, migraciones vigentes y las tres terminales API/worker/Expo. [BACKUP_LOCAL](../../docs/team/BACKUP_LOCAL.md) cubre el respaldo previo. La migración del equipo del líder quedó [comprobada localmente](../../docs/project/milestones/actualizacion-local-0003.md); cada instalación actualiza su propia base.

## Preparar y ejecutar

H05 incorpora `api:case` para reconstrucción histórica y `api:refresh` para captura, cálculo y publicación local por hora. La ruta `/api/v1/pilot/latest-replay` indica si existe una reconstrucción de la hora actual. [Comandos y comportamiento ante fallos](../../docs/project/milestones/H05-caso-damas-y-ciclo.md)

**Actualización H04C.** La CLI `npm.cmd run api:index:build` reconstruye las cuatro capas preventivas del Damas. La ruta `GET /api/v1/replays/{run}/risk-cells` admite los mismos parámetros de amenaza y horizonte que la consulta operativa. [Comandos y ejecución disponible](../../docs/project/milestones/H04C-indices-damas.md)

Desde la raíz, con Node.js y [uv](https://docs.astral.sh/uv/getting-started/installation/) disponibles, instalar las dependencias completas antes de seguir la ruta local:

```powershell
npm.cmd run api:setup -- --group geo --group postgres
```

En este equipo uv se preparó dentro de `.cache/uv/`; el lanzador lo encuentra automáticamente. En otro equipo puede utilizar uv instalado en PATH o la variable `VIGIA_UV_BIN`. No copiar `.cache` ni `.venv` entre equipos.

`api:setup` respeta `uv.lock` y prepara Python 3.13 y las dependencias en `apps/api/.venv`. Los grupos indicados incluyen el motor y el driver PostgreSQL; los comandos diarios usan el lock en modo offline. El lanzador conserva intérprete/caché bajo `.cache/`. La primera instalación necesita internet. Se comprobó con Python 3.13.18 y uv 0.13.13. Importar evidencia con `api:weather:import` no calcula las cuatro capas ni sustituye el worker.

- Servicio: `http://127.0.0.1:8000`.
- Documentación interactiva: `http://127.0.0.1:8000/docs`.
- OpenAPI: `http://127.0.0.1:8000/openapi.json`.
- Detener: Ctrl+C en la terminal del servidor.

## Versión 1 conectada a la app

La app consulta `/api/v1/pilot/latest-replay` y luego la capa seleccionada. El respaldo sintético de 8001 es opcional y solo se admite en canal interno sobre HTTP, con su etiqueta visible; público/HTTPS muestran indisponibilidad cuando falta una reconstrucción vigente.

El arranque completo tiene tres terminales: **API en 8000**, **worker `api:refresh -- --watch`** y **Expo en 8082**. Los comandos por terminal, variables y orden están en [LOCAL_SETUP](../../docs/team/LOCAL_SETUP.md). `api:refresh` sin `--watch` ejecuta un ciclo y termina; no queda una actualización continua. El mapa consulta cada cinco minutos, independientemente del ciclo horario del motor.

### Acceso desde un celular en la misma red

El servidor escucha por defecto solo en `127.0.0.1`; CORS incluye `http://localhost:8081` y `http://127.0.0.1:8081`. Para celular/web LAN hay que escuchar en la red local y declarar los orígenes web usados. Sustituir la IP de ejemplo por la propia:

```powershell
$env:VIGIA_DEV_ORIGINS = "http://localhost:8081,http://127.0.0.1:8081,http://localhost:8082,http://127.0.0.1:8082,http://192.168.1.20:8082"
npm.cmd run api:serve -- --host 0.0.0.0
```

La variable se define en cada terminal que arranca un servidor. Windows puede pedir permiso de red para Python: aceptar en redes privadas.

### Rutas de la v1

| Ruta | Resultado |
| --- | --- |
| `POST /api/v1/reports` | Requiere `{hazard, description, cell_id, reported_at, data_mode}`. `cell_id` debe pertenecer a las zonas provinciales H3 r7; `data_mode` es `real` o `demonstration`. Devuelve `{report_id, status: "received", data_mode}` |
| `GET /api/v1/reports?data_mode=demonstration` | Metadatos públicos sin descripción, con categoría, zona, fechas y revisión pendiente. Admite `hazard`, `limit` de 1 a 200 y `cursor`; devuelve `next_cursor` |
| `GET /api/v1/report-zones` | 732 zonas aproximadas de reporte, recortadas al límite provincial OSM, con procedencia |
| `GET /api/v1/alerts/active` | Lista vacía con `emission_status: "not_enabled"` y `push_enabled: false`. La emisión está pendiente; el resultado no indica ausencia de peligro |

SQLite migra automáticamente al esquema 3 sin borrar filas. Los reportes antiguos quedan `legacy_unclassified` y se excluyen de ambos listados. El servidor principal usa `vigia.sqlite3` y el de demostración `vigia-demo.sqlite3` por defecto. Una configuración explícita de `VIGIA_DB_PATH` tiene prioridad; los filtros por modo mantienen la separación incluso con una base compartida. El servidor de demostración rechaza reportes reales. [Contrato y traspaso del hito](../../docs/project/milestones/H06-integracion-local-v1.md).

Para comprobar el recorrido HTTP del repositorio móvil contra FastAPI, ejecutar `npm.cmd run api:check:v1`. Utiliza bases temporales y capas guardadas con reloj de prueba. Necesita el puerto 8001 libre y no detiene servicios existentes. No representa un pronóstico en vivo ni una prueba en un teléfono.

`index-design.v0.1.json` usa `valid_hours: 24`; cada capa queda vigente `min(valid_hours, horizonte)` horas, porque el contrato no admite vigencia más allá de la ventana de pronóstico. El [catálogo reproducible](../../data/pilot/reproducible-inputs.json) fija la ejecución de referencia actual. La disponibilidad de `latest-replay` se controla por separado y vence al finalizar la hora de su ciclo.

## Demostración conectada a la app

```powershell
npm.cmd run api:demo -- --port 8001
```

Este modo importa los cuatro ejemplos canónicos, con sus fechas originales, y sirve el contrato que ya consume móvil. En la app, seleccionar API de desarrollo y dirección `http://127.0.0.1:8001`. En un teléfono físico esa dirección apunta al teléfono: para esta etapa se puede seguir usando ejemplos incluidos o acordar acceso de desarrollo al equipo servidor.

El servidor Node anterior sigue disponible mediante `fixtures:serve` en 8765. FastAPI es la nueva base del backend; el servidor Node conserva su papel de ejemplo independiente.

## Capturar meteorología real

Para obtener precipitación por cuenca, tramo y zona H3, usar `npm.cmd run api:weather:basin` con el grupo geo instalado. La captura manual y el procedimiento para reconstruirla sin conexión se describen en el [hito H04B](../../docs/project/milestones/H04B-lluvia-damas.md). El comando siguiente corresponde a la captura en un punto.

```powershell
npm.cmd run api:weather:fetch
```

Consulta Open-Meteo para `alluriquin-anchor`, calcula las ventanas antecedentes de 24/72 h y futuras de 6/24 h y guarda respuesta cruda, hash, fechas, coordenadas solicitadas y cuadrícula devuelta. Es una operación manual de administración local; la API pública de esta entrega solo lee datos almacenados.

La evidencia exportada queda en `data/evidence/backend-weather/<capture_id>/`. La base conserva también los bytes originales. `api:weather:import` importa las tres capturas históricas de H01 y comprueba sus hashes antes de guardar.

La fuente es precipitación estimada por un modelo, no una estación. `precipitation` incluye lluvia, chubascos y equivalente de nieve. La cuadrícula devuelta está a unos 9,8 km del ancla solicitada. Esta prueba no representa lluvia de toda la cuenca.

La respuesta operativa no acredita hora de emisión del modelo: se conserva `issued_at: null` y disponibilidad histórica `not_verified`. Falta resolver esa procedencia antes de convertirla en entrada publicable del índice; no se usa la hora de recuperación como si fuera la de emisión.

## Rutas de lectura

| Ruta GET | Resultado |
| --- | --- |
| `/health` | Estado del servicio y cantidades almacenadas, separadas por modo |
| `/api/v1/status` | Capacidades implementadas y situación del piloto |
| `/contracts/risk-cells.schema.json` | Contrato canónico del repositorio |
| `/api/v1/risk-cells?hazard=flood&horizon_hours=24` | Instantánea válida del modo configurado; 503 si falta o está vencida |
| `/api/v1/weather/points` | Catálogo de puntos exploratorios |
| `/api/v1/weather/points/alluriquin-anchor/latest` | Última captura de producto operativo, con frescura recalculada |
| `/api/v1/weather/captures/{capture_id}` | Captura conservada, incluida una reconstrucción histórica |
| `/api/v1/weather/captures/{capture_id}/raw` | Respuesta cruda y cabecera con su hash |
| `/api/v1/terrain/damas-alluriquin/basin` | Límite aportante exploratorio en GeoJSON, con identificador de ejecución |
| `/api/v1/terrain/damas-alluriquin/streams` | Red de drenaje exploratoria y umbral empleado para derivarla |

La frescura meteorológica usa una antigüedad máxima provisional de 120 minutos respecto a referencia y recuperación. No certifica exactitud, cobertura ni completitud: `windows_complete` se informa aparte. Una captura antigua sigue accesible como antigua y no recibe fechas nuevas al consultarla.

Los datos históricos no se mezclan automáticamente con el producto operativo. La ruta `latest` selecciona únicamente `nature=forecast`; las capturas archivadas se consultan por identificador.

## Configuración

El lanzador `scripts/backend.mjs` carga `apps/api/.env.local` en comandos de aplicación; `VIGIA_ENV_FILE` permite seleccionar otro archivo. Setup, demo y pruebas no cargan esa configuración personal. Las variables del proceso tienen prioridad. La invocación directa del paquete Python no carga `.env.local` por sí sola. Ver también `apps/api/.env.example` para la configuración local/remote completa:

| Variable | Valor inicial | Uso |
| --- | --- | --- |
| `VIGIA_DB_PATH` | `data/runtime/vigia.sqlite3` | SQLite local; rutas relativas a la raíz |
| `VIGIA_RISK_MODE` | `operational` | `operational` o `demo`; `api:demo` selecciona este último explícitamente |
| `VIGIA_DATABASE_URL` | vacía | PostgreSQL compartido (H09). Vacía usa SQLite; con valor usa PostgreSQL y no cae a SQLite. Migrar antes con `api:db:migrate`. Ver [decisión 0003](../../docs/decisions/0003-persistencia-compartida.md) |
| `VIGIA_OBJECTS_PATH` | `data/runtime/objects` | Objetos de PostgreSQL con `VIGIA_OBJECT_BACKEND=local`; el adaptador externo se configura por separado según la guía remota |
| `VIGIA_DEV_ORIGINS` | `http://localhost:8081,http://127.0.0.1:8081` | Orígenes CORS permitidos, separados por comas |
| `VIGIA_WEATHER_MAX_AGE_MINUTES` | `120` | Parámetro provisional de frescura de captura |
| `VIGIA_UV_BIN` | uv local o en PATH | Ubicación opcional del ejecutable uv |

El servicio escucha en 127.0.0.1 por defecto. No se ha publicado ni configurado un servicio de producción.

## Persistencia y contrato

`store.py` inicializa/actualiza SQLite hasta su esquema vigente, v5, con instantáneas, capturas, reportes y moderación. PostgreSQL usa las migraciones explícitas 0001–0003 y la API comprueba su versión al arrancar. Un `run_id` no puede reemplazarse con contenido distinto; repetir una importación idéntica es idempotente. El hash permite detectar cambios en el contenido conservado, sin certificar por sí solo el origen o la validez científica.

El validador Python usa el mismo JSON Schema que Node y añade las mismas comprobaciones de H3, fuentes, tiempos y calidad. Cambiar el contrato exige actualizar ambos validadores y sus pruebas. La API vuelve a comprobar la vigencia operativa antes de devolver un resultado. Si alguna celda numérica está vencida, esta versión rechaza la instantánea completa con 503; una futura degradación por celda necesitará una regla y causas explícitas.

Para importar una salida producida por un motor futuro:

```powershell
node scripts/backend.mjs import-risk ruta/al/resultado.geojson
```

Esa importación comprueba consistencia del contrato; no equivale a validar el procedimiento que calculó sus índices. La escritura se realiza por CLI local, sin endpoints de administración abiertos.

## Prueba inicial del terreno

```powershell
npm.cmd run api:setup -- --group geo
npm.cmd run api:terrain:probe
```

Descarga o reutiliza dos teselas públicas del Copernicus DEM GLO-30 que cruzan la envolvente exploratoria de Alluriquín; comprueba hashes, CRS y lectura de alturas. Los archivos grandes quedan en `data/terrain/raw/`, excluidos del control de versiones. La evidencia pequeña y reproducible queda en `data/evidence/terrain/`.

La envolvente de `data/pilot/terrain-screening.json` **no es una cuenca**. Este comando no calcula pendiente, drenaje, HAND ni índice. Una prueba de lectura de DSM no certifica calidad hidrológica.

`api:drainage:inspect` conserva la primera prueba de búsqueda por nombres. H03A utiliza la captura posterior de todos los cauces de la ventana, incluidos tramos sin nombre, guardada en `data/evidence/territory-sources/`.

### Reproducir el terreno del Damas

```powershell
npm.cmd run api:terrain:build
npm.cmd run api:test:geo
```

Con el grupo geo y las teselas preparados, la primera orden genera rásteres de terreno, capas GeoJSON y un manifiesto para la revisión local. La segunda prueba el backend completo con las dependencias geográficas. La API lee las dos capas de la ejecución referenciada en el catálogo y comprueba sus hashes. Los datos del terreno se pueden consultar sin instalar el grupo geo en el servidor que solo atiende lecturas. [Proceso, resultados y limitaciones](../../docs/project/milestones/H03A-terreno-damas.md)

## Comprobar y continuar

Las capturas completas para reproducir el motor y el caso histórico están fijadas en `data/pilot/reproducible-inputs.json`. El [hito de recaptura](../../docs/project/milestones/H05B-recaptura-reproducible.md) explica sus comandos, la verificación de integridad y las limitaciones de los archivos originales ausentes.

```powershell
npm.cmd run api:test
npm.cmd run api:lint
npm.cmd test
```

Integración con PostgreSQL (H09), contra una base vacía cuyo nombre empiece por `vigia_test`:

```powershell
npm.cmd run api:setup -- --group geo --group postgres
$env:VIGIA_TEST_DATABASE_URL = "postgresql://postgres@localhost:5432/vigia_test_local"
npm.cmd run api:test:postgres
```

Con los dos servidores anteriores levantados:

```powershell
npm.cmd run api:smoke -- http://127.0.0.1:8000 http://127.0.0.1:8001
```

La prueba HTTP pasa las respuestas de FastAPI por el validador Node y el parser móvil, y contrasta las ventanas de precipitación Python con el cálculo JavaScript. Guarda un registro en `data/evidence/backend-api/`.

El traspaso del motor comienza por la revisión local del terreno y la lluvia por cuenca y ladera. [Estado del proyecto](../../docs/project/STATUS.md) · [Tres fases siguientes](../../docs/project/ROADMAP.md#tres-fases-siguientes-del-motor-y-del-backend)
