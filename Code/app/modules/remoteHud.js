/**
 * RemoteHud — same property API as LocalHud, backed by IPC.
 *
 * The HUD DOM lives in the experimenter window (experimenter.html).
 * This class runs in the scene window and:
 *   - pushes state snapshots to the experimenter window via hud:state IPC
 *   - receives user actions (start/next/abort/response) from the experimenter
 *     window via hud:action IPC and calls the appropriate callbacks
 */
export class RemoteHud {
  #snap = {
    stateText:           'waiting for stream…',
    stateColor:          '',
    trialText:           '—',
    delayText:           '—',
    trialType:           null,   // 'sync' | 'async' | null (between trials)
    startEnabled:        false,
    nextVisible:         false,
    abortVisible:        false,
    pauseVisible:        false,
    playVisible:         false,
    calFailed:           false,
    inputsLocked:        false,
    experimentStartedAt: null,
    stateTimer:          null,   // { startedAt: Date.now(), duration: seconds | null }
    gazeActive:          false,
    gazeCalibrating:     false,
    eyelinkState:        'offline',   // run_bridge.py status, or 'offline' while its control socket is closed
    eyelinkRecording:    false,
    eyelinkError:        '',
    ttsWarning:          '',      // read-out (TTS) problem during the session
  };
  #subjectCode = 'TEST';

  constructor({ onStart, onNext, onAbort, onResponse, onPause, onPlay, onRecalibrateGaze,
                onRetryCalibration, onUseDefaultCalibration, onSetUseEyeTracking,
                onEyelinkStartRecording, onEyelinkStopRecording }) {
    window.api.hud.onAction(({ type, subjectCode, value,
                               debugGaze, inputSignalType, calibrationSecs, numTrials, trialDurationSecs, responseTimeoutSecs, readQuestions, stories, showInstructions, presetName, questions, configOverrides }) => {
      if (subjectCode !== undefined) this.#subjectCode = subjectCode;
      switch (type) {
        case 'start':           onStart({ debugGaze, inputSignalType, calibrationSecs, numTrials, trialDurationSecs, responseTimeoutSecs, readQuestions, stories, showInstructions, presetName, questions, configOverrides }); break;
        case 'next':            onNext(); break;
        case 'abort':           onAbort(); break;
        case 'response':        onResponse?.(value); break;
        case 'pause':           onPause?.(); break;
        case 'play':            onPlay?.(); break;
        case 'recalibrateGaze': onRecalibrateGaze?.(); break;
        case 'retryCalibration':      onRetryCalibration?.(); break;
        case 'useDefaultCalibration': onUseDefaultCalibration?.(); break;
        case 'setUseEyeTracking':     onSetUseEyeTracking?.(value); break;
        case 'eyelinkStartRecording': onEyelinkStartRecording?.(); break;
        case 'eyelinkStopRecording':  onEyelinkStopRecording?.(); break;
        case 'ready':           this.#push(); break;
      }
    });
  }

  get stateText()     { return this.#snap.stateText; }
  set stateText(v)    { this.#snap.stateText    = v;   this.#push(); }
  set stateColor(v)   { this.#snap.stateColor   = v ?? ''; this.#push(); }
  set trialText(v)    { this.#snap.trialText     = v;   this.#push(); }
  set delayText(v)    { this.#snap.delayText     = v;   this.#push(); }
  set trialType(v)    { this.#snap.trialType     = v;   this.#push(); }
  set startEnabled(v) { this.#snap.startEnabled  = v;   this.#push(); }
  set nextVisible(v)  { this.#snap.nextVisible   = v;   this.#push(); }
  set abortVisible(v) { this.#snap.abortVisible  = v;   this.#push(); }
  set pauseVisible(v) { this.#snap.pauseVisible  = v;   this.#push(); }
  set playVisible(v)  { this.#snap.playVisible   = v;   this.#push(); }
  set calFailed(v)    { this.#snap.calFailed     = v;   this.#push(); }
  set inputsLocked(v) { this.#snap.inputsLocked  = v;   this.#push(); }
  set gazeActive(v)   { this.#snap.gazeActive    = v;   this.#push(); }
  set gazeCalibrating(v) { this.#snap.gazeCalibrating = v; this.#push(); }
  set eyelinkState(v)    { this.#snap.eyelinkState    = v; this.#push(); }
  set eyelinkRecording(v) { this.#snap.eyelinkRecording = v; this.#push(); }
  set eyelinkError(v)     { this.#snap.eyelinkError     = v; this.#push(); }
  set ttsWarning(v)       { this.#snap.ttsWarning       = v; this.#push(); }
  set experimentStartedAt(v) { this.#snap.experimentStartedAt = v; this.#push(); }
  set stateTimer(v)          { this.#snap.stateTimer = v;          this.#push(); }
  get subjectCode()          { return this.#subjectCode; }

  #push() {
    window.api.hud.sendState({ ...this.#snap });
  }
}
