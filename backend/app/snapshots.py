"""Raw NOAA snapshots on disk (data/samples, data/demo) are stored gzipped: NOAA JSON compresses
~10x, which keeps the repository small. Bytes are unchanged after decompression, so the files are
still the exact payloads NOAA (or the archive) served."""

from __future__ import annotations

import gzip
from pathlib import Path


def write_snapshot(path: Path, data: bytes) -> Path:
    """Write `data` to `<path>.gz` (mtime fixed at 0 so identical data gives identical files)."""
    out = path.with_name(path.name + ".gz")
    out.write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
    return out


def read_snapshot(path: Path) -> bytes | None:
    """Return the bytes of `path`, reading `<path>.gz` if that is what's stored. None if neither exists."""
    gz = path.with_name(path.name + ".gz")
    if gz.exists():
        return gzip.decompress(gz.read_bytes())
    if path.exists():
        return path.read_bytes()
    return None
