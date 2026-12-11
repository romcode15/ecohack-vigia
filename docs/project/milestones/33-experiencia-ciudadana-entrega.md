# Issue 33 · Entrega técnica y aceptación pendiente

Fecha: 9 de diciembre de 2026. Responsable: **romcode15**. Base `330a50effe8cc2a27b8a5655804752a9fdab2e2b`; rama `feat/33-experiencia-ciudadana`. [Plan e inventario](33-experiencia-ciudadana-plan.md) · [Decisión 0007](../../decisions/0007-canales-ciudadanos.md) · [Guía para continuar](../../team/CITIZEN_LOCAL.md).

**Estado:** candidato implementado para revisión. La aceptación Android/iPhone con lectores, texto ampliado/GPS/rendimiento y las pruebas con 3–5 personas siguen pendientes. No cerrar #33, H08 ni H10 sin esas comprobaciones. No hubo despliegue, cambio de persistencia ni activación de Gemini.

Código de implementación y corrección de tipos: `3f10bfb7c0ad7b726e7ea0c9377833db90380a1c`, [PR #34 hacia dev](https://github.com/romcode15/ecohack-vigia/pull/34). El JSON conserva hashes normalizados de estos archivos. El navegador local se ejecutó antes del ajuste de tipado web; [CI de la corrección](https://github.com/romcode15/ecohack-vigia/actions/runs/48424513177) repite el flujo desde instalación limpia. Consultar también en la PR los checks de su SHA final y la aceptación pendiente.

## Resultado

- Inicio, Reportar y Mis zonas. Las rutas antiguas de Consulta/Avisos redirigen a Inicio; el espacio interno no es accesible en canal público. La consulta con plantillas conserva instantáneas y avisa al cambiar la selección.
- Resultado de zona antes del mapa; nivel textual, reconstrucción/procedencia, referencia, vigencia y cobertura visibles. Índice, H3 y tramos quedan en detalle. Los números de zona son referencias de interfaz, no nombres geográficos inventados.
- Reportar por situación → ubicación → descripción/revisión/envío, reutilizando el GPS opcional confirmado y mapas/listas existentes. Selector provincial paginado accesible, borrador conservado al retroceder, identidad conservada al reintentar, protección de doble toque y respuestas tardías tras cambios de servidor/modo.
- Mis zonas conserva nombres locales y aclara amenaza/horizonte/cobertura de la muestra. Gestión del personal queda en acceso secundario al panel autenticado; API/reloj/ejemplos pasan a herramientas internas.
- Público exige API explícita y nunca recurre a demos. El empaquetado público excluye datasets sintéticos; la API pública rechaza su lectura/escritura y no puede arrancar en riesgo demo. CLI pública rechaza sembrar/importar demos.
- No se modifican fórmulas, umbrales, fuentes, hashes del dataset, permisos del personal ni esquema. Aprobar contenido no verifica el incidente. No se implementa emisión de avisos.

## Hallazgos corregidos durante la implementación

| Hallazgo | Corrección | Regresión |
| --- | --- | --- |
| Ocultar ejemplos no impediría recibir un demo servido como replay | Guardas de repositorio, API y empaquetado | CAN-01/02/03/04 |
| Desplegable web no exponía expanded | Propiedad ARIA explícita además del estado nativo | NAV-01 navegador |
| Selectores con rol radio no respondían a Espacio | Teclado web con Espacio/Enter/flechas y foco | A11Y-01 navegador |
| Instalación limpia de CI no admitía tabIndex directo en Text | Propiedad aplicada solo en web, conservando foco nativo | TypeScript CI y A11Y-01 navegador |
| Explicación anidada en carga se desmontaría al cambiar combinación | Panel persistente fuera del bloque de datos | DAT-04 navegador |
| Actualizar podía esperar al timer para actualizar el reloj | Recarga toma la hora actual sin cambiar fechas del dato | DAT-02/03 navegador |
| Selector provincial solo mostraba 25 zonas sin paginación | Páginas y búsqueda por referencia, manteniendo mapa | A11Y-01 navegador |
| Sembrado/importación CLI podía saltarse la intención de canal | Rechazo público y validación de contrato antes de inspeccionar metadata | `test_channels.py` |

## Verificación técnica

Los resultados automáticos se conservan en [evidencia resumida](../../../data/evidence/local-integration/citizen-2026-12-09.json). Los artefactos completos se regeneran con los comandos de la guía; CI conserva resultados/screenhots/trazas del navegador con el SHA de cada ejecución.

| Control | Resultado observado y alcance |
| --- | --- |
| `npm test` | 63 aprobadas: contrato, dominio, mapas, primer plano y regresiones previas |
| `test:mobile-network` | 9 aprobadas: tiempo límite, cuerpo, cancelación, reintento y respaldo |
| `test:moderation-mobile` | 4 aprobadas: ubicación y publicación |
| `test:citizen` | 10 aprobadas: configuración/canales, fallos, rechazo de ejemplos, tiempo y procedencia |
| `test:dataset` | 5 aprobadas: aportes, originales y regeneración |
| Backend completo | 148 aprobadas, 0 omitidas/fallidas, antes de la guarda adicional de CLI. Tras ella se repitió la selección de canales: 6 aprobadas, 143 no seleccionadas. No confundir no seleccionadas con omitidas por falta de infraestructura. |
| HTTP público real | API FastAPI + repositorio móvil contra SQLite temporal: rechazo de demos incluso con cabecera manipulada, sin fallback, recepción privada, sesión, publicación, retry, reinicio, retiro y logout |
| Navegador | 7 casos sobre export público con Edge, API interceptada y reloj controlado. Incluye teclado/zoom 200 %, formulario, errores, contexto y vencimiento durante caída. No es Safari ni lector físico. |
| Ruff / TypeScript | Aprobados; la CI repite controles del SHA de la PR |
| Integridad | Fixtures, originales/ventanas y dataset verificados; 9 ejecuciones, 5 muestras distintas, 1560 filas de riesgo y 80 de lluvia, sin cambiar su naturaleza |
| Exportaciones | Web público y Android/Hermes comprobados. Android es bundle, no APK ni instalación física. |

La suite completa geográfica utiliza las evidencias locales ya disponibles y una base PostgreSQL exclusivamente de pruebas. Los avisos de deprecación de dependencias se conservan en el log; no se ocultaron fallos mediante skips. Las nuevas pruebas de CLI y su selección final quedan identificadas aparte del recorrido completo anterior.

## Trazabilidad de pruebas y límites

| Requisito | Casos/archivos | Límite o siguiente acción |
| --- | --- | --- |
| CAN-01/02 | `tests/citizen-channel.test.mjs`, `tests/mobile-network.test.mjs` | Fallos públicos sin fuentes alternativas; repetir si cambia repositorio/configuración |
| CAN-03/04 | `apps/api/tests/test_channels.py`, `scripts/check-moderation-local.mjs --public`, `tests/browser/citizen.spec.mjs` | Pruebas aisladas, no incidentes reales; distribución cloud pendiente |
| DAT-01/02/03 | `citizen-channel.test.mjs`, `citizen.spec.mjs`, `mobile-domain.test.mjs` | Procedencia, parcialidad, vencimiento y fecha; no valida exactitud del motor |
| DAT-04/05 | `mobile-domain.test.mjs`, `citizen.spec.mjs`, `h08-accessibility-perf.test.mjs` | Contexto/alcance de favorita; confirmar comprensión en participantes |
| REP-01/04 | `reports-domain.test.mjs`, `mobile-network.test.mjs`, `citizen.spec.mjs` | Borrador, clave y respuesta perdida; no equivale a campo físico |
| REP-02/03 | `report-location.test.mjs`, secuencias de cancelación en pantalla | Permiso/timeout/fuera de provincia automatizados; GPS tardío y flujo físico pendientes |
| REP-05 / SEC-01/02 | `test_governance.py`, `test_reports_alerts.py`, HTTP público y `report-location.test.mjs` | Preserva privacidad, roles, publicación y hecho sin verificar; Gemini real y fotos fuera de alcance |
| SEC-03 | Configuración de cliente sin claves de backend y revisión de cambios/bundle | No reemplaza una auditoría de despliegue ni revisión de secretos del entorno futuro |
| NAV-01 / MAP-01 | `citizen.spec.mjs`, `map-lifecycle.test.mjs` | Rutas, foco, alternativa, recarga y geometría; confirmar uso físico |
| A11Y-01 | `h08-accessibility-perf.test.mjs`, navegador teclado/zoom/foco | TalkBack/VoiceOver y texto del sistema pendientes |
| PERF-01 | Conservadas regresiones incrementales/volumen previas | No se midió rendimiento físico ni se inventa mejora porcentual |
| REG-01 | `validate`, `validate:evidence`, `dataset:check -- --tracked`, suites backend | Mismos datos y método exploratorio; no nuevas métricas predictivas |

## Handoff y cierre

1. Revisar SHA/CI, contrato de canales e inventario; reproducir controles afectados según el diff.
2. Recorrer [guion físico y formulario de resultados](../../team/CITIZEN_LOCAL.md#guion-de-aceptación-física-y-usabilidad). El equipo anota dispositivo/OS/canal, qué ejecutó y qué no.
3. Realizar tres tareas con 3–5 personas ajenas al desarrollo y registrar confusiones/cambios. El responsable asignado es el líder; puede distribuir las pruebas al equipo.
4. Resolver bloqueantes y repetir evidencia afectada. Solo entonces cerrar #33 y evaluar por separado requisitos de H08/H10.
5. Posteriormente preparar contratos de despliegue, Supabase/Vercel/Actions y Gemini configurado. No enviar el bundle `dist-citizen-test` ni datos ficticios de aceptación a una versión pública.

Checklist UX: jerarquía, acción principal, navegación, agrupación, componentes, mensajes y feedback implementados y parcialmente comprobados en web. Accesibilidad física, comprensión con usuarios, rendimiento en teléfono y compatibilidad final quedan **pendientes**. Ninguna exportación se usa como sustituto de esas evidencias.
