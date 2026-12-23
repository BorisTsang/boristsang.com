// Is this a person? Cloudflare Turnstile gives the page a one-time code, and this asks Cloudflare if the code is real.
// TURNSTILE_SECRET_KEY is a Cloudflare secret, never in a file. The matching site key is public, in the form in public/index.html.
export async function isHuman(env, code, ip) {
  if (!env.TURNSTILE_SECRET_KEY) throw Object.assign(new Error(), { name: 'TURNSTILE_SECRET_KEY is missing' });
  if (!code || code.length > 2048) return false;
  // TURNSTILE_URL is only set in the local preview.
  const r = await fetch(env.TURNSTILE_URL || 'https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: code, ...(ip && { remoteip: ip }) }) });
  if (!r.ok) throw Object.assign(new Error(), { name: 'Turnstile', status: r.status });
  const { success, 'error-codes': why = [] } = await r.json();
  // A wrong secret is my mistake, not the visitor's.
  if (why.some((w) => w.includes('input-secret'))) throw Object.assign(new Error(), { name: 'Turnstile rejected TURNSTILE_SECRET_KEY' });
  return success === true;
}
