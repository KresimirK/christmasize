/**
 * Christmas mode's interface with no framework and no component library: the button for
 * the top bar with its settings panel, the one-time welcome, the callout that points at
 * the button, and the bar that ends a blizzard. Everything is built with DOM calls (no
 * HTML strings) from native, accessible controls, and styled by christmas-ui.css.
 *
 * Call `mountChristmasMode({ buttonHost })` once when the app starts. `buttonHost` is the
 * element in the top bar the button is added to. The function returned takes it all away.
 *
 * In a framework without bundled templates (Vue, Svelte, Angular, Solid) either call this
 * from the root component's mount hook, or use it as the reference for components written
 * with the framework's own tools: the store calls and the behaviour are the same.
 */
import { christmasConfig } from '../config';
import { mountChristmasOverlay } from '../overlay';
import {
  christmasStore,
  countdown,
  effectsOn,
  snowLevelFor,
  welcomeOpen,
  type SnowLevel,
} from '../store';
import { christmasTheme } from '../theme';

export interface ChristmasUiOptions {
  /** The element in the top bar that the Christmas mode button is added to, or a selector for it. */
  buttonHost: Element | string;
}

type Child = Node | string | null | false;

interface Props {
  class?: string;
  text?: string;
  attrs?: Record<string, string>;
  on?: Record<string, (event: Event) => void>;
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.class) el.className = props.class;
  if (props.text) el.textContent = props.text;
  for (const [name, value] of Object.entries(props.attrs ?? {})) el.setAttribute(name, value);
  for (const [name, handler] of Object.entries(props.on ?? {})) el.addEventListener(name, handler);
  for (const child of children) if (child) el.append(child);
  return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function snowflakeIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('data-line-icon', '');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute(
    'd',
    'M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5'
  );
  svg.append(path);
  return svg;
}

// Anyone's work, anywhere, gone in the storm: a joke for every desk, not one trade.
const FAREWELL_LINES = ["Well, that's all my work gone.", 'Out of office, I guess.'];
/** Seconds between one letter appearing and the next, and the pause between the lines. */
const FAREWELL_PACE = 0.032;
const FAREWELL_PAUSE = 0.28;

/**
 * What the blizzard leaves on the empty page: two lines typed out letter by letter, like a
 * typewriter, in the page's own font, and a shrug underneath.
 */
function farewell(): HTMLElement {
  const writing = h(
    'p',
    { class: 'christmas-farewell-writing' },
    // Read out whole by screen readers; the letters are only for the eye.
    h('span', { class: 'christmas-farewell-said', text: FAREWELL_LINES.join(' ') })
  );
  let written = 0;
  FAREWELL_LINES.forEach((line, row) => {
    const start = written * FAREWELL_PACE + row * FAREWELL_PAUSE;
    const text = h('span', { class: 'christmas-farewell-line', attrs: { 'aria-hidden': 'true' } });
    Array.from(line).forEach((letter, index) => {
      const one = document.createElement('span');
      one.textContent = letter;
      one.style.animationDelay = `${start + index * FAREWELL_PACE}s`;
      text.append(one);
    });
    writing.append(text);
    written += line.length;
  });
  const shrug = h('p', {
    class: 'christmas-farewell-shrug',
    text: '¯\\_(ツ)_/¯',
    attrs: { 'aria-hidden': 'true' },
  });
  shrug.style.animationDelay = `${written * FAREWELL_PACE + FAREWELL_PAUSE + 0.7}s`;
  return h('div', { class: 'christmas-farewell' }, writing, shrug);
}

let ids = 0;

/** A labelled on/off switch: a native checkbox, announced as a switch. */
function makeSwitch(label: string, onChange: (on: boolean) => void, visibleLabel = false) {
  const id = `christmas-switch-${++ids}`;
  const input = h('input', {
    class: 'christmas-switch',
    attrs: { type: 'checkbox', role: 'switch', id, ...(visibleLabel ? {} : { 'aria-label': label }) },
    on: { change: () => onChange(input.checked) },
  });
  const text = visibleLabel
    ? h('label', { class: 'christmas-switch-label', text: label, attrs: { for: id } })
    : null;
  return { input, nodes: [text, input] as Child[] };
}

/** One line of the panel: a title with a short description, and its controls. */
function row(title: string, description: string, controls: Child[], footer?: Node) {
  return h(
    'div',
    { class: 'christmas-row' },
    h(
      'div',
      { class: 'christmas-row-main' },
      h(
        'div',
        { class: 'christmas-row-text' },
        h('div', { class: 'christmas-row-title', text: title }),
        h('div', { class: 'christmas-row-description', text: description })
      ),
      h('div', { class: 'christmas-row-controls' }, ...controls)
    ),
    footer ?? null
  );
}

export function mountChristmasMode(options: ChristmasUiOptions): () => void {
  const host =
    typeof options.buttonHost === 'string'
      ? document.querySelector(options.buttonHost)
      : options.buttonHost;
  if (!host) throw new Error('Christmas mode: the element for its button was not found.');

  const layer = String(christmasConfig.zIndex);
  const stopOverlay = mountChristmasOverlay();

  // ── The button and its panel ─────────────────────────────────────────────
  const button = h(
    'button',
    {
      class: 'christmas-button',
      attrs: {
        type: 'button',
        'aria-label': 'Christmas mode',
        title: 'Christmas mode',
        'aria-haspopup': 'dialog',
        'aria-expanded': 'false',
      },
    },
    snowflakeIcon()
  );
  host.append(button);

  const power = h('button', {
    class: 'christmas-action',
    attrs: { type: 'button' },
    on: {
      click: () => christmasStore.setEnabled(!christmasStore.getState().enabled),
    },
  });
  const countdownText = h('div', { class: 'christmas-row-description', text: countdown() });
  const header = h(
    'div',
    { class: 'christmas-row christmas-row-plain' },
    h(
      'div',
      { class: 'christmas-row-main' },
      h(
        'div',
        { class: 'christmas-row-text' },
        h('div', { class: 'christmas-row-title', text: 'Christmas mode' }),
        countdownText
      ),
      h('div', { class: 'christmas-row-controls' }, power)
    )
  );

  const levels: [value: SnowLevel | 'blizzard', label: string][] = [
    ['none', 'None'],
    ['light', 'Light'],
    ['heavy', 'Heavy'],
    ['blizzard', 'Blizzard'],
  ];
  const radios = new Map<string, HTMLInputElement>();
  const segmented = h('div', {
    class: 'christmas-segmented',
    attrs: { role: 'radiogroup', 'aria-label': 'Snow' },
  });
  for (const [value, label] of levels) {
    const input = h('input', {
      attrs: { type: 'radio', name: 'christmas-snow', value },
      on: {
        change: () => {
          if (value === 'blizzard') {
            // The blizzard takes the whole page: the panel gets out of its way.
            setPanel(false);
            christmasStore.setBlizzard(true);
          } else {
            christmasStore.setSnow(value);
          }
        },
      },
    });
    radios.set(value, input);
    segmented.append(h('label', {}, input, h('span', { text: label })));
  }

  const piling = makeSwitch('Piling', christmasStore.setPiling, true);
  const garland = makeSwitch('Garland', christmasStore.setDecorations);
  const lights = makeSwitch('Lights', christmasStore.setLights);
  const ornamentsSwitch = makeSwitch('Ornaments', christmasStore.setOrnamentsShown);
  const sweep = h('button', {
    class: 'christmas-action',
    text: 'Clear all',
    attrs: { type: 'button' },
    on: { click: christmasStore.sweepAll },
  });
  const settings = h(
    'div',
    { class: 'christmas-settings' },
    row('Snow', 'How hard it comes down.', piling.nodes, segmented),
    row('Garland', 'Fresh pine, nothing to vacuum.', garland.nodes),
    row('Lights', "Already untangled. You're welcome.", lights.nodes),
    row('Ornaments', 'They swing as you pass.', ornamentsSwitch.nodes),
    row('Sweep snow', 'Move the mouse fast, or hold Shift.', [sweep])
  );

  const panel = h(
    'div',
    {
      class: 'christmas-panel',
      attrs: { role: 'dialog', 'aria-label': 'Christmas mode', hidden: '' },
    },
    header,
    settings
  );
  panel.style.zIndex = layer;
  document.body.append(panel);

  const place = (el: HTMLElement, gap: number) => {
    const at = button.getBoundingClientRect();
    el.style.top = `${Math.round(at.bottom + gap)}px`;
    el.style.right = `${Math.max(16, Math.round(window.innerWidth - at.right))}px`;
  };

  let panelOpen = false;
  function setPanel(open: boolean, returnFocus = true) {
    if (open === panelOpen) return;
    panelOpen = open;
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) {
      christmasStore.closeHint();
      countdownText.textContent = countdown();
      place(panel, 8);
      power.focus();
    } else if (returnFocus) {
      button.focus();
    }
  }
  button.addEventListener('click', () => setPanel(!panelOpen));
  const onOutside = (event: PointerEvent) => {
    const target = event.target as Node;
    if (panelOpen && !panel.contains(target) && !button.contains(target)) setPanel(false, false);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    const state = christmasStore.getState();
    if (effectsOn(state) && state.blizzard) christmasStore.setBlizzard(false);
    else if (panelOpen) setPanel(false);
    else if (state.hintOpen) christmasStore.closeHint();
  };
  const onResize = () => {
    if (panelOpen) place(panel, 8);
    if (!callout.hidden) place(callout, 12);
  };
  document.addEventListener('pointerdown', onOutside, true);
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize);

  // ── The callout that points at the button once the welcome has closed ────
  const callout = h(
    'div',
    {
      class: 'christmas-callout',
      attrs: { role: 'dialog', 'aria-label': 'Where to change Christmas mode', hidden: '' },
    },
    h('p', { class: 'christmas-callout-title', text: 'Change it here' }),
    h('p', {
      class: 'christmas-callout-text',
      text: 'Turn the effects off, or change the snow and the ornaments, from this snowflake at any time.',
    }),
    h(
      'div',
      { class: 'christmas-callout-actions' },
      h('button', {
        class: 'christmas-action',
        text: 'Got it',
        attrs: { type: 'button' },
        on: { click: christmasStore.closeHint },
      })
    )
  );
  callout.style.zIndex = layer;
  document.body.append(callout);

  // ── The welcome: a native modal dialog, shown once ───────────────────────
  const start = h('button', {
    class: 'christmas-action christmas-action-primary',
    text: 'Let it snow',
    attrs: { type: 'button' },
    // Straight to the store, which closes the dialog: the effects start on the press itself,
    // not when the browser gets round to reporting the dialog closed.
    on: { click: christmasStore.finishIntro },
  });
  // "I don't want it": Christmas mode off for this person; the button in the top bar turns it on again.
  const decline = h('button', {
    class: 'christmas-action',
    text: "I don't want it",
    attrs: { type: 'button' },
    on: { click: christmasStore.declineIntro },
  });
  const welcome = h(
    'dialog',
    { class: 'christmas-welcome', attrs: { 'aria-labelledby': 'christmas-welcome-title' } },
    h('h2', { text: 'Christmas is here', attrs: { id: 'christmas-welcome-title' } }),
    h('p', {
      text: 'The app has dressed up for the season. Snow settles on the screen, a garland hangs along the top and there are ornaments to play with. Everything still works as it always does, and you can turn the effects off, or play with them, from the snowflake button at the top. Have fun, and Merry Christmas!',
    }),
    h('div', { class: 'christmas-welcome-actions' }, decline, start)
  );
  // Closing it any other way (Escape) starts the effects too. Not when the store closed it
  // (the mode was switched off or withdrawn): then the welcome is still to come.
  const onWelcomeClosed = () => {
    if (welcomeOpen(christmasStore.getState())) christmasStore.finishIntro();
  };
  welcome.addEventListener('close', onWelcomeClosed);
  document.body.append(welcome);

  // ── The way out of the blizzard ──────────────────────────────────────────
  const stopBlizzard = h('button', {
    class: 'christmas-action christmas-action-primary',
    text: 'Switch off blizzard',
    attrs: { type: 'button' },
    on: { click: () => christmasStore.setBlizzard(false) },
  });
  const bar = h(
    'div',
    { class: 'christmas-blizzard-bar', attrs: { hidden: '' } },
    h(
      'div',
      { class: 'christmas-blizzard-bar-inner', attrs: { role: 'status' } },
      h('span', { text: 'Blizzard' }),
      stopBlizzard
    )
  );
  bar.style.zIndex = layer;
  // At the end of <body>, after the blizzard's copy of the page, so it stays in front of it.
  document.body.append(bar);
  // Written once the blizzard has left nothing on the page; taken away when it ends.
  let goodbye: HTMLElement | null = null;

  // ── Keeping it all in step with the settings ─────────────────────────────
  const surfaces = [button, panel, callout, welcome, bar];
  const update = () => {
    const state = christmasStore.getState();
    const theme = christmasTheme.get();
    for (const surface of surfaces) surface.setAttribute('data-christmas-theme', theme);

    // Not offered (the app's own switch for it is off): no button, and nothing open.
    button.hidden = !state.available;
    if (!state.available && panelOpen) setPanel(false, false);
    button.classList.toggle('christmas-button-on', state.enabled);
    power.textContent = state.enabled ? 'Turn off' : 'Turn on';
    power.classList.toggle('christmas-action-primary', !state.enabled);
    settings.hidden = !state.enabled;
    const level = state.blizzard ? 'blizzard' : snowLevelFor(state.snow);
    for (const [value, input] of radios) input.checked = value === level;
    piling.input.checked = state.piling;
    garland.input.checked = state.decorations;
    lights.input.checked = state.lights;
    ornamentsSwitch.input.checked = state.ornaments > 0;

    if (welcomeOpen(state) && !welcome.open) {
      welcome.showModal();
      start.focus();
    } else if (!welcomeOpen(state) && welcome.open) {
      welcome.close();
    }

    const hint = state.available && state.hintOpen;
    if (callout.hidden === hint) {
      callout.hidden = !hint;
      if (hint) place(callout, 12);
    }

    const storm = effectsOn(state) && state.blizzard;
    if (bar.hidden === storm) {
      bar.hidden = !storm;
      if (storm) stopBlizzard.focus();
    }
    if (storm && state.blizzardCleared && !goodbye) {
      goodbye = farewell();
      goodbye.style.zIndex = layer;
      goodbye.setAttribute('data-christmas-theme', theme);
      bar.before(goodbye);
    } else if (goodbye && !(storm && state.blizzardCleared)) {
      goodbye.remove();
      goodbye = null;
    }
  };
  const stopStore = christmasStore.subscribe(update);
  const stopTheme = christmasTheme.subscribe(update);
  update();

  return () => {
    stopStore();
    stopTheme();
    stopOverlay();
    document.removeEventListener('pointerdown', onOutside, true);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
    welcome.removeEventListener('close', onWelcomeClosed);
    if (welcome.open) welcome.close();
    goodbye?.remove();
    for (const surface of surfaces) surface.remove();
  };
}
