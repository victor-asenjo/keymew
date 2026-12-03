// @vitest-environment happy-dom
// Privacy guarantees of the shared cat code: nothing about keys outlives the
// animation, privacy mode never stores key identities, and no key text stays in the DOM.
import { describe, expect, it } from 'vitest';
import { CatBrain } from '../src/brain';
import { Cat } from '../src/cat';
import { COATS, GEARS } from '../src/coats';
import { coatSwatch } from '../src/swatch';

const rnd = () => 0.5;

function run(b: CatBrain, from: number, to: number) {
  for (let t = from; t <= to; t += 16) b.update(t);
}

describe('brain retention', () => {
  it('adds a contrast edge to pale coat swatches', () => {
    const white = COATS.find((coat) => coat.id === 'white')!;
    const orange = COATS.find((coat) => coat.id === 'orange-tabby')!;

    expect(coatSwatch(white).querySelector('g[stroke-width="2.5"]')).not.toBeNull();
    expect(coatSwatch(orange).querySelector('g[stroke-width="2.5"]')).toBeNull();
  });

  it('forgets every key, glow, hover position and gaze target shortly after release', () => {
    const b = new CatBrain({ random: rnd }, 0);
    const word = ['KeyS', 'KeyE', 'KeyC', 'KeyR', 'KeyE', 'KeyT'];
    let t = 100;
    for (const k of word) {
      b.keyDown(k, undefined, t);
      run(b, t, t + 40);
      b.keyUp(k, undefined, t + 40);
      t += 80;
    }
    run(b, t, t + 2000);
    const r = b.retained();
    expect(r.heldCodes).toEqual([]);
    expect(r.litCodes).toEqual([]);
    expect(r.hover).toEqual({ L: null, R: null });
    expect(r.lookKey).toBeNull();
    expect(r.anon).toEqual({ L: 0, R: 0 });
  });

  it('keeps no key identity at all in privacy mode', () => {
    const b = new CatBrain({ random: rnd }, 0);
    b.setPrivacy(true, 0);
    b.keyDown('KeyP', undefined, 100);
    b.keyDown('KeyA', undefined, 110);
    const p = b.update(150);
    expect(b.retained().heldCodes).toEqual([]);
    expect(b.retained().anon).toEqual({ L: 1, R: 1 });
    expect(p.lit.size).toBe(0);
    expect(p.paws.L.press + p.paws.R.press).toBeGreaterThan(0); // still animates
    b.keyUp('KeyP', undefined, 200);
    b.keyUp('KeyA', undefined, 210);
    expect(b.retained().anon).toEqual({ L: 0, R: 0 });
  });

  it('clears held keys the moment privacy mode turns on', () => {
    const b = new CatBrain({ random: rnd }, 0);
    b.keyDown('KeyX', undefined, 100);
    expect(b.retained().heldCodes).toEqual(['KeyX']);
    b.setPrivacy(true, 120);
    expect(b.retained().heldCodes).toEqual([]);
  });

  it('keeps only the latest pointer position without recording a history', () => {
    const b = new CatBrain({ random: rnd }, 0);
    b.pointerAt(123, 456, 100);
    run(b, 100, 6000);
    expect(b.retained().pointer).toEqual({ x: 123, y: 456 });
    b.pointerAt(234, 567, 6100);
    expect(b.retained().pointer).toEqual({ x: 234, y: 567 });
  });
});

describe('rendered cat', () => {
  it('forwards desktop pointer positions to the 3D renderer', () => {
    const originalCreateCat = window.createCat;
    const host = document.createElement('div');
    const pointerPositions: Array<[number, number]> = [];
    const windowPositions: Array<[number, number]> = [];
    let mouseMoves = 0;
    const renderer = {
      setInput() {},
      setOptions() {},
      fastForwardToSleep() {},
      pointerMoved(x: number, y: number) {
        pointerPositions.push([x, y]);
      },
      mouseMoved() {
        mouseMoves++;
      },
      destroy() {},
    };
    window.createCat = (target) => {
      target.appendChild(document.createElement('canvas'));
      return renderer;
    };
    const onPointerMove = (event: PointerEvent) => {
      windowPositions.push([event.clientX, event.clientY]);
    };
    window.addEventListener('pointermove', onPointerMove);
    document.body.appendChild(host);
    let cat: Cat | undefined;
    try {
      cat = new Cat(host, { autoStart: false, random: rnd });
      cat.externalPointerMove(800, 450);
      cat.externalPointerMove(950, 520, false);

      expect(pointerPositions).toEqual([[800, 450], [950, 520]]);
      expect(windowPositions).toEqual([[800, 450]]);
      expect(mouseMoves).toBe(1);
    } finally {
      cat?.destroy();
      window.removeEventListener('pointermove', onPointerMove);
      window.createCat = originalCreateCat;
      host.remove();
    }
  });

  it('removes key-name chips from the DOM after their animation', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const cat = new Cat(host, { autoStart: false, random: rnd });
    cat.keyDown('KeyH');
    expect(cat.rig.chipTexts()).toEqual(['H']);
    const t0 = performance.now();
    cat.step(t0 + 800);
    expect(cat.rig.chipTexts()).toEqual([]);
    expect(host.textContent).not.toContain('H');
    cat.destroy();
  });

  it('shows no key names in privacy mode, but still animates the paw', () => {
    const host = document.createElement('div');
    const cat = new Cat(host, { autoStart: false, privacy: true, random: rnd });
    cat.keyDown('KeyQ');
    expect(cat.rig.chipTexts()).toEqual([]);
    const p = cat.step(performance.now() + 100);
    expect(p.lit.size).toBe(0);
    expect(p.paws.R.press).toBeGreaterThan(0.5);
    cat.destroy();
  });

  it('mirrors held keys and mouse buttons into the 3D renderer without leaking private keys', () => {
    const originalCreateCat = window.createCat;
    const inputs: Array<{ keys: string[]; buttons: string[] }> = [];
    window.createCat = (host) => {
      host.appendChild(document.createElement('canvas'));
      return {
        setInput: (keys, buttons) => inputs.push({ keys: [...keys], buttons: [...buttons] }),
        setOptions: () => {},
        fastForwardToSleep: () => {},
        destroy: () => {},
      };
    };

    try {
      const cat = new Cat(document.createElement('div'), { autoStart: false, privacy: true, random: rnd });
      cat.keyDown('KeyQ');
      cat.mouseButton('right', true);
      expect(inputs[inputs.length - 1]).toEqual({ keys: ['KeyA'], buttons: ['right'] });
      expect(inputs.some(({ keys }) => keys.includes('KeyQ'))).toBe(false);

      cat.keyUp('KeyQ');
      cat.mouseButton('right', false);
      expect(inputs[inputs.length - 1]).toEqual({ keys: [], buttons: [] });
      cat.destroy();
    } finally {
      window.createCat = originalCreateCat;
    }
  });

  it('draws every coat and gear without errors', () => {
    const host = document.createElement('div');
    const cat = new Cat(host, { autoStart: false, random: rnd });
    for (const c of COATS) {
      cat.setCoat(c);
      cat.step(performance.now());
      expect(coatSwatch(c).querySelector('path')).not.toBeNull();
    }
    for (const g of GEARS) cat.setGear(g);
    cat.destroy();
  });
});
