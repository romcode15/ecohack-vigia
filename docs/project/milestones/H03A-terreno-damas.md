# H03A · Terreno y drenaje del río Damas

**Entrega documentada el 7 de diciembre de 2026.** El backend delimita el área que aporta agua a una sección del río Damas cerca de Alluriquín. La ejecución seleccionada cubre **49,2858 km²** en una malla de 30 m. La API entrega el límite y los cauces con la etiqueta `exploratory`. Queda abierta la revisión geográfica local de la salida y de los afluentes pequeños. [Mapa de revisión](../../../data/evidence/hydrology/2026-12-07T01-22-56-244358Z/preview.png) · [Manifiesto con resultados y fuentes](../../../data/evidence/hydrology/2026-12-07T01-22-56-244358Z/manifest.json)

## Cómo se obtuvo la cuenca

1. Se siguió el tramo de OpenStreetMap denominado «Las Damas» (vía 510766080) hasta un tramo sin nombre (404745035) y de ahí al nodo compartido con el Toachi (4070134354). La continuidad se comprobó mediante identificadores de nodos. La atribución y la consulta de Overpass acompañan la captura. [Fuente cartográfica](../../../data/evidence/territory-sources/osm-waterways.source.json)
2. Se fijó una sección de referencia 150 m aguas arriba de la confluencia. Dentro de un radio de 90 m se eligió la celda con mayor área aportante que cumplía las distancias a ambos ríos. Su centro quedó a 79,6 m de la sección prevista, a 9,8 m del eje Damas y a 65,7 m del Toachi. La salida calculada está aproximadamente en longitud −79,00132 y latitud −0,32166. El área publicada termina en esa celda. [Puntos de control y ejes de los ríos](../../../data/evidence/hydrology/2026-12-07T01-22-56-244358Z/control.geojson)
3. Se comprobaron los hashes de dos teselas Copernicus GLO-30, se ensamblaron en su malla de origen y se reproyectaron a WGS 84 / UTM 17S con remuestreo bilineal. El flujo D8 asigna a cada celda una dirección aguas abajo tras rellenar las depresiones. Se conservaron tanto la elevación original reproyectada como el relleno aplicado. GLO-30 representa la superficie, incluidos edificios y vegetación. [Plan inicial](../../../data/pilot/hydrology-plan.v0.1.json) · [Descripción del producto](https://registry.opendata.aws/copernicus-dem/)
4. Se repitió el proceso ampliando el terreno alrededor de la cuenca. Tras detectar el recorte en A, se registró la ventana C antes de ejecutarla. Se conservaron los parámetros y el resultado fallido de A. [Motivo y criterio de la ampliación](../../../data/pilot/hydrology-domain-check.v0.2.json)

| Ventana de terreno | Área aportante | Píxeles de la cuenca en contacto con el borde o con datos ausentes | Comparación con la anterior |
| --- | ---: | ---: | --- |
| A · inicial | 46,9494 km² | 16 | Cuenca recortada |
| B · ampliada | 49,2867 km² | 0 | 95,25 % de solapamiento |
| C · contraste | 49,2858 km² | 0 | 99,98 % de solapamiento |

El solapamiento divide el área de intersección por el área de unión. B y C dieron la misma celda de salida y superaron el mínimo de 99 %. En C, 54.762 píxeles de 900 m² suman el área acumulada en esa salida. Esta comprobación mide la estabilidad frente al recorte del DEM. La precisión en el terreno requiere un contraste independiente.

## Qué puede usar el equipo

- **Para el mapa**, hay geometrías GeoJSON en WGS84 de la cuenca y de los 29 segmentos de drenaje derivados con un umbral de 1 km² de área aportante. El backend comprueba el hash de cada capa al servirla. Las rutas funcionan en los modos operativo y demo como cartografía exploratoria. [Límite](../../../data/evidence/hydrology/2026-12-07T01-22-56-244358Z/basin.geojson) · [Cauces](../../../data/evidence/hydrology/2026-12-07T01-22-56-244358Z/streams.geojson)
- **Para el motor**, hay once GeoTIFF con la misma malla. Contienen cuenca, elevación, elevación rellenada, profundidad de relleno, dirección D8, área aportante, pendiente en grados, máscara de cauces y tres variantes de HAND. HAND mide cuántos metros separan verticalmente cada punto del primer cauce que alcanza su flujo. La pendiente se calcula sobre la superficie original y HAND sobre la superficie rellenada. [Registro de comprobación de archivos y API](../../../data/evidence/hydrology/2026-12-07T01-22-56-244358Z/verification.json)
- **Para revisar la calidad**, se tomaron muestras cada 30 m en el eje Damas de OSM. De las 347 muestras interiores, el 73,8 % quedó a 30 m o menos de la red derivada y el 96,8 % a 60 m o menos. El contraste cubre ese eje. Los demás afluentes requieren revisión propia. El relleno superó 2 m en 94 píxeles y 5 m en 12, con un máximo de 6,25 m.
- **Para elegir los parámetros**, al pasar de 0,5 a 1 y a 2 km² para iniciar un cauce, la mediana de HAND cambió de 88 a 121 y a 150 m. El umbral de 1 km² queda como referencia provisional. El terreno por sí solo todavía no permite asignar un nivel de amenaza o inferir el alcance de una crecida.

## Reproducir y verificar

Desde la raíz del proyecto, con Node y uv disponibles, ejecutar en PowerShell lo siguiente.

```powershell
npm.cmd run api:setup -- --group geo
npm.cmd run api:terrain:probe
npm.cmd run api:terrain:build
npm.cmd run api:test:geo
```

La primera preparación necesita internet. La sonda descarga las teselas si faltan. Con las teselas y la respuesta OSM guardadas, el cálculo se puede repetir sin red. Cada ejecución imprime la ruta de su nuevo manifiesto y deja los rásteres en `data/terrain/derived/<run_id>/`. El identificador y los tiempos cambian al repetirla. En este equipo Windows con Python 3.13.18 la ejecución seleccionada tardó **8,6 s** con los insumos y las cachés preparados. El manifiesto registra versiones, CPU, procedencia y hashes.

Para consumir el resultado seleccionado, iniciar `npm.cmd run api:serve` y consultar estas rutas con el servidor en puerto 8000.

```text
GET /api/v1/terrain/damas-alluriquin/basin
GET /api/v1/terrain/damas-alluriquin/streams
```

Se comprobó por HTTP local que ambas rutas devolvieron 200, con geometrías válidas y hashes coincidentes. Ante una base operativa vacía, la consulta de riesgo de inundación a 24 h devolvió 503. La lectura de estas dos capas en la interfaz móvil queda pendiente. Para seleccionar otra ejecución, revisar sus controles y actualizar juntas las referencias `terrain_manifest` y `catchment_geometry` del catálogo. [Catálogo del piloto](../../../data/pilot/candidates.json)

La comprobación de cierre pasó 49 pruebas de Python con el grupo geo y 48 pruebas de Node. Ruff pasó sin hallazgos. Se registraron avisos de deprecación del cliente HTTP de pruebas y del operador de transformación de coordenadas. El registro HTTP y de integridad corresponde a la ejecución seleccionada. [Evidencia de verificación](../../../data/evidence/hydrology/2026-12-07T01-22-56-244358Z/verification.json)

## Traspaso

El primer trabajo pendiente es revisar la sección sobre cartografía local e intersectar la cuenca con la malla meteorológica efectiva. Se debe registrar cuántas celdas meteorológicas distintas cubren los aportes antes de definir cómo agregar la lluvia. Las tres fases siguientes detallan las entradas, los entregables y las pruebas de cierre. [Ruta del motor y del backend](../ROADMAP.md#tres-fases-siguientes-del-motor-y-del-backend)
