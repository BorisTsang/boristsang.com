# boristsang.com

The codebase for Boris Tsang's personal website. It's a standalone project that can have its own Git repository and deploy on its own. Boris keeps the brand guide separately.

## How it's built

Plain HTML, CSS and JavaScript. No framework, no build step, no packages to install or update. What's in `public/` is exactly what goes live. The only code that runs on a server is the email sign-up in `worker/`.

- `public/` is the deploy root. Only files the live site uses go here.
  - `index.html`, `privacy.html`, `terms.html`, `404.html`, and five small pages for the email list (`confirm`, `subscribed`, `unsubscribe`, `unsubscribed`, `didnt-work`). Edit them by hand. The header and footer are repeated in each one, so change all nine together. The checker compares the footers.
  - `css/site.css` is the approved design first, in its original order, then a section marked "Added for the real site".
  - `js/site.js` runs the hero video, the card story, the ending, the email form, the menu and the clock.
  - `_headers` sets the security rules and caching on Cloudflare. Nothing from another company may load, apart from Turnstile once someone starts filling in the email form. If you change the small script in the pages' `<head>`, its hash in `_headers` must change too. The checker prints the new one.
  - `media/`, `fonts/` and `icons/` are production copies. Boris keeps the originals separately. Files in `media/` and `fonts/` are cached for a year, so give a changed file a new name.
- `worker/` is the email sign-up. It runs on Cloudflare, only for `/api/*` and `/confirm`.
  - `index.js` is the steps: sign up, confirm by email, unsubscribe.
  - `list.js` is the only file that knows the database (Cloudflare D1). `sender.js` is the only file that knows the email service (Resend). `human.js` is the only one that knows the bot check (Cloudflare Turnstile). To change one, replace that file.
  - The confirmation email is in `sender.js`. Its one picture is `public/media/email-boris.jpg`, a real photo, the same file for everyone. It must read fine with pictures blocked. Don't add tracking, or a second button.
- `tools/` is never deployed.
  - `node tools/serve.mjs` previews the site at http://localhost:8765 with the real security rules. `/tools/sizes` shows every page at 16 screen sizes.
  - `node tools/check.mjs` runs all checks, the email sign-up included, in about 45 seconds. It needs Node 22 or newer and Google Chrome. Add `--links` to open the outside links, or `--launch` before going live.
  - `signup-preview.mjs` lets the preview run the real sign-up with a pretend Resend and Turnstile's public test key. Nothing is really sent. Read the last email at http://localhost:8765/tools/inbox.
- `wrangler.jsonc` holds the Cloudflare settings. `setup.md` is the only place the accounts, secrets, database and deploy steps are written down. `launch-checklist.md` is what to check before and after going live.

## Design constraints

Ben locked the design on 22 December 2026, then asked for one round of refinements the same day: the story's words, the cards, the scroll pacing and the two last sections. Keep the photography, composition, typography, copy and behaviour unless Ben or Boris asks for a change.

- **Hero:** use the real portrait and landscape clips with their matching posters. Portrait at 108/100 or narrower, switching live when the window changes. Keep the name as live text. The clip loads after the page and never for people who turn motion off or save data. Keep the pause button. `?still` shows only the poster.
- **Ultrawide:** wider than 12:5, the photo becomes a rounded frame, at most 2.4:1, centred on forest. This replaced the old 237svh cap. Windows up to 360px tall skip the frame, so nothing overlaps.
- **Short phones:** the photo slides down so the button never covers his hair. Test at Safari's real window size (375 × 548, 390 × 664), not only the full screen.
- **Motto:** on tall screens “let’s try it!” stays on one line, so the mint band is one piece.
- **Card story:** the same five cards the whole way, driven by scroll, and scrolling back rewinds it. Reduced motion shows four still frames instead. Without JavaScript, with wide text spacing or in very short windows, the text still reads in order.
  - Everything is worked out from one number, the story time `t`. `CUTS` in `initFilm` maps scrolling to `t`, so change the pacing there and leave the poses alone. The whole scene is 4.1 screens of scrolling, and there should never be more than about a quarter of a screen without a headline.
  - Each card has a printed edge, a slight shine and its own shadow (`.pc-s`, made by the script). `up` in a pose is how far the card is off the table, and the shadow follows it. Cards tilt and lift only under a mouse.
  - Space and Page Up/Down stop at each headline, because a whole-page jump could skip one.
- **Ending:** the cards appear only in the story, never in LarpCrew, the YouTube section, the footer or an email (Ben, 23 December 2026). “build anything.” runs the full width and is put together letter by letter (`initBuild`), then becomes plain text again. “what I build.” has a real cut-out photo of Boris. On wide screens he stands on the footer's edge. On upright phones and tablets he stands right under the headline, on the line above the form, because alone at the bottom he looked left over (approved by Ben, 23 December 2026). His size follows the screen height, so the email button fits on the first screen of a normal phone (390 × 664 and up). There, the email button is the only big button and YouTube is a plain link. Where there's no room for it (landscape windows under 1340px wide) the small round photo in the form shows instead, so there's only ever one. Don't fill these sections with made-up projects or thumbnails.
- **2020:** the last digit rolls from 1 to 0 once, in under a second. It must never look like 2026.
- **Page colour:** Safari on iPhone paints its own bars, and on the iPhone Duo the whole strip beside the page, with the `body` background. It ignores `theme-color`. So the `body` follows the section across the middle of the screen (`on-light` and `on-dark`, set in `update()`), and over the hero it's the photo's sky blue. Give every new section a `data-theme`, and never fade the colour, because Safari sticks on a half-way shade.
- **iPhone Duo strip:** Safari keeps a strip beside the page for its buttons and fills it with one flat colour, the `body` background, so it follows the section (see Page colour). That's the normal way, and nothing here is special to that phone. Don't make the page wider to draw under the buttons: we tried it on 23 December 2026, and the menu bar can't follow, so the photo stuck out beside it. If something fixed or sticky with its own content touches the middle of the left, right or bottom edge, Safari takes that colour instead and keeps it after it has gone. It skips a box with nothing visible of its own, so the story's frame (`.film-pin`) is `visibility:hidden` and only the words and cards inside it are visible. Do the same for any new sticky section. To check a change, scroll right through the story and back up, upright and turned both ways. Jumping to a section doesn't show the problem.
- **Safari on iPhone:** in the iPhone Duo simulator (iOS 27.2), the cards are cut in a straight line just above the floating address bar, with the section's colour below. A plain test page did the same, so it looks like Safari and not this site. A taller scene and different clipping didn't change it. Not yet seen on a real iPhone.

## Rules

- Never serve internal brand documents, planning files, originals or unused assets.
- Use only the public links already on the site, and check each one before launch. No placeholder work, invented credentials, location or private contact details. Don't show a project that hasn't launched.
- Use Mingo Lam's two quotes word for word, and nothing else from Mingo.
- Nobody joins the email list without pressing the button in the confirmation email. Keep it that way, keep unsubscribing to one step, and never write an email address to a log.
- The Resend key, the Resend webhook secret and the Turnstile secret are Cloudflare secrets. Never put them in a file, a message or a chat. Someone types them in with `npx wrangler secret put`.
- `privacy.html` must describe what the site really does. Update it before adding analytics, another form, an embed or anything else that handles data, and change its date.
- Anything made with AI that could pass for real goes in the "AI images" section of `terms.html`.
- Run `node tools/check.mjs` and look at the pages yourself before saying a change is done.
- Don't deploy, publish or create remote repositories without Boris's explicit approval.
