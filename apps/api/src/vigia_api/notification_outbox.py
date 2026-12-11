"Leased, revalidated test transport. F3 never contacts an external push provider."

from datetime import timedelta

from .alert_repository import AlertRepository, eligible, new_id
from .timeutil import instant, iso, load_json


class NotificationOutbox:
    def __init__(self, store):
        self.repo = AlertRepository(store)

    def claim(self, now):
        with self.repo.control.transaction() as q:
            if self.repo.control.pg:
                q("SELECT pg_advisory_xact_lock(hashtext('vigia:outbox'))")
            rows = q(
                (
                    "SELECT * FROM @notification_outbox WHERE (status IN ('pending','retry') AND "
                    "not_before<=?) OR (status='leased' AND lease_until<=?) ORDER BY "
                    "not_before,job_id LIMIT 100"
                ),
                (now, now),
            ).fetchall()
            for row in rows:
                event = q(
                    (
                        "SELECT e.*,r.zones_json FROM @alert_events e JOIN @alert_recipients r "
                        "USING(event_id) WHERE e.event_id=? AND r.installation_id=?"
                    ),
                    (row["event_id"], row["installation_id"]),
                ).fetchone()
                if not self.valid(q, row, event, now):
                    q(
                        (
                            "UPDATE @notification_outbox SET "
                            "status='cancelled',reason='no_longer_eligible',lease_token=NULL,lease_until=NULL"
                            " WHERE job_id=?"
                        ),
                        (row["job_id"],),
                    )
                    continue
                token = new_id("lease")
                q(
                    (
                        "UPDATE @notification_outbox SET "
                        "status='leased',attempts=attempts+1,lease_token=?,lease_until=? WHERE "
                        "job_id=?"
                    ),
                    (token, iso(instant(now) + timedelta(seconds=60)), row["job_id"]),
                )
                return {"job_id": row["job_id"], "lease_token": token}
        return None

    def valid(self, q, row, event, now):
        if not event or event["data_mode"] != "real":
            return False
        if event["kind"].startswith("incident"):
            from .incidents import delivery_valid

            if not delivery_valid(q, event, now):
                return False
        newer = q(
            (
                "SELECT e.event_id FROM @alert_events e JOIN @alert_recipients r "
                "USING(event_id) WHERE e.episode_id=? AND r.installation_id=? AND e.version>?"
                " AND (COALESCE(e.horizon,0)=COALESCE(?,0) OR e.kind='priority') LIMIT 1"
            ),
            (event["episode_id"], row["installation_id"], event["version"], event["horizon"]),
        ).fetchone()
        original = load_json(event["zones_json"])
        return not newer and eligible(q, row["installation_id"], event, now, original) == original

    def complete_test(self, claim, now, result="recorded_test"):
        # An external adapter must NOT reuse this API as proof of provider delivery.
        if result not in {"recorded_test", "temporary", "permanent", "ambiguous"}:
            raise ValueError("Resultado de prueba no admitido.")
        with self.repo.control.transaction() as q:
            row = q(
                "SELECT * FROM @notification_outbox WHERE job_id=?"
                + (" FOR UPDATE" if self.repo.control.pg else ""),
                (claim["job_id"],),
            ).fetchone()
            if (
                not row
                or row["status"] != "leased"
                or row["lease_token"] != claim["lease_token"]
                or row["lease_until"] <= now
            ):
                return False
            event = q(
                (
                    "SELECT e.*,r.zones_json FROM @alert_events e JOIN @alert_recipients r "
                    "USING(event_id) WHERE e.event_id=? AND r.installation_id=?"
                ),
                (row["event_id"], row["installation_id"]),
            ).fetchone()
            if not self.valid(q, row, event, now):
                q(
                    (
                        "UPDATE @notification_outbox SET "
                        "status='cancelled',reason='no_longer_eligible',lease_token=NULL,lease_until=NULL"
                        " WHERE job_id=?"
                    ),
                    (row["job_id"],),
                )
                return False
            status = {
                "temporary": "retry" if row["attempts"] < 3 else "failed",
                "permanent": "failed",
            }.get(result, result)
            q(
                "INSERT INTO @notification_attempts VALUES(?,?,?,?,?)",
                (new_id("attempt"), row["job_id"], now, result, "test_only"),
            )
            q(
                (
                    "UPDATE @notification_outbox SET "
                    "status=?,reason=?,not_before=?,lease_token=NULL,lease_until=NULL WHERE "
                    "job_id=?"
                ),
                (
                    status,
                    result,
                    iso(instant(now) + timedelta(seconds=30 * 2 ** min(row["attempts"], 3))),
                    row["job_id"],
                ),
            )
            return True

    def drain_test(self, now, limit=100):
        count = 0
        for _ in range(limit):
            claim = self.claim(now)
            if not claim:
                break
            count += self.complete_test(claim, now)
        return {"test_attempts_recorded": count, "provider_requests_sent": 0, "push_enabled": False}
