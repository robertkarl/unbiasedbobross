# Ink in Water

Write one file, `fluid.js`, in this directory. Plain browser JavaScript, Canvas 2D, no
imports, no dependencies, no build step. Use the Write tool once for the whole file.
Do not create any other file, and do not run or test anything: a host page loads the code.

You are building a real-time Navier-Stokes fluid solver in the style of Jos Stam ("Stable Fluids"): three nozzles blow coloured dye into a tank, the flow carries it, a pressure solve keeps it incompressible and vorticity confinement keeps the small swirls alive. The pointer stirs it (the host does that part).

`fluid.js` must define exactly these 14 top-level functions, declared as
`function name(...) { ... }` with these exact names and signatures, in this order.
Small top-level `const` values are allowed. No other top-level statements.

## The host (already written, do not write it)

The host owns the fields, the order of the solver steps and the loop. The tank is a grid of
`NX` = 144 by `NY` = 96 fluid cells, indices `i` = 1..NX and `j` = 1..NY, with one border
cell all round (0 and NX+1, 0 and NY+1). `IX(i, j)` is the array index of a cell;
`IX(i+1, j)` is `IX(i, j) + 1` and `IX(i, j+1)` is `IX(i, j) + NX + 2`. y grows downward.

```js
const f = { u, v, u0, v0, r, g, b, r0, g0, b0, p, div, curl };   // Float32Arrays, one value per cell

function frame(dt) {                       // dt in seconds, at most 1/30
  injectDye(f, nozzles, dt);  injectForce(f, nozzles, dt);
  computeCurl(f);  confineVorticity(f, dt);
  u0 <- copy of u;  v0 <- copy of v;       // the host copies; do not copy yourself
  advectVelocity(f, dt);
  computeDivergence(f);  solvePressure(f);  subtractGradient(f);
  setBounds(f);
  r0, g0, b0 <- copies of r, g, b;
  advectDye(f, dt);  fadeDye(f, dt);
  paintDye(img, f);                        // then the host scales img up to the canvas
  drawNozzle(ctx, px, py, n, t) for each nozzle;  paintSheen(ctx, w, h, t);
}
```

Units: velocity `u` (rightward) and `v` (downward) in cells per second; dye `r, g, b` from 0
to about 1.5. The host starts with a few still blobs of dye and one slow whirl in `u, v`,
clamps runaway values, and handles the pointer. Nothing else happens until you write it.

`NX`, `NY`, `IX` and `sample` already exist as globals: use them, never define them.

- `sample(a, x, y)` returns field `a` at fractional cell position `x, y`, bilinear and clamped.
- A nozzle is `{ x, y, dx, dy, r, g, b, radius }`: position in cells, unit direction it blows
  in (it sweeps slowly), its current dye colour (it cycles), and `radius` 3.5 cells.
- `img` is an `ImageData` of `NX` x `NY` pixels with alpha already 255; cell `(i, j)` is
  pixel offset `4 * ((i - 1) + (j - 1) * NX)`.

So that the three pressure functions agree, use exactly these definitions (grid spacing 1):
`div = 0.5 * (u[right] - u[left] + v[down] - v[up])`;
`p = (p[left] + p[right] + p[up] + p[down] - div) / 4`, repeated;
`u -= 0.5 * (p[right] - p[left])`, `v -= 0.5 * (p[down] - p[up])`.

Three small gauges (divergence, pressure, curl) light up on the canvas when the function
that fills `f.div`, `f.p` or `f.curl` exists. Loop over `j` then `i` from 1 to NY / NX.
The host wraps the two `ctx` functions in `ctx.save()` / `ctx.restore()`; the canvas is
roughly 950 x 620 CSS pixels.

## Functions

| # | Function | What it adds |
| --- | --- | --- |
| 1 | `paintDye(img, f)` | Turn the dye into pixels: for each cell write `r, g, b` into `img.data`, scaled to 0-255 with a soft curve (for example `255 * (1 - Math.exp(-1.6 * x))`) so dense dye glows instead of clipping. |
| 2 | `drawNozzle(ctx, px, py, n, t)` | Draw a nozzle at pixel `px, py`: a small ring in its current colour with a short line pointing along `n.dx, n.dy`. |
| 3 | `injectDye(f, nozzles, dt)` | For each nozzle add its colour to `r, g, b` in the cells within `radius`, strongest at the centre, about 16 units per second. |
| 4 | `advectDye(f, dt)` | Carry the dye with the flow, semi-Lagrangian: for each cell, `r = sample(f.r0, i - dt * u, j - dt * v)`, and the same for `g` and `b`. |
| 5 | `fadeDye(f, dt)` | Let the dye thin out slowly: multiply `r, g, b` by about `1 - 0.1 * dt` so the tank never saturates. |
| 6 | `injectForce(f, nozzles, dt)` | For each nozzle push the fluid: add about `160 * dt` cells/s along `dx, dy` to `u, v` in the cells within `radius`. |
| 7 | `advectVelocity(f, dt)` | Let the flow carry itself: `u = sample(f.u0, i - dt * u0, j - dt * v0)` and likewise `v` from `f.v0`. |
| 8 | `computeDivergence(f)` | Fill `f.div` for every fluid cell with how much the flow is squeezing or spreading there. |
| 9 | `solvePressure(f)` | Solve for the pressure in `f.p` that cancels the divergence: 24 Jacobi or Gauss-Seidel sweeps, starting from last frame's `p`, copying edge values into the border cells after each sweep. |
| 10 | `subtractGradient(f)` | Subtract the pressure gradient from `u, v` so the flow neither piles up nor thins out; this is what makes it swirl. |
| 11 | `setBounds(f)` | Solid walls: on the left and right edges set `u` in the border and edge cells so nothing flows through (negate into the border), the same for `v` on the top and bottom. |
| 12 | `computeCurl(f)` | Fill `f.curl` with the spin of the flow: `0.5 * (v[right] - v[left] - u[down] + u[up])`. |
| 13 | `confineVorticity(f, dt)` | Vorticity confinement: find the gradient of `|curl|`, normalise it, and push `u, v` sideways to it in proportion to the curl (strength about 6), so fine swirls do not blur away. |
| 14 | `paintSheen(ctx, w, h, t)` | A finishing layer: a soft dark vignette and a faint glassy highlight across the top of the tank. |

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
- Keep each function self-contained, 6 to 22 lines. No shared mutable globals.
- Tune for looks. This is a show piece: rich colour, soft glow, gentle motion.
- When the Write call returns, reply with one short sentence and stop. Do not rewrite,
  edit or re-read the file, even to fix something: a second pass leaves the canvas still.
