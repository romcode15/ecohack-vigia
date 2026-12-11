# F2 · Instalaciones, suscripciones y preferencias

Fecha local: **10 de diciembre de 2026**, America/Guayaquil. Estado: **implementación y aceptación técnica local completadas**. Cambios en la copia de trabajo, pendientes de integración al remoto. Continúa [F1](F1-motor-operativo.md); no activa avisos, permisos del teléfono, push o servicios cloud.

## Resultado para el usuario

Mis zonas conserva favoritas locales y añade una autorización opcional para compartir sus celdas aproximadas con Vigía. Los nombres personales permanecen en el dispositivo. Se pueden guardar preferencias, sincronizar cambios, retirar zonas o desvincular la instalación sin borrar las favoritas.

Los estados distinguen solo local, pendiente, sincronizado, pausa y error. Una baja sin red conserva su credencial y la intención de borrado para reintentar; no anuncia éxito antes del acuse ni se resuscribe al reabrir. Los conflictos de versión requieren una acción explícita. Las preferencias están bajo un desplegable que aclara que todavía no se envían notificaciones.

No se añade una cuenta ciudadana ni se exige identidad de instalación para consultar o reportar. Administrador/Moderador y revisión de contenido continúan separados. Suscribirse fuera del Damas no amplía la cobertura preventiva. F2 incluye favoritas; no añade seguimiento o suscripción de última ubicación.

## Implementación y compatibilidad

- Backend: `installations.py` y `installation_routes.py`, registro con consentimiento, consultas privadas, colecciones/versiones, baja por cascada y rotación confirmada en dos pasos. El ID no autoriza; se guarda el hash de una credencial aleatoria.
- Persistencia: PostgreSQL 0004 añade `installations`, `installation_subscriptions` e `installation_preferences`, con RLS y sin acceso directo de roles cliente. SQLite migra a esquema 6. Las declaraciones SQLite 3–6 se pueden importar sin trasladar identidades o sesiones.
- Nativo: `expo-secure-store` compatible con SDK 58, vault separado por servidor y marcador local ante reinstalación iOS. Si no puede persistir la credencial de forma segura, no envía las zonas.
- Web: cookie HttpOnly, SameSite=Strict, Secure en HTTPS/remoto, origen y CSRF; JavaScript no guarda la credencial. Debe resolverse el mismo sitio efectivo para front/API en F5.
- Cliente: repositorio serializado, recuperación de respuestas perdidas y un hook sin polling periódico. Solo proyecta IDs y preferencias admitidas; renombrar una favorita no transmite su etiqueta.
- Interfaz: tarjeta en Mis zonas y componentes compartidos; se evita duplicar el rol de switch en web. No se modifica el cálculo del índice, las tres pestañas ni la consulta del mapa de cinco minutos.

[Decisión 0011](../../decisions/0011-instalaciones-anonimas-f2.md) · [Contrato F2](../../contracts/installations-v1.md) · [Guía de actualización/uso](../../team/F2_INSTALLATIONS_LOCAL.md).

## Comprobaciones

| Comprobación | Resultado |
| --- | --- |
| Suite completa backend con PostgreSQL y geoprocesamiento | 216 aprobadas |
| Paridad F2 SQLite/PostgreSQL | 18 aprobadas, incluidas en la suite completa |
| Migraciones y permisos PostgreSQL | 17 aprobadas, incluidas en la suite completa |
| Contratos/dominio móvil | 87 aprobadas |
| Transporte del motor | 10 aprobadas |
| Transporte F2: consentimiento, DTO, recuperación, baja, rotación, vault y aislamiento de servidor | 7 aprobadas |
| Canal público | 10 aprobadas |
| Recorridos de navegador, incluidos dos nuevos de F2 | 9 aprobados |
| TypeScript y lint Python | Sin errores |

Se comprobaron IDs sin autoridad, acceso propio, separación de personal, campos extra/ubicación fina rechazados, datos idempotentes, versiones en conflicto, escrituras concurrentes, expiración, baja y cascada, rotación/confirmación, persistencia al reiniciar, CSRF, orígenes, cookies y límites de registro/cuerpo. El CI incorpora las suites F2. Los recorridos de navegador versionados usan transporte controlado; el ensayo adicional siguiente sí usa servicios reales locales.

## Migración del equipo del líder

El 10 de diciembre a las **19:28 Ecuador** se respaldó la base habitual y sus **66 objetos**, se restauró el dump en una base temporal nueva y se compararon exactamente las **16 tablas** originales. Se aplicó únicamente 0004 y se verificó que los datos anteriores no cambiaron; quedaron **19 tablas**, con las tres nuevas vacías. El dump privado tiene 46 144 bytes. La base de restauración creada para ese ensayo se retiró tras comprobarla; el respaldo y los objetos permanecen privados.

Esta actualización no migra las computadoras de los compañeros. Deben respaldar, aplicar 0004 y actualizar dependencias antes de arrancar el código nuevo. No basta volver a un commit antiguo para revertir la base.

## Aceptación HTTP y navegador reales

Entre **19:30 y 19:34 Ecuador** se arrancaron procesos temporales con la API pública local y la base migrada:

1. El repositorio móvil por HTTP creó una instalación propia, sincronizó/reintentó sin duplicados, confirmó rotación, cambió preferencias, retiró zonas y revocó la instalación.
2. Un cliente web HTTP verificó cookie y rechazo de escritura sin CSRF, guardó una zona y completó su baja.
3. Edge headless abrió el front exportado conectado directamente a FastAPI/PostgreSQL, sin interceptar la API. Guardó una favorita local, pidió consentimiento, recibió la confirmación del servidor, comprobó cookie HttpOnly y ausencia de la credencial en localStorage, y se desvinculó conservando la favorita.

No se crearon reportes ni se capturó lluvia. Las instalaciones de prueba quedaron eliminadas. Se conservaron los datos previos durante el ensayo HTTP; solo cambiaron los buckets de limitación de solicitudes, como corresponde al uso. Los procesos de API y web de aceptación se detuvieron al terminar.

Tras retomar la pausa se volvió a auditar la base: las versiones 0001–0004 están presentes, las 18 tablas distintas de `request_limits` coinciden exactamente con la instantánea posterior a la migración y no quedan instalaciones temporales.

[Recibo saneado de aceptación](F2-local-evidence.json). La hora UTC del archivo corresponde al 11 de diciembre; en Ecuador seguía siendo el 10. No contiene tokens, filas privadas, etiquetas de personas ni conexiones de base.

## Límites y siguiente entrega

Quedan para F7 las pruebas del nuevo cliente con SecureStore en teléfonos, Safari/iPhone, lector y texto ampliado. Un navegador de escritorio o un cliente HTTP no las acredita. F5 resolverá HTTPS/orígenes/proveedores reales; no se configuraron Supabase, Vercel o claves push.

Siguiente fase: **F3, estados de aviso, episodios, historial, destinatarios y outbox**. Usará instalaciones no vencidas y preferencias vigentes; deberá cancelar o volver inelegibles los trabajos de una instalación revocada. Los permisos del sistema operativo y proveedores siguen en F6.
