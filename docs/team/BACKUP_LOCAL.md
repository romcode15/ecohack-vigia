# Respaldo y recuperación de PostgreSQL local

Procedimiento para el cluster propio creado por `db:local:init` en Windows. Para otra conexión se debe usar su host, puerto, usuario y herramientas correspondientes. No cambiar de servidor ni sobrescribir una base para probar un respaldo.

## Antes de migrar

1. Detener API y workers anteriores. Mantener PostgreSQL activo.
2. Localizar el estado en `data/runtime/local-postgres/vigia-cluster.json` y la conexión privada en `apps/api/.env.local`. La contraseña que solicita `-W` es la de esa conexión; no enviarla al chat ni incluirla en comandos versionados.
3. Crear un respaldo nuevo, sin sobrescribir el anterior:

```powershell
$cluster = Get-Content -LiteralPath data/runtime/local-postgres/vigia-cluster.json -Raw | ConvertFrom-Json
$backupDir = Join-Path (Get-Location) ('data/runtime/backups/manual-' + (Get-Date -Format yyyyMMdd-HHmmss))
New-Item -ItemType Directory -Path $backupDir -ErrorAction Stop | Out-Null
$dumpPath = Join-Path $backupDir 'vigia_dev.dump'
& (Join-Path $cluster.bin 'pg_dump.exe') -h 127.0.0.1 -p $cluster.port -U $cluster.user -d $cluster.database -W --format=custom --file $dumpPath
if ($LASTEXITCODE -ne 0) { throw 'El respaldo fallo; no aplicar migraciones.' }
& (Join-Path $cluster.bin 'pg_restore.exe') --list $dumpPath | Set-Content -LiteralPath (Join-Path $backupDir 'inventory.txt')
if ($LASTEXITCODE -ne 0) { throw 'El archivo no puede inspeccionarse; no aplicar migraciones.' }
if (Test-Path -LiteralPath data/runtime/objects) {
    Copy-Item -LiteralPath data/runtime/objects -Destination $backupDir -Recurse -ErrorAction Stop
}
Get-FileHash -LiteralPath $dumpPath -Algorithm SHA256 | Format-List | Out-File -LiteralPath (Join-Path $backupDir 'sha256.txt')
```

El dump contiene la base; `objects/` conserva archivos referenciados desde ella. Guardar también la configuración privada de recuperación en un lugar protegido, conservando el original. Los roles pertenecen al cluster: restaurar en otro servidor exige preparar roles/permisos. El inventario y el hash verifican lectura/integridad del archivo, pero no sustituyen una restauración.

## Comprobar una restauración

Con las variables del bloque anterior todavía disponibles, crear una **base temporal nueva** en el mismo cluster:

```powershell
$restoreDb = 'vigia_test_restore_manual_' + (Get-Date -Format yyyyMMddHHmmss)
if (-not $restoreDb.StartsWith('vigia_test_restore_manual_') -or $restoreDb -eq $cluster.database) { throw 'Destino de prueba incorrecto.' }
& (Join-Path $cluster.bin 'createdb.exe') -h 127.0.0.1 -p $cluster.port -U $cluster.user -W --template=template0 $restoreDb
if ($LASTEXITCODE -ne 0) { throw 'No se creo el destino; no continuar.' }
& (Join-Path $cluster.bin 'pg_restore.exe') -h 127.0.0.1 -p $cluster.port -U $cluster.user -W --dbname $restoreDb --exit-on-error --single-transaction $dumpPath
if ($LASTEXITCODE -ne 0) { throw 'La restauracion de prueba fallo; conservar el origen.' }
```

Revisar las tablas, versiones y registros restaurados con pgAdmin u otra conexión a **esa base temporal**, comparándolos con el origen anterior a migrar. Comprobar también los hashes de la copia de objetos. No usar `--clean` ni apuntar esta restauración a `vigia_dev`. El prefijo `vigia_test` no autoriza mezclar esta copia privada con las pruebas automáticas del proyecto.

La actualización del 10 de diciembre incluyó una comparación exacta de las 16 tablas antes/después y 51 objetos, documentada en la [entrega de actualización local](../project/milestones/actualizacion-local-0003.md). Esa aceptación corresponde al equipo del líder, no a todas las instalaciones.

## Aplicar y continuar

Después de aceptar el respaldo, ejecutar desde la raíz `npm.cmd run api:db:migrate -- --dry-run`, revisar el destino y aplicar con `npm.cmd run api:db:migrate`. Comprobar `api:status` y reiniciar únicamente el código actualizado.

Volver a un commit antiguo no revierte el esquema. Si hace falta recuperar, detener escritores y preparar una restauración controlada en un destino elegido; no borrar la base original ni sus objetos como primer paso. Bases, contraseñas y respaldos son privados y están excluidos de Git.
