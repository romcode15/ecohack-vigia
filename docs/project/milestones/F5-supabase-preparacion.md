# F5 · Preparación real de Supabase

Primer tramo comprobado el **10 de diciembre de 2026**, 23:10 de Ecuador (11 de diciembre 04:10 UTC), con el código `0b45c8f` de F1–F4. Rama: `feat/f5-supabase-preparacion`. **Estado de ese checkpoint: F5 abierta**, sin API/web ni worker desplegados todavía. La continuación se registra en la [entrega HTTPS](F5-despliegue-entrega.md); este documento conserva la evidencia inicial.

## Resultado comprobado

- Proyecto proporcionado por el líder: `zcllujcmsyjvrclcsibg`, región del pooler `us-west-2`.
- Conexión PostgreSQL por Transaction pooler, puerto 6543, con `sslmode=verify-full` y certificado CA oficial. La comprobación inicial con las CA públicas habituales falló; se corrigió incorporando la CA publicada por Supabase, sin desactivar la verificación.
- Antes de migrar no había tablas de Vigía ni tablas en `public`. Se aplicaron las migraciones versionadas **0001–0006**; repetir la comprobación no encontró migraciones pendientes.
- **35 tablas** de aplicación, todas con RLS. Los roles `anon` y `authenticated` no tienen acceso al esquema ni permisos de lectura/escritura en sus tablas. Las tablas de datos están vacías; solo `schema_migrations` contiene las seis versiones.
- Bucket `vigia-objects` privado. Prueba real de escritura, lectura y coincidencia SHA-256, con lectura pública denegada. Se eliminaron los objetos controlados de ambos intentos; el bucket quedó vacío. No se crearon reportes ficticios.
- Las bases, cuentas y objetos locales no se importaron. La configuración habitual de desarrollo permanece intacta.

[Recibo saneado](F5-supabase-evidence.json). No contiene conexiones, contraseñas, claves, datos personales ni contenido de reportes.

## Configuración privada y continuación

La configuración está en `apps/api/.env.supabase.local`, excluida de Git. Es un perfil independiente: los comandos habituales siguen cargando `.env.local`. No cambiar uno por el otro ni ejecutar las suites de pruebas contra la base remota.

La conexión del perfil incorpora verificación completa y una ruta local al certificado `data/runtime/supabase/prod-ca-2021.crt`, también excluido de Git. Al desplegar, instalar el certificado dentro del entorno correspondiente y ajustar esa ruta; una ruta de Windows no funciona en Vercel/Actions. No copiar la conexión completa al frontend.

La CA se obtuvo del [enlace oficial de Supabase](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt), documentado en su [guía de conexión](https://supabase.com/docs/guides/platform/ssl-enforcement). SHA-256 verificado: `700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7`. El certificado es público; las credenciales permanecen privadas.

## Trabajo pendiente de F5

1. Configurar Vercel para API/web bajo un acceso compatible con cookies, sesiones y CSRF; fijar origen HTTPS y secretos por entorno.
2. Definir conexiones/roles de ejecución con privilegios mínimos, diferenciados del propietario usado para migrar. No exponer el esquema `vigia` por Data API.
3. Preparar y comprobar respaldo/restauración de aplicación y objetos antes de recibir datos reales. El estado vacío inicial y las pruebas locales F4 no equivalen a restauración remota comprobada.
4. Publicar una nueva captura meteorológica operativa y sus cuatro capas en este entorno. No hay publicación preventiva, cuentas de personal ni reportes por la sola creación de tablas. No se migran ejemplos locales como datos reales.
5. Configurar Secrets y un ciclo manual/programado en Actions; comprobar fallos, vigencia, recuperación y diagnóstico por HTTPS desde otra red.

Gemini y el proveedor push no se activaron. F6 y F7 conservan la entrega real y aceptación física pendientes. Seguir la [arquitectura objetivo](../../deployment/ARCHITECTURE.md) y la [ruta F5](../release-v1/README.md#f5--integrar-infraestructura-en-un-entorno-https-de-aceptación).
