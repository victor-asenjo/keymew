// Settings window.
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  COATS, GEARS, PATTERNS, STYLES, coatName, coatSwatch, styleName, type Coat, type Gear, type Pattern,
} from '@keymew/cat';
import { STRINGS, type Strings } from './i18n';
import { customCoats, langOf, resolveCoat, resolveGear, sanitizeGear, type InputStatus, type Settings } from './model';

type Child = Node | string | null | false | undefined;
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v as EventListener);
    else if (k in e && k !== 'list') (e as unknown as Record<string, unknown>)[k] = v;
    else e.setAttribute(k, String(v));
  }
  for (const c of children) if (c) e.append(c);
  return e;
}

const app = document.getElementById('app')!;
let s: Settings;
let status: InputStatus | null = null;
let os = 'windows';
let version = '';
let draft: Coat | null = null;
let L: Strings = STRINGS.en;

const shortcut = (k: string) => (os === 'macos' ? `⌘⌥${k}` : `Ctrl+Alt+${k}`);

async function patch(p: Partial<Settings>) {
  s = await invoke<Settings>('update_settings', { patch: p });
}

function toggleRow(label: string, key: keyof Settings, help?: string) {
  const id = `t-${String(key)}`;
  return h('div', { class: 'row' },
    h('label', { htmlFor: id }, label, help ? h('span', { class: 'help' }, help) : null),
    h('input', {
      id, type: 'checkbox', class: 'switch', role: 'switch', checked: Boolean(s[key]),
      onchange: (e: Event) => void patch({ [key]: (e.target as HTMLInputElement).checked } as Partial<Settings>),
    }),
  );
}

function selectRow(label: string, key: keyof Settings, options: [string, string][], toValue: (v: string) => unknown = (v) => v) {
  const id = `s-${String(key)}`;
  const sel = h('select', {
    id,
    onchange: (e: Event) => void patch({ [key]: toValue((e.target as HTMLSelectElement).value) } as Partial<Settings>),
  }, ...options.map(([v, t]) => h('option', { value: v, selected: String(s[key]) === v }, t)));
  return h('div', { class: 'row' }, h('label', { htmlFor: id }, label), sel);
}

function rangeRow(label: string, key: 'size' | 'opacity', min: number, max: number, step: number) {
  const id = `r-${key}`;
  const out = h('output', { htmlFor: id }, `${Math.round(s[key] * 100)}%`);
  let timer = 0;
  return h('div', { class: 'row' },
    h('label', { htmlFor: id }, label),
    h('span', {},
      h('input', {
        id, type: 'range', min, max, step, value: s[key],
        oninput: (e: Event) => {
          const v = Number((e.target as HTMLInputElement).value);
          out.textContent = `${Math.round(v * 100)}%`;
          clearTimeout(timer);
          timer = window.setTimeout(() => void patch({ [key]: v } as Partial<Settings>), 40);
        },
      }),
      ' ', out,
    ),
  );
}

function statusCard() {
  const st = status?.input;
  if (!st) return null;
  const text =
    st.state === 'ok' ? L.statusOk
      : st.state === 'limited' ? L.statusLimited
        : st.state === 'needs-permission' ? L.statusNeedsPermission
          : L.statusUnavailable;
  return h('section', { class: 'card' },
    h('h2', {}, L.statusTitle),
    h('div', { class: `status ${st.state}` },
      h('span', { class: 'dot', 'aria-hidden': 'true' }),
      h('div', {},
        h('strong', {}, text),
        st.detail ? h('p', { class: 'note' }, st.detail) : null,
        status?.shortcutError ? h('p', { class: 'note' }, `${L.shortcutTaken} ${status.shortcutError}`) : null,
        os === 'macos' && st.state !== 'ok'
          ? h('div', { class: 'buttons' }, h('button', { class: 'primary', onclick: () => void invoke('open_permission_settings') }, L.openPermission))
          : null,
      ),
    ),
  );
}

function coatButton(c: Coat) {
  const pressed = s.coat === c.id;
  return h('button', {
    class: 'coat', 'aria-pressed': String(pressed), title: coatName(c, L === STRINGS.es ? 'es' : 'en'),
    onclick: () => {
      draft = null;
      void patch({ coat: c.id }).then(render);
    },
  }, coatSwatch(c), coatName(c, L === STRINGS.es ? 'es' : 'en'));
}

function editor() {
  if (!draft) return null;
  const d = draft;
  const preview = h('div', { class: 'preview' }, coatSwatch(d));
  const refresh = () => preview.replaceChildren(coatSwatch(d));
  const color = (label: string, key: 'base' | 'mark' | 'mark2' | 'white' | 'eye' | 'eye2' | 'nose') =>
    h('label', {}, label, h('input', {
      type: 'color', value: d[key],
      oninput: (e: Event) => {
        d[key] = (e.target as HTMLInputElement).value;
        if (key === 'eye' && d.eye2 === d.eye) d.eye2 = d[key];
        refresh();
      },
    }));
  const existing = customCoats(s).some((c) => c.id === d.id);
  const save = async (asNew: boolean) => {
    const coat = { ...d, id: asNew || !existing ? `custom-${Date.now().toString(36)}` : d.id };
    const list = customCoats(s).filter((c) => c.id !== d.id || asNew);
    list.push(coat);
    draft = null;
    await patch({ customCoats: list, coat: coat.id });
    render();
  };
  return h('div', { class: 'editor' },
    preview,
    h('div', { class: 'row' },
      h('label', { htmlFor: 'e-name' }, L.coatName),
      h('input', {
        id: 'e-name', type: 'text', maxLength: 40, value: 'custom' in d.name ? d.name.custom : L.myCat,
        oninput: (e: Event) => (d.name = { custom: (e.target as HTMLInputElement).value || L.myCat }),
      }),
    ),
    h('div', { class: 'row' },
      h('label', { htmlFor: 'e-pattern' }, L.pattern),
      h('select', {
        id: 'e-pattern',
        onchange: (e: Event) => {
          d.pattern = (e.target as HTMLSelectElement).value as Pattern;
          refresh();
        },
      }, ...PATTERNS.map((p) => h('option', { value: p, selected: d.pattern === p }, L.patterns[p]))),
    ),
    h('div', { class: 'colors' },
      color(L.fur, 'base'), color(L.markings, 'mark'), color(L.patch, 'mark2'), color(L.whites, 'white'),
      color(L.eyes, 'eye'), color(L.eye2, 'eye2'), color(L.nose, 'nose'),
    ),
    h('div', { class: 'row' },
      h('label', { htmlFor: 'e-stripes' }, L.stripes),
      h('input', {
        id: 'e-stripes', type: 'checkbox', class: 'switch', checked: Boolean(d.stripes),
        onchange: (e: Event) => {
          d.stripes = (e.target as HTMLInputElement).checked;
          refresh();
        },
      }),
    ),
    h('div', { class: 'row' },
      h('label', { htmlFor: 'e-belly' }, L.belly),
      h('input', {
        id: 'e-belly', type: 'checkbox', class: 'switch', checked: Boolean(d.belly),
        onchange: (e: Event) => {
          d.belly = (e.target as HTMLInputElement).checked;
          refresh();
        },
      }),
    ),
    h('div', { class: 'buttons' },
      existing ? h('button', { class: 'primary', onclick: () => void save(false) }, L.update) : null,
      h('button', { class: existing ? '' : 'primary', onclick: () => void save(true) }, L.saveNew),
      existing
        ? h('button', {
          class: 'danger',
          onclick: async () => {
            const list = customCoats(s).filter((c) => c.id !== d.id);
            draft = null;
            await patch({ customCoats: list, coat: s.coat === d.id ? 'orange-tabby' : s.coat });
            render();
          },
        }, L.remove)
        : null,
    ),
  );
}

function gearSection() {
  const lang = L === STRINGS.es ? 'es' : 'en';
  const custom = sanitizeGear(s.customGear) ?? resolveGear(s);
  const chip = (g: Gear, id: string, label: string) =>
    h('button', {
      class: 'chip', 'aria-pressed': String(s.gear === id),
      onclick: () => void patch(id === 'custom' ? { gear: 'custom', customGear: g } : { gear: id }).then(render),
    }, h('i', { style: `background:linear-gradient(135deg, ${g.case} 50%, ${g.lit} 50%)` }), label);
  const color = (label: string, key: 'case' | 'keycap' | 'mod' | 'lit' | 'mouse' | 'mat') =>
    h('label', {}, label, h('input', {
      type: 'color', value: custom[key],
      onchange: (e: Event) => void patch({ gear: 'custom', customGear: { ...custom, [key]: (e.target as HTMLInputElement).value } }),
    }));
  return [
    h('h2', {}, L.gear),
    h('div', { class: 'chips' },
      ...GEARS.map((g) => chip(g, g.id, 'custom' in g.name ? g.name.custom : g.name[lang])),
      chip(custom, 'custom', L.custom),
    ),
    s.gear === 'custom'
      ? h('div', { class: 'editor' },
        h('div', { class: 'colors' },
          color(L.case, 'case'), color(L.keycap, 'keycap'), color(L.mod, 'mod'), color(L.lit, 'lit'),
          color(L.mouse, 'mouse'), color(L.mat, 'mat'),
        ),
        h('div', { class: 'row' },
          h('label', { htmlFor: 'g-mat' }, L.showMat),
          h('input', {
            id: 'g-mat', type: 'checkbox', class: 'switch', checked: custom.showMat,
            onchange: (e: Event) => void patch({ customGear: { ...custom, showMat: (e.target as HTMLInputElement).checked } }),
          }),
        ))
      : null,
  ];
}

function render() {
  L = STRINGS[langOf(s)];
  document.documentElement.lang = langOf(s);
  document.title = `Keymew · ${L.title}`;
  const sleepOpts: [string, string][] = [[ '0', L.never ], ...[1, 2, 3, 5, 10, 15, 30, 60].map((n): [string, string] => [String(n), L.minutes(n)])];
  if (!sleepOpts.some(([v]) => Number(v) === s.sleepMinutes)) sleepOpts.push([String(s.sleepMinutes), L.minutes(s.sleepMinutes)]);
  const mark = coatSwatch(resolveCoat(s));
  mark.setAttribute('class', 'mark');
  const pwHelp = os === 'macos' ? L.detectPasswordsHelp.macos : os === 'linux' ? L.detectPasswordsHelp.linux : L.detectPasswordsHelp.windows;
  const mine = customCoats(s);

  const parts: Child[] = [
    h('header', { class: 'top' },
      mark,
      h('div', {},
        h('h1', {}, `Keymew · ${L.title}`),
        h('p', {}, L.tagline, ' ', h('span', { class: 'pill' }, '● ', L.offline)),
      ),
    ),
    !s.welcomed
      ? h('section', { class: 'card welcome' },
        h('h2', {}, L.welcomeTitle),
        h('p', {}, L.welcomeBody),
        os === 'macos' ? h('p', {}, L.welcomeMac) : null,
        h('div', { class: 'buttons' }, h('button', { class: 'primary', onclick: () => void patch({ welcomed: true }).then(render) }, L.gotIt)),
      )
      : null,
    statusCard(),
    h('section', { class: 'card' },
      h('h2', {}, L.appearance),
      h('div', { class: 'styles', role: 'group', 'aria-label': L.artStyle },
        ...STYLES.map((st) =>
          h('button', {
            class: 'coat', 'aria-pressed': String(s.artStyle === st.id),
            onclick: () => void patch({ artStyle: st.id }).then(render),
          }, coatSwatch(resolveCoat(s), st.id), styleName(st, langOf(s)))),
      ),
      h('div', { class: 'coats', role: 'group', 'aria-label': L.coat }, ...COATS.map(coatButton), ...mine.map(coatButton)),
      h('div', { class: 'buttons' },
        h('button', {
          onclick: () => {
            const cur = resolveCoat(s);
            const isCustom = cur.id.startsWith('custom-');
            draft = { ...cur, id: isCustom ? cur.id : 'custom-draft', name: isCustom ? cur.name : { custom: L.myCat } };
            render();
          },
        }, s.coat.startsWith('custom-') ? `✎ ${coatName(resolveCoat(s), 'en')}` : `+ ${L.mixYourOwn}`),
      ),
      editor(),
      ...gearSection(),
    ),
    h('section', { class: 'card' },
      h('h2', {}, L.sizePos),
      rangeRow(L.size, 'size', 0.5, 2.5, 0.05),
      rangeRow(L.opacity, 'opacity', 0.2, 1, 0.05),
      h('div', { class: 'row stack' },
        h('span', { class: 'label' }, L.position),
        h('div', { class: 'buttons' },
          ...(['tl', 'tr', 'bl', 'br', 'center'] as const).map((c) =>
            h('button', { onclick: () => void invoke('move_cat', { place: c }) }, L.corners[c])),
          h('button', { onclick: () => void invoke('move_cat', { place: 'next-display' }) }, L.nextDisplay),
        ),
      ),
      toggleRow(L.alwaysOnTop, 'alwaysOnTop'),
    ),
    h('section', { class: 'card' },
      h('h2', {}, L.behaviour),
      selectRow(L.sleepAfter, 'sleepMinutes', sleepOpts, Number),
      toggleRow(L.daydream, 'daydream'),
      toggleRow(L.eyeFollow, 'eyeFollow'),
      toggleRow(L.keyLabels, 'keyLabels'),
      toggleRow(L.typingSpeed, 'typingSpeed', L.typingSpeedHelp),
      selectRow(L.legend, 'legend', (['auto', 'us', 'es', 'fr', 'de'] as const).map((k): [string, string] => [k, L.legends[k]])),
      selectRow(L.mouseHand, 'mouseSide', [['right', L.right], ['left', L.left]]),
    ),
    h('section', { class: 'card' },
      h('h2', {}, L.privacy),
      toggleRow(L.privacyMode, 'privacy', L.privacyModeHelp(shortcut('P'))),
      toggleRow(L.detectPasswords, 'detectPasswords', pwHelp),
      h('p', { class: 'note' }, L.whatWeRead),
      toggleRow(L.clickThrough, 'clickThrough', L.clickThroughHelp(shortcut('L'))),
      toggleRow(L.greenScreen, 'greenScreen'),
    ),
    h('section', { class: 'card' },
      h('h2', {}, L.system),
      toggleRow(L.autostart, 'autostart'),
      selectRow(L.language, 'language', (['auto', 'en', 'es'] as const).map((k): [string, string] => [k, L.languages[k]])),
      h('div', { class: 'buttons' },
        h('button', {
          onclick: async () => {
            if (!confirm(L.restoreConfirm)) return;
            s = await invoke<Settings>('reset_settings');
            draft = null;
            render();
          },
        }, L.restore),
        h('button', { class: 'danger', onclick: () => void invoke('quit') }, L.quit),
      ),
    ),
    h('footer', {},
      h('p', {}, L.about),
      h('p', {}, `Keymew ${version} · ${L.website}: `, h('code', {}, 'victor-asenjo.github.io/keymew')),
    ),
  ];
  app.replaceChildren(...parts.filter((p): p is Node | string => Boolean(p)));
}

async function main() {
  s = await invoke<Settings>('get_settings');
  const info = await invoke<{ os: string; version: string }>('app_info');
  os = info.os;
  version = info.version;
  render();
  status = await invoke<InputStatus>('input_status');
  render();
  await listen<Settings>('km-settings', (e) => {
    if (JSON.stringify(e.payload) === JSON.stringify(s)) return;
    s = e.payload;
    if (!(document.activeElement instanceof HTMLInputElement && document.activeElement.type === 'range')) render();
  });
  // Permission or backend status can change while the window is open (macOS grant).
  setInterval(async () => {
    const next = await invoke<InputStatus>('input_status');
    if (JSON.stringify(next) !== JSON.stringify(status)) {
      status = next;
      render();
    }
  }, 2500);
}

main().catch((err) => {
  // Never leave a blank window: show the error and send it to the log.
  const msg = String((err as Error)?.stack ?? err);
  app.replaceChildren(h('section', { class: 'card' }, h('h2', {}, 'Keymew'), h('pre', {}, msg)));
  void invoke('report_error', { message: msg });
});
