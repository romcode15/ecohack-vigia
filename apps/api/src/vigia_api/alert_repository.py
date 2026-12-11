"Private alert persistence and projections, shared by SQLite and PostgreSQL."

import re
from datetime import timedelta
from uuid import uuid4

from .alert_rules import RULES, VERSION, register_rules
from .governance import ControlError, Governance
from .installations import Installations
from .timeutil import instant, iso, load_json

SCHEMA = """
CREATE TABLE IF NOT EXISTS alert_rule_versions(version TEXT PRIMARY KEY, parameters_json TEXT
NOT NULL);
CREATE TABLE IF NOT EXISTS alert_jobs(
 run_id TEXT PRIMARY KEY, reference_time TEXT NOT NULL, valid_until TEXT NOT NULL,
 rule_version TEXT NOT NULL REFERENCES alert_rule_versions, status TEXT NOT NULL,
 diagnostic TEXT, created_at TEXT NOT NULL,
 CHECK(status IN ('pending','evaluated','expired','superseded'))
);
CREATE INDEX IF NOT EXISTS alert_jobs_pending ON alert_jobs(status,reference_time,run_id);
CREATE TABLE IF NOT EXISTS alert_states(
 data_mode TEXT NOT NULL, hazard TEXT NOT NULL, horizon INTEGER NOT NULL, cell_id TEXT NOT NULL,
 subscription_cell TEXT NOT NULL, reference_time TEXT NOT NULL, valid_until TEXT NOT NULL,
 run_id TEXT NOT NULL, state_json TEXT NOT NULL,
 PRIMARY KEY(data_mode,hazard,horizon,cell_id),
 CHECK(data_mode IN ('real','demonstration')), CHECK(hazard IN ('flood','landslide')),
 CHECK(horizon IN (6,24))
);
CREATE TABLE IF NOT EXISTS alert_episodes(
 episode_id TEXT PRIMARY KEY, data_mode TEXT NOT NULL, hazard TEXT,
 created_at TEXT NOT NULL, version INTEGER NOT NULL, last_event_at TEXT, status TEXT NOT NULL,
 quiet_since TEXT, incident_id TEXT REFERENCES incidents,
 CHECK(status IN ('open','closed')),
 CHECK(data_mode IN ('real','demonstration')), CHECK(hazard IN ('flood','landslide')),
 CHECK((incident_id IS NULL AND hazard IS NOT NULL) OR
       (incident_id IS NOT NULL AND hazard IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS alert_episode_open ON alert_episodes(data_mode,hazard)
 WHERE status='open';
CREATE UNIQUE INDEX IF NOT EXISTS alert_incident_episode ON alert_episodes(incident_id)
 WHERE incident_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS alert_events(
 event_id TEXT PRIMARY KEY, episode_id TEXT NOT NULL REFERENCES alert_episodes,
 version INTEGER NOT NULL, run_id TEXT, kind TEXT NOT NULL,
 horizon INTEGER, level TEXT, data_mode TEXT NOT NULL,
 created_at TEXT NOT NULL, valid_until TEXT NOT NULL, payload_json TEXT NOT NULL,
 UNIQUE(episode_id,version),
 CHECK(kind IN ('priority','preventive','decrease','incident',
               'incident_update','incident_resolved')),
 CHECK(horizon IN (6,24)), CHECK(level IN ('low','moderate','high')),
 CHECK(data_mode IN ('real','demonstration'))
);
CREATE INDEX IF NOT EXISTS alert_events_date ON alert_events(created_at,event_id);
CREATE TABLE IF NOT EXISTS alert_recipients(
 event_id TEXT NOT NULL REFERENCES alert_events ON DELETE CASCADE,
 installation_id TEXT NOT NULL REFERENCES installations ON DELETE CASCADE,
 zones_json TEXT NOT NULL, PRIMARY KEY(event_id,installation_id)
);
CREATE INDEX IF NOT EXISTS alert_recipients_installation ON
alert_recipients(installation_id,event_id);
CREATE TABLE IF NOT EXISTS notification_outbox(
 job_id TEXT PRIMARY KEY, event_id TEXT NOT NULL, installation_id TEXT NOT NULL,
 status TEXT NOT NULL, not_before TEXT NOT NULL, lease_until TEXT, lease_token TEXT,
 attempts INTEGER NOT NULL DEFAULT 0, reason TEXT,
 UNIQUE(event_id,installation_id),
 FOREIGN KEY(event_id,installation_id) REFERENCES alert_recipients ON DELETE CASCADE,
 CHECK(status IN ('pending','leased','retry','recorded_test','cancelled','failed','ambiguous'))
);
CREATE INDEX IF NOT EXISTS notification_outbox_pending ON
notification_outbox(status,not_before);
CREATE TABLE IF NOT EXISTS notification_attempts(
 attempt_id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES notification_outbox ON DELETE
CASCADE,
 created_at TEXT NOT NULL, result TEXT NOT NULL, provider TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS alert_open_events(
 event_id TEXT NOT NULL, installation_id TEXT NOT NULL, opened_at TEXT NOT NULL,
 PRIMARY KEY(event_id,installation_id),
 FOREIGN KEY(event_id,installation_id) REFERENCES alert_recipients ON DELETE CASCADE
);
"""


def enqueue(q, run, reference, valid_until, now):
    register_rules(q)
    q(
        "INSERT INTO @alert_jobs VALUES(?,?,?,?,?,?,?) ON CONFLICT(run_id) DO NOTHING",
        (run, reference, valid_until, VERSION, "pending", None, now),
    )


def eligible(q, installation, event, now, zones):
    row = q(
        (
            "SELECT "
            + "i.*,p.enabled,p.preventive_24h,p.yellow_24h,p.updates "
            + "FROM @installations i JOIN @installation_preferences p "
            + "USING(installation_id) WHERE installation_id=?"
        ),
        (installation,),
    ).fetchone()
    if not row or row["expires_at"] <= now or not row["enabled"] or event["valid_until"] <= now:
        return []
    if event["kind"] in {"decrease", "incident_update", "incident_resolved"} and not row["updates"]:
        return []
    if event["horizon"] == 24 and (
        not row["preventive_24h"]
        or (event["level"] == "moderate" and event["kind"] != "decrease" and not row["yellow_24h"])
    ):
        return []
    current = {
        r["cell_id"]
        for r in q(
            "SELECT cell_id FROM @installation_subscriptions WHERE installation_id=?",
            (installation,),
        ).fetchall()
    }
    return sorted(current.intersection(zones))


class AlertRepository:
    def __init__(self, store):
        self.store, self.control = store, Governance(store)

    def initialize_sqlite(self):
        with self.store.connection() as db:
            columns = {r["name"] for r in db.execute("PRAGMA table_info(alert_episodes)")}
            if columns and "incident_id" not in columns:
                # Preserve recipients/outbox FKs: replace their target tables atomically,
                # without renaming the old targets (which would rewrite dependent FKs).
                db.execute("PRAGMA foreign_keys=OFF")
                db.execute("BEGIN IMMEDIATE")
                for table in ("alert_episodes", "alert_events"):
                    ddl = re.search(
                        rf"CREATE TABLE IF NOT EXISTS {table}\(.*?\n\);", SCHEMA, re.S
                    ).group()
                    db.execute(ddl.replace(table + "(", table + "_f4(", 1))
                db.execute(
                    "INSERT INTO "
                    + "alert_episodes_f4(episode_id,data_mode,hazard,created_at,"
                    + "version,last_event_at,status,quiet_since)"
                    + " SELECT "
                    + "episode_id,data_mode,hazard,created_at,version,"
                    + "last_event_at,status,quiet_since"
                    + " FROM alert_episodes"
                )
                db.execute("INSERT INTO alert_events_f4 SELECT * FROM alert_events")
                db.execute("DROP TABLE alert_events")
                db.execute("DROP TABLE alert_episodes")
                db.execute("ALTER TABLE alert_episodes_f4 RENAME TO alert_episodes")
                db.execute("ALTER TABLE alert_events_f4 RENAME TO alert_events")
            for statement in SCHEMA.split(";"):
                if statement.strip():
                    db.execute(statement)
            if db.execute("PRAGMA foreign_key_check").fetchone():
                raise ValueError("La migración de avisos no conservó las referencias.")

    def authenticate(self, q, tokens, now):
        row, _ = Installations(self.store)._row(q, tokens, now)
        return row["installation_id"]

    def cleanup(self, q, now):
        # Global events contain no favorite labels or installation credentials.
        # Personal history/outbox are cascaded by revoke and bounded to 30 days otherwise.
        cutoff = iso(instant(now) - timedelta(days=RULES["retention_days"]))
        q("DELETE FROM @alert_events WHERE created_at<?", (cutoff,))
        q("DELETE FROM @alert_jobs WHERE status<>'pending' AND created_at<?", (cutoff,))
        q(
            (
                "DELETE FROM @alert_episodes WHERE status='closed' AND "
                "created_at<? AND NOT EXISTS (SELECT 1 FROM @alert_events e "
                "WHERE e.episode_id=@alert_episodes.episode_id)"
            ),
            (cutoff,),
        )

    def summary(self, q, key, now):
        zones = [
            r["cell_id"]
            for r in q(
                (
                    "SELECT cell_id FROM @installation_subscriptions WHERE "
                    "installation_id=? ORDER BY cell_id"
                ),
                (key,),
            ).fetchall()
        ]
        states = []
        for zone in zones:
            for hazard in ("flood", "landslide"):
                for horizon in (6, 24):
                    rows = q(
                        (
                            "SELECT * FROM @alert_states WHERE data_mode='real' AND hazard=? AND "
                            "horizon=? AND subscription_cell=?"
                        ),
                        (hazard, horizon, zone),
                    ).fetchall()
                    values = [load_json(r["state_json"]) for r in rows if r["valid_until"] > now]
                    known = [s for s in values if s["level"] != "unknown"]
                    level = next(
                        (
                            v
                            for v in ("high", "moderate", "low")
                            if any(s["level"] == v for s in known)
                        ),
                        "unknown",
                    )
                    states.append(
                        {
                            "zone": zone,
                            "hazard": hazard,
                            "horizon_hours": horizon,
                            "level": level,
                            "estimated_cells": len(known),
                            "unknown_cells": len(rows) - len(known),
                            "coverage": "partial" if known else "unavailable",
                            "reference_time": max(
                                (r["reference_time"] for r in rows), default=None
                            ),
                            "valid_until": max((r["valid_until"] for r in rows), default=None),
                            "reason": None if known else "no_current_estimate",
                            "reason_codes": sorted(
                                {
                                    code
                                    for s in values
                                    for code in s["quality"].get("reason_codes", [])
                                }
                            ),
                        }
                    )
        return states

    def page(self, tokens, now, limit=20, cursor=None, active=False):
        with self.control.transaction() as q:
            key = self.authenticate(q, tokens, now)
            self.cleanup(q, now)
            args = [key]
            extra = ""
            if active:
                extra = (
                    " AND e.valid_until>? AND NOT EXISTS (SELECT 1 FROM @alert_events n "
                    "JOIN @alert_recipients nr USING(event_id) WHERE n.episode_id=e.episode_id "
                    "AND (n.horizon=e.horizon OR (n.horizon IS NULL AND e.horizon IS NULL)) "
                    "AND n.version>e.version AND nr.installation_id=?)"
                )
                args.extend([now, key])
            if cursor:
                if not cursor.startswith("evt_") or len(cursor) != 36:
                    raise ControlError("invalid_alert_cursor")
                pivot = q(
                    (
                        "SELECT e.created_at,e.event_id FROM @alert_events e "
                        + "JOIN @alert_recipients r"
                        " USING(event_id) WHERE r.installation_id=? AND event_id=?"
                    ),
                    (key, cursor),
                ).fetchone()
                if not pivot:
                    raise ControlError("invalid_alert_cursor")
                extra += " AND (e.created_at<? OR (e.created_at=? AND e.event_id<?))"
                args.extend([pivot["created_at"], pivot["created_at"], pivot["event_id"]])
            rows = q(
                (
                    "SELECT e.*,r.zones_json FROM @alert_events e JOIN @alert_recipients r "
                    "USING(event_id) WHERE r.installation_id=?"
                )
                + extra
                + " ORDER BY e.created_at DESC,e.event_id DESC LIMIT ?",
                (*args, limit + 1),
            ).fetchall()
            result = [self.project(q, r, key, now) for r in rows[:limit]]
            if active:
                result = [r for r in result if r["status"] == "active"]
            return {
                "schema_version": "alerts-2",
                "alerts": result,
                "next_cursor": rows[limit - 1]["event_id"] if len(rows) > limit else None,
                "current": self.summary(q, key, now),
                "generated_at": now,
                "emission_status": "in_app",
                "push_enabled": False,
                "notice": (
                    "Avisos en la app. Las notificaciones al teléfono todavía no están "
                    "habilitadas. La ausencia de avisos no indica seguridad."
                ),
            }

    def project(self, q, row, key, now):
        newer = q(
            (
                "SELECT e.event_id FROM @alert_events e JOIN @alert_recipients r "
                "USING(event_id) WHERE e.episode_id=? AND "
                "COALESCE(e.horizon,0)=COALESCE(?,0) AND e.version>? AND "
                "r.installation_id=? LIMIT 1"
            ),
            (row["episode_id"], row["horizon"], row["version"], key),
        ).fetchone()
        opened = q(
            ("SELECT opened_at FROM @alert_open_events WHERE event_id=? AND installation_id=?"),
            (row["event_id"], key),
        ).fetchone()
        original = load_json(row["payload_json"])
        status = "expired" if row["valid_until"] <= now else "superseded" if newer else "active"
        selected_zones = load_json(row["zones_json"])
        if original["kind"].startswith("incident"):
            from .incidents import public_view

            incident = q(
                "SELECT * FROM @incidents WHERE incident_id=?", (original["incident_id"],)
            ).fetchone()
            if not incident or not public_view(q, incident, now):
                status, selected_zones = "withdrawn", []
                original = {
                    "kind": "incident_withdrawn",
                    "title": "Publicación retirada",
                    "text": (
                        "El contenido asociado a este aviso fue retirado. No se"
                        + " muestra como información vigente."
                    ),
                    "data_mode": "real",
                    "created_at": row["created_at"],
                    "valid_until": row["valid_until"],
                    "provenance": "publication_withdrawn",
                }
            elif original["notice_revision"] != incident["notice_revision"]:
                status = "expired" if row["valid_until"] <= now else "superseded"
        return {
            "id": row["event_id"],
            "episode_id": row["episode_id"],
            "version": row["version"],
            "original": original,
            "zones": selected_zones,
            "status": status,
            "opened_at": opened["opened_at"] if opened else None,
        }

    def detail(self, tokens, now, event_id, opened=False):
        with self.control.transaction() as q:
            key = self.authenticate(q, tokens, now)
            self.cleanup(q, now)
            row = q(
                (
                    "SELECT e.*,r.zones_json FROM @alert_events e JOIN @alert_recipients r "
                    "USING(event_id) WHERE event_id=? AND installation_id=?"
                ),
                (event_id, key),
            ).fetchone()
            if not row:
                raise ControlError("alert_not_found", 404)
            if opened:
                q(
                    (
                        "INSERT INTO @alert_open_events VALUES(?,?,?) ON "
                        "CONFLICT(event_id,installation_id) DO NOTHING"
                    ),
                    (event_id, key, now),
                )
            history = q(
                (
                    "SELECT e.*,r.zones_json FROM @alert_events e JOIN @alert_recipients r "
                    "USING(event_id) WHERE episode_id=? AND installation_id=? ORDER BY version "
                    "DESC LIMIT 50"
                ),
                (row["episode_id"], key),
            ).fetchall()
            selected_incident = None
            original = load_json(row["payload_json"])
            if original["kind"].startswith("incident"):
                from .incidents import public_view

                incident = q(
                    "SELECT * FROM @incidents WHERE incident_id=?", (original["incident_id"],)
                ).fetchone()
                selected_incident = public_view(q, incident, now) if incident else None
            return {
                "schema_version": "alerts-2",
                "alert": self.project(q, row, key, now),
                "history": [self.project(q, r, key, now) for r in history],
                "current": self.summary(q, key, now),
                "incident_current": selected_incident,
                "generated_at": now,
                "push_enabled": False,
            }


def new_id(prefix):
    return prefix + "_" + uuid4().hex
