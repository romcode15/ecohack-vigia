# H04A · Backend FastAPI y captura de entradas

Fecha: 6 de diciembre de 2026. Es una entrega de infraestructura dentro de H04. El motor preventivo completo sigue abierto.

## Qué se hizo

Se creó `apps/api` con FastAPI, entorno Python local y dependencias fijadas en `uv.lock`. El código separa configuración, contrato, persistencia, meteorología, rutas HTTP y administración local.

- Lectura del contrato GeoJSON v0.1.1, con geometría H3 y validación temporal.
- SQLite v1 con instantáneas inmutables y capturas con respuesta cruda y hash.
- Modos operativo y demostración separados en la selección de datos.
- Importación de las tres capturas conservadas de H01.
- Consulta actual de Open-Meteo, cuatro acumulados horarios y conservación de procedencia.
- API de capturas y datos crudos, con antigüedad recalculada al consultar.
- OpenAPI, CORS explícito y estado de capacidades, indicando las funciones pendientes.
- Herramientas de prueba del acceso al DEM e inspección de cauces, sin generar índices.

## Datos reales y evidencia

La [captura del backend](../../../data/evidence/backend-weather/weather-78d93b144676d96b370af2b1/capture.json) corresponde al 6 de diciembre de 2026, referencia 23:00 UTC y recuperación 23:50:24 UTC. Conserva `issued_at: null`: la respuesta no acredita emisión del modelo.

Se comprobaron las cuatro ventanas completas en esa captura. Son valores de precipitación del modelo en una cuadrícula a unos 9,8 km del ancla. No son observaciones de estación ni un resultado de amenaza.

La [prueba HTTP](../../../data/evidence/backend-api/2026-12-06T23-54-55-032Z.json) consultó dos procesos Uvicorn: operativo en 8000 y demostración en 8001. La base había recibido capturas desde otro proceso CLI, comprobando su persistencia. Las cuatro combinaciones operativas respondieron 503 por falta de motor; las cuatro de demostración cumplieron el contrato y el parser móvil.

La misma prueba verificó el hash de la captura cruda y comparó los acumulados Python con JavaScript. No se hizo una evaluación científica del índice.

## Terreno y cauces

Se descargaron y abrieron dos teselas GLO-30, con 89.117.559 bytes en total. La [prueba del DEM](../../../data/evidence/terrain/2026-12-06T23-49-05Z-dem-access.json) registró CRS EPSG:4326, tamaño de píxel, hashes, máscaras y alturas sobre una envolvente exploratoria. Descarga y lectura tardaron unos 16 segundos en este equipo; no es un tiempo de cálculo hidrológico.

La consulta inicial de cauces al servidor Overpass principal devolvió 406. Una instancia pública alternativa respondió con contenido no interpretable como JSON; se conserva [el intento rechazado](../../../data/evidence/drainage/2026-12-06T23-55-02.014288Z/attempt.json). No se adoptó ningún punto de salida ni se presentó la envolvente como límite de cuenca.

## Comprobar o continuar

La [guía del backend](../../../apps/api/README.md) contiene instalación, comandos, rutas, configuración y prueba HTTP.

| Comprobación | Resultado |
| --- | --- |
| `api:test` | 43 pruebas Python aprobadas: contrato, API, persistencia, meteorología, CLI y diagnóstico de cauces |
| `api:lint` | Ruff aprobado |
| `npm.cmd test` | 48 pruebas JavaScript aprobadas |
| `validate` | Cuatro ejemplos GeoJSON aprobados |
| `validate:evidence` | Tres capturas H01 comprobadas por hash y ventanas |
| `api:smoke` | Dos procesos HTTP, cuatro combinaciones por modo, parser móvil y paridad de acumulados aprobados |
| Captura actual | Open-Meteo respondió y se guardó la evidencia con las cuatro ventanas completas |
| Acceso al DEM | Dos teselas descargadas, hashes registrados y lectura comprobada |
| Cauces y salida | Pendiente: las respuestas recibidas no fueron utilizables; sin salida verificada |

Starlette emitió un aviso de deprecación del adaptador de pruebas con httpx; las pruebas pasaron. La actualización de ese adaptador queda como mantenimiento de dependencias, conservando el archivo de bloqueo comprobado en esta entrega.

En el entorno restringido del asistente, pytest necesitó permiso para operar sobre sus carpetas temporales privadas. El lanzador limita esas carpetas a un nombre nuevo dentro de `tmp/` del proyecto. No se modificaron configuraciones de seguridad del sistema.

La siguiente tarea de datos es verificar la salida con una fuente utilizable y contrastarla con el DEM. Después se prepara el drenaje conectado y HAND. La siguiente tarea del motor es registrar fórmulas y parámetros en el protocolo antes de calcular resultados reales. Todavía no hay ejecución programada, índice, calibración, reportes persistentes ni avisos.

## Referencias de implementación

- [Lifespan en FastAPI](https://fastapi.tiangolo.com/advanced/events/).
- [Pruebas FastAPI](https://fastapi.tiangolo.com/tutorial/testing/).
- [Precipitación y ventanas de Open-Meteo](https://open-meteo.com/en/docs).
- [Copernicus DEM en AWS](https://registry.opendata.aws/copernicus-dem/) y [estructura de teselas](https://copernicus-dem-30m.s3.amazonaws.com/readme.html).
- [Instancias y uso de Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API).
