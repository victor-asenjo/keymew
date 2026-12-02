// Scene geometry in SVG viewBox units. The whole scene is 400 x 340.
// The cat sits upright behind a small, low 65% keyboard and faces the viewer, so
// a right-handed user's mouse appears on the left of the screen (the cat's right).
// The keyboard is drawn readable from the viewer's side, so a key on the left of
// your keyboard is pressed by the paw on the left of the screen.

export const VIEW = { w: 400, h: 340 } as const;
export const CX = 200;

/** Scale of the head artwork (drawn in head-local units around 0,0). */
export const HEAD_SCALE = 0.54;
export const HEAD = { x: 200, y: 110, rx: 84 * HEAD_SCALE, ry: 66 * HEAD_SCALE } as const;

export const KB = { x0: 112, y0: 258, unit: 11, rowH: 7.4, cols: 16, rows: 5 } as const;
export const KB_CASE = {
  x: KB.x0 - 6,
  y: KB.y0 - 5,
  w: KB.cols * KB.unit + 12,
  h: KB.rows * KB.rowH + 9,
  lip: 4,
} as const;

const KB_FAR_SCALE = 0.92;
const KB_NEAR_SCALE = 1.06;
const KB_DEPTH_SCALE = 1.08;

/** Project a point from the flat key layout onto the keyboard's shallow perspective. */
export function keyboardPoint(x: number, y: number): { x: number; y: number } {
  const depth = Math.max(0, Math.min(1, (y - KB_CASE.y) / KB_CASE.h));
  const scale = KB_FAR_SCALE + (KB_NEAR_SCALE - KB_FAR_SCALE) * depth;
  return {
    x: CX + (x - CX) * scale,
    y: KB_CASE.y + (y - KB_CASE.y) * KB_DEPTH_SCALE,
  };
}

/** Apply the same perspective to the keyboard's individual key rows. */
export function keyboardRowTransform(row: number): string {
  const y = KB.y0 + (row + 0.5) * KB.rowH;
  const depth = Math.max(0, Math.min(1, (y - KB_CASE.y) / KB_CASE.h));
  const scale = KB_FAR_SCALE + (KB_NEAR_SCALE - KB_FAR_SCALE) * depth;
  const tx = CX * (1 - scale);
  const ty = KB_CASE.y * (1 - KB_DEPTH_SCALE);
  return `matrix(${scale} 0 0 ${KB_DEPTH_SCALE} ${tx} ${ty})`;
}

/** Outline a keyboard case or its lower lip using the same projected corners as the keys. */
export function keyboardCasePath(offsetY = 0): string {
  const x1 = KB_CASE.x + KB_CASE.w;
  const y1 = KB_CASE.y + KB_CASE.h + offsetY;
  const corners = [
    keyboardPoint(KB_CASE.x, KB_CASE.y + offsetY),
    keyboardPoint(x1, KB_CASE.y + offsetY),
    keyboardPoint(x1, y1),
    keyboardPoint(KB_CASE.x, y1),
  ];
  return `M ${corners.map(({ x, y }) => `${x} ${y}`).join(' L ')} Z`;
}

export const MAT = { x: 16, y: 240, w: 368, h: 92, r: 22 } as const;

/** Mouse position by screen side. */
export const MOUSE_AT = {
  right: { x: 306, y: 263 },
  left: { x: 94, y: 263 },
} as const;

/** The cat faces the viewer: the user's mouse hand shows on the opposite side of the screen. */
export function mouseScreenSide(mouseSide: 'left' | 'right'): 'left' | 'right' {
  return mouseSide === 'right' ? 'left' : 'right';
}

// Shoulders sit just behind the chin, so the arm tops are hidden by the head.
export const SHOULDER = {
  L: { x: 190, y: 168 },
  R: { x: 210, y: 168 },
} as const;

/** Where paws rest when idle: side by side in front of the body, just behind the keyboard. */
export const PAW_REST = {
  L: { x: 190, y: 244 },
  R: { x: 210, y: 244 },
} as const;

/** Paws tucked together under the chin while asleep. */
export const PAW_SLEEP = {
  L: { x: 193, y: 245 },
  R: { x: 207, y: 245 },
} as const;

export const ARM_WIDTH = 17;
export const PAW = { rx: 9.5, ry: 6.5 } as const;

/** Hind feet, peeking out beside the sitting body. */
export const HIND_FEET = { L: { x: 168, y: 239 }, R: { x: 232, y: 239 }, rx: 10, ry: 6 } as const;
