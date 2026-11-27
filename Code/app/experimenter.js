// Experimenter control window — stream selection + frontend-specific controls.
import { StreamManager } from './modules/stream/stream.js';
import { EYELINK_OFFLINE, EYELINK_UNAVAILABLE_STATES, EYELINK_SETUP_STATES }
  from './modules/stream/eyelinkControl.js';
import { CONFIG }        from './modules/ibreath/config.js';
import { CONFIG as BG, NATURAL_BPM_GROUPS }  from './modules/bioGame/bioGame_config.js';
import { CONFIG as BTG } from './modules/beltTrainingGame/beltTrainingGame_config.js';
import { CONFIG as BL }  from './modules/baseline/baseline_config.js';
import { CONFIG as ST }  from './modules/stressor/stressor_config.js';
import { loadNaturalBpm, RESTING, baselineFileStem } from './modules/baseline/baselineFiles.js';
import { attachSubjectCheck } from './modules/subjectCheck.js';
import { parseStoryFile, DEFAULT_STORY_FILE, ALL_STORIES } from './modules/ibreath/stories.js';

// ── Frontend detection ────────────────────────────────────────────────────────

const frontend = new URLSearchParams(location.search).get('frontend') || 'ibreath';

// ── Resp stream (all frontends) ───────────────────────────────────────────────

const respStream = new StreamManager({
  container: document.getElementById('stream-bar'),
  label: 'resp stream',
  filter: 'resp',
});
respStream.on('sample', ({ value, channels }) => {
  window.api.stream.sendSample({ value, channels });
});

let lastRespStatus = null;
respStream.on('status', (event) => {
  lastRespStatus = event;
  window.api.stream.sendStatus(event);
});

// Scene window registers its onStatus handler after a dynamic import; if the
// stream already connected before that handler was ready the event is lost.
// When the scene calls requestStatus(), replay the last known status.
window.api.stream.onRequestStatus(() => {
  if (lastRespStatus) window.api.stream.sendStatus(lastRespStatus);
});

// ── Gaze stream (ibreath only) ────────────────────────────────────────────────

let gazeStream = null;
if (frontend === 'ibreath') {
  gazeStream = new StreamManager({
    container: document.getElementById('gaze-bar'),
    wsUrl: CONFIG.GAZE_STREAM_URL,
    label: 'gaze stream',
    filter: 'gaze',
  });
  gazeStream.on('sample', ({ channels }) => {
    window.api.stream.sendGazeSample({ channels });
  });
  gazeStream.on('status', ({ type }) => {
    if (type === 'disconnected') window.api.stream.sendGazeSample({ channels: null });
  });
} else {
  document.getElementById('gaze-bar').style.display = 'none';
}

// ── Timer bar (ibreath + baseline + stressor) ───────────────────────────────────────────

if (!['ibreath', 'baseline', 'stressor'].includes(frontend)) {
  document.getElementById('timer-bar').style.display = 'none';
}

function fmtTime(secs) {
  if (secs == null) return '—';
  secs = Math.max(0, Math.floor(secs));
  return `${Math.floor(secs / 60)}:${(secs % 60).toString().padStart(2, '0')}`;
}

// ── Settings bar (ibreath, bioGame, beltTrainingGame, baseline, stressor) ────

const settingsBar = document.getElementById('settings-bar');

if (!['ibreath', 'bioGame', 'beltTrainingGame', 'baseline', 'stressor'].includes(frontend)) {
  settingsBar.style.display = 'none';
}

// ── Frontend-specific stats section ──────────────────────────────────────────

const statsEl = document.getElementById('stats');

if (frontend === 'ibreath') {
  // ── iBreath HUD ─────────────────────────────────────────────────────────────

  statsEl.innerHTML = `
    <span>
      <span class="label">trial</span>
      <span id="ib-trial">—</span>
    </span>
    <span id="ib-trial-type">—</span>
    <span>
      <span class="label">delay</span>
      <span id="ib-delay">—</span>
    </span>
    <span>
      <span class="label">subject</span>
      <input id="ib-subject" type="text" value="${CONFIG.SUBJECT_CODE}"
             placeholder="subject code" autocomplete="off" spellcheck="false" />
    </span>
    <span id="ib-controls">
      <button id="ib-start-btn"       disabled>Start</button>
      <button id="ib-next-btn"        style="display:none">Next trial</button>
      <button id="ib-abort-btn"       style="display:none">Abort trial</button>
      <button id="ib-pause-btn"       style="display:none">Pause</button>
      <button id="ib-play-btn"        style="display:none">Play</button>
      <button id="ib-cal-retry-btn"   style="display:none">Retry calibration</button>
      <button id="ib-cal-default-btn" style="display:none">Use default calibration</button>
    </span>
    <span id="ib-space-hint" class="space-hint" style="display:none">Press SPACE to continue</span>
    <span id="ib-eyetrack-group" class="eyetrack-group" style="display:none">
      <span class="label">eye tracker</span>
      <span id="ib-eyelink-state" class="eyelink-state" data-state="offline"
            title="run_bridge.py control connection (${CONFIG.EYELINK_CONTROL_URL})">offline</span>
      <button id="ib-gaze-btn" disabled title="Run an EyeLink calibration on the participant screen">Calibrate</button>
      <button id="ib-eyelink-rec-btn" disabled>Start recording</button>
      <label id="debug-gaze-label"><input type="checkbox" id="s-debug-gaze" ${CONFIG.DEBUG_GAZE ? 'checked' : ''}> show gaze position</label>
      <span id="ib-eyelink-hint" class="eyelink-hint" style="display:none"
            title="EyeLink setup mode only ends when the operator exits it">Host PC: C calibrate · V validate · Enter accept · Esc exit setup</span>
      <span id="ib-eyelink-error" class="preset-warning" style="display:none"></span>
    </span>
  `;

  // ── iBreath settings bar ────────────────────────────────────────────────────

  settingsBar.innerHTML = `
    <span class="label">settings</span>
    <label><input type="checkbox" id="s-use-eye-tracking"> use eye tracking</label>
    <span class="label">signal type</span>
    <select id="s-signal-type" class="stream-select">
      <option value="physiological" ${CONFIG.INPUT_SIGNAL_TYPE === 'physiological' ? 'selected' : ''}>Physiological</option>
      <option value="peaksOnly"     ${CONFIG.INPUT_SIGNAL_TYPE === 'peaksOnly'     ? 'selected' : ''}>Peaks only</option>
    </select>
    <span class="label">cal secs</span>
    <input id="s-cal-secs" type="number" class="settings-num" min="5" max="120" step="5"
           value="${CONFIG.CALIBRATION_SECS}" />
    <span class="label">trials</span>
    <input id="s-num-trials" type="number" class="settings-num" min="1" step="1"
           value="${CONFIG.MAX_NUM_TRIALS}" title="Number of trials — filled in by a preset that defines numTrials; editable" />
    <span id="s-trials-warning" class="preset-warning" style="display:none"></span>
    <span class="label">trial secs</span>
    <input id="s-trial-secs" type="number" class="settings-num" min="1" step="1"
           value="${CONFIG.TRIAL_DURATION_SECS}" title="Seconds per trial (the response window, &quot;response secs&quot;, comes on top) — filled in by a preset that defines trialDurationSecs; editable" />
    <span id="s-trial-secs-warning" class="preset-warning" style="display:none"></span>
    <span class="label">response secs</span>
    <input id="s-response-secs" type="number" class="settings-num" min="1" step="1"
           value="${CONFIG.RESPONSE_TIMEOUT_SECS}" title="How long the question (answer screen) stays up at most — an answer moves on right away; no answer by then is recorded as timeout. Filled in by a preset that defines responseTimeoutSecs; editable" />
    <span id="s-response-secs-warning" class="preset-warning" style="display:none"></span>
    <span class="label">preset</span>
    <select id="s-preset" class="stream-select">
      <option value="">None (sync only)</option>
      <option value="iBreath_mixed_questions" selected>iBreath — mixed questions</option>
      <option value="iBreath_only_sync_question">iBreath — sync only</option>
      <option value="iBreath_adults">iBreath — adults</option>
      <option value="iBeat_mixed_questions">iBeat — mixed questions</option>
      <option value="iBeat_only_sync_question">iBeat — sync only</option>
      <option value="iBeat_adults">iBeat — adults</option>
      <option value="__browse__">Browse…</option>
    </select>
    <span id="s-preset-status" style="font-size:11px;opacity:0.6"></span>
    <span id="ib-preset-warning" class="preset-warning" style="display:none"></span>
    <label title="Read each question aloud (German, local Piper TTS) when the answer screen appears">
      <input type="checkbox" id="s-read-questions" disabled> read out questions</label>
    <span id="s-tts-status" style="font-size:11px;opacity:0.6">checking TTS…</span>
    <label title="Explanation screens before the calibration and before trial 1. Off: Start goes straight into the calibration; after it, Space/Next starts trial 1. A preset's showInstructions sets it.">
      <input type="checkbox" id="s-show-instructions" ${CONFIG.SHOW_INSTRUCTIONS ? 'checked' : ''}> show instructions</label>
    <label title="Show a story (from a CSV file) before each trial — one trial per story">
      <input type="checkbox" id="s-use-stories"> use stories</label>
  `;

  const stateEl            = document.getElementById('ib-state-text');   // in #timer-bar
  const elapsedEl          = document.getElementById('ib-elapsed');       // in #timer-bar
  const remainingEl        = document.getElementById('ib-remaining');     // in #timer-bar
  const trialEl            = document.getElementById('ib-trial');
  const delayEl            = document.getElementById('ib-delay');
  const trialTypeEl        = document.getElementById('ib-trial-type');
  const subjectInput       = document.getElementById('ib-subject');
  const subjectCheck       = attachSubjectCheck(subjectInput, document.getElementById('ib-start-btn'),
    (code) => `${CONFIG.DATA_DIR}/${code}/trialData.csv`);
  const startBtn           = document.getElementById('ib-start-btn');
  const nextBtn            = document.getElementById('ib-next-btn');
  const spaceHintEl        = document.getElementById('ib-space-hint');
  const abortBtn           = document.getElementById('ib-abort-btn');
  const pauseBtn           = document.getElementById('ib-pause-btn');
  const playBtn            = document.getElementById('ib-play-btn');
  const gazeBtn            = document.getElementById('ib-gaze-btn');
  const calRetryBtn        = document.getElementById('ib-cal-retry-btn');
  const calDefaultBtn      = document.getElementById('ib-cal-default-btn');
  const useEyeTrackingBox  = document.getElementById('s-use-eye-tracking');
  const eyetrackGroupEl    = document.getElementById('ib-eyetrack-group');
  const eyelinkStateEl     = document.getElementById('ib-eyelink-state');
  const eyelinkRecBtn      = document.getElementById('ib-eyelink-rec-btn');
  const eyelinkErrorEl     = document.getElementById('ib-eyelink-error');
  const eyelinkHintEl      = document.getElementById('ib-eyelink-hint');
  const gazeBarEl          = document.getElementById('gaze-bar');
  eyetrackGroupEl.appendChild(gazeBarEl);   // fold the existing gaze-stream status pill into the shared group

  const signalTypeSelect  = document.getElementById('s-signal-type');
  const numTrialsInput    = document.getElementById('s-num-trials');
  const trialsWarningEl   = document.getElementById('s-trials-warning');
  const trialSecsInput    = document.getElementById('s-trial-secs');
  const trialSecsWarningEl = document.getElementById('s-trial-secs-warning');
  const responseSecsInput  = document.getElementById('s-response-secs');
  const responseSecsWarningEl = document.getElementById('s-response-secs-warning');
  const presetSelect      = document.getElementById('s-preset');
  const presetStatusEl    = document.getElementById('s-preset-status');
  const presetWarningEl   = document.getElementById('ib-preset-warning');
  const readQuestionsBox  = document.getElementById('s-read-questions');
  const useStoriesBox     = document.getElementById('s-use-stories');
  const showInstructionsBox = document.getElementById('s-show-instructions');
  // Stories row — appears under the settings bar while "use stories" is on.
  const storiesBar = document.createElement('div');
  storiesBar.id = 'stories-bar';
  storiesBar.style.display = 'none';
  storiesBar.innerHTML = `
    <span class="label">stories</span>
    <span id="s-story-file" class="story-file">—</span>
    <button id="s-story-load" title="Load a different story file (CSV: story_number, story, optional randomization_group)">Load CSV…</button>
    <span class="label">group</span>
    <select id="s-story-group" class="stream-select"></select>
    <span id="s-story-info" class="story-info"></span>
    <span class="label">advance</span>
    <select id="s-story-advance" class="stream-select" title="How the story screen ends: the participant presses Space (or you click Next), or automatically after the set time">
      <option value="space">wait for Space</option>
      <option value="auto">auto after</option>
    </select>
    <input id="s-story-secs" type="number" class="settings-num" min="0.5" step="0.5" value="${CONFIG.STORY_AUTO_SECS}" disabled />
    <span class="label">s</span>
    <span id="s-story-warning" class="preset-warning" style="display:none"></span>
  `;
  settingsBar.insertAdjacentElement('afterend', storiesBar);
  const storyFileEl    = document.getElementById('s-story-file');
  const storyLoadBtn   = document.getElementById('s-story-load');
  const storyGroupSel  = document.getElementById('s-story-group');
  const storyInfoEl    = document.getElementById('s-story-info');
  const storyAdvSel    = document.getElementById('s-story-advance');
  const storySecsInput = document.getElementById('s-story-secs');
  const storyWarnEl    = document.getElementById('s-story-warning');
  const ttsStatusEl       = document.getElementById('s-tts-status');
  let ibLocked = false;   // settings locked (session started)
  // Start needs both: the scene's go-ahead (stream / EyeLink ready) and no
  // read-out rendering in progress (see prerenderQuestions).
  let hudStartEnabled = false;
  let ttsBusy = true;     // until the TTS status is known
  const applyStartEnabled = () => subjectCheck.setStartEnabled(hudStartEnabled && !ttsBusy);

  // ── Clocks ──────────────────────────────────────────────────────────────────

  let experimentStartedAt = null;
  let stateTimer          = null;   // { startedAt, duration } or null

  setInterval(() => {
    elapsedEl.textContent   = experimentStartedAt
      ? fmtTime((Date.now() - experimentStartedAt) / 1000)
      : '—';
    remainingEl.textContent = (stateTimer && stateTimer.duration != null)
      ? fmtTime(stateTimer.duration - (Date.now() - stateTimer.startedAt) / 1000)
      : '—';
  }, 250);

  // ── Receive state from scene window ─────────────────────────────────────────

  let gazeCalibrating  = false;
  let eyelinkState     = EYELINK_OFFLINE;
  let eyelinkRecording = false;

  const EYELINK_LABELS = {
    setup:   'setup — waiting for operator',
    aborted: 'aborted — bridge shutting down',
  };

  // Eye-tracker buttons only make sense while the bridge's control socket is
  // up and it isn't busy connecting / calibrating.
  function updateEyelinkControls() {
    const online  = !EYELINK_UNAVAILABLE_STATES.has(eyelinkState);
    const inSetup = EYELINK_SETUP_STATES.has(eyelinkState);
    const busy    = gazeCalibrating || inSetup || eyelinkState === 'connecting';
    const label   = EYELINK_LABELS[eyelinkState] ?? eyelinkState;
    eyelinkStateEl.textContent   = eyelinkRecording && eyelinkState !== 'recording'
      ? `${label} (recording)` : label;
    eyelinkHintEl.style.display  = inSetup ? '' : 'none';
    eyelinkStateEl.dataset.state = eyelinkState;
    gazeBtn.disabled             = !online || busy;
    eyelinkRecBtn.disabled       = !online || busy;
    eyelinkRecBtn.textContent    = eyelinkRecording ? 'Stop recording' : 'Start recording';
  }

  window.api.hud.onState(({ stateText, stateColor, trialText, delayText, trialType,
                             startEnabled, nextVisible, abortVisible, pauseVisible, playVisible, inputsLocked,
                             experimentStartedAt: esa, stateTimer: st, gazeCalibrating: gc, calFailed,
                             eyelinkState: es, eyelinkRecording: er, eyelinkError: ee, ttsWarning: tw }) => {
    if (esa !== undefined) experimentStartedAt = esa;
    if (st  !== undefined) stateTimer          = st;
    if (stateText    !== undefined) stateEl.textContent        = stateText;
    if (stateColor   !== undefined) stateEl.style.color        = stateColor;
    if (trialText    !== undefined) trialEl.textContent        = trialText;
    if (delayText    !== undefined) delayEl.textContent        = delayText;
    if (trialType    !== undefined) {
      trialTypeEl.textContent  = trialType ? trialType.toUpperCase() : '—';
      trialTypeEl.dataset.type = trialType ?? '';
    }
    if (startEnabled !== undefined) { hudStartEnabled = startEnabled; applyStartEnabled(); }
    if (nextVisible  !== undefined) {
      nextBtn.style.display     = nextVisible ? '' : 'none';
      spaceHintEl.style.display = nextVisible ? '' : 'none';
    }
    if (abortVisible !== undefined) abortBtn.style.display     = abortVisible ? '' : 'none';
    if (pauseVisible !== undefined) pauseBtn.style.display     = pauseVisible ? '' : 'none';
    if (playVisible  !== undefined) playBtn.style.display      = playVisible  ? '' : 'none';
    if (gc !== undefined) gazeCalibrating  = gc;
    if (es !== undefined) eyelinkState     = es;
    if (er !== undefined) eyelinkRecording = er;
    if (gc !== undefined || es !== undefined || er !== undefined) updateEyelinkControls();
    if (ee !== undefined) {
      eyelinkErrorEl.textContent   = ee ? `⚠ ${ee}` : '';
      eyelinkErrorEl.style.display = ee ? '' : 'none';
    }
    if (tw) setTtsStatus(`⚠ ${tw}`, true);   // read-out problem during the session
    if (calFailed    !== undefined) {
      calRetryBtn.style.display   = calFailed ? '' : 'none';
      calDefaultBtn.style.display = calFailed ? '' : 'none';
    }
    if (inputsLocked !== undefined) {
      ibLocked = inputsLocked;
      subjectInput.disabled       = inputsLocked;
      if (inputsLocked) subjectCheck.lock();
      if (inputsLocked) {
        // Stream selection stays live even once everything else locks, so the
        // experimenter can recover from a dropped stream mid-session.
        for (const el of [...settingsBar.querySelectorAll('input, button, select'),
                          ...storiesBar.querySelectorAll('input, button, select')]) {
          el.disabled = true;
        }
      }
    }
  });

  // ── Send actions to scene window ─────────────────────────────────────────────

  startBtn.addEventListener('click', () => {
    if (!subjectCheck.isValid()) return;   // the hint under the subject field says why
    if (ttsBusy) return;                   // questions still rendering (status says so)
    const storyIssue = storyProblem();
    if (storyIssue) { setStoryWarning(`⚠ ${storyIssue}`); return; }
    const stories = useStoriesBox.checked ? {
      file:     storyData.fileName,
      group:    storyGroupSel.value === ALL_STORIES ? 'all' : storyGroupSel.value,
      advance:  storyAdvSel.value,
      autoSecs: storyAutoSecs() ?? CONFIG.STORY_AUTO_SECS,
      items:    currentStories().map(({ number, text, group }) => ({ number, text, group })),
    } : null;
    const numTrials = parseTrialCount(numTrialsInput.value);
    if (numTrials == null) {   // the warning next to the field says why
      updateTrialsWarning();
      numTrialsInput.focus();
      return;
    }
    const trialDurationSecs = parseTrialCount(trialSecsInput.value);
    if (trialDurationSecs == null) {
      updateTrialSecsWarning();
      trialSecsInput.focus();
      return;
    }
    const responseTimeoutSecs = parseTrialCount(responseSecsInput.value);
    if (responseTimeoutSecs == null) {
      updateResponseSecsWarning();
      responseSecsInput.focus();
      return;
    }
    window.api.hud.sendAction({
      type:            'start',
      subjectCode:     subjectCheck.code(),
      // Recorded in trialData.csv (`preset`); commas would break the column.
      presetName:      (activePreset?.name ?? '').replace(/[,\r\n]/g, ' '),
      debugGaze:       document.getElementById('s-debug-gaze').checked,
      inputSignalType: signalTypeSelect.value,
      calibrationSecs: parseInt(document.getElementById('s-cal-secs').value) || CONFIG.CALIBRATION_SECS,
      numTrials,
      trialDurationSecs,
      responseTimeoutSecs,
      readQuestions:   readQuestionsBox.checked,
      showInstructions: showInstructionsBox.checked,
      stories,
      questions:       activePreset?.questions ?? null,
      configOverrides: activePreset?.configOverrides ?? null,
    });
  });
  nextBtn.addEventListener('click',  () => window.api.hud.sendAction({ type: 'next' }));
  abortBtn.addEventListener('click', () => window.api.hud.sendAction({ type: 'abort' }));
  pauseBtn.addEventListener('click', () => window.api.hud.sendAction({ type: 'pause' }));
  playBtn.addEventListener('click',  () => window.api.hud.sendAction({ type: 'play' }));
  gazeBtn.addEventListener('click',  () => window.api.hud.sendAction({ type: 'recalibrateGaze' }));
  eyelinkRecBtn.addEventListener('click', () => window.api.hud.sendAction({
    type: eyelinkRecording ? 'eyelinkStopRecording' : 'eyelinkStartRecording',
  }));
  calRetryBtn.addEventListener('click',   () => window.api.hud.sendAction({ type: 'retryCalibration' }));
  calDefaultBtn.addEventListener('click', () => window.api.hud.sendAction({ type: 'useDefaultCalibration' }));

  // ── Eye tracking on/off — unchecked by default; hides the whole eye-tracking group ────

  function applyEyeTrackingVisibility(enabled) {
    eyetrackGroupEl.style.display = enabled ? '' : 'none';
  }
  applyEyeTrackingVisibility(useEyeTrackingBox.checked);

  function setEyeTracking(enabled) {
    useEyeTrackingBox.checked = enabled;
    applyEyeTrackingVisibility(enabled);
    window.api.hud.sendAction({ type: 'setUseEyeTracking', value: enabled });
  }
  useEyeTrackingBox.addEventListener('change', () => setEyeTracking(useEyeTrackingBox.checked));

  // ── Presets ──────────────────────────────────────────────────────────────────
  //
  // A preset is a JSON file (bundled under app/presets/, or any file via
  // "Browse…") that can define: inputSignalType / useEyeTracking (pre-filled
  // and locked in the UI the moment the preset loads — not deferred to
  // Start), numTrials / trialDurationSecs / responseTimeoutSecs (pre-filled, but stay editable), a custom `questions` list (replacing the default
  // sync-only question), and arbitrary `configOverrides` (applied to CONFIG
  // at Start, same as every other setting). See docs/ibreath.md for the file
  // format.

  let activePreset = null;

  // Whole number ≥ 1, or null.
  function parseTrialCount(v) {
    const n = Number(v);
    return Number.isInteger(n) && n >= 1 ? n : null;
  }

  // Trial attributes are balanced in shuffled blocks — left/right and
  // fish0/fish1 in blocks of 4 (sync/async in blocks of 2) — so
  // only a multiple of 4 gives exactly balanced counts. Not blocking: the
  // session runs either way.
  function updateTrialsWarning() {
    const n = parseTrialCount(numTrialsInput.value);
    const msg = n == null
      ? '⚠ trials must be a whole number ≥ 1'
      : n % 4 !== 0
        ? `⚠ ${n} is not a multiple of 4: trial params won't be exactly balanced`
        : '';
    trialsWarningEl.textContent   = msg;
    trialsWarningEl.style.display = msg ? '' : 'none';
  }
  numTrialsInput.addEventListener('input', updateTrialsWarning);

  function updateTrialSecsWarning() {
    const msg = parseTrialCount(trialSecsInput.value) == null ? '⚠ trial secs must be a whole number ≥ 1' : '';
    trialSecsWarningEl.textContent   = msg;
    trialSecsWarningEl.style.display = msg ? '' : 'none';
  }
  trialSecsInput.addEventListener('input', updateTrialSecsWarning);

  function updateResponseSecsWarning() {
    const msg = parseTrialCount(responseSecsInput.value) == null ? '⚠ response secs must be a whole number ≥ 1' : '';
    responseSecsWarningEl.textContent   = msg;
    responseSecsWarningEl.style.display = msg ? '' : 'none';
  }
  responseSecsInput.addEventListener('input', updateResponseSecsWarning);

  function updateSyncWarning(questions) {
    const list = questions?.length ? questions : CONFIG.QUESTIONS;
    const hasSync = list.some(q => q.id === 'sync');
    presetWarningEl.style.display = hasSync ? 'none' : '';
    presetWarningEl.textContent = hasSync ? '' :
      '⚠ no "sync" question in this preset — the adaptive async delay will never change';
  }

  function applyPreset(preset) {
    activePreset = preset;

    if (preset?.inputSignalType !== undefined) {
      signalTypeSelect.value    = preset.inputSignalType;
      signalTypeSelect.disabled = true;
    } else {
      signalTypeSelect.disabled = false;
    }

    // "show instructions": set by the preset if it defines it (stays editable).
    if (typeof preset?.showInstructions === 'boolean') showInstructionsBox.checked = preset.showInstructions;

    if (preset?.useEyeTracking != null) {
      setEyeTracking(preset.useEyeTracking);
      useEyeTrackingBox.disabled = true;
    } else {
      useEyeTrackingBox.disabled = false;
    }

    // Trial count and duration: the preset fills the field, which stays
    // editable (the value in the field at Start is what's used). A bad
    // preset value leaves the field as it was and says why.
    for (const [key, input, label] of [['numTrials', numTrialsInput, 'trials'],
                                       ['trialDurationSecs', trialSecsInput, 'trial secs'],
                                       ['responseTimeoutSecs', responseSecsInput, 'response secs']]) {
      if (preset?.[key] === undefined) continue;
      const n = parseTrialCount(preset[key]);
      if (n != null) {
        input.value = n;
      } else {
        const warn = `⚠ preset ${key} ${JSON.stringify(preset[key])} is not a whole number ≥ 1 — set ${label} manually`;
        presetStatusEl.textContent = presetStatusEl.textContent ? `${presetStatusEl.textContent} · ${warn}` : warn;
      }
    }
    // Stories on: the story count rules the trials field; the preset's
    // trial count comes back when stories are switched off.
    if (useStoriesBox.checked && preset?.numTrials !== undefined && parseTrialCount(preset.numTrials) != null) {
      trialsBeforeStories = String(parseTrialCount(preset.numTrials));
    }
    updateStories();
    updateTrialsWarning();
    updateTrialSecsWarning();
    updateResponseSecsWarning();

    updateSyncWarning(preset?.questions);
    prerenderQuestions();   // this preset's questions, so Start doesn't wait for TTS
  }

  // ── Stories (optional) ───────────────────────────────────────────────────────
  //
  // "use stories" shows the stories row and loads the default story file
  // (DEFAULT_STORY_FILE); "Load CSV…" replaces it. The chosen randomization
  // group's stories are sent with Start; the scene shuffles them over the
  // trials (one each), so their number sets the trial count — the trials
  // field shows it and is locked meanwhile. See modules/ibreath/stories.js.

  let storyData = null;             // { fileName, parsed } — the loaded story file
  let trialsBeforeStories = null;   // trials value to restore when stories go off

  function currentStories() {
    return storyData?.parsed.groups.get(storyGroupSel.value) ?? [];
  }

  function storyAutoSecs() {
    const v = Number(storySecsInput.value);
    return Number.isFinite(v) && v > 0 ? v : null;
  }

  function setStoryWarning(msg) {
    storyWarnEl.textContent   = msg;
    storyWarnEl.style.display = msg ? '' : 'none';
  }

  // Why Start can't go ahead with stories on, or '' if it can.
  function storyProblem() {
    if (!useStoriesBox.checked) return '';
    if (!storyData) return 'no story file loaded';
    if (currentStories().length === 0) return 'no stories in the selected group';
    if (storyAdvSel.value === 'auto' && storyAutoSecs() == null) return 'auto-advance time must be > 0 s';
    return '';
  }

  function updateStories() {
    const on = useStoriesBox.checked;
    storiesBar.style.display = on ? '' : 'none';
    if (!on) {
      if (trialsBeforeStories != null) numTrialsInput.value = trialsBeforeStories;
      trialsBeforeStories = null;
      numTrialsInput.disabled = ibLocked;
      numTrialsInput.title = 'Number of trials — filled in by a preset that defines numTrials; editable';
      updateTrialsWarning();
      return;
    }
    if (trialsBeforeStories == null) trialsBeforeStories = numTrialsInput.value;
    const n = currentStories().length;
    if (n > 0) numTrialsInput.value = n;
    numTrialsInput.disabled = true;
    numTrialsInput.title = 'Set by the stories: one trial per story in the selected group';
    storyInfoEl.textContent = storyData ? `${n} stor${n === 1 ? 'y' : 'ies'} → ${n} trial${n === 1 ? '' : 's'}` : '';
    storySecsInput.disabled = ibLocked || storyAdvSel.value !== 'auto';
    const problem = storyProblem();
    const notes = storyData?.parsed.warnings ?? [];
    setStoryWarning(problem ? `⚠ ${problem}` : notes.length ? `⚠ ${notes.join(' · ')}` : '');
    updateTrialsWarning();
  }

  // Reads and parses a story file; keeps the previous one if it fails.
  async function loadStoryFile(path) {
    const fileName = path.split(/[\\/]/).pop();
    let parsed;
    try {
      const res = await window.api.readFile(path);
      if (!res.ok) throw new Error(res.error);
      parsed = parseStoryFile(res.content);
    } catch (e) {
      parsed = { ok: false, error: e.message };
    }
    if (!parsed.ok) {
      setStoryWarning(`⚠ could not load ${fileName}: ${parsed.error}`);
      return;
    }
    const previous = storyGroupSel.value;
    storyData = { fileName, parsed };
    storyFileEl.textContent = fileName;
    storyFileEl.title = path;
    storyGroupSel.innerHTML = [...parsed.groups].map(([g, list]) =>
      `<option value="${g.replace(/"/g, '&quot;')}">${g === ALL_STORIES ? 'all' : g === '' ? '(empty)' : g} (${list.length})</option>`).join('');
    if (parsed.groups.has(previous)) storyGroupSel.value = previous;
    storyGroupSel.title = parsed.hasGroupColumn ? 'randomization_group' : 'The file has no randomization_group column: all stories are used';
    updateStories();
  }

  useStoriesBox.addEventListener('change', async () => {
    if (useStoriesBox.checked && !storyData) await loadStoryFile(DEFAULT_STORY_FILE);
    updateStories();
  });
  storyGroupSel.addEventListener('change', updateStories);
  storyAdvSel.addEventListener('change', updateStories);
  storySecsInput.addEventListener('input', updateStories);
  storyLoadBtn.addEventListener('click', async () => {
    const path = await window.api.pickFile({ title: 'Load story file', extensions: ['csv', 'txt'] });
    if (path) await loadStoryFile(path);
  });

  // ── Read-out (TTS) ───────────────────────────────────────────────────────────
  //
  // Optional: needs Piper, installed by `npm run tts:setup` (not in git). If
  // it's missing, the switch stays off and disabled and the status says why.
  // Otherwise the current question set is rendered right away — on load, on
  // every preset switch and when the switch is turned on — so the audio is
  // cached before Start (the scene window loads it from the cache then).
  // While that runs, Start is disabled. Switching presets (or the switch)
  // mid-render is safe: the main process renders one request at a time,
  // each call gets a sequence number, and only the newest one's result
  // counts — Start comes back once the *current* question set is ready.

  let ttsAvailable = false;
  let ttsRenderSeq = 0;

  function setTtsStatus(text, warn = false) {
    ttsStatusEl.textContent = text;
    ttsStatusEl.className   = warn ? 'preset-warning' : '';
    ttsStatusEl.style.opacity = warn ? '' : '0.6';
  }

  function currentQuestions() {
    return activePreset?.questions?.length ? activePreset.questions : CONFIG.QUESTIONS;
  }

  function setTtsBusy(busy) {
    ttsBusy = busy;
    applyStartEnabled();
  }

  async function prerenderQuestions() {
    if (!ttsAvailable) return;
    const seq = ++ttsRenderSeq;   // a newer call (preset switch, switch toggled) supersedes this one
    if (!readQuestionsBox.checked) { setTtsStatus('read-out off'); setTtsBusy(false); return; }
    const texts = currentQuestions().map((q) => q.text);
    const n = `${texts.length} question${texts.length === 1 ? '' : 's'}`;
    setTtsBusy(true);
    setTtsStatus(`⏳ preparing read-out (${n})… Start is enabled when it's done`, true);
    let res;
    try {
      res = await window.api.tts.prerender(texts);
    } catch (e) {
      res = { ok: false, errors: [e.message] };
    }
    if (seq !== ttsRenderSeq) return;   // superseded — the newer call manages status and Start
    if (res.ok) setTtsStatus(`read-out ready (${n})`);
    else setTtsStatus(`⚠ read-out failed: ${res.errors?.[0] ?? 'unknown error'} — questions stay silent`, true);
    setTtsBusy(false);   // done either way: a failed render doesn't block the session
  }

  readQuestionsBox.addEventListener('change', prerenderQuestions);

  (async () => {
    let st;
    try {
      st = await window.api.tts.status();
    } catch (e) {
      st = { available: false, reason: e.message };
    }
    ttsAvailable = st.available;
    if (!ttsAvailable) {
      readQuestionsBox.checked = false;
      setTtsStatus(`⚠ read-out unavailable: ${st.reason}`, true);
      setTtsBusy(false);
      return;
    }
    if (!ibLocked) readQuestionsBox.disabled = false;
    readQuestionsBox.checked = true;
    prerenderQuestions();
  })();

  async function fetchBundledPreset(name) {
    const res = await fetch(`presets/${name}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  presetSelect.addEventListener('change', async () => {
    const value = presetSelect.value;
    presetStatusEl.textContent = '';

    if (value === '') {
      applyPreset(null);
      return;
    }

    if (value === '__browse__') {
      try {
        const path = await window.api.pickFile({ title: 'Load iBreath preset', extensions: ['json'] });
        if (!path) { presetSelect.value = ''; applyPreset(null); return; }
        const result = await window.api.readFile(path);
        if (!result.ok) throw new Error(result.error);
        const preset = JSON.parse(result.content);
        const fileName = path.split(/[\\/]/).pop();
        preset.name ??= fileName.replace(/\.json$/i, '');   // recorded as the preset's name
        presetStatusEl.textContent = `loaded: ${fileName}`;
        applyPreset(preset);   // may append a warning to the status
      } catch (err) {
        console.error('[Preset] failed to load:', err);
        presetStatusEl.textContent = `⚠ failed to load: ${err.message}`;
        presetSelect.value = '';
        applyPreset(null);
      }
      return;
    }

    try {
      applyPreset(await fetchBundledPreset(value));
    } catch (err) {
      console.error('[Preset] failed to load:', err);
      presetStatusEl.textContent = `⚠ failed to load: ${err.message}`;
      presetSelect.value = '';
      applyPreset(null);
    }
  });

  // Initial state: the default preset (selected in the dropdown above),
  // loaded through the same path as picking it by hand — falls back to
  // "None" if it can't be loaded.
  presetSelect.dispatchEvent(new Event('change'));

  // ── Keyboard shortcuts ────────────────────────────────────────────────────────

  window.addEventListener('keydown', (e) => {
    if (document.activeElement === subjectInput) return;
    switch (e.code) {
      case 'Space':      e.preventDefault(); window.api.hud.sendAction({ type: 'next' }); break;
      case 'Escape':     window.api.hud.sendAction({ type: 'abort' }); break;
      // iBreath's #onResponse expects the side ('left' = first answer label).
      case 'ArrowLeft':  window.api.hud.sendAction({ type: 'response', value: 'left' });  break;
      case 'ArrowRight': window.api.hud.sendAction({ type: 'response', value: 'right' }); break;
    }
  });

  // ── Request current HUD state on load ────────────────────────────────────────

  window.api.hud.sendAction({ type: 'ready' });

} else if (frontend === 'visualizer') {
  // ── Visualizer status ────────────────────────────────────────────────────────

  statsEl.innerHTML = `
    <span><span id="v-status-dot"></span><span id="v-status-text">connecting…</span></span>
    <span><span class="label">value</span><span id="v-val">—</span></span>
    <span><span class="label">samples/s</span><span id="v-sps">—</span></span>
  `;
  const vDotEl  = document.getElementById('v-status-dot');
  const vTextEl = document.getElementById('v-status-text');
  const vValEl  = document.getElementById('v-val');
  const vSpsEl  = document.getElementById('v-sps');

  window.api.frontend.onState(({ dotClass, statusText, value, sps }) => {
    if (dotClass   !== undefined) vDotEl.className    = dotClass;
    if (statusText !== undefined) vTextEl.textContent = statusText;
    if (value      !== undefined && value !== null) vValEl.textContent = value;
    if (sps        !== undefined) vSpsEl.textContent  = sps;
  });

} else if (frontend === 'bioGame') {
  // ── BioGame HUD ──────────────────────────────────────────────────────────────

  statsEl.innerHTML = `
    <span>
      <span class="label">status</span>
      <span id="bg-status">waiting for stream…</span>
    </span>
    <span>
      <span class="label">subject</span>
      <input id="bg-subject" type="text" value="${BG.SUBJECT_CODE}"
             placeholder="subject code" autocomplete="off" spellcheck="false" />
    </span>
    <span>
      <span class="label">group</span>
      <select id="bg-group" class="stream-select">
        <option value="slow">Target (slow ${BG.SLOW_BPM} BPM)</option>
        <option value="natural">Control (natural)</option>
        <option value="regulation">Regulation (slow ${BG.SLOW_BPM} BPM)</option>
      </select>
    </span>
    <span id="bg-natural-bpm-wrap">
      <span class="label">natural BPM</span>
      <input id="bg-natural-bpm" type="number" min="4" max="20" step="0.5"
             value="${BG.NATURAL_BPM_PROFILES[BG.NATURAL_BPM_PROFILE].defaultBpm}" style="width:46px" />
      <select id="bg-bpm-profile" class="stream-select" title="Valid range for the baseline estimate, and the default used otherwise">
        ${Object.entries(BG.NATURAL_BPM_PROFILES).map(([key, p]) =>
          `<option value="${key}" ${key === BG.NATURAL_BPM_PROFILE ? 'selected' : ''}>${p.label} (${p.range[0]}–${p.range[1]})</option>`).join('')}
      </select>
      <span id="bg-bpm-source" style="font-size:11px;opacity:0.5">—</span>
    </span>
    <span>
      <span class="label">score</span>
      <span id="bg-score">—</span>
    </span>
    <span title="Time left in the running game">
      <span class="label">time left</span>
      <span id="bg-time-left" style="font-variant-numeric:tabular-nums">—</span>
    </span>
    <span id="ib-controls">
      <button id="bg-start-btn"       disabled>Start</button>
      <button id="bg-next-btn"        style="display:none">Start Game 2</button>
      <button id="bg-abort-btn"       style="display:none">Abort game</button>
      <button id="bg-cal-retry-btn"   style="display:none">Retry calibration</button>
      <button id="bg-cal-default-btn" style="display:none">Use default calibration</button>
    </span>
    <span id="bg-space-hint" class="space-hint" style="display:none">Press SPACE to continue</span>
    <span id="bg-warning" style="display:none;color:#e0a838;"></span>
  `;

  // ── bioGame settings bar ──────────────────────────────────────────────────────

  settingsBar.innerHTML = `
    <span class="label">settings</span>
    <label><input type="checkbox" id="bg-show-curve" ${BG.SHOW_CURVE ? 'checked' : ''}>
      show target curve</label>
    <span class="label">cal secs</span>
    <input id="bg-cal-secs" type="number" class="settings-num" min="5" max="120" step="5"
           value="${BG.CALIBRATION_SECS}" />
    <label title="After the last game: a second calibration-like phase of the same length (cal secs). It only records the breath signal and sends markers — nothing in the game changes.">
      <input type="checkbox" id="bg-post-cal" ${BG.POST_CALIBRATION ? 'checked' : ''}> post-calibration</label>
  `;

  const bgStatusEl   = document.getElementById('bg-status');
  const bgSubjectEl  = document.getElementById('bg-subject');
  const bgSubjectCheck = attachSubjectCheck(bgSubjectEl, document.getElementById('bg-start-btn'),
    (code) => `${BG.DATA_DIR}/${code}/eventData.csv`);
  const bgGroupEl    = document.getElementById('bg-group');
  const bgNatBpmWrap = document.getElementById('bg-natural-bpm-wrap');
  const bgNatBpmEl   = document.getElementById('bg-natural-bpm');
  const bgBpmSrcEl   = document.getElementById('bg-bpm-source');
  const bgBpmProfileEl = document.getElementById('bg-bpm-profile');
  const bgScoreEl    = document.getElementById('bg-score');
  const bgTimeLeftEl = document.getElementById('bg-time-left');

  // Game countdown: the scene sends when the running game ends (blockEndsAt,
  // wall-clock ms; null between games) — counted down here.
  let bgBlockEndsAt = null;
  setInterval(() => {
    bgTimeLeftEl.textContent = bgBlockEndsAt == null
      ? '—'
      : fmtTime(Math.ceil(Math.max(0, bgBlockEndsAt - Date.now()) / 1000));
  }, 250);
  const bgStartBtn      = document.getElementById('bg-start-btn');
  const bgNextBtn       = document.getElementById('bg-next-btn');
  const bgSpaceHintEl   = document.getElementById('bg-space-hint');
  const bgAbortBtn      = document.getElementById('bg-abort-btn');
  const bgCalRetryBtn   = document.getElementById('bg-cal-retry-btn');
  const bgCalDefaultBtn = document.getElementById('bg-cal-default-btn');
  const bgWarningEl     = document.getElementById('bg-warning');

  // Show natural-BPM field only for the natural condition
  bgNatBpmWrap.style.display = NATURAL_BPM_GROUPS.includes(BG.GROUP) ? '' : 'none';
  bgGroupEl.addEventListener('change', () => {
    bgNatBpmWrap.style.display = NATURAL_BPM_GROUPS.includes(bgGroupEl.value) ? '' : 'none';
  });

  // ── Baseline BPM auto-load ────────────────────────────────────────────────────

  // Natural breathing rate = the subject's *Resting* baseline estimates (see
  // modules/baseline/baselineFiles.js — shared with the baseline writer).
  // An average outside the selected age profile's range (child / adult —
  // BG.NATURAL_BPM_PROFILES) is not used: the field gets that profile's
  // default (same value as with no baseline at all) and an amber warning
  // says so.
  //
  // Where the BPM came from is sent with Start and recorded in eventData.csv
  // (`natural_bpm_source`: baseline | fallback | manual | default, and
  // `baseline_bpm`: the Resting average, '' if none was found).
  //
  // Start waits for the lookup: from typing a subject code until its baseline
  // has been read, Start is disabled. (Otherwise a quick Start sent the field's
  // old value — the default — and the lookup filled in the estimate *after*
  // the game had started.) Results for an outdated code are dropped, and
  // once the session has started the field never changes again.
  const WARN_COLOR = 'rgba(255,190,60,0.95)';
  let bpmSource   = 'default';
  let baselineBpm = '';
  let bgHudStartEnabled = false;
  let bgLocked          = false;
  let bpmLookupSeq      = 0;
  let bpmLookupPending  = true;    // the initial lookup below
  const bgApplyStart = () => bgSubjectCheck.setStartEnabled(bgHudStartEnabled && !bpmLookupPending);
  const setBpmPending = (v) => { bpmLookupPending = v; bgApplyStart(); };

  // Age profile (the "BPM range" switch): which estimates count as valid,
  // and the default used otherwise — BG.NATURAL_BPM_PROFILES.
  const bpmProfile = () => BG.NATURAL_BPM_PROFILES[bgBpmProfileEl.value] ?? BG.NATURAL_BPM_PROFILES[BG.NATURAL_BPM_PROFILE];
  const inProfileRange = (v) => Number.isFinite(v) && v >= bpmProfile().range[0] && v <= bpmProfile().range[1];
  const rangeText = () => `${bpmProfile().range[0]}–${bpmProfile().range[1]}`;

  // No usable baseline: the profile's default — unless the experimenter typed
  // a value that's within the range (kept, so changing the subject code or
  // the profile doesn't wipe it). Returns true if a typed value was kept.
  function noBaseline() {
    baselineBpm = '';
    if (bpmSource === 'manual' && inProfileRange(parseFloat(bgNatBpmEl.value))) return true;
    bpmSource = 'default';
    bgNatBpmEl.value = bpmProfile().defaultBpm;
    return false;
  }

  async function tryLoadBaseline(subjectCode) {
    const seq = ++bpmLookupSeq;
    setBpmPending(true);
    let res;
    try {
      res = await loadNaturalBpm(subjectCode, window.api.readFile);
    } catch {
      res = { status: 'missing' };
    }
    if (seq !== bpmLookupSeq || bgLocked) return;   // outdated code, or the session already started
    applyBaseline(subjectCode, res);
    setBpmPending(false);
  }

  function applyBaseline(subjectCode, res) {
    bgBpmSrcEl.style.opacity = '';
    const def = bpmProfile().defaultBpm;

    if (res.status === 'missing' || res.status === 'invalid') {
      const kept = noBaseline();
      const what = res.status === 'missing'
        ? `no ${RESTING.label} baseline for ${subjectCode}`
        : `no valid BPM in ${RESTING.label} baseline file`;
      bgBpmSrcEl.textContent = kept ? `${what} — keeping the entered value` : `${what} — using default ${def} BPM`;
      bgBpmSrcEl.style.color = res.status === 'invalid' ? WARN_COLOR : '';
      return;
    }

    // Round first, so the value checked is the value shown.
    const bpm = Math.round(res.bpm * 10) / 10;
    baselineBpm = bpm;
    if (!inProfileRange(bpm)) {
      bpmSource = 'fallback';
      bgNatBpmEl.value       = def;
      bgBpmSrcEl.textContent = `⚠ ${RESTING.label} baseline avg ${bpm.toFixed(1)} BPM is outside ${rangeText()} (${bpmProfile().label.toLowerCase()}) — using default ${def} BPM`;
      bgBpmSrcEl.style.color = WARN_COLOR;
      bgBpmSrcEl.style.opacity = '1';
      return;
    }
    bpmSource = 'baseline';
    bgNatBpmEl.value       = bpm.toFixed(1);
    bgBpmSrcEl.textContent = `auto from ${RESTING.label} baseline (${res.count} estimate${res.count === 1 ? '' : 's'}, avg ${bpm.toFixed(1)} BPM)`;
    bgBpmSrcEl.style.color = 'rgba(100,220,130,0.9)';
  }

  // Typing a value overrides whatever was loaded (a value outside the
  // profile's range is allowed, but flagged).
  bgNatBpmEl.addEventListener('input', () => {
    bpmSource = 'manual';
    const v = parseFloat(bgNatBpmEl.value);
    const base = baselineBpm === ''
      ? 'entered manually'
      : `entered manually (${RESTING.label} baseline avg ${baselineBpm.toFixed(1)} BPM)`;
    const out = Number.isFinite(v) && !inProfileRange(v);
    bgBpmSrcEl.textContent   = out ? `⚠ ${base} — outside ${rangeText()}` : base;
    bgBpmSrcEl.style.color   = out ? WARN_COLOR : '';
    bgBpmSrcEl.style.opacity = '';
  });

  // Flipping the profile re-checks the current subject's estimates against
  // the new range (re-reads them; Start waits meanwhile).
  bgBpmProfileEl.addEventListener('change', () => {
    if (bgLocked) return;
    clearTimeout(bpmLoadTimer);
    tryLoadBaseline(bgSubjectEl.value.trim() || 'TEST');
  });

  // Trigger on subject change (debounced) and immediately on init
  let bpmLoadTimer = null;
  bgSubjectEl.addEventListener('input', () => {
    clearTimeout(bpmLoadTimer);
    bpmLookupSeq++;          // an in-flight lookup is for the old code now
    setBpmPending(true);
    bgBpmSrcEl.textContent = `looking up ${RESTING.label} baseline…`;
    bgBpmSrcEl.style.color = '';
    bpmLoadTimer = setTimeout(
      () => tryLoadBaseline(bgSubjectEl.value.trim() || 'TEST'),
      400
    );
  });
  tryLoadBaseline(bgSubjectEl.value.trim() || 'TEST');

  // ── Receive state from scene window ─────────────────────────────────────────

  window.api.frontend.onState(({ stateText, score, startEnabled, startText, nextText,
                                  nextVisible, abortVisible, calFailed, inputsLocked, warning, blockEndsAt }) => {
    if (stateText    !== undefined) bgStatusEl.textContent      = stateText;
    if (blockEndsAt  !== undefined) bgBlockEndsAt               = blockEndsAt;
    if (score        != null)       bgScoreEl.textContent       = score;
    if (startEnabled !== undefined) { bgHudStartEnabled = startEnabled; bgApplyStart(); }
    if (startText    !== undefined) bgStartBtn.textContent      = startText;
    if (nextText     !== undefined) bgNextBtn.textContent       = nextText;
    if (warning      !== undefined) {
      bgWarningEl.textContent   = warning ?? '';
      bgWarningEl.style.display = warning ? '' : 'none';
    }
    if (nextVisible  !== undefined) {
      bgNextBtn.style.display     = nextVisible ? '' : 'none';
      bgSpaceHintEl.style.display = nextVisible ? '' : 'none';
    }
    if (abortVisible !== undefined) bgAbortBtn.style.display    = abortVisible ? '' : 'none';
    if (calFailed    !== undefined) {
      bgCalRetryBtn.style.display   = calFailed ? '' : 'none';
      bgCalDefaultBtn.style.display = calFailed ? '' : 'none';
    }
    if (inputsLocked !== undefined && inputsLocked) {
      bgLocked = true;
      clearTimeout(bpmLoadTimer);
      bgSubjectEl.disabled = true;
      bgSubjectCheck.lock();
      bgGroupEl.disabled   = true;
      bgNatBpmEl.disabled  = true;
      bgBpmProfileEl.disabled = true;
      // Stream selection stays live even once everything else locks, so the
      // experimenter can recover from a dropped stream mid-session.
      for (const el of settingsBar.querySelectorAll('input, button, select')) {
        el.disabled = true;
      }
    }
  });

  // ── Send actions to scene window ─────────────────────────────────────────────

  bgStartBtn.addEventListener('click', () => {
    if (!bgSubjectCheck.isValid()) return;   // the hint under the subject field says why
    if (bpmLookupPending) return;            // baseline lookup for this code still running
    window.api.frontend.sendAction({
      type:            'start',
      subjectCode:     bgSubjectCheck.code(),
      group:           bgGroupEl.value,
      naturalBpm:      parseFloat(bgNatBpmEl.value) || bpmProfile().defaultBpm,
      bpmProfile:      bgBpmProfileEl.value,
      naturalBpmSource: bpmSource,
      baselineBpm,
      showCurve:       document.getElementById('bg-show-curve').checked,
      postCalibration: document.getElementById('bg-post-cal').checked,
      calibrationSecs: parseInt(document.getElementById('bg-cal-secs').value) || BG.CALIBRATION_SECS,
    });
  });
  bgNextBtn.addEventListener('click',  () => window.api.frontend.sendAction({ type: 'next' }));
  bgAbortBtn.addEventListener('click', () => window.api.frontend.sendAction({ type: 'abort' }));
  bgCalRetryBtn.addEventListener('click',   () => window.api.frontend.sendAction({ type: 'retryCalibration' }));
  bgCalDefaultBtn.addEventListener('click', () => window.api.frontend.sendAction({ type: 'useDefaultCalibration' }));

  // ── Keyboard shortcuts ────────────────────────────────────────────────────────

  window.addEventListener('keydown', (e) => {
    if (document.activeElement === bgSubjectEl) return;
    switch (e.code) {
      case 'Space':  e.preventDefault(); window.api.frontend.sendAction({ type: 'next' });  break;
      case 'Escape': window.api.frontend.sendAction({ type: 'abort' }); break;
    }
  });

  // ── Request current state on load ─────────────────────────────────────────────

  window.api.frontend.sendAction({ type: 'ready' });

} else if (frontend === 'baseline') {
  // ── Baseline HUD ─────────────────────────────────────────────────────────────

  statsEl.innerHTML = `
    <span id="bl-status">waiting for stream…</span>
    <span>
      <span class="label">subject</span>
      <input id="bl-subject" type="text" value="TEST"
             placeholder="subject code" autocomplete="off" spellcheck="false" />
    </span>
    <span>
      <span class="label">name</span>
      <select id="bl-name" class="stream-select">
        ${BL.NAMES.map((n) => `<option value="${n.label}">${n.label}</option>`).join('')}
      </select>
    </span>
    <span id="ib-controls">
      <button id="bl-start-btn" disabled>Start</button>
      <button id="bl-next-btn"  style="display:none">Start video</button>
      <button id="bl-abort-btn" style="display:none">Abort</button>
    </span>
    <span id="bl-space-hint" class="space-hint" style="display:none">Press SPACE to continue</span>
    <span id="bl-warning" style="display:none;color:#e0a838;"></span>
  `;

  // ── Baseline settings bar ─────────────────────────────────────────────────

  settingsBar.innerHTML = `
    <span class="label">settings</span>
    <label><input type="checkbox" id="bl-full-video"> play full video</label>
    <input id="bl-duration" type="number" class="settings-num" min="1" step="1"
           value="${BL.CUSTOM_DURATION_SECS}" />
    <span class="label">secs</span>
    <span id="bl-video-len" class="label"></span>
  `;

  const blStatusEl    = document.getElementById('bl-status');
  const blSubjectEl   = document.getElementById('bl-subject');
  // File name depends on the baseline name too (see refresh on name change below).
  const blSubjectCheck = attachSubjectCheck(blSubjectEl, document.getElementById('bl-start-btn'),
    (code) => {
      const name = BL.NAMES.find((n) => n.label === document.getElementById('bl-name')?.value) ?? BL.NAMES[0];
      return `${baselineFileStem(code, name.slug)}.csv`;
    });
  const blNameEl      = document.getElementById('bl-name');
  const blStartBtn    = document.getElementById('bl-start-btn');
  const blAbortBtn    = document.getElementById('bl-abort-btn');
  const blNextBtn     = document.getElementById('bl-next-btn');
  const blSpaceHintEl = document.getElementById('bl-space-hint');
  const blWarningEl   = document.getElementById('bl-warning');
  const blFullVideoEl = document.getElementById('bl-full-video');
  const blDurationEl  = document.getElementById('bl-duration');
  const blVideoLenEl  = document.getElementById('bl-video-len');

  // Video length as reported by the scene window (null until its metadata
  // has loaded / when there's no playable video).
  let blVideoAvailable = true;
  let blVideoSecs      = null;
  let blLocked         = false;

  function blCustomSecs() {
    const v = parseFloat(blDurationEl.value);
    return Number.isFinite(v) && v > 0 ? v : null;
  }

  // Seconds field is only editable with "play full video" off (and before
  // Start); the hint says what "full video" means right now, and flags
  // custom values the video can't fill.
  function updateDurationControls() {
    blDurationEl.disabled = blLocked || blFullVideoEl.checked;
    let hint;
    if (!blVideoAvailable) {
      hint = `no video — full = ${fmtTime(BL.DURATION_SECS)} countdown`;
    } else if (blVideoSecs == null) {
      hint = 'video length: loading…';
    } else {
      hint = `video length: ${fmtTime(blVideoSecs)}`;
      const custom = blCustomSecs();
      if (!blFullVideoEl.checked && custom != null && custom > blVideoSecs) {
        hint += ' — longer than the video: it loops until the time is up';
      }
    }
    if (!blFullVideoEl.checked && blCustomSecs() == null) hint = 'enter a duration > 0 secs';
    blVideoLenEl.textContent = hint;
  }
  blFullVideoEl.addEventListener('change', updateDurationControls);
  blDurationEl.addEventListener('input', updateDurationControls);
  updateDurationControls();

  const blTimerStateEl   = document.getElementById('ib-state-text');
  const blElapsedEl      = document.getElementById('ib-elapsed');
  const blRemainingEl    = document.getElementById('ib-remaining');

  let blRecordingStartedAt = null;
  let blDurationSecs       = null;

  setInterval(() => {
    if (!blRecordingStartedAt) return;
    const elapsed = (Date.now() - blRecordingStartedAt) / 1000;
    blElapsedEl.textContent   = fmtTime(elapsed);
    blRemainingEl.textContent = blDurationSecs != null
      ? fmtTime(blDurationSecs - elapsed)
      : '—';
  }, 250);

  window.api.frontend.onState(({ stateText, startEnabled, abortVisible, nextVisible, inputsLocked,
                                  recordingStartedAt, duration, warning,
                                  videoAvailable, videoDurationSecs }) => {
    if (recordingStartedAt !== undefined) blRecordingStartedAt = recordingStartedAt;
    if (duration           !== undefined) blDurationSecs       = duration;
    if (videoAvailable !== undefined || videoDurationSecs !== undefined) {
      if (videoAvailable    !== undefined) blVideoAvailable = videoAvailable;
      if (videoDurationSecs !== undefined) blVideoSecs      = videoDurationSecs;
      updateDurationControls();
    }
    if (stateText !== undefined) {
      blStatusEl.textContent    = stateText;
      blTimerStateEl.textContent = stateText;
      if (stateText === 'done' || stateText === 'aborted') {
        blRecordingStartedAt  = null;
        blElapsedEl.textContent   = '—';
        blRemainingEl.textContent = '—';
      }
    }
    if (startEnabled !== undefined) blSubjectCheck.setStartEnabled(startEnabled);
    if (abortVisible !== undefined) blAbortBtn.style.display = abortVisible ? '' : 'none';
    if (nextVisible  !== undefined) {
      blNextBtn.style.display     = nextVisible ? '' : 'none';
      blSpaceHintEl.style.display = nextVisible ? '' : 'none';
    }
    if (warning !== undefined) {
      blWarningEl.textContent   = warning ?? '';
      blWarningEl.style.display = warning ? '' : 'none';
    }
    if (inputsLocked) {
      blLocked = true;
      blSubjectEl.disabled   = true;
      blSubjectCheck.lock();
      blNameEl.disabled      = true;
      blFullVideoEl.disabled = true;
      updateDurationControls();
      // Stream selection stays live even once everything else locks, so the
      // experimenter can recover from a dropped stream mid-session.
    }
  });

  blNameEl.addEventListener('change', () => blSubjectCheck.refresh());

  blStartBtn.addEventListener('click', () => {
    if (!blSubjectCheck.isValid()) return;   // the hint under the subject field says why
    const fullVideo = blFullVideoEl.checked;
    const custom    = blCustomSecs();
    if (!fullVideo && custom == null) {   // the hint already says why
      blDurationEl.focus();
      return;
    }
    window.api.frontend.sendAction({
      type:         'start',
      subjectCode:  blSubjectCheck.code(),
      name:         blNameEl.value,
      fullVideo,
      durationSecs: fullVideo ? undefined : custom,
    });
  });
  blAbortBtn.addEventListener('click', () => window.api.frontend.sendAction({ type: 'abort' }));
  blNextBtn.addEventListener('click',  () => window.api.frontend.sendAction({ type: 'next' }));

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') window.api.frontend.sendAction({ type: 'abort' });
    if (e.code === 'Space' && document.activeElement !== blSubjectEl && document.activeElement !== blDurationEl) {
      e.preventDefault();
      window.api.frontend.sendAction({ type: 'next' });
    }
  });

  window.api.frontend.sendAction({ type: 'ready' });

} else if (frontend === 'beltTrainingGame') {
  // ── Belt Training Game HUD ───────────────────────────────────────────────────

  statsEl.innerHTML = `
    <span>
      <span class="label">status</span>
      <span id="btg-status">waiting for stream…</span>
    </span>
    <span>
      <span class="label">subject</span>
      <input id="btg-subject" type="text" value="${BTG.SUBJECT_CODE}"
             placeholder="subject code" autocomplete="off" spellcheck="false" />
    </span>
    <span>
      <label><input type="checkbox" id="btg-auto-proceed"> auto-proceed</label>
    </span>
    <span id="ib-controls">
      <button id="btg-start-btn"       disabled>Start</button>
      <button id="btg-next-btn"        style="display:none">Next trial</button>
      <button id="btg-abort-btn"       style="display:none">Abort trial</button>
      <button id="btg-cal-retry-btn"   style="display:none">Retry calibration</button>
      <button id="btg-cal-default-btn" style="display:none">Use default calibration</button>
    </span>
    <span id="btg-space-hint" class="space-hint" style="display:none">Press SPACE to continue</span>
  `;

  // ── Belt Training Game settings bar ───────────────────────────────────────

  settingsBar.innerHTML = `
    <span class="label">settings</span>
    <span class="label">cal secs</span>
    <input id="btg-cal-secs" type="number" class="settings-num" min="5" max="120" step="5"
           value="${BTG.CALIBRATION_SECS}" />
  `;

  const btgStatusEl      = document.getElementById('btg-status');
  const btgSubjectEl     = document.getElementById('btg-subject');
  const btgSubjectCheck  = attachSubjectCheck(btgSubjectEl, document.getElementById('btg-start-btn'),
    (code) => `${BTG.DATA_DIR}/${code}/eventData.csv`);
  const btgAutoProceedEl = document.getElementById('btg-auto-proceed');
  const btgStartBtn      = document.getElementById('btg-start-btn');
  const btgNextBtn       = document.getElementById('btg-next-btn');
  const btgSpaceHintEl   = document.getElementById('btg-space-hint');
  const btgAbortBtn      = document.getElementById('btg-abort-btn');
  const btgCalRetryBtn   = document.getElementById('btg-cal-retry-btn');
  const btgCalDefaultBtn = document.getElementById('btg-cal-default-btn');

  window.api.frontend.onState(({ stateText, startEnabled, startText,
                                  nextVisible, abortVisible, calFailed, inputsLocked }) => {
    if (stateText    !== undefined) btgStatusEl.textContent = stateText;
    if (startEnabled !== undefined) btgSubjectCheck.setStartEnabled(startEnabled);
    if (startText    !== undefined) btgStartBtn.textContent = startText;
    if (nextVisible  !== undefined) {
      btgNextBtn.style.display     = nextVisible ? '' : 'none';
      btgSpaceHintEl.style.display = nextVisible ? '' : 'none';
    }
    if (abortVisible !== undefined) btgAbortBtn.style.display = abortVisible ? '' : 'none';
    if (calFailed    !== undefined) {
      btgCalRetryBtn.style.display   = calFailed ? '' : 'none';
      btgCalDefaultBtn.style.display = calFailed ? '' : 'none';
    }
    if (inputsLocked !== undefined && inputsLocked) {
      btgSubjectEl.disabled = true;
      btgSubjectCheck.lock();
      // Stream selection stays live even once everything else locks, so the
      // experimenter can recover from a dropped stream mid-session.
      for (const el of settingsBar.querySelectorAll('input, button, select')) {
        el.disabled = true;
      }
    }
  });

  btgStartBtn.addEventListener('click', () => {
    if (!btgSubjectCheck.isValid()) return;   // the hint under the subject field says why
    window.api.frontend.sendAction({
      type:            'start',
      subjectCode:     btgSubjectCheck.code(),
      calibrationSecs: parseInt(document.getElementById('btg-cal-secs').value) || BTG.CALIBRATION_SECS,
      autoProceed:     btgAutoProceedEl.checked,
    });
  });
  btgAutoProceedEl.addEventListener('change', () =>
    window.api.frontend.sendAction({ type: 'setAutoProceed', autoProceed: btgAutoProceedEl.checked })
  );
  btgNextBtn.addEventListener('click',  () => window.api.frontend.sendAction({ type: 'next' }));
  btgAbortBtn.addEventListener('click', () => window.api.frontend.sendAction({ type: 'abort' }));
  btgCalRetryBtn.addEventListener('click',   () => window.api.frontend.sendAction({ type: 'retryCalibration' }));
  btgCalDefaultBtn.addEventListener('click', () => window.api.frontend.sendAction({ type: 'useDefaultCalibration' }));

  window.addEventListener('keydown', (e) => {
    if (document.activeElement === btgSubjectEl) return;
    switch (e.code) {
      case 'Space':  e.preventDefault(); window.api.frontend.sendAction({ type: 'next' });  break;
      case 'Escape': window.api.frontend.sendAction({ type: 'abort' }); break;
    }
  });

  window.api.frontend.sendAction({ type: 'ready' });

} else if (frontend === 'stressor') {
  // ── Stressor HUD ─────────────────────────────────────────────────────────────
  // A timer for tasks outside the software: pre-recording → explanation →
  // countdown → optional post-recording. See docs/stressor.md.

  statsEl.innerHTML = `
    <span id="st-status">waiting for stream…</span>
    <span>
      <span class="label">subject</span>
      <input id="st-subject" type="text" value="${ST.SUBJECT_CODE}"
             placeholder="subject code" autocomplete="off" spellcheck="false" />
    </span>
    <span id="ib-controls">
      <button id="st-start-btn">Start</button>
      <button id="st-next-btn" style="display:none">Start countdown</button>
      <button id="st-end-btn"  style="display:none" title="End the countdown now (the time already used is recorded)">End countdown early</button>
    </span>
    <span id="st-space-hint" class="space-hint" style="display:none">Press SPACE to continue</span>
    <span id="st-warning" style="display:none;color:#e0a838;"></span>
  `;

  settingsBar.innerHTML = `
    <span class="label">settings</span>
    <span class="label">pre-recording secs</span>
    <input id="st-pre-secs" type="number" class="settings-num" min="1" step="1" value="${ST.PRE_RECORDING_SECS}"
           title="Recording before the task (a calibration-like phase; nothing reacts to the signal)" />
    <span class="label">countdown secs</span>
    <input id="st-task-secs" type="number" class="settings-num" min="1" step="1" value="${ST.TASK_SECS}"
           title="How long the participant has for the task (shown as a countdown; the explanation says it in minutes)" />
    <label title="After the countdown: “Die Zeit ist um! Sitz ruhig …” (Space/Next), then a recording as long as the pre-recording">
      <input type="checkbox" id="st-post" ${ST.POST_RECORDING ? 'checked' : ''}> post-recording</label>
    <span id="st-settings-warning" class="preset-warning" style="display:none"></span>
  `;

  const stStatusEl  = document.getElementById('st-status');
  const stSubjectEl = document.getElementById('st-subject');
  const stStartBtn  = document.getElementById('st-start-btn');
  const stSubjectCheck = attachSubjectCheck(stSubjectEl, stStartBtn, (code) => `${ST.DATA_DIR}/${code}/eventData.csv`);
  const stNextBtn   = document.getElementById('st-next-btn');
  const stEndBtn    = document.getElementById('st-end-btn');
  const stSpaceHint = document.getElementById('st-space-hint');
  const stWarningEl = document.getElementById('st-warning');
  const stPreEl     = document.getElementById('st-pre-secs');
  const stTaskEl    = document.getElementById('st-task-secs');
  const stPostEl    = document.getElementById('st-post');
  const stSettingsWarnEl = document.getElementById('st-settings-warning');
  const stTimerStateEl = document.getElementById('ib-state-text');
  const stElapsedEl    = document.getElementById('ib-elapsed');
  const stRemainingEl  = document.getElementById('ib-remaining');

  // Whole seconds ≥ 1, or null.
  const stSecs = (el) => { const n = Number(el.value); return Number.isInteger(n) && n >= 1 ? n : null; };
  function stCheckSettings() {
    const bad = [[stPreEl, 'pre-recording secs'], [stTaskEl, 'countdown secs']].filter(([el]) => stSecs(el) == null).map(([, n]) => n);
    stSettingsWarnEl.textContent   = bad.length ? `⚠ ${bad.join(' and ')} must be a whole number ≥ 1` : '';
    stSettingsWarnEl.style.display = bad.length ? '' : 'none';
    return bad.length === 0;
  }
  stPreEl.addEventListener('input', stCheckSettings);
  stTaskEl.addEventListener('input', stCheckSettings);

  // Clock: elapsed since Start, time left in the running timed phase.
  let stSessionStartedAt = null, stPhaseEndsAt = null;
  setInterval(() => {
    stElapsedEl.textContent   = stSessionStartedAt ? fmtTime((Date.now() - stSessionStartedAt) / 1000) : '—';
    stRemainingEl.textContent = stPhaseEndsAt != null ? fmtTime(Math.ceil(Math.max(0, stPhaseEndsAt - Date.now()) / 1000)) : '—';
  }, 250);

  window.api.frontend.onState(({ stateText, startEnabled, nextVisible, nextText, endEarlyVisible,
                                  sessionStartedAt, phaseEndsAt, inputsLocked, warning }) => {
    if (stateText !== undefined) { stStatusEl.textContent = stateText; stTimerStateEl.textContent = stateText; }
    if (sessionStartedAt !== undefined) stSessionStartedAt = sessionStartedAt;
    if (phaseEndsAt      !== undefined) stPhaseEndsAt      = phaseEndsAt;
    if (startEnabled !== undefined) stSubjectCheck.setStartEnabled(startEnabled);
    if (nextText     !== undefined) stNextBtn.textContent = nextText;
    if (nextVisible  !== undefined) {
      stNextBtn.style.display   = nextVisible ? '' : 'none';
      stSpaceHint.style.display = nextVisible ? '' : 'none';
    }
    if (endEarlyVisible !== undefined) stEndBtn.style.display = endEarlyVisible ? '' : 'none';
    if (warning !== undefined) {
      stWarningEl.textContent   = warning ?? '';
      stWarningEl.style.display = warning ? '' : 'none';
    }
    if (inputsLocked) {
      stSubjectEl.disabled = true;
      stSubjectCheck.lock();
      for (const el of settingsBar.querySelectorAll('input, button, select')) el.disabled = true;
    }
  });

  stStartBtn.addEventListener('click', () => {
    if (!stSubjectCheck.isValid()) return;   // the hint under the subject field says why
    if (!stCheckSettings()) return;
    window.api.frontend.sendAction({
      type:             'start',
      subjectCode:      stSubjectCheck.code(),
      preRecordingSecs: stSecs(stPreEl),
      taskSecs:         stSecs(stTaskEl),
      postRecording:    stPostEl.checked,
    });
  });
  stNextBtn.addEventListener('click', () => window.api.frontend.sendAction({ type: 'next' }));
  stEndBtn.addEventListener('click', () => {
    if (confirm('End the countdown now?')) window.api.frontend.sendAction({ type: 'endEarly' });
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !['INPUT', 'SELECT'].includes(document.activeElement?.tagName)) {
      e.preventDefault();
      window.api.frontend.sendAction({ type: 'next' });
    }
  });

  window.api.frontend.sendAction({ type: 'ready' });

} else {
  statsEl.style.display = 'none';
}

// ── Back to menu (launcher mode) ──────────────────────────────────────────────
//
// Main only forwards session:ended when the app was started from the
// launcher, so this button never appears for direct `npm run <frontend>`
// launches. The scene keeps showing its end screen until it's clicked.

window.api.session.onEnded(() => {
  if (document.getElementById('back-to-menu-btn')) return;
  const btn = document.createElement('button');
  btn.id          = 'back-to-menu-btn';
  btn.textContent = 'Back to menu';
  btn.addEventListener('click', () => {
    btn.disabled = true;
    window.api.session.backToMenu();
  });
  (document.getElementById('ib-controls') ?? statsEl).appendChild(btn);
});
