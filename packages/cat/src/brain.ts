// The cat's brain: a small state machine that turns input events and time into a
// Pose (numbers the renderer draws). It is pure TypeScript with no DOM access, so it
// is unit-tested directly.
//
// Privacy rules enforced here (and tested):
//  - pressed keys live only in a Map while they are held; release deletes them;
//  - in privacy mode, key codes are never stored: only a per-paw counter;
//  - "where the paw last was" is forgotten once its short hover animation ends;
//  - there is no history, log or buffer of keys or pointer positions.
import { HEAD, MOUSE_AT, PAW_REST, PAW_SLEEP, mouseScreenSide } from './geometry';
import { HOME_KEY, drawnKeyFor, handFor, keyCenter, pawFor, type Hand, type HandOrThumb } from './keys';

export type CatState = 'active' | 'idle' | 'daydream' | 'drowsy' | 'asleep' | 'waking';

export interface BrainOptions {
  /** Quiet time before sleeping, in ms. 0 = never sleep. */
  sleepAfterMs: number;
  /** Sit up and gaze ahead after a quiet while. */
  daydream: boolean;
  mouseSide: 'left' | 'right';
  eyeFollow: boolean;
  reduceMotion: boolean;
  random: () => number;
}

export const DEFAULT_BRAIN_OPTIONS: BrainOptions = {
  sleepAfterMs: 5 * 60_000,
  daydream: true,
  mouseSide: 'right',
  eyeFollow: true,
  reduceMotion: false,
  random: Math.random,
};

export interface PawPose {
  x: number;
  y: number;
  /** 0 = resting, 1 = pressing down. */
  press: number;
  /** 0..1, raised above the keys between presses. */
  lift: number;
}

export interface Pose {
  state: CatState;
  head: { dx: number; dy: number; rot: number };
  look: { x: number; y: number };
  pupil: { x: number; y: number; dilate: number };
  lids: { l: number; r: number; happy: number };
  ears: { l: number; r: number; flat: number };
  mouth: number;
  /** lean: -1..1 sideways towards the typing paws; fwd: 0..1 leaning over the keyboard (both 0 when using the mouse). */
  body: { breath: number; dy: number; stretch: number; purr: number; lean: number; fwd: number };
  paws: Record<Hand, PawPose>;
  tail: { sway: number; rest: number; curl: number };
  mouse: { dx: number; dy: number; left: number; right: number; middle: number; wheel: number };
  zzz: number;
  /** Milliseconds into the current calm burst (drives the floating Zs). */
  zzzT: number;
  thought: number;
  /** Drawn key code -> 0..1 glow. */
  lit: Map<string, number>;
  lock: number;
}

const ACTIVE_MS = 1500;
const HOVER_MS = 650;
const LOOK_AT_KEYS_MS = 1000;
const WAKE_MS = 800;
const LIT_FADE_MS = 220;
const POINTER_FRESH_MS = 5000;

interface Held {
  hand: Hand;
  at: number;
}

type V2 = { x: number; y: number };

const smooth = (v: number, target: number, rate: number, dt: number) =>
  v + (target - v) * (1 - Math.exp(-rate * dt));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class CatBrain {
  opts: BrainOptions;

  // --- transient input state (volatile, never persisted) ---
  private keys = new Map<string, Held>();
  private anon: Record<Hand, number> = { L: 0, R: 0 };
  private anonThumbs: Hand[] = [];
  private codeThumbs = new Map<string, Hand>();
  private litFade = new Map<string, number>();
  private hoverAt: Record<Hand, V2 | null> = { L: null, R: null };
  private lookKey: V2 | null = null;
  private pointer: (V2 & { at: number }) | null = null;
  private buttons = { left: false, right: false, middle: false };

  private lastKeyAt: Record<Hand, number> = { L: -Infinity, R: -Infinity };
  private lastAnyKeyAt = -Infinity;
  /** When a key last went down (for the host's frame-rate choice; no key identity). */
  get lastKeyTime(): number {
    return this.lastAnyKeyAt;
  }
  private lastMouseAt = -Infinity;
  private lastInputAt: number;
  private privacy = false;
  private secure = false;

  private wakeStart = -Infinity;
  private forcedSleep = false;
  private wakeShake = false;
  private pat: V2 | null = null;
  private patEndAt = -Infinity;
  private pressAt: Record<Hand, number> = { L: -Infinity, R: -Infinity };
  private bobAt = -Infinity;
  private wheelAt = -Infinity;
  private wheelPhase = 0;
  private mouseImpulse = { x: 0, y: 0 };
  private nextBlinkAt = 0;
  private blinkAt = -Infinity;
  private nextTwitchAt = 0;
  private twitch: { side: Hand; at: number } | null = null;
  private glance: V2 = { x: 0, y: 0 };
  private nextGlanceAt = 0;
  private drowsySince = -Infinity;
  private lastState: CatState = 'idle';
  // Calm states (idle, daydream, asleep) move in short bursts: a breath, a tail swish,
  // a trail of Zs. Between bursts nothing moves, so hosts can stop drawing entirely.
  private burstAt = -Infinity;
  private burstDur = 1;
  private nextBurstAt = 0;
  private lastSig: number[] = [];
  private settled = false;
  private lastT: number;

  // --- smoothed outputs ---
  private p: Record<Hand, PawPose>;
  private s = {
    lookX: 0, lookY: 0, headX: 0, headY: 0, headRot: 0, dilate: 0.3, lid: 0.05, happy: 0,
    flat: 0, stretch: 0, bodyDy: 0, purr: 0, rest: 0, curl: 0, zzz: 0, thought: 0, lock: 0,
    mLeft: 0, mRight: 0, mMiddle: 0, mouseDx: 0, mouseDy: 0, lean: 0, fwd: 0,
  };
  private leanHold = 0;

  constructor(opts: Partial<BrainOptions> = {}, now = 0) {
    this.opts = { ...DEFAULT_BRAIN_OPTIONS, ...opts };
    this.lastInputAt = now;
    this.lastT = now;
    this.p = {
      L: { ...PAW_REST.L, press: 0, lift: 0 },
      R: { ...PAW_REST.R, press: 0, lift: 0 },
    };
    this.nextBlinkAt = now + 1500;
    this.nextTwitchAt = now + 4000;
  }

  setOptions(o: Partial<BrainOptions>) {
    this.opts = { ...this.opts, ...o };
  }

  get mouseHand(): Hand {
    return mouseScreenSide(this.opts.mouseSide) === 'right' ? 'R' : 'L';
  }

  // ------------------------------------------------------------------ inputs

  /**
   * A physical key went down. `code` is a KeyboardEvent.code value, or null when
   * the key's identity is withheld (privacy mode): then only `hand` is known.
   * Returns the paw used, or null for auto-repeat.
   */
  keyDown(code: string | null, hand: HandOrThumb | undefined, now: number): Hand | null {
    this.noteInput(now);
    const withheld = code === null || this.privacy || this.secure;
    if (withheld) {
      const h = this.resolve(pawFor(hand ?? (code ? handFor(code) : 'R')));
      if (hand === 'T' || (code && handFor(code) === 'T')) this.anonThumbs.push(h);
      this.anon[h]++;
      this.tap(h, now);
      return h;
    }
    if (this.keys.has(code)) return null; // auto-repeat
    const raw = pawFor(hand ?? handFor(code));
    const h = this.resolve(raw);
    if (raw === 'T') this.codeThumbs.set(code, h);
    this.keys.set(code, { hand: h, at: now });
    const def = drawnKeyFor(code);
    if (def) this.litFade.delete(def.code);
    this.tap(h, now);
    return h;
  }

  keyUp(code: string | null, hand: HandOrThumb | undefined, now: number) {
    if (code !== null && this.keys.has(code)) {
      const held = this.keys.get(code)!;
      this.keys.delete(code);
      this.codeThumbs.delete(code);
      const def = drawnKeyFor(code);
      if (def && ![...this.keys.keys()].some((c) => drawnKeyFor(c)?.code === def.code)) {
        this.litFade.set(def.code, now);
      }
      this.lastKeyAt[held.hand] = now;
      this.hoverAt[held.hand] = def ? this.keyTarget(def.code, held.hand) : null;
      return;
    }
    // Withheld key (or a code we never saw go down): decrement a counter.
    let h: Hand;
    if (hand === 'T' || (code && handFor(code) === 'T')) h = this.anonThumbs.pop() ?? 'R';
    else h = this.resolveNoBusy(pawFor(hand ?? (code ? handFor(code) : 'R')));
    if (this.anon[h] > 0) this.anon[h]--;
    this.lastKeyAt[h] = now;
  }

  /** Forget every pressed key at once (focus loss, privacy toggle, lock screen). */
  clearKeys(now: number) {
    for (const code of this.keys.keys()) {
      const def = drawnKeyFor(code);
      if (def) this.litFade.set(def.code, now);
    }
    this.keys.clear();
    this.codeThumbs.clear();
    this.anon = { L: 0, R: 0 };
    this.anonThumbs = [];
    this.hoverAt = { L: null, R: null };
    this.lookKey = null;
  }

  /** Pointer position in scene units (may be far outside the scene). */
  pointerAt(x: number, y: number, now: number, countsAsActivity = true) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const prev = this.pointer;
    this.pointer = { x, y, at: now };
    if (prev) this.mouseMoved(x - prev.x, y - prev.y, now, countsAsActivity);
  }

  /** Relative mouse motion (scene-ish units), for when no absolute position exists. */
  mouseMoved(dx: number, dy: number, now: number, countsAsActivity = true) {
    if (countsAsActivity) {
      this.noteInput(now);
      this.lastMouseAt = now;
    }
    this.mouseImpulse.x = clamp(this.mouseImpulse.x + dx * 0.05, -7, 7);
    this.mouseImpulse.y = clamp(this.mouseImpulse.y + dy * 0.05, -6, 6);
  }

  mouseButton(button: 'left' | 'right' | 'middle', down: boolean, now: number) {
    this.noteInput(now);
    this.lastMouseAt = now;
    this.buttons[button] = down;
  }

  wheel(deltaY: number, now: number) {
    this.noteInput(now);
    this.lastMouseAt = now;
    this.wheelAt = now;
    this.wheelPhase += deltaY > 0 ? 1 : -1;
  }

  patStart(x: number, y: number, now: number) {
    // A pat wakes a sleeping cat gently, without the head shake.
    this.forcedSleep = false;
    this.lastInputAt = now;
    this.wakeStart = -Infinity;
    this.pat = { x, y };
  }

  patMove(x: number, y: number) {
    if (this.pat) this.pat = { x, y };
  }

  patEnd(now: number) {
    if (this.pat) this.patEndAt = now;
    this.pat = null;
    this.lastInputAt = now;
  }

  get patting(): boolean {
    return this.pat !== null;
  }

  setPrivacy(on: boolean, now: number) {
    if (on !== this.privacy) this.clearKeys(now);
    this.privacy = on;
  }

  setSecure(on: boolean, now: number) {
    if (on && !this.secure) this.clearKeys(now);
    this.secure = on;
  }

  /** Fall asleep now, even when the sleep timer is off; any input wakes it. */
  sleepNow(now: number) {
    this.forcedSleep = true;
    this.lastInputAt = now - Math.max(this.opts.sleepAfterMs, 1);
    this.wakeStart = -Infinity;
  }

  // ---------------------------------------------------------------- internals

  private noteInput(now: number) {
    const prev = this.stateAt(now);
    this.forcedSleep = false;
    if (prev === 'asleep' || prev === 'drowsy') {
      this.wakeStart = now;
      this.wakeShake = prev === 'asleep';
    }
    this.lastInputAt = now;
  }

  private tap(h: Hand, now: number) {
    this.pressAt[h] = now;
    this.bobAt = now;
    this.lastKeyAt[h] = now;
    this.lastAnyKeyAt = now;
    this.p[h].press = 0; // re-tap from the top so every key reads as its own press
  }

  private busy(h: Hand): boolean {
    if (this.anon[h] > 0) return true;
    for (const k of this.keys.values()) if (k.hand === h) return true;
    return false;
  }

  private resolveNoBusy(h: HandOrThumb): Hand {
    return h === 'T' ? 'R' : h;
  }

  /** Thumb keys (space) go to whichever paw is free, preferring the non-mouse paw. */
  private resolve(h: HandOrThumb): Hand {
    if (h !== 'T') return h;
    const bl = this.busy('L');
    const br = this.busy('R');
    if (br && !bl) return 'L';
    if (bl && !br) return 'R';
    const mh = this.mouseHand;
    const other: Hand = mh === 'R' ? 'L' : 'R';
    if (this.lastMouseAt > this.lastKeyAt[mh]) return other;
    return this.lastKeyAt.L <= this.lastKeyAt.R ? 'L' : 'R';
  }

  private keyTarget(code: string, h: Hand): V2 {
    const def = drawnKeyFor(code);
    if (!def) return { ...PAW_REST[h] };
    const c = keyCenter(def);
    // The space bar is wide: press it on the paw's own side.
    if (def.code === 'Space') c.x += h === 'L' ? -14 : 14;
    return { x: c.x, y: c.y - 2 };
  }

  private latestHeld(h: Hand): string | null {
    let best: string | null = null;
    let at = -Infinity;
    for (const [code, k] of this.keys) {
      if (k.hand === h && k.at >= at) {
        at = k.at;
        best = code;
      }
    }
    return best;
  }

  stateAt(now: number): CatState {
    if (now - this.wakeStart < (this.wakeShake ? WAKE_MS : 350)) return 'waking';
    if (this.pat) return 'active';
    if (this.forcedSleep) return 'asleep';
    // A key or button held down is ongoing input: no drifting off with a paw on a key.
    if (this.keys.size > 0 || this.anon.L + this.anon.R > 0 || this.buttons.left || this.buttons.right || this.buttons.middle) {
      return 'active';
    }
    const quiet = now - this.lastInputAt;
    const t = this.thresholds();
    if (quiet >= t.sleep) return 'asleep';
    if (quiet >= t.drowsy) return 'drowsy';
    if (quiet >= t.daydream) return 'daydream';
    return quiet < ACTIVE_MS ? 'active' : 'idle';
  }

  /** Quiet time (ms) at which each calm state begins. */
  private thresholds() {
    const S = this.opts.sleepAfterMs;
    return {
      daydream: this.opts.daydream ? (S > 0 ? Math.max(8000, S * 0.4) : 120_000) : Infinity,
      drowsy: S > 0 ? S - Math.min(6000, S * 0.25) : Infinity,
      sleep: S > 0 ? S : Infinity,
    };
  }

  /** True when the last update changed nothing visible: hosts may skip frames. */
  isSettled(): boolean {
    return this.settled;
  }

  /** When something will next move on its own (blink, twitch, burst, state change). */
  nextEventAt(now: number): number {
    const t = this.thresholds();
    const candidates = [this.nextBlinkAt, this.nextTwitchAt, this.nextBurstAt, now + 5000];
    if (!this.pointer) candidates.push(this.nextGlanceAt);
    else candidates.push(this.pointer.at + POINTER_FRESH_MS);
    for (const q of [ACTIVE_MS, t.daydream, t.drowsy, t.sleep]) candidates.push(this.lastInputAt + q);
    return Math.min(...candidates.filter((x) => Number.isFinite(x) && x > now));
  }

  /** Everything the brain is holding about input right now. Used by privacy tests. */
  retained() {
    return {
      heldCodes: [...this.keys.keys()],
      litCodes: [...this.litFade.keys()],
      anon: { ...this.anon },
      hover: { L: this.hoverAt.L, R: this.hoverAt.R },
      lookKey: this.lookKey,
      pointer: this.pointer,
    };
  }

  // ------------------------------------------------------------------ update

  update(now: number): Pose {
    const dt = clamp((now - this.lastT) / 1000, 0, 0.1);
    this.lastT = now;
    const o = this.opts;
    const s = this.s;
    const state = this.stateAt(now);
    const rm = o.reduceMotion ? 0.35 : 1;

    if (state === 'drowsy' && this.lastState !== 'drowsy') this.drowsySince = now;
    this.lastState = state;

    const asleep = state === 'asleep';
    const drowsy = state === 'drowsy';
    const daydream = state === 'daydream';
    const waking = state === 'waking';
    const restful = asleep || daydream;

    // Forget transient positions once their animation is over.
    for (const h of ['L', 'R'] as const) {
      if (this.hoverAt[h] && now - this.lastKeyAt[h] > HOVER_MS) this.hoverAt[h] = null;
    }
    if (now - this.lastAnyKeyAt > LOOK_AT_KEYS_MS) this.lookKey = null;
    if (this.pointer && now - this.pointer.at > POINTER_FRESH_MS) this.pointer = null;

    // ---------------------------------------------------------------- paws
    const mouse = MOUSE_AT[mouseScreenSide(o.mouseSide)];
    s.mouseDx = smooth(s.mouseDx, this.mouseImpulse.x, 14, dt);
    s.mouseDy = smooth(s.mouseDy, this.mouseImpulse.y, 14, dt);
    this.mouseImpulse.x = smooth(this.mouseImpulse.x, 0, 5, dt);
    this.mouseImpulse.y = smooth(this.mouseImpulse.y, 0, 5, dt);
    s.mLeft = smooth(s.mLeft, this.buttons.left ? 1 : 0, 45, dt);
    s.mRight = smooth(s.mRight, this.buttons.right ? 1 : 0, 45, dt);
    s.mMiddle = smooth(s.mMiddle, this.buttons.middle ? 1 : 0, 45, dt);
    const wheelNudge = Math.exp(-(now - this.wheelAt) / 90);

    let leanSum = 0;
    let leanN = 0;
    for (const h of ['L', 'R'] as const) {
      const paw = this.p[h];
      let target: V2 = PAW_REST[h];
      let press = 0;
      let lift = 0;
      let rate = 8;
      const code = this.latestHeld(h);
      if (asleep || (drowsy && now - this.drowsySince > 2500)) {
        target = PAW_SLEEP[h];
        rate = 3;
      } else if (code) {
        target = this.keyTarget(code, h);
        this.lookKey = target;
        press = 1;
        rate = 38;
        leanSum += target.x - HEAD.x;
        leanN++;
      } else if (this.anon[h] > 0) {
        target = this.keyTarget(HOME_KEY[h], h);
        press = 1;
        rate = 38;
        leanSum += target.x - HEAD.x;
        leanN++;
      } else if (h === this.mouseHand && this.lastMouseAt > this.lastKeyAt[h] && !restful) {
        target = { x: mouse.x + s.mouseDx, y: mouse.y + s.mouseDy - 5 - wheelNudge * 2.5 };
        press = Math.max(s.mLeft, s.mRight, s.mMiddle) * 0.6;
        rate = 16;
      } else if (this.hoverAt[h]) {
        target = this.hoverAt[h]!;
        lift = 1;
        rate = 22;
      }
      paw.x = smooth(paw.x, target.x, rate, dt);
      paw.y = smooth(paw.y, target.y, rate, dt);
      paw.press = smooth(paw.press, press, press > paw.press ? 40 : 28, dt);
      paw.lift = smooth(paw.lift, lift, 18, dt);
    }
    // Typing sways the body towards the paws at work and over the keyboard; the mouse paw reaches alone.
    const typingNow = now - this.lastAnyKeyAt < 700 && !restful;
    if (leanN) this.leanHold = clamp(leanSum / leanN / 40, -1, 1);
    s.lean = smooth(s.lean, typingNow ? this.leanHold : 0, 7, dt);
    s.fwd = smooth(s.fwd, typingNow ? 1 : 0, 6, dt);

    // ---------------------------------------------------------------- gaze
    let tx = 0;
    let ty = 0;
    let dilate = 0.3;
    const lk = this.lookKey;
    if (asleep) {
      ty = 0.3;
    } else if (lk && now - this.lastAnyKeyAt < LOOK_AT_KEYS_MS) {
      tx = clamp((lk.x - HEAD.x) / 140, -1, 1);
      ty = 0.85;
    } else if (o.eyeFollow && this.pointer && !daydream) {
      const dx = this.pointer.x - HEAD.x;
      const dy = this.pointer.y - HEAD.y;
      tx = dx / (Math.abs(dx) + 170);
      ty = dy / (Math.abs(dy) + 170);
      if (Math.hypot(dx, dy) < 230) dilate = 0.95;
    } else if (daydream) {
      tx = 0.04;
      ty = -0.35;
      dilate = 0.6;
    } else {
      if (now >= this.nextGlanceAt) {
        const r = o.random;
        this.glance = r() < 0.4 ? { x: 0, y: 0 } : { x: (r() - 0.5) * 1.1, y: (r() - 0.4) * 0.6 };
        this.nextGlanceAt = now + 3500 + r() * 5500;
      }
      tx = this.glance.x;
      ty = this.glance.y;
    }
    if (this.pat) dilate = 0.45;
    s.lookX = smooth(s.lookX, tx, 14, dt);
    s.lookY = smooth(s.lookY, ty, 14, dt);
    s.dilate = smooth(s.dilate, dilate, 6, dt);

    // ---------------------------------------------------------------- lids
    let lid = 0; // wide open while awake; only blinks, drowsiness, sleep and pats lower the lids
    if (daydream) lid = 0.2;
    if (drowsy) {
      const p = clamp((now - this.drowsySince) / 5000, 0, 1);
      lid = 0.35 + 0.45 * p + 0.08 * Math.sin(now / 420);
    }
    if (asleep) lid = 1;
    if (this.pat) lid = 1;
    if (waking) lid = clamp(1 - (now - this.wakeStart) / 320, 0, 1);
    s.lid = smooth(s.lid, lid, waking ? 60 : 16, dt);

    // Blinks (not while asleep, patted or waking).
    let blink = 0;
    if (!asleep && !this.pat && !waking && !drowsy) {
      const dur = daydream ? 320 : 160;
      if (now >= this.nextBlinkAt) {
        this.blinkAt = now;
        this.nextBlinkAt = now + 2200 + o.random() * (daydream ? 6000 : 4300);
      }
      const bp = (now - this.blinkAt) / dur;
      if (bp >= 0 && bp <= 1) blink = Math.sin(Math.PI * bp);
    }
    const lidVal = Math.max(s.lid, blink);
    const happy = this.pat || now - this.patEndAt < 350 ? 1 : 0;
    s.happy = smooth(s.happy, happy, 12, dt);

    // ---------------------------------------------------------------- ears
    let flat = 0;
    if (this.pat) flat = 1;
    else if (asleep) flat = 0.45;
    else if (drowsy) flat = 0.25;
    else if (daydream) flat = 0.1;
    s.flat = smooth(s.flat, flat, 8, dt);
    if (now >= this.nextTwitchAt && !asleep) {
      this.twitch = { side: o.random() < 0.5 ? 'L' : 'R', at: now };
      this.nextTwitchAt = now + 4000 + o.random() * 7000;
    }
    let tw = 0;
    if (this.twitch) {
      const p = (now - this.twitch.at) / 240;
      if (p > 1) this.twitch = null;
      else tw = Math.sin(Math.PI * p) * 14 * rm;
    }
    const earL = this.twitch?.side === 'L' ? tw : 0;
    const earR = this.twitch?.side === 'R' ? tw : 0;

    // ---------------------------------------------------------------- head
    let hx = s.lookX * 4;
    let hy = s.lookY * 3;
    let hr = s.lookX * 5;
    if (daydream) {
      hy -= 6;
      hr = 1.5;
    }
    if (drowsy) {
      const p = clamp((now - this.drowsySince) / 5000, 0, 1);
      hy += 10 * p + 2.5 * p * Math.sin(now / 900);
    }
    if (asleep) {
      hy += 34;
      hr += 6;
    }
    if (this.pat) {
      hr += clamp((this.pat.x - HEAD.x) / 50, -1, 1) * 9;
      hy -= 4;
    }
    s.headX = smooth(s.headX, hx, 9, dt);
    s.headY = smooth(s.headY, hy, asleep ? 2.2 : 9, dt);
    s.headRot = smooth(s.headRot, hr, 10, dt);
    let shake = 0;
    if (waking && this.wakeShake) {
      const t = clamp((now - this.wakeStart) / WAKE_MS, 0, 1);
      shake = 12 * Math.sin(2 * Math.PI * 3.2 * t) * (1 - t) ** 1.5 * rm;
    }
    const bob = 1.8 * Math.exp(-(now - this.bobAt) / 90);
    const purrWobble = s.purr * 0.55 * Math.sin(now * 0.09) * rm;

    // ---------------------------------------------------------------- mouth
    let mouth = 0;
    if (drowsy) {
      const p = (now - this.drowsySince - 700) / 1700;
      if (p > 0 && p < 1) mouth = Math.sin(Math.PI * p) ** 0.7;
    }

    // ---------------------------------------------------------------- body & tail
    // Breaths and tail swishes come in short bursts in every state, so between them
    // nothing moves unless input does, and hosts can skip drawing.
    const calm = state === 'idle' || daydream || asleep;
    if (now >= this.nextBurstAt) {
      this.burstAt = now;
      this.burstDur = asleep ? 3800 : 2600;
      this.nextBurstAt = now + this.burstDur + (asleep ? 2600 : calm ? 5500 : 3500) + o.random() * 5000;
    }
    const bp = (now - this.burstAt) / this.burstDur;
    const inBurst = bp >= 0 && bp < 1;
    const env = inBurst ? Math.sin(Math.PI * bp) : 0;
    const breath = env * (asleep ? 1.4 : 1) * rm;
    s.stretch = smooth(s.stretch, daydream ? 1 : 0, 3, dt);
    s.bodyDy = smooth(s.bodyDy, asleep ? 4 : 0, 2.5, dt);
    s.purr = smooth(s.purr, this.pat ? 1 : 0, 6, dt);
    s.rest = smooth(s.rest, asleep ? 1 : drowsy ? 0.35 : 0, asleep ? 1.2 : 4, dt);
    s.curl = smooth(s.curl, this.pat ? 1 : 0, 5, dt);
    const swayAmp = asleep ? 0.12 : daydream ? 0.45 : state === 'active' ? 1.2 : 1;
    const sway = inBurst ? Math.sin(2 * Math.PI * 1.5 * bp) * env * swayAmp * rm : 0;

    s.zzz = smooth(s.zzz, asleep && inBurst && bp < 0.85 ? 1 : 0, 4, dt);
    const thinking = daydream && inBurst;
    s.thought = smooth(s.thought, thinking ? 1 : 0, 4, dt);
    s.lock = smooth(s.lock, this.privacy || this.secure ? 1 : 0, 10, dt);

    // ---------------------------------------------------------------- keys
    const lit = new Map<string, number>();
    for (const code of this.keys.keys()) {
      const def = drawnKeyFor(code);
      if (def) lit.set(def.code, 1);
    }
    for (const [code, at] of this.litFade) {
      const v = 1 - (now - at) / LIT_FADE_MS;
      if (v <= 0) this.litFade.delete(code);
      else if (!lit.has(code)) lit.set(code, v);
    }

    const pose: Pose = {
      state,
      head: { dx: s.headX, dy: s.headY + bob + purrWobble + breath * 0.8, rot: s.headRot + shake },
      look: { x: s.lookX, y: s.lookY },
      pupil: { x: s.lookX * 4.5, y: s.lookY * 4.5, dilate: s.dilate },
      lids: { l: lidVal, r: lidVal, happy: s.happy },
      ears: { l: earL, r: earR, flat: s.flat },
      mouth,
      body: { breath, dy: s.bodyDy, stretch: s.stretch, purr: purrWobble, lean: s.lean, fwd: s.fwd },
      paws: { L: { ...this.p.L }, R: { ...this.p.R } },
      tail: { sway, rest: s.rest, curl: s.curl },
      mouse: {
        dx: s.mouseDx, dy: s.mouseDy, left: s.mLeft, right: s.mRight, middle: s.mMiddle,
        wheel: this.wheelPhase + (1 - wheelNudge),
      },
      zzz: s.zzz,
      zzzT: inBurst ? now - this.burstAt : 0,
      thought: s.thought,
      lit,
      lock: s.lock,
    };
    const sig = [
      pose.paws.L.x, pose.paws.L.y, pose.paws.L.press, pose.paws.L.lift, pose.paws.R.x, pose.paws.R.y, pose.paws.R.press,
      pose.paws.R.lift, pose.head.dx, pose.head.dy, pose.head.rot, pose.look.x, pose.look.y, pose.pupil.dilate, lidVal,
      s.happy, earL, earR, s.flat, mouth, breath, s.bodyDy, s.stretch, purrWobble, sway, s.rest, s.curl, s.mouseDx,
      s.mouseDy, s.mLeft, s.mRight, s.mMiddle, s.lean, s.fwd, pose.mouse.wheel, s.zzz, s.thought, s.lock, lit.size,
      [...lit.values()].reduce((a, b) => a + b, 0),
    ];
    this.settled =
      !inBurst && !this.pat && state !== 'waking' && state !== 'drowsy' &&
      sig.length === this.lastSig.length && sig.every((v, i) => Math.abs(v - this.lastSig[i]!) < 0.01);
    this.lastSig = sig;
    return pose;
  }
}
