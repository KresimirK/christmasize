# Path A: build the interface from the app's own components

For an app with a design system, its own component set, or a third-party component
library. The interface must look like it was always part of the app: its buttons, its
popover, its switch, its dialog, its tokens, its icons.

## Before writing

1. Read the design system's own guidance first (docs, a component manifest, Storybook,
   lint rules) and follow it. If it is a closed set, use only what it offers.
2. Find the app's component for each role below. Look at how an existing feature uses
   it and copy that usage, including sizes and variants.
3. Use `assets/ui-shadcn/` as the reference for structure and behaviour, even in another
   framework. In a React app start from those files and replace the imports and class
   names; `useChristmas.ts` and `ChristmasMode.tsx` usually need no change at all.

| Role | Used for | If the app has none |
| --- | --- | --- |
| Icon button | The Christmas mode button | The app's plain button with an icon and an `aria-label` |
| Popover (or dropdown panel) | The settings panel | A menu or a small non-modal dialog anchored to the button |
| Button | Turn on/off, Clear all, Got it, I don't want it, Let it snow, Switch off blizzard | Required |
| Switch | Piling, Garland, Lights, Ornaments | A checkbox |
| Segmented control, toggle group or tabs-style picker | Snow: None, Light, Heavy, Blizzard | A radio group, or a select |
| List row / item with leading icon, title, description and trailing control | Each line of the panel | A flex row built with the app's spacing and text tokens |
| Dialog (modal) | The welcome | Required; every design system has one |
| Callout, coach mark or tooltip-style popover | "Change it here" | A second popover anchored to the button, in the accent colour |
| Toast-like surface or card | The blizzard bar | A bordered, elevated surface from the app's tokens |

If a role has no component and no acceptable fallback, stop and tell the user what is
missing rather than inventing a new component or a one-off style.

### When a component almost fits

The parts need a few things not every component offers: a popover that can be opened
and closed from code (the panel closes itself when Blizzard is chosen), a popover that
stays open until its button is pressed (the callout), a dialog that reports being
closed by any route.

- First look for an existing option: a controlled `open` prop, a `modal`/`persistent`
  flag, an initial-focus setting, a close event.
- If there is none, do not change the shared component. Build that one part as a small
  local element in the Christmas mode `ui` folder, with plain markup, the app's tokens
  and the behaviour described below (`assets/ui-plain/christmas-ui.ts` shows each part
  built from native elements). Say so in the report.
- Only where the repository's own rules let feature work extend shared components, a
  backwards-compatible addition (a new optional prop) is acceptable. List it in the
  report.

Component libraries bind form controls their own way: a radio group or segmented
control may ignore a plain `checked` or `value` prop and want its own binding (`group`,
`v-model`, `[(ngModel)]`). Bind the snow picker and the switches the library's way, and
confirm in the browser that the current level shows as selected.

### When the app lacks something small

- No icon set: draw one small inline SVG snowflake using `currentColor` for the button,
  and leave the row icons out.
- No shadow or elevation tokens: a border from the app's tokens is enough for the
  blizzard bar and the callout.
- No "on accent" button style for the callout's "Got it": use the app's secondary or
  outline button on the accent surface, checking it is readable in both themes.

## The four parts

Text in quotes is the wording to use (adapt it only to the app's language or voice).

### 1. Button and settings panel

- An icon button with a snowflake icon, `aria-label` "Christmas mode", placed with the
  other global icon buttons. When the mode is on, the icon takes the app's accent colour.
  Render nothing at all while `state.available` is false (it is true unless the app
  has wired its own switch; see [integration.md](integration.md)).
- Pressing it opens the panel and closes the callout (`closeHint()`).
- Panel, top to bottom:
  1. Header row: "Christmas mode", under it `countdown()` ("24 days until Christmas"),
     and a button "Turn off" / "Turn on" that calls `setEnabled(!enabled)`. Use the
     primary style for "Turn on" and a quiet outline style for "Turn off".
  2. Everything below shows only while `enabled` is true.
  3. "Snow" / "How hard it comes down." with a labelled switch "Piling"
     (`piling`, `setPiling`), and under it the four-way picker None, Light, Heavy,
     Blizzard. The selected value is `'blizzard'` when `blizzard` is true, otherwise
     `snowLevelFor(snow)`. Choosing Blizzard closes the panel and calls
     `setBlizzard(true)`; the others call `setSnow(value)`.
  4. "Garland" / "Fresh pine, nothing to vacuum." with a switch (`decorations`,
     `setDecorations`).
  5. "Lights" / "Already untangled. You're welcome." with a switch (`lights`,
     `setLights`). The lights work with or without the garland.
  6. "Ornaments" / "They swing as you pass." with a switch (on while `ornaments > 0`,
     `setOrnamentsShown`).
  7. "Sweep snow" / "Move the mouse fast, or hold Shift." with "Clear all" (`sweepAll`).
- About 384px wide, aligned to the end of the button. Each row may carry a small leading
  icon in the app's icon-tile style: candy cane, snow cloud, pine tree, light bulb, gift,
  snowflake, or the nearest the app's icon set has.

### 2. Welcome

- A plain modal dialog, no picture. Open while `welcomeOpen(state)` is true.
- Title "Christmas is here". Body: "The app has dressed up for the season. Snow settles
  on the screen, a garland hangs along the top and there are ornaments to play with.
  Everything still works as it always does, and you can turn the effects off, or play
  with them, from the snowflake button at the top. Have fun, and Merry Christmas!" (Use
  the product's own word for itself in place of "The app" if it has one, such as "Your
  workspace", and where the Christmas mode button really sits if "at the top" does not
  describe it.)
- Two buttons, in the app's usual order for a dialog's actions:
  - "I don't want it", a secondary button. It calls `declineIntro()`: the welcome
    closes for good and Christmas mode turns off for this person. The Christmas mode
    button still turns it back on.
  - "Let it snow", the primary button. It calls `finishIntro()`. It should have focus
    when the dialog opens: use the dialog component's own initial-focus option if it
    has one, otherwise leave the component's focus handling alone.
- Closing the dialog any other way (Escape, a close button, clicking outside) calls
  `finishIntro()`, so the welcome never comes back.
- Nothing snows while it is open. That is handled by the overlay; do not start anything
  from the dialog.

### 3. Callout

- Open while `hintOpen` is true, anchored under the Christmas mode button, pointing at
  it. It appears when the welcome closes.
- Title "Change it here". Body: "Turn the effects off, or change the snow and the
  ornaments, from this snowflake at any time." One button, "Got it", calling
  `closeHint()`. Escape also closes it.
- It must not take focus when it appears, must not close on an outside click, and must
  not block the page: it is a hint, not a modal.

### 4. Blizzard bar

- Shown while `effectsOn(state) && state.blizzard`.
- A small surface fixed to the bottom centre of the window: the label "Blizzard" and a
  primary button "Switch off blizzard" that calls `setBlizzard(false)`. The button takes
  focus when the bar appears. Escape anywhere also ends the blizzard.
- It must be rendered at the end of `<body>` (a portal, a teleport, the CDK overlay, or in
  Angular without the CDK: move the component's host element to `document.body` once it
  has rendered), with
  `z-index: christmasConfig.zIndex`. The blizzard covers the page with a copy of the app
  at that same level, inserted right after the app root; coming later in the document is
  what keeps the bar in front of it. The live app is inert during the blizzard, so a bar
  rendered inside the app root could not be pressed.
- Give it `role="status"` so screen readers announce it.
- The farewell: once `state.blizzardCleared` is true (the blizzard has left nothing on
  the page), type two lines out in the middle of the window, letter by letter like a
  typewriter, in the app's own font at regular weight: "Well, that's all my work gone."
  and "Out of office, I guess.", then fade in a text shrug underneath. Copy `blizzard-farewell.css` from
  `assets/ui-shadcn/` as it is (it holds all the layout and animation and names no
  colours) and port the small `BlizzardFarewell.tsx` beside it to the app's framework:
  a paragraph holding the whole sentence once for screen readers (class
  `blizzard-farewell-said`), then one block `<span>` per line (class
  `blizzard-farewell-line`, `aria-hidden`) with one `<span>` per letter inside it, each
  with its own `animation-delay`. Set the
  two text colours (lines, shrug) from the app's text and muted-text tokens. Same
  layer rules as the bar: end of `<body>`, `z-index: christmasConfig.zIndex`.

## Wiring it up

React: use `useChristmas()`, `useChristmasTheme()` and `useSnowLevel()` from
`useChristmas.ts`, and mount `ChristmasMode` in the root layout.

Any other framework: call `mountChristmasOverlay()` (from `overlay.ts`) once when the
root layout mounts in the browser, and call what it returns on unmount. Read the store
through the framework's own reactivity, subscribing where the framework expects
subscriptions to be set up and cleaned up:

```ts
// Vue: a composable
export function useChristmas() {
  const state = shallowRef(christmasStore.getState());
  const theme = shallowRef(christmasTheme.get());
  const stops = [
    christmasStore.subscribe(() => (state.value = christmasStore.getState())),
    christmasTheme.subscribe(() => (theme.value = christmasTheme.get())),
  ];
  onScopeDispose(() => stops.forEach(stop => stop()));
  const snow = computed(() => snowLevelFor(state.value.snow));
  return { state, theme, snow };
}

// Vue: in the root layout
let stopOverlay: (() => void) | undefined;
onMounted(() => (stopOverlay = mountChristmasOverlay()));
onBeforeUnmount(() => stopOverlay?.());
```

```ts
// Svelte
export const christmas = readable(christmasStore.getState(), set =>
  christmasStore.subscribe(() => set(christmasStore.getState()))
);
```

```ts
// Angular: one injectable that the components read
@Injectable({ providedIn: 'root' })
export class ChristmasState {
  readonly state = signal(christmasStore.getState());
  readonly theme = signal(christmasTheme.get());
  constructor() {
    const stops = [
      christmasStore.subscribe(() => this.state.set(christmasStore.getState())),
      christmasTheme.subscribe(() => this.theme.set(christmasTheme.get())),
    ];
    inject(DestroyRef).onDestroy(() => stops.forEach(stop => stop()));
  }
}

// Angular: in the layout component, in the browser only
constructor() {
  afterNextRender(() => {
    const stop = mountChristmasOverlay();
    inject(DestroyRef).onDestroy(stop); // or keep the DestroyRef from the constructor
  });
}
```

If the app keeps all its state in one library and has a rule that features must use it,
keep `store.ts` as the source of truth and expose it through that library (a derived
store, an external-store adapter). Do not re-implement the persistence.

## Floating surfaces from the app's library

Check `liftedSelector` in `config.ts` against the components you used: the weather
must pass behind the panel, the callout and the app's dialogs, not over them. The
default matches elements with `role="dialog"`, `alertdialog`, `menu` or `listbox`, and
open `<dialog>` elements, when they are `position: fixed`. If the app's popover or
modal element carries none of those roles, either give the panel and the callout
`role="dialog"` with an `aria-label` (they are small dialogs), or add the component's
class to `liftedSelector`. See [configuration.md](configuration.md).
