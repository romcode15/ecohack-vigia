# Preparación remota del backend y motor

Fecha: 10 de diciembre de 2026. Alcance autorizado: preparar y comprobar localmente la ejecución fuera de la computadora. No se crean cuentas, buckets, credenciales, despliegues ni llamadas reales a Gemini.

## Fases y criterios

1. Configuración `local`/`remote`: remoto exige PostgreSQL, almacenamiento de objetos externo, canal público, orígenes HTTPS explícitos y versión de código. La API no puede degradar a SQLite/disco local.
2. Adaptador de objetos externo detrás de `ObjectStore`: originales inmutables por SHA-256, lectura verificada, límites/timeout y errores sin secretos. Compatible con Storage, probado con transporte controlado y servicio HTTP local.
3. Worker: sustituir el bloqueo de sesión por una reclamación persistente con vencimiento y token, compatible con conexiones transaccionales. El publicador rechaza trabajadores vencidos/reemplazados y no altera el resultado del motor.
4. Diagnóstico: estado independiente de API y pipeline, referencia/vencimiento, último intento/fallo saneado; no llamar operativo a un replay.
5. Paquetes API/worker reproducibles: archivos seleccionados, requerimientos fijados por lock, artefactos territoriales verificados y restauración segura en un directorio nuevo. API sin dependencias geográficas; worker sin necesidad de `.git` para publicar su versión.
6. Pruebas: configuración incompleta, fallos/corrupción del almacén, concurrencia/recuperación, paquete alterado y publicación/lectura desde procesos y directorios separados. No usar bases personales ni promover reportes ficticios a reales.

## Límites

Se conservan fórmulas, fuentes, horizontes, vigencia, privacidad, moderación y contratos móviles. Se prepara un adaptador configurable; su compatibilidad real con una cuenta remota y las cuotas se verificará al elegir y configurar el despliegue. No se activan cron remoto, fotos, push ni nuevas cuencas. La aceptación física/usabilidad anterior permanece registrada como pendiente.

Cada fase documentará cambios, comandos, resultados, evidencia y continuación en la entrega. La revisión local no equivale a aceptación cloud.
