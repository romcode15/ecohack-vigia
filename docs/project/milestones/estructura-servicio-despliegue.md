# Entrega documental · Estructura del servicio y despliegue

Fecha: 10 de diciembre de 2026. Base inspeccionada: `dev` después de PR #41, `66cdd72`. Rama de trabajo: `docs/estructura-servicio-despliegue`.

## Resultado

Se documentó la [ruta F1–F7](../release-v1/README.md), con dependencias, módulos de partida/propuestos, pruebas y condiciones de cierre. La [decisión 0009](../../decisions/0009-servicio-territorial-y-despliegue.md) fija prevención territorial delimitada y gestión provincial, con avisos reales como parte de la entrega.

Se añadieron el [contrato propuesto de avisos](../../contracts/avisos-notificaciones-v1.md) y la [arquitectura objetivo](../../deployment/ARCHITECTURE.md). Se actualizaron pendientes, estado, índices y entradas de equipo. El guion físico se ajustó a las tres pestañas actuales, sin dar por aceptadas pantallas nuevas.

## Comprobaciones

- Inspección del contrato GeoJSON y validadores: la salida actual `captured_model_series` sigue siendo reconstrucción; un simple cambio de indicador no completa F1.
- Inspección de publicación, rutas y capacidades: no hay emisión operativa ni transporte push implementados; las favoritas siguen locales.
- Revisión de tablas/migraciones existentes para proponer entidades aditivas, sin crear tablas o endpoints vacíos.
- Verificación de enlaces relativos, anclas, scripts npm citados y bloques PowerShell de los documentos modificados/nuevos, sin errores.
- Revisión de diferencias y espacios con `git diff --check`, sin errores. Consulta de documentación oficial de proveedores enlazada junto a las condiciones relevantes.

La entrega es documental. No cambia el comportamiento del motor, API ni cliente; no requiere migración o reinstalación. No se ejecutaron nuevas capturas, llamadas push, configuraciones Supabase/Vercel ni pruebas físicas. No se repitieron suites funcionales por este cambio de documentación. Los archivos de evidencia local ya presentes quedan fuera del cambio.

## Continuación

Todas las fases de esta ruta permanecen pendientes. Primer trabajo: **F1, contrato de procedencia/tiempo y recorrido operativo**, con ejemplos y pruebas que preserven las reconstrucciones. F2 puede desarrollarse en paralelo una vez revisado su contrato. Registrar las siguientes entregas por separado y actualizar STATUS con resultados obtenidos, sin cerrar fases por este plan.
