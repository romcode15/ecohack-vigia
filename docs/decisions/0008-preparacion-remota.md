# 0008 · Preparación remota sin despliegue

Fecha: 10 de diciembre de 2026. Estado: implementación y comprobación local.

Se añade un destino de ejecución explícito `VIGIA_RUNTIME_TARGET=local|remote`. Local conserva SQLite/PostgreSQL y archivos locales. Remote exige PostgreSQL, objetos externos, canal público, riesgo operational, orígenes HTTPS exactos y SHA de código. `operational` es la configuración del servidor, no una declaración de precisión del motor: los resultados siguen siendo `historical_replay`.

El adaptador REST de Storage implementa `ObjectStore`, sin SDK adicional ni acceso desde el front. Los objetos se identifican por hash, no se sobrescriben y se verifican después de escribir/leer. Se usan bucket privado y clave del backend; claves nuevas `sb_secret_*` viajan por `apikey`, y JWT legacy también por Bearer. HTTP solo se admite para un servicio de pruebas en loopback y destino local. No se crea ni se configura ningún bucket real.

Las reclamaciones del worker pasan de locks de sesión a una fila con token y lease de 20 minutos, con migración aditiva 0003. Cada reclamación y publicación utiliza transacciones independientes. El publicador bloquea la fila, comprueba token/vencimiento antes de modificar la publicación y al terminar, y rechaza propietarios reemplazados. Un fallo antiguo no cambia el estado del sucesor. El lease no prolonga la vigencia del pronóstico: se mantiene el límite de una hora de referencia. Un job futuro debe tener timeout inferior al lease; no hay heartbeat en esta versión.

API y worker podrán usar URLs de base distintas (`VIGIA_DATABASE_URL`, `VIGIA_WORKER_DATABASE_URL`). Ya no se necesita una sesión persistente para el control de ciclos; el lock global de publicación que permanece es transaccional.

Los paquetes `api` y `worker` incluyen código, esquema, lock y requerimientos por perfil. Solo el worker incluye seis rásteres recortados verificados y cauces OSM. Se excluyen teselas originales, bases, credenciales, fixtures ciudadanos y archivos locales arbitrarios. El ZIP tiene inventario/hash y fechas fijas; la restauración requiere SHA confiable y directorio nuevo, rechaza rutas ambiguas/duplicadas/enlaces y valida todos los archivos antes de escribir.

La reconstrucción congelada compara exactamente los campos, salvo las coordenadas transformadas `reaches[*].section_wgs84`: se admite redondeo de PROJ entre Windows/Linux de hasta `1e-12` grados absolutos, menos de 0,12 micras. No se aplica tolerancia a lluvia, áreas, pesos, píxeles o índices, ni se modifica la evidencia guardada. CI ejecuta la reconstrucción completa y la lectura por procesos separados en Linux.

`/health` conserva compatibilidad; `/api/v1/pipeline/status` muestra publicación, vigencia, último intento/fallo saneado, y `/ready` responde 503 cuando no hay publicación vigente. Los reportes pueden funcionar aunque prevención esté vencida. El diagnóstico es de metadatos y declara `objects_checked=false`; probar las cuatro capas es una comprobación adicional obligatoria al configurar el alojamiento.

No se migran datos personales ni objetos existentes automáticamente. Las referencias `local-objects://` requieren traslado controlado antes de reutilizar una base en cloud; no se implementa un fallback silencioso al disco de la computadora. El proveedor real, TLS/conexiones, cuotas, credenciales y ciclo programado se aceptarán en la siguiente fase de despliegue. No se modifica el índice ni se activa IA/push/fotos.

Referencias: [API de Storage](https://supabase.com/docs/reference/self-hosting-storage/introduction), [claves nuevas](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys), [conexiones PostgreSQL](https://supabase.com/docs/guides/database/connecting-to-postgres).
