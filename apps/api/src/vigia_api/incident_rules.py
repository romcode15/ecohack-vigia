"""Provisional incident communication policy, separate from model index rules."""

from datetime import timedelta

import h3

from .governance import ControlError
from .report_territory import reporting_cells
from .timeutil import canonical, instant, iso

VERSION = "incidents-1"
EFFECTS = {
    "active_overflow": ("Desbordamiento activo", 60),
    "road_closed": ("Vía totalmente cerrada", 360),
    "bridge_impassable": ("Puente sin paso", 1440),
}
RULES = {
    "version": VERSION,
    "provisional": True,
    "ttl_minutes": {key: value[1] for key, value in EFFECTS.items()},
    "neighbor_rings": 1,
    "update_pause_minutes": 15,
    "resolution_message_minutes": 15,
}
SOURCES = {"reporter_confirmation", "staff_observation", "official_document", "other_document"}
KINDS = {"incident", "incident_update", "incident_resolved"}


def evidence(value, now, previous=None):
    try:
        at = iso(instant(value["at"]))
    except (ValueError, TypeError, KeyError):
        raise ControlError("invalid_evidence_date") from None
    if at > now:
        raise ControlError("evidence_in_future")
    if value["source"] not in SOURCES:
        raise ControlError("invalid_evidence_source")
    clean = {
        "at": at,
        "source": value["source"],
        "reference": value["reference"].strip(),
        "notes": value["notes"].strip(),
    }
    if min(len(clean["reference"]), len(clean["notes"])) < 3:
        raise ControlError("evidence_basis_required")
    if previous and (
        at <= previous["at"]
        or (clean["reference"], clean["notes"]) == (previous["reference"], previous["notes"])
    ):
        raise ControlError("new_evidence_required", 409)
    return clean


def expiry(effect, at):
    return iso(instant(at) + timedelta(minutes=EFFECTS[effect][1]))


def zones(cell):
    if cell not in reporting_cells():
        raise ControlError("incident_zone_required", 409)
    return sorted(set(h3.grid_disk(cell, RULES["neighbor_rings"])).intersection(reporting_cells()))


def register(q):
    value = canonical(RULES)
    q(
        "INSERT INTO @incident_rule_versions VALUES(?,?) ON CONFLICT(version) DO NOTHING",
        (VERSION, value),
    )
    old = q(
        "SELECT parameters_json FROM @incident_rule_versions WHERE version=?", (VERSION,)
    ).fetchone()
    if old["parameters_json"] != value:
        raise ValueError("No se modifica una política de incidentes ya utilizada.")


def render(row, kind, now, deadline):
    effect = row["effect"]
    title = "Incidente resuelto" if kind == "incident_resolved" else EFFECTS[effect][0]
    text = f"{title}. Reporte ciudadano revisado por coordinación."
    if kind == "incident_resolved":
        text += " Coordinación registró la resolución; esto no garantiza seguridad."
    elif effect == "active_overflow":
        text += " Si hay una emergencia o personas en peligro, comunícate con el 911."
    return {
        "title": title,
        "text": text,
        "kind": kind,
        "effect": effect,
        "incident_id": row["incident_id"],
        "notice_revision": row["notice_revision"],
        "data_mode": row["data_mode"],
        "provenance": "citizen_report_reviewed_by_staff",
        "reference_time": now if kind == "incident_resolved" else row["evidence_at"],
        "evidence_at": row["evidence_at"],
        "reviewed_at": row["reviewed_at"],
        "created_at": now,
        "valid_until": deadline,
        "rule_version": VERSION,
        "hazard": None,
        "horizon_hours": None,
        "level": None,
        "run_id": None,
        "zone_label": "Zona aproximada de Santo Domingo de los Tsáchilas",
        "provisional": True,
        "coverage": "reported_area",
        "template_version": "incident-es-1",
        "template_review": "pending_external_review",
    }
