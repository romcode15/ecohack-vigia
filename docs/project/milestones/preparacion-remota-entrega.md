# Preparación remota · entrega técnica local

Fecha: 10 de diciembre de 2026. Rama `feat/preparacion-remota-base`. Base `ac02349150b6b50def78e383f6f1e6a3d6ca456f`. [Plan](preparacion-remota-plan.md), [decisión 0008](../../decisions/0008-preparacion-remota.md), [guía de continuación](../../team/REMOTE_PREPARATION_LOCAL.md).

## Alcance alcanzado

Se prepara el backend y el motor para usar procesos/directorios separados, sin depender del disco de una sola computadora. Se comprueba localmente la integración. No se crea infraestructura ni se configura una cuenta externa; las pruebas no equivalen a un despliegue aceptado en Supabase/Vercel.

| Fase | Implementación | Evidencia |
| --- | --- | --- |
| Configuración | `VIGIA_RUNTIME_TARGET`, objetos configurables, revisión de código y orígenes HTTPS exactos; remote rechaza degradación a SQLite/disco | Pruebas de configuración inválida y secretos fuera de repr |
| Objetos | REST compatible con Storage, inmutabilidad por hash, lectura verificada, duplicados comprobados, límites y errores saneados | Transporte controlado y servicio HTTP local con bucket lógico privado |
| Worker | Migración 0003, reclamación con lease/token, transacciones cortas, publicación con fencing y rechazo de propietario vencido | Dos workers concurrentes, recuperación y rechazo del antiguo sin modificar al sucesor |
| Diagnóstico | `/api/v1/pipeline/status`, `/ready`; publicación fresca separada de API disponible | Faltante/vencimiento exacto, fallo saneado y servicio de reportes independiente |
| Paquetes | ZIP API/worker con inventario/hash, dependencias del lock, datos seleccionados y restauración segura | Repetición idéntica, corrupción, rutas, duplicados y archivo adicional rechazados |
| Separación | Worker reconstruye entradas congeladas y publica; API en otro árbol lee las cuatro capas por HTTP | PostgreSQL exclusivo, almacenamiento HTTP local, sin archivos del worker en API |
| API ligera | Paquete instalado en virtualenv nuevo con grupo postgres y sin geo | Importación de API correcta; NumPy/Rasterio ausentes |

Los resultados del motor, parámetros, fuentes y máscara no se cambian. La prueba de reconstrucción portable compara índices y cobertura con el caso guardado. El resultado continúa identificado como `historical_replay`; no acredita precisión predictiva ni nuevos incidentes reales.

## Resultados locales

La [evidencia resumida](../../../data/evidence/local-integration/remote-preparation-2026-12-10.json) registra comandos, recuentos y huellas de archivos. Los XML completos se generan en `tmp/` y CI conserva su propio JUnit.

- Suite backend/motor completa inicial: **182 aprobadas, 0 fallidas, 0 omitidas**. Después se endureció la validación de orígenes y se añadió la comprobación de redondeo portable; la selección final de preparación ejecutó **39 aprobadas, 147 no seleccionadas**, sin fallos ni omisiones. Esa selección no es otra ejecución de la suite completa.
- Ruff aprobado. Los avisos de deprecación previos y el aviso del ZIP duplicado generado intencionalmente por un test quedan visibles; no se ocultan errores mediante skips.
- Instalación API nueva: **37 paquetes instalados**, importación correcta, sin NumPy/Rasterio. No se copió un virtualenv del checkout.
- Paquetes locales finales: API **52 archivos / 931.606 bytes** sin comprimir; worker **60 archivos / 2.115.661 bytes** sin comprimir. Son medidas del candidato de código `292ea49`, no cuotas ni estimaciones de costos de un proveedor. Si cambia código/recursos, se genera otro paquete con otro hash.
- El almacenamiento se prueba con httpx controlado y un servidor HTTP en loopback. No se usó una clave real ni se llamó a Supabase/Gemini.

Las regresiones de moderación HTTP, dominio/mapas/red e integridad de evidencia/dataset se incluyen en el cierre técnico. Consultar el JSON y los checks de la PR para los resultados del candidato final.

CI Linux del código `292ea49`: **49 pruebas de preparación y 68 de moderación aprobadas**, además del job `verify` y la instalación limpia sin dependencias geo. [Ejecución comprobada](https://github.com/romcode15/ecohack-vigia/actions/runs/48568976436), [PR #35 hacia dev](https://github.com/romcode15/ecohack-vigia/pull/35). CI usa PostgreSQL y un servicio de objetos HTTP de prueba; no sustituye la aceptación de proveedores reales.

## Hallazgos y decisiones aplicadas

1. El lock de sesión no era una base adecuada para usar un pool transaccional. Se sustituye por reclamación persistente/token; el lock global que permanece es transaccional. No se mantiene una conexión abierta durante cálculo/red.
2. La primera ejecución no pudo contactar PostgreSQL local porque estaba detenido. Se arrancó el cluster existente y se repitieron las pruebas en la base `vigia_test*`; los errores de conexión iniciales no se cuentan como aprobación.
3. Una API viva podía confundirse con datos vigentes. La disponibilidad preventiva tiene endpoint y estado propios; las fechas no se rejuvenecen.
4. Los archivos necesitaban una raíz de ejecución portable. Se admite `VIGIA_DATA_ROOT`, se incluyen recursos y migraciones, y el punto ASGI establece su raíz antes de importar.
5. Las claves nuevas no son JWT. `sb_secret_*` se envía por `apikey`, sin Bearer; JWT legacy conserva el formato previo. La configuración real todavía se debe aceptar con el proveedor elegido.
6. CI Linux detectó redondeo de PROJ en la latitud de una sección (`-0.3927248974322237` frente a `-0.39272489743222383`). La reconstrucción admite únicamente en `reaches[*].section_wgs84` una tolerancia absoluta de `1e-12` grados (menos de 0,12 micras), sin tolerancia relativa. Los demás campos, lluvias, áreas, pesos y resultados conservan comparación exacta. Una prueba rechaza desplazamientos mayores y cambios minúsculos de lluvia/área; no se cambian ni reescriben los archivos de evidencia.
7. Una ejecución posterior de `ubuntu-latest` usó Ubuntu 26.04 y falló al instalar fuentes del navegador, antes de ejecutar las pruebas web. Los tres jobs se fijan en `ubuntu-24.04` para evitar cambios implícitos de sistema durante la presentación; se conserva la instalación y ejecución completa de Playwright.

## Pruebas para continuar

| Requisito | Archivo/caso |
| --- | --- |
| Configuración sin fallback y orígenes exactos | `test_remote_runtime.py::test_remote_configuration_fails_closed` |
| Separación de conexiones y repr privado | `test_remote_runtime.py::test_remote_secrets_not_in_repr_and_worker_connection_is_separate` |
| Objetos, duplicados, corrupción y URI ajena | `test_external_object_contract_duplicate_corruption_and_foreign_uri` |
| HTTP fallido, timeout, límites y claves nuevas | Casos `test_external_*` y `test_new_secret_key_is_not_sent_as_bearer` |
| API viva sin prevención vigente | `test_pipeline_missing_is_not_a_fresh_prevention_status` y diagnóstico de `test_worker_runtime.py` |
| ZIP portable/repetible y ataque al inventario | `test_api_bundle_reproducible_and_relocatable_without_geo_or_git`, `test_restore_*`, `test_bundle_inventory_*` |
| Reclamación reemplazada/vencida | `test_worker_runtime.py::test_expired_owner_cannot_publish_over_new_owner`, `test_expired_unreplaced_claim_fails_without_publication` |
| Reconstrucción sin Git ni teselas originales | `test_worker_restored_in_empty_tree_can_rebuild_pinned_inputs_without_git` |
| API/worker/objetos por HTTP entre directorios | `test_remote_processes.py::test_separate_worker_publishes_and_api_reads_without_worker_disk` |
| Compatibilidad previa | `test_h09_local.py`, `test_postgres_schema.py` y suite completa |

## Antes de usar la versión nueva

Aplicar 0003 **después de respaldo verificable y parada del worker anterior**. La base personal no se migra como efecto de estas pruebas. Los paquetes y las bases temporales están en `tmp/`; no se suben a Git los ZIP, credenciales o bases. Los archivos territoriales existentes conservan sus bytes/hashes.

Un almacén remoto no puede resolver por sí solo las antiguas URIs locales: la transición de objetos/referencias debe planificarse antes de reutilizar la base original en cloud. No se añade fallback silencioso a disco para esconder esa falta.

## Próxima fase

1. Definir alojamiento, conexiones/roles, bucket privado, TLS, secretos por proceso y límites de recursos.
2. Crear/configurar el entorno elegido, respaldar/aplicar esquema y trasladar o publicar los objetos requeridos.
3. Probar HTTPS, permisos reales, las cuatro capas, reportes/moderación, cookie segura y pérdida/recuperación de servicios.
4. Configurar un job de ciclo único con timeout inferior a 20 minutos, trazabilidad de versión y seguimiento de fallos; verificar retrasos y vigencia real.
5. Preparar publicación web/APK, respaldo/restauración y política de retención. Las pruebas físicas/usabilidad pendientes no se declaran aprobadas en este hito.

El siguiente paso ya puede ser definir y probar la estructura concreta de despliegue. Esta entrega cubre su preparación, no su puesta en servicio.
