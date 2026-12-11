"""Rebuild reporting zones from the pinned OSM response, without network access.

Run with the API geo environment. The source license and retrieval metadata stay pinned.
"""

import json
from hashlib import sha256
from pathlib import Path

import h3
from shapely.geometry import Polygon, mapping, shape

folder = Path(__file__).resolve().parents[1] / "data/territory"
raw = (folder / "province.osm.json").read_bytes()
source = json.loads((folder / "province.source.json").read_bytes())
assert sha256(raw).hexdigest() == source["raw_sha256"]
record = json.loads(raw)[0]
assert record["osm_type"] == "relation" and record["osm_id"] == source["osm_relation"]
boundary = shape(record["geojson"])
assert boundary.is_valid
cells = set(h3.geo_to_cells(record["geojson"], 7))
cells.update(n for c in list(cells) for n in h3.grid_disk(c, 1))
features = []
for cell in sorted(cells):
    clipped = Polygon(
        [(lng, lat) for lat, lng in h3.cell_to_boundary(cell)]
    ).intersection(boundary)
    if clipped.is_empty or clipped.area < 1e-10:
        continue
    point = clipped.representative_point()
    features.append(
        {
            "type": "Feature",
            "id": cell,
            "properties": {
                "label": "Zona " + cell,
                "display_point": [point.x, point.y],
            },
            "geometry": mapping(clipped),
        }
    )
doc = {
    "type": "FeatureCollection",
    "metadata": {
        "h3_resolution": 7,
        "scope": "Santo Domingo de los Tsáchilas",
        "source": source,
        "notice": "Zonas aproximadas para reportes. No representan niveles de riesgo.",
    },
    "features": features,
}
(folder / "report-zones.geojson").write_bytes(
    (json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n").encode()
)
print(f"Reporting zones rebuilt: {len(features)}")
manifest = {
    name: sha256((folder / name).read_bytes()).hexdigest()
    for name in (
        "province.osm.json",
        "province.source.json",
        "province.geojson",
        "report-zones.geojson",
    )
}
(folder / "manifest.json").write_bytes((json.dumps(manifest, indent=2) + "\n").encode())
