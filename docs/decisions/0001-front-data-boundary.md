# Decisión 0001 · Frontera entre front y motor

Fecha: 6 de diciembre de 2026. Estado: adoptada para la base de integración.

## Problema

El equipo móvil necesita avanzar antes de disponer de DEM procesado, cuencas y motor preventivo. Si implementa sus propios cálculos o inventa una estructura distinta, la integración posterior obligará a rehacer pantallas.

## Decisión

- Una colección representa una amenaza, un horizonte y una instantánea; su forma se mantiene en el contrato ejecutable.
- Front lee mediante un repositorio de datos y nunca calcula el índice ni autoriza notificaciones.
- Los ejemplos canónicos viven en la raíz. Un comando los valida y empaqueta para móvil con un manifiesto de hashes.
- Elegir API es explícito; un fallo no activa un respaldo sintético silencioso.
- Los ejemplos sintéticos tienen un reloj de referencia visible. Los datos operativos usan el reloj actual, incluso si el control de demostración pide el reloj fijo.
- v0.1.1 añade la celda H3 amplia de una favorita como campo opcional. Su relación con la celda fina se valida en el productor. Los nombres personales permanecen locales.
- Leaflet se empaqueta localmente en WebView/iframe. Las teselas de OpenStreetMap son un mapa base en línea, con atribución, y pueden desactivarse. No hay descarga masiva ni promesa de mapa base sin internet.

## Consecuencias

Front puede diseñar y probar sin backend. El futuro servicio FastAPI reemplaza la fuente manteniendo la salida. El guard del cliente detecta inconsistencias básicas, pero no sustituye al validador completo H3/JSON Schema del productor.

La prueba web no verifica WebView Android, permisos o push. La interfaz debe dejar visibles los servicios que aún faltan. La ficha completa de cuatro combinaciones, el simulador y los reportes requieren tareas propias.
