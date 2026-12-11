"""Almacén de objetos para los bytes originales (H09).

Los originales se guardan por su SHA-256 y nunca se sobrescriben: una URI identifica siempre los
mismos bytes. Esta implementación local sirve para desarrollo y pruebas; en la Subfase C se añade
la de Supabase Storage con el mismo contrato.
"""

from __future__ import annotations

import hashlib
import os
import re
import tempfile
from pathlib import Path
from typing import Protocol

LOCAL_SCHEME = "local-objects://sha256/"
_SHA = re.compile(r"[0-9a-f]{64}")


class ObjectStore(Protocol):
    def put(self, raw: bytes) -> str:
        """Guarda los bytes sin modificarlos y devuelve su URI estable."""

    def get(self, uri: str) -> bytes:
        """Devuelve los bytes de la URI, comprobando su hash."""


class ObjectIntegrityError(ValueError):
    pass


class LocalObjectStore:
    def __init__(self, root: Path):
        self.root = root

    def _path(self, digest: str) -> Path:
        return self.root / digest[:2] / digest

    def put(self, raw: bytes) -> str:
        digest = hashlib.sha256(raw).hexdigest()
        path = self._path(digest)
        if path.exists():
            if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
                raise ObjectIntegrityError("Un objeto guardado no coincide con su hash.")
            return LOCAL_SCHEME + digest
        path.parent.mkdir(parents=True, exist_ok=True)
        # Escritura atómica: un archivo a medias nunca queda con el nombre definitivo.
        # Un nombre único también entre hilos del mismo proceso evita perder el temporal
        # de otra petición cuando ambas guardan el mismo objeto.
        with tempfile.NamedTemporaryFile(dir=path.parent, prefix=".partial-", delete=False) as file:
            temporary = Path(file.name)
            file.write(raw)
        try:
            os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)
        return LOCAL_SCHEME + digest

    def get(self, uri: str) -> bytes:
        if not uri.startswith(LOCAL_SCHEME) or not _SHA.fullmatch(uri[len(LOCAL_SCHEME) :]):
            raise ObjectIntegrityError("URI de objeto no válida para el almacén local.")
        digest = uri[len(LOCAL_SCHEME) :]
        path = self._path(digest)
        if not path.is_file():
            raise ObjectIntegrityError("El objeto referenciado no está en el almacén.")
        raw = path.read_bytes()
        if hashlib.sha256(raw).hexdigest() != digest:
            raise ObjectIntegrityError("Un objeto guardado no coincide con su hash.")
        return raw
