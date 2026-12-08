# H04C · Primer cálculo preventivo del Damas

El motor reconstruye la captura del 7 de diciembre de 2026 a las 17:00 de Ecuador continental. Produce cuatro colecciones GeoJSON sobre los mismos 78 hexágonos. Cada una conserva su horizonte, amenaza, hora de referencia, hora real de cálculo y versión de parámetros. El dato meteorológico se recuperó después de la hora de referencia y su emisión es desconocida. La reconstrucción sirve para comprobar el funcionamiento del motor. Su capacidad de anticipar incidentes requiere evaluación independiente. [Ejecución y hashes](../../../data/evidence/preventive/20261208T040127784726Z/manifest.json)

## Resultado de la primera ejecución

| Amenaza y horizonte | Bajo | Amarillo | Rojo | Gris |
| --- | ---: | ---: | ---: | ---: |
| Desbordamiento, 6 h | 43 | 0 | 0 | 35 |
| Desbordamiento, 24 h | 38 | 5 | 0 | 35 |
| Deslizamiento superficial, 6 h | 78 | 0 | 0 | 0 |
| Deslizamiento superficial, 24 h | 76 | 2 | 0 | 0 |

En desbordamiento hay **6 hexágonos con cobertura completa y 37 con cobertura parcial**. En deslizamientos hay **1 completo y 77 parciales**. El denominador es el número de centros de píxel de 30 m de todo el hexágono, incluidos los que caen fuera de la cuenca. Un nivel parcial describe exclusivamente su territorio evaluable. El detalle de cada celda contiene su fracción. El gris mantiene índice nulo.

## Cómo se calcula

Se registraron por adelantado los parámetros de diseño. Las escalas elegidas permiten ejercitar el cálculo con distintas unidades físicas. La lluvia de la captura ya se conocía. No hay episodios asignados a ajuste o prueba y estas escalas carecen de calibración local. [Reglas de diseño](../../../data/pilot/index-design.v0.1.json)

1. El factor de lluvia combina la lluvia de las últimas 24 h, la de las 48 h anteriores a esas 24 y el pronóstico del horizonte. Cada término se divide por su escala y se limita al intervalo 0–1. Se ponderan al 25 %, 25 % y 50 %. Se comprueba cada ventana antes de usarla.
2. Para el desbordamiento se sigue la ruta D8 de cada píxel hasta su cauce. Ese tramo aporta la lluvia ponderada de su propia cuenca. El factor de terreno disminuye exponencialmente al aumentar la altura HAND. Se exige que al menos el 90 % de las muestras del tramo queden a 90 m o menos de algún cauce de la cartografía OSM usada. Este filtro provisional expresa concordancia geométrica. La revisión local y la discrepancia de área con el estudio publicado siguen pendientes.
3. Para laderas se combina la pendiente con la parte positiva del laplaciano de la elevación, una aproximación a la concavidad local. Se calcula mediante diferencias centrales en ambas direcciones sobre el DEM original en metros. Se excluyen pendientes menores de 5° y puntos sin vecinos suficientes. Se usa la lluvia del centro meteorológico asociado al hexágono.
4. Dentro de un hexágono se toma el percentil 90 del factor del terreno por unidad evaluable. Cada unidad se multiplica por su factor de lluvia y por 100. Se muestra el mayor valor de las unidades válidas. El amarillo comienza en 35 y el rojo en 70 en esta versión. Los archivos `*.trace.json` detallan píxeles, unidad, factores y puntuación para volver a calcular cada valor. Las dos ventanas usan distintas escalas de pronóstico y pueden producir distintos niveles.

## Reproducir y consultar

```powershell
npm.cmd run api:setup -- --group geo
npm.cmd run api:index:build
npm.cmd run api:test:geo
npm.cmd run api:serve
```

La ejecución manual comprueba la captura H04B, los insumos topográficos y los cuatro documentos contra el contrato. Publica el directorio completo una vez terminadas las cuatro capas. La orden imprime el identificador del nuevo cálculo. Los rásteres requeridos están incluidos con hashes comprobables para poder repetirlo sin descargas.

Con la API en el puerto 8000 se puede consultar la ejecución documentada usando la siguiente ruta. Se admiten `flood` y `landslide`, y horizontes `6` y `24`.

```text
GET /api/v1/replays/20261208T040127784726Z/risk-cells?hazard=flood&horizon_hours=24
```

La API comprueba el hash y el contrato al leer. El modo `historical_replay` y la ventana fechada acompañan la respuesta. El endpoint operativo sigue requiriendo una instantánea vigente. Los cambios del cliente móvil se limitan al lector del contrato. La interfaz para seleccionar una reconstrucción queda pendiente.

## Traspaso a fase 3

Se reprodujeron los factores, la cobertura y los índices de los 312 registros en una segunda ejecución. Pasaron 55 pruebas de Python y 48 de Node, Ruff y la revisión de tipos del móvil. El lector móvil y el validador Node aceptaron las cuatro colecciones reales. La suite de Python emitió avisos de deprecación de dependencias. La revisión visual en un teléfono sigue pendiente.

Antes de comparar aciertos, registrar episodios locales, precisión de lugar y hora, tolerancias y disponibilidad de las entradas en el instante de cada aviso. Confirmar qué tramos pueden evaluarse, publicar cobertura y comparar contra la referencia de lluvia sola. Si hay un único episodio apto, documentar un estudio de caso. [Protocolo](../../validation/protocol-v0.1.md)
