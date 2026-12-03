# Network audit

Claim: **the Keymew desktop app makes no network connections.** This page shows how that is checked
automatically, how you can check it yourself, and the results so far.

## Automatic checks (every push, in CI)

1. **Source and configuration** (`npm run privacy-check`): no `fetch`, XHR, WebSocket, EventSource, beacons or
   remote URLs in the app or renderer; no sockets or HTTP clients in Rust; no analytics, updater or crash-reporting
   dependencies; Tauri CSP limited to local IPC; no network, shell or file-system capabilities.
2. **Compiled crates** (`node scripts/privacy-check.mjs --cargo`): asks `cargo tree` whether any HTTP or
   WebSocket client (`reqwest`, `hyper`, `ureq`, `isahc`, `curl`, `attohttpc`, `tungstenite`, `sentry`) is compiled for
   Windows x64, Linux x64/ARM64 or macOS Intel/Apple silicon. (Tauri only pulls `reqwest` into Android builds,
   which Keymew does not ship.)
3. **Running app on Linux** (`scripts/linux-network-audit.sh`): starts the release build under Xvfb inside
   `strace -f` (the app and every child process, including WebKitGTK's), fakes typing and mouse input with
   `xdotool` for about 25 seconds, and fails if any IPv4 or IPv6 socket is created, bound, connected or sent to.

## Check it yourself

### Windows

1. Start Keymew, type and move the mouse for a minute.
2. In PowerShell:
   ```powershell
   $ids = @((Get-Process keymew).Id) + (Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -in (Get-Process keymew).Id } | ForEach-Object ProcessId)
   Get-NetTCPConnection | Where-Object OwningProcess -in $ids
   Get-NetUDPEndpoint   | Where-Object OwningProcess -in $ids
   ```
   Both commands should print nothing. (The process tree is `keymew.exe` plus its `msedgewebview2.exe` helpers.)
3. For a stronger test, block it in Windows Defender Firewall (outbound rule for `keymew.exe`) or disconnect
   from the internet: Keymew behaves exactly the same.

`scripts/windows-live-test.ps1` automates step 2 and also measures memory and idle CPU.

### macOS

1. Start Keymew and use your computer normally for a minute.
2. In Terminal: `lsof -i -a -p $(pgrep -x Keymew)` prints nothing if no network socket is open.
   Little Snitch or LuLu will also show no connection attempts.

### Linux

```sh
strace -f -e trace=connect,sendto,sendmsg keymew 2>&1 | grep -E 'AF_INET6?'   # prints nothing
```

or run `scripts/linux-network-audit.sh /usr/bin/keymew` from a checkout (needs `strace` and `xdotool`).

## Results

| Date | Build | Platform | Method | Result |
|---|---|---|---|---|
| 2026-12-02 | 0.1.0 (debug, bundled frontend) | Windows 11, 8 processes (`keymew.exe` + 7 WebView2 helpers) | `scripts/windows-live-test.ps1`: input injected, 30–40 s idle, TCP/UDP endpoints per process (run 6 times) | **0 TCP, 0 UDP endpoints** every run |
| CI, every push | release | Ubuntu 22.04 + Xvfb | `scripts/linux-network-audit.sh` (`strace -f`) | see the "Network audit" step in the CI run |

### Resource use measured in the same Windows run

| | |
|---|---|
| Memory | `keymew.exe` 5.8 MB private; whole tree incl. WebView2 ≈ 160–170 MB private |
| Idle CPU, first build (continuous 30 fps) | 33 % of one core |
| Idle CPU, 0.1.1 (draw only on change) | **4.4 % of one core ≈ 0.55 % of an 8-core CPU** (no input during the window, checked with `GetLastInputInfo`) |
| Mouse moving far from the cat (30 px back and forth at 60 Hz, `-Jiggle -JiggleAmp 30`) | 0.1.0: 60.9 % of one core; **0.1.1: 25.7 % ≈ 3.2 % of an 8-core CPU** |
| Same app with drawing stopped (baseline) | 0.6 % of one core |

Where the cost goes: each drawn frame of a transparent WebView2 window costs several milliseconds of CPU, and each
pointer message into the web view costs about as much again. The 0.1.1 optimization capped pointer updates to
10 Hz when far from the cat; the current hub sends at up to 60 Hz everywhere so the eyes and mouse react
consistently. The renderer still draws only when the pose changes and animates pointer-only motion at 24 fps
(typing at 40 fps).

Memory is dominated by the system's WebView2 runtime, which is shared with other WebView2 apps.
