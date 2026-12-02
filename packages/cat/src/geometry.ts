// Scene geometry in SVG viewBox units. The whole scene is 400 x 340.
// The cat sits behind a small 65% keyboard; its mouse sits on the side of the
// user's mouse hand. The keyboard is drawn readable from the viewer's side, so a
// key on the left of your keyboard is pressed by the paw on the left of the screen.

export const VIEW = { w: 400, h: 340 } as const;
export const CX = 200;

export const HEAD = { x: 200, y: 124, rx: 84, ry: 66 } as const;

export const KB = { x0: 94.4, y0: 257, unit: 13.2, rowH: 11.4, cols: 16, rows: 5 } as const;
export const KB_CASE = {
  x: KB.x0 - 7,
  y: KB.y0 - 7,
  w: KB.cols * KB.unit + 14,
  h: KB.rows * KB.rowH + 13,
  lip: 5,
} as const;

export const MAT = { x: 16, y: 240, w: 368, h: 92, r: 22 } as const;

export const MOUSE_AT = {
  right: { x: 350, y: 290 },
  left: { x: 50, y: 290 },
} as const;

// Shoulders sit just behind the chin, so the arm tops are hidden by the head.
export const SHOULDER = {
  L: { x: 164, y: 184 },
  R: { x: 236, y: 184 },
} as const;

/** Where paws rest when idle: on the far edge of the keyboard. */
export const PAW_REST = {
  L: { x: 170, y: 251 },
  R: { x: 230, y: 251 },
} as const;

/** Paws tucked together under the chin while asleep. */
export const PAW_SLEEP = {
  L: { x: 184, y: 249 },
  R: { x: 216, y: 249 },
} as const;

export const ARM_WIDTH = 21;
export const PAW = { rx: 15, ry: 10.5 } as const;
