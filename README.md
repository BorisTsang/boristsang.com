# boristsang.com

[![Boris Tsang sitting on a park bench under a tree, next to the words: I build whatever I'm curious about.](public/media/share-card.jpg)](https://boristsang.com)

The source of my personal website, live at **[boristsang.com](https://boristsang.com)**.

It's plain HTML, CSS and JavaScript. There's no framework and nothing to install. `public/` is ready to serve as it is.

## What's in it

- **A card story you scroll through.** Five playing cards open out of a pack, form a hand and fly off. Scrolling back rewinds it.
- **A moving hero** with separate landscape and portrait videos, so it fits both laptops and phones.
- **An email sign-up** where people confirm by email first. It runs on a small Cloudflare Worker.
- **No tracking.** No cookies from me, no analytics, no ads. Fonts, images and video all come from the site itself.
- **Accessibility.** It works with a keyboard, has a calmer version for reduced motion, and still reads properly without JavaScript.

## Run it locally

You need [Node.js](https://nodejs.org) 22.19 or newer.

```sh
git clone https://github.com/BorisTsang/boristsang.com.git
cd boristsang.com
node tools/serve.mjs
```

Then open http://localhost:8765. The email form works locally too, but it only pretends to send. You can read the last email at http://localhost:8765/tools/inbox.

To run the tests, which also need Google Chrome:

```sh
node tools/check.mjs
```

They cover broken links, the email sign-up, different screen sizes, keyboard use and accessibility.

## How it's organised

| Folder | What's there |
|---|---|
| `public/` | The website, exactly as it's served |
| `src/` | The readable CSS and JavaScript. After editing, run `node tools/minify.mjs` to update `public/` |
| `worker/` | The email sign-up: join, confirm and unsubscribe |
| `tools/` | Local preview and tests |

## Built with

- HTML, CSS and JavaScript
- [Cloudflare Workers](https://workers.cloudflare.com), D1 and Turnstile for hosting, the email list and the bot check
- [Resend](https://resend.com) for sending email
- [Anton](https://fonts.google.com/specimen/Anton) and [Inter](https://rsms.me/inter/) for type

## License

Have a look around and learn from how it works, but please don't copy the site. The code, design, writing, photos and artwork are © 2026 Boris Tsang, all rights reserved. See [LICENSE](LICENSE).

The fonts are under the SIL Open Font License. Other names and logos belong to their owners.

## Say hi

[YouTube](https://www.youtube.com/@BorisTsang) · [Instagram](https://www.instagram.com/imboristsang/) · [X](https://x.com/imBorisTsang) · [LinkedIn](https://www.linkedin.com/in/boris-tsang-207747454/) · [hello@boristsang.com](mailto:hello@boristsang.com)
