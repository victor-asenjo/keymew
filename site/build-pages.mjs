// Generates the site's HTML pages (EN + ES) from copy.mjs before Vite builds them.
// Usage: node site/build-pages.mjs [--prod]
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COPY, DL, FILES, REPO, SITE } from './copy.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const prod = process.argv.includes('--prod');

// The CSP is the strongest privacy claim the site makes: scripts may not open any
// connection at all. Only added to production builds (Vite's dev server needs one).
// The cat renderer sets dynamic SVG styles; allow style attributes, but not inline style blocks.
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-src 'none'">`;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fill = (s) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => `${DL}/${FILES[k]}`);

/** pages: [key, enPath, esPath] (paths relative to the site root, '' = home) */
const PAGES = { home: ['', 'es/'], download: ['download/', 'es/download/'], privacy: ['privacy/', 'es/privacy/'] };

function layout(t, page, body) {
  const [enPath, esPath] = PAGES[page];
  const path = t.lang === 'en' ? enPath : esPath;
  const depth = path.split('/').filter(Boolean).length;
  const root = depth ? '../'.repeat(depth) : './';
  const altPath = t.lang === 'en' ? esPath : enPath;
  const altHref = root + altPath || './';
  const home = root;
  const title = page === 'home' ? t.title : page === 'download' ? `${t.guideTitle} · Keymew` : `${t.ppTitle} · Keymew`;
  return `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${page === 'home' ? `<script defer src="${root}three.min.js"></script>
<script defer src="${root}cat.js"></script>` : ''}
${prod ? CSP : ''}
<title>${esc(title)}</title>
<meta name="description" content="${esc(t.description)}">
<link rel="canonical" href="${SITE}${path}">
<link rel="alternate" hreflang="en" href="${SITE}${enPath}">
<link rel="alternate" hreflang="es" href="${SITE}${esPath}">
<link rel="alternate" hreflang="x-default" href="${SITE}${enPath}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(t.socialDescription)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}og-v2.png">
<meta property="og:image:alt" content="${esc(t.socialImageAlt)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${SITE}og-v2.png">
<meta name="twitter:image:alt" content="${esc(t.socialImageAlt)}">
<meta name="theme-color" content="#ffd978">
<link rel="icon" type="image/svg+xml" href="${root}src/assets/favicon.svg">
<link rel="apple-touch-icon" href="${root}src/assets/apple-touch-icon.png">
<link rel="stylesheet" href="${root}src/style.css">
</head>
<body class="page-${page}">
<a class="skip" href="#main">${t.skip}</a>
<div class="wrap">
<header class="site">
  <a class="brand" href="${home}"><img src="${root}src/assets/favicon.svg" alt="" width="40" height="35"><span>Keymew</span></a>
  <nav aria-label="${t.lang === 'es' ? 'Principal' : 'Main'}">
    <a href="${home}#download">${t.nav.download}</a>
    <a href="${root}${t.lang === 'es' ? 'es/' : ''}privacy/">${t.nav.privacy}</a>
    <a href="${home}#faq">${t.nav.faq}</a>
    <a href="${REPO}">${t.nav.github}</a>
    <a class="lang" href="${altHref}" hreflang="${t.nav.otherLang}" lang="${t.nav.otherLang}">${t.nav.other}</a>
  </nav>
</header>
<main id="main">
${body}
</main>
<footer class="site">
  <p class="foot-brand"><img src="${root}src/assets/favicon.svg" alt="" width="28" height="25"> Keymew</p>
  <ul>
    <li><a href="${REPO}">GitHub</a></li>
    <li><a href="${root}${t.lang === 'es' ? 'es/' : ''}download/">${t.footer.guide}</a></li>
    <li><a href="${root}${t.lang === 'es' ? 'es/' : ''}privacy/">${t.footer.privacy}</a></li>
    <li><a href="${REPO}/tree/main/docs">${t.footer.docs}</a></li>
    <li><a href="${REPO}/issues">${t.footer.issues}</a></li>
    <li><a href="${REPO}/blob/main/LICENSE">${t.footer.license}</a></li>
  </ul>
  <p class="fine">${t.footer.made}</p>
</footer>
</div>
<script type="module" src="${root}src/main.ts"></script>
</body>
</html>
`;
}

function downloadCards(t) {
  const a = (file, label, cls = 'btn') => `<a class="${cls}" href="${DL}/${FILES[file]}" download>${label}</a>`;
  return `<div class="dl-grid">
  <article class="dl" id="dl-win">
    <h3>${t.win.name}</h3><p class="req">${t.win.req}</p>
    <p class="dl-buttons">${a('winSetup', t.win.main, 'btn primary')} ${a('winPortable', t.win.alt)}</p>
    <p class="note">${t.win.note}</p>
  </article>
  <article class="dl" id="dl-mac">
    <h3>${t.mac.name}</h3><p class="req">${t.mac.req}</p>
    <p class="dl-buttons">${a('mac', t.mac.main, 'btn primary')}</p>
    <p class="note">${t.mac.note}</p>
  </article>
  <article class="dl" id="dl-linux">
    <h3>${t.linux.name}</h3><p class="req">${t.linux.req}</p>
    <p class="dl-buttons">${a('appimage', t.linux.main, 'btn primary')} ${a('deb', t.linux.deb)} ${a('rpm', t.linux.rpm)}</p>
    <p class="arm">${t.linux.arm} ${a('appimageArm', 'AppImage', 'link')} · ${a('debArm', '.deb', 'link')} · ${a('rpmArm', '.rpm', 'link')}</p>
    <p class="note">${t.linux.note}</p>
  </article>
</div>
<p class="dl-links"><a href="${REPO}/releases/latest">${t.allFiles}</a> · <a href="${DL}/${FILES.sums}">${t.checksums}</a></p>`;
}

function home(t) {
  const root = t.lang === 'es' ? '../' : './';
  return `
<section class="hero" aria-labelledby="h1">
  <div class="hero-copy">
    <h1 id="h1">${t.h1}</h1>
    <p class="lede">${t.lede}</p>
    <ul class="badges">${t.badges.map((b) => `<li>${b}</li>`).join('')}</ul>
    <div class="ctas">
      <a class="cta" id="cta-download" href="#download" data-dl="${DL}" data-win="${FILES.winSetup}" data-mac="${FILES.mac}" data-linux="${FILES.appimage}"
         data-label-win="${esc(t.ctaFor.win)}" data-label-mac="${esc(t.ctaFor.mac)}" data-label-linux="${esc(t.ctaFor.linux)}">${t.ctaDownload}</a>
      <a class="cta ghost" href="${REPO}">${t.ctaGithub}</a>
    </div>
    <p class="fine">${t.fine}</p>
  </div>
  <div class="stage-card">
    <p class="try" aria-hidden="true"><span>${t.tryIt}</span> <kbd>K</kbd><kbd>E</kbd><kbd>Y</kbd></p>
    <div id="stage" role="img" aria-label="${esc(t.stageLabel)}"></div>
    <label class="touch-type"><span>${t.tryIt}</span><input id="touch-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="text"></label>
    <div class="coats" id="coats" role="group" aria-label="${esc(t.coatsLabel)}"></div>
    <div class="styles" id="styles" role="group" aria-label="${esc(t.stylesLabel)}"></div>
    <div class="toggles">
      <button type="button" id="t-nap">${t.nap}</button>
      <button type="button" id="t-labels" aria-pressed="true">${t.labelsToggle}</button>
      <button type="button" id="t-lefty" aria-pressed="false">${t.leftyToggle}</button>
    </div>
    <p class="demo-note">${t.demoNote}</p>
  </div>
</section>

<section class="block" id="features" aria-labelledby="features-title">
  <h2 id="features-title">${t.featuresTitle}</h2>
  <div class="features">
${t.features.map(([cap, h, p]) => `    <div class="feature"><kbd class="cap" aria-hidden="true">${cap}</kbd><div><h3>${h}</h3><p>${p}</p></div></div>`).join('\n')}
  </div>
</section>

<section class="block" id="coats-section" aria-labelledby="coats-title">
  <h2 id="coats-title">${t.coatsTitle}</h2>
  <p class="sub">${t.coatsSub}</p>
  <div class="coat-grid" id="coat-grid"></div>
</section>

<section class="block" id="privacy" aria-labelledby="privacy-title">
  <h2 id="privacy-title">${t.privacyTitle}</h2>
  <div class="privacy-cols">
${t.privacyCols.map(([h, items]) => `    <div class="pcol"><h3>${h}</h3><ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul></div>`).join('\n')}
  </div>
  <p class="sub">${t.privacyMore}</p>
  <p class="links"><a href="${REPO}/blob/main/docs/PRIVACY_ARCHITECTURE.md">${t.privacyLinks[0]}</a> · <a href="${REPO}/blob/main/docs/NETWORK_AUDIT.md">${t.privacyLinks[1]}</a> · <a href="${root}${t.lang === 'es' ? 'es/' : ''}privacy/">${t.privacyLinks[2]}</a></p>
</section>

<section class="block" id="download" aria-labelledby="download-title">
  <h2 id="download-title">${t.downloadTitle}</h2>
  <p class="sub">${t.downloadSub}</p>
  ${downloadCards(t)}
  <p class="guide-link"><a class="cta ghost small" href="${root}${t.lang === 'es' ? 'es/' : ''}download/">${t.guide} →</a></p>
</section>

<section class="block" id="faq" aria-labelledby="faq-title">
  <h2 id="faq-title">${t.faqTitle}</h2>
  <div class="faq">
${t.faq.map(([q, a]) => `    <details><summary>${q}</summary><p>${a}</p></details>`).join('\n')}
  </div>
</section>`;
}

function shot(name, caption, root) {
  const file = join(here, 'src', 'shots', `${name}.png`);
  if (!existsSync(file)) return '';
  return `<figure class="shot"><img src="${root}src/shots/${name}.png" alt="${esc(caption)}" loading="lazy"><figcaption>${caption}</figcaption></figure>`;
}

function guide(t) {
  const root = t.lang === 'es' ? '../../' : '../';
  const ol = (items) => `<ol class="steps">${items.map((i) => `<li>${fill(i)}</li>`).join('')}</ol>`;
  return `
<section class="block page-head">
  <h1>${t.guideTitle}</h1>
  <p class="lede">${t.guideLede}</p>
  <p class="jump"><a href="#g-win">Windows</a> · <a href="#g-mac">macOS</a> · <a href="#g-linux">Linux</a></p>
</section>
<section class="block guide" id="g-win"><h2>Windows</h2>
  ${ol(t.guideWin)}
  <p>${fill(t.guideWinPortable)}</p>
  <div class="shots">${shot(`setup-${t.lang}`, t.shotCaption.setup, root) || shot('setup', t.shotCaption.setup, root)}${shot('smartscreen', t.shotCaption.smartscreen, root)}${shot('desktop', t.shotCaption.desktop, root)}</div>
</section>
<section class="block guide" id="g-mac"><h2>macOS</h2>
  ${ol(t.guideMac)}
  <p class="note">${t.guideMacNote}</p>
</section>
<section class="block guide" id="g-linux"><h2>Linux</h2>
  ${ol(t.guideLinux)}
  <p class="note">${t.guideLinuxNote}</p>
</section>
<section class="block guide"><h2>${t.guideUse}</h2>
  <ul class="plain">${t.guideUseItems.map((i) => `<li>${i}</li>`).join('')}</ul>
  <div class="shots">${shot(`settings-${t.lang}`, t.shotCaption.settings, root) || shot('settings', t.shotCaption.settings, root)}</div>
</section>
<section class="block guide"><h2>${t.guideUninstall}</h2>
  <p>${t.faq[8][1]}</p>
</section>
<section class="block guide"><h2>${t.guideVerify}</h2>
  <p>${fill(t.guideVerifyBody)}</p>
</section>
<section class="block" id="download"><h2>${t.downloadTitle}</h2>${downloadCards(t)}</section>`;
}

function privacy(t) {
  return `
<section class="block page-head">
  <h1>${t.ppTitle}</h1>
  <p class="fine">${t.ppUpdated}</p>
</section>
<section class="block prose">
${t.ppBody.map(([h, p]) => `  <h2>${h}</h2>\n  <p>${p}</p>`).join('\n')}
</section>`;
}

for (const t of Object.values(COPY)) {
  for (const [page, render] of [['home', home], ['download', guide], ['privacy', privacy]]) {
    const rel = t.lang === 'en' ? PAGES[page][0] : PAGES[page][1];
    const out = join(here, rel, 'index.html');
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, layout(t, page, render(t)));
  }
}
console.log(`pages generated${prod ? ' (production, with CSP)' : ''}`);
