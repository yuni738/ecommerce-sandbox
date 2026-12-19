/* 用无头 Edge + CDP 做截图与交互验收 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { extname, join, resolve } from 'node:path';

const ROOT = resolve(process.cwd());
const PORT = 8799;
const DEBUG_PORT = 9400 + Math.floor(Math.random() * 300);
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = join(ROOT, 'shots');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' };

await mkdir(OUT, { recursive: true });

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    let p = decodeURIComponent(url.pathname);
    if (p === '/') p = '/index.html';
    const file = resolve(ROOT, '.' + p);
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch (e) {
    res.writeHead(404).end('not found');
  }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const profile = join(process.env.TEMP, 'ecom-edge-shot-' + Date.now());
const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, '--window-size=1440,1200', 'about:blank'
], { stdio: 'ignore' });

let cleaned = false;
function cleanup() {
  if (cleaned) return;
  cleaned = true;
  try { spawnSync('taskkill', ['/PID', String(edge.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) { /* ignore */ }
  try { server.close(); } catch (e) { /* ignore */ }
}
process.on('uncaughtException', (e) => { console.error(e); cleanup(); process.exit(1); });
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(130); });

async function waitFor(fn, timeout = 20000, label = '') {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { const v = await fn(); if (v) return v; } catch (e) { /* retry */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('timeout waiting ' + label);
}

const list = await waitFor(async () => {
  const r = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
  const arr = await r.json();
  return arr.find((t) => t.type === 'page');
}, 20000, 'edge debug');

const ws = new WebSocket(list.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let msgId = 0;
const pending = new Map();
const events = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else events.push(m);
};
function send(method, params = {}) {
  const id = ++msgId;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => {
    pending.set(id, (m) => m.error ? reject(new Error(method + ': ' + JSON.stringify(m.error))) : resolve(m.result));
  });
}

const consoleErrors = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === 'Runtime.exceptionThrown') {
    consoleErrors.push('EXCEPTION ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  }
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
    consoleErrors.push('LOG ' + m.params.entry.text);
  }
});

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1200, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
await new Promise((r) => setTimeout(r, 1400));

async function evaluate(expression, awaitPromise = false) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function shot(name) {
  const h = await evaluate('Math.min(Math.max(document.documentElement.scrollHeight, 900), 2400)');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: Math.ceil(h), deviceScaleFactor: 1, mobile: false });
  await new Promise((r) => setTimeout(r, 400));
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  const { writeFile } = await import('node:fs/promises');
  await writeFile(join(OUT, name + '.png'), Buffer.from(data, 'base64'));
  console.log('saved', name, 'height', Math.round(h));
}
async function click(selector) {
  return evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return 'missing'; el.click(); return 'ok'; })()`);
}

console.log('page title:', await evaluate('document.title'));
await shot('01-start');

// 开始经营
await evaluate(`document.querySelector('#shopName').value = '小满严选'`);
await click('#btnStart');
await new Promise((r) => setTimeout(r, 500));
console.log('after start day =', await evaluate('ECOM.state.day'));

// 真实点击：第一件商品 +50 补货
const before = await evaluate('ECOM.state.cash');
await click('.product[data-id="tech"] [data-act="buy"]');
await new Promise((r) => setTimeout(r, 300));
const after = await evaluate('ECOM.state.cash');
console.log('buy cash delta =', before - after, 'stock =', await evaluate('ECOM.state.products[0].stock'));

// 调价 + 广告
await evaluate(`(() => {
  const r = document.querySelector('.product[data-id="tech"] input[type=range]');
  r.value = 449; r.dispatchEvent(new Event('input', { bubbles: true }));
  const a = document.querySelector('#adsRange');
  a.value = 6000; a.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await new Promise((r) => setTimeout(r, 300));
console.log('price =', await evaluate('ECOM.state.products[0].price'), 'ads =', await evaluate('ECOM.state.ads'));
await shot('02-day1');

// 跑 16 天，做一个中期局面（自动补货，避免极端断货）
await evaluate('ECOM.advance(16)');
await new Promise((r) => setTimeout(r, 500));
console.log('mid day =', await evaluate('ECOM.state.day'), 'assets =', await evaluate('ECOM.engine.totalAssets(ECOM.state)'));
await shot('03-midgame');

// 点“结束这一天”打开日结弹窗
await click('#btnNext');
await new Promise((r) => setTimeout(r, 600));
console.log('modal visible =', await evaluate(`!document.querySelector('#modalLayer').classList.contains('hidden')`));
await shot('04-report');
await click('#modalX');
await new Promise((r) => setTimeout(r, 250));

// 快进一周 → 周报
const dayBeforeWeek = await evaluate('ECOM.state.day');
await click('#btnWeek');
await new Promise((r) => setTimeout(r, 700));
console.log('week advanced:', dayBeforeWeek, '->', await evaluate('ECOM.state.day'));
await shot('05-week');
await click('#modalX');
await new Promise((r) => setTimeout(r, 250));

// 玩法说明
await click('#btnHelp');
await new Promise((r) => setTimeout(r, 400));
await shot('06-help');
await click('#modalX');
await new Promise((r) => setTimeout(r, 250));

// 超量采购：应报错且不扣款
const cashBefore = await evaluate('ECOM.state.cash');
await evaluate(`(() => { const i = document.querySelector('.product[data-id="tech"] input[data-f="qty"]'); i.value = 999999; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
await click('.product[data-id="tech"] [data-act="buy"]');
await new Promise((r) => setTimeout(r, 300));
console.log('overspend blocked =', (await evaluate('ECOM.state.cash')) === cashBefore, '| toast =', await evaluate(`document.querySelector('#toast').textContent`));

// 刷新后存档恢复
const daySaved = await evaluate('ECOM.state.day');
await send('Page.reload');
await new Promise((r) => setTimeout(r, 1200));
console.log('reload restored day =', await evaluate('ECOM.state && ECOM.state.day'), '| start hidden =', await evaluate(`document.querySelector('#startLayer').classList.contains('hide')`), '| expected', daySaved);
await shot('07-reload');

// 移动端首页
await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 932, deviceScaleFactor: 2, mobile: true });
await new Promise((r) => setTimeout(r, 400));
await evaluate('window.scrollTo(0,0)');
const { data: mob } = await send('Page.captureScreenshot', { format: 'png' });
const { writeFile } = await import('node:fs/promises');
await writeFile(join(OUT, '08-mobile.png'), Buffer.from(mob, 'base64'));
console.log('saved 08-mobile');

// 窄屏 360
await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
await new Promise((r) => setTimeout(r, 400));
await evaluate('window.scrollTo(0,0)');
const { data: mob360 } = await send('Page.captureScreenshot', { format: 'png' });
await writeFile(join(OUT, '08b-mobile360.png'), Buffer.from(mob360, 'base64'));
console.log('saved 08b-mobile360');

// 完整 60 天 → 结局页
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1300, deviceScaleFactor: 1, mobile: false });
await evaluate(`ECOM.newGame('长跑测试'); ECOM.state.ads = 9000; ECOM.advance(60); ECOM.render(); ECOM.showEnding();`);
await new Promise((r) => setTimeout(r, 700));
console.log('ended =', await evaluate('ECOM.state.ended'), 'rank =', await evaluate('ECOM.state.rank && ECOM.state.rank.key'), 'day =', await evaluate('ECOM.state.endedDay'));
await shot('09-ending');

console.log('console errors:', consoleErrors.length ? consoleErrors : 'none');

cleanup();
process.exit(consoleErrors.length ? 2 : 0);
