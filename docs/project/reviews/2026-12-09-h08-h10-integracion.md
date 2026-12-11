# Revisión integrada H08/H10 sobre H09 local

Fecha: 9 de diciembre de 2026. Base `7a37327`, rama `fix/h08-h10-local-acceptance`. Resultado: candidato técnico comprobado; aceptación física pendiente según la [decisión 0005](../../decisions/0005-h08-h10-aceptacion-fisica.md).

## Correcciones

- La cobertura parcial, estilo y etiqueta del mapa se actualizan aunque no cambien los IDs. Las etiquetas se muestran como texto, sin interpretar HTML del servidor.
- Los mapas nativos y web reenvían geometrías después de recarga, documento listo y cambio de movimiento reducido. La selección ordinaria sigue siendo incremental.
- Se reparan textos UTF-8 del formulario conservando las claves y fechas de reintento de H09. Se descarta la incorporación de imports rotos y del backend PostgreSQL alternativo de la rama antigua.
- El protocolo declara H3 r8, que es la malla implementada. Se documentan fuentes, fechas, límites y salida descriptiva sin cambiar umbrales.
- Se incorporan un ejecutor de aceptación local aislado y una carga sintética reproducible de 100/1000 reportes para teléfonos.

## Comprobaciones realizadas

| Comprobación | Resultado y alcance |
| --- | --- |
| Backend completo con geoprocesamiento y PostgreSQL | 129 pruebas, 0 fallos, 0 omitidas |
| Front y dominio | 63 pruebas, incluidas cinco regresiones nuevas del ciclo del mapa |
| Red del cliente | 9 pruebas aprobadas |
| TypeScript y Ruff | Aprobados; formato de 46 archivos comprobado |
| Integridad de evidencia | `validate:evidence` aprobado |
| Exportaciones web y Android | Aprobadas; bundle Android, sin certificar instalación de APK |
| Reconstrucción histórica | Ejecución `20261209T151145025574Z`, comparación conservada sin ajustar parámetros |
| Aceptación integrada H10 | Tres reconstrucciones con cuatro capas cada una, hashes, calidad, vencimiento, fallo de fuente y recuperación; duplicado ignorado |
| Captura actual e integración HTTP H09 | Referencia `2026-12-09T15:00:00Z`; cuatro capas, reintentos, reinicio, modos y recuperación aprobados |
| Carga H08 | Seed 100, ampliación a 1000 y repetición sin duplicados, exclusivamente demostraciones |
| Benchmark Node | 78 celdas: 67 097 bytes iniciales / 2 137 selección. 1000 reportes: 527 843 iniciales / 225 selección / 161 223 actualización |

Los tiempos de Node son mediciones sintéticas de este entorno, no rendimiento de teléfono. No existe una línea base física anterior comparable.

## Trazabilidad H10

El [plan previo](../../validation/h10-local-plan.md) se registró antes de ejecutar la aceptación y su hash está en la [evidencia](../../../data/evidence/local-acceptance/h10-957a8c91ea.json).

| Referencia UTC de los insumos | Ejecución reconstruida |
| --- | --- |
| 2026-12-09 01:00 | `20261209T151144850413Z` |
| 2026-12-09 03:00 | `20261209T151154408902Z` |
| 2026-12-09 14:00 | `20261209T151200566205Z` |

Son ejecuciones secuenciales con reloj de reproducción y capturas reales de modelo meteorológico, **no horas adyacentes ni seguimiento operativo en vivo**. La disponibilidad de esos insumos en su referencia original no está acreditada. La evidencia separa recuperación, cálculo y publicación; no calcula precisión ni anticipación.

La [integración HTTP local de H09](../../../data/evidence/local-integration/h09-2026-12-09T15-22-07-083Z.json) registra por separado la comprobación del ciclo actual. Los fallos de almacenamiento y del ciclo que supera su vigencia tienen regresiones nuevas.

## Datos y continuación

Las pruebas PostgreSQL usaron bases exclusivas; no se borró la base de desarrollo. Se descartaron directorios temporales de pruebas, conservando sus registros y evidencia. Las capturas, rásteres y objetos grandes permanecen locales; se publican los resúmenes pequeños seleccionados. La carga sintética utiliza un SQLite propio, separado de los reportes persistidos en PostgreSQL.

El [guion físico](../../team/H08_H10_PHYSICAL.md) permite probar lectores, texto ampliado, teclado, contexto, conexión y 100/1000 reportes. H09 permanece cerrado localmente. H08 y H10 requieren la confirmación del equipo sobre el candidato integrado antes de su cierre; esta revisión no la presupone.
