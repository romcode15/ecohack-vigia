# Datos que se conservarán en el repositorio

El repositorio conservará el código, los contratos, los parámetros, los ejemplos sintéticos y la evidencia pequeña necesaria para comprobar el piloto. Los manifiestos identificarán las fuentes, versiones, fechas y hashes de las entradas.

| Conjunto | Tratamiento |
| --- | --- |
| Teselas originales Copernicus y derivados completos de trabajo | Se mantendrán en `data/terrain/raw/` y `data/terrain/derived/`, excluidos de Git. La sonda de terreno permitirá descargarlas y verificar sus hashes. |
| Recortes pequeños de D8, área aportante, elevación, pendiente, cauces y HAND | Se conservarán en las carpetas de evidencia del piloto utilizadas por las pruebas. |
| Capturas meteorológicas de referencia | Se versionarán sus bytes originales junto con la procedencia. Las excepciones de `.gitignore` identificarán las carpetas seleccionadas. |
| Capturas nuevas durante las pruebas de operación | Sus respuestas crudas permanecerán locales hasta seleccionar un caso reproducible y documentar su incorporación. |
| Dataset público compartido | `data/datasets/pilot/` agrupa ejecuciones completas, conserva fuentes seleccionadas y genera tablas sin duplicar repeticiones. Se actualiza con `dataset:add`; `dataset:check -- --tracked` comprueba que las fuentes se incluyan en Git. No contiene declaraciones privadas. |
| Bases SQLite, dependencias, archivos de configuración privada y exportaciones | Permanecerán locales conforme a `.gitignore`. |
| `entregas/` | Se conservará como área local de preparación. El historial del repositorio representará las publicaciones por hitos. |

Una nueva consulta meteorológica puede devolver valores o metadatos distintos, incluso para un periodo anterior. La URL y el hash permitirán identificar una captura; para reproducir sus bytes también se necesitará conservar el original. Cualquier nueva captura usará su propio identificador y fecha de recuperación.

## Auditoría del 8 de diciembre de 2026

Se recuperaron de la base SQLite local cuatro respuestas públicas de Open-Meteo. Las tres de H01 coinciden con sus hashes en `summary.json` y la captura operativa coincide con su `capture.json`. Se incorporaron esos cuatro archivos al repositorio. El resto de la base contiene estado local y permanece excluido.

La revisión detectó **16 originales ausentes** en las capturas por cuenca del 7 y 8 de diciembre y en el caso de marzo de 2025. Los archivos de entradas procesadas y resultados están presentes, pero la reconstrucción desde los originales queda pendiente de recuperarlos. Cada ruta y hash esperado se registró en [source-availability.json](../../data/evidence/source-availability.json).

La suite geográfica obtuvo **67 pruebas aprobadas y tres fallos** por estos archivos ausentes. Las pruebas afectadas son la reconstrucción de lluvia por cuenca, la reconstrucción del caso histórico y la repetición del cálculo desde las fuentes. Se conservaron sus comprobaciones. Una futura recuperación deberá verificar los hashes antes de devolver estos casos a estado reproducible.

## Recaptura del 8 de diciembre de 2026

Se repitieron las consultas de Open-Meteo en carpetas nuevas. Se conservaron **12 respuestas originales nuevas** con sus URLs, fechas de recuperación y hashes, cuatro para la cuenca y ocho para el caso histórico. El [catálogo de referencias reproducibles](../../data/pilot/reproducible-inputs.json) identifica las dos capturas y las dos ejecuciones del motor que usarán las pruebas. Los identificadores comienzan por `20261209` porque registran UTC; la descarga ocurrió la noche del 8 en Ecuador.

Los 16 originales de la auditoría anterior siguen ausentes. Sus manifiestos y resultados se mantienen como registro de esa limitación. Las nuevas descargas permiten volver a comprobar el cálculo desde las fuentes conservadas, sin atribuirles los hashes ni las fechas de las capturas perdidas.

El caso histórico conserva el diseño original, incluida su hora de vigencia, mediante una ruta y un hash congelados en `damas-case-v2.json`. Las modificaciones posteriores del diseño operativo no cambian sus parámetros de comparación. El manifiesto de cada nueva ejecución registra el hash del diseño que realmente utilizó.

Con las nuevas referencias, la suite geográfica obtuvo **70 pruebas aprobadas**. La reproducción del caso histórico sin descargas reprodujo sus entradas y comparación. Siguen existiendo cero incidentes admisibles para calcular aciertos; estas pruebas comprueban reproducibilidad, no capacidad predictiva. [Procedimiento y traspaso del hito](../project/milestones/H05B-recaptura-reproducible.md).

Para verificar las capturas recuperadas y la conexión del front:

```powershell
npm.cmd run validate:evidence
npm.cmd test
npm.cmd run test:mobile-network
npm.cmd run mobile:typecheck
```

Las pruebas de red cubren un servidor silencioso, un cuerpo JSON que se detiene, la cancelación de la consulta y una respuesta JSON corrupta. Las peticiones tienen un límite de cinco segundos que incluye la lectura del cuerpo, dentro de los veinte segundos de la consulta completa. Un JSON corrupto conserva su error para revisión.

`validate:evidence` comprueba también las 12 respuestas nuevas, las entradas procesadas, los archivos de las cuatro capas de cada ejecución y el diseño histórico congelado. Un archivo ausente o con hash distinto hace fallar el comando.
