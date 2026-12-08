# Inspect the host app

Read before you write anything. Each answer below decides something later, so note them
down. Do not ask the user for anything you can read from the repository.

## What to find, and where

| Question | Where to look | What it decides |
| --- | --- | --- |
| Which package is the web app? | Root `package.json` (`workspaces`), `pnpm-workspace.yaml`, `apps/`, `packages/` | Where to install `three` and copy the folder |
| Package manager | Lockfile (`package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, `bun.lock`), `packageManager` field | The install command |
| Install rules | CLAUDE.md, AGENTS.md, README, CONTRIBUTING, pre-install hooks | Wrapper commands, registries, approval needed |
| Framework and bundler | `package.json` dependencies, `vite.config.*`, `next.config.*`, `webpack.config.*`, `angular.json`, `svelte.config.*`, `nuxt.config.*` | Interface path, how to mount, whether code runs on a server first |
| TypeScript or JavaScript | `tsconfig.json`, file extensions in `src/` | `@types/three`, strictness of the copied files |
| Styling | Tailwind (`tailwind.config.*`, or `@import "tailwindcss"` in CSS), CSS modules, styled-components, Emotion, Sass, plain CSS | Interface path |
| Component library or design system | `components.json` (shadcn/ui), `src/components/ui/`, a `design-system` or `ui` package, MUI, Chakra, Mantine, Ant Design, Radix, Base UI, Headless UI, Vuetify, PrimeVue, Angular Material; tokens files; a docs or Storybook folder | Interface path and which components to use |
| Design rules | Design docs, token docs, lint rules that ban raw colours or arbitrary values | What the interface code may contain |
| Theme | A theme provider or hook, `class="dark"` or `data-theme` on `<html>` or `<body>`, `prefers-color-scheme` in CSS, or a single fixed theme | `getTheme` in `config.ts` |
| App root element | `index.html` (`<div id="root">`, `<div id="app">`), `document.getElementById(...)` in the entry file, the framework default (`#__next`, `#__nuxt`, `body > div`) | `appRootSelector` |
| Overlay level | The z-index scale (tokens, Tailwind theme, a `z-index` file), the z-index of dialogs and toasts, and of sticky headers and menus | `zIndex`, `glowZIndex` |
| Root layout | The component rendered on every signed-in page: `App.tsx`, `MainLayout`, `app/layout.tsx`, `routes/+layout.svelte`, `App.vue` | Where the mount goes |
| Top bar | The header component with the global icon buttons | Where the button goes |
| Feature folders | `src/features/*`, `src/modules/*`, `app/*`, or flat `src/` | The folder's location and name style |
| Icon set | `lucide-react`, Heroicons, Phosphor, Material Symbols, an in-house set | Icons in the panel; `lineIconSelector` |
| localStorage keys | Search for `localStorage` and persistence helpers | `storageKey` naming |
| Server rendering | Next.js App Router, Remix, Nuxt, SvelteKit, Astro | Mount on the client only |
| Commands | `package.json` scripts, README, CLAUDE.md, AGENTS.md | Type-check, lint, build, run |
| Tests | Unit and end-to-end setup, visual regression | Confirms the automated-run opt-out is enough |
| Content Security Policy | `<meta http-equiv="Content-Security-Policy">`, server headers | See "Notes" below |

## Notes that change the work

- **Server rendering.** The store and the hooks are safe to import on a server (they
  report "off" there), but the mount component and the button are client code. In Next.js
  App Router add `'use client'` as the first line of each interface file. In Nuxt,
  SvelteKit and Astro mount from a client-only hook (`onMounted`, `onMount`,
  `client:only`).
- **The app root must be inside `<body>`.** The blizzard lays a copy of the root element
  over the page. If the framework renders straight into `<body>`, wrap the app's layout in
  one element and point `appRootSelector` at it.
- **Linters that ban raw colours.** `config.ts` holds artwork colours that are passed to
  WebGL as numbers; CSS variables cannot be used there. Add the file to the linter's
  allowed list for raw colours the way the repository does it for other artwork (charts,
  illustrations), and say so in the report. Do not disable the rule for the interface
  files: those must use the app's tokens.
- **Content Security Policy.** The effects need no relaxation of a normal policy: no
  `eval`, no inline scripts, no remote requests. Styles are set through the DOM style API,
  which `style-src` without `'unsafe-inline'` allows. The engine is loaded as a separate
  chunk from the app's own origin (`script-src 'self'`).
- **Tests.** Effects and the welcome stay off when `navigator.webdriver` is true or
  `NODE_ENV` is `test`, so existing end-to-end and screenshot tests are not disturbed. If
  the app has its own "test mode" flag, add it to `isAutomatedRun` in `config.ts`.
- **Mobile.** The feature is built for desktop pointers. If the app is also used on
  phones, leave it out of the phone layout only: below about 768px. A small laptop
  window (1024px) is a desktop and must get it, even where the app's own "desktop"
  breakpoint is wider (Material UI's `lg` is 1200px).
