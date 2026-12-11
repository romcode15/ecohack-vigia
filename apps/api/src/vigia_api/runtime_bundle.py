"""Reproducible, allowlisted API/worker bundles. No credentials, runtime DB or raw DEM tiles."""

import argparse
import hashlib
import os
import re
import shutil
import stat
import subprocess
import zipfile
from pathlib import Path, PurePosixPath

from .config import REPO_ROOT
from .timeutil import canonical, load_json

MAX_FILES = 160
MAX_BYTES = 128 * 1024 * 1024


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def safe_name(name):
    path = PurePosixPath(name)
    if (
        not name
        or "\\" in name
        or ":" in name
        or path.is_absolute()
        or path.as_posix() != name
        or any(
            part in {"..", ".", ""}
            or part.endswith((".", " "))
            or re.fullmatch(r"(?i)(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\..*)?", part)
            for part in name.split("/")
        )
    ):
        raise ValueError("Ruta no válida dentro del paquete.")
    return path


def selected_data(profile, root):
    catalog_path = "data/pilot/candidates.json"
    catalog = load_json((root / catalog_path).read_bytes())
    pilot = next(p for p in catalog["candidates"] if p["id"] == "damas-alluriquin")
    manifest_name = pilot["terrain_manifest"]
    safe_name(manifest_name)
    manifest = load_json((root / manifest_name).read_bytes())
    folder = PurePosixPath(manifest_name).parent
    files = {
        name: root / name
        for name in [
            catalog_path,
            "contracts/risk-cells.schema.json",
            "data/territory/report-zones.geojson",
            manifest_name,
        ]
    }
    for name in [str(folder / "basin.geojson"), str(folder / "streams.geojson")]:
        raw = (root / name).read_bytes()
        if digest(raw) != manifest["files"][name]:
            raise ValueError("Un producto territorial no coincide con su manifiesto.")
        files[name] = root / name
    if profile == "worker":
        files["data/pilot/index-design.v0.1.json"] = root / "data/pilot/index-design.v0.1.json"
        name = "data/pilot/index-design.operational.v0.1.json"
        files[name] = root / name
        osm = manifest["plan"]["osm_body"]
        safe_name(osm)
        if digest((root / osm).read_bytes()) != manifest["inputs"]["osm"]["sha256"]:
            raise ValueError("Los cauces OSM no coinciden con la referencia.")
        files[osm] = root / osm
        for raster in ["dem", "d8", "slope", "hand-1km2", "channels", "upstream-area"]:
            name = f"data/terrain/derived/{manifest['run_id']}/{raster}.tif"
            safe_name(name)
            candidates = [
                root / name,
                root / "data/evidence/preventive-terrain" / manifest["run_id"] / f"{raster}.tif",
                root / "data/evidence/basin-weather/terrain" / manifest["run_id"] / f"{raster}.tif",
            ]
            source = next((p for p in candidates if p.is_file()), None)
            if source is None or digest(source.read_bytes()) != manifest["files"][name]:
                raise ValueError("Falta un ráster verificable requerido: " + raster)
            files[name] = source
    return files


def build_bundle(profile, output, *, root=REPO_ROOT):
    if profile not in {"api", "worker"}:
        raise ValueError("Perfil no válido.")
    root, output = Path(root).resolve(), Path(output).resolve()
    if output.exists():
        raise ValueError("El paquete de salida ya existe; conservar las entregas anteriores.")
    selected = selected_data(profile, root)
    package = root / "apps/api/src/vigia_api"
    for source in sorted(package.rglob("*")):
        if source.is_file() and (
            source.suffix == ".py"
            or (source.parent == package / "admin_ui" and source.suffix in {".js", ".html", ".css"})
        ):
            selected["src/vigia_api/" + source.relative_to(package).as_posix()] = source
    for source in sorted((root / "apps/api/migrations/postgres").glob("*.sql")):
        selected["migrations/postgres/" + source.name] = source
    for name in ["pyproject.toml", "uv.lock"]:
        selected[name] = root / "apps/api" / name
    payloads = {}
    for name, source in selected.items():
        safe_name(name)
        if source.is_symlink() or not source.resolve().is_relative_to(root):
            raise ValueError("El paquete no puede incluir enlaces o archivos externos.")
        raw = source.read_bytes()
        payloads[name] = (
            raw.replace(b"\r\n", b"\n")
            if name.startswith(("src/", "migrations/")) or name in {"pyproject.toml", "uv.lock"}
            else raw
        )
    cached = root / ".cache/uv" / ("uv.exe" if os.name == "nt" else "uv")
    uv = str(cached) if cached.is_file() else shutil.which("uv")
    if not uv:
        raise ValueError("Se necesita uv para exportar el lock sin resolver dependencias nuevas.")
    args = [
        uv,
        "export",
        "--project",
        "apps/api",
        "--locked",
        "--offline",
        "--no-header",
        "--no-dev",
        "--group",
        "postgres",
        "--format",
        "requirements.txt",
    ]
    if profile == "worker":
        args.extend(["--group", "geo"])
    result = subprocess.run(args, cwd=root, capture_output=True, check=False)
    if result.returncode:
        raise ValueError("No se pudo exportar el lock del perfil; no se generó el paquete.")
    payloads["requirements.txt"] = result.stdout
    payloads["app.py"] = (
        b"import os\nfrom pathlib import Path\n"
        b"os.environ.setdefault('VIGIA_DATA_ROOT', str(Path(__file__).resolve().parent))\n"
        b"from vigia_api.main import create_app\napp = create_app()\n"
    )
    manifest = {
        "version": 1,
        "profile": profile,
        "nature": "Runtime assets; terrain remains exploratory, not field-validated.",
        "files": {
            name: {"sha256": digest(raw), "bytes": len(raw)}
            for name, raw in sorted(payloads.items())
        },
    }
    payloads["bundle.json"] = (canonical(manifest) + "\n").encode()
    if len(payloads) > MAX_FILES or sum(map(len, payloads.values())) > MAX_BYTES:
        raise ValueError("El paquete supera los límites previstos.")
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, "x", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, raw in sorted(payloads.items()):
            info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            archive.writestr(info, raw)
    return {
        "profile": profile,
        "sha256": digest(output.read_bytes()),
        "files": len(payloads),
        "uncompressed_bytes": sum(map(len, payloads.values())),
    }


def restore_bundle(archive_path, destination, expected_sha256):
    archive_path, destination = Path(archive_path), Path(destination)
    if destination.exists():
        raise ValueError("Restaurar requiere un directorio nuevo; no se sobrescriben archivos.")
    if not re.fullmatch(r"[a-f0-9]{64}", expected_sha256 or ""):
        raise ValueError("Se requiere el SHA-256 publicado del paquete.")
    if (
        archive_path.stat().st_size > MAX_BYTES
        or digest(archive_path.read_bytes()) != expected_sha256
    ):
        raise ValueError("El paquete no coincide con el hash esperado o supera el límite.")
    with zipfile.ZipFile(archive_path) as archive:
        infos = archive.infolist()
        names = [info.filename for info in infos]
        if len(names) != len(set(names)) or len(names) > MAX_FILES:
            raise ValueError("Entradas repetidas o demasiados archivos en el paquete.")
        if sum(info.file_size for info in infos) > MAX_BYTES:
            raise ValueError("El paquete expandido supera el límite.")
        for info in infos:
            safe_name(info.filename)
            if info.is_dir() or stat.S_ISLNK(info.external_attr >> 16):
                raise ValueError("El paquete solo admite archivos regulares.")
        manifest = load_json(archive.read("bundle.json"))
        if manifest["version"] != 1 or manifest["profile"] not in {"api", "worker"}:
            raise ValueError("Manifiesto de paquete no compatible.")
        if set(names) != set(manifest["files"]) | {"bundle.json"}:
            raise ValueError("Inventario incompleto o archivos no declarados.")
        data = {}
        for name, record in manifest["files"].items():
            raw = archive.read(name)
            if digest(raw) != record["sha256"] or len(raw) != record["bytes"]:
                raise ValueError("Un archivo no conserva su hash o tamaño: " + name)
            data[name] = raw
        # Validate every entry before creating the destination.
        destination.mkdir(parents=True, exist_ok=False)
        for name, raw in data.items():
            target = destination / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(raw)
        (destination / "bundle.json").write_text(canonical(manifest) + "\n", encoding="utf-8")
    return {"profile": manifest["profile"], "files": len(data), "sha256": expected_sha256}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    build = sub.add_parser("build")
    build.add_argument("--profile", choices=["api", "worker"], required=True)
    build.add_argument("--output", type=Path, required=True)
    restore = sub.add_parser("restore")
    restore.add_argument("--archive", type=Path, required=True)
    restore.add_argument("--destination", type=Path, required=True)
    restore.add_argument("--sha256", required=True)
    args = parser.parse_args(argv)
    result = (
        build_bundle(args.profile, args.output)
        if args.command == "build"
        else restore_bundle(args.archive, args.destination, args.sha256)
    )
    print(canonical(result))


if __name__ == "__main__":
    main()
