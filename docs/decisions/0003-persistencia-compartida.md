# Decisión 0003 · Persistencia compartida y permisos

**Actualización:** la [decisión 0004](0004-h09-cierre-local.md) fija el cierre local de H09 por instrucción del líder. La arquitectura de nube descrita aquí se conserva como propuesta aplazada.

**Moderación:** la [decisión 0006](0006-usuarios-moderacion.md) conserva el envío sin sesión e incorpora cuentas de gestión y filtro de publicación real. La proyección pública pasa a incluir únicamente aprobados; el estado de publicación se separa de la verificación del hecho.

Fecha: 9 de diciembre de 2026. Estado: propuesta para H09, Subfase A. El proyecto de Supabase todavía no existe; su creación se definirá en otro hito. Esta decisión fija el diseño para que conectarlo sea configuración y no una reescritura.

## Contexto

La v1 guarda reportes, capturas e instantáneas en SQLite local (esquema 3). El ciclo horario usa otro SQLite y publica capas en archivos locales. Funciona en una computadora, pero dos teléfonos en redes distintas no pueden compartir datos y el motor depende de la máquina del desarrollador. La [decisión 0002](0002-backend-storage-and-ingestion.md) dejó la migración multiusuario para cuando la operación lo requiera.

## Decisión

### Arquitectura

| Servicio | Responsabilidad | Credenciales |
| --- | --- | --- |
| Supabase PostgreSQL | Metadatos, reportes, ciclos, punteros y exportaciones en el esquema `vigia` | Solo backend y worker |
| Supabase Storage | Originales y resultados (respuestas meteorológicas, capas, trazas, manifiestos), bucket privado | Solo backend y worker |
| FastAPI en Vercel | Única puerta pública: validación, proyección pública, recepción de reportes | Cadena de conexión en variables del entorno |
| GitHub Actions | Ejecución finita del motor: captura, cálculo, validación, subida y publicación | Secretos del repositorio |
| App móvil | Consulta y envío solo a la API HTTPS | Ninguna: `EXPO_PUBLIC_*` solo lleva la URL pública |

Esta distribución se valida con una prueba pequeña (Subfase E) antes de trasladar todos los datos. Si una cuota o límite lo impide, se registra y se coordina la alternativa con el líder; no se cambia de stack ni se contrata un plan pago por cuenta propia.

### Flujo de datos

1. El worker reclama el ciclo en `pipeline_cycles` con la hora de referencia como clave idempotente (`INSERT … ON CONFLICT DO NOTHING`).
2. Descarga la fuente, sube los bytes originales a Storage sin normalizarlos y registra la captura con su URI y SHA-256.
3. Calcula las cuatro capas, las sube, vuelve a leerlas y marca `verified_at` solo si el hash coincide.
4. `vigia.publish_run()` cambia el puntero `latest_publication` únicamente si las cuatro combinaciones están verificadas. Un fallo se registra en `pipeline_failures` sin secretos ni datos personales.
5. La API lee el puntero y sirve la capa desde Storage; un resultado nuevo aparece sin volver a desplegar código.

### Vía de acceso: SQL desde el backend, no Data API

El backend usa SQL directo con el driver **psycopg 3** (grupo `postgres` de `pyproject.toml`). La Data API de Supabase no se usa para las tablas de Vigía:

- La validación (zona provincial, categoría, modo, fechas) y la proyección pública ya viven en FastAPI; duplicarlas en políticas RLS abriría dos fuentes de verdad.
- Las tablas están en el esquema `vigia`, que la Data API no expone por defecto (solo `public`).
- RLS queda **activado sin políticas** en todas las tablas y se revocan permisos a `anon` y `authenticated`. Es una defensa adicional: si alguien expusiera el esquema por error, los clientes seguirían sin acceso. Se usa `ENABLE` y no `FORCE`, para que el propietario (backend y worker) conserve el acceso.

Conexiones previstas:

| Componente | Modo de Supavisor | Motivo |
| --- | --- | --- |
| API en Vercel (serverless) | Transacción, puerto 6543 | Muchas conexiones cortas. No admite sentencias preparadas: psycopg se configura con `prepare_threshold=None` |
| Worker en Actions | Sesión, puerto 5432 | Una conexión durante la publicación, compatible con redes solo IPv4 |
| Pruebas locales | PostgreSQL local o proyecto de prueba | Base cuyo nombre empiece por `vigia_test` |

El host, el usuario y el ID del proyecto se copian del panel **Connect** de Supabase cuando exista el proyecto. No se inventan ni se escriben en el repositorio.

Transacciones y errores: cada solicitud usa una transacción corta. Un reporte solo se confirma al cliente después del `COMMIT`. Un error de base responde 503 sin detalles internos y no se reintenta en silencio dentro de la misma solicitud.

### Permisos y modos

- **Lectura pública** del mapa y de la proyección de reportes, sin cuenta, email ni GPS.
- **Envío de reportes anónimo**, sin sesión. Para evitar duplicados tras una respuesta perdida se propone una clave de envío (`submission_key`, UUID generado por el cliente), única dentro de cada modo. El control de abuso (límite por origen) queda para la Subfase E.
- El cliente nunca fija estados privilegiados: la base solo admite `review_status = 'pending'` hasta que exista la revisión humana en un hito posterior.
- `data_mode` del reporte (`real`, `demonstration`, `legacy_unclassified`) y `execution_mode` del motor (`demo`, `historical_replay`, `operational`) son dimensiones separadas. `legacy_unclassified` solo puede venir de una importación desde SQLite y nunca se reclasifica sola.
- Un servidor en modo demostración solo acepta demostraciones. Cambiar de hosting no convierte `historical_replay` en `operational`.

### Almacenamiento en código

`storage.py` define el contrato `Storage`. `SQLiteStore` (antes `Store`, nombre que se conserva) es la implementación de desarrollo y pruebas. `open_storage()` elige según el entorno:

- Sin `VIGIA_DATABASE_URL`: SQLite en `VIGIA_DB_PATH`.
- Con la variable: `PostgresStore` (Subfase B1). Si falta el driver o faltan migraciones, la API **se niega a arrancar** en lugar de escribir en un archivo local que se perdería en un servidor compartido. Las migraciones se aplican de forma explícita con `api:db:migrate`, nunca al arrancar.

La cadena de conexión no aparece en `repr`, registros ni mensajes de error. Ningún endpoint contiene SQL propio.

### Entornos

Pruebas y datos reales no comparten base. Las migraciones y semillas de prueba apuntan explícitamente a un proyecto o base de prueba, con identificadores reconocibles. Las pruebas de integración se niegan a correr si el nombre de la base no empieza por `vigia_test`.

## Pendiente para otras subfases

- **Vigencia y programación (Subfase D).** Hoy `latest-replay` vence al final de la hora de referencia: un cron en el minuto 15 deja cada hora unos minutos sin ciclo vigente, y Actions no garantiza puntualidad. La propuesta a discutir con el líder es que la API sirva el último ciclo publicado con su antigüedad y la vigencia de cada capa, sin prolongar fechas, y que la app muestre esa antigüedad en lugar de cambiar a datos de demostración.
- Política de tamaño y retención de Storage, y diccionario del dataset (Subfase C).
- Rama y revisión que ejecuta el workflow programado, coordinadas con el líder (Subfase D).

## Consecuencias

- La API de lectura se instala sin el grupo `geo`; solo el worker lo necesita.
- SQLite sigue sirviendo para desarrollo y para las 77 pruebas existentes sin cambios.
- Toda escritura privilegiada pasa por backend o worker; una clave privilegiada en el cliente queda descartada.
- Antes de crear el proyecto hay que revisar las condiciones vigentes del plan gratuito (tamaño de base y de Storage, pausa por inactividad, número de proyectos).
