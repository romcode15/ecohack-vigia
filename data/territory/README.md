# Territorio de los reportes

## Referencias de las zonas preventivas

`prevention-zones.json` fija los números de las 78 celdas del río Damas; el orden de respuesta o de filtros no cambia esa identidad. `references/alluriquin.osm.json` conserva el nodo OSM 249420687, versión 12, y `references/alluriquin.json` su procedencia/hash/licencia. Es un punto de referencia de la localidad, no un centro oficial ni una dirección. La app calcula distancia aproximada en línea recta y orientación al centro aproximado de cada celda, sin consultar geocodificadores en tiempo de uso. [Detalles y comprobaciones](../../docs/project/milestones/consulta-zonas-v011.md).

## Zonas de reportes provinciales

La gestión admite reportes en toda la provincia de Santo Domingo de los Tsáchilas. Este alcance es independiente del piloto preventivo del Damas.

`province.osm.json` conserva la respuesta original de Nominatim para la relación OSM 113721, con geometría simplificada a 0.001 grados. `province.source.json` registra URL, fecha de recuperación, licencia ODbL-1.0 y hash. `province.geojson` permite revisar el límite con su procedencia. La referencia es aproximada y no sustituye cartografía legal de límites. [OpenStreetMap y licencia](https://www.openstreetmap.org/copyright).

`report-zones.geojson` contiene 732 celdas H3 r7 intersectadas con ese límite. Se incluyen vecinos de las celdas cuyos centros están dentro para cubrir el borde, y se recorta cada polígono a la provincia. `display_point` es un punto representativo dentro de cada polígono para dibujar símbolos; no es la ubicación exacta de un incidente. Las zonas no representan amenaza, susceptibilidad ni cobertura del motor.

Para reconstruir las zonas sin consultar internet, con el grupo geo instalado, ejecutar desde la raíz.

```powershell
uv run --project apps/api --group geo --locked --offline python scripts/build-report-territory.py
npm.cmd run mobile:sync
npm.cmd run validate:evidence
```

El script comprueba el hash del original y genera el manifiesto de los cuatro archivos. Una nueva descarga requiere un hito propio con fecha, revisión del límite, procedencia y comparación de zonas; no se debe sustituir silenciosamente la captura. Si una frontera cambia, hay que decidir explícitamente cómo conservar los reportes asociados a zonas anteriores.
