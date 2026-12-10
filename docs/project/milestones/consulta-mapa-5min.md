# Consulta del mapa cada cinco minutos

Fecha: 10 de diciembre de 2026. Base: `9e5c6e4593f694f495bf332d9ae333b7ab8e8886` de `dev`, incluida la pantalla de carga de PR #37. Rama: `fix/map-polling-5min`.

Durante la revisión se incorporó también `ae43746` de `dev` (paleta de PR #40), preservando sus colores y componentes.

## Objetivo y alcance

Por indicación del líder, el prototipo consultará el mapa cada cinco minutos mientras la app esté activa. Inicio deja de mostrar la frecuencia, la última consulta completada y la hora de consulta interna. El usuario conserva las fechas y la vigencia del cálculo, la procedencia, la cobertura y el estado exploratorio/demostración.

`useForegroundRefresh` admite un intervalo opcional. `AppProvider` usa 300.000 ms; los reportes conservan el intervalo predeterminado de 60.000 ms. Se mantiene la consulta inmediata al abrir/regresar, cambiar amenaza/horizonte o pulsar Actualizar. En segundo plano no se ejecutan las consultas periódicas.

El botón indica «Actualizando…» mientras la consulta está en curso. Los errores siguen visibles y no renuevan la vigencia del cálculo. El reloj local de vencimiento mantiene su actualización independiente: esperar cinco minutos para consultar no extiende la validez de los datos.

Este ajuste reduce la frecuencia periódica del mapa, pero conserva sus dos peticiones por actualización correcta. No incorpora caché, descarga condicional por publicación ni una mejora de la capacidad del backend bajo carga. No se declara resuelta la prueba de 50 consultas simultáneas ni se cambia el ciclo horario del motor.

## Comprobación

Comprobación local del candidato:

- `npm.cmd test`: **86 aprobadas** después de incorporar la paleta, incluida la prueba con reloj controlado de cinco minutos, pausa/regreso y limpieza. Se conserva la regresión del intervalo predeterminado de un minuto y las pruebas de la nueva pantalla de carga.
- `npm.cmd run mobile:typecheck`: aprobado. `npm.cmd run test:mobile-network`: **9 aprobadas**.
- `npm.cmd run test:citizen:build`: exportación web pública aprobada. `npm.cmd run test:citizen:web`: **7 recorridos aprobados** en Edge, ventana de 390 × 844. Incluyen ausencia de los textos de consulta, vigencia, Actualizar, desconexión/vencimiento, navegación, favoritas, formulario y ampliación web.
- Se revisó la captura local `tmp/citizen-browser-inicio.png` después de desaparecer la pantalla animada de carga. El reloj de Playwright avanza desde la fecha de la captura histórica para que la animación termine; el caso de vencimiento cambia la hora del sistema simulado sin congelar las animaciones. No se modifica la pantalla de carga de PR #37.
- En CI la primera comprobación de ampliación se ejecutó durante la salida animada del splash (visible en su captura). El recorrido espera su retirada y comprueba el ancho después de completar el cambio de paso, con diagnóstico de elementos desbordados si falla. Se conserva el mismo límite de ancho, sin omitirlo ni ampliar su tolerancia.
- Evidencia de navegador en `tmp/citizen-browser-results.json` y capturas locales; CI conserva sus propios artefactos. La API está interceptada con las capas históricas versionadas: no se envían reportes a la base habitual.

Los primeros intentos de Node dentro del sandbox no pudieron crear procesos (`EPERM`); se repitieron fuera del sandbox y pasaron. La aceptación física de este candidato en teléfonos sigue pendiente. No se atribuye a este cambio una prueba de carga del backend.

## Revisión UX/UI

Se aplican las [reglas móviles](../../design/mobile-ux-design.md) y su [aplicación en Vigía](../../design/README.md).

| Aspecto | Estado y evidencia |
| --- | --- |
| Propósito, carga cognitiva y jerarquía | Se elimina información de implementación y se mantiene el resultado por zona antes del mapa. |
| Navegación y agrupación | Se conservan las tres pestañas; Actualizar y su error permanecen juntos. |
| Consistencia y retroalimentación | Se reutiliza Button, con estado deshabilitado y etiqueta de actualización. |
| Vigencia, procedencia y color con texto | Se mantiene CellCard sin cambios; un dato vencido no se convierte en vigente al consultar. |
| Contraste, superficies táctiles y áreas seguras | Sin cambios de estilos/componentes; sin una nueva certificación física. |
| Estados de carga/error/desconexión | Comprobados en el recorrido web: carga inicial, error y captura previa que vence conservando sus fechas. |
| Lectores, texto ampliado y dispositivos físicos | Pendiente; no se acredita con TypeScript o compilación. |
| Permisos y envío de reportes | No aplica al ajuste; no se modifican. |
| Rendimiento | Menos consultas periódicas; capacidad concurrente y caché permanecen pendientes. |

## Continuar

Revisar Inicio en Android e iPhone tras recargar Expo: no aparecen frecuencia ni hora de consulta; Actualizar funciona y siguen visibles la vigencia y los mensajes de error. La optimización del repositorio de datos y del backend requiere un cambio separado y repetir la medición de carga.
