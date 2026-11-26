export const CONFIG = {
  // Subject / experiment
  SUBJECT_CODE: "TEST",

  // Input signal type — set by the experimenter's "signal type" control, locked once a session starts.
  // 'physiological': continuous breath-like signal, smoothed by the shared breath filter
  //                  (modules/signal/breathFilter.js) (default).
  // 'peaksOnly':     sparse ECG-peak signal (e.g. AD Instruments fast-response output) — every
  //                  detected peak triggers a swell/fade pulse instead (see PEAK_* below). From
  //                  there on (calibration, sync/async trials, CSV) both types are identical.
  INPUT_SIGNAL_TYPE: 'physiological',
  PEAK_SWELL_MS: 80,          // rise time to full level on a detected peak
  PEAK_FADE_MS: 260,          // decay time back to 0 after the swell
  PEAK_CROSS_FRACTION: 0.5,   // fraction of the way from the tracked min to max that counts as "in a peak"

  // Calibration
  CALIBRATION_SECS: 30,     // seconds to record before first trial

  // TODO: measure real min/max from pilot recordings and replace these placeholders
  DEFAULT_CAL_RANGE: [0.2, 0.8],  // used if the experimenter chooses "use default" after a failed calibration

  // Range adaptation — follows drift in the signal's range after calibration (see AdaptiveRange
  // in calibration.js). The range is snapshotted at each trial start and fixed for that trial.
  RANGE_ADAPT: true,              // false = keep the calibrated range for the whole session
  RANGE_WINDOW_SECS: 60,          // rolling window the 5th/95th percentiles are taken over
  RANGE_TIME_CONSTANT_SECS: 10,   // how quickly the range follows that window
  RANGE_MIN_SPAN_FRACTION: 0.3,   // range never narrows below this fraction of the calibrated span

  // Trial timing
  // Trial count and duration: defaults for the experimenter's "trials" and
  // "trial secs" fields (a preset's numTrials / trialDurationSecs fill them).
  MAX_NUM_TRIALS: 30,
  TRIAL_DURATION_SECS: 10, // seconds the fish is shown; the response window comes on top

  // Inattention check (only with eye tracking on): after the first
  // GAZE_ABORT_MIN_SECS of a trial, the trial ends (aborted, reason
  // 'gaze_lost') once there has been no gaze position on screen for
  // GAZE_ABORT_LOST_SECS in a row. Blinks / lost tracking / gaze off screen
  // / no gaze samples at all all count as "not on screen".
  GAZE_ABORT: true,
  GAZE_ABORT_MIN_SECS: 5,
  GAZE_ABORT_LOST_SECS: 2,
  ITI_MIN: 2000,       // ms
  ITI_MAX: 3000,       // ms

  // Async signal — delayed real-time breath signal.
  // Delay is adaptive over this fixed set of values (not a continuous step):
  // it starts at DEFAULT_DELAY_MS and moves one step toward the front of the
  // array (smaller/harder) each time the participant correctly identifies an
  // async trial as out-of-sync, or one step toward the back (larger/easier)
  // when they get it wrong. Clamped at both ends of the array.
  DELAY_VALUES_MS: [200, 500, 800, 1000, 1200, 1600, 2200, 3000],
  DEFAULT_DELAY_MS: 1000,

  // Cloud stimulus size (fraction of the shorter half-scene dimension)
  CLOUD_SIZE_MIN: 0.10,     // at stimulusLevel = 0
  CLOUD_SIZE_MAX: 0.45,     // at stimulusLevel = 1

  // Data output base directory (relative to Electron app dir) — do not change
  DATA_DIR: "output_data/ibreath",

  // Questions after trials
  SHOW_QUESTIONS: true,      // show a post-trial response question after each trial (fixed — not exposed in experimenter UI)
  // Response window: an arrow key answers and moves on right away; no
  // answer within RESPONSE_TIMEOUT_SECS → 'timeout'. Default for the
  // experimenter's "response secs" field (a preset's responseTimeoutSecs fills it).
  RESPONSE_TIMEOUT_SECS: 5,
  RESPONSE_LEFT_COLOR:  '#b07cff',  // purple — left arrow (←)
  RESPONSE_RIGHT_COLOR: '#ff9a3c',  // orange — right arrow (→)

  // Active question set. Each entry: { id, text, answers: [left, right], labels: [left, right], probability }.
  // `answers` are the values recorded in the CSV/markers (and checked by the adaptive delay: 'yes'/'no');
  // `labels` are what the answer cards show (German). Without `labels`, the answers are shown.
  // probability values across the set must sum to ~1. `id` is the stable identifier used by
  // CSV/markers/the adaptive-delay logic (which specifically requires an 'sync' entry with
  // answers ['yes', 'no'] to function); `text`/`answers` are freely overridable display strings
  // (e.g. for translations). Replaced wholesale by a preset's `questions` list when one is
  // loaded; this single-entry default (100% 'sync') is what's used when no preset is loaded.
  QUESTIONS: [
    { id: 'sync', text: 'Hat der Fisch genau zu deinem Atem gepasst?', answers: ['yes', 'no'], labels: ['ja', 'nein'], probability: 1 },
  ],

  // Flash image
  FLASHING_IMAGE: true,         // show a flash image in 50% of trials (fixed — not exposed in experimenter UI)
  FLASH_IMAGE: 'fish2',      // image name (images/fish2.png) — label for CSV and draw-routine selector
  FLASH_DURATION: 250,          // ms the flash is visible
  FLASH_TIME_MIN: 5,            // earliest flash onset (seconds into trial)
  FLASH_TIME_MAX: 20,           // latest flash onset (seconds into trial)

  // Animation display (pre-trial animation)
  ANIMATION_DISPLAY: true, // show animated display between ITI/READY and trial
  DISPLAY_SECS: 5,         // seconds to show the animated display before each trial

  // Gaze input (optional LSL stream via second bridge)
  GAZE_STREAM_URL: 'ws://localhost:8766',
  EYELINK_CONTROL_URL: 'ws://localhost:9002',   // eyelink_to_lsl/run_bridge.py control API
  DEBUG_GAZE: false,      // overlay a dot at the current gaze position

  // Marker output (LSL via WebSocket)
  SEND_MARKERS: true,
  MARKER_STREAM_URL: 'ws://localhost:9001',

  // Experiment control
  AUTO_ADVANCE: true,      // skip the READY state — advance to next trial automatically (fixed — not exposed in experimenter UI)

  // Explanation screens before the calibration and before trial 1 — the
  // experimenter's "show instructions" switch (a preset's showInstructions
  // sets it). Off: Start goes straight into the calibration, and after it
  // the session waits (Space/Next) on a plain background before trial 1.
  SHOW_INSTRUCTIONS: true,

  // Stories (optional — the experimenter's "use stories" switch): a story
  // from a CSV file (modules/ibreath/stories.js) is shown before each
  // trial's animation; the chosen group's stories set the number of trials.
  STORY_AUTO_SECS: 5,     // default delay for "auto after" (the experimenter can change it)
  STORY_MIN_SECS: 1,      // Space is ignored for this long after a story appears (no accidental skip)
  STORY_FONT_U: 3.4,      // story text size (1 u = 1 % of screen height) — adult reading size
};

// Snapshot of the hardcoded defaults above, taken once at module load — used to reset CONFIG
// before applying a preset's configOverrides, so a value an earlier session's preset changed
// doesn't silently linger into a later session that loads no preset (or a different one) that
// doesn't mention that key. QUESTIONS is excluded: it's always set explicitly every session
// (to either a preset's `questions` or this default), never merged.
export const CONFIG_DEFAULTS = { ...CONFIG, QUESTIONS: CONFIG.QUESTIONS };

export const STATE = {
  IDLE: 'idle',
  INSTRUCTIONS_CAL: 'instructions_cal',    // explanation before calibration — waits for Space/Next
  CALIBRATING: 'calibrating',
  INSTRUCTIONS_TASK: 'instructions_task',  // explanation before the first trial — waits for Space/Next
  STORY: 'story',      // stories feature: a story before the trial's animation — Space or auto-advance
  READY: 'ready',      // between trials — waiting for experimenter
  DISPLAY: 'display',  // 5-second pre-trial animation
  TRIAL: 'trial',
  RESPONSE: 'response',   // post-trial question (SHOW_QUESTIONS only)
  ITI: 'iti',
  PAUSED: 'paused',    // experimenter paused mid-experiment
  EYETRACK_CAL: 'eyetrack_cal',  // eye tracker recalibration in progress
  DONE: 'done',
};
