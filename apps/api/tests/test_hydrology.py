import pytest

# The regular API remains installable without the optional terrain stack.
pytest.importorskip("pyflwdir", exc_type=ModuleNotFoundError)

import numpy as np
import pyflwdir
from affine import Affine
from shapely.geometry import LineString, box

from vigia_api.hydrology import (
    NODATA,
    connected_hand,
    quality_checks,
    snap_to_tributary,
    trace_tributary,
)
from vigia_api.terrain_build import domain_check


def way(identifier, nodes, name=""):
    return {
        "type": "way",
        "id": identifier,
        "nodes": nodes,
        "tags": {"name": name},
        "geometry": [{"lon": n / 1000, "lat": 0.0} for n in nodes],
    }


def test_trace_uses_unnamed_lower_reach_and_rejects_a_fork():
    ways = [way(1, [10, 11], "Las Damas"), way(2, [11, 12]), way(3, [13, 12, 14], "Toachi")]
    assert trace_tributary({"elements": ways})["junction_node_id"] == 12
    with pytest.raises(ValueError, match="ambigua"):
        trace_tributary({"elements": [*ways, way(4, [11, 15])]})


def test_receiver_cannot_win_snap_by_having_more_upstream_area():
    grid = Affine(1, 0, 0, 0, -1, 10)
    area = np.zeros((10, 10))
    area[4, 5] = 5
    area[4, 7] = 500
    trib = LineString([(0.5, 5.5), (7.5, 5.5)])
    receiver = LineString([(7.5, 0), (7.5, 10)])
    params = {
        "upstream_section_distance_m": 2,
        "snap_radius_m": 3,
        "maximum_distance_to_tributary_m": 1,
        "minimum_distance_to_receiver_m": 2,
        "minimum_upstream_area_km2": 1,
    }
    idx, snap = snap_to_tributary(area, grid, trib, receiver, params)
    assert idx == 45 and snap["upstream_area_km2"] == 5


def test_hand_uses_the_downstream_branch_and_rejects_an_unmarked_sink():
    # Left column flows south. The nearest mapped channel is east on a different branch.
    d8 = np.array([[4, 4, 247], [4, 4, 247], [0, 0, 247]], dtype="uint8")
    flow = pyflwdir.from_array(d8, ftype="d8")
    dem = np.array([[11, 9, 0], [6, 8, 0], [3, 4, 0]], dtype="float32")
    basin = d8 != 247
    drain = np.array([[0, 1, 0], [0, 1, 0], [1, 1, 0]], dtype=bool)
    hand = connected_hand(flow, dem, basin, drain)
    assert hand[0, 0] == 8
    assert (hand[drain] == 0).all()
    assert (hand[~basin] == NODATA).all()
    drain[2, 0] = False
    with pytest.raises(ValueError, match="ruta de flujo"):
        connected_hand(flow, dem, basin, drain)


def test_stability_requires_completeness_even_when_polygons_are_identical():
    mask = np.zeros((5, 5), dtype=bool)
    mask[1:4, 2] = True
    dem = np.ones((5, 5))
    area = np.zeros_like(dem)
    area[3, 2] = 0.0027
    grid = Affine(30, 0, 0, 0, -30, 150)
    qc = quality_checks(mask, dem, grid, 17, area)
    assert qc["domain_complete_check_passed"]
    assert qc["area_balance_relative_error"] < 1e-10
    first = {
        "id": "A",
        "quality": qc,
        "polygon": box(0, 0, 30, 90),
        "snap": {"selected_xy": [0, 0]},
    }
    dem[2, 3] = NODATA
    second = {**first, "id": "B", "quality": quality_checks(mask, dem, grid, 17, area)}
    checks = {"maximum_area_balance_relative_error": 1e-8, "minimum_domain_stability_iou": 0.99}
    comparison = domain_check(first, second, {"quality_checks": checks})
    assert comparison["area_iou"] == 1
    assert not comparison["passed"]
