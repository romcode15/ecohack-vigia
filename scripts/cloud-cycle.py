"""One bounded, operational cycle. Credentials are supplied only by the job environment."""

import json
import sys
from datetime import UTC, datetime
from pathlib import Path

from vigia_api.alert_engine import reconcile
from vigia_api.config import Settings
from vigia_api.publication import refresh_shared
from vigia_api.storage import open_storage


def main():
    config = Settings.from_env(component="worker")
    if not config.database_url or config.object_backend != "supabase":
        raise ValueError(
            "A cloud cycle requires PostgreSQL and private external objects."
        )
    if config.channel != "publico" or config.risk_mode != "operational":
        raise ValueError("A cloud cycle requires the public operational configuration.")
    store = open_storage(config)
    store.initialize()
    cycle = refresh_shared(store, execution_mode="operational")
    notices = reconcile(store)
    result = {
        "checked_at": datetime.now(UTC).isoformat(),
        "code_revision": config.code_revision,
        "cycle": cycle,
        "alerts": notices,
        "notification_transport": "test_only",
        "provider_requests_sent": 0,
    }
    destination = Path("tmp/cloud-cycle-result.json")
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(result, indent=2) + "\n", encoding="utf8")
    print(json.dumps(result))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        # Remote/provider errors may contain connection material: do not serialize them.
        print(
            json.dumps({"status": "failed", "error_type": type(exc).__name__}),
            file=sys.stderr,
        )
        raise SystemExit(1) from None
