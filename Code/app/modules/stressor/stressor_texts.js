// Everything the Stressor task shows on the participant screen (German).

// "5 Minuten", "1 Minute", "90 Sekunden", "2 Minuten und 30 Sekunden"
export function durationText(secs) {
  const s = Math.round(secs);
  const m = Math.floor(s / 60), r = s % 60;
  const min = (n) => `${n} ${n === 1 ? 'Minute' : 'Minuten'}`;
  const sec = (n) => `${n} ${n === 1 ? 'Sekunde' : 'Sekunden'}`;
  if (m === 0) return sec(r);
  if (r === 0) return min(m);
  return `${min(m)} und ${sec(r)}`;
}

export const TEXTS = {
  // Before the countdown (explanation screen, waits for Space/Next)
  instructions: (taskSecs) => ({
    title: '',
    lines: [`Du hast jetzt ${durationText(taskSecs)} Zeit, um ein paar einfache Aufgaben zu erledigen.`],
  }),
  // After the countdown, before the optional post-recording
  postInstructions: () => ({
    title: 'Die Zeit ist um!',
    lines: ['Sitz ruhig und entspannt.'],
  }),
  timeUp: 'Die Zeit ist um!',   // end screen without post-recording
  done:   'Fertig!',            // end screen after the post-recording
};
