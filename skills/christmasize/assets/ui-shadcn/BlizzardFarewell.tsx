import './blizzard-farewell.css';

import { christmasConfig } from '../config';

// Anyone's work, anywhere, gone in the storm: a joke for every desk, not one trade.
const LINES = ["Well, that's all my work gone.", 'Out of office, I guess.'];
/** Seconds between one letter appearing and the next. */
const PACE = 0.032;
/** Seconds between the two lines. */
const PAUSE = 0.28;

/** Every letter of the two lines, with when it appears. Worked out once, not on every render. */
const WRITING = LINES.map((line, row) => {
  const before = LINES.slice(0, row).reduce((count, earlier) => count + earlier.length, 0);
  return {
    line,
    letters: Array.from(line).map((letter, index) => ({
      id: `${row}-${index}`,
      letter,
      delay: (before + index) * PACE + row * PAUSE,
    })),
  };
});
/** When the last letter is in: the shrug comes after it. */
const FINISHED = LINES.join('').length * PACE + PAUSE + 0.7;

/**
 * What the blizzard leaves on the empty page: two lines typed out letter by letter, like a
 * typewriter, in the app's own font, and a shrug underneath. It takes no clicks and sits in
 * front of the blizzard's copy of the page (same z-index, later in <body>).
 */
export function BlizzardFarewell() {
  return (
    <div
      className="blizzard-farewell-layer text-foreground"
      style={{ zIndex: christmasConfig.zIndex }}
    >
      {/* Plain text, one span per letter: each appears on its turn, like a typewriter. */}
      <p className="blizzard-farewell">
        {/* Read out whole by screen readers; the letters below are only for the eye. */}
        <span className="blizzard-farewell-said">{LINES.join(' ')}</span>
        {WRITING.map(({ line, letters }) => (
          <span key={line} aria-hidden="true" className="blizzard-farewell-line">
            {letters.map(({ id, letter, delay }) => (
              <span key={id} style={{ animationDelay: `${delay}s` }}>
                {letter}
              </span>
            ))}
          </span>
        ))}
      </p>
      <p
        className="blizzard-farewell-shrug text-muted-foreground"
        style={{ animationDelay: `${FINISHED}s` }}
        aria-hidden
      >
        {'¯\\_(ツ)_/¯'}
      </p>
    </div>
  );
}
