# Vigía · Base móvil

App Expo/React Native con TypeScript y Expo Router. Esta entrega usa datos sintéticos para que el equipo construya front mientras se desarrolla el motor.

Para abrir esta demo en el navegador del celular, seguir [la guía de prueba móvil](../../docs/team/MOBILE_DEMO.md). Después de instalar las dependencias, `npm run demo` preparará la aplicación y mostrará las direcciones de acceso.

La misma guía incluye los [pasos para Expo Go](../../docs/team/MOBILE_DEMO.md#abrir-con-expo-go), con SDK 58, sincronización de mocks y lectura del QR. La comprobación de Expo Go en un teléfono físico queda pendiente.

Desde la raíz del proyecto:

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd --prefix apps/mobile ci --ignore-scripts --no-audit --no-fund
npm.cmd run mobile:web
```

Usa los comandos `mobile:*` de la raíz: sincronizan los ejemplos canónicos y Leaflet antes de iniciar o comprobar la app. Si ejecutas comandos directamente aquí, corre primero `npm.cmd run mobile:sync` en la raíz.

- [Guía del equipo](../../docs/team/START_HERE.md): estructura, modos, reglas y pruebas.
- [Reglas de diseño móvil](../../docs/design/mobile-ux-design.md) y [aplicación a Vigía](../../docs/design/README.md): referencia para diseñar y revisar cada pantalla.
- [Estado e hitos](../../docs/project/STATUS.md).
- [Entrega H02](../../docs/project/milestones/H02-mobile-foundation.md).
- [Contrato GeoJSON](../../docs/contracts/risk-cells-v0.1.md).

## Conexión con el backend (v1)

Por defecto la app usa el modo **Servidor Vigía** contra FastAPI (`npm.cmd run api:serve`, puerto 8000) en el mismo equipo desde el que se abrió la app, también en el celular. Consulta la última reconstrucción del motor del Damas y, si no hay una vigente, usa la demostración de FastAPI del puerto 8001 (`npm.cmd run api:demo -- --port 8001`); el encabezado y el mapa indican cuál de las dos se muestra. Avisos y Reportar usan el servidor que respondió. En Favoritas se puede cambiar la dirección o volver a los ejemplos incluidos. `npm run demo` sigue usando los ejemplos incluidos. Comandos completos y acceso desde el celular: [backend](../api/README.md#versión-1-conectada-a-la-app).

Los archivos de `src/generated/` se regeneran y no se editan. Los colores de los ejemplos no son resultados de un modelo real. Reportes y notificaciones todavía no están conectados.
