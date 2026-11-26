/**
 * stressor.js — Stressor task
 * ============================
 * A timer for tasks done outside the software (e.g. simple paper tasks),
 * with the breath signal recorded throughout. Nothing reacts to the signal.
 *
 * State machine:
 *   IDLE → PRE_RECORDING (pre-recording secs, "calibration")
 *        → INSTRUCTIONS ("Du hast jetzt 5 Minuten Zeit …" — Space/Next)
 *        → COUNTDOWN (task secs, large countdown on screen; can be ended early)
 *        → [POST_INSTRUCTIONS ("Die Zeit ist um! Sitz ruhig …" — Space/Next)
 *           → POST_RECORDING (same length as the pre-recording)]   (post-recording on)
 *        → DONE
 *
 * Data (CONFIG.DATA_DIR/<subject>/):
 *   recording.csv — every breath sample from Start to the end: timestamp, phase, value
 *                   (appended every FLUSH_INTERVAL_MS; flushed synchronously if
 *                   the window closes)
 *   eventData.csv — session start, settings, phase starts/ends, session end
 * Markers: task_start_stressor, pre_recording_start/end, instructions_start,
 *   countdown_start / countdown_end (or countdown_ended_early),
 *   post_instructions_start, post_recording_start/end, task_end_stressor,
 *   task_abort_stressor (window closed mid-session).
 *
 * Start works without a connected resp stream too (it's mainly a timer):
 * the experimenter is warned that nothing is being recorded.
 */

import { MarkerStream } from '../stream/markerStream.js';
import { CONFIG, STATE } from './stressor_config.js';
import { TEXTS } from './stressor_texts.js';
import { StressorRenderer } from './stressor_renderer.js';

export default class Stressor {
  #state       = STATE.IDLE;
  #stateText   = 'waiting for stream…';
  #streamReady = false;
  #streamText  = 'waiting for stream…';
  #warning     = null;

  // Settings (from the experimenter at Start)
  #subjectCode   = CONFIG.SUBJECT_CODE;
  #preSecs       = CONFIG.PRE_RECORDING_SECS;
  #taskSecs      = CONFIG.TASK_SECS;
  #postRecording = CONFIG.POST_RECORDING;

  // Timing of the running timed phase (pre/post-recording, countdown)
  #phaseStart = null;   // performance.now()
  #phaseSecs  = null;
  #sessionActive = false;
  #sessionStartedAt = null;   // Date.now() at Start — the experimenter's "elapsed" clock

  // Recording
  #pendingRows = [];
  #lastFlush   = 0;
  #samples     = 0;

  #renderer;
  #markers;

  constructor({ sceneContainer }) {
    this.#renderer = new StressorRenderer(sceneContainer);
    this.#markers = CONFIG.SEND_MARKERS ? new MarkerStream(CONFIG.MARKER_STREAM_URL) : { send() {} };
    window.api.frontend.onAction((action) => this.#onAction(action));
    window.addEventListener('pagehide', () => this.#onWindowClose());
    setInterval(() => this.#tick(), 100);
    requestAnimationFrame((t) => this.#rafLoop(t));
  }

  // ── Frontend interface ─────────────────────────────────────────────────────

  pushSample(value) {
    if (!this.#sessionActive) return;
    this.#samples++;
    this.#pendingRows.push(`${new Date().toISOString()},${this.#state},${Number(value).toFixed(6)}`);
  }

  setStatus({ type, text }) {
    this.#streamReady = type === 'connected';
    this.#streamText  = this.#streamReady ? 'stream ready' : (text ?? 'no stream');
    if (this.#state === STATE.IDLE) {
      this.#pushState({ stateText: this.#streamReady ? 'stream ready' : `${this.#streamText} — Start works without it (nothing recorded)` });
    } else if (this.#sessionActive && !this.#streamReady) {
      this.#warning = '⚠ resp stream lost — breath is not being recorded';
      this.#pushState();
    } else if (this.#sessionActive && this.#streamReady && this.#warning?.startsWith('⚠ resp stream')) {
      this.#warning = null;
      this.#pushState();
    }
  }

  // ── Actions from the experimenter window ───────────────────────────────────

  #onAction({ type, subjectCode, preRecordingSecs, taskSecs, postRecording }) {
    switch (type) {
      case 'start':
        if (this.#state !== STATE.IDLE) break;
        if (subjectCode !== undefined) this.#subjectCode = subjectCode;
        if (Number.isFinite(preRecordingSecs) && preRecordingSecs > 0) this.#preSecs = preRecordingSecs;
        if (Number.isFinite(taskSecs) && taskSecs > 0) this.#taskSecs = taskSecs;
        if (typeof postRecording === 'boolean') this.#postRecording = postRecording;
        this.#beginSession();
        break;
      case 'next':
        if (this.#state === STATE.INSTRUCTIONS) this.#startCountdown();
        else if (this.#state === STATE.POST_INSTRUCTIONS) this.#startTimed(STATE.POST_RECORDING, this.#preSecs);
        break;
      case 'endEarly':
        if (this.#state === STATE.COUNTDOWN) this.#endCountdown(true);
        break;
      case 'ready':
        this.#pushState();
        break;
    }
  }

  // ── Phases ─────────────────────────────────────────────────────────────────

  #beginSession() {
    this.#sessionActive = true;
    this.#sessionStartedAt = Date.now();
    this.#pendingRows = [];
    this.#lastFlush = performance.now();
    this.#initCSV();
    if (!this.#streamReady) this.#warning = '⚠ no resp stream — breath is not being recorded (markers are sent)';
    this.#markers.send('task_start_stressor');
    this.#startTimed(STATE.PRE_RECORDING, this.#preSecs);
  }

  // A timed recording phase (pre- or post-recording).
  #startTimed(state, secs) {
    this.#state = state;
    this.#phaseStart = performance.now();
    this.#phaseSecs = secs;
    const name = state === STATE.PRE_RECORDING ? 'pre_recording' : 'post_recording';
    this.#markers.send(`${name}_start`);
    this.#event(`${name}_start`, secs);
    this.#pushState({ stateText: `${name.replace('_', '-')} — recording…`, inputsLocked: true });
  }

  #endTimed() {
    const pre = this.#state === STATE.PRE_RECORDING;
    const name = pre ? 'pre_recording' : 'post_recording';
    this.#markers.send(`${name}_end`);
    this.#event(`${name}_end`);
    if (pre) this.#showInstructions();
    else this.#finish();
  }

  #showInstructions() {
    this.#state = STATE.INSTRUCTIONS;
    this.#phaseStart = null;
    this.#markers.send('instructions_start');
    this.#event('instructions_start');
    this.#pushState({ stateText: 'explaining the task — press Space or Next to start the countdown' });
  }

  #startCountdown() {
    this.#state = STATE.COUNTDOWN;
    this.#phaseStart = performance.now();
    this.#phaseSecs = this.#taskSecs;
    this.#markers.send('countdown_start');
    this.#event('countdown_start', this.#taskSecs);
    this.#pushState({ stateText: 'task running — countdown' });
  }

  #endCountdown(early = false) {
    const elapsed = (performance.now() - this.#phaseStart) / 1000;
    this.#markers.send(early ? 'countdown_ended_early' : 'countdown_end');
    this.#event(early ? 'countdown_ended_early' : 'countdown_end', elapsed.toFixed(3));
    if (this.#postRecording) {
      this.#state = STATE.POST_INSTRUCTIONS;
      this.#phaseStart = null;
      this.#markers.send('post_instructions_start');
      this.#event('post_instructions_start');
      this.#pushState({ stateText: `time is up${early ? ' (ended early)' : ''} — press Space or Next to start the post-recording` });
    } else {
      this.#finish();
    }
  }

  #finish() {
    this.#state = STATE.DONE;
    this.#phaseStart = null;
    this.#markers.send('task_end_stressor');
    this.#event('session_end', this.#samples);
    this.#sessionActive = false;
    this.#flush();
    this.#pushState({ stateText: 'done' });
    window.api.session.ended();
  }

  // ── Timing ─────────────────────────────────────────────────────────────────

  get #elapsed() {
    return this.#phaseStart == null ? 0 : (performance.now() - this.#phaseStart) / 1000;
  }

  #checkPhaseEnd() {
    if (this.#phaseStart == null || this.#elapsed < this.#phaseSecs) return;
    if (this.#state === STATE.COUNTDOWN) this.#endCountdown(false);
    else if (this.#state === STATE.PRE_RECORDING || this.#state === STATE.POST_RECORDING) this.#endTimed();
  }

  #tick() {
    this.#checkPhaseEnd();   // also runs while the window is hidden (rAF paused)
    if (this.#sessionActive && performance.now() - this.#lastFlush >= CONFIG.FLUSH_INTERVAL_MS) this.#flush();
  }

  #rafLoop(now) {
    this.#checkPhaseEnd();
    const timed = this.#phaseStart != null;
    try {
      this.#renderer.draw(this.#state, now, {
        progress:      timed ? Math.min(1, this.#elapsed / this.#phaseSecs) : 0,
        remainingSecs: timed ? Math.max(0, this.#phaseSecs - this.#elapsed) : 0,
        instructions:  this.#state === STATE.INSTRUCTIONS ? TEXTS.instructions(this.#taskSecs)
                     : this.#state === STATE.POST_INSTRUCTIONS ? TEXTS.postInstructions()
                     : null,
        doneText:      this.#postRecording ? TEXTS.done : TEXTS.timeUp,
      });
    } catch (e) {
      console.error('[Stressor] draw error:', e);
    }
    requestAnimationFrame((t) => this.#rafLoop(t));
  }

  // ── Data ───────────────────────────────────────────────────────────────────
  //
  // Main handles file IPC in order with synchronous fs calls, so headers
  // written here always land before later appends.

  get #dir() { return `${CONFIG.DATA_DIR}/${this.#subjectCode}`; }

  #initCSV() {
    if (!window.api) return;
    const settings = [
      ['pre_recording_secs', this.#preSecs],
      ['task_secs', this.#taskSecs],
      ['post_recording', this.#postRecording],
      ['resp_stream', this.#streamReady ? 'connected' : 'none'],
    ];
    const ts = new Date().toISOString();
    const meta = `${ts},session_start,${this.#subjectCode},\n` +
      settings.map(([k, v]) => `${ts},setting,${k},${v}\n`).join('');
    window.api.writeCSV(`${this.#dir}/eventData.csv`, 'timestamp,event,value1,value2\n')
      .then((r) => { if (!r.ok) this.#csvError(r.error); });
    window.api.appendCSV(`${this.#dir}/eventData.csv`, meta);
    window.api.writeCSV(`${this.#dir}/recording.csv`, 'timestamp,phase,value\n')
      .then((r) => { if (!r.ok) this.#csvError(r.error); });
  }

  #event(event, value1 = '', value2 = '') {
    window.api?.appendCSV(`${this.#dir}/eventData.csv`, `${new Date().toISOString()},${event},${value1},${value2}\n`)
      .then((r) => { if (!r.ok) this.#csvError(r.error); });
  }

  #flush() {
    this.#lastFlush = performance.now();
    if (!this.#pendingRows.length || !window.api) return;
    const content = this.#pendingRows.join('\n') + '\n';
    this.#pendingRows = [];
    window.api.appendCSV(`${this.#dir}/recording.csv`, content).then((r) => { if (!r.ok) this.#csvError(r.error); });
  }

  // Window closing mid-session: the last rows + a session_closed event,
  // synchronously (an async write might never arrive).
  #onWindowClose() {
    if (!this.#sessionActive || !window.api) return;
    if (this.#pendingRows.length) {
      window.api.appendCSVSync(`${this.#dir}/recording.csv`, this.#pendingRows.join('\n') + '\n');
      this.#pendingRows = [];
    }
    window.api.appendCSVSync(`${this.#dir}/eventData.csv`, `${new Date().toISOString()},session_closed,${this.#state},\n`);
    this.#markers.send('task_abort_stressor');   // best effort — the socket may already be gone
  }

  #csvError(msg) {
    console.error('[Stressor] CSV', msg);
    this.#warning = `⚠ CSV ${msg}`;
    this.#pushState();
  }

  // ── Experimenter state push (full snapshot) ────────────────────────────────

  #pushState(overrides = {}) {
    if (overrides.stateText !== undefined) this.#stateText = overrides.stateText;
    const timed = this.#phaseStart != null;
    window.api.frontend.sendState({
      startEnabled: this.#state === STATE.IDLE,
      nextVisible:  this.#state === STATE.INSTRUCTIONS || this.#state === STATE.POST_INSTRUCTIONS,
      nextText:     this.#state === STATE.POST_INSTRUCTIONS ? 'Start post-recording' : 'Start countdown',
      endEarlyVisible: this.#state === STATE.COUNTDOWN,
      // Running phase, for the experimenter's clock (wall-clock ms).
      sessionStartedAt: this.#sessionStartedAt,
      phaseEndsAt:  timed ? Date.now() + (this.#phaseSecs - this.#elapsed) * 1000 : null,
      inputsLocked: this.#state !== STATE.IDLE,
      warning:      this.#warning,
      ...overrides,
      stateText:    this.#stateText,
    });
  }
}
