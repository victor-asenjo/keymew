// The SVG rig: builds the cat scene once, then moves its parts every frame from a
// Pose. Everything is drawn from code (no bitmaps), so it stays crisp at any size.
import type { Pose } from './brain';
import { luminance, mix, outlineFor, shade, type Coat, type Gear } from './coats';
import { STYLES, toneCoat, toneGear, type ArtStyle } from './styles';
import { referenceCoatOptions, type LocalReferenceRenderer } from './local-reference';
import {
  ARM_WIDTH, CX, HEAD, HEAD_SCALE, HIND_FEET, KB, KB_CASE, MAT, MOUSE_AT, PAW, SHOULDER, VIEW,
  mouseScreenSide,
  keyboardCasePath, keyboardPoint, keyboardRowTransform,
} from './geometry';
import { KEYS, drawnKeyFor, drawnRow, drawnX, keyCenter, type Hand } from './keys';

const NS = 'http://www.w3.org/2000/svg';
type Attrs = Record<string, string | number>;

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  parent?: Element,
): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) attr(e, k, String(attrs[k]));
  if (parent) parent.appendChild(e);
  return e;
}

// Attribute writes are cached: a frame only touches attributes whose value changed,
// which keeps idle frames cheap for the browser engine.
const written = new WeakMap<Element, Map<string, string>>();
function attr(e: Element, k: string, v: string) {
  let m = written.get(e);
  if (!m) {
    m = new Map();
    written.set(e, m);
  }
  if (m.get(k) === v) return;
  m.set(k, v);
  e.setAttribute(k, v);
}

function set(e: Element, attrs: Attrs) {
  for (const k in attrs) attr(e, k, String(attrs[k]));
}

// Positions, angles and opacities are written to 0.1: finer changes are invisible (under a
// pixel) and would only make the browser repaint. Scales keep three decimals (breathing).
const f = (n: number) => (Math.round(n * 10) / 10).toString();
const fs = (n: number) => (Math.round(n * 1000) / 1000).toString();
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// --- static shapes (head-local coordinates, head centre at 0,0) --------------

const HEAD_RIGHT: number[][] = [
  [48, -66, 84, -42, 86, -6],
  [87, 8, 86, 20, 82, 30],
  [88, 33, 93, 37, 96, 41],
  [87, 43, 81, 46, 76, 49],
  [60, 64, 30, 68, 0, 68],
];

function symmetric(start: [number, number], right: number[][]): string {
  let d = `M ${start[0]} ${start[1]}`;
  const ends: number[][] = [start];
  for (const s of right) {
    d += ` C ${s[0]} ${s[1]} ${s[2]} ${s[3]} ${s[4]} ${s[5]}`;
    ends.push([s[4]!, s[5]!]);
  }
  for (let i = right.length - 1; i >= 0; i--) {
    const s = right[i]!;
    const st = ends[i]!;
    d += ` C ${-s[2]!} ${s[3]} ${-s[0]!} ${s[1]} ${-st[0]!} ${st[1]}`;
  }
  return d + ' Z';
}

export const HEAD_PATH = symmetric([0, -66], HEAD_RIGHT);

function earOuter(sx: number): string {
  const P = (x: number, y: number) => `${x * sx} ${y}`;
  return `M ${P(-84, -16)} C ${P(-89, -50)} ${P(-83, -83)} ${P(-71, -96)} Q ${P(-64, -101)} ${P(-57, -95)} C ${P(-46, -84)} ${P(-34, -72)} ${P(-20, -58)} Z`;
}

function earInner(sx: number): string {
  const P = (x: number, y: number) => `${x * sx} ${y}`;
  return `M ${P(-74, -30)} C ${P(-77, -55)} ${P(-73, -78)} ${P(-66, -87)} Q ${P(-62, -90)} ${P(-58, -86)} C ${P(-50, -77)} ${P(-42, -67)} ${P(-33, -57)} Z`;
}

// A pear like the 3D cat's: narrow at the neck, round haunches, a soft flat seat.
const BODY_PATH =
  'M 200 150 C 226 150 244 162 254 182 C 268 208 282 230 282 250 C 282 270 264 279 240 279 L 160 279 C 136 279 118 270 118 250 C 118 230 132 208 146 182 C 156 162 174 150 200 150 Z';
const CHEST_PATH = 'M 200 176 C 224 180 240 214 238 276 L 162 276 C 160 214 176 180 200 176 Z';
const MUZZLE_PATH =
  'M 0 -18 C 8 -9 13 3 19 13 C 34 15 53 26 55 42 C 57 60 30 72 0 72 C -30 72 -57 60 -55 42 C -53 26 -34 15 -19 13 C -13 3 -8 -9 0 -18 Z';
const BLAZE_PATH =
  'M 0 -66 C 8 -40 13 -10 20 12 C 34 15 53 26 55 42 C 57 60 30 72 0 72 C -30 72 -57 60 -55 42 C -53 26 -34 15 -20 12 C -13 -10 -8 -40 0 -66 Z';
const MOUSE_BODY = 'M 0 -24 C 14 -24 18 -10 18 4 C 18 18 10 24 0 24 C -10 24 -18 18 -18 4 C -18 -10 -14 -24 0 -24 Z';
const MOUSE_LEFT = 'M 0 -24 C -14 -24 -18 -10 -18 -1 L 0 -1 Z';
const MOUSE_RIGHT = 'M 0 -24 C 14 -24 18 -10 18 -1 L 0 -1 Z';
const HEART = 'M 0 4 C -6 -1 -9 -4 -9 -8 C -9 -11 -6.5 -13 -4 -13 C -2 -13 -0.6 -12 0 -10.5 C 0.6 -12 2 -13 4 -13 C 6.5 -13 9 -11 9 -8 C 9 -4 6 -1 0 4 Z';
const ZPATH = 'M -5 -6 L 5 -6 L -5 6 L 5 6';
const FISH = 'M -9 0 C -5 -6 4 -6 7 0 C 4 6 -5 6 -9 0 Z M 7 0 L 12 -4.5 L 12 4.5 Z';

/** Key colours as on the 3D keyboard: two accent keys, wide keys and Alt/Meta/Ctrl in the modifier colour. */
function keyFace(code: string, g: Gear): string {
  if (code === 'Enter' || code === 'Backquote') return keyAccent(g);
  const def = KEYS.find((k) => k.code === code);
  if (((def?.w ?? 1) > 1 && code !== 'Space') || /^(Alt|Meta|Control)/.test(code)) return g.mod;
  return g.keycap;
}

export function keyAccent(g: Gear): string {
  return mix(g.lit, g.keycap, 0.35);
}

/**
 * How the 3D renderer draws each art style: an outer rim (px), inner edge shading for volume, a drop shadow,
 * a paper tint and the colour of its outline lines. Minimalist is the renderer's own plain look.
 */
function lookFor(style: ArtStyle, coat: Coat): Record<string, unknown> | null {
  switch (style.id) {
    case 'soft':
      return { rimW: 2.2, rim: outlineFor(coat.base), inner: 0.24, innerW: 11 };
    case 'sticker':
      return { rimW: 7, rim: '#ffffff', shadow: 0.35, inner: 0.16, innerW: 11 };
    default:
      return null;
  }
}

interface Chip {
  g: SVGGElement;
  rect: SVGRectElement;
  text: SVGTextElement;
  x: number;
  y: number;
  at: number;
  live: boolean;
}

interface Heart {
  path: SVGPathElement;
  x: number;
  at: number;
  live: boolean;
}

interface ArmParts {
  /** Thin side lines on the lower leg (the leg's top melts into the body, like the 3D cat's). */
  outline: SVGPathElement;
  outline2: SVGPathElement;
  pawOutline: SVGEllipseElement;
  fill: SVGPathElement;
  overlay: SVGPathElement;
  sock: SVGPathElement;
  paw: SVGEllipseElement;
  pawShine: SVGEllipseElement;
  toes: SVGPathElement;
}

interface EyeParts {
  open: SVGGElement;
  pupil: SVGEllipseElement;
  lid: SVGPathElement;
  lidLine: SVGPathElement;
  closed: SVGPathElement;
  bead: SVGGElement;
}

export interface RigOptions {
  referenceStyle?: boolean;
}

let rigCount = 0;

export class CatRig {
  readonly svg: SVGSVGElement;
  private id: string;
  private defs: SVGDefsElement;
  private coat!: Coat;
  private gear!: Gear;
  private style: ArtStyle = STYLES[0]!;
  private scene!: SVGGElement;
  private hatchLine!: SVGElement;
  private mouseSide: 'left' | 'right' = 'right';

  // layers
  private tailG: SVGGElement;
  private tailOutline: SVGPathElement;
  private tailFill: SVGPathElement;
  private tailOverlay: SVGPathElement;
  private tailTip: SVGPathElement;
  private bodyG: SVGGElement;
  private feet: SVGEllipseElement[];
  private bodyFill: SVGPathElement;
  private bodyPattern: SVGGElement;
  private chest: SVGPathElement;
  private headG: SVGGElement;
  private earL: SVGGElement;
  private earR: SVGGElement;
  private earLOuter: SVGPathElement;
  private earROuter: SVGPathElement;
  private earLInner: SVGPathElement;
  private earRInner: SVGPathElement;
  private headFill: SVGPathElement;
  private headPattern: SVGGElement;
  private faceG: SVGGElement;
  private faceFeat!: SVGGElement;
  private facePattern: SVGGElement;
  private eyes: Record<Hand, EyeParts>;
  private nose: SVGPathElement;
  private mouthW: SVGPathElement;
  private yawn: SVGGElement;
  private yawnOuter: SVGEllipseElement;
  private yawnTongue: SVGEllipseElement;
  private whiskers: SVGGElement;
  private blush: SVGGElement;
  private arms: Record<Hand, ArmParts>;
  private kbCase: SVGPathElement;
  private kbLip: SVGPathElement;
  private keyEls = new Map<string, { g: SVGGElement; face: SVGRectElement; skirt: SVGRectElement; glow: SVGRectElement }>();
  private litPrev = new Set<string>();
  private mouseG: SVGGElement;
  private mouseBody: SVGPathElement;
  private mouseLeft: SVGPathElement;
  private mouseRight: SVGPathElement;
  private mouseLines: SVGPathElement;
  private wheel: SVGRectElement;
  private wheelLines: SVGPathElement;
  private mouseShadow: SVGEllipseElement;
  private mat: SVGRectElement;
  private matLip: SVGRectElement;
  private matStitch: SVGRectElement;
  private zzz: SVGGElement[] = [];
  private thought: SVGGElement;
  private lock: SVGGElement;
  private chips: Chip[] = [];
  private hearts: Heart[] = [];
  private fx: SVGGElement;
  private irisStops: SVGStopElement[][] = [];
  private bubbleParts: SVGElement[] = [];
  private fish!: SVGPathElement;
  private host: HTMLElement;
  private referenceStyle: boolean;
  private referenceLayer: HTMLDivElement | null = null;
  private referenceRenderer: LocalReferenceRenderer | null = null;
  private referenceKeys = new Set<string>();
  private referenceButtons = new Set<string>();
  private labels = true;

  constructor(host: HTMLElement, options: RigOptions = {}) {
    this.host = host;
    this.referenceStyle = options.referenceStyle ?? false;
    this.id = `km${++rigCount}`;
    const id = this.id;
    this.svg = el('svg', {
      viewBox: `0 0 ${VIEW.w} ${VIEW.h}`,
      width: '100%',
      height: '100%',
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      class: 'keymew-cat',
    });
    this.svg.style.overflow = 'visible';
    this.svg.style.display = 'block';
    host.appendChild(this.svg);
    const defs = (this.defs = el('defs', {}, this.svg));

    // Gradients shared by the shading overlays.
    const radial = (gid: string, stops: [number, string, number][], attrs: Attrs = {}) => {
      const g = el('radialGradient', { id: `${id}-${gid}`, ...attrs }, defs);
      return stops.map(([o, c, a]) => el('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, g));
    };
    radial('hl', [[0, '#ffffff', 0.55], [1, '#ffffff', 0]]);
    radial('rim', [[0.6, '#1b1030', 0], [1, '#1b1030', 0.3]]);
    radial('shadow', [[0, '#120c1c', 0.32], [1, '#120c1c', 0]]);
    radial('soft', [[0, '#120c1c', 0.2], [1, '#120c1c', 0]]);
    for (const side of ['L', 'R']) {
      this.irisStops.push(
        radial(`iris${side}`, [[0, '#fff', 1], [0.55, '#fff', 1], [1, '#fff', 1]], { cx: 0.5, cy: 0.68, r: 0.62 }),
      );
    }
    radial('mask', [[0, '#000', 0.82], [0.5, '#000', 0.55], [1, '#000', 0]], { cx: 0.5, cy: 0.6, r: 0.56 });
    const kbGrad = el('linearGradient', { id: `${id}-kb`, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 0.14 }, kbGrad);
    el('stop', { offset: 1, 'stop-color': '#000', 'stop-opacity': 0.08 }, kbGrad);

    const headClip = el('clipPath', { id: `${id}-headclip` }, defs);
    el('path', { d: HEAD_PATH }, headClip);
    const bodyClip = el('clipPath', { id: `${id}-bodyclip` }, defs);
    el('path', { d: BODY_PATH }, bodyClip);
    for (const side of ['L', 'R']) {
      const c = el('clipPath', { id: `${id}-eye${side}` }, defs);
      el('ellipse', { cx: 0, cy: 0, rx: 15.5, ry: 17.5 }, c);
    }

    // Pencil hatching (unused by the current styles).
    const hatch = el('pattern', { id: `${id}-hatch`, patternUnits: 'userSpaceOnUse', width: 4.5, height: 4.5, patternTransform: 'rotate(38)' }, defs);
    this.hatchLine = el('line', { x1: 0, y1: 0, x2: 0, y2: 4.5, stroke: '#2a2531', 'stroke-width': 1.1, 'stroke-opacity': 0.4 }, hatch);
    // Die-cut border with a soft shadow (Sticker style).
    const sticker = el('filter', { id: `${id}-sticker`, x: -0.08, y: -0.08, width: 1.16, height: 1.2, 'color-interpolation-filters': 'sRGB' }, defs);
    el('feMorphology', { in: 'SourceAlpha', operator: 'dilate', radius: 4.5, result: 'grow' }, sticker);
    el('feFlood', { 'flood-color': '#ffffff', result: 'white' }, sticker);
    el('feComposite', { in: 'white', in2: 'grow', operator: 'in', result: 'halo' }, sticker);
    el('feGaussianBlur', { in: 'grow', stdDeviation: 3, result: 'blur' }, sticker);
    el('feOffset', { in: 'blur', dy: 3, result: 'drop' }, sticker);
    el('feFlood', { 'flood-color': '#1b2440', 'flood-opacity': 0.28, result: 'ink' }, sticker);
    el('feComposite', { in: 'ink', in2: 'drop', operator: 'in', result: 'shadow' }, sticker);
    const merge = el('feMerge', {}, sticker);
    for (const n of ['shadow', 'halo', 'SourceGraphic']) el('feMergeNode', { in: n }, merge);

    const scene = (this.scene = el('g', {}, this.svg));

    // --- ground: shadow + desk mat ------------------------------------------
    // The desk mat is kept for gear colours but hidden: the scene has no mat, like the 3D reference.
    const ground = el('g', { 'data-hit': 'body' }, scene);
    const matG = el('g', { display: 'none' }, ground);
    this.matLip = el('rect', { x: MAT.x, y: MAT.y + 4, width: MAT.w, height: MAT.h, rx: MAT.r }, matG);
    this.mat = el('rect', { x: MAT.x, y: MAT.y, width: MAT.w, height: MAT.h, rx: MAT.r }, matG);
    this.matStitch = el('rect', {
      x: MAT.x + 6, y: MAT.y + 6, width: MAT.w - 12, height: MAT.h - 12, rx: MAT.r - 6,
      fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.4, 'stroke-width': 1.4, 'stroke-dasharray': '4 4',
    }, matG);
    el('ellipse', { cx: CX, cy: 242, rx: 62, ry: 7, fill: `url(#${id}-shadow)` }, ground);

    // --- tail ---------------------------------------------------------------
    this.tailG = el('g', { 'data-hit': 'body' }, scene);
    const tailBase = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    this.tailOutline = el('path', { ...tailBase, 'stroke-width': 17 }, this.tailG);
    this.tailFill = el('path', { ...tailBase, 'stroke-width': 11 }, this.tailG);
    this.tailOverlay = el('path', { fill: 'none', 'stroke-width': 11, 'stroke-linecap': 'butt', pathLength: 100 }, this.tailG);
    this.tailTip = el('path', { fill: 'none', 'stroke-width': 11, 'stroke-linecap': 'round', pathLength: 100 }, this.tailG);

    // --- body ---------------------------------------------------------------
    this.bodyG = el('g', { 'data-hit': 'body' }, scene);
    this.bodyFill = el('path', { d: BODY_PATH, 'stroke-width': 3.2, 'stroke-linejoin': 'round' }, this.bodyG);
    const bodyClipped = el('g', { 'clip-path': `url(#${id}-bodyclip)` }, this.bodyG);
    this.chest = el('path', { d: CHEST_PATH }, bodyClipped);
    this.bodyPattern = el('g', {}, bodyClipped);
    el('ellipse', { cx: 172, cy: 200, rx: 40, ry: 34, fill: `url(#${id}-hl)`, opacity: 0.55, class: 'km-shade' }, bodyClipped);
    el('ellipse', { cx: CX, cy: 228, rx: 96, ry: 72, fill: `url(#${id}-rim)`, class: 'km-shade' }, bodyClipped);
    el('ellipse', { cx: 266, cy: 240, rx: 44, ry: 66, fill: `url(#${id}-hatch)`, class: 'km-hatch' }, bodyClipped);
    el('ellipse', { cx: CX, cy: 166, rx: 44, ry: 11, fill: `url(#${id}-shadow)`, class: 'km-chin', opacity: 0.6 }, bodyClipped);
    el('path', { d: BODY_PATH, fill: 'none', 'stroke-width': 3.2, class: 'km-outline' }, this.bodyG);
    // Hind feet beside the body.
    this.feet = (['L', 'R'] as const).map((h) =>
      el('ellipse', { cx: HIND_FEET[h].x, cy: HIND_FEET[h].y, rx: HIND_FEET.rx, ry: HIND_FEET.ry }, scene),
    );

    // --- keyboard -------------------------------------------------------------
    const kb = el('g', { 'data-hit': 'body' }, scene);
    const kbShadow = keyboardPoint(CX, KB_CASE.y + KB_CASE.h + 1.5);
    el('ellipse', { cx: kbShadow.x, cy: kbShadow.y, rx: KB_CASE.w * 0.5, ry: 7, fill: `url(#${id}-shadow)` }, kb);
    // Flat like the 3D keyboard: a thin slab with rounded corners and a darker edge below.
    this.kbLip = el('path', { d: keyboardCasePath(KB_CASE.lip), 'stroke-linejoin': 'round', 'stroke-width': 4 }, kb);
    this.kbCase = el('path', { d: keyboardCasePath(), 'stroke-linejoin': 'round', 'stroke-width': 4 }, kb);
    const keyRows = Array.from({ length: KB.rows }, (_, row) =>
      el('g', { transform: keyboardRowTransform(row) }, kb),
    );
    for (const k of KEYS) {
      // Turned 180°: the cat faces the viewer (see drawnX in keys.ts).
      const x = KB.x0 + drawnX(k) * KB.unit + 0.6;
      const y = KB.y0 + drawnRow(k) * KB.rowH + 0.6;
      const w = k.w * KB.unit - 1.2;
      const h = KB.rowH - 1.9;
      const g = el('g', {}, keyRows[drawnRow(k)]);
      const skirt = el('rect', { x, y: y + 0.8, width: w, height: h, rx: 1.4 }, g);
      const face = el('rect', { x, y, width: w, height: h, rx: 1.4 }, g);
      const glow = el('rect', { x, y, width: w, height: h, rx: 1.4, opacity: 0 }, g);
      // A small legend dot, as on the 3D keycaps.
      el('circle', { cx: x + w / 2, cy: y + h / 2, r: 0.55, fill: '#4a473e', 'fill-opacity': 0.4 }, g);
      if (k.code === 'KeyF' || k.code === 'KeyJ') {
        el('rect', { x: x + w / 2 - 2.2, y: y + 0.7, width: 3.6, height: 0.9, rx: 0.5, fill: '#000', 'fill-opacity': 0.25 }, g);
      }
      this.keyEls.set(k.code, { g, face, skirt, glow });
    }
    // Privacy padlock, shown on the keyboard while key names are hidden.
    const lockAt = keyboardPoint(KB_CASE.x + KB_CASE.w - 16, KB_CASE.y - 9);
    this.lock = el('g', { opacity: 0, transform: `translate(${lockAt.x} ${lockAt.y})` }, kb);
    el('circle', { cx: 0, cy: 0, r: 9, fill: '#1f1b2b', stroke: '#fff', 'stroke-width': 1.6 }, this.lock);
    el('path', { d: 'M -3 -1 L -3 -3.5 C -3 -7.5 3 -7.5 3 -3.5 L 3 -1', fill: 'none', stroke: '#fff', 'stroke-width': 1.7 }, this.lock);
    el('rect', { x: -4.6, y: -1.4, width: 9.2, height: 7, rx: 1.6, fill: '#fff' }, this.lock);

    // --- mouse --------------------------------------------------------------
    this.mouseShadow = el('ellipse', { rx: 14, ry: 4, fill: `url(#${id}-shadow)` }, scene);
    this.mouseG = el('g', { 'data-hit': 'body' }, scene);
    // Turned 180° like the keyboard: the cat faces us, so its mouse buttons point towards the viewer.
    const mouseArt = el('g', { transform: 'scale(0.56) rotate(180)' }, this.mouseG);
    this.mouseBody = el('path', { d: MOUSE_BODY, 'stroke-width': 2.4 }, mouseArt);
    this.mouseLeft = el('path', { d: MOUSE_LEFT, opacity: 0 }, mouseArt);
    this.mouseRight = el('path', { d: MOUSE_RIGHT, opacity: 0 }, mouseArt);
    this.mouseLines = el('path', { d: 'M 0 -24 L 0 -1 M -18 -1 Q 0 2 18 -1', fill: 'none', 'stroke-width': 1.4 }, mouseArt);
    this.wheel = el('rect', { x: -2.8, y: -19, width: 5.6, height: 11, rx: 2.8 }, mouseArt);
    this.wheelLines = el('path', { fill: 'none', 'stroke-width': 1.1, 'stroke-linecap': 'round' }, mouseArt);
    el('ellipse', { cx: -7, cy: 8, rx: 4, ry: 7, fill: '#fff', 'fill-opacity': 0.35 }, mouseArt);

    // --- arms + paws ----------------------------------------------------------
    const armsG = el('g', { 'data-hit': 'body' }, scene);
    const mkArm = (): ArmParts => {
      const edge = { fill: 'none', 'stroke-linecap': 'round', pathLength: 100, 'stroke-dasharray': '0 24 76' };
      return {
        // A tapered leg: filled shape, wide where it leaves the body, narrow at the paw.
        fill: el('path', {}, armsG),
        outline: el('path', { ...edge }, armsG),
        outline2: el('path', { ...edge }, armsG),
        pawOutline: el('ellipse', { 'stroke-width': 4 }, armsG),
        overlay: el('path', { fill: 'none', 'stroke-width': ARM_WIDTH, 'stroke-linecap': 'butt', pathLength: 100 }, armsG),
        sock: el('path', { fill: 'none', 'stroke-width': ARM_WIDTH, 'stroke-linecap': 'butt', pathLength: 100 }, armsG),
        paw: el('ellipse', {}, armsG),
        pawShine: el('ellipse', { fill: '#fff', 'fill-opacity': 0.32 }, armsG),
        toes: el('path', { fill: 'none', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-opacity': 0.55 }, armsG),
      };
    };
    this.arms = { L: mkArm(), R: mkArm() };

    // --- head ---------------------------------------------------------------
    this.headG = el('g', { 'data-hit': 'head' }, scene);
    const headArt = el('g', { transform: `scale(${HEAD_SCALE})` }, this.headG);
    const mkEar = (sx: number) => {
      const g = el('g', {}, headArt);
      const outer = el('path', { d: earOuter(sx), 'stroke-width': 3.2, 'stroke-linejoin': 'round' }, g);
      const inner = el('path', { d: earInner(sx) }, g);
      return { g, outer, inner };
    };
    const eL = mkEar(1);
    const eR = mkEar(-1);
    this.earL = eL.g; this.earLOuter = eL.outer; this.earLInner = eL.inner;
    this.earR = eR.g; this.earROuter = eR.outer; this.earRInner = eR.inner;
    this.headFill = el('path', { d: HEAD_PATH, 'stroke-width': 3.2, 'stroke-linejoin': 'round' }, headArt);
    const headClipped = el('g', { 'clip-path': `url(#${id}-headclip)` }, headArt);
    this.headPattern = el('g', {}, headClipped);
    this.faceG = el('g', {}, headClipped);
    this.facePattern = el('g', {}, this.faceG);
    el('ellipse', { cx: -26, cy: -30, rx: 58, ry: 40, fill: `url(#${id}-hl)`, opacity: 0.8, class: 'km-shade' }, headClipped);
    el('ellipse', { cx: 0, cy: 6, rx: 100, ry: 80, fill: `url(#${id}-rim)`, class: 'km-shade' }, headClipped);
    el('path', { d: 'M 96 -10 C 90 40 50 74 -6 76 C 40 60 70 30 76 -16 Z', fill: `url(#${id}-hatch)`, class: 'km-hatch' }, headClipped);
    el('path', { d: HEAD_PATH, fill: 'none', 'stroke-width': 3.2, class: 'km-outline' }, headArt);
    // Face features ride on top of the shading, in a group that shifts with the gaze.
    const face = el('g', {}, headArt);
    this.blush = el('g', {}, face);
    el('ellipse', { cx: -48, cy: 28, rx: 11, ry: 6.5 }, this.blush);
    el('ellipse', { cx: 48, cy: 28, rx: 11, ry: 6.5 }, this.blush);
    this.whiskers = el('g', { fill: 'none', 'stroke-width': 1.5, 'stroke-linecap': 'round' }, face);
    el('path', { d: 'M -42 30 L -100 22 M -42 35 L -102 37 M -40 40 L -95 51' }, this.whiskers);
    el('path', { d: 'M 42 30 L 100 22 M 42 35 L 102 37 M 40 40 L 95 51' }, this.whiskers);
    const mkEye = (side: Hand, cx: number): EyeParts => {
      const g = el('g', { transform: `translate(${cx} 4)` }, face);
      const open = el('g', { 'clip-path': `url(#${id}-eye${side})` }, g);
      el('ellipse', { cx: 0, cy: 0, rx: 15.5, ry: 17.5, fill: '#231a17' }, open);
      el('ellipse', { cx: 0, cy: 0.6, rx: 13.4, ry: 15.4, fill: `url(#${id}-iris${side})` }, open);
      const pupil = el('ellipse', { cx: 0, cy: 0.5, rx: 4, ry: 11, fill: '#17110f' }, open);
      el('circle', { cx: -4.8, cy: -6.6, r: 4.2, fill: '#fff' }, open);
      el('circle', { cx: 4.6, cy: 5.4, r: 1.9, fill: '#fff', 'fill-opacity': 0.9 }, open);
      const lid = el('path', {}, open);
      const lidLine = el('path', { fill: 'none', 'stroke-width': 2.4, 'stroke-linecap': 'round' }, open);
      const closed = el('path', { fill: 'none', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0 }, g);
      const bead = el('g', { opacity: 0 }, g);
      el('ellipse', { cx: 0, cy: 1, rx: 7.6, ry: 9.4, fill: '#1d1720' }, bead);
      el('circle', { cx: -2.6, cy: -3.2, r: 2.7, fill: '#fff' }, bead);
      el('circle', { cx: 2.6, cy: 3.8, r: 1.1, fill: '#fff', 'fill-opacity': 0.9 }, bead);
      return { open, pupil, lid, lidLine, closed, bead };
    };
    this.eyes = { L: mkEye('L', -31), R: mkEye('R', 31) };
    this.faceFeat = face; // moves with the face pattern, but is not clipped
    this.nose = el('path', { d: 'M -6.5 21 Q 0 18.5 6.5 21 Q 5.5 26.5 0 28.5 Q -5.5 26.5 -6.5 21 Z' }, face);
    el('ellipse', { cx: -1.8, cy: 21.6, rx: 2, ry: 1, fill: '#fff', 'fill-opacity': 0.55 }, face);
    this.mouthW = el('path', {
      d: 'M 0 28.5 L 0 33 M -9.5 33 Q -4.75 39 0 33 Q 4.75 39 9.5 33',
      fill: 'none', 'stroke-width': 2.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    }, face);
    this.yawn = el('g', { opacity: 0 }, face);
    this.yawnOuter = el('ellipse', { cx: 0, cy: 40, rx: 8, ry: 10, fill: '#6e2b38', 'stroke-width': 2.2 }, this.yawn);
    this.yawnTongue = el('ellipse', { cx: 0, cy: 45, rx: 5.5, ry: 4, fill: '#ef8c98' }, this.yawn);
    // Invisible pat target (the whole head, ears included).
    el('ellipse', { cx: 0, cy: -10, rx: 92, ry: 86, fill: '#000', 'fill-opacity': 0 }, headArt);

    // --- effects ------------------------------------------------------------
    this.fx = el('g', { 'pointer-events': 'none' }, scene);
    for (let i = 0; i < 3; i++) {
      const g = el('g', { opacity: 0 }, this.fx);
      el('path', { d: ZPATH, fill: 'none', stroke: '#2a2440', 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
      el('path', { d: ZPATH, fill: 'none', stroke: '#ffffff', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
      this.zzz.push(g);
    }
    this.thought = el('g', { opacity: 0 }, this.fx);
    const bub = { fill: '#ffffff', stroke: '#2a2440', 'stroke-width': 2 };
    this.bubbleParts = [
      el('circle', { cx: 0, cy: 0, r: 3, ...bub }, this.thought),
      el('circle', { cx: -9, cy: -10, r: 5, ...bub }, this.thought),
      el('rect', { x: -48, y: -50, width: 50, height: 32, rx: 16, ...bub }, this.thought),
    ];
    this.fish = el('path', { d: FISH, transform: 'translate(-23 -34) scale(1.25)', fill: '#7cb9f3', stroke: '#2a2440', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }, this.thought);
    el('circle', { cx: -28.5, cy: -35, r: 1.3, fill: '#2a2440' }, this.thought);
    for (let i = 0; i < 4; i++) {
      this.hearts.push({ path: el('path', { d: HEART, fill: '#ff6f8b', stroke: '#2a2440', 'stroke-width': 1.6, opacity: 0 }, this.fx), x: 0, at: 0, live: false });
    }
    for (let i = 0; i < 6; i++) {
      const g = el('g', { opacity: 0 }, this.fx);
      const rect = el('rect', { height: 17, rx: 5, 'stroke-width': 1.6 }, g);
      const text = el('text', {
        'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 10.5, 'font-weight': 700,
        'font-family': 'ui-rounded, "SF Pro Rounded", "Segoe UI", system-ui, sans-serif', fill: '#1e1a2b',
      }, g);
      this.chips.push({ g, rect, text, x: 0, y: 0, at: 0, live: false });
    }
    this.syncReferenceStyle();
  }

  // ------------------------------------------------------------------ styling

  setCoat(coat: Coat) {
    this.coat = coat;
    this.restyle();
    this.syncReferenceOptions();
  }

  /** Switch art style without rebuilding the SVG scene. */
  setStyle(style: ArtStyle) {
    this.style = style;
    if (this.coat) this.restyle();
    if (this.gear) this.regear();
    this.syncReferenceStyle();
    this.syncReferenceOptions();
  }

  get artStyle(): ArtStyle {
    return this.style;
  }

  private restyle() {
    const st = this.style;
    const c = toneCoat(this.coat, st);
    const edgeOf = (hex: string) => st.ink ?? (st.edge <= -0.7 ? outlineFor(hex) : shade(hex, st.edge));
    const ol = edgeOf(c.base);
    const ow = st.outline;
    this.svg.querySelectorAll<SVGElement>('.km-shade').forEach((e) => attr(e, 'display', st.shading ? 'inline' : 'none'));
    this.svg.querySelectorAll<SVGElement>('.km-hatch').forEach((e) => attr(e, 'display', st.hatch ? 'inline' : 'none'));
    this.svg.querySelectorAll<SVGElement>('.km-chin').forEach((e) => attr(e, 'display', st.chinShadow ? 'inline' : 'none'));
    this.svg.querySelectorAll<SVGElement>('.km-outline').forEach((e) => attr(e, 'stroke-width', f(ow)));
    for (const e of [this.headFill, this.bodyFill, this.earLOuter, this.earROuter]) attr(e, 'stroke-width', f(ow));
    attr(this.tailOutline, 'stroke-width', f(11 + 1.4 * ow));
    for (const h of ['L', 'R'] as const) attr(this.arms[h].pawOutline, 'stroke-width', f(0.9 * ow));
    for (const e of this.feet) attr(e, 'stroke-width', f(ow * 0.7));
    attr(this.scene, 'filter', st.sticker ? `url(#${this.id}-sticker)` : 'none');
    const dark = luminance(c.base) < 0.06;
    this.svg.querySelectorAll<SVGElement>('.km-outline').forEach((e) => attr(e, 'stroke', ol));
    const point = c.pattern === 'point';
    const earColorL = point ? c.mark : c.pattern === 'calico' ? c.mark : c.base;
    const earColorR = point ? c.mark : c.pattern === 'calico' ? c.mark2 : c.base;
    const inner = mix(c.nose === c.base ? '#f2a9b3' : '#f4b0ba', earColorL, dark ? 0.55 : 0.25);
    set(this.earLOuter, { fill: earColorL, stroke: edgeOf(earColorL) });
    set(this.earROuter, { fill: earColorR, stroke: edgeOf(earColorR) });
    set(this.earLInner, { fill: inner });
    set(this.earRInner, { fill: mix('#f4b0ba', earColorR, luminance(earColorR) < 0.06 ? 0.55 : 0.25) });
    set(this.headFill, { fill: c.base, stroke: ol });
    set(this.bodyFill, { fill: c.base, stroke: ol });

    // Chest/belly.
    const whiteChest = c.pattern === 'tuxedo' || c.pattern === 'bicolor';
    set(this.chest, {
      fill: whiteChest ? c.white : c.pattern === 'tortie' ? c.base : mix(c.base, c.white, 0.65),
      opacity: whiteChest ? 1 : c.pattern === 'tortie' ? 0 : 0.7,
    });

    this.buildHeadPattern();
    this.buildBodyPattern();

    // Eyes.
    const eyes: [string, string] = [c.eye, c.eye2];
    this.irisStops.forEach((stops, i) => {
      const e = eyes[i]!;
      attr(stops[0]!, 'stop-color', mix(e, '#ffffff', 0.45));
      attr(stops[1]!, 'stop-color', e);
      attr(stops[2]!, 'stop-color', shade(e, -0.4));
    });
    const lids = this.lidColors();
    (['L', 'R'] as const).forEach((s, i) => {
      const lidDark = luminance(lids[i]!) < 0.08;
      set(this.eyes[s].lid, { fill: lids[i]! });
      set(this.eyes[s].lidLine, { stroke: '#231a17' });
      set(this.eyes[s].closed, { stroke: lidDark ? '#f6efe4' : '#2a1f1b' });
    });
    set(this.nose, { fill: c.nose });
    const faceInk = dark ? '#f3ece2' : outlineFor(mix(c.base, '#3a2a22', 0.4));
    const muzzleDark = point && luminance(c.mark) < 0.08;
    set(this.mouthW, {
      stroke: muzzleDark ? '#efe2d4' : c.pattern === 'tuxedo' || c.pattern === 'bicolor' || c.pattern === 'calico' ? '#3a2a26' : faceInk,
    });
    set(this.yawnOuter, { stroke: '#3a2a26' });
    set(this.whiskers, { stroke: dark ? '#f3ece2' : '#3b2b25', 'stroke-opacity': dark ? 0.75 : 0.5 });
    set(this.blush, { fill: '#ff8fa3', 'fill-opacity': (dark ? 0.22 : 0.3) * st.blush });
    attr(this.hatchLine, 'stroke', dark ? '#f3ece2' : (st.ink ?? '#2a2531'));

    // Arms and tail.
    const armBase = c.pattern === 'calico' ? c.base : c.base;
    for (const h of ['L', 'R'] as const) {
      const a = this.arms[h];
      set(a.outline, { stroke: ol, 'stroke-width': f(Math.max(1, ow * 0.42)) });
      set(a.outline2, { stroke: ol, 'stroke-width': f(Math.max(1, ow * 0.42)) });
      set(a.pawOutline, { fill: ol, stroke: ol });
      set(a.fill, { fill: armBase });
      const sockColor = this.sockColor();
      set(a.paw, { fill: sockColor ?? armBase });
      const foot = this.feet[h === 'L' ? 0 : 1]!;
      set(foot, { fill: sockColor ?? armBase, stroke: edgeOf(sockColor ?? armBase) });
      set(a.toes, { stroke: outlineFor(sockColor ?? armBase) });
      const ov = this.armOverlay(h);
      set(a.overlay, ov ? { stroke: ov.color, 'stroke-dasharray': ov.dash, 'stroke-opacity': ov.opacity ?? 1, opacity: 1 } : { opacity: 0 });
      set(a.sock, sockColor ? { stroke: sockColor, 'stroke-dasharray': point ? '0 52 48 0' : '0 74 26 0', opacity: 1 } : { opacity: 0 });
    }
    set(this.tailOutline, { stroke: ol });
    set(this.tailFill, { stroke: point ? c.mark : c.base });
    const tov = this.tailOverlayStyle();
    set(this.tailOverlay, tov ? { stroke: tov.color, 'stroke-dasharray': tov.dash, opacity: 1 } : { opacity: 0 });
    const tip = c.pattern === 'bicolor' ? c.white : null;
    set(this.tailTip, tip ? { stroke: tip, 'stroke-dasharray': '0 86 14 0', opacity: 1 } : { opacity: 0 });
  }

  setGear(gear: Gear) {
    this.gear = gear;
    this.regear();
    this.syncReferenceOptions();
  }

  private regear() {
    const g = toneGear(this.gear, this.style);
    set(this.kbCase, { fill: g.case, stroke: g.case });
    set(this.kbLip, { fill: shade(g.case, -0.35), stroke: shade(g.case, -0.35) });
    for (const [code, k] of this.keyEls) {
      const face = keyFace(code, g);
      set(k.face, { fill: face });
      set(k.skirt, { fill: shade(face, -0.14) });
      set(k.glow, { fill: g.lit });
    }
    set(this.mat, { fill: g.mat, opacity: g.showMat ? 1 : 0 });
    set(this.matLip, { fill: shade(g.mat, -0.25), opacity: g.showMat ? 1 : 0 });
    set(this.matStitch, { opacity: g.showMat ? 1 : 0 });
    set(this.mouseBody, { fill: g.mouse, stroke: shade(g.mouse, -0.55) });
    set(this.mouseLeft, { fill: g.lit });
    set(this.mouseRight, { fill: g.lit });
    set(this.mouseLines, { stroke: shade(g.mouse, -0.45) });
    set(this.wheel, { fill: shade(g.mouse, -0.5) });
    set(this.wheelLines, { stroke: shade(g.mouse, 0.4) });
    for (const ch of this.chips) set(ch.rect, { fill: '#ffffff', stroke: g.lit });
  }

  setMouseSide(side: 'left' | 'right') {
    this.mouseSide = side;
    this.syncReferenceOptions();
  }

  setLabels(on: boolean) {
    this.labels = on;
    this.syncReferenceOptions();
  }

  private labelFor: ((code: string) => string) | null = null;

  /** Key names for the 3D renderer's chips (keyboard language and platform). */
  setLabelFor(fn: (code: string) => string) {
    this.labelFor = fn;
    this.syncReferenceOptions();
  }

  setInput(keys: ReadonlySet<string>, buttons: ReadonlySet<string>) {
    this.referenceKeys = new Set(keys);
    this.referenceButtons = new Set(buttons);
    this.referenceRenderer?.setInput(new Set(this.referenceKeys), new Set(this.referenceButtons));
  }

  externalPointerMove(clientX: number, clientY: number, eyeFollow: boolean, buttons: number) {
    const renderer = this.referenceRenderer;
    if (!renderer) return;
    renderer.pointerMoved?.(clientX, clientY);
    if (eyeFollow) {
      window.dispatchEvent(new PointerEvent('pointermove', {
        clientX,
        clientY,
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        buttons,
      }));
    } else {
      renderer.mouseMoved?.();
    }
  }

  sleepNow() {
    this.referenceRenderer?.fastForwardToSleep();
  }

  /** True while the 3D (Minimalist) renderer draws the cat in place of the SVG. */
  get usesReference(): boolean {
    return this.referenceRenderer !== null;
  }

  private referencePoint(clientX: number, clientY: number): { x: number; y: number } | null {
    const canvas = this.referenceLayer?.querySelector('canvas');
    const r = canvas?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return null;
    return { x: ((clientX - r.left) / r.width) * 2 - 1, y: ((clientY - r.top) / r.height) * 2 - 1 };
  }

  /** Which part of the 3D cat is under a client point. */
  referenceHit(clientX: number, clientY: number): 'head' | 'body' | null {
    const r = this.referenceRenderer;
    const p = this.referencePoint(clientX, clientY);
    if (!r || !p) return null;
    if (r.overHead?.(p.x, p.y)) return 'head';
    if (r.overPet?.(p.x, p.y)) return 'body';
    return null;
  }

  /** Start a pat on the 3D cat; true if the point was on the cat. */
  referencePetStart(clientX: number, clientY: number): boolean {
    const p = this.referencePoint(clientX, clientY);
    return !!(p && this.referenceRenderer?.petAt?.(p.x, p.y));
  }

  referencePetEnd() {
    this.referenceRenderer?.releasePet?.();
  }

  destroy() {
    this.referenceRenderer?.destroy();
    this.referenceLayer?.remove();
    this.referenceRenderer = null;
    this.referenceLayer = null;
    this.svg.remove();
  }

  private syncReferenceStyle() {
    // Every art style is drawn by the 3D renderer when it is available, each with its own look;
    // the SVG drawing remains as the fallback (and as the invisible hit and effects layer).
    const active = this.referenceStyle;
    if (!active) {
      this.referenceRenderer?.destroy();
      this.referenceLayer?.remove();
      this.referenceRenderer = null;
      this.referenceLayer = null;
      this.showOnlyEffects(false);
      return;
    }

    if (this.referenceRenderer || !window.createCat) return;

    const layer = document.createElement('div');
    Object.assign(layer.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      overflow: 'hidden',
      pointerEvents: 'none',
    });
    this.host.appendChild(layer);
    const renderer = window.createCat(layer, {
      coat: 'tuxedo',
      showKeyboard: true,
      showMouse: true,
      followKeys: true,
      keyLabels: this.labels,
    });
    if (!renderer) {
      layer.remove();
      return;
    }

    const canvas = layer.querySelector('canvas');
    if (!canvas) {
      renderer.destroy();
      layer.remove();
      throw new Error('The local reference renderer did not create its canvas.');
    }
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    this.referenceLayer = layer;
    this.referenceRenderer = renderer;
    this.showOnlyEffects(true);
    this.syncReferenceOptions();
    renderer.setInput(new Set(this.referenceKeys), new Set(this.referenceButtons));
  }

  /**
   * Under the 3D renderer the SVG stays as an invisible hit layer; only its hearts and daydream bubble show,
   * drawn flat to match. The renderer draws its own key chips and sleep Zs.
   */
  private showOnlyEffects(on: boolean) {
    this.svg.style.opacity = '1';
    for (const child of Array.from(this.scene.children) as SVGElement[]) {
      if (child !== this.fx) child.style.opacity = on ? '0' : '';
    }
    for (const g of [...this.zzz, ...this.chips.map((c) => c.g)]) g.style.display = on ? 'none' : '';
    for (const h of this.hearts) set(h.path, on ? { fill: '#f0859a', 'stroke-width': 0 } : { fill: '#ff6f8b', 'stroke-width': 1.6 });
    for (const b of this.bubbleParts) set(b, on ? { stroke: '#2b2620', 'stroke-opacity': 0.14, 'stroke-width': 1.5 } : { stroke: '#2a2440', 'stroke-opacity': 1, 'stroke-width': 2 });
    set(this.fish, on ? { fill: '#8fbde8', 'stroke-width': 0 } : { fill: '#7cb9f3', 'stroke-width': 1.4 });
    attr(this.scene, 'filter', !on && this.style.sticker ? `url(#${this.id}-sticker)` : 'none');
  }

  private syncReferenceOptions() {
    if (!this.referenceRenderer) return;
    const gearOptions = this.gear
      ? {
          boardColor: this.gear.case,
          // keyColor is the renderer's pressed-key glow; the caps take the gear's three key colours.
          keyColor: this.gear.lit,
          capColor: this.gear.keycap,
          modColor: this.gear.mod,
          accentColor: keyAccent(this.gear),
          // The renderer's mouseColor lights the pressed button; the body takes the gear's mouse colour.
          mouseColor: this.gear.lit,
          mouseBodyColor: this.gear.mouse,
        }
      : {};
    const coatOptions = this.coat ? referenceCoatOptions(this.coat) : {};
    const look = this.coat ? lookFor(this.style, this.coat) : null;
    this.referenceRenderer.setOptions({
      ...coatOptions,
      ...gearOptions,
      leftMouse: this.mouseSide === 'left',
      keyLabels: this.labels,
      labelFor: this.labelFor,
      look,
    });
  }

  private lidColors(): [string, string] {
    const c = this.coat;
    switch (c.pattern) {
      case 'point': return [mix(c.base, c.mark, 0.7), mix(c.base, c.mark, 0.7)];
      case 'calico': return [c.mark, c.mark2];
      default: return [c.base, c.base];
    }
  }

  private sockColor(): string | null {
    const c = this.coat;
    if (c.pattern === 'tuxedo' || c.pattern === 'bicolor' || c.pattern === 'socks') return c.white;
    if (c.pattern === 'point') return c.mark;
    return null;
  }

  private armOverlay(h: Hand): { color: string; dash: string; opacity?: number } | null {
    const c = this.coat;
    if (c.pattern === 'tabby' || c.pattern === 'spotted' || c.stripes) {
      return { color: c.mark, dash: '0 46 4 9 4 37', opacity: c.pattern === 'spotted' ? 0.6 : 0.7 };
    }
    // Patches continue from the body at the shoulder; bands lower down read as bracelets.
    if (c.pattern === 'calico') return h === 'L' ? { color: c.mark, dash: '0 0 34 66' } : { color: c.mark2, dash: '0 0 28 72' };
    if (c.pattern === 'tortie') return { color: c.mark, dash: h === 'L' ? '0 0 30 70' : '0 0 20 22 12 46' };
    return null;
  }

  private tailOverlayStyle(): { color: string; dash: string } | null {
    const c = this.coat;
    if (c.pattern === 'tabby' || c.pattern === 'spotted' || c.stripes) return { color: c.mark, dash: '0 22 7 8 7 8 7 8 8 0 25' };
    if (c.pattern === 'calico') return { color: c.mark, dash: '0 12 22 20 26 20' };
    if (c.pattern === 'tortie') return { color: c.mark, dash: '0 18 14 26 18 24' };
    return null;
  }

  private buildHeadPattern() {
    const c = this.coat;
    const hp = this.headPattern;
    const fp = this.facePattern;
    hp.replaceChildren();
    fp.replaceChildren();
    const stripe = (d: string, w: number, color = c.mark, parent: Element = hp, op = 1) =>
      el('path', { d, fill: 'none', stroke: color, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-opacity': op }, parent);
    const blob = (d: string, color: string, parent: Element = hp) => el('path', { d, fill: color }, parent);
    const tabbyMarks = (op: number) => {
      stripe('M -17 -64 Q -15 -52 -12 -41 M 0 -68 L 0 -43 M 17 -64 Q 15 -52 12 -41', 5.5, c.mark, hp, op);
      stripe('M 88 4 Q 76 7 64 12 M 90 18 Q 78 19 66 22 M -88 4 Q -76 7 -64 12 M -90 18 Q -78 19 -66 22', 4.5, c.mark, hp, op);
      stripe('M -46 -20 Q -39 -27 -30 -25 M 46 -20 Q 39 -27 30 -25', 3, c.mark, fp, op);
    };
    switch (c.pattern) {
      case 'tabby':
        tabbyMarks(c.id === 'cream' ? 0.75 : 1);
        el('path', { d: MUZZLE_PATH, fill: c.white, opacity: 0.55 }, fp);
        break;
      case 'spotted':
        stripe('M -15 -64 Q -13 -52 -11 -42 M 0 -68 L 0 -44 M 15 -64 Q 13 -52 11 -42', 4.5);
        for (const [x, y, r] of [[-66, 0, 4.5], [-74, 16, 3.8], [-58, 14, 3.2], [66, 0, 4.5], [74, 16, 3.8], [58, 14, 3.2], [-40, -40, 3.6], [40, -40, 3.6]] as const) {
          el('ellipse', { cx: x, cy: y, rx: r, ry: r * 0.8, fill: c.mark }, hp);
        }
        el('path', { d: MUZZLE_PATH, fill: c.white, opacity: 0.6 }, fp);
        break;
      case 'tuxedo':
        el('path', { d: MUZZLE_PATH, fill: c.white }, fp);
        break;
      case 'bicolor':
        if (c.stripes) tabbyMarks(1);
        el('path', { d: BLAZE_PATH, fill: c.white }, fp);
        break;
      case 'calico':
        blob('M -98 -84 C -66 -92 -24 -70 -20 -38 C -17 -14 -38 12 -62 10 C -86 8 -104 -24 -98 -84 Z', c.mark);
        blob('M 14 -80 C 48 -92 104 -60 100 -18 C 88 -2 62 -6 46 -20 C 30 -34 10 -52 14 -80 Z', c.mark2);
        blob('M 64 30 C 74 24 92 30 96 40 C 88 52 70 52 64 44 Z', c.mark);
        break;
      case 'tortie':
        blob('M -96 -70 C -70 -84 -40 -66 -44 -40 C -48 -18 -78 -10 -92 -24 Z', c.mark);
        blob('M 30 -84 C 60 -84 86 -60 80 -40 C 64 -34 44 -46 30 -84 Z', c.mark2);
        blob('M 48 -4 C 66 -12 96 0 96 22 C 80 36 56 30 48 -4 Z', c.mark);
        blob('M -86 20 C -70 12 -54 26 -58 40 C -70 50 -90 40 -86 20 Z', c.mark2);
        blob('M -6 -70 C 4 -58 6 -36 2 -22 C -4 -34 -8 -54 -6 -70 Z', c.mark);
        break;
      case 'point':
        el('ellipse', { cx: 0, cy: 22, rx: 52, ry: 46, fill: `url(#${this.id}-mask)` }, fp);
        break;
      default:
        break;
    }
    if (c.pattern === 'point') {
      // Repaint the mask gradient in the point colour.
      const g = this.defs.querySelector(`#${this.id}-mask`);
      g?.querySelectorAll('stop').forEach((s) => attr(s, 'stop-color', c.mark));
    }
  }

  private buildBodyPattern() {
    const c = this.coat;
    const bp = this.bodyPattern;
    bp.replaceChildren();
    const stripe = (d: string, w: number, op = 1) =>
      el('path', { d, fill: 'none', stroke: c.mark, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-opacity': op }, bp);
    const blob = (d: string, color: string) => el('path', { d, fill: color }, bp);
    const sideStripes = (op: number) => {
      stripe('M 118 206 Q 134 210 146 201 M 114 232 Q 132 236 144 226 M 115 258 Q 130 260 142 252', 6, op);
      stripe('M 282 206 Q 266 210 254 201 M 286 232 Q 268 236 256 226 M 285 258 Q 270 260 258 252', 6, op);
    };
    switch (c.pattern) {
      case 'tabby':
        sideStripes(c.id === 'cream' ? 0.75 : 1);
        break;
      case 'bicolor':
        if (c.stripes) sideStripes(1);
        break;
      case 'spotted':
        for (const [x, y] of [[124, 210], [132, 236], [122, 258], [276, 210], [268, 236], [278, 258], [142, 188], [258, 188]] as const) {
          el('ellipse', { cx: x, cy: y, rx: 6, ry: 4.5, fill: c.mark }, bp);
        }
        break;
      case 'calico':
        blob('M 232 160 C 276 168 296 226 290 262 C 262 250 240 222 232 160 Z', c.mark);
        blob('M 106 214 C 128 206 152 226 150 262 L 106 280 Z', c.mark2);
        blob('M 186 230 C 200 224 214 236 210 250 C 198 256 184 246 186 230 Z', c.mark);
        break;
      case 'tortie':
        blob('M 236 164 C 270 170 292 214 288 246 C 262 236 244 210 236 164 Z', c.mark);
        blob('M 106 196 C 130 192 150 214 146 240 C 126 244 108 226 106 196 Z', c.mark2);
        blob('M 170 220 C 186 214 200 228 196 244 C 182 250 166 240 170 220 Z', c.mark);
        break;
      case 'point':
        el('path', { d: 'M 112 250 L 288 250 L 288 290 L 112 290 Z', fill: c.mark, opacity: 0.18 }, bp);
        break;
      default:
        break;
    }
  }

  // ------------------------------------------------------------------ effects

  spawnChip(code: string, label: string, now: number) {
    const def = drawnKeyFor(code);
    if (!def) return;
    const c = keyCenter(def);
    let chip = this.chips.find((ch) => !ch.live);
    if (!chip) chip = this.chips.reduce((a, b) => (a.at <= b.at ? a : b));
    const w = Math.max(17, label.length * 6.6 + 9);
    chip.text.textContent = label;
    set(chip.rect, { x: -w / 2, y: -8.5, width: w });
    chip.x = c.x;
    chip.y = c.y - 10;
    chip.at = now;
    chip.live = true;
  }

  spawnHeart(now: number, x: number) {
    const h = this.hearts.find((ht) => !ht.live);
    if (!h) return;
    h.x = x;
    h.at = now;
    h.live = true;
  }

  /** True while key-name chips or hearts are still animating. */
  hasLiveEffects(): boolean {
    return this.chips.some((c) => c.live) || this.hearts.some((h) => h.live);
  }

  /** Remove any chip text immediately (privacy toggles). */
  clearChips() {
    for (const ch of this.chips) {
      ch.live = false;
      ch.text.textContent = '';
      attr(ch.g, 'opacity', '0');
    }
  }

  /** A standalone SVG of just the head (used for coat pickers). */
  snapshotHead(): SVGSVGElement {
    const svg = el('svg', { viewBox: '-106 -108 212 186', width: '100%', height: '100%', 'aria-hidden': 'true' });
    svg.appendChild(this.defs.cloneNode(true));
    const head = this.headG.cloneNode(true) as SVGGElement;
    head.removeAttribute('transform');
    head.removeAttribute('data-hit');
    svg.appendChild(head);
    return svg;
  }

  /** Text currently held by chip elements (for privacy tests). */
  chipTexts(): string[] {
    return this.chips.map((c) => c.text.textContent ?? '').filter(Boolean);
  }

  // ------------------------------------------------------------------ render

  render(p: Pose, now: number) {
    const side = this.mouseSide;
    const screen = mouseScreenSide(side);
    const mouse = MOUSE_AT[screen];
    // The tail curls out on the side away from the mouse.
    const tailSide = screen === 'right' ? -1 : 1;

    // Body breathing and daydream stretch, scaled from the base of the body.
    // Typing sways the upper body towards the busy paws (a shear about the seat), like the 3D cat.
    const lean = p.body.lean;
    const LEAN_K = Math.tan((10 * Math.PI) / 180);
    const bScaleY = 1 + 0.012 * p.body.breath + 0.035 * p.body.stretch - 0.05 * p.tail.rest;
    const bodyDy = p.body.dy;
    set(this.bodyG, {
      transform: `translate(${f(p.body.purr * 0.4)} ${f(bodyDy)}) translate(200 241) skewX(${f(-lean * 10)}) scale(0.62 ${fs(bScaleY * 0.82 * (1 - 0.03 * p.body.fwd))}) translate(-200 -276)`,
    });
    const shoulderLift = (bScaleY - 1) * 60;

    // Tail.
    const t = p.tail;
    const lp = (a: number, b: number) => lerp(a, b, t.rest);
    const sx = (v: number) => CX + tailSide * v;
    const B = [sx(36), lp(234, 238)];
    const C1 = [sx(lp(70, 76)), lp(242, 246)];
    const C2 = [sx(lp(96 + t.sway * 5, 104)), lp(218 - t.curl * 7, 252)];
    const T = [sx(lp(84 + t.sway * 10 - t.curl * 8, 92 + t.sway * 2)), lp(188 - t.curl * 5, 256)];
    const td = `M ${f(B[0]!)} ${f(B[1]!)} C ${f(C1[0]!)} ${f(C1[1]!)} ${f(C2[0]!)} ${f(C2[1]!)} ${f(T[0]!)} ${f(T[1]!)}`;
    for (const e of [this.tailOutline, this.tailFill, this.tailOverlay, this.tailTip]) attr(e, 'd', td);

    // Keyboard keys.
    for (const code of this.litPrev) {
      if (!p.lit.has(code)) {
        const k = this.keyEls.get(code);
        if (k) {
          attr(k.glow, 'opacity', '0');
          attr(k.g, 'transform', '');
        }
      }
    }
    this.litPrev.clear();
    for (const [code, v] of p.lit) {
      const k = this.keyEls.get(code);
      if (!k) continue;
      attr(k.glow, 'opacity', f(v));
      attr(k.g, 'transform', `translate(0 ${f(v * 0.9)})`);
      this.litPrev.add(code);
    }
    attr(this.lock, 'opacity', f(p.lock));

    // Mouse.
    const mx = mouse.x + p.mouse.dx;
    const my = mouse.y + p.mouse.dy;
    set(this.mouseG, { transform: `translate(${f(mx)} ${f(my)})` });
    set(this.mouseShadow, { cx: f(mx + 1), cy: f(my + 12) });
    attr(this.mouseLeft, 'opacity', f(p.mouse.left * 0.85));
    attr(this.mouseRight, 'opacity', f(p.mouse.right * 0.85));
    const wo = ((p.mouse.wheel * 3.2) % 3.2 + 3.2) % 3.2;
    let wl = '';
    for (let i = -1; i < 4; i++) {
      const y = -17.5 + i * 3.2 + wo;
      if (y > -18.5 && y < -8.5) wl += `M -1.6 ${f(y)} L 1.6 ${f(y)} `;
    }
    attr(this.wheelLines, 'd', wl || 'M 0 0');

    // Arms.
    for (const h of ['L', 'R'] as const) {
      const a = this.arms[h];
      const paw = p.paws[h];
      const S = {
        x: SHOULDER[h].x + lean * LEAN_K * (241 - SHOULDER[h].y),
        y: SHOULDER[h].y + bodyDy - shoulderLift + p.body.fwd * 2,
      };
      const P = { x: paw.x, y: paw.y - paw.lift * 4 + paw.press * 1 };
      const vx = P.x - S.x;
      const vy = P.y - S.y;
      const len = Math.hypot(vx, vy) || 1;
      const out = h === 'L' ? -1 : 1;
      let nx = -vy / len;
      let ny = vx / len;
      if (nx * out < 0) { nx = -nx; ny = -ny; }
      const C = { x: S.x + vx * 0.5 + nx * 2, y: S.y + vy * 0.5 + ny * 2 };
      const d = `M ${f(S.x)} ${f(S.y)} Q ${f(C.x)} ${f(C.y)} ${f(P.x)} ${f(P.y)}`;
      for (const e of [a.overlay, a.sock]) attr(e, 'd', d);
      // Cartoon stretch keeps volume: a long reach makes a thinner leg.
      const aw = ARM_WIDTH * Math.max(0.68, Math.min(1, Math.sqrt(70 / len)));
      // Tapered outline: half widths at the shoulder, the bend and the paw, along the leg's normal.
      const ws = aw * 0.68;
      const wc = aw * 0.56;
      const wp = aw * 0.44;
      const ux = -vy / len;
      const uy = vx / len;
      const at = (q: { x: number; y: number }, w: number, k: number) => `${f(q.x + ux * w * k)} ${f(q.y + uy * w * k)}`;
      const edgeA = `M ${at(S, ws, 1)} Q ${at(C, wc, 1)} ${at(P, wp, 1)}`;
      const edgeB = `M ${at(S, ws, -1)} Q ${at(C, wc, -1)} ${at(P, wp, -1)}`;
      attr(a.fill, 'd', `${edgeA} L ${at(P, wp, -1)} Q ${at(C, wc, -1)} ${at(S, ws, -1)} A ${f(ws)} ${f(ws)} 0 0 1 ${at(S, ws, 1)} Z`);
      attr(a.outline, 'd', edgeA);
      attr(a.outline2, 'd', edgeB);
      for (const e of [a.overlay, a.sock]) attr(e, 'stroke-width', f(wp * 2));
      const rx = PAW.rx * (1 + 0.08 * paw.press);
      const ry = PAW.ry * (1 - 0.14 * paw.press);
      set(a.pawOutline, { cx: f(P.x), cy: f(P.y), rx: f(rx), ry: f(ry) });
      set(a.paw, { cx: f(P.x), cy: f(P.y), rx: f(rx), ry: f(ry) });
      set(a.pawShine, { cx: f(P.x - 3), cy: f(P.y - 2.2), rx: 3, ry: 1.7 });
      attr(a.toes, 
        'd',
        `M ${f(P.x - 3.2)} ${f(P.y + ry - 3.6)} L ${f(P.x - 3.4)} ${f(P.y + ry - 0.4)} M ${f(P.x + 3.2)} ${f(P.y + ry - 3.6)} L ${f(P.x + 3.4)} ${f(P.y + ry - 0.4)}`,
      );
    }

    // Head.
    const hx = HEAD.x + p.head.dx + lean * LEAN_K * (241 - HEAD.y) * 0.9;
    const hy = HEAD.y + p.head.dy + bodyDy - shoulderLift * 0.9 + p.body.fwd * 4;
    set(this.headG, { transform: `translate(${f(hx)} ${f(hy)}) rotate(${f(p.head.rot + lean * 7)} 0 ${f(46 * HEAD_SCALE)}) scale(${fs(1 + 0.04 * p.body.fwd)})` });
    const faceT = `translate(${f(p.look.x * 6.5)} ${f(p.look.y * 4)})`; // head-local units
    attr(this.faceG, 'transform', faceT);
    attr(this.faceFeat, 'transform', faceT);
    const flat = p.ears.flat;
    set(this.earL, { transform: `translate(${f(-p.look.x * 2)} 0) rotate(${f(-flat * 16 - p.ears.l)} -56 -52)` });
    set(this.earR, { transform: `translate(${f(-p.look.x * 2)} 0) rotate(${f(flat * 16 + p.ears.r)} 56 -52)` });

    // Eyes.
    const dil = p.pupil.dilate;
    for (const h of ['L', 'R'] as const) {
      const e = this.eyes[h];
      const lid = h === 'L' ? p.lids.l : p.lids.r;
      const closed = lid > 0.9;
      const bead = this.style.eyes === 'bead';
      attr(e.open, 'opacity', closed || bead ? '0' : '1');
      attr(e.bead, 'opacity', !closed && bead ? '1' : '0');
      attr(e.closed, 'opacity', closed ? '1' : '0');
      if (!closed && bead) {
        const k = 1 + 0.22 * dil;
        attr(e.bead, 'transform', `translate(${f(p.pupil.x * 0.8)} ${f(p.pupil.y * 0.8)}) scale(${fs(k)} ${fs(k * (1 - lid * 0.85))})`);
      }
      if (closed) {
        const cy = lerp(8, -9, p.lids.happy);
        attr(e.closed, 'd', `M -13 ${f(lerp(2, 5, p.lids.happy))} Q 0 ${f(cy)} 13 ${f(lerp(2, 5, p.lids.happy))}`);
      } else {
        set(e.pupil, {
          cx: f(p.pupil.x),
          cy: f(p.pupil.y + 0.5),
          rx: f(3.2 + 6.6 * dil),
          ry: f(11.6 - 1.6 * dil),
        });
        const ye = -18 + lid * 36;
        const sag = 6 * (1 - lid) + 2;
        attr(e.lid, 'd', `M -18 -20 L 18 -20 L 18 ${f(ye)} Q 0 ${f(ye + sag)} -18 ${f(ye)} Z`);
        attr(e.lidLine, 'd', `M -17 ${f(ye)} Q 0 ${f(ye + sag)} 17 ${f(ye)}`);
        attr(e.lidLine, 'opacity', lid > 0.06 ? '1' : '0');
        attr(e.lid, 'display', lid > 0.03 ? 'inline' : 'none');
      }
    }

    // Mouth.
    const m = p.mouth;
    attr(this.mouthW, 'opacity', m > 0.08 ? '0' : '1');
    attr(this.yawn, 'opacity', m > 0.08 ? '1' : '0');
    if (m > 0.08) {
      set(this.yawnOuter, { rx: f(5 + 4 * m), ry: f(5 + 7 * m), cy: f(35 + 5 * m) });
      set(this.yawnTongue, { cy: f(38 + 9 * m), rx: f(3 + 2.5 * m) });
    }

    // Zzz.
    for (let i = 0; i < 3; i++) {
      // A trail of three Zs per sleepy burst, one after another.
      const ph = Math.max(0, Math.min(1, (p.zzzT - i * 650) / 2400));
      const zx = hx + 36 + ph * 22 + Math.sin(ph * 6) * 3;
      const zy = hy - 42 - ph * 46;
      const sc = 0.8 + ph * 0.9;
      set(this.zzz[i]!, {
        transform: `translate(${f(zx)} ${f(zy)}) scale(${fs(sc)}) rotate(-8)`,
        opacity: f(p.zzzT > 0 ? p.zzz * Math.sin(Math.PI * ph) : 0),
      });
    }

    // Daydream bubble.
    set(this.thought, {
      opacity: f(p.thought),
      transform: `translate(${f(hx - 50)} ${f(hy - 42 + Math.sin(now / 700) * 2)}) scale(${fs(0.7 + 0.3 * p.thought)})`,
    });

    // Hearts.
    for (const ht of this.hearts) {
      if (!ht.live) continue;
      const k = (now - ht.at) / 1200;
      if (k >= 1) {
        ht.live = false;
        attr(ht.path, 'opacity', '0');
        continue;
      }
      set(ht.path, {
        opacity: f(Math.min(1, (1 - k) * 2)),
        transform: `translate(${f(ht.x + Math.sin(k * 7) * 4)} ${f(hy - 42 - k * 40)}) scale(${fs(0.7 + k * 0.4)})`,
      });
    }

    // Key chips.
    for (const ch of this.chips) {
      if (!ch.live) continue;
      const k = (now - ch.at) / 700;
      if (k >= 1) {
        ch.live = false;
        ch.text.textContent = '';
        attr(ch.g, 'opacity', '0');
        continue;
      }
      const pop = k < 0.15 ? 0.7 + (k / 0.15) * 0.35 : 1.05 - Math.min(0.05, (k - 0.15) * 0.2);
      set(ch.g, {
        opacity: f(k < 0.7 ? 1 : (1 - k) / 0.3),
        transform: `translate(${f(ch.x)} ${f(ch.y - 14 * Math.sqrt(k))}) scale(${fs(pop)})`,
      });
    }
  }
}
