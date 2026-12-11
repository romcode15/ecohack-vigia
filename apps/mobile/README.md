# Vigía · App móvil

App Expo/React Native con TypeScript y Expo Router. Integra el motor exploratorio del Damas, ejemplos sintéticos identificados y recepción y consulta de reportes provinciales. [Alcance de la integración local](../../docs/project/milestones/H06-integracion-local-v1.md).

Para instalar, actualizar o arrancar front/API/worker, seguir [la guía local del equipo](../../docs/team/LOCAL_SETUP.md). Para QR y navegador del celular, usar [MOBILE_DEMO](../../docs/team/MOBILE_DEMO.md). El índice completo está en [docs/README](../../docs/README.md).

La misma guía incluye los [pasos para Expo Go](../../docs/team/MOBILE_DEMO.md#abrir-con-expo-go), con SDK 58, sincronización y lectura del QR. El usuario confirmó los recorridos básicos en Android e iPhone; [H07](../../docs/project/milestones/H07-aceptacion-funcional-local.md) registra la aceptación de reportes y conexión. Accesibilidad y rendimiento conservan su revisión pendiente.

La rama de trabajo es `dev`. La guía local distingue front con ejemplos, primera instalación de PostgreSQL y actualización de una copia existente; no requiere copiar datos privados de otro integrante.

Usa los comandos `mobile:*` de la raíz: sincronizan los ejemplos canónicos y Leaflet antes de iniciar o comprobar la app. Si ejecutas comandos directamente aquí, corre primero `npm.cmd run mobile:sync` en la raíz.

- [Guía del equipo](../../docs/team/START_HERE.md): estructura, modos, reglas y pruebas.
- [Reglas de diseño móvil](../../docs/design/mobile-ux-design.md) y [aplicación a Vigía](../../docs/design/README.md): referencia para diseñar y revisar cada pantalla.
- [Estado e hitos](../../docs/project/STATUS.md).
- [Entrega H02](../../docs/project/milestones/H02-mobile-foundation.md).
- [Contrato GeoJSON](../../docs/contracts/risk-cells-v0.1.md).

## Conexión con el backend (v1)

En canal interno, por defecto se usa **Servidor Vigía** contra FastAPI, puerto 8000, salvo que se elijan ejemplos incluidos. El respaldo sintético en 8001 solo se admite para el canal interno sobre HTTP y debe estar arrancado expresamente. El canal público exige API explícita y no usa ejemplos ni respaldo; tampoco lo usa una API HTTPS. El mapa consulta cada cinco minutos en primer plano y al regresar; Actualizar consulta de inmediato. Inicio no muestra frecuencia/hora de consulta, pero conserva las fechas del cálculo y vigencia. Los reportes mantienen su intervalo independiente de un minuto. Ante errores se conservan los datos previos con sus fechas. [Entrega del ajuste](../../docs/project/milestones/consulta-mapa-5min.md).

**Reportar usa siempre el servidor principal**, independientemente del respaldo preventivo. La dirección se configura en Mis zonas → Herramientas internas en canal interno, o mediante el entorno del bundle público. Incluye mapa provincial, selección de zona, categorías, consulta paginada y envío con confirmación. Demostración es inicial solo en interno; público admite reportes reales con moderación. Las coordenadas elegidas se convierten localmente en zona aproximada antes de enviar. La descripción permanece privada para moderación.

Mis zonas → Herramientas internas permite elegir ejemplos incluidos o servidor, solo en interno. Con ejemplos se exploran zonas sin enviar reportes. El recorrido web de `npm run demo` está documentado con su canal explícito en MOBILE_DEMO.

Los archivos de `src/generated/` se regeneran con `mobile:sync` y no se editan. La recepción y moderación humana están conectadas, con panel autenticado `/admin` y roles Administrador/Moderador. La navegación tiene Inicio, Reportar y Mis zonas; las rutas antiguas de Avisos y Consulta redirigen a Inicio. Emisión/push, fotos, simulador y Gemini real siguen pendientes. [Estado y trabajo abierto](../../docs/project/PENDING.md).
