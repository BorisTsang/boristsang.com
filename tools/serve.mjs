// Local preview that behaves like the real host: same clean addresses, same headers (from public/_headers), same 404 page, same sign-up service.
// Sign-ups here are pretend: nothing is sent, and they're forgotten when this stops. See the email at http://localhost:8765/tools/inbox
// Run: node tools/serve.mjs [port]   Then open http://localhost:8765
import http from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signup } from './signup-preview.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.avif': 'image/avif', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json' };

export function readHeaders(text) {
  const rules = [];
  for (const line of text.split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    if (/^\S/.test(line)) rules.push({ path: line.trim(), set: [] });
    else { const i = line.indexOf(':'); rules.at(-1).set.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); }
  }
  return rules;
}

export function serve(port = 8765, host = '127.0.0.1') {
  let service;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (/^\/(api\/|confirm$|tools\/(resend\/|turnstile$|inbox$))/.test(url.pathname) && !req.headers['x-preview-file']) {
      service ||= signup(`http://${req.headers.host}`);
      service.then((s) => { server.mail = s.mail; server.env = s.env; return s.handle(req, res); }).catch((e) => { console.error(e.message); res.writeHead(500); res.end(e.message); });
      return;
    }
    let path; try { path = decodeURIComponent(url.pathname); } catch { path = '/404'; }
    // The size preview lives in tools/ and is only reachable here, never on the real site.
    if (path === '/tools/sizes') { res.writeHead(200, { 'Content-Type': TYPES['.html'] }); createReadStream(join(root, '..', 'tools', 'sizes.html')).pipe(res); return; }
    const to = (p) => { res.writeHead(307, { Location: p + url.search }); res.end(); };
    if (path === '/index.html' || path === '/index') return to('/');
    if (path.endsWith('.html')) return to(path.slice(0, -5));
    const inside = (p) => { const f = normalize(join(root, p)); return f.startsWith(root + sep) && existsSync(f) && statSync(f).isFile() ? f : null; };
    let file = path === '/' ? inside('index.html') : /\/_(headers|redirects)$/.test(path) ? null : inside(path) || inside(path + '.html');
    if (!file && path !== '/' && path.endsWith('/') && inside(path.slice(0, -1) + '.html')) return to(path.slice(0, -1));
    const status = file ? 200 : 404;
    file ||= inside('404.html');
    const head = { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=0, must-revalidate' };
    for (const r of readHeaders(readFileSync(join(root, '_headers'), 'utf8'))) {
      if (r.path.startsWith('/') && (r.path === path || (r.path.endsWith('*') && path.startsWith(r.path.slice(0, -1))))) r.set.forEach(([k, v]) => { head[k] = v; });
    }
    delete head['Strict-Transport-Security']; // The preview is plain http.
    // The real Turnstile key only works on the real site, so the preview uses Cloudflare's public test key.
    if (file.endsWith('index.html')) {
      const page = Buffer.from(readFileSync(file, 'utf8').replace(/data-sitekey="[^"]*"/, 'data-sitekey="1x00000000000000000000AA"'));
      res.writeHead(status, { ...head, 'Content-Length': page.length });
      return void res.end(req.method === 'HEAD' ? undefined : page);
    }
    const size = statSync(file).size; // Cloudflare sends whole files, never a part, so this does too.
    res.writeHead(status, { ...head, 'Content-Length': size });
    if (req.method === 'HEAD') res.end(); else createReadStream(file).pipe(res);
  });
  return new Promise((ok, no) => { server.once('error', no); server.listen(port, host, () => ok(server)); });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2]) || 8765;
  await serve(port);
  console.log(`boristsang.com preview: http://localhost:${port}`);
}
