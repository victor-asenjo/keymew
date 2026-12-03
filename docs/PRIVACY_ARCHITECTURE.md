# Privacy architecture

Keymew watches your keyboard and mouse so a cartoon cat can copy you. That is sensitive by nature, so privacy is
built into the structure of the code, not added as a promise. This document says exactly what is read, how far it
travels, and how each claim is checked.

## Rules

1. **Positions, not text.** The app only ever handles physical key positions (W3C `KeyboardEvent.code`, such as
   `KeyA`). No code path asks the OS which character a key produces (`ToUnicode`, `UCKeyTranslate`,
   `XLookupString`…), so the app cannot know what text you are typing, in any layout or language.
2. **Only while held.** A key exists in memory from key-down to key-up, nowhere else. There is no buffer, history,
   log or counter of keys.
3. **No network.** The desktop app contains no networking code and compiles no HTTP client. It has no updater,
   activation, telemetry, crash reporting, remote configuration or remote content.
4. **Nothing written but preferences.** The only file the app writes is its settings file, which has no input
   fields.
5. **Withhold by default when in doubt.** Privacy mode and password fields stop key identities at the earliest
   point (the Rust hub), not only in the drawing code.

## Data flow

| Stage | Holds | For how long | Leaves the machine? |
|---|---|---|---|
| OS hook callback (`input/windows.rs`, `macos.rs`, `linux.rs`) | one event: key position + up/down, a mouse button, wheel direction, or pointer x/y | the duration of the callback | No |
| Channel → hub thread | the same event | microseconds | No |
| Hub (`input/mod.rs`) | the set of keys currently held (to ignore auto-repeat and match releases) | until each key is released, or the watchdog finds it released | No |
| Tauri event to the cat window (in-process IPC) | `{key position or null, paw, up/down}`, button, wheel sign, pointer relative to the window | delivered and dropped | No |
| Renderer (`packages/cat/src/brain.ts`) | held keys; the last key's position for a 0.65 s hover; the gaze target for 1 s; only the latest pointer position, replaced by the next | as stated | No |
| Key-name chip (SVG `<text>`) | the key's legend | 0.7 s, then the text node is emptied | No |
| Settings file | preferences only | until you change or delete it | No |

## Privacy mode

Toggled by Ctrl+Alt+P (⌘⌥P), the tray menu or settings. When on, the hub sends `{c: null, h: "L"|"R"|"T"}`: the
cat window never receives which key was pressed. The renderer also refuses to store codes while the mode is on
(defence in depth), clears any held keys and chips, and draws a padlock on the keyboard. The paws still tap the
home row so the cat keeps typing along.

## Password fields

| Platform | Mechanism | Guarantee |
|---|---|---|
| Windows | A WinEvent focus hook asks UI Automation whether the focused element is a password field (`IsPassword`). While it is, the hub withholds key identities (like privacy mode). | Best effort. Works for standard Win32, WPF, UWP and browser password inputs that expose UI Automation. Using UI Automation can make some apps (for example Chromium-based browsers) turn on their accessibility tree, which costs them some memory; the switch "Hide keys in password fields" turns the watcher off. |
| macOS | Password fields turn on Secure Event Input; macOS then stops delivering key events to every event tap, Keymew's included. Keymew polls `IsSecureEventInputEnabled()` to show the padlock. | Enforced by the OS. |
| Linux | No reliable, permission-free way to detect password fields exists (AT-SPI would require enabling accessibility and still misses many toolkits). | None. Therefore **key names are off by default on Linux**, and the docs recommend privacy mode before typing passwords or sharing the screen. Note that even without names, lit keys show positions; privacy mode hides those too. |

## Pointer

The pointer position is used to aim the eyes (if "Eyes follow the pointer" is on) and to make clicks pass
through the transparent parts of the cat's window. Updates are capped at 60 per second near the cat and 10 per
second when far away; only the latest position is kept in memory until replaced or the app closes. With eye-follow
off, the renderer receives positions only to compute motion and click-through, and does not aim the eyes.

## What is enforced automatically

| Check | Where |
|---|---|
| Hub forwards physical keys with their paw, ignores repeats, keeps nothing after release | `cargo test` (`input::tests`) |
| Privacy mode: no key name leaves the hub (serialised output inspected) | `cargo test` (`privacy_mode_withholds_key_identity`) |
| Turning privacy on clears held keys | `cargo test` + `vitest` |
| Password-field signal hides keys; switching detection off restores them | `cargo test` |
| Stuck keys are released by the watchdog | `cargo test` |
| Settings never contain input fields; damaged files fall back to defaults | `cargo test` (`settings::tests`) |
| Renderer forgets keys, glows, hover positions and gaze targets; keeps only the latest pointer position | `vitest` (`packages/cat/test/privacy.test.ts`) |
| Key-name chip text is removed from the DOM after its animation | `vitest` |
| Every native key code maps to a known position, consistently across Windows, macOS and Linux | `cargo test` (`keymap::tests`) |
| No `fetch`/XHR/WebSocket/EventSource/beacon/remote URLs in runtime code; no sockets, HTTP clients, key-to-text translation or unexpected logging in Rust; no analytics/updater dependencies; strict CSP; no network/shell/fs capabilities | `npm run privacy-check` (CI) |
| No HTTP client crate is compiled for any desktop target | `node scripts/privacy-check.mjs --cargo` (CI) |
| The running app opens no IPv4/IPv6 socket while typing and clicking | `scripts/linux-network-audit.sh` under `strace` (CI); `scripts/windows-live-test.ps1` (manual) |
| X11 backend reports physical keys and buttons from a real X server | `cargo test -- --ignored` under Xvfb (CI) |

Results of the manual audits are recorded in [NETWORK_AUDIT.md](NETWORK_AUDIT.md).

## The operating system's web engine

The app draws with the OS web engine (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux). Keymew's
pages load only bundled files and their Content Security Policy allows connections only to Tauri's local IPC
channel. The engines themselves are OS components governed by your OS settings; on Windows, Tauri starts
WebView2 with SmartScreen disabled for the app's own content. The Windows audit observed no TCP or UDP
endpoints for any process in Keymew's process tree.

## The website

The live demo runs in your browser with the same renderer. The page's CSP includes `connect-src 'none'`: the
browser refuses any request a script tries to make. The site has no cookies, analytics or third-party resources;
fonts are bundled.

## Limits, stated plainly

- Anyone who can see your screen can see the cat. Lit keys and key names reveal which keys you press; use privacy
  mode before screen sharing or typing secrets (and on Linux, also for passwords).
- Keymew cannot protect against other software on your computer, and it does not need to be trusted with more
  than it can see: it never sees text.
- Linux evdev mode needs your account in the `input` group, which lets any program you run read input devices.
  It is optional and documented, not done by the installer.
