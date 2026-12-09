# Cierre técnico de H09 local

Fecha: 9 de diciembre de 2026. Rama: `feat/h09-completion`, basada en `d440bfe` de `dev`.

La revisión anterior identificó un conflicto concurrente y B2/C/D/E pendientes. El líder solicitó completar el hito y después delimitó la entrega: **«todavía no usemos Supabase, todo local por ahora»**. Se aplica la [decisión 0004](../../decisions/0004-h09-cierre-local.md). El alcance original de nube permanece aplazado para la preparación de H11.

## Implementado

- Conflictos concurrentes de instantáneas y capturas; un ID con contenido distinto ya no obtiene éxito silencioso.
- Envíos con clave opcional por modo, conservada en reintentos del mismo formulario. Contenido distinto con una clave usada devuelve 409; fallos de almacenamiento devuelven 503 sin confirmar recepción.
- SQLite v4 compatible con la migración v3; importación PostgreSQL explícita, simulada por defecto, reanudable y con origen de solo lectura. Conserva IDs, fechas, modos y hashes.
- Objetos locales con originales, entradas, diseño, capas, trazas y manifiestos. Comprobación de integridad; registro de capturas y ejecución en PostgreSQL.
- Publicación completa y transaccional de las cuatro capas; ciclos PostgreSQL con exclusión entre workers, fallos, recuperación y vigencia original. La API obtiene resultados de objetos, sin depender de las capas del checkout.
- Exportación reproducible con tres conjuntos separados: resultados, lluvia por cuadrícula efectiva y declaraciones ciudadanas sin verificar. Incluye fuentes por hash y excluye demostraciones/filas sin clasificar de las declaraciones reales por defecto.
- Cluster de desarrollo propio, contraseña generada y configuración privada fuera de Git. Arranque, parada y estado reproducibles.
- La API HTTPS o el modo público explícito no sustituyen una caída por un servidor ficticio. Se conserva el respaldo etiquetado del desarrollo HTTP local.

## Comprobaciones de esta entrega

| Comprobación | Resultado |
| --- | --- |
| Suite completa del backend, geo + PostgreSQL 18.1 en Windows | **123 aprobadas, 0 fallos, 0 omisiones** |
| Regresión de importación concurrente, contenido igual y diferente | Aprobada en dos conexiones reales |
| Importación SQLite v3: simulación, aplicación repetida, IDs/modos/hashes y origen intacto | Aprobada |
| Reporte idempotente y conflicto de contenido, SQLite y PostgreSQL | Aprobada |
| Publicación completa, objeto faltante, exclusión entre workers, fallo y recuperación | Aprobada |
| Dataset: hashes, selección de declaraciones reales y versión reproducible | Aprobada |
| `npm.cmd test` | **58 aprobadas** |
| `npm.cmd run test:mobile-network` | **9 aprobadas** |
| `npm.cmd run mobile:typecheck` | Aprobado |
| Ruff y formato del backend | Aprobados |
| `npm.cmd run validate:evidence` | Aprobado |
| Exportaciones web y Android, un worker Metro, modo offline | Aprobadas; exportación Android es bundle, no APK instalada |
| `api:check:h09`, HTTP y repositorio móvil de producción | Aprobado; servidor temporal propio y clientes simulados |
| Ciclo nuevo de Open-Meteo publicado en la base local | Referencia `2026-12-09T14:00:00.000Z`, ejecución `20261209T142400584660Z` |

La suite usa exclusivamente una base temporal `vigia_test_h09b`, separada del cluster `vigia_dev` creado para desarrollo. Se detuvo el servidor temporal al terminar. Los límites del sandbox que impidieron iniciar procesos en los primeros intentos se resolvieron repitiendo las comprobaciones con permisos; no se contabilizan como errores de la aplicación.

La comprobación HTTP está versionada en `scripts/check-h09-local.mjs` y su [resultado](../../../data/evidence/local-integration/h09-2026-12-09T14-25-36-892Z.json). Consulta las cuatro capas reales de fuente, envía solo una demostración con clave de envío, reinicia el servidor, comprueba persistencia/aislamiento y recupera conexión. No equivale a dos teléfonos físicos.

## Datos que quedan locales

- Conexión: `apps/api/.env.local`, privada e ignorada por Git.
- Base propia: `data/runtime/local-postgres`; objetos: `data/runtime/objects`.
- La aceptación dejó **un reporte de demostración y ningún reporte real ficticio** en la base de desarrollo.
- La primera exportación `data/processed/h09-local-export-1` contiene 312 resultados, 16 filas de lluvia y cero declaraciones reales. Conservar los archivos y sus fuentes; no se suben a Git.
- La captura nueva y sus resultados permanecen locales con su fecha y hashes. Las pruebas de reconstrucción siguen usando el catálogo reproducible ya versionado; no requieren esta descarga nueva.

## UX/UI de la modificación móvil

El formulario conserva las pantallas y componentes existentes. El cambio guarda en memoria la clave y fecha de un envío fallido, para reintentar sin duplicar; confirma éxito solo con recibo válido. Cambiar servidor, modo, zona, categoría o descripción genera otro envío. Un formulario nuevo o reinicio de la app no conserva ese intento. Se comprobaron transporte, tipos y exportaciones; la accesibilidad/rendimiento físicos de H08 siguen pendientes y no se presentan como certificados aquí.

## Estado y siguiente trabajo

**Cierre técnico de H09 local.** Supabase, Storage remoto, API HTTPS, automatización remota, independencia de la computadora y distribución Android/web quedan aplazados. H08 y H10 conservan sus verificaciones propias. El índice permanece exploratorio, con parámetros provisionales, emisión desconocida y modo `historical_replay` incluso cuando utiliza lluvia reciente.

La siguiente persona puede seguir [H09_LOCAL](../../team/H09_LOCAL.md) para iniciar su base, aplicar migraciones, publicar un ciclo y exportar el dataset. La preparación de H11 deberá recuperar íntegramente los criterios de nube aplazados, definir el uso inicial y la publicación de la versión.
