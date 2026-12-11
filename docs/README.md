# Documentación de Vigía

Última consolidación: 11 de diciembre de 2026. La referencia de desarrollo es `dev`; `main` recibe la integración autorizada con CI. La revisión publicada se fija explícitamente después de las comprobaciones.

## Por dónde empezar

| Necesidad | Documento vigente |
| --- | --- |
| Incorporarse al equipo y elegir una ruta | [Entrada del equipo](team/START_HERE.md) |
| Instalar, actualizar y ejecutar en otra computadora | [Preparación local](team/LOCAL_SETUP.md) |
| Escanear el QR o usar el navegador del teléfono | [Expo Go y web móvil](team/MOBILE_DEMO.md) |
| Saber qué funciona y qué falta | [Estado actual](project/STATUS.md) y [pendientes](project/PENDING.md) |
| Implementar lo que falta para el servicio desplegado | [Fases F1–F7](project/release-v1/README.md), [avisos](contracts/avisos-notificaciones-v1.md) y [arquitectura objetivo](deployment/ARCHITECTURE.md) |
| Ejecutar y verificar el recorrido operativo F1 | [Guía F1](team/F1_OPERATIONAL_LOCAL.md) y [contrato 0.1.3](contracts/risk-cells-v0.1.3.md) |
| Sincronizar favoritas y preferencias con consentimiento | [Guía F2](team/F2_INSTALLATIONS_LOCAL.md) y [contrato de instalaciones](contracts/installations-v1.md) |
| Consultar y desarrollar bandeja, estados y cola de avisos | [Guía F3](team/F3_ALERTS_LOCAL.md), [base alerts-1](contracts/alerts-v1.md) y [extensión alerts-2](contracts/incidents-v1.md) |
| Revisar evidencia, coordinación, atención y vigencia provincial | [Guía F4](team/F4_INCIDENTS_LOCAL.md) y [contrato de incidentes](contracts/incidents-v1.md) |
| Respaldar antes de actualizar PostgreSQL | [Respaldo y recuperación local](team/BACKUP_LOCAL.md) |
| Administrar o moderar contenido | [Usuarios y moderación](team/MODERATION_LOCAL.md) |
| Avisos con la app abierta y seguimiento de envíos propios | [Entrega 0.1.2](project/milestones/avisos-internos-v012.md) y [contrato de comprobantes](contracts/report-receipts-v1.md) |
| Preparar el siguiente entorno remoto | [Preparación remota](team/REMOTE_PREPARATION_LOCAL.md) |
| Operar la web/API y el motor en la nube | [Operación F5](team/F5_CLOUD_OPERATIONS.md) |
| Revisar reloj, renovación del token y recuperación del worker | [Programación cloud](deployment/SCHEDULER.md) |
| Compilar APK firmado y publicar la página de descargas | [Android y landing](team/ANDROID_LANDING.md) |
| Mantener selección, referencias y lenguaje de las zonas | [Consulta por zona 0.1.1](project/milestones/consulta-zonas-v011.md) |

## Clasificación y mantenimiento

| Ubicación | Contenido | Cómo usarlo |
| --- | --- | --- |
| `team/` | Guías operativas, comandos y traspasos | Seguir la guía vigente; no mezclar alternativas de instalación. |
| `project/STATUS.md` | Resumen actual y evidencia principal | Actualizar cuando se integre o acepte un cambio. |
| `project/PENDING.md` | Trabajo aún no completado y criterio para comprobarlo | Una propuesta no cuenta como implementación. |
| `project/milestones/` | Planes y entregas fechados | Historial del candidato evaluado; sus conteos no son necesariamente los de hoy. |
| `decisions/` | Decisiones y motivos | Conservar el historial; enlazar la decisión que sustituya a otra. |
| `contracts/` | Interfaces y significado de campos | Referencia para front, backend y motor. |
| `design/` | Reglas UX/UI y revisiones | Aplicar al modificar interfaces; no equivalen a aceptación física. |
| `data/` | Procedencia, datasets y política de archivos | Separar fuentes públicas, declaraciones privadas y ejemplos. |
| `validation/` | Protocolos y evaluación | Distinguir reproducibilidad de exactitud predictiva. |
| `deployment/` | Arquitectura objetivo y condiciones de activación | Un plan no equivale a un proveedor configurado o aceptado. |

El [README principal](../README.md) conserva la propuesta del proyecto en futuro, según la presentación acordada. El estado de implementación se consulta aquí y en STATUS. No reescribir los resultados de un hito antiguo como si se hubieran obtenido con el código actual.

Las bases, claves, objetos y respaldos privados permanecen fuera de Git. La migración aplicada en una computadora no actualiza las de los demás. Una exportación web o una prueba HTTP tampoco acredita una prueba física de Android/iPhone.
