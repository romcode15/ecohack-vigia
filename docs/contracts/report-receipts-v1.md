# Comprobantes privados de reportes y avisos internos

Contrato incorporado el 11 de diciembre de 2026. Complementa [instalaciones](installations-v1.md) y [avisos](alerts-v1.md); no sustituye sus reglas de destinatarios ni autoriza incidentes.

## Recorrido

Antes de enviar un reporte real, el cliente obtiene un comprobante aleatorio con `POST /api/v1/reports/receipt`, cuerpo `{"platform":"web"}` o `android`/`ios`. Web recibe cookie HttpOnly, SameSite Strict, limitada a `/api/v1/reports`, y un token CSRF. Nativo recibe `credential`, guardado en SecureStore antes de enviar. El secreto no va en URLs, registros, AsyncStorage ni datasets.

`POST /api/v1/reports` conserva su contrato anterior. Con comprobante válido, el backend vincula su hash al insertar el reporte y devuelve `receipt_tracking: true`. Web envía cookie y `X-Vigia-Report-CSRF`; nativo `Authorization: Bearer <credential>`. El hash no se admite como campo del cuerpo. Repetir una clave de envío no cambia su autoría; otro dispositivo no puede apropiarse del reporte. Clientes anteriores siguen enviando sin seguimiento.

`GET /api/v1/reports/mine` exige el comprobante y devuelve `schema_version: report-receipts-1`, `generated_at`, `retention_days: 30` y hasta 50 reportes reales del mismo comprobante. Cada elemento contiene `report_id`, `hazard`, `cell_id`, `received_at`, `publication_status`, `version`, `decided_at` y `reason`. No devuelve descripción, auditoría privada ni identidad del personal. Los motivos son etiquetas cerradas traducidas; notas libres de coordinación no se publican. Demostración queda excluida.

`DELETE /api/v1/reports/receipt` desvincula los hashes y elimina la cookie. Web exige CSRF y origen permitido. El reporte público y la auditoría se conservan. No permite recuperar reportes de otra instalación, previos al comprobante o posteriores a su eliminación. Las respuestas privadas llevan `Cache-Control: private, no-store`.

## Interfaz y consultas

- Avisos globales en cualquier pantalla, solo con la app activa. No son notificaciones del sistema operativo.
- Avisos preventivos: consulta cada 60 segundos solo con instalación vinculada, suscripciones sincronizadas y preferencias habilitadas. La API decide destinatarios. Consultar un color alto en el mapa no crea un aviso.
- Mis reportes: consulta inicial, al enviar, al volver a primer plano y al actualizar manualmente; cada 15 segundos únicamente mientras exista un reporte pendiente propio. Se pausa en segundo plano.
- Aprobación, rechazo o retirada generan un aviso interno por versión. Pendiente no se presenta como publicado. Un fallo conserva la última consulta y muestra error.
- El usuario puede cerrar el aviso sin perderlo en su bandeja o en Mis reportes. No hay cierre automático ni cambio de foco. El registro local de avisos vistos guarda identificadores/versiones, hasta 512, sin el contenido ni el comprobante.
- Reiniciar o navegar no repite versiones ya mostradas si el almacenamiento local sigue disponible. Cambiar servidor separa los registros y la identidad.

El seguimiento es del dispositivo/navegador, no una cuenta personal. Borrar sus datos pierde acceso privado. La retención de consulta de 30 días no constituye eliminación de los reportes de la base. Aprobar contenido no verifica el hecho ni activa coordinación.

## Persistencia y actualización

SQLite pasa a versión 9; PostgreSQL añade `0007_comprobantes_reportes.sql`: columna nullable `receipt_hash` e índice parcial. Los registros anteriores mantienen `NULL`. Las importaciones SQLite y exportaciones públicas no trasladan este comprobante. Los permisos existentes sobre la tabla son suficientes.

En local: respaldar y comprobar recuperación siguiendo [BACKUP_LOCAL](../team/BACKUP_LOCAL.md), aplicar `npm.cmd run api:db:migrate`, actualizar API/app juntas. No copiar la base privada del líder.

Para cloud ya publicado con código 0006, usar dos fases:

1. Respaldar la base y objetos y comprobar restauración en una base local aislada.
2. Preparar solo la columna e índice de 0007 con `IF NOT EXISTS`, sin registrar aún la versión 0007. El código anterior sigue usando 0006.
3. Publicar API nueva, que acepta 0006 únicamente si la columna ya existe; comprobar HTTPS. Fijar el worker al mismo SHA con CI aprobado y verificar un ciclo.
4. Aplicar la migración completa para registrar 0007 y comprobar API, worker y conservación de filas. Actualizar después las copias locales con su propio respaldo.

El arranque no ejecuta DDL. Una versión desconocida o una 0006 sin columna se rechaza. Tras registrar 0007, no desplegar código anterior a esta entrega: rechazaría el esquema. Para recuperación mantener un SHA compatible y el respaldo privado; no borrar reportes para revertir la interfaz.
