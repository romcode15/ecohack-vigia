"Versioned engineering policy. These values are provisional, not calibrated probabilities."

from datetime import timedelta

from .timeutil import canonical, instant

VERSION = "damas-alerts-1"
RULES = {
    "version": VERSION,
    "provisional": True,
    "design_version": "damas-operational-design-0.1",
    "high_enter": 70,
    "high_exit": 65,
    "moderate_enter": 35,
    "moderate_exit": 30,
    "cooldown_minutes": 60,
    "descent_cycles": 2,
    "descent_horizon_fraction": 1 / 36,
    "group": "mode/hazard/damas",
    "retention_days": 30,
    "episode_quiet_hours": 24,
    "notice": "Valores de diseño provisionales; no calibrados con incidentes independientes.",
}
RANK = {"unknown": -1, "low": 0, "moderate": 1, "high": 2}
HAZARDS = {"flood": "Inundación", "landslide": "Deslizamiento"}
LEVELS = {"low": "bajo", "moderate": "intermedio", "high": "alto", "unknown": "sin estimación"}


def register_rules(q):
    encoded = canonical(RULES)
    q(
        "INSERT INTO @alert_rule_versions VALUES(?,?) ON CONFLICT(version) DO NOTHING",
        (VERSION, encoded),
    )
    existing = q(
        "SELECT parameters_json FROM @alert_rule_versions WHERE version=?", (VERSION,)
    ).fetchone()
    if existing["parameters_json"] != encoded:
        raise ValueError("Una versión de reglas usada no se puede modificar.")


def transition(previous, sample, reference, horizon):
    """Only a newer meteorological reference counts as a new confirmation."""
    prior = previous or {}
    score = sample["index"]
    if sample["level"] == "unknown" or score is None:
        return {
            **sample,
            "stable": prior.get("stable", "unknown"),
            "down_count": 0,
            "down_since": None,
        }
    stable = prior.get("stable", "unknown")
    if score >= RULES["high_enter"] or (stable == "high" and score >= RULES["high_exit"]):
        target = "high"
    elif score >= RULES["moderate_enter"] or (
        stable in {"high", "moderate"} and score >= RULES["moderate_exit"]
    ):
        target = "moderate"
    else:
        target = "low"
    count, since = 0, None
    if RANK[target] < RANK[stable]:
        count = prior.get("down_count", 0) + 1 if prior.get("down_target") == target else 1
        since = prior.get("down_since") if count > 1 else reference
        elapsed = instant(reference) - instant(since)
        if count < RULES["descent_cycles"] or elapsed < timedelta(hours=horizon / 36):
            target_stable = stable
        else:
            target_stable = target
    else:
        target_stable = target
    return {
        **sample,
        "stable": target_stable,
        "down_count": count,
        "down_since": since,
        "down_target": target,
    }


def render(kind, hazard, horizon, level, partial):
    title = {
        "priority": "Aviso prioritario",
        "preventive": "Aviso preventivo",
        "decrease": "Actualización de condiciones",
    }[kind]
    text = (
        f"{title}: {HAZARDS[hazard]} · sector del río Damas · próximas {horizon} h. "
        f"Nivel estimado {LEVELS[level]}."
    )
    if kind == "decrease":
        text += " Las condiciones estimadas bajaron; esto no confirma que el peligro haya pasado."
    text += " Estimación del sistema. Parámetros provisionales."
    if partial:
        text += " Estimación parcial de las zonas seguidas."
    # Emergency wording remains a draft until the F6 review; no external sending in F3.
    if kind == "priority":
        text += " Si hay una emergencia o personas en peligro, comunícate con el 911."
    return {
        "title": title,
        "text": text,
        "template_version": "model-es-1",
        "template_review": "pending_external_review",
    }
