/**
 * Everything about Christmas mode that depends on the app it is added to. This is the one
 * file to edit when fitting it to a host app; nothing else in this folder names a colour,
 * a selector or a storage key of its own.
 */

/** A day of the year: month 1 to 12, day 1 to 31. */
export interface SeasonDay {
  month: number;
  day: number;
}

export interface ChristmasConfig {
  /**
   * The element the whole app is rendered into (`#root` for Vite and Create React App,
   * `#__next` for the Next.js pages router, `#app` for Vue, `#svelte` or `body > div` for
   * SvelteKit). The blizzard lays a copy of this element over the page and makes the live
   * one inert while it runs. It must be an element inside `<body>`, never `<body>` itself.
   */
  appRootSelector: string;
  /**
   * Where the layers sit in the stacking order: the blizzard's copy of the page, the bar
   * that ends it, and the canvas in a browser without the popover top layer. Use the app's
   * highest overlay level: a number, or a CSS value such as `var(--z-overlay)`.
   */
  zIndex: number | string;
  /**
   * Where the lights' glow sits on a dark page: a layer over the app that brightens it. Put it
   * above the app's sticky headers and below its menus, popovers and dialogs, which then cover
   * it. A number, or a CSS value such as `var(--z-sticky)`.
   */
  glowZIndex: number | string;
  /** The localStorage key the settings are remembered under. */
  storageKey: string;
  /**
   * Floating surfaces: dialogs, sheets, menus and popovers. The weather passes behind
   * them, their top edge catches snow, and frost and icicles grow on them. An element
   * counts only if it matches this selector and it (or its direct wrapper) is fixed to the
   * window, so a listbox that is part of the page is left alone.
   */
  liftedSelector: string;
  /**
   * Wrappers that positioning libraries put round a floating surface (Radix, Floating UI,
   * Popper). A matching wrapper makes its child count as floating even when the wrapper is
   * positioned with `absolute` instead of `fixed`.
   */
  floatingWrapperSelector: string;
  /**
   * Line icons (Lucide, Feather, Heroicons outline and the like): their drawing starts a
   * little inside the icon's box, so snow sits slightly lower on them than on a filled logo.
   */
  lineIconSelector: string;
  /** Christmas mode starts switched on between these two days (inclusive), until someone chooses otherwise. */
  season: { from: SeasonDay; to: SeasonDay };
  /**
   * With "reduce motion" set in the operating system, Christmas mode stays off until the
   * person turns it on themselves, and what they then turn on stays still where it can.
   */
  respectReducedMotion: boolean;
  /**
   * Whether Christmas mode is offered at all when the page loads. Leave `true` unless the
   * app has its own switch for it (a feature flag, an admin setting): then set `false` and
   * call `christmasStore.setAvailable(true)` once the app knows the answer. While it is
   * not available nobody sees any of it: no button, no effects, no welcome.
   */
  availableByDefault: boolean;
  /**
   * Automated runs (unit tests, end-to-end and screenshot tests) never get the effects or
   * the welcome, so they stay stable. Add the host's own test flag here if it has one.
   */
  isAutomatedRun: () => boolean;
  /**
   * The app's theme, when it cannot be read from the page. Leave undefined to have it
   * detected (see theme.ts): a `dark` class or `data-theme="dark"` on `<html>` or `<body>`,
   * otherwise how dark the page background is. If the app keeps its theme somewhere else,
   * return it here and call `refreshTheme()` from theme.ts whenever it changes.
   */
  getTheme?: (() => 'light' | 'dark') | undefined;
  /** Marks a dark page for the theme detection. Checked on `<html>` and `<body>`. */
  darkSelector: string;
  /** Marks a light page for the theme detection. Checked on `<html>` and `<body>`. */
  lightSelector: string;
  /**
   * Ornaments that drop to the floor of the window, to push, kick, throw and pop. Off by
   * default: the ornaments hanging from the garland are enough for most apps. On, they
   * come and go with the Ornaments switch together with the hanging ones.
   */
  floorOrnaments: boolean;
  /**
   * How many ornaments lie on the floor when they are shown (with `floorOrnaments` on),
   * how many the store's `addOrnaments()` adds, and the most there can be (the scene draws
   * 96 at most).
   */
  ornaments: { initial: number; step: number; most: number };
}

export const christmasConfig: ChristmasConfig = {
  appRootSelector: '#root',
  zIndex: 9999,
  glowZIndex: 40,
  storageKey: 'christmas-mode',
  liftedSelector:
    '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], dialog[open]',
  floatingWrapperSelector:
    '[data-radix-popper-content-wrapper], [data-floating-ui-portal], [data-popper-placement]',
  lineIconSelector: '.lucide, .feather, .tabler-icon, [data-line-icon]',
  season: { from: { month: 12, day: 1 }, to: { month: 1, day: 6 } },
  respectReducedMotion: true,
  availableByDefault: true,
  isAutomatedRun: () => {
    if (typeof navigator !== 'undefined' && navigator.webdriver) return true;
    // Test runners (Vitest, Jest) set this; in a browser there is no `process` and it is skipped.
    const env = (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process?.env;
    return env?.NODE_ENV === 'test';
  },
  getTheme: undefined,
  darkSelector: '.dark, [data-theme="dark"], [data-mode="dark"], [data-bs-theme="dark"]',
  lightSelector: '.light, [data-theme="light"], [data-mode="light"], [data-bs-theme="light"]',
  floorOrnaments: false,
  ornaments: { initial: 24, step: 12, most: 96 },
};

/**
 * Every colour the scene draws with. These are artwork colours, not interface colours:
 * they are passed to WebGL as numbers, so CSS variables do not work here. Keep them as
 * six-digit hex values.
 */
export const christmasPalette = {
  // body = snow in the light, shade = the bank's face out of it, crest = where it meets what
  // it lies on and the shadow it throws. Light-mode snow is white: shade does the work.
  snowLight: { flake: '#AEBBD0', body: '#FFFFFF', shade: '#E6ECF5', crest: '#8496B3' },
  snowDark: { flake: '#FFFFFF', body: '#FFFFFF', shade: '#C6D6EE', crest: '#7594C4' },
  // The garland: its needles (dark to fresh), the frosted tips, the twig and the berries (red).
  pine: ['#0C3520', '#144A2B', '#1D6137', '#2A7A45', '#1A5442'],
  frost: '#EAF2F8',
  twig: '#4A3222',
  // The string of lights: its wire and the bulb colours, in the order they repeat.
  wire: '#1B4D33',
  bulbs: ['#FF2338', '#1FC457', '#FFB01F', '#2B78FF'],
  // The ornaments: glass baubles, gifts, candy canes, the gold of stars, bells and thread.
  red: '#C4122C',
  green: '#0E7A3E',
  gold: '#E6B043',
  goldPale: '#F5D98A',
  silver: '#DCE2EA',
  candyWhite: '#FBFAF7',
  // Ice on dialogs and menus, per theme. Icicles: the tint of the glass. Frost: thin ice is
  // the tint, thick ice the core (white on a dark dialog, pale blue on a white one).
  iceLight: '#C4D8F0',
  iceDark: '#BFDDFF',
  // The sides of an icicle, where the glass bends the view: deeper on a white page, brighter on a dark one.
  iceDeepLight: '#6E93C4',
  iceDeepDark: '#EAF4FF',
  frostLight: '#D2DEEF',
  frostDark: '#A9D2FF',
  frostCoreLight: '#EEF3FA',
  frostCoreDark: '#FFFFFF',
} as const;
