# Particle Field

Write one file, `sim.js`, in this directory. Plain browser JavaScript, Canvas 2D, no
imports, no dependencies, no build step. Use the Write tool once for the whole file.
Do not create any other file, and do not run or test anything: a host page loads the code.

`sim.js` must define exactly these fifteen top-level functions, declared as
`function name(...) { ... }` with these exact names and signatures, in the order of the table below. Small top-level
`const` values and helper functions are allowed. No other top-level statements: the
host owns the canvas, the scene and the animation loop.

## The host (already written, do not write it)

```js
const scene = { particles: [], emitters: [], wells: [], w, h, t };
layoutScene(scene, w, h);          // once, and again on resize

function frame(dt) {               // dt in seconds, at most 1/30
  paintBackdrop(ctx, w, h, scene.t);
  for (const e of scene.emitters) (e.kind === 'line' ? emitLine : emitArc)(scene, e, dt);
  applyCoulomb(scene, dt);
  applyMutualGravity(scene, dt);
  for (const p of scene.particles) {
    applyGravity(p, dt);
    applyWells(scene, p, dt);
    integrate(p, dt);
    collideWalls(p, w, h);
  }
  reapDead(scene);
  for (const well of scene.wells) drawWell(ctx, well, scene.t);
  for (const e of scene.emitters) drawEmitter(ctx, e, scene.t);
  for (const p of scene.particles) drawParticle(ctx, p);
}
```

The host wraps every draw call in `ctx.save()` / `ctx.restore()`. The canvas is
roughly 950 x 620 CSS pixels; lay things out relative to `w` and `h`.

## Data

A particle is `{ x, y, vx, vy, ax, ay, charge, mass, age, life }`: position in pixels,
velocity in px/s, acceleration in px/s², `charge` positive or negative, `age` and `life`
in seconds. Forces add into `ax, ay`; `integrate` consumes and clears them.

An emitter must have `kind: 'arc'` or `kind: 'line'`. Every other field of emitters and
wells is yours to design.

## Functions

| Function | Job |
| --- | --- |
| `paintBackdrop(ctx, w, h, t)` | Paint the background each frame. A translucent dark fill leaves motion trails. |
| `layoutScene(scene, w, h)` | Fill `scene.emitters` (at least two arc emitters and one line emitter) and `scene.wells` (at least two gravity wells). |
| `drawEmitter(ctx, emitter, t)` | Draw the emitter: its spray arc, or its line segment. |
| `drawWell(ctx, well, t)` | Draw a gravity well as pulsing concentric rings. |
| `spawnParticle(scene, x, y, vx, vy, charge)` | Push one particle onto `scene.particles`. |
| `drawParticle(ctx, p)` | Draw one glowing particle; colour by charge sign, fade with age. |
| `emitArc(scene, emitter, dt)` | Spawn particles from a point across the emitter's arc of angles. |
| `integrate(p, dt)` | Advance velocity and position, clear acceleration, age the particle. |
| `reapDead(scene)` | Remove particles past their lifetime; cap the total at about 450. |
| `collideWalls(p, w, h)` | Bounce off the canvas edges with some energy loss. |
| `emitLine(scene, emitter, dt)` | Spawn particles along the emitter's segment, launched along its normal. |
| `applyGravity(p, dt)` | Add uniform downward gravity to the particle's acceleration. |
| `applyWells(scene, p, dt)` | Add the pull of every gravity well (softened inverse-square). |
| `applyCoulomb(scene, dt)` | Pairwise Coulomb force: like charges repel, opposite charges attract. |
| `applyMutualGravity(scene, dt)` | Pairwise gravitational attraction between particles by mass. |

## How it will be watched

An audience watches the canvas while you type. Each function goes live the moment
its closing brace arrives; functions not yet written are no-ops. So:

- Start painting quickly. Do not deliberate at length or explore the directory. Before the
  Write call, say in two or three plain sentences what you are about to paint and in what order.
- Write the functions in the order of the table above. It is arranged so the picture
  changes with every function: emitters and wells appear, then particles, motion, each force.
- Keep each function short and self-contained. Put a one-line comment above each.
- Tune for looks: several hundred particles alive at once, visible trails, both charge
  signs present, forces strong enough to see but not so strong that everything flies apart.
  Keep the pairwise loops cheap (soften distances, clamp forces).
- When the Write call returns, reply with one short sentence and stop. Do not rewrite,
  edit or re-read the file.
