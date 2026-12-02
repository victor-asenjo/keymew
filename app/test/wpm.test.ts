import { describe, expect, it } from 'vitest';
import { WpmMeter, countsAsTyping } from '../src/wpm';

describe('typing speed', () => {
  it('reads 60 wpm at 5 keys per second', () => {
    const m = new WpmMeter();
    for (let t = 0; t < 10_000; t += 200) m.press(t);
    expect(m.wpm(10_000)).toBeGreaterThanOrEqual(58);
    expect(m.wpm(10_000)).toBeLessThanOrEqual(62);
  });

  it('goes quiet after a pause and forgets old presses', () => {
    const m = new WpmMeter();
    m.press(0);
    m.press(100);
    expect(m.wpm(500)).not.toBeNull();
    expect(m.wpm(4_000)).toBeNull();
    m.press(20_000);
    expect(m.wpm(20_100)).toBeNull();
  });

  it('ignores lone modifiers but counts hidden keys', () => {
    expect(countsAsTyping('ShiftLeft')).toBe(false);
    expect(countsAsTyping('ControlRight')).toBe(false);
    expect(countsAsTyping('KeyA')).toBe(true);
    expect(countsAsTyping(null)).toBe(true);
  });
});
