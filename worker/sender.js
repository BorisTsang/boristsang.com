// Everything about the email service, which is Resend. To switch to useSend or another one, replace this file only.
// Boris writes and sends newsletters in Resend itself, to the segment confirmed people are added to.
// Send newsletters from the same address, with the same reply-to.
// Settings: RESEND_SEGMENT in wrangler.jsonc. RESEND_API_KEY and RESEND_WEBHOOK_SECRET are Cloudflare secrets, never in a file.
// mail.boristsang.com only sends. Replies go to the address that has an inbox.
const FROM = 'Boris <hello@mail.boristsang.com>', REPLY_TO = 'hello@boristsang.com';

// Stops a sign-up before anything is saved if the service isn't set up yet.
export function check(env) { for (const k of ['RESEND_API_KEY', 'RESEND_SEGMENT', 'RESEND_WEBHOOK_SECRET']) if (!env[k]) throw Object.assign(new Error(k + ' is missing'), { name: k + ' is missing' }); }

// RESEND_URL is only set in the local preview, so nothing real is sent from there.
async function ask(env, method, path, body, fine = []) {
  check(env);
  const r = await fetch((env.RESEND_URL || 'https://api.resend.com') + path, { method, body: body && JSON.stringify(body), headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'User-Agent': 'boristsang.com/1.0' } });
  if (!r.ok && !fine.includes(r.status)) throw Object.assign(new Error('Resend'), { name: 'Resend', status: r.status });
  return r;
}
const contact = (email) => '/contacts/' + encodeURIComponent(email);

export async function add(env, email) {
  // Three steps, so someone Resend already knows ends up in the same place as someone new. If the first really failed, the second says so.
  await ask(env, 'POST', '/contacts', { email, unsubscribed: false }, [400, 409, 422]);
  await ask(env, 'PATCH', contact(email), { unsubscribed: false });
  await ask(env, 'POST', `${contact(email)}/segments/${env.RESEND_SEGMENT}`, undefined, [409]);
}
export const remove = (env, email) => ask(env, 'DELETE', contact(email), undefined, [404]);

// The photo is a real one of Boris and the same file for everyone, so loading it says nothing about who opened the email. The words work without it.
// It comes from the site the link points to, so it also shows on a test address.
export const askToConfirm = (env, to, link) => ask(env, 'POST', '/emails', {
  from: FROM, reply_to: REPLY_TO, to, subject: 'Confirm your email for boristsang.com',
  text: `Hey, it’s Boris.\n\nYou’re one step away from the playbook behind my site, and my new builds by email. Open this link and press the button:\n\n${link}\n\nKeep this email, because the same button gets you back to the playbook. After that, I only email when a new video is out, and you can unsubscribe any time.\n\nDidn’t sign up on boristsang.com? Ignore this. You won’t be added to the list, and your address will be gone within 40 days.\n\nBoris\nhttps://boristsang.com`,
  html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>Confirm your email</title></head><body style="margin:0;background:#fffaf1">
<div style="display:none;max-height:0;overflow:hidden">One step left, then I’ll email you when a new video is out.</div>
<div style="max-width:520px;margin:0 auto;padding:32px 20px 40px;font:17px/1.55 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#102b22">
<img src="${new URL(link).origin}/media/email-boris.jpg" width="520" alt="Boris on a park bench" style="display:block;width:100%;height:auto;border:0;border-radius:16px;background:#dfe8dc;color:#102b22;font-size:14px">
<h1 style="margin:28px 0 12px;font-size:28px;line-height:1.2;letter-spacing:-.02em">Hey, it’s Boris.</h1>
<p style="margin:0 0 24px">You’re one step away from the playbook behind my site, and my new builds by email. Press this button, then the one on the page it opens.</p>
<p style="margin:0 0 24px"><a href="${link}" style="display:block;padding:18px 26px;border-radius:999px;background:#102b22;color:#fffaf1;font-size:18px;font-weight:600;line-height:1.2;text-align:center;text-decoration:none">Confirm my email</a></p>
<p style="margin:0 0 28px">Keep this email, because the same button gets you back to the playbook. After that, I only email when a new video is out, and you can unsubscribe any time.</p>
<div style="border-top:1px solid #d8d9cf;padding-top:20px;font-size:14px;color:#45584f">
<p style="margin:0 0 12px">Button not working? Copy this into your browser:<br><a href="${link}" style="color:#102b22;word-break:break-all">${link}</a></p>
<p style="margin:0 0 12px">Didn’t sign up on boristsang.com? Ignore this. You won’t be added to the list, and your address will be gone within 40 days.</p>
<p style="margin:0">Boris Tsang · <a href="https://boristsang.com" style="color:#102b22">boristsang.com</a></p>
</div></div></body></html>`,
});

// Checks a message really came from Resend, then says who unsubscribed. Returns null for a fake, and {} for news that doesn't matter here.
// The signature rules: https://docs.svix.com/receiving/verifying-payloads/how-manual
export async function whoLeft(env, req) {
  check(env);
  const body = await req.text(), h = (n) => req.headers.get('svix-' + n) || '';
  if (!(Math.abs(Date.now() / 1000 - Number(h('timestamp'))) < 300)) return null;
  const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', bytes(env.RESEND_WEBHOOK_SECRET.replace(/^whsec_/, '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const signed = new TextEncoder().encode(`${h('id')}.${h('timestamp')}.${body}`);
  for (const s of h('signature').split(' ')) {
    if (!/^v1,[A-Za-z0-9+/]+=*$/.test(s) || !(await crypto.subtle.verify('HMAC', key, bytes(s.slice(3)), signed))) continue;
    const { type, data, created_at: at } = JSON.parse(body);
    if (type === 'contact.deleted') return Date.parse(at) ? { email: data.email, deleted: at } : {};
    return type === 'contact.updated' && data.unsubscribed === true ? { email: data.email } : {};
  }
  return null;
}
