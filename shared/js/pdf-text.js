// pdf-text.js - reads the text of a simple PDF in the browser, with no library and no upload.
// Made for the RMIT "Academic History Report": standard fonts (Helvetica, WinAnsi), Flate-compressed page streams.
// PdfText.lines(bytes) -> Promise<pages>, each page an array of lines (top to bottom), each line an array of text pieces.
// A piece is text drawn in one go; a wide gap inside a TJ array (a table column) starts a new piece.
const PdfText = (() => {
  const GAP = -500;          // TJ spacing (1/1000 em) at or below this splits a piece: the report separates columns with -1000 or less
  // Windows-1252 characters 0x80..0x9F (WinAnsiEncoding); the rest are Latin-1
  const CP1252 = { 0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡', 0x88: 'ˆ', 0x89: '‰', 0x8a: 'Š', 0x8b: '‹', 0x8c: 'Œ',
    0x8e: 'Ž', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x98: '˜', 0x99: '™', 0x9a: 'š', 0x9b: '›', 0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ' };
  const decodeBytes = (codes) => codes.map((c) => CP1252[c] || String.fromCharCode(c)).join('');

  const latin1 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192)); return s; };

  async function inflate(bytes) {
    const ds = new DecompressionStream('deflate');
    const out = new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
    return new Uint8Array(await out);
  }

  // Every stream that may draw a page: not an image, font, object stream, cross-reference or metadata.
  async function contentStreams(bytes) {
    const text = latin1(bytes);
    const out = [];
    const re = /stream\r?\n/g;
    let m;
    while ((m = re.exec(text))) {
      const start = m.index + m[0].length;
      const objAt = text.lastIndexOf(' obj', m.index);
      const dict = text.slice(objAt, m.index);
      if (!dict.includes('<<') || /\/(Subtype\s*\/(Image|Form|XML)|Type\s*\/(ObjStm|XRef|Metadata))\b/.test(dict) || /\/Length[123]\b/.test(dict)) continue;
      const len = dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/);
      let end = len ? start + Number(len[1]) : text.indexOf('endstream', start);
      if (end < start) continue;
      if (!len) while (end > start && /[\r\n]/.test(text[end - 1])) end--;
      re.lastIndex = end;
      let data = bytes.subarray(start, end);
      try {
        if (/\/FlateDecode/.test(dict)) data = await inflate(data);
        else if (/\/Filter/.test(dict)) continue;           // other filters are not used by the report
      } catch (e) { continue; }
      const s = latin1(data);
      if (/\bBT\b/.test(s) && /T[jJ]/.test(s)) out.push(s);
    }
    return out;
  }

  // Tokens of a content stream: numbers, names, strings (as byte arrays), arrays, operators.
  function* tokens(s) {
    let i = 0;
    const n = s.length;
    const ws = (c) => c === ' ' || c === '\n' || c === '\r' || c === '\t' || c === '\f' || c === '\0';
    const delim = (c) => '()<>[]{}/%'.includes(c);
    while (i < n) {
      const c = s[i];
      if (ws(c)) { i++; continue; }
      if (c === '%') { while (i < n && s[i] !== '\n' && s[i] !== '\r') i++; continue; }
      if (c === '(') {                                   // literal string, nested brackets and escapes
        const codes = []; let depth = 1; i++;
        while (i < n && depth) {
          let ch = s[i++];
          if (ch === '\\') {
            const e = s[i++];
            const map = { n: 10, r: 13, t: 9, b: 8, f: 12 };
            if (e in map) codes.push(map[e]);
            else if (/[0-7]/.test(e)) { let o = e; while (o.length < 3 && /[0-7]/.test(s[i])) o += s[i++]; codes.push(parseInt(o, 8) & 255); }
            else if (e === '\r') { if (s[i] === '\n') i++; } else if (e === '\n') { /* line continuation */ } else codes.push(e.charCodeAt(0));
            continue;
          }
          if (ch === '(') depth++;
          else if (ch === ')' && !--depth) break;
          codes.push(ch.charCodeAt(0));
        }
        yield { str: codes };
        continue;
      }
      if (c === '<' && s[i + 1] === '<') { i += 2; yield { op: '<<' }; continue; }
      if (c === '>' && s[i + 1] === '>') { i += 2; yield { op: '>>' }; continue; }
      if (c === '<') {                                   // hex string
        const j = s.indexOf('>', i);
        const hex = s.slice(i + 1, j).replace(/\s+/g, '');
        const codes = [];
        for (let k = 0; k < hex.length; k += 2) codes.push(parseInt((hex[k] + (hex[k + 1] || '0')), 16));
        i = j + 1; yield { str: codes }; continue;
      }
      if (c === '[' || c === ']') { i++; yield { op: c }; continue; }
      if (c === '/') { let j = i + 1; while (j < n && !ws(s[j]) && !delim(s[j])) j++; yield { name: s.slice(i + 1, j) }; i = j; continue; }
      let j = i; while (j < n && !ws(s[j]) && !delim(s[j])) j++;
      if (j === i) { i++; continue; }
      const word = s.slice(i, j); i = j;
      if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) { yield { num: Number(word) }; continue; }
      if (word === 'ID') {                               // inline image data: skip to EI
        const k = s.indexOf('EI', i); i = k < 0 ? n : k + 2; continue;
      }
      yield { op: word };
    }
  }

  // Run the text operators of one page and return its pieces with positions.
  function pieces(s) {
    const out = [];
    let tm = [1, 0, 0, 1, 0, 0], lm = [1, 0, 0, 1, 0, 0], leading = 0, seq = 0;
    const stack = [];
    const moveLine = (tx, ty) => { lm = [lm[0], lm[1], lm[2], lm[3], tx * lm[0] + ty * lm[2] + lm[4], tx * lm[1] + ty * lm[3] + lm[5]]; tm = lm.slice(); };
    const show = (parts) => {                            // parts: strings and spacing numbers of one Tj / TJ
      let text = '', first = true;
      const flush = () => { out.push({ x: tm[4], y: tm[5], seq: seq++, text, joined: !first }); text = ''; first = false; };
      for (const p of parts) {
        if (typeof p === 'number') { if (p <= GAP && text) flush(); else if (p <= GAP) first = false; continue; }
        text += decodeBytes(p);
      }
      if (text) flush();
    };
    let arr = null;
    for (const t of tokens(s)) {
      if (t.op === '[') { arr = []; continue; }
      if (t.op === ']') { stack.push({ arr }); arr = null; continue; }
      if (arr) { if (t.str) arr.push(t.str); else if ('num' in t) arr.push(t.num); continue; }
      if (!t.op) { stack.push(t); continue; }
      const nums = () => stack.filter((x) => 'num' in x).map((x) => x.num);
      switch (t.op) {
        case 'BT': tm = [1, 0, 0, 1, 0, 0]; lm = tm.slice(); break;
        case 'Td': { const [tx, ty] = nums().slice(-2); moveLine(tx, ty); break; }
        case 'TD': { const [tx, ty] = nums().slice(-2); leading = -ty; moveLine(tx, ty); break; }
        case 'TL': leading = nums().slice(-1)[0]; break;
        case 'Tm': { const v = nums().slice(-6); if (v.length === 6) { lm = v; tm = v.slice(); } break; }
        case 'T*': moveLine(0, -leading); break;
        case 'Tj': { const st = stack.filter((x) => x.str).slice(-1)[0]; if (st) show([st.str]); break; }
        case "'": { moveLine(0, -leading); const st = stack.filter((x) => x.str).slice(-1)[0]; if (st) show([st.str]); break; }
        case '"': { moveLine(0, -leading); const st = stack.filter((x) => x.str).slice(-1)[0]; if (st) show([st.str]); break; }
        case 'TJ': { const a = stack.filter((x) => x.arr).slice(-1)[0]; if (a) show(a.arr); break; }
        default: break;
      }
      stack.length = 0;
    }
    return out;
  }

  // Lines of a page: pieces on the same baseline, in the order they were drawn, top line first.
  function toLines(ps) {
    const rows = new Map();
    for (const p of ps) {
      const key = Math.round(p.y * 2) / 2;
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key).push(p);
    }
    return [...rows.entries()].sort((a, b) => b[0] - a[0])
      .map(([, list]) => list.sort((a, b) => a.seq - b.seq).map((p) => p.text.replace(/\s+/g, ' ').trim()).filter(Boolean))
      .filter((l) => l.length);
  }

  async function lines(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (latin1(bytes.subarray(0, 1024)).indexOf('%PDF') < 0) throw new Error('not a PDF');
    return (await contentStreams(bytes)).map((s) => toLines(pieces(s)));
  }

  return { lines };
})();

if (typeof module !== 'undefined') module.exports = { PdfText };   // lets Node tests use it
