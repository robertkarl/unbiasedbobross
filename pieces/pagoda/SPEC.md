# Pagoda in the Garden

Write one file, `pagoda.js`, in this directory. Plain browser JavaScript, Canvas 2D, no
imports, no dependencies, no build step. Use exactly one file-modifying tool call per function, in the table order.
Write `paintSky` in the first call and leave a final `// NEXT_FUNCTION` marker.
Use 23 successive Edit calls. In each call, replace the marker with one new
top-level function followed by the marker. Omit the marker on the final edit.
Wait for each tool result before starting the next function.
Do not create any other file, and do not run or test anything: a host page loads the code.

You are building a voxel-art diorama, piece by piece: a three-storey pagoda in a Japanese garden with a pond, a red bridge, cherry trees in blossom, pines, bamboo, lanterns and a torii gate. Colourful, varied, full of small details.

`pagoda.js` must define exactly these 24 top-level functions, declared as
`function name(...) { ... }` with these exact names and signatures, in this order.
Small top-level `const` values are allowed. No other top-level statements.

## The host (already written, do not write it)

The host owns a voxel grid, a slowly swaying camera and the renderer (it shades the three
visible faces of every cube). The grid is 64 x 48 x 64: `x` 0..63 runs east, `z` 0..63 runs
south, `y` 0..47 runs UP. The camera looks from the south-east, so south and east faces show.

```js
// whenever a build function arrives or changes:
grid.clear(); for (const fn of ALL_BUILD_FUNCTIONS_IN_TABLE_ORDER) fn();
// every animation frame, t in seconds:
paintSky(ctx, w, h, t);  drawAllVoxels();  then the other paint functions, in table order
```

So a `build...` function takes no arguments, runs once, and only places voxels. It must
give the same result every time it runs: no `Math.random()`, no `Date`.
The `paint...` functions draw on the 2D canvas (about 950 x 620 CSS pixels) every frame,
wrapped in `ctx.save()` / `ctx.restore()`.

Globals the host defines (use them, never define them):

- `vox(x, y, z, color)` sets one voxel. `color` is a CSS string such as `'#d94f3d'`; `null` removes the voxel.
- `box(x0, y0, z0, x1, y1, z1, color)` fills a solid block, corners inclusive; with `null` it carves.
- `ring(cx, y, cz, half, color)` a hollow square outline at height `y`, from `cx - half` to `cx + half`.
- `disc(cx, y, cz, r, color)` a flat filled circle; `ball(cx, cy, cz, r, color)` a filled sphere.
- `topAt(x, z)` the `y` of the highest voxel in that column (-1 if empty): stand things on `topAt(x, z) + 1`.
- `mix(colorA, colorB, k)` blends two colours, `k` from 0 to 1, and returns a colour.
- `rng(seed)` returns a function giving repeatable numbers in [0, 1): `const r = rng(7); r();`
  (call the result `r`, never `rng`).
- `project(x, y, z)` returns `{ x, y }`, the canvas pixel of a grid point under the current
  camera, for the `paint...` functions. `NX`, `NY`, `NZ` are 64, 48, 64.

Coordinates outside the grid are ignored. Vary colours a little from voxel to voxel with
`mix` and `rng` so surfaces have grain. Shared layout, so the parts line up:

- Ground: `y` 0..3, grass surface at `y` = 3. Things stand on `y` = 4.
- Pagoda: centred on `x` = 32, `z` = 32. Stone platform `x`, `z` 22..42 at `y` 4..5.
  Storey 1 walls `x`, `z` 25..39, `y` 6..12; roof 1 `y` 13..15, reaching `half` = 11 from the centre.
  Storey 2 walls 27..37, `y` 16..21; roof 2 `y` 22..24, `half` = 9.
  Storey 3 walls 29..35, `y` 25..29; roof 3 `y` 30..33, `half` = 7. Spire `y` 34..43.
  A roof is a stack of `ring`s and filled squares that narrows as it rises, widest at the
  bottom, with each of its four corner tips lifted one or two voxels (the upturned eaves).
- Path: from the south edge (`x` 31..33, `z` = 63) north to the platform steps at `z` = 43. Torii gate over the path at `z` = 57.
- Pond: centre `x` = 49, `z` = 49, radius 8, water surface at `y` = 3. The bridge crosses it along `z` = 49, from `x` = 39 to 59.
- Cherry trees near (10, 46), (14, 18), (50, 12) and (56, 30). Pines in the north-east, bamboo in the north-west corner, rocks in the south-west.

Palette to start from: grass `#6aa84f` / `#4f8f3a`, stone `#9aa0a6`, water `#3d85c6` / `#6fa8dc`,
pagoda red `#c0392b`, wall cream `#f3e9d2`, roof teal `#1f5f5b` / `#2e8b84`, gold `#f1c232`,
dark wood `#5b3a29`, blossom `#ffb7c5` / `#ff8fab` / `#ffe4ec`, pine `#1e5631`, bamboo `#8bc34a`,
lantern glow `#ffd966`.

## Functions

| # | Function | What it adds |
| --- | --- | --- |
| 1 | `paintSky(ctx, w, h, t)` | The backdrop behind the diorama: a soft spring-morning gradient from pale blue to peach, a hazy sun and two or three drifting clouds. |
| 2 | `buildGround()` | The lawn: fill `y` 0..2 with earth brown and `y` = 3 with grass in patchy greens, then a few low grassy mounds one voxel high. |
| 3 | `buildPond()` | The pond: water discs in two blues at `y` = 3, a darker deep centre, and a rim of grey stones standing one voxel above the grass. |
| 4 | `buildPath()` | A stepping-stone path of pale stone slabs from the south edge to the platform, with gravel either side. |
| 5 | `buildPlatform()` | The stone platform under the pagoda, a paler top course, and three steps down to the path on the south side. |
| 6 | `buildFirstStorey()` | Storey 1: cream walls, red corner posts and beams, a dark doorway facing south, lattice windows on the south and east walls. |
| 7 | `buildFirstRoof()` | Roof 1: a wide teal roof with a red underside rim, a lighter ridge line along the edges, corner tips lifted and tipped with gold. |
| 8 | `buildSecondStorey()` | Storey 2: narrower cream walls with red posts, a red balcony rail around its foot, windows. |
| 9 | `buildSecondRoof()` | Roof 2: the same roof shape, smaller, corners lifted and gold-tipped. |
| 10 | `buildThirdStorey()` | Storey 3: the smallest storey, red posts, cream walls, a round window on the south and east faces. |
| 11 | `buildThirdRoof()` | Roof 3: the top roof, steeper, rising to a point, corners lifted and gold-tipped. |
| 12 | `buildSpire()` | The golden spire: a thin mast with stacked rings of decreasing size and a small ball at the tip. |
| 13 | `buildLanterns()` | Lanterns: a glowing voxel hanging under each corner of roofs 1 and 2, and four stone lanterns along the path, each a post, a glowing box and a cap. |
| 14 | `buildBridge()` | The arched red bridge over the pond: a deck that rises to the middle and falls again, posts and handrails on both sides. |
| 15 | `buildCherryTrees()` | Four cherry trees: a dark leaning trunk with a couple of branches, and a crown of several overlapping blossom balls in three pinks, with stray petals on the grass below. |
| 16 | `buildPines()` | Five or six pines in the north-east: a brown trunk and stacked dark-green discs that narrow to a tip, heights varied. |
| 17 | `buildBamboo()` | A bamboo grove in the north-west corner: twenty or so thin green stalks of varied height with darker joints and small leaf tufts at the top. |
| 18 | `buildRocks()` | A rock garden in the south-west: a raked pale gravel bed with three mossy boulders of different sizes. |
| 19 | `buildToriiGate()` | The torii gate over the path: two red posts, a double crossbeam wider than the posts, a dark cap on top. |
| 20 | `buildFlowers()` | Small touches: flowers in four colours dotted over the lawn, round bushes, lily pads with pink blooms and two orange koi in the pond. |
| 21 | `buildFence()` | A low dark-wood fence with posts along the north and west edges of the garden. |
| 22 | `paintPetals(ctx, w, h, t)` | Cherry petals drifting down across the whole canvas: sixty or so small pink flecks that fall, sway sideways and wrap. |
| 23 | `paintGlow(ctx, w, h, t)` | Warm light: a soft pulsing radial glow at each lantern, placed with `project`, drawn with `globalCompositeOperation = 'lighter'`. |
| 24 | `paintVignette(ctx, w, h, t)` | A soft vignette around the edges, and a small signature in the bottom right corner. |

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
- Keep each function self-contained, 6 to 20 lines. No shared mutable globals.
- Tune for looks. This is a show piece: rich colour, soft glow, gentle motion.
- When the 24th function lands, reply with one short sentence and stop.
