# Architecture

Keymew is a small desktop app: one transparent window with a cat in it, one settings window, a tray icon and
global keyboard/mouse hooks. This document explains the choices and how the pieces fit.

## Choice of framework

| Option | Global input | Transparent on-top window | Memory | Shares code with the web demo | Verdict |
|---|---|---|---|---|---|
| Native per OS (Win32 + AppKit + GTK) | ✅ direct | ✅ | lowest | ❌ three renderers | Too much duplicated drawing code for one maintainer. |
| Electron | needs a native module (uiohook) | ✅ | ~150–250 MB, ships Chromium (~90 MB download) | ✅ | Heavy for a desktop pet. |
| **Tauri 2 (Rust + system webview)** | ✅ our own Rust hooks | ✅ (macOS uses the documented private API) | ~160 MB private incl. WebView2 helpers on Windows; 6 MB for the app process itself; ~10 MB download | ✅ the same TypeScript renderer | **Chosen.** |
| Flutter desktop | plugin needed per OS | partial (transparency is awkward on Linux) | medium | ❌ | Weak transparency story. |

Deciding factors: (1) the website demo and the app must draw the same cat, so a web renderer shared by both
avoids two implementations drifting apart; (2) global input must be native anyway, and Rust gives safe, small
hooks per OS with no extra runtime; (3) Tauri uses the OS's own web engine (WebView2, WKWebView, WebKitGTK),
so the download stays around 10 MB; (4) no runtime network dependency: Tauri needs none, and the desktop builds
compile no HTTP client (checked per target by `scripts/privacy-check.mjs --cargo`).

## Layout

```
packages/cat/        Shared renderer (TypeScript, no dependencies)
  src/layout.json      65 % keyboard: physical key positions and which paw presses them
  src/keys.ts          key lookup, static legends (US/ES/FR/DE), hand assignment
  src/brain.ts         state machine: input + time → Pose (pure, unit-tested)
  src/rig.ts           reference 3D renderer plus SVG drawing and interaction layer
  src/cat.ts           controller: frame loop, pats, chips, hearts, hit-testing
  src/coats.ts         coats and keyboard themes as data
  src/styles.ts        reference 3D default and SVG styles (Soft, Flat, Sketch, Sticker)
app/                 Desktop app (Tauri 2)
  index.html, src/cat-window.ts     the cat window
  settings.html, src/settings.ts    the settings window
  src-tauri/src/lib.rs              windows, tray, menus, shortcuts, commands, settings side effects
  src-tauri/src/settings.rs         JSON settings file (preferences only)
  src-tauri/src/input/mod.rs        the hub: pure state machine between hooks and the window
  src-tauri/src/input/keymap.rs     native key numbers → W3C KeyboardEvent.code
  src-tauri/src/input/windows.rs    WH_KEYBOARD_LL / WH_MOUSE_LL + UI Automation password watch
  src-tauri/src/input/macos.rs      listen-only CGEventTap + Secure Event Input watch
  src-tauri/src/input/linux.rs      XInput2 raw events (X11) or evdev (Wayland, opt-in)
site/                Static website (Vite), generated in EN/ES by build-pages.mjs
scripts/             privacy check, network audits, release packaging, live Windows test
```

## Input pipeline

```
native hook ──Raw──▶ channel ──▶ Hub (pure) ──Out[]──▶ Tauri event "km-input" ──▶ cat window ──▶ Cat ──▶ rig
   (OS thread)                    (hub thread)                                     (webview)
```

- **Hooks** run on their own threads and do the minimum: translate the native key number to a W3C `code`
  (a key position such as `KeyA`), or report a button, wheel direction or pointer position, and push it into a
  channel. They never translate keys into characters.
- **Hub** (`input/mod.rs`): keeps the set of keys currently held (to drop auto-repeat and match releases),
  assigns the paw from `layout.json`, withholds the key code when privacy mode or a password field is active,
  converts the pointer to window-relative logical pixels and caps pointer updates at 60 per second near the
  window or 10 per second when far away. Far pointer updates are delayed, not discarded. A watchdog releases keys
  whose release was lost (lock screen, elevated window) by asking the OS whether they are still down.
- **Cat window**: forwards events to the shared `Cat`. Pointer positions also drive per-pixel click-through:
  when the pointer is over a transparent part of the window, the window ignores the mouse.

## Animation

`CatBrain` is a time-driven state machine (`active → idle → daydream → drowsy → asleep → waking`, with pats as
an overlay). Every frame it computes a `Pose`: paw positions and pressure, gaze, pupils, eyelids (and their
"happy" curve), ears, mouth, body breathing and stretch, tail sway/rest/curl, mouse offset and buttons, Zs, thought
bubble, lit keys and padlock. Values are eased with exponential smoothing, so animations never conflict: there is
one target per part, chosen by priority (sleep > held key > privacy home key > mouse > hover > rest).

The eyes keep tracking the most recent pointer position, including while idle or daydreaming. The frame loop
draws at 60 fps while you type or move the pointer. In calm states (idle, daydream, asleep) the
cat moves in short bursts (a breath, a tail swish, a trail of Zs) plus blinks, ear twitches and glances; between
them the brain reports `isSettled()` and the loop draws nothing at all, sleeping until `nextEventAt()`. Bursts
run at 10 fps; typing draws at 40 fps and pointer-only motion at 24 fps, and values are written at sub-pixel
precision so invisible changes cause no repaint. The hub sends pointer positions at 60 Hz near the cat's window
and 10 Hz when far away. Drawing stops entirely when the window or tab is hidden, and the rig only writes SVG attributes
whose values changed. Measured on Windows 11: 4.7 % of one core at true idle; 0.6 % with drawing stopped.

### Art styles

The default 3D style loads the same local cat renderer and Three.js runtime used by the local website; the
existing CatBrain continues to provide physical-key and mouse-button input states. Soft, Flat, Sketch and
Sticker remain SVG alternatives and the SVG layer continues to provide pointer hit-testing and a WebGL fallback.

## Settings and persistence

A single JSON file in the OS configuration folder holds preferences (coat, custom coats, keyboard colours, size,
opacity, position, switches). It is written atomically, 400 ms after the last change. Unknown fields are ignored and
out-of-range values clamped, so a damaged file falls back to defaults.

## Platform notes

| | Windows | macOS | Linux X11 | Linux Wayland |
|---|---|---|---|---|
| Keyboard | `WH_KEYBOARD_LL` (scan codes) | listen-only `CGEventTap` (virtual key codes), needs Input Monitoring | XInput2 raw events | evdev if the user is in `input`; otherwise XWayland apps only |
| Mouse | `WH_MOUSE_LL` | same tap | XI2 raw + `XQueryPointer` | evdev relative motion; eyes follow motion direction |
| Password fields | UI Automation `IsPassword` | Secure Event Input (OS blocks taps) | not detectable | not detectable |
| Window | WebView2, `WS_EX_NOACTIVATE` (not focusable) | WKWebView, accessory app (no Dock icon) | WebKitGTK, forced to the X11 backend so it can be placed and kept on top | via XWayland |
| Not seen | elevated windows, secure desktop | secure input | — | native Wayland apps without `input` group |

## Building

See [CONTRIBUTING.md](../CONTRIBUTING.md). Releases are built by `.github/workflows/release.yml` on GitHub-hosted
runners: Windows (NSIS installer + portable exe), macOS (universal DMG, ad-hoc signed), Linux x86-64 and ARM64
(AppImage, deb, rpm).
