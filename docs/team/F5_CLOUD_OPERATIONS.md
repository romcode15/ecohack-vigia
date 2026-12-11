# Operar el candidato HTTPS de Vigía

Origen: **https://ecohack-vigia.vercel.app**. Proyecto Vercel `ecohack-vigia`, equipo `vigia10`, plan Hobby. Supabase conserva el esquema privado `vigia` y bucket privado `vigia-objects`.

Esta guía no cambia los comandos de desarrollo local. No reemplazar `apps/api/.env.local` por el perfil cloud ni ejecutar pytest contra Supabase.

## Responsabilidades y versiones

Web y FastAPI se empaquetan juntas y se publican bajo el mismo origen. `public/` se sirve desde CDN; las rutas ciudadanas se reescriben a su `index.html`. `/api/v1`, `/admin`, `/health` y `/ready` conservan sus rutas de backend. No se usa un proxy entre dos dominios ni se guardan credenciales ciudadanas en JavaScript.

La API es ligera: lee capas ya calculadas, recibe reportes, gestiona moderación/evidencia, suscripciones y bandeja. El motor geográfico corre un ciclo acotado en Actions. Un despliegue no ejecuta migraciones ni importa las bases del equipo. `/api/v1/release` y `/api/v1/status` permiten comprobar la revisión publicada.

La aplicación sigue con parámetros provisionales y emisión meteorológica desconocida cuando la fuente no la declara. No hay proveedor push activado: F6 sigue pendiente, y las pantallas nuevas requieren aceptación física F7.

## Configuración privada

- `.env.supabase.local`: conexión del propietario, usada solo para migración/respaldo/administración.
- `.env.supabase.runtime.local`: conexiones distintas `vigia_api_runtime` y `vigia_worker_runtime`, sin privilegios de propietario, creación de roles ni objetos del esquema. `deploy/postgres/runtime-permissions.sql` registra los permisos y políticas; no contiene contraseñas. Reaplicar permisos después de añadir tablas, tras revisar la nueva superficie.
- `.env.vercel.local`: token de despliegue. Su caducidad sigue la elegida en Vercel; renovarlo antes de vencer y actualizar el Secret de Actions. Vencer el token no equivale a detener la web ya publicada, pero impide nuevos despliegues autorizados con él.
- Vercel: las credenciales del backend están cifradas y solo se asignan a producción. Las previews no reciben estas credenciales automáticamente.
- GitHub: los secretos del worker/Storage/despliegue pertenecen al entorno `vigia-cloud`. Ninguno entra en el bundle web ni en los artefactos públicos de CI.

Todos los archivos `.env.*.local`, certificados locales, dumps y logs privados quedan fuera de Git. El artefacto incluye únicamente el certificado CA público verificado y código/recursos permitidos. `cloud:build` busca credenciales reales y archivos privados antes de permitir el paquete.

## Panel administrativo

El primer administrador cloud fue creado de forma independiente, tras elección del líder. Su usuario y contraseña generada están únicamente en `apps/api/.env.staff-cloud.local`, que no se publica ni se importa en el frontend. Abrir https://ecohack-vigia.vercel.app/admin para ingresar. Los nombres de usuario admiten letras minúsculas, números y guion bajo.

Se comprobaron login, cola privada, cookie segura y logout por HTTPS sin crear ni aprobar reportes ficticios. No se concedió automáticamente permiso de evidencia ni se activó coordinación. El administrador decide después quién revisa evidencia y durante qué ventanas; las contraseñas de moderadores y sus permisos no se comparten en Git.

## Publicar un cambio

1. Crear rama/PR y ejecutar el CI. Conservar migraciones aditivas, contratos 0.1.3 y `alerts-2`, y actualizar app/API de forma compatible.
2. Elegir el SHA completo revisado. El workflow `Publicar servicio revisado` exige un CI correcto de `dataset.yml` para ese SHA antes del despliegue.
3. Ejecutarlo manualmente desde Actions indicando `revision`. Construye API con dependencias fijadas y Expo Web público, configura el SHA, publica y comprueba HTTPS. No hay un segundo despliegue automático por la integración Git de Vercel.
4. Comprobar las cuatro capas, sesiones y bandeja. Solo después actualizar `VIGIA_RELEASE_SHA`, que usa el worker. No seleccionar código no revisado de un PR externo para un job con secretos.

Construcción manual revisable, sin desplegar ni escribir en la base:

```powershell
$revision = git rev-parse HEAD
npm.cmd run cloud:build -- --origin https://ecohack-vigia.vercel.app --output tmp/servicio-revisado --revision $revision
```

La salida debe ser una carpeta nueva dentro de `tmp`. No ejecutar el build normal de Expo apuntando a una API local para publicarlo en Vercel. Las herramientas cloud no cambian el modo de desarrollo de los demás integrantes.

## Motor programado

`Actualizar prevención` usa `refresh-risk.yml`, con concurrencia única y timeout de 10 minutos, inferior al lease de 20. Se programa a los minutos **07, 22, 37 y 52 de cada hora UTC**. El backend solo captura/calcula una vez por referencia horaria; las repeticiones comprueban y recuperan trabajos sin duplicar publicaciones. No es un proceso permanente.

El lanzador debe existir en la rama predeterminada `main`; el código ejecutado se fija mediante `VIGIA_RELEASE_SHA`. Publicar ese archivo operativo no promueve toda la app a `main`. `VIGIA_WORKER_ENABLED=false` detiene los siguientes ciclos sin borrar publicaciones ni reportes. El workflow verifica la CA y usa TLS completo.

GitHub puede demorar o descartar un disparo programado. Se activó además un [programador de respaldo en Supabase](../deployment/SCHEDULER.md), con token restringido en Vault y la misma cadencia. El cálculo continúa en Actions. El respaldo se comprobó desde el reloj real, no solo con un despacho manual. El cron expresa intentos; no garantiza disponibilidad continua ni una alarma inmediata. Las capas vencen al terminar su hora de referencia: habrá falta de estimación entre ese vencimiento y una nueva publicación si el ciclo llega después. Nunca ampliar fechas para ocultar ese intervalo.

Consultar `/api/v1/pipeline/status` y el último run de Actions. `/health` puede responder 200 mientras `/ready` responde 503 porque no hay prevención vigente. Los reportes siguen funcionando si su almacenamiento está disponible. Los resultados saneados del ciclo se guardan como artefactos; no se suben capturas crudas o bases privadas al repositorio.

El campo heredado `capabilities.scheduled_updates=false` de `/api/v1/status` indica que la API no incorpora un temporizador propio; no monitoriza el reloj externo de Supabase/Actions. Usar los registros del programador y la vigencia del pipeline para comprobar esa operación.

## Respaldo y restauración comprobable

Con PostgreSQL local propio activo y el perfil de propietario cloud configurado:

```powershell
npm.cmd run db:local:start
npm.cmd run cloud:backup
```

El comando descarga un dump del esquema `vigia` y los objetos del bucket, verifica hashes, crea una base local **nueva** `vigia_test_cloud_restore_*`, restaura y compara todas las filas. Elimina únicamente esa base temporal después de la comprobación; no sobrescribe la base habitual ni modifica la fuente remota. Los respaldos y logs permanecen privados en `data/runtime/backups/` y `tmp/`.

El dump original de Supabase contiene metadatos de columna `pg_attver` no admitidos por PostgreSQL estándar. Se conserva intacto. Para la comprobación portable, se crea el esquema con las migraciones versionadas y se restauran sus datos originales; todas las tablas deben coincidir. Propietarios, contraseñas y ACL de ejecución no se restauran desde ese ensayo local: en una recuperación real se revisan/reaplican `runtime-permissions.sql` y los Secrets privados correspondientes antes de abrir la API.

Una verificación local no acredita que un proyecto Supabase distinto ya se haya restaurado. Para recuperar el servicio real, primero restaurar a un destino nuevo, comprobar esquema/datos/objetos y permisos, y después cambiar las conexiones de API/worker de forma coordinada. Conservar el destino anterior hasta aceptar el nuevo. No usar una operación destructiva sobre producción como prueba.

## Comprobaciones y reversión

```powershell
npm.cmd run test:cloud
npm.cmd run api:check:f1 -- --api-url https://ecohack-vigia.vercel.app
npm.cmd run cloud:check
```

La última prueba usa navegador real y una instalación anónima temporal, verifica consentimiento/cookie/preferencias/bandeja y la desvincula. No crea reportes ni demuestra recepción push o teléfonos físicos. Requiere Playwright y su navegador; en Windows usa Edge.

Para revertir, seleccionar un despliegue anterior compatible en Vercel y fijar el worker a su SHA compatible. Las migraciones aditivas permanecen; no borrar tablas para volver de versión. Las rutas, cookie, contratos y origen deben seguir siendo compatibles. Gemini, firma Android y proveedores push se configuran en sus fases posteriores.
