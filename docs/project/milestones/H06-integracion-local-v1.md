# H06 · Integración funcional local v1

Fecha local, 8 de diciembre de 2026. Se completa el recorrido local entre el cliente y FastAPI para consulta preventiva y recepción y consulta de reportes. No se incorpora un proveedor de base de datos, despliegue ni API de IA. Se conservan SQLite y los parámetros del motor existentes.

## Qué cambió y por qué

Los reportes tienen ubicación propia, independiente de la prevención. Se empaquetan 732 zonas H3 r7 recortadas al límite provincial de OpenStreetMap, incluida La Concordia. El usuario elige un punto en el mapa o mediante coordenadas y el cliente lo convierte en una zona aproximada antes de enviar. Se conserva una alternativa por coordenadas para no depender exclusivamente del gesto sobre el mapa. El límite simplificado no es un deslinde oficial. [Fuente, licencia y reconstrucción](../../../data/territory/README.md).

La pestaña Reportar separa explorar reportes y crear uno nuevo. Muestra categorías, fecha del reporte, recepción y estado pendiente. Los símbolos usan colores por categoría, con leyenda y texto, separados de los colores de amenaza. Varios símbolos pueden superponerse; el listado conserva cada registro. La descripción se guarda para una revisión futura y no se publica en la consulta. La recepción no genera avisos ni cambia índices.

Cada nuevo reporte exige `data_mode`, con `real` o `demonstration`; la interfaz empieza en demostración. El servidor demo rechaza datos reales. Los listados y cursores mantienen los modos separados incluso si una configuración explícita utiliza la misma SQLite. Por defecto, los servidores usan bases distintas. Los registros antiguos se conservan como `legacy_unclassified`, excluidos de ambos listados. La migración no adivina su procedencia.

El formulario usa siempre el servidor configurado por el usuario, aunque el mapa preventivo haya cambiado a su respaldo demo. Una confirmación incluye identificador y modo. La selección y el modo originales de la recepción se conservan en la confirmación si el usuario cambia la pantalla durante el envío.

La app consulta cada minuto mientras está activa y al regresar de segundo plano. Conserva datos previos y su vencimiento si una actualización falla; el reloj de vigencia continúa avanzando. No se muestran datos de una amenaza u horizonte bajo otro encabezado. El worker meteorológico sigue siendo horario y se ejecuta por separado.

Avisos informa `emission_status: not_enabled` y `push_enabled: false`. La pantalla muestra «Emisión de avisos no habilitada». Una respuesta vacía no representa una evaluación de ausencia de peligro. La revisión humana y las reglas de emisión quedan para otro hito.

## Contrato y archivos

| Pieza | Ruta |
| --- | --- |
| Migración y filtros | `apps/api/src/vigia_api/store.py`, esquema 3 |
| Recepción y consulta | `POST /api/v1/reports`, `GET /api/v1/reports` |
| Zonas provinciales | `GET /api/v1/report-zones`, `data/territory/report-zones.geojson` |
| Contrato del cliente | `apps/mobile/src/domain/reports.ts` |
| Transporte compartido | `apps/mobile/src/services/risk-repository.ts` |
| Mapa y formulario | `apps/mobile/src/features/reports/` |
| Ciclo de primer plano | `apps/mobile/src/state/useForegroundRefresh.ts` |
| Integración HTTP reproducible | `npm.cmd run api:check:v1` |

El POST exige categoría, descripción de 1 a 500 caracteres, celda provincial, fecha con zona horaria y modo. Rechaza ubicación ausente o fuera de las zonas de reporte y fechas futuras de más de cinco minutos. La fecha del reporte es declarada, no fecha de evidencia verificada. El GET exige modo y permite categoría, límite de 1 a 200 y cursor. Devuelve `next_cursor`, metadatos y revisión pendiente; no devuelve descripción ni coordenadas de captura.

## Comprobaciones

Desde la raíz, con dependencias Node, móviles y el entorno Python geográfico preparados según los README.

```powershell
npm.cmd run validate:evidence
npm.cmd test
npm.cmd run test:mobile-network
npm.cmd run api:test:geo
npm.cmd run api:lint
npm.cmd run mobile:typecheck
npm.cmd run mobile:export:web
npm.cmd run mobile:export:android
npm.cmd run api:check:v1
```

Se comprobaron 77 pruebas de backend, 52 de dominio/primer plano y 6 de transporte, además de tipos, Ruff e integridad de fuentes. Los scripts de prueba eliminan la opción `--test-isolation`, incompatible con el nombre usado en Node 22, y ahora incluyen ventanas meteorológicas y servidor de ejemplos. Las 58 comprobaciones JavaScript pasaron con Node 24.13.0 y también con una descarga aislada de Node 22.21.0 en `.cache/npm/`, sin cambiar dependencias del proyecto.

`api:check:v1` arranca dos FastAPI temporales en loopback, utiliza el repositorio móvil de producción y verifica cuatro capas guardadas de 78 celdas, respaldo demo, recepción, consulta, separación de modos, rechazo de datos reales por el servidor demo y estado explícito de avisos. Su base y todos los reportes, incluso los que prueban la bandera `real`, quedan en `tmp/`. Usa un reloj de prueba ligado a la captura guardada. No descarga pronósticos ni certifica datos actuales. Requiere 8001 libre; si está ocupado, falla sin detener servicios ajenos. Guarda el resultado en `data/evidence/local-integration/`.

Las pruebas también verifican migración de filas antiguas sin reclasificarlas, paginación sin duplicados, rechazo de cursores de otro modo y recepción de La Concordia sin capas preventivas disponibles. Las pruebas de primer plano ejecutan el efecto real con un ciclo nativo controlado; no son una prueba física de suspensión del sistema operativo.

Las exportaciones web y Android finalizaron correctamente. Android produjo un bundle Hermes de la app; esta comprobación no genera ni instala un APK. Se verificaron también los hashes de las fuentes sobre una copia de los archivos preparados para Git, sin depender de capturas locales ignoradas.

## Revisión UX/UI y recorrido manual

Al cerrar H06, las herramientas de navegador y escritorio fallaron al inicializarse y la revisión física quedó pendiente. Posteriormente, el usuario confirmó la parte visual y los recorridos funcionales y de conexión en Android e iPhone. [H07 cierra esa aceptación básica](H07-aceptacion-funcional-local.md) con evidencia reportada por el usuario y comprobaciones automáticas. Accesibilidad y rendimiento conservan las tareas de la tabla siguiente.

| Criterio del checklist móvil | Estado y evidencia |
| --- | --- |
| Propósito comprensible | Pendiente de prueba con personas; textos distinguen recepción, revisión y prevención |
| Acción principal visible | Implementada mediante Ver reportes / Nuevo reporte; inspección visual pendiente |
| Navegación intuitiva | Se mantienen cinco pestañas; evaluación manual pendiente |
| Carga cognitiva | Coordenadas opcionales y formulario separado; validación con usuarios pendiente |
| Agrupación | Tarjetas para modo, mapa, zona, formulario o listado; revisión visual pendiente |
| Consistencia | Reutiliza Screen, Card, Tag, Button y Segmented; coherencia visual pendiente |
| Accesibilidad | Etiquetas, texto además de color y selección por coordenadas implementados; contraste, lectores y texto ampliado pendientes |
| Errores comprensibles | Estados de red, zona, rechazo y confirmación implementados; lectura con personas pendiente |
| Pasos innecesarios | No se exige GPS, cuenta ni tutorial; usabilidad pendiente |
| Diferentes dispositivos | Recorridos básicos Android/iPhone confirmados por el usuario en H07; variedad de modelos, accesibilidad y rendimiento pendientes |
| Retroalimentación | Confirmaciones solo tras respuesta válida del servidor; pruebas de transporte e integración HTTP |
| Rendimiento | Paginación y consulta por minuto implementadas; medición en teléfonos pendiente |

Para repetir la aceptación tras cambios, la persona que continúe deberá registrar modelo de teléfono, sistema, Expo Go o compilación y versión del commit. Preparará los servicios según `apps/api/README.md`, con IP local y CORS del puerto de Expo. Recorrerá las cuatro combinaciones preventivas, hará un reporte de **demostración** en La Concordia y otro en Alluriquín y comprobará que aparecen en el listado y mapa correctos. No usará la bandera real para prácticas fuera de las bases temporales del verificador.

También comprobará pérdida de red, reintento, datos vencidos, regreso de segundo plano, cambio de modo durante consultas, selección fuera de la provincia, listado vacío, paginación, texto ampliado y lectura de los estados. Verificará que Avisos no sugiera que está emitiendo notificaciones. Guardará hallazgos y capturas con la plantilla de traspaso del equipo.

## Próximas fases

1. Continuar accesibilidad y rendimiento en Android/iOS. La aceptación funcional y de conexión básica quedó cerrada en H07.
2. Revisión humana de reportes, vigencia y reglas de avisos con sus plantillas y pruebas independientes.
3. Elegir persistencia y despliegue externos; evaluar después una API de IA para explicación y coherencia, sin trasladarle el cálculo del índice.
