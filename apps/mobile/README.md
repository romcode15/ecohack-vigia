# Vigía · Base móvil

App Expo/React Native con TypeScript y Expo Router. Integra el motor exploratorio del Damas, ejemplos sintéticos identificados y recepción y consulta de reportes provinciales. [Alcance de la integración local](../../docs/project/milestones/H06-integracion-local-v1.md).

Para abrir esta demo en el navegador del celular, seguir [la guía de prueba móvil](../../docs/team/MOBILE_DEMO.md). Después de instalar las dependencias, `npm run demo` preparará la aplicación y mostrará las direcciones de acceso.

La misma guía incluye los [pasos para Expo Go](../../docs/team/MOBILE_DEMO.md#abrir-con-expo-go), con SDK 58, sincronización y lectura del QR. El usuario confirmó los recorridos básicos en Android e iPhone; [H07](../../docs/project/milestones/H07-aceptacion-funcional-local.md) registra la aceptación de reportes y conexión. Accesibilidad y rendimiento conservan su revisión pendiente.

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

Por defecto la app usa el modo **Servidor Vigía** contra FastAPI (`npm.cmd run api:serve`, puerto 8000). Consulta la última reconstrucción del Damas y, si no hay una vigente, usa la demostración del puerto 8001, con su etiqueta visible. El mapa consulta automáticamente cada cinco minutos en primer plano y al regresar a la app; el botón Actualizar permite consultar de inmediato. La frecuencia y la hora de la consulta no se muestran en Inicio; la ficha conserva las fechas del cálculo y su vigencia. Los reportes mantienen su intervalo independiente de un minuto. Una pérdida de conexión conserva los datos previos con su vigencia original y muestra el error. [Entrega del ajuste](../../docs/project/milestones/consulta-mapa-5min.md).

**Reportar usa siempre el servidor configurado en Favoritas**, independientemente del respaldo del mapa preventivo. Incluye mapa provincial, selección de zona, categorías, consulta paginada y envío con confirmación. Demostración es el modo inicial; reportes reales y pruebas se consultan separados. Las coordenadas elegidas se convierten localmente en una zona aproximada antes de enviar. La descripción no se publica en el listado.

En Favoritas se puede cambiar la dirección o volver a los ejemplos incluidos. Con estos ejemplos se exploran zonas sin enviar reportes. `npm run demo` conserva ese modo. [Comandos y acceso desde el celular](../api/README.md#versión-1-conectada-a-la-app).

Los archivos de `src/generated/` se regeneran con `mobile:sync` y no se editan. La recepción y consulta de reportes están conectadas; la revisión humana y la emisión de avisos y notificaciones siguen sin habilitar. La pestaña Avisos informa esa limitación explícitamente.
