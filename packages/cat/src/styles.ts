// The reference 3D renderer is the default; the four SVG styles remain available.
import { mix, type Coat, type Gear } from './coats';

export type ArtStyleId = '3d' | 'soft' | 'flat' | 'sketch' | 'sticker';

export interface ArtStyle {
  id: ArtStyleId;
  name: { en: string; es: string };
  /** Outline width in scene units. */
  outline: number;
  /** Uniform ink colour for outlines; null = derived from each fur colour. */
  ink: string | null;
  /** Outline darkness relative to the fur when there is no ink (-0.72 = dark ink-like, -0.16 = gentle tonal edge). */
  edge: number;
  /** Soft gradient highlights and rim shadows (volume). */
  shading: boolean;
  /** Soft contact shadow under the chin. */
  chinShadow: boolean;
  /** Pencil hatching in the shadow areas. */
  hatch: boolean;
  /** 'big': irises, pupils and catch-lights; 'bead': small shiny dots. */
  eyes: 'big' | 'bead';
  /** White die-cut border with a soft drop shadow around the whole scene. */
  sticker: boolean;
  /** Cheek blush strength multiplier. */
  blush: number;
  /** Colour transform applied to fur and gear colours. */
  tone: (hex: string) => string;
}

const same = (h: string) => h;

export const STYLES: readonly ArtStyle[] = [
  {
    id: '3d', name: { en: 'Minimalist', es: 'Minimalista' },
    outline: 3.2, ink: null, edge: -0.72, shading: true, chinShadow: true, hatch: false, eyes: 'big', sticker: false,
    blush: 1, tone: same,
  },
  {
    id: 'soft', name: { en: 'Soft', es: 'Suave' },
    outline: 3.2, ink: null, edge: -0.72, shading: true, chinShadow: true, hatch: false, eyes: 'big', sticker: false,
    blush: 1, tone: same,
  },
  {
    id: 'flat', name: { en: 'Flat', es: 'Plano' },
    outline: 1.4, ink: null, edge: -0.16, shading: false, chinShadow: false, hatch: false, eyes: 'bead', sticker: false,
    blush: 1.25, tone: same,
  },
  {
    id: 'sketch', name: { en: 'Sketch', es: 'Boceto' },
    outline: 2.4, ink: '#2a2531', edge: -0.72, shading: false, chinShadow: false, hatch: true, eyes: 'big', sticker: false,
    blush: 0.75, tone: (h) => mix(h, '#fffaf1', 0.18),
  },
  {
    id: 'sticker', name: { en: 'Sticker', es: 'Pegatina' },
    outline: 3.6, ink: null, edge: -0.72, shading: true, chinShadow: true, hatch: false, eyes: 'big', sticker: true,
    blush: 1, tone: same,
  },
];

export const DEFAULT_STYLE_ID: ArtStyleId = '3d';

export function styleById(id: string): ArtStyle {
  return STYLES.find((s) => s.id === id) ?? STYLES[0]!;
}

export function styleName(s: ArtStyle, lang: string): string {
  return lang.startsWith('es') ? s.name.es : s.name.en;
}

export function toneCoat(c: Coat, s: ArtStyle): Coat {
  if (s.tone === same) return c;
  return { ...c, base: s.tone(c.base), mark: s.tone(c.mark), mark2: s.tone(c.mark2), white: s.tone(c.white), nose: s.tone(c.nose) };
}

export function toneGear(g: Gear, s: ArtStyle): Gear {
  if (s.tone === same) return g;
  return { ...g, case: s.tone(g.case), keycap: s.tone(g.keycap), mod: s.tone(g.mod), mouse: s.tone(g.mouse), mat: s.tone(g.mat) };
}
