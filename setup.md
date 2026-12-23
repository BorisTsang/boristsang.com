# Setup and deployment

Everything needed to put the site online, in order. This is the only place the setup steps are written down. `launch-checklist.md` covers what to check before and after.

**Nothing here has been done yet, and each part needs a clear yes from Ben or Boris first:** creating the database, the Resend account or its settings, the Turnstile widget, adding keys, changing DNS, and deploying.

Already in place, checked with public DNS lookups on 23 December 2026: Resend's sending records for `mail.boristsang.com` (its signing key, and the sender records under `send.mail`), and Cloudflare Email Routing's MX records on `boristsang.com`.

## At a glance

| What | Value |
|---|---|
| Kind of project | One Cloudflare Worker that serves the files in `public/` and runs the email sign-up in `worker/`. Not a Pages project |
| Framework | None. Plain HTML, CSS and JavaScript |
| Folder to deploy from | `Websites/boristsang.com/` |
| Build command | None. There is nothing to build or install |
| Output directory | `public/`, already set in `wrangler.jsonc` |
| Deploy command | `npx wrangler deploy` |
| Go back a version | `npx wrangler rollback` |
| Needs | Node 22.19 or newer |

### Secrets

Type each one in with `npx wrangler secret put NAME`. Never put them in a file, a message or a chat.

| Name | What it is |
|---|---|
| `RESEND_API_KEY` | A Resend API key with **full access**. A sending-only key won't work, because the site also adds people to the list and removes them |
| `RESEND_WEBHOOK_SECRET` | The signing secret of the Resend webhook below. It starts with `whsec_` |
| `TURNSTILE_SECRET_KEY` | The secret key of the Turnstile widget |

### Settings that aren't secret

| Name | Where it goes |
|---|---|
| `RESEND_SEGMENT` | The id of the Newsletter segment in Resend. In `wrangler.jsonc`, under `vars` |
| Turnstile site key | In `data-sitekey` on the email form in `public/index.html`. It replaces Cloudflare's public test key |

### Bindings, all in `wrangler.jsonc` already

| Name | What it is |
|---|---|
| `ASSETS` | The files in `public/` |
| `DB` | A D1 database called `boristsang-list`. The first deploy creates it, and the table makes itself |
| `LIMIT` | Rate limiting: 10 tries a minute from one connection |
| Daily job | `17 3 * * *`, which deletes addresses nobody confirmed |

## Steps

### 1. Resend

- [ ] The domain **mail.boristsang.com** shows as verified. Don't touch the MX records on `boristsang.com` itself, because Email Routing uses them to receive mail.
- [ ] Open tracking and click tracking are both **off** for that domain. The privacy policy says there's none.
- [ ] Make a segment called **Newsletter**. Put its id in `RESEND_SEGMENT` in `wrangler.jsonc`.
- [ ] Make an API key with **full access**. Keep it for step 4.

The code already sends from `Boris <hello@mail.boristsang.com>` with replies going to `hello@boristsang.com`. The mail address can't receive anything, so newsletters need the same reply-to. Send newsletters from Resend, not with Cloudflare's own Email Sending.

### 2. Turnstile

- [ ] In Cloudflare, add a widget. Hostnames: `boristsang.com` and the `workers.dev` test address. Mode: **Managed**. Pre-clearance: **off**, because it would set a cookie.
- [ ] Put its site key in `public/index.html`. Keep the secret key for step 4.

### 3. First deploy, to a test address

- [ ] Run `node tools/check.mjs`. It must say all checks passed.
- [ ] Leave the `"routes"` line in `wrangler.jsonc` switched off. Run `npx wrangler deploy` and sign in to the Cloudflare account that owns the domain. This puts the site on an address ending in `workers.dev`, which search engines are told to ignore, creates the database, and writes its id into `wrangler.jsonc`. Keep that id. (That is how [Cloudflare's docs](https://developers.cloudflare.com/workers/wrangler/configuration/) describe it. It hasn't been tried here.)
- [ ] If it doesn't create the database, run `npx wrangler d1 create boristsang-list`, add the id it prints as `"database_id"` next to `"database_name"` in `wrangler.jsonc`, and deploy again. Don't deploy from the Cloudflare dashboard or from GitHub the first time, because the id wouldn't be saved in the file.

### 4. Secrets

- [ ] Run `npx wrangler secret put` for `RESEND_API_KEY` and `TURNSTILE_SECRET_KEY`.
- [ ] In Resend, add a webhook to `https://boristsang.com/api/left`. Tick only **`contact.updated`** and **`contact.deleted`**. Run `npx wrangler secret put RESEND_WEBHOOK_SECRET` and paste its signing secret.

The form shows a clear error and saves nothing until all three secrets and the segment are set. The webhook only starts working once the site is on the real domain.

### 5. Test on the test address

- [ ] Open it on a real iPhone and a real Android phone. The hero must move. Scroll the whole site. On the iPhone, look at the bottom edge of the card story, because the simulator cut the cards off in a straight line above Safari's address bar.
- [ ] Sign up with your own address. Check the photo of Boris shows in the email, ideally in Gmail, Apple Mail and Outlook. Confirm it, check you're in the Newsletter segment in Resend, unsubscribe, and check you're gone.
- [ ] Do that a second time with the same address. Resend's exact answers for people it already knows haven't been tested against the real service.

### 6. Cloudflare settings for boristsang.com

The privacy policy says there's no tracking, so these have to match it. Cloudflare moves and renames them, so read the labels on the day.

- [ ] Web Analytics: automatic setup off. If you want visitor numbers, update the privacy policy and `_headers` first.
- [ ] Email Address Obfuscation: off. It adds a script that the site's security rules block, and it would break the email link.
- [ ] Rocket Loader: off, for the same reason.
- [ ] Bot Fight Mode: off. It adds a script the site's security rules block, can set a cookie on ordinary visitors, and can stop the crawlers AI assistants use.
- [ ] AI crawlers: Search, Agents and Training all on Allow, and Bot Preference Sync off. **Never choose Block for Training.** Since September 2026 it also blocks Google, Bing and Apple, so the site would drop out of search.
- [ ] Always Use HTTPS: on. `www.boristsang.com` redirects to `boristsang.com`.

### 7. The real domain

- [ ] Finish "Before" in `launch-checklist.md`, then run `node tools/check.mjs --launch`. It fails on purpose until the test key, the empty segment, larpcrew.com and the YouTube channel are sorted.
- [ ] In Cloudflare, open the "Under construction" Worker, then its Domains & Routes, and note what's there. Keep the old Worker so you can switch back.
- [ ] In `wrangler.jsonc`, delete the two slashes in front of `"routes"` and run `npx wrangler deploy` again. If it asks to point the existing domain to this script, say yes. If the old Worker has a **Route** for boristsang.com, remove it right after.
- [ ] Open the site, `/privacy`, `/terms`, a made-up address like `/nope`, and `www.boristsang.com`. Check the padlock and that no errors show in the browser console.
- [ ] Check search engines can see it. The "Under construction" page told them to stay away.
  - `curl -sI https://boristsang.com/ | grep -i x-robots-tag` prints nothing. If it says noindex, first check the old Worker no longer owns the domain, then look for a response header rule under Rules in Cloudflare.
  - `https://boristsang.com/robots.txt` and `https://boristsang.com/sitemap.xml` open as plain files, not as a web page.
- [ ] Send yourself a test newsletter and press Unsubscribe in it. Your address should disappear from Resend and from the site's list. That proves the webhook works.
