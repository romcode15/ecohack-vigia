# Dataset local de Vigía

H09 conserva tres conjuntos separados. No es un conjunto de entrenamiento con etiquetas de incidentes verificados.

Desde el 9 de diciembre también existe una [selección pública compartida en Git](../../data/datasets/pilot/README.md), con tablas JSONL deduplicadas y originales seleccionados. Los comandos `dataset:add`, `dataset:build` y `dataset:check` permiten incorporar ejecuciones de otros integrantes sin base de datos. Es un flujo distinto del export privado de PostgreSQL descrito aquí; no publica declaraciones ciudadanas.

| Archivo | Unidad de fila | Campos y unidades |
| --- | --- | --- |
| `risk-cells.csv` | Ejecución / celda H3 r8 / amenaza / horizonte | Índice 0–100 (no probabilidad), nivel, calidad, referencia UTC, horizonte en horas, modo, versión de código, hash del diseño y fuentes |
| `model-rainfall.csv` | Ejecución / cuadrícula efectiva del modelo / ventana | Lluvia acumulada en mm, calidad de la ventana, referencia y hash de entradas. La misma cuadrícula no se repite como medición independiente por cada hexágono |
| `citizen-declarations.csv` | Reporte recibido, sin verificar | ID, categoría, zona H3 r7, fechas declarada y de recepción UTC, modo, revisión y `publication_status`. Aprobar contenido no etiqueta un incidente como verdadero. Sin descripción privada, clave de envío, identidad ni coordenadas exactas |

`manifest.json` registra versión, selección, hashes, conteos y fuentes. `sources/` copia los originales meteorológicos y archivos de ejecución por hash: incluye diseño, insumos, capas, trazas y manifiesto del terreno. Los raster del terreno permanecen en `data/terrain/` con el procedimiento de obtención y hashes de H03; el export no los duplica. Para recalcular píxeles desde cero sigue siendo necesario preparar esos derivados según H03/H04B. Verificar los hashes del export no acredita por sí solo esa reconstrucción ni precisión predictiva.

## Exportar

Después de publicar al menos una ejecución en PostgreSQL local:

```powershell
npm.cmd run api:dataset:export -- --start 2026-12-09T00:00:00Z --until 2026-12-10T00:00:00Z --output data/processed/dataset-2026-12-09-v1
```

El intervalo es cerrado por inicio y abierto por fin. Los resultados se filtran por hora de referencia; los reportes por recepción. Por defecto: `--report-mode real` y `--execution-mode historical_replay`. Las demostraciones y los registros `legacy_unclassified` quedan excluidos de declaraciones reales; solo se incluyen eligiendo expresamente su modo.

Filtros opcionales:

- `--zone CELDA_H3`: r8 para la zona preventiva o r7 para su área superior. Para reportes se conserva la escala r7, sin inventar precisión r8.
- `--provider Open-Meteo`: selecciona ejecuciones que declaran ese proveedor; no filtra declaraciones ciudadanas por proveedor meteorológico.
- `--execution-mode operational|historical_replay|demo`: una dimensión distinta del modo de reporte.

Un vacío en índice o precipitación significa dato ausente; no se rellena con cero. Se conservan la procedencia de modelo, emisión desconocida, resolución y parámetros provisionales. Las declaraciones ciudadanas nunca entran automáticamente al cálculo ni a un inventario de validación.

## Versionado y retención

- El destino debe ser nuevo; no se sobrescriben exports. La versión depende de filtros y contenido, y el ID de exportación del manifiesto fechado. Dos exports con el mismo contenido conservan la misma versión.
- PostgreSQL conserva metadatos y referencias; `data/runtime/objects` conserva los bytes por SHA-256 y verifica su integridad al leer.
- Cada descarga es una captura nueva; un nuevo hash no reemplaza el anterior. No hay borrado automático de objetos ni caducidad física de resultados en H09.
- Antes de una limpieza manual, conservar todos los objetos referidos por capturas, ejecuciones y exports retenidos. Los archivos parciales de una ejecución fallida no se publican como capas vigentes.
- El tamaño local se revisa con las herramientas del sistema; no se suben bases, credenciales, almacenes de objetos completos, exports privados ni rásteres grandes a Git. La selección pública de `data/datasets/pilot` sí se versiona con sus fuentes explícitas y comprobadas. Las políticas de cuota/retención de nube se definirán cuando se habilite ese entorno.
