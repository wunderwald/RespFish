# app

> **⚠ License note — optional TTS.** The iBreath question read-out uses [`piper-tts`](https://github.com/OHF-Voice/piper1-gpl) and [`praat-parselmouth`](https://github.com/YannickJadoul/Parselmouth), both **GPL-3.0**, plus the Piper voice `de_DE-kerstin-low` (check its model card for its own terms). They are *not* part of this repository: `npm run tts:setup` downloads them into `app/tts/` (git-ignored) on each machine. Using them in-house for the study is fine. **Before distributing the app together with `app/tts/`** (e.g. sharing a ready-to-run copy, publishing, or giving it to another lab), check the GPL obligations — distributing GPL software requires providing its source and license, and may affect how the bundle as a whole can be licensed. Without `app/tts/`, the app has no GPL dependencies; the read-out is simply unavailable.

Electron app for real-time respiration biofeedback experiments.

Receives a normalized breath signal `[0, 1]` over WebSocket from `lsl_ws_bridge/` and renders one of several experiment frontends.

The tablet-deployed breath-training games (river crossing, breath runner) have moved to [`../web`](../web) — a standalone browser/React project using the microphone directly, with no lab stream infrastructure. This app is for the lab frontends only (iBreath, BioGame, baseline, belt training game, stressor).

## Setup

```bash
npm install
```

Optional — reading out iBreath's questions (local German TTS, ≈ 270 MB, not in git; needs Python ≥ 3.9):

```bash
npm run tts:setup
```

See [iBreath › Question read-out](docs/ibreath.md#question-read-out-tts).

## Run

```bash
npm start              # start screen — choose a frontend in the UI
```

Direct-launch shortcuts (skip the start screen):

```bash
npm run ibreath           # iBreath / iBeat experiment
npm run bioGame           # biofeedback breath game
npm run baseline          # resting-state baseline (video)
npm run beltTrainingGame  # belt training game
npm run stressor          # stressor: timer for tasks outside the software
npm run visualizer        # real-time waveform
```

**Sessions from the start screen** (`npm start` only):
- When a session ends (finished, or its last game/trial aborted, or a baseline recording stopped), the end screen stays up and the experimenter window shows **Back to menu**. Clicking it closes both windows and reopens the start screen, ready for the next session.
- Closing either experiment window mid-session ends the session early: unsaved data is written first (see each frontend's docs), then the start screen comes back.
- To quit the app, close the start screen.
- The bridge processes (`lsl_ws_bridge/` and `videosync_to_lsl/`), and with them the `RespFishMarkers` and `VideoSyncMarkers` outlets, stay up across sessions, so one LabRecorder recording can span several sessions. Both are started with the repo-root `.venv` when the app starts.

With the direct-launch shortcuts, closing either window quits the app, as before.

---

## Modules

| Module | Description | Docs |
|---|---|---|
| iBreath / iBeat | Interoception experiment | [docs/ibreath.md](docs/ibreath.md) |
| bioGame | Biofeedback game | [docs/bioGame.md](docs/bioGame.md) |
| baseline | Resting-state recording (video) | [docs/baseline.md](docs/baseline.md) |
| beltTrainingGame | Belt training game — teaches breath control before BioGame | [docs/beltTrainingGame.md](docs/beltTrainingGame.md) |
| stressor | Timer for tasks outside the software, with breath recording | [docs/stressor.md](docs/stressor.md) |
| visualizer | Live signal waveform viewer | [docs/visualizer.md](docs/visualizer.md) |
| signal | Signal processing utilities | [docs/signal.md](docs/signal.md) |
| calibration | Respiration signal calibration | [docs/calibration.md](docs/calibration.md) |
| stream | LSL bridge and marker output | [docs/stream.md](docs/stream.md) |
| webgazer | Webcam-based gaze tracking | [docs/webgazer.md](docs/webgazer.md) |

---

## Add a frontend

1. Create `modules/<name>/<name>.js` exporting a default class:

```js
pushSample(value)         // called on every breath sample [0, 1]
setStatus({ type, text }) // called on stream connection changes
```

2. Create `styles/<name>.css`.
3. Add the path to `FRONTEND_PATHS` in `renderer.js`.
4. Add a script entry to `package.json`: `"<name>": "electron . --frontend=<name>"` (a CLI flag rather than a `FRONTEND=<name>` env prefix, which `cmd.exe` doesn't understand on Windows).
5. If it should appear in the start screen, add a button to `launcher.html`. Otherwise it's still reachable via its direct-launch script.
