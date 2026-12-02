/**
 * Live typing speed. Keeps only the times of recent key presses (never which key), drops
 * them after WINDOW_MS, and reports words per minute using the usual 5 keystrokes = 1 word.
 */
export const WINDOW_MS = 10_000;
/** No key for this long and the meter goes quiet. */
export const IDLE_MS = 3_000;
const MIN_SPAN_MS = 2_000;

export class WpmMeter {
  private times: number[] = [];

  press(now: number): void {
    this.times.push(now);
    this.prune(now);
  }

  /** Words per minute over the recent window, or null when idle. */
  wpm(now: number): number | null {
    this.prune(now);
    const last = this.times[this.times.length - 1];
    if (last === undefined || now - last > IDLE_MS || this.times.length < 2) return null;
    // Measure over the time actually typed, so the reading is fair right after a pause.
    const span = Math.max(MIN_SPAN_MS, now - this.times[0]!);
    return Math.round((this.times.length / 5) * (60_000 / span));
  }

  clear(): void {
    this.times = [];
  }

  private prune(now: number): void {
    while (this.times.length && now - this.times[0]! > WINDOW_MS) this.times.shift();
  }
}

const MODIFIERS = /^(Shift|Control|Alt|Meta|OS|CapsLock|Fn)/;
/** Modifiers alone don't count as typing; hidden keys (null) still count as a press. */
export function countsAsTyping(code: string | null): boolean {
  return code === null || !MODIFIERS.test(code);
}
