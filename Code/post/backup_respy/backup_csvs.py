"""Back up the CSV data the app frontends write below INPUT_DIR (app/output_data; see README.md).

For every .csv file, with <rel> = its path relative to INPUT_DIR:
  - copy it to BACKUP_DIR/<rel>, unless an identical backup is there already
  - if the backup differs (the app overwrote or extended the file since the last backup), keep the old backup as
    <stem>.<its modification time>.csv and copy the current file to BACKUP_DIR/<rel>
  - skip it for now if it was modified less than MIN_AGE_SECS ago (the app may still be writing it)
"""
import argparse
import logging
import sys
from pathlib import Path

from backup_files import (SourceChangedError, copy_file, find_files, is_settled, same_content,
                          seconds_since_modified, version_path)

"""
SETTINGS (defaults; the command line arguments override them)
"""
INPUT_DIR = Path(__file__).resolve().parents[2] / "app" / "output_data"   # where the app writes its CSVs
BACKUP_DIR = Path("csv_backup")       # placeholder
MIN_AGE_SECS = 60                     # files modified more recently than this are still being written: skipped
EXTENSIONS = {".csv"}

"""
LOGGING
"""
log = logging.getLogger(__name__)


"""
MAIN
"""
def parse_args():
    parser = argparse.ArgumentParser(description="Back up the CSV data written by the app frontends.")
    parser.add_argument("--input", type=Path, default=INPUT_DIR,
                        help=f"directory searched recursively for .csv files (default: {INPUT_DIR})")
    parser.add_argument("--backup", type=Path, default=BACKUP_DIR,
                        help=f"directory the .csv files are copied to (default: {BACKUP_DIR})")
    parser.add_argument("--min_age", "--min-age", type=float, default=MIN_AGE_SECS,
                        help=f"skip files modified less than this many seconds ago (default: {MIN_AGE_SECS})")
    return parser.parse_args()


def main():
    args = parse_args()

    logging.basicConfig(level=logging.INFO, format="%(message)s")

    if not args.input.is_dir():
        log.error("Input directory not found: %s", args.input.resolve())
        return 1

    files = find_files(args.input, EXTENSIONS, exclude_dirs=[args.backup])
    log.info("Found %d CSV file(s) in %s", len(files), args.input.resolve())

    n_new = n_updated = n_present = n_pending = n_failed = 0
    for src in files:
        rel = src.relative_to(args.input)
        dst = args.backup / rel
        try:
            exists = dst.exists()
            if exists and same_content(src, dst):
                n_present += 1
                continue

            if not is_settled(src, args.min_age):
                log.warning("WARNING: %s: modified %.0f s ago, probably still being written; "
                            "run the backup again later", rel, seconds_since_modified(src))
                n_pending += 1
                continue

            if exists:
                old = version_path(dst)
                dst.rename(old)
                copy_file(src, dst)
                log.info("Updated %s (previous backup kept as %s)", rel, old.name)
                n_updated += 1
            else:
                copy_file(src, dst)
                log.info("Copied %s", rel)
                n_new += 1
        except SourceChangedError:
            log.warning("WARNING: %s: changed while copying, probably still being written; "
                        "run the backup again later", rel)
            n_pending += 1
        except OSError as e:
            log.error("ERROR: %s: %s", rel, e)
            n_failed += 1

    log.info("\nDone: %d new, %d updated (previous backup kept), %d already backed up, %d still being written, "
             "%d error(s)", n_new, n_updated, n_present, n_pending, n_failed)
    return 1 if n_failed or n_pending else 0


if __name__ == "__main__":
    sys.exit(main())
