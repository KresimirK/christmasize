# Behaviours and tunable values

What each part of Christmas mode does, and the value to change if someone wants it
different. Paths are inside the copied `christmas-mode` folder. Host-specific settings
(`config.ts`) are covered in [configuration.md](configuration.md); the values here are
the feel of the effects and normally stay as they are.

## The canvas (`overlay.ts`, `engine/index.ts`)

- One transparent WebGL canvas covers the window. It is placed in the browser's top
  layer (`popover="manual"`), so it is in front of every dialog and menu regardless of
  z-index, and it has `pointer-events: none`, so it never takes a click, a hover or a
  scroll. It is `aria-hidden`.
- The camera is set up so that the plane at depth 0 matches the page pixel for pixel.
  Snow can therefore land exactly on interface elements while flakes in front of and
  behind that plane have real depth.
- Nothing is loaded until the mode is on and the welcome has been closed. The engine is
  a dynamic `import()`, so three.js is a separate chunk that most visits never download
  out of season.
- If WebGL is not available the canvas is removed and the app carries on untouched.
- Rendering pauses while the tab is hidden.

| Value | Where | Default |
| --- | --- | --- |
| Fade in / out of the whole layer | `overlay.ts` `FADE_MS` | 500 ms |
| Field of view (depth strength) | `engine/index.ts` `FIELD_OF_VIEW` | 30 degrees |
| Highest device pixel ratio rendered | `engine/index.ts` `resize()` | 2.5 |
| Exposure of the scene | `engine/index.ts` `toneMappingExposure` | 1.05 |
| Time per frame spent reading the page | `engine/index.ts` `scanner.tick(now, 6)` | 6 ms |
| Elements that shake their snow off when pressed | `engine/index.ts` `PRESSABLE` | buttons, links, inputs, tabs, switches |

## Snow (`engine/snow.ts`)

- Flakes fall through depth: far ones are small and slow, near ones large and out of
  focus, like a camera's depth of field. Most are small, uneven clumps of tiny crystals
  that turn as they fall; out of focus they soften into a haze, never a ring. Many of the
  flakes in focus, near the page, are whole six-armed crystals.
- Levels: None, Light, Heavy, and Blizzard (see below). Until someone picks one, it
  is Light, on light and dark pages alike.
- Dark mode shows fewer flakes per level, because white on dark reads much heavier than
  pale blue on white.
- When snow is switched on it starts from the top of the window and works its way down.
  On a page reloaded with the mode already on, it is simply there.
- Piling: flakes that reach an edge settle on it and build a pile. Piles grow in
  gradually, taper towards their ends, slide when they get too steep and spill over the
  sides. A strip of snow also builds along the bottom of the window.
- Loose snow: snow knocked off a pile falls as powder with gravity.
- Sweeping: a fast stroke of the mouse brushes snow away along its path, and the cursor
  turns into a hand while it is brushing snow off a pile; holding Shift
  turns the cursor into a broom at full strength and shows a ring where it is. "Sweep
  all" in the panel blows every pile away at once.
- Pressing a button, link or field shakes off the snow lying on it.
- With piling switched off, snow only falls past and what had built up is blown away.

| Value | Where | Default |
| --- | --- | --- |
| Flakes, fall speed, deposit rate and gustiness per level | `LEVELS` | light 520, heavy 1250, blizzard 3600 flakes |
| Share of flakes kept in dark mode | `DARK_SHARE` | light 0.3, heavy 0.4, blizzard 0.75 |
| Hard limits | `MAX_FLAKES`, `MAX_PUFFS`, `MAX_PILE_VERTS` | 6400, 2400, 900 000 |
| Broom size | `SWEEP_RADIUS` | 34 px |
| Mouse speed that starts sweeping, and full strength | `engine/index.ts` `(pace - 1000) / 1200` | 1000 to 2200 px a second |
| How fast a pile grows into view | `update()` `1 - Math.exp(-dt / 1.1)` | about a second |
| Soft shadow round piles (light theme) | `HALO` | 4 px |

## Where snow lands (`engine/ledges.ts`)

- The page's real DOM is read for edges snow can sit on: each word (shaped to the tops
  of its letters, so snow sits lower on an "o" than on an "l"), and the top edge of
  anything with a background, a border or a picture: cards, buttons, inputs, icons,
  images.
- Hidden, clipped, faded and covered parts hold no snow: a pile stops exactly where a
  menu overlaps a card.
- Piles follow their element as the page scrolls or animates. A pile is remembered when
  its element scrolls out of view and comes back with it; when the element is removed
  from the page, its snow falls.
- The page is read a little each frame, and again after DOM changes, scrolling, resizing
  and finished animations, so a busy screen never stalls.

| Value | Where | Default |
| --- | --- | --- |
| Most ledges tracked at once | `MAX_LEDGES` | 1800 |
| Elements never read | `SKIP_TAGS` | script, style, canvas, video, iframe and similar |
| Smallest text that holds snow | `scan()` `fontSize >= 9` | 9 px |
| How steep a pile can get | `scan()` `slope` | 0.45 on text, 0.7 on boxes |
| Re-read interval with no changes | `tick()` | 2 s |

## Floating surfaces (`engine/lift.ts`, `engine/frost.ts`)

- Dialogs, sheets, menus and popovers are "lifted": the weather passes behind them
  instead of over their content. Their top edge still catches snow.
- While one stays open it freezes: feathers of frost creep in from its four corners and
  glass icicles grow from its bottom edge. Sweeping snaps icicles off; they grow back.
- With reduced motion the frost and icicles appear fully grown instead of growing.

| Value | Where | Default |
| --- | --- | --- |
| What counts as a floating surface | `config.ts` `liftedSelector` | roles dialog, alertdialog, menu, listbox, and open `<dialog>` |
| Most surfaces handled at once | `lift.ts` `MAX_LIFTED`, `frost.ts` `MAX_SURFACES` | 4 (the most recent) |
| Smallest surface considered | `lift.ts` `findLifted()` | 80 by 36 px |
| Largest corner frost | `frost.ts` `FROST_SIZE` | 118 px |
| Most icicles | `frost.ts` `MAX_ICICLES` | 400 |

## Garland, lights and hanging ornaments (`engine/decorations.ts`)

- A pine garland made of individual sprigs hangs along the top of the window and down
  its upper corners. It drops in from above the window as if let go, lands slack with
  its middle sagging a little, hangs like that for a moment, then is pulled tight and
  eases level, with no snap or visible bounce. Switched off, it is lifted back up and
  away. Keep this gentle: a deep sag or a springy bounce looks awkward.
- An optional string of lights is woven through it. It has the same entrance as the
  garland, on its own: it drops in, lands slack and is pulled tight. The bulbs ride it
  dark and light up one after another once it has landed. Lit, they run through a tree-light controller's programmes, about seven seconds each,
  one crossing into the next: every other bulb blinking, every third chasing along the
  string, two sets fading in turn, random twinkling, the string filling up and emptying,
  and pairs on, pairs off. Each bulb warms up and cools down rather than snapping. The
  glow they throw down the page follows them patch by patch, in each bulb's own colour,
  so it blinks and chases with them. The lights do not need the garland: without it they
  hang on their bare wire.
- On a dark page the glow is drawn differently, because there the eye sees the faintest
  light and any outline it has. It is a layer of its own (`darkGlow.ts`) over the app that
  brightens what is behind it (screen blending), in wide pools, each in one of the bulbs'
  colours in turn, dimming and brightening with the bulbs above it. Each pool fades from the
  top edge to exactly nothing, in its own colour all the way, and neighbours overlap, so
  there is no edge, band or stripe to see. Do not draw it on the scene's canvas: that is a
  see-through layer, and light with no coverage of its own breaks what is drawn over it
  (rings round the bulbs, tinted snowflakes). Do not blur the bulbs' colours together either:
  they alternate every 40px, and blurred together they turn brown.
- A few ornaments hang from it on gold thread and swing when the cursor passes. They
  come and go with the Ornaments switch (with the floor ornaments too, when those are
  on). Like the lights, they do not depend on the garland: switching the garland off
  never takes them down, and without it they hang from the top edge of the window.
  Taken away, each is drawn up on its thread and shrinks, with no bounce.
- In a blizzard the wind blows the hanging ornaments and the bulbs out sideways.
- With reduced motion it appears in place with no drop or sag, the lights stay steadily on,
  and neither the bulbs nor the hanging ornaments swing.

| Value | Where | Default |
| --- | --- | --- |
| How far the garland hangs down the sides | `DROP` | 210 px |
| How far the lights' glow reaches | `WASH_REACH` | 360 px |
| How far above the window a string starts | `LIFT` | `DROP` + 60 px |
| How deep a string's middle sags when it lands | `SLACK` | 12 px |
| How long it hangs slack before it is pulled tight | `Hang.update()` `this.slackFor = 0.3` | 0.3 s |
| How it is pulled tight (stiffness, damping) | `Hang.update()` | 55, 13: eases in, barely any overshoot |
| How long each lights programme runs | `PROGRAMME_SECONDS` | 7 s |
| The lights programmes, in order | `treeLights()` | alternate, chase, fade, twinkle, fill, pairs |
| How many patches the glow is split into across the window | `BULB_MAP` | 256 |
| How far apart the glow's pools are on a dark page | `darkGlow.ts` `POOL` | 260 px |
| How far down a dark page the glow reaches | `darkGlow.ts` `REACH` | 300 px |
| How strong a pool is at its brightest on a dark page | `darkGlow.ts` `STRENGTH` | 0.62 |
| Which ornaments hang, in order | `HANG_KINDS` | bauble, star, bauble, cane, bauble, bell |
| Where the hanging ornaments go | `layout()` `for (let place = width * 0.82; place > 240; place -= width * 0.095)` | every 9.5% of the width, from 82% leftwards, none in the first 240 px |
| Hooks the light string sags between | `Math.max(2, Math.round(width / 190))` | one every 190 px |
| Bulb colours | `config.ts` `christmasPalette.bulbs` | red, green, amber, blue |

## Ornaments on the floor (`engine/ornaments.ts`, `engine/models.ts`)

Off by default. Set `floorOrnaments: true` in `config.ts` to have them; they then come
and go with the Ornaments switch, together with the hanging ones.

- Glass baubles, candy canes, gold stars and bells, and wrapped gifts drop in and settle
  on the snow at the bottom of the window. They are solid: they bump into each other and
  the sides of the window.
- The cursor moves them: run into one to push it, hit it fast to kick it, come up under
  it to throw it, click it to pop it into the air. Clicks still reach the app.
- During a blizzard the wind rolls them along the floor.
- They are hidden wherever a floating surface is in front of them.

| Value | Where | Default |
| --- | --- | --- |
| Starting number, step and limit | `config.ts` `ornaments` | 24, 12, 96 |
| Gravity | `ornaments.ts` `GRAVITY` | 1500 px/s² |
| Size of the cursor as a solid object | `ornaments.ts` `CURSOR_RADIUS` | 18 px |
| Kinds of ornament | `models.ts` `ORNAMENT_KINDS` | four baubles, cane, star, bell, two gifts |

## Blizzard (`blizzard.ts`)

- Choosing Blizzard clears the settled snow, fills the air with fast sideways snow and
  takes the page apart.
- The live app is never touched. A copy of the app root is laid over it and the live one
  is made `inert`. The copy comes to pieces: small things first (icons, labels,
  buttons), then the rows and cards they sat in, then the panels; big cards crack into
  shards as they go. Each piece shakes in place, harder and harder, and is torn off
  sideways: light pieces are carried straight off, heavy ones drop to the bottom of the
  window and are dragged along it off the screen. The cursor can push them on the way.
- Nothing stays: whatever is still showing once everything planned has gone leaves in
  one last gust, and the screen is empty.
- A moment after the screen is empty it gets a farewell: two lines typed out letter by
  letter, like a typewriter, in the app's own font ("Well, that's all my work gone." /
  "Out of office, I guess."), then a text shrug. The wording is a joke; change it to suit the
  product if a better one fits.
- A bar at the bottom, "Switch off blizzard", or the Escape key, ends it: the copy fades
  out and the app is there exactly as it was, with its state, scroll positions and
  typed text intact.
- A blizzard is never remembered: reloading the page always returns to normal snow.

| Value | Where | Default |
| --- | --- | --- |
| Which element is copied | `config.ts` `appRootSelector` | `#root` |
| Things that tear off whole | `WHOLE` | buttons, links, inputs, images, icons, table cells |
| Most flying pieces / containers | `MOST_PIECES`, `MOST_SHELLS` | 420, 140 |
| First piece, and how long until the last | `startBlizzard()` `bit.at = 0.4 + 20 * ...` | 0.4 s, about 20 s |
| How long a piece shakes before it goes | `WARN` | 0.9 s |
| Cards at least this big break into shards | `BREAKS` | 26 000 px² |
| Gravity | `GRAVITY` | 1100 px/s² |
| Size of the cursor as a solid object | `CURSOR` | 26 px |
| Fade when it ends | `stop()` | 350 ms |
| Wait before the farewell, once the screen is empty | `frame()` `emptyFor > 1.5` | 1.5 s |
| Farewell wording and writing speed | `ui/BlizzardFarewell` `LINES`, `PACE`, `PAUSE` | 0.055 s a letter |

## Settings, defaults and the welcome (`store.ts`)

- Remembered per browser in localStorage: on or off, snow level (or "follow the
  theme"), piling, garland, lights, number of ornaments, and whether the welcome has
  been seen.
- On by default during the season in `config.ts` (1 December to 6 January) until
  someone chooses otherwise; their choice is then what is remembered.
- Off by default, always, for automated runs and for people who have asked their system
  for reduced motion. They can still turn it on.
- The welcome shows once, the first time the mode is on. Effects start only when "Let it
  snow" is pressed (or it is closed another way). A callout then points at the Christmas
  mode button once. "I don't want it" turns the mode off for that person instead, with no
  callout; the button still turns it back on.
- Turning the mode on by hand from the panel skips the welcome.
- `christmasStore.replayIntro()` shows the welcome again, for demos and testing.
