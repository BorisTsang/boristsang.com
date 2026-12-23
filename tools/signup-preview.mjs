// Runs the real sign-up service (worker/) on this computer, with stand-ins for the three things it needs from outside:
// a database that lives in memory, a pretend Resend that keeps emails instead of sending them (read them at /tools/inbox),
// and a pretend Turnstile that says yes to any code except "bot".
import worker from '../worker/index.js';

export async function signup(origin) {
  let DatabaseSync;
  try { ({ DatabaseSync } = await import('node:sqlite')); } catch { throw new Error('The sign-up preview needs Node 22.13 or newer.'); }
  const db = new DatabaseSync(':memory:'), emails = [], contacts = new Set(), segment = new Set(), calls = {};
  const mail = { emails, contacts, segment, db, down: false, reset() { emails.length = 0; contacts.clear(); segment.clear(); for (const k in calls) delete calls[k]; db.exec('DROP TABLE IF EXISTS subscribers'); } };
  const env = {
    DB: { prepare: (text) => { const q = (v) => ({ run: async () => { db.prepare(text).run(...v); }, first: async () => db.prepare(text).get(...v) ?? null }); return { ...q([]), bind: (...v) => q(v) }; } },
    LIMIT: { limit: async ({ key }) => { const now = Date.now(); calls[key] = (calls[key] || []).filter((t) => now - t < 60000); return { success: calls[key].push(now) <= 10 }; } },
    ASSETS: { fetch: (req) => fetch(req.url, { headers: { 'X-Preview-File': '1' }, redirect: 'manual' }) },
    RESEND_URL: origin + '/tools/resend', RESEND_API_KEY: 'preview', RESEND_SEGMENT: 'preview', RESEND_WEBHOOK_SECRET: 'whsec_cHJldmlldw==',
    TURNSTILE_URL: origin + '/tools/turnstile', TURNSTILE_SECRET_KEY: 'preview',
  };
  // The pretend Resend.
  const resend = (req, body) => {
    if (mail.down) return 500;
    const [, kind, id, part] = req.url.slice('/tools/resend'.length).split('/'), email = decodeURIComponent(id || '');
    if (part === 'segments') { if (!contacts.has(email)) return 404; segment.add(email); return 200; }
    if (req.method === 'PATCH') return contacts.has(email) ? 200 : 404;
    if (req.method === 'POST' && kind === 'emails') emails.push(JSON.parse(body));
    if (req.method === 'POST' && kind === 'contacts') { const e = JSON.parse(body).email; if (contacts.has(e)) return 409; contacts.add(e); }
    if (req.method === 'DELETE' && kind === 'contacts') { segment.delete(email); return contacts.delete(email) ? 200 : 404; }
    return 200;
  };
  return { mail, env, async handle(req, res) {
    const parts = []; for await (const c of req) parts.push(c);
    const body = Buffer.concat(parts);
    if (req.url.startsWith('/tools/resend/')) { res.writeHead(resend(req, body), { 'Content-Type': 'application/json' }); return res.end('{}'); }
    if (req.url === '/tools/turnstile') { const f = new URLSearchParams(String(body)), key = f.get('secret') === 'preview', ok = key && f.get('response') !== 'bot'; res.writeHead(mail.down ? 500 : 200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ success: ok, 'error-codes': ok ? [] : [key ? 'invalid-input-response' : 'invalid-input-secret'] })); }
    if (req.url === '/tools/inbox') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(emails.at(-1)?.html || '<p>No emails yet. Sign up on the site first.'); }
    const r = await worker.fetch(new Request(origin + req.url, { method: req.method, headers: { ...req.headers, 'CF-Connecting-IP': req.headers['x-preview-ip'] || 'preview' }, body: body.length ? body : undefined }), env, { waitUntil() {} });
    res.writeHead(r.status, Object.fromEntries([...r.headers].filter(([k]) => !/^(content-length|connection|transfer-encoding|keep-alive|strict-transport-security)$/.test(k))));
    res.end(Buffer.from(await r.arrayBuffer()));
  } };
}
