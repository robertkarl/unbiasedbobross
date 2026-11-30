# Mountain Lake at Dusk

Write one file, `painting.js`, in this directory. Plain browser JavaScript, Canvas 2D, no
imports, no dependencies, no build step. Use the Write tool once for the whole file.
Do not create any other file, and do not run or test anything: a host page loads the code.

You are painting a landscape, layer by layer, back to front: sky, mountains, a lake, a meadow with a cabin and trees.

`painting.js` must define exactly these 22 top-level functions, declared as
`function name(...) { ... }` with these exact names and signatures, in this order.
Small top-level `const` values are allowed. No other top-level statements.

## The host (already written, do not write it)

```js
function frame() {                 // every animation frame; t in seconds
  ctx.fillRect(0, 0, w, h);        // blank primed canvas
  for (const fn of ALL_FUNCTIONS_IN_TABLE_ORDER) { ctx.save(); fn(ctx, w, h, t); ctx.restore(); }
}
```

Every function repaints its layer from scratch each frame, over the layers before it.
The canvas is roughly 950 x 620 CSS pixels; place everything relative to `w` and `h`.
Shared geography so the layers line up: the horizon is at `0.62 * h`; the lake runs from
the horizon to `0.82 * h`; the meadow covers the rest; the sun is near `0.3 * w`; the cabin
stands near `0.22 * w`; the big tree near `0.85 * w`.

Helpers the host defines globally (use them; `Math.random()` inside a function that
runs every frame makes the picture flicker):

- `rng(seed)` returns a function giving repeatable numbers in [0, 1): `const r = rng(7); r();`
- `noise1(x, seed)` smooth 1-D noise in [0, 1]; `ridge(x, seed)` the same with finer detail
  on top, good for mountain and hill outlines.

Keep each layer cheap: at most a few hundred shapes per frame.

## Functions

| # | Function | What it adds |
| --- | --- | --- |
| 1 | `paintSky(ctx, w, h, t)` | Fill the whole canvas with a dusk sky gradient: deep blue at the top through violet to warm orange at the horizon (about 62% down). |
| 2 | `paintStars(ctx, w, h, t)` | A hundred or so small stars in the upper sky that twinkle slowly with `t`. |
| 3 | `paintSun(ctx, w, h, t)` | A low sun just above the horizon with a wide soft radial glow. |
| 4 | `paintClouds(ctx, w, h, t)` | Several soft clouds built from overlapping translucent ellipses, lit pink underneath, drifting slowly sideways and wrapping. |
| 5 | `paintFarMountains(ctx, w, h, t)` | A distant hazy blue-violet mountain range across the full width, outline from `ridge`. |
| 6 | `paintNearMountains(ctx, w, h, t)` | A closer, darker, taller range with a different seed, overlapping the far one. |
| 7 | `paintSnowCaps(ctx, w, h, t)` | Pale snow on the highest parts of the near range (same outline as `paintNearMountains`). |
| 8 | `paintMist(ctx, w, h, t)` | Horizontal bands of translucent mist at the foot of the mountains, drifting slowly. |
| 9 | `paintLake(ctx, w, h, t)` | A lake filling the area from the horizon down to about 82% of the height, mirroring the sky colours, darker toward the viewer. |
| 10 | `paintSunPath(ctx, w, h, t)` | The sun's shimmering reflection: short bright horizontal dashes down the lake under the sun, moving with `t`. |
| 11 | `paintRipples(ctx, w, h, t)` | Thin pale ripple lines across the lake that slide gently. |
| 12 | `paintFarShore(ctx, w, h, t)` | A dark tree-line strip along the far shore at the horizon with tiny pointed pine tops. |
| 13 | `paintMeadow(ctx, w, h, t)` | The near bank: a rolling dark green meadow across the bottom of the canvas, outline from `ridge`. |
| 14 | `paintPines(ctx, w, h, t)` | Eight to twelve tall pine trees of varied size standing on the meadow, each a trunk with stacked jagged tiers, swaying a little. |
| 15 | `paintCabin(ctx, w, h, t)` | A small log cabin on the meadow with a pitched roof, a door and one warmly lit window that flickers. |
| 16 | `paintSmoke(ctx, w, h, t)` | Smoke puffs rising and spreading from the cabin's chimney, fading as they climb. |
| 17 | `paintBigTree(ctx, w, h, t)` | One large leafy tree in the right foreground: a dark branching trunk and a crown of many overlapping leaf blobs. |
| 18 | `paintGrass(ctx, w, h, t)` | Hundreds of thin grass blades along the bottom edge, waving in the wind. |
| 19 | `paintFlowers(ctx, w, h, t)` | Small wildflowers scattered in the grass in three or four colours. |
| 20 | `paintBirds(ctx, w, h, t)` | A loose flock of small V-shaped birds crossing the sky, wings flapping. |
| 21 | `paintFireflies(ctx, w, h, t)` | Glowing fireflies wandering above the meadow, pulsing. |
| 22 | `paintVignette(ctx, w, h, t)` | A soft dark vignette around the edges, and a small signature in the bottom right corner. |

## How it will be watched

An audience watches the canvas while you type. Each function goes live the moment its
closing brace arrives; functions not yet written do nothing. So:

- Start painting at once. Do not deliberate at length, do not explore the directory. Before
  the Write call, say in one or two plain sentences what you are about to paint.
- Write the functions in the order of the table. Every one of them changes the picture.
- Put a one-line comment above each function saying what it adds, in the voice of a
  painter talking to the audience.
- Keep each function self-contained, 8 to 25 lines. No shared mutable globals.
- Tune for looks. This is a show piece: rich colour, soft gradients, gentle motion.
- When the Write call returns, reply with one short sentence and stop. Do not rewrite,
  edit or re-read the file.
