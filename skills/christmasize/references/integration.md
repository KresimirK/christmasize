# Optional: a switch for everyone, and settings that follow the person

Out of the box Christmas mode needs no backend. It is offered to everyone, and each
person's settings are remembered in their own browser. That is the right default, and
it is what the skill sets up.

Two optional hooks let an app go further, using whatever it already has. Do this only
when the user asks for it. Do not add a backend, an endpoint, a database column or a
feature-flag service for it: both hooks are for plugging into things the app already
has. If the app has neither, say so and leave the defaults.

## 1. One switch for everyone

For an app where an administrator, an organisation setting or a feature flag should
decide whether Christmas mode exists at all.

- In `config.ts` set `availableByDefault: false`. Nothing shows on page load: no
  button, no effects, no welcome.
- When the app knows the answer, call `christmasStore.setAvailable(true)` (or `false`).
  Call it again whenever the answer changes.
- The switch decides when: with it, the `season` dates are not used, and the mode starts
  on for everyone (admins included) as soon as the switch is on. Each person can still
  turn it off for themselves.

```ts
import { christmasStore } from './christmas-mode/store';

// Wherever the app already reads its flags or organisation settings:
christmasStore.setAvailable(flags.isOn('christmas-mode'));
```

While it is not available, each person's own choice ("Turn off", snow level and so
on) is kept; it simply has no effect until the switch is on again.

Keep `availableByDefault: false` whenever the answer comes from a request, so nobody
sees the mode flash on and then vanish when the answer turns out to be "off".

When the answer comes from a request, an app left open will not hear that the switch
changed. Ask again when its window comes back into view (`focus`, and `visibilitychange`
to visible) and every couple of minutes, never more often than every ten seconds, and
pass the answer to `setAvailable`. A failed ask changes nothing. That way turning the
switch on reaches everyone without a reload, with the welcome for anyone who has not
seen it, and turning it off takes it away.

```ts
const RECHECK_EVERY_MS = 2 * 60 * 1000;
const RECHECK_AT_MOST_EVERY_MS = 10 * 1000;

/** Keeps the switch up to date in an open app; returns the function that stops it. */
export function watchChristmasSwitch(isOn: () => Promise<boolean>): () => void {
  let askedAt = 0;
  const ask = () => {
    if (Date.now() - askedAt < RECHECK_AT_MOST_EVERY_MS) return;
    askedAt = Date.now();
    isOn()
      .then(on => christmasStore.setAvailable(on))
      // Not known this time: what is showing stays as it is.
      .catch(() => undefined);
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') ask();
  };
  ask();
  window.addEventListener('focus', ask);
  document.addEventListener('visibilitychange', onVisible);
  const interval = window.setInterval(ask, RECHECK_EVERY_MS);
  return () => {
    window.removeEventListener('focus', ask);
    document.removeEventListener('visibilitychange', onVisible);
    window.clearInterval(interval);
  };
}
```

`isOn` is the app's own function that reads its flag or organisation setting.

The admin's control itself (a toggle on a settings page) is the app's own feature:
build it with the app's components and its existing way of saving settings.

## 2. Settings that follow the person

For an app with accounts, where someone's settings (and the fact that they have seen
the welcome) should be the same on every browser they sign in from.

The store stays the source of truth in the page, and localStorage stays as the copy
that makes the first paint right. The app adds two things, using its existing "user
preferences" storage:

- **On sign-in or page load**, once it knows who the person is, it fetches what it has
  saved for them and calls `christmasStore.adopt(userId, saved)`, with `saved` being
  the stored object or `null` when there is none. What the app has wins. With nothing
  saved, the person keeps what this browser holds if it is theirs, and someone else
  signing in on the same browser starts fresh.
- **On every change**, it saves `christmasSettings(christmasStore.getState())`, a small
  plain object, a moment after the last change.

```ts
import { christmasSettings, christmasStore } from './christmas-mode/store';

/** Call once the signed-in person is known; returns the function that stops it. */
export function syncChristmasSettings(
  userId: string,
  load: () => Promise<unknown>, // resolves to what was saved, or null if nothing was
  save: (settings: object) => Promise<void>
): () => void {
  let stopped = false;
  let loaded = false;
  let timer: number | undefined;
  let lastSaved = '';
  let saving = false;
  let again = false;
  let stopWatching = () => {};

  // One save at a time, always of the latest settings: a slow save can never land after a
  // newer one and undo it.
  const push = () => {
    if (saving) {
      // Goes once the one on its way is done.
      again = true;
      return;
    }
    const next = JSON.stringify(christmasSettings(christmasStore.getState()));
    if (next === lastSaved) return;
    saving = true;
    save(JSON.parse(next))
      .then(() => {
        lastSaved = next;
      })
      // A failed save is not tried again straight away: the browser still has the settings,
      // and the next change tries again.
      .catch(() => undefined)
      .finally(() => {
        saving = false;
        if (again) {
          again = false;
          push();
        }
      });
  };

  load()
    .then(saved => {
      if (stopped) return;
      christmasStore.adopt(userId, saved ?? null);
      loaded = true;
      if (saved) lastSaved = JSON.stringify(christmasSettings(christmasStore.getState()));
      else push();
      stopWatching = christmasStore.subscribe(() => {
        window.clearTimeout(timer);
        timer = window.setTimeout(push, 600);
      });
    })
    // The app could not say: what this browser holds stands, and nothing is overwritten.
    .catch(() => undefined);

  return () => {
    stopped = true;
    stopWatching();
    window.clearTimeout(timer);
    // The last change still goes, after any save already on its way.
    if (loaded) push();
  };
}
```

`load` and `save` are the app's own functions for reading and writing a user
preference. The skill's files never make a request themselves.

Rules for this hook:

- What is saved is exactly the object `christmasSettings()` returns: `enabled`, `snow`,
  `piling`, `decorations`, `lights`, `ornaments`, `introSeen`. No personal data.
  `adopt` checks every field of what comes back and ignores anything of the wrong kind.
- Do not sync while one person is viewing the app as another (support or admin
  "view as" modes): those settings belong to the other person.
- Do not sync in automated runs (`isAutomatedRun()`).
- If both hooks are used, call `adopt` before `setAvailable(true)`, so the welcome
  never shows for someone who has already seen it elsewhere.

## Reporting

When either hook was wired up, say in the final report which of the app's existing
functions it uses, and that the skill's own files still make no requests.
