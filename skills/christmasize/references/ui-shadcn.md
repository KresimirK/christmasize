# Path B: shadcn/ui templates

For a React app with Tailwind that already uses shadcn/ui on Radix, or that has no
component library at all. The templates in `assets/ui-shadcn/` are ready to use.

## 1. Make sure the components exist

The templates import these from `@/components/ui/`:

`button`, `dialog`, `popover`, `switch`, `toggle-group` (which brings `toggle`),
`separator`, `label`

and icons from `lucide-react`.

### shadcn/ui is already set up (`components.json` exists)

Add only the components that are missing, with the project's own shadcn command, for
example `shadcn add popover toggle-group`. Never overwrite a component the app has
changed. If the shadcn CLI is not available and the repository's rules do not allow
running it, add each missing component by hand: the stock file for the app's style from
the shadcn/ui source, plus the Radix package it imports (for `toggle-group`:
`@radix-ui/react-toggle` and `@radix-ui/react-toggle-group`, or the single `radix-ui`
package if the app's other components import from that), installed the repository's
way.

If the `style` value in `components.json` starts with `base-` or `aria-` (Base UI or
React Aria instead of Radix; Radix styles are named `new-york`, `default`, or
`radix-` followed by a name such as `radix-nova`), the templates do not fit as they
are: use path A and treat them as the reference.

### No component set at all

Set up shadcn/ui first, on the Radix base, then add the components. This is the largest
change the skill can make to an app, so do it carefully and list it in the report.

1. Note what the page looks like now: the font family, background colour and text colour
   of `<body>`, and the contents of the global stylesheet.
2. Run the shadcn CLI without prompts. It asks questions whenever a choice is missing,
   so pass every choice as a flag and close standard input. With shadcn CLI 4:

   ```bash
   shadcn init --base radix --preset nova --yes < /dev/null
   shadcn add button dialog popover switch toggle-group separator label --yes < /dev/null
   ```

   Run it the way the repository runs tools (`npx shadcn@latest`, `pnpm dlx`, or
   installed as a dev dependency and run from `node_modules/.bin`). If a flag is not
   recognised, read `shadcn init --help`: the flags change between versions. Add
   `--template <framework>` only when the CLI cannot detect the framework.
3. The CLI installs packages by itself (Radix, `lucide-react`, a class-name helper,
   an animation stylesheet, usually a font). If the repository requires installs to go
   through a wrapper or an approval step, install those packages that way before running
   the CLI, or stop and tell the user.
4. **Undo what it changed about the app's look.** `init` rewrites the global stylesheet:
   it adds theme variables (needed, keep them) but usually also imports a font and sets
   it as the app's font, and sets the page background and text colour. Compare the
   stylesheet and the page with what you noted in step 1 and restore the app's own:
   - remove the font import and the font variables it added, and uninstall the font
     package;
   - where the app already set its own page background and text colour, keep the
     app's, not the new base rule;
   - keep the theme variables, the dark variant and the import of the animation
     stylesheet: the components need them.
   The test: every existing screen looks the same as before.

## 2. Copy the templates

Copy every file in `assets/ui-shadcn/` into a `ui` folder inside the copied
`christmas-mode` folder:

```text
christmas-mode/
  config.ts  store.ts  theme.ts  overlay.ts  blizzard.ts  engine/
  ui/
    useChristmas.ts
    ChristmasMode.tsx
    ChristmasModeMenu.tsx
    ChristmasWelcome.tsx
    BlizzardBar.tsx
    BlizzardFarewell.tsx
    blizzard-farewell.css
```

The relative imports (`../store`, `../config`) are written for exactly this layout.

## 3. Adjust to the app

- If the app's alias for components is not `@/components/ui`, fix the imports.
- If the app's shadcn components differ from the stock ones (sizes, variant names, a
  missing `PopoverAnchor` export, a `Dialog` without `DialogFooter`), change the template
  to use what the app has. Do not edit the app's components.
- If the app uses another icon set, swap the `lucide-react` icons for its equivalents:
  a snowflake for the button, and one icon per panel row.
- Next.js App Router, or any setup with React Server Components: add `'use client'` as
  the first line of each `.ts` and `.tsx` file in `ui/`.
- `BlizzardFarewell.tsx` imports its stylesheet. If the framework only allows global
  CSS imports in one place (the Next.js pages router: `_app`), move the import there.
- React 18 is the minimum (`useSyncExternalStore`).

## 4. Mount

```tsx
// Root layout, once:
import { ChristmasMode } from '@/christmas-mode/ui/ChristmasMode';
// ...
<ChristmasMode />

// Top bar, next to the other icon buttons:
import { ChristmasModeMenu } from '@/christmas-mode/ui/ChristmasModeMenu';
// ...
<ChristmasModeMenu />
```

`ChristmasMode` renders nothing visible by itself; it starts the overlay and holds the
welcome dialog and the blizzard bar. It can sit anywhere in the tree that stays mounted.

## What each template does

| File | Part |
| --- | --- |
| `useChristmas.ts` | `useChristmas()`, `useChristmasTheme()`, `useSnowLevel()`: hooks over the store |
| `ChristmasMode.tsx` | The mount: overlay, welcome, blizzard bar |
| `ChristmasModeMenu.tsx` | The snowflake button, the settings panel (a Popover) and the callout (a second Popover anchored to the same button) |
| `ChristmasWelcome.tsx` | The one-time welcome (a Dialog). "I don't want it" calls `declineIntro()`; "Let it snow" and closing it any other way call `finishIntro()` |
| `BlizzardBar.tsx` | The bar that ends the blizzard, portalled to the end of `<body>` |
| `BlizzardFarewell.tsx`, `blizzard-farewell.css` | The two lines typed out and the shrug shown once the blizzard has emptied the page |
