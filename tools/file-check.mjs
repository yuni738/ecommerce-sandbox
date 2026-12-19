/* 验证 file:// 直接打开的可用性与存档 */
import { spawn, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9733;
const profile = `${process.env.TEMP}\\ecom-file-${Date.now()}`;
const edge = spawn(EDGE, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--window-size=1280,900', 'about:blank'
], { stdio: 'ignore' });
const cleanup = () => { try { spawnSync('taskkill', ['/PID', String(edge.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {} };
process.on('exit', cleanup);

const wait = async (fn, ms = 20000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch (e) {} await new Promise(r => setTimeout(r, 200)); }
  throw new Error('timeout');
};
const target = await wait(async () => {
  const arr = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  return arr.find(t => t.type === 'page');
});
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const pending = new Map(); const errors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
};
const send = (method, params = {}) => {
  const n = ++id;
  ws.send(JSON.stringify({ id: n, method, params }));
  return new Promise((res, rej) => pending.set(n, m => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)));
};
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};

await send('Page.enable');
await send('Runtime.enable');
const fileUrl = pathToFileURL(resolve('index.html')).href;
await send('Page.navigate', { url: fileUrl });
await new Promise(r => setTimeout(r, 1500));

console.log('engine loaded:', await evaluate('typeof window.EcomEngine'));
console.log('style loaded:', await evaluate(`getComputedStyle(document.body).backgroundColor`));
console.log('localStorage write:', await evaluate(`(() => { try { localStorage.setItem('probe','1'); return localStorage.getItem('probe'); } catch (e) { return 'BLOCKED:' + e.name; } })()`));

await evaluate(`document.querySelector('#shopName').value='文件协议测试'; document.querySelector('#btnStart').click();`);
await new Promise(r => setTimeout(r, 500));
console.log('started day:', await evaluate('window.ECOM.state && window.ECOM.state.day'), '| cash:', await evaluate('window.ECOM.state && window.ECOM.state.cash'));
console.log('products rendered:', await evaluate(`document.querySelectorAll('.product').length`));

await send('Page.reload');
await new Promise(r => setTimeout(r, 1400));
console.log('after reload day:', await evaluate('window.ECOM.state && window.ECOM.state.day'), '| start hidden:', await evaluate(`document.querySelector('#startLayer').classList.contains('hide')`));
console.log('console exceptions:', errors.length ? errors : 'none');
ws.close(); cleanup(); process.exit(0);
