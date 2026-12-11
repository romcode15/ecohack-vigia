# Ruta de implementación hacia la versión desplegada

Ruta iniciada el 10 de diciembre de 2026 sobre PR #41 (`66cdd72`), actualizada el 11 de diciembre. F1–F4 tienen sus entregas locales y [F5 un candidato HTTPS comprobado](../milestones/F5-despliegue-entrega.md); F6–F7 siguen pendientes. Las entregas [F1](../milestones/F1-motor-operativo.md), [F2](../milestones/F2-instalaciones-suscripciones.md), [F3](../milestones/F3-avisos-bandeja-outbox.md) y [F4](../milestones/F4-evidencia-incidentes.md) conservan sus pruebas históricas. [STATUS](../STATUS.md) registra el estado vigente.

[Registro de esta entrega documental](../milestones/estructura-servicio-despliegue.md).

El resultado buscado es prevención en el área delimitada del río Damas y gestión provincial de reportes, con avisos reales. El despliegue no será un cambio de nombre de la reconstrucción existente. [Decisión de alcance](../../decisions/0009-servicio-territorial-y-despliegue.md).

## Brechas comprobadas en el repositorio

| Área | Base disponible | Trabajo necesario |
| --- | --- | --- |
| Motor | F1: captura operativa nueva, terreno, cuatro capas, trazas, publicación atómica y hashes; replays conservados | Mantener reglas provisionales y comprobar operación remota en F5; no se ha acreditado precisión predictiva |
| Contrato | F1: 0.1.3 añade `live_model_series` y contexto temporal; 0.1.0–0.1.2 conservadas | Emisión desconocida explícita; no convertir reconstrucciones con un cambio de indicador |
| API | F1: descriptor actual, ruta fijada por run y `/api/v1/risk-cells` leen la misma publicación operativa PostgreSQL | Aceptación HTTPS y proveedores reales en F5; prueba física nueva en F7 |
| Favoritas | F2: hasta tres zonas locales, sincronización consentida y preferencias privadas por instalación | F3 seleccionará destinatarios desde esas suscripciones; F6 registrará permisos/canales de entrega |
| Avisos | F3–F4: estados, episodios, bandeja privada, historial e incidentes revisados; outbox de prueba | F5 integrará HTTPS; F6 conectará proveedores y comprobará entrega |
| Notificaciones | Sin proveedor configurado ni módulo de push | Android nativo y Web Push, registro/revocación, envío, recibos y enlaces |
| Reportes | Recepción anónima, moderación humana, roles y auditoría | Revisión de evidencia, vigencia y atención separadas para incidentes notificables |
| Infraestructura | PostgreSQL, objetos externos y paquetes comprobados localmente | Servicios reales HTTPS, secretos, migración, cron, compilación y recuperación remota |
| Producto | Tres pestañas, canal público separado, mapa cada cinco minutos | Lenguaje territorial, identificación de zonas, instalación y preferencias; aceptar recorridos en dispositivos |

## Dependencias y frentes de trabajo

```mermaid
flowchart TD
  F1[ F1 Motor operativo ] --> F3[ F3 Avisos y bandeja ]
  F2[ F2 Instalaciones y suscripciones ] --> F3
  F3 --> F4[ F4 Incidentes revisados ]
  F1 --> F5[ F5 Infraestructura HTTPS ]
  F2 --> F5
  F3 --> F5
  F4 --> F5
  F5 --> F6[ F6 Entrega Android y Web Push ]
  F3 --> F6
  UX[ Identidad y experiencia ciudadana ] --> F6
  F6 --> F7[ F7 Aceptacion y publicacion ]
```

F1 y F2 pueden avanzar en paralelo una vez acordado el contrato. La revisión de textos, referencias geográficas y la decisión de identificadores de app también pueden adelantarse. F5 configura un candidato en un entorno de aceptación HTTPS; la publicación para usuarios ocurre en F7, después de comprobar los proveedores en F6. Preparar cuentas no exige activar anticipadamente el servicio.

No se asignan responsables por suposición. Cada fase tendrá una persona responsable y una revisión de otro integrante. Datos/motor, backend, móvil y operación son frentes de trabajo, no nuevos roles de usuario.

## F1 · Completar el recorrido operativo del motor

**Estado:** cierre técnico local registrado en la entrega F1. Los pasos siguientes definen el alcance implementado; la aceptación de servicios cloud y de pantallas nuevas en teléfonos sigue en F5–F7. [Guía de ejecución](../../team/F1_OPERATIONAL_LOCAL.md).

**Entrada:** reconstrucción reproducible vigente en código, cuatro capas y reglas provisionales. **Salida:** una captura reciente produce una publicación operativa trazable que la app consulta como actual, sin alterar los replays.

1. Registrar antes de calcular una decisión de procedencia meteorológica: qué producto devuelve Open-Meteo, hora de recuperación, emisión conocida o desconocida, ventanas disponibles y uso permitido. Consultar de nuevo no demuestra que el modelo meteorológico haya cambiado.
2. Proponer una versión aditiva del contrato GeoJSON y de sus validadores Python/TypeScript. Si se admite una captura operativa con emisión desconocida, darle una semántica explícita; no falsificar `issued_at` ni llamarla `forecast` bajo las reglas actuales. El contrato debe poder expresar que la disponibilidad en una referencia histórica no está demostrada. Si no se puede justificar el uso operativo de la fuente, registrar el bloqueo antes de activar avisos.
3. Separar modos en `preventive.py`, `publication.py` y los comandos del worker. Conservar el modo histórico y la evidencia congelada; parametrizar el recorrido nuevo de forma explícita.
4. Establecer una política versionada de antigüedad admisible y vencimiento. Actualmente el dato vence una hora después de la referencia, aunque el horizonte sea de 6/24 h. Una demora de Actions no autoriza a ampliar fechas. Definir qué responde la API y qué muestra la app cuando vence la publicación.
5. Elegir un solo camino público para consultar la publicación operativa. Preferencia de diseño: completar `/api/v1/risk-cells` y añadir un descriptor de publicación actual con `run_id`, cuatro capas, hashes y fechas; concretar su ruta en el PR de contrato. Las rutas de replay permanecen para historia. No mantener dos punteros de «actual» que puedan divergir.
6. Actualizar capacidades y repositorio móvil solo al estar implementado el recorrido. La sustitución de cuatro capas es consistente: no mezclar dos ejecuciones cuando cambia la publicación durante una descarga.

**Archivos de partida:** `apps/api/src/vigia_api/{basin_weather,preventive,publication,contracts,main}.py`, `contracts/risk-cells.schema.json`, `apps/mobile/src/services/risk-repository.ts` y sus validadores/estado. Revisar `risk_snapshots`, `engine_runs`, `run_outputs` y `latest_publication` antes de decidir migraciones; no duplicar sus funciones.

**Pruebas de cierre:** captura con emisión desconocida conservada como tal; rechazo de datos sintéticos en operación; ventanas sin solapamiento indebido; faltantes por amenaza a gris; vencimiento con reloj controlado; publicación de cuatro capas o ninguna; rechazo de hash incorrecto; fallo a mitad de cálculo conserva la última publicación con sus fechas originales; cambio de ejecución durante lectura no mezcla capas; replays históricos siguen pasando. Ensayo HTTP real worker → PostgreSQL/objetos → API → repositorio móvil. No afirmar precisión predictiva a partir de este ensayo.

**Primera entrega concreta:** PR de contrato temporal con ejemplos operativos e históricos, fixtures explícitos de prueba y pruebas de rechazo. Después, PR de motor/publicación; después, conexión del front. Así nadie adapta la app a campos todavía ambiguos.

## F2 · Registrar instalaciones, zonas y preferencias

**Estado:** cierre técnico local en la [entrega F2](../milestones/F2-instalaciones-suscripciones.md). Incluye favoritas, no la ubicación reciente opcional. Se implementaron 0004 PostgreSQL/esquema 6 SQLite, credenciales nativas seguras, cookie web y ciclo de baja/rotación. [Guía F2](../../team/F2_INSTALLATIONS_LOCAL.md) · [Contrato implementado](../../contracts/installations-v1.md). Pruebas físicas nuevas en F7.

**Entrada:** favoritas locales y reportes anónimos. **Salida:** el servidor conoce, con consentimiento, qué zonas sigue cada instalación; no recibe nombres personales de favoritas ni trayectorias.

- Implementar el registro/revocación y sincronización descritos en el [contrato de avisos](../../contracts/avisos-notificaciones-v1.md). Mantener el acceso ciudadano sin iniciar sesión.
- Usar una credencial opaca de instalación, guardada con la estrategia adecuada para nativo/web y almacenada como hash en el servidor. Un UUID o token push no autoriza por sí solo a modificar preferencias.
- Sincronizar altas/bajas de celdas aproximadas y preferencias de forma idempotente. Resolver reintentos, desinstalación/borrado de datos, rotación de credencial y rechazo de acceso cruzado. Los nombres «casa», «mamá», etc. continúan locales.
- La última ubicación solo se utiliza si hay permiso, confirmación y antigüedad admisible; el plazo se fija antes de implementar. No hay seguimiento de segundo plano. Puede omitirse inicialmente sin comprometer favoritas.
- Mostrar permiso y estado reales de notificaciones, incluido denegado/no compatible, sin insistir automáticamente en cada apertura.

**Módulos implementados en F2:** backend `installations.py`, `installation_routes.py`; móvil `src/services/installation-repository.ts`, vault por plataforma y estado de consentimiento. Las sesiones de personal permanecen separadas.

**Pruebas de cierre:** dos instalaciones no pueden leer/escribir la otra; sincronización repetida no duplica; borrar favorita cancela su selección para envíos futuros; denegar permiso no rompe mapa/reportes; no salen etiquetas personales ni coordenadas exactas; reinstalación no recupera preferencias privadas ajenas; credencial ausente/revocada falla sin filtrar datos.

## F3 · Motor de avisos, historial y bandeja

**Estado:** cierre técnico local registrado en la [entrega F3](../milestones/F3-avisos-bandeja-outbox.md). [Contrato implementado](../../contracts/alerts-v1.md) · [Guía de actualización](../../team/F3_ALERTS_LOCAL.md). PostgreSQL 0005/SQLite 7; bandeja propia y adaptador de cola exclusivamente de prueba. Las pruebas físicas y los proveedores continúan en F6–F7. Los pasos siguientes conservan el alcance de la fase.

**Entrada:** publicaciones operativas F1 y suscripciones F2. **Salida:** estados y avisos persistentes, consultables por su destinatario y listos para un adaptador de entrega.

- Crear `alert_rules.py`, `alert_engine.py`, `alert_repository.py` y `notification_outbox.py` con reglas versionadas. Los avisos salen de estados y plantillas, nunca de redacción libre de IA.
- Definir umbrales de entrada/salida, persistencia, pausa, agrupación y versión. Los valores sin validación local se identifican como provisionales. No escoger cifras únicamente para obtener una demostración favorable.
- Por defecto: preventivo rojo a 24 h y prioritario rojo a 6 h; amarillo de 24 h opcional, desactivado inicialmente. Evaluación por amenaza, horizonte y zona, con cobertura parcial explícita.
- Guardar evaluación/estado, episodio, versiones del aviso, destinatarios y outbox. Publicar un run y perder el proceso antes de evaluar avisos no puede perderlos definitivamente: usar trabajo pendiente transaccional o reconciliación durable de runs publicados.
- Reejecutar un run no crea nuevos avisos. Datos vencidos/grises no disparan avisos ni descensos. El descenso desde rojo requiere datos nuevos y persistencia; si el aviso original ya venció, se actualiza la ficha sin push.
- Abrir un aviso muestra su versión original y el estado actual por separado. Incorporar bandeja desde Inicio o Mis zonas, conservando las tres pestañas; no depender de la ruta antigua que hoy redirige a Inicio.

**Pruebas de cierre:** repetición/concurrencia, caída después de publicación y antes de evaluación, outbox comprometida con el evento, agrupación sin duplicados por instalación/episodio, escalada pese a pausa ordinaria, oscilaciones con histéresis, descenso con entradas nuevas, gris sin falso cierre, alerta vencida sin reenvío, aislamiento real/demostración, nuevas suscripciones sin ráfaga de historia y consulta privada de bandeja. En esta fase el adaptador de entrega será de prueba, explícito y sin activar pushes reales.

## F4 · Vigencia y revisión de incidentes para avisos de gestión

**Estado:** cierre técnico local en la [entrega F4](../milestones/F4-evidencia-incidentes.md). [Guía](../../team/F4_INCIDENTS_LOCAL.md) · [Contrato](../../contracts/incidents-v1.md) · [Reglas provisionales](../../decisions/0013-incidentes-revisados-f4.md). PostgreSQL 0006/SQLite 8; `alerts-2` extiende la bandeja. Pruebas reales de API y navegador en PostgreSQL aislado; proveedor push y aceptación física siguen en F6–F7. Los pasos siguientes describen el alcance implementado.

**Entrada:** moderación existente y F3. **Salida:** incidentes publicables con evidencia revisada y vigencia propia; avisos de gestión claramente diferentes del índice.

Separar moderación de contenido, revisión de evidencia, atención y vigencia. Un reporte aprobado no se convierte automáticamente en incidente revisado. Reutilizar admin/moderador con permiso explícito de revisión; registrar actor, evidencia aceptada, fecha/fuente, motivo y versiones. No crear un rol institucional ficticio.

Situaciones notificables: vía totalmente cerrada (causa aparte), puente sin paso y desbordamiento activo. Plazo desde evidencia aceptada; renovación solo con información nueva fechada. Desbordamiento tendrá el plazo más corto, puente el más largo; valores versionados según capacidad de revisión. Vencido significa falta de confirmación reciente, nunca resuelto o seguro.

Sin coordinación continúan cálculo, avisos del modelo y recepción de reportes; se suspende la revisión humana y la generación de nuevos avisos de incidentes. La interfaz lo expresa de manera específica. Resolución y cambios sustanciales quedan en historial; cierres se notifican solo a destinatarios originales que los tengan habilitados y cumplan los filtros vigentes.

**Módulos implementados:** `incidents.py`, `incident_rules.py`, `incident_routes.py`, integración transaccional con `governance.py` y reutilización de bandeja/outbox. La IA de coherencia no concede el permiso ni fija por sí sola evidencia aceptada.

**Pruebas de cierre:** aprobación de contenido no notifica; recepción/revisión no reinician vigencia; una evidencia antigua vence inmediatamente si corresponde; renovación sin evidencia nueva rechazada; vencimiento no marca resuelto; renovación sin cambios no genera mensaje automáticamente; solo personas autorizadas revisan; fecha futura/inválida rechazada; reporte de demostración nunca entra en un aviso real; retirar contenido actualiza su visibilidad y avisos relacionados sin borrar auditoría.

## F5 · Integrar infraestructura en un entorno HTTPS de aceptación

**Entrega real:** [candidato HTTPS, pruebas y evidencia](../milestones/F5-despliegue-entrega.md) · [Guía operativa](../../team/F5_CLOUD_OPERATIONS.md). API/web bajo un origen en Vercel, PostgreSQL/Storage privados y roles de ejecución limitados. Despliegue y worker ejecutados desde Actions; respaldo/restauración portable comprobados. F6–F7 conservan proveedores push, experiencia y aceptación física. La entrega registra el cron antes de cerrar la fase.

**Entrada:** esquema y contratos estables de F1–F4; paquetes locales existentes. **Salida:** candidato real accesible por red externa, preparado para probar push sin mezclar pruebas con usuarios.

Seguir la [arquitectura de despliegue](../../deployment/ARCHITECTURE.md): PostgreSQL y objetos privados en Supabase; API ligera y web en Vercel; worker y verificaciones en Actions. Confirmar condiciones gratuitas y límites en las cuentas antes de activarlos. El presupuesto y la plataforma no sustituyen las pruebas de integración.

Crear migraciones aditivas para las entidades nuevas, aplicar en una base vacía y en una copia de una base existente. Mover objetos por hash con verificación de integridad, sin copiar secretos ni reportes de prueba como reales. Preparar respaldo/restauración remota, secretos, TLS, orígenes exactos, sesiones/CSRF del personal, cron y diagnóstico. Dar al worker trabajo de un ciclo con timeout menor al lease, no un proceso `--watch` permanente.

**Pruebas de cierre:** objetos privados inaccesibles sin permiso; anon no accede a tablas internas; API no depende del disco local; proveedor real lee/escribe objetos con hashes correctos; migración conserva datos; restore comprobado; caída y vencimiento conservan significado; credenciales de DB/Storage ausentes del bundle web/APK/logs; publicación de cuatro capas y recepción/moderación por HTTPS desde otra red; retraso del cron visible y sin fecha de validez fabricada.

## F6 · Entrega real Android y Web Push

**Entrada:** avisos persistentes, HTTPS y consentimiento. **Salida:** avisos recibidos en los dispositivos objetivo con la app cerrada, enlazados a su ficha, con fallos trazables.

- Antes de generar credenciales, fijar identidad/propiedad: package Android, esquema, proyecto de compilación y origen web. Hoy existen identificadores `vigia-demo`/`com.vigia.demo`; decidir migración antes de distribuir, sin romper instalaciones o favoritas silenciosamente.
- Android: compilación propia, canales, permisos, registro/rotación de tokens y proveedor de entrega. Configurar credenciales nativas y guardar firma de release. El pipeline reproducible de APK se hará en Actions; no depende de que cada usuario ejecute Expo Go.
- iPhone/web: manifiesto instalable, service worker, suscripción Web Push, VAPID, permiso mediante acción del usuario y guía «Añadir a inicio». Si el dispositivo no cumple los requisitos, mostrar la limitación sin afirmar cobertura push. No se propone APK para iPhone.
- Adaptadores separados sobre la misma outbox: Expo/Android y Web Push. Validar endpoints de Web Push, errores temporales/permanentes y revocación. Revalidar vigencia, consentimiento y versión justo antes de enviar.
- Textos revisados y con enlace seguro a la ficha. Evitar caché de datos privados/de personal en el service worker; la caché de una capa vencida no es estimación vigente.

**Pruebas de cierre:** recepción real en Android APK e iPhone instalado en inicio, app cerrada y pantalla bloqueada; permiso denegado; sin red/recuperación; token rotado/inválido; 429/timeout/errores; enlace a aviso original aunque cambie el run; baja de suscripción antes de enviar; mensaje vencido no sale; endpoints maliciosos no producen SSRF; recibo del proveedor se registra sin llamarlo lectura. Probar un aviso técnico claramente identificado en el entorno de aceptación y luego el recorrido completo del motor con entradas de prueba aisladas. No inventar una emergencia pública para comprobarlo.

## F7 · Aceptación, publicación y continuidad

**Entrada:** F1–F6 comprobadas. **Salida:** release identificable y operable por el equipo, con cobertura declarada y procedimiento de recuperación.

1. Revisar Inicio/Reportar/Mis zonas: nombres y selección comprensibles; sin códigos H3, índices crudos o herramientas internas como contenido principal; fuente, vigencia y límites al alcance del detalle. Referencias a barrios solo si se comprueban. Mantener texto ampliado y alternativas al mapa.
2. Completar el [guion físico](../../team/H08_H10_PHYSICAL.md) del candidato y añadir los recorridos de preferencias, bandeja, APK/PWA y recepción con app cerrada. Registrar modelo, OS, red, commit, canal, fecha y resultado. Las confirmaciones anteriores no aprueban pantallas nuevas automáticamente.
3. Ejecutar CI existente y nuevas suites relevantes; archivar evidencias de F1–F6 con secretos saneados. Dejar sin afirmar las métricas predictivas que no puedan calcularse con incidentes admisibles.
4. Preparar respaldo, restauración, desactivación de envíos sin detener reportes y reversión de API/web/worker compatibles con el esquema. No automatizar una migración destructiva para «volver atrás».
5. Promover el SHA aceptado de `dev` a `main`, crear release y publicar artefactos versionados. Confirmar que worker/API/app corresponden a versiones compatibles. Revisar primera ejecución programada y próxima expiración real.
6. Actualizar STATUS, guía de instalación/uso, operación y contacto responsable. Cerrar cada fase solo con resultados enlazados y limitaciones abiertas, no por tener archivos o un workflow verde.

No condicionan esta entrega: carga de 50 usuarios, simulador, fotos, API Gemini real, entrenamiento ML, nuevas cuencas o evaluación de rutas. Caché/comparación de versiones pueden mejorar eficiencia después; las peticiones actuales de mapa cada cinco minutos no recalculan el motor.

## Regla de traspaso por fase

Cada PR indicará fase, problema, archivos/migraciones, compatibilidad, parámetros pendientes, pruebas ejecutadas/no ejecutadas y siguiente tarea concreta. Conservar los [traspasos](../../team/HANDOFF_TEMPLATE.md). F1–F7 son identificadores de esta ruta, no renumeraciones de H08/H09/H10.

Al terminar una fase, añadir su registro en `docs/project/milestones/`, actualizar [STATUS](../STATUS.md) y [PENDING](../PENDING.md), y enlazar la evidencia desde esta ruta. Nunca subir `.env`, bases privadas, tokens de dispositivos ni respaldos al repositorio público.
