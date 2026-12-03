// Coats are data: a pattern plus a handful of colours. The six coats named in the
// project brief come first; the rest are other common real-world cat coats. Users
// can mix their own (any pattern, any colours) and save them under a name.

export type Pattern =
  | 'solid'
  | 'tabby'
  | 'tuxedo'
  | 'bicolor'
  | 'socks'
  | 'calico'
  | 'tortie'
  | 'point'
  | 'spotted';

export const PATTERNS: readonly Pattern[] = [
  'solid', 'tabby', 'tuxedo', 'bicolor', 'socks', 'calico', 'tortie', 'point', 'spotted',
];

export interface Coat {
  id: string;
  /** Display names; custom coats only have `custom`. */
  name: { en: string; es: string } | { custom: string };
  pattern: Pattern;
  /** Main fur colour. */
  base: string;
  /** Stripes, points, spots, or the first patch colour. */
  mark: string;
  /** Second patch colour (calico, tortie). */
  mark2: string;
  /** White areas (bib, muzzle, socks). */
  white: string;
  eye: string;
  /** Second eye colour; equal to `eye` unless odd-eyed. */
  eye2: string;
  nose: string;
  /** Add faint tabby stripes on top of bicolor/solid. */
  stripes?: boolean;
  /** Add a white belly patch (custom coats). */
  belly?: boolean;
}

export const COATS: readonly Coat[] = [
  {
    id: 'tuxedo', name: { en: 'Tuxedo', es: 'Esmoquin' }, pattern: 'tuxedo',
    base: '#2e2c33', mark: '#2e2c33', mark2: '#2e2c33', white: '#fbf8f2',
    eye: '#a6d06a', eye2: '#a6d06a', nose: '#e8939d',
  },
  {
    id: 'orange-tabby', name: { en: 'Orange tabby', es: 'Atigrado naranja' }, pattern: 'tabby',
    base: '#f2a35c', mark: '#d4742f', mark2: '#d4742f', white: '#fbe3c4',
    eye: '#c6cf55', eye2: '#c6cf55', nose: '#e5807f',
  },
  {
    id: 'brown-tabby', name: { en: 'Brown tabby', es: 'Atigrado marrón' }, pattern: 'tabby',
    base: '#ab8b69', mark: '#4c3826', mark2: '#4c3826', white: '#e3d2b8',
    eye: '#9cc25a', eye2: '#9cc25a', nose: '#b9726b',
  },
  {
    id: 'calico', name: { en: 'Calico', es: 'Calicó' }, pattern: 'calico',
    base: '#fbf7f0', mark: '#ee9b4e', mark2: '#2f2c30', white: '#fbf7f0',
    eye: '#e9b748', eye2: '#e9b748', nose: '#f0a1a8',
  },
  {
    id: 'white', name: { en: 'White', es: 'Blanco' }, pattern: 'solid',
    base: '#fcf9f4', mark: '#ece4d8', mark2: '#ece4d8', white: '#fcf9f4',
    eye: '#7fb9ee', eye2: '#e9c35a', nose: '#f2a3ad',
  },
  {
    id: 'blue-gray', name: { en: 'Blue-gray', es: 'Gris azulado' }, pattern: 'solid',
    base: '#8b97a8', mark: '#76839a', mark2: '#76839a', white: '#b6bfcc',
    eye: '#e0a93e', eye2: '#e0a93e', nose: '#6f7889',
  },
  {
    id: 'siamese', name: { en: 'Siamese', es: 'Siamés' }, pattern: 'point',
    base: '#f3e8d8', mark: '#56402f', mark2: '#56402f', white: '#f9f2e6',
    eye: '#69aef0', eye2: '#69aef0', nose: '#4c3a30',
  },
  {
    id: 'flame-point', name: { en: 'Flame point', es: 'Flame point' }, pattern: 'point',
    base: '#fcf3e6', mark: '#ea995a', mark2: '#ea995a', white: '#fdf7ee',
    eye: '#7cb9f3', eye2: '#7cb9f3', nose: '#ee9f9c',
  },
  {
    id: 'black', name: { en: 'Black', es: 'Negro' }, pattern: 'solid',
    base: '#27262c', mark: '#1c1b20', mark2: '#1c1b20', white: '#3a3940',
    eye: '#f2c537', eye2: '#f2c537', nose: '#3d3539',
  },
  {
    id: 'gray-white', name: { en: 'Gray & white', es: 'Gris y blanco' }, pattern: 'bicolor',
    base: '#7e8088', mark: '#62646c', mark2: '#62646c', white: '#fbf8f2',
    eye: '#a3cf68', eye2: '#a3cf68', nose: '#ea9fa6', belly: true,
  },
  {
    id: 'orange-white', name: { en: 'Orange & white', es: 'Naranja y blanco' }, pattern: 'bicolor',
    base: '#ef9e55', mark: '#d4742f', mark2: '#d4742f', white: '#fbf8f2',
    eye: '#cacc57', eye2: '#cacc57', nose: '#ea8d8c', stripes: true, belly: true,
  },
  {
    id: 'tortoiseshell', name: { en: 'Tortoiseshell', es: 'Carey' }, pattern: 'tortie',
    base: '#302a28', mark: '#c86b2f', mark2: '#8e4b25', white: '#302a28',
    eye: '#e2aa3a', eye2: '#e2aa3a', nose: '#5a3f36',
  },
  {
    id: 'cream', name: { en: 'Cream', es: 'Crema' }, pattern: 'tabby',
    base: '#f4ddb9', mark: '#e3bd88', mark2: '#e3bd88', white: '#fbf1e1',
    eye: '#d6a43c', eye2: '#d6a43c', nose: '#eba5a2',
  },
  {
    id: 'silver-tabby', name: { en: 'Silver tabby', es: 'Atigrado plateado' }, pattern: 'tabby',
    base: '#c9ccd3', mark: '#3c3e47', mark2: '#3c3e47', white: '#eceef2',
    eye: '#7cc07a', eye2: '#7cc07a', nose: '#c98b90',
  },
  {
    id: 'spotted', name: { en: 'Spotted', es: 'Moteado' }, pattern: 'spotted',
    base: '#dba560', mark: '#5b3b22', mark2: '#5b3b22', white: '#f3dcb8',
    eye: '#a2c44c', eye2: '#a2c44c', nose: '#b9705f',
  },
];

export const DEFAULT_COAT_ID = 'orange-tabby';

export function coatById(id: string, custom: readonly Coat[] = []): Coat {
  return COATS.find((c) => c.id === id) ?? custom.find((c) => c.id === id) ?? COATS[1]!;
}

export function coatName(coat: Coat, lang: string): string {
  if ('custom' in coat.name) return coat.name.custom;
  return lang.startsWith('es') ? coat.name.es : coat.name.en;
}

/** Validate and normalise a coat that came from user settings. */
export function sanitizeCoat(raw: unknown): Coat | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const hex = (v: unknown, fb: string) =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : fb;
  const pattern = PATTERNS.includes(r.pattern as Pattern) ? (r.pattern as Pattern) : 'solid';
  const id = typeof r.id === 'string' && /^custom-[a-z0-9-]{1,40}$/.test(r.id) ? r.id : null;
  if (!id) return null;
  const nm = r.name as { custom?: unknown } | undefined;
  const custom = typeof nm?.custom === 'string' ? nm.custom.slice(0, 40) : 'My cat';
  const base = hex(r.base, '#f2a35c');
  return {
    id,
    name: { custom },
    pattern,
    base,
    mark: hex(r.mark, shade(base, -0.3)),
    mark2: hex(r.mark2, '#2f2c30'),
    white: hex(r.white, '#fbf8f2'),
    eye: hex(r.eye, '#a6d06a'),
    eye2: hex(r.eye2, hex(r.eye, '#a6d06a')),
    nose: hex(r.nose, '#e8939d'),
    stripes: r.stripes === true,
    belly: r.belly === true,
  };
}

// --- Gear: keyboard, mouse and desk mat colours ------------------------------

export interface Gear {
  id: string;
  name: { en: string; es: string } | { custom: string };
  case: string;
  keycap: string;
  mod: string;
  lit: string;
  mouse: string;
  mat: string;
  /** false hides the desk mat. */
  showMat: boolean;
}

export const GEARS: readonly Gear[] = [
  {
    id: 'cream', name: { en: 'Cream', es: 'Crema' },
    case: '#34313d', keycap: '#f8f3e8', mod: '#cfc8db', lit: '#ff7a59', mouse: '#f8f3e8', mat: '#9fc6e3', showMat: true,
  },
  {
    id: 'midnight', name: { en: 'Midnight', es: 'Medianoche' },
    case: '#1d2233', keycap: '#3a4260', mod: '#2b3149', lit: '#7cf0d0', mouse: '#3a4260', mat: '#2c3550', showMat: true,
  },
  {
    id: 'mint', name: { en: 'Mint', es: 'Menta' },
    case: '#e9f3ee', keycap: '#ffffff', mod: '#bfe5d3', lit: '#2fb68a', mouse: '#ffffff', mat: '#f4d9c6', showMat: true,
  },
  {
    id: 'sakura', name: { en: 'Sakura', es: 'Sakura' },
    case: '#f6d5de', keycap: '#fff7f9', mod: '#f2b6c6', lit: '#e2507a', mouse: '#fff7f9', mat: '#c9e4d6', showMat: true,
  },
  {
    id: 'retro', name: { en: 'Retro beige', es: 'Beige retro' },
    case: '#d8cfbd', keycap: '#efe8d8', mod: '#a39b8c', lit: '#e2683c', mouse: '#efe8d8', mat: '#5f7d6e', showMat: true,
  },
];

export const DEFAULT_GEAR_ID = 'cream';

export function gearById(id: string, custom: readonly Gear[] = []): Gear {
  return GEARS.find((g) => g.id === id) ?? custom.find((g) => g.id === id) ?? GEARS[0]!;
}

// --- colour helpers ----------------------------------------------------------

export function parseHex(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

/** Lighten (amount > 0) or darken (amount < 0) towards white or a warm ink. */
export function shade(hex: string, amount: number): string {
  return amount >= 0 ? mix(hex, '#ffffff', amount) : mix(hex, '#24180f', -amount);
}

export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Outline colour for a fur colour: dark ink, a little warmer on light coats. */
export function outlineFor(hex: string): string {
  return luminance(hex) < 0.06 ? '#121117' : shade(hex, -0.72);
}
