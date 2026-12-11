# Actualizar y usar la revisión de incidentes F4

[Contrato](../contracts/incidents-v1.md) · [Decisión](../decisions/0013-incidentes-revisados-f4.md) · [Entrega](../project/milestones/F4-evidencia-incidentes.md). F4 sigue local; Supabase, Vercel, proveedores push y Gemini real no se configuran con estos pasos.

## Actualizar el equipo

Actualizar código y conservar cambios propios. Detener los procesos propios de API/worker. Seguir [BACKUP_LOCAL](BACKUP_LOCAL.md), incluida restauración de comprobación, antes de migrar.

```powershell
npm.cmd run db:local:start
npm.cmd run api:db:migrate -- --dry-run
```

Si la copia ya tenía F3, debe aparecer pendiente **0006**. Si faltan F1–F3, seguir también sus guías y las migraciones anteriores. Después del respaldo:

```powershell
npm.cmd run api:db:migrate
npm.cmd --prefix apps/mobile ci
npm.cmd run mobile:typecheck
```

PostgreSQL pasa a 0006; SQLite a esquema 8 al inicializar. La migración conserva credenciales, historial y trabajos F3; en SQLite se reemplazan dos tablas dentro de una transacción y se comprueban sus referencias. No revertir usando una eliminación de tablas ni asumir que volver de commit revierte la base. La API y la app se actualizan juntas por el contrato de bandeja `alerts-2`.

Arrancar API, worker y Expo según [LOCAL_SETUP](LOCAL_SETUP.md). La API de ejemplo es `http://127.0.0.1:8000`; para teléfonos se usa la IP LAN como indica [MOBILE_DEMO](MOBILE_DEMO.md).

## Operación del panel

1. Abrir `/admin` en la API e ingresar con una cuenta existente. Si falta el primer administrador, usar `npm.cmd run api:admin:create -- --username nombre` y escribir una contraseña propia; no existe una contraseña compartida predeterminada.
2. En la sección de usuarios, conceder explícitamente permiso de evidencia al administrador o moderador designado. Ser administrador no concede ese permiso por sí solo.
3. Activar una ventana de coordinación mientras haya alguien disponible para revisar. El panel propone 60 minutos; máximo 480. No prometer cobertura nocturna/continua. Fuera de la ventana, la prevención y la recepción de reportes continúan.
4. Revisar el contenido y aprobarlo si corresponde. Esa decisión por sí sola no crea un aviso de incidente.
5. En el reporte aprobado, abrir «Evidencia y atención del incidente». Elegir el efecto, fecha de evidencia, base, referencia y fundamento privados, y motivo. No usar la hora de recepción o revisión como prueba de captura. La fecha es aceptada por una persona y no se certifica automáticamente.
6. Guardar evidencia. Si está vigente y hay destinatarios elegibles, se crea un aviso en la bandeja; esto no demuestra recepción en un teléfono. Si ya venció, se guarda como registro sin aviso.
7. Renovar requiere fecha posterior e información nueva. Sin cambio de efecto no se envía otro mensaje por la sola renovación. La atención se actualiza en su formulario separado y no cambia las fechas de evidencia.
8. Resolver conserva evidencia/vigencia y registra el cambio, sin declarar seguridad. Sin coordinación solo se actualiza el estado. Retirar contenido oculta/redacta la información pública relacionada y cancela pendientes; el personal conserva auditoría. Reaprobar no reactiva automáticamente la revisión.

Los plazos son provisionales: desbordamiento 1 h, vía cerrada 6 h, puente 24 h, contados desde evidencia aceptada. El área destinataria es una zona aproximada y sus vecinas, sin cálculo de rutas. Los nombres de favoritas siguen locales.

No hay fotos ni análisis Gemini dentro de la revisión de evidencia. No se deben introducir incidentes ficticios en la base habitual para demostrar la función. Usar el ensayo aislado siguiente.

## Ensayo reproducible sin contaminar la base habitual

Con PostgreSQL propio activo y los puertos **18781/18782 libres**:

```powershell
npm.cmd run api:check:f4
```

El comando verifica/reconstruye el bundle público a partir de sus fuentes, crea una base `vigia_test_f4_*` nueva, aplica migraciones, abre servidores temporales y un navegador de escritorio sin ventana. Ensaya consentimiento, permisos, coordinación, moderación, evidencia, bandeja, resolución y retirada por HTTP real, sin interceptar la API. Usa incidentes controlados y una contraseña aleatoria solo para esa base. No usa datos reales del usuario para el ensayo ni llama a proveedores push.

Al terminar cierra sus servidores y elimina únicamente la base temporal que creó. Guarda recibo, captura ciudadana y diagnósticos privados en `tmp/f4-local/`. No publicar los logs privados; el recibo saneado y la captura contienen solo datos controlados. Ante un fallo no mata procesos ajenos ni reutiliza un puerto ocupado. En otra instalación se puede indicar `VIGIA_TEST_DATABASE_URL` hacia una base local `vigia_test*` cuyo usuario pueda crear una base de aceptación; nunca apuntarla a un proyecto remoto.

La captura de navegador no acredita teléfonos. F7 debe comprobar evidencia pública, fecha/vencimiento, lector, texto ampliado y navegación en Android/iPhone. F6 verificará la entrega de notificaciones con app cerrada.

## Verificaciones y siguiente fase

```powershell
npm.cmd run test:incidents
npm.cmd run test:alerts
npm.cmd run api:lint
npm.cmd run mobile:typecheck
```

La suite backend completa con geoprocesamiento y PostgreSQL se ejecuta como explica [H09_LOCAL](H09_LOCAL.md), siempre sobre `vigia_test*`: `npm.cmd run api:test:geo`. Incluye migración desde F3 con datos, permisos/RLS, concurrencia, reintentos, modos y recuperación. El CI añade estos casos y el ensayo real en un PostgreSQL efímero.

Sigue **F5**, integración HTTPS y proveedores de almacenamiento/worker. Antes de probar push, mantener deshabilitados los adaptadores externos y seguir los contratos. Tener bandeja no acredita entrega a dispositivos.
