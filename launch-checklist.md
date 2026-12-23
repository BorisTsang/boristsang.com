# Launch checklist

Nothing here has been done yet. Going live needs a clear yes from Ben or Boris. So does making the accounts and the database in `setup.md`.

## Before

- [ ] Ben and Boris have read the privacy policy, the terms and the confirmation email (its text is in `worker/sender.js`). They're written in plain language to match what the site does, but a lawyer hasn't checked them.
- [ ] Boris has Mingo's yes to the quotes saved.
- [ ] larpcrew.com opens. On 23 December 2026 it showed Cloudflare error 1000, "DNS points to prohibited IP". Whoever runs its Cloudflare account needs to change the A record for larpcrew.com.
- [ ] The YouTube channel has at least one video. It had none on 23 December 2026. The site's main button goes there.
- [ ] The GitHub profile has at least one public project, or Ben and Boris are fine with it being empty. It had none on 23 December 2026, and the About section links to it.
- [ ] An email sent to hello@boristsang.com arrives, and the reply comes from the right address. Cloudflare only forwards mail, so replying as hello@ needs "send mail as" set up in the inbox app.
- [ ] The dates in `public/privacy.html`, `public/terms.html`, `public/sitemap.xml` and `dateModified` in `public/index.html` are the launch date.
- [ ] `node tools/check.mjs --launch` passes. It fails on purpose while something on its waiting list isn't sorted. Delete a line from that list once it is.

## Going live

Follow `setup.md`, step by step. It has the accounts, secrets, database, Cloudflare settings and deploy commands.

## After

- [ ] Google Search Console: add a **Domain** property and put the TXT record it gives you in Cloudflare DNS. Submit `https://boristsang.com/sitemap.xml`. Paste the home page into URL Inspection, run the live test, and press Request indexing.
- [ ] Bing Webmaster Tools: import from Google Search Console, then check the sitemap came across.
- [ ] Test the link preview by sending the address in WhatsApp, Instagram and LinkedIn.
- [ ] Run it through PageSpeed Insights and Google's Rich Results Test.
- [ ] Put the website link on every profile. The page and the profiles pointing at each other is how search engines tell this Boris Tsang from others.
- [ ] Turn on domain auto-renew.

## Every newsletter

- [ ] Check Hong Kong's spam law (Cap. 593) before the first one that sells or promotes anything. Commercial email needs the sender's name, a public business address, a phone number, an email address and an unsubscribe line, in English and Chinese, and unsubscribe requests kept for three years.
- [ ] Send it to the Newsletter segment only, and only when there's a new video. That's what people agreed to.
- [ ] It's from `Boris <hello@mail.boristsang.com>` with replies going to `hello@boristsang.com`. The mail address can't receive anything.
- [ ] It has Resend's unsubscribe link and a postal address that isn't Boris's home.
- [ ] The free plan sends 100 emails a day and 3,000 a month, and holds 1,000 people. Check the numbers before a big send.
