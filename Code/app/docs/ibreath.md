# iBreath (and iBeat) — Interoception Sync/Async Experiment

Port of the MATLAB version of iBreath (`ibreath_main_v2.m`) to Electron. On each trial the participant views an animation that either tracks their breath in real time (synchronous) or plays back their own real-time breath signal after a delay (asynchronous). There are multiple variations of the experiment (interoception task, exteroception task, gaze-tracked task...).

**This one frontend runs both the iBreath and iBeat experiments** — same code, same `npm run ibreath`, same "iBreath / iBeat" entry in the launcher. The only difference is the **Signal type** setting (see [Input signal types](#input-signal-types)): *Physiological* is iBreath (breath signal), *Peaks only* is iBeat (ECG peak signal) — typically chosen via one of the bundled `iBreath_*` / `iBeat_*` [presets](#presets).

---

## Run

```bash
cd app && npm run ibreath
```

Two windows open:
- **Scene window** — shown on the participant's screen (fullscreen cloud animation)
- **Experimenter window** — your control panel

---

## Experimenter controls

| Control | What it does |
|---|---|
| **Subject** | Subject code written to the CSV filename. Locked once calibration begins. Only letters, digits, `-` and `_` (empty = `TEST`); anything else shows a red hint under the field and disables Start. If data for this code already exists, an amber hint warns that Start will overwrite it (Start stays enabled). |
| **Cal secs** | Calibration recording duration (default 10 s). |
| **Trials** | Number of trials in the session (default `MAX_NUM_TRIALS`, 30). Filled in when the loaded preset defines `numTrials`, but stays editable — the value in the field at Start is used (whole number ≥ 1). Locked once calibration begins. A warning appears next to it if the number isn't a multiple of 4: left/right and pufferfish/starfish are balanced in blocks of 4, so other counts aren't exactly balanced (the session still runs). |
| **Trial secs** | How long each trial shows the fish, in seconds (default `TRIAL_DURATION_SECS`, 10). The response window (**Response secs**) comes on top. Filled in when the loaded preset defines `trialDurationSecs`, but stays editable (whole number ≥ 1). Locked once calibration begins; recorded in `trialData.csv` (`trialDurationSecs`). |
| **Response secs** | How long the answer screen stays up **at most**, in seconds (default `RESPONSE_TIMEOUT_SECS`, 5): an answer moves on right away; no answer by then is recorded as `timeout`. Filled in when the loaded preset defines `responseTimeoutSecs`, but stays editable (whole number ≥ 1). Locked once calibration begins; recorded in `trialData.csv` (`responseTimeoutSecs`). |
| **Show instructions** | Show the explanation screens before the calibration and before trial 1 (default on, `SHOW_INSTRUCTIONS`). Off: Start goes straight into the calibration, and after it the session waits on a plain background for **Space** / **Next** before trial 1 (no `instructions_*` markers). Set by a preset's `showInstructions` (stays editable); locked once the session starts; recorded in `trialData.csv` (`showInstructions`). |
| **Use stories** | Shows a story before each trial (adults) — see [Stories](#stories-optional). Off by default; when ticked, the **stories** row appears under the settings bar and the default story file loads. |
| **Read out questions** | Reads each question aloud (German, local Piper TTS) when the answer screen appears — see [Question read-out](#question-read-out-tts). On by default when TTS is installed; unticked and disabled, with a warning next to it, when it isn't. Locked once calibration begins; recorded per trial (`questionAudio`). |
| **Retry calibration** | Appears only if calibration fails (no signal received, or the signal was flat). Restarts the calibration recording. |
| **Use default calibration** | Appears only if calibration fails. Skips ahead using `CONFIG.DEFAULT_CAL_RANGE` instead of a measured range. |
| **Data dir** | Folder for CSV output. Default: `iBreathData/` inside the app folder. |
| **Signal type** | *Physiological* (default) or *Peaks only* — see [Input signal types](#input-signal-types) below. Locked immediately if a loaded preset defines it, otherwise locked once calibration begins. |
| **Preset** | *iBreath — mixed questions* (default, loaded when the window opens), *None (sync only)*, one of the bundled presets, or *Browse…* for any other preset file — see [Presets](#presets) below. |
| **Animation display** | Show a 5-second pre-trial animation before each trial begins. |
| **Use eye tracking** | Off by default. When on, reveals a shared group with the rest of the eye-tracking controls and status — see [Eye tracking](#eye-tracking-eyelink) below. Locked immediately if a loaded preset defines it. |
| **Start** | Begins calibration. Requires a connected resp stream. |
| **Next trial** | Visible when `AUTO_ADVANCE` is off — advances to the next trial. |
| **Abort** | Ends the current trial early (`aborted = true`, `abortReason = experimenter` in CSV). With eye tracking on, trials can also end on their own when the child looks away — see the inattention check under [Trial design](#trial-design). |

Auto-advance, sync-detection questions, and the flashing-image stimulus are always on (`AUTO_ADVANCE` / `SHOW_QUESTIONS` / `FLASHING_IMAGE` in [config.js](./modules/ibreath/config.js)) and no longer exposed as experimenter controls.

**Keyboard shortcuts** (scene or experimenter window focused):
- `Space` — advance from READY state
- `Escape` — abort current trial
- `←` — sync-detection response: yes (animation was in sync)
- `→` — sync-detection response: no (not in sync)

**Ending a session early:** close the window. A running trial's frame rows and its trial row (`aborted = true`, `response = session_closed`) — or a trial still waiting for its response — are written synchronously before it goes away. Everything else is already on disk.

---

## Session flow

```
stream ready → [Start] → Explanation: "Let's get ready!"  → [Space / Next]
                               ↓
                         Calibration
                               ↓
                   Explanation: "Watch the fish!"  → [Space / Next]
                               ↓
                     [DISPLAY — 5 s animation]  (if ANIMATION_DISPLAY=true only)
                               ↓
                      Trial (TRIAL_DURATION_SECS, 10 s)
                               ↓
                   [RESPONSE — ← or →, max Response secs (5 s)]  (skipped if trial aborted)
                               ↓
                      ITI (2–3 s jitter)
                               ↓
                   Repeat until MAX_NUM_TRIALS (30) trials → Done
```

The state machine is: `IDLE → INSTRUCTIONS_CAL → CALIBRATING → INSTRUCTIONS_TASK → [DISPLAY] → TRIAL → [RESPONSE] → ITI → [READY] → … → DONE`

Explanation screens for the child (large text, simple words) come before the calibration and before the task. They always wait for the experimenter (**Space** / **Next**), so the text can be read aloud. All wording is German, in [instructionTexts.js](../modules/instructions/instructionTexts.js); iBreath's other screen texts are in [ibreath_texts.js](../modules/ibreath/ibreath_texts.js). The texts follow the signal type (breathing, or heartbeat for *Peaks only*). The task explanation deliberately doesn't mention the fish type / side / pink-fish questions, so the child isn't prepared for them. Eye-tracker calibration started from an explanation screen returns to it.

The `[READY]` step between trials is skipped when `AUTO_ADVANCE` is on. The `[DISPLAY]` step is skipped when `ANIMATION_DISPLAY` is off. The `[RESPONSE]` step is skipped when the trial was aborted.

---

## Trial design

- **32 trials** (with the default preset; 30 with no preset) of **10 s** per session by default (the **Trials** / **Trial secs** fields), balanced in blocks of 2: 1 sync, 1 async.
- **Synchronous trials** — cloud animation tracks the filtered breath signal (low-latency [breath filter](signal.md#breath-filter), ≈ 0.13–0.15 s behind the breath), rescaled into `[0, 1]` using the current signal range — taken from calibration, then drift-tracked (see [Signal range](#signal-range) below).
- **Asynchronous trials** — cloud tracks the participant's own real-time breath signal, delayed by the current adaptive delay (see [Async delay staircase](#async-delay-staircase) below), then rescaled the same way as sync trials.
- **Flash stimulus** (`FLASHING_IMAGE`) — a lightning image appears on 50 % of trials at a random time between `FLASH_TIME_MIN` and `FLASH_TIME_MAX` seconds into the trial, but always fully inside the trial (10 s trials: between 5 and 9.75 s).
- **Post-trial question** (`CONFIG.QUESTIONS`) — after each non-aborted trial, a question is shown for up to **Response secs** (`RESPONSE_TIMEOUT_SECS`, default 5) seconds; an arrow key answers and moves on right away. Non-responses are recorded as `timeout`. The arrows are colour-coded: **left purple, right orange** (`RESPONSE_LEFT_COLOR` / `RESPONSE_RIGHT_COLOR`). Which question(s) can appear, in what mix, is defined by `CONFIG.QUESTIONS` — either the built-in default (100% `sync`) or a loaded preset's `questions` list. See [Presets](#presets) for the full mechanism.
- **Inattention check** (eye tracking on only, `GAZE_ABORT`) — the first `GAZE_ABORT_MIN_SECS` (5 s) of a trial are always shown. After that, the trial is ended as soon as there has been **no gaze position on screen for `GAZE_ABORT_LOST_SECS` (2 s) in a row**: blinks / lost tracking (`[-1, -1]`), gaze outside `[0, 1]`, or no gaze samples at all. The run counts from the trial start at the earliest, so a child who already looked away early is stopped right at 5 s. The trial is aborted like an experimenter abort (no question, next trial follows), with `abortReason = gaze_lost` in `trialData.csv` and a `trial_abort_reason_gaze_lost_t<N>` marker; the experimenter's status line says so during the ITI. ⚠ If the gaze stream stops while eye tracking is on, every trial ends at 5 s.

### Signal range

The signal range that's mapped onto the stimulus `[0, 1]` starts as the calibration result (5th–95th percentile of the calibration recording) and is then **drift-tracked** by [`AdaptiveRange`](calibration.md#adaptiverange) over a rolling 60 s window for the rest of the session (`RANGE_ADAPT`).

- The range is **snapshotted at each trial start and fixed for that trial** — sync (live) and async (delayed) trials are scaled the same way, and the mapping doesn't shift mid-trial.
- The range used is recorded per trial as `rangeMin` / `rangeMax` in `trialData.csv`.
- The tracker keeps learning during every state (display, response, ITI), not only during trials.

### Async delay staircase

Async trials play back the participant's own real-time breath signal, delayed by a value that steps through a **fixed set** of millisecond values, not a continuous range:

- **Values**: `DELAY_VALUES_MS` — `[200, 500, 800, 1000, 1200, 1600, 2200, 3000]` ms. Steps between adjacent values are uneven on purpose (e.g. 300 ms near the bottom, 800 ms near the top).
- **Start**: the staircase starts at the array index of `DEFAULT_DELAY_MS` (`1000` ms) at the start of every session (i.e. at Start / calibration) — not at the extreme either end.
- **Adaptation**: it only changes on the `sync` question (`questionType === 'sync'`) asked after an **async** trial:
  - Answered **"no"** (correctly identified as out of sync) → move one step toward the front of the array, i.e. to the next-*smaller* value (harder next time).
  - Answered **"yes"** (mistaken for in sync) → move one step toward the back of the array, i.e. to the next-*larger* value (easier next time).
  - **Timeout**, or any other question type, leaves it unchanged.
  - Clamped at both ends — stays at `200` ms if already there and answered correctly again, and at `3000` ms if already there and answered wrong again.
  - **This requires a `sync` entry in the active question set with answers `['yes', 'no']`.** If a loaded preset's `questions` omit `sync` entirely, the delay has nothing to drive it and will sit at `DEFAULT_DELAY_MS` all session — the experimenter HUD shows a warning next to the preset selector in that case.
- The delay used for a given trial is fixed at the start of that trial and recorded in `trialData.csv` as `delayMs`.
- The experimenter HUD shows a coloured **SYNC** / **ASYNC** badge for the current trial (from its pre-trial display through its response), and the **delay** readout shows the delay applied to that trial — `0 ms` for sync trials. Between trials (ITI) the badge clears and the readout shows `next async: <N> ms`, the staircase value the next async trial will use.

---

## Sound

Configured in [ibreath_sound_config.js](../modules/ibreath/ibreath_sound_config.js):

| Sound | When | Details |
|---|---|---|
| Jingle (`sounds/jingle.wav`) | Pre-trial animation | Played `JINGLE_LOOPS` (4) times at `JINGLE_VOLUME`; stops when the trial starts |
| Stimulus noise | During each trial | Generated **white noise** (`NOISE: 'white'`, a 10 s loop), its volume following the stimulus level: `NOISE_VOLUME_MIN` (0) at level 0 → `NOISE_VOLUME_MAX` (0.015, ≈ −41 dBFS) at level 1. In async trials it follows the delayed signal, like the animation. Set `NOISE` to a file path (e.g. `'sounds/breath.wav'`) to use a sample instead. |
| Ambience (`sounds/ambience.wav`) | — | **Muted** (`AMBIENCE_VOLUME: 0`, not loaded); set a volume > 0 to bring it back as a steady background loop during trials |

The trial sounds fade in and out over `FADE_SECS` (1 s). Calibration, ITI and the flash image are silent; the post-trial question is read out when **Read out questions** is on (`VOICE_VOLUME`, 1.0 — see below).

### Question read-out (TTS)

With **Read out questions** on, the question is spoken when the answer screen appears. The voice stops as soon as the child answers, and stops on Pause (it starts again from the beginning on resume, together with the response window).

- **Engine:** [Piper](https://github.com/OHF-Voice/piper1-gpl) (`piper-tts`, local neural TTS) with the German voice `de_DE-kerstin-low`, run by the Electron main process ([modules/tts/ttsMain.js](../modules/tts/ttsMain.js), [render.py](../modules/tts/render.py)). Questions get a **rising end** (question intonation): over the last 0.6 s of voiced speech the pitch rises by up to 6 semitones, via Praat (`praat-parselmouth`) — Piper's voices otherwise fall at the end, like a statement.
- **Install** (optional, once per machine, same on Windows and macOS): `npm run tts:setup` in `app/`. Needs Python ≥ 3.9 and internet. Creates `app/tts/` (git-ignored, ≈ 270 MB): a Python environment with the pinned packages ([requirements.txt](../modules/tts/requirements.txt)), the voice, and the audio cache. Re-running is safe; delete `app/tts/` to uninstall.
- **Not installed:** the switch is off and disabled; the experimenter window says why. The task runs normally, silently.
- **Pre-rendering:** the experimenter window renders the current question set right away — when it opens, on every preset switch and when the switch is turned on — so nothing is rendered at the answer screen. **While that runs, Start is disabled** and the status next to the switch says „⏳ preparing read-out (N questions)… Start is enabled when it's done". Switching presets (or the switch) mid-render is safe: renders run one at a time and only the newest one counts, so Start comes back once the *current* question set is ready. A failed render doesn't block Start (the questions stay silent; the status shows the error). Each text is rendered once (≈ 0.1 s, plus ≈ 0.3 s to load the voice) and cached in `app/tts/cache/` (one WAV per text and voice settings). At Start the scene window loads the session's questions from the cache. A question that can't be rendered stays silent (`questionAudio = unavailable`) and the experimenter window shows a warning.
- **Settings** (`TTS` in [ttsMain.js](../modules/tts/ttsMain.js)): `VOICE`, `LENGTH_SCALE` (> 1 = slower), `RISE_SEMITONES` (0 = no rise), `RISE_SECS`. Changing them renders new audio (the cache key includes them).
- **License:** `piper-tts` and `praat-parselmouth` are GPL-3 — fine for in-house use; check before distributing the app with them.

---

## Stories (optional)

For adult sessions: a short text (a "story") is shown before each trial's animation. Off by default.

**Turning it on:** tick **use stories** in the settings bar. A **stories** row appears with:

| Control | What it does |
|---|---|
| file name / **Load CSV…** | The default story file [`ib_stories/story_randomization.csv`](../ib_stories/story_randomization.csv) loads when the switch is ticked; **Load CSV…** replaces it. A file that can't be used (e.g. missing columns) is reported in red and the previous one stays. |
| **group** | The `randomization_group` to use, with its story count — e.g. `1 (25)`. Without that column: `all`. |
| **advance** | **wait for Space** (the participant presses Space, or the experimenter clicks **Next**) or **auto after** the set seconds (default `STORY_AUTO_SECS`, 5). |

While stories are on, the **trials** field shows the group's story count and is locked: **one trial per story**. Unticking restores the previous trial count (a preset loaded meanwhile sets that value). Start is refused (red note in the row) while no file is loaded, the group is empty, or the auto time isn't > 0. Everything locks at Start.

**Story file:** CSV with the columns `story_number` and `story` (required) and `randomization_group` (optional). Comma-, semicolon- or tab-separated (German Excel's semicolons work), quoted fields with `""` escapes and line breaks, UTF-8 with or without BOM; column names are matched case-insensitively. Rows without `story_number` or `story` are skipped (noted in the row); duplicate numbers within a group are flagged.

**Matching stories to trials:** at Start the group's stories are shuffled and assigned to the trials, one each — every story is shown exactly once. An aborted trial keeps its story (it isn't repeated later). The trial count follows the story count, so the trial balancing (left/right, fish, sync/async, question mix) is done for that number.

**On screen:** the story appears after the ITI, before the pre-trial animation, as a left-aligned paragraph on a dark panel in adult reading size (`STORY_FONT_U`, 3.4 % of the screen height; long stories shrink to fit). In wait-for-Space mode, „Weiter mit der Leertaste" appears under it once Space works: Space is ignored for the first `STORY_MIN_SECS` (1 s), so a press meant for the previous screen can't skip the story. Pause during a story shows it again from the start on resume (auto timer and Space delay restart). An eye-tracker recalibration during a story shows the same story again afterwards.

**Data:** `trialData.csv` gets `storyFile`, `storyGroup`, `storyAdvance`, `storyNumber` and `storySecs` (time on screen); markers `story_start_s<story>_t<N>` / `story_end_t<N>`. At Start, **`storyAssignment.csv`** (next to `trialData.csv`) records which story each trial shows, with the full text — properly quoted, so it stays a faithful record even if the story file changes later.

Stories aren't part of presets, and the explanation screens don't mention them.

---

## Configuration flags

Flags in [app/modules/ibreath/config.js](./modules/ibreath/config.js):

| Flag | Default | Effect |
|---|---|---|
| `AUTO_ADVANCE` | `true` | Skip READY state between trials |
| `SHOW_INSTRUCTIONS` | `true` | Default for the **Show instructions** switch |
| `SHOW_QUESTIONS` | `true` | Show a post-trial response screen after each trial |
| `QUESTIONS` | `[{ id: 'sync', ... , probability: 1 }]` | The active question set. Replaced wholesale by a loaded preset's `questions` list — see [Presets](#presets). |
| `FLASHING_IMAGE` | `true` | Enable lightning flash on 50 % of trials |
| `ANIMATION_DISPLAY` | `true` | Show 5-second pre-trial animation |
| `SEND_MARKERS` | `true` | Send LSL markers via WebSocket |
| `DEBUG_GAZE` | `false` | Overlay gaze position dot on scene |
| `MAX_NUM_TRIALS` | `30` | Default trial count — the **Trials** field's initial value; overridden per session by that field (a preset's `numTrials`, or the experimenter's own value) |
| `TRIAL_DURATION_SECS` | `10` | Default trial duration (s) — the **Trial secs** field's initial value; overridden per session by that field (a preset's `trialDurationSecs`, or the experimenter's own value) |
| `GAZE_ABORT` | `true` | Inattention check on/off (only active with eye tracking on) |
| `GAZE_ABORT_MIN_SECS` | `5` | Seconds of each trial that are always shown |
| `GAZE_ABORT_LOST_SECS` | `2` | No on-screen gaze for this long (after the first `GAZE_ABORT_MIN_SECS`) ends the trial |
| `RESPONSE_TIMEOUT_SECS` | `5` | Default response window (s) — the **Response secs** field's initial value; overridden per session by that field (a preset's `responseTimeoutSecs`, or the experimenter's own value). An answer moves on right away; none by then → `timeout` |
| `STORY_AUTO_SECS` | `5` | [Stories](#stories-optional): default for **auto after** |
| `STORY_MIN_SECS` | `1` | Stories: Space is ignored this long after a story appears |
| `STORY_FONT_U` | `3.4` | Stories: text size (% of screen height) |
| `RESPONSE_LEFT_COLOR` / `RESPONSE_RIGHT_COLOR` | `#b07cff` / `#ff9a3c` | Arrow colours on the answer cards (left purple, right orange) |
| `CALIBRATION_SECS` | `10` | Duration of the calibration recording |
| `DELAY_VALUES_MS` | `[200, 500, 800, 1000, 1200, 1600, 2200, 3000]` | The fixed set of values the async delay staircase steps through (see [Async delay staircase](#async-delay-staircase)) |
| `DEFAULT_DELAY_MS` | `1000` | The value (should be one of `DELAY_VALUES_MS`) the staircase starts at each session. If it isn't, the closest value is used and the experimenter HUD shows a warning. |
| `RANGE_ADAPT` | `true` | Track drift in the signal range after calibration (see [Signal range](#signal-range)); `false` keeps the calibrated range all session |
| `RANGE_WINDOW_SECS` | `60` | Rolling window the range percentiles are computed over |
| `RANGE_TIME_CONSTANT_SECS` | `10` | How quickly the range follows that window |
| `RANGE_MIN_SPAN_FRACTION` | `0.3` | Range never narrows below this fraction of the calibrated span |

---

## Data output

Saved to `iBreathData/<SUBJECT_CODE>/` (or your chosen data dir).

### Trial data — `trialData.csv`

One row per trial, appended after each trial ends (or after the response screen).

| Column | Description |
|---|---|
| `trialIndex` | 0-based trial number |
| `subject` | Subject code |
| `questionType` | The `id` of the question asked — one of the active question set's ids (built-in default: always `sync`; see [Presets](#presets) for custom sets) |
| `synchronous` | `true` / `false` |
| `img` | Fish picture shown in this trial: `fish0` (75 % of trials) or `fish1` (25 %) — `images/fish<N>.png` |
| `lr` | Cloud starting side (`left` / `right`) |
| `stimX0`, `stimY0` | Cloud start position (normalised 0–1) |
| `stimX1`, `stimY1` | Cloud end position (normalised 0–1) |
| `delayMs` | Async delay applied to this trial (ms), or empty (sync trials) — see [Async delay staircase](#async-delay-staircase) |
| `rangeMin`, `rangeMax` | Signal range (native units) mapped to stimulus `[0, 1]` for this trial — see [Signal range](#signal-range) |
| `trialDurationSecs` | Trial duration (s) used in this session — the **Trial secs** field |
| `responseTimeoutSecs` | Maximum response window (s) used in this session — the **Response secs** field |
| `showInstructions` | `true` / `false` — the **Show instructions** switch for this session |
| `breathFilter` | Breath filter used in this session, e.g. `butterworth2_1.5Hz_fs100` — see [breath filter](signal.md#breath-filter); `none` with *Peaks only* |
| `signalType` | `physiological` (iBreath) or `peaksOnly` (iBeat) |
| `preset` | Name of the loaded preset (its `name` field, or the file name for a browsed file without one); empty without a preset |
| `calibration` | `measured` (range from the calibration recording) or `default` (`DEFAULT_CAL_RANGE` after a failed calibration) |
| `ITI` | Inter-trial interval in ms |
| `startTime` | ISO-8601 trial start time |
| `endTime` | ISO-8601 trial end time |
| `aborted` | `true` if the trial ended early — see `abortReason` |
| `abortReason` | Why an aborted trial ended (empty otherwise): `experimenter` (Abort button / Escape), `gaze_lost` (inattention check), `pause` (Pause during the trial), `eye_calibration` (eye-tracker calibration started during the trial), `session_closed` (window closed mid-trial) |
| `storyFile`, `storyGroup`, `storyAdvance` | [Stories](#stories-optional): the story file, the randomization group (`all` without that column) and how stories advanced (`space` or `auto_<secs>s`); empty when stories are off |
| `storyNumber` | The story shown before this trial (`story_number` from the file); empty when stories are off |
| `storySecs` | How long the story was on screen (s, summed over a pause); empty when stories are off |
| `response` | One of that trial's question's two `answers` labels (e.g. `yes`/`no`, `left`/`right`, `fish0`/`fish1`), `timeout`, or `session_closed` if the window was closed during the trial or its question |
| `questionAudio` | Question read-out: `spoken` (audio played), `off` (**Read out questions** off), `unavailable` (on, but no audio for this question), empty for aborted trials (no question) |
| `flashImage` | Flash image name (`fish2`, from `FLASH_IMAGE`) or empty — only when `FLASHING_IMAGE` is on |
| `flashScheduledTime` | Seconds into trial when flash was scheduled |
| `flashX`, `flashY` | Flash position (normalised 0–1) |
| `flashShown` | `true` if the flash actually fired before trial ended |

### Frame data — `frameData_<N>.csv`

One row per drawn animation frame (display refresh rate, e.g. ~16.7 ms at 60 Hz) during trial N, holding the values that frame was drawn with.

| Column | Description |
|---|---|
| `trialIndex` | Trial number |
| `timestamp` | ISO-8601 wall-clock time the frame was drawn |
| `breathLevel_input` | Latest raw LSL sample |
| `stimulusLevel` | Stimulus level drawn in this frame (0–1) |
| `flashActive` | `1` while flash is on screen — only when `FLASHING_IMAGE` is on |
| `gazeX`, `gazeY` | Gaze position, normalised 0–1 (empty during blinks) — only when eye tracking is used |

The MATLAB original's `breathLevel_scaled` column has been dropped: it only ever duplicated `breathLevel_input`.

---

## LSL markers

Sent to `MARKER_STREAM_URL` (default `ws://localhost:9001`).

| Marker | Event |
|---|---|
| `instructions_cal_start` / `instructions_task_start` | Explanation screen before calibration / before trial 1 shown |
| `calibration_start` | Calibration begins (re-sent for each retry attempt) |
| `calibration_end` | Calibration recording window ends |
| `calibration_failed` | Calibration recorded no samples — experimenter is prompted to retry or use defaults |
| `calibration_default_used` | Experimenter chose to skip ahead using `CONFIG.DEFAULT_CAL_RANGE` after a failed calibration |
| `display_start_t<N>` | Pre-trial animation starts for trial N |
| `story_start_s<story>_t<N>` / `story_end_t<N>` | [Stories](#stories-optional) only: the story (its `story_number`, letters/digits only) appears before trial N / is done (Space or auto) |
| `trial_start_t<N>` | Trial N begins |
| `trial_end_t<N>` | Trial N ends normally |
| `trial_abort_t<N>` | Trial N aborted (any reason) |
| `trial_abort_reason_<reason>_t<N>` | Sent right after `trial_abort_t<N>`: `experimenter`, `gaze_lost`, `pause` or `eye_calibration` (same values as `abortReason`; a window close sends no markers) |
| `response_start_t<N>` | Response screen shown after trial N |
| `response_yes_t<N>` | Participant responded "yes, in sync" |
| `response_no_t<N>` | Participant responded "no, not in sync" |
| `response_timeout_t<N>` | Response timed out |
| `flash_start_t<N>` | Flash stimulus appears |
| `flash_end_t<N>` | Flash stimulus disappears |
| `iti_start_t<N>` | ITI begins after trial N |
| `task_start_<task>` | Start pressed — session begins (before the calibration explanation). `<task>` is `ibreath`, or `ibeat` with the *Peaks only* signal type — the same for all `task_*` markers |
| `task_pause_<task>` / `task_resume_<task>` | Experimenter paused / resumed |
| `task_end_<task>` | All trials complete — session complete |
| `task_abort_<task>` | Window closed before the session was done (best effort — the marker connection may already be gone) |

---

## Signal input

Any LSL stream is supported — the raw signal doesn't need to already be normalised. It's rescaled into `[0, 1]` using the calibration-derived, drift-tracked range (see [Signal range](#signal-range)), the same way bioGame does.

For testing, use:

```bash
cd resp && python simulate_lsl.py --bpm 14   # synthetic sine wave
```

An optional second gaze stream is read from `GAZE_STREAM_URL` (`ws://localhost:8766` by default). Connect a stream that pushes `[gazeX, gazeY]` as **normalised `[0, 1]` screen coordinates** (what `eyelink_to_lsl`'s `GazeXY` stream sends; `(0, 0)` = top-left). Negative values (the bridge's `[-1, -1]` blink/lost-tracking marker) are recorded as empty cells. Gaze columns are written whenever **Use eye tracking** is on at Start (or a gaze stream is already delivering samples); otherwise they're omitted from the CSV.

### Input signal types

The experimenter's **Signal type** control selects how the raw stream is turned into the real-time value that calibration, the sync display, and the async delay line all read — everything *after* that point (calibration, trial logic, CSV columns, markers) is identical for both types.

- **Physiological** (default) — a continuous breath-like signal, smoothed by the shared [breath filter](signal.md#breath-filter) (2nd-order Butterworth low-pass, 1.5 Hz).
- **Peaks only** — for a sparse signal that's a constant baseline with brief, distinct spikes (e.g. AD Instruments' fast-response/peak-detect ECG output from LabChart, streamed to LSL). Every detected peak triggers a short swell-then-fade pulse instead of running the raw signal through the Gaussian smoother, so it reads as one plucky "heartbeat" per peak:
  - **Peak detection** is an adaptive rising-edge threshold: it tracks the lowest and highest raw values seen so far and fires on every upward crossing of the point `PEAK_CROSS_FRACTION` of the way between them — no fixed voltage/unit threshold needed, and no refractory period. Assumes a genuinely clean signal (constant baseline, distinct peaks); if that doesn't hold in practice, the detector needs rework, not just retuning.
  - **The pulse shape**: `PEAK_SWELL_MS` (default 80 ms) to rise to full level, then `PEAK_FADE_MS` (default 260 ms) to decay back to 0. A peak that arrives before the previous pulse has fully faded simply restarts the swell from the envelope's current level — no special-casing, since the signal is assumed clean enough that this shouldn't normally happen.
  - Like the Butterworth breath filter, the envelope is **not** reset between trials (there's no window to re-seed, and resetting could clip a pulse mid-trial-transition) — it runs continuously across the whole session, only reset at Start.
  - All three constants live in [config.js](./modules/ibreath/config.js) and can be retuned without touching the detection/envelope logic itself.

---

## Presets

A preset is a JSON file that bundles a set of iBreath settings — the experimenter's **Preset** control loads one from the dropdown (six are shipped under [`presets/`](../presets/)) or via its **Browse…** option (any `.json` file, through a native file picker). Loading a preset immediately pre-fills and **locks** every control it defines, right away — not deferred to Start — while leaving anything it doesn't mention free for the experimenter to set as usual. Switching to a different preset (or back to **None (sync only)**) re-applies this: fields the new selection doesn't define become editable again.

### File format

```json
{
  "name": "iBreath_adults",
  "description": "optional human-readable blurb",
  "inputSignalType": "physiological",
  "useEyeTracking": true,
  "numTrials": 32,
  "trialDurationSecs": 10,
  "responseTimeoutSecs": 5,
  "showInstructions": true,
  "questions": [
    { "id": "sync",        "probability": 0.8, "text": "Hat der Fisch genau zu deinem Atem gepasst?", "answers": ["yes", "no"], "labels": ["ja", "nein"] },
    { "id": "placeholder", "probability": 0.2, "text": "Placeholder question — replace before use", "answers": ["yes", "no"], "labels": ["ja", "nein"] }
  ],
  "configOverrides": { "PEAK_SWELL_MS": 80 }
}
```

Every field is optional except `questions`' internal shape (if `questions` is present at all, each entry needs `id`/`text`/`answers`/`probability`):

| Field | Effect |
|---|---|
| `inputSignalType` | `'physiological'` or `'peaksOnly'` — pre-fills and locks the **Signal type** control. Omit to leave it to the experimenter. |
| `useEyeTracking` | `true` or `false` — pre-fills and locks the **Use eye tracking** checkbox (and applies it immediately, same as checking it by hand). Omit (or `null`) to leave it to the experimenter. |
| `numTrials` | Whole number ≥ 1 — fills in the **Trials** field (still editable). Omit to leave the field as it is (default 30). An invalid value is ignored and a warning appears next to the preset selector. All bundled presets set `32`. |
| `trialDurationSecs` | Whole number ≥ 1 — fills in the **Trial secs** field (still editable), same rules. All bundled presets set `10`. |
| `responseTimeoutSecs` | Whole number ≥ 1 — fills in the **Response secs** field (still editable), same rules. All bundled presets set `5`. |
| `showInstructions` | `true` / `false` — sets the **Show instructions** switch (still editable). All bundled presets set `true`. |
| `questions` | Replaces `CONFIG.QUESTIONS` wholesale for the session (applied at Start). Omit to keep the built-in default (100% `sync`). |
| `configOverrides` | Arbitrary `key: value` pairs applied directly onto `CONFIG` at Start (after resetting CONFIG to its hardcoded defaults, so a previous session's preset never silently lingers). Any key in [config.js](./modules/ibreath/config.js) can be overridden this way — this is how the iBeat presets carry their peak-envelope timings. The signal pipeline (smoother, peak envelope, async delay buffer) is rebuilt after the overrides are applied, so `PEAK_*` and `DELAY_VALUES_MS` overrides take effect too. |

**Question entries** (`questions[i]`):

| Field | Meaning |
|---|---|
| `id` | Stable identifier — used by the adaptive delay logic (`questionType === 'sync'`), CSV (`questionType` column), and markers. **Not** translated; invent new ids freely (e.g. `placeholder`) but keep `sync` as `sync` if you want one. |
| `text` | The prompt shown on screen (German in all bundled presets). Freely overridable per preset, even for `sync`/`flash`/`lr`/`img`'s built-in ids. |
| `answers` | `[left, right]` — what ← and → **record** as `response` (CSV, markers). Kept in English so the data stays comparable. **A `sync`-id question must use `['yes', 'no']`** for the adaptive delay staircase to make sense. |
| `labels` | `[left, right]` — what the answer cards **show** (e.g. `["ja", "nein"]`). Optional: without it, the `answers` are shown. Not used for the `img` question, which shows pictures — leave it out there. |
| `probability` | This question's share of trials, as a fraction (all entries' probabilities should sum to ~1). Built separately for the sync and the async trials (so both see the same mix): each gets the whole-number counts closest to the probabilities (largest-remainder method — everyone gets ⌊p × n⌋, the leftover trials go to the largest remainders, ties drawn at random), then the order is shuffled. E.g. 0.8/0.06/0.06/0.08 with 30 trials → 15 sync trials with 12 sync + 1 flash + 1 lr + 1 img questions, and the same for the 15 async trials. Probabilities that don't sum to exactly 1 are scaled. |

If the resulting question set has no `sync`-id entry, the experimenter HUD shows a warning next to the preset selector (the adaptive delay has nothing to drive it in that case — see [Async delay staircase](#async-delay-staircase)).

The `img` id keeps its special image-based answer rendering: each card shows the picture named by its answer (`answers: ["fish0", "fish1"]` → `images/fish0.png` left, `images/fish1.png` right) instead of text, so the picture always matches what that arrow records; every other id (including custom ones like `placeholder`) renders as plain "← leftLabel          rightLabel →" text. The `flash` id also keeps its small flash-image icon (`FLASH_IMAGE`, `fish2`) in the prompt.

### Bundled presets

| File | Signal type | Questions | Eye tracking |
|---|---|---|---|
| `iBreath_mixed_questions` | Physiological | Mixed: 80% sync, 6% flash, 6% lr, 8% img | Left to experimenter |
| `iBreath_only_sync_question` | Physiological | 100% sync | Left to experimenter |
| `iBreath_adults` | Physiological | 80% sync, 20% placeholder | Activated |
| `iBeat_mixed_questions` | Peaks only | Mixed: 80% sync, 6% flash, 6% lr, 8% img | Left to experimenter |
| `iBeat_only_sync_question` | Peaks only | 100% sync | Left to experimenter |
| `iBeat_adults` | Peaks only | 80% sync, 20% placeholder | Activated |

The `iBeat_*` presets' `configOverrides` carry today's default `PEAK_SWELL_MS`/`PEAK_FADE_MS`/`PEAK_CROSS_FRACTION` explicitly, so they stay self-contained if those defaults ever change in `config.js`. The `_adults` presets' `placeholder` question is an intentional stand-in — replace its `text`/`answers` before using that preset for a real session.

---

## Eye tracking (EyeLink)

Checking **Use eye tracking** reveals a shared group in the experimenter controls with everything eye-tracking-related (hidden while eye tracking is off):

- **eye tracker** status pill: the bridge's own lifecycle state (`connecting`, `connected`, `setup`, `calibrating`, `calibrated`, `recording`, `stopped`, `disconnected`), or **`offline`** while the bridge's control socket can't be reached (`run_bridge.py` not running, crashed, or closed). This is separate from the **gaze stream** selector: `GazeXY` can be visible on LSL while the control socket is down. Bridge startup errors appear next to it as a warning. `setup` means the tracker is in EyeLink setup mode, waiting for the operator. `calibrating` means targets are on screen. While in either state, a key hint for the operator is shown: **C** calibrate, **V** validate, **Enter** accept, **Esc** exit setup. Setup mode, and with it the calibration, only ends when the operator exits it on the Host PC.
- **Calibrate**: runs an EyeLink calibration on the participant screen (scene window minimized meanwhile). By default the bridge presses C itself, so targets appear immediately with no camera-setup step. Only the bridge's *startup* calibration opens on camera setup (see `eyelink_to_lsl/config.py`). Works before the experiment (IDLE — Start is held until it finishes), between or during trials (a running trial is aborted, then the experiment waits in READY), and after it (DONE). It's ignored during the breathing calibration. Sends `gaze_recalibration_start` / `gaze_recalibration_end` markers.
- **Start recording / Stop recording**: toggles EyeLink recording (and with it the `GazeXY` samples). Sends `eyetracker_recording_start` / `eyetracker_recording_stop` markers.
- **show gaze position** checkbox and the **gaze stream** selector.

Both buttons are disabled while the bridge is offline or busy connecting or calibrating. Commands aren't queued while offline, so a click can't fire later by surprise. With eye tracking on, **Start** stays disabled until the bridge reports `calibrated` or `recording`.

iBreath talks to the EyeLink tracker via the [`eyelink_to_lsl`](../../eyelink_to_lsl/README.md) bridge, over two separate connections:

- `EYELINK_CONTROL_URL` (`ws://localhost:9002` by default) — the control channel (`modules/stream/eyelinkControl.js`) used to trigger calibration and receive the status broadcasts shown in the group above.
- `GAZE_STREAM_URL` (see [Signal input](#signal-input) above) — the actual gaze samples, forwarded the same way the resp signal is.

**Networking**: the EyeLink Host and the PC running this app communicate over a dedicated link (default Host IP `100.1.1.1`). The PC's tracking NIC must be given a **static IP on the same `100.1.1.x` subnet** (e.g. `100.1.1.2 / 255.255.255.0`) — without it, the bridge cannot connect to the tracker at all. See the bridge's own README for the full hardware setup.

**Fullscreen windows don't fight each other.** The bridge's calibration window shares Screen 2 with this app's own fullscreen scene window. The bridge keeps its window hidden except while it's actually drawing calibration targets (see "Key design notes" in the bridge's README); on this app's side, `#beginEyeCalibration()`/`#finishEyeCalibration()` minimize and restore the scene window around every recalibration for the same reason.
