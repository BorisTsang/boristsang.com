# boristsang.com

Boris Tsang's personal website, finished and ready to put online. Plain HTML, CSS and JavaScript, plus a small email sign-up that runs on Cloudflare. There's no framework, nothing to install and no build step.

## If you're the assistant putting it online

Boris decides. Get a clear yes from Boris before you create an account or a repository, change DNS, or deploy.

1. Read `AGENTS.md` for the rules, `setup.md` for every deploy step in order, and `launch-checklist.md` for what to check before and after.
2. Put this folder in a **private** GitHub repository. The site doesn't need a public one, and these files include working notes.
3. Do the first deploy from a terminal in this folder with `npx wrangler deploy`, not from GitHub or the Cloudflare dashboard. It creates the database and writes its id into `wrangler.jsonc`. Commit that id afterwards.
4. It's **one Cloudflare Worker with static files**, not a Pages project. Don't add a framework or a build command.
5. Boris types the three secrets in with `npx wrangler secret put NAME`: `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET` and `TURNSTILE_SECRET_KEY`. Never ask for them in a chat, and never put them in a file or on GitHub.
6. Don't change the MX records on `boristsang.com`. They receive Boris's email.
7. SEO is already built in: titles, descriptions, link previews, structured data, `sitemap.xml` and `robots.txt`. Don't add more pages, keywords or plugins. What's left is in `launch-checklist.md` under "After", mostly Google Search Console and Bing.
8. Don't change the design, the words or the policies without asking. `privacy.html` has to match what the site really does, so adding analytics or another service means updating it first.

## Still to sort before launch

- larpcrew.com shows Cloudflare error 1000. The A record for larpcrew.com needs changing.
- The YouTube channel has no videos, and the site's main button goes there.
- The GitHub profile has no public projects, and the About section links to it.
- `public/index.html` still has Turnstile's public test key, and `RESEND_SEGMENT` in `wrangler.jsonc` is empty.
- Boris needs to read the privacy policy, the terms and the confirmation email. They haven't been checked by a lawyer.

`node tools/check.mjs --launch` fails until these are sorted. It needs Node 22.19 or newer and Google Chrome.

## Look at it on your own computer

Run `node tools/serve.mjs`, then open http://localhost:8765.
