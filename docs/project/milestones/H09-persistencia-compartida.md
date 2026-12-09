# H09 · Persistencia compartida y dataset trazable

Responsable: Sebastián Lanche. Issue: #22. Rama: `feat/h09-persistencia-compartida`, PR por subfase hacia `dev`. Trabajo en paralelo con H08 (#21).

## Objetivo

**Alcance actualizado por el líder el 9 de diciembre:** «todavía no usemos Supabase, todo local por ahora». Esta entrega cierra **H09 local** conforme a la [decisión 0004](../../decisions/0004-h09-cierre-local.md). El objetivo de nube que sigue se conserva como antecedente aplazado; no se considera comprobado.

Pasar de la persistencia local a una base compartida con historial trazable. Al cerrar, dos teléfonos en redes independientes envían y consultan reportes de demostración en la misma API HTTPS y leen resultados del motor guardados fuera de la computadora del desarrollador. No se entrena ningún modelo y un reporte recibido sigue siendo una declaración sin verificar.

## Estado por subfase

| Subfase | Contenido | Estado |
| --- | --- | --- |
| A | Diseño, contrato de almacenamiento, esquema y permisos | Integrada (PR #25) |
| B1 | Adaptador PostgreSQL, objetos locales, migraciones, paridad y conflictos concurrentes | Implementada; PR #27 más corrección de concurrencia |
| B2 | Importación SQLite v3/v4 con simulación; clave de envío ante reintentos | Implementada y comprobada localmente |
| C local | Originales, capas, trazas, dataset y exportación reproducible | Implementada; objetos locales con SHA-256 |
| D local | Ciclo PostgreSQL, exclusión entre workers, publicación completa y vigencia | Implementada; ciclo real y fallos/recuperación controlados |
| E local | Integración HTTP y repositorio móvil | Comprobada con clientes HTTP simulados y reinicio; sin certificación física |
| C/D/E nube | Supabase, Storage remoto, Actions, HTTPS, redes independientes | Aplazado por decisión del líder |

H09 utiliza **PostgreSQL local** y conserva la migración SQL reutilizable para un proveedor posterior. No se conectó ni modificó Supabase. La guía de continuación es [H09_LOCAL](../../team/H09_LOCAL.md); el dataset tiene [diccionario, filtros y retención](../../data/dataset-local.md).

## Subfase A · Qué se hizo

- [Decisión 0003](../../decisions/0003-persistencia-compartida.md): arquitectura, flujo de datos, vía de acceso (SQL con psycopg 3 y Supavisor), permisos, modos y entornos.
- `apps/api/src/vigia_api/storage.py`: contrato `Storage` y `open_storage()`. Los endpoints y la CLI ya no crean SQLite directamente.
- `SQLiteStore` en `store.py` (se conserva el alias `Store`). Sin cambios de comportamiento ni de esquema SQLite.
- `VIGIA_DATABASE_URL` en `config.py`: si está definida y el adaptador aún no existe, la API se niega a arrancar. La cadena no aparece en `repr` ni en errores.
- `apps/api/migrations/postgres/0001_esquema_inicial.sql`: esquema `vigia` con reportes, instantáneas, capturas, versiones de terreno, ejecuciones, salidas, puntero de publicación, ciclos, fallos y exportaciones. RLS activado en todas las tablas, sin acceso para `anon` ni `authenticated`, y `vigia.publish_run()` que solo publica con las cuatro capas verificadas.
- Grupo opcional `postgres` (`psycopg[binary]`) y comando `api:test:postgres`.
- `apps/api/.env.example` con las variables, sin secretos.

### Esquema

| Tabla | Propósito |
| --- | --- |
| `citizen_reports` | Reporte con zona H3 r7 provincial, descripción privada, `reported_at`, `received_at` del servidor, `data_mode`, revisión pendiente y clave de envío opcional |
| `risk_snapshots` | Instantáneas de modo demostración (paridad con SQLite v3) |
| `weather_captures` | Proveedor, producto, modelo, naturaleza, espacio y ventanas, referencia, recuperación, emisión si existe, calidad, URI y SHA-256 del original |
| `terrain_versions` | Procedencia, versión, resolución, cobertura y manifiesto del terreno |
| `engine_runs` | Run ID, alcance `damas_pilot`, modo de ejecución, referencia, versión de código, diseño y su hash, terreno, captura, entradas y cobertura |
| `run_outputs` | URI y hash de capa y traza por amenaza y horizonte, vigencia y `verified_at` |
| `latest_publication` | Puntero de la última ejecución publicada; solo lo cambia `publish_run()` |
| `pipeline_cycles` / `pipeline_failures` | Ciclo con clave idempotente, intentos y tiempos; fallos sin secretos |
| `dataset_exports` | Versión, selección, fuentes, manifiesto, conteos y hashes |

Las escalas espaciales no se mezclan: las celdas r8 del piloto Damas están solo en las capas del motor, y las zonas r7 provinciales solo en los reportes.

## Subfase B1 · Qué se hizo

- `postgres_store.py`: `PostgresStore`, con el mismo contrato y comportamiento que `SQLiteStore`. Conexión corta por operación con `prepare_threshold=None`, compatible con el pooler de Supabase en modo transacción. La URL no aparece en `repr` ni en errores.
- `objects.py`: almacén de objetos local para los bytes originales de las capturas. Guarda por SHA-256, nunca sobrescribe, escribe de forma atómica y comprueba el hash al leer. En la Subfase C se añade Supabase Storage con el mismo contrato. Ruta: `VIGIA_OBJECTS_PATH` (por defecto `data/runtime/objects`, fuera de Git).
- `migrations.py` y `npm.cmd run api:db:migrate`: aplica las migraciones pendientes en orden, con `-- --dry-run` para ver la lista. La API no migra al arrancar: si faltan migraciones, se niega a iniciar e indica el comando.
- `open_storage()` usa PostgreSQL cuando `VIGIA_DATABASE_URL` está definida. Si falta el driver, no cae a SQLite.
- `api:serve`, `api:demo` y los comandos de datos instalan el grupo `postgres`.
- `test_storage_parity.py`: las mismas pruebas contra SQLite y PostgreSQL (instantáneas, conflicto de `run_id`, capturas con bytes originales y hash, reportes paginados por modo, proyección sin descripción, cursor de otro modo rechazado, filtro de categoría y persistencia tras reiniciar la API).

### Usar la API con PostgreSQL local

```powershell
$env:VIGIA_DATABASE_URL = "postgresql://postgres:TU_CONTRASEÑA@localhost:5432/vigia_dev"
npm.cmd run api:db:migrate -- --dry-run
npm.cmd run api:db:migrate
npm.cmd run api:serve
```

La app no cambia: sigue hablando con la API en el puerto 8000. La contraseña solo vive en la variable de esa terminal.

## Cómo reproducir

Desde la raíz del repositorio:

```powershell
npm.cmd run api:setup -- --group geo --group postgres
npm.cmd run api:test:geo
npm.cmd run api:lint
```

Integración con PostgreSQL: necesita una base de prueba vacía cuyo nombre empiece por `vigia_test` (PostgreSQL local o, más adelante, un proyecto de prueba). La prueba borra y recrea el esquema `vigia` solo en esa base:

```powershell
$env:VIGIA_TEST_DATABASE_URL = "postgresql://postgres@localhost:5432/vigia_test_local"
npm.cmd run api:test:postgres
```

Sin la variable, la integración se omite con el motivo a la vista y el resto de pruebas corre igual.

## Qué se comprobó

| Comprobación | Resultado | Entorno |
| --- | --- | --- |
| Migración `0001` en base vacía | Aplicada; 11 de 11 tablas con RLS | PostgreSQL 16 local |
| Integración (`api:test:postgres`) | 17 aprobadas: roles de cliente sin acceso, restricciones de reportes, estado de revisión no fijable por el cliente, clave de envío por modo, publicación solo con 4 capas verificadas, ciclo reclamado una vez | PostgreSQL 16 local |
| Guardia de seguridad | Con una base que no empieza por `vigia_test`, la prueba se omite sin tocarla | PostgreSQL 16 local |
| Suite del backend con SQLite | Sin regresiones respecto a `dev` | Linux; repetir en Windows antes del PR |
| `ruff check` y `ruff format` | Sin errores | Linux |
| **B1** · Paridad (`test_storage_parity.py`) | 18 aprobadas: 9 casos en SQLite y 9 en PostgreSQL | PostgreSQL 16 local |
| **B1** · Suite completa con PostgreSQL | 111 aprobadas; las 2 de reconstrucción numérica fallan igual en `dev` sobre Linux y pasan en Windows | Linux |
| **B1** · Recorrido HTTP | Migración simulada y aplicada; un reporte enviado persiste tras reiniciar la API, no aparece en el listado real y la proyección no incluye descripción; una base sin migrar impide el arranque | PostgreSQL 16 local |

## Límites

- Sin `VIGIA_DATABASE_URL` la API sigue usando SQLite, igual que en la v1.
- Los originales están en objetos locales. Un servidor sin disco persistente necesitará la integración remota aplazada.
- La importación es explícita y reanudable por ID, no una transacción global. Su origen no se modifica.
- La clave de envío evita duplicados al reintentar el mismo formulario; no autentica a una persona. El front conserva clave y fecha mientras el envío permanece en memoria; un formulario nuevo es otro envío.
- Con PostgreSQL configurado, worker y API usan ciclos y resultados de esa base y del almacén de objetos. Sin URL, el recorrido SQLite anterior permanece disponible.
- Las pruebas PostgreSQL 16 del PR inicial son evidencia del autor. La revisión y el cierre local se comprobaron con PostgreSQL 18.1 en Windows; no certifican Supabase.
- `publish-replay` admite entradas H04B con vínculo hash a la captura; el caso histórico H05/H10 conserva su recorrido propio.
- La vigencia de `latest-replay` frente a un cron queda documentada como pendiente en la decisión 0003.

## Entrega local de cierre

- Una importación simultánea de instantáneas con el mismo ID y distinto contenido recibe `SnapshotConflict`; el contenido igual es idempotente.
- Reportes con `submission_key` opcional, aislada por modo. Reintentar conserva ID; cambiar contenido con esa clave devuelve 409. Descripciones y claves quedan fuera de la proyección pública.
- SQLite pasa de esquema 3 a 4 conservando registros. El importador abre SQLite v3/v4 en lectura y comprueba fechas, IDs y hashes. No convierte filas sin clasificar en reales.
- `publication.py` conserva originales de Open-Meteo, manifiestos, entradas, diseño, cuatro capas y trazas. Registra capturas y ejecución con versión Git y huella del código fuente. Comprueba los objetos antes de publicar.
- Un bloqueo de sesión en PostgreSQL impide workers simultáneos de la misma hora. Los fallos se registran sin copiar mensajes externos ni secretos. Publicar las cuatro capas y cerrar el ciclo es transaccional.
- La API PostgreSQL lee capas desde objetos locales, sin buscar resultados en el checkout. Un objeto ausente/corrupto produce 503. Los errores de base no confirman recepción.
- La exportación conserva CSV, fuentes por hash y manifiesto. La versión de contenido es reproducible. El modo predeterminado excluye declaraciones de demostración y antiguas sin clasificar.
- `db:local:init/start/stop/status` administra solo el cluster del proyecto, con contraseña generada y conexión privada ignorada por Git.
- El respaldo ficticio se conserva identificado en desarrollo HTTP local. HTTPS o `EXPO_PUBLIC_VIGIA_PUBLIC_MODE=true` desactivan esa sustitución automática.

### Evidencia local

`api:check:h09` aprobó cuatro capas del ciclo real de referencia `2026-12-09T14:00:00.000Z`, reporte de demostración idempotente, persistencia al reiniciar, separación de modos, proyección pública y recuperación. El ciclo `20261209T142400584660Z` mantiene `historical_replay`; no se reclasifica como predicción validada.

La primera exportación contiene 312 resultados celda/amenaza/horizonte, 16 filas cuadrícula/ventana y cero declaraciones reales. Queda fuera de Git en `data/processed/h09-local-export-1`, con fechas de la ejecución seleccionada.

Los comandos y la aceptación automática final se registran en la revisión de cierre. La aceptación física H07 anterior no se presenta como prueba nueva de PostgreSQL ni cierre de H08/H10.
