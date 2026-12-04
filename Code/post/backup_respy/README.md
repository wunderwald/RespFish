# backup_respy

Backs up the data recorded on the Presentation PC, which runs the app ([`app/`](../../app/)) and the video recorder
(Mangold VideoSync Pro). Meant to be run after each recording session: files that are already backed up are skipped,
so only new or changed ones are copied. Two independent scripts:

| Script | Backs up | Into |
|---|---|---|
| `backup_videos.py` | the VideoSync Pro videos | `BACKUP_DIR/<path relative to INPUT_DIR>` |
| `backup_csvs.py` | the CSV data of the app frontends (`app/output_data/`) | `BACKUP_DIR/<path relative to INPUT_DIR>` |

On Windows, use the launchers `backup_videos.bat` / `backup_csvs.bat`, which hold the settings at the top. Only the
Python standard library is used (Python 3.9+), so any `python` works; no virtual environment is needed.

Neither script ever deletes anything: files removed from the input stay in the backup, and an existing backup is never
overwritten (`backup_csvs.py` keeps it as an older version instead).

## backup_videos.py

```
python backup_videos.py [--input DIR] [--backup DIR] [--min_age SECS]
```

| Argument | Default (constant in `backup_videos.py`) | |
|---|---|---|
| `--input` | `INPUT_DIR` | VideoSync Pro's recording folder, searched recursively for videos |
| `--backup` | `BACKUP_DIR` | directory the videos are copied to |
| `--min_age` | `MIN_AGE_SECS = 120` | skip videos modified less than this many seconds ago |

- **Videos** are the files with one of the `EXTENSIONS` (constant in `backup_videos.py`: `.mp4`, `.avi`, `.mov`,
  `.mkv`, `.wmv`, `.asf`, `.m4v`, `.mts`; an empty set backs up every file).
- **Already backed up**: a backup of the same size is skipped. A backup that differs from the video is never replaced;
  a warning is logged instead (same rule as the `.xdf` backup of [process_xdfs](../process_xdfs/)).
- **Still recording**: a video modified less than `MIN_AGE_SECS` ago, or one that changes while it is being copied,
  is skipped with a warning. Run the backup again once VideoSync Pro has stopped recording.

## backup_csvs.py

```
python backup_csvs.py [--input DIR] [--backup DIR] [--min_age SECS]
```

| Argument | Default (constant in `backup_csvs.py`) | |
|---|---|---|
| `--input` | `INPUT_DIR` = `app/output_data` of this repository | directory searched recursively for `.csv` files |
| `--backup` | `BACKUP_DIR` | directory the `.csv` files are copied to |
| `--min_age` | `MIN_AGE_SECS = 60` | skip files modified less than this many seconds ago |

- **All frontends** are covered: every `.csv` below `app/output_data/` (`ibreath/`, `baseline/`, `bio_game/`,
  `belt_training_game/`, `stressor/`, and any frontend added later), with the folder structure kept.
- **Already backed up**: a backup with identical content is skipped.
- **Changed files**: the app overwrites a subject's files when a session is started again with the same subject code,
  and extends files it writes during a session. If the current file differs from its backup, the backup is renamed to
  `<stem>.<its modification time><suffix>` (e.g. `trialData.20261204-153012.csv`) and the current file is copied in
  its place. So `BACKUP_DIR/<path>` is always the current version and every earlier version is kept next to it.
- **Still being written**: a file modified less than `MIN_AGE_SECS` ago, or one that changes while it is being copied,
  is skipped with a warning. Run the backup again after the session.

## Both scripts

- Copies are written to a hidden `.<name>.partial` file and renamed when complete, so an interrupted run never leaves a
  file that looks backed up. Hidden files in the input are ignored.
- A backup directory inside the input directory is excluded from the search.
- The exit code is 1 if any file could not be backed up (error, differing video backup, or still being written); the
  launchers then end with "Finished with warnings or errors".

## Files

| File | |
|---|---|
| `backup_videos.bat` | Windows launcher of `backup_videos.py`, with the settings at the top |
| `backup_videos.py` | settings, CLI and backup of the videos |
| `backup_csvs.bat` | Windows launcher of `backup_csvs.py`, with the settings at the top |
| `backup_csvs.py` | settings, CLI and backup of the app's CSV data |
| `backup_files.py` | shared helpers: finding files, checking they are complete, copying, version names |
