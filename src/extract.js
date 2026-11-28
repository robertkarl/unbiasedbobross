// Pulls finished top-level statements out of JavaScript that is still being written.
// A function is taken only once its braces close: the tokenizer finds the points
// where nesting returns to zero, and a strict parse of the prefix confirms it.
import * as acorn from 'acorn';

const { tokTypes: tt } = acorn;
const OPTS = { ecmaVersion: 'latest', allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true };

function cutPoints(src) {
  const cuts = [];
  let depth = 0;
  try {
    const tok = acorn.tokenizer(src, { ...OPTS, sourceType: 'module' });
    for (;;) {
      const t = tok.getToken();
      if (t.type === tt.eof) break;
      if (t.type === tt.braceL || t.type === tt.dollarBraceL || t.type === tt.parenL || t.type === tt.bracketL) depth++;
      else if (t.type === tt.braceR || t.type === tt.parenR || t.type === tt.bracketR) {
        depth--;
        if (depth === 0 && t.type === tt.braceR) cuts.push(t.end);
      } else if (t.type === tt.semi && depth === 0) cuts.push(t.end);
    }
  } catch {
    // the tail is mid-token (open string, template, comment): keep what we have
  }
  return cuts;
}

function parsePrefix(src) {
  const cuts = cutPoints(src);
  for (let i = cuts.length - 1, tries = 0; i >= 0 && tries < 8; i--, tries++) {
    const prefix = src.slice(0, cuts[i]);
    for (const sourceType of ['module', 'script']) {
      try {
        return { ast: acorn.parse(prefix, { ...OPTS, sourceType }), end: cuts[i] };
      } catch {}
    }
  }
  return { ast: { body: [] }, end: 0 };
}

function unitOf(node, src) {
  if (node.type === 'ExportNamedDeclaration' || node.type === 'ExportDefaultDeclaration') {
    return node.declaration ? unitOf(node.declaration, src) : null;
  }
  const text = src.slice(node.start, node.end);
  switch (node.type) {
    case 'ImportDeclaration':
    case 'ExportAllDeclaration':
    case 'EmptyStatement':
      return null;
    case 'FunctionDeclaration':
      return node.id ? { name: node.id.name, kind: 'function', code: text } : null;
    case 'ClassDeclaration':
      return node.id ? { name: node.id.name, kind: 'class', code: `var ${node.id.name} = ${text};` } : null;
    case 'VariableDeclaration': {
      // const/let cannot be re-evaluated when a function is retouched; var can.
      const first = node.declarations[0];
      const name = first.id.type === 'Identifier' ? first.id.name : null;
      const fn = first.init && /FunctionExpression$/.test(first.init.type);
      return { name, kind: fn ? 'function' : 'value', code: 'var' + text.slice(node.kind.length) };
    }
    default:
      return { name: null, kind: 'statement', code: text };
  }
}

// -> { units: [{name, kind, code}], painting: name of the declaration in progress | null }
export function extractUnits(src) {
  const { ast, end } = parsePrefix(src);
  const units = [];
  for (const node of ast.body) {
    const u = unitOf(node, src);
    if (u) units.push(u);
  }
  const tail = src.slice(end);
  const m = /(?:function\s*\*?\s*|class\s+)([A-Za-z_$][\w$]*)\s*[({]/.exec(tail);
  return { units, painting: m ? m[1] : null };
}
