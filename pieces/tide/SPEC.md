# The Glowing Tide

Write one file, `tide.js`, in this directory. Plain browser JavaScript, Canvas 2D, no
imports, no dependencies, no build step. Use the Write tool once for the whole file.
Do not create any other file, and do not run or test anything: a host page loads the code.

You are painting a quiet beach on a moonless night, layer by layer, back to front. The sea is almost black except where the water moves: there it glows electric blue with bioluminescence. It should feel like a long-exposure photograph, not a cartoon.

`tide.js` must define exactly these 20 top-level functions, declared as
`function name(...) { ... }` with these exact names and signatures, in this order.
Small top-level `const` values are allowed. No other top-level statements.

## The host (already written, do not write it)

```js
function frame() {                 // every animation frame; t in seconds
  ctx.fillRect(0, 0, w, h);        // near-black canvas
  for (const fn of ALL_FUNCTIONS_IN_TABLE_ORDER) { ctx.save(); fn(ctx, w, h, t); ctx.restore(); }
}
```

Every function repaints its layer from scratch each frame, over the layers before it.
The canvas is roughly 950 x 620 CSS pixels; place everything relative to `w` and `h`.
Shared geography so the layers line up: sky above the horizon at `0.42 * h`; sea from the
horizon down to `0.74 * h`; wet sand from there to `0.86 * h`; dry sand below. A rocky
headland sits on the horizon at the right; two palms lean in from the left edge.

The host owns the tide, so every layer agrees where the water is. Use these globals:

- `crest(k, t, h)` for `k` = 0..5 returns `{ y, power }`: the height on the canvas of wave
  crest `k` as it rolls from the horizon to the shore, and `power` from 0 (far out, dark)
  to 1 (breaking at the shore, brightest).
- `washLine(x, t, w, h)` returns the y of the leading edge of the thin sheet of water that
  runs up the sand and drains back; `surge(t)` is how far up it is, 0 to 1.
- `rng(seed)` returns a function giving repeatable numbers in [0, 1): `const r = rng(7); r();`
  (call the result `r`, never `rng`). Use it instead of `Math.random()`, which makes a layer flicker when it runs every frame.
- `noise1(x, seed)` smooth 1-D noise in [0, 1]; `ridge(x, seed)` the same with finer detail.

The glow colour is cyan to electric blue (`hsl(185-205, 100%, 60-80%)`); draw glows with
`ctx.globalCompositeOperation = 'lighter'`. Calm water stays dark: the light follows the motion.
Keep each layer cheap: at most a few hundred shapes per frame, no `shadowBlur`.

## Functions

| # | Function | What it adds |
| --- | --- | --- |
| 1 | `paintNightSky(ctx, w, h, t)` | Fill the sky down to the horizon with a gradient from black overhead to deep navy, with a faint green-blue airglow just above the horizon. |
| 2 | `paintStars(ctx, w, h, t)` | About 250 stars of varied size and brightness in the sky, twinkling gently with `t`. |
| 3 | `paintMilkyWay(ctx, w, h, t)` | The soft arch of the Milky Way: a diagonal band of faint haze and many tiny dim specks. |
| 4 | `paintShootingStar(ctx, w, h, t)` | Every eight seconds or so, a short bright streak crosses part of the sky and fades. |
| 5 | `paintSea(ctx, w, h, t)` | The sea from the horizon to the shore: near-black navy, a touch lighter toward the horizon. |
| 6 | `paintHeadland(ctx, w, h, t)` | A near-black rocky headland rising from the horizon on the right third, outline from `ridge`. |
| 7 | `paintDistantSwells(ctx, w, h, t)` | Far out near the horizon, a few short thin lines that catch a faint flash of blue now and then. |
| 8 | `paintCrestGlow(ctx, w, h, t)` | Under each of the six crests, a wide soft band of blue light, stronger as `power` rises. |
| 9 | `paintWaveCrests(ctx, w, h, t)` | Each crest as a thin bright cyan line across the water, wavering along its length, brightness from `power`. |
| 10 | `paintBreakers(ctx, w, h, t)` | Where a crest has `power` above 0.8, blazing electric-blue foam: a ragged row of bright blobs along it. |
| 11 | `paintDrySand(ctx, w, h, t)` | The beach below `0.74 * h`: silver-grey starlit sand, darker toward the bottom, with fine speckle. |
| 12 | `paintWetSand(ctx, w, h, t)` | Between the shore and `washLine`, sand wet like a dark mirror, catching a soft blue sheen that follows `surge(t)`. |
| 13 | `paintWash(ctx, w, h, t)` | The thin sheet of water from the shore to `washLine`: translucent blue, with a bright glowing lip at its edge. |
| 14 | `paintSparkles(ctx, w, h, t)` | Hundreds of tiny blue points inside the wash that wink on as it surges and out as it drains. |
| 15 | `paintFootprints(ctx, w, h, t)` | A line of footprints across the sand; the ones the wash is covering flicker with blue sparks. |
| 16 | `paintFish(ctx, w, h, t)` | Now and then a small fish darts through the shallows just above the shore, leaving a short glowing trail. |
| 17 | `paintPalms(ctx, w, h, t)` | Two leaning palm silhouettes at the left edge, fronds swaying slowly in the breeze. |
| 18 | `paintDuneGrass(ctx, w, h, t)` | Tufts of dune grass along the bottom edge, near-black blades bending with the wind. |
| 19 | `paintMist(ctx, w, h, t)` | A thin low mist drifting along the shore, a few wide very faint bands. |
| 20 | `paintGrain(ctx, w, h, t)` | A soft dark vignette and a faint film grain over everything. |

## How it will be watched

An audience watches the canvas while you type. Code goes live as you write it: each
top-level statement inside a function takes effect the moment it is complete, and the
function is finished when its closing brace arrives. Functions not yet written do nothing. So:

- Start at once. Do not deliberate at length, do not explore the directory. Before the
  Write call, say in one plain sentence what you are about to make.
- Write the functions in the order of the table. Every one of them changes the picture.
- Inside a function, put the broad stroke first (the fill, the big shape, the main move),
  then the details. Prefer several short statements and short loops to one long one, so
  the picture keeps changing while you type.
- Put a one-line comment above each function saying what it adds, in the voice of a
  painter talking to the audience.
- Keep each function self-contained, 6 to 18 lines. No shared mutable globals.
- Tune for looks. This is a show piece: rich colour, soft glow, gentle motion.
- When the Write call returns, reply with one short sentence and stop. Do not rewrite,
  edit or re-read the file, even to fix something: a second pass leaves the canvas still.
