// The cat window: draws the cat and feeds it the events from the Rust input hub.
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Cat, type Platform } from '@keymew/cat';
import { WpmMeter, countsAsTyping } from './wpm';
import { brainOptions, legendOf, resolveCoat, resolveGear, type InputMsg, type Settings } from './model';

const stage = document.getElementById('stage')!;
const win = getCurrentWindow();

let dragging = false;

async function main() {
  let settings = await invoke<Settings>('get_settings');
  const info = await invoke<{ os: string }>('app_info');
  const platform: Platform = info.os === 'macos' ? 'mac' : info.os === 'windows' ? 'win' : 'linux';

  const cat = new Cat(stage, {
    ...brainOptions(settings),
    coat: resolveCoat(settings),
    gear: resolveGear(settings),
    style: settings.artStyle,
    labels: settings.keyLabels,
    legend: legendOf(settings),
    platform,
    privacy: settings.privacy,
    onBodyPointerDown: () => {
      // Keep the window clickable for the whole drag: if a pointer update lands off the
      // cat's silhouette mid-drag, turning click-through on would end the drag.
      dragging = true;
      void invoke('set_passthrough', { on: false });
      void win.startDragging();
    },
  });

  const apply = (s: Settings) => {
    cat.setStyle(s.artStyle);
    cat.setCoat(resolveCoat(s));
    cat.setGear(resolveGear(s));
    cat.setOptions(brainOptions(s));
    cat.setLabels(s.keyLabels);
    cat.setLegend(legendOf(s), platform);
    cat.setPrivacy(s.privacy);
    document.body.classList.toggle('green', s.greenScreen);
    stage.style.opacity = String(s.opacity);
  };
  apply(settings);

  // Typing speed badge: press times only, refreshed twice a second, hidden when idle.
  const meter = new WpmMeter();
  const badge = document.createElement('div');
  badge.id = 'wpm';
  badge.setAttribute('aria-live', 'off');
  document.body.appendChild(badge);
  setInterval(() => {
    const wpm = settings.typingSpeed ? meter.wpm(performance.now()) : null;
    badge.classList.toggle('on', wpm !== null);
    if (wpm !== null) badge.textContent = `${wpm} WPM`;
  }, 500);

  // Transient pointer state: only the latest value is kept, never a history.
  let last: { x: number; y: number } | null = null;
  let overCat = false;
  let virtual = { x: 0, y: 0 };

  const setOver = (hit: boolean) => {
    if (hit === overCat) return;
    overCat = hit;
    void invoke('set_passthrough', { on: !hit });
  };

  const onPointer = (x: number, y: number) => {
    cat.externalPointerMove(x, y, settings.eyeFollow);
    if (settings.eyeFollow) cat.pointerClient(x, y);
    else cat.mouseDelta(last ? x - last.x : 0, last ? y - last.y : 0);
    last = { x, y };
    // Clicks on the see-through parts of the window go to whatever is below it.
    if (dragging) return;
    const inside = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight;
    setOver(inside && (cat.hitTest(x, y) !== null || cat.brain.patting));
  };

  // Raw devices (Wayland) give motion without a position: move a virtual pointer.
  const onMotion = (dx: number, dy: number) => {
    cat.mouseDelta(dx, dy);
    const cx = innerWidth / 2;
    const cy = innerHeight / 3;
    virtual = {
      x: Math.max(-900, Math.min(900, virtual.x * 0.98 + dx * 1.5)),
      y: Math.max(-700, Math.min(700, virtual.y * 0.98 + dy * 1.5)),
    };
    cat.externalPointerMove(cx + virtual.x, cy + virtual.y, settings.eyeFollow);
    if (settings.eyeFollow) cat.pointerClient(cx + virtual.x, cy + virtual.y);
  };

  const handle = (m: InputMsg) => {
    switch (m.t) {
      case 'k':
        if (m.d && settings.typingSpeed && countsAsTyping(m.c)) meter.press(performance.now());
        if (m.d) cat.keyDown(m.c, m.h);
        else cat.keyUp(m.c, m.h);
        break;
      case 'b':
        if (m.b === 'left' && !m.d) dragging = false;
        cat.mouseButton(m.b, m.d);
        break;
      case 'w':
        cat.wheel(m.dy);
        break;
      case 'p':
        onPointer(m.x, m.y);
        break;
      case 'r':
        onMotion(m.dx, m.dy);
        break;
      case 'secure':
        cat.setSecure(m.on);
        break;
      case 'clear':
        cat.clearKeys();
        meter.clear();
        break;
    }
  };

  await listen<InputMsg[]>('km-input', (e) => {
    for (const m of e.payload) handle(m);
  });
  await listen<Settings>('km-settings', (e) => {
    settings = e.payload;
    apply(settings);
  });

  document.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    void invoke('show_context_menu');
  });
  stage.addEventListener('pointerdown', () => stage.classList.toggle('patting', cat.brain.patting));
  stage.addEventListener('pointerup', () => stage.classList.remove('patting'));
  // Forget pressed keys if the window is hidden (the hub also has a watchdog).
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cat.clearKeys();
  });

  await invoke('cat_ready');
}

main().catch((err) => {
  // Surface start-up failures in development builds (never carries input data).
  void invoke('report_error', { message: String(err?.stack ?? err) });
});
