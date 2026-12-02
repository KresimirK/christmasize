/**
 * Christmas mode's settings, remembered per browser. A small store with no dependencies:
 * `getState`, `subscribe` and the actions below. It works with any framework (see the
 * React hooks in the UI templates, which read it with `useSyncExternalStore`).
 */
import { christmasConfig } from './config';
import type { SnowLevel } from './engine/snow';

export type { SnowLevel };

/** A person's own settings: the part of the state that is remembered for them. */
export interface ChristmasSettings {
  enabled: boolean;
  snow: SnowLevel | null;
  piling: boolean;
  decorations: boolean;
  lights: boolean;
  ornaments: number;
  introSeen: boolean;
}

export interface ChristmasState {
  /**
   * Christmas mode is offered at all (see `availableByDefault` in the config, and
   * `setAvailable`). Off, and nobody sees any of it: no button, no effects, no welcome.
   * Never remembered: the app decides it afresh on every page load.
   */
  available: boolean;
  /**
   * Whose settings these are, when the app has told the store (see `adopt`), so the next
   * person on this browser starts fresh. Null in an app that never calls `adopt`.
   */
  owner: string | null;
  enabled: boolean;
  /** The level the person picked; null until they pick one (see `snowLevelFor`). */
  snow: SnowLevel | null;
  /** Snow builds up on the page; off, it only falls past. */
  piling: boolean;
  /** The blizzard is blowing the page apart. Never remembered: a page does not load into one. */
  blizzard: boolean;
  /** The blizzard has torn everything off the page; only true while one is running. */
  blizzardCleared: boolean;
  /** The pine garland along the top of the window. */
  decorations: boolean;
  /** The string of lights in the garland. */
  lights: boolean;
  /** How many ornaments lie on the floor of the window. */
  ornaments: number;
  /** The welcome has been shown and closed. */
  introSeen: boolean;
  /** The callout pointing at the Christmas mode button is showing (after the welcome closes). */
  hintOpen: boolean;
  /** Goes up by one each time "Clear all" is pressed; the scene clears its piles on a change. */
  sweeps: number;
}

/** The settings of whoever is using the app, as plain data: what to save for them. */
export function christmasSettings(current: ChristmasState): ChristmasSettings {
  return {
    enabled: current.enabled,
    snow: current.snow,
    piling: current.piling,
    decorations: current.decorations,
    lights: current.lights,
    ornaments: current.ornaments,
    introSeen: current.introSeen,
  };
}

export const isAutomatedRun = (): boolean => christmasConfig.isAutomatedRun();

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Whether a date falls in the season in the config, which may run over the new year. */
export function inSeason(date: Date): boolean {
  const { from, to } = christmasConfig.season;
  const today = (date.getMonth() + 1) * 100 + date.getDate();
  const start = from.month * 100 + from.day;
  const end = to.month * 100 + to.day;
  return start <= end ? today >= start && today <= end : today >= start || today <= end;
}

/**
 * Christmas mode starts switched on during the season, until someone chooses otherwise;
 * from then on their own choice is what is remembered. When the app has its own switch for
 * it (`availableByDefault: false`), that switch decides when, so it starts on whatever the
 * date. It never starts by itself in an automated run, or for someone who has asked their
 * system for less motion.
 */
function startsOn(): boolean {
  if (isAutomatedRun()) return false;
  if (christmasConfig.respectReducedMotion && prefersReducedMotion()) return false;
  return !christmasConfig.availableByDefault || inSeason(new Date());
}

/** How Christmas mode starts for someone who has never touched it. */
function freshSettings(): ChristmasSettings {
  return {
    enabled: startsOn(),
    snow: null,
    piling: true,
    decorations: true,
    lights: false,
    ornaments: Math.min(christmasConfig.ornaments.initial, christmasConfig.ornaments.most),
    introSeen: false,
  };
}

function initialState(): ChristmasState {
  return {
    available: christmasConfig.availableByDefault,
    owner: null,
    ...freshSettings(),
    blizzard: false,
    blizzardCleared: false,
    hintOpen: false,
    sweeps: 0,
  };
}

const SNOW_LEVELS: SnowLevel[] = ['none', 'light', 'heavy'];

/**
 * Settings read from somewhere that cannot be trusted to hold the right shape (storage, a
 * server): anything that is not the right kind of value is left out.
 */
function validSettings(from: unknown): Partial<ChristmasSettings> {
  if (!from || typeof from !== 'object') return {};
  const given = from as { [K in keyof ChristmasSettings]?: unknown };
  const out: Partial<ChristmasSettings> = {};
  if (typeof given.enabled === 'boolean') out.enabled = given.enabled;
  if (given.snow === null || SNOW_LEVELS.includes(given.snow as SnowLevel)) {
    out.snow = given.snow as SnowLevel | null;
  }
  if (typeof given.piling === 'boolean') out.piling = given.piling;
  if (typeof given.decorations === 'boolean') out.decorations = given.decorations;
  if (typeof given.lights === 'boolean') out.lights = given.lights;
  if (typeof given.ornaments === 'number' && Number.isFinite(given.ornaments)) {
    out.ornaments = Math.max(
      0,
      Math.min(christmasConfig.ornaments.most, Math.round(given.ornaments))
    );
  }
  if (typeof given.introSeen === 'boolean') out.introSeen = given.introSeen;
  return out;
}

/** What this browser remembered: the settings, and whose they are. */
function remembered(): Partial<ChristmasSettings> & { owner?: string } {
  try {
    const raw = window.localStorage.getItem(christmasConfig.storageKey);
    if (!raw) return {};
    const stored: unknown = JSON.parse(raw);
    const owner = (stored as { owner?: unknown } | null)?.owner;
    return { ...validSettings(stored), ...(typeof owner === 'string' ? { owner } : {}) };
  } catch {
    // No storage (private mode, a locked-down browser): the settings last for this visit.
    return {};
  }
}

let state: ChristmasState =
  typeof window === 'undefined' ? initialState() : { ...initialState(), ...remembered() };
const listeners = new Set<() => void>();

function set(change: Partial<ChristmasState>) {
  state = { ...state, ...change };
  if (!state.blizzard) state.blizzardCleared = false;
  try {
    const keep = { owner: state.owner, ...christmasSettings(state) };
    window.localStorage.setItem(christmasConfig.storageKey, JSON.stringify(keep));
  } catch {
    // Nothing to do: see `remembered`.
  }
  for (const listener of [...listeners]) listener();
}

/** What a server render shows: switched off, until the browser has read what it remembers. */
const serverState: ChristmasState = { ...initialState(), enabled: false };

export const christmasStore = {
  getState: (): ChristmasState => state,
  getServerState: (): ChristmasState => serverState,
  /**
   * For an app with its own switch for Christmas mode (a feature flag, an admin setting):
   * say whether it is offered. See `availableByDefault` in the config.
   */
  setAvailable: (available: boolean) =>
    set(available ? { available } : { available, blizzard: false, hintOpen: false }),
  /**
   * For an app that keeps each person's settings somewhere of its own (its server): takes
   * on a person's settings. `saved` is what the app has stored for them, or null if
   * nothing yet. What the app has wins; with nothing there, they keep what this browser
   * holds if it is theirs (or nobody's yet), and anyone else starts fresh.
   */
  adopt: (owner: string, saved: unknown) => {
    if (saved) set({ ...freshSettings(), ...validSettings(saved), owner });
    else if (state.owner === null || state.owner === owner) set({ owner });
    else set({ ...freshSettings(), owner, hintOpen: false });
  },
  /** Calls `listener` after every change; returns the function that stops it. */
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  /**
   * Turning it on from the settings panel also counts as having seen the welcome: whoever
   * found the switch does not need to be told where it is.
   */
  setEnabled: (enabled: boolean) =>
    set(enabled ? { enabled, blizzard: false, introSeen: true } : { enabled, blizzard: false }),
  setSnow: (snow: SnowLevel) => set({ snow, blizzard: false }),
  setPiling: (piling: boolean) => set({ piling }),
  setBlizzard: (blizzard: boolean) => set({ blizzard }),
  /** Called by the overlay once the blizzard has left nothing on the page. */
  markBlizzardCleared: () => set({ blizzardCleared: true }),
  setDecorations: (decorations: boolean) => set({ decorations }),
  setLights: (lights: boolean) => set({ lights }),
  addOrnaments: () =>
    set({
      ornaments: Math.min(
        christmasConfig.ornaments.most,
        state.ornaments + christmasConfig.ornaments.step
      ),
    }),
  removeOrnaments: () => set({ ornaments: 0 }),
  /** The Ornaments switch: puts the usual number back, or takes them all away. */
  setOrnamentsShown: (shown: boolean) =>
    set({ ornaments: shown ? Math.max(1, christmasConfig.ornaments.initial) : 0 }),
  /** Closes the welcome for good, starts the effects and points at the Christmas mode button. */
  finishIntro: () => set({ introSeen: true, hintOpen: true }),
  /**
   * "I don't want it": closes the welcome for good and turns Christmas mode off for this
   * person. The Christmas mode button still turns it back on.
   */
  declineIntro: () => set({ introSeen: true, hintOpen: false, enabled: false, blizzard: false }),
  /** Shows the welcome again, as on a first visit (for demos and testing). */
  replayIntro: () => set({ enabled: true, introSeen: false, hintOpen: false, blizzard: false }),
  closeHint: () => set({ hintOpen: false }),
  sweepAll: () => set({ sweeps: state.sweeps + 1 }),
};

/** The snow level in use: the person's own choice, or Light until they make one. */
export function snowLevelFor(chosen: SnowLevel | null): SnowLevel {
  return chosen ?? 'light';
}

/** The welcome is showing: offered, on, not yet seen, and not an automated run. */
export function welcomeOpen(current: ChristmasState): boolean {
  return current.available && current.enabled && !current.introSeen && !isAutomatedRun();
}

/** The effects are running: offered, on, and the welcome is out of the way. */
export function effectsOn(current: ChristmasState): boolean {
  return current.available && current.enabled && (current.introSeen || isAutomatedRun());
}

/** "24 days until Christmas", for the settings panel. */
export function countdown(now = new Date()): string {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const christmas = new Date(today.getFullYear(), 11, 25);
  if (today > christmas) christmas.setFullYear(christmas.getFullYear() + 1);
  const days = Math.round((christmas.getTime() - today.getTime()) / 86_400_000);
  if (days === 0) return 'Merry Christmas';
  return days === 1 ? '1 day until Christmas' : `${days} days until Christmas`;
}
