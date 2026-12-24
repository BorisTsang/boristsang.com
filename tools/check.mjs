// Checks the site before a deploy. Needs Node 22 or newer and Google Chrome, nothing else.
//   node tools/check.mjs           files, the email sign-up, every screen size, reduced motion, no JavaScript, data saver, keyboard, accessibility (about 45 seconds)
//   node tools/check.mjs --files   only the file checks (a second)
//   node tools/check.mjs --links   also opens every outside link
//   node tools/check.mjs --launch  everything, and it fails while something below is still waiting for a yes
// The accessibility rules come from axe-core. It's fetched into a temporary folder each time, so nothing is installed here.
// A pass here is not a full review. Still look at the pages yourself, and try a real phone.
import { execFileSync } from 'node:child_process';
import { createHash, createHmac } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './browser.mjs';
import { serve } from './serve.mjs';
import { FILES, small } from './minify.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public'), args = process.argv.slice(2);
// Things on the site that someone still has to say yes to. When they do, delete the line here.
const WAITING = [
  ['data-sitekey="1x0000', 'The email form still has Cloudflare\'s public test key. Put the real Turnstile site key in public/index.html.'],
];
// Pages that only make sense after a click, so search engines skip them.
const HIDDEN = ['404.html', 'confirm.html', 'didnt-work.html', 'playbook.html', 'subscribed.html', 'unsubscribe.html', 'unsubscribed.html'];
// Things that must never be published, in any page, style or script.
const BANNED = [/_blob/, /data-planned/, /isn’t (connected|written) yet/, /lorem ipsum/i, /re_[A-Za-z0-9]{8}/, /whsec_/, /TODO/];
// Whoever keeps private words or reminders for this check can put them next to this folder, never in it.
try { const own = await import('../../check-private.mjs'); BANNED.push(...own.banned); WAITING.push(...own.waiting); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }
const problems = [], notes = [];
const bad = (what) => problems.push(what);
const files = readdirSync(root, { recursive: true }).filter((f) => statSync(join(root, f)).isFile() && !f.endsWith('.DS_Store') && f !== '.assetsignore');
const read = (f) => readFileSync(join(root, f), 'utf8');
const pages = files.filter((f) => f.endsWith('.html'));
for (const f of FILES) if (read(f) !== small(f)) bad(`${f} is out of date. Run node tools/minify.mjs`);
const local = (u) => { const p = decodeURI(u.split(/[?#]/)[0]); return p === '/' ? 'index.html' : files.includes(p.slice(1)) ? p.slice(1) : files.includes(p.slice(1) + '.html') ? p.slice(1) + '.html' : null; };

// ---- Files
const used = new Set([...pages, '_headers', 'robots.txt', 'sitemap.xml', 'favicon.ico', 'site.webmanifest']), outside = new Set();
const csp = read('_headers').match(/Content-Security-Policy: (.*)/)[1];
for (const f of files.filter((f) => /\.(css|js|txt|xml|webmanifest)$/.test(f))) for (const w of BANNED) if (w.test(read(f))) bad(`${f}: contains ${w}`);
let shared = null;
for (const f of pages) {
  const h = read(f), say = (t) => bad(`${f}: ${t}`), one = (re, name) => { const n = (h.match(re) || []).length; if (n !== 1) say(`${n} × ${name}, expected 1`); };
  one(/<h1[ >]/g, 'h1'); one(/<title>[^<]{5,65}<\/title>/g, 'title of 5 to 65 characters'); one(/<meta name="description" content="[^"]{15,170}"/g, 'description of 15 to 170 characters'); one(/<html lang="en">/g, 'language');
  if (HIDDEN.includes(f)) one(/<meta name="robots" content="noindex">/g, 'noindex'); else { one(/<link rel="canonical" href="https:\/\/boristsang\.com\/[a-z]*">/g, 'canonical address'); if (h.includes('noindex')) say('is hidden from search engines'); }
  if (/ style="| on[a-z]+="|javascript:/.test(h)) say('has inline styles or handlers, which the security policy blocks');
  for (const [, s] of h.matchAll(/<script>([\s\S]*?)<\/script>/g)) { const v = `'sha256-${createHash('sha256').update(s).digest('base64')}'`; if (!csp.includes(v)) say(`the script in <head> changed. Put ${v} in public/_headers`); }
  for (const [, s] of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) try { JSON.parse(s); } catch (e) { say('structured data is broken: ' + e.message); }
  for (const w of BANNED) if (w.test(h)) say(`contains ${w}`);
  // A srcset can list several files, each with its width.
  const links = [...h.matchAll(/ (href|src|srcset|data-land|data-port)="([^"]+)"/g)].flatMap(([, k, v]) => k === 'srcset' ? v.split(',').map((x) => x.trim().split(/\s+/)[0]) : [v]);
  for (const u of links) {
    if (/^https?:/.test(u)) { if (!u.startsWith('https://boristsang.com')) outside.add(u); if (u.startsWith('http:')) say('link without https: ' + u); continue; }
    if (u.startsWith('mailto:')) continue;
    const t = u.startsWith('#') ? f : local(u);
    if (!t) { say('missing file: ' + u); continue; }
    used.add(t);
    const id = u.split('#')[1]; if (id && !read(t).includes(`id="${id}"`)) say('no such section: ' + u);
  }
  for (const [, u] of h.matchAll(/https:\/\/boristsang\.com(\/[^"#]*)/g)) { const t = local(u); if (!t && u !== '/') say('missing file: ' + u); else used.add(t); }
  for (const [a] of h.matchAll(/<a [^>]*target="_blank"[^>]*>/g)) if (!a.includes('noopener')) say('new-tab link without noopener');
  for (const [i] of h.matchAll(/<img [^>]*>/g)) if (!/ alt="/.test(i)) say('image without alt: ' + i.slice(0, 80));
  const foot = h.slice(h.indexOf('<footer'), h.indexOf('</footer>')); if (shared === null) shared = foot; else if (foot !== shared) say('its footer is different from the other pages');
}
// The pictures in the confirmation email.
for (const [, u] of readFileSync(new URL('../worker/sender.js', import.meta.url), 'utf8').matchAll(/<img src="\$\{[^}]+\}([^"]+)"/g)) { const t = local(u); if (t) used.add(t); else bad(`the confirmation email: missing file ${u}`); }
for (const f of files.filter((x) => /\.(css|webmanifest)$/.test(x))) for (const [, u] of read(f).matchAll(/(?:url\("|"src": ")([^"]+)"/g)) { const t = local(u); if (t) used.add(t); else bad(`${f}: missing file ${u}`); }
// An IndexNow key file is named after the key inside it. Search engines read it, no page links to it.
const indexNow = (f) => /^[0-9a-f]{32}\.txt$/.test(f) && read(f).trim() === f.slice(0, -4);
for (const f of files) {
  if (!used.has(f) && !/LICENSE\.txt$/.test(f) && !indexNow(f)) bad(`${f} is published but nothing uses it`);
  if (/\.jpg$/.test(f) && readFileSync(join(root, f)).includes('Exif\0\0')) bad(`${f} still has camera data inside`);
}
for (const [, u] of read('sitemap.xml').matchAll(/<loc>https:\/\/boristsang\.com([^<]*)<\/loc>/g)) if (!local(u)) bad('sitemap lists a missing page: ' + u);
if (/whsec_|re_[A-Za-z0-9]{8}/.test(readFileSync(join(root, '..', 'wrangler.jsonc'), 'utf8'))) bad('wrangler.jsonc has a secret in it. Set it with "npx wrangler secret put" instead');
if (args.includes('--launch') && /"RESEND_SEGMENT": ""/.test(readFileSync(join(root, '..', 'wrangler.jsonc'), 'utf8'))) bad('RESEND_SEGMENT is empty in wrangler.jsonc, so every sign-up would fail');
notes.push(`${files.length} files, ${(files.reduce((n, f) => n + statSync(join(root, f)).size, 0) / 1e6).toFixed(1)} MB`);

// ---- Outside links
if (args.includes('--links') || args.includes('--launch')) await Promise.all([...outside].map(async (u) => {
  try { const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'Mozilla/5.0 (link check)' } }); notes.push(`${r.status} ${u}`); if (!r.ok && !u.includes('linkedin.com')) bad(`link answers ${r.status}: ${u}`); } catch (e) { bad(`link doesn't open: ${u} (${e.cause?.code || e.name})`); }
}));

// ---- Email sign-up: the real service against a pretend Resend
{
  const server = await serve(0), base = `http://127.0.0.1:${server.address().port}`; let ip = 0;
  const post = (path, form = {}, head = {}) => fetch(base + path, { method: 'POST', redirect: 'manual', body: typeof form === 'string' ? form : new URLSearchParams({ 'cf-turnstile-response': 'person', ...form }), headers: { Origin: base, 'X-Preview-IP': String(++ip), ...head } });
  const is = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad(`sign-up, ${what}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
  const to = (r) => [r.status, r.headers.get('location')], me = { email: 'Reader@example.com' };
  is('opening /confirm', (await fetch(base + '/confirm?code=x')).status, 200);
  const { mail, env } = server, rows = () => mail.db.prepare('SELECT email, sent, confirmed IS NOT NULL AS yes FROM subscribers').all().map((r) => Object.values(r)), code = () => /confirm\?code=([\w-]+)/.exec(mail.emails.at(-1).text)[1];
  is('first try', to(await post('/api/subscribe', me)), [303, '/#build']);
  is('saved, not confirmed', rows(), [['reader@example.com', 1, 0]]); is('not at Resend yet', mail.contacts.size, 0); is('emails sent', [mail.emails.length, mail.emails[0].to, mail.emails[0].from, mail.emails[0].reply_to], [1, 'reader@example.com', 'Boris <hello@mail.boristsang.com>', 'hello@boristsang.com']);
  is('opening the link does nothing', [(await fetch(`${base}/confirm?code=${code()}`)).status, rows()[0][2]], [200, 0]);
  for (let i = 0; i < 4; i++) is('same answer again', to(await post('/api/subscribe', { email: 'reader@example.com' })), [303, '/#build']);
  is('at most 3 emails to one address', mail.emails.length, 3);
  is('a wrong code', (await post('/confirm?code=nope')).status, 400); is('no code', (await post('/confirm')).status, 400);
  mail.down = true; is('confirming while Resend is down', [(await post('/confirm?code=' + code())).status, rows()[0][2]], [500, 0]); mail.down = false;
  is('confirming', to(await post('/confirm?code=' + code())), [303, '/subscribed']); is('confirming twice', to(await post('/confirm?code=' + code())), [303, '/subscribed']); is('on both lists', [rows()[0][2], [...mail.contacts], [...mail.segment]], [1, ['reader@example.com'], ['reader@example.com']]);
  await post('/api/subscribe', me); is('no email to someone already on the list', mail.emails.length, 3);
  mail.down = true; is('unsubscribing while Resend is down', [(await post('/api/unsubscribe', me)).status, rows().length], [500, 0]); mail.down = false; is('still at Resend, so they can try again', mail.contacts.size, 1);
  is('unsubscribing', to(await post('/api/unsubscribe', { email: 'reader@EXAMPLE.com ' })), [303, '/unsubscribed']); is('gone', [rows(), mail.contacts.size], [[], 0]);
  // Signing a stranger up and taking them off again doesn't reset their three emails.
  mail.reset(); for (let i = 0; i < 5; i++) { await post('/api/subscribe', me); await post('/api/unsubscribe', me); } is('still at most 3 emails', mail.emails.length, 3);
  mail.reset(); await post('/api/subscribe', me); const dead = code(); await post('/api/unsubscribe', me); is('the old link stops working', (await post('/confirm?code=' + dead)).status, 400);
  mail.contacts.add('reader@example.com'); await post('/api/subscribe', me); is('someone Resend already knows', [to(await post('/confirm?code=' + code())), [...mail.segment]], [[303, '/subscribed'], ['reader@example.com']]); mail.reset();
  is('unsubscribing a stranger looks the same', to(await post('/api/unsubscribe', { email: 'nobody@example.com' })), [303, '/unsubscribed']);
  for (const bad of ['', 'a', 'a@b', 'a b@c.de', 'a@b.c', 'a@b.de,c@d.ef', '<a@b.de>', 'a@b.de\r\nBcc: c@d.ef', 'x'.repeat(65) + '@b.de', 'a@' + 'b'.repeat(250) + '.de', "a@b.de'--;"]) is('bad address ' + JSON.stringify(bad.slice(0, 20)), (await post('/api/subscribe', { email: bad })).status, 400);
  for (const good of ["o'neil+news@mail.example.co.uk", 'boris@例え.jp', 'boris@xn--55qx5d.xn--j6w193g']) is('good address ' + good, (await post('/api/subscribe', { email: good })).status, 303);
  for (const c of ['bot', '', 'x'.repeat(2049)]) is('failed the bot check', (await post('/api/subscribe', { ...me, 'cf-turnstile-response': c })).status, 422); is('nothing saved for bots', rows().some((r) => r[0] === 'reader@example.com'), false);
  is('a bot', (await post('/api/subscribe', { ...me, extra: 'x' })).status, 400); is('a huge form', (await post('/api/subscribe', 'email=' + 'a'.repeat(5000))).status, 400);
  is('another site', (await post('/api/subscribe', me, { Origin: 'https://example.com' })).status, 403); is('another site, by browser label', (await post('/api/subscribe', me, { 'Sec-Fetch-Site': 'cross-site' })).status, 403); is('no origin', (await post('/api/subscribe', me, { Origin: '' })).status, 403);
  is('opening the form address', (await fetch(base + '/api/subscribe')).status, 405);
  const j = await post('/api/subscribe', me, { Accept: 'application/json' }); is('the script’s answer', [j.status, await j.json(), j.headers.get('cache-control')], [200, { ok: true }, 'no-store']);
  const many = []; for (let i = 0; i < 11; i++) many.push((await post('/api/unsubscribe', me, { 'X-Preview-IP': 'same' })).status); is('eleven tries in a minute', many, [...Array(10).fill(303), 429]);
  const six = []; for (let i = 0; i < 11; i++) six.push((await post('/api/unsubscribe', me, { 'X-Preview-IP': `2001:db8:1:2::${i + 1}` })).status); is('eleven tries from one IPv6 connection', six.at(-1), 429); is('its neighbour', (await post('/api/unsubscribe', me, { 'X-Preview-IP': '2001:db8:1:3::1' })).status, 303);
  mail.reset(); mail.down = true; is('Resend is down', (await post('/api/subscribe', me)).status, 500); mail.down = false; await post('/api/subscribe', me); is('a failed email doesn’t count', rows(), [['reader@example.com', 1, 0]]);
  for (const k of ['RESEND_API_KEY', 'RESEND_SEGMENT', 'RESEND_WEBHOOK_SECRET', 'TURNSTILE_SECRET_KEY']) { const was = env[k]; mail.reset(); env[k] = ''; const log = console.error; console.error = () => {}; is('missing ' + k, [(await post('/api/subscribe', me)).status, mail.emails.length], [500, 0]); if (k === 'TURNSTILE_SECRET_KEY') { env[k] = 'wrong'; is('a wrong Turnstile secret', (await post('/api/subscribe', me)).status, 500); } console.error = log; env[k] = was; }
  // Unsubscribing inside a newsletter: Resend tells the site, signed.
  mail.reset(); await post('/api/subscribe', me); await post('/confirm?code=' + code());
  const hook = (event, { key = 'preview', at = Math.floor(Date.now() / 1000) } = {}) => { const body = JSON.stringify(event); return fetch(base + '/api/left', { method: 'POST', body, headers: { 'svix-id': 'm1', 'svix-timestamp': String(at), 'svix-signature': 'v1,AAAA v1,' + createHmac('sha256', key).update(`m1.${at}.${body}`).digest('base64') } }); };
  const gone = { type: 'contact.updated', data: { email: 'Reader@example.com', unsubscribed: true } };
  is('a fake message', [(await hook(gone, { key: 'wrong' })).status, rows().length], [400, 1]); is('an old message', [(await hook(gone, { at: 1e9 })).status, rows().length], [400, 1]); is('no signature', (await fetch(base + '/api/left', { method: 'POST', body: '{}' })).status, 400);
  is('still subscribed', [(await hook({ ...gone, data: { ...gone.data, unsubscribed: false } })).status, rows().length], [204, 1]);
  const deleted = (when) => ({ type: 'contact.deleted', created_at: when, data: { email: 'reader@example.com' } });
  is('deleted by hand at Resend, before they signed up again', [(await hook(deleted('2020-01-01T00:00:00Z'))).status, rows().length], [204, 1]); is('deleted by hand at Resend', [(await hook(deleted(new Date(Date.now() + 1000).toISOString()))).status, rows().length], [204, 0]);
  mail.reset(); await post('/api/subscribe', me); await post('/confirm?code=' + code());
  is('left from a newsletter', [(await hook(gone)).status, rows().length, mail.contacts.size], [204, 0, 0]);
  // Nobody confirmed: deleted by the daily clean-up.
  await post('/api/subscribe', me); await post('/api/subscribe', { email: 'new@example.com' }); mail.db.exec("UPDATE subscribers SET joined = '2020-01-01T00:00:00.000Z' WHERE email = 'reader@example.com'");
  await (await import('../worker/index.js')).default.scheduled({}, env); is('daily clean-up', rows(), [['new@example.com', 1, 0]]);
  server.closeAllConnections(); server.close();
}

// ---- Browser
if (!args.includes('--files')) {
  const server = await serve(0), base = `http://127.0.0.1:${server.address().port}`, tmp = mkdtempSync(join(tmpdir(), 'axe-'));
  execFileSync('npm', ['pack', 'axe-core@4', '--silent'], { cwd: tmp }); execFileSync('tar', ['xzf', readdirSync(tmp).find((f) => f.endsWith('.tgz'))], { cwd: tmp });
  const axe = readFileSync(join(tmp, 'package', 'axe.min.js'), 'utf8'); rmSync(tmp, { recursive: true });
  const paths = ['/', ...pages.filter((f) => f !== 'index.html').map((f) => '/' + f.slice(0, -5))];
  const errs = (p, where) => p.errors.splice(0).forEach((e) => bad(`${where}: ${e.slice(0, 200)}`));
  const away = (p, where) => p.requests.filter((u) => /^https?:/.test(u) && !u.startsWith(base)).forEach((u) => bad(`${where}: asked another server for ${u}`));
  const reveal = `document.querySelectorAll('.slide').forEach((s) => s.classList.add('in')); document.getAnimations().forEach((a) => { try { a.finish(); } catch {} }); 1`;
  const runAxe = async (p, where) => {
    await p.eval(axe + ';1');
    const v = await p.eval(`axe.run(document, { runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] }).then((r) => r.violations.map((x) => x.id + ': ' + x.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')))`);
    v.forEach((x) => bad(`${where}: accessibility, ${x}`));
  };
  const jobs = [
    async (b) => { // every size
      const p = await b.page();
      for (const path of paths) {
        await p.goto(base + path);
        for (const [w, h] of [[320, 568], [344, 882], [360, 740], [390, 844], [430, 932], [568, 320], [600, 960], [673, 841], [720, 748], [768, 1024], [800, 800], [844, 390], [932, 430], [1024, 768], [1024, 1366], [1100, 700], [1180, 820], [1280, 720], [1440, 900], [1920, 1080], [2560, 1080], [2560, 1440], [3440, 1440], [3840, 2160], [5120, 1440], [683, 325], [800, 280], [360, 225], [320, 256]]) {
          await p.size(w, h); await p.wait(60);
          const look = () => p.eval(`(() => { const W = document.documentElement.clientWidth, out = []; if (document.documentElement.scrollWidth > W + 1) out.push('scrolls sideways');
            document.querySelectorAll('main :is(h1,h2,p,a,button,li,blockquote),.foot :is(a,p,small,button)').forEach((e) => { if (e.closest('.vh,.deck,.film-frame') || !e.offsetParent) return; const g = document.createRange(); g.selectNodeContents(e); const b = (e.querySelector('.vh') ? e : g).getBoundingClientRect(); if (b.width && (b.left < -1 || b.right > W + 1)) out.push('off the edge: ' + e.textContent.trim().slice(0, 30)); });
            scrollTo(0, 0); const box = (s) => [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect()).filter((b) => b.width), hit = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
            if (box('.im,.name,.tagline,.cta-pill').some((a) => box('.logo,.nav,.motion').some((b) => hit(a, b)))) out.push('the header or pause button covers the hero text');
            return out; })()`);
          let r = await look(); if (r.length) { await p.wait(600); r = await look(); } // A busy computer can be slow to lay out a new size. Real faults are still there the second time.
          r.forEach((x) => bad(`${path} at ${w}×${h}: ${x}`));
        }
        errs(p, path); away(p, path);
      }
    },
    async (b) => { // accessibility, desktop
      for (const path of paths) { const p = await b.page({ width: 1440, height: 900 }); await p.goto(base + path); await p.wait(300); await p.eval(reveal); await p.wait(700); await runAxe(p, path + ' desktop'); await p.close(); }
    },
    async (b) => { // accessibility, phone, and the menu
      for (const path of paths) { const p = await b.page({ width: 390, height: 844, mobile: true }); await p.goto(base + path); await p.wait(300); await p.eval(reveal); await p.wait(700); await runAxe(p, path + ' phone'); errs(p, path + ' phone'); await p.close(); }
      const p = await b.page({ width: 390, height: 844 }); await p.goto(base + '/'); await p.eval(`document.querySelector('.menu-btn').click(); 1`); await p.wait(700); await runAxe(p, 'menu open');
      const open = await p.eval(`[document.querySelector('.menu-btn').getAttribute('aria-expanded'), document.querySelector('main').inert].join()`); if (open !== 'true,true') bad('menu: did not open properly ' + open);
      await p.key('Escape'); const shut = await p.eval(`[document.querySelector('.menu').inert, document.querySelector('main').inert, document.activeElement.className].join()`); if (shut !== 'true,false,menu-btn') bad('menu: Escape did not close it cleanly ' + shut);
    },
    async (b) => { // special modes and keyboard
      let p = await b.page({ reduce: true }); await p.goto(base + '/'); await p.wait(900);
      if (p.requests.some((u) => u.endsWith('.mp4'))) bad('reduced motion: the video was downloaded');
      const still = await p.eval(`[document.querySelectorAll('.film-frame').length, document.querySelectorAll('.film-frame .deck[role=img]').length, document.querySelector('.motion').hidden].join()`); if (still !== '4,1,true') bad('reduced motion: expected 4 still frames, 1 description, no pause button, got ' + still);
      errs(p, 'reduced motion'); await p.eval(reveal); await runAxe(p, 'reduced motion'); await p.close();
      p = await b.page({ saveData: true }); await p.goto(base + '/'); await p.wait(900); if (p.requests.some((u) => u.endsWith('.mp4'))) bad('data saver: the video was downloaded'); await p.close();
      p = await b.page(); await p.goto(base + '/'); await p.wait(1500); if (!p.requests.some((u) => u.endsWith('hero-landscape.mp4'))) bad('the hero video never started loading'); await p.close();
      // The bot check: nothing is asked for until someone uses the form, then only Cloudflare is, and the sign-up goes through.
      p = await b.page({ width: 1440, height: 900 }); await p.goto(base + '/#build'); await p.wait(900); away(p, 'before using the email form');
      await p.eval(`document.querySelector('.sub [type=email]').focus()`); await p.send('Input.insertText', { text: 'browser@example.com' }); await p.key('Enter');
      let said = ''; for (let i = 0; i < 40 && !/inbox|didn/.test(said); i++) { await p.wait(250); said = await p.eval(`document.querySelector('.sub-status').textContent`); }
      if (!said.startsWith('Almost there.')) bad('email form in a browser: it said “' + said + '”');
      p.requests.filter((u) => /^https?:/.test(u) && !u.startsWith(base) && !u.startsWith('https://challenges.cloudflare.com/')).forEach((u) => bad('email form: asked another server for ' + u)); errs(p, 'email form'); await p.close();
      p = await b.page(); await p.goto(base + '/'); await p.wait(600);
      const first = []; for (let i = 0; i < 3; i++) { await p.key('Tab'); first.push(await p.eval(`document.activeElement.className + (getComputedStyle(document.activeElement).outlineStyle === 'none' ? ' NO RING' : '')`)); }
      if (!first[0].startsWith('skip') || first.some((x) => x.includes('NO RING'))) bad('keyboard: first stops are ' + first.join(', ')); await p.close();
      for (const path of paths) { p = await b.page({ js: false }); await p.goto(base + path); await p.wait(1500);
        (await p.eval(`[...document.querySelectorAll('main :is(p,h1,h2,li,a,button,input)')].filter((e) => !e.closest('[hidden],.vh,.sub-one,.sub:not(.leave) :is(.sub-row,.sub-legal,.sub-status)') && !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((e) => (e.textContent.trim() || e.name || e.className).slice(0, 40))`)).forEach((x) => bad(`${path} without JavaScript: hidden text ${x}`));
        await p.close(); }
      // Phones get one short line in place of the sign-up list. Without JavaScript the form is gone, so the YouTube link has to be there.
      for (const [js, want] of [[true, 'true,false,false,false'], [false, 'true,false,false,true']]) {
        p = await b.page({ js, width: 390, height: 844, mobile: true }); await p.goto(base + '/'); await p.wait(900);
        const got = await p.eval(`['.sub-one', '.sub-get', '.lc .s-after', '.f-alt'].map((c) => document.querySelector(c).checkVisibility()).join()`);
        if (got !== want) bad(`phone sign-up ${js ? 'with' : 'without'} JavaScript: expected ${want}, got ${got}`); await p.close(); }
      // The end of the card story: scroll through it and make sure nothing crashes and all five cards end up flat and face up.
      for (const [width, height] of [[390, 844], [1440, 900]]) {
        p = await b.page({ width, height, mobile: width < 900 }); await p.goto(base + '/'); await p.wait(900);
        for (const k of [0.8, 0.85, 0.9, 0.95, 1]) { await p.eval(`(() => { const f = document.querySelector('.film'), a = f.getBoundingClientRect().top + scrollY; scrollTo({ top: a + (f.offsetHeight - innerHeight) * ${k}, behavior: 'instant' }); })()`); await p.wait(400); }
        await p.wait(500);
        const flat = await p.eval(`[...document.querySelectorAll('.film .pc')].filter((c) => !c.classList.contains('back') && Math.abs(Math.cos(parseFloat(c.style.transform.match(/rotateY\\(([^d]+)/)[1]) * Math.PI / 180)) > 0.999).length`);
        if (flat !== 5) bad(`card story at ${width}px: ${flat} of 5 cards landed flat and face up`); p.errors.forEach((e) => bad(`card story at ${width}px: ${e}`)); await p.close(); }
    },
  ];
  await Promise.all(jobs.map(async (job, i) => { const b = await launch(); try { await job(b); } catch (e) { bad(`check ${i + 1} stopped: ${e.message}`); } finally { await b.close(); } }));
  server.closeAllConnections(); server.close();
}

notes.forEach((n) => console.log('  ' + n));
const waiting = WAITING.filter(([text]) => pages.some((f) => read(f).includes(text)));
if (waiting.length) { console.log('\nWaiting before launch:'); waiting.forEach(([, why]) => console.log('… ' + why)); if (args.includes('--launch')) process.exitCode = 1; }
if (problems.length) { console.log(`\n${problems.length} problem${problems.length > 1 ? 's' : ''}:`); [...new Set(problems)].forEach((p) => console.log('✗ ' + p)); process.exitCode = 1; } else console.log('✓ All checks passed');
