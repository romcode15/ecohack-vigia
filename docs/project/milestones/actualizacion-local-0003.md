# Actualización local a PostgreSQL 0003

Fecha: 10 de diciembre de 2026, Ecuador. Alcance: computadora del líder. Código usado al migrar: `31e7405f19e6bc3205a7e99eb91db8fbec1053f2`, preparación remota integrada mediante PR #35.

## Trabajo comprobado

- Se actualizó el checkout a `dev`; no había API ni worker anteriores ejecutándose.
- Se conservó el cluster local existente y se respaldó `vigia_dev` en formato custom, junto con sus objetos. No se recreó la base ni se copiaron credenciales a Git.
- El respaldo se restauró en una base temporal nueva del mismo cluster; las 16 tablas coincidieron exactamente con el origen.
- Se copiaron y verificaron por SHA-256 51 objetos, con 2.189.404 bytes en total.
- El dry-run identificó únicamente `0003`. Se aplicó y se compararon las columnas anteriores contra el respaldo restaurado: los registros existentes se conservaron, incluidos los dos reportes de demostración presentes en ese momento.
- La revisión final mostró versiones `0001`, `0002`, `0003`, sin migraciones pendientes. La base temporal de restauración se eliminó después de completar la aceptación; el respaldo se conserva.

## Aceptación funcional

La API respondió por HTTP en localhost: health, estado, readiness, pipeline, reportes reales, zonas provinciales y acceso al panel. Un ciclo del worker consultó la fuente meteorológica y publicó `20261210T150212535746Z`; repetirlo devolvió `already_published`.

Se leyeron las cuatro capas de 78 celdas y se comprobaron contrato y hash contra PostgreSQL. Los objetos anteriores conservaron sus hashes y no se añadieron reportes para probar los endpoints.

La referencia del ciclo fue el **10 de diciembre de 2026 a las 10:00 de Ecuador**, con vigencia hasta las 11:00 de ese día. Son fechas históricas de esta comprobación, no una declaración de vigencia actual. La ejecución conserva `historical_replay`: no acredita exactitud predictiva, operación continua ni un despliegue remoto. El worker se probó con un ciclo; no quedó un proceso continuo como parte de esta aceptación.

## Evidencia y continuación

El registro privado se conserva localmente en `data/runtime/backups/pre-0003-20261210T145951Z/`: dump, copia de objetos, `backup-manifest.json`, `acceptance-http.json`, `upgrade-result.json` y README. No se publica ese directorio porque contiene una copia de la base y archivos privados de recuperación.

Los demás integrantes deben [actualizar su propia copia](../../team/LOCAL_SETUP.md#5-actualizar-una-copia-existente) y comprobar sus migraciones. No asumir que clonar/pullar Git actualiza PostgreSQL ni que un downgrade de código revierte el esquema. La siguiente integración remota sigue los [pendientes](../PENDING.md) y la [guía de preparación](../../team/REMOTE_PREPARATION_LOCAL.md).
