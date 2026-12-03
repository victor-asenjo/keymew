# Progress

Working log for Keymew 0.1. Machine-readable status: `implementation-status.json`.

## 2026-12-02

### Done
- Studied the reference (site text, download page, live demo via Playwright). Wrote `docs/REFERENCE_SPECIFICATION.md`.
  Decision: reproduce the behaviour, not the reference's character art or site design (its download page forbids
  look-alikes; a knock-off isn't the goal).
- Architecture: Tauri 2 + shared TypeScript/SVG renderer + own per-OS Rust hooks (`docs/ARCHITECTURE.md`).
- Renderer (`packages/cat`): original cat, 15 coats, 5 gear themes, all states. 30 vitest tests.
- Desktop app (`app/`): transparent non-focusable cat window, tray + context menu, shortcuts, settings window
  (EN/ES), settings file, autostart, single instance; input hub + Windows/macOS/Linux backends; password-field
  detection (Windows UIA, macOS Secure Event Input). 20 Rust tests (+1 X11 integration test for CI).
- Windows live test (debug build): global keys reach the cat (both Shifts → both paws, F13 → stand-in key),
  0 TCP/UDP endpoints, 5.8 MB app process + ≈160 MB WebView2, idle CPU 11.9 % of one core at 20 fps (then
  lowered to 12 fps). Found and fixed: the cat window could take focus, which also stopped injected key events
  from reaching the hook; now `focusable(false)`.
- Website (`site/`): EN/ES home with live demo, install guide, privacy statement; CSP `connect-src 'none'`;
  tested at 1280 px and 390 px.
- Privacy tooling: `scripts/privacy-check.mjs` (+ `--cargo`), Linux strace audit, Windows live test.
- CI, release and Pages workflows; docs (architecture, privacy, network audit, troubleshooting, plan).

### Later on 2026-12-02
- Added four original art styles (Soft, Flat, Sketch, Sticker) to the rig, the app settings and the website demo.
- Detail fixes: shoulders hidden behind the chin, eyes fully open while awake (no eyelid sliver), calico and tortie
  arm patches start at the shoulder (no bracelet bands), Flat style without the chin smudge, lighter Sketch wash.
- Logic fixes: secure mode is released when password detection is switched off inside a password field (Rust test);
  'Nap now' works with the sleep timer off; the frame-rate boost no longer fakes the state.
- Event-driven idle: 33 % → 4.7 % of one core at true idle on Windows.
- CI: the Linux network audit hung (leftover processes held the step's pipe); fixed, with job timeouts.

### Distribution (2026-12-02 evening)
- v0.1.0 released by CI: Windows NSIS installer (1.8 MB) + portable exe (6.7 MB), macOS universal DMG (5.1 MB),
  Linux AppImage/deb/rpm for x86-64 and ARM64, SHA256SUMS.txt. All ten stable download links return 200; the
  portable exe was downloaded, checksum-verified and live-tested (0 TCP/UDP).
- 0.1.1: draw only on change, adaptive pointer rate (60 Hz near the cat, 10 Hz far), pointer-only motion at 24 fps.
  Windows 11: mouse moving far away 60.9 % -> 25.7 % of one core; true idle 4.4 % (0.55 % of all cores).
- 0.2.0: Minimalist (Three.js) style as default, with petting and visible clicks; the cat faces and mirrors the
  user (keyboard and mouse turned 180°); SVG styles redrawn to the same layout; new icon, site look and preview image.
- 0.2.1: Minimalist hearts/chips/Zs in its own flat style, gear colours on its keyboard; SVG styles get the pear
  body, long front legs, a typing lean and a Minimalist-like keyboard.
- Linux CI network audit passes (strace: only AF_UNIX sockets); X11 input test passes on Xvfb.
- Website live at https://victor-asenjo.github.io/keymew/ (EN/ES, demo with styles, guide with real settings shots).
- elPagès hub: "Desktop apps" section with Keymew, deployed. Incident: my first deploy came from a local clone five
  commits behind GitHub and briefly removed the Search Console tag, the farm and Vela; I redeployed GitHub's state
  within minutes, rebased, and deployed the merged result (all four present, verified live).
- Portfolio: new Desktop section with Keymew, deployed through its own workflow (dispatched: GitHub was not starting
  workflows on push events that evening; no force-push used).

### Next
- Test macOS (Input Monitoring flow, Secure Event Input) and a physical Linux desktop (X11 and Wayland) on real hardware.
- Windows installer and SmartScreen screenshots for the guide (needs a clean machine or VM).
- Optional: AT-SPI password detection on Linux; free code signing (SignPath Foundation) if accepted.

### Open / limits
- macOS: compiled in CI only; needs real hardware testing.
- Linux: CI-tested (Xvfb + strace); needs a physical desktop test, Wayland especially.
- Multi-monitor: logic in place, only a single-monitor machine was available.
- 0.2.2: all styles on the 3D renderer as shader looks; Flat removed; website style picker fixed; app-icon.png rebuilt.
- 0.2.3: Sketch removed (too close to Soft); styles are Minimalist, Soft and Sticker.
- 0.2.4: coat swatches redrawn as the flat Minimalist face; old mark assets removed; site body font Figtree.
- 0.2.5: drag keeps the window clickable until mouse-up; settings renders before input_status and shows start-up errors.
- 0.2.6: sync window-creating commands deadlocked Windows (blank settings, no drag); now async. Settings background matches the site; Fredoka bundled.
- 0.2.7: optional live WPM badge (press times only, 10 s window, nothing stored).
- 0.2.8: White preset gets odd eyes; Orange & white preset gets its eye colour and stripes, matching portraits and the editor.
- 0.2.9: vendor presets orange-white/gray-white need pattern "bicolor" or the white blaze isn't painted; custom bicolor passed pattern "".
- 0.2.10: bicolor paints only a triangular face blaze (head canvas is the 2nd one); body stays plain fur.
- 0.2.11: reverted 0.2.10 blaze (owner preferred 0.2.9); bicolor whiskers use the line colour for contrast.
- 0.2.12: bicolor belly ellipse shrunk to a chest bib.
- 0.2.13: Socks pattern (custom coats): plain body, white paws.
- 0.2.14: owner prefers the 0.2.11 belly (orange neck, white belly); bib reverted.
- 0.2.15: bicolor belly ellipse centre 0.44, ry 0.2: orange neck and bottom (owner's pick).
- 0.2.16: bicolor belly patch has no blur (face blaze keeps its soft edge).
- 0.2.17: bicolor body has no white patch; belly = fur like the legs (owner's final pick), face keeps 0.2.9 blaze.
- 0.2.18: custom-coat White belly toggle (Minimalist renderer only).
- 0.2.19: orange-white and gray-white presets get the belly.
