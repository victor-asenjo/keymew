// Dev-only page: renders the rig in fixed scripted states so they can be screenshotted.
import { CatBrain, CatRig, COATS, GEARS, coatSwatch, type BrainOptions } from '@keymew/cat';

type Ev = [number, (b: CatBrain) => void];
interface Scene { name: string; coat: string; until: number; events: Ev[]; opts?: Partial<BrainOptions>; dark?: boolean; gear?: string }

const params = new URLSearchParams(location.search);
const only = params.get('coat');

const scenes: Scene[] = [
  { name: 'idle', coat: 'orange-tabby', until: 2600, events: [] },
  { name: 'typing L+R', coat: 'orange-tabby', until: 1130, events: [[1000, (b) => b.keyDown('KeyD', undefined, 1000)], [1010, (b) => b.keyDown('KeyK', undefined, 1010)]] },
  { name: 'space + mouse', coat: 'tuxedo', until: 1400, events: [[900, (b) => b.pointerAt(900, 300, 900)], [950, (b) => b.pointerAt(940, 330, 950)], [1000, (b) => b.mouseButton('left', true, 1000)], [1100, (b) => b.keyDown('Space', undefined, 1100)]] },
  { name: 'look near pointer', coat: 'calico', until: 1800, events: [[1000, (b) => b.pointerAt(300, 60, 1000, false)]] },
  { name: 'pat', coat: 'siamese', until: 1800, events: [[1000, (b) => b.patStart(250, 80, 1000)]] },
  { name: 'daydream', coat: 'brown-tabby', until: 13000, events: [], opts: { sleepAfterMs: 20000 } },
  { name: 'drowsy yawn', coat: 'white', until: 16900, events: [], opts: { sleepAfterMs: 20000 } },
  { name: 'asleep', coat: 'blue-gray', until: 30000, events: [], opts: { sleepAfterMs: 20000 } },
  { name: 'left-handed + keys', coat: 'black', until: 1150, events: [[900, (b) => b.mouseButton('left', true, 900)], [1000, (b) => b.keyDown('Enter', undefined, 1000)]], opts: { mouseSide: 'left' }, dark: true, gear: 'midnight' },
  { name: 'tortie', coat: 'tortoiseshell', until: 2000, events: [], gear: 'mint' },
  { name: 'spotted', coat: 'spotted', until: 2000, events: [], gear: 'retro' },
  { name: 'gray & white', coat: 'gray-white', until: 2000, events: [], gear: 'sakura' },
];

const grid = document.getElementById('grid')!;
for (const sc of only ? scenes.map((s) => ({ ...s, coat: only })) : scenes) {
  const cell = document.createElement('div');
  cell.className = 'cell' + (sc.dark ? ' dark' : '');
  const host = document.createElement('div');
  const label = document.createElement('p');
  label.textContent = sc.name;
  cell.append(host, label);
  grid.appendChild(cell);
  const b = new CatBrain({ random: () => 0.37, sleepAfterMs: 5 * 60_000, ...sc.opts }, 0);
  const rig = new CatRig(host);
  rig.setMouseSide(b.opts.mouseSide);
  rig.setCoat(COATS.find((c) => c.id === sc.coat)!);
  rig.setGear(GEARS.find((g) => g.id === (sc.gear ?? 'cream'))!);
  const evs = [...sc.events].sort((a, z) => a[0] - z[0]);
  let pose = b.update(0);
  for (let t = 16; t <= sc.until; t += 16) {
    while (evs.length && evs[0]![0] <= t) evs.shift()![1](b);
    pose = b.update(t);
  }
  if (sc.name.startsWith('typing')) rig.spawnChip('KeyD', 'D', sc.until - 120);
  rig.render(pose, sc.until);
}

const coats = document.getElementById('coats')!;
for (const c of COATS) {
  const d = document.createElement('div');
  d.title = c.id;
  d.appendChild(coatSwatch(c));
  coats.appendChild(d);
}

// Art styles: each style in four states.
import { STYLES } from '@keymew/cat';
const stylesGrid = document.createElement('div');
stylesGrid.className = 'grid';
document.body.appendChild(stylesGrid);
const states: Scene[] = [
  { name: 'typing', coat: 'tuxedo', until: 1130, events: [[1000, (b) => b.keyDown('KeyD', undefined, 1000)], [1010, (b) => b.keyDown('KeyK', undefined, 1010)]] },
  { name: 'pat', coat: 'calico', until: 1800, events: [[1000, (b) => b.patStart(250, 80, 1000)]] },
  { name: 'asleep', coat: 'white', until: 30000, events: [], opts: { sleepAfterMs: 20000 } },
  { name: 'pointer', coat: 'orange-tabby', until: 1800, events: [[1000, (b) => b.pointerAt(330, 60, 1000, false)]] },
];
for (const st of STYLES) {
  for (const sc of states) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    const host = document.createElement('div');
    const label = document.createElement('p');
    label.textContent = `${st.id} · ${sc.name}`;
    cell.append(host, label);
    stylesGrid.appendChild(cell);
    const b = new CatBrain({ random: () => 0.37, sleepAfterMs: 5 * 60_000, ...sc.opts }, 0);
    const rig = new CatRig(host);
    rig.setStyle(st);
    rig.setCoat(COATS.find((c) => c.id === sc.coat)!);
    rig.setGear(GEARS[0]!);
    const evs = [...sc.events];
    let pose = b.update(0);
    for (let t = 16; t <= sc.until; t += 16) {
      while (evs.length && evs[0]![0] <= t) evs.shift()![1](b);
      pose = b.update(t);
    }
    rig.render(pose, sc.until);
  }
}
