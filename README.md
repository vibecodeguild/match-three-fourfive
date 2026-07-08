# Swedish Bikini Team — Match-3

A free, unlimited **match-3** beach-party puzzle in vanilla HTML, CSS, and JavaScript. No build step, no frameworks, no accounts, no paywalls.

**18+** fan-made homage. Original art. Not affiliated with any brand or advertising campaign.

## Play

Open `index.html` in a modern browser (Chrome, Firefox, Edge, Safari).

Or serve locally:

```bash
npx --yes serve .
```

## Features

- 8×8 board, 6 piece types, adjacent swaps only when they create a match
- Cascades, combo scoring, floating points, polish animations
- **Unlimited play** — no lives, no timers, no move limits
- **Free boosters** (unlimited): Zap, Type wipe, Shuffle, Party wave
- Free continue when the board has no valid moves
- Side photo galleries with crossfade; optional adult gallery folder
- Web Audio sound effects with mute toggle (no audio files)

## Project layout

```
index.html      # UI shell
styles.css      # Theme & layout
game.js         # Match-3 engine, boosters, scoring
audio.js        # Web Audio SFX + mute
bg-rotator.js   # Side gallery crossfade
assets/icons/   # Piece art
assets/bg/slides/         # Default side photos (01.jpg–20.jpg)
assets/bg/slides-adult/   # Optional adult set (same naming)
```

## Adult photo toggle

Default gallery: `assets/bg/slides/`.

Optional adult set: place `01.jpg`–`20.jpg` in `assets/bg/slides-adult/`. The Adult switch enables when enough files load.

## License

Code and project structure: use freely for personal or educational projects.

Generated/third-party art may have separate constraints — replace assets if you redistribute commercially.
