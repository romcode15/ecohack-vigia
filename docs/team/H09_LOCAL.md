# Continuar H09 con PostgreSQL local

Para la instalación completa y las tres terminales del equipo, comenzar por [LOCAL_SETUP](LOCAL_SETUP.md). Este documento conserva los procedimientos especializados de persistencia, importación y exportación. El esquema PostgreSQL vigente incluye 0001, 0002 y 0003.

Requisitos: Node.js compatible con el repo, Python/uv preparados por `api:setup` y PostgreSQL instalado con `initdb`, `pg_ctl` y `createdb`. En Windows se detecta `Program Files/PostgreSQL`; en otros sistemas se usa `pg_config --bindir`. Puede declararse `VIGIA_PG_BIN` para otra ubicación.

## Primera preparación

Desde la raíz del repositorio, únicamente para una copia que todavía no tenga cluster propio ni `apps/api/.env.local`:

```powershell
npm.cmd run api:setup -- --group geo --group postgres
npm.cmd run db:local:init
npm.cmd run api:db:migrate -- --dry-run
npm.cmd run api:db:migrate
npm.cmd run api:status
```

`db:local:init` crea un cluster propio en `data/runtime/local-postgres`, un puerto libre limitado a `127.0.0.1`, una contraseña aleatoria y la base `vigia_dev`. No administra el servicio PostgreSQL instalado ni sobrescribe clusters/configuraciones existentes. Guarda la conexión en `apps/api/.env.local`, ignorado por Git; no enviarlo por chat ni copiarlo al front. El lanzador carga ese archivo para los comandos de aplicación. Las variables ya definidas en el entorno conservan prioridad.

Las pruebas y `api:demo` no cargan esa configuración personal. La demostración local conserva su SQLite separado; una URL definida explícitamente en el entorno sigue siendo responsabilidad del operador.

## Uso diario

Comprobar `npm.cmd run db:local:status`; si está detenido, ejecutar `npm.cmd run db:local:start`. Si la base sigue activa, no repetir `start`. Para una copia existente sin actualizar, [respaldar](BACKUP_LOCAL.md), ejecutar `api:db:migrate -- --dry-run`, aplicar `api:db:migrate` y comprobar esquema 3 antes de arrancar la API.

Seguir las [tres terminales de LOCAL_SETUP](LOCAL_SETUP.md): API en 8000, worker con `npm.cmd run api:refresh -- --watch` y Expo en 8082. El teléfono usa la IP LAN de la computadora; PostgreSQL permanece accesible solo desde localhost. La guía incluye los orígenes web y variables por terminal.

El worker PostgreSQL comprueba cada cinco minutos si falta el ciclo de la hora; la base impide duplicarlo o publicar resultados a medias. Los recortes de terreno requeridos por el piloto están versionados. El DEM completo no se recalcula por consulta del usuario. `api:refresh` sin `--watch` ejecuta un solo ciclo y termina.

La vigencia sigue siendo una hora desde la referencia original. Si el siguiente ciclo se retrasa o falla, la API devuelve indisponibilidad al vencer: no se prolongan fechas. El modo permanece `historical_replay`, con parámetros provisionales y emisión meteorológica desconocida. La ventana meteorológica de 6/24 h no es la duración de vigencia de la captura.

Para conservar una ejecución guardada sin hacer una nueva descarga:

```powershell
npm.cmd run api:publish -- --run data/evidence/preventive/20261209T011036980836Z --inputs data/evidence/basin-weather/20261209T010843086422Z/inputs.json
```

Conserva fechas y hashes históricos. No la convierte en vigente ni retrocede el puntero si ya hay una referencia posterior. Este comando admite las entradas H04B con vínculo hash a la captura; el caso descriptivo histórico H05/H10 conserva su recorrido propio.

## Importar SQLite sin perder su identidad

```powershell
npm.cmd run api:db:import -- --sqlite data/runtime/vigia.sqlite3 --report-mode real --report-mode legacy_unclassified
# Solo después de revisar conteos y selección:
npm.cmd run api:db:import -- --sqlite data/runtime/vigia.sqlite3 --report-mode real --report-mode legacy_unclassified --apply
```

El origen se abre en modo lectura. Se comprueban los registros seleccionados y hashes antes de aplicar. Se conservan IDs, modo, fecha de recepción y fecha declarada. No se atribuye revisión humana ni se reclasifican filas antiguas. También se conservan instantáneas y capturas con sus modos/naturalezas originales, aunque el filtro de modos se aplica a reportes.

La importación es reanudable por ID, con transacciones por registro; no es una única transacción global. Una interrupción puede dejar registros ya comprobados importados. Repetir el mismo comando los reconoce; un conflicto de contenido detiene la operación. Nunca se elimina el origen. El plan predeterminado es simulación y no modifica destino ni origen.

## Comprobar y exportar

```powershell
npm.cmd run api:check:h09
npm.cmd run api:dataset:export -- --start 2026-12-09T00:00:00Z --until 2026-12-10T00:00:00Z --output data/processed/dataset-2026-12-09-v1
```

La comprobación usa un servidor HTTP temporal y el repositorio móvil real. Crea únicamente un reporte de **demostración** con clave de envío; comprueba reintento, reinicio, separación de modos y recuperación. La prueba de capas exige haber publicado un ciclo aún vigente con `api:refresh`. Dos clientes HTTP simulados no sustituyen pruebas físicas en dos teléfonos.

El dataset separa resultados, lluvia de modelo y declaraciones ciudadanas. [Diccionario y retención](../data/dataset-local.md).

Para terminar, detener el worker y la API con Ctrl+C; luego:

```powershell
npm.cmd run db:local:stop
```

Al iniciar de nuevo se conservan los datos. No borrar `data/runtime` para actualizar código: primero detener servicios, respaldar y aplicar las migraciones indicadas.

## Límite del cierre

Esta es una entrega local conforme a la [decisión 0004](../decisions/0004-h09-cierre-local.md). Supabase, HTTPS, distribución pública y pruebas desde redes independientes quedan aplazados. H08 conserva la aceptación física de accesibilidad y H10 la validación científica; este hito no las acredita.
