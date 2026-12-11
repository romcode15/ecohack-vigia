# Programación del motor en la nube

El worker funciona desde `workflow_dispatch` y publicó una captura real con su rol limitado. El archivo `refresh-risk.yml` existe en `main`, está activo, Actions está permitido y la variable de habilitación es verdadera. Al comprobarlo durante la aceptación todavía no aparecía ningún run con evento `schedule`, pese a transcurrir varios horarios. Se hizo también un push normal del lanzador, sin cambiar su frecuencia; no se declara que eso haya resuelto la ausencia de eventos.

La alternativa mantiene el cálculo en Actions y utiliza Supabase Cron únicamente para enviar el disparo HTTP. No calcula amenazas en PostgreSQL ni transfiere reportes. [Supabase documenta Cron](https://supabase.com/docs/guides/cron) y su combinación con [pg_net/Vault](https://supabase.com/docs/guides/functions/schedule-functions).

## Material revisable y acceso

[SQL operativo](../../deploy/postgres/dispatch-scheduler.sql): activa `pg_cron`/`http`, crea un esquema operativo privado, una función con URL/repositorio/ref fijos y un registro de intentos sin credenciales. API, worker y roles ciudadanos no tienen acceso a la función ni a la tabla. El SQL no contiene un token ni activa una tarea por sí solo.

Requiere un token **fine-grained** de GitHub, exclusivo de `ecohack-vigia`, con **Actions: Read and write** y la lectura de metadatos predeterminada; sin permisos de Contents, Administration o Secrets. Se configuraría en un archivo privado y después en Vault, sin copiar el token amplio existente del remoto Git a Supabase. La caducidad y renovación deberán quedar documentadas.

## Condiciones de activación

1. Autorización del propietario para las extensiones, el secreto de Vault y la tarea operativa.
2. Comprobar el token restringido y mantener el secreto fuera de SQL versionado, logs y frontend.
3. Verificar despacho HTTP 204 y finalización de Actions. Encolar una petición con `pg_net` no demuestra que GitHub la aceptó.
4. Observar una ejecución realmente iniciada por el reloj de Supabase, con su registro y el run correspondiente. Un despacho manual no se presenta como una ejecución automática.
5. Fijar la cadencia aceptada y comprobar idempotencia. El control de concurrencia/lease y una publicación por referencia evitan duplicados si el cron nativo de GitHub empieza a funcionar también.

El propietario autorizó y activó el respaldo el 11 de diciembre. El job `vigia-worker` utiliza `7,22,37,52 * * * *` (UTC). La revisión calculada sigue fijada por `VIGIA_RELEASE_SHA`, después de CI y despliegue. La prueba temporal `vigia-worker-proof` se elimina después de su único disparo. El recibo F5 registra el resultado, sin confundir un despacho aceptado con un cálculo terminado.

Los eventos iniciados por Supabase aparecen en GitHub como `workflow_dispatch`, aunque el origen sea un temporizador. Solo el cron propio de GitHub genera `schedule`. Este último conserva la misma cadencia como respaldo redundante. Concurrencia, lease y reconciliación evitan publicaciones duplicadas. Una publicación vencida conserva sus fechas y deja de ofrecer estimación vigente.

## Operación y recuperación

Vault contiene `vigia_worker_github_dispatch`. GitHub informó su vencimiento el **10 de enero de 2027 a las 01:09:12 de Ecuador**. Renovar antes de esa fecha mediante conexión de propietario y parámetros SQL; nunca escribirlo en el texto del job, logs o repositorio. El perfil local `apps/api/.env.github-dispatch.local` está ignorado por Git. No se reutilizó el token amplio del remoto.

Consultar `cron.job_run_details` y los campos `http_status`, `source`, `requested_at` y `transport` de `vigia_ops.worker_dispatches`; exigir HTTP 204. Después comprobar el run y su artefacto `cloud-cycle-result.json`, referencia, vigencia y las cuatro capas públicas.

El transporte final usa [la extensión HTTP de Supabase](https://supabase.com/docs/guides/database/extensions/http), con conexión limitada a cinco segundos y petición a quince. Solo envía el disparo, no ejecuta el motor en PostgreSQL. La prueba inicial utilizó `pg_net`; al revisar sus grants por defecto se sustituyó por HTTP para que el token no se almacene en una cola compartida. El secreto solo se obtiene dentro de la función privada desde Vault. Los registros iniciales conservan `transport=pg_net`; los finales usan `http`. La extensión `pg_net` permanece instalada pero no se usa para este programador.

Para detener solo este respaldo: `SELECT cron.unschedule('vigia-worker');`. Para detener ambos relojes, cambiar también `VIGIA_WORKER_ENABLED` a `false` en GitHub. No borrar datos ni prolongar vigencias para revertir.

La restauración F5 cubre esquema y datos de aplicación, no Vault, roles o cron. Después de recuperar un proyecto cloud se reaplica el SQL operativo con propietario, se configura un token nuevo en Vault y se crea el job siguiendo el comentario de activación del SQL. Comprobar nuevamente reloj, HTTP, workflow y API. [Guía operativa F5](../team/F5_CLOUD_OPERATIONS.md).
