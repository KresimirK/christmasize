---
name: christmasize
description: Adds "Christmas mode" to a desktop web app - real 3D snow that falls over the interface and piles up on its words, buttons and cards, a pine garland with lights and hanging ornaments (optionally ornaments on the floor of the window to push and pop), frost and icicles on dialogs, a blizzard that blows the page apart, a settings panel behind a snowflake button and a one-time welcome dialog. Use when the user asks to christmasize their app, add Christmas mode, add snow, holiday or festive effects, a seasonal theme or a winter easter egg to a web app. Not for native mobile apps, static content sites or email.
license: MIT
compatibility: A web app with a JavaScript bundler that handles ES modules and TypeScript (Vite, Next.js, webpack and similar), shown in a desktop browser with WebGL. The only package it adds to the app is three (plus @types/three in a TypeScript app).
metadata:
  version: "1.0.0"
---

# Christmasize

Add Christmas mode to the web app in the current repository. The effects are already
written: this skill ships them as source in `assets/`. The job is to copy that source in,
fit it to this app, build the small interface for it out of the app's own components, mount
it and prove it works.

Do the whole thing in one go. Ask the user a question only if a step below says to, or if
the app is not a web app at all. Make routine choices yourself and list them in the final
report.

## What gets added

- `assets/christmas-mode/` is copied into the app as one self-contained folder: the scene
  (three.js), the blizzard, a dependency-free settings store, theme detection and the one
  file of host-specific settings, `config.ts`.
- A small interface built for this app: a snowflake button with a settings panel, a
  one-time welcome dialog, a callout that points at the button, and a bar that ends the
  blizzard.
- Mount points in the root layout and the top bar.
- One package: `three`.

Every behaviour and the number behind it is described in
[references/behaviours.md](references/behaviours.md). Read it only when something needs
tuning or the user asks what a part does.

## Rules

1. Do not rewrite the engine. Copy `assets/christmas-mode/` as it is and change only
   `config.ts`. Running the repository's own formatter over the copied files (quotes,
   semicolons, import order) is fine. If the app's linter or compiler still objects, make
   the smallest change that satisfies it, preferring the linter's own suppression comment
   on that one line over rewriting code, and list each one in the report.
2. `three` is the only package this skill installs for the effects. Install it with the
   app's own package manager and follow the repository's install rules (a wrapper
   command, a private registry, a lockfile policy). A command-line tool that installs
   packages by itself (such as the shadcn CLI) must obey those rules too: if it cannot,
   install the packages it needs yourself first, the approved way.
3. Add no network requests, analytics, remote assets, image files or fonts. Everything is
   drawn in code.
4. Use the app's own components, tokens and conventions for the interface. Do not add
   colours, spacing values or components that bypass its design system, and do not
   change the app's shared components. If a shared component cannot do what a part
   needs, build that part as a small local element inside the Christmas mode folder,
   from the app's tokens. The one exception is a backwards-compatible addition (a new
   optional prop) where the repository's own rules let feature work do that; list every
   such change in the report.
5. The app must look and behave exactly as before wherever Christmas mode is not
   showing: same fonts, same colours, same global styles.
6. Follow the repository's own instructions (CLAUDE.md, AGENTS.md, contributing guides,
   lint rules). Where they conflict with this skill, they win. Do not commit, push or open
   a pull request unless the user asks.
7. Keep the user-facing words as written in the templates unless the app has a different
   voice or is not in English; then translate or adapt them. No emojis.

## Steps

### 1. Inspect the app

Follow [references/inspect-host.md](references/inspect-host.md). By the end you know: the
framework and bundler, TypeScript or JavaScript, the styling system, the component library
or design system, how the theme (light or dark) is expressed, the app root element, the
root layout file, the top bar file, the package manager, where features live, and the
commands for type-check, lint, build and run.

Stop and tell the user if the project is not a browser app (a native mobile app, a CLI, a
backend) or already contains a `christmas-mode` folder from an earlier run (then offer to
update it in place).

### 2. Choose the interface path

"Component set" below means reusable interface building blocks that the app's screens
share: a button, a dialog, a popover or menu, a switch. Page components such as a
header or a layout, written with plain markup and classes, are not a component set.

| The app has | Path | Read |
| --- | --- | --- |
| A component set or design system of its own, in any framework; or a component library such as MUI, Chakra, Mantine, Ant Design, Vuetify, PrimeVue, Angular Material; or shadcn/ui on Base UI or React Aria | A: build from the app's components | [references/ui-design-system.md](references/ui-design-system.md) |
| React and Tailwind, with shadcn/ui on Radix already set up; or React and Tailwind with no component set at all | B: shadcn/ui templates | [references/ui-shadcn.md](references/ui-shadcn.md) |
| No component set, and either no React or no Tailwind | C: plain HTML and CSS | [references/ui-plain.md](references/ui-plain.md) |

Take the first row that fits, top to bottom. Never install shadcn/ui into an app that
already has another component set.

### 3. Install three

Install `three`, and `@types/three` as a dev dependency in a TypeScript app, with the
app's package manager. In a monorepo install into the web app's workspace, not the root.

### 4. Copy the engine

Copy the whole of `assets/christmas-mode/` into the app's source, as a folder named
`christmas-mode` wherever this app keeps features (`src/christmas-mode/`,
`src/features/christmas-mode/`, `app/_christmas-mode/` and so on). Keep the files and
their relative layout unchanged.

The files are TypeScript. A JavaScript app whose bundler compiles TypeScript (Vite,
Next.js, most others) can keep them as they are. Only if the bundler cannot, strip the
type annotations and rename the files to `.js`, changing nothing else.

### 5. Fit `config.ts` to the app

Edit the copied `config.ts` using [references/configuration.md](references/configuration.md).
At least check these four against what step 1 found:

- `appRootSelector`: the element the app renders into.
- `zIndex`: at or above the highest level the app uses for dialogs and toasts.
- `storageKey`: follow the app's naming for localStorage keys.
- the theme: leave detection on if the app marks dark mode on `<html>` or `<body>` or
  only follows the system colour scheme; otherwise supply `getTheme`.

### 6. Build the interface

Follow the reference file for the chosen path. Whatever the path, the result has the same
four parts with the same behaviour:

1. The Christmas mode button and its settings panel.
2. The welcome dialog, shown once, with "I don't want it" and "Let it snow"; nothing
   snows until "Let it snow" is pressed.
3. The callout that points at the button after the welcome closes.
4. The bar that ends the blizzard (also ended by Escape), and the farewell typed out
   once the blizzard has emptied the page.

### 7. Mount it

- In the layout every signed-in page shares, once: the mount component that starts the
  overlay and holds the welcome and the blizzard bar. In a framework where the true root
  layout also wraps sign-in pages (Next.js App Router, Remix, SvelteKit), use the layout
  of the signed-in area instead. If `appRootSelector` needs a wrapper element (see
  configuration), add it in that same layout.
- In the top bar, next to the other icon buttons (theme switch, notifications, help): the
  Christmas mode button. Add it in one place: the shared top-bar component. If each page
  renders its own copy of the top bar, add the button to the shared header component
  they all use rather than to every page, even if that puts it at the end of the row. If
  the app has no top bar, put it where the app keeps global controls (a sidebar footer, a
  user menu).
- Show both at every desktop window width, including small laptop windows (1024px and
  up). If the app has a phone layout, leave Christmas mode out of it only below a phone
  or small-tablet width (under about 768px), not below the app's "large desktop"
  breakpoint.

On path C both are one call, `mountChristmasMode({ buttonHost })`, made from the top
bar: it starts the overlay and adds the button.

Do not mount it on sign-in, sign-up, checkout or print pages unless the user asks. If
the app has feature flags or an admin setting for optional features, do not invent one
for this; mention in the report that it can be put behind one (see "Optional extras").

### 8. Verify

Follow [references/verify.md](references/verify.md): type-check, lint, build, then run the
app and check the behaviours in a browser. Fix what fails and check again. If you cannot
drive a browser, say so plainly in the report and give the user the checklist to run.

### 9. Report

Tell the user, in plain language: where the folder was added, which interface path was
used and why, what was set in `config.ts`, the mount points, every existing file you
changed, anything set up along the way (for example shadcn/ui and the packages it
brought), what was verified and what was not, that it is on by default from 1 December
to 6 January (and off for people who ask their system for reduced motion), where the
button is, and how to remove it (the last section of
[references/verify.md](references/verify.md)).

## Optional extras

Only when the user asks for them:

- **One switch for everyone, or settings that follow the signed-in person** instead of
  staying in one browser: [references/integration.md](references/integration.md). Both
  plug into what the app already has; neither adds a backend.
- **Different dates, colours, snow amounts, wording**:
  [references/configuration.md](references/configuration.md) and
  [references/behaviours.md](references/behaviours.md).
- **Removing it**: the last section of [references/verify.md](references/verify.md).
