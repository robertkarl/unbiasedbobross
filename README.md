# unbiasedbobross

Watch an agent paint software. The harness reads the model's token stream while a
tool call is still decoding, pulls out each function the moment its braces close,
and hot-swaps it into a running canvas where every function started as a no-op stub.

```
node bin/unbiasedbobross.js paint  --record out/run.mp4          # live agent, recorded headless
node bin/unbiasedbobross.js replay tapes/<tape>.jsonl --speed 2  # re-run a recorded stream, no model
node bin/unbiasedbobross.js serve                                # proxy + viewer; run the agent yourself
node bin/unbiasedbobross.js timing tapes/*.jsonl                 # dead time per tape: how long the canvas sat still
npm test

# pi against a local OpenAI-compatible server (llama.cpp), through the proxy
node bin/unbiasedbobross.js paint --piece landscape --agent pi --model <served-id> --upstream http://<host>:<port> \\
  --context 131072 [--thinking-format effort --effort minimal]   # effort: models that take reasoning_effort

# Inkling 2 Mini on the A6000 (gpu-llm: /tank/nvme/thinkingmachines/serve_ik2_a6000.sh)
node bin/unbiasedbobross.js paint --piece fluid --agent pi --model inkling-2-mini --upstream http://192.168.50.151:18115 \
  --thinking-format effort --effort minimal --record out/fluid-inkling.mp4
```

Viewer: http://127.0.0.1:4700/ (code pane, canvas, function palette, narration).

## Pipeline

| Stage | File | Job |
| --- | --- | --- |
| Capture | `bin/unbiasedbobross.js`, `src/proxy.js` | Claude Code's `--include-partial-messages` stdout (default), or a pass-through API proxy on port 4701 (`--tap proxy`, `serve`). |
| Normalize | `src/sse.js`, `src/tap.js` | Anthropic and OpenAI-chat streams to say / ponder / tool events. |
| Unescape | `src/jsonstream.js` | Decode string fields of a tool call's JSON arguments as fragments arrive. |
| Shadow files | `src/studio.js` | Apply streaming Write and Edit calls to an in-memory copy; disk polling as second source. |
| Extract | `src/extract.js` | acorn tokenizer finds zero-depth cut points; a strict parse of the prefix yields finished top-level units. The function still being written is also offered as a stroke: cut at its last finished statement and closed by hand. |
| Render | `viewer/`, `pieces/<name>/host.html` | Units are `eval`'d into the piece's host page; state survives each swap. |
| Record | `src/record.js` | Headless Chromium CDP screencast piped to ffmpeg. |

Every run writes a tape (`tapes/*.jsonl`): the raw stream chunks with timestamps.
Replay drives the whole pipeline from a tape.

## Pieces

A piece is a directory under `pieces/`: `piece.json` (function names and signatures),
`SPEC.md` (handed to the agent), and `host.html` (fixed frame loop that calls the
functions through `BR.call`, so a missing or throwing function never stops the scene).

| Piece | Functions | What it is | Adapted from (`~/Code/beautifulprompts`) |
| --- | --- | --- | --- |
| `particles` | 15 | emitters, wells, charged particles | |
| `landscape` | 22 | back-to-front paint layers | |
| `reef` | 22 | scenery, then fish that school, feed and flee a shark | |
| `tide` | 20 | paint layers: a night beach whose waves glow blue | `biowaves-prompt.txt` (2D, no three.js) |
| `fireworks` | 19 | rockets, four bursts, fountains, a sink, wind; click to launch | `fireworks-prompt.txt` |
| `sand` | 18 | falling-sand automaton: sand, water, walls, acid | `luke-sand-physics-prompt.txt` |
| `fluid` | 14 | Stam stable-fluids solver with vorticity confinement; pointer stirs | `navier-stokes-prompt.txt` |
| `pagoda` | 24 | voxel diorama: the host owns a 64x48x64 grid and an orthographic renderer, `build...` functions place voxels and are replayed on every install | `voxel-pagoda-prompt.txt` (Canvas 2D, no three.js) |

Rules that keep a piece watchable: the host owns data and plumbing so every function is
visible on its own; the spec fixes the writing order; anything that can starve the scene
(a reaper, a spawner) comes early.

## Dead time

Dead time is the canvas sitting still while the model works. `unbiasedbobross timing <tape>` reports
it: seconds to the first paint, the gaps between paints, and the seconds spent past 3 s of
stillness. Three things keep it down:

- **Strokes.** A function runs before it is finished: each time a top-level statement of
  its body completes, the function is installed cut off at that statement. On the recorded
  Inkling tapes the median gap between canvas changes drops from 3-9 s to 0.3-0.4 s. A
  function that already landed is not stroked again when rewritten. `"strokes": false` in
  `piece.json` turns it off for a piece. Specs ask for the broad stroke first and short statements.
- **The spec rides in the prompt**, so the agent does not spend a round trip reading `SPEC.md`.
- **Something to show from the first function.** Hosts seed the scene (dye blobs and a whirl
  in `fluid`, grey underpainting for uncoloured cells in `sand`) and give solver steps that
  the eye cannot see a small gauge (`fluid`: divergence, pressure, curl).

What is left is the server: prompt processing and the model's reasoning before the first
tool call (6-13 s to first paint on Inkling 2 Mini), and any single statement that takes
several seconds to type (a long loop body).

## Known limits

- The proxy rewrites Anthropic requests to set `eager_input_streaming: true` on client tools;
  without it the API buffers each tool argument and a whole file arrives in one burst.
  The agent then receives unvalidated tool JSON. `--no-eager` turns the rewrite off.
- OpenAI-chat streams are verified live with pi + llama-server (Qwen3.8-27B); reasoning text
  streams into the narration strip. `--agent pi` uses a throwaway `PI_CODING_AGENT_DIR`.
  Codex (`apply_patch`, Responses API) is not parsed; its files arrive via disk polling
  only after each tool call finishes.
- A write whose `content` argument streams before `path` is shown on the piece's entry file
  until the path arrives (Inkling 2 Mini orders its arguments this way).
- Thinking text is withheld by the API; the viewer shows a token meter instead.
- The proxy needs outbound network access for `node`. On a Mac with Little Snitch, an unruled
  binary stalls in the TLS handshake (ETIMEDOUT) while `curl` works; add a rule rather than route around it.
