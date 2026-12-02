# Changelog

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
