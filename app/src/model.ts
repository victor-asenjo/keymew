// Types and helpers shared by the cat window and the settings window.
import {
  coatById, defaultLegendSet, gearById, sanitizeCoat, type ArtStyleId, type BrainOptions, type Coat, type Gear, type LegendSet,
} from '@keymew/cat';

export interface Settings {
  version: number;
  coat: string;
  customCoats: unknown[];
  gear: string;
  customGear: unknown | null;
  artStyle: ArtStyleId;
  size: number;
  opacity: number;
  sleepMinutes: number;
  daydream: boolean;
  mouseSide: 'left' | 'right';
  keyLabels: boolean;
  legend: 'auto' | LegendSet;
  eyeFollow: boolean;
  privacy: boolean;
  detectPasswords: boolean;
  greenScreen: boolean;
  typingSpeed: boolean;
  clickThrough: boolean;
  alwaysOnTop: boolean;
  autostart: boolean;
  language: 'auto' | 'en' | 'es';
  position: [number, number] | null;
  welcomed: boolean;
}

/** Messages from the Rust input hub. `c` is null whenever the key must stay hidden. */
export type InputMsg =
  | { t: 'k'; c: string | null; h: 'L' | 'R' | 'T'; d: boolean }
  | { t: 'b'; b: 'left' | 'right' | 'middle'; d: boolean }
  | { t: 'w'; dy: number }
  | { t: 'p'; x: number; y: number }
  | { t: 'r'; dx: number; dy: number }
  | { t: 'secure'; on: boolean }
  | { t: 'clear' };

export interface InputStatus {
  input: { backend: string; state: string; detail: string; secureDetection: string };
  shortcutError: string | null;
}

export function customCoats(s: Settings): Coat[] {
  return (s.customCoats ?? []).map(sanitizeCoat).filter((c): c is Coat => c !== null);
}

export function resolveCoat(s: Settings): Coat {
  return coatById(s.coat, customCoats(s));
}

export function sanitizeGear(raw: unknown): Gear | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const base = gearById('cream');
  const hex = (v: unknown, fb: string) =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : fb;
  return {
    id: 'custom',
    name: { custom: 'Custom' },
    case: hex(r.case, base.case),
    keycap: hex(r.keycap, base.keycap),
    mod: hex(r.mod, base.mod),
    lit: hex(r.lit, base.lit),
    mouse: hex(r.mouse, base.mouse),
    mat: hex(r.mat, base.mat),
    showMat: r.showMat !== false,
  };
}

export function resolveGear(s: Settings): Gear {
  if (s.gear === 'custom') return sanitizeGear(s.customGear) ?? gearById('cream');
  return gearById(s.gear);
}

export function legendOf(s: Settings): LegendSet {
  return s.legend === 'auto' ? defaultLegendSet(navigator.language) : s.legend;
}

export function langOf(s: Settings): 'en' | 'es' {
  if (s.language !== 'auto') return s.language;
  const l = navigator.language.toLowerCase();
  return /^(es|ca|gl|eu)\b/.test(l) ? 'es' : 'en';
}

export function brainOptions(s: Settings): Partial<Omit<BrainOptions, 'random'>> {
  return {
    sleepAfterMs: Math.round(s.sleepMinutes * 60_000),
    daydream: s.daydream,
    mouseSide: s.mouseSide,
    eyeFollow: s.eyeFollow,
    reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
}
