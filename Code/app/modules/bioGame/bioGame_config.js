export const CONFIG = {
  // ── Experiment ───────────────────────────────────────────────────────────
  SUBJECT_CODE:          'TEST',
  GROUP:                 'slow',   // 'slow' (Target) | 'natural' (Control) | 'regulation' (Regulation — same as 'slow')
  // Natural group: the BPM comes from the subject's Resting baseline if its
  // estimate lies within the selected age profile's `range`; otherwise
  // (none found, or out of range — the experimenter UI then warns) the
  // profile's `defaultBpm`. The experimenter's "BPM range" switch selects the
  // profile; NATURAL_BPM_PROFILE is its initial setting.
  NATURAL_BPM_PROFILE:   'child',
  NATURAL_BPM_PROFILES: {
    child: { label: 'Child', range: [16, 20], defaultBpm: 18 },
    adult: { label: 'Adult', range: [10, 20], defaultBpm: 15 },
  },
  SHOW_CURVE:            false,
  SHOW_TIMER:            false, // time-left bar (top right) on the participant screen — hidden; true shows it again
  DATA_DIR:              'output_data/bio_game', // do not change
  SEND_MARKERS:          true,
  MARKER_STREAM_URL:     'ws://localhost:9001',

  // ── Timing ───────────────────────────────────────────────────────────────
  BLOCK_DURATION_SECS:   300,   // 5 minutes per block
  NUM_BLOCKS:            1,     // one game = the whole task (the code still supports more: intermission between games)
  CALIBRATION_SECS:      30,
  // Optional second calibration-like phase after the last game (the
  // experimenter's "post-calibration" switch). Same length as the first
  // calibration ("cal secs"); changes nothing in the game — it only
  // records the breath signal (postCalibration.csv), its range and markers.
  POST_CALIBRATION:      false,
  POSTCAL_FLUSH_COUNT:   500,   // post-calibration rows buffered before a write (one row per sample)
  COUNTDOWN_SECS:        3.75,  // 3 + 2 + 1 + GO! each 1s, GO 0.75s

  // TODO: measure real min/max from pilot recordings and replace these placeholders
  DEFAULT_CAL_RANGE:     [0.2, 0.8],  // used if the experimenter chooses "use default" after a failed calibration

  // ── Range adaptation ─────────────────────────────────────────────────────
  // Follows drift in the signal's range after calibration (see AdaptiveRange
  // in calibration.js). Applied continuously during play.
  RANGE_ADAPT:              true,  // false = keep the calibrated range for the whole session
  RANGE_WINDOW_SECS:        60,    // rolling window the 5th/95th percentiles are taken over
  RANGE_TIME_CONSTANT_SECS: 10,    // how quickly the range follows that window
  RANGE_MIN_SPAN_FRACTION:  0.3,   // range never narrows below this fraction of the calibrated span

  // ── Breath target ────────────────────────────────────────────────────────
  SLOW_BPM:              10,

  // ── Avatar ───────────────────────────────────────────────────────────────
  AVATAR_X_RATIO:        0.20,  // fixed x as fraction of canvas width
  AVATAR_SIZE_MIN:       0.10,  // height as fraction of canvas height (full inhale)
  AVATAR_SIZE_MAX:       0.17,  // height as fraction of canvas height (full exhale)
  // Nose tilt follows the fish's vertical speed, eased with this time
  // constant. Short, so the fish turns as soon as the breath turns (was 0.18).
  AVATAR_TILT_SECS:      0.05,

  // ── Stress mechanic ───────────────────────────────────────────────────────
  AVATAR_STRESS_SIZE_MIN: 0.03,  // smallest avatar height (all misses)
  AVATAR_STRESS_SIZE_MAX: 0.26,  // largest avatar height (all collects)
  AVATAR_STRESS_INIT:    0.5,   // starting stress norm (0–1)
  STRESS_GROW_STEP:      0.06,  // norm added per collect
  STRESS_SHRINK_STEP:    0.04,  // norm removed per miss
  SPEED_GROW_STEP:       0.06,  // scroll-speed norm added per collect
  SPEED_SHRINK_STEP:     0.04,  // scroll-speed norm removed per miss
  SCROLL_SPEED_MIN:      0.07,  // min item scroll speed (canvas widths/sec)
  SCROLL_SPEED_MAX:      0.22,  // max item scroll speed
  SCROLL_SPEED_INIT:     0.5,   // starting speed norm (0–1)
  BG_SCROLL_FACTOR:      0.38,  // bg scroll speed = item speed × factor

  // ── Items ─────────────────────────────────────────────────────────────────
  ITEM_SPAWN_MIN_MS:     400,
  ITEM_SPAWN_MAX_MS:     900,
  ITEM_SIZE_RATIO:       0.045, // size as fraction of canvas height
  // Hit tolerance = avatar's current (stress-scaled) height fraction × HITBOX_SCALE,
  // so the hitbox grows/shrinks along with the avatar's on-screen size.
  HITBOX_SCALE:          2.0,

  // ── Background ───────────────────────────────────────────────────────────
  BG_TEX_WIDTH:          2048,  // offscreen texture width (seamlessly tiling)
  BG_TEX_HEIGHT:         512,

  // ── Simulation / data recording ──────────────────────────────────────────
  // Gameplay advances in fixed steps of 1/SIM_FPS s, kept in sync with the
  // wall clock; each step is one frame-data row. Drawn frames are
  // interpolated between steps, so any display refresh rate looks smooth.
  SIM_FPS:               60,
  FRAME_FLUSH_COUNT:     600,   // flush after this many buffered rows (10 s at 60 fps)

  // Dropped-frame warning: rendered frames ÷ simulated steps (capped at 1)
  // below FRAME_DROP_WARN_RATIO for FRAME_DROP_WARN_SECS seconds in a row
  // warns the experimenter and logs 'frame_drop_warning' to eventData.csv.
  FRAME_DROP_WARN_RATIO: 0.9,
  FRAME_DROP_WARN_SECS:  3,
};

export const STATE = {
  IDLE:         'idle',
  CALIBRATING:  'calibrating',
  INSTRUCTIONS_CAL:  'instructions_cal',   // explanation before calibration — waits for Space/Next
  INSTRUCTIONS_TASK: 'instructions_task',  // explanation before game 1 — waits for Space/Next
  COUNTDOWN:    'countdown',
  PLAYING:      'playing',
  INTERMISSION: 'intermission', // between block 1 and block 2
  INSTRUCTIONS_POSTCAL: 'instructions_postcal',  // explanation before the post-calibration — waits for Space/Next
  POST_CALIBRATING: 'post_calibrating',          // post-calibration (after the last game) — records only
  DONE:         'done',
};

// Groups that follow the slow SLOW_BPM curve, and those that breathe at the
// subject's natural BPM. 'regulation' works exactly like 'slow' (Target) — only
// the name differs, and it is recorded as such in the data.
export const SLOW_BPM_GROUPS    = ['slow', 'regulation'];
export const NATURAL_BPM_GROUPS = ['natural'];
