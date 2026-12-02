// Pass-through proxy between an agent and its model API. Bytes are forwarded
// untouched; streaming responses are also teed into the studio as they arrive.
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { StringDecoder } from 'node:string_decoder';

// Node's default 250ms happy-eyeballs window gives up on a slow IPv4 connect
// and then fails on hosts without an IPv6 route.
net.setDefaultAutoSelectFamilyAttemptTimeout(3000);

export function startProxy({ port, upstream, studio, eager = true }) {
  const up = new URL(upstream);
  const lib = up.protocol === 'https:' ? https : http;
  const basePath = up.pathname.replace(/\/$/, '');
  const agent = new lib.Agent({ keepAlive: true });

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      let body = Buffer.concat(chunks);
      const meta = {
        flavor: /\/messages/.test(req.url) ? 'anthropic' : /\/chat\/completions/.test(req.url) ? 'openai' : null,
        hasTools: false,
        model: null,
      };
      try {
        const j = JSON.parse(body.toString('utf8'));
        meta.hasTools = Array.isArray(j.tools) && j.tools.length > 0;
        meta.model = j.model || null;
        // Without eager_input_streaming the API buffers each tool argument until
        // it is complete, so a whole file arrives in one burst. Turn it on for
        // client tools; the agent then receives unvalidated tool JSON.
        if (eager && meta.flavor === 'anthropic' && j.stream && meta.hasTools) {
          for (const t of j.tools) if (t.input_schema && (!t.type || t.type === 'custom')) t.eager_input_streaming = true;
          body = Buffer.from(JSON.stringify(j));
        }
      } catch {}

      const headers = { ...req.headers, host: up.host, 'accept-encoding': 'identity' };
      delete headers['content-length'];
      delete headers['transfer-encoding'];
      if (body.length || !['GET', 'HEAD'].includes(req.method)) headers['content-length'] = body.length;

      const preq = lib.request(
        { protocol: up.protocol, hostname: up.hostname, port: up.port || undefined, method: req.method, path: basePath + req.url, headers, agent },
        (pres) => {
          res.writeHead(pres.statusCode, pres.headers);
          const sse = meta.flavor && /event-stream/.test(pres.headers['content-type'] || '');
          const stream = sse ? studio.openStream(meta) : null;
          const dec = new StringDecoder('utf8');
          pres.on('data', (c) => {
            res.write(c);
            stream?.chunk(dec.write(c));
          });
          pres.on('end', () => {
            res.end();
            stream?.end();
          });
          pres.on('error', () => {
            res.destroy();
            stream?.end();
          });
        },
      );
      preq.on('error', (e) => {
        if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
        res.end(`unbiasedbobross proxy: ${e.code || ''} ${e.message}`);
      });
      res.on('close', () => {
        if (!res.writableEnded) preq.destroy();
      });
      preq.end(body);
    });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}
