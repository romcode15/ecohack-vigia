# Aceptación física de H08 y H10

Estado: **pendiente de confirmación del equipo**. El líder eligió comprobarla antes del cierre. Registrar el commit usado; los tests automáticos y los bundles no sustituyen estos recorridos.

Actualización de ruta, 10 de diciembre: el cliente actual tiene Inicio, Reportar y Mis zonas. Los recorridos de avisos/push para el servicio futuro se añadirán al implementar F3/F6 de la [ruta de release](../project/release-v1/README.md); no marcarlos aprobados con Expo Go. La carga concurrente de 50 clientes no es requisito de esta entrega; el ensayo de listados de abajo es distinto y queda como diagnóstico de rendimiento, sin bloquear la release por volumen artificial.

## Preparar la versión candidata

Actualizar al commit indicado del PR o de `dev`, instalar dependencias si cambian y ejecutar `npm.cmd run mobile:sync`. Registrar `git rev-parse --short HEAD`. Con PostgreSQL de H09 activo, usar terminales separadas:

```powershell
# Terminal 1: mantiene el ciclo del motor.
npm.cmd run api:refresh -- --watch
```

```powershell
# Terminal 2: la API para los teléfonos de la misma red.
npm.cmd run api:serve -- --host 0.0.0.0
```

```powershell
# Terminal 3: abrir el cliente con Expo Go compatible.
npm.cmd --prefix apps/mobile run start -- --go --lan --port 8082
```

En Favoritas elegir Servidor Vigía y la IP LAN de la computadora, puerto 8000. Comprobar la etiqueta de reconstrucción del motor y sus fechas. Los nombres de favoritas de prueba no deben contener datos personales. Un reporte de prueba siempre usa **Demostración**.

## Recorridos en Android y en iPhone

1. **Lector de pantalla:** activar TalkBack o VoiceOver. Recorrer Inicio, Reportar y Mis zonas; identificar encabezados y controles. Elegir una zona y consultar su ficha usando la lista accesible, ocultando el mapa. Guardar/eliminar una favorita y enviar/consultar una demostración en el entorno aislado de aceptación. Confirmar que el foco puede salir del mapa y que la recepción se anuncia correctamente.
2. **Texto y teclado:** ampliar texto al 200 % o al máximo disponible, registrando cuál se usó. Revisar las tres pestañas y el formulario con teclado abierto. No deben perderse datos, controles ni botones. Activar movimiento reducido, volver a la app y comprobar que ambos mapas siguen mostrando sus zonas; ocultarlos y mostrarlos también debe funcionar.
3. **Contexto y conexión:** cambiar rápidamente amenaza y horizonte, usar favoritos y consultar. La ficha y la respuesta anterior conservan su zona/fecha. Enviar una demostración y filtrar su categoría; no debe aparecer en Reportes reales. Quitar conexión, actualizar/intentar enviar, reconectar y volver desde segundo plano: no se confirma un envío sin recibo ni se confunde indisponibilidad con nivel bajo.
4. **Diagnóstico opcional de volumen:** comprobar listado, mapa, filtro, selección y desplazamiento con 100 y 1000 demostraciones en el servidor de carga aislado descrito abajo. Registrar tiempos observados, muestra, bloqueos y condiciones; no comparar directamente tiempos de teléfono/Expo Go con el benchmark de Node. Los fallos funcionales encontrados sí se corrigen; completar ese volumen no es una condición de publicación.

## Datos para probar carga sin tocar PostgreSQL

```powershell
npm.cmd run api:seed:h08 -- --count 100
```

En otra terminal, iniciar la base exclusiva de carga:

```powershell
$env:VIGIA_DB_PATH = "data/runtime/h08-load.sqlite3"
npm.cmd run api:demo -- --host 0.0.0.0 --port 8001
```

En Favoritas cambiar temporalmente la URL al puerto 8001; la app lo identifica como demostración. Consultar Reportar/Demostración, con todas las zonas y categorías. Después ampliar a 1000 con `api:seed:h08 -- --count 1000`, actualizar y usar Cargar más hasta completar el listado. Repetir el mismo seed no duplica registros. Los datos son sintéticos, fechados y guardados en un SQLite propio; el comando rechaza una base que contenga otros modos.

El seed agrega registros hasta la cantidad pedida; no borra los existentes. Si esta base ya tiene 1000, no se puede medir 100 ejecutando otra vez `--count 100`: registrar la carga real y utilizar una copia de trabajo nueva para obtener la medición de 100. En el equipo de integración ya se comprobó el seed hasta 1000.

Al terminar, volver al puerto 8000, detener el servidor de carga y retirar `VIGIA_DB_PATH` de esa terminal (`Remove-Item Env:\VIGIA_DB_PATH`). No detener servicios ajenos. La prueba principal del motor utiliza fuentes reales; la carga utiliza únicamente demostraciones.

## Registro a completar por quien pruebe

| Campo | Android | iPhone |
| --- | --- | --- |
| Persona y fecha | Pendiente | Pendiente |
| Commit del cliente y del backend | Pendiente | Pendiente |
| Modelo / sistema / versión de Expo Go o build | Pendiente | Pendiente |
| Lector y tamaño de texto utilizados | Pendiente | Pendiente |
| Recorrido 1: lector, tres pestañas y alternativas al mapa | Pendiente | Pendiente |
| Recorrido 2: texto, teclado y movimiento reducido | Pendiente | Pendiente |
| Recorrido 3: contexto, recepción, modos y recuperación | Pendiente | Pendiente |
| Recorrido 4 opcional: 100 / 1000 reportes, desplazamiento y filtros | Sin medir | Sin medir |
| Tiempos observados / número de repeticiones / red | Pendiente | Pendiente |
| Problemas, pasos y resultado esperado | Pendiente | Pendiente |

Si no se mide algo, registrar **sin medir**, no aprobado. La línea base física anterior no está disponible; no se inventa una comparación antes/después. Se puede responder por chat con esos datos y resultados; se distinguirá confirmación del equipo de observación directa del asistente.

## Condición de cierre

Una prueba fallida genera una corrección y se repite sobre el nuevo candidato. H08 y H10 permanecen pendientes de aceptación física hasta registrar la confirmación y resolver los fallos relevantes. H09 conserva su cierre local. Supabase, HTTPS, APK firmada y distribución pública quedan para el trabajo de despliegue acordado.
