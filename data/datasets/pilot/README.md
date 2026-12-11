# Dataset compartido del piloto Vigía

Primera publicación: 9 de diciembre de 2026. Este conjunto versiona resultados exploratorios del Damas y lluvia de modelo, con fuentes públicas y parámetros provisionales. **No contiene incidentes verificados, reportes ciudadanos privados ni demostraciones sintéticas. No acredita precisión predictiva.**

## Contenido inicial

- 9 ejecuciones conservadas como procedencia, agrupadas en **5 muestras distintas**: 4 referencias del 9 de diciembre y el caso descriptivo del 10 de marzo de 2025.
- **4 ejecuciones repetidas** no añaden filas de observaciones. Tampoco las cinco muestras se consideran episodios independientes de validación.
- `risk-cells.jsonl`: 1560 filas (5 muestras × 78 celdas × 4 combinaciones). Cada línea es un objeto JSON.
- `model-rainfall.jsonl`: 80 filas por entrada/cuadrícula efectiva/ventana; no se duplica una cuadrícula como medición distinta por cada hexágono.
- `contributions/`: un registro por ejecución con rutas y hashes de todos los originales, diseño, trazas y capas.
- `index.json`: conteos, agrupamiento, huellas de tablas, fuentes y versión del contenido.

Los números iniciales se actualizarán al incorporar aportes; los conteos vigentes están en `index.json`. Los originales y resultados se conservan en sus rutas `data/evidence/`, sin copiarlos otra vez dentro del dataset. Los rásteres grandes se preparan con el procedimiento H03/H04B: este paquete permite reconstruir las tablas sin base de datos, pero no incluye todos los píxeles para recalcular el terreno desde cero.

## Interpretación de las filas

| Archivo | Identidad de fila | Campos principales |
| --- | --- | --- |
| `risk-cells.jsonl` | `sample_id`, `cell_id`, `hazard`, `horizon_hours` | Índice 0–100, nivel, calidad/cobertura, referencia, vigencia, versión de modelo y hash del diseño |
| `model-rainfall.jsonl` | `inputs_sha256`, `model_grid`, `window` | Lámina en mm, calidad y muestras faltantes, referencia, modelo, emisión conocida o `null`, ejecución archivada si aplica |

`sample_id` combina entradas, diseño, terreno y contenido de las capas. Se excluyen solamente IDs y horas de ejecución para identificar repeticiones. Los diferentes resultados con las mismas entradas quedan separados: eso puede señalar un cambio o una discrepancia, no una observación meteorológica nueva. `runs` mantiene todos los identificadores originales.

`null` significa dato ausente; no se sustituye por cero. El índice no es probabilidad ni etiqueta de incidente. Cada celda conserva la calidad de su territorio evaluable. Los originales no acreditan disponibilidad en tiempo real en su referencia: `availability_at_reference` sigue `unverified`. No se conoce la versión exacta de código de las ejecuciones antiguas; `original_code_version` queda `null` en lugar de atribuirles el commit de publicación.

El caso histórico usa el catálogo y protocolo congelados de H05. Su formato antiguo no contiene `source_capture_sha256`: se documenta como `frozen_case_catalog_legacy_inputs_no_capture_hash`, sin inventar ese vínculo. Solo se admite esa excepción para el caso fijado en el catálogo. Los cálculos actuales requieren el hash de captura.

## Comprobar o regenerar

Desde la raíz, después de instalar las dependencias del proyecto:

```powershell
npm.cmd run dataset:check
npm.cmd run dataset:build
npm.cmd run test:dataset
```

No hacen falta PostgreSQL, credenciales ni nuevas descargas para construir estas tablas. `check` verifica contrato, hashes, originales completos, deduplicación y tablas actualizadas. `build` regenera tablas e índice de forma determinista; no toca los originales. No se editan las tablas a mano.

## Aportar datos desde otro equipo

1. Actualizar la rama de trabajo con `dev`. Ejecutar el motor local para obtener una captura y una ejecución completas. Revisar que las fuentes sean públicas; no incluir reportes, bases, credenciales ni pruebas ficticias.
2. Registrar explícitamente los dos identificadores reales. Ejemplo idempotente con una captura que ya existe:

```powershell
npm.cmd run dataset:add -- --run 20261209T152139915722Z --capture data/evidence/basin-weather/20261209T152129904199Z
```

El comando verifica todos los aportes y regenera automáticamente el dataset local. Repetir el mismo aporte no duplica filas. Una reconstrucción idéntica conserva su ejecución como procedencia. Si faltan originales o hay hashes incorrectos, se rechaza antes de escribir el aporte. Para un nuevo caso histórico con protocolo, usar `--protocol data/validation/ARCHIVO.json`; no se aceptan entradas antiguas sin vínculo fuera del caso congelado.

3. Añadir a Git **la carpeta de ejecución indicada**, **la captura completa**, el aporte generado y las tablas/índice. Los `batch-*.json` nuevos están ignorados por defecto: incluirlos de forma explícita con `git add -f -- data/evidence/basin-weather/ID_CAPTURA/batch-*.json` o una excepción acotada en `.gitignore`. Para históricos, incluir los originales `past-*.json`/`future-*.json`. No usar `git add -f data/`.
4. Comprobar después de preparar el commit:

```powershell
npm.cmd run dataset:check -- --tracked
```

`--tracked` comprueba que todas las fuentes referenciadas estén en el índice de Git; detecta el caso «funciona en mi computadora porque el original está ignorado». Revisar `git diff --cached --stat`, hacer commit y abrir PR a `dev`.

5. Si dos compañeros aportan a la vez, conservar ambos archivos distintos de `contributions/`, actualizar con `dev` y ejecutar `dataset:build` para resolver los archivos derivados. Volver a comprobar; no elegir a mano una de las dos tablas y perder el otro aporte.

GitHub Actions comprueba automáticamente pruebas y dataset en los PR hacia `dev` y al actualizar `dev`. No obtiene archivos que sigan solo en el disco de un compañero, no publica datos nuevos por su cuenta ni escribe commits con un bot. Un fallo de comprobación debe corregirse antes de integrar. Las acciones siguen los ejemplos de [checkout](https://github.com/actions/checkout) y [setup-node](https://github.com/actions/setup-node).

## Relación con la base local

El [export PostgreSQL de H09](../../../docs/data/dataset-local.md) sigue disponible para análisis privados y declaraciones ciudadanas. Este dataset Git es una selección pública pequeña para compartir y reproducir el piloto. Git no reemplaza la base de la aplicación ni su almacén completo. Antes de ampliar mucho el volumen habrá que definir almacenamiento de artefactos y retención; no incluir cada ejecución horaria indefinidamente.
