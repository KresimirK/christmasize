![Christmasize: Christmas mode for your web app. A web app with snow piled on its input box and buttons, a pine garland with hanging ornaments along the top and snow falling over the page.](.github/banner.jpg)

# Christmasize

An agent skill that adds Christmas mode to your desktop web app. Install it, type
`christmasize` in Claude Code or Codex inside your app's repository, and the agent
does the rest: it reads your codebase, copies in the effects, builds the small settings
interface out of your own components, mounts it and checks that it works.

The effects are real 3D, drawn with three.js on one transparent canvas over your app.
Your app keeps working exactly as before underneath it.

<br>

> [!TIP]
> **Hey vibecoders, listen up!** You don't need to do any of what's written below. Just
> paste this link into Claude Code or Codex:
>
> ```text
> https://github.com/KresimirK/christmasize
> ```
>
> Then say: **"I want to implement this. Figure it out."** Claude Code or Codex will figure it
> out. 😉

<br>

## What your users get

- **Snow that lands on your interface.** Flakes fall with depth of field and settle on
  the real edges of your page: the tops of words (following the shape of the letters),
  buttons, cards, inputs and icons. Piles grow, taper, slide and follow their element
  when the page scrolls.
- **Snow levels.** None, Light, Heavy and Blizzard. It starts gentler on a light theme
  and heavier on a dark one. Piling can be switched off so snow only falls past.
- **Sweeping.** A fast stroke of the mouse brushes snow away; holding Shift turns the
  cursor into a broom; "Clear all" clears the page. Pressing a button shakes the snow
  off it.
- **A pine garland** along the top of the window that drops in from above the window, with an
  optional string of lights that run through tree-light programmes (blinking, chasing,
  fading, twinkling) and light the page under them, and ornaments hanging from it that
  swing.
- **Ornaments on the floor (optional, off by default).** Baubles, candy canes, bells,
  stars and gifts drop to the bottom of the window with simple physics: push them, kick
  them, throw them, or click one to pop it into the air. Switch them on with
  `floorOrnaments` in the settings file.
- **Frost and icicles** on any dialog, menu or popover that stays open. The weather
  passes behind floating surfaces, never over their content.
- **Blizzard.** The page comes apart piece by piece, small things first, and blows away
  or drops to the floor. When nothing is left, two lines are typed out: "Well, that's
  all my work gone. Out of office, I guess." One button (or
  Escape) gives the app back exactly as it was. The live app is never touched: it is a
  copy that comes apart.
- **A settings panel** behind a snowflake button in your top bar: turn it off, pick the
  snow, switch the garland, lights and ornaments, sweep.
- **A one-time welcome.** A plain dialog says what has changed and where to turn it off,
  with "I don't want it" and "Let it snow". Nothing snows until "Let it snow" is pressed.
  A callout then points at the snowflake once.
- **Sensible defaults.** On by default from 1 December to 6 January, then off again.
  Each person's own choice is remembered in their browser. Never on in automated tests,
  and never on by itself for people who ask their system for reduced motion.

<br>

## Requirements

- A web app with a JavaScript bundler that handles ES modules and TypeScript files
  (Vite, Next.js, webpack and similar). The app itself can be JavaScript.
- A desktop browser with WebGL.
- An agent that supports Agent Skills: Claude Code, OpenAI Codex, or another agent that
  reads `SKILL.md` folders.

The only package it adds to your app is [`three`](https://threejs.org) (and
`@types/three` in a TypeScript app).

<br>

## Install

### Any agent, in one line

```bash
npx skills@latest add KresimirK/christmasize -g
```

This uses the open [`skills`](https://skills.sh) installer (it needs Node.js 22.20 or
later). It asks which agents to install to, such as Claude Code, OpenAI Codex or Cursor.
`-g` installs it for your user rather than one project, which is usually better (see the
note on linters below). Then type `/christmasize` in Claude Code, or `$christmasize` in
Codex, in your app's repository. Get updates later with `npx skills update`.

### Claude Code

As a plugin:

```text
/plugin marketplace add KresimirK/christmasize
/plugin install christmasize@christmasize
```

Then type `/christmasize:christmasize` in your app's repository. To get updates, turn on
auto-update for the `christmasize` marketplace under `/plugin` → **Marketplaces**, or
run `claude plugin update christmasize@christmasize` in a terminal.

Or as a plain skill, by copying one folder:

```bash
git clone https://github.com/KresimirK/christmasize.git
mkdir -p ~/.claude/skills
cp -R christmasize/skills/christmasize ~/.claude/skills/
```

Then type `/christmasize`. To install it for one project only, copy the folder into
that project's `.claude/skills/` instead. Installing it for your user (as above, or as a
plugin) is usually better: a copy inside the project is source code your project's own
linter and formatter may then pick up.

### OpenAI Codex (CLI, IDE extension, ChatGPT desktop app)

```bash
git clone https://github.com/KresimirK/christmasize.git
mkdir -p ~/.agents/skills
cp -R christmasize/skills/christmasize ~/.agents/skills/
```

Then type `$christmasize` in Codex (or pick it from `/skills`). In the ChatGPT desktop
app, type `@` and choose christmasize. To install it for one project only, copy the
folder into that repository's `.agents/skills/` instead (the same note about linters
applies). Restart Codex if the skill does not appear.

You can also ask Codex's built-in installer: `$skill-installer install the christmasize
skill from https://github.com/KresimirK/christmasize`.

### Other agents

The skill follows the open [Agent Skills](https://agentskills.io) format. Copy
`skills/christmasize/` to wherever your agent loads skills from, or point the agent
at `skills/christmasize/SKILL.md` and ask it to follow it.

<br>

## Use

Open your app's repository in the agent and type the skill's name, or just ask:

> christmasize this app

The agent will:

1. Read your app: framework, styling, components, theme, layout.
2. Choose how to build the interface:
   - **Your app has a design system or its own components:** the settings panel,
     welcome dialog, callout and blizzard bar are built from those components and
     tokens.
   - **React and Tailwind with shadcn/ui, or with no components of its own:** they are
     built with shadcn/ui. If shadcn/ui has to be set up first, the agent keeps your
     app's own fonts and colours and tells you what was added.
   - **Anything else:** they are built from plain, accessible HTML and CSS.
3. Install `three`, copy the effects into a `christmas-mode` folder, and fit one
   settings file to your app.
4. Mount it in your root layout and top bar.
5. Type-check, build, run the app and check the behaviours in a browser.
6. Tell you what it did and what it could not check.

It does not commit or push anything unless you ask.

<br>

## Options

Everything specific to your app is in one file, `christmas-mode/config.ts`:

| Setting | What it is | Default |
| --- | --- | --- |
| `appRootSelector` | The element your app renders into (the blizzard copies it) | `#root` |
| `zIndex` | Your highest overlay level | `9999` |
| `storageKey` | The localStorage key for the settings | `christmas-mode` |
| `liftedSelector` | Dialogs, menus and popovers that the weather passes behind | roles dialog, alertdialog, menu, listbox, and open `<dialog>` |
| `season` | The days it is on by default | 1 December to 6 January |
| `respectReducedMotion` | Stay off for people who ask for reduced motion | `true` |
| `isAutomatedRun` | When to stay off for tests | `navigator.webdriver` or `NODE_ENV === 'test'` |
| `getTheme` | Your theme, if it cannot be detected from the page | detected |
| `floorOrnaments` | Ornaments that drop to the floor to push and throw | off |
| `ornaments` | How many floor ornaments when shown, per `addOrnaments()`, and at most | 24, 12, 96 |
| `christmasPalette` | Every colour the scene draws with | traditional reds, greens and gold |

The full list, and every tunable number behind the effects (flake counts, sweep
speed, garland size, blizzard timing), is in
[`skills/christmasize/references/`](skills/christmasize/references/).

### Optional: a switch for everyone, and settings that follow the person

By default there is no backend involved: everyone gets the snowflake button, and each
person's settings stay in their own browser. If your app already has feature flags or
an admin setting, or already stores user preferences, ask the agent to connect them:

- **One switch for everyone.** Christmas mode stays completely hidden until your own
  flag or admin setting says it is on.
- **Settings that follow the person.** Each signed-in person's settings, and the fact
  that they have seen the welcome, are saved with your existing user preferences, so
  they are the same on every browser.

Both use what your app already has. The skill's own files still make no requests. See
[`references/integration.md`](skills/christmasize/references/integration.md).

<br>

## Remove it

Ask the agent to remove Christmas mode, or do it by hand:

1. Remove the two mount points (root layout and top bar).
2. Delete the `christmas-mode` folder.
3. Uninstall `three` and `@types/three` if nothing else uses them.

To uninstall the skill itself, delete the `christmasize` folder from your skills
directory, or run `/plugin uninstall christmasize@christmasize` in Claude Code.

<br>

## Tested on

Before release, the skill was applied by agents that had only this folder to go on, to
six open-source dashboards, and each result was checked in a browser:

| App | Stack | Agent | Interface built from |
| --- | --- | --- | --- |
| shadcn-admin | Vite, React 19, Tailwind 4, shadcn/ui | Claude Code | the app's shadcn/ui components |
| Studio Admin (next-shadcn-admin-dashboard) | Next.js 16 App Router, server rendering, Biome | Claude Code | the app's shadcn/ui components |
| Material Kit React | Vite, React 19, Material UI 7 | Codex | Material UI |
| v3-admin-vite | Vue 3, Element Plus, Chinese interface | Codex | Element Plus, wording in Chinese |
| CoreUI Free Angular Admin Template | Angular, CoreUI | Claude Code | CoreUI's dropdown, modal, popover and switches |
| Flowbite Svelte Admin Dashboard | SvelteKit (Svelte 5), Flowbite Svelte | Codex | Flowbite Svelte |

All six built and passed their own type-checks, and showed the welcome, snow piling
on the interface, the garland and its ornaments, the settings panel, frost on the app's own
dialogs, light and dark themes, and the blizzard with its farewell.

<br>

## Browser support

Built for desktop browsers with a mouse or trackpad. It needs WebGL and uses standard
web APIs: the popover top layer (falls back to `z-index` where missing), `inert`,
`MutationObserver` and canvas text measurement.

Tested in Chrome 156, Safari 27, Firefox 161 and WebKit 26 (Safari's engine), each
running the effects at 60 frames a second with no errors: snow, the top layer, the
blizzard and its farewell, switching off, and reduced motion. Where WebGL is unavailable
the effects simply do not start and the app is untouched.

It is not designed for phones: there is no touch equivalent for sweeping and pushing,
and the settings panel assumes a top bar.

<br>

## Accessibility and reduced motion

- The canvas is hidden from assistive technology and never takes focus, clicks or
  scroll. Keyboard and screen reader use of your app is unchanged.
- The settings panel, welcome and blizzard bar are built from your app's own accessible
  components (or native controls), with labels on every control.
- With "reduce motion" set in the operating system, Christmas mode never starts by
  itself. If the person turns it on anyway, the garland, lights and frost appear without
  animation and the bulbs and ornaments hang still; falling snow is still motion, and they
  chose it.
- The blizzard is strong motion and only ever starts from an explicit choice. While it
  runs the app is inert, focus is on "Switch off blizzard", and Escape ends it.
- Everything can be turned off in one click, and the choice is remembered.

This is decoration. Do not put anything a person needs behind it.

<br>

## Performance

- Nothing is loaded until the mode is on. The effects and three.js are a separate
  chunk (about 640 kB minified, about 170 kB gzipped) fetched on demand, so visitors
  outside the season, and anyone who turned it off, download none of it.
- While on, it renders every frame and reads the page's layout a little at a time
  (capped at 6 ms per frame). It pauses when the tab is hidden. Flakes, piles,
  icicles and flying pieces all have hard limits.
- It uses the GPU continuously while on, like any animated scene. On older laptops
  the Heavy level and the blizzard are noticeable; Light and None are cheap.

<br>

## Safety

- The skill is instructions and source files only. It contains no scripts that
  download or run anything, no install hooks, and no binaries or image files.
- The code it adds to your app makes no network requests, has no telemetry or
  analytics, uses no `eval` or dynamic code, and builds its interface with DOM calls
  rather than HTML strings.
- It stores one small settings object in the browser's localStorage and nothing else.
  Nothing leaves the browser, unless you ask for the optional connection to your own
  user-preferences storage, which then goes through your app's existing code.
- The only dependency it adds is `three` from npm, installed by your own package
  manager under your repository's rules.
- You can read all of it: `skills/christmasize/assets/` is the complete source.

<br>

## Licence

MIT. See [LICENSE](LICENSE). three.js is also MIT licensed and is installed from npm,
not bundled here.

<br>

## Disclaimer

Christmasize is a free, open-source project, provided "as is", without warranty of any
kind (see the [MIT licence](LICENSE)). It is applied by an AI agent that you run, in your
own repository, so what ends up in your app is your decision. By using it, you
acknowledge that:

- You review, test and approve the changes the agent makes before you commit, deploy or
  ship them.
- You use the skill and the code it adds at your own risk. The author is not liable for
  any damage, data loss, downtime or other problems that arise from using them.
- Christmasize is an independent project. It is not affiliated with or endorsed by
  Anthropic, OpenAI or any other company or product named here.
