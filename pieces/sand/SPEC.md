# Falling Sand

Write one file, `sand.js`, in this directory. Plain browser JavaScript, Canvas 2D, no
imports, no dependencies, no build step. Use the Write tool once for the whole file.
Do not create any other file, and do not run or test anything: a host page loads the code.

You are building a falling-sand toy, a cellular automaton: three spouts pour sand, water and acid into a box of walls. Sand piles and sinks through liquid, water finds its level, acid eats what it touches.

`sand.js` must define exactly these 18 top-level functions, declared as
`function name(...) { ... }` with these exact names and signatures, in this order.
Small top-level `const` values are allowed. No other top-level statements.

## The host (already written, do not write it)

The host owns the grid, the scan and the loop. The grid is `W` = 160 cells wide and `H` = 100
tall; x grows right, y grows DOWN (row 0 is the top). Each cell holds one of the constants
`EMPTY`, `SAND`, `WATER`, `WALL`, `ACID`. Nothing appears and nothing moves until you write
the function for it.

```js
function frame() {                         // one step per animation frame; t = seconds
  pourSand(sx, t); pourWater(wx, t); pourAcid(ax, t);   // each spout's column this frame
  for (y from H - 1 up to 0) for (each x, left-to-right or right-to-left, alternating)
    if the cell at (x, y) has not already changed this step:
      SAND:   sinkSand(x, y) || fallSand(x, y) || slideSand(x, y);
      WATER:  fallWater(x, y) || spreadWater(x, y);
      ACID:   dissolve(x, y) || flowAcid(x, y);
  // whatever is in the bottom row then drains away; buildWalls() runs again every 40 s
  paintBackdrop(ctx, w, h, t);
  for (each non-empty cell) pixel = colorSand / colorWater / colorWall / colorAcid (x, y, t);
  drawSpout(ctx, px, 0, kind, t) for each spout;  paintGloss(ctx, w, h, t);
}
```

Globals the host defines (use them, do not keep your own grid):

- `get(x, y)` the cell's kind; outside the grid it returns `WALL`.
- `set(x, y, kind)` writes a cell. `swap(x1, y1, x2, y2)` exchanges two cells.
- `coin()` is true half the time; use it to choose left or right first so nothing leans.
- `rgb(r, g, b)` packs a colour (0-255 each); the `color...` functions must return it.

Rules of the scan, already handled for you: rows are processed bottom to top, the sweep
direction alternates, and a cell that `set` or `swap` touched is not moved again in the
same step. So each movement function only looks at its own cell and its neighbours and
makes at most ONE move.

Every movement function returns `true` if it moved or changed the cell, otherwise `false`;
the host tries the next function only when it gets `false`.

A kind that has no colour function yet shows as flat grey. The `color...` functions run
for every such cell every frame: a few arithmetic operations, no objects, no `Math.random()`
unless you want the shimmer. Palette: empty `#1e1e24`, sand gold `#e9c46a`, water blue
`#457b9d`, wall slate `#6c757d`, acid neon green `#55ff33`; vary each a little with `x`, `y`
and `t` so the material has grain. The canvas is roughly 950 x 620 CSS pixels (a cell is
about 6 px); the host wraps the three `ctx` functions in `ctx.save()` / `ctx.restore()`.

## Functions

| # | Function | What it adds |
| --- | --- | --- |
| 1 | `paintBackdrop(ctx, w, h, t)` | Paint behind the grid: deep charcoal with a soft lighter glow toward the centre. |
| 2 | `buildWalls()` | Lay out the box with `set(x, y, WALL)`: a funnel under the sand spout, a few slanted ledges, two open cups that catch and overflow, and a floor at row `H - 2` with two gaps. Only ever set `WALL`. |
| 3 | `colorWall(x, y, t)` | Slate grey with a faint brick-like pattern from `x` and `y`. |
| 4 | `drawSpout(ctx, px, py, kind, t)` | Draw a small nozzle hanging from the top edge at pixel `px, py`, tinted by what it pours (`kind` is `SAND`, `WATER` or `ACID`). |
| 5 | `pourSand(x, t)` | Drop sand: set two or three `SAND` cells in rows 1-2 around column `x`, only into `EMPTY` cells. |
| 6 | `colorSand(x, y, t)` | Rich gold with per-grain variation in brightness from `x` and `y`. |
| 7 | `fallSand(x, y)` | If the cell below is `EMPTY`, swap down into it. |
| 8 | `slideSand(x, y)` | If blocked below, slide diagonally down-left or down-right into an `EMPTY` cell, trying a `coin()`-chosen side first. |
| 9 | `pourWater(x, t)` | Pour water: set two `WATER` cells in rows 1-2 around column `x`, only into `EMPTY` cells. |
| 10 | `colorWater(x, y, t)` | Vibrant blue with a slow shimmer from `t`, lighter where the cell above is `EMPTY` (the surface). |
| 11 | `fallWater(x, y)` | Fall straight down into `EMPTY`; if blocked, flow diagonally down-left or down-right, `coin()` side first. |
| 12 | `spreadWater(x, y)` | If it cannot fall, move one cell sideways into `EMPTY`, `coin()` side first, so water levels out. |
| 13 | `sinkSand(x, y)` | If the cell below a sand grain is `WATER` or `ACID`, swap with it so sand sinks and the liquid rises. |
| 14 | `pourAcid(x, t)` | Drip acid sparingly: about one frame in four, set one `ACID` cell in row 1 at column `x` if `EMPTY`. |
| 15 | `colorAcid(x, y, t)` | Glowing neon green that pulses with `t`. |
| 16 | `flowAcid(x, y)` | Acid moves like water: down, else diagonally down, else one cell sideways, `coin()` side first. |
| 17 | `dissolve(x, y)` | If a neighbour (below, left, right or above) is `SAND` or `WALL`, then one time in four set both that cell and this one to `EMPTY`. |
| 18 | `paintGloss(ctx, w, h, t)` | A finishing layer over the grid: faint scanlines and a soft dark vignette. |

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
- Keep each function self-contained, 4 to 16 lines. No shared mutable globals.
- Tune for looks. This is a show piece: rich colour, soft glow, gentle motion.
- When the Write call returns, reply with one short sentence and stop. Do not rewrite,
  edit or re-read the file, even to fix something: a second pass leaves the canvas still.
