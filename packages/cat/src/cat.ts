// Cat: the public controller. It owns a brain (state) and a rig (drawing), runs
// the frame loop at a rate that matches what the cat is doing, and handles head
// pats with the pointer. Hosts (the desktop app, the website demo) feed it input.
import { CatBrain, type BrainOptions, type CatState, type Pose } from './brain';
import { COATS, GEARS, type Coat, type Gear } from './coats';
import { handFor, legendFor, type HandOrThumb, type LegendSet, type Platform } from './keys';
import { CatRig } from './rig';
import { styleById, type ArtStyleId } from './styles';
import { HEAD } from './geometry';

export interface CatOptions extends Partial<Omit<BrainOptions, 'random'>> {
  coat?: Coat;
  gear?: Gear;
  /** Art style: 'soft' (default), 'flat', 'sketch' or 'sticker'. */
  style?: ArtStyleId;
  /** Show floating key-name chips. */
  labels?: boolean;
  legend?: LegendSet;
  platform?: Platform;
  privacy?: boolean;
  /** Called when the pointer goes down on the body (not the head): hosts start a window drag. */
  onBodyPointerDown?: (e: PointerEvent) => void;
  /** Called when the cat's state changes (for hosts that show it). */
  onState?: (s: CatState) => void;
  /** Start the frame loop immediately (default true). Tests drive `step()` instead. */
  autoStart?: boolean;
  random?: () => number;
}

// Frame rate per state: full speed only while something is happening. Breathing,
// tail sway and floating Zs are slow motions that read fine at low rates.
const FPS: Record<CatState, number> = {
  active: 40, waking: 40, idle: 10, daydream: 10, drowsy: 15, asleep: 10,
};

export class Cat {
  readonly rig: CatRig;
  readonly brain: CatBrain;
  private labels: boolean;
  private legend: LegendSet;
  private platform: Platform;
  private privacy: boolean;
  private secure = false;
  private rafId = 0;
  private timer: ReturnType<typeof setTimeout> | 0 = 0;
  private lastFrame = -Infinity;
  /** Input arrived since the last frame: draw the next one right away. */
  private pendingInput = false;
  private stopped = true;
  private state: CatState = 'idle';
  private lastHeartAt = -Infinity;
  private patPointer: number | null = null;
  private onBodyPointerDown?: (e: PointerEvent) => void;
  private onState?: (s: CatState) => void;
  private random: () => number;
  private lastPose: Pose | null = null;

  constructor(host: HTMLElement, o: CatOptions = {}) {
    this.random = o.random ?? Math.random;
    const now = performance.now();
    this.brain = new CatBrain({ ...o, random: this.random }, now);
    this.rig = new CatRig(host);
    this.rig.setMouseSide(this.brain.opts.mouseSide);
    this.rig.setStyle(styleById(o.style ?? 'soft'));
    this.rig.setCoat(o.coat ?? COATS[1]!);
    this.rig.setGear(o.gear ?? GEARS[0]!);
    this.labels = o.labels ?? true;
    this.legend = o.legend ?? 'us';
    this.platform = o.platform ?? 'win';
    this.privacy = o.privacy ?? false;
    this.brain.setPrivacy(this.privacy, now);
    this.onBodyPointerDown = o.onBodyPointerDown;
    this.onState = o.onState;
    this.rig.svg.addEventListener('pointerdown', this.onPointerDown);
    this.rig.svg.addEventListener('pointermove', this.onPointerMove);
    this.rig.svg.addEventListener('pointerup', this.onPointerUp);
    this.rig.svg.addEventListener('pointercancel', this.onPointerUp);
    this.rig.svg.addEventListener('lostpointercapture', this.onPointerUp);
    this.step(now);
    if (o.autoStart !== false) this.start();
  }

  // ------------------------------------------------------------------ input

  keyDown(code: string | null, hand?: HandOrThumb) {
    const now = performance.now();
    const hidden = this.privacy || this.secure;
    // Decide the paw first, then drop the key's identity if it must stay hidden.
    const h = hand ?? (code ? handFor(code) : undefined);
    const used = this.brain.keyDown(hidden ? null : code, h, now);
    if (used && code && this.labels && !hidden) {
      this.rig.spawnChip(code, legendFor(code, this.legend, this.platform), now);
    }
    this.kick();
  }

  keyUp(code: string | null, hand?: HandOrThumb) {
    const h = hand ?? (code ? handFor(code) : undefined);
    this.brain.keyUp(this.privacy || this.secure ? null : code, h, performance.now());
    this.kick();
  }

  clearKeys() {
    this.brain.clearKeys(performance.now());
    this.kick();
  }

  /** Pointer position in client (CSS pixel) coordinates of this document. */
  pointerClient(clientX: number, clientY: number, activity = true) {
    const pt = this.toScene(clientX, clientY);
    if (pt) this.pointerScene(pt.x, pt.y, activity);
  }

  pointerScene(x: number, y: number, activity = true) {
    this.brain.pointerAt(x, y, performance.now(), activity);
    if (activity) this.kick();
  }

  /** Relative mouse motion when no absolute pointer position is available. */
  mouseDelta(dx: number, dy: number) {
    this.brain.mouseMoved(dx, dy, performance.now());
    this.kick();
  }

  mouseButton(button: 'left' | 'right' | 'middle', down: boolean) {
    this.brain.mouseButton(button, down, performance.now());
    this.kick();
  }

  wheel(deltaY: number) {
    this.brain.wheel(deltaY, performance.now());
    this.kick();
  }

  // ---------------------------------------------------------------- settings

  setCoat(coat: Coat) {
    this.rig.setCoat(coat);
    this.kick();
  }

  setGear(gear: Gear) {
    this.rig.setGear(gear);
    this.kick();
  }

  setStyle(id: ArtStyleId | string) {
    this.rig.setStyle(styleById(id));
    this.kick();
  }

  setOptions(o: Partial<Omit<BrainOptions, 'random'>>) {
    this.brain.setOptions(o);
    if (o.mouseSide) this.rig.setMouseSide(o.mouseSide);
    this.kick();
  }

  setLabels(on: boolean) {
    this.labels = on;
    if (!on) this.rig.clearChips();
  }

  setLegend(set: LegendSet, platform?: Platform) {
    this.legend = set;
    if (platform) this.platform = platform;
  }

  setPrivacy(on: boolean) {
    this.privacy = on;
    this.brain.setPrivacy(on, performance.now());
    if (on) this.rig.clearChips();
    this.kick();
  }

  /** Secure input (a password field) is active: behave like privacy mode. */
  setSecure(on: boolean) {
    this.secure = on;
    this.brain.setSecure(on, performance.now());
    if (on) this.rig.clearChips();
    this.kick();
  }

  sleepNow() {
    this.brain.sleepNow(performance.now());
    this.kick();
  }

  get currentState(): CatState {
    return this.state;
  }

  /** Which part of the cat is under a client point: 'head', 'body' or null (transparent). */
  hitTest(clientX: number, clientY: number): 'head' | 'body' | null {
    const doc = this.rig.svg.ownerDocument;
    const e = doc.elementFromPoint(clientX, clientY);
    if (!e || !this.rig.svg.contains(e)) return null;
    const hit = e.closest('[data-hit]');
    const v = hit?.getAttribute('data-hit');
    return v === 'head' || v === 'body' ? v : null;
  }

  // ------------------------------------------------------------------ loop

  start() {
    if (!this.stopped) return;
    this.stopped = false;
    this.schedule();
  }

  stop() {
    this.stopped = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.timer) clearTimeout(this.timer);
    this.rafId = 0;
    this.timer = 0;
  }

  destroy() {
    this.stop();
    this.rig.clearChips();
    this.brain.clearKeys(performance.now());
    this.rig.svg.remove();
  }

  /** Advance and draw one frame. */
  step(now: number): Pose {
    const pose = this.brain.update(now);
    if (pose.state !== this.state) {
      this.state = pose.state;
      this.onState?.(pose.state);
    }
    if (this.brain.patting && now - this.lastHeartAt > 650) {
      this.lastHeartAt = now;
      this.rig.spawnHeart(now, HEAD.x + pose.head.dx + (this.random() - 0.5) * 70);
    }
    this.rig.render(pose, now);
    this.lastPose = pose;
    return pose;
  }

  get pose(): Pose | null {
    return this.lastPose;
  }

  private fps(): number {
    if (this.brain.patting) return 40;
    // Pointer-only motion (the gaze, the little mouse) reads fine at 24 fps; typing gets 40.
    if (this.state === 'active' && performance.now() - this.brain.lastKeyTime > 1200) return 24;
    return FPS[this.state];
  }

  private tick = () => {
    this.rafId = 0;
    if (this.stopped) return;
    const now = performance.now();
    if (this.pendingInput || now - this.lastFrame >= 1000 / this.fps() - 4) {
      this.lastFrame = now;
      this.pendingInput = false;
      this.step(now);
    }
    this.schedule();
  };

  private schedule() {
    if (this.stopped || this.rafId || this.timer) return;
    const now = performance.now();
    // Nothing moving: sleep until input, or the next blink, twitch, burst or state change.
    if (!this.pendingInput && !this.brain.patting && this.brain.isSettled() && !this.rig.hasLiveEffects()) {
      const wait = Math.min(5000, Math.max(16, this.brain.nextEventAt(now) - now));
      this.timer = setTimeout(() => {
        this.timer = 0;
        this.lastFrame = -Infinity;
        this.rafId = requestAnimationFrame(this.tick);
      }, wait);
      return;
    }
    const fps = this.fps();
    if (fps >= 30 || this.pendingInput) {
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      const wait = Math.max(0, 1000 / fps - (performance.now() - this.lastFrame) - 2);
      this.timer = setTimeout(() => {
        this.timer = 0;
        this.rafId = requestAnimationFrame(this.tick);
      }, wait);
    }
  }

  /** Input arrived: switch to full frame rate right away. */
  private kick() {
    if (this.stopped) return;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = 0;
    }
    this.pendingInput = true;
    this.schedule();
  }

  // ------------------------------------------------------------------ pats

  private toScene(clientX: number, clientY: number): { x: number; y: number } | null {
    const m = this.rig.svg.getScreenCTM?.();
    if (!m) return null;
    const inv = m.inverse();
    return {
      x: inv.a * clientX + inv.c * clientY + inv.e,
      y: inv.b * clientX + inv.d * clientY + inv.f,
    };
  }

  private onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const part = (e.target as Element | null)?.closest?.('[data-hit]')?.getAttribute('data-hit');
    if (part === 'head') {
      const pt = this.toScene(e.clientX, e.clientY);
      if (!pt) return;
      e.preventDefault();
      this.patPointer = e.pointerId;
      try {
        this.rig.svg.setPointerCapture(e.pointerId);
      } catch {
        /* capture is best-effort */
      }
      this.brain.patStart(pt.x, pt.y, performance.now());
      this.kick();
    } else if (part === 'body') {
      this.onBodyPointerDown?.(e);
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.patPointer !== e.pointerId) return;
    const pt = this.toScene(e.clientX, e.clientY);
    if (pt) this.brain.patMove(pt.x, pt.y);
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.patPointer !== e.pointerId) return;
    this.patPointer = null;
    this.brain.patEnd(performance.now());
    this.kick();
  };
}
