import { describe, expect, it } from 'vitest';
import layout from '../src/layout.json';
import { CX, KB, keyboardPoint } from '../src/geometry';
import { KEYS, defaultLegendSet, drawnKeyFor, handFor, isKnownKey, legendFor } from '../src/keys';

describe('keyboard layout', () => {
  it('fills each row exactly, with no overlapping keys', () => {
    for (let r = 0; r < layout.rows; r++) {
      const row = KEYS.filter((k) => k.r === r).sort((a, b) => a.x - b.x);
      let x = 0;
      for (const k of row) {
        expect(k.x).toBeCloseTo(x, 5);
        x += k.w;
      }
      expect(x).toBeCloseTo(layout.cols, 5);
    }
  });

  it('gives every key a unique code', () => {
    const codes = new Set(KEYS.map((k) => k.code));
    expect(codes.size).toBe(KEYS.length);
  });

  it('projects the far keyboard edge narrower than the near edge', () => {
    const far = keyboardPoint(KB.x0, KB.y0);
    const near = keyboardPoint(KB.x0, KB.y0 + (KB.rows - 0.5) * KB.rowH);
    expect(Math.abs(far.x - CX)).toBeLessThan(Math.abs(KB.x0 - CX));
    expect(Math.abs(near.x - CX)).toBeGreaterThan(Math.abs(far.x - CX));
    expect(near.y).toBeGreaterThan(far.y);
  });

  it('maps every extra key onto a drawn key', () => {
    for (const e of layout.extra) {
      expect(drawnKeyFor(e.code), e.code).toBeDefined();
    }
  });

  it('splits the keyboard between paws the way touch typists do', () => {
    for (const c of ['KeyQ', 'KeyA', 'KeyZ', 'KeyT', 'KeyG', 'KeyB', 'Digit5', 'ShiftLeft', 'Tab', 'Escape', 'F1']) {
      expect(handFor(c), c).toBe('L');
    }
    for (const c of ['KeyY', 'KeyH', 'KeyN', 'KeyP', 'Semicolon', 'Enter', 'Backspace', 'Digit6', 'ShiftRight', 'ArrowLeft', 'F12', 'Numpad5']) {
      expect(handFor(c), c).toBe('R');
    }
    expect(handFor('Space')).toBe('T');
  });

  it('treats unknown keys as right-paw keys', () => {
    expect(isKnownKey('LaunchMail')).toBe(false);
    expect(handFor('LaunchMail')).toBe('R');
  });

  it('labels physical keys from static legend tables', () => {
    expect(legendFor('KeyA')).toBe('A');
    expect(legendFor('Semicolon', 'es')).toBe('Ñ');
    expect(legendFor('KeyQ', 'fr')).toBe('A');
    expect(legendFor('KeyY', 'de')).toBe('Z');
    expect(legendFor('MetaLeft', 'us', 'mac')).toBe('⌘');
    expect(legendFor('MetaLeft', 'us', 'win')).toBe('Win');
    expect(legendFor('F7')).toBe('F7');
  });

  it('picks a legend set from the locale', () => {
    expect(defaultLegendSet('es-ES')).toBe('es');
    expect(defaultLegendSet('es-MX')).toBe('us');
    expect(defaultLegendSet('de-AT')).toBe('de');
    expect(defaultLegendSet('en-GB')).toBe('us');
  });
});
