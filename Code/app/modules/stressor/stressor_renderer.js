// Stressor scene: iBreath's look — the animated underwater caustics
// background — with a recording ring (pre/post-recording, like iBreath's
// calibration), explanation screens, and a large countdown for the task.

import { Caustics } from '../ibreath/caustics.js';
import { drawInstructions } from '../instructions/instructionScreen.js';
import { STATE } from './stressor_config.js';

export class StressorRenderer {
  #canvas;
  #ctx;
  #caustics = new Caustics();

  constructor(container) {
    container.innerHTML = '<canvas id="st-canvas"></canvas>';
    this.#canvas = container.querySelector('#st-canvas');
    this.#ctx = this.#canvas.getContext('2d');
  }

  // data: { progress (0–1), remainingSecs, instructions, doneText }
  draw(state, now, data = {}) {
    const canvas = this.#canvas;
    canvas.width  = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    const ctx = this.#ctx;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    this.#caustics.draw(ctx, w, h, now / 1000);

    switch (state) {
      case STATE.IDLE: break;   // before Start: background only
      case STATE.PRE_RECORDING:
      case STATE.POST_RECORDING:
        this.#drawRecording(ctx, w, h, data.progress, Math.ceil(data.remainingSecs));
        break;
      case STATE.INSTRUCTIONS:
      case STATE.POST_INSTRUCTIONS:
        drawInstructions(ctx, w, h, data.instructions);
        break;
      case STATE.COUNTDOWN:
        this.#drawCountdown(ctx, w, h, data.progress, data.remainingSecs);
        break;
      case STATE.DONE:
        this.#text(ctx, w / 2, h / 2, data.doneText ?? '', 'rgba(255,255,255,0.6)', 24, '300');
        break;
    }
  }

  // Same as iBreath's calibration screen: a thin ring filling up, seconds left.
  #drawRecording(ctx, w, h, progress = 0, remaining = 0) {
    const cx = w / 2, cy = h / 2, r = 60;
    this.#ring(ctx, cx, cy, r, 5, progress, 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.6)');
    this.#text(ctx, cx, cy, String(Math.max(0, remaining)), 'rgba(255,255,255,0.7)', 52, '200');
  }

  // The task countdown: large m:ss inside a ring that empties as time runs out.
  #drawCountdown(ctx, w, h, progress = 0, remainingSecs = 0) {
    const u  = Math.min(h, w * 9 / 16) / 100;
    const cx = w / 2, cy = h / 2, r = 26 * u;
    this.#ring(ctx, cx, cy, r, 1.6 * u, 1 - progress, 'rgba(255,255,255,0.10)', 'rgba(255,255,255,0.65)');
    const s = Math.max(0, Math.ceil(remainingSecs));
    const text = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    this.#text(ctx, cx, cy, text, 'rgba(255,255,255,0.85)', 15 * u, '200');
  }

  // Track + arc from 12 o'clock, `fraction` of the full circle.
  #ring(ctx, cx, cy, r, width, fraction, trackColor, arcColor) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = trackColor;
    ctx.lineWidth = width;
    ctx.stroke();
    if (fraction > 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.min(1, fraction) * Math.PI * 2);
      ctx.strokeStyle = arcColor;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  #text(ctx, x, y, text, color, size, weight) {
    ctx.save();
    ctx.font = `${weight} ${size}px Nunito, sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
    ctx.restore();
  }
}
