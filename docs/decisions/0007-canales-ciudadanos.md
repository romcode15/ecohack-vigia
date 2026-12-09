# 0007 · Canales de distribución y procedencia de datos

Fecha: 9 de diciembre de 2026. Issue #33. Estado: implementado técnicamente; aceptación física y usabilidad pendientes.

`EXPO_PUBLIC_VIGIA_CHANNEL` (cliente) y `VIGIA_CHANNEL` (API) aceptan `interno` o `publico`. El valor ausente conserva `interno` para los comandos locales existentes. Un valor desconocido impide cargar datos; la API rechaza arrancar. No son permisos ni secretos.

El cliente público exige `EXPO_PUBLIC_VIGIA_API_URL` explícita, usa solo API, reloj actual y reportes reales. No descubre hosts/puertos, no utiliza fixtures ni respaldo demo. La compatibilidad antigua `EXPO_PUBLIC_VIGIA_PUBLIC_MODE=true` también fuerza público y no puede rebajarse mediante otro valor. La API pública exige `risk_mode=operational`, no siembra ejemplos y rechaza lectura/escritura de demostraciones. Un backend interno puede servir datos reales al cliente público, pero el cliente valida siempre ejecución/procedencia y publicación; el canal del backend no cambia el del cliente. El despliegue público debe usar API pública y HTTPS; HTTP explícito se mantiene para pruebas locales sin despliegue.

La distribución no cambia la naturaleza del dato: `historical_replay` sigue siendo una reconstrucción exploratoria con su fecha y parámetros provisionales. Publicación aprobada de un reporte sigue siendo moderación de contenido, no verificación del hecho. Los permisos del personal siguen en el servidor, también en canal público.

La navegación ciudadana será Inicio, Reportar y Mis zonas. Consulta y avisos antiguos redirigen a Inicio; la explicación se integra en él. Diagnóstico y configuración se trasladan a `/internal`, disponible solo en canal interno. El panel privado `/admin` se abre desde un acceso separado de gestión y exige sesión. No se eliminan herramientas, fixtures, dataset ni bases.

No se cambia esquema ni se migra persistencia en este hito. Las pruebas usan bases aisladas. No se activan Gemini, push ni infraestructura cloud.
