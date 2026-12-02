# Fireworks Over the River

Write one file, `fireworks.js`, in this directory. Plain browser JavaScript, Canvas 2D, no
imports, no dependencies, no build step. Use the Write tool once for the whole file.
Do not create any other file, and do not run or test anything: a host page loads the code.

You are building a fireworks display over a night city: rockets, four kinds of burst, ground fountains that generate sparks, a drifting sink that swallows them, and wind. Clicking the sky launches a rocket there.

`fireworks.js` must define exactly these 19 top-level functions, declared as
`function name(...) { ... }` with these exact names and signatures, in this order.
Small top-level `const` values are allowed. No other top-level statements.

## The host (already written, do not write it)

The host owns all the data and the loop. It launches a rocket about every 0.7 s, bursts it
at the top of its flight, ages and removes sparks, and moves the sink. Nothing is drawn and
nothing moves until you write the function for it.

```js
function frame(dt) {                       // dt in seconds, at most 1/30; t = running time
  paintNight(ctx, w, h, t);                // until this exists the host clears to solid black
  for (r of rockets) { flyRocket(r, dt); if (r.y <= r.apex || r.vy > 0) burst(r); }
  //   burst(r): adds a flash, then calls ONE burst function, cycling through those written so far:
  //   burstPeony / burstRing / burstWillow / burstHeart ({ x, y, hue }, add)
  for (f of fountains) sprayFountain(f, add, dt, t);
  for (s of sparks) { blowWind(s, t, dt); pullSink(s, sink, dt); flySpark(s, dt); s.life -= dt; }
  // sparks with life <= 0 are removed
  drawSink(ctx, sink, t);  drawFlash(ctx, f) for each flash;
  drawTrail(ctx, s) then drawSpark(ctx, s) for each spark;  drawRocket(ctx, r, t) for each rocket;
  paintSkyline(ctx, w, h, t);  reflectSpark(ctx, s, h) for each spark;
  drawFountain(ctx, f, t) for each fountain;  paintGlow(ctx, w, h, sparks, t);
}
```

Data (positions in pixels, velocities in px/s, y grows downward):
rocket `{ x, y, vx, vy, apex, hue, age }` (launched from the ground with `vy` about `-0.85 * h`);
spark `{ x, y, vx, vy, hue, life, max }` (`life` counts down in seconds from `max`);
flash `{ x, y, hue, age }` (`age` runs 0 to 0.6 s); fountain `{ x, y, hue }`;
sink `{ x, y, r }` (`r` is 90, its reach is about `2 * r`).

`add(vx, vy, hue, life)` creates one spark at the burst point (or the fountain mouth). It
is the only way to make sparks. There can be at most 2200 at once, so a burst is 60 to
120 sparks living 1 to 3 seconds.

The ground line is at `0.86 * h`: the skyline stands on it and the river lies below it.
The host wraps every draw call in `ctx.save()` / `ctx.restore()`. The canvas is roughly
950 x 620 CSS pixels. `drawSpark`, `drawTrail` and `reflectSpark` run for every spark every
frame: keep them to a few cheap calls, no gradients and no `shadowBlur`. Use
`ctx.globalCompositeOperation = 'lighter'` for anything that glows. `rng(seed)` returns a
repeatable random function for scenery that must not flicker: `const r = rng(7); r();`
(call the result `r`, never `rng`). `Math.random()` is right for sparks.

## Functions

| # | Function | What it adds |
| --- | --- | --- |
| 1 | `paintNight(ctx, w, h, t)` | Paint the night each frame with a translucent dark blue-black fill, so everything bright leaves a fading trail. |
| 2 | `paintSkyline(ctx, w, h, t)` | A black city silhouette standing on the ground line with small warm lit windows, and the dark river below it. Opaque, repainted every frame. |
| 3 | `drawRocket(ctx, r, t)` | Draw one rocket: a small bright head coloured by `r.hue` with a short flickering tail below it. |
| 4 | `flyRocket(r, dt)` | Move the rocket by its velocity, let gravity (about 300 px/s²) slow its climb, and add a slight sideways wobble. |
| 5 | `drawFlash(ctx, f)` | The flash of a burst: a soft round glow at `f.x, f.y` that swells and fades as `f.age` goes 0 to 0.6. |
| 6 | `burstPeony(b, add)` | The classic round burst: about 100 sparks in every direction at speeds up to 260 px/s, hue near `b.hue`. |
| 7 | `drawSpark(ctx, s)` | Draw one spark as a small bright dot coloured by `s.hue`, shrinking and dimming as `s.life / s.max` falls. |
| 8 | `flySpark(s, dt)` | Move the spark by its velocity, pull it down with gravity (about 90 px/s²) and slow it with air drag. |
| 9 | `drawTrail(ctx, s)` | A short faint streak behind the spark, drawn back along its velocity. |
| 10 | `burstRing(b, add)` | A burst in two flat concentric rings: sparks evenly spaced around a circle, the inner ring a contrasting hue. |
| 11 | `burstWillow(b, add)` | A golden willow: slow sparks (hue 35 to 50) that live up to 3 s and droop in long arcs. |
| 12 | `burstHeart(b, add)` | A burst whose sparks fly out in the outline of a heart, pink to red. |
| 13 | `reflectSpark(ctx, s, h)` | The spark mirrored in the river: a faint dot at `2 * 0.86 * h - s.y`, stretched a little sideways. |
| 14 | `drawFountain(ctx, f, t)` | Draw a ground fountain at `f.x, f.y`: a small dark cone with a glowing mouth coloured by `f.hue`. |
| 15 | `sprayFountain(f, add, dt, t)` | Generate sparks: about 60 a second, shot upward in a narrow swaying fan at 200 to 380 px/s, living about 1.2 s, hue near `f.hue`. |
| 16 | `drawSink(ctx, k, t)` | Draw the sink at `k.x, k.y`: a dark disc with a few thin violet rings spinning around it out to `k.r`. |
| 17 | `pullSink(s, k, dt)` | Sparks within `2 * k.r` of the sink are pulled toward it and swirled around it; within 14 px they are swallowed (`s.life = 0`). |
| 18 | `blowWind(s, t, dt)` | A gusting sideways wind: nudge `s.vx` by a slowly changing amount that depends on `t` and the height `s.y`. |
| 19 | `paintGlow(ctx, w, h, sparks, t)` | Light the sky and the river: a very faint wash over the canvas whose strength follows the number of sparks. |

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
