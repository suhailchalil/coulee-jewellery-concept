// Records one unbroken top-to-bottom scroll of the Coulée site for the reel.
// The site must be running on :4741 (python tools/serve.py 4741).
// Usage: node tools/reel/capture.mjs <outDir> lap|phone|endcard
// Both devices follow the same path through the sections, so they stay in step.
// Every captured frame is 1/30 s of reel time: scroll position, the pour film
// and all CSS animations are set by this script, never by the clock.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [outDir = './frames', device = 'lap'] = process.argv.slice(2);
const PORT = { lap: 9341, phone: 9342, endcard: 9343 }[device];
const SITE = 'http://localhost:4741/';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const STEP_MS = 300, RATE = (1000 / 30) / STEP_MS;
const LAPTOP = [1440, 900, 1, false], PHONE = [390, 844, 2, true];

const SECTIONS = ['.pour', '.marquee', '.ring', '.atelier', '.process', '.carousel', '.worn', '.promise', '.visit'];
const SPEED = [0.62, 0.8, 0.85, 0.75, 1.25, 0.9, 0.85, 0.9];   // screens per second while a scene is pinned
const BETWEEN = 1.15;                                          // and while one scene leaves and the next arrives
const HOLD_START = 20, HOLD_END = 36, SMOOTH = 9;              // frames

const dir = join(outDir, device); mkdirSync(dir, { recursive: true });
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${resolve(outDir, '..', 'chrome-profile-' + PORT)}`,
  '--window-size=1600,1000', '--hide-scrollbars', '--mute-audio', '--no-first-run', 'about:blank'
], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let target;
for (let i = 0; i < 100 && !target; i++) {
  await sleep(300);
  try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(t => t.type === 'page'); } catch {}
}
if (!target) { console.error('Chrome did not start'); chrome.kill(); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let seq = 0; const pending = new Map();
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise(res => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
async function js(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500));
  return r.result?.result?.value;
}
async function shot(file, png) {
  const r = await send('Page.captureScreenshot', png ? { format: 'png' } : { format: 'jpeg', quality: 93 });
  writeFileSync(file, Buffer.from(r.result.data, 'base64'));
}
async function open(vp, url) {
  const [w, h, dpr, mobile] = vp;
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile });
  await send('Animation.setPlaybackRate', { playbackRate: 1 });
  for (let attempt = 1; ; attempt++) {
    await send('Page.navigate', { url });
    await sleep(3500);
    // the booking form's day chips are made by app.js: none means the script did not load
    if (!url.startsWith('http') || await js(`!!document.querySelector('.days .chip')`)) break;
    if (attempt === 4) throw new Error('the site script did not load');
    console.log('reloading: script missing');
  }
}
const layout = () => js(`(() => {
  const tops = ${JSON.stringify(SECTIONS)}.map(s => document.querySelector(s).offsetTop);
  return { tops: [...tops, document.documentElement.scrollHeight - innerHeight], h: innerHeight };
})()`);

await send('Page.enable'); await send('Runtime.enable'); await send('Animation.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
  window.__raf2 = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.__film = async t => {
    const v = document.querySelector('.pour-film'); if (!v) return;
    t = Math.min(t, v.duration - 0.05);
    if (Math.abs(v.currentTime - t) < 0.001) return;
    const done = new Promise(r => v.addEventListener('seeked', r, { once: true }));
    v.currentTime = t; await done;
  };
` });

if (device === 'endcard') {
  await open([1080, 1920, 1, false], pathToFileURL(resolve('tools/reel/endcard.html')).href);
  await shot(join(dir, '0000.png'), true);
} else {
  // the path is planned on the laptop layout, then mapped onto this device's sections
  await open(LAPTOP, SITE);
  const lap = await layout();
  const max = lap.tops[lap.tops.length - 1];
  const speedAt = y => {
    for (let i = 0; i < SPEED.length; i++) {
      if (y < lap.tops[i + 1]) return y < lap.tops[i + 1] - lap.h ? SPEED[i] : BETWEEN;
    }
    return 1;
  };
  const raw = new Array(HOLD_START).fill(0);
  for (let y = 0; y < max;) { y = Math.min(max, y + speedAt(y) * lap.h / 30); raw.push(y); }
  for (let i = 0; i < HOLD_END; i++) raw.push(max);
  // blur the positions over time so the speed never changes suddenly
  const kernel = []; for (let k = -3 * SMOOTH; k <= 3 * SMOOTH; k++) kernel.push(Math.exp(-(k * k) / (2 * SMOOTH * SMOOTH)));
  const sum = kernel.reduce((a, b) => a + b, 0);
  const path = raw.map((_, f) => kernel.reduce((a, w, k) => a + w * raw[Math.min(raw.length - 1, Math.max(0, f + k - 3 * SMOOTH))], 0) / sum);
  const where = path.map(y => {
    let i = 0; while (i < lap.tops.length - 2 && y >= lap.tops[i + 1]) i++;
    return [i, (y - lap.tops[i]) / (lap.tops[i + 1] - lap.tops[i])];
  });

  let here = lap;
  if (device === 'phone') { await open(PHONE, SITE); here = await layout(); }
  else {
    // reel-only: thicker drawings and bigger step names, so they read on a phone screen
    await js(`(() => { const s = document.createElement('style'); s.textContent = '.strip .st path,.strip .bench{stroke-width:7px}.st-line{display:none}.st-name{font-size:78px}.strip{height:86vh!important;top:60%!important}'; document.head.appendChild(s); })()`);
  }
  await js(`Promise.all([...document.images].map(i => { i.loading = 'eager'; return i.decode().catch(() => {}); }))`);
  await js(`document.getAnimations().forEach(a => { const t = a.effect && a.effect.getComputedTiming(); if (t && t.iterations !== Infinity) a.finish(); })`);
  await sleep(1000);
  await send('Animation.setPlaybackRate', { playbackRate: RATE });
  for (let f = 0; f < where.length; f++) {
    const t0 = Date.now();
    const [i, frac] = where[f];
    const y = here.tops[i] + frac * (here.tops[i + 1] - here.tops[i]);
    await js(`__film(${f / 30})`);
    await js(`scrollTo(0, ${y})`);
    await js('__raf2()');
    const left = STEP_MS - (Date.now() - t0); if (left > 0) await sleep(left);
    await shot(join(dir, String(f).padStart(4, '0') + '.jpg'));
  }
  console.log(device, 'frames', where.length);
}
ws.close(); chrome.kill();
console.log('done', device);
