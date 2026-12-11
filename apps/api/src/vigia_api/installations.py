"Private anonymous installations, separate from staff, reports and favorite labels."

import re
import secrets
from datetime import timedelta
from uuid import uuid4

from .governance import ControlError, Governance, digest
from .timeutil import instant, iso

CONSENT_VERSION = "zones-v1"
LIFETIME_DAYS = 30
PREFERENCES = ("enabled", "preventive_24h", "yellow_24h", "updates")
TOKEN = re.compile(r"ins_[A-Za-z0-9_-]{43}")

SCHEMA = """
CREATE TABLE IF NOT EXISTS installations (
 installation_id TEXT PRIMARY KEY, platform TEXT NOT NULL,
 credential_hash TEXT UNIQUE NOT NULL, pending_hash TEXT UNIQUE, pending_until TEXT,
 consent_version TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL, last_seen_at TEXT NOT NULL, expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS installation_expiry ON installations(expires_at);
CREATE TABLE IF NOT EXISTS installation_subscriptions (
 installation_id TEXT NOT NULL REFERENCES installations ON DELETE CASCADE,
 cell_id TEXT NOT NULL, PRIMARY KEY(installation_id,cell_id)
);
CREATE TABLE IF NOT EXISTS installation_preferences (
 installation_id TEXT PRIMARY KEY REFERENCES installations ON DELETE CASCADE,
 enabled INTEGER NOT NULL DEFAULT 1, preventive_24h INTEGER NOT NULL DEFAULT 1,
 yellow_24h INTEGER NOT NULL DEFAULT 0, updates INTEGER NOT NULL DEFAULT 1,
 CHECK(yellow_24h=0 OR preventive_24h=1)
);
"""


class Installations:
    def __init__(self, store):
        self.control = Governance(store)
        self.store = store

    def initialize_sqlite(self):
        with self.store.connection() as db:
            db.executescript(SCHEMA)
            if "subscribed_at" not in {
                r["name"] for r in db.execute("PRAGMA table_info(installation_subscriptions)")
            }:
                db.execute(
                    "ALTER TABLE installation_subscriptions ADD COLUMN subscribed_at TEXT NOT "
                    "NULL DEFAULT '1970-01-01T00:00:00.000Z'"
                )

    def _row(self, q, tokens, now):
        # An installation ID is never an authorization credential.
        for token in tokens:
            if not isinstance(token, str) or not TOKEN.fullmatch(token):
                continue
            value = digest(token)
            row = q(
                "SELECT * FROM @installations WHERE expires_at>? AND "
                "(credential_hash=? OR (pending_hash=? AND pending_until>?))"
                + (" FOR UPDATE" if self.control.pg else ""),
                (now, value, value, now),
            ).fetchone()
            if row:
                return row, token
        raise ControlError("installation_unauthorized", 401)

    def _state(self, q, row, token):
        key = row["installation_id"]
        preferences = q(
            "SELECT * FROM @installation_preferences WHERE installation_id=?", (key,)
        ).fetchone()
        return {
            "installation_id": key,
            "platform": row["platform"],
            "version": row["version"],
            "consent_version": row["consent_version"],
            "expires_at": row["expires_at"],
            "credential_pending": row["credential_hash"] != digest(token),
            "subscriptions": [
                r["cell_id"]
                for r in q(
                    "SELECT cell_id FROM @installation_subscriptions "
                    "WHERE installation_id=? ORDER BY cell_id",
                    (key,),
                ).fetchall()
            ],
            "preferences": {key: bool(preferences[key]) for key in PREFERENCES},
            "push_status": "not_enabled",
        }

    def _touch(self, q, row, now):
        expires = iso(instant(now) + timedelta(days=LIFETIME_DAYS))
        q(
            "UPDATE @installations SET last_seen_at=?,expires_at=? WHERE installation_id=?",
            (now, expires, row["installation_id"]),
        )
        return {**dict(row), "expires_at": expires}

    def register(self, platform, now):
        token, key = "ins_" + secrets.token_urlsafe(32), "inst_" + uuid4().hex
        with self.control.transaction() as q:
            # Idle installations are inaccessible after expiry and purged on new enrollment.
            q("DELETE FROM @installations WHERE expires_at<=?", (now,))
            q(
                "INSERT INTO @installations(installation_id,platform,credential_hash,"
                "consent_version,"
                "created_at,last_seen_at,expires_at) VALUES(?,?,?,?,?,?,?)",
                (
                    key,
                    platform,
                    digest(token),
                    CONSENT_VERSION,
                    now,
                    now,
                    iso(instant(now) + timedelta(days=LIFETIME_DAYS)),
                ),
            )
            q("INSERT INTO @installation_preferences(installation_id) VALUES(?)", (key,))
            row, _ = self._row(q, [token], now)
            return self._state(q, row, token), token

    def state(self, tokens, now):
        with self.control.transaction() as q:
            row, token = self._row(q, tokens, now)
            return self._state(q, self._touch(q, row, now), token), token

    def replace(self, tokens, now, version, *, subscriptions=None, preferences=None):
        with self.control.transaction() as q:
            row, token = self._row(q, tokens, now)
            state = self._state(q, row, token)
            same = (subscriptions is None or sorted(subscriptions) == state["subscriptions"]) and (
                preferences is None or preferences == state["preferences"]
            )
            if not same:
                if row["version"] != version:
                    raise ControlError("installation_version_conflict", 409)
                if subscriptions is not None:
                    dates = {
                        r["cell_id"]: r["subscribed_at"]
                        for r in q(
                            (
                                "SELECT cell_id,subscribed_at FROM "
                                "@installation_subscriptions WHERE installation_id=?"
                            ),
                            (row["installation_id"],),
                        ).fetchall()
                    }
                    q(
                        "DELETE FROM @installation_subscriptions WHERE installation_id=?",
                        (row["installation_id"],),
                    )
                    for cell in sorted(subscriptions):
                        q(
                            "INSERT INTO @installation_subscriptions VALUES(?,?,?)",
                            (row["installation_id"], cell, dates.get(cell, now)),
                        )
                if preferences is not None:
                    q(
                        "UPDATE @installation_preferences SET enabled=?,preventive_24h=?,"
                        "yellow_24h=?,updates=? WHERE installation_id=?",
                        (*[int(preferences[k]) for k in PREFERENCES], row["installation_id"]),
                    )
                q(
                    "UPDATE @installations SET version=version+1 WHERE installation_id=?",
                    (row["installation_id"],),
                )
            row, _ = self._row(q, [token], now)
            return self._state(q, self._touch(q, row, now), token)

    def revoke(self, tokens, now):
        with self.control.transaction() as q:
            row, _ = self._row(q, tokens, now)
            q("DELETE FROM @installations WHERE installation_id=?", (row["installation_id"],))

    def rotate(self, tokens, now):
        fresh = "ins_" + secrets.token_urlsafe(32)
        with self.control.transaction() as q:
            row, token = self._row(q, tokens, now)
            if row["credential_hash"] != digest(token):
                raise ControlError("confirm_rotation_first", 409)
            q(
                (
                    "UPDATE @installations SET pending_hash=?,pending_until=? "
                    "WHERE installation_id=?"
                ),
                (digest(fresh), iso(instant(now) + timedelta(minutes=5)), row["installation_id"]),
            )
        return fresh

    def confirm(self, tokens, now):
        with self.control.transaction() as q:
            row, token = self._row(q, tokens, now)
            if row["credential_hash"] != digest(token):
                q(
                    "UPDATE @installations SET credential_hash=?,"
                    "pending_hash=NULL,pending_until=NULL "
                    "WHERE installation_id=?",
                    (digest(token), row["installation_id"]),
                )
            return token
