// CSV output for the bioGame experiment.
//
// File types written to CONFIG.DATA_DIR/<subjectCode>/:
//   eventData.csv          — one row per event (session info, state changes, collects, misses)
//   frameData_block<N>.csv — one row per simulation frame (CONFIG.SIM_FPS) of block N
//   postCalibration.csv    — optional post-calibration: one row per breath sample
//
// Frame rows are buffered in memory and flushed every FRAME_FLUSH_COUNT rows
// to avoid high-frequency IPC.
//
// Session settings are written as `setting` rows right after session_start
// (value1 = name, value2 = value); a later `setting` row with the same name
// means it was changed mid-session. Block/trial numbers are 1-based; rows
// that belong to the whole session leave that column empty.

import { CONFIG } from './bioGame_config.js';

export class BioGameCSV {
  #subjectCode;
  #group;
  #scene;
  #settings;
  #onWarn;

  #frameBuffer       = [];
  #postCalBuffer     = [];
  #currentBlockIndex = 0;

  #frameHeader = 'timestamp,blockIndex,frame,blockTime,drawn,breathRaw,breathSmoothed,breathNorm,' +
                 'normMin,normMax,avatarY,targetY,itemCount,breathFilter\n';
  #eventHeader = 'timestamp,blockIndex,event,value1,value2\n';
  #postCalHeader = 'timestamp,t,breathRaw,breathSmoothed\n';   // t = seconds since post-calibration start

  // settings: { name: value } — written as `setting` rows by init().
  constructor(subjectCode, group, scene, settings, onWarn) {
    this.#subjectCode = subjectCode;
    this.#group       = group;
    this.#scene       = scene;
    this.#settings    = settings;
    this.#onWarn      = onWarn;
  }

  async init() {
    if (!window.api) {
      console.warn('[CSV] window.api unavailable — file I/O disabled');
      return;
    }
    // Header and first row are issued right away, with no await in between:
    // main handles file IPC in order (synchronous fs calls), so they always
    // land before any later write — even one sent right after Start. (A
    // round trip first, e.g. a separate ensureDir, could let an early event
    // through that the header write would then wipe.) writeCSV creates the
    // folder.
    const meta = this.#eventRow('', 'session_start', this.#group, this.#scene) +
      Object.entries(this.#settings).map(([k, v]) => this.#eventRow('', 'setting', k, v)).join('');
    const [res, res2] = await Promise.all([
      window.api.writeCSV(this.#eventPath, this.#eventHeader),
      window.api.appendCSV(this.#eventPath, meta),
    ]);
    if (!res.ok)       this.#warn(`Could not init eventData.csv: ${res.error}`);
    else if (!res2.ok) this.#warn(`Could not write session_start: ${res2.error}`);
    else console.log(`[CSV] initialised ${this.#eventPath}`);
  }

  async initBlockCSV(blockIndex) {
    if (!window.api) return;
    this.#currentBlockIndex = blockIndex;
    const path = this.#framePath(blockIndex);
    const res  = await window.api.writeCSV(path, this.#frameHeader);
    if (!res.ok) this.#warn(`Could not init ${path}: ${res.error}`);
    else console.log(`[CSV] initialised ${path}`);
  }

  // Buffer a frame row. The newest row is never flushed from here: the game
  // may still mark it as drawn when the next frame is rendered. Call
  // flushFrames() at block end to drain everything.
  bufferFrame(row) {
    this.#frameBuffer.push(row);
    if (this.#frameBuffer.length > CONFIG.FRAME_FLUSH_COUNT) {
      const newest = this.#frameBuffer.pop();
      this.flushFrames(this.#currentBlockIndex);
      this.#frameBuffer.push(newest);
    }
  }

  async flushFrames(blockIndex) {
    const csv = this.#takeFrames();
    if (!csv || !window.api) return;
    const res = await window.api.appendCSV(this.#framePath(blockIndex), csv);
    if (!res.ok) this.#warn(`Could not write frame data: ${res.error}`);
  }

  async appendEvent(blockIndex, event, value1 = '', value2 = '') {
    if (!window.api) return;
    const res = await window.api.appendCSV(this.#eventPath, this.#eventRow(blockIndex, event, value1, value2));
    if (!res.ok) this.#warn(`Could not write event '${event}': ${res.error}`);
  }

  // ── Post-calibration (optional, after the last game) ──────────────────────

  async initPostCalCSV() {
    if (!window.api) return;
    const res = await window.api.writeCSV(this.#postCalPath, this.#postCalHeader);
    if (!res.ok) this.#warn(`Could not init postCalibration.csv: ${res.error}`);
  }

  // row: { t: ISO time, secs, raw, smoothed }
  bufferPostCal(row) {
    this.#postCalBuffer.push(row);
    if (this.#postCalBuffer.length >= CONFIG.POSTCAL_FLUSH_COUNT) this.flushPostCal();
  }

  async flushPostCal() {
    const csv = this.#takePostCal();
    if (!csv || !window.api) return;
    const res = await window.api.appendCSV(this.#postCalPath, csv);
    if (!res.ok) this.#warn(`Could not write post-calibration data: ${res.error}`);
  }

  flushPostCalSync() {
    const csv = this.#takePostCal();
    if (!csv || !window.api) return;
    const res = window.api.appendCSVSync(this.#postCalPath, csv);
    if (!res.ok) console.error('[CSV] final post-calibration flush failed:', res.error);
  }

  // ── Synchronous variants — only for the 'pagehide' handler (window
  //    closing), where an async write might never arrive. ────────────────

  flushFramesSync(blockIndex) {
    const csv = this.#takeFrames();
    if (!csv || !window.api) return;
    const res = window.api.appendCSVSync(this.#framePath(blockIndex), csv);
    if (!res.ok) console.error('[CSV] final frame flush failed:', res.error);
  }

  appendEventSync(blockIndex, event, value1 = '', value2 = '') {
    if (!window.api) return;
    const res = window.api.appendCSVSync(this.#eventPath, this.#eventRow(blockIndex, event, value1, value2));
    if (!res.ok) console.error(`[CSV] could not write event '${event}':`, res.error);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  // Empties the buffer and returns its rows as CSV text (null if empty).
  #takeFrames() {
    if (this.#frameBuffer.length === 0) return null;
    const buf = this.#frameBuffer;
    this.#frameBuffer = [];
    return buf.map(r =>
      `${r.t},${r.block},${r.frame},${r.blockTime.toFixed(4)},${r.drawn ? 1 : 0},` +
      `${r.raw.toFixed(4)},${r.smoothed.toFixed(4)},` +
      `${r.norm.toFixed(4)},${r.normMin.toFixed(6)},${r.normMax.toFixed(6)},${r.avatarY.toFixed(4)},${r.targetY.toFixed(4)},${r.itemCount},${r.breathFilter}`
    ).join('\n') + '\n';
  }

  #takePostCal() {
    if (this.#postCalBuffer.length === 0) return null;
    const buf = this.#postCalBuffer;
    this.#postCalBuffer = [];
    return buf.map((r) => `${r.t},${r.secs.toFixed(4)},${r.raw.toFixed(4)},${r.smoothed.toFixed(4)}`).join('\n') + '\n';
  }

  get #postCalPath() {
    return `${CONFIG.DATA_DIR}/${this.#subjectCode}/postCalibration.csv`;
  }

  #eventRow(blockIndex, event, value1, value2) {
    return `${new Date().toISOString()},${blockIndex},${event},${value1},${value2}\n`;
  }

  get #eventPath() {
    return `${CONFIG.DATA_DIR}/${this.#subjectCode}/eventData.csv`;
  }

  #framePath(blockIndex) {
    return `${CONFIG.DATA_DIR}/${this.#subjectCode}/frameData_block${blockIndex}.csv`;
  }

  #warn(msg) {
    console.error('[CSV]', msg);
    this.#onWarn?.(msg);
  }
}
