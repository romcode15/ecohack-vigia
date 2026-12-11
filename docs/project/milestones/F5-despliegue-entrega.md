# F5 · Despliegue HTTPS y operación cloud

Continuación de la [preparación Supabase](F5-supabase-preparacion.md). Origen comprobado: **https://ecohack-vigia.vercel.app**. [Guía operativa](../../team/F5_CLOUD_OPERATIONS.md).

## Implementado y comprobado

- Proyecto Vercel Hobby y paquete único de web pública/FastAPI; API ligera y recursos estáticos separados del motor. Certificado CA fijado por hash, TLS completo y secretos privados de producción.
- Corrección de los enlaces directos de Expo Web: las rutas de favoritas, reportes y bandeja sirven su pantalla al recargar, sin caer en un error de archivo ausente dentro de la función.
- Captura real de Open-Meteo, cálculo y publicación en Supabase: cuatro capas de 78 celdas, 17 objetos por hash y evaluación de avisos sin proveedor. El cliente móvil leyó y verificó las cuatro capas por HTTPS sin interceptar API.
- Roles distintos para API y worker, sin privilegios de propietario. La API no puede publicar datos del motor; el worker no puede administrar personal ni revisar incidentes. No se importaron reportes, cuentas o favoritos locales.
- Navegador real contra HTTPS: mapa, favorita local, nombre privado, consentimiento, cookie Secure/HttpOnly/SameSite Strict, preferencias, bandeja y baja. La instalación temporal se eliminó; cero reportes ficticios y cero envíos a proveedores.
- Respaldo de 35 tablas, 336 filas y 17 objetos. Restauración a una base local propia de prueba con coincidencia de todas las filas y hashes; la base temporal se eliminó y la fuente remota no se modificó.
- Workflows de despliegue explícito y ciclo programado, con Secret/entorno separados, SHA revisado, permisos de lectura del repositorio, lease, concurrencia y timeout. Dos pruebas del constructor de artefactos y lint de las herramientas cloud aprobados.

## Revisión aceptada y pruebas externas

El código aceptado es `d77f80f6c6b8c88fab538cd090be23b3d4acc3a4`. [CI completo](https://github.com/romcode15/ecohack-vigia/actions/runs/48718732300) y [despliegue desde Actions](https://github.com/romcode15/ecohack-vigia/actions/runs/48719349052) terminaron correctamente. La API y el worker quedaron fijados a esa revisión. Los PR [#42](https://github.com/romcode15/ecohack-vigia/pull/42) y [#43](https://github.com/romcode15/ecohack-vigia/pull/43) ya están fusionados en `dev`. Por autorización del líder se promueve la integración a `main`, con CI en ambas ramas y sin cambiar automáticamente el SHA del servicio publicado.

El [primer ciclo real de Actions](https://github.com/romcode15/ecohack-vigia/actions/runs/48718683155) publicó la referencia de las 05:00 UTC. La ejecución posterior de la revisión final reconcilió la misma hora sin duplicar. El cron nativo de GitHub quedó activo a los minutos 07/22/37/52, pero no produjo eventos `schedule` durante la aceptación. Por autorización del líder se activó un [reloj de respaldo en Supabase](../../deployment/SCHEDULER.md): dispara el mismo workflow con token restringido en Vault, sin calcular el motor en PostgreSQL.

La prueba inicial de ese reloj produjo HTTP 204 y un [ciclo real correcto](https://github.com/romcode15/ecohack-vigia/actions/runs/48726491709). El transporte final utiliza HTTP acotado, sin escribir el token en la cola compartida de `pg_net`. Se repitió la prueba desde el temporizador con este transporte. GitHub registra estos disparos como `workflow_dispatch`; el recibo los identifica como automáticos por su origen `supabase_pg_cron`, sin afirmar que se observó el cron nativo. Los roles de API, worker y ciudadanía no pueden ejecutar el dispatcher ni leer Vault. El job de prueba se elimina tras su único disparo.

**Cierre técnico F5:** el [ciclo automático del transporte definitivo](https://github.com/romcode15/ecohack-vigia/actions/runs/48727258275) terminó correctamente el 11 de diciembre a las 01:18 de Ecuador. Reconcilió la publicación vigente de las 06:00 UTC sin duplicados. Se comprobó el recibo del reloj, HTTP 204, artefacto de Actions y estado operativo público, sin reportes ficticios ni envíos externos. El programador permanente queda activo; F6 y F7 continúan pendientes.

Además, el [primer ciclo de la cadencia permanente](https://github.com/romcode15/ecohack-vigia/actions/runs/48727725562) terminó correctamente a las 01:22 de Ecuador: job `vigia-worker`, HTTP 204 y reconciliación sin duplicados. A continuación pasaron otra vez la consulta de cuatro capas con el cliente móvil y el recorrido ciudadano en navegador real, sin interceptar la API ni crear reportes.

[Recibo saneado del candidato](F5-cloud-evidence.json). El recorrido ciudadano se repitió sobre el candidato publicado; también se comprobaron login administrativo, cola privada y logout por HTTPS. No se insertaron, publicaron ni aprobaron reportes ficticios. No se aceptó evidencia ni se activó coordinación automáticamente.

El respaldo final incluyó el administrador y las dos publicaciones reales: **35 tablas, 362 filas y 33 objetos** comparados correctamente el 11 de diciembre a las 00:18 de Ecuador. Las cifras del primer checkpoint se conservan arriba como historial, no como el tamaño actual permanente de la base.

Durante la aceptación se corrigieron dos fallos: el sondeo de puertos F4 confundía `TIME_WAIT` de Linux con un servidor activo, y el verificador de despliegue comprobaba el alias antes de su propagación. El sondeo mantiene el rechazo de listeners activos; la verificación ahora espera de forma acotada y sigue exigiendo SHA/canal/runtime correctos. Cinco pruebas del constructor/verificador y el CI nuevo pasaron.

## Límites que se conservan

La restauración portable reconstruye el esquema desde migraciones y restaura datos del dump original; no intenta aplicar `pg_attver` de Supabase a PostgreSQL estándar. Los propietarios, contraseñas y ACL no se dan por restaurados automáticamente: la guía distingue la reaplicación de permisos del ensayo de datos.

No se ha acreditado precisión predictiva, entrega push, accesibilidad física nueva ni usabilidad final. F6 y F7 siguen pendientes. Las referencias temporales originales no se amplían por demoras del cron. El primer candidato usa el código de motor F1–F4; la revisión final de API/worker se registra al aceptar el SHA de F5.
