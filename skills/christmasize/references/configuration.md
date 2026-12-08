# Configuration

Everything that depends on the host app is in one file, `christmas-mode/config.ts`. It
exports two objects: `christmasConfig` (selectors, keys, dates) and `christmasPalette`
(artwork colours). Edit the values in place; nothing else in the folder needs to change.

## `christmasConfig`

| Setting | Default | Set it to |
| --- | --- | --- |
| `appRootSelector` | `'#root'` | The element the whole app renders into. Vite and Create React App: `#root`. Vue: `#app`. Angular: its root component's tag, usually `app-root`. Next.js pages router: `#__next`. Nuxt: `#__nuxt`. Next.js App Router and SvelteKit have no fixed id: give the outermost layout element an id or a `data-app-root` attribute and select that. Must be inside `<body>`, never `body` itself. |
| `zIndex` | `9999` | The app's highest overlay level, as a number or a CSS value (`'var(--z-overlay)'`). It is used by the blizzard's copy of the page, the bar that ends it, and the canvas in browsers without the top layer. It must be at least as high as the app's dialogs and toasts. |
| `glowZIndex` | `40` | Where the lights' glow sits on a dark page: above the app's sticky headers, below its menus, popovers and dialogs (shadcn/ui and Tailwind apps put those at `z-50`, so `40` fits). A number or a CSS value (`'var(--z-sticky)'`). If a menu or dialog near the top of the window looks tinted, lower it; if a sticky header hides the glow, raise it. |
| `storageKey` | `'christmas-mode'` | The localStorage key for the settings. Follow the app's naming (`'acme-christmas-mode'`, `'acme:christmasMode'`). |
| `liftedSelector` | `'[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], dialog[open]'` | Floating surfaces. Add the app's own if they carry no role (`.modal`, `.dropdown-menu`, `[data-popover]`). An element counts only when it, or its direct wrapper, is `position: fixed`, so in-page lists are ignored. |
| `floatingWrapperSelector` | Radix, Floating UI and Popper wrappers | Add the wrapper element of the app's positioning library if its floating content is positioned with `absolute` inside a wrapper. |
| `lineIconSelector` | `'.lucide, .feather, .tabler-icon, [data-line-icon]'` | The class the app's outline icon set puts on its `<svg>`. Only affects how snow sits on small icons. |
| `season` | 1 December to 6 January | The days Christmas mode starts switched on by default. Both ends are inclusive and it may run over the new year. Outside it the mode is off until someone turns it on. With `availableByDefault: false` the app's own switch decides when, and the season is not used. |
| `respectReducedMotion` | `true` | Keep `true`. With "reduce motion" set in the operating system the mode never starts by itself. |
| `availableByDefault` | `true` | Leave `true`. Set `false` only when the app has its own switch for the whole feature and calls `christmasStore.setAvailable()`; see [integration.md](integration.md). |
| `isAutomatedRun` | `navigator.webdriver`, or `NODE_ENV === 'test'` | Add the app's own test flag if it has one. When it returns true the mode never starts by itself and the welcome is never shown. |
| `getTheme` | `undefined` (detect) | See "Theme" below. |
| `darkSelector`, `lightSelector` | `.dark`, `[data-theme="dark"]`, `[data-mode="dark"]`, `[data-bs-theme="dark"]` and the light equivalents | The marker the app puts on `<html>` or `<body>`. |
| `floorOrnaments` | `false` | `true` adds ornaments that drop to the floor of the window, to push, kick, throw and pop. Off by default: the hanging ornaments are enough for most apps. |
| `ornaments` | `{ initial: 24, step: 12, most: 96 }` | How many floor ornaments there are when shown, how many `addOrnaments()` adds, and the limit. The scene draws 96 at most. Only matters with `floorOrnaments` on. |

## Theme

The snow, the ice and the lights are tuned separately for light and dark pages. The
default snow level is Light in both, until the person picks one.

With `getTheme` left undefined the theme is detected, in this order:

1. `<html>` or `<body>` matches `darkSelector`: dark.
2. `<html>` or `<body>` matches `lightSelector`: light.
3. The page background colour (of `<body>`, then `<html>`) is painted and measured: dark
   if it is dark.
4. No background at all: light.

It is read again whenever any attribute of `<html>` or `<body>` changes, and when the
system colour scheme changes. This covers Tailwind's `dark` class, `next-themes`,
Bootstrap, and apps that only follow `prefers-color-scheme`. If the app marks dark mode
with an attribute of its own (CoreUI's `data-coreui-theme="dark"`, for example), add it
to `darkSelector` and `lightSelector`; it is then picked up live with no other change.

Supply `getTheme` only when none of that is true, for example when the theme is a value
in a store and the page background is set on an inner element:

```ts
import { themeStore } from '@/stores/theme';

export const christmasConfig: ChristmasConfig = {
  // ...
  getTheme: () => (themeStore.get().mode === 'dark' ? 'dark' : 'light'),
};
```

and call `refreshTheme()` (exported from `theme.ts`) wherever the app changes its theme.

If the app has an "Auto" or "System" theme that follows the computer, `getTheme` must
return what is showing now (light or dark), never the setting itself: read the app's
resolved theme, or `matchMedia('(prefers-color-scheme: dark)')` while it is on Auto. The
theme watcher already hears the computer switch between light and dark.

## `christmasPalette`

Artwork colours for the scene, as six-digit hex strings. They are converted to numbers
for WebGL, so CSS variables and other colour syntaxes do not work here.

| Keys | Used for |
| --- | --- |
| `snowLight`, `snowDark` | Flakes and piles per theme: `flake`, `body` (lit snow), `shade` (the side out of the light), `crest` (edge and shadow) |
| `pine`, `frost`, `twig` | The garland's needles (five greens), frosted tips and twigs |
| `wire`, `bulbs` | The light string's wire, and the bulb colours in the order they repeat |
| `red`, `green`, `gold`, `goldPale`, `silver`, `candyWhite` | Baubles, gifts, candy canes, stars, bells, hanging thread, berries |
| `iceLight`, `iceDark`, `iceDeepLight`, `iceDeepDark` | Icicles per theme |
| `frostLight`, `frostDark`, `frostCoreLight`, `frostCoreDark` | Corner frost per theme |

Leave them alone unless the user asks for the decorations in brand colours. If the
repository's linter bans raw colours, register this file as artwork the way the
repository does for charts or illustrations.

## The store

`store.ts` is a small dependency-free store. The interface reads and changes it; nothing
needs configuring, but these are the calls the interface uses.

| Call | Effect |
| --- | --- |
| `christmasStore.getState()` / `subscribe(listener)` | Read the settings, and be told when they change |
| `setEnabled(on)` | Turn the mode on or off. Turning it on from the panel also marks the welcome as seen |
| `setSnow('none' \| 'light' \| 'heavy')` | Pick a snow level (ends a blizzard) |
| `setPiling(on)` | Snow builds up, or only falls past |
| `setBlizzard(on)` | Start or end the blizzard. Never remembered across page loads |
| `blizzardCleared` (state) | True once a running blizzard has left nothing on the page; the interface shows the farewell then |
| `setDecorations(on)`, `setLights(on)` | The garland, and the lights in it |
| `setOrnamentsShown(on)` | The Ornaments switch: the hanging ornaments (and floor ornaments, if on) come or go |
| `addOrnaments()`, `removeOrnaments()` | Optional, for floor ornaments: add `ornaments.step` more, or clear them |
| `sweepAll()` | Blow every pile away |
| `finishIntro()` | Close the welcome for good: effects start, the callout opens |
| `declineIntro()` | "I don't want it": close the welcome for good and turn the mode off for this person |
| `closeHint()` | Close the callout |
| `replayIntro()` | Show the welcome again as on a first visit (for demos and testing) |
| `setAvailable(on)` | Optional: the app's own switch for the whole feature. Off hides the button, the effects and the welcome |
| `adopt(userId, saved)` | Optional: take on a signed-in person's settings from the app's own storage |

Helpers: `welcomeOpen(state)`, `effectsOn(state)`, `snowLevelFor(chosen)`,
`countdown()`, `inSeason(date)`, `christmasSettings(state)`.

Remembered in localStorage: `enabled`, `snow`, `piling`, `decorations`, `lights`,
`ornaments`, `introSeen`, and `owner` (only when the app calls `adopt`). Nothing else
is stored, and nothing leaves the browser unless the app itself is wired to save the
settings for signed-in people ([integration.md](integration.md)).
