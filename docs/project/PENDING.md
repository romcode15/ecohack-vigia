# Pendientes del proyecto

Estado consolidado el 10 de diciembre de 2026. Consultar primero [STATUS](STATUS.md) para distinguir lo disponible. Esta lista no implica que los puntos estén implementados ni fija un calendario de desarrollo.

| Orden sugerido | Trabajo | Cómo se comprobará |
| --- | --- | --- |
| 1 | Ensayo del candidato en canal público, con worker activo y datos vigentes; aceptación Android/iPhone | Recorrer Inicio, Reportar y Mis zonas, moderar una publicación en el entorno de aceptación, probar desconexión/regreso y revisar lectores/texto ampliado. Registrar commit, dispositivo, OS, canal y resultados según [guion físico](../team/H08_H10_PHYSICAL.md) y [experiencia ciudadana](../team/CITIZEN_LOCAL.md). Las pruebas H07 no certifican automáticamente las pantallas posteriores. |
| 2 | Validar la comprensión de zonas, cobertura parcial y selección en la interfaz del ciudadano | La captura señalada muestra controles internos con H3/índice; el canal público ya usa etiquetas «Zona del piloto» y omite esos datos en la lista. Propuesta aún pendiente: revisar lenguaje, identificación de zona seleccionada y relación con el mapa. Referencias geográficas solo si están comprobadas; numerar zonas no equivale a nombrar barrios. |
| 3 | Medir y mejorar consultas repetidas/carga inicial concurrente | Los cinco minutos de PR #39 reducen frecuencia, pero aún se descarga la capa en cada consulta. Añadir comparación de publicación/caché con expiración y repetir carga de 50 clientes usando los plazos reales de la app. No declarar ese problema resuelto por cambiar el intervalo. |
| 4 | Integración remota de persistencia y objetos | Definir conexiones, TLS y roles; preparar PostgreSQL/bucket privado; aplicar esquema con respaldo y comprobar permisos y lectura/escritura real. [Continuación](../team/REMOTE_PREPARATION_LOCAL.md). |
| 5 | API HTTPS y front web publicado | Comprobar alojamiento de FastAPI, orígenes, sesión/CSRF del personal, errores, cuatro capas y reportes desde red externa; después conectar la web en el alojamiento elegido. |
| 6 | Ejecución programada del worker y distribución Android | Configurar secretos, timeout inferior al lease, trazabilidad y diagnóstico; comprobar retrasos/vencimiento y producir un APK instalable. El workflow actual verifica el código; no mantiene un cron operativo ni genera un APK. |
| 7 | Moderación Gemini real | Elegir modelo, configurar clave solo en backend, evaluar contenido permitido/rechazado/ambiguo, cuotas y fallos con revisión humana. Integración preparada; todavía sin aceptación del proveedor. |
| Posterior | Fotos, avisos/push, simulador y ampliación territorial | Definir sus contratos y criterios propios antes de presentarlos como disponibles. No introducir incidentes ficticios como reportes reales ni llamar validación predictiva a una reconstrucción. |

H08 conserva la aceptación física de accesibilidad y rendimiento; H10 conserva sus límites científicos y la aceptación del candidato. H09 permanece cerrado en alcance local: avanzar a cloud no transforma su cierre anterior en una prueba de servicios remotos.

Cada entrega debe actualizar STATUS y esta lista, enlazar pruebas y declarar qué queda abierto. Los planes/entregas históricos y las decisiones se conservan con su fecha y alcance.
