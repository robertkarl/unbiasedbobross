# bobross

Watch an agent paint software. The harness reads the model's token stream while a
tool call is still decoding, pulls out each function the moment its braces close,
and hot-swaps it into a running canvas where every function started as a no-op stub.

```
node bin/bobross.js paint  --record out/run.mp4          # live agent, recorded headless
node bin/bobross.js replay tapes/<tape>.jsonl --speed 2  # re-run a recorded stream, no model
node bin/bobross.js serve                                # proxy + viewer; run the agent yourself
npm test

# pi against a local OpenAI-compatible server (llama.cpp), through the proxy
node bin/bobross.js paint --piece landscape --agent pi --model <served-id> --upstream http://<host>:<port> \\
  --context 131072 [--thinking-format effort --effort minimal]   # effort: models that take reasoning_effort
```

Viewer: http://127.0.0.1:4700/ (code pane, canvas, function palette, narration).

## Pipeline

| Stage | File | Job |
| --- | --- | --- |
| Capture | `bin/bobross.js`, `src/proxy.js` | Claude Code's `--include-partial-messages` stdout (default), or a pass-through API proxy on port 4701 (`--tap proxy`, `serve`). |
| Normalize | `src/sse.js`, `src/tap.js` | Anthropic and OpenAI-chat streams to say / ponder / tool events. |
| Unescape | `src/jsonstream.js` | Decode string fields of a tool call's JSON arguments as fragments arrive. |
| Shadow files | `src/studio.js` | Apply streaming Write and Edit calls to an in-memory copy; disk polling as second source. |
| Extract | `src/extract.js` | acorn tokenizer finds zero-depth cut points; a strict parse of the prefix yields finished top-level units. |
| Render | `viewer/`, `pieces/<name>/host.html` | Units are `eval`'d into the piece's host page; state survives each swap. |
| Record | `src/record.js` | Headless Chromium CDP screencast piped to ffmpeg. |

Every run writes a tape (`tapes/*.jsonl`): the raw stream chunks with timestamps.
Replay drives the whole pipeline from a tape.

## Pieces

A piece is a directory under `pieces/`: `piece.json` (function names and signatures),
`SPEC.md` (handed to the agent), and `host.html` (fixed frame loop that calls the
functions through `BR.call`, so a missing or throwing function never stops the scene).

Pieces: `particles` (15 functions), `landscape` (22 back-to-front paint layers), `reef` (22:
scenery, then fish that school, feed and flee a shark). Rules that keep a piece watchable:
the host owns data and plumbing so every function is visible on its own; the spec fixes the
writing order; anything that can starve the scene (a reaper, a spawner) comes early.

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
