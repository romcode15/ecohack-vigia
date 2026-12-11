# Empezar y continuar en el equipo de Vigía

Entrada vigente al 10 de diciembre de 2026. Trabajar desde `dev`; crear una rama para cada cambio y conservar las entregas por hito. [Índice de documentación](../README.md).

## Elegir una ruta

| Tarea | Seguir |
| --- | --- |
| Primera instalación: solo pantallas o app completa | [Preparación local](LOCAL_SETUP.md), rutas A y B |
| Actualizar una copia y su PostgreSQL | [Actualización de copia existente](LOCAL_SETUP.md#5-actualizar-una-copia-existente) |
| Respaldar y probar recuperación | [BACKUP_LOCAL](BACKUP_LOCAL.md) |
| Conectar Android/iPhone con QR | [MOBILE_DEMO](MOBILE_DEMO.md#abrir-con-expo-go) |
| Moderar y administrar usuarios | [MODERATION_LOCAL](MODERATION_LOCAL.md) |
| Probar la distribución pública sin contaminar la base habitual | [CITIZEN_LOCAL](CITIZEN_LOCAL.md) |
| Continuar persistencia, importaciones y exportaciones | [H09_LOCAL](H09_LOCAL.md) |
| Preparar cloud después de la aceptación local | [REMOTE_PREPARATION_LOCAL](REMOTE_PREPARATION_LOCAL.md) |
| Completar el servicio real antes de publicar | [Ruta F1–F7](../project/release-v1/README.md), dependencias, módulos y pruebas de cierre |

Consultar [STATUS](../project/STATUS.md) y [PENDING](../project/PENDING.md) antes de elegir trabajo. La app HTTPS se consulta en https://ecohack-vigia.vercel.app; su [operación F5](F5_CLOUD_OPERATIONS.md) es independiente del desarrollo local. F1–F5 están integradas en `dev` y `main`; Android y la landing tienen su [guía de distribución](ANDROID_LANDING.md). El nuevo integrante no necesita copiar bases, claves, teselas grandes ni `.cache` del líder. Las bases locales se preparan por separado.

El alcance objetivo es prevención delimitada en el sector del Damas y gestión provincial, con avisos y notificaciones reales. [F1 incorpora el recorrido operativo local](F1_OPERATIONAL_LOCAL.md); [F2 añade instalaciones y sincronización consentida](F2_INSTALLATIONS_LOCAL.md). Para actualizar, aplicar PostgreSQL 0006 con respaldo e instalar las dependencias móviles nuevas. [F3 añade estados, historial y bandeja privada](F3_ALERTS_LOCAL.md), con cola de prueba; [F4 añade evidencia, coordinación, atención y vigencia](F4_INCIDENTS_LOCAL.md). F5 integra el candidato HTTPS; la siguiente implementación es F6, entrega push real. Actualizar app/API juntas por `alerts-2`. No habilitar capacidades solo cambiando indicadores o etiquetas. La prueba de 50 clientes no será condición de esta release.

## Continuar el front

La [actualización 0.1.2](../project/milestones/avisos-internos-v012.md) añade avisos globales y Mis reportes. Conservar el proveedor global, pausa en segundo plano y credenciales privadas; no mover la consulta a cada pantalla ni guardar secretos en AsyncStorage. Actualizar la base local a PostgreSQL 0007/SQLite 9 con respaldo. [Contrato, pruebas y transición cloud](../contracts/report-receipts-v1.md).

La [consulta por zona 0.1.1](../project/milestones/consulta-zonas-v011.md) elimina la selección inicial automática: elegir en mapa/lista/Mis zonas precede a la ficha. Conservar la numeración versionada y la procedencia de sus referencias, los periodos históricos diferenciados y el reintento del fondo sin perder borradores. `mobile:sync` incluye esos datos abiertos; no requiere credenciales nuevas ni migración de base. Generar assets y exportar secuencialmente.

El [hito de usuarios y moderación](MODERATION_LOCAL.md) añade el panel privado de gestión y la propuesta de ubicación del reporte. Las publicaciones reales se filtran por aprobación; conservar recibo, modo y estado sin afirmar que el hecho fue verificado. Gemini queda para configuración posterior y las fotos siguen pendientes.

La app tiene **Inicio, Reportar y Mis zonas**. La explicación se integra en Inicio y los controles técnicos quedan en Mis zonas → Herramientas internas, solo en canal interno. Para continuar o probar la separación pública, seguir [CITIZEN_LOCAL.md](CITIZEN_LOCAL.md). Para explorar sin backend se puede seleccionar **Ejemplos incluidos** en herramientas. Para recepción y motor, consultar el [backend](../../apps/api/README.md) y el [traspaso H06](../project/milestones/H06-integracion-local-v1.md).

La guía contempla navegador móvil y [Expo Go con SDK 58](MOBILE_DEMO.md#abrir-con-expo-go). El usuario confirmó visualización, reportes, filtros, desconexión, recuperación y regreso de segundo plano en Android e iPhone. [H07](../project/milestones/H07-aceptacion-funcional-local.md) registra esa aceptación básica. Lectores de pantalla, texto ampliado y rendimiento con carga conservan su revisión pendiente.

## Dónde trabajar

| Trabajo | Archivos en `apps/mobile/` |
| --- | --- |
| Navegación inferior | `app/(tabs)/_layout.tsx` |
| Mapa y ficha de zona | `src/features/risk/` |
| Bandeja privada y consulta antigua | `app/alerts.tsx`, `src/features/alerts/`; consulta antigua redirige a Inicio |
| Mapa provincial y formulario de reportes | `src/features/reports/` |
| Consulta guiada en Inicio | `src/features/assistant/` |
| Herramientas y personal | `app/internal.tsx`, `app/management.tsx` |
| Favoritas | `src/features/favorites/` |
| Estilos y elementos compartidos | `src/theme/` y `src/components/ui.tsx` |
| Lectura de datos | `src/services/risk-repository.ts` |
| Estado entre pantallas | `src/state/AppProvider.tsx` |

Las carpetas `components/` y `constants/` de la raíz móvil conservan auxiliares de la plantilla Expo. El desarrollo principal de Vigía utiliza los módulos de `src/`.

## Datos de demostración

Para compartir capturas y resultados reales del motor entre integrantes, utilizar el [dataset público del piloto](../../data/datasets/pilot/README.md). `dataset:add` actualiza sus tablas locales y agrupa repeticiones; el PR debe incluir también los originales seleccionados. GitHub comprueba la integridad, pero no sincroniza archivos que solo existan en otra computadora.

Los cuatro archivos de `fixtures/risk-cells/` representan inundación y deslizamiento con horizontes de 6 y 24 horas. Cada combinación contiene seis hexágonos para explorar niveles, cobertura parcial y vencimiento. Sus fuentes e índices están marcados como sintéticos.

`npm run mobile:sync` valida los originales y genera las copias de uso interno y los recursos de Leaflet. Los archivos en `apps/mobile/src/generated/` se reemplazan en cada sincronización. Cualquier modificación de los mocks se realizará en sus archivos originales y respetará el contrato. [Contrato GeoJSON](../contracts/risk-cells-v0.1.md)

La interfaz utiliza un repositorio común conectado a FastAPI. El cálculo preventivo corresponde al servidor. Solo el canal interno admite respaldo demo; Reportar conserva siempre el servidor principal configurado en herramientas. El canal público exige URL explícita y no admite ejemplos. Los incidentes ficticios se prueban en Demostración o en una base de aceptación aislada, nunca en reportes reales habituales.

## Comprobar los cambios

```sh
npm run validate
npm test
npm run mobile:typecheck
npm run demo
```

La revisión de diseño seguirá las [reglas completas de UX/UI](../design/mobile-ux-design.md), [su aplicación](../design/README.md) y la [plantilla de traspaso](HANDOFF_TEMPLATE.md). Se registrará el dispositivo y el recorrido comprobado.

Antes de compartir cambios, recorrer las tres pestañas y el formulario por pasos, cambiar amenaza/horizonte, guardar/eliminar favorita y comprobar contexto de respuestas. Revisar también texto ampliado, lectores, legibilidad y superficies táctiles. La aceptación física del nuevo candidato sigue pendiente; [guion y matriz](CITIZEN_LOCAL.md#guion-de-aceptación-física-y-usabilidad).
