// The studio turns raw model streams into what the audience sees:
// stream chunks -> tool calls -> shadow files -> closed functions -> viewer events.
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createTap } from './tap.js';
import { JsonFieldStream } from './jsonstream.js';
import { extractUnits } from './extract.js';

// Tool-argument names differ per agent (Claude Code, pi, others); classify by key.
const ALIAS = {
  file_path: 'path', path: 'path', filename: 'path', filePath: 'path',
  content: 'content', contents: 'content', file_text: 'content',
  old_string: 'old', oldText: 'old', old_str: 'old', old_text: 'old',
  new_string: 'new', newText: 'new', new_str: 'new', new_text: 'new',
  command: 'command', description: 'description', pattern: 'pattern',
};
const EXTRACTABLE = /\.(m?js)$/;
const FLUSH_MS = 33;

const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);

export class Studio extends EventEmitter {
  constructor({ workdir, piece, tapePath = null }) {
    super();
    this.workdir = workdir;
    this.piece = piece; // {name, title, functions:[{name, sig, does}]}
    this.files = new Map(); // abs path -> {text, head, writing}
    this.units = new Map(); // key -> {hash, name, kind, code}
    this.order = []; // unit keys in landing order
    this.painting = null;
    this.stroke = null; // hash of the last partial function sent
    this.narration = [];
    this.model = null;
    this.startedAt = null;
    this.finishedAt = null;
    this.interruption = null;
    this.dirty = new Set();
    this.timer = null;
    this.streamSeq = 0;
    this.t0 = Date.now();
    this.tape = tapePath ? fs.createWriteStream(tapePath) : null;
    this.#tapeWrite({ kind: 'header', piece: piece.name, workdir });
  }

  #tapeWrite(obj) {
    if (this.tape) this.tape.write(JSON.stringify({ t: Date.now() - this.t0, ...obj }) + '\n');
  }

  #broadcast(ev) {
    if (!this.startedAt && ev.type !== 'meta') this.startedAt = Date.now();
    this.emit('event', ev);
  }

  snapshot() {
    return {
      type: 'snapshot',
      piece: this.piece,
      model: this.model,
      startedAt: this.startedAt,
      elapsed: this.startedAt ? (this.interruption?.at || this.finishedAt || Date.now()) - this.startedAt : null,
      finished: !!this.finishedAt,
      interruption: this.interruption,
      files: [...this.files].map(([abs, f]) => ({ file: this.rel(abs), ...f })),
      units: this.order.map((k) => this.units.get(k)),
      painting: this.painting,
      narration: this.narration.slice(-40),
    };
  }

  rel(abs) {
    const r = path.relative(this.workdir, abs);
    return r.startsWith('..') ? path.basename(abs) : r;
  }

  // One model response stream. meta: {flavor, hasTools, model}
  openStream(meta) {
    const sid = ++this.streamSeq;
    this.#tapeWrite({ kind: 'open', sid, meta });
    // Agents fire side requests (titles, summaries); only tool-bearing ones are the painter.
    const live = meta.hasTools;
    if (live && this.interruption) {
      this.interruption = null;
      this.#broadcast({ type: 'resumed' });
    }
    if (live && meta.model && meta.model !== this.model) {
      this.model = meta.model;
      this.#broadcast({ type: 'meta', model: this.model });
    }
    const calls = new Map();
    let pondered = 0;
    const tap = createTap(meta.flavor, (ev) => {
      if (!live) return;
      if (ev.type === 'interrupted') {
        this.flush();
        this.interruption = { reason: ev.reason, at: Date.now() };
        this.#broadcast({ type: 'interrupted', ...this.interruption });
      } else if (ev.type === 'say') this.#say(ev.kind, ev.text);
      else if (ev.type === 'ponder') this.#broadcast({ type: 'ponder', tokens: (pondered += ev.tokens) });
      else if (ev.type === 'tool_start') calls.set(ev.id, this.#toolCall(ev.name));
      else if (ev.type === 'tool_delta') calls.get(ev.id)?.feed(ev.json);
      else if (ev.type === 'tool_end') {
        calls.get(ev.id)?.end();
        calls.delete(ev.id);
      }
    });
    return {
      chunk: (text) => {
        this.#tapeWrite({ kind: 'chunk', sid, data: text });
        tap.chunk(text);
      },
      end: () => {
        this.#tapeWrite({ kind: 'end', sid });
        tap.end();
      },
    };
  }

  #say(kind, text) {
    if (!text) return;
    const last = this.narration[this.narration.length - 1];
    if (last && last.kind === kind) last.text += text;
    else this.narration.push({ kind, text });
    if (this.narration.length > 200) this.narration.splice(0, 100);
    this.#broadcast({ type: 'say', kind, text });
  }

  // Tracks one in-flight tool call and mirrors its effect onto the shadow files
  // while the arguments are still streaming.
  #toolCall(name) {
    const f = {}; // canonical field -> {text, done}
    let abs = null;
    let base = null;
    let guessed = false;
    const apply = () => {
      if (f.path?.done) {
        const real = path.resolve(this.workdir, f.path.text);
        if (guessed && real !== abs) this.files.delete(abs);
        if (!abs || guessed) {
          abs = real;
          guessed = false;
          base = this.files.get(abs)?.text ?? readIfExists(abs);
        }
      } else if (f.content && this.piece?.entry) {
        // Some models emit "content" before "path". Until the path arrives,
        // assume the write targets the piece's entry file.
        abs = path.resolve(this.workdir, this.piece.entry);
        guessed = true;
      } else return;
      if (f.content) {
        this.#setFile(abs, f.content.text, f.content.text.length, !f.content.done);
      } else if (f.old?.done && f.new && base != null) {
        const at = base.indexOf(f.old.text);
        if (at < 0) return;
        const text = base.slice(0, at) + f.new.text + base.slice(at + f.old.text.length);
        // A half-streamed edit is valid-looking but intermediate code: show it, don't run it.
        this.#setFile(abs, text, at + f.new.text.length, !f.new.done, !f.new.done);
      }
    };
    const stream = new JsonFieldStream((key, chunk, done) => {
      const k = ALIAS[key];
      if (!k) return;
      const slot = (f[k] ??= { text: '', done: false });
      slot.text += chunk;
      slot.done = done;
      apply();
    });
    this.#broadcast({ type: 'tool', phase: 'start', name });
    return {
      feed: (json) => stream.feed(json),
      end: () => {
        if (abs && this.files.has(abs)) {
          this.files.get(abs).writing = false;
          this.files.get(abs).hold = false;
          this.#touch(abs);
        }
        const detail = f.path?.text
          ? this.rel(path.resolve(this.workdir, f.path.text))
          : (f.description?.text || f.command?.text || f.pattern?.text || '').slice(0, 120);
        this.#broadcast({ type: 'tool', phase: 'end', name, detail });
      },
    };
  }

  // Second source: what actually landed on disk (covers shell writes and patches).
  disk(abs, text) {
    const cur = this.files.get(abs);
    if (cur?.writing || cur?.text === text) return;
    this.#tapeWrite({ kind: 'disk', path: abs, text });
    this.#setFile(abs, text, text.length, false);
  }

  #setFile(abs, text, head, writing, hold = false) {
    this.files.set(abs, { text, head, writing, hold });
    this.#touch(abs);
  }

  #touch(abs) {
    this.dirty.add(abs);
    this.timer ??= setTimeout(() => this.flush(), FLUSH_MS);
  }

  flush() {
    clearTimeout(this.timer);
    this.timer = null;
    for (const abs of this.dirty) {
      const f = this.files.get(abs);
      const file = this.rel(abs);
      this.#broadcast({ type: 'file', file, ...f });
      if (!EXTRACTABLE.test(abs) || f.hold) continue;
      const { units, painting, stroke } = extractUnits(f.text);
      for (const u of units) {
        const h = hash(u.code);
        const key = u.name || `statement:${h}`;
        const prev = this.units.get(key);
        if (prev?.hash === h) continue;
        const unit = { ...u, key, hash: h, file, retouch: !!prev };
        this.units.set(key, unit);
        if (!prev) this.order.push(key);
        this.#broadcast({ type: 'unit', ...unit });
      }
      // A function seen for the first time also runs half-written; a rewrite of one
      // that already works waits for its closing brace.
      if (f.writing && stroke && this.piece?.strokes !== false && !this.units.has(stroke.name)) {
        const h = hash(stroke.code);
        if (h !== this.stroke) {
          this.stroke = h;
          this.#broadcast({ type: 'stroke', name: stroke.name, code: stroke.code, file });
        }
      }
      const now = f.writing ? painting : null;
      if (now !== this.painting) {
        this.painting = now;
        this.#broadcast({ type: 'painting', name: now });
      }
    }
    this.dirty.clear();
  }

  finish() {
    this.flush();
    this.finishedAt = Date.now();
    if (!this.interruption) this.#broadcast({ type: 'done' });
    this.tape?.end();
  }

  // Poll the working directory so files that never went through a streamed
  // Write/Edit still reach the canvas.
  watchDisk(intervalMs = 400) {
    const seen = new Map();
    const scan = (dir) => {
      let entries = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        if (e.name.startsWith('.') || e.name === 'node_modules') continue;
        const abs = path.join(dir, e.name);
        if (e.isDirectory()) scan(abs);
        else if (EXTRACTABLE.test(e.name)) {
          const m = fs.statSync(abs).mtimeMs;
          if (seen.get(abs) === m) continue;
          seen.set(abs, m);
          this.disk(abs, fs.readFileSync(abs, 'utf8'));
        }
      }
    };
    const iv = setInterval(() => scan(this.workdir), intervalMs);
    return () => {
      clearInterval(iv);
      scan(this.workdir);
    };
  }
}

function readIfExists(abs) {
  try {
    return fs.readFileSync(abs, 'utf8');
  } catch {
    return null;
  }
}

// Re-run a recorded tape through a studio with its original timing.
export async function replayTape(studio, tapePath, { speed = 1 } = {}) {
  const lines = fs.readFileSync(tapePath, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const streams = new Map();
  const first = lines.find((l) => l.kind !== 'header')?.t ?? 0;
  const start = Date.now();
  for (const l of lines) {
    const due = start + (l.t - first) / speed;
    const wait = due - Date.now();
    if (wait > 2) await new Promise((r) => setTimeout(r, wait));
    if (l.kind === 'open') streams.set(l.sid, studio.openStream(l.meta));
    else if (l.kind === 'chunk') streams.get(l.sid)?.chunk(l.data);
    else if (l.kind === 'end') streams.get(l.sid)?.end();
    else if (l.kind === 'disk') studio.disk(l.path, l.text);
  }
}

export function tapeHeader(tapePath) {
  const fd = fs.openSync(tapePath, 'r');
  const buf = Buffer.alloc(4096);
  const n = fs.readSync(fd, buf, 0, 4096, 0);
  fs.closeSync(fd);
  return JSON.parse(buf.subarray(0, n).toString('utf8').split('\n')[0]);
}
