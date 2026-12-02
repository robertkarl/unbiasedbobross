#!/usr/bin/env node
// unbiasedbobross: watch an agent paint software.
//   unbiasedbobross paint  [--piece particles] [--agent claude | --cmd '...'] [--record out.mp4]
//   unbiasedbobross replay <tape.jsonl> [--speed 1] [--record out.mp4]
//   unbiasedbobross serve  [--piece particles]        (proxy + viewer only; run the agent yourself)
//   unbiasedbobross timing <tape.jsonl>...            (dead time: how long the canvas sat still)
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Studio, replayTape, tapeHeader } from '../src/studio.js';
import { startProxy } from '../src/proxy.js';
import { startHub } from '../src/hub.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { values: opt, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    piece: { type: 'string', default: 'particles' },
    agent: { type: 'string', default: 'claude' },
    cmd: { type: 'string' },
    model: { type: 'string' },
    effort: { type: 'string', default: 'low' }, // less silent deliberation before the first stroke
    upstream: { type: 'string' },
    'thinking-format': { type: 'string', default: 'qwen' }, // pi: 'qwen' (chat-template kwargs) or 'effort' (reasoning_effort)
    context: { type: 'string', default: '131072' }, // pi: context window of the served model
    port: { type: 'string', default: '4700' },
    record: { type: 'string' },
    speed: { type: 'string', default: '1' },
    linger: { type: 'string', default: '10' },
    size: { type: 'string', default: '1600x900' },
    tape: { type: 'string' },
    'no-eager': { type: 'boolean', default: false }, // proxy: leave tool definitions untouched
    tap: { type: 'string' }, // 'stdout' (claude's own partial-message stream) or 'proxy'
  },
});
const [command, arg, ...rest] = positionals;
const port = Number(opt.port);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.error('[unbiasedbobross]', ...a);

function loadPiece(name) {
  const dir = path.join(ROOT, 'pieces', name);
  return { dir, piece: JSON.parse(fs.readFileSync(path.join(dir, 'piece.json'), 'utf8')) };
}

async function maybeRecord() {
  if (!opt.record) return null;
  const { startRecording } = await import('../src/record.js');
  const [width, height] = opt.size.split('x').map(Number);
  fs.mkdirSync(path.dirname(path.resolve(opt.record)), { recursive: true });
  const rec = await startRecording({ url: `http://127.0.0.1:${port}/`, out: path.resolve(opt.record), width, height });
  log('recording to', opt.record);
  return rec;
}

async function finishUp(studio, rec) {
  studio.finish();
  if (rec) {
    await sleep(Number(opt.linger) * 1000);
    const r = await rec.stop();
    log(`recorded ${r.frames} frames -> ${opt.record}`);
  }
}

// The agent's own session variables must not leak into a nested agent.
function agentEnv(extra) {
  const env = { ...process.env, ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDECODE$|CLAUDE_CODE_|CLAUDE_PID$|CLAUDE_EFFORT$|AI_AGENT$)/.test(k)) delete env[k];
  return env;
}

// Claude Code can print the raw API stream events itself; feeding those to the
// studio needs no proxy and keeps credentials out of this process entirely.
function tapClaudeStdout(child, studio) {
  let stream = null;
  const rl = readline.createInterface({ input: child.stdout });
  rl.on('line', (line) => {
    let j;
    try {
      j = JSON.parse(line);
    } catch {
      return;
    }
    if (j.type === 'result') return log('agent:', String(j.result || j.subtype).slice(0, 300));
    if (j.type !== 'stream_event' || !j.event) return;
    const ev = j.event;
    if (ev.type === 'message_start') {
      stream?.end();
      stream = studio.openStream({ flavor: 'anthropic', hasTools: true, model: ev.message?.model || null });
    }
    stream?.chunk(`event: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`);
    if (ev.type === 'message_stop') {
      stream?.end();
      stream = null;
    }
  });
  rl.on('close', () => stream?.end());
}

function runAgent(workdir, proxyUrl, studio) {
  // The spec rides in the prompt: reading it from disk costs a whole model round
  // trip before the first stroke. --cmd goes through a shell, so it keeps the short form.
  const short = 'Read SPEC.md in this directory and implement it exactly as written.';
  const prompt = `Implement this spec exactly as written. It is also saved as SPEC.md in this directory; do not read it again.\n\n${fs.readFileSync(path.join(workdir, 'SPEC.md'), 'utf8')}`;
  let child;
  if (opt.cmd) {
    child = spawn(opt.cmd.replaceAll('{prompt}', JSON.stringify(short)), {
      cwd: workdir, shell: true, stdio: ['ignore', 'inherit', 'inherit'],
      env: agentEnv({ ANTHROPIC_BASE_URL: proxyUrl, OPENAI_BASE_URL: `${proxyUrl}/v1`, BOBROSS_PROXY: proxyUrl }),
    });
  } else if (opt.agent === 'claude') {
    const args = ['-p', prompt, '--permission-mode', 'acceptEdits', '--allowedTools', 'Read,Write,Edit', '--disallowedTools', 'Bash', '--effort', opt.effort];
    if (opt.model) args.push('--model', opt.model);
    if (opt.tap === 'proxy') {
      child = spawn('claude', args, { cwd: workdir, stdio: ['ignore', 'inherit', 'inherit'], env: agentEnv({ ANTHROPIC_BASE_URL: proxyUrl }) });
    } else {
      args.push('--output-format', 'stream-json', '--verbose', '--include-partial-messages');
      child = spawn('claude', args, { cwd: workdir, stdio: ['ignore', 'pipe', 'inherit'], env: agentEnv({}) });
      tapClaudeStdout(child, studio);
    }
  } else if (opt.agent === 'pi') {
    // pi reads providers from its agent dir; a throwaway one points it at the proxy
    // and leaves the user's own pi config alone.
    if (!opt.model) throw new Error('--agent pi needs --model <id served by --upstream>');
    const piDir = `${workdir}-pi`;
    fs.mkdirSync(piDir, { recursive: true });
    fs.writeFileSync(path.join(piDir, 'models.json'), JSON.stringify({
      providers: { unbiasedbobross: { api: 'openai-completions', apiKey: 'local', baseUrl: `${proxyUrl}/v1`, models: [{
        id: opt.model, name: opt.model, reasoning: true, input: ['text'],
        contextWindow: Number(opt.context), maxTokens: 32768,
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        compat: opt['thinking-format'] === 'effort'
          ? { supportsStore: false, supportsDeveloperRole: false, supportsReasoningEffort: true, maxTokensField: 'max_tokens', requiresReasoningContentOnAssistantMessages: true }
          : { thinkingFormat: 'qwen-chat-template', chatTemplateKwargs: {}, supportsDeveloperRole: false, supportsStore: false, maxTokensField: 'max_tokens' },
      }] } },
    }, null, 2));
    const args = ['-p', '--no-session', '--no-context-files', '--no-extensions', '--no-skills', '--no-prompt-templates', '--offline',
      '--tools', 'read,write,edit', '--provider', 'unbiasedbobross', '--model', opt.model, '--thinking', opt.effort, prompt];
    child = spawn('pi', args, { cwd: workdir, stdio: ['ignore', 'inherit', 'inherit'], env: agentEnv({ PI_CODING_AGENT_DIR: piDir }) });
  } else {
    throw new Error(`unknown agent "${opt.agent}"; use --cmd '<command with {prompt}>'`);
  }
  return new Promise((resolve) => child.on('close', resolve));
}

async function main() {
  if (command === 'replay') {
    if (!arg) throw new Error('usage: unbiasedbobross replay <tape.jsonl>');
    const head = tapeHeader(arg);
    const { dir, piece } = loadPiece(head.piece);
    const studio = new Studio({ workdir: head.workdir, piece });
    await startHub({ port, studio, viewerDir: path.join(ROOT, 'viewer'), pieceDir: dir });
    log(`viewer http://127.0.0.1:${port}/`);
    const rec = await maybeRecord();
    if (!rec) await sleep(1500);
    await replayTape(studio, arg, { speed: Number(opt.speed) });
    await finishUp(studio, rec);
    if (rec) process.exit(0);
    log('replay finished; viewer stays up (ctrl-c to quit)');
    return;
  }

  if (command === 'timing') {
    const { tapeTiming, timingLine } = await import('../src/timing.js');
    for (const tape of [arg, ...rest].filter(Boolean)) {
      const { piece } = loadPiece(tapeHeader(tape).piece);
      console.log(timingLine(path.basename(tape, '.jsonl'), tapeTiming(tape, piece)));
      if (piece.strokes !== false) console.log(timingLine('  without strokes', tapeTiming(tape, piece, { strokes: false })));
    }
    return;
  }

  if (command === 'paint' || command === 'serve') {
    const { dir, piece } = loadPiece(opt.piece);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const workdir = path.join(ROOT, 'runs', `${piece.name}-${stamp}`);
    fs.mkdirSync(workdir, { recursive: true });
    fs.copyFileSync(path.join(dir, 'SPEC.md'), path.join(workdir, 'SPEC.md'));
    const tapePath = path.resolve(opt.tape || path.join(ROOT, 'tapes', `${piece.name}-${stamp}.jsonl`));
    fs.mkdirSync(path.dirname(tapePath), { recursive: true });

    const studio = new Studio({ workdir, piece, tapePath });
    const upstream = opt.upstream || 'https://api.anthropic.com';
    await startProxy({ port: port + 1, upstream, studio, eager: !opt['no-eager'] });
    await startHub({ port, studio, viewerDir: path.join(ROOT, 'viewer'), pieceDir: dir });
    const proxyUrl = `http://127.0.0.1:${port + 1}`;
    const stopWatch = studio.watchDisk();
    log(`viewer  http://127.0.0.1:${port}/`);
    log(`proxy   ${proxyUrl} -> ${upstream}`);
    log(`workdir ${workdir}`);
    log(`tape    ${tapePath}`);

    if (command === 'serve') {
      log(`point an agent at the proxy, e.g.  cd ${workdir} && ANTHROPIC_BASE_URL=${proxyUrl} claude`);
      return;
    }
    const rec = await maybeRecord();
    const code = await runAgent(workdir, proxyUrl, studio);
    log('agent exited with', code);
    stopWatch();
    await finishUp(studio, rec);
    process.exit(code ?? 0);
  }

  console.error(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 7).join('\n').replace(/^\/\/ ?/gm, ''));
  process.exit(command ? 1 : 0);
}

main().catch((e) => {
  console.error('[unbiasedbobross]', e.message);
  process.exit(1);
});
