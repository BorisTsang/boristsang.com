// The email sign-up for boristsang.com. It only runs for /api/* and /confirm. Every other page is a plain file.
//   1. /api/subscribe checks they're a person, saves the address as "not confirmed" and emails a link.
//   2. /confirm (the link) shows a button. Pressing it puts them on the list. Mail scanners open links, so opening it does nothing.
//   3. /api/unsubscribe, or the link in a newsletter, deletes them here and at the email service.
// list.js keeps the addresses, sender.js sends the emails and human.js keeps bots out, so each can be swapped alone. Never log an address here.
import * as list from './list.js';
import * as sender from './sender.js';
import { isHuman } from './human.js';

const EMAIL = /^[^\s@,;:<>()[\]\\"]{1,64}@[^\s@,;:<>()[\]\\"]+\.(?:xn--[a-z0-9-]+|[^\s@,;:<>()[\]\\".\d]{2,})$/;

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), path = url.pathname;
    try {
      if (path === '/confirm' && (req.method === 'GET' || req.method === 'HEAD')) return env.ASSETS.fetch(req);
      const step = { '/api/subscribe': subscribe, '/api/unsubscribe': unsubscribe, '/confirm': confirm, '/api/left': left }[path];
      if (!step) return answer(req, env, 404);
      if (req.method !== 'POST') return answer(req, env, 405);
      if (step === left) return new Response(null, { status: await left(req, env), headers: SAFE });

      if (!sameSite(req, url)) return answer(req, env, 403);
      if (!(await env.LIMIT.limit({ key: network(req.headers.get('CF-Connecting-IP') || 'none') })).success) return answer(req, env, 429);
      const work = step(await fields(req), env, url, req);
      ctx.waitUntil(work.catch(() => {})); // Finishes even if they close the tab half way.
      const done = await work;
      return typeof done === 'string' ? answer(req, env, 200, done) : answer(req, env, done || 400);
    } catch (e) {
      console.error('Email list:', path, e?.name, e?.status || ''); // No message: it could contain an address.
      return answer(req, env, 500);
    }
  },
  // Runs once a day. An address nobody confirmed is deleted within a week.
  async scheduled(event, env) { await list.tidy(env); },
};

// Each step returns the page to show next, nothing if the form was wrong, or another error number.
async function subscribe(form, env, url, req) {
  const email = address(form);
  if (!email) return;
  sender.check(env);
  if (!(await isHuman(env, form.get('cf-turnstile-response'), req.headers.get('CF-Connecting-IP')))) return 422;
  // The page says the same thing whether or not the address is already here. If the email can't go out, it says so.
  const code = await list.start(env, email);
  if (code) try { await sender.askToConfirm(env, email, `${url.origin}/confirm?code=${code}`); } catch (e) { await list.undo(env, email); throw e; }
  return '/#build';
}
async function confirm(form, env, url) {
  const person = await list.find(env, url.searchParams.get('code') || '');
  if (!person) return;
  if (!person.confirmed) { await sender.add(env, person.email); if (!(await list.confirm(env, url.searchParams.get('code')))) { await sender.remove(env, person.email); return; } }
  return '/subscribed';
}
async function unsubscribe(form, env) {
  const email = address(form);
  if (!email) return;
  await list.remove(env, email);
  await sender.remove(env, email); // If this fails they see an error, and trying again works.
  return '/unsubscribed';
}
// The email service calls this when someone unsubscribes from inside a newsletter.
async function left(req, env) {
  const news = await sender.whoLeft(env, req);
  if (!news) return 400;
  const email = news.email?.toLowerCase();
  if (news.deleted) await list.forget(env, email, new Date(news.deleted).toISOString());
  else if (email) { await list.remove(env, email); await sender.remove(env, email); }
  return 204;
}

// Always lowercase, so Ben@ and ben@ are the same person here and at the email service, or unsubscribing could miss one.
// People can't see the "extra" box, so only a bot fills it in.
const address = (form) => { const e = (form?.get('email') || '').trim().toLowerCase(); return form && !form.get('extra') && e.length <= 254 && EMAIL.test(e) ? e : null; };

// The part of an IPv6 address that belongs to one connection. The rest can change with every visit.
function network(ip) {
  if (!ip.includes(':')) return ip;
  const [a, b = ''] = ip.split('::').map((x) => x.split(':').filter(Boolean));
  return [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b].slice(0, 4).join(':');
}

function sameSite(req, url) {
  const from = req.headers.get('Sec-Fetch-Site');
  return from ? from === 'same-origin' : req.headers.get('Origin') === url.origin;
}

// Reads a small form: an email address and a Turnstile code of up to 2 KB.
async function fields(req) {
  const parts = []; let size = 0;
  for await (const part of req.body || []) { size += part.length; if (size > 4096) return null; parts.push(part); }
  return new URLSearchParams(await new Blob(parts).text());
}

// The sign-up script asks for JSON. Everyone else, with or without JavaScript, gets a page.
async function answer(req, env, status, page) {
  const head = { ...SAFE, ...(status === 429 && { 'Retry-After': '60' }), ...(status === 405 && { Allow: 'POST' }) };
  if ((req.headers.get('Accept') || '').includes('application/json')) return Response.json({ ok: status === 200 }, { status, headers: head });
  if (page) return new Response(null, { status: 303, headers: { ...head, Location: page } });
  const oops = await env.ASSETS.fetch(new Request(new URL('/didnt-work', req.url))), all = new Headers(oops.headers);
  Object.entries(head).forEach(([k, v]) => all.set(k, v));
  return new Response(req.method === 'HEAD' ? null : oops.body, { status, headers: all });
}
// public/_headers only covers files, so answers from here get their own.
const SAFE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'Strict-Transport-Security': 'max-age=31536000' };
