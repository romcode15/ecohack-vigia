# H05 · Creciente del Damas y actualización del piloto

El primer contraste histórico reconstruye **una sola hora de referencia**, el 10 de marzo de 2025 a las 07:00 de Ecuador continental (12:00 UTC). Se reutilizó la hora elegida en H01 antes de implementar el índice. Se congelaron el alcance, la referencia de lluvia sola y las reglas de comparación antes de calcular el caso. Los pesos, umbrales y máscaras siguen siendo los de H04C. [Protocolo del caso](../../../data/validation/damas-case-v1.json) · [Manifiesto de la ejecución](../../../data/evidence/preventive/20261208T040945267409Z/manifest.json)

## Qué se pudo comprobar

Primicias describe un desbordamiento el 10 de marzo. La Hora describe una creciente nocturna y barrios expuestos a un posible desbordamiento. Otra crónica señala que el muro contuvo el agua y atribuye los daños en la captación al río Lelia. Se conserva un episodio de creciente y cero incidentes admisibles para medir aciertos de desbordamiento por hexágono. Ninguna de estas referencias fija simultáneamente una huella afectada en el piloto y una hora de inicio verificable. [Primicias](https://www.primicias.ec/sociedad/lluvias-santo-domingo-rio-damas-alluriquin-agua-potable-91496/) · [La Hora](https://www.lahora.com.ec/santodomingo/Alluriquin-tres-barrios-en-riesgo-si-el-rio-Damas-se-desborda-20250312-0026.html) · [Radio Guayaquil](https://radioguayaquil.com.ec/2025/03/12/en-santo-domingo-continua-suspendido-el-servicio-de-agua-potable-por-desbordamiento-del-rio-lelia/)

Se consultaron los centros de los 78 hexágonos para ambos productos de Open-Meteo. La precipitación antecedente proviene del archivo de pronósticos ensamblados. La futura proviene de la ejecución individual inicializada el 9 de marzo a las 12:00 UTC. Cada hexágono conserva la pareja de centros efectivamente devuelta por los dos productos. Se guardaron URLs, horas de recuperación, respuestas crudas y hashes. La disponibilidad efectiva del antecedente y de la cartografía en marzo de 2025 sigue sin comprobarse. [Captura](../../../data/evidence/historical-case/20261208T040936711488Z/capture.json)

En la cuenca, las ventanas antecedentes de 24 y 72 h sumaron respectivamente **22,02 y 39,43 mm** de precipitación modelada. El pronóstico sumó **5,48 mm a 6 h** y **17,63 mm a 24 h**. Las cuatro ventanas quedaron completas. [Entradas territoriales](../../../data/evidence/historical-case/20261208T040936711488Z/inputs.json)

| Capa | Hexágonos evaluables / grises | Amarillo o rojo con Vigía | Amarillo o rojo con lluvia sola |
| --- | ---: | ---: | ---: |
| Desbordamiento, 6 h | 43 / 35 | 0 | 0 |
| Desbordamiento, 24 h | 43 / 35 | 0 | 0 |
| Deslizamiento, 6 h | 78 / 0 | 0 | 33 |
| Deslizamiento, 24 h | 78 / 0 | 0 | 0 |

Ambos métodos usan exactamente los mismos píxeles evaluables y la misma hora de vigencia. La referencia toma el máximo factor de lluvia por hexágono y conserva los umbrales de 35 y 70. Por construcción, multiplicar por el factor de terreno entre cero y uno solo puede mantener o reducir el índice respecto a esa referencia. Por eso reducir el número de amarillos por sí solo no demuestra mejor desempeño. A umbrales fijos, los 33 amarillos de lluvia sola abarcan **21,61 km²·h** de laderas evaluables. A igual cantidad de avisos, el objetivo aquí es cero en ambas amenazas, sin poder discriminatorio. No se estimaron aciertos, falsas alarmas ni anticipación. La salida cubre un corte matutino, con vigencia de una hora y horizontes de 6/24 h. Falta la secuencia horaria para describir lo ocurrido durante la noche. [Comparación detallada](../../../data/evidence/historical-case/20261208T040936711488Z/comparison.json)

## Cómo reproducir

Desde la raíz, preparar las dependencias mediante `npm.cmd run api:setup -- --group geo`. Después:

```powershell
npm.cmd run api:case -- --replay data/evidence/historical-case/20261208T040936711488Z
npm.cmd run api:test:geo
```

La reproducción reconstruye las entradas desde los lotes guardados, genera un nuevo identificador de ejecución y verifica los resultados del contraste. Para obtener otra copia de los productos archivados se usa `npm.cmd run api:case`, que necesita internet. Con `api:serve` se consulta la primera ejecución mediante `/api/v1/replays/20261208T040945267409Z/risk-cells?hazard=flood&horizon_hours=24`.

## Actualización horaria del backend

```powershell
npm.cmd run api:refresh
npm.cmd run api:refresh -- --watch
```

La primera orden completa una captura real y calcula las cuatro capas. La segunda mantiene un trabajador en primer plano hasta Ctrl+C. Tras un fallo recuperable reintenta a los cinco minutos. Un registro SQLite junto a la base configurada serializa los trabajadores y permite una publicación por hora UTC. El registro solo apunta a un conjunto completo. El historial conserva las ejecuciones anteriores.

Con la API levantada, `GET /api/v1/pilot/latest-replay` devuelve el identificador, la referencia, el vencimiento y la ruta de las cuatro capas de la hora. Si la captura falta o venció responde 503. El enlace histórico de una ejecución anterior sigue disponible. Los valores se publican como reconstrucciones exploratorias porque la captura operativa de Open-Meteo sigue sin acreditar la emisión. El endpoint de riesgo vigente conserva sus requisitos de procedencia. Se comprobó un ciclo con datos reales, las cuatro respuestas de 78 celdas y un segundo intento sin duplicado. [Registro de verificación](../../../data/evidence/historical-case/20261208T040936711488Z/cycle-check.json)

Se probaron con reloj controlado la caída de fuente, el vencimiento, la recuperación y la concurrencia de dos trabajadores. El modo continuo queda disponible para activarlo localmente. Queda pendiente comprobarlo durante varias horas en el entorno de despliegue. Para evaluar desempeño, priorizar un registro independiente del nivel del Damas o un inventario con hora y tramo afectados.
