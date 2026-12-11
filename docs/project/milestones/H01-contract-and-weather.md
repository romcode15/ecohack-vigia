# H01 · Contrato y acceso inicial a fuentes

Estado: base de integración comprobada; análisis territorial abierto. Consolidado el 6 de diciembre de 2026.

## Resultado

- Contrato GeoJSON v0.1.0 inicial, ampliado de forma opcional en H02 a v0.1.1.
- Cuatro ejemplos sintéticos con geometrías H3 de referencia y seis estados visuales.
- Validador JSON Schema más comprobaciones de H3, tiempo, procedencia y calidad.
- API local de solo lectura con parámetros restringidos.
- Acumulación horaria sin transformar datos faltantes en cero.
- Solicitudes reales y respuestas crudas de Open-Meteo guardadas, con URL y hashes.

## Evidencia

La [captura meteorológica](../../../data/evidence/open-meteo/2026-12-06T22-40-41-364Z/summary.json) contiene tres productos consultados: pronóstico actual, ejecución de pronóstico archivada y serie histórica de pronósticos para lluvia antecedente. El [análisis de candidatos](../../data/pilot-screening.md) registra sus límites y los episodios por revisar.

La consulta se hizo en un ancla aproximada de Alluriquín. La cuadrícula devuelta por el modelo está a unos 9,8 km de la coordenada solicitada. Esto demuestra acceso y tratamiento temporal; no demuestra cobertura ni precisión de la cuenca. No son observaciones de una estación.

## Cómo reproducir la comprobación guardada

Desde la raíz:

```powershell
npm.cmd run validate
npm.cmd test
npm.cmd run validate:evidence
```

`data:probe` realiza nuevas solicitudes y necesita internet. No es necesario repetirlas para verificar los hashes y ventanas de la captura conservada.

## Límites y continuidad

Al cerrar H01 no se había descargado ni procesado el DEM. [H04A](H04A-api-and-ingestion.md) incorporó después su acceso y lectura exploratoria. Siguen sin verificarse límite de cuenca, punto de salida, HAND, red de drenaje e inventario histórico. Los episodios de `data/validation/episodes.screening.json` son candidatos y no fijan aún ajuste/prueba.

El siguiente trabajo de datos es confirmar y delimitar una cuenca completa. Antes de generar resultados de índice debe completarse y registrarse el protocolo de evaluación. Front ya puede trabajar con los ejemplos de H02.
