"""Back up the VideoSync Pro videos below INPUT_DIR (see README.md).

For every video file, with <rel> = its path relative to INPUT_DIR:
  - copy it to BACKUP_DIR/<rel>, unless a backup of the same size is there already
  - never replace a backup that differs (a warning is logged instead)
  - skip it for now if it was modified less than MIN_AGE_SECS ago (VideoSync Pro may still be recording it)
"""
import argparse
import logging
import sys
from pathlib import Path

from backup_files import (SourceChangedError, copy_file, find_files, is_settled, same_size,
                          seconds_since_modified, size_text)

"""
SETTINGS (defaults; the command line arguments override them)
"""
INPUT_DIR = Path("videos")            # placeholder: VideoSync Pro recording folder
BACKUP_DIR = Path("video_backup")     # placeholder
MIN_AGE_SECS = 120                    # files modified more recently than this are still being recorded: skipped
EXTENSIONS = {".mp4", ".avi", ".mov", ".mkv", ".wmv", ".asf", ".m4v", ".mts"}   # empty set = back up every file

"""
LOGGING
"""
log = logging.getLogger(__name__)


"""
MAIN
"""
def parse_args():
    parser = argparse.ArgumentParser(description="Back up the VideoSync Pro videos in a directory.")
    parser.add_argument("--input", type=Path, default=INPUT_DIR,
                        help=f"directory searched recursively for videos (default: {INPUT_DIR})")
    parser.add_argument("--backup", type=Path, default=BACKUP_DIR,
                        help=f"directory the videos are copied to (default: {BACKUP_DIR})")
    parser.add_argument("--min_age", "--min-age", type=float, default=MIN_AGE_SECS,
                        help=f"skip videos modified less than this many seconds ago (default: {MIN_AGE_SECS})")
    return parser.parse_args()


def main():
    args = parse_args()

    logging.basicConfig(level=logging.INFO, format="%(message)s")

    if not args.input.is_dir():
        log.error("Input directory not found: %s", args.input.resolve())
        return 1

    videos = find_files(args.input, EXTENSIONS, exclude_dirs=[args.backup])
    log.info("Found %d video(s) in %s", len(videos), args.input.resolve())

    n_copied = n_present = n_pending = n_failed = 0
    bytes_copied = 0
    for src in videos:
        rel = src.relative_to(args.input)
        dst = args.backup / rel
        try:
            if dst.exists():
                if same_size(src, dst):
                    n_present += 1
                else:
                    log.warning("WARNING: %s: backup exists but differs from the video, not replacing it", rel)
                    n_failed += 1
                continue

            if not is_settled(src, args.min_age):
                log.warning("WARNING: %s: modified %.0f s ago, probably still recording; run the backup again later",
                            rel, seconds_since_modified(src))
                n_pending += 1
                continue

            size = src.stat().st_size
            log.info("Copying %s (%s) ...", rel, size_text(size))
            copy_file(src, dst)
            bytes_copied += size
            n_copied += 1
        except SourceChangedError:
            log.warning("WARNING: %s: changed while copying, probably still recording; run the backup again later",
                        rel)
            n_pending += 1
        except OSError as e:
            log.error("ERROR: %s: %s", rel, e)
            n_failed += 1

    log.info("\nDone: %d copied (%s), %d already backed up, %d still recording, %d error(s)",
             n_copied, size_text(bytes_copied), n_present, n_pending, n_failed)
    return 1 if n_failed or n_pending else 0


if __name__ == "__main__":
    sys.exit(main())
