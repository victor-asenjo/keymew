# Implementation plan

The plan Keymew 0.1 was built from, in order. Live status is tracked in `progress.md` and
`implementation-status.json` at the repository root.

| Phase | Work | Output |
|---|---|---|
| 1. Discovery | Study the reference's text, download page and live demo (Playwright); inspect the GitHub account, portfolios and tooling; choose the architecture. | `docs/REFERENCE_SPECIFICATION.md`, `docs/ARCHITECTURE.md`, `docs/PRIVACY_ARCHITECTURE.md`, this plan |
| 2. Visual design | Original cat drawn in code (SVG rig), 15 coats, keyboard/mouse/mat themes, every state (type, mouse, pat, daydream, drowsy, sleep, wake); a dev preview page that renders all of them; the app icon from the same rig. | `packages/cat`, `site/dev/preview.html`, `assets/` |
| 3. Behaviour | Pure state machine with tests: paw assignment, simultaneous keys, mouse paw, gaze, pupils, idle timings, pats, privacy retention. | `packages/cat/src/brain.ts`, `packages/cat/test/` |
| 4. Desktop app | Tauri 2 shell: transparent non-focusable window, tray and context menus, global shortcuts, settings file, autostart, single instance; Rust input hub and per-OS hooks; password-field detection; settings window. | `app/` |
| 5. Website | Generated EN/ES pages: hero with live demo, features, coats, privacy, download, FAQ; install guide; privacy statement; strict CSP. | `site/` |
| 6. Quality | Unit tests (TS + Rust), X11 integration test on Xvfb, privacy check, network audits (Windows live test, Linux strace), resource measurements, accessibility and responsive checks. | CI, `scripts/`, `docs/NETWORK_AUDIT.md` |
| 7. Distribution | Public repository, CI, release workflow (Windows NSIS + portable, macOS universal DMG, Linux AppImage/deb/rpm x64 + ARM64), SHA-256 sums, GitHub Pages site. | GitHub Releases, Pages |
| 8. Portfolios | Add Keymew to the elPagès apps hub and to the personal portfolio, build, test, deploy, verify live. | external repositories |
| 9. Verification | Compare against the reference specification with screenshots and interaction tests; fix gaps. | updated spec statuses |

## Known follow-ups

- Event-driven idle frames (draw only during blinks, ear twitches and tail bursts) to bring idle CPU closer to zero.
- macOS and physical Linux desktop testing on real hardware.
- Optional AT-SPI password-field detection on Linux.
- Code signing through a free open-source programme (for example SignPath Foundation) if accepted.
