# Continuar y comprobar F3 en local

**Código vigente F4:** requiere PostgreSQL 0006/SQLite 8 y `alerts-2`. Seguir primero [la actualización F4](F4_INCIDENTS_LOCAL.md). Las instrucciones 0005/7 siguientes documentan el paso F2 → F3, no el esquema final actual.

F3 añade bandeja y motor de avisos; no requiere Supabase, Vercel, Gemini, credenciales push ni permisos nuevos del teléfono. [Contrato](../contracts/alerts-v1.md) · [Decisión](../decisions/0012-avisos-persistentes-f3.md).

## Actualizar una copia

Conservar los cambios propios antes de actualizar código. No copiar la base o secretos del líder. Aplicar [BACKUP_LOCAL](BACKUP_LOCAL.md), incluida restauración de comprobación, antes de migrar PostgreSQL. Detener los procesos propios de API/worker mientras se actualiza.

```powershell
npm.cmd run db:local:start
npm.cmd run api:db:migrate -- --dry-run
```

Sobre una copia que ya tenía F2 debe quedar pendiente **0005**. Si aparecen otras migraciones, revisar su guía primero. Después del respaldo/restauración:

```powershell
npm.cmd run api:db:migrate
npm.cmd --prefix apps/mobile ci
npm.cmd run mobile:typecheck
```

0005 añade nueve tablas y `subscribed_at` a suscripciones; conserva credenciales, preferencias, reportes y objetos. Las suscripciones anteriores reciben una fecha técnica de compatibilidad de 1970, no una fecha de evidencia ciudadana. SQLite migra a 7 al inicializar. Volver a un commit antiguo no revierte la base.

En terminales separadas:

```powershell
npm.cmd run api:refresh -- --watch
```

```powershell
npm.cmd run api:serve -- --host 0.0.0.0
```

```powershell
npm.cmd run mobile:sync
npm.cmd --prefix apps/mobile run start -- --go --lan --port 8082 --clear
```

El ciclo operativo recupera pendientes incluso cuando la captura de esa hora ya fue publicada. Para evaluar sin descargar otra captura:

```powershell
npm.cmd run api:alerts
```

Comprobar la cola con el adaptador exclusivamente local de prueba:

```powershell
npm.cmd run api:alerts -- --test-outbox
```

Este último comando cambia trabajos elegibles a `recorded_test`; no envía nada a teléfonos. No se deben interpretar esos registros como aceptaciones de Expo o Web Push ni ejecutar un envío externo desde otro script sobre esta cola todavía.

## Recorrido en la app

1. Guardar una zona desde Inicio. En Mis zonas, autorizar «Compartir mis zonas con Vigía» y esperar confirmación.
2. Abrir «Ver mis avisos». La bandeja necesita esa vinculación. Un vacío no garantiza seguridad; una favorita recién vinculada no recibe versiones históricas.
3. Abrir un aviso: «Lo que se comunicó» permanece separado de «Condiciones actuales de mis zonas». El nivel bruto actual puede diferir del estado que originó un mensaje por la histéresis o el paso del tiempo.
4. Consultar historial de episodio. Registrar apertura es opcional y requiere una acción explícita; no equivale a lectura.
5. Retirar zonas o desactivar preferencias impide trabajos futuros aplicables al procesarlos. Desvincular elimina el historial personal del servidor y conserva favoritas locales.

No se deben subir índices, cambiar fechas o crear incidentes ficticios en la base habitual para forzar un aviso. Para ensayar transiciones se usan las bases aisladas `vigia_test*` y los casos controlados de pruebas.

La bandeja refresca al entrar, regresar al primer plano y cada cinco minutos mientras está abierta y activa. Sus consultas no recalculan el motor. Sin conexión se informa el fallo y se permite reintentar; nunca se confirma que la bandeja esté vacía a partir de un error.

## Pruebas y traspaso

```powershell
npm.cmd run test:alerts
npm.cmd run test:installations
npm.cmd run api:lint
npm.cmd run mobile:typecheck
```

La [guía PostgreSQL de pruebas](H09_LOCAL.md) explica `VIGIA_TEST_DATABASE_URL` hacia una base **vigia_test***, sin cargar `.env.local` durante las pruebas. Con ella, `npm.cmd run api:test:geo` cubre también paridad F3, concurrencia, migraciones, permisos y publicación durable. Nunca dirigirla a `vigia_dev`.

Los recorridos web con transporte controlado se ejecutan con `npm.cmd run test:citizen:build` y `npm.cmd run test:citizen:web`. No sustituyen una prueba en teléfonos. F7 debe comprobar bandeja, navegación atrás, texto ampliado, lector, expiración y enlaces en el candidato físico. F6 verificará entrega nativa/Web Push real.

F4 ya incorpora [revisión humana de evidencia y vigencia de incidentes](F4_INCIDENTS_LOCAL.md). No enlaza la aprobación de moderación directamente a la outbox. Continúa F5, integración HTTPS y proveedores; push corresponde a F6.
