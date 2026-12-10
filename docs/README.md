# Documentación de Vigía

Última consolidación: 10 de diciembre de 2026. La referencia de trabajo es la rama `dev`.

## Por dónde empezar

| Necesidad | Documento vigente |
| --- | --- |
| Incorporarse al equipo y elegir una ruta | [Entrada del equipo](team/START_HERE.md) |
| Instalar, actualizar y ejecutar en otra computadora | [Preparación local](team/LOCAL_SETUP.md) |
| Escanear el QR o usar el navegador del teléfono | [Expo Go y web móvil](team/MOBILE_DEMO.md) |
| Saber qué funciona y qué falta | [Estado actual](project/STATUS.md) y [pendientes](project/PENDING.md) |
| Respaldar antes de actualizar PostgreSQL | [Respaldo y recuperación local](team/BACKUP_LOCAL.md) |
| Administrar o moderar contenido | [Usuarios y moderación](team/MODERATION_LOCAL.md) |
| Preparar el siguiente entorno remoto | [Preparación remota](team/REMOTE_PREPARATION_LOCAL.md) |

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

El [README principal](../README.md) conserva la propuesta del proyecto en futuro, según la presentación acordada. El estado de implementación se consulta aquí y en STATUS. No reescribir los resultados de un hito antiguo como si se hubieran obtenido con el código actual.

Las bases, claves, objetos y respaldos privados permanecen fuera de Git. La migración aplicada en una computadora no actualiza las de los demás. Una exportación web o una prueba HTTP tampoco acredita una prueba física de Android/iPhone.
