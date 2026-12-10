# Consolidación documental y revisión de repo/local

Fecha: 10 de diciembre de 2026. Referencia funcional revisada: `dev`, commit `274c1f931d58a4ad9d6cc391db12376ea08bfbfa` (PR #39). Rama de esta entrega: `docs/guia-equipo-actualizada`. Alcance de cambios: documentación; no se modifican funciones, contratos ni bases como parte de la consolidación.

## Organización aplicada

| Información | Referencia principal |
| --- | --- |
| Índice y clasificación | [docs/README](../../README.md) |
| Entrada al trabajo del equipo | [START_HERE](../../team/START_HERE.md) |
| Instalar, actualizar y arrancar | [LOCAL_SETUP](../../team/LOCAL_SETUP.md) |
| Respaldo y recuperación | [BACKUP_LOCAL](../../team/BACKUP_LOCAL.md) |
| Estado y trabajo no completado | [STATUS](../STATUS.md) y [PENDING](../PENDING.md) |
| Historial de migración local | [Actualización 0003](../milestones/actualizacion-local-0003.md) |

Se corrigieron: clonación explícita de `dev`, instalación de grupos geo/postgres, diferencias entre primera preparación y actualización, esquema vigente, tres terminales API/worker/Expo, respaldo opcional del canal interno, rutas retiradas, moderación humana ya disponible, archivos de entorno y frecuencias de actualización. Se retiraron requisitos fijos de versiones de Expo Go/iOS que podrían quedar obsoletos, manteniendo el SDK 58 del proyecto y enlaces oficiales.

El README principal conserva la propuesta en futuro por instrucción del líder, con enlaces al estado real. ROADMAP se identifica como planificación inicial, cuya numeración cambió durante el desarrollo. No se reescriben las pruebas ni decisiones de hitos antiguos como si fueran resultados actuales.

## Verificaciones

- Se contrastaron comandos con `package.json`, los lanzadores y el código vigente. Se comprobaron los enlaces relativos y sus anclas, y la sintaxis de todos los bloques PowerShell de los documentos modificados; se corrigieron marcadores `<SHA-DEL-PAQUETE>` que PowerShell interpretaba como operadores.
- `validate:evidence` y `dataset:check -- --tracked` aprobados. Dataset conservado: 9 ejecuciones, 5 muestras distintas, 1.560 filas de riesgo y 80 de lluvia. Las capturas nuevas locales no se añadieron automáticamente.
- Se verificó que `origin/dev` no tenía novedades respecto al código local. Su [CI de referencia](https://github.com/romcode15/ecohack-vigia/actions/runs/48589656391) estaba aprobado.
- Al revisar el entorno, PostgreSQL y la API estaban detenidos. Se arrancó temporalmente el cluster existente y una API de auditoría: esquema 0001–0003 sin pendientes, health y listado de reportes HTTP 200, cuatro capas de 78 celdas leídas y verificadas por hash. No se escribieron reportes ni se descargó meteorología nueva.
- El pipeline indicó `expired` y readiness 503, coherentes con un ciclo antiguo y ausencia de worker continuo. La API de prueba y el cluster se dejaron detenidos al terminar, como al empezar. Esto comprueba recuperación/lectura, no una estimación vigente ni una ejecución continua.

La evidencia local de esta revisión está en `tmp/team-docs-check.json`, `tmp/team-docs-powershell.json` y `tmp/docs-local-audit.json`. No se acredita una instalación nueva en otra computadora ni una prueba física actual; los checks estáticos no sustituyen esos recorridos. No se repite una suite de ejecución solo por cambios Markdown; GitHub ejecutará sus verificaciones al publicar el PR.

## Siguiente trabajo

Probar el canal público y ensayar API → worker → mapa → reporte → moderación en un entorno de aceptación con datos vigentes. Revisar el lenguaje de la selección de zonas, sin añadir nombres de barrios no comprobados. La optimización concurrente conserva una prueba propia pendiente. Después continuar la integración remota; Gemini real, fotos, simulador y push no se dan por implementados.
