"""Shared helpers of backup_videos.py and backup_csvs.py: finding files, checking they are complete, copying them."""
import filecmp
import logging
import os
import shutil
import time
from datetime import datetime

"""
LOGGING
"""
log = logging.getLogger(__name__)


"""
FINDING FILES
"""
def find_files(input_dir, extensions, exclude_dirs):
    """Return all files below input_dir with one of the extensions (lower case, with dot; empty = any file).

    Skips hidden files (names starting with '.', e.g. unfinished .partial copies) and files inside exclude_dirs
    (a backup directory inside the input directory).
    """
    exclude_dirs = [d.resolve() for d in exclude_dirs]
    return sorted(
        p for p in input_dir.rglob("*")
        if p.is_file() and not p.name.startswith(".")
        and (not extensions or p.suffix.lower() in extensions)
        and not any(p.resolve().is_relative_to(d) for d in exclude_dirs)
    )


def seconds_since_modified(path):
    return time.time() - path.stat().st_mtime


FUTURE_TOLERANCE_SECS = 60


def is_settled(path, min_age_secs):
    """True if path was last modified at least min_age_secs ago, i.e. it is most likely no longer being written.

    A modification time more than FUTURE_TOLERANCE_SECS in the future (clock changed, file copied from another PC)
    also counts as settled: otherwise the file would be postponed on every run until the clock catches up.
    """
    age = seconds_since_modified(path)
    return age >= min_age_secs or age < -FUTURE_TOLERANCE_SECS


"""
COMPARING
"""
def same_size(a, b):
    return a.stat().st_size == b.stat().st_size


def same_content(a, b):
    """True if a and b have identical bytes (reads both files; meant for small files)."""
    return filecmp.cmp(a, b, shallow=False)


"""
COPYING
"""
class SourceChangedError(OSError):
    """The source file changed while it was being copied (it is still being written)."""


def copy_file(src, dst):
    """Copy src to dst (with timestamps), atomically: dst only ever appears complete.

    The copy is written to a hidden .<name>.partial file next to dst and renamed once it is complete and matches
    src in size. Raises SourceChangedError if src changed during the copy (the partial copy is removed).
    """
    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp = dst.with_name(f".{dst.name}.partial")
    before = src.stat()
    try:
        shutil.copy2(src, tmp)
        after = src.stat()
        if (after.st_size, after.st_mtime_ns) != (before.st_size, before.st_mtime_ns):
            raise SourceChangedError(f"{src} changed while it was being copied")
        if tmp.stat().st_size != after.st_size:
            raise OSError(f"copy of {src} is incomplete ({tmp.stat().st_size} of {after.st_size} bytes)")
        os.replace(tmp, dst)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


def version_path(path):
    """Return a free name for an older version of path: <stem>.<its modification time><suffix>.

    E.g. trialData.csv last modified 2026-12-04 15:30:12 -> trialData.20261204-153012.csv
    (-2, -3, ... appended if that name is taken).
    """
    stamp = datetime.fromtimestamp(path.stat().st_mtime).strftime("%Y%m%d-%H%M%S")
    candidate = path.with_name(f"{path.stem}.{stamp}{path.suffix}")
    n = 2
    while candidate.exists():
        candidate = path.with_name(f"{path.stem}.{stamp}-{n}{path.suffix}")
        n += 1
    return candidate


"""
SUMMARY
"""
def size_text(n_bytes):
    """Return a byte count as text, e.g. 1.4 GB."""
    for unit in ("B", "KB", "MB", "GB"):
        if n_bytes < 1000 or unit == "GB":
            return f"{n_bytes:.0f} {unit}" if unit == "B" else f"{n_bytes:.1f} {unit}"
        n_bytes /= 1000
