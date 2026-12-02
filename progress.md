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

### Next
- Create the public repository, push, enable Pages, tag v0.1.0, verify release assets and the live site.
- Windows installer screenshots for the install guide.
- Portfolios: elPagès hub (`elpages-hub`, Firebase) and personal portfolio (`victor-asenjo.github.io`).

### Open / limits
- macOS: compiled in CI only; needs real hardware testing.
- Linux: CI-tested (Xvfb + strace); needs a physical desktop test, Wayland especially.
- Multi-monitor: logic in place, only a single-monitor machine was available.
