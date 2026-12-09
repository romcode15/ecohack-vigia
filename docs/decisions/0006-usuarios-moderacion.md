# Decisión 0006 · Usuarios de gestión y moderación

Fecha: 9 de diciembre de 2026. Sustituye únicamente la publicación inmediata de metadatos reales de la decisión 0003; conserva consulta/envío sin cuenta y el cierre local de H09.

El líder eligió dos roles fijos: Administrador único y Moderador asignado por el administrador. El ciudadano no inicia sesión. Gemini se usará para adecuación del contenido, no para confirmar hechos. El líder pidió dejar la clave/configuración real de Gemini para después.

Los reportes reales nacen privados. La API pública solo expone metadatos de los aprobados, sin descripción privada, claves de envío, identidad de revisores ni coordenadas exactas. La descripción permanece para revisión, incluso al aprobar: no se amplía su exposición silenciosamente. Las demostraciones conservan su consulta técnica explícita para pruebas/carga y nunca se mezclan con reportes reales.

`review_status=pending` sigue indicando que no se verifica el hecho. La nueva publicación tiene `pending`, `approved`, `rejected` y `withdrawn`. No representa vigencia, atención, resolución ni seguridad. `review_available` en el contrato informa la capacidad de moderación del backend; no certifica que haya alguien de turno.

Administrador y Moderador pueden decidir publicaciones con motivo y versión esperada. Cada cambio queda auditado; conflictos de versión requieren actualizar. Solo el administrador crea/desactiva moderadores. No hay registro público de gestores, constructor de roles ni segunda cuenta administradora por API. Las contraseñas se protegen con scrypt y sal aleatoria; los tokens de sesión solo se guardan por hash, vencen a las ocho horas y se revocan al cerrar sesión o desactivar/activar una cuenta. Las escrituras requieren protección CSRF y permisos del servidor.

El worker Gemini toma solo textos reales pendientes; `allow` aprueba, `review` mantiene pendiente y `block` rechaza. Requiere clave/modelo explícitos y un comando de ejecución; no hay llamadas en el envío ciudadano ni por abrir el panel. Fallo, bloqueo o respuesta inválida deja pendiente. Una decisión humana prevalece sobre IA tardía y reintentos. Se guardan modelo, política y motivos normalizados; no se conserva la respuesta cruda del proveedor en logs ni se considera probabilidad de veracidad.

Las imágenes permanecen fuera de este entregable. Requerirán carga privada, tamaños/tipos acotados y revisión multimodal antes de habilitarlas. La ubicación actual se solicita solo al pulsar el botón; propone una zona que se debe confirmar. El dispositivo convierte a zona H3 provincial y no envía sus coordenadas exactas, precisión ni recorrido.

Esta entrega es local. El panel HTTP solo corresponde a pruebas en equipo/red de confianza; para distribución pública hacen falta HTTPS y la revisión de despliegue. El límite provisional de envío real es 30 intentos por origen en cinco minutos; login 20 por origen y ocho por cuenta en quince minutos. Son controles iniciales, no un sistema completo contra abuso distribuido. No hay recuperación por correo, MFA ni disponibilidad institucional prometida.

Las cuentas nuevas usan scrypt `N=32768, r=8, p=3`, sal aleatoria y parámetros registrados en el hash; se evita aceptar costos arbitrarios desde un hash malformado. Referencia: [almacenamiento de contraseñas OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt). Se conserva lectura del formato inicial para no invalidar cuentas locales que se hubieran creado durante la revisión.

La [guía del hito](../team/MODERATION_LOCAL.md) registra arranque, aceptación y pendientes. El [plan previo](../project/milestones/usuarios-moderacion-plan.md) conserva el alcance y las reglas anteriores a ejecutar pruebas.
