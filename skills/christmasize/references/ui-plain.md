# Path C: plain HTML and CSS

For an app with no component library, in any framework or none. `assets/ui-plain/` holds
one script and one stylesheet that build the whole interface from native controls:
buttons, a checkbox announced as a switch, radio buttons drawn as a segmented control,
and a native modal `<dialog>` for the welcome. No HTML strings, no dependencies.

## 1. Copy

Copy both files into a `ui` folder inside the copied `christmas-mode` folder:

```text
christmas-mode/
  config.ts  store.ts  theme.ts  overlay.ts  blizzard.ts  engine/
  ui/
    christmas-ui.ts
    christmas-ui.css
```

## 2. Match the app's look

Open `christmas-ui.css`. Every colour, radius and shadow is a custom property declared
at the top (`--christmas-surface`, `--christmas-text`, `--christmas-accent` and so on),
in two blocks: one for light, one for dark (`[data-christmas-theme='dark']`). The font
is inherited from the page.

- **The app has CSS variables that already change with its theme** (through a class,
  an attribute or a `prefers-color-scheme` media query): point the first block at them
  (`--christmas-surface: var(--surface);`) and delete the same properties from the dark
  block, or it would override them with its fixed values.
- **The app has fixed colours:** set both blocks to the app's actual surface, text,
  border and accent values for each theme, read from its stylesheet.

Give the Christmas mode button the same size, border and hover treatment as the other
icon buttons in the top bar (edit `.christmas-button`, or add the app's own button class
to the element in `christmas-ui.ts`). `.christmas-button-on` is how it looks while the
mode is on: by default the icon goes from muted to full text colour; use the app's
accent colour if its other active icons do.

## 3. Mount

One call does everything: it starts the overlay and adds the button, so there is no
separate mount in the root layout on this path. Call `mountChristmasMode` once, after
the top bar exists in the page, passing the element (or a selector for it) that the
button should be added to:

```ts
import './christmas-mode/ui/christmas-ui.css';
import { mountChristmasMode } from './christmas-mode/ui/christmas-ui';

const stop = mountChristmasMode({ buttonHost: '#topbar-actions' });
```

In a framework, call it from the root component's client-side mount hook and call the
returned function on unmount:

```ts
// React: in the top bar component, with a ref on the element that holds its buttons
const actions = useRef(null);
useEffect(() => mountChristmasMode({ buttonHost: actions.current }), []);

// Vue
onMounted(() => { stop = mountChristmasMode({ buttonHost: actions.value }); });
onBeforeUnmount(() => stop?.());

// Svelte
onMount(() => mountChristmasMode({ buttonHost: actions }));

// Angular
ngAfterViewInit() { this.stop = mountChristmasMode({ buttonHost: this.actions.nativeElement }); }
ngOnDestroy() { this.stop?.(); }
```

The script adds the panel, the callout, the welcome and the blizzard bar to the end of
`<body>` and removes them again when the returned function is called.

## When to write components instead

If the app is built from single-file components and the team would expect the button
to be one (a `.vue` or `.svelte` file with scoped styles), write the four parts as
components in the framework, using `christmas-ui.ts` as the specification: the same
store calls, the same labels, the same focus and Escape handling. That is path A; see
[ui-design-system.md](ui-design-system.md) for the behaviour each part must have.
