// Physical keys: which paw presses them and where they sit on the cat's keyboard.
// Everything is keyed by the W3C KeyboardEvent.code value, which names a physical
// key position (independent of the active keyboard layout). Nothing here ever sees
// the character a key produces.
import layout from './layout.json';
import { KB, keyboardPoint } from './geometry';

export type Hand = 'L' | 'R';
export type HandOrThumb = Hand | 'T';

export interface KeyDef {
  code: string;
  r: number;
  x: number;
  w: number;
  hand: HandOrThumb;
}

interface ExtraDef {
  code: string;
  at: string;
  hand: HandOrThumb;
}

export const KEYS: readonly KeyDef[] = (layout.keys as KeyDef[]).map((k) => ({ ...k }));
const EXTRA: readonly ExtraDef[] = layout.extra as ExtraDef[];

const byCode = new Map<string, KeyDef>(KEYS.map((k) => [k.code, k]));
const extraByCode = new Map<string, ExtraDef>(EXTRA.map((e) => [e.code, e]));

/** The drawn key that lights up for a physical key (itself, or its stand-in). */
export function drawnKeyFor(code: string): KeyDef | undefined {
  const own = byCode.get(code);
  if (own) return own;
  const extra = extraByCode.get(code);
  return extra ? byCode.get(extra.at) : undefined;
}

/** Which paw a physical key belongs to. Unknown keys go to the right paw. */
export function handFor(code: string): HandOrThumb {
  return byCode.get(code)?.hand ?? extraByCode.get(code)?.hand ?? 'R';
}

export function isKnownKey(code: string): boolean {
  return byCode.has(code) || extraByCode.has(code);
}

/**
 * The cat faces the viewer, so its keyboard is turned 180°: the space bar is nearest
 * the cat and a key on the left of your keyboard shows on the right of the screen.
 * These give a key's drawn column (left edge, in units) and row on screen.
 */
export function drawnX(def: KeyDef): number {
  return KB.cols - def.x - def.w;
}
export function drawnRow(def: KeyDef): number {
  return KB.rows - 1 - def.r;
}

/** Centre of a drawn key in scene (viewBox) units. */
export function keyCenter(def: KeyDef): { x: number; y: number } {
  return keyboardPoint(
    KB.x0 + (drawnX(def) + def.w / 2) * KB.unit,
    KB.y0 + (drawnRow(def) + 0.5) * KB.rowH,
  );
}

/**
 * The paw (by screen side) for one of the user's hands. The cat mirrors you: your left
 * hand is its left paw, which shows on the right of the screen.
 */
export function pawFor(h: HandOrThumb): HandOrThumb {
  return h === 'L' ? 'R' : h === 'R' ? 'L' : 'T';
}

/** The home-row key each paw uses when key names are hidden (privacy mode). */
export const HOME_KEY: Record<Hand, string> = { L: 'KeyJ', R: 'KeyF' };

// ---------------------------------------------------------------------------
// Key legends. These are static tables: the label printed on a physical key in
// a few common layouts. The app never asks the operating system to translate a
// key into a character, so labels can't leak what was actually typed beyond
// "this key position went down".

export type LegendSet = 'us' | 'es' | 'fr' | 'de';
export type Platform = 'mac' | 'win' | 'linux';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const BASE: Record<string, string> = {
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', IntlBackslash: '\\',
  Backspace: '⌫', Delete: 'Del', Tab: 'Tab', CapsLock: 'Caps', Enter: 'Enter', Space: 'Space',
  Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  PageUp: 'PgUp', PageDown: 'PgDn', Home: 'Home', End: 'End', Insert: 'Ins',
  ContextMenu: 'Menu', PrintScreen: 'PrtSc', ScrollLock: 'ScrLk', Pause: 'Pause', NumLock: 'Num',
  NumpadDivide: '/', NumpadMultiply: '*', NumpadSubtract: '-', NumpadAdd: '+', NumpadEnter: 'Enter',
  NumpadDecimal: '.', NumpadEqual: '=', NumpadComma: ',', Fn: 'Fn', Help: 'Help',
  AudioVolumeMute: 'Mute', AudioVolumeDown: 'Vol-', AudioVolumeUp: 'Vol+',
  MediaPlayPause: '⏯', MediaTrackNext: '⏭', MediaTrackPrevious: '⏮',
};
for (const l of LETTERS) BASE[`Key${l}`] = l;
for (let d = 0; d <= 9; d++) {
  BASE[`Digit${d}`] = String(d);
  BASE[`Numpad${d}`] = String(d);
}
for (let f = 1; f <= 20; f++) BASE[`F${f}`] = `F${f}`;

const MODS: Record<Platform, Record<string, string>> = {
  mac: {
    ShiftLeft: '⇧', ShiftRight: '⇧', ControlLeft: '⌃', ControlRight: '⌃', AltLeft: '⌥', AltRight: '⌥',
    MetaLeft: '⌘', MetaRight: '⌘', Enter: '⏎', Backspace: '⌫', Delete: '⌦',
  },
  win: {
    ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt',
    AltRight: 'AltGr', MetaLeft: 'Win', MetaRight: 'Win',
  },
  linux: {
    ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt',
    AltRight: 'AltGr', MetaLeft: 'Super', MetaRight: 'Super',
  },
};

const LAYOUT_OVERRIDES: Record<LegendSet, Record<string, string>> = {
  us: { AltRight: 'Alt' },
  es: {
    Backquote: 'º', Minus: "'", Equal: '¡', BracketLeft: '`', BracketRight: '+', Backslash: 'Ç',
    Semicolon: 'Ñ', Quote: '´', Slash: '-', IntlBackslash: '<',
  },
  fr: {
    Backquote: '²', Digit1: '&', Digit2: 'é', Digit3: '"', Digit4: "'", Digit5: '(', Digit6: '-',
    Digit7: 'è', Digit8: '_', Digit9: 'ç', Digit0: 'à', Minus: ')', Equal: '=',
    KeyQ: 'A', KeyW: 'Z', KeyA: 'Q', KeyZ: 'W', KeyM: ',', Semicolon: 'M', Quote: 'ù',
    BracketLeft: '^', BracketRight: '$', Backslash: '*', Comma: ';', Period: ':', Slash: '!',
    IntlBackslash: '<',
  },
  de: {
    Backquote: '^', Minus: 'ß', Equal: '´', KeyY: 'Z', KeyZ: 'Y', BracketLeft: 'Ü',
    BracketRight: '+', Backslash: '#', Semicolon: 'Ö', Quote: 'Ä', Slash: '-', IntlBackslash: '<',
  },
};

export function legendFor(code: string, set: LegendSet = 'us', platform: Platform = 'win'): string {
  return (
    LAYOUT_OVERRIDES[set][code] ??
    MODS[platform][code] ??
    BASE[code] ??
    code.replace(/^(Key|Digit)/, '')
  );
}

export function defaultLegendSet(lang: string): LegendSet {
  const l = lang.toLowerCase();
  if (l === 'es-es' || l === 'es' || l === 'ca' || l.startsWith('ca-')) return 'es';
  if (l === 'fr' || l === 'fr-fr' || l === 'fr-be') return 'fr';
  if (l === 'de' || l.startsWith('de-')) return 'de';
  return 'us';
}
