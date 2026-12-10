"""Private Storage REST adapter; bounded requests, immutable hash-addressed objects."""

import re
from contextlib import nullcontext
from hashlib import sha256
from urllib.parse import urlsplit

import httpx

from .objects import ObjectIntegrityError
from .storage_errors import StorageUnavailable


class SupabaseObjectStore:
    def __init__(
        self,
        url: str,
        bucket: str,
        key: str,
        *,
        allow_loopback=False,
        client: httpx.Client | None = None,
        max_bytes=64 * 1024 * 1024,
    ):
        parsed = urlsplit(url)
        local = allow_loopback and parsed.hostname in {"127.0.0.1", "localhost", "::1"}
        if (parsed.scheme != "https" and not (local and parsed.scheme == "http")) or (
            not parsed.hostname
            or parsed.username
            or parsed.password
            or parsed.query
            or parsed.fragment
            or parsed.path not in {"", "/"}
        ):
            raise ValueError("El almacén exige una URL HTTPS de proyecto sin credenciales ni ruta.")
        if (
            not re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,62}", bucket)
            or not key
            or key.startswith("sb_publishable_")
        ):
            raise ValueError("Bucket o clave de almacén no válidos.")
        self._base, self._bucket, self._key = url.rstrip("/"), bucket, key
        self._client, self.max_bytes = client, max_bytes
        self._prefix = f"supabase-objects://{bucket}/sha256/"

    def __repr__(self):
        return "SupabaseObjectStore(<private>)"

    def _digest(self, uri):
        digest = uri.removeprefix(self._prefix)
        if not uri.startswith(self._prefix) or not re.fullmatch(r"[a-f0-9]{64}", digest):
            raise ObjectIntegrityError("Referencia de objeto externo no válida para este almacén.")
        return digest

    def _headers(self):
        headers = {
            "apikey": self._key,
            "Content-Type": "application/octet-stream",
            "x-upsert": "false",
        }
        # New secret keys are opaque, not JWTs; the gateway receives them only as apikey.
        if not self._key.startswith("sb_secret_"):
            headers["Authorization"] = "Bearer " + self._key
        return headers

    def _connection(self):
        return (
            nullcontext(self._client)
            if self._client
            else httpx.Client(timeout=httpx.Timeout(20, connect=5), follow_redirects=False)
        )

    def put(self, raw: bytes) -> str:
        if len(raw) > self.max_bytes:
            raise ObjectIntegrityError("El objeto supera el tamaño permitido.")
        digest = sha256(raw).hexdigest()
        uri = self._prefix + digest
        try:
            with self._connection() as client:
                response = client.post(
                    f"{self._base}/storage/v1/object/{self._bucket}/sha256/{digest}",
                    content=raw,
                    headers=self._headers(),
                    follow_redirects=False,
                )
                # A duplicate is only idempotent after independently checking the stored bytes.
                if response.status_code not in {200, 201, 400, 409}:
                    raise StorageUnavailable("No se pudo guardar el objeto externo.")
            if self.get(uri) != raw:
                raise ObjectIntegrityError("El almacén no conservó los bytes originales.")
            return uri
        except httpx.HTTPError:
            raise StorageUnavailable("No se pudo guardar el objeto externo.") from None

    def get(self, uri: str) -> bytes:
        digest = self._digest(uri)
        try:
            with (
                self._connection() as client,
                client.stream(
                    "GET",
                    f"{self._base}/storage/v1/object/authenticated/{self._bucket}/sha256/{digest}",
                    headers=self._headers(),
                    follow_redirects=False,
                ) as response,
            ):
                if response.status_code != 200:
                    raise StorageUnavailable("El objeto externo no está disponible.")
                data = bytearray()
                for part in response.iter_bytes():
                    data.extend(part)
                    if len(data) > self.max_bytes:
                        raise ObjectIntegrityError("El objeto externo supera el tamaño permitido.")
            raw = bytes(data)
            if sha256(raw).hexdigest() != digest:
                raise ObjectIntegrityError("El objeto externo no coincide con su hash.")
            return raw
        except httpx.HTTPError:
            raise StorageUnavailable("No se pudo leer el objeto externo.") from None
