# Changelog

## [0.2.22] - 2026-12-03

- Desktop pointer movement now drives the 3D cat's gaze and mouse animation across the screen.

## [0.2.21] - 2026-12-03

- Mouse movement and eye tracking now update at the same rate everywhere on screen.

## [0.2.20] - 2026-12-03

- Pointer tracking no longer drops small movements away from the cat, and its gaze keeps following the last pointer position while idle or daydreaming.

## [0.2.19] - 2026-12-03

- Orange & white and Gray & white cats have the white belly.

## [0.2.18] - 2026-12-03

- New "White belly" option in the coat editor: adds a white belly patch, closed at the bottom, to any custom coat.

## [0.2.17] - 2026-12-03

- Two-colour cats: the belly is the body colour, like the legs; the white stays on the face.

## [0.2.16] - 2026-12-03

- Two-colour cats: the white belly patch is solid, with a clean edge instead of a glow.

## [0.2.15] - 2026-12-03

- Two-colour cats: the white belly patch sits between a coloured neck and a coloured bottom, so the legs blend in.

## [0.2.14] - 2026-12-03

- Two-colour cats get their white belly back, with the coloured neck between it and the white face.

## [0.2.13] - 2026-12-03

- New "Socks" pattern in the coat editor: a plain coat with white paws only.

## [0.2.12] - 2026-12-03

- Two-colour cats wear a white chest bib instead of a full white belly, so the legs blend with the body.

## [0.2.11] - 2026-12-03

- Back to the 0.2.9 look for two-colour cats (white muzzle and belly), with dark whiskers so they stand out on
  the white face.

## [0.2.10] - 2026-12-03

- Two-colour cats (Orange & white, Gray & white, custom) have a triangular white blaze from between the eyes to
  the chin, like their portraits, so the white whiskers stand out on the coloured cheeks. The belly is now the
  body colour, so the legs blend in.

## [0.2.9] - 2026-12-03

- The Orange & white and Gray & white cats now show their white face and chest on screen, as in their portraits;
  Gray & white also gets its green eyes. Custom two-colour cats keep their white areas too.

## [0.2.8] - 2026-12-03

- The White cat now has its odd eyes (blue and gold) on screen, as in its portrait and the coat editor.
- The Orange & white cat now shows its yellow-green eyes and tabby stripes on screen, matching its portrait.

## [0.2.7] - 2026-12-03

- New optional setting, "Show typing speed" (off by default): a small words-per-minute badge above the cat while
  you type. It counts presses only, never which keys, over the last 10 seconds, and keeps nothing.

## [0.2.6] - 2026-12-03

- Fixed a freeze on Windows that left the settings window blank and stopped the cat from being dragged: the
  start-up command that opens the welcome window now runs off the main thread.
- Settings window uses the website's sunny yellow background, and its Fredoka font now ships with the app.
- Pale coats get a contrast edge in their portraits; the website marks your system's download card.

## [0.2.5] - 2026-12-02

- Dragging the cat no longer stops halfway: the window stays clickable until you let go of the mouse button.
- Settings window draws straight away instead of waiting for the input status, and shows an error instead of a
  blank page if something fails at start-up.

## [0.2.4] - 2026-12-02

- Coat portraits (the website coat cards, the app coat and style pickers) are drawn as the Minimalist face, with
  each coat's pattern. Removed the unused old assets/mark.png and assets/mark.svg.
- Website: body text uses Figtree (self-hosted, OFL) next to the Fredoka headings.

## [0.2.3] - 2026-12-02

- Removed the Sketch style, which looked like a less saturated Soft. A saved Sketch choice opens as Minimalist.

## [0.2.1] - 2026-12-02

- Minimalist: petting sends up flat pink hearts; key-name chips and sleeping Zs are styled to match and use your
  keyboard language; the daydream bubble shows too. Keyboard themes now recolour its keycaps, modifiers and accent
  keys, and a pressed key glows in the theme's colour.
- Soft, Flat, Sketch and Sticker: a rounder pear-shaped body, long front legs like the Minimalist cat's, and the
  body leans towards the typing paw (it stays upright while using the mouse).
- Their keyboard looks like the Minimalist one: flat keycaps with legend dots, accent keys, rounded case.

## [0.2.0] - 2026-12-02

- New default style, Minimalist: a soft 3D cat drawn with Three.js. Petting works on it (it squints and leans into
  your hand), and clicks show: its paw stays on the back of the mouse and the pressed button lights up while held.
  Its body stays upright and the arm reaches for the mouse.
- The cat now faces you and mirrors you: its keyboard is turned round (space bar nearest the cat), your left hand is
  its left paw on the right of the screen, and its mouse is turned so the buttons point towards you.
- Soft, Flat, Sketch and Sticker follow the same layout: a smaller cat sitting upright behind a low keyboard, no desk
  mat, hind feet beside the body, tapered front legs, and paws that rest in front of the keyboard.
- New app and website icon in the Minimalist style; new website look (sunny yellow, plain rows) and link preview.

## [0.1.1] - 2026-12-02

- Much lighter: the cat draws only when something on screen changes, pointer positions are sent at full rate only
  near the cat, and pointer-only motion animates at 24 fps. On Windows 11, CPU while moving the mouse fell from
  61 % to 26 % of one core, and at idle to 4.4 % of one core (0.55 % of the whole CPU).
- Fixed: the tail could get an invalid shape before the first idle burst; a held key no longer lets the cat fall
  asleep; switching off password detection inside a password field released correctly (from 0.1.0's fixes).

## [0.1.0] - 2026-12-02

First public release.

- A desktop cat that types along with you: each physical key goes to the right paw and lights up on its keyboard,
  with optional key names (US, Spanish, French and German legends).
- Holds its own mouse, mirrors your buttons and scroll wheel; left-handed mode.
- Eyes follow the pointer; pupils dilate when it comes close.
- Daydreams, gets drowsy, yawns, sleeps with its tail on the mat and floating Zs, wakes with a head shake.
- Head pats: squint, lean, purr, hearts.
- 15 coats plus a coat editor for your own named coats; keyboard, mouse and mat themes and custom colours.
- Four art styles: Soft, Flat, Sketch and Sticker.
- Event-driven idle: calm states move in short bursts and draw nothing in between (about 0.6 % CPU when idle).
- Settings: size, opacity, position (corners, next display), always on top, sleep timer, daydream, eye follow,
  key names, mouse hand, privacy mode (Ctrl+Alt+P), lock/click-through (Ctrl+Alt+L), green screen, start with the
  computer, language (English/Spanish), restore defaults.
- Privacy: no network code; keys kept only while held; privacy mode withholds key identities in the Rust core;
  password-field detection on Windows (UI Automation) and macOS (Secure Event Input).
- Windows installer and portable exe, macOS universal DMG, Linux AppImage/deb/rpm for x86-64 and ARM64.
