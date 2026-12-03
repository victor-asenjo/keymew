// Website: the live cat demo and the OS-aware download button.
// Everything here runs in the visitor's browser. The page's Content Security Policy
// (connect-src 'none') forbids any network request from scripts, so nothing typed
// on this page can leave it.
import { Cat, COATS, DEFAULT_STYLE_ID, STYLES, coatName, coatSwatch, defaultLegendSet, styleName, type Coat, type Platform } from '@keymew/cat';

const lang = document.documentElement.lang || 'en';

function detectOS(): 'win' | 'mac' | 'linux' | null {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string; mobile?: boolean } };
  const p = (nav.userAgentData?.platform || navigator.platform || '').toLowerCase();
  const ua = navigator.userAgent.toLowerCase();
  if (nav.userAgentData?.mobile || /android|iphone|ipad|ipod/.test(ua)) return null;
  if (p.includes('win') || ua.includes('windows')) return 'win';
  if (p.includes('mac') || ua.includes('mac os')) return 'mac';
  if (p.includes('linux') || ua.includes('x11') || ua.includes('linux')) return 'linux';
  return null;
}

function setupDownloadButton() {
  const os = detectOS();
  const cta = document.getElementById('cta-download') as HTMLAnchorElement | null;
  if (os) {
    markPlatformCard(os);
    if (cta) {
      const file = cta.dataset[os];
      const label = cta.dataset[`label${os[0]!.toUpperCase()}${os.slice(1)}`];
      if (file) cta.href = `${cta.dataset.dl}/${file}`;
      if (label) cta.textContent = label;
    }
  }
}

function markPlatformCard(os: 'win' | 'mac' | 'linux') {
  const card = document.getElementById(`dl-${os}`);
  const heading = card?.querySelector('h3');
  if (!card || !heading) return;

  card.classList.add('mine');
  if (heading.querySelector('.platform-label')) return;
  const label = document.createElement('span');
  label.className = 'platform-label';
  label.textContent = lang === 'es' ? 'Tu sistema' : 'Your system';
  heading.append(' ', label);
}

/** Map a typed character to a physical key code, for on-screen keyboards that don't report codes. */
function codeForChar(ch: string): string | null {
  if (/^[a-z]$/i.test(ch)) return `Key${ch.toUpperCase()}`;
  if (/^[0-9]$/.test(ch)) return `Digit${ch}`;
  const map: Record<string, string> = {
    ' ': 'Space', '.': 'Period', ',': 'Comma', '-': 'Minus', '/': 'Slash', ';': 'Semicolon', "'": 'Quote',
    '=': 'Equal', '[': 'BracketLeft', ']': 'BracketRight', '\\': 'Backslash', '`': 'Backquote',
    'ñ': 'Semicolon', 'Ñ': 'Semicolon',
  };
  return map[ch] ?? (ch.trim() ? 'KeyA' : null);
}

function setupDemo(stage: HTMLElement) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const platform: Platform = detectOS() === 'mac' ? 'mac' : detectOS() === 'linux' ? 'linux' : 'win';
  let coat: Coat = COATS.find((c) => c.id === 'orange-tabby')!;
  const cat = new Cat(stage, {
    coat,
    sleepAfterMs: 25_000,
    reduceMotion: reduce,
    labels: true,
    legend: defaultLegendSet(navigator.language),
    platform,
  });

  stage.addEventListener('contextmenu', (e) => e.preventDefault());

  // --- keyboard (this page only) ---------------------------------------------
  const isField = (t: EventTarget | null) =>
    t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  const stageVisible = () => {
    const r = stage.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight;
  };
  document.addEventListener('keydown', (e) => {
    if (!e.code || e.code === 'Unidentified' || isField(e.target)) return;
    // Keep Space and the arrows from scrolling the page away from the cat.
    if (stageVisible() && /^(Space|Arrow(Up|Down|Left|Right))$/.test(e.code) && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
    }
    if (!e.repeat) cat.keyDown(e.code);
  });
  document.addEventListener('keyup', (e) => {
    if (!e.code || e.code === 'Unidentified' || isField(e.target)) return;
    cat.keyUp(e.code);
  });
  addEventListener('blur', () => cat.clearKeys());

  // Phones and tablets: a small field whose text is dropped at once.
  const touch = document.getElementById('touch-input') as HTMLInputElement | null;
  touch?.addEventListener('input', (e) => {
    const ie = e as InputEvent;
    const codes: string[] = [];
    if (ie.inputType === 'deleteContentBackward') codes.push('Backspace');
    else for (const ch of ie.data ?? '') {
      const c = codeForChar(ch);
      if (c) codes.push(c);
    }
    touch.value = '';
    codes.forEach((c, i) =>
      setTimeout(() => {
        cat.keyDown(c);
        setTimeout(() => cat.keyUp(c), 90);
      }, i * 110),
    );
  });

  // --- mouse ------------------------------------------------------------------
  document.addEventListener('pointermove', (e) => cat.pointerClient(e.clientX, e.clientY), { passive: true });
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    cat.mouseButton(e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left', true);
  });
  document.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'mouse') return;
    cat.mouseButton(e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left', false);
  });
  document.addEventListener('wheel', (e) => cat.wheel(e.deltaY), { passive: true });

  // Pause drawing while the cat is scrolled out of view or the tab is hidden.
  new IntersectionObserver(([entry]) => (entry?.isIntersecting ? cat.start() : cat.stop())).observe(stage);

  // --- coats ------------------------------------------------------------------
  const chipBox = document.getElementById('coats');
  const grid = document.getElementById('coat-grid');
  const chips = new Map<string, HTMLButtonElement>();
  const cards = new Map<string, HTMLButtonElement>();
  const choose = (c: Coat) => {
    coat = c;
    cat.setCoat(c);
    for (const [id, b] of chips) b.setAttribute('aria-pressed', String(id === c.id));
    for (const [id, b] of cards) b.setAttribute('aria-pressed', String(id === c.id));
    drawStyleButtons();
  };
  const firstSix = ['tuxedo', 'orange-tabby', 'brown-tabby', 'calico', 'white', 'blue-gray', 'siamese', 'black'];
  for (const c of COATS) {
    const name = coatName(c, lang);
    if (chipBox && firstSix.includes(c.id)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'coat-chip';
      b.setAttribute('aria-pressed', String(c.id === coat.id));
      b.append(coatSwatch(c), name);
      b.addEventListener('click', () => choose(c));
      chips.set(c.id, b);
      chipBox.appendChild(b);
    }
    if (grid) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'coat-card';
      card.setAttribute('aria-pressed', String(c.id === coat.id));
      card.append(coatSwatch(c), name);
      card.addEventListener('click', () => {
        choose(c);
        stage.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      });
      cards.set(c.id, card);
      grid.appendChild(card);
    }
  }

  // --- art styles -------------------------------------------------------------
  const styleBox = document.getElementById('styles');
  let styleId = DEFAULT_STYLE_ID;
  const styleButtons = new Map<string, HTMLButtonElement>();
  const drawStyleButtons = () => {
    for (const [id, b] of styleButtons) {
      b.setAttribute('aria-pressed', String(id === styleId));
      b.firstChild?.replaceWith(coatSwatch(coat, id));
    }
  };
  for (const st of STYLES) {
    if (!styleBox) break;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'coat-chip style-chip';
    b.append(coatSwatch(coat, st.id), styleName(st, lang));
    b.addEventListener('click', () => {
      styleId = st.id;
      cat.setStyle(st.id);
      drawStyleButtons();
    });
    styleButtons.set(st.id, b);
    styleBox.appendChild(b);
  }
  drawStyleButtons();

  // --- toggles ----------------------------------------------------------------
  const toggle = (id: string, onChange: (on: boolean) => void) => {
    const b = document.getElementById(id);
    b?.addEventListener('click', () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      onChange(on);
    });
  };
  document.getElementById('t-nap')?.addEventListener('click', () => cat.sleepNow());
  toggle('t-labels', (on) => cat.setLabels(on));
  toggle('t-lefty', (on) => cat.setOptions({ mouseSide: on ? 'left' : 'right' }));
}

setupDownloadButton();
const stage = document.getElementById('stage');
if (stage) setupDemo(stage);
else {
  // Other pages: still highlight the visitor's platform.
  const os = detectOS();
  if (os) markPlatformCard(os);
}
