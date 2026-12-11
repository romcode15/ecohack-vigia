"""Single-origin HTTPS entrypoint for the allowlisted API + Expo Web artifact."""

import json
import os
import sys
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "src"))
os.environ["VIGIA_DATA_ROOT"] = str(ROOT)
ca = ROOT / "certs/supabase-ca.crt"
if not ca.is_file():
    raise RuntimeError("The verified database CA is missing from the service artifact.")
for name in ("VIGIA_DATABASE_URL", "VIGIA_WORKER_DATABASE_URL"):
    if os.environ.get(name):
        parsed = urlsplit(os.environ[name])
        query = dict(parse_qsl(parsed.query))
        query.update(sslmode="verify-full", sslrootcert=str(ca))
        os.environ[name] = urlunsplit(parsed._replace(query=urlencode(query)))

from fastapi import HTTPException, Request  # noqa: E402
from fastapi.responses import FileResponse  # noqa: E402
from vigia_api.main import create_app  # noqa: E402

app = create_app()
release = json.loads((ROOT / "release.json").read_text(encoding="utf8"))


@app.get("/api/v1/release", include_in_schema=False)
def deployed_release():
    return release


@app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
def frontend(path: str, request: Request):
    # CDN serves public/ assets. Only browser navigations may fall back to the SPA.
    first = path.split("/", 1)[0]
    if first in {"api", "admin", "health", "ready", "docs", "redoc", "openapi.json"}:
        raise HTTPException(404)
    if "." in path.rsplit("/", 1)[-1] or "text/html" not in request.headers.get(
        "accept", ""
    ):
        raise HTTPException(404)
    index = ROOT / "public/index.html"
    if not index.is_file():
        raise HTTPException(404)
    return FileResponse(index, headers={"Cache-Control": "no-cache"})
