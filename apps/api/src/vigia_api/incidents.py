"""Human evidence review, attention and validity. No AI truth decision or model score change."""

from datetime import timedelta

from .alert_repository import eligible, new_id
from .governance import ControlError, Governance, digest
from .incident_rules import VERSION, evidence, expiry, register, render, zones
from .timeutil import canonical, instant, iso, load_json

SCHEMA = """
CREATE TABLE IF NOT EXISTS staff_permissions(
 user_id TEXT NOT NULL REFERENCES staff_users ON DELETE CASCADE,
 permission TEXT NOT NULL CHECK(permission='review_incidents'), granted_by TEXT NOT NULL,
 granted_at TEXT NOT NULL, PRIMARY KEY(user_id,permission)
);
CREATE TABLE IF NOT EXISTS incident_coordination(
 control_id TEXT PRIMARY KEY CHECK(control_id='reports'), version INTEGER NOT NULL,
 active_until TEXT, changed_by TEXT NOT NULL, changed_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS incident_rule_versions(
 version TEXT PRIMARY KEY, parameters_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS incidents(
 incident_id TEXT PRIMARY KEY, report_id TEXT UNIQUE NOT NULL REFERENCES citizen_reports,
 data_mode TEXT NOT NULL CHECK(data_mode IN ('real','demonstration')),
 cell_id TEXT NOT NULL, zones_json TEXT NOT NULL,
 effect TEXT NOT NULL CHECK(effect IN ('active_overflow','road_closed','bridge_impassable')),
 version INTEGER NOT NULL, notice_revision INTEGER NOT NULL,
 review_state TEXT NOT NULL CHECK(review_state IN ('accepted','withdrawn')),
 attention TEXT NOT NULL CHECK(attention IN ('pending','in_progress','resolved')),
 evidence_at TEXT NOT NULL, evidence_source TEXT NOT NULL,
 evidence_reference TEXT NOT NULL, evidence_notes TEXT NOT NULL,
 reviewed_at TEXT NOT NULL, reviewed_by TEXT NOT NULL, valid_until TEXT NOT NULL,
 resolved_at TEXT, rule_version TEXT NOT NULL REFERENCES incident_rule_versions
);
CREATE INDEX IF NOT EXISTS incidents_public ON incidents(data_mode,review_state,reviewed_at);
CREATE TABLE IF NOT EXISTS incident_reviews(
 review_id TEXT PRIMARY KEY, incident_id TEXT NOT NULL REFERENCES incidents,
 version INTEGER NOT NULL, evidence_at TEXT NOT NULL, evidence_source TEXT NOT NULL,
 evidence_reference TEXT NOT NULL, evidence_notes TEXT NOT NULL,
 accepted_at TEXT NOT NULL, accepted_by TEXT NOT NULL, reason TEXT NOT NULL,
 UNIQUE(incident_id,version)
);
CREATE TABLE IF NOT EXISTS incident_status_events(
 status_id TEXT PRIMARY KEY, incident_id TEXT NOT NULL REFERENCES incidents,
 version INTEGER NOT NULL, action TEXT NOT NULL, actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL, reason TEXT NOT NULL, metadata_json TEXT NOT NULL,
 UNIQUE(incident_id,version)
);
CREATE TABLE IF NOT EXISTS incident_commands(
 request_key TEXT PRIMARY KEY, actor_id TEXT NOT NULL, fingerprint TEXT NOT NULL,
 incident_id TEXT, version INTEGER NOT NULL, created_at TEXT NOT NULL
);
"""


def active_coordination(q, now):
    row = q("SELECT * FROM @incident_coordination WHERE control_id='reports'").fetchone()
    return {
        "active": bool(row and row["active_until"] and row["active_until"] > now),
        "active_until": row["active_until"] if row else None,
        "version": row["version"] if row else 0,
    }


def public_view(q, row, now):
    pub = q(
        "SELECT status FROM @report_publications WHERE report_id=?", (row["report_id"],)
    ).fetchone()
    if row["review_state"] != "accepted" or not pub or pub["status"] != "approved":
        return None
    return {
        "incident_id": row["incident_id"],
        "report_id": row["report_id"],
        "data_mode": row["data_mode"],
        "cell_id": row["cell_id"],
        "effect": row["effect"],
        "attention": row["attention"],
        "validity": "expired" if row["valid_until"] <= now else "current",
        "evidence_at": row["evidence_at"],
        "reviewed_at": row["reviewed_at"],
        "valid_until": row["valid_until"],
        "resolved_at": row["resolved_at"],
        "version": row["version"],
        "provisional": True,
        "review_label": "Reporte ciudadano revisado por coordinación",
        "notice": (
            "La revisión no certifica el hecho en terreno. Vencido "
            + "no significa resuelto ni seguro."
        ),
    }


def public_for_report(q, report_id, now):
    row = q("SELECT * FROM @incidents WHERE report_id=?", (report_id,)).fetchone()
    return public_view(q, row, now) if row else None


def withdraw_report(q, report_id, now, actor):
    row = q("SELECT * FROM @incidents WHERE report_id=?", (report_id,)).fetchone()
    if not row or row["review_state"] == "withdrawn":
        return
    q(
        "UPDATE @incidents SET review_state='withdrawn',version=version+1,"
        "notice_revision=notice_revision+1 WHERE incident_id=?",
        (row["incident_id"],),
    )
    q(
        "INSERT INTO @incident_status_events VALUES(?,?,?,?,?,?,?,?)",
        (
            new_id("ise"),
            row["incident_id"],
            row["version"] + 1,
            "content_withdrawn",
            actor,
            now,
            "Publicación retirada o rechazada",
            canonical({"publication_hidden": True}),
        ),
    )
    cancel_pending(q, row["incident_id"])


def cancel_pending(q, incident):
    q(
        "UPDATE @notification_outbox SET status='cancelled',reason='incident_changed',"
        "lease_token=NULL,lease_until=NULL WHERE status IN ('pending','leased','retry') AND "
        "event_id IN (SELECT e.event_id FROM @alert_events e JOIN @alert_episodes p "
        "USING(episode_id) WHERE p.incident_id=?)",
        (incident,),
    )


def delivery_valid(q, event, now):
    payload = load_json(event["payload_json"])
    row = q("SELECT * FROM @incidents WHERE incident_id=?", (payload["incident_id"],)).fetchone()
    if not row or not active_coordination(q, now)["active"] or not public_view(q, row, now):
        return False
    if row["data_mode"] != "real" or row["notice_revision"] != payload["notice_revision"]:
        return False
    if event["kind"] == "incident_resolved":
        return row["attention"] == "resolved"
    return row["attention"] != "resolved" and row["valid_until"] > now


class Incidents:
    def __init__(self, store):
        self.store, self.control = store, Governance(store)

    def initialize_sqlite(self):
        with self.store.connection() as db:
            db.executescript(SCHEMA)

    def _authorize(self, q, actor, *, admin=False, coordinating=False, now=None):
        user = q("SELECT * FROM @staff_users WHERE user_id=?", (actor,)).fetchone()
        if not user or not user["active"] or (admin and user["role"] != "admin"):
            raise ControlError("forbidden", 403)
        if (
            not admin
            and not q(
                "SELECT user_id FROM @staff_permissions WHERE user_id=? "
                "AND permission='review_incidents'",
                (actor,),
            ).fetchone()
        ):
            raise ControlError("incident_review_permission_required", 403)
        if coordinating and not active_coordination(q, now)["active"]:
            raise ControlError("report_coordination_inactive", 409)

    def permissions(self, actor):
        with self.control.transaction() as q:
            user = q("SELECT * FROM @staff_users WHERE user_id=?", (actor,)).fetchone()
            if not user or not user["active"]:
                raise ControlError("forbidden", 403)
            rows = q(
                "SELECT user_id FROM @staff_permissions WHERE permission='review_incidents'"
            ).fetchall()
            ids = {r["user_id"] for r in rows}
            return {
                "can_review": actor in ids,
                "reviewers": sorted(ids) if user["role"] == "admin" else [],
            }

    def grant(self, actor, target, enabled, now):
        with self.control.transaction() as q:
            self._authorize(q, actor, admin=True)
            if not q(
                "SELECT user_id FROM @staff_users WHERE user_id=? AND active=1", (target,)
            ).fetchone():
                raise ControlError("staff_not_found", 404)
            if enabled:
                q(
                    "INSERT INTO @staff_permissions VALUES(?,'review_incidents',?,?) "
                    "ON CONFLICT(user_id,permission) DO NOTHING",
                    (target, actor, now),
                )
            else:
                q(
                    (
                        "DELETE FROM @staff_permissions WHERE user_id=? AND "
                        + "permission='review_incidents'"
                    ),
                    (target,),
                )
            Governance._audit(
                q,
                None,
                actor,
                "incident_permission_changed",
                "Permiso explícito de revisión",
                now,
                {"user_id": target, "enabled": enabled},
            )
        return self.permissions(actor)

    def _repeat(self, q, actor, key, body, action, now):
        stamp = digest(canonical({"actor": actor, "action": action, "body": body}))
        cutoff = iso(instant(now) - timedelta(days=7))
        q("DELETE FROM @incident_commands WHERE created_at<?", (cutoff,))
        old = q("SELECT * FROM @incident_commands WHERE request_key=?", (key,)).fetchone()
        if old and (old["actor_id"] != actor or old["fingerprint"] != stamp):
            raise ControlError("incident_operation_conflict", 409)
        return old, stamp

    def coordination(self, actor, body, now):
        with self.control.transaction() as q:
            self._authorize(q, actor, admin=True)
            if self.control.pg:
                q("SELECT pg_advisory_xact_lock(hashtext('vigia:coordination'))")
            old, stamp = self._repeat(q, actor, body["request_key"], body, "coordination", now)
            if old:
                return active_coordination(q, now)
            state = active_coordination(q, now)
            if body["version"] != state["version"]:
                raise ControlError("incident_version_conflict", 409)
            until = (
                iso(instant(now) + timedelta(minutes=body["minutes"])) if body["active"] else None
            )
            q(
                "INSERT INTO @incident_coordination VALUES('reports',?,?,?,?) "
                "ON CONFLICT(control_id) DO UPDATE SET version=excluded.version,"
                "active_until=excluded.active_until,changed_by=excluded.changed_by,"
                "changed_at=excluded.changed_at",
                (state["version"] + 1, until, actor, now),
            )
            q(
                "INSERT INTO @incident_commands VALUES(?,?,?,?,?,?)",
                (body["request_key"], actor, stamp, None, state["version"] + 1, now),
            )
            Governance._audit(
                q,
                None,
                actor,
                "report_coordination_changed",
                "Ventana de revisión",
                now,
                {"active_until": until, "version": state["version"] + 1},
            )
            return active_coordination(q, now)

    def _lock_report(self, q, report_id):
        # One order for moderation and evidence review: publication row, then incident.
        row = q(
            "SELECT r.*,p.status AS publication_status FROM @citizen_reports r "
            "JOIN @report_publications p USING(report_id) WHERE r.report_id=?"
            + (" FOR UPDATE OF p" if self.control.pg else ""),
            (report_id,),
        ).fetchone()
        if not row:
            raise ControlError("report_not_found", 404)
        if row["publication_status"] != "approved":
            raise ControlError("incident_requires_approved_content", 409)
        return row

    def review(self, actor, report_id, body, now):
        with self.control.transaction() as q:
            self._authorize(q, actor, coordinating=True, now=now)
            report = self._lock_report(q, report_id)
            old, stamp = self._repeat(
                q, actor, body["request_key"], body, "review:" + report_id, now
            )
            if old:
                return {
                    "incident_id": old["incident_id"],
                    "version": old["version"],
                    "replayed": True,
                }
            row = q("SELECT * FROM @incidents WHERE report_id=?", (report_id,)).fetchone()
            if row and row["attention"] == "resolved":
                raise ControlError("resolved_incident_requires_new_report", 409)
            if body["version"] != (row["version"] if row else 0):
                raise ControlError("incident_version_conflict", 409)
            previous = (
                None
                if not row
                else {
                    "at": row["evidence_at"],
                    "reference": row["evidence_reference"],
                    "notes": row["evidence_notes"],
                }
            )
            accepted = evidence(body["evidence"], now, previous)
            if report["data_mode"] not in {"real", "demonstration"}:
                raise ControlError("unclassified_incident_forbidden", 409)
            register(q)
            prior_message = (
                q(
                    "SELECT episode_id FROM @alert_episodes WHERE incident_id=?",
                    (row["incident_id"],),
                ).fetchone()
                if row
                else None
            )
            initial = row is None or row["review_state"] == "withdrawn" or not prior_message
            material = initial or row["effect"] != body["effect"]
            item = {
                "incident_id": row["incident_id"] if row else new_id("inc"),
                "report_id": report_id,
                "data_mode": report["data_mode"],
                "cell_id": report["cell_id"],
                "zones_json": canonical(zones(report["cell_id"])),
                "effect": body["effect"],
                "version": (row["version"] if row else 0) + 1,
                "notice_revision": (row["notice_revision"] if row else 0) + int(material),
                "review_state": "accepted",
                "attention": row["attention"] if row else "pending",
                "evidence_at": accepted["at"],
                "evidence_source": accepted["source"],
                "evidence_reference": accepted["reference"],
                "evidence_notes": accepted["notes"],
                "reviewed_at": now,
                "reviewed_by": actor,
                "valid_until": expiry(body["effect"], accepted["at"]),
                "resolved_at": None,
                "rule_version": VERSION,
            }
            columns = list(item)
            q(
                "INSERT INTO @incidents("
                + ",".join(columns)
                + ") VALUES("
                + ",".join("?" for _ in columns)
                + ") ON CONFLICT(incident_id) DO UPDATE SET "
                + ",".join(c + "=excluded." + c for c in columns if c != "incident_id"),
                tuple(item.values()),
            )
            q(
                "INSERT INTO @incident_reviews VALUES(?,?,?,?,?,?,?,?,?,?)",
                (
                    new_id("ir"),
                    item["incident_id"],
                    item["version"],
                    accepted["at"],
                    accepted["source"],
                    accepted["reference"],
                    accepted["notes"],
                    now,
                    actor,
                    body["reason"],
                ),
            )
            self._record(q, item, actor, body, stamp, "evidence_accepted", now)
            if material:
                cancel_pending(q, item["incident_id"])
                if item["valid_until"] > now:
                    self._message(q, item, "incident" if initial else "incident_update", now)
            return {
                "incident_id": item["incident_id"],
                "version": item["version"],
                "replayed": False,
            }

    def _record(self, q, row, actor, body, stamp, action, now):
        q(
            "INSERT INTO @incident_status_events VALUES(?,?,?,?,?,?,?,?)",
            (
                new_id("ise"),
                row["incident_id"],
                row["version"],
                action,
                actor,
                now,
                body["reason"],
                canonical(
                    {
                        "effect": row["effect"],
                        "attention": row["attention"],
                        "valid_until": row["valid_until"],
                    }
                ),
            ),
        )
        q(
            "INSERT INTO @incident_commands VALUES(?,?,?,?,?,?)",
            (body["request_key"], actor, stamp, row["incident_id"], row["version"], now),
        )

    def attention(self, actor, incident, body, now):
        with self.control.transaction() as q:
            self._authorize(q, actor)
            initial = q(
                "SELECT report_id FROM @incidents WHERE incident_id=?", (incident,)
            ).fetchone()
            if not initial:
                raise ControlError("incident_not_found", 404)
            self._lock_report(q, initial["report_id"])
            row = dict(q("SELECT * FROM @incidents WHERE incident_id=?", (incident,)).fetchone())
            old, stamp = self._repeat(
                q, actor, body["request_key"], body, "attention:" + incident, now
            )
            if old:
                return {"incident_id": incident, "version": old["version"], "replayed": True}
            if row["version"] != body["version"]:
                raise ControlError("incident_version_conflict", 409)
            if row["review_state"] != "accepted" or row["attention"] == "resolved":
                raise ControlError("incident_not_open", 409)
            resolved = body["attention"] == "resolved"
            row.update(
                attention=body["attention"],
                version=row["version"] + 1,
                resolved_at=now if resolved else None,
                notice_revision=row["notice_revision"] + int(resolved),
            )
            q(
                "UPDATE @incidents SET attention=?,version=?,resolved_at=?,notice_revision=? "
                "WHERE incident_id=?",
                (
                    row["attention"],
                    row["version"],
                    row["resolved_at"],
                    row["notice_revision"],
                    incident,
                ),
            )
            self._record(q, row, actor, body, stamp, "attention_changed", now)
            if resolved:
                cancel_pending(q, incident)
                if active_coordination(q, now)["active"]:
                    self._message(q, row, "incident_resolved", now)
            return {"incident_id": incident, "version": row["version"], "replayed": False}

    def _message(self, q, row, kind, now):
        episode = q(
            "SELECT * FROM @alert_episodes WHERE incident_id=?", (row["incident_id"],)
        ).fetchone()
        if not episode:
            key = new_id("ep")
            q(
                (
                    "INSERT INTO "
                    + "@alert_episodes(episode_id,data_mode,hazard,created_at,version,"
                    + "last_event_at,status,quiet_since,incident_id)"
                    + " VALUES(?,?,NULL,?,0,NULL,'open',NULL,?)"
                ),
                (key, row["data_mode"], now, row["incident_id"]),
            )
            episode = {"episode_id": key, "version": 0}
        version = episode["version"] + 1
        event = new_id("evt")
        deadline = (
            iso(instant(now) + timedelta(minutes=15))
            if kind == "incident_resolved"
            else row["valid_until"]
        )
        payload = render(row, kind, now, deadline)
        payload["path"] = "/alerts?event=" + event
        q(
            "INSERT INTO @alert_events VALUES(?,?,?,?,?,NULL,NULL,?,?,?,?)",
            (
                event,
                episode["episode_id"],
                version,
                None,
                kind,
                row["data_mode"],
                now,
                deadline,
                canonical(payload),
            ),
        )
        # horizon and level are NULL, not borrowed model severities.
        q(
            "UPDATE @alert_episodes SET version=?,last_event_at=?,status=? WHERE episode_id=?",
            (
                version,
                now,
                "closed" if kind == "incident_resolved" else "open",
                episode["episode_id"],
            ),
        )
        if row["data_mode"] != "real":
            return
        subscribers = q(
            "SELECT installation_id FROM @installations WHERE expires_at>?", (now,)
        ).fetchall()
        for subscriber in subscribers:
            key = subscriber["installation_id"]
            previous = q(
                "SELECT e.created_at,r.zones_json FROM @alert_events e "
                "JOIN @alert_recipients r USING(event_id) WHERE e.episode_id=? "
                "AND r.installation_id=? AND e.kind='incident' ORDER BY version LIMIT 1",
                (episode["episode_id"], key),
            ).fetchone()
            selected = load_json(row["zones_json"])
            if kind == "incident_resolved":
                if not previous:
                    continue
                selected = load_json(previous["zones_json"])
            matching = eligible(
                q,
                key,
                {"kind": kind, "horizon": None, "level": None, "valid_until": deadline},
                now,
                selected,
            )
            if not matching:
                continue
            q("INSERT INTO @alert_recipients VALUES(?,?,?)", (event, key, canonical(matching)))
            not_before = now
            if kind == "incident_update" and row["effect"] != "active_overflow" and previous:
                # The new recipient has just been inserted: exclude this event itself.
                prior = q(
                    "SELECT e.created_at FROM @alert_events e JOIN @alert_recipients r "
                    "USING(event_id) WHERE e.episode_id=? AND r.installation_id=? AND e.version<? "
                    "ORDER BY e.version DESC LIMIT 1", (episode["episode_id"], key, version)
                ).fetchone()
                if prior:
                    not_before = max(now, iso(instant(prior["created_at"]) + timedelta(minutes=15)))
            q(
                (
                    "INSERT INTO "
                    + "@notification_outbox(job_id,event_id,installation_id,status,not_before)"
                    + " VALUES(?,?,?,'pending',?)"
                ),
                (new_id("out"), event, key, not_before),
            )

    def private_detail(self, actor, incident, now):
        with self.control.transaction() as q:
            self._authorize(q, actor)
            row = q("SELECT * FROM @incidents WHERE incident_id=?", (incident,)).fetchone()
            if not row:
                raise ControlError("incident_not_found", 404)
            return {
                "incident": dict(row),
                "public": public_view(q, row, now),
                "events": [
                    dict(r)
                    for r in q(
                        "SELECT * FROM @incident_status_events "
                        "WHERE incident_id=? ORDER BY version",
                        (incident,),
                    ).fetchall()
                ],
                "evidence": [
                    dict(r)
                    for r in q(
                        "SELECT * FROM @incident_reviews WHERE incident_id=? ORDER BY version",
                        (incident,),
                    ).fetchall()
                ],
            }

    def for_report(self, actor, report_id, now):
        with self.control.transaction() as q:
            self._authorize(q, actor)
            row = q("SELECT incident_id FROM @incidents WHERE report_id=?", (report_id,)).fetchone()
        return self.private_detail(actor, row["incident_id"], now) if row else {"incident": None}
