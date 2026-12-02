# Reference specification

Keymew is an independent, free and open-source desktop cat in the "typing cat" genre. Its behaviour was
specified by studying a paid commercial product of the same genre, **LittleOne (小只)**
(<https://xiaozhilittleone.com/>), on 2 December 2026. This document records what was observed, how Keymew
implements each behaviour, and where it deliberately differs.

## How the reference was studied

| Source | Method |
|---|---|
| Home page text, FAQ and support notes | Read in full (HTML fetched once, text extracted). |
| Download page text | Read in full. Installers are only available to paying customers, so the app itself was **not** run. |
| Live browser demo | Driven with Playwright (Microsoft Edge): key presses (single, both hands at once), pointer near and far, press-and-hold on the head, mouse wheel, coat buttons, and 90 s of idle time, with screenshots at each step. |

Keymew is an independent implementation: no code, artwork or assets from the reference are used.
The screenshots are working notes and are not part of this repository, because they show the reference's
artwork.

### What Keymew does not copy, and why

The reference's download page states that its look, animation and code are original and must not be copied or
used to make look-alikes, and its pages carry `noai` / `noimageai` robots tags. Independently of that notice,
copying a specific product's character design and site would be a knock-off, not a free alternative. So Keymew
reproduces the **experience and behaviour** (paws that follow your physical keys, the mouse paw, eyes that
follow the pointer, daydreaming, sleeping, waking, head pats, coats, settings and privacy features), while its
**cat, artwork, keyboard, colours, website design and copy are its own**:

- A chibi cat with a large round head, drawn as layered SVG with soft volume shading, outlined so it reads on any
  wallpaper.
- The keyboard is drawn readable from the viewer's side, so a key on the left of your keyboard is pressed by the
  paw on the left of the screen. The reference mirrors it.
- A desk mat, key-name "chips" that pop above the pressed key, a daydream thought bubble, floating hearts while
  patted, and a padlock on the keyboard in privacy mode.
- The website keeps the same simple shape (a split opener with the live cat, then plain rows), in its own sky-blue,
  navy and coral identity, with a bundled rounded typeface (Fredoka, OFL).

## Observed behaviour and Keymew's implementation

Status: ✅ implemented and tested · 🟡 implemented, partly verified (see notes) · ⏳ awaiting hardware testing · ➖ not applicable.

### Typing

| # | Reference (evidence) | Keymew | Status |
|---|---|---|---|
| T1 | "Every key is pressed with the correct paw, and the key lights up" (site text; demo: `A`→ one paw, `L` → the other). | Each physical key (`KeyboardEvent.code`) belongs to the paw a touch typist would use (`packages/cat/src/layout.json`). The paw moves onto that key on a 65 % keyboard and the key glows. | ✅ unit tests + live Windows test |
| T2 | Both hands at once (demo: `F`+`J` held → both paws down). | Each paw tracks its own held keys; simultaneous left and right keys press both paws. | ✅ |
| T3 | Key names shown near the paws (demo: small keycap badges `F`, `J`, `L`). | Optional key-name chips pop above the pressed key (`Show key names`). Static legend tables for US, Spanish, French and German keyboards, no OS character translation. | ✅ |
| T4 | Release returns the paw. | The paw lifts and hovers ~0.65 s, then rests on the keyboard edge. | ✅ |
| T5 | Keys outside the drawn keyboard (F-keys, numpad, media). | Mapped onto a stand-in key (for example F1 → the `1` key) so the right paw still moves. | ✅ |
| T6 | Space bar. | Thumb key: whichever paw is free, preferring the one not on the mouse. | ✅ |
| T7 | Auto-repeat while holding a key. | Ignored (one press = one tap). | ✅ |

### Mouse

| # | Reference | Keymew | Status |
|---|---|---|---|
| M1 | "Use the mouse and it holds its mouse" (site); demo: clicking makes the cat press its own mouse. | Mouse movement, clicks or scrolling put the mouse-hand paw on its own mouse until that paw is needed for typing. Button presses light the matching mouse button. | ✅ |
| M2 | "When you type with one hand and hold the mouse with the other, so does it." | Typing with the non-mouse hand leaves the mouse paw on the mouse. | ✅ |
| M3 | Eyes follow the pointer; "pupils grow round when the pointer comes close". | Gaze and a subtle head turn follow the pointer anywhere on screen; pupils dilate within ~230 scene units of the head. | ✅ |
| M4 | "Turn the scroll wheel and it flicks the wheel of its own little mouse." | The wheel's ridges roll in the scroll direction and the paw nudges forward. | ✅ |
| M5 | Left-handed use (not shown in the demo). | `Mouse hand: left` moves the cat's mouse to the left and uses the left paw. | ✅ |

### Idle, daydream, sleep, wake

| # | Reference | Keymew | Status |
|---|---|---|---|
| I1 | "Daydreams: leave it alone for a while and it sits straight and gazes ahead" (site; demo at 90 s: upright, looking ahead). | After 40 % of the sleep delay (minimum 8 s) it sits up a little taller, gazes ahead and slightly up, blinks slowly and shows a thought bubble. | ✅ |
| I2 | "After a quiet while it closes its eyes, lays its tail on the desk and floats a few Zs." | Drowsy phase (eyelids droop, head nods, one yawn), then asleep: eyes closed, head lowered onto its paws, tail laid along the mat, slow breathing, three Zs drifting up. | ✅ |
| I3 | "Touch the keyboard and it shakes its head awake." | Any input while asleep triggers a 0.8 s waking head shake and the eyes open; input while drowsy just opens the eyes. | ✅ |
| I4 | Time before sleeping (the reference's app setting values are not public). | Configurable: never, or 1–60 minutes (default 5). The website demo naps after 25 s, or at once with "Nap now". | ✅ |
| I5 | Exact reference timings (daydream onset, Zs path). | Not observable without waiting longer in the demo or running the paid app. Keymew's timings are its own. | ➖ uncertainty recorded |

### Pats

| # | Reference | Keymew | Status |
|---|---|---|---|
| P1 | "Press and hold its head and it squints and leans into your hand." | Press and hold anywhere on the head: happy squint (`^ ^`), ears go back, head pushes up and leans towards the pointer, a soft purr wobble, hearts rise. Moving while holding strokes it (the lean follows). Release returns smoothly. | ✅ |
| P2 | Patting a sleeping cat. | Wakes gently into the pat, without the startled head shake. | ✅ |

### Coats and colours

| # | Reference | Keymew | Status |
|---|---|---|---|
| C1 | 15 coats in the app, 14 in the demo: Tuxedo, Orange tabby, Brown tabby, Calico, Siamese, Flame point, Black, White, Blue-gray, Gray & white, Orange & white, Tortoiseshell, Cream, Silver. | 15 coats: the six named in the brief (Tuxedo, Orange tabby, Brown tabby, Calico, White, Blue-gray) plus Siamese, Flame point, Black, Gray & white, Orange & white, Tortoiseshell, Cream, Silver tabby and Spotted. Each is a real pattern (stripes, bib and socks, patches, points, mottling, spots), not a recolour. The White coat is odd-eyed. | ✅ |
| C2 | "Mix your own colours and save several under names of your own." | Coat editor: pattern + fur, markings, second patch, white parts, both eyes, nose, optional stripes; save, rename, update or delete as many named coats as you like. | ✅ |
| C3 | "The keyboard and mouse can change colour too." | Five keyboard/mouse/mat themes plus custom colours for keyboard, keys, side keys, pressed key, mouse and mat (mat can be hidden). | ✅ |
| C4 | Switching coats without restarting. | Instant, in the app and on the website. | ✅ |
| C5 | One art style. | Four art styles, Keymew's own addition: Soft, Flat, Sketch and Sticker, for every coat and state; chosen in Settings and in the website demo. | ✅ |

### Window and desktop behaviour

| # | Reference | Keymew | Status |
|---|---|---|---|
| W1 | Floats on top, see-through background. | Transparent, frameless, always-on-top (switchable), no taskbar entry, on all virtual desktops. | ✅ Windows · ⏳ macOS/Linux |
| W2 | Drag it around; position kept. | Drag by the body; position saved and restored, reset to the bottom-right corner if its display is gone. | ✅ Windows |
| W3 | "Mini size, adjustable opacity." | Size 50–250 % (anchored at the bottom centre), opacity 20–100 %. | ✅ |
| W4 | "A lock (Ctrl+Alt+L) that lets clicks pass through." | Same shortcut (⌘⌥L on Mac), tray item and setting. In addition, clicks on the see-through parts of the window always pass through. | ✅ Windows |
| W5 | "Works over games, and has a green screen for streaming." | Always-on-top window; green-screen background switch for OBS chroma key. | ✅ (fullscreen-exclusive games can hide any overlay) |
| W6 | "Right-click the cat for Settings and Quit"; tray / menu-bar icon. | Right-click menu and tray menu: Settings, Privacy mode, Lock, Hide/Show, Quit. | ✅ Windows |
| W7 | Clicking the cat does not get in the way. | The cat window can never take keyboard focus, so patting or dragging it never interrupts typing. | ✅ Windows |
| W8 | Multiple monitors, display scaling. | Per-monitor DPI aware; "Move to → next display"; positions validated against connected displays. | 🟡 single-monitor test machine |
| W9 | Start with the computer. | Optional (registry Run key, LaunchAgent, XDG autostart via `tauri-plugin-autostart`). | 🟡 |

### Privacy

| # | Reference | Keymew | Status |
|---|---|---|---|
| R1 | Key presses used only in memory to move the paw; nothing saved or logged. | Same, and verified by tests: the brain and the Rust hub forget a key on release; no history exists; settings contain no input data. | ✅ |
| R2 | Privacy Mode: only "left hand" or "right hand", shortcut Ctrl+Alt+P / ⌘⌥P. | Same shortcut. The Rust hub stops sending key identities at all; the renderer also discards them (defence in depth). A padlock appears on the keyboard. | ✅ |
| R3 | "Goes online only to activate, to check for updates and to confirm the activation." | **Keymew never goes online.** No activation, no updater, no network code; enforced by `scripts/privacy-check.mjs` and audited (`docs/NETWORK_AUDIT.md`). | ✅ |
| R4 | Password fields. | Windows: UI Automation `IsPassword` focus watch hides key names. macOS: Secure Event Input blocks key events from all apps; the cat shows the padlock. Linux: no reliable detection, so key names start off there. | ✅ Windows · ⏳ macOS |

### Platforms and distribution

| # | Reference | Keymew | Status |
|---|---|---|---|
| D1 | Windows 10/11 and macOS 10.15+; Linux not supported. | Windows 10/11 x64, macOS 10.15+ universal, Linux x86-64 and ARM64 (X11 fully; Wayland with documented limits). | ✅ Windows · ⏳ macOS · 🟡 Linux (CI tests on Xvfb) |
| D2 | Paid (US$2.99), one activation code per computer, account-gated downloads. | Free, no code, no account, public downloads on GitHub Releases. | ✅ |
| D3 | Unsigned Windows installer with SmartScreen warning; SHA-256 shown. | Same situation (no paid certificates), explained honestly; SHA256SUMS.txt in every release. | ✅ |

### Website

| # | Reference | Keymew | Status |
|---|---|---|---|
| S1 | Split opener: headline + lede + buttons on the left, live cat with "Type anything on this page" and coat buttons on the right. | Same structure, own design. Extra demo controls: Nap now, Privacy mode, Key names, Left-handed. | ✅ |
| S2 | Sections: What it does · Privacy · Questions · Support; footer with terms/privacy. | What it does · Pick one like yours · Privacy (reads / keeps / never) · Download · Questions; footer with GitHub, guide, privacy, docs, issues, licence. | ✅ |
| S3 | English + Chinese. | English + Spanish. | ✅ |
| S4 | Live demo processes input in the page. | Same, and the page's CSP (`connect-src 'none'`) makes any network request from scripts impossible. | ✅ |
| S5 | Responsive layout. | Tested at 1280 px and 390 px wide. | ✅ |
