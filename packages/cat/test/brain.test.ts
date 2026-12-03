import { describe, expect, it } from 'vitest';
import { CatBrain, type Pose } from '../src/brain';
import { MOUSE_AT, PAW_REST } from '../src/geometry';
import { drawnKeyFor, keyCenter } from '../src/keys';

const rnd = () => 0.5;

/** Advance the brain in 16 ms steps and return the last pose. */
function run(b: CatBrain, from: number, to: number): Pose {
  b.update(from);
  for (let t = from + 16; t <= to; t += 16) b.update(t);
  return b.update(to);
}

const center = (code: string) => keyCenter(drawnKeyFor(code)!);

describe('typing', () => {
  // The cat faces you and mirrors you: your left hand is its left paw, on the right of the screen.
  it("moves the cat's left paw (screen right) onto a left-hand key and lights it", () => {
    const b = new CatBrain({ random: rnd }, 0);
    expect(b.keyDown('KeyA', undefined, 100)).toBe('R');
    const p = run(b, 100, 300);
    const a = center('KeyA');
    expect(Math.abs(p.paws.R.x - a.x)).toBeLessThan(1.5);
    expect(p.paws.R.press).toBeGreaterThan(0.9);
    expect(p.lit.get('KeyA')).toBe(1);
    // The other paw stayed where it was.
    expect(Math.abs(p.paws.L.x - PAW_REST.L.x)).toBeLessThan(1);
  });

  it('presses with both paws at once for simultaneous left and right keys', () => {
    const b = new CatBrain({ random: rnd }, 0);
    b.keyDown('KeyF', undefined, 100);
    b.keyDown('KeyJ', undefined, 105);
    const p = run(b, 100, 300);
    expect(p.paws.R.press).toBeGreaterThan(0.9);
    expect(p.paws.L.press).toBeGreaterThan(0.9);
    expect(Math.abs(p.paws.R.x - center('KeyF').x)).toBeLessThan(1.5);
    expect(Math.abs(p.paws.L.x - center('KeyJ').x)).toBeLessThan(1.5);
    expect(p.lit.has('KeyF') && p.lit.has('KeyJ')).toBe(true);
  });

  it('follows the most recent key when one paw holds two keys', () => {
    const b = new CatBrain({ random: rnd }, 0);
    b.keyDown('ShiftLeft', undefined, 100);
    b.keyDown('KeyS', undefined, 200);
    let p = run(b, 100, 400);
    expect(Math.abs(p.paws.R.x - center('KeyS').x)).toBeLessThan(1.5);
    b.keyUp('KeyS', undefined, 400);
    p = run(b, 400, 700);
    expect(Math.abs(p.paws.R.x - center('ShiftLeft').x)).toBeLessThan(1.5);
    expect(p.lit.has('ShiftLeft')).toBe(true);
  });

  it('lifts the paw and fades the key on release', () => {
    const b = new CatBrain({ random: rnd }, 0);
    b.keyDown('KeyL', undefined, 100);
    run(b, 100, 200);
    b.keyUp('KeyL', undefined, 200);
    const p = run(b, 200, 300);
    expect(p.paws.L.press).toBeLessThan(0.1);
    expect(p.paws.L.lift).toBeGreaterThan(0.5);
    const later = run(b, 300, 1500);
    expect(later.lit.size).toBe(0);
    expect(Math.abs(later.paws.L.x - PAW_REST.L.x)).toBeLessThan(3);
  });

  it('ignores auto-repeat', () => {
    const b = new CatBrain({ random: rnd }, 0);
    expect(b.keyDown('KeyD', undefined, 100)).toBe('R');
    expect(b.keyDown('KeyD', undefined, 140)).toBeNull();
  });

  it('gives the space bar to the free paw', () => {
    const b = new CatBrain({ random: rnd }, 0);
    b.keyDown('KeyJ', undefined, 100);
    expect(b.keyDown('Space', undefined, 110)).toBe('R');
    const c = new CatBrain({ random: rnd }, 0);
    c.keyDown('KeyF', undefined, 100);
    expect(c.keyDown('Space', undefined, 110)).toBe('L');
  });
});

describe('mouse', () => {
  it('moves the mouse paw on the first pointer position', () => {
    const b = new CatBrain({ random: rnd }, 0);
    b.pointerAt(500, 500, 100);
    const p = run(b, 100, 700);
    expect(Math.abs(p.paws.L.x - MOUSE_AT.left.x)).toBeLessThan(8);
  });

  it('keeps the mouse moving during a steady stream of small pointer updates', () => {
    const b = new CatBrain({ random: rnd }, 0);
    let p = b.update(100);
    for (let i = 1; i <= 30; i++) {
      const now = 100 + i * 16;
      b.pointerAt(500 + i, 500, now);
      p = b.update(now);
    }
    expect(p.mouse.dx).toBeGreaterThan(0.5);
  });

  it('puts the mouse paw on the mouse (mirrored: the cat faces the viewer) and shows button presses', () => {
    const b = new CatBrain({ random: rnd }, 0);
    b.pointerAt(500, 500, 100);
    b.pointerAt(520, 510, 120);
    b.mouseButton('left', true, 130);
    const p = run(b, 130, 700);
    expect(Math.abs(p.paws.L.x - MOUSE_AT.left.x)).toBeLessThan(8);
    expect(p.mouse.left).toBeGreaterThan(0.9);
    b.mouseButton('left', false, 700);
    expect(run(b, 700, 900).mouse.left).toBeLessThan(0.1);
  });

  it('uses the screen-right paw and mouse when left-handed', () => {
    const b = new CatBrain({ random: rnd, mouseSide: 'left' }, 0);
    b.mouseButton('right', true, 100);
    const p = run(b, 100, 700);
    expect(Math.abs(p.paws.R.x - MOUSE_AT.right.x)).toBeLessThan(8);
  });

  it('dilates the pupils when the pointer comes close', () => {
    const b = new CatBrain({ random: rnd }, 0);
    b.pointerAt(2000, -1500, 100, false);
    const far = run(b, 100, 1200).pupil.dilate;
    b.pointerAt(230, 140, 1200, false);
    const near = run(b, 1200, 2400).pupil.dilate;
    expect(near).toBeGreaterThan(far + 0.4);
  });

  it('turns the gaze towards the pointer', () => {
    const b = new CatBrain({ random: rnd }, 0);
    b.pointerAt(-3000, 120, 100, false);
    expect(run(b, 100, 1000).look.x).toBeLessThan(-0.7);
    b.pointerAt(3000, 120, 1000, false);
    expect(run(b, 1000, 2000).look.x).toBeGreaterThan(0.7);
  });

  it('keeps following the last pointer position during long idle and daydream', () => {
    const b = new CatBrain({ random: rnd, sleepAfterMs: 30_000 }, 0);
    b.pointerAt(3000, 120, 100, false);
    const p = run(b, 100, 20_000);
    expect(p.state).toBe('daydream');
    expect(p.look.x).toBeGreaterThan(0.7);
  });

  it('flicks the wheel on scroll', () => {
    const b = new CatBrain({ random: rnd }, 0);
    const before = run(b, 0, 100).mouse.wheel;
    b.wheel(120, 100);
    b.wheel(120, 150);
    expect(run(b, 150, 400).mouse.wheel).toBeGreaterThan(before + 1);
  });
});

describe('idle, daydream and sleep', () => {
  it('daydreams, gets drowsy, then sleeps with Zs, at the configured time', () => {
    const b = new CatBrain({ random: rnd, sleepAfterMs: 20_000 }, 0);
    expect(run(b, 0, 2000).state).toBe('idle');
    expect(run(b, 2000, 9000).state).toBe('daydream');
    expect(run(b, 9000, 16_000).state).toBe('drowsy');
    const asleep = run(b, 16_000, 24_000);
    expect(asleep.state).toBe('asleep');
    expect(asleep.lids.l).toBeGreaterThan(0.99);
    let maxZ = 0;
    for (let t = 24_000; t < 40_000; t += 16) maxZ = Math.max(maxZ, b.update(t).zzz);
    expect(maxZ).toBeGreaterThan(0.8); // Zs float up in bursts
    expect(asleep.tail.rest).toBeGreaterThan(0.9);
  });

  it('wakes with a head shake on a key press, then returns to active', () => {
    const b = new CatBrain({ random: rnd, sleepAfterMs: 10_000 }, 0);
    run(b, 0, 12_000);
    b.keyDown('KeyK', undefined, 12_000);
    const rots: number[] = [];
    for (let t = 12_016; t < 12_700; t += 16) {
      const p = b.update(t);
      expect(p.state).toBe('waking');
      rots.push(p.head.rot);
    }
    expect(Math.max(...rots) - Math.min(...rots)).toBeGreaterThan(8);
    b.keyUp('KeyK', undefined, 12_100);
    expect(run(b, 12_700, 13_000).state).toBe('active');
  });

  it('never sleeps when sleep is off', () => {
    const b = new CatBrain({ random: rnd, sleepAfterMs: 0, daydream: false }, 0);
    expect(run(b, 0, 600_000).state).toBe('idle');
  });
});

describe('head pats', () => {
  it('squints happily and leans while held, and recovers on release', () => {
    const b = new CatBrain({ random: rnd }, 0);
    b.patStart(240, 90, 100);
    const p = run(b, 100, 900);
    expect(p.lids.l).toBeGreaterThan(0.99);
    expect(p.lids.happy).toBeGreaterThan(0.9);
    expect(p.ears.flat).toBeGreaterThan(0.9);
    expect(p.head.rot).toBeGreaterThan(4); // leaning towards the hand on its right
    b.patEnd(900);
    const after = run(b, 900, 2000);
    expect(after.lids.happy).toBeLessThan(0.1);
    expect(after.lids.l).toBeLessThan(0.5);
  });

  it('wakes a sleeping cat without the startled head shake', () => {
    const b = new CatBrain({ random: rnd, sleepAfterMs: 5000 }, 0);
    run(b, 0, 7000);
    b.patStart(200, 90, 7000);
    expect(b.update(7016).state).toBe('active');
  });
});

describe('nap on demand', () => {
  it('sleeps now even when the sleep timer is off, and wakes on input', () => {
    const b = new CatBrain({ random: rnd, sleepAfterMs: 0 }, 0);
    b.sleepNow(1000);
    expect(run(b, 1000, 4000).state).toBe('asleep');
    b.keyDown('KeyA', undefined, 4000);
    expect(b.update(4016).state).toBe('waking');
    expect(run(b, 4016, 6000).state).not.toBe('asleep');
  });

  it('keeps the eyes fully open while awake', () => {
    const b = new CatBrain({ random: () => 0.99 }, 0);
    const p = run(b, 0, 1000);
    expect(p.lids.l).toBeLessThan(0.02);
  });
});

describe('calm frames (event-driven idle)', () => {
  it('settles between bursts so hosts can stop drawing, and says when to wake', () => {
    const b = new CatBrain({ random: rnd, sleepAfterMs: 60_000, daydream: false }, 0);
    let settled = 0;
    let frames = 0;
    for (let t = 3000; t < 20_000; t += 16) {
      b.update(t);
      frames++;
      if (b.isSettled()) settled++;
    }
    expect(settled / frames).toBeGreaterThan(0.3);
    expect(b.nextEventAt(20_000)).toBeGreaterThan(20_000);
    expect(b.nextEventAt(20_000)).toBeLessThanOrEqual(25_000);
  });

  it('draws while a paw moves, rests once it holds still, and moves again on the next key', () => {
    const b = new CatBrain({ random: rnd }, 0);
    b.keyDown('KeyA', undefined, 100);
    for (let t = 116; t < 250; t += 16) {
      b.update(t);
      expect(b.isSettled()).toBe(false); // the paw is travelling to the key
    }
    let settledWhileHeld = false;
    for (let t = 250; t < 3000; t += 16) {
      b.update(t);
      if (b.isSettled()) settledWhileHeld = true;
    }
    expect(settledWhileHeld).toBe(true); // a paw resting on a held key needs no frames
    b.keyDown('KeyK', undefined, 3000);
    b.update(3016);
    expect(b.isSettled()).toBe(false);
    expect(b.stateAt(3016)).toBe('active');
  });

  it('floats a trail of Zs in each sleepy burst', () => {
    const b = new CatBrain({ random: rnd, sleepAfterMs: 5000 }, 0);
    let maxZ = 0;
    for (let t = 0; t < 20_000; t += 16) maxZ = Math.max(maxZ, b.update(t).zzz);
    expect(maxZ).toBeGreaterThan(0.8);
  });
});

describe('pose sanity', () => {
  it('never produces NaN or infinite numbers, in any state', () => {
    const bad: string[] = [];
    const walk = (v: unknown, path: string) => {
      if (typeof v === 'number') {
        if (!Number.isFinite(v)) bad.push(path);
      } else if (v instanceof Map) {
        for (const [k, x] of v) walk(x, `${path}.${String(k)}`);
      } else if (v && typeof v === 'object') {
        for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
      }
    };
    const b = new CatBrain({ random: rnd, sleepAfterMs: 20_000 }, 0);
    for (let t = 0; t < 40_000; t += 16) {
      if (t === 1000) b.keyDown('KeyA', undefined, t);
      if (t === 1100) b.keyUp('KeyA', undefined, t);
      if (t === 1200) b.wheel(120, t);
      if (t === 30_000) b.patStart(220, 90, t);
      if (t === 31_000) b.patEnd(t);
      walk(b.update(t), `t${t}`);
      if (bad.length) break;
    }
    expect(bad).toEqual([]);
  });
});
