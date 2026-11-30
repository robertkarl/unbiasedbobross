# Coral Reef

Write one file, `reef.js`, in this directory. Plain browser JavaScript, Canvas 2D, no
imports, no dependencies, no build step. Use the Write tool once for the whole file.
Do not create any other file, and do not run or test anything: a host page loads the code.

You are building a living reef tank: scenery first, then fish that learn to school, feed and flee a shark, then jellyfish.

`reef.js` must define exactly these 22 top-level functions, declared as
`function name(...) { ... }` with these exact names and signatures, in this order.
Small top-level `const` values are allowed. No other top-level statements.

## The host (already written, do not write it)

The host owns all the data and the loop. It has already made 70 fish, 5 jellyfish and one
shark; it adds bubbles and food pellets over time and removes spent ones. Nothing is drawn
and nothing moves until you write the function for it.

```js
function frame(dt) {                       // dt in seconds, at most 1/30; t = running time
  paintWater, paintLightRays, paintSand, paintRocks, paintSeaweed   // each (ctx, w, h, t)
  for (p of food) sinkFood(p, dt);
  for (b of bubbles) riseBubble(b, dt, t);
  moveShark(shark, fish, w, h, dt);  shark.x += shark.vx * dt;  shark.y += shark.vy * dt;
  for (f of fish) {
    neighbors = other fish within 70 px of f;
    steerCohesion(f, neighbors, dt); steerAlignment(f, neighbors, dt); steerSeparation(f, neighbors, dt);
    seekFood(f, food, dt); fleeShark(f, shark, dt); avoidWalls(f, w, h, dt); swim(f, dt);
  }
  for (j of jellies) driftJelly(j, w, h, dt, t);
  drawJelly, drawFood, drawFish, drawShark, drawBubble for each;  paintPlankton(ctx, w, h, t);
}
```

Data (positions in pixels, velocities in px/s):
fish `{ x, y, vx, vy, hue, size }` (hue 0-360, size 0.7-1.4, body about `26 * size` px long);
bubble `{ x, y, r, born }`; pellet `{ x, y, eaten }`; jellyfish `{ x, y, vx, vy, hue, phase }`;
shark `{ x, y, vx, vy }`. The host integrates the shark's position; `swim` integrates each fish.
Steering functions change `vx, vy` only, by small amounts scaled by `dt`.

The host wraps every draw call in `ctx.save()` / `ctx.restore()`. The canvas is roughly
950 x 620 CSS pixels; the sand starts at `0.88 * h`.

Helpers the host defines globally (use them; `Math.random()` inside a function that
runs every frame makes the picture flicker):

- `rng(seed)` returns a function giving repeatable numbers in [0, 1): `const r = rng(7); r();`
- `noise1(x, seed)` smooth 1-D noise in [0, 1]; `ridge(x, seed)` the same with finer detail
  on top, good for mountain and hill outlines.


## Functions

| # | Function | What it adds |
| --- | --- | --- |
| 1 | `paintWater(ctx, w, h, t)` | Fill the tank with a deep-sea gradient: bright turquoise at the surface to dark navy at the bottom. |
| 2 | `paintLightRays(ctx, w, h, t)` | Five or six wide translucent shafts of sunlight slanting down from the surface, swaying slowly. |
| 3 | `paintSand(ctx, w, h, t)` | A pale rippled sandy floor across the bottom 12% of the tank, outline from `ridge`. |
| 4 | `paintRocks(ctx, w, h, t)` | A few rounded dark rocks and bright coral fans sitting on the sand. |
| 5 | `paintSeaweed(ctx, w, h, t)` | A dozen tall seaweed strands rooted in the sand, each a wavy stroke swaying with `t`. |
| 6 | `drawFish(ctx, f, t)` | Draw one fish at `f.x, f.y`, pointing along its velocity: body ellipse coloured by `f.hue`, wagging tail, an eye. Size from `f.size`. |
| 7 | `swim(f, dt)` | Move the fish: add its velocity to its position, keep its speed between 40 and 140 px/s. |
| 8 | `avoidWalls(f, w, h, dt)` | Steer the fish smoothly away from the tank sides, the surface and the sand so it never leaves. |
| 9 | `steerCohesion(f, neighbors, dt)` | Nudge the fish's velocity toward the average position of its neighbours. |
| 10 | `steerAlignment(f, neighbors, dt)` | Nudge the fish's velocity toward the average velocity of its neighbours, so schools form. |
| 11 | `steerSeparation(f, neighbors, dt)` | Push the fish away from neighbours closer than about 22 px. |
| 12 | `drawBubble(ctx, b, t)` | Draw one bubble at `b.x, b.y` with radius `b.r`: a thin pale ring with a highlight. |
| 13 | `riseBubble(b, dt, t)` | Make the bubble rise (faster when larger) and wobble sideways. |
| 14 | `drawFood(ctx, p)` | Draw one food pellet at `p.x, p.y` as a small warm glowing dot. |
| 15 | `sinkFood(p, dt)` | Make the pellet sink slowly with a slight drift. |
| 16 | `seekFood(f, food, dt)` | Steer the fish toward the nearest pellet within 220 px; if within 8 px set `p.eaten = true` and grow `f.size` a little (max 2). |
| 17 | `drawShark(ctx, s, t)` | Draw the shark at `s.x, s.y` pointing along its velocity (or right if still): long grey body, dorsal fin, tail, pale belly, about 120 px long. |
| 18 | `moveShark(s, fish, w, h, dt)` | Make the shark cruise toward the densest nearby fish at up to 90 px/s, turning slowly, and stay inside the tank. |
| 19 | `fleeShark(f, s, dt)` | Fish within 150 px of the shark dart directly away from it. |
| 20 | `drawJelly(ctx, j, t)` | Draw one jellyfish at `j.x, j.y`: a translucent pulsing bell coloured by `j.hue` with trailing wavy tentacles. |
| 21 | `driftJelly(j, w, h, dt, t)` | Make the jellyfish drift upward in pulses and sink back, wandering slowly sideways, staying in the tank. |
| 22 | `paintPlankton(ctx, w, h, t)` | A foreground layer of tiny drifting specks and a soft dark vignette for depth. |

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
