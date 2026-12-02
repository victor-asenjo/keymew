# Contributing to Keymew

Thanks for helping the cat. Bug reports, coats, translations and code are all welcome.

## Ground rules

- **Privacy first.** Keymew must never gain network code, telemetry, accounts, logging of input, or any way to
  turn key presses into text. `npm run privacy-check` enforces the obvious cases and CI runs it on every push. If a
  feature needs any of these, it doesn't belong in Keymew.
- **Original artwork only.** Everything is drawn in code (`packages/cat/src/rig.ts`). Don't add images, models or
  designs copied from other products.
- **Small and calm.** The cat should cost almost nothing while idle. Measure before and after anything that runs
  every frame.

## Setup

1. Node.js 20.19 or newer (24 recommended) and npm.
2. For the desktop app: Rust (stable) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for
   your OS. On Debian/Ubuntu:
   `sudo apt install libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev`.
3. `npm ci`

## Everyday commands

| Command | What it does |
|---|---|
| `npm test` | Renderer tests (brain, keys, privacy) with vitest |
| `npm run typecheck` | TypeScript for the renderer, app and site |
| `npm run privacy-check` | Static privacy checks (add `node scripts/privacy-check.mjs --cargo` to inspect compiled crates) |
| `npm run site:dev` | Website at http://localhost:5181; `site/dev/preview.html` shows every pose and coat |
| `npm run app:dev` | Desktop app with hot reload |
| `cargo test --manifest-path app/src-tauri/Cargo.toml` | Rust tests (keymap, hub, settings) |
| `xvfb-run -a cargo test --manifest-path app/src-tauri/Cargo.toml -- --ignored` | X11 backend against a real X server (Linux) |
| `npm run app:build` | Installers for your OS |

## Where things live

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). In short: drawing and behaviour in `packages/cat`, the desktop
shell in `app/`, OS hooks in `app/src-tauri/src/input/`, the website in `site/` (pages are generated from
`site/copy.mjs`).

## Adding a coat

Add an entry to `COATS` in `packages/cat/src/coats.ts` (pattern + colours, English and Spanish names). If it needs a
new pattern, add it to `Pattern`/`PATTERNS` and draw it in `buildHeadPattern`, `buildBodyPattern`, `armOverlay` and
`tailOverlayStyle` in `rig.ts`. Check it in `site/dev/preview.html?coat=<id>`.

## Translations

Website copy lives in `site/copy.mjs`; the settings window in `app/src/i18n.ts`; tray menu strings in
`app/src-tauri/src/lib.rs` (`fn t`). Keep every language complete.

## Pull requests

- One topic per pull request, with tests for behaviour changes.
- Describe how you tested it, and on which OS.
- By contributing you agree your work is released under the MIT licence.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).
