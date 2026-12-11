# H07 · Cierre de pruebas funcionales y conexión

Fecha local, 8 de diciembre de 2026. Los puntos 1 y 2 de la aceptación de la v1 local quedan **cerrados**. No fue necesario modificar el comportamiento de la aplicación; se reforzaron dos casos de regresión de transporte y se registraron las pruebas realizadas.

## Criterios de aceptación

| Recorrido | Evidencia | Resultado |
| --- | --- | --- |
| Enviar un reporte de demostración y encontrarlo en mapa y listado | Confirmación explícita del usuario en Android e iPhone; pruebas de recepción y contrato | Aprobado |
| Filtrar categoría y mantener separados reales y demostraciones | Confirmación del usuario en ambos sistemas; filtros, cursores y validación del cliente | Aprobado |
| Perder conexión y mostrar el fallo | Confirmación del usuario en ambos sistemas; transporte con red interrumpida | Aprobado |
| Recuperar la conexión y volver a consultar | Confirmación del usuario en ambos sistemas; reintento del repositorio móvil | Aprobado |
| No confirmar un envío fallido ni redirigirlo al respaldo del mapa | Confirmación del recorrido solicitado al usuario; regresión específica del envío | Aprobado |
| Regresar de segundo plano y actualizar sin mezclar amenaza u horizonte | Confirmación del usuario en ambos sistemas; efecto de primer plano y contrato de selección | Aprobado |
| Conservar la vigencia original y presentar vencimiento como desconocido | Prueba automática sobre una capa real guardada y reloj controlado; prueba del ciclo del backend | Aprobado |

La prueba física es **reportada por el usuario**. Su confirmación fue «Probé los cuatro recorridos en ambos y funcionan», después de recibir la lista concreta de recorridos. También había confirmado la parte visual en Android e iPhone. El asistente no observó directamente esos teléfonos. Los modelos, versiones de sistema y de Expo Go no fueron registrados. Esto permite aceptar los recorridos básicos probados sin declarar cobertura de todos los dispositivos.

## Comprobación técnica de cierre

```powershell
node --experimental-strip-types --test tests/reports-domain.test.mjs tests/foreground-refresh.test.mjs tests/mobile-network.test.mjs
npm.cmd run api:test -- -k "report or failure_expiry or overlapping_workers"
```

El cliente obtuvo **12 aprobadas, 0 fallos y 0 omitidas**. El backend obtuvo **21 aprobadas, 0 fallos y 56 deseleccionadas** por el filtro de aceptación. La ejecución completa de 77 pruebas del hito H06 conserva su registro anterior; no se presenta esta selección como otra ejecución completa.

Las dos regresiones añadidas ejercitan el repositorio de producción. La primera corta las respuestas de red, verifica que falle la consulta, restaura la conexión y vuelve a cargar una capa real guardada sin alterar su vencimiento. La segunda comprueba que el envío sin conexión rechace la operación, mantenga el servidor elegido y solo produzca una recepción válida tras un reintento explícito exitoso. La interrupción de red de estas pruebas es controlada; la comprobación física proviene del usuario.

El registro estructurado está en [la evidencia de aceptación](../../../data/evidence/acceptance/H07-local-v1-points-1-2.json). La revisión de la aplicación aceptada corresponde a `79ead45`; este hito añade pruebas y documentación.

## Qué queda fuera del cierre

Accesibilidad con lectores, texto ampliado, rendimiento con muchos reportes, revisión humana, fotos, vigencia de incidentes, avisos push, simulador, evaluación científica del motor e infraestructura externa conservan sus propios hitos. La aceptación local no certifica predicción, avisos oficiales ni preparación para producción.

La siguiente tarea es la revisión de accesibilidad y rendimiento en los dispositivos disponibles. Los recorridos funcionales y de conexión aquí aceptados pasan a ser regresiones que se repetirán cuando cambien su implementación o el entorno móvil.
