# Contrato propuesto de avisos y notificaciones v1

Fecha: 10 de diciembre de 2026. **F2 implementa instalaciones, suscripciones y preferencias** según su [contrato concreto](installations-v1.md). **F3 implementa estados, bandeja y outbox de prueba** con su [contrato concreto](alerts-v1.md). **F4 implementa incidentes revisados y extiende la bandeja a alerts-2** según el [contrato de incidentes](incidents-v1.md). Proveedores/HTTPS y recepción push continúan pendientes en F5–F6 de la [ruta de release](../project/release-v1/README.md). Los avisos existen en la bandeja; no hay transporte push externo habilitado.

## Separaciones obligatorias

- **Estado:** resultado evaluado por amenaza, horizonte, zona y publicación.
- **Aviso:** comunicación persistente y versionada, con motivo y destinatarios.
- **Notificación:** intento de transportar una versión del aviso a un dispositivo. Puede fallar aunque el aviso exista en la bandeja.
- **Moderación:** decisión sobre publicación del contenido, no verificación del hecho.
- **Incidente revisado:** evidencia aceptada por una persona autorizada, con fecha y vigencia independientes de la moderación.

Horizonte, nivel estimado y procedencia/revisión son campos propios de Vigía. No se declaran equivalentes a urgencia, severidad y certeza de CAP ni se promete compatibilidad con CAP.

## Datos persistentes propuestos

F2 creó `installations`, `installation_subscriptions` e `installation_preferences` con PostgreSQL 0004. F3 añade estados/episodios/versiones/destinatarios/outbox/aperturas con 0005; `alert_evaluations` se representa mediante trabajos durables y estados sin duplicar las capas. F4 añade siete tablas de permisos, coordinación, incidentes y auditoría con 0006, reutilizando episodios/outbox. Los endpoints push siguen siendo propuestas para F6; no crear otra copia de las capas ni de las identidades existentes. La tabla siguiente conserva el vocabulario del diseño; los contratos concretos indican las entidades realmente implementadas.

| Entidad propuesta | Contenido mínimo | Invariantes |
| --- | --- | --- |
| `installations` | ID, hash de credencial, plataforma, creación, revocación | ID/token push no autoriza acceso; credencial nunca en logs |
| `installation_subscriptions` (F2) | Instalación y celda aproximada favorita | Unicidad por instalación/zona; sin etiqueta personal, trayectoria ni coordenada exacta. Última ubicación opcional no implementada |
| `installation_preferences` (F2) | Preferencia general, preventivos de 24 h, amarillo opcional y actualizaciones; versión en instalación | Amarillo desactivado inicialmente; preferencias no eluden permiso del sistema operativo. Consentimiento de canal/proveedor queda para F6 |
| `push_endpoints` | Instalación, proveedor, token o endpoint/claves Web Push, versión, permiso, invalidación | Datos privados; rotación y revocación sin duplicar destinos; no devolver secretos a otras instalaciones |
| `alert_rule_versions` | Umbrales, histéresis, pausas, persistencia, agregación y versión | Valores provisionales identificados; no editar una versión ya usada |
| `alert_evaluations` / `alert_states` | Run, regla, amenaza, horizonte, celda, nivel, calidad, estado previo | Evaluación única por entrada y regla; reloj de consulta no cuenta como entrada nueva |
| `alert_episodes` | Causa, ámbito, inicio, revisiones vinculadas, estado | Episodio operativo separado de demostración; reapertura/escalada conserva historial |
| `alert_events` | ID, episodio, versión, tipo, fechas, procedencia, plantilla, variables cerradas, run/incidente | Versión inmutable; referenciar la evidencia que produjo el mensaje |
| `alert_recipients` | Aviso/versión, instalación, elegibilidad, zonas agrupadas, motivo de inclusión | Un destinatario por versión; no inferir recepción o lectura |
| `notification_outbox` | Evento/versión/destinatario/canal, clave de idempotencia, estado, próxima ejecución, lease | Un trabajo lógico por combinación; varios workers no toman el mismo trabajo simultáneamente |
| `notification_attempts` | Intento, proveedor, fechas, resultado, identificador/recibo, error saneado | Conservar aceptado/rechazado/ambiguo; recibo no demuestra entrega ni lectura |
| `alert_open_events` | Instalación, versión abierta, fecha cliente/servidor | Telemetría opcional; una apertura no prueba lectura |
| `incident_reviews` / `incident_evidence` | Reporte, efecto, evidencia aceptada/fecha/fuente, revisor y auditoría | Aprobación de contenido no rellena estos campos; evidencia futura/inválida se rechaza |
| `incident_status_events` | Atención, vigencia, renovación, resolución, actor/motivo, versiones | Renovación exige nueva evidencia; expiración y resolución distintas |

Índices por trabajos pendientes/fecha, estados por zona, avisos por destinatario y vigencia. Claves foráneas y unicidades sostienen idempotencia. Retención y borrado se fijan por entidad antes de crearla: revocar una instalación corta envíos y elimina sus secretos; no publicar ni conservar indefinidamente su historial personal por defecto. Conservar auditoría técnica mínima y agregados sin credenciales cuando corresponda.

El modo `real|demonstration` se propaga a evidencia, episodio, aviso, agrupación y trabajo. Una clave de agrupación incluye el modo: está prohibido mezclar ambos. `legacy_unclassified` no se convierte en real por inferencia.

## API propuesta

Las rutas de registro/consulta/zonas/preferencias/baja y rotación de instalación están implementadas en F2; consultar el contrato concreto para campos y cookies. Las rutas privadas de avisos están implementadas en F3 con `alerts-1`; los endpoints push de la tabla siguiente siguen pendientes. Sesiones admin/moderador se mantienen separadas de credenciales ciudadanas. La distribución remota usará HTTPS; los valores sensibles no viajan en query strings.

| Operación propuesta | Acceso | Resultado |
| --- | --- | --- |
| `POST /api/v1/installations` | Registro limitado, sin cuenta ciudadana | ID y credencial opaca mostrada solo en la emisión; respuesta no cacheable |
| `DELETE /api/v1/installations/me` | Credencial de instalación | Revoca suscripciones/endpoints y cancela envíos pendientes |
| `PUT /api/v1/installations/me/subscriptions` | Credencial de instalación | Reemplazo versionado/idempotente de celdas aproximadas; conflicto si versión obsoleta |
| `PUT /api/v1/installations/me/preferences` | Credencial de instalación | Preferencias efectivas y versión |
| `PUT /api/v1/installations/me/push-endpoint` | Credencial + validación de proveedor | Alta/rotación con consentimiento; nunca aceptar cualquier URL de terceros |
| `DELETE /api/v1/installations/me/push-endpoint` | Credencial | Invalida canal y trabajos pendientes aplicables |
| `GET /api/v1/alerts/active` | Credencial de instalación en el contrato nuevo | Activos de esta instalación y estado real de emisión; sin identidad conserva la respuesta vacía/deshabilitada anterior; con credencial devuelve activos propios |
| `GET /api/v1/alerts` | Credencial de instalación | Historial paginado, sin alertas privadas de otras instalaciones |
| `GET /api/v1/alerts/{id}` | Destinatario autorizado | Versión comunicada, historial autorizado y estado actual, por separado |
| `POST /api/v1/alerts/{id}/open` | Destinatario, telemetría opcional | Registra apertura sin declarar lectura |
| Operaciones privadas de revisar/renovar/resolver incidente | Sesión de personal y permiso explícito | Transición auditada y versión; concretar bajo el router de gestión existente |

No romper silenciosamente el cliente actual de avisos. Versionar el nuevo formato/capacidades y adaptar sus tipos, que hoy solo contemplan emisión deshabilitada. Respuestas de error sin credenciales, contenido privado o trazas internas; límites de tamaño, tasa y paginación definidos en el PR.

La suscripción ciudadana no autoriza lectura de reportes pendientes ni endpoints de personal. En web, definir almacenamiento de la credencial y protección ante scripts/CSRF según cabecera o cookie elegida; no improvisar una cookie insegura. En nativo, usar almacenamiento seguro de credenciales. Probar pérdida/renovación de identidad sin apropiarse de una instalación existente.

## Estado del modelo y generación de avisos

1. Evaluar únicamente publicaciones aceptadas como operativas, vigentes e íntegras. La regla guarda `run_id` y versión de parámetros. Un replay puede probar el algoritmo en un entorno aislado, pero no alimentar envíos reales.
2. Evaluar por amenaza y horizonte; verde/amarillo/rojo/gris conservan su significado. Una zona de suscripción con varias celdas comunica máximo sustentado y conteos de cobertura, sin promediar ni convertir gris en verde.
3. Preventivo desde rojo a 24 h; amarillo solo si fue solicitado. Prioritario desde rojo a 6 h. Conservar diferencias entre horizontes y evitar textos que las oculten.
4. Entrada/salida con histéresis; pausa y agrupación versionadas. Una escalada relevante puede superar la pausa ordinaria. Recalcular con las mismas entradas no confirma persistencia ni crea una escalada nueva.
5. Gris/falta de datos actualiza la ficha con su causa, sin comunicar descenso o seguridad. Una bajada desde rojo puede generar actualización neutral solo tras persistencia con datos nuevos y antes de vencer el aviso original, para destinatarios originales con preferencias vigentes.
6. Tras inscribirse en una zona ya roja, la bandeja muestra el estado actual. No se envían todos los avisos históricos; cualquier bienvenida/resumen será un tipo explícito y limitado, aprobado antes de implementarlo.

Las cifras de umbral, persistencia, caducidad de ubicación y pausa no se inventan en este documento. F1/F3 deben registrarlas con motivo, fuente, carácter provisional y pruebas. Si siguen sin definir, la fase no está cerrada.

## Integridad de publicación y outbox

Se debe recuperar una caída entre publicación y evaluación. Elegir en F3: insertar una tarea durable de evaluación en la transacción de publicación, o reconciliar de forma idempotente todos los runs publicados aún no evaluados. No depender únicamente de «llamar una función después del commit» sin recuperación.

Crear evento, destinatarios y trabajos de salida en una transacción. Cada intento usa reclamación con lease y token; la expiración permite recuperar trabajos abandonados. Comprobar nuevamente consentimiento, destino, versión vigente y vencimiento antes de enviar. Evento supersedido, suscripción eliminada o aviso vencido cancela lo pendiente cuando corresponda.

No hay garantía de exactamente una entrega: si el proveedor acepta y la conexión se corta antes de registrar la respuesta, el resultado es ambiguo. Aplicar reintentos acotados y deduplicación/colapso cuando el proveedor lo permita; conservar esa ambigüedad. Un reintento no puede superar la vigencia del aviso. Separar error permanente, temporal, cuota y timeout; invalidar tokens/endpoints permanentemente rechazados.

Métricas separadas: elegibles, solicitudes enviadas, aceptadas/rechazadas/ambiguas, recibos y aperturas. Nunca «N personas alertadas» a partir de tokens o recibos. Un dispositivo puede no mostrar el push por permisos, conectividad o política del sistema.

## Incidentes y plantillas

Los avisos de gestión requieren contenido publicable y revisión humana de evidencia vigente. Efectos permitidos: vía totalmente cerrada, puente sin paso, desbordamiento activo. El resto puede verse como reporte aprobado, sin notificación automática. Zona de selección y margen geográfico deben definirse; no inferir que alguien recorrerá una vía.

Plantillas fijas separadas para modelo, incidente, escalada, descenso y cierre. Variables: amenaza/efecto de lista cerrada, horizonte si corresponde, nivel del modelo, zonas públicas agrupadas, hora del cálculo/evidencia, vigencia, procedencia/revisión y enlace. Nunca incluir descripción libre, datos personales, ubicación exacta ni nombres personales de favoritas.

Un incidente dice «Reporte ciudadano revisado por coordinación», sin color del índice y sin declararlo aviso oficial. Recordatorio de emergencias para avisos prioritarios y desbordamientos: aprobar el texto exacto del 911 antes de activar el envío; no asumir que una variante propuesta ya fue revisada. El descenso indica que bajaron las condiciones estimadas, sin afirmar que terminó el peligro.

Etiquetas obligatorias cuando correspondan: demostración en pruebas, estimación parcial y parámetros provisionales. Revisar legibilidad en pantalla bloqueada y truncamiento; no usar únicamente color para transmitir el estado. Campos ausentes/incoherentes/vencidos impiden el envío y generan diagnóstico saneado.

## Proveedores y seguridad de Web Push

Dos adaptadores: Android nativo y Web Push. Comparten eventos y outbox, no credenciales ni formato de token. Las claves de servicio/FCM/VAPID privadas quedan en backend/worker; las claves públicas necesarias no se confunden con secretos.

El endpoint de Web Push es entrada no confiable: aceptar HTTPS y proveedores autorizados, impedir loopback/red privada/redirecciones no verificadas y validar destino efectivo para prevenir SSRF. Probar DNS, reintentos y URLs maliciosas antes de habilitar el adaptador. El payload y los enlaces no aceptan URLs arbitrarias aportadas por reportantes.

Referencias técnicas: [Expo push](https://docs.expo.dev/push-notifications/push-notifications-setup/), [Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API). La aceptación física y del proveedor se registra en F6; este contrato no la sustituye.
