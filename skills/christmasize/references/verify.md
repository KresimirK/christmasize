# Verify, troubleshoot, remove

## 1. Static checks

Run the repository's own commands, in this order, and fix what they report in the files
you added. A step the repository has no command for is skipped: say so in the report,
and do not add a type-checker or a linter to the project for this.

1. Type-check (`tsc --noEmit`, `vue-tsc`, or the project's script). A JavaScript project
   has none: the build in step 3 is what proves the copied TypeScript compiles.
2. Lint and format, with the project's own configuration, on the files you added or
   changed. Do not widen the configuration to cover the copied engine: it is finished
   source, and a linter that already covers it and objects is handled by rule 1 of the
   skill.

   If the skill itself was installed inside this repository (`.claude/skills/` or
   `.agents/skills/`), a whole-repository lint or format command (`eslint .`,
   `biome lint .`, `prettier --check .`) may also scan the skill's own files there.
   Those results are about the installed skill, not the app: do not change the app's
   configuration or the skill's files for them. Run the check on the app's source folders
   instead, and tell the user in the report that the skill folder is being picked up and
   that installing the skill for their user (not inside the project) avoids it.
   If the app's `tsconfig` turns on `noUncheckedIndexedAccess`, the engine's number
   arrays raise many "possibly undefined" errors in its inner loops. That code is
   finished and type-checked: add `// @ts-nocheck` as the first line of each engine file
   the errors name, and list them in the report. Every other strict option, including
   `noPropertyAccessFromIndexSignature` and `exactOptionalPropertyTypes`, passes as is.
3. Build. If the build script runs something first that needs a browser or a server
   (a `prebuild` that runs the tests), run the bundler's own build command directly.
   The engine must come out as its own chunk (a file containing three.js that is
   not part of the main bundle), about 640 kB before compression. A bundler warning
   about that chunk's size is expected: it is three.js, loaded only when the mode is
   on. If it was merged into the main bundle instead, something imports `./engine`
   statically: only `overlay.ts` may import it, with `import()`.
4. The existing unit tests, if the root layout or top bar you edited has any.
5. Look at the lockfile diff. Installing `three` should only add entries; some package
   manager versions also rewrite unrelated ones. Do not hand-edit the lockfile: mention
   it in the report so the developer can decide.

## 2. In a browser

Start the app the way the repository says to and open a page that has the top bar.

Two things first:

- **Out of season the mode is off.** Before 1 December and after 6 January nothing
  shows until it is turned on from the snowflake button. To see the first-visit welcome
  out of season, temporarily set `season` in `config.ts` to the whole year
  (`from: { month: 1, day: 1 }, to: { month: 12, day: 31 }`), remove the storage key and
  reload. Put the dates back afterwards.
- **An automated browser is treated as a test run.** When `navigator.webdriver` is true
  (Playwright, Puppeteer, Selenium, most agent-driven browsers) the mode does not start
  by itself and the welcome is never shown. That is intended. Turn the mode on from the
  panel to check the effects; to check the welcome, temporarily make `isAutomatedRun`
  in `config.ts` return `false`, and put it back afterwards. The same applies when the
  system has "reduce motion" on.

To start from a clean slate at any point: remove the storage key (the `storageKey`
value from `config.ts`) from localStorage and reload.

Checklist:

| # | Do | Expect |
| --- | --- | --- |
| 1 | Load the app with no stored settings, in season | The welcome dialog with "I don't want it" and "Let it snow", the app behind it, no snow yet, no canvas in the page |
| 2 | Press "Let it snow" | The dialog closes; snow starts from the top; the garland drops in from above, lands slightly slack and is pulled level, with ornaments hanging from it; a callout points at the snowflake button |
| 3 | Press "Got it" | The callout closes |
| 4 | Wait about 20 seconds | Snow lies on headings, buttons and card edges, and along the bottom of the window |
| 5 | Click through the app normally | Everything works; the canvas takes no clicks |
| 6 | Open the snowflake panel | It matches the app's other popovers; flakes pass behind it, not over it |
| 7 | Switch between None, Light and Heavy; switch Piling off and on | The fall changes; with Piling off the piles blow away |
| 8 | Switch Garland off and on; switch Lights on | The garland is lifted away and drops back in, slack, then pulled level; the lights drop in the same way and their bulbs come on once they have landed, then blink, chase and fade in turn, and the glow under them follows. In dark mode the glow is soft pools of the bulbs' colours that fade into the page with no visible edge, band or stripe, and menus and dialogs near the top are not tinted |
| 9 | Switch Ornaments off, then on | The hanging ornaments leave, then come back (with `floorOrnaments` on, the floor ones too) |
| 10 | "Clear all"; then move the mouse fast across a pile | Piles blow away |
| 11 | Switch the app's theme | Snow, piles and ice change with it; the picker follows if no level was chosen |
| 12 | Open one of the app's own dialogs and leave it open | Snow passes behind it; frost and icicles grow on it |
| 13 | Choose Blizzard | The panel closes, the page comes apart piece by piece, a bar appears at the bottom with focus on its button |
| 14 | Let the blizzard run until the page is empty (about half a minute) | Two lines are typed out in the middle, then a shrug |
| 15 | Press "Switch off blizzard" (repeat with Escape) | The page is back exactly as it was and is usable |
| 16 | Reload | No welcome; the mode is on with the same settings |
| 17 | "Turn off" in the panel, reload | No canvas in the page; the app is as it was before the skill |
| 18 | Clear the stored settings, reload, press "I don't want it" | The dialog closes, nothing snows, the mode is off; the snowflake button turns it back on with no welcome |
| 19 | Check the browser console throughout | No errors or warnings from these files |

If you cannot drive a browser, do section 1, then give the user this checklist and say
clearly that the visual check has not been done.

## 3. Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Nothing happens after "Let it snow" or "Turn on" | Look for a `<canvas data-christmas-canvas>` at the end of `<body>`. If it is missing, the engine chunk failed to load (check the network tab and the bundler's handling of dynamic `import()`), or WebGL is unavailable (expected in some virtual machines and headless browsers) |
| The mode never starts by itself | Out of season, an automated browser, or reduced motion: all intended. See the two notes above |
| No snowflake button at all | `availableByDefault` is `false` in `config.ts` and nothing has called `setAvailable(true)`; see [integration.md](integration.md) |
| Flakes fall over an open menu or dialog | Its element does not match `liftedSelector`, or neither it nor its direct wrapper is `position: fixed`. Extend `liftedSelector` / `floatingWrapperSelector` |
| The whole canvas is blank while a certain element is on screen | A full-window element matches `liftedSelector` (for example a page-level `role="dialog"` wrapper). Narrow the selector |
| Snow is the wrong colour for the theme, or the picker shows the wrong default | Theme detection read the page wrongly. Set `darkSelector` or supply `getTheme`; see [configuration.md](configuration.md) |
| The blizzard does nothing | `appRootSelector` matches no element, or matches `<body>`. Point it at the app's root element inside `<body>` |
| In the blizzard the copy of the page looks different from the page | The app root is styled through a selector the copy does not match. Add the missing property to `ROOT_STYLES` in `blizzard.ts`, or style the root by class instead of id |
| The blizzard bar is behind the copy of the page, or cannot be pressed | The bar is rendered inside the app root, or with a lower z-index than `christmasConfig.zIndex`. Render it at the end of `<body>` with that z-index |
| No snow on some text or cards | Elements under 9px text, mostly transparent elements and anything inside `canvas`, `video` or `iframe` hold no snow by design |
| Hydration warning on a server-rendered app | A Christmas mode component rendered on the server with browser state. Use the hooks from `useChristmas.ts` (they report "off" on the server) and mount from a client component |
| Type errors inside `engine/` about three.js | `@types/three` is missing or far from the installed `three` version. Install matching versions |
| Lint errors about raw colours in `config.ts` | Register the file as artwork in the linter's configuration; do not move the colours into CSS variables |

## 4. Remove

To take Christmas mode out of an app again:

1. Remove the two mount points (root layout and top bar).
2. Delete the `christmas-mode` folder.
3. Uninstall `three` and `@types/three`, if nothing else in the app uses them.
4. If shadcn/ui components were added only for this, remove the ones nothing else uses.
5. Optional: the settings key stays in visitors' localStorage; it is a few bytes and
   harmless. To clear it, ship `localStorage.removeItem('<storageKey>')` once.

To switch it off without deleting anything, remove only the two mount points: nothing
else in the folder runs unless they are there.
