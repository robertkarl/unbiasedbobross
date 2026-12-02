// Dead-time report for a tape: how long the canvas sat unchanged while the model worked.
// A "paint" is anything that changes what runs in the host page: a finished unit or a stroke.
import fs from 'node:fs';
import { Studio } from './studio.js';

export function tapeTiming(tapePath, piece, { strokes = true } = {}) {
  const lines = fs.readFileSync(tapePath, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const studio = new Studio({ workdir: lines[0].workdir, piece: { ...piece, strokes } });
  let now = 0;
  const paints = [];
  let units = 0;
  studio.on('event', (e) => {
    if (e.type !== 'unit' && e.type !== 'stroke') return;
    if (e.type === 'unit' && e.kind === 'function') units++;
    paints.push({ t: now, name: e.name, type: e.type });
  });
  const streams = new Map();
  for (const l of lines) {
    now = l.t;
    if (l.kind === 'open') streams.set(l.sid, studio.openStream(l.meta));
    else if (l.kind === 'chunk') streams.get(l.sid)?.chunk(l.data);
    else if (l.kind === 'end') streams.get(l.sid)?.end();
    else if (l.kind === 'disk') studio.disk(l.path, l.text);
    studio.flush();
  }
  clearTimeout(studio.timer);
  const start = lines.find((l) => l.kind === 'open')?.t ?? 0;
  const end = lines.at(-1).t;
  const gaps = [];
  let prev = start;
  for (const p of paints) {
    gaps.push({ s: (p.t - prev) / 1000, before: p.name });
    prev = p.t;
  }
  const after = gaps.slice(1).map((g) => g.s).sort((a, b) => a - b);
  const pick = (q) => after.length ? after[Math.min(after.length - 1, Math.floor(q * after.length))] : 0;
  return {
    model: studio.model, total: (end - start) / 1000, units, paints: paints.length,
    first: gaps[0]?.s ?? null, median: pick(0.5), p90: pick(0.9),
    worst: gaps.slice(1).sort((a, b) => b.s - a.s)[0] ?? null,
    quiet: after.filter((s) => s > 3).reduce((a, s) => a + s - 3, 0), // seconds spent past 3 s of stillness
  };
}

export function timingLine(label, r) {
  const f = (x) => (x == null ? '-' : x.toFixed(1).padStart(5));
  return `${label.padEnd(44)} ${String(r.model).slice(0, 18).padEnd(18)} total ${f(r.total)}s  fns ${String(r.units).padStart(2)}  paints ${String(r.paints).padStart(3)}  first ${f(r.first)}s  median ${f(r.median)}s  p90 ${f(r.p90)}s  worst ${f(r.worst?.s)}s (${r.worst?.before ?? '-'})  over-3s ${f(r.quiet)}s`;
}
