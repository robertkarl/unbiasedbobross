// Incremental unescaper for streamed tool-call arguments.
// Tool arguments arrive as fragments of one JSON object. This emits the decoded
// value of every top-level string field as it grows, without waiting for the
// object to close: onField(key, decodedChunk, done).
const ESC = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '/': '/', '\\': '\\', '"': '"' };

export class JsonFieldStream {
  constructor(onField) {
    this.onField = onField;
    this.depth = 0;
    this.inStr = false;
    this.esc = false;
    this.uni = null;
    this.isKey = false;
    this.afterColon = false;
    this.emit = false;
    this.key = null;
    this.keyBuf = '';
    this.buf = '';
  }

  feed(s) {
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (this.inStr) {
        if (this.uni !== null) {
          this.uni += c;
          if (this.uni.length === 4) {
            this.#out(String.fromCharCode(parseInt(this.uni, 16)));
            this.uni = null;
          }
        } else if (this.esc) {
          this.esc = false;
          if (c === 'u') this.uni = '';
          else this.#out(ESC[c] ?? c);
        } else if (c === '\\') {
          this.esc = true;
        } else if (c === '"') {
          this.inStr = false;
          if (this.isKey) this.key = this.keyBuf;
          else if (this.emit) {
            this.onField(this.key, this.buf, true);
            this.buf = '';
            this.emit = false;
          }
        } else {
          this.#out(c);
        }
        continue;
      }
      switch (c) {
        case '"':
          this.inStr = true;
          if (this.depth === 1 && !this.afterColon) {
            this.isKey = true;
            this.keyBuf = '';
          } else {
            this.isKey = false;
            this.emit = this.depth === 1 && this.afterColon;
          }
          break;
        case ':':
          if (this.depth === 1) this.afterColon = true;
          break;
        case ',':
          if (this.depth === 1) this.afterColon = false;
          break;
        case '{':
        case '[':
          this.depth++;
          break;
        case '}':
        case ']':
          this.depth--;
          break;
      }
    }
    if (this.emit && this.buf) {
      this.onField(this.key, this.buf, false);
      this.buf = '';
    }
  }

  #out(ch) {
    if (this.isKey) this.keyBuf += ch;
    else if (this.emit) this.buf += ch;
  }
}
