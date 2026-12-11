# Ejecutar y continuar F2

**Código vigente con F4:** requiere PostgreSQL 0006/SQLite 8. Las referencias al esquema original de esta fase son históricas. Seguir primero [la actualización F4](F4_INCIDENTS_LOCAL.md).

F2 añade sincronización opcional de hasta tres zonas aproximadas y preferencias, con credencial privada por instalación. **No activa push ni permisos de notificaciones**. La consulta y el envío anónimo de reportes conservan su acceso.

## Actualizar una copia

1. Instalar dependencias móviles actualizadas: se añade `expo-secure-store` compatible con SDK 58. Mantener el lock del repositorio.
2. Detener la API y workers anteriores; mantener PostgreSQL activo. Crear un [respaldo y restaurarlo en una base nueva](BACKUP_LOCAL.md) antes de migrar datos habituales.
3. Revisar/aplicar la migración aditiva 0004. Añade tres tablas privadas y no reclasifica ni modifica reportes o resultados.
4. Arrancar únicamente el backend actualizado y abrir el cliente. SQLite de desarrollo migra automáticamente a esquema 6; PostgreSQL nunca migra por arrancar la API.

```powershell
npm.cmd --prefix apps/mobile ci
npm.cmd run api:db:migrate -- --dry-run
npm.cmd run api:db:migrate
```

Comprobar el destino en la configuración privada; `--dry-run` debe listar 0004 si estaba en 0003. Si aparecen más migraciones, revisar la guía de esa versión antes de aplicar. La actualización de la computadora del líder no modifica las de los compañeros.

Para el motor/API/app usar las terminales de la [guía F1](F1_OPERATIONAL_LOCAL.md). Reiniciar Metro con caché limpia si no resuelve el módulo nuevo:

```powershell
npm.cmd --prefix apps/mobile run start -- --go --lan --port 8082 --clear
```

Expo Go compatible permite revisar el cliente y SecureStore nativo; no acredita todavía su aceptación física. Un APK generado anteriormente requiere recompilar para incorporar el módulo nativo. El plugin configura la exclusión de secretos del backup Android; F2 no pide biometría.

## Recorrido del ciudadano

- Guardar/nombrar favoritas sigue siendo local y no registra la instalación.
- En Mis zonas, «Autorizar y compartir mis zonas» guarda solo celdas aproximadas en el servidor principal. La etiqueta indica pendiente, sincronizado o fallo según el acuse.
- Las preferencias están bajo un desplegable. Cambiar nombres personales no los sincroniza; añadir/quitar favoritas sí actualiza la colección cuando se ha autorizado compartirla.
- «Dejar de compartir mis zonas» elimina la instalación y sus dependencias. Las favoritas permanecen. Sin red, el borrado queda pendiente y se reintenta al volver/mediante el botón; no se afirma que terminó.
- No se consulta cada minuto: F2 actúa al autorizar, cambiar IDs/preferencias, volver a la app o reintentar. Un conflicto no se sobrescribe al volver; requiere revisión y acción explícita.

No hay una lista de ciudadanos para el administrador ni una vinculación entre esta identidad y la autoría de un reporte. Desactivar sincronización no detiene el motor preventivo.

## Web, orígenes y credenciales

La credencial web es cookie HttpOnly de la API; se necesita el mismo sitio efectivo y un origen frontend permitido. En local, usar el mismo host para Metro y la API, con puertos distintos si hace falta. Configurar `VIGIA_DEV_ORIGINS` con el origen exacto del navegador y reiniciar API. No usar comodines ni cambiar a almacenamiento JavaScript de secretos para resolver un error CORS.

Para iPhone/web publicado se deberá resolver API bajo el mismo origen mediante proxy/rewrite o una arquitectura de dominios compatible en F5. Dos dominios independientes no garantizan acceso a esta cookie. HTTPS es obligatorio para la distribución remota. Android/iOS nativo usan Bearer en almacenamiento seguro; sus credenciales no se trasladan al cambiar la URL del servidor.

## Comprobar sin crear reportes

Con API vigente y esquema actualizado:

```powershell
npm.cmd run api:check:f2 -- --api-url http://127.0.0.1:8000
```

Este comando **crea una instalación temporal propia**, sincroniza/repite, rota su credencial, actualiza preferencias, quita zonas y revoca la instalación al terminar. No envía reportes, modifica amenazas, captura lluvia ni instala proveedores. Usa un vault en memoria para probar el repositorio por HTTP; no certifica SecureStore físico. Guarda un recibo sin credenciales en `tmp/f2-local/`.

Pruebas de desarrollo:

```powershell
npm.cmd run test:installations
npm.cmd run mobile:typecheck
npm.cmd run api:lint
```

Para paridad/backend se utiliza una base **exclusiva `vigia_test*`** con el grupo postgres, conforme a [H09](H09_LOCAL.md). Nunca apuntar `VIGIA_TEST_DATABASE_URL` a la base habitual. El CI incorpora las suites nuevas; las pruebas de navegador usan transporte controlado y no equivalen a teléfonos físicos.

## Traspaso a F3

[Contrato F2](../contracts/installations-v1.md). F3 deberá seleccionar únicamente instalaciones no vencidas, suscripciones y preferencias vigentes; su cola debe cancelar o perder elegibilidad al revocar. Al añadir referencias a instalaciones, definir cascada/cancelación para no impedir el borrado. F6 registrará permiso del sistema y proveedores con un contrato propio. No deducir destinatarios de etiquetas locales, personas o rutas.

La verificación física pendiente incluirá guardado seguro/reinicio en Android e iPhone nativos cuando se usen, consentimiento web en Safari, baja sin red y recuperación, lector de pantalla y texto ampliado. Registrar candidato/dispositivo/OS; no cerrar esa aceptación con TypeScript o CI.
