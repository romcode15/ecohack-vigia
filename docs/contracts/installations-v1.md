# Instalaciones y suscripciones · Contrato F2

Fecha: 10 de diciembre de 2026. Implementación local; esquemas de petición disponibles en OpenAPI. Este contrato concreta F2 del [diseño de avisos](avisos-notificaciones-v1.md); F3–F6 siguen pendientes.

## Identidad y consentimiento

Una instalación es una identidad técnica anónima para sus propias zonas y preferencias, sin cuenta ciudadana. No tiene privilegios de Administrador/Moderador ni permite consultar reportes privados. El ID `inst_…` no autoriza operaciones. La credencial es aleatoria, opaca y de 256 bits; el servidor conserva solo su SHA-256 y nunca la incluye en consultas posteriores.

Registrarse requiere `platform=android|ios|web`, `consent=true` estrictamente booleano y `consent_version=zones-v1`. Guardar una favorita por sí solo no registra la instalación. El cliente pide autorización explícita para compartir zonas aproximadas; sus etiquetas personales permanecen locales.

Las zonas son hasta tres celdas H3 r7 distintas dentro del catálogo provincial. Pueden estar fuera del área de prevención; suscribirse no amplía esa cobertura. No se reciben etiquetas, coordenadas exactas ni trayectorias. La ubicación reciente opcional se deja para una ampliación; F2 implementa favoritas.

## Credenciales por plataforma

Android/iOS: la emisión inicial devuelve `credential`; las operaciones posteriores usan `Authorization: Bearer …`. Se guarda en SecureStore, nunca en AsyncStorage, URL o logs. El cliente persiste la credencial antes de enviar zonas. Si falla ese almacenamiento intenta revocar el registro vacío y no envía suscripciones. Un marcador local evita reutilizar sin consentimiento una identidad de Keychain que sobreviva a una reinstalación; perder/restaurar datos locales no concede acceso a una identidad ajena.

Web: la credencial va en cookie HttpOnly, SameSite=Strict, limitada a `/api/v1`, Secure en HTTPS o entorno remoto. JavaScript no recibe ni persiste esa credencial. `GET /me` entrega un token CSRF distinto, mantenido en memoria. Las mutaciones requieren origen autorizado y `X-Vigia-Installation-CSRF`; CORS admite únicamente los orígenes configurados, con credenciales. Mezclar cookie y Bearer se rechaza. Las sesiones del personal usan otro nombre/ruta.

La web y la API deben ser del mismo sitio para usar esta cookie; en el despliegue se comprobará un origen común mediante proxy/rewrite o dominios adecuados. No asumir que dos dominios arbitrarios de Vercel funcionen con SameSite=Strict. En desarrollo HTTP se usan equipos/redes controlados; la publicación requiere HTTPS. [Reglas de SameSite y credenciales en Fetch](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie).

## Rutas implementadas

Prefijo: `/api/v1/installations`. Las respuestas son `no-store`; errores no incluyen credenciales o trazas de almacenamiento.

| Método/ruta | Petición | Resultado |
| --- | --- | --- |
| `POST /api/v1/installations` | Plataforma, consentimiento y versión | Instalación vacía y preferencias iniciales. Native recibe credencial una vez; web recibe cookie y CSRF. Repetir desde web con cookie válida reutiliza la instalación |
| `GET /me` | Credencial propia | Estado privado y renovación de actividad. No lista instalaciones ajenas |
| `PUT /me/subscriptions` | `version`, `subscriptions: [cell_id]` | Reemplaza la colección propia, incluido `[]` para retirarla |
| `PUT /me/preferences` | `version`, `preferences` | Guarda preferencias coherentes |
| `DELETE /me` | Credencial propia; CSRF/origen en web | 204 tras eliminar instalación, hashes, zonas y preferencias por cascada |
| `POST /me/credential/rotate` | Credencial actual | Emite una candidata válida durante cinco minutos, sin revocar todavía la actual |
| `POST /me/credential/confirm` | Credencial candidata; CSRF/origen en web | La candidata pasa a actual y la antigua deja de autorizar. Repetir con la actual es idempotente |

El estado contiene `installation_id`, `platform`, `version`, `consent_version`, `expires_at`, `credential_pending`, `subscriptions`, `preferences` y `push_status=not_enabled`. Solo web añade `csrf_token`. Las preferencias, todas booleanas, son:

| Campo | Inicial | Significado futuro |
| --- | --- | --- |
| `enabled` | `true` | Preferencia general de avisos; no concede permisos del sistema operativo |
| `preventive_24h` | `true` | Incluir preventivos de 24 h; desactivarlo permite quedarse con prioritarios de 6 h |
| `yellow_24h` | `false` | Incluir amarillo de 24 h; exige `preventive_24h=true` |
| `updates` | `true` | Incluir actualizaciones de avisos según las reglas futuras |

Estas preferencias todavía no generan avisos, permisos del teléfono ni push. F3 evaluará estados; F6 registrará canales/proveedores y consentimiento de entrega.

## Versiones, fallos y rotación

Suscripciones y preferencias comparten un contador de versión. Un cambio incrementa el contador una vez. Repetir exactamente una colección/preferencia ya guardada devuelve el estado vigente sin duplicar filas ni incrementar la versión. Una petición obsoleta que intenta cambiar valores diferentes responde 409; no reintentar sobrescribiendo automáticamente.

La app serializa operaciones por servidor/plataforma y vuelve a leer el estado al reintentar. Si una respuesta se pierde después de guardar, la credencial persistida permite recuperar la misma instalación. Cambiar una etiqueta personal no cambia el payload de suscripción. El DTO de salida del cliente selecciona explícitamente IDs y las cuatro preferencias, incluso si un objeto local contiene campos adicionales.

Si se pierde la primera respuesta de registro nativo antes de recibir/persistir la credencial, puede quedar un registro vacío inaccesible al cliente hasta su expiración/purga. Reintentar puede crear otra identidad vacía; no se habían enviado zonas y ese registro no es un destinatario. No se presenta el conteo de registros como un conteo de personas.

Rotación nativa: guardar la credencial actual y la candidata en SecureStore antes de confirmar. Si se pierde el acuse, la candidata ya almacenada permite repetir la confirmación. Si la candidata vence sin confirmarse, la anterior sigue válida. Web utiliza una segunda cookie HttpOnly para la candidata y la convierte en principal tras confirmación. No hay rotación automática ni controles técnicos nuevos en la interfaz ciudadana por esta entrega.

Desvincular conserva las favoritas locales. Ante un fallo de red se conserva la credencial necesaria para reintentar y se muestra «borrado pendiente»; no se afirma que el servidor borró nada. Esa intención persiste al reabrir e impide resuscribir automáticamente antes de resolver la baja. Un 401 no demuestra que los datos se eliminaron: requiere recuperar/reautorizar la identidad según el caso y no se presenta como borrado confirmado.

## Retención y límites

Sin actividad autenticada durante 30 días, una instalación deja de autorizar. Se eliminan registros vencidos y dependencias al registrar una nueva instalación. La inaccesibilidad al vencer es inmediata; la eliminación física sin tráfico no tiene un cron garantizado en F2. La revocación explícita sí elimina filas en su transacción. No se almacenan endpoints push todavía.

Registro: 20 solicitudes por dirección de conexión en cinco minutos. Autenticación: 120 en cinco minutos por dirección; escrituras añaden límite por credencial. No se confía en un `X-Forwarded-For` aportado por el cliente. Los buckets existentes se guardan como hashes. Antes de cloud, revisar proxy y capacidad con el uso real. Las peticiones POST/PUT/PATCH tienen un límite de 8192 bytes.

PostgreSQL añade la migración 0004, con tablas privadas/RLS y sin acceso para `anon`/`authenticated`. SQLite añade esquema 6 para desarrollo/pruebas. El importador de declaraciones acepta SQLite 3–6, pero no transfiere sesiones ni identidades F2 entre entornos. Las instalaciones y sus preferencias no forman parte del dataset público.

## Extensión F3

La migración 0005 añade fecha de alta de cada suscripción y cascadas de historial/outbox. Las zonas que permanecen conservan su fecha; una nueva no recibe versiones anteriores a su alta. El código vigente usa SQLite 7 y admite importación de declaraciones 3–7, sin copiar identidades o avisos. [Contrato de bandeja](alerts-v1.md). Las rutas y campos F2 de autenticación permanecen compatibles.
