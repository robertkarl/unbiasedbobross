// Runs inside a piece's host page. Every function the spec names starts as a
// no-op stub; finished implementations are evaluated into the page as they
// arrive, so the running scene picks each one up on its next frame.
window.BR = (() => {
  const hooks = {};
  const lastErr = {};
  // Keep the latest implementation even if new strokes arrive while it is hidden.
  const hidden = new Map();
  function noop() {}
  noop.__stub = true;

  function stub(names) {
    for (const n of names) {
      if (typeof window[n] === 'function') continue;
      window[n] = noop;
    }
  }

  function isLive(n) {
    return typeof window[n] === 'function' && !window[n].__stub;
  }

  function report(name, e) {
    const now = performance.now();
    if (now - (lastErr[name] || 0) < 1000) return;
    lastErr[name] = now;
    parent.postMessage({ br: 'error', name, message: String((e && e.message) || e) }, '*');
  }

  // A stroke that throws must not take the rest of the painting down with it.
  function call(n, ...args) {
    const f = window[n];
    if (typeof f !== 'function' || f.__stub) return undefined;
    try {
      return f(...args);
    } catch (e) {
      report(n, e);
      return undefined;
    }
  }

  addEventListener('message', (ev) => {
    const m = ev.data;
    if (ev.source !== parent || !m) return;
    if (m.br === 'visibility') {
      if (m.visible === !hidden.has(m.name)) return;
      if (m.visible) {
        window[m.name] = hidden.get(m.name);
        hidden.delete(m.name);
      } else {
        hidden.set(m.name, window[m.name]);
        window[m.name] = noop;
      }
      for (const h of hooks[m.name] || []) h();
      return;
    }
    if (m.br !== 'install') return;
    try {
      (0, eval)(m.code);
      if (hidden.has(m.name)) {
        hidden.set(m.name, window[m.name]);
        window[m.name] = noop;
      }
      parent.postMessage({ br: 'installed', name: m.name }, '*');
      if (!hidden.has(m.name)) for (const h of hooks[m.name] || []) h();
    } catch (e) {
      report(m.name || '(statement)', e);
    }
  });
  addEventListener('load', () => parent.postMessage({ br: 'ready' }, '*'));

  return { stub, call, isLive, onInstall: (n, h) => (hooks[n] ??= []).push(h) };
})();
