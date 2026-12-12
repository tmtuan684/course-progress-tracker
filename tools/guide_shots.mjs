// Takes the user-guide screenshots with headless Chrome over the DevTools protocol (no npm packages).
// Usage: node tools/guide_shots.mjs pages/guide/img   (serve the site at http://localhost:8765 first).
// Writes the webp files and pins.json; the pin positions in guide.html come from pins.json.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const OUT = process.argv[2];
const BASE = 'http://localhost:8765';
const PORT = 9333;
const PROFILE = join(process.env.TEMP || '.', 'guide-shots-profile');
rmSync(PROFILE, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, '--no-first-run', '--hide-scrollbars', 'about:blank'],
  { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws, id = 0;
const pending = new Map();
async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; }
    } catch (e) { /* not up yet */ }
    await sleep(200);
  }
  await new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  });
}
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.result.value;
async function go(path) { await send('Page.navigate', { url: BASE + path }); await sleep(1200); }

const W = 1840, H = 900, DSF = 1.2;
// Pins: [number, CSS selector] - the number sits at the element's top-left corner. Returned as % of the clip.
async function pins(list, clip) {
  return evalJs(`(${JSON.stringify(list)}).map(([n, sel, dx = 0, dy = 0]) => {
    const el = document.querySelector(sel); if (!el) return null;
    const r = el.getBoundingClientRect();
    const x = Math.max(${clip.x} + 12, Math.min(${clip.x + clip.width} - 12, r.left + dx));
    const y = Math.max(${clip.y} + 12, Math.min(${clip.y + clip.height} - 12, r.top + r.height / 2 + dy));
    return { n, x: +(((x - ${clip.x}) / ${clip.width}) * 100).toFixed(1), y: +(((y - ${clip.y}) / ${clip.height}) * 100).toFixed(1) };
  }).filter(Boolean)`);
}
async function shot(name, clip) {
  const r = await send('Page.captureScreenshot', { format: 'webp', quality: 82, clip: { ...clip, scale: 1 } });
  writeFileSync(join(OUT, name + '.webp'), Buffer.from(r.result.data, 'base64'));
}

await connect();
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DSF, mobile: false });

const result = {};
for (const lang of ['en', 'vi']) {
  // demo progress for BP162VI23, written from the chooser page (it never saves progress itself)
  await go('/programs.html');
  await evalJs(`(() => {
    localStorage.clear(); sessionStorage.clear();
    localStorage.setItem('course-planner.lang', '${lang}');
    sessionStorage.setItem('course-planner.session', '1');
    const done = PROGRAMS.BP162VI23.courses.filter(c => c.required).slice(0, 9).map(c => c.id);
    localStorage.setItem('course-planner.v1', JSON.stringify({ done, uni: 0, plan: {}, name: '${lang === 'vi' ? 'Nguyễn Văn A' : 'Alex Nguyen'}' }));
    localStorage.setItem('course-planner.program', 'BP162VI23');
    return true; })()`);

  // 1. program chooser (fresh session: no "welcome back" box because we start the session first)
  await go('/programs.html');
  await evalJs(`(() => { const d = document.querySelector('.welcome, dialog[open]'); if (d && d.close) d.close(); document.querySelectorAll('.modal, .welcome-box, .overlay').forEach(e => e.remove()); return true; })()`);
  let clip = await evalJs(`(() => { const r = document.querySelector('.program-family').getBoundingClientRect(); return { x: Math.floor(r.left) - 20, y: 66, width: 900, height: Math.ceil(r.bottom) - 40 }; })()`);
  result[`${lang}-programs`] = await pins([[1, '.program-family .card.program h4', -16], [2, '.program-family .card.program .choose', -14]], clip);
  await shot(`${lang}-programs`, clip);

  // 2. my progress
  await go('/progress.html?program=BP162VI23');
  await evalJs(`document.querySelectorAll('#list .course:not(.done) .planSel')[0]?.scrollIntoView({block:'nearest'}); true`);
  clip = { x: 0, y: 0, width: W, height: 640 };
  result[`${lang}-progress`] = await pins([
    [1, '#student input', -14], [2, '#list .tick:checked', -14], [4, '.credit-bar', -14], [4, '#progress .card:nth-of-type(2) h2, #progress .card + .card h2', -14],
    [5, '#list .course:not(.done) .planSel', -14], [6, '#print', -14]], clip);
  await shot(`${lang}-progress`, clip);

  // 5. saving: the header buttons
  const a = await evalJs(`(() => { const r = document.querySelector('header .actions').getBoundingClientRect(); return { x: Math.floor(r.left) - 16, w: Math.ceil(r.width) + 32 }; })()`);
  clip = { x: a.x, y: 0, width: a.w, height: 60 };
  result[`${lang}-save`] = await pins([[1, '#export', -6], [2, 'label.button', -6], [3, 'header .actions > :last-child', -6]], clip);
  await shot(`${lang}-save`, clip);

  // 3. course list
  await go('/courses.html?program=BP162VI23');
  clip = { x: 0, y: 66, width: W, height: 420 };
  result[`${lang}-courses`] = await pins([[1, '#search', -14], [2, '#table th:nth-child(2)', -6], [2, '#table th:last-child', -14]], clip);
  await shot(`${lang}-courses`, clip);

  // 4. course sequence
  await go('/sequence.html?program=BP162VI23');
  clip = { x: 0, y: 0, width: W, height: 720 };
  result[`${lang}-sequence`] = await pins([[1, '#start', -14], [2, '.seq-sem [data-break]', -14], [3, '#groupPickBtn', -14], [4, '#pool h2', -14], [4, '.seq-card.slot', -14]], clip);
  await shot(`${lang}-sequence`, clip);
}
writeFileSync(join(OUT, 'pins.json'), JSON.stringify(result, null, 1));
console.log(JSON.stringify(result));
ws.close(); chrome.kill();
