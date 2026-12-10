# Estado del proyecto · integración local v1

**Preparación remota en rama propia:** configuración local/remote, adaptador de objetos externo, migración 0003 para leases del worker, diagnóstico y paquetes API/worker. No se configura infraestructura ni se migra la base personal. [Guía](../team/REMOTE_PREPARATION_LOCAL.md) · [Plan](milestones/preparacion-remota-plan.md) · [Entrega](milestones/preparacion-remota-entrega.md).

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

Actualizado el 9 de diciembre de 2026. La app integra FastAPI, el motor exploratorio del Damas y la recepción y consulta de reportes provinciales. **Los puntos 1 y 2, pruebas funcionales y conexión/actualización, están cerrados para la v1 local.** El usuario confirmó los recorridos en Android e iPhone. [Aceptación H07 y alcance de la evidencia](milestones/H07-aceptacion-funcional-local.md) · [Implementación H06](milestones/H06-integracion-local-v1.md).

| Área | Disponible | Límite actual |
| --- | --- | --- |
| Prevención | Cuatro capas del Damas, 78 hexágonos, fuentes, fechas y cobertura | Reconstrucción exploratoria con parámetros provisionales; no avisos operativos |
| Actualización | Worker horario en el backend; mapa cada cinco minutos en primer plano, al regresar y mediante Actualizar; reportes con su intervalo independiente | Requiere los servicios locales activos y conexión; conserva la vigencia original ante errores. [Ajuste del mapa](milestones/consulta-mapa-5min.md) |
| Gestión | Envío anónimo, mapa de publicaciones reales aprobadas, moderación con roles y propuesta de ubicación | Aprobar contenido no verifica hechos, vigencia ni atención. GPS físico pendiente |
| Datos de prueba | Modo obligatorio por reporte, filtros separados y base demo distinta por defecto | Filas antiguas sin marca quedan sin clasificar y fuera de ambos listados |
| Avisos | La API y la pantalla informan que la emisión no está habilitada | Sin reglas de emisión implementadas ni push |
| Consulta y favoritas | Explicaciones con plantillas y favoritas locales | Sin API de IA; no evalúa rutas ni garantiza seguridad |

Se mantienen 12 respuestas nuevas de Open-Meteo para reproducir el motor y el caso histórico. Los 16 originales anteriores siguen ausentes y su auditoría permanece documentada. [H05B](milestones/H05B-recaptura-reproducible.md) · [Política de datos](../data/repository-data.md).

En H06, la suite geográfica obtuvo 77 pruebas aprobadas. Las comprobaciones de dominio y ciclo de primer plano obtuvieron 52 aprobadas y las de transporte 6, también ejecutadas con Node 22.21.0. TypeScript, Ruff, integridad de evidencia y exportaciones web y Android se comprobaron. La exportación Android genera el bundle; no es un APK instalado. El recorrido HTTP utilizó el repositorio real del front contra FastAPI con bases temporales y reloj de prueba; no certifica operación meteorológica en vivo. H07 añadió dos regresiones de desconexión y recuperación y ejecutó la selección técnica de aceptación descrita a continuación.

La herramienta de revisión visual automática no pudo iniciarse. Posteriormente, el usuario confirmó la visualización y los recorridos de reportes, filtros, separación de modos, desconexión, recuperación y regreso de segundo plano en Android e iPhone. La aceptación física es reportada, sin observación directa del asistente ni modelos o versiones registrados. La comprobación técnica de cierre obtuvo 12 pruebas del cliente y 21 del backend aprobadas. Accesibilidad y rendimiento siguen pendientes.

Supabase, despliegue, simulador, fotos y notificaciones tienen fases posteriores. La revisión humana de contenido está implementada; Gemini requiere configuración y evaluación real posteriores. La recepción local de reportes no debe presentarse como una plataforma completa de respuesta a emergencias.

**H08:** las mejoras iniciales de contraste, objetivos táctiles, encabezados, alternativas al mapa y virtualización se conservan. La consolidación parte de `dev` con H09 y añade regresiones de cobertura y recarga, manteniendo formulario y reintentos. La rama anterior no se fusiona íntegra porque introducía imports inexistentes y un backend duplicado. El benchmark sigue siendo Node; TalkBack, VoiceOver, texto ampliado y rendimiento físicos requieren confirmación. [Registro H08](milestones/H08-accesibilidad-rendimiento.md).

**H10:** el piloto Damas utiliza 78 celdas H3 r8. El caso descriptivo se reprodujo con el reporte congelado; no hay incidentes admisibles ni episodios independientes para medir acierto/anticipación. Tres ciclos secuenciales de reconstrucción con fuentes reales comprobaron publicación, duplicados, vencimiento y recuperación en una base aislada. H09 local está integrado; la aceptación física final sigue pendiente. [Registro H10](milestones/H10-validacion-consolidacion.md) · [Protocolo](../validation/protocol-v1.0.md) · [Bitácora](../validation/h10-evaluation-log.md).

- [Preparar el backend y los servicios locales](../../apps/api/README.md).
- [Abrir la app en el celular](../team/MOBILE_DEMO.md).
- [Continuar el front](../team/START_HERE.md).
- [Historial inicial de interfaz H02](milestones/H02-mobile-foundation.md).

## H09 local — entrega de cierre

Por instrucción del líder, Supabase y HTTPS quedan aplazados. H09 incorpora PostgreSQL local, importación SQLite v3/v4, claves de envío para reintentos, originales/resultados en objetos por hash, dataset versionado y ciclo publicado desde PostgreSQL. [Decisión de alcance](../decisions/0004-h09-cierre-local.md) · [Continuar y comprobar](../team/H09_LOCAL.md) · [Dataset](../data/dataset-local.md).

Se comprobó un ciclo nuevo de Open-Meteo y el recorrido HTTP con el repositorio móvil: cuatro capas, reporte de demostración sin duplicados, persistencia al reiniciar, separación de modos y recuperación. Son clientes HTTP simulados; no certifican aceptación física nueva. El motor mantiene `historical_replay` y parámetros provisionales. H08 y H10 conservan sus pendientes independientes.
