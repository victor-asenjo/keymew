#!/usr/bin/env node
// Static privacy checks. Fails (exit 1) if the code base gains a way to talk to the
// network or a tracking dependency. Run by CI on every push: `npm run privacy-check`.
// With --cargo it also asks cargo which crates are compiled for each desktop target.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const problems = [];
const fail = (msg) => problems.push(msg);

function walk(dir, exts, out = []) {
  for (const name of readdirSync(dir)) {
    if (['node_modules', 'dist', 'target', 'gen', '.git', 'icons'].includes(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, exts, out);
    else if (exts.includes(extname(name))) out.push(p);
  }
  return out;
}

// 1. Runtime code (app + shared renderer + website scripts): no network APIs at all.
const NETWORK_APIS = [
  /\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\bWebSocket\b/, /\bEventSource\b/, /sendBeacon/, /\bimportScripts\b/,
  /new\s+Image\s*\(/, /\bRTCPeerConnection\b/, /navigator\.serviceWorker/,
];
const runtimeDirs = ['packages/cat/src', 'app/src', 'site/src'];
for (const d of runtimeDirs) {
  for (const f of walk(join(root, d), ['.ts', '.js', '.mjs', '.html'])) {
    const src = readFileSync(f, 'utf8');
    for (const re of NETWORK_APIS) if (re.test(src)) fail(`${relative(root, f)}: uses a network API (${re})`);
    // No remote URLs in code that runs in the app or the demo.
    const urls = src.match(/https?:\/\/[^\s'"`)<>]+/g) ?? [];
    for (const u of urls) {
      if (u.startsWith('http://www.w3.org/')) continue; // XML namespaces, not requests
      fail(`${relative(root, f)}: contains a remote URL ${u}`);
    }
  }
}

// 2. Rust sources: no sockets, HTTP clients or telemetry, and no key text logging.
for (const f of walk(join(root, 'app/src-tauri/src'), ['.rs'])) {
  // Check code, not comments (comments may say what the code never does).
  const src = readFileSync(f, 'utf8')
    .split('\n')
    .map((l) => l.replace(/\/\/.*$/, ''))
    .join('\n');
  for (const re of [/std::net::/, /TcpStream|UdpSocket|TcpListener/, /reqwest|ureq|hyper::|isahc|curl::/, /sentry/i]) {
    if (re.test(src)) fail(`${relative(root, f)}: network or telemetry code (${re})`);
  }
  for (const re of [/ToUnicode|ToAscii|UCKeyTranslate|TISCopyCurrentKeyboard|XLookupString|xkb_state_key_get_utf8/]) {
    if (re.test(src)) fail(`${relative(root, f)}: translates keys into characters (${re})`);
  }
  // Printing is allowed only in the tray fallback and the opt-in start-up error report.
  const prints = src.split('\n').filter((l) => /\b(e?println!|dbg!|log::|tracing::)/.test(l));
  for (const l of prints) {
    if (!/tray unavailable|webview error/.test(l)) fail(`${relative(root, f)}: unexpected logging: ${l.trim()}`);
  }
}

// 3. Dependencies: no analytics, crash-reporting or update SDKs.
const BAD_PKG = /analytics|gtag|posthog|sentry|mixpanel|amplitude|segment|plausible|umami|hotjar|bugsnag|datadog|newrelic|logrocket|updater|telemetry/i;
for (const pj of ['package.json', 'packages/cat/package.json', 'app/package.json', 'site/package.json']) {
  const j = JSON.parse(readFileSync(join(root, pj), 'utf8'));
  for (const dep of Object.keys({ ...j.dependencies, ...j.devDependencies })) {
    if (BAD_PKG.test(dep)) fail(`${pj}: tracking/updater dependency ${dep}`);
  }
}
const cargoToml = readFileSync(join(root, 'app/src-tauri/Cargo.toml'), 'utf8');
for (const re of [/reqwest|ureq|hyper|isahc|curl|sentry|tauri-plugin-(http|updater|upload|websocket|shell|fs|opener)/]) {
  if (re.test(cargoToml)) fail(`app/src-tauri/Cargo.toml: network-capable dependency (${re})`);
}

// 4. Tauri configuration: strict CSP, no remote URLs, no dangerous capabilities.
const conf = JSON.parse(readFileSync(join(root, 'app/src-tauri/tauri.conf.json'), 'utf8'));
const csp = conf.app?.security?.csp ?? {};
if (csp['connect-src'] !== 'ipc: http://ipc.localhost') fail(`tauri.conf.json: connect-src must be IPC only, got ${csp['connect-src']}`);
for (const k of ['default-src', 'script-src', 'style-src', 'font-src']) {
  if (csp[k] !== "'self'") fail(`tauri.conf.json: ${k} must be 'self'`);
}
if (csp['style-src-attr'] !== "'unsafe-inline'") fail("tauri.conf.json: style-src-attr must allow the renderer's dynamic styles");
if (conf.plugins?.updater) fail('tauri.conf.json: an updater is configured');
const caps = JSON.parse(readFileSync(join(root, 'app/src-tauri/capabilities/default.json'), 'utf8'));
for (const p of caps.permissions) {
  const id = typeof p === 'string' ? p : p.identifier;
  if (!/^core:/.test(id)) fail(`capabilities: unexpected permission ${id}`);
  if (/http|shell|fs:|opener|webview:allow-create/.test(id)) fail(`capabilities: dangerous permission ${id}`);
}

// 5. Website: the generated pages carry a CSP that forbids connections.
const pages = readFileSync(join(root, 'site/build-pages.mjs'), 'utf8');
if (!/connect-src 'none'/.test(pages)) fail("site/build-pages.mjs: the page CSP must contain connect-src 'none'");
if (/googletagmanager|google-analytics|gtag\(|plausible|umami/i.test(pages)) fail('site: analytics snippet found');

// 6. Optional: ask cargo which crates are compiled for each desktop target.
if (process.argv.includes('--cargo')) {
  const targets = [
    'x86_64-pc-windows-msvc', 'x86_64-unknown-linux-gnu', 'aarch64-unknown-linux-gnu',
    'aarch64-apple-darwin', 'x86_64-apple-darwin',
  ];
  for (const t of targets) {
    for (const crate of ['reqwest', 'ureq', 'hyper', 'isahc', 'curl', 'attohttpc', 'tungstenite', 'sentry']) {
      let out = '';
      try {
        out = execFileSync('cargo', ['tree', '-i', crate, '--target', t, '-e', 'normal'], {
          cwd: join(root, 'app/src-tauri'), stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8',
        });
      } catch (e) {
        out = String(e.stdout ?? '');
      }
      if (out.trim() && !/nothing to print|did not match any packages/.test(out)) fail(`cargo: ${crate} is compiled for ${t}`);
    }
  }
}

if (problems.length) {
  console.error(`privacy-check: ${problems.length} problem(s)\n - ${problems.join('\n - ')}`);
  process.exit(1);
}
console.log(`privacy-check: OK${process.argv.includes('--cargo') ? ' (including compiled crates per desktop target)' : ''}`);
