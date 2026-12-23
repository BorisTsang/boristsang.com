// A tiny driver for the Chrome that's already on this computer, so the checks need nothing installed.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');

export async function launch() {
  const dir = mkdtempSync(join(tmpdir(), 'site-check-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = await new Promise((ok, no) => {
    let buf = '';
    proc.stderr.on('data', (d) => { buf += d; const m = /ws:\/\/\S+/.exec(buf); if (m) ok(m[0]); });
    proc.on('exit', () => no(new Error('Chrome closed: ' + buf.slice(-300))));
    proc.on('error', no);
  });
  const sock = new WebSocket(ws), wait = new Map(), subs = new Set();
  await new Promise((ok, no) => { sock.onopen = ok; sock.onerror = no; });
  let id = 0;
  sock.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = wait.get(m.id); wait.delete(m.id); if (m.error) w.no(new Error(w.method + ': ' + m.error.message)); else w.ok(m.result); } else subs.forEach((f) => f(m));
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { wait.set(++id, { ok, no, method }); sock.send(JSON.stringify({ id, method, params, sessionId })); });

  const page = async ({ width = 1440, height = 900, dpr = 1, mobile = false, reduce = false, js = true, saveData = false } = {}) => {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const c = (m, p) => send(m, p, sessionId);
    const p = { errors: [], requests: [], send: c };
    const on = (m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.exceptionThrown') p.errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') p.errors.push(m.params.entry.text + ' ' + (m.params.entry.url || ''));
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') p.errors.push(m.params.args.map((a) => a.value || a.description).join(' '));
      if (m.method === 'Network.requestWillBeSent') p.requests.push(m.params.request.url);
    };
    subs.add(on);
    for (const d of ['Page', 'Runtime', 'Log', 'Network']) await c(d + '.enable');
    p.size = (w, h, d = dpr, mob = mobile) => c('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: d, mobile: mob });
    await p.size(width, height);
    if (mobile) await c('Emulation.setTouchEmulationEnabled', { enabled: true });
    p.reduce = (r) => c('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: r ? 'reduce' : 'no-preference' }] });
    await p.reduce(reduce);
    if (!js) await c('Emulation.setScriptExecutionDisabled', { value: true });
    if (saveData) await c('Page.addScriptToEvaluateOnNewDocument', { source: "Object.defineProperty(navigator,'connection',{value:{saveData:true}})" });
    p.goto = async (url) => {
      const done = new Promise((ok) => { const f = (m) => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') { subs.delete(f); ok(); } }; subs.add(f); });
      const { loaderId, errorText } = await c('Page.navigate', { url }); if (errorText) throw new Error(`${url}: ${errorText}`);
      if (loaderId) await Promise.race([done, p.wait(15000).then(() => { throw new Error('took over 15 seconds to load ' + url); })]); // No loaderId: same page, only the #part changed.
    };
    p.eval = async (code) => {
      const r = await c('Runtime.evaluate', { expression: typeof code === 'function' ? `(${code})()` : code, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    p.key = async (key, mod = 0) => {
      const K = { Tab: 9, Escape: 27, Enter: 13, ' ': 32, PageUp: 33, PageDown: 34, End: 35, Home: 36 }[key], text = { Enter: '\r', ' ': ' ' }[key];
      for (const type of ['keyDown', 'keyUp']) await c('Input.dispatchKeyEvent', { type, key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: K, modifiers: mod, ...(text && type === 'keyDown' ? { text } : {}) });
    };
    p.shot = async (opt = {}) => Buffer.from((await c('Page.captureScreenshot', { format: 'png', ...opt })).data, 'base64');
    p.wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    p.close = async () => { subs.delete(on); await send('Target.disposeBrowserContext', { browserContextId }); };
    return p;
  };
  const close = async () => {
    proc.removeAllListeners('exit');
    const gone = new Promise((ok) => (proc.exitCode !== null || proc.signalCode ? ok() : proc.on('exit', ok)));
    send('Browser.close').catch(() => {}); // Chrome can quit before it answers, so wait for the exit, not the reply.
    const late = setTimeout(() => proc.kill('SIGKILL'), 5000); await gone; clearTimeout(late);
    sock.close(); proc.stderr.destroy(); // A leftover Chrome helper can hold these open, and then Node never exits.
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  return { page, close };
}
