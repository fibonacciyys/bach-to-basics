"""
/builtin/scores        - list built-in score files (.mxl/.musicxml/.xml) from BUILTIN_SCORES_DIR
/builtin/scores/{name} - download one built-in score file

The directory is configurable via the BUILTIN_SCORES_DIR env var (default
"./scores", i.e. backend/scores when running from the backend directory).
Docker deployments mount a host directory there read-only, e.g. in
docker-compose.yml:

    environment:
      - BUILTIN_SCORES_DIR=/app/scores
    volumes:
      - ${HOST_SCORES_DIR:-./backend/scores}:/app/scores:ro
"""
import logging
import os
import re
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

logger = logging.getLogger(__name__)
router = APIRouter()

# MusicXML container variants accepted by the built-in library. Mirrors the
# upload allowlist used by /transcribe (see transcribe._XML_EXTS).
_EXTS = {".mxl", ".musicxml", ".xml"}
# Sanity caps: don't enumerate (or serve) absurdly many / large files.
_MAX_SCORES = 500
_MAX_FILE_BYTES = 50 * 1024 * 1024  # 50 MB


def _scores_dir() -> Path:
    raw = (os.environ.get("BUILTIN_SCORES_DIR") or "./scores").strip()
    return Path(raw).expanduser().resolve()


def _title_from_stem(stem: str) -> str:
    """Derive a human-friendly title from the filename stem."""
    pretty = re.sub(r"[_\-]+", " ", stem).strip()
    return pretty[:200] or "Untitled"


def _is_within(child: Path, parent: Path) -> bool:
    try:
        child.relative_to(parent)
        return True
    except ValueError:
        return False


@router.get("/scores")
async def list_scores():
    """List the built-in scores (.mxl/.musicxml/.xml, top level of the dir)."""
    d = _scores_dir()
    if not d.is_dir():
        return {"count": 0, "scores": [], "configured": False}

    items = []
    try:
        for p in d.iterdir():
            if len(items) >= _MAX_SCORES:
                break
            if not (p.is_file() and p.suffix.lower() in _EXTS):
                continue
            try:
                stat = p.stat()
            except OSError:
                continue
            if stat.st_size > _MAX_FILE_BYTES:
                logger.warning("Skipping oversized built-in score: %s", p)
                continue
            items.append(
                {
                    "filename": p.name,
                    "title": _title_from_stem(p.stem),
                    "sizeBytes": stat.st_size,
                }
            )
    except OSError:
        logger.exception("Failed listing built-in scores dir %s", d)
        raise HTTPException(status_code=500, detail="Failed to list built-in scores")

    items.sort(key=lambda i: i["title"].lower())
    return {"count": len(items), "scores": items, "configured": True}


@router.get("/scores/{filename}")
async def get_score(filename: str):
    """Download one built-in score. The browser then imports it like an upload."""
    # Path-traversal guards: reject separators / parent refs, known exts only.
    if "/" in filename or "\\" in filename or ".." in filename or not filename.strip():
        raise HTTPException(status_code=400, detail="Invalid filename")
    ext = Path(filename).suffix.lower()
    if ext not in _EXTS:
        raise HTTPException(status_code=422, detail="Only .mxl/.musicxml/.xml files are served")

    d = _scores_dir()
    target = (d / filename).resolve()
    if not _is_within(target, d):
        raise HTTPException(status_code=400, detail="Invalid filename")
    if not target.is_file():
        raise HTTPException(status_code=404, detail="Score not found")
    if target.stat().st_size > _MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="Score too large (max 50 MB)")

    # Compressed (.mxl) vs uncompressed MusicXML have distinct media types;
    # the browser import path only cares about the file extension, but keep
    # the headers correct anyway.
    media_type = (
        "application/vnd.recordare.musicxml"
        if ext == ".mxl"
        else "application/vnd.recordare.musicxml+xml"
    )
    return FileResponse(
        target,
        media_type=media_type,
        filename=target.name,
        headers={"Cache-Control": "no-store"},
    )
