# Stressor

A timer for tasks the participant does **outside the software** (e.g. simple paper tasks), with the breath signal recorded before, during and after. Nothing on screen reacts to the signal. Looks like iBreath (the underwater caustics scene).

---

## Run

```bash
cd app && npm run stressor
```

Or select **Stressor** on the start screen (`npm start`).

---

## Session flow

```
[Start] → Pre-recording (pre-recording secs, default 30)   ring countdown, like iBreath's calibration
              ↓
          Explanation: „Du hast jetzt 5 Minuten Zeit, um ein paar
          einfache Aufgaben zu erledigen."                  → [Space / Next]
              ↓
          Countdown (countdown secs, default 300)           large m:ss in a ring
              ↓
         [„Die Zeit ist um! Sitz ruhig und entspannt."     → [Space / Next]    (post-recording on)
              ↓
          Post-recording (as long as the pre-recording)]                        (post-recording on)
              ↓
          End screen („Die Zeit ist um!" / with post-recording „Fertig!")
```

- The pre-recording is a calibration-*like* phase: it only records (no calibration, nothing depends on the signal).
- The explanation's duration follows **countdown secs** („5 Minuten", „1 Minute", „90 Sekunden", „2 Minuten und 30 Sekunden").
- Both explanation screens wait for the experimenter (**Space** / **Next**), so the text can be read aloud.
- German screen texts: [stressor_texts.js](../modules/stressor/stressor_texts.js).

---

## Experimenter controls

| Control | What it does |
|---|---|
| **Subject** | Subject code (letters, digits, `-`, `_`; empty = `TEST`). Amber hint if data for it exists (Start overwrites it). Locked at Start. |
| **pre-recording secs** | Length of the pre-recording (default `PRE_RECORDING_SECS`, 30). Whole number ≥ 1. |
| **countdown secs** | Length of the task countdown (default `TASK_SECS`, 300). Whole number ≥ 1. |
| **post-recording** | Off by default. On: after the countdown, „Die Zeit ist um! Sitz ruhig …" (Space/Next), then a recording as long as the pre-recording. |
| **Start** | Starts the pre-recording right away. Works **without a resp stream** too (it's mainly a timer): a warning says nothing is being recorded — markers are still sent. |
| **Start countdown** / **Start post-recording** | On the explanation screens; same as **Space**. |
| **End countdown early** | During the countdown (asks for confirmation): ends it now — recorded as `countdown_ended_early` with the time used. |

The timer bar shows the status, the time since Start (**elapsed**) and the time **left** in the running phase. Settings lock at Start. Close the window to end a session early (data is saved first).

Defaults: [stressor_config.js](../modules/stressor/stressor_config.js).

---

## Data output

Saved to `output_data/stressor/<SUBJECT_CODE>/`.

### `recording.csv`

Every breath sample from Start to the end (stream rate), appended every `FLUSH_INTERVAL_MS` (1 s); flushed synchronously if the window closes.

| Column | Description |
|---|---|
| `timestamp` | ISO-8601 wall-clock time |
| `phase` | `pre_recording`, `instructions`, `countdown`, `post_instructions`, `post_recording` |
| `value` | Raw resp sample |

### `eventData.csv`

`timestamp,event,value1,value2`:

- `session_start` (value1 = subject), `setting` rows (value1 = name, value2 = value): `pre_recording_secs`, `task_secs`, `post_recording`, `resp_stream` (`connected` / `none` at Start)
- `pre_recording_start` (value1 = secs), `pre_recording_end`, `instructions_start`
- `countdown_start` (value1 = secs), `countdown_end` or `countdown_ended_early` (value1 = seconds it ran)
- `post_instructions_start`, `post_recording_start` (value1 = secs), `post_recording_end`
- `session_end` (value1 = samples recorded), or `session_closed` (value1 = phase the window was closed in)

---

## LSL markers

| Marker | Event |
|---|---|
| `task_start_stressor` | Start pressed |
| `pre_recording_start` / `pre_recording_end` | pre-recording |
| `instructions_start` | task explanation shown |
| `countdown_start` | countdown starts (Space/Next on the explanation) |
| `countdown_end` / `countdown_ended_early` | countdown ran out / ended early by the experimenter |
| `post_instructions_start` | „Die Zeit ist um! …" shown (post-recording on) |
| `post_recording_start` / `post_recording_end` | post-recording (post-recording on) |
| `task_end_stressor` | session complete |
| `task_abort_stressor` | window closed mid-session (best effort) |
