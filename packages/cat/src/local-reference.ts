import type { Coat } from './coats';

export interface LocalReferenceRenderer {
  setInput(keys: Set<string>, buttons: Set<string>): void;
  setOptions(options: Record<string, unknown>): void;
  fastForwardToSleep(): void;
  mouseMoved?(): void;
  pointerMoved?(x: number, y: number): void;
  /** Start a pat at a point over the canvas (-1..1 on both axes); true if it hit the cat. */
  petAt?(x: number, y: number): boolean;
  releasePet?(): void;
  /** Whether a point (-1..1) is over the cat itself. */
  overHead?(x: number, y: number): boolean;
  /** Whether a point (-1..1) is over anything drawn (cat, keyboard or mouse). */
  overPet?(x: number, y: number): boolean;
  destroy(): void;
}

declare global {
  interface Window {
    createCat?: (
      host: HTMLElement,
      options?: Record<string, unknown>,
    ) => LocalReferenceRenderer | null;
  }
}

const COAT_PRESETS: Record<string, string> = {
  tuxedo: 'tuxedo',
  'orange-tabby': 'orange',
  'brown-tabby': 'tabby',
  calico: 'calico',
  white: 'white',
  'blue-gray': 'blue',
  siamese: 'siamese',
  'flame-point': 'flame-point',
  black: 'black-gold',
  'gray-white': 'gray-white',
  'orange-white': 'orange-white',
  tortoiseshell: 'tortie',
  cream: 'cream',
  'silver-tabby': 'silver',
};

function customCoat(coat: Coat) {
  const pattern = coat.pattern === 'tuxedo' || coat.pattern === 'bicolor'
    ? 'bicolor'
    : coat.pattern === 'socks'
      ? 'socks'
      : coat.pattern === 'tortie'
      ? 'calico'
      : coat.pattern;
  return {
    coat: 'custom',
    customCoat: {
      fur: coat.base,
      pattern,
      white: coat.white,
      stripe: coat.mark,
      spotA: coat.mark,
      spotB: coat.mark2,
      tail: coat.mark,
      eyeLeft: coat.eye,
      eyeRight: coat.eye2,
      inner: coat.nose,
      belly: coat.belly === true,
    },
  };
}

export function referenceCoatOptions(coat: Coat): Record<string, unknown> {
  const preset = COAT_PRESETS[coat.id];
  return preset ? { coat: preset } : customCoat(coat);
}
