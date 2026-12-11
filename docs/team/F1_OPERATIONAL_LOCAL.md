# Ejecutar y comprobar el motor operativo local

**Código vigente con F4:** requiere PostgreSQL 0006/SQLite 8. Las referencias al esquema original de esta fase son históricas. Seguir primero [la actualización F4](F4_INCIDENTS_LOCAL.md).

F1, 10 de diciembre de 2026. Requiere la [instalación completa con PostgreSQL](LOCAL_SETUP.md). No cambia las credenciales, migra servicios cloud o requiere un esquema posterior a 0003. Actualizar código/dependencias y reiniciar la API para cargar las rutas nuevas.

## Arranque

Si el PostgreSQL propio del proyecto está detenido:

```powershell
npm.cmd run db:local:start
```

Usar terminales separadas desde la raíz. La primera mantiene el ciclo del motor, la segunda sirve la API y la tercera abre el cliente:

```powershell
npm.cmd run api:refresh -- --watch
```

```powershell
npm.cmd run api:serve -- --host 0.0.0.0
```

```powershell
npm.cmd run mobile:sync
npm.cmd --prefix apps/mobile run start -- --go --lan --port 8082
```

Para ejecutar únicamente un ciclo, usar `npm.cmd run api:refresh`. En PostgreSQL el modo predeterminado ahora es operativo; no hace falta borrar una publicación histórica ni datos para obtenerlo. La nueva clave de ciclo distingue ambos modos. El ciclo repite las consultas/operaciones necesarias del backend, no las ejecuta cada teléfono.

En el teléfono, configurar la IP LAN de la API según [MOBILE_DEMO](MOBILE_DEMO.md). El cliente en modo servidor consulta la publicación operativa; los ejemplos incluidos siguen siendo herramientas internas y el canal público no los usa. Expo Go permite revisar pantallas, pero F1 no implementa ni prueba push.

## Comprobar el recorrido sin crear reportes

Con API activa y un ciclo operativo vigente:

```powershell
npm.cmd run api:check:f1 -- --api-url http://127.0.0.1:8000
```

La comprobación lee un descriptor, descarga las cuatro capas fijadas por run, contrasta sus hashes y las consulta mediante el repositorio móvil en canal público. Exige modo operativo y emisión desconocida, comprueba `/ready` y guarda un registro en `tmp/f1-local/`. No captura lluvia, envía reportes, aplica migraciones o configura proveedores. Para una API remota se podrá pasar su URL HTTPS, cuando exista.

Si responde que falta publicación vigente, revisar `/api/v1/pipeline/status`, el estado de PostgreSQL y la salida del worker. No solucionarlo cambiando fechas, reloj del teléfono, `execution_mode` de un archivo o activando ejemplos en el canal público.

## Fechas y límites visibles

Referencia, recuperación, generación y vencimiento son distintas. La generación ocurre después de recuperar los lotes. Las cuatro capas vencen al terminar la hora de referencia; 6/24 h son los periodos evaluados, no el tiempo durante el que se conserva un color actual. La consulta de mapa cada cinco minutos no extiende ese plazo ni prueba que Open-Meteo actualice su modelo a ese ritmo.

El detalle muestra lluvia de modelo, emisión desconocida, parámetros provisionales y cobertura parcial cuando corresponde. Al fallar una actualización se conserva la última captura con sus fechas originales; una estimación vencida se representa sin nivel actual. La fuente no es una estación y el índice no es una probabilidad calibrada.

## Herramientas históricas

`api:index:build` conserva la reconstrucción del diseño congelado. Para un ciclo histórico explícito:

```powershell
npm.cmd run api:refresh -- --execution-mode historical_replay
```

Esta es también la opción necesaria si se trabaja con el ledger SQLite antiguo. No reemplaza la vía operativa PostgreSQL de la app. Importar mediante `api:publish` sigue siendo una operación de replay, y no desplaza un puntero operativo existente. Las rutas de replays por identificador permanecen disponibles para resultados históricos almacenados.

## Continuación

El cierre técnico local y las pruebas se registran en la [entrega F1](../project/milestones/F1-motor-operativo.md). La aceptación de pantallas nuevas en teléfonos físicos sigue en F7. Suscripciones F2, avisos F3 y proveedores F5/F6 todavía no están implementados por esta entrega. El motor requiere servicios activos; el ensayo aislado de aceptación no mantiene funcionando la base habitual del equipo.
