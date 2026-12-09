# H09 · Persistencia compartida y dataset trazable

Responsable: Sebastián Lanche. Issue: #22. Rama: `feat/h09-persistencia-compartida`, PR por subfase hacia `dev`. Trabajo en paralelo con H08 (#21).

## Objetivo

Pasar de la persistencia local a una base compartida con historial trazable. Al cerrar, dos teléfonos en redes independientes envían y consultan reportes de demostración en la misma API HTTPS y leen resultados del motor guardados fuera de la computadora del desarrollador. No se entrena ningún modelo y un reporte recibido sigue siendo una declaración sin verificar.

## Estado por subfase

| Subfase | Contenido | Estado |
| --- | --- | --- |
| A | Diseño, contrato de almacenamiento, esquema y permisos | Integrada (PR #25) |
| B1 | Adaptador PostgreSQL, almacén de objetos local, comando de migraciones, paridad con SQLite | **Preparada en este PR** |
| B2 | Importación controlada desde SQLite v3 con simulación; clave de envío ante reintentos | Pendiente |
| C | Originales en Storage, dataset y exportación reproducible | Pendiente |
| D | Ciclo del worker en la base compartida, GitHub Actions, vigencia | Pendiente |
| E | FastAPI HTTPS, cliente público y aceptación física | Pendiente |

El proyecto de Supabase **todavía no existe**; su creación se define en otro hito. Por acuerdo con el líder, H09 se desarrolla y prueba primero con **PostgreSQL local** (la misma migración que usará Supabase) y se migra después, transfiriendo solo los datos seleccionados con comprobación de conteos y hashes.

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
- Los originales se guardan en disco local hasta la Subfase C; un servidor sin disco persistente necesitará Supabase Storage.
- Todavía no hay importación desde SQLite ni clave de envío (B2).
- El ciclo horario mantiene su SQLite propio hasta la Subfase D.
- No se probó contra Supabase porque el proyecto no existe. PostgreSQL 16 local valida sintaxis, restricciones y permisos, pero no los roles ni la configuración propios de Supabase.
- La vigencia de `latest-replay` frente a un cron queda documentada como pendiente en la decisión 0003.
