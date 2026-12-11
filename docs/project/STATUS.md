# Estado actual de Vigía

Consolidado el **11 de diciembre de 2026**. App HTTPS: **https://ecohack-vigia.vercel.app**; página de descarga: **https://vigia-descargas.vercel.app**. F1–F5 y la distribución Android/web están integradas en `dev` y `main`, con CI y publicación por SHA revisado. La revisión del servicio se consulta en `/api/v1/release`; los recibos de cada entrega conservan sus revisiones históricas. [Entrada del equipo](../team/START_HERE.md) · [Instalar/actualizar y arrancar](../team/LOCAL_SETUP.md) · [Pendientes actuales](PENDING.md) · [Índice documental](../README.md).

Las entregas F1–F4 siguientes conservan su aceptación local original; F5 registra su integración real por HTTPS. Sus conteos históricos no se reinterpretan como pruebas nuevas ni aceptación física.

**Actualización 0.1.2 preparada:** avisos internos desde cualquier pantalla con la app activa y seguimiento privado de los reportes enviados desde el dispositivo. Incluye recepción, pendiente, aprobación/rechazo/retirada, motivos públicos acotados y ausencia de repeticiones por versión. SQLite 9 / PostgreSQL 0007; cloud requiere transición aditiva en dos fases. [Entrega, pruebas y pendientes](milestones/avisos-internos-v012.md) · [Contrato y migración](../contracts/report-receipts-v1.md). Push con app cerrada, fotos y activación Gemini conservan su alcance pendiente; los apartados históricos inferiores no describen estas capacidades nuevas.

**Consulta por zona 0.1.1 publicada:** Inicio solicita una zona antes de mostrar su ficha; conserva la selección al cambiar amenaza/periodo o actualizar. Los 78 números son estables y muestran distancia aproximada en línea recta desde un punto documentado de Alluriquín. Se retiran el interruptor del fondo, las etiquetas «piloto» modificadas y la frase técnica del periodo. Se conserva la procedencia histórica y la incertidumbre. Web/API, APK firmado y landing publicados con fuente `1a405889afa57951581c003e5d5ea0b46fe8300b` y CI aprobado. Pruebas locales y navegador HTTPS real aprobados. [Alcance, fuentes, pruebas y recibo](milestones/consulta-zonas-v011.md). Aceptación física y descarga binaria local completa pendientes; esta última agotó el tiempo de transferencia, aunque el build/firma/publicación remotos finalizaron correctamente.

**F1 implementada en la copia local:** se añadió el recorrido operativo PostgreSQL → API → mapa con captura reciente de modelo, emisión desconocida, contrato 0.1.3 y vencimiento común de una hora. Se preserva el recorrido histórico. La prueba con Open-Meteo real se hizo en una base aislada, sin modificar reportes habituales; no deja un worker permanente activo ni cambia automáticamente `dev` remoto. [Entrega F1](milestones/F1-motor-operativo.md) · [Ejecutar y comprobar](../team/F1_OPERATIONAL_LOCAL.md) · [Procedencia](../decisions/0010-procedencia-operativa-f1.md).

**F2 implementada y comprobada localmente:** Mis zonas permite compartir celdas aproximadas con consentimiento, guardar preferencias y desvincular sin borrar favoritas locales. Se implementaron credenciales nativas seguras, cookie web, versiones, baja y rotación; no activa avisos. La base del líder pasó a 0004 después de respaldo/restauración; los compañeros deben actualizar su propia base y dependencias. Pasaron 216 pruebas backend, 87 de dominio móvil, 10 de transporte, 7 específicas F2, 10 de canal y 9 recorridos web. Además se comprobó el front con API/PostgreSQL reales en Edge headless. [Entrega F2](milestones/F2-instalaciones-suscripciones.md) · [Guía](../team/F2_INSTALLATIONS_LOCAL.md) · [Contrato](../contracts/installations-v1.md). Aceptación física nueva pendiente en F7.

**F3 implementada localmente:** estados con histéresis, episodios/versiones, bandeja privada desde Mis zonas y outbox durable con adaptador de prueba. La publicación registra su evaluación en la misma transacción; repetir o recuperar no duplica avisos. La base del líder pasó a 0005 tras restaurar y comparar el respaldo; las copias del equipo requieren su propia actualización. [Entrega F3](milestones/F3-avisos-bandeja-outbox.md) · [Guía](../team/F3_ALERTS_LOCAL.md) · [Contrato](../contracts/alerts-v1.md). Push y aceptación física nueva siguen pendientes.

**F4 implementada localmente:** permiso explícito de revisión, coordinación acotada, evidencia fechada, renovación, atención y vencimiento separados. Aprobar contenido no crea un incidente revisado. La bandeja distingue avisos de gestión del modelo; retirar contenido oculta la información pública y conserva la auditoría privada. PostgreSQL 0006/SQLite 8 y contrato `alerts-2`: actualizar API y móvil juntos. El recorrido de navegador se comprobó con FastAPI/PostgreSQL reales en una base aislada, sin publicar notas privadas. [Entrega F4](milestones/F4-evidencia-incidentes.md) · [Guía](../team/F4_INCIDENTS_LOCAL.md) · [Contrato](../contracts/incidents-v1.md).

**F5 cerrada técnicamente:** web y API en un origen HTTPS, PostgreSQL 0006/Storage privados, conexiones API/worker limitadas, publicación operativa real y despliegue ejecutado desde Actions. Se probaron cliente móvil, navegador y sesión administrativa contra HTTPS; sin reportes ficticios ni notificaciones externas. Respaldo final: 35 tablas/362 filas y 33 objetos, con restauración portable verificada en una base local nueva. El reloj de Supabase disparó automáticamente Actions y el ciclo terminó correctamente; cron permanente cada quince minutos con token restringido en Vault. [Entrega y recibo](milestones/F5-despliegue-entrega.md) · [Operación y recuperación](../team/F5_CLOUD_OPERATIONS.md) · [Programador](../deployment/SCHEDULER.md). F6/F7 conservan sus pendientes propios.

**Ruta restante:** F6, entrega push Android/web; F7, lenguaje/experiencia final, aceptación física y publicación de release. La [arquitectura](../deployment/ARCHITECTURE.md) registra la infraestructura F5 activada y los proveedores aún pendientes. La prevención sigue delimitada al Damas y la gestión es provincial. La prueba de 50 clientes no condiciona esta release por indicación del líder. [Decisión 0009](../decisions/0009-servicio-territorial-y-despliegue.md).

**Distribución Android/web:** APK firmado 0.1.1 publicado y enlazado desde la landing, con acceso web para iPhone y computadoras. [Entrega actual y límite de descarga local](milestones/consulta-zonas-v011.md). La primera entrega 0.1.0 conserva su comprobación histórica de descarga completa/hash y mapa con teselas reales: [antecedente](milestones/F6-android-landing-map.md). [Compilar, publicar y recuperar](../team/ANDROID_LANDING.md). F6 conserva proveedores push y F7 aceptación física. La release descargable no acredita estos pendientes ni precisión predictiva.

**Preparación remota integrada:** PR #35 incorpora configuración local/remote, adaptador de objetos externo, migración 0003 para leases del worker, diagnóstico y paquetes API/worker. La API y el worker se comprobaron en procesos separados; no hay aceptación de servicios Supabase/Vercel ni cron remoto. [Guía](../team/REMOTE_PREPARATION_LOCAL.md) · [Entrega](milestones/preparacion-remota-entrega.md).

**Actualización local comprobada:** se respaldó y restauró la base del equipo del líder, se aplicó 0003 y se conservaron registros y objetos. Se ejecutó un ciclo real del worker, sin dejarlo continuo. Este resultado no migra las bases de los demás ni garantiza que aquel ciclo siga vigente. [Registro](milestones/actualizacion-local-0003.md) · [Respaldo](../team/BACKUP_LOCAL.md).

**Front actual:** tres pestañas; pantalla de carga de PR #37, paleta de PR #40, consulta del mapa cada cinco minutos de PR #39 y jerarquía de botones del PR #54. Inicio mantiene vigencia y Actualizar; la consulta por zona añade referencias comprensibles y selección previa a la ficha. Los códigos H3 permanecen en detalles internos, sin ser el nombre principal de la zona.

**Issue 33 · experiencia ciudadana:** integrado por PR #34 y cerrado en alcance técnico por indicación del líder. Incluye tres pestañas, formulario por pasos y separación interno/público. La reconstrucción sigue siendo exploratoria y la moderación no verifica hechos. [Continuar y probar](../team/CITIZEN_LOCAL.md) · [Entrega y evidencias](milestones/33-experiencia-ciudadana-entrega.md). Aceptación física/usabilidad siguen pendientes y no se declaran aprobadas; H08/H10 conservan sus condiciones.

**Usuarios y moderación:** implementados Administrador/Moderador, panel `/admin`, publicación privada hasta aprobación y auditoría con prioridad humana. Gemini de texto está listo para configurar después por elección del líder; no hay prueba real de su API ni fotos. El cliente propone ubicación con permiso y confirmación, enviando solo la zona aproximada. [Guía y aceptación](../team/MODERATION_LOCAL.md) · [Decisión 0006](../decisions/0006-usuarios-moderacion.md).

**Datos compartidos:** el [dataset público del piloto](../../data/datasets/pilot/README.md) permite aportar ejecuciones completas mediante `dataset:add`, regenerar tablas y comprobar fuentes en Git. Publicación inicial: 9 ejecuciones, 5 muestras distintas, 4 repeticiones agrupadas, 1560 filas de resultados y 80 de lluvia de modelo. No incluye incidentes verificados ni declaraciones privadas; el export PostgreSQL continúa separado.

## Consolidación actual H08/H09/H10

| Hito | Estado actual | Requisito de cierre |
| --- | --- | --- |
| H08 | Corrección técnica: cobertura parcial, recarga de mapas y UTF-8 | Confirmación física Android/iPhone con lector, texto ampliado y carga |
| H09 | Cerrado local e integrado por PR #29 | Supabase/HTTPS aplazados por decisión 0004; no se reabre |
| H10 | Caso histórico reproducido y tres ciclos locales secuenciales comprobados | Aceptación física del candidato, sin afirmar precisión predictiva |

El líder eligió incluir la aceptación física ahora. [Guion y formulario](../team/H08_H10_PHYSICAL.md). Los ciclos de H10 usan fuentes reales y referencias no contiguas; no prueban observación horaria continua ni cron remoto. [Plan previo](../validation/h10-local-plan.md).

La aceptación H07 del 9 de diciembre cerró los recorridos básicos de la v1 local reportados por el usuario en Android/iPhone. No acredita automáticamente la usabilidad, accesibilidad o rendimiento de las pantallas y candidatos posteriores. [Alcance H07](milestones/H07-aceptacion-funcional-local.md) · [Integración H06](milestones/H06-integracion-local-v1.md).

| Área | Disponible | Límite actual |
| --- | --- | --- |
| Prevención | F1 local: captura operativa, cuatro capas del Damas, 78 hexágonos, fuentes, fechas y cobertura; reconstrucciones conservadas | Emisión desconocida y parámetros provisionales; sin precisión predictiva acreditada; los avisos F3 usan reglas provisionales |
| Actualización | Worker PostgreSQL operativo por defecto; mapa cada cinco minutos en primer plano, al regresar y mediante Actualizar; reportes con su intervalo independiente | Requiere servicios activos; cuatro capas operativas vencen al terminar la hora de referencia, sin extender fechas ante errores. [Guía F1](../team/F1_OPERATIONAL_LOCAL.md) |
| Gestión | Envío anónimo, publicaciones aprobadas, moderación y revisión F4 de evidencia, atención y vigencia provincial | Aprobar contenido no verifica hechos. Plazos provisionales; GPS y pantallas nuevas pendientes de aceptación física |
| Datos de prueba | Modo obligatorio por reporte, filtros separados y base demo distinta por defecto | Filas antiguas sin marca quedan sin clasificar y fuera de ambos listados |
| Avisos | F3–F4: bandeja privada, avisos del modelo e incidentes revisados separados, historial y cola persistente | Adaptador test_only, sin proveedor ni recepción push acreditada; parámetros provisionales |
| Consulta y favoritas | Explicaciones con plantillas; favoritas locales y sincronización F2 opcional de celdas/preferencias | Nombres personales locales; sin API de IA ni evaluación de rutas. La sincronización no concede permisos de notificaciones |

Se mantienen 12 respuestas nuevas de Open-Meteo para reproducir el motor y el caso histórico. Los 16 originales anteriores siguen ausentes y su auditoría permanece documentada. [H05B](milestones/H05B-recaptura-reproducible.md) · [Política de datos](../data/repository-data.md).

## Comprobaciones y límites de la última entrega funcional

PR #39 registra 86 pruebas móviles, 9 de transporte, TypeScript, exportación web y 7 recorridos de navegador aprobados. El [CI de dev](https://github.com/romcode15/ecohack-vigia/actions/runs/48589656391) terminó correctamente en los jobs verify, moderation y remote-preparation. [Entrega detallada](milestones/consulta-mapa-5min.md).

Los conteos anteriores de H06/H07 permanecen en sus entregas históricas. Las pruebas web usan API interceptada/capturas versionadas; las de integración utilizan bases de aceptación. No equivalen a teléfonos físicos, proveedor cloud real, APK instalado ni exactitud predictiva. La aceptación física actual sigue pendiente. La capacidad ante picos de 50 clientes no está certificada y deja de ser condición de esta release. El intervalo de cinco minutos no implementa caché ni elimina la descarga repetida de capas.

Supabase, despliegue y notificaciones requieren las fases F1–F7 de la nueva ruta antes de publicar el servicio con esos compromisos. Simulador, fotos y Gemini real quedan fuera de esta release. La revisión humana de contenido está implementada; Gemini requiere configuración y evaluación real posteriores. La recepción local de reportes no debe presentarse como una plataforma completa de respuesta a emergencias.

**H08:** las mejoras iniciales de contraste, objetivos táctiles, encabezados, alternativas al mapa y virtualización se conservan. La consolidación parte de `dev` con H09 y añade regresiones de cobertura y recarga, manteniendo formulario y reintentos. La rama anterior no se fusiona íntegra porque introducía imports inexistentes y un backend duplicado. El benchmark sigue siendo Node; TalkBack, VoiceOver, texto ampliado y rendimiento físicos requieren confirmación. [Registro H08](milestones/H08-accesibilidad-rendimiento.md).

**H10:** el piloto Damas utiliza 78 celdas H3 r8. El caso descriptivo se reprodujo con el reporte congelado; no hay incidentes admisibles ni episodios independientes para medir acierto/anticipación. Tres ciclos secuenciales de reconstrucción con fuentes reales comprobaron publicación, duplicados, vencimiento y recuperación en una base aislada. H09 local está integrado; la aceptación física final sigue pendiente. [Registro H10](milestones/H10-validacion-consolidacion.md) · [Protocolo](../validation/protocol-v1.0.md) · [Bitácora](../validation/h10-evaluation-log.md).

- [Preparar el backend y los servicios locales](../../apps/api/README.md).
- [Abrir la app en el celular](../team/MOBILE_DEMO.md).
- [Continuar el front](../team/START_HERE.md).
- [Historial inicial de interfaz H02](milestones/H02-mobile-foundation.md).

## H09 local — entrega de cierre

Por instrucción del líder, Supabase y HTTPS quedan aplazados. H09 incorpora PostgreSQL local, importación SQLite v3/v4, claves de envío para reintentos, originales/resultados en objetos por hash, dataset versionado y ciclo publicado desde PostgreSQL. [Decisión de alcance](../decisions/0004-h09-cierre-local.md) · [Continuar y comprobar](../team/H09_LOCAL.md) · [Dataset](../data/dataset-local.md).

Se comprobó un ciclo nuevo de Open-Meteo y el recorrido HTTP con el repositorio móvil: cuatro capas, reporte de demostración sin duplicados, persistencia al reiniciar, separación de modos y recuperación. Son clientes HTTP simulados; no certifican aceptación física nueva. El motor mantiene `historical_replay` y parámetros provisionales. H08 y H10 conservan sus pendientes independientes.
