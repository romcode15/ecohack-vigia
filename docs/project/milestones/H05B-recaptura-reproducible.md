# H05B · Recaptura y reconstrucción reproducible

Fecha local del hito, 8 de diciembre de 2026. Se repitieron las consultas meteorológicas que permitían reconstruir el piloto del Damas y el caso histórico. Cada descarga quedó en una carpeta nueva con respuestas originales, URL, hora de recuperación y SHA-256. Los identificadores usan UTC y por eso llevan fecha del 9 de diciembre.

## Motivo y alcance

La auditoría anterior encontró 16 originales ausentes. Se conservaron sus manifiestos y resultados. Esta intervención descargó 12 respuestas nuevas, cuatro para una captura actual de la cuenca y ocho para repetir el caso histórico de marzo de 2025. No se recuperaron los bytes de los 16 archivos anteriores ni se reemplazaron sus rutas.

El terreno del piloto sigue siendo el mismo. Se reutilizan sus recortes de evidencia, con 78 hexágonos, 29 tramos y aproximadamente 49,29 km². Las cuatro celdas meteorológicas son celdas del modelo, no estaciones locales.

## Archivos de referencia

El [catálogo reproducible](../../../data/pilot/reproducible-inputs.json) es la entrada para localizar los archivos utilizados por las pruebas.

| Componente | Captura | Ejecución del motor |
| --- | --- | --- |
| Cuenca | `data/evidence/basin-weather/20261209T010843086422Z` | `20261209T011036980836Z` |
| Caso histórico | `data/evidence/historical-case/20261209T010946854118Z` | `20261209T011300048329Z` |

Cada ejecución está en `data/evidence/preventive/` e incluye cuatro capas, cuatro trazas, el diseño utilizado y un manifiesto. El hash del diseño del manifiesto se obtiene del archivo guardado en esa ejecución, también cuando se utiliza un diseño histórico distinto del actual.

El [protocolo histórico v2](../../../data/validation/damas-case-v2.json) fija por ruta y hash el diseño que se utilizó originalmente en el estudio de caso. Conserva una hora de vigencia para su comparación de superficie y duración, aunque el diseño actual de la app cambie después. No se ajustaron pesos ni umbrales a los nuevos resultados.

## Cómo comprobarlo

Con Node y el entorno Python geográfico instalados según el README de la API, ejecutar desde la raíz del repositorio.

```powershell
npm.cmd run validate:evidence
npm.cmd run api:test:geo
npm.cmd run api:lint
```

`validate:evidence` verifica hashes de los originales, las entradas, las cuatro capas y trazas por ejecución, y el diseño histórico congelado. La suite geográfica repite el cálculo de ventanas, máscaras, índices y comparación con lluvia sola. Exige cuatro capas para evitar que una carpeta vacía pase las comprobaciones.

Para repetir las ejecuciones sin descargar otra vez la lluvia, usar las referencias anteriores.

```powershell
npm.cmd run api:weather:basin -- --replay data/evidence/basin-weather/20261209T010843086422Z
npm.cmd run api:index:build
npm.cmd run api:case -- --replay data/evidence/historical-case/20261209T010946854118Z
```

Los dos últimos comandos crean nuevas ejecuciones fechadas. Sus horas de generación pueden cambiar; los factores, índices y máscaras deben coincidir con la referencia correspondiente. El caso histórico compara también sus entradas y su resumen contra los guardados.

Para obtener datos recientes en otro momento, ejecutar `npm.cmd run api:weather:basin` sin `--replay`. Esa descarga tendrá su propia carpeta. Se deberá revisar su integridad antes de seleccionarla como nueva referencia, actualizar el catálogo y documentar el cambio. Las excepciones de `.gitignore` conservan únicamente los originales seleccionados para el repositorio.

## Resultado y límites

La suite geográfica terminó con **70 pruebas aprobadas**, sin excluir las tres reconstrucciones antes fallidas. Ruff y la verificación de integridad terminaron correctamente. La reproducción histórica sin descargas conservó las entradas y el resumen de comparación.

La suite pasó también sobre una copia de los archivos preparados para Git, usando las dependencias del entorno local y sin sus datos ignorados. Se comprobó por separado que el verificador de integridad falla cuando falta una respuesta original y vuelve a pasar al restaurarla.

El caso histórico conserva cero incidentes admisibles para medir aciertos o anticipación. No demuestra equivalencia con resultados oficiales ni rendimiento predictivo. Los índices mantienen parámetros provisionales y el modo de reconstrucción; estas ejecuciones no se publican automáticamente como avisos operativos.

## Ruta para continuar

1. Comprobar estas referencias al clonar el repositorio, antes de modificar fórmulas o fuentes.
2. Mantener separadas las capturas actuales, los casos históricos congelados y los datos de demostración.
3. Buscar incidentes con ubicación y fecha suficientes para una evaluación independiente. Registrar el protocolo antes de ajustar o evaluar el motor.
