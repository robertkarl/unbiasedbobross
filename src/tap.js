// Normalizes a model API's streaming response into a small event vocabulary:
//   {type:'say', kind:'text'|'thinking', text}
//   {type:'ponder', tokens}   thinking whose text the API withholds (only a token estimate)
//   {type:'tool_start', id, name} {type:'tool_delta', id, json} {type:'tool_end', id}
// Flavors: 'anthropic' (/v1/messages) and 'openai' (/chat/completions; also
// what llama.cpp, Ollama and LM Studio speak).
import { SseParser } from './sse.js';

export function createTap(flavor, emit) {
  const handler = flavor === 'openai' ? openaiHandler(emit) : anthropicHandler(emit);
  const parser = new SseParser(({ data }) => {
    if (data === '[DONE]') return handler.end();
    let j;
    try {
      j = JSON.parse(data);
    } catch {
      return;
    }
    handler.event(j);
  });
  return { chunk: (text) => parser.feed(text), end: () => handler.end() };
}

function anthropicHandler(emit) {
  const open = new Map(); // block index -> tool id
  return {
    event(j) {
      if (j.type === 'message_delta' && ['max_tokens', 'model_context_window_exceeded'].includes(j.delta?.stop_reason)) emit({ type: 'interrupted', reason: 'length' });
      else if (j.type === 'error') emit({ type: 'interrupted', reason: 'error' });
      else if (j.type === 'content_block_start' && j.content_block?.type === 'thinking') emit({ type: 'ponder', tokens: 0 });
      else if (j.type === 'content_block_start' && j.content_block?.type === 'tool_use') {
        const id = j.content_block.id || `tool-${j.index}`;
        open.set(j.index, id);
        emit({ type: 'tool_start', id, name: j.content_block.name });
      } else if (j.type === 'content_block_delta') {
        const d = j.delta || {};
        if (d.type === 'text_delta') emit({ type: 'say', kind: 'text', text: d.text });
        else if (d.type === 'thinking_delta') {
          if (d.thinking) emit({ type: 'say', kind: 'thinking', text: d.thinking });
          else emit({ type: 'ponder', tokens: d.estimated_tokens || 0 });
        }
        else if (d.type === 'input_json_delta' && open.has(j.index))
          emit({ type: 'tool_delta', id: open.get(j.index), json: d.partial_json });
      } else if (j.type === 'content_block_stop' && open.has(j.index)) {
        emit({ type: 'tool_end', id: open.get(j.index) });
        open.delete(j.index);
      }
    },
    end() {
      for (const id of open.values()) emit({ type: 'tool_end', id });
      open.clear();
    },
  };
}

function openaiHandler(emit) {
  const open = new Map(); // tool_calls index -> id
  let n = 0;
  const end = () => {
    for (const id of open.values()) emit({ type: 'tool_end', id });
    open.clear();
  };
  return {
    event(j) {
      if (j.error) return emit({ type: 'interrupted', reason: 'error' });
      const choice = j.choices?.[0];
      if (!choice) return;
      const d = choice.delta || {};
      if (d.content) emit({ type: 'say', kind: 'text', text: d.content });
      const think = d.reasoning_content ?? d.reasoning;
      if (typeof think === 'string' && think) emit({ type: 'say', kind: 'thinking', text: think });
      for (const tc of d.tool_calls || []) {
        const idx = tc.index ?? 0;
        if (!open.has(idx)) {
          const id = tc.id || `call-${n++}`;
          open.set(idx, id);
          emit({ type: 'tool_start', id, name: tc.function?.name || 'tool' });
        }
        if (tc.function?.arguments) emit({ type: 'tool_delta', id: open.get(idx), json: tc.function.arguments });
      }
      if (choice.finish_reason) {
        end();
        if (choice.finish_reason === 'length') emit({ type: 'interrupted', reason: 'length' });
      }
    },
    end,
  };
}
