import test from 'node:test';
import assert from 'node:assert/strict';
import { JsonFieldStream } from '../src/jsonstream.js';
import { extractUnits } from '../src/extract.js';
import { Studio } from '../src/studio.js';

test('json field stream decodes escapes split across chunks', () => {
  const obj = { file_path: '/w/sim.js', content: 'const s = "a\\"b";\n\tx = `é🎨`;\n', n: 3, nested: { content: 'no' } };
  const json = JSON.stringify(obj).replace('é', '\\u00e9');
  for (const size of [1, 2, 3, 7, 1000]) {
    const got = {};
    const done = {};
    const s = new JsonFieldStream((k, c, d) => { got[k] = (got[k] || '') + c; done[k] = d; });
    for (let i = 0; i < json.length; i += size) s.feed(json.slice(i, i + size));
    assert.deepEqual(got, { file_path: obj.file_path, content: obj.content });
    assert.deepEqual(done, { file_path: true, content: true });
  }
});

test('extract takes a function only once its braces close', () => {
  const src = `// sim\nconst G = 9.8;\nfunction a(x) { return "}" + \`\${x}}\`; }\nexport function b() {\n  const re = /}/;\n  if (1) { return 2; }\n}\nfunction c() { let y = {`;
  const full = extractUnits(src);
  assert.deepEqual(full.units.map((u) => [u.name, u.kind]), [['G', 'value'], ['a', 'function'], ['b', 'function']]);
  assert.equal(full.painting, 'c');
  assert.equal(full.units[0].code, 'var G = 9.8;');
  assert.ok(full.units[2].code.startsWith('function b()'));
  // every prefix yields a prefix of the final unit list, never a broken unit
  for (let i = 0; i <= src.length; i++) {
    const names = extractUnits(src.slice(0, i)).units.map((u) => u.name);
    assert.deepEqual(names, ['G', 'a', 'b'].slice(0, names.length));
  }
});

function sse(events) {
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}
const toolUse = (index, name, input, size = 5) => {
  const json = JSON.stringify(input);
  const out = [{ type: 'content_block_start', index, content_block: { type: 'tool_use', id: `t${index}${name}`, name, input: {} } }];
  for (let i = 0; i < json.length; i += size) out.push({ type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: json.slice(i, i + size) } });
  out.push({ type: 'content_block_stop', index });
  return out;
};

test('studio: streamed Write then Edit land units in order', () => {
  const studio = new Studio({ workdir: '/w', piece: { name: 'p', functions: [] } });
  const events = [];
  studio.on('event', (e) => events.push(e));
  const code = 'function one() { return 1; }\nfunction two() { return 2; }\n';
  const feed = (text) => {
    const s = studio.openStream({ flavor: 'anthropic', hasTools: true, model: 'm' });
    for (let i = 0; i < text.length; i += 11) { s.chunk(text.slice(i, i + 11)); studio.flush(); }
    s.end();
    studio.flush();
  };
  feed(sse([{ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'A happy little function.' } },
    ...toolUse(1, 'Write', { file_path: '/w/sim.js', content: code })]));
  feed(sse(toolUse(0, 'Edit', { file_path: 'sim.js', old_string: 'return 2;', new_string: 'return 22;' })));

  const units = events.filter((e) => e.type === 'unit');
  assert.deepEqual(units.map((u) => [u.name, u.retouch]), [['one', false], ['two', false], ['two', true]]);
  assert.equal(studio.files.get('/w/sim.js').text, code.replace('return 2;', 'return 22;'));
  assert.equal(events.find((e) => e.type === 'say').text.length > 0, true);
  // 'one' landed while the Write was still streaming
  const firstUnit = events.findIndex((e) => e.type === 'unit');
  assert.equal(events.slice(firstUnit).some((e) => e.type === 'file' && e.writing), true);
});

test('studio: openai-style tool call stream', () => {
  const studio = new Studio({ workdir: '/w', piece: { name: 'p', functions: [] } });
  const units = [];
  studio.on('event', (e) => e.type === 'unit' && units.push(e.name));
  const args = JSON.stringify({ path: 'a.js', content: 'function f() {}\n' });
  const s = studio.openStream({ flavor: 'openai', hasTools: true, model: 'local' });
  const line = (delta, finish_reason = null) => `data: ${JSON.stringify({ choices: [{ delta, finish_reason }] })}\n\n`;
  s.chunk(line({ tool_calls: [{ index: 0, id: 'c1', function: { name: 'write', arguments: '' } }] }));
  for (let i = 0; i < args.length; i += 6) s.chunk(line({ tool_calls: [{ index: 0, function: { arguments: args.slice(i, i + 6) } }] }));
  s.chunk(line({}, 'tool_calls') + 'data: [DONE]\n\n');
  studio.flush();
  assert.deepEqual(units, ['f']);
});

test('output limit survives reconnect and clears on the next painter request', () => {
  for (const [flavor, frame] of [
    ['openai', { choices: [{ delta: {}, finish_reason: 'length' }] }],
    ['anthropic', { type: 'message_delta', delta: { stop_reason: 'max_tokens' } }],
  ]) {
    const studio = new Studio({ workdir: '/w', piece: { name: 'p', functions: [] } });
    const events = [];
    studio.on('event', e => events.push(e.type));
    const stream = studio.openStream({ flavor, hasTools: true });
    stream.chunk('data: ' + JSON.stringify(frame) + '\n\n');
    stream.end();
    assert.equal(studio.snapshot().interruption.reason, 'length');
    studio.openStream({ flavor, hasTools: false }).end();
    assert.equal(studio.snapshot().interruption.reason, 'length');
    studio.openStream({ flavor, hasTools: true }).end();
    assert.equal(studio.snapshot().interruption, null);
    assert.deepEqual(events, ['interrupted', 'resumed']);
  }
});

test('studio: content streamed before path lands on the entry file', async () => {
  const { Studio } = await import('../src/studio.js');
  const os = await import('node:os'); const fsm = await import('node:fs'); const pm = await import('node:path');
  const dir = fsm.mkdtempSync(pm.join(os.tmpdir(), 'br-'));
  const studio = new Studio({ workdir: dir, piece: { name: 'x', entry: 'a.js', functions: [{ name: 'one' }] } });
  const units = [];
  studio.on('event', (e) => e.type === 'unit' && units.push(e));
  const s = studio.openStream({ flavor: 'openai', hasTools: true, model: 'm' });
  const d = (o) => s.chunk(`data: ${JSON.stringify({ choices: [{ delta: o }] })}\n\n`);
  d({ tool_calls: [{ index: 0, id: 'c', function: { name: 'write', arguments: '{"content":"function one() { return 1; }\\n' } }] });
  await new Promise((r) => setTimeout(r, 50));
  const early = units.length;
  d({ tool_calls: [{ index: 0, function: { arguments: 'function two() {}\\n","path":"a.js"}' } }] });
  s.end();
  assert.ok(early >= 1, 'first function extracted before the path arrived');
});

test('extract: an unfinished function is offered up to its last finished statement', () => {
  const src = 'const A = 1;\n// sky\nfunction paint(ctx, o = {}) {\n  ctx.fillRect(0, 0, 9, 9);\n  for (let i = 0; i < 3; i++) { ctx.arc(i, i, 2, 0, 7); }\n  if (A) { ctx.fill(); } else { ctx.stroke(`a${A}}`); }\n  ctx.fi';
  let prev = '';
  const seen = [];
  for (let i = 0; i <= src.length; i++) {
    const { stroke, units } = extractUnits(src.slice(0, i));
    if (!stroke || stroke.code === prev) continue;
    prev = stroke.code;
    assert.equal(stroke.name, 'paint');
    assert.deepEqual(units.map((u) => u.name), ['A']);
    new Function(stroke.code); // always a whole, runnable declaration
    seen.push(stroke.code.split('\n').length);
  }
  assert.deepEqual(seen, [3, 4, 5, 5]); // fillRect; the loop; the if; the if with its else
  assert.equal(extractUnits('function done() { return 1; }\n').stroke, null);
});

test('studio: strokes precede the finished unit and stop once it has landed', () => {
  const run = (piece) => {
    const studio = new Studio({ workdir: '/w', piece });
    const events = [];
    studio.on('event', (e) => (e.type === 'unit' || e.type === 'stroke') && events.push(`${e.type}:${e.name}`));
    const write = (code) => {
      const s = studio.openStream({ flavor: 'anthropic', hasTools: true, model: 'm' });
      const text = sse(toolUse(0, 'Write', { file_path: '/w/a.js', content: code }, 3));
      for (let i = 0; i < text.length; i += 9) { s.chunk(text.slice(i, i + 9)); studio.flush(); }
      s.end();
      studio.flush();
    };
    write('function one(c) {\n  c.a();\n  c.b();\n}\n');
    write('function one(c) {\n  c.a();\n  c.z();\n}\n');
    return events;
  };
  assert.deepEqual(run({ name: 'p', functions: [] }), ['stroke:one', 'stroke:one', 'unit:one', 'unit:one']);
  assert.deepEqual(run({ name: 'p', functions: [], strokes: false }), ['unit:one', 'unit:one']);
});

test('pieces: manifest, spec and host name the same functions', async () => {
  const fs = await import('node:fs');
  const root = new URL('../pieces/', import.meta.url);
  for (const name of fs.readdirSync(root).filter((n) => !n.startsWith('.'))) {
    const read = (f) => fs.readFileSync(new URL(`${name}/${f}`, root), 'utf8');
    const piece = JSON.parse(read('piece.json'));
    const spec = read('SPEC.md');
    const host = read('host.html');
    assert.equal(piece.name, name);
    assert.ok(spec.includes(`\`${piece.entry}\``), `${name}: spec names the entry file`);
    for (const f of piece.functions) {
      assert.ok(spec.includes(`\`${f.sig}\``), `${name}: spec lists ${f.sig}`);
      assert.ok(new RegExp(`['"]${f.name}['"]`).test(host), `${name}: host stubs ${f.name}`);
    }
  }
});
