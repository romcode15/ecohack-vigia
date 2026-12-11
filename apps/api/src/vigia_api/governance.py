"""Cuentas de gestión, sesiones privadas y publicación; mismo contrato SQLite/PostgreSQL."""

from __future__ import annotations

import hashlib
import hmac
import re
import secrets
import uuid
from contextlib import contextmanager
from datetime import timedelta

from .timeutil import canonical, instant, iso

SCHEMA = """
CREATE TABLE IF NOT EXISTS staff_users (
 user_id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('admin','moderator')), active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS one_staff_admin ON staff_users(role) WHERE role='admin';
CREATE TABLE IF NOT EXISTS staff_sessions (
 token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES staff_users(user_id),
 expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS report_publications (
 report_id TEXT PRIMARY KEY REFERENCES citizen_reports(report_id),
 status TEXT NOT NULL DEFAULT 'pending'
 CHECK(status IN ('pending','approved','rejected','withdrawn')),
 version INTEGER NOT NULL DEFAULT 0, human_override INTEGER NOT NULL DEFAULT 0,
 analysis_status TEXT NOT NULL DEFAULT 'waiting', analysis_until TEXT,
 reason TEXT NOT NULL DEFAULT '',
 decided_by TEXT, decided_at TEXT
);
CREATE TABLE IF NOT EXISTS moderation_audit (
 audit_id TEXT PRIMARY KEY, report_id TEXT, actor_id TEXT NOT NULL,
 action TEXT NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL, metadata TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS request_limits (
 bucket TEXT PRIMARY KEY, window_start TEXT NOT NULL, attempts INTEGER NOT NULL
);
"""


class ControlError(ValueError):
    def __init__(self, code: str, status: int = 400):
        self.code, self.status = code, status
        super().__init__(code)


def password_hash(password: str) -> str:
    if not 12 <= len(password) <= 128:
        raise ControlError("password_length")
    salt = secrets.token_hex(16)
    digest = hashlib.scrypt(
        password.encode(), salt=bytes.fromhex(salt), n=32768, r=8, p=3, maxmem=67108864
    )
    return f"scrypt:32768:8:3:{salt}:{digest.hex()}"


def password_matches(password: str, encoded: str) -> bool:
    try:
        parts = encoded.split(":")
        if len(parts) == 3 and parts[0] == "scrypt":
            _, salt, expected = parts
            n, r, p = 32768, 8, 1  # Solo lectura de hashes anteriores; no crea nuevos así.
        elif len(parts) == 6 and parts[:4] == ["scrypt", "32768", "8", "3"]:
            salt, expected = parts[4:]
            n, r, p = 32768, 8, 3
        else:
            return False
        actual = hashlib.scrypt(
            password.encode(), salt=bytes.fromhex(salt), n=n, r=r, p=p, maxmem=67108864
        ).hex()
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def public_user(row) -> dict:
    return {key: row[key] for key in ("user_id", "username", "role", "active")}


class Governance:
    def __init__(self, store):
        self.store = store
        self.pg = not hasattr(store, "connection")
        self.prefix = "vigia." if self.pg else ""

    @contextmanager
    def transaction(self):
        with self.store._connect() if self.pg else self.store.connection() as db:
            if not self.pg:
                db.execute("PRAGMA foreign_keys=ON")
                db.execute("BEGIN IMMEDIATE")

            def execute(sql, args=()):
                sql = sql.replace("@", self.prefix)
                if self.pg:
                    sql = sql.replace("?", "%s")
                return db.execute(sql, args)

            yield execute

    def initialize_sqlite(self):
        with self.store.connection() as db:
            db.executescript(SCHEMA)

    def limit(self, bucket: str, now: str, maximum: int, seconds: int = 300):
        start = iso(instant(now) - timedelta(seconds=seconds))
        with self.transaction() as q:
            row = q(
                "INSERT INTO @request_limits(bucket,window_start,attempts) VALUES(?,?,1) "
                "ON CONFLICT(bucket) DO UPDATE SET "
                "attempts=CASE WHEN @request_limits.window_start < ? THEN 1 "
                "ELSE @request_limits.attempts+1 END, "
                "window_start=CASE WHEN @request_limits.window_start < ? "
                "THEN excluded.window_start "
                "ELSE @request_limits.window_start END RETURNING attempts",
                (digest(bucket), now, start, start),
            ).fetchone()
        if row["attempts"] > maximum:
            raise ControlError("rate_limited", 429)

    def create_user(self, username: str, password: str, now: str, *, actor=None):
        username = username.strip().lower()
        if not re.fullmatch(r"[a-z0-9_]{3,40}", username):
            raise ControlError("invalid_username")
        encoded = password_hash(password)
        user = {
            "user_id": uuid.uuid4().hex,
            "username": username,
            "role": "moderator" if actor else "admin",
            "active": 1,
        }
        with self.transaction() as q:
            if actor:
                current = q("SELECT * FROM @staff_users WHERE user_id=?", (actor,)).fetchone()
                if not current or not current["active"] or current["role"] != "admin":
                    raise ControlError("forbidden", 403)
            elif q("SELECT user_id FROM @staff_users WHERE role='admin'").fetchone():
                raise ControlError("admin_already_exists", 409)
            if q("SELECT user_id FROM @staff_users WHERE username=?", (username,)).fetchone():
                raise ControlError("username_exists", 409)
            q(
                "INSERT INTO @staff_users VALUES(?,?,?,?,?,?)",
                (user["user_id"], username, encoded, user["role"], 1, now),
            )
            self._audit(
                q,
                None,
                actor or user["user_id"],
                "user_created",
                "Cuenta de gestión",
                now,
                {"user_id": user["user_id"], "role": user["role"]},
            )
        return user

    def login(self, username: str, password: str, now: str, origin: str):
        self.limit("login:" + origin, now, 20, 900)
        self.limit("account:" + username.lower(), now, 8, 900)
        with self.transaction() as q:
            row = q("SELECT * FROM @staff_users WHERE username=?", (username.lower(),)).fetchone()
        # Un usuario inexistente también realiza la operación costosa.
        encoded = row["password_hash"] if row else "scrypt:32768:8:3:" + "00" * 16 + ":" + "00" * 64
        if not password_matches(password, encoded) or not row or not row["active"]:
            raise ControlError("invalid_credentials", 401)
        token = secrets.token_urlsafe(32)
        with self.transaction() as q:
            q(
                "INSERT INTO @staff_sessions VALUES(?,?,?)",
                (digest(token), row["user_id"], iso(instant(now) + timedelta(hours=8))),
            )
        return token, public_user(row)

    def authenticate(self, token: str, now: str):
        if not token or len(token) > 128:
            raise ControlError("unauthorized", 401)
        with self.transaction() as q:
            row = q(
                "SELECT u.* FROM @staff_sessions s JOIN @staff_users u ON u.user_id=s.user_id "
                "WHERE s.token_hash=? AND s.expires_at>? AND u.active=1",
                (digest(token), now),
            ).fetchone()
        if not row:
            raise ControlError("unauthorized", 401)
        return public_user(row)

    def logout(self, token: str):
        with self.transaction() as q:
            q("DELETE FROM @staff_sessions WHERE token_hash=?", (digest(token),))

    def users(self):
        with self.transaction() as q:
            return [public_user(row) for row in q("SELECT * FROM @staff_users ORDER BY username")]

    def set_active(self, user_id: str, active: bool, actor: str, now: str):
        with self.transaction() as q:
            manager = q("SELECT * FROM @staff_users WHERE user_id=?", (actor,)).fetchone()
            if not manager or not manager["active"] or manager["role"] != "admin":
                raise ControlError("forbidden", 403)
            row = q("SELECT * FROM @staff_users WHERE user_id=?", (user_id,)).fetchone()
            if not row or row["role"] != "moderator":
                raise ControlError("moderator_not_found", 404)
            q("UPDATE @staff_users SET active=? WHERE user_id=?", (int(active), user_id))
            q("DELETE FROM @staff_sessions WHERE user_id=?", (user_id,))
            self._audit(
                q,
                None,
                actor,
                "user_enabled" if active else "user_disabled",
                "Cambio de acceso",
                now,
                {"user_id": user_id},
            )

    def ensure(self, report_id: str):
        with self.transaction() as q:
            if not q(
                "SELECT report_id FROM @citizen_reports WHERE report_id=?", (report_id,)
            ).fetchone():
                raise ControlError("report_not_found", 404)
            q(
                "INSERT INTO @report_publications(report_id) VALUES(?) ON CONFLICT DO NOTHING",
                (report_id,),
            )

    def claim_analysis(self, report_id, now):
        self.ensure(report_id)
        with self.transaction() as q:
            return (
                q(
                    "UPDATE @report_publications SET analysis_status='processing',analysis_until=? "
                    "WHERE report_id=? AND human_override=0 AND status='pending' AND "
                    "(analysis_status IN ('waiting','error') OR (analysis_status='processing' "
                    "AND analysis_until<=?)) RETURNING report_id",
                    (iso(instant(now) + timedelta(minutes=2)), report_id, now),
                ).fetchone()
                is not None
            )

    def publication_state(self, report_id):
        with self.transaction() as q:
            row = q(
                "SELECT status FROM @report_publications WHERE report_id=?", (report_id,)
            ).fetchone()
            return row["status"] if row else "pending"

    def analysis_queue(self, limit=20):
        with self.transaction() as q:
            return [
                dict(row)
                for row in q(
                    "SELECT r.report_id,r.hazard,r.description FROM @citizen_reports r "
                    "LEFT JOIN @report_publications p ON p.report_id=r.report_id "
                    "WHERE r.data_mode='real' AND COALESCE(p.status,'pending')='pending' "
                    "AND COALESCE(p.human_override,0)=0 AND COALESCE(p.analysis_status,'waiting') "
                    "IN ('waiting','error','processing') "
                    "ORDER BY r.received_at,r.report_id LIMIT ?",
                    (limit,),
                )
            ]

    def public_reports(
        self, mode, limit, cursor=None, hazard=None, *, as_of=None, legacy_public_categories=False
    ):
        # Demostraciones explícitas conservan su consulta para pruebas de interfaz/carga.
        if mode == "demonstration":
            return self.store.reports(mode, limit=limit, cursor=cursor, hazard=hazard)
        with self.transaction() as q:
            args = [mode]
            where = "r.data_mode=? AND p.status='approved'"
            # The published 0.1.1 APK rejects an entire page containing an unknown category.
            if legacy_public_categories:
                where += " AND r.hazard IN ('flood','landslide','road')"
            if hazard:
                where += " AND r.hazard=?"
                args.append(hazard)
            if cursor:
                anchor = q(
                    "SELECT r.received_at FROM @citizen_reports r JOIN @report_publications p "
                    "ON p.report_id=r.report_id WHERE r.report_id=? AND " + where,
                    (cursor, *args),
                ).fetchone()
                if not anchor:
                    raise ControlError("invalid_report_cursor")
                where += " AND (r.received_at,r.report_id) < (?,?)"
                args += [anchor["received_at"], cursor]
            rows = q(
                "SELECT r.report_id,r.hazard,r.cell_id,r.reported_at,r.received_at,r.review_status,"
                "r.data_mode,p.decided_by FROM @citizen_reports r JOIN @report_publications p "
                "ON p.report_id=r.report_id WHERE "
                + where
                + " ORDER BY r.received_at DESC,r.report_id DESC LIMIT ?",
                (*args, limit + 1),
            ).fetchall()
            from .incidents import public_for_report
            from .timeutil import utc_now

            reviewed = {
                r["report_id"]: public_for_report(q, r["report_id"], as_of or iso(utc_now()))
                for r in rows[:limit]
            }
        output = []
        for row in rows[:limit]:
            item = dict(row)
            item["publication_status"] = "approved"
            item["moderation_source"] = "gemini" if item.pop("decided_by") == "gemini" else "staff"
            if reviewed[item["report_id"]]:
                item["incident"] = reviewed[item["report_id"]]
            for key in ("reported_at", "received_at"):
                item[key] = (
                    iso(instant(item[key])) if isinstance(item[key], str) else iso(item[key])
                )
            output.append(item)
        return output, rows[limit - 1]["report_id"] if len(rows) > limit else None

    def queue(self, status: str = "pending", mode: str = "real", limit=100):
        with self.transaction() as q:
            # También incluye reportes anteriores que aún no tienen fila de publicación.
            rows = q(
                "SELECT r.*,COALESCE(p.status,'pending') AS publication_status,"
                "COALESCE(p.version,0) AS version,"
                "COALESCE(p.analysis_status,'waiting') AS analysis_status,"
                "p.reason,p.decided_by,p.decided_at FROM @citizen_reports r "
                "LEFT JOIN @report_publications p "
                "ON p.report_id=r.report_id WHERE r.data_mode=? AND COALESCE(p.status,'pending')=? "
                "ORDER BY r.received_at DESC,r.report_id DESC LIMIT ?",
                (mode, status, limit),
            ).fetchall()
        return [
            {
                k: (iso(v) if hasattr(v, "tzinfo") else v)
                for k, v in dict(row).items()
                if k not in {"submission_key", "imported_from"}
            }
            for row in rows
        ]

    @staticmethod
    def _audit(q, report, actor, action, reason, now, metadata):
        q(
            "INSERT INTO @moderation_audit VALUES(?,?,?,?,?,?,?)",
            (uuid.uuid4().hex, report, actor, action, reason, now, canonical(metadata)),
        )

    def decide(self, report_id, decision, reason, actor, now, *, version=None, analysis=None):
        self.ensure(report_id)
        with self.transaction() as q:
            if actor != "gemini":
                reviewer = q("SELECT * FROM @staff_users WHERE user_id=?", (actor,)).fetchone()
                if not reviewer or not reviewer["active"]:
                    raise ControlError("forbidden", 403)
            row = q(
                "SELECT * FROM @report_publications WHERE report_id=?"
                + (" FOR UPDATE" if self.pg else ""),
                (report_id,),
            ).fetchone()
            if actor == "gemini" and (row["human_override"] or row["analysis_status"] == "done"):
                return False
            if actor != "gemini" and row["version"] != version:
                raise ControlError("stale_decision", 409)
            q(
                "UPDATE @report_publications SET status=?,version=version+1,human_override=?,"
                "analysis_status=?,reason=?,decided_by=?,decided_at=? WHERE report_id=?",
                (
                    decision,
                    int(actor != "gemini"),
                    "done" if actor == "gemini" else "human_override",
                    reason,
                    actor,
                    now,
                    report_id,
                ),
            )
            self._audit(
                q,
                report_id,
                actor,
                decision,
                reason,
                now,
                {**(analysis or {}), "version": row["version"] + 1},
            )
            if decision != "approved":
                from .incidents import withdraw_report

                withdraw_report(q, report_id, now, actor)
        return True

    def analysis_failed(self, report_id, code, now):
        self.ensure(report_id)
        with self.transaction() as q:
            changed = q(
                "UPDATE @report_publications SET analysis_status='error' WHERE report_id=? "
                "AND human_override=0 AND status='pending'",
                (report_id,),
            ).rowcount
            if changed:
                self._audit(q, report_id, "gemini", "analysis_unavailable", code, now, {})

    def audit(self, report_id):
        with self.transaction() as q:
            return [
                dict(row)
                for row in q(
                    "SELECT a.*,u.username AS actor_username FROM @moderation_audit a "
                    "LEFT JOIN @staff_users u ON u.user_id=a.actor_id WHERE a.report_id=? "
                    "ORDER BY a.created_at,a.audit_id",
                    (report_id,),
                )
            ]
