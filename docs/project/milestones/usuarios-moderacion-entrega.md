# Usuarios y moderación · entrega técnica local

Fecha: 9 de diciembre de 2026. Base `7c4609d`; rama `feat/usuarios-moderacion`. [Plan registrado antes de implementar](usuarios-moderacion-plan.md). Estado: implementación técnica comprobada; aceptación física de panel/GPS y configuración real de Gemini pendientes según alcance acordado. H08/H10 no se cierran con esta entrega.

## Qué se implementó

| Fase | Entrega |
| --- | --- |
| Acceso | Administrador único por CLI, creación/desactivación de moderadores, sesiones de ocho horas, revocación, contraseñas scrypt y protección CSRF |
| Publicación | Reportes reales pendientes privados; aprobación/rechazo/retiro con motivo y versión; auditoría y rechazo de decisiones concurrentes obsoletas |
| IA | Adaptador Gemini de texto con esquema cerrado, política versionada y worker separado; fallos pendientes, lease por ejecución y prioridad de la revisión humana |
| Cliente | Publicaciones reales aprobadas sin afirmar hechos verificados, recibo separado de publicación, panel desde Favoritas, permiso GPS solicitado por acción y zona propuesta a confirmar |
| Datos | PostgreSQL migración 0002, SQLite esquema 5, export privado con estado de publicación, sin transferir sesiones/aprobaciones en importaciones |

El público sigue viendo solo metadatos; las descripciones permanecen privadas para el equipo de revisión. La demostración conserva el flujo técnico separado para pruebas/carga. No se publican cuentas ni auditoría en el dataset compartido.

## Evidencia

- Backend completo final: **143 pruebas aprobadas, 0 fallos, 0 omitidas**, con SQLite y PostgreSQL en una base exclusiva `vigia_test_moderation_*`. Incluye los 14 casos de gobernanza y protección de contraseñas; no se usan pruebas de acceso omitidas para cerrar la entrega técnica.
- Cliente/dominio existentes: **63 aprobadas**; red: **9 aprobadas**; ubicación y contrato de moderación: **4 aprobadas**.
- Ruff y TypeScript aprobados. Integridad del dataset público conservada; no cambian fuentes, índices ni umbrales del motor.
- Exportaciones web y Android aprobadas con `expo-location`. Android es un bundle Hermes; no una APK instalada ni una prueba de permiso físico.
- [Recorrido HTTP](../../../data/evidence/local-integration/moderation-2026-12-09.json): repositorio móvil real contra API y SQLite temporal. Comprueba envío privado, sesión, aprobación, proyección pública, reintento, reinicio, retiro y cierre de sesión. Los datos son sintéticos en una base aislada; no se introducen como incidentes reales en desarrollo.
- Gemini se probó con transporte HTTP controlado: respuesta válida, bloqueo/ausencia/incoherencia y ausencia de configuración. **No se llamó al proveedor real**, conforme a la elección del líder.
- GitHub aprobó también cliente/dataset y backend de moderación con un PostgreSQL temporal, desde checkout limpio. [Ejecución sobre el código final](https://github.com/romcode15/ecohack-vigia/actions/runs/48410465457).
- La base de desarrollo se respaldó con `pg_dump`, se comprobó el archivo y se aplicó 0002. Se conservaron sus conteos originales: 2 reportes de demostración, 3 ejecuciones, 12 capturas meteorológicas, 12 capas publicadas y 1 export. El respaldo y las credenciales permanecen privados en `data/runtime/`.

## Aceptación que debe registrar el equipo

Usar el [guion local](../../team/MODERATION_LOCAL.md). Crear la cuenta administradora propia con contraseña oculta, entrar al panel, delegar un moderador y comprobar teclado/lector/texto ampliado. En Android/iPhone confirmar permiso, propuesta/corrección del lugar, denegación, espera agotada y regreso de segundo plano. Registrar commit, teléfono, sistema, Expo y resultado. Las exportaciones y los clientes HTTP no acreditan esas tareas físicas.

Para Gemini real, configurar clave/modelo solo en el servidor, revisar el tratamiento de los textos con el proveedor y evaluar un conjunto de ejemplos revisados por personas antes de asumir calidad de moderación. Fotografías requieren carga privada y revisión multimodal en una fase posterior. La lista privada de gestión tiene límite de 100 por selección; búsqueda/paginación de archivo es una mejora registrada antes de operación de gran volumen.

## Ruta de continuación

1. Completar aceptación del panel y GPS con el equipo, resolviendo hallazgos sin reabrir el alcance del motor.
2. Configurar/evaluar Gemini real cuando se decida; conservar casos dudosos y discrepancias para ajustar la política con evidencia.
3. Añadir fotografías con almacenamiento privado y controles de archivos; después aplicar el rediseño ciudadano aprobado y preparar HTTPS/distribución en su hito correspondiente.
