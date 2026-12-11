# Continuar la preparación remota

**Avance F5:** ya se comprobó el proyecto Supabase del líder, con 0006, RLS y Storage privado real. Ver [registro F5](../project/milestones/F5-supabase-preparacion.md). La configuración está en un perfil privado separado; el desarrollo local no cambia. Vercel, restauración remota, roles de ejecución y cron continúan pendientes. Los apartados de PR #35 siguientes describen su preparación histórica.

**Actualización F4:** el código actual requiere PostgreSQL 0006. Esta guía conserva la base de preparación de PR #35/0003; antes de continuar seguir [F4](F4_INCIDENTS_LOCAL.md), incluida la actualización conjunta de API/app y sus dependencias. El mismo sitio/origen efectivo para web/API es requisito de la cookie ciudadana; resolverlo en F5 sin sustituirla por secretos en localStorage.

La preparación está integrada en `dev` mediante [PR #35](https://github.com/romcode15/ecohack-vigia/pull/35). Prepara código y artefactos, pero **no acredita un despliegue ni permisos reales de Supabase/Vercel**. El 10 de diciembre se respaldó, restauró y migró la base del equipo del líder a 0003; ver la [entrega local](../project/milestones/actualizacion-local-0003.md). Las bases de los demás integrantes se actualizan por separado siguiendo [LOCAL_SETUP](LOCAL_SETUP.md).

Para implementar y activar el servicio territorial completo, seguir la [ruta F1–F7](../project/release-v1/README.md) y la [arquitectura objetivo](../deployment/ARCHITECTURE.md). [F1 incorpora el recorrido operativo local](F1_OPERATIONAL_LOCAL.md) sobre esta base; preserva las reconstrucciones y aún no incluye avisos/push. Configurar proveedores no cierra esas brechas por sí solo. El resultado histórico de PR #35 permanece documentado con su alcance original.

## Qué cambia

| Pieza | Comportamiento |
| --- | --- |
| Configuración local | Compatible con SQLite/PostgreSQL y `LocalObjectStore` |
| Configuración remote | Rechaza ausencia de PostgreSQL/objetos externos, canal interno/demo, orígenes no HTTPS exactos y falta de SHA |
| Objetos | Adaptador REST, contenido por hash, verificación al escribir/leer, límite 64 MiB por objeto, tiempo límite y errores sin información privada |
| Ciclos | Reclamación persistente/token/lease; recuperación de trabajo abandonado sin locks de sesión |
| Diagnóstico | API disponible y publicación vigente son comprobaciones diferentes |
| Paquetes | API sin dependencias geográficas, worker con insumos recortados y requerimientos fijados por `uv.lock` |

## 1. Esquema PostgreSQL

Se añade `0003_worker_leases.sql`: `claim_token` y `lease_until` en `pipeline_cycles`. No se borran registros ni se publican reportes pendientes. La API solo comprueba versiones; no migra automáticamente.

En una instalación PostgreSQL que aún no tenga 0003, antes de arrancar el backend actualizado:

1. Detener API y workers anteriores y obtener un [respaldo verificable](BACKUP_LOCAL.md) de la base indicada en el entorno.
2. Revisar destino y migración con `npm.cmd run api:db:migrate -- --dry-run`.
3. Aplicar con `npm.cmd run api:db:migrate` y arrancar el código nuevo.
4. Comprobar reportes y pipeline. La versión anterior del backend rechazará un esquema posterior: no basta con volver al commit anterior para revertir la base. Preparar la recuperación antes de cambiar producción.

Las pruebas usan una base cuyo nombre empieza por `vigia_test`, que puede ser vaciada. Nunca apuntar `VIGIA_TEST_DATABASE_URL` a la base habitual.

## 2. Configuración futura

Consultar `apps/api/.env.example`. Las claves son exclusivamente del backend/worker, nunca `EXPO_PUBLIC_*`, Git ni capturas.

```ini
VIGIA_RUNTIME_TARGET=remote
VIGIA_CHANNEL=publico
VIGIA_RISK_MODE=operational
VIGIA_DATABASE_URL=<conexion-PostgreSQL-del-entorno>
VIGIA_WORKER_DATABASE_URL=<opcional-conexion-del-worker>
VIGIA_OBJECT_BACKEND=supabase
VIGIA_STORAGE_URL=https://<proyecto>.supabase.co
VIGIA_STORAGE_BUCKET=<bucket-privado-existente>
VIGIA_STORAGE_KEY=<clave-privada-del-backend>
VIGIA_CODE_REVISION=<SHA-de-40-caracteres-del-codigo-publicado>
VIGIA_DEV_ORIGINS=https://<origen-web-exacto>
VIGIA_DATA_ROOT=<raiz-absoluta-del-paquete-restaurado>
```

Son marcadores, no valores utilizables. El bucket debe existir y ser privado. Elegir la conexión/TLS y los roles de mínimo privilegio al configurar el proveedor. La URL opcional del worker cae a la principal si no está definida; no cae a SQLite en remote. El arranque no prueba por sí solo permisos reales de Storage; hay que leer y escribir un objeto controlado en el entorno elegido.

Una base que contiene URIs `local-objects://` no se vuelve portable cambiando una variable: es necesario trasladar esos objetos y sus referencias de forma controlada o iniciar el entorno con una nueva captura publicada. No modificar hashes, borrar evidencia ni etiquetar ejemplos como reales para evitar ese paso.

## 3. Construir paquetes reproducibles

Desde el checkout con insumos verificados y `uv` preparado por la guía del backend:

```powershell
npm.cmd run api:bundle -- build --profile api --output tmp/api-runtime.zip
npm.cmd run api:bundle -- build --profile worker --output tmp/worker-runtime.zip
```

Cada comando devuelve perfil, archivos, bytes y SHA-256. Se niega a sobrescribir una entrega existente; usar un nombre nuevo para otro candidato. El constructor valida los insumos territoriales con su manifiesto y exporta las dependencias desde `uv.lock`, sin resolver versiones nuevas ni obtener meteorología.

API: código, migraciones, contrato, zonas provinciales, catálogo, manifiesto/basin/streams del piloto y requerimientos sin `numpy`/`rasterio`. Worker: añade el diseño, cauces OSM y `dem`, `d8`, `slope`, `hand-1km2`, `channels`, `upstream-area` recortados. Las teselas originales de aproximadamente 40–50 MB no forman parte del paquete. No se recalcula la hidrología completa en cada ciclo.

Restaurar con el hash de la entrega revisada:

```powershell
npm.cmd run api:bundle -- restore --archive tmp/api-runtime.zip --destination tmp/api-runtime --sha256 'REEMPLAZAR-POR-SHA256-DE-64-CARACTERES'
npm.cmd run api:bundle -- restore --archive tmp/worker-runtime.zip --destination tmp/worker-runtime --sha256 'REEMPLAZAR-POR-SHA256-DE-64-CARACTERES'
```

Sustituir cada texto entre comillas por el hash real que produjo la construcción del paquete correspondiente. La restauración exige un directorio que no exista y valida el ZIP completo antes de crearlo. El hash comprueba integridad; obtenerlo de la entrega revisada, no de una fuente desconocida. Los archivos conservan su procedencia y las limitaciones del terreno.

En un entorno limpio con `uv` disponible:

```powershell
uv sync --project tmp/api-runtime --locked --no-dev --group postgres
uv sync --project tmp/worker-runtime --locked --no-dev --group postgres --group geo
```

También se incluye `requirements.txt` por perfil para el alojamiento que lo necesite. El paquete conserva `src/vigia_api`, `pyproject.toml` y el lock; la aplicación editable se instala desde el directorio restaurado. El punto ASGI es `app:app`; `app.py` establece la raíz de datos del paquete antes de importar la API. Los paquetes no cargan el `.env.local` de la computadora de origen.

Para el worker, establecer su raíz de datos y las variables del entorno elegido y ejecutar **un ciclo**:

```powershell
uv run --project tmp/worker-runtime --locked --no-dev --group postgres --group geo python -m vigia_api.cli refresh-pilot
```

`--watch` queda para procesos locales persistentes; no usarlo dentro de Actions. El ciclo tiene lease de 20 minutos: configurar el job con timeout inferior, por ejemplo 10 minutos. Si el cálculo o la subida tarda demasiado, se rechaza la publicación vencida; no se amplía la vigencia para ocultar el retraso. El SHA del código se suministrará desde la versión revisada del workflow. Los resultados siguen siendo reconstrucciones exploratorias, no predicción validada.

## 4. Diagnóstico

- `/health`: compatibilidad de servicio y conteos; no demuestra frescura del motor.
- `/api/v1/pipeline/status`: referencia, vigencia, frescura, último intento y fallo saneado. No expone claves, rutas, descripción de reportes ni identidad del worker.
- `/ready`: 200 si hay una publicación vigente; 503 y `reports_only` cuando el servicio de reportes puede seguir pero prevención no está vigente.

`objects_checked=false` significa que el diagnóstico consulta metadatos: leer las cuatro capas y comprobar hashes es otra prueba. Un fallo de objetos no debe cambiarse por demos. Un intento fallido permanece como antecedente aunque el siguiente funcione; leer también el estado del último intento y publicación, no solo la existencia de un fallo histórico.

## 5. Pruebas y evidencia

```powershell
npm.cmd run api:lint
npm.cmd run api:test:geo
npm.cmd run api:check:citizen
npm.cmd test
npm.cmd run test:mobile-network
npm.cmd run validate:evidence
npm.cmd run dataset:check -- --tracked
```

Con `VIGIA_TEST_DATABASE_URL` exclusivo y grupos geo/postgres disponibles, el backend ejecuta configuración, objetos, paquetes, recuperación/concurrencia y lectura HTTP entre procesos separados. Sin PostgreSQL, los casos que dependen de él no acreditan paridad completa. Los tests de Storage usan transporte simulado y un servicio local compatible; no consumen una cuenta externa. La meteorología del test integrado es una captura congelada y se declara histórica.

CI añade `remote-preparation`: PostgreSQL efímero, pruebas de API/worker y una instalación API limpia que comprueba que no se instalaron NumPy/Rasterio. Se conserva JUnit como artefacto. Ver la [entrega](../project/milestones/preparacion-remota-entrega.md) para resultados y hallazgos.

## Siguiente fase

Elegir y configurar proveedor, importar/aplicar esquema con respaldo, crear bucket privado y permisos, comprobar los secretos por proceso, trasladar o publicar insumos/resultados, y probar HTTPS/CORS/cookie segura del personal. Después conectar el job programado y hacer la aceptación cloud con las cuatro capas, reportes y recuperación. APK firmado, publicación web, backups remotos, retención y Gemini real pertenecen a esa fase; no se declaran configurados aquí.
