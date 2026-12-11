# Pendientes del proyecto

Actualizado el 11 de diciembre de 2026. La [ruta F1–F7](release-v1/README.md) sigue vigente; [STATUS](STATUS.md) registra implementación y pruebas. F1–F4 están integradas en el candidato cloud de F5; F6–F7 siguen pendientes. La bandeja privada incluye avisos del modelo e incidentes revisados. Web/API, Supabase y worker ya se comprobaron con proveedores reales; el cierre F5 registra el primer disparo programado. Push todavía no está habilitado.

| Fase | Trabajo | Condición de cierre |
| --- | --- | --- |
| F1 · completada localmente | Recorrido operativo del motor y contrato temporal | [Entrega y comprobaciones](milestones/F1-motor-operativo.md): captura real de Open-Meteo → cuatro capas → API HTTP → repositorio móvil en base aislada; contrato 0.1.3 y emisión desconocida; replays preservados |
| F2 · completada localmente | Instalaciones, suscripciones y preferencias | [Entrega F2](milestones/F2-instalaciones-suscripciones.md): paridad SQLite/PostgreSQL, consentimiento, baja/rotación, HTTP real y navegador conectado a FastAPI/PostgreSQL; nombres permanecen locales |
| F3 · completada localmente | Estados, avisos, bandeja y outbox | [Entrega F3](milestones/F3-avisos-bandeja-outbox.md): reglas versionadas, historial propio, destinatarios, recuperación e integridad; cola de prueba sin proveedor |
| F4 · completada localmente | Evidencia y vigencia de incidentes notificables | [Entrega F4](milestones/F4-evidencia-incidentes.md): permisos, coordinación, renovación, vencimiento, resolución y retirada; aceptación por HTTP y navegador con PostgreSQL aislado |
| F5 · cerrada técnicamente | Infraestructura HTTPS real | [Web/API, roles, Storage, motor, respaldo/restauración y disparo automático comprobados](milestones/F5-despliegue-entrega.md); mantener reloj y renovar token antes de su vencimiento |
| F6 · distribución Android/web comprobada; push pendiente | APK firmado, landing y descarga real disponibles; conectar proveedores | Recepción real con app cerrada en APK Android y web instalada iPhone; consentimiento, errores, recibos y enlaces comprobados |
| F7 | Experiencia final, aceptación y publicación | Lenguaje comprensible, dispositivos reales, CI, recuperación y release compatible; promoción del candidato aceptado |

La siguiente implementación de F6 conecta proveedores de Android/Web Push, usando la bandeja y outbox existentes. La identidad nativa, APK firmado y página de descarga ya se comprobaron: [entrega](milestones/F6-android-landing-map.md) y [guía de distribución](../team/ANDROID_LANDING.md). Conservar la [operación F5](../team/F5_CLOUD_OPERATIONS.md) y seguir la [actualización F4](../team/F4_INCIDENTS_LOCAL.md) de cada copia local. F7 conserva el lenguaje ciudadano, revisión de textos y aceptación física. Los detalles están en la ruta, el [contrato de avisos](../contracts/avisos-notificaciones-v1.md) y la [arquitectura](../deployment/ARCHITECTURE.md).

## Alcance de publicación

Los [avisos internos 0.1.2](milestones/avisos-internos-v012.md) y Mis reportes añaden entrega visible con la app activa. No cierran F6 push: no vibran ni aparecen con la app cerrada. Revisar aceptación física, política Gemini y fotos como trabajos separados. Las migraciones de cada copia son explícitas; [contrato y transición cloud](../contracts/report-receipts-v1.md).

Prevención en la geometría aceptada del sector del río Damas, en Alluriquín; gestión de reportes en toda la provincia. La gestión provincial no amplía la estimación preventiva ni promete atención institucional. El producto se preparará como aplicación real con cobertura delimitada, según la [decisión 0009](../decisions/0009-servicio-territorial-y-despliegue.md).

Los avisos y push dejan de figurar como extras posteriores. Cambiar etiquetas «demo/piloto» no reemplaza completar el recorrido operativo ni permite ocultar parámetros provisionales, emisión desconocida o límites de cobertura.

No condicionan esta entrega: prueba de 50 clientes, entrenamiento ML, API Gemini real, fotos, simulador, rutas o nuevas cuencas. Optimizar caché/comparación de publicación queda como mejora posterior. La consulta del mapa cada cinco minutos reduce peticiones; no cambia la frecuencia de datos meteorológicos ni certifica carga concurrente.

## Aceptaciones que se conservan

La [consulta por zona 0.1.1](milestones/consulta-zonas-v011.md) implementa referencias geográficas, numeración estable, selección previa al resultado y lenguaje del periodo. F7 conserva la aceptación física de esas pantallas; no queda pendiente inventar nombres para las celdas. Cualquier referencia adicional necesitará una fuente documentada.

La web/API y el APK 0.1.1 ya están publicados, con firma/hash del build aprobados y enlaces de la landing comprobados. Repetir la descarga binaria completa y su hash desde otra conexión: la comprobación local agotó el tiempo de transferencia de GitHub. No se marca como aprobada ni se confunde con la comprobación completa de 0.1.0. [Recibo 0.1.1](milestones/consulta-zonas-v011-evidence.json).

H08 y H10 mantienen la aceptación física del candidato: lectores, texto ampliado y recorridos en Android/iPhone. La carga de 50 clientes deja de ser requisito de esta release por instrucción del líder, sin borrar hallazgos o pruebas anteriores. Seguir el [guion físico](../team/H08_H10_PHYSICAL.md) y registrar el alcance comprobado; las pruebas H07 no certifican automáticamente pantallas posteriores.

H09 permanece cerrado en alcance local. Integrar Supabase/HTTPS no transforma su cierre anterior en aceptación remota. Gemini de moderación sigue listo para configurar posteriormente; la revisión humana existente permite avanzar sin él.

Cada entrega actualizará STATUS y este documento, enlazará resultados y declarará lo que continúa abierto. No cerrar fases por contar con una propuesta, archivos vacíos o pruebas de proveedor simulado.
