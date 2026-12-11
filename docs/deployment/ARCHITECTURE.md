# Arquitectura objetivo del despliegue

Revisión: 11 de diciembre de 2026. **F5 tiene un candidato HTTPS real** en https://ecohack-vigia.vercel.app, con Supabase y Actions. [Entrega/evidencias](../project/milestones/F5-despliegue-entrega.md) · [Operación](../team/F5_CLOUD_OPERATIONS.md). Las secciones de proveedores push, Android y aceptación física continúan como objetivo F6–F7. Seguir la [ruta](../project/release-v1/README.md) y la [decisión 0009](../decisions/0009-servicio-territorial-y-despliegue.md).

## Responsabilidades

| Componente | Destino propuesto | Responsabilidad y límite |
| --- | --- | --- |
| Web ciudadana e instalación iPhone | Vercel, exportación Expo Web | Interfaz, manifiesto y service worker Web Push. Sin acceso directo a tablas privadas |
| API FastAPI y panel de personal | Vercel, mismo proyecto/origen que la web en F5 | Lectura de resultados, reportes, revisión, suscripciones y bandeja; procesos HTTP breves |
| Base relacional | Supabase PostgreSQL | Datos persistentes y transacciones; permisos privados, migraciones desde el repositorio |
| Objetos | Supabase Storage privado | Capturas, resultados, trazas y exportaciones permitidas, por hash. API controla acceso |
| Motor territorial | GitHub Actions | Un ciclo por ejecución: captura → validación → cálculo → publicación → trabajo durable de avisos |
| Despacho de notificaciones | Worker/adaptador desde Actions en esta arquitectura | Drenaje acotado de outbox, recibos y reconciliación. Medir demoras reales; no prometer inmediatez garantizada |
| Android | APK firmado mediante Actions | Compilación reproducible, firma protegida y artefacto de release; proveedor push nativo configurado |

Vercel documenta [FastAPI como una función](https://vercel.com/docs/frameworks/backend/fastapi). El cálculo geoespacial y los rásteres seguirán en el worker, fuera de las solicitudes de la API. Usar los paquetes ligeros/pesados ya separados; comprobar límites reales del alojamiento antes de aceptar el candidato.

```mermaid
flowchart LR
  APP[Android / Web instalada] --> API[FastAPI HTTPS]
  API --> DB[(PostgreSQL privado)]
  API --> OBJ[(Storage privado)]
  METEO[Fuente meteorologica] --> WORK[Worker Actions]
  WORK --> DB
  WORK --> OBJ
  DB --> SEND[Dispatcher outbox]
  SEND --> PROVIDER[Push Android / Web Push]
  PROVIDER --> APP
```

## Entornos y ramas

**Condición de F2 para la web:** la identidad ciudadana usa cookie HttpOnly SameSite=Strict. La API accesible por el navegador debe quedar bajo el mismo sitio efectivo, preferentemente mediante rewrite/proxy de `/api/v1` en el origen de la web. Resolver dominios, orígenes exactos y cookies en aceptación antes de publicar; dos proyectos Vercel con dominios independientes no bastan. No sustituir esta condición por guardar credenciales en JavaScript. [Contrato F2](../contracts/installations-v1.md).

Desarrollo local conserva su flujo actual. El entorno HTTPS de aceptación usa una base/bucket propios y un grupo cerrado de dispositivos; los ensayos ficticios siguen marcados. El entorno público recibe datos reales y no incorpora ejemplos por fallback. No compartir secretos de producción con previews de PR ni dirigir una preview a su base por defecto.

La rama de trabajo es `dev`; la rama predeterminada actual es `main`. Promover a `main` solo el candidato aceptado. El workflow programado debe existir en la rama predeterminada; [GitHub documenta](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) esa condición y posibles demoras o descartes por carga. Evitar asumir que un cron en `dev` ya mantiene el servicio.

Etiquetar la release y guardar compatibilidad entre SHA de API, worker, contratos, reglas y cliente. Los resultados conservan su propio `code_version`. Una app antigua debe recibir error de contrato comprensible o datos compatibles, no interpretar incorrectamente campos nuevos.

## Workflows que faltan

La verificación en `.github/workflows/dataset.yml` se conserva. F5 implementa `deploy-service.yml` y `refresh-risk.yml`; despacho push y APK continúan como propuestas:

| Archivo propuesto | Disparo | Comprobaciones |
| --- | --- | --- |
| `deploy-service.yml` · F5 | Ejecución manual de SHA con CI correcto | Versiones fijadas, artefacto permitido, verificación de secretos, publicación web/API conjunta y smoke HTTPS con espera acotada de propagación del alias; no se duplica con integración Git |
| `refresh-risk.yml` · F5 | `schedule` + `workflow_dispatch` | SHA fijado, ciclo acotado, concurrencia, lease DB y timeout de 10 minutos, resultado saneado; consultar fallos en Actions y diagnóstico |
| `dispatch-notifications.yml` | Cadencia definida y disparo manual; tras ciclo de riesgo cuando corresponda | Trabajos persistentes, reintentos acotados, recibos, vencimiento y consentimiento. No enviar directamente contenido no auditado de eventos de PR |
| `android-release.yml` | Release/tag aceptado | Generar APK con package/firma definidos, verificar instalación, guardar hash y artefacto; nada de claves dentro del repositorio |

Separar verificación de cambios no confiables de jobs con secretos. Aplicar permisos mínimos, dependencias fijadas, concurrencia y protección de entorno según disponibilidad de la cuenta. No ejecutar código de un PR externo con credenciales de servicios.

El cron define intentos, no la frecuencia garantizada de datos meteorológicos nuevos. F1 establecerá el vencimiento real; Actions no permite prometer una alarma inmediata de emergencia. Medir desde evidencia/cálculo hasta aceptación del proveedor y recepción de prueba. Si las demoras hacen inviable el margen de aviso declarado, cambiar el mecanismo de despacho o el compromiso antes de publicar; no ocultarlo prolongando vigencias.

No usar procesos permanentes `--watch` en Actions ni mantener la API viva con peticiones artificiales. Las horas de cron se documentarán en su zona configurada; almacenamiento y reglas de fecha en UTC, presentación al usuario en su zona. No fijar cadencias nuevas sin evaluar consumo y vigencia.

## Configuración y secretos

El inventario definitivo se construirá desde la configuración real del backend y workflows; esta tabla describe responsabilidades, no nombres de variables nuevos ya soportados.

| Material | Dónde se usará | Qué llega al cliente |
| --- | --- | --- |
| URL PostgreSQL API y worker, con TLS | Secretos de backend/Actions, separadas si requieren distinto modo de conexión | Nada |
| URL Storage, bucket y clave privada | API/worker autorizados | Solo resultados públicos servidos por la API; nunca la clave |
| URL pública API y versión de contrato | Configuración de build móvil/web | Sí, no es secreto |
| Firma Android y credenciales de proveedor push | Entorno de compilación/envío protegido | Firma en el APK, nunca keystore/contraseña privada |
| Proyecto/identificadores nativos y configuración pública necesaria | Build Android | Solo valores públicos requeridos |
| Par VAPID | Privada en dispatcher, pública en web | Únicamente clave pública |
| Token de despliegue y acceso a artefactos | CI autorizado | Nada |
| Gemini | Backend, solo cuando se active posteriormente | Nada; no bloquea esta release |

Confirmar [modo de conexión PostgreSQL](https://supabase.com/docs/guides/database/connecting-to-postgres), compatibilidad IPv4/IPv6/TLS y pooling para cada ejecutor. No relajar TLS para resolver errores. Verificar [permisos de Storage](https://supabase.com/docs/guides/storage/security/access-control) y privilegios/RLS de tablas; habilitar Data API no significa publicar tablas internas.

La sesión admin/moderador y su CSRF se prueban en el origen HTTPS del panel. Configurar lista exacta de orígenes del front, cookies seguras y límites; ninguna URL temporal queda autorizada con un comodín. Consultas de bandeja son privadas y no se cachean como contenido público.

## Android, iPhone y navegador

Android necesitará compilación propia para probar push remoto: [Expo indica que no está disponible en Expo Go para Android desde SDK 53](https://docs.expo.dev/versions/latest/sdk/notifications/). Instalar Expo Go seguirá siendo útil para desarrollo de pantallas compatible, pero no acredita el canal de entrega final.

En iPhone, Web Push exige una web añadida a la pantalla de inicio y permiso solicitado mediante interacción del usuario en dispositivos compatibles; [WebKit lo documenta desde iOS/iPadOS 16.4](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/). Expo Web exportado y subido a Vercel, por sí solo, no configura manifiesto, service worker ni suscripciones de Vigía. Verificar cada parte y el comportamiento con la app cerrada.

Desktop utiliza la misma web; detectar soporte/permisos sin prometer la misma experiencia en todos los navegadores. Una bandeja visible es respaldo de consulta, no prueba de entrega push. Con red ausente, mostrar última información con su fecha y estado; no confirmar un reporte que el servidor no haya recibido.

## Secuencia de activación

1. Congelar el contrato y reglas del candidato; elegir identificadores Android, proyecto push y origen web antes de credenciales. Confirmar cuotas, pausas, caducidad de recursos y condiciones gratuitas en las cuentas concretas. No presupuestar con límites recordados como si fueran garantías.
2. Crear entorno de aceptación; aplicar migraciones en vacío y sobre copia, probar permisos y restauración. Inventariar objetos `local-objects://` y transferir/verificar antes de cambiar las referencias. No asumir que apuntar la base local a otra URL migra archivos.
3. Desplegar API/web compatibles; comprobar `/health`, `/ready`, diagnóstico, cuatro capas y moderación desde una red externa. Distinguir salud de proceso de disponibilidad de prevención: reportes pueden continuar si vence el motor.
4. Ejecutar un ciclo manual y después uno programado, verificar fuentes/hashes/fechas e idempotencia. Forzar fallo en aceptación y comprobar recuperación sin mezclar ejecuciones ni extender la última validez.
5. Activar outbox y proveedores para dispositivos de aceptación; comprobar todos los casos F6. Las notificaciones técnicas o de escenarios aislados dicen que son pruebas y no llegan a suscripciones reales.
6. Completar F7, respaldar, promover el SHA y activar público sin fixtures. Confirmar primer ciclo, recepción/moderación real y avisos habilitados únicamente donde exista cobertura válida.

No hay un plazo garantizado por este plan. Cada paso deja registro de versión, pruebas y resultado antes de pasar al siguiente.

## Operación mínima y reversión

El equipo debe poder consultar: última publicación/vigencia y cobertura por amenaza, último intento/fallo, runs sin evaluación, outbox pendiente/edad, trabajos vencidos, rechazos del proveedor, estado de revisión humana y versión desplegada. Registrar diagnósticos sin reportes privados, credenciales ni endpoints push completos.

Documentar quién revisa fallos y reportes; ninguna pantalla promete atención continua si no existe. Debe poder suspenderse envío por proveedor/tipo conservando bandeja, recepción y diagnóstico. Si la fuente falla, se conserva la fecha de la última publicación y se declara su vencimiento.

Antes de migrar: respaldo y restauración comprobada de DB y objetos privados. Reversión de API/web/worker a un artefacto compatible; las migraciones aditivas permanecen si el binario anterior las tolera. Cambios destructivos requieren un plan específico. Guardar firma Android y configuración de proveedor para que una actualización mantenga la identidad de la app.

Las bases/objetos privados, respaldos y secretos no se publican en Git. Las evidencias públicas son sanitizadas y no convierten reportes ciudadanos sin consentimiento en un dataset abierto. El [dataset de fuentes y resultados](../../data/datasets/pilot/README.md) conserva su finalidad distinta de la base operativa.
