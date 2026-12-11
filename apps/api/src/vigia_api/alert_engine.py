"Durable evaluation of published, hash-verified operational runs; no LLM or provider."

from datetime import timedelta

from .alert_repository import AlertRepository, eligible, new_id
from .alert_rules import RANK, RULES, VERSION, register_rules, render, transition
from .contracts import validate_risk_cells
from .storage_errors import StorageUnavailable
from .timeutil import canonical, instant, iso, load_json, utc_now


def evaluate(store, run, documents, now, *, data_mode="real"):
    "Private worker entry. Demonstration is accepted only as a separate test namespace."
    repo = AlertRepository(store)
    now = iso(now) if not isinstance(now, str) else iso(instant(now))
    if data_mode not in {"real", "demonstration"}:
        raise ValueError("Modo no admitido.")
    if len(documents) != 4:
        raise ValueError("Se requieren cuatro capas.")
    expected = {(h, t) for h in ("flood", "landslide") for t in (6, 24)}
    actual, references, limits = set(), set(), set()
    for doc in documents:
        validate_risk_cells(doc, as_of=instant(now) if data_mode == "real" else None)
        m = doc["metadata"]
        mode = "operational" if data_mode == "real" else "demo"
        if (
            m["execution_mode"] != mode
            or m["run_id"] != f"{run}-{m['hazard']}-{m['horizon_hours']}h"
        ):
            raise ValueError("No mezclar modos ni ejecuciones.")
        if data_mode == "real" and (
            m["schema_version"] != "0.1.3"
            or m.get("operational_context", {}).get("policy_version") != "live-hourly-v1"
            or m["parameters"]["version"] != RULES["design_version"]
            or instant(m["generated_at"]) > instant(now)
        ):
            raise ValueError("Diseño no admitido o generación futura.")
        actual.add((m["hazard"], m["horizon_hours"]))
        references.add(m["reference_time"])
        limits.add(
            m.get("operational_context", {}).get("valid_until")
            or max(p["properties"]["valid_until"] or "" for p in doc["features"])
        )
    if actual != expected or len(references) != 1 or len(limits) != 1:
        raise ValueError("Capas incompletas o periodos inconsistentes.")
    reference, until = references.pop(), limits.pop()
    if not reference <= now < until:
        raise ValueError("La publicación no está vigente.")
    with repo.control.transaction() as q:
        if repo.control.pg:
            q("SELECT pg_advisory_xact_lock(hashtext('vigia:alert-engine'))")
        register_rules(q)
        job = q("SELECT * FROM @alert_jobs WHERE run_id=?", (run,)).fetchone()
        if job is None or job["rule_version"] != VERSION:
            raise ValueError("Se requiere trabajo durable con reglas conocidas.")
        if job["status"] != "pending":
            return {"run": run, "status": job["status"], "events": 0}
        if job["reference_time"] != reference or job["valid_until"] != until:
            raise ValueError("La capa no corresponde al trabajo publicado.")
        repo.cleanup(q, now)
        latest = q(
            (
                "SELECT reference_time FROM @alert_states WHERE data_mode=? ORDER BY "
                "reference_time DESC LIMIT 1"
            ),
            (data_mode,),
        ).fetchone()
        if latest and latest["reference_time"] >= reference:
            q("UPDATE @alert_jobs SET status='superseded' WHERE run_id=?", (run,))
            return {"run": run, "status": "superseded", "events": 0}
        changes = {}
        for doc in documents:
            m = doc["metadata"]
            hazard, horizon = m["hazard"], m["horizon_hours"]
            current_ids = {f["id"] for f in doc["features"]}
            previous_rows = q(
                "SELECT * FROM @alert_states WHERE data_mode=? AND hazard=? AND horizon=?",
                (data_mode, hazard, horizon),
            ).fetchall()
            previous = {r["cell_id"]: load_json(r["state_json"]) for r in previous_rows}
            # A vanished cell is unavailable, never a drop to low.
            features = [(f["id"], f["properties"]) for f in doc["features"]]
            features.extend(
                (
                    r["cell_id"],
                    {
                        "subscription_cell": r["subscription_cell"],
                        "index": None,
                        "level": "unknown",
                        "quality": {"status": "unavailable", "reason_codes": ["missing_cell"]},
                    },
                )
                for r in previous_rows
                if r["cell_id"] not in current_ids
            )
            for cell, p in features:
                sample = {
                    "index": p["index"],
                    "level": p["level"],
                    "quality": p["quality"],
                    "zone": p["subscription_cell"],
                }
                old = previous.get(cell)
                state = transition(old, sample, reference, horizon)
                q(
                    (
                        "INSERT INTO @alert_states VALUES(?,?,?,?,?,?,?,?,?) ON "
                        "CONFLICT(data_mode,hazard,horizon,cell_id) DO UPDATE SET "
                        "subscription_cell=excluded.subscription_cell,reference_time=excluded.reference_time,valid_until=excluded.valid_until,run_id=excluded.run_id,state_json=excluded.state_json"
                    ),
                    (
                        data_mode,
                        hazard,
                        horizon,
                        cell,
                        p["subscription_cell"],
                        reference,
                        until,
                        run,
                        canonical(state),
                    ),
                )
                if state["level"] == "unknown":
                    continue
                before = old.get("stable", "unknown") if old else "unknown"
                after = state["stable"]
                if RANK[after] > RANK[before] and (
                    after == "high" or (horizon == 24 and after == "moderate")
                ):
                    kind = "priority" if horizon == 6 else "preventive"
                elif before == "high" and after in {"low", "moderate"}:
                    kind = "decrease"
                else:
                    continue
                changes.setdefault((hazard, horizon, kind, after), set()).add(
                    p["subscription_cell"]
                )
        total = 0
        selected = set()
        # Priority wins over a preventive from the same hazard/run for each installation.
        ordered = sorted(
            changes, key=lambda k: (k[2] != "priority", k[2] == "decrease", -RANK[k[3]])
        )
        for hazard, horizon, kind, level in ordered:
            zones = changes[hazard, horizon, kind, level]
            if kind == "decrease":
                zones = {
                    z
                    for z in zones
                    if all(
                        (s := load_json(r["state_json"]))["level"] != "unknown"
                        and s["stable"] != "high"
                        for r in q(
                            (
                                "SELECT state_json FROM @alert_states WHERE data_mode=? "
                                + "AND hazard=? AND "
                                "horizon=? AND subscription_cell=?"
                            ),
                            (data_mode, hazard, horizon, z),
                        ).fetchall()
                    )
                }
            if not zones:
                continue
            episode = q(
                ("SELECT * FROM @alert_episodes WHERE data_mode=? AND hazard=? AND status='open'"),
                (data_mode, hazard),
            ).fetchone()
            if not episode:
                episode_id = new_id("ep")
                q(
                    "INSERT INTO @alert_episodes(episode_id,data_mode,hazard,created_at,version,"
                    "last_event_at,status,quiet_since) VALUES(?,?,?,?,?,?,?,?)",
                    (episode_id, data_mode, hazard, now, 0, None, "open", None),
                )
                episode = {"episode_id": episode_id, "version": 0}
            version = episode["version"] + 1
            event_id = new_id("evt")
            partial = True  # The Damas footprint never covers a complete coarse provincial zone.
            payload = {
                **render(kind, hazard, horizon, level, partial),
                "hazard": hazard,
                "horizon_hours": horizon,
                "level": level,
                "kind": kind,
                "data_mode": data_mode,
                "zone_label": "Sector del río Damas",
                "reference_time": reference,
                "created_at": now,
                "valid_until": until,
                "run_id": run,
                "rule_version": VERSION,
                "provisional": True,
                "coverage": "partial",
                "provenance": "system_estimate",
                "path": "/alerts?event=" + event_id,
            }
            q(
                "INSERT INTO @alert_events VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                (
                    event_id,
                    episode["episode_id"],
                    version,
                    run,
                    kind,
                    horizon,
                    level,
                    data_mode,
                    now,
                    until,
                    canonical(payload),
                ),
            )
            candidates = q(
                ("SELECT installation_id FROM @installations WHERE expires_at>? AND created_at<=?"),
                (now, reference),
            ).fetchall()
            for install in candidates:
                key = install["installation_id"]
                if (key, hazard) in selected or data_mode != "real":
                    continue  # Demonstration has no public recipients or delivery jobs.
                subscribed = {
                    r["cell_id"]
                    for r in q(
                        (
                            "SELECT cell_id FROM @installation_subscriptions "
                            + "WHERE installation_id=? AND "
                            "subscribed_at<=?"
                        ),
                        (key, reference),
                    ).fetchall()
                }
                matching = eligible(
                    q,
                    key,
                    {"kind": kind, "horizon": horizon, "level": level, "valid_until": until},
                    now,
                    zones.intersection(subscribed),
                )
                if not matching:
                    continue
                previous_event = q(
                    (
                        "SELECT e.* FROM @alert_events e JOIN @alert_recipients r USING(event_id) "
                        "WHERE e.episode_id=? AND r.installation_id=? "
                        + "ORDER BY e.version DESC LIMIT 1"
                    ),
                    (episode["episode_id"], key),
                ).fetchone()
                if kind == "decrease":
                    original = q(
                        (
                            "SELECT e.*,r.zones_json FROM @alert_events e JOIN @alert_recipients r "
                            "USING(event_id) WHERE e.episode_id=? AND e.horizon=? "
                            + "AND e.level='high' AND "
                            "r.installation_id=? ORDER BY e.version DESC LIMIT 1"
                        ),
                        (episode["episode_id"], horizon, key),
                    ).fetchone()
                    if not original or original["valid_until"] <= now:
                        continue
                    matching = sorted(set(matching).intersection(load_json(original["zones_json"])))
                    if not matching:
                        continue
                elif previous_event:
                    escalation = kind == "priority" or RANK[level] > RANK[previous_event["level"]]
                    if not escalation and instant(now) - instant(
                        previous_event["created_at"]
                    ) < timedelta(minutes=RULES["cooldown_minutes"]):
                        continue
                q(
                    "INSERT INTO @alert_recipients VALUES(?,?,?)",
                    (event_id, key, canonical(matching)),
                )
                # Test transport only. No Android/web provider is silently selected.
                q(
                    (
                        "INSERT INTO "
                        "@notification_outbox(job_id,event_id,installation_id,status,not_before) "
                        "VALUES(?,?,?,'pending',?)"
                    ),
                    (new_id("out"), event_id, key, now),
                )
                selected.add((key, hazard))
            q(
                "UPDATE @alert_episodes SET version=?,last_event_at=? WHERE episode_id=?",
                (version, now, episode["episode_id"]),
            )
            total += 1
        for hazard in ("flood", "landslide"):
            episode = q(
                ("SELECT * FROM @alert_episodes WHERE data_mode=? AND hazard=? AND status='open'"),
                (data_mode, hazard),
            ).fetchone()
            if episode:
                samples = [
                    load_json(r["state_json"])
                    for r in q(
                        "SELECT state_json FROM @alert_states WHERE data_mode=? AND hazard=?",
                        (data_mode, hazard),
                    ).fetchall()
                ]
                quiet = samples and all(
                    s["level"] == "low" and s["stable"] == "low" for s in samples
                )
                since = (episode["quiet_since"] or reference) if quiet else None
                closed = quiet and instant(reference) - instant(since) >= timedelta(
                    hours=RULES["episode_quiet_hours"]
                )
                q(
                    "UPDATE @alert_episodes SET quiet_since=?,status=? WHERE episode_id=?",
                    (since, "closed" if closed else "open", episode["episode_id"]),
                )
        q("UPDATE @alert_jobs SET status='evaluated',diagnostic=NULL WHERE run_id=?", (run,))
        return {"run": run, "status": "evaluated", "events": total}


def reconcile(store, *, clock=utc_now, limit=24):
    "Queued in the publication transaction; safe to rerun after any worker crash."
    from .publication import read_layer

    repo, results = AlertRepository(store), []
    now = iso(clock())
    with repo.control.transaction() as q:
        if repo.control.pg:
            # Backfill the current pointer after upgrading an F1/F2 database.
            current = q(
                "SELECT r.run_id,r.reference_time,MIN(o.valid_until) AS valid_until "
                "FROM @latest_publication p JOIN @engine_runs r USING(run_id) "
                "JOIN @run_outputs o USING(run_id) WHERE r.execution_mode='operational' "
                "AND r.status='validated' GROUP BY r.run_id,r.reference_time HAVING count(*)=4"
            ).fetchone()
            if current:
                from .alert_repository import enqueue

                enqueue(
                    q,
                    current["run_id"],
                    iso(current["reference_time"]),
                    iso(current["valid_until"]),
                    now,
                )
        jobs = q(
            (
                "SELECT * FROM @alert_jobs WHERE status='pending' ORDER BY "
                "reference_time,run_id LIMIT ?"
            ),
            (limit,),
        ).fetchall()
    for job in jobs:
        if job["valid_until"] <= now:
            with repo.control.transaction() as q:
                q(
                    (
                        "UPDATE @alert_jobs SET "
                        "status='expired',diagnostic='expired_before_evaluation' "
                        + "WHERE run_id=? AND "
                        "status='pending'"
                    ),
                    (job["run_id"],),
                )
            results.append({"run": job["run_id"], "status": "expired"})
            continue
        try:
            docs = []
            for hazard in ("flood", "landslide"):
                for horizon in (6, 24):
                    raw = read_layer(
                        store,
                        job["run_id"],
                        hazard,
                        horizon,
                        execution_mode="operational",
                        as_of=clock(),
                    )
                    if raw is None:
                        raise ValueError("Capa publicada ausente.")
                    docs.append(load_json(raw))
            results.append(evaluate(store, job["run_id"], docs, iso(clock())))
        except (ValueError, OSError, StorageUnavailable) as error:
            with repo.control.transaction() as q:
                q(
                    "UPDATE @alert_jobs SET diagnostic=? WHERE run_id=? AND status='pending'",
                    (type(error).__name__, job["run_id"]),
                )
            raise
    return {"evaluations": results, "push_enabled": False}
