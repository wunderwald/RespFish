// Stressor — a timer for tasks done outside the software (e.g. paper tasks),
// with breath recording before / during / after. See docs/stressor.md.

export const CONFIG = {
  SUBJECT_CODE:        'TEST',
  DATA_DIR:            'output_data/stressor',   // do not change

  // Phase lengths (defaults of the experimenter's fields)
  PRE_RECORDING_SECS:  30,    // "calibration" before the task — records only, no signal-driven logic
  TASK_SECS:           300,   // the countdown for the task (5 min)
  POST_RECORDING:      false, // optional post-recording after the task, as long as the pre-recording

  FLUSH_INTERVAL_MS:   1000,  // recorded rows are appended to the CSV this often (max data lost on a crash)

  SEND_MARKERS:        true,
  MARKER_STREAM_URL:   'ws://localhost:9001',
};

export const STATE = {
  IDLE:              'idle',
  PRE_RECORDING:     'pre_recording',      // "calibration": recording only, ring countdown
  INSTRUCTIONS:      'instructions',       // task explanation — waits for Space/Next
  COUNTDOWN:         'countdown',          // the task: big countdown on screen
  POST_INSTRUCTIONS: 'post_instructions',  // "time is up — sit still" — waits for Space/Next (post-recording on)
  POST_RECORDING:    'post_recording',     // recording only, ring countdown
  DONE:              'done',
};
