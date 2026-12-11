# Decisión 0002 · Backend local, persistencia y procedencia

Fecha: 6 de diciembre de 2026. Estado: adoptada para la primera entrega del backend.

## Decisión

FastAPI mantiene la ruta GeoJSON existente para permitir que el equipo móvil cambie de servidor sin rehacer pantallas. Se conserva el servidor Node de ejemplos como herramienta independiente.

SQLite es la persistencia local de esta etapa. No requiere desplegar otro servicio para probar el recorrido captura → almacenamiento → API. El esquema y acceso a datos se concentran en `store.py`; una migración a un servicio multiusuario se decidirá según necesidades de operación, sin presentar esta elección local como arquitectura provincial definitiva.

El modo operativo es el inicial. Si no hay resultados utilizables, responde sin estimación disponible; el modo demostración se elige explícitamente y solo sirve sus propias instantáneas. Las capturas meteorológicas reales conservan su procedencia aunque se consulten desde una instancia que también permita demostración.

Los identificadores de ejecución son inmutables y el contenido tiene hash. Se conserva la respuesta meteorológica original y se recalcula su frescura al consultar, sin cambiar la hora de referencia ni de recuperación.

La escritura es una operación local por CLI. La API de esta entrega expone lectura y documentación; no publica administración, reportes ni servicios de notificaciones.

## Límites que preserva el diseño

- Capturar precipitación de un punto no acredita precipitación media de cuenca ni exactitud local.
- La fecha de recuperación no sustituye a la de emisión. Si esta última no está acreditada, permanece nula y se declara la limitación.
- Una importación conforme al contrato no acredita calibración o validez física del índice.
- Una instantánea operativa vencida no se sustituye por un ejemplo, un nivel bajo ni una ejecución histórica.
- Descargar y leer el DEM no significa tener drenaje conectado, HAND ni una cuenca completa.

## Continuidad

El siguiente incremento debe verificar la salida de la cuenca y preparar el terreno conectado; después se concretan fórmulas y parámetros antes de producir índices. La política de tareas programadas se añadirá cuando el ciclo manual y la procedencia estén comprobados.
