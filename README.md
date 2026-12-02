<p align="center"><img src="assets/app-icon.png" width="128" height="128" alt="Keymew"></p>

<h1 align="center">Keymew</h1>

<p align="center"><strong>A little cat that types when you do.</strong><br>
Free · open source · private · Windows, macOS and Linux</p>

<p align="center">
  <a href="https://victor-asenjo.github.io/keymew/">Website and live demo</a> ·
  <a href="https://github.com/victor-asenjo/keymew/releases/latest">Download</a> ·
  <a href="https://victor-asenjo.github.io/keymew/download/">Install guide</a> ·
  <a href="docs/PRIVACY_ARCHITECTURE.md">Privacy</a>
</p>

Keymew is a small cartoon cat that lives on your desktop. Press a key and its paw presses the same key on its
own little keyboard. Use the mouse and it grabs its mouse. Leave it alone and it daydreams, then curls up for a
nap. Press and hold its head to give it a pat.

- **Types along.** Every key goes to the paw a touch typist would use, and that key lights up. Both hands, both paws.
- **Holds its mouse.** Clicks the same button, flicks the wheel when you scroll. Left-handed mode.
- **Watches your pointer.** Eyes follow it anywhere on screen; pupils go round when it comes close.
- **Daydreams, then naps.** Sits up gazing into space, yawns, lays its tail down, floats Zs, shakes itself awake.
- **Likes a pat.** Squints, leans into your hand, purrs.
- **Fifteen coats, five art styles.** The default 3D renderer uses the local cat reference; Soft, Flat, Sketch and Sticker remain available. Mix and name your own coats. Keyboard and mouse colours too.
- **Stays out of the way.** Resize, fade, lock so clicks pass through, green screen for streaming. Clicks on its see-through parts always reach the window below, and clicking it never steals keyboard focus.
- **Private by design.** No network code, no accounts, no analytics. It sees key *positions*, never text, and forgets each key when you let go. Privacy mode (Ctrl+Alt+P) hides key names; password fields hide them on Windows and macOS.

## Download

| System | File |
|---|---|
| Windows 10/11 (64-bit) | [Keymew-Windows-x64-Setup.exe](https://github.com/victor-asenjo/keymew/releases/latest/download/Keymew-Windows-x64-Setup.exe) · [portable](https://github.com/victor-asenjo/keymew/releases/latest/download/Keymew-Windows-x64-Portable.exe) |
| macOS 10.15+ (Apple silicon and Intel) | [Keymew-macOS-Universal.dmg](https://github.com/victor-asenjo/keymew/releases/latest/download/Keymew-macOS-Universal.dmg) |
| Linux x86-64 | [AppImage](https://github.com/victor-asenjo/keymew/releases/latest/download/Keymew-Linux-x86_64.AppImage) · [.deb](https://github.com/victor-asenjo/keymew/releases/latest/download/Keymew-Linux-amd64.deb) · [.rpm](https://github.com/victor-asenjo/keymew/releases/latest/download/Keymew-Linux-x86_64.rpm) |
| Linux ARM64 | [AppImage](https://github.com/victor-asenjo/keymew/releases/latest/download/Keymew-Linux-aarch64.AppImage) · [.deb](https://github.com/victor-asenjo/keymew/releases/latest/download/Keymew-Linux-arm64.deb) · [.rpm](https://github.com/victor-asenjo/keymew/releases/latest/download/Keymew-Linux-aarch64.rpm) |

Every release includes `SHA256SUMS.txt`. The builds are not code-signed (that needs paid certificates), so
Windows SmartScreen and macOS Gatekeeper ask you to confirm the first time; the
[install guide](https://victor-asenjo.github.io/keymew/download/) shows each step. No terminal needed.

**Platform status.** Windows: built, tested on Windows 11 (global typing, pointer, settings, network audit).
macOS: built by CI; awaiting testing on real hardware. Linux: built by CI; the X11 input backend is tested against a
real X server (Xvfb) and the app passes an `strace` network audit; awaiting testing on a physical desktop. On
Wayland the cat sees typing only in X11 apps unless your account is in the `input` group; see
[docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).

## Privacy in one paragraph

Keymew reads which key position goes down and up, which mouse button you press and where the pointer is. It
keeps a key only while you hold it, in memory, and draws the cat with it. It never translates keys into text,
never writes them anywhere, and has no way to send anything: the desktop app contains no network code (checked in
CI for every desktop target), and the website's demo runs under a Content Security Policy with
`connect-src 'none'`. Details and the tests that back each claim: [docs/PRIVACY_ARCHITECTURE.md](docs/PRIVACY_ARCHITECTURE.md).
Verify it yourself: [docs/NETWORK_AUDIT.md](docs/NETWORK_AUDIT.md).

## How it's built

Tauri 2 (Rust) for the window, tray and per-OS input hooks; a dependency-free TypeScript/SVG renderer shared by
the app and the website demo. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```sh
npm ci                 # Node 20.19+ (24 recommended)
npm test               # renderer tests (vitest)
npm run privacy-check  # static privacy checks
npm run site:dev       # website with the live demo at http://localhost:5181
npm run app:dev        # the desktop app (needs Rust and the Tauri prerequisites)
cargo test --manifest-path app/src-tauri/Cargo.toml
```

More in [CONTRIBUTING.md](CONTRIBUTING.md).

## Documentation

- [Reference specification](docs/REFERENCE_SPECIFICATION.md): every behaviour, how it was studied, its status
- [Architecture](docs/ARCHITECTURE.md) · [Privacy architecture](docs/PRIVACY_ARCHITECTURE.md) · [Network audit](docs/NETWORK_AUDIT.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md) · [Implementation plan](docs/IMPLEMENTATION_PLAN.md) · [Changelog](CHANGELOG.md)

## Licence

MIT, see [LICENSE](LICENSE). The cat, its coats and all artwork are original and drawn in code in this
repository. The bundled Fredoka typeface is under the SIL Open Font Licence ([site/src/fonts/Fredoka-OFL.txt](site/src/fonts/Fredoka-OFL.txt)).
Keymew is an independent project and is not affiliated with any other desktop-cat app.
