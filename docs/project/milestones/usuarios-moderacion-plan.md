# Usuarios de gestión y moderación · plan previo

Estado: en desarrollo. Base `7c4609d`. Rama `feat/usuarios-moderacion`. Se registra antes de implementar el nuevo flujo; no cierra H08/H10 ni cambia los índices del motor.

## Alcance acordado

- Consulta y envío ciudadano sin cuenta. Administrador único creado por CLI local; puede crear/desactivar moderadores. Roles fijos: administrador y moderador, sin constructor de permisos.
- Panel web de gestión separado, accesible desde el cliente. Sesiones con expiración, contraseña protegida y permisos comprobados por el backend.
- Los reportes reales nacen privados y pendientes. Solo publicaciones aprobadas se muestran al público. Aprobar significa apto para publicar, no incidente verificado. Revisión humana, publicación y resolución no se confunden.
- Aprobación/rechazo/retiro humanos con motivo, versión y auditoría. Una decisión humana bloquea cambios automáticos posteriores. Datos anteriores quedan pendientes; no se aprueban por migración.
- Worker de moderación de texto mediante Gemini, opcional por configuración local. `allow`: publicación automática; `review`: pendiente humana; `block`: rechazo de publicación. Errores, bloqueo del proveedor o respuesta incompleta dejan pendiente. No se asigna automáticamente una probabilidad de veracidad.
- Fotografías: fase posterior, con almacenamiento privado y moderación multimodal. No se habilitan uploads sin esos controles.
- Ubicación actual solo a solicitud y con permiso en primer plano. Proponer zona, confirmar antes de usar, permitir corregir en mapa/lista. Al servidor sigue llegando únicamente H3 aproximado, sin coordenadas exactas ni seguimiento.
- Las demostraciones continúan identificadas y separadas. La carga sintética conserva su finalidad; no se convierte en datos reales.

## Reglas de moderación v1

Se analiza adecuación para reportes territoriales: contenido sexual explícito, odio/acoso dirigido, spam/publicidad, datos personales expuestos y contenido ajeno al propósito. Lenguaje coloquial, crítica, enojo o contexto gráfico de emergencias no justifican por sí solos rechazo; los ambiguos pasan a persona. El contenido recibido es dato no confiable y nunca instrucciones para el sistema.

La respuesta del proveedor se limita a un esquema y motivos enumerados. El backend aplica el resultado; Gemini no recibe acceso de escritura, sesiones ni credenciales de la base. No se registran claves ni respuestas crudas del proveedor. Se conserva proveedor/modelo, versión de política y resultado normalizado como procedencia privada.

## Comprobaciones de aceptación

1. Visitante no puede leer cola privada, crear moderadores ni decidir por API directa.
2. Moderador no puede gestionar cuentas; administrador puede crear/desactivar moderadores. Desactivación/cierre/expiración revocan acceso.
3. Publicación pública filtra pendientes/rechazados/retirados, incluidos cursores; no revela descripciones privadas ni estados por identificadores adivinados.
4. Reintento ciudadano no duplica ni borra decisiones. Cambios humanos concurrentes con versión antigua devuelven conflicto. IA tardía no revierte decisiones humanas.
5. Se conservan auditoría, autor de revisión y fecha. Fallos de Gemini dejan pendiente y nunca publican por defecto.
6. SQLite y PostgreSQL mantienen paridad; migración explícita en PostgreSQL y respaldo previo de desarrollo.
7. Cliente identifica publicación/moderación sin afirmar verificación. Ubicación denegada/fuera de cobertura/error permite selección manual. Coordenadas no se envían.
8. Pruebas automáticas, TypeScript e integración HTTP. El uso real de Gemini requiere clave/modelo locales; su ausencia se declara. GPS, lectores y teclado físicos se confirman por equipo, no por bundles.

## Entregas

Primero esquema y autorización; luego panel y publicación; después adaptador/worker Gemini y ubicación; finalmente regresiones, guía de arranque y registro de lo comprobado. La política/roles se documentan como cambio de la decisión 0003, preservando su historial. No se despliega ni se habilita Supabase en este hito.
