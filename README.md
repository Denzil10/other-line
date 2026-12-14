# The Other Line

A daily browser game: you have a cart, the store has four to six checkout lines, you tap the one you'd join. Then every line plays out at once, with a ghost of you in each, so you see exactly where you would have finished. Five trips a day, the same store for everyone, an emoji row to share.

Play: https://denzil10.github.io/other-line/

Built by [Denzil Nelson](https://denzil10.github.io).

## How it works
- Static site, no build step, no dependencies, no tracking: `index.html`, `style.css`, `sim.js` (the store model), `game.js` (UI, race, scoring, share). About 30 KB.
- `sim.js` is a seeded queue model. Each shopper costs ~20 s fixed (greeting, payment, bags) plus ~2.8 s per item, more for cash/coupons, adjusted by the cashier (trainee 1.7×, veteran 0.7×, chatty +14 s/shopper). Self-checkout is one queue feeding four machines with slower scanning and attendant calls. Hidden events (price checks, declined cards) are drawn from the seed but not shown before the race.
- Daily trips are seeded from the local date (`SIM.hash("YYYY-MM-DD:trip")`). `makeFairStore` rerolls until the visible clues decide the trip (best estimate ≥15 s ahead) and a naive rule (fewest shoppers or fewest items) costs ≥20 s. Details: `docs/model.md`.
- Score: seconds lost to the best line (green ≤5 s, yellow ≤45 s, red beyond), plus whether your pick matched the best line given what was visible.

## Tests
- `node tests/strategies.js sim.js`: win rate of naive rules vs the visible estimate on 4,000 stores per trip type.
- `PYTHONPATH=~/.agents python3 tests/playtest.py <url> <outdir>`: headless Chrome at 1280×800 and 390×844, plays all five trips, captures screenshots, console errors and load timings. The automation browser injects one "Cannot redefine property: offsetHeight" pageerror on every page (also on a blank page); filter it.
- `tests/og.html` renders `og.png` (1200×630) when screenshotted at that size.

## License
MIT
