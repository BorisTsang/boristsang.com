// Where the addresses are kept: a small database next to the site. To move the list somewhere else, replace this file only.
// Each person has an email address, a private code for their link, when they signed up, how many confirmation emails went out, and when they confirmed.
const TABLE = 'CREATE TABLE IF NOT EXISTS subscribers (email TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, joined TEXT NOT NULL, sent INTEGER NOT NULL, confirmed TEXT)';
const MAX_EMAILS = 3, KEEP_DAYS = 6; // tidy() runs daily, so 6 days means gone within 7, which is what the privacy page promises.

async function sql(env, text, ...values) {
  await env.DB.prepare(TABLE).run();
  return env.DB.prepare(text).bind(...values).first();
}
const now = () => new Date().toISOString();

// Returns the code to email, or null if they're already confirmed or have had enough emails.
export const start = async (env, email) => (await sql(env, 'INSERT INTO subscribers (email, code, joined, sent) VALUES (?, ?, ?, 1) ON CONFLICT (email) DO UPDATE SET sent = sent + 1, joined = excluded.joined WHERE confirmed IS NULL AND sent < ? RETURNING code', email, crypto.randomUUID(), now(), MAX_EMAILS))?.code || null;
// The email didn't go out, so it doesn't count.
export const undo = (env, email) => sql(env, 'UPDATE subscribers SET sent = sent - 1 WHERE email = ?', email);
export const find = (env, code) => sql(env, 'SELECT email, confirmed FROM subscribers WHERE code = ?', code);
// Returns nothing if they left while this was running.
export const confirm = (env, code) => sql(env, 'UPDATE subscribers SET confirmed = ? WHERE code = ? RETURNING email', now(), code);
// Someone who never confirmed stays until the daily clean-up, with a dead link. Otherwise leaving would reset their three emails,
// and anyone could keep mailing a stranger by signing them up and taking them off again.
export async function remove(env, email) {
  await sql(env, 'DELETE FROM subscribers WHERE email = ? AND confirmed IS NOT NULL', email);
  await sql(env, 'UPDATE subscribers SET code = ? WHERE email = ?', crypto.randomUUID(), email);
}
// Deleted by hand at the email service. If they signed up again after that, they stay.
export const forget = (env, email, at) => sql(env, 'DELETE FROM subscribers WHERE email = ? AND confirmed < ?', email, at);
export const tidy = (env) => sql(env, 'DELETE FROM subscribers WHERE confirmed IS NULL AND joined < ?', new Date(Date.now() - KEEP_DAYS * 864e5).toISOString());
