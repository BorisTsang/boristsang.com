/* boristsang.com. Plain JavaScript, no libraries. Every page loads this file; each part checks that its section exists.
   The <head> adds the .js class before the first paint. If anything here fails, the class comes off again and the page
   shows everything the way it ends up. */
class Page {
  start() {
    // `?still` shows the calm version without changing the computer's motion setting. The size preview uses it.
    this._reduce = new URLSearchParams(location.search).has('still')
      ? { matches: true, addEventListener() {} }
      : window.matchMedia('(prefers-reduced-motion: reduce)');
    this._raf = 0;
    this._tick = () => { this._raf = 0; this.update(); };
    this._onScroll = () => { if (!this._raf) this._raf = requestAnimationFrame(this._tick); };
    this.initVideo();
    this.initMagnet();
    this.initStory();
    this.initSmooth();
    this.initSignup();
    this.initFooter();
    this.initMenu();
    setTimeout(() => { const h = document.querySelector('.top'); if (h) h.classList.remove('intro'); }, 1300);
    // Scroll hint: a one-off lift at 4.5 s, then a chevron at 7 s, only if the visitor still hasn't scrolled.
    this._scrolledOnce = (window.scrollY || 0) > 4;
    this._hintTimers = [
      setTimeout(() => {
        const st = document.querySelector('.hero .stage');
        if (this._scrolledOnce || !st || this._reduce.matches) return;
        st.classList.add('nudge');
        st.addEventListener('animationend', () => st.classList.remove('nudge'), { once: true });
      }, 4500),
      setTimeout(() => { const h = document.querySelector('.hint'); if (h && !this._scrolledOnce) h.hidden = false; }, 7000),
    ];
    // In-page links glide to their section instead of jumping.
    this._onClick = (e) => {
      const a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      // The logo glides back to the top and plays the hero intro again, without reloading.
      if (a.classList.contains('logo')) {
        e.preventDefault();
        if (location.hash) history.pushState(null, '', location.pathname + location.search);
        this.glideTo(null, () => this.replayIntro());
        return;
      }
      if (a.classList.contains('skip')) return;
      const id = a.getAttribute('href').slice(1);
      const el = id === 'top' ? null : document.getElementById(id);
      if (!id || (id !== 'top' && !el)) return;
      e.preventDefault();
      // The address follows, so a section can be shared and the Back button works.
      const url = id === 'top' ? location.pathname + location.search : '#' + id;
      if (location.hash !== (id === 'top' ? '' : '#' + id)) history.pushState(null, '', url);
      this.glideTo(el);
    };
    document.addEventListener('click', this._onClick);
    window.addEventListener('scroll', this._onScroll, { passive: true });
    this._onResize = () => { if (this._filmSetup) this._filmSetup(true); this._onScroll(); };
    window.addEventListener('resize', this._onResize);
    this._reduce.addEventListener('change', this._onScroll);
  }
  // Run something once the page itself has finished loading.
  afterLoad(fn) {
    if (document.readyState === 'complete') fn(); else window.addEventListener('load', fn, { once: true });
  }
  initVideo() {
    const video = document.querySelector('video.herovid');
    const btn = document.querySelector('.motion');
    if (!video || !btn) return;
    const portrait = window.matchMedia('(max-aspect-ratio: 108/100)');
    // Data saver on: show the photo and let the visitor press play.
    this._paused = !!(navigator.connection && navigator.connection.saveData);
    let ready = false;
    const setState = (paused) => { btn.classList.toggle('paused', paused); btn.setAttribute('aria-label', paused ? 'Play background video' : 'Pause background video'); };
    const sync = () => {
      const src = portrait.matches ? video.dataset.port : video.dataset.land;
      if (this._reduce.matches) {
        video.pause(); video.classList.remove('visible');
        if (video.hasAttribute('src')) { video.removeAttribute('src'); video.load(); }
        btn.hidden = true; return;
      }
      if (!ready || (this._heroOff && !video.hasAttribute('src'))) return;
      if (video.error && video.getAttribute('src') === src) return; // It can't play, so no button.
      btn.hidden = false;
      if (video.getAttribute('src') !== src) {
        video.classList.remove('visible');
        if (this._paused && !video.hasAttribute('src')) { setState(true); return; }
        video.setAttribute('src', src);
      }
      if (this._paused) { setState(true); return; }
      if (this._heroOff) return;
      const pr = video.play();
      if (pr && pr.catch) pr.catch((err) => { if (err && err.name === 'NotAllowedError' && video.paused) { this._paused = true; setState(true); } });
    };
    video.addEventListener('playing', () => { video.classList.add('visible'); btn.hidden = false; this._paused = false; setState(false); });
    video.addEventListener('error', () => { btn.hidden = true; });
    btn.addEventListener('click', () => {
      this._paused = !this._paused;
      if (this._paused) { video.pause(); setState(true); } else { sync(); }
    });
    portrait.addEventListener('change', sync);
    this._reduce.addEventListener('change', sync);
    sync();
    // The film is by far the heaviest file, so it waits until the photo, fonts and text are in.
    this.afterLoad(() => { ready = true; sync(); });
    // Once the hero has scrolled away the film rests, which saves battery and keeps the cards smooth.
    const hero = document.querySelector('.hero');
    if (hero && 'IntersectionObserver' in window) {
      this._heroIO = new IntersectionObserver((entries) => {
        const off = !entries[entries.length - 1].isIntersecting;
        if (off === !!this._heroOff) return;
        this._heroOff = off;
        if (off) video.pause(); else sync();
      });
      this._heroIO.observe(hero);
    }
  }
  // The hero button leans toward a nearby cursor.
  initMagnet() {
    const cta = document.querySelector('.cta');
    if (!cta) return;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    const s = { x: 0, y: 0, tx: 0, ty: 0 };
    let raf = 0;
    // The colour flips only once the pill has settled with the cursor on it, and holds until the cursor leaves.
    const pill = cta.querySelector('.cta-pill') || cta;
    let over = false;
    const light = (on) => cta.classList.toggle('lit', on);
    const set = (sx, sy) => {
      cta.style.setProperty('--mx', s.x.toFixed(2) + 'px');
      cta.style.setProperty('--my', s.y.toFixed(2) + 'px');
      cta.style.setProperty('--sx', sx.toFixed(4));
      cta.style.setProperty('--sy', sy.toFixed(4));
    };
    const step = () => {
      raf = 0;
      // Ease toward the cursor and stop without overshoot: no spring, no squash.
      s.x += (s.tx - s.x) * 0.16;
      s.y += (s.ty - s.y) * 0.16;
      const d = Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y);
      if (over && d < 3) light(true);
      if (d < 0.05) { s.x = s.tx; s.y = s.ty; set(1, 1); light(over); return; }
      set(1, 1);
      raf = requestAnimationFrame(step);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
    const move = (e) => {
      if (!fine.matches || this._reduce.matches) return;
      const r = cta.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const near = Math.abs(dx) < r.width / 2 + 80 && Math.abs(dy) < r.height / 2 + 80;
      s.tx = near ? Math.max(-16, Math.min(16, dx * 0.28)) : 0;
      s.ty = near ? Math.max(-12, Math.min(12, dy * 0.28)) : 0;
      kick();
    };
    const out = () => { s.tx = 0; s.ty = 0; kick(); };
    const reset = () => { if (raf) cancelAnimationFrame(raf); raf = 0; Object.assign(s, { x: 0, y: 0, tx: 0, ty: 0 }); set(1, 1); };
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', out);
    this._reduce.addEventListener('change', reset);
    let litT = 0;
    const enter = () => { over = true; kick(); clearTimeout(litT); litT = setTimeout(() => { if (over) light(true); }, 200); };
    const leave = () => { over = false; clearTimeout(litT); light(false); };
    pill.addEventListener('pointerenter', enter);
    pill.addEventListener('pointerleave', leave);
  }
  glideTo(el, done) {
    const vh = window.innerHeight, y0 = window.scrollY || 0;
    let y = 0;
    if (el) {
      y = el.getBoundingClientRect().top + y0;
    }
    y = Math.max(0, Math.min(y, document.documentElement.scrollHeight - vh));
    const arrive = () => {
      if (!el) { if (done) done(); const a = document.activeElement; if (a === document.body || a.closest('[inert]')) document.getElementById('main').focus({ preventScroll: true }); return; }
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
      el.focus({ preventScroll: true });
    };
    this.stopGlide();
    const dy = y - y0;
    if (this._reduce.matches || Math.abs(dy) < 2) { window.scrollTo(0, y); arrive(); return; }
    const dur = Math.min(2400, Math.max(1100, 700 + Math.abs(dy) * 0.15));
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const t0 = performance.now();
    // Tab finishes the trip, so focus starts from where they were going. Shift, Control and so on are left alone, because screen readers use them.
    const cancel = (e) => {
      if (['Control', 'Alt', 'Shift', 'Meta', 'CapsLock'].includes(e.key)) return;
      this.stopGlide();
      if (e.key === 'Tab') { window.scrollTo(0, y); arrive(); }
    };
    const evs = ['wheel', 'touchstart', 'keydown', 'popstate'];
    evs.forEach((ev) => window.addEventListener(ev, cancel, { passive: true }));
    this._glideOff = () => evs.forEach((ev) => window.removeEventListener(ev, cancel));
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      window.scrollTo(0, y0 + dy * ease(t));
      if (t < 1) this._glide = requestAnimationFrame(step);
      else { this.stopGlide(); arrive(); }
    };
    this._glide = requestAnimationFrame(step);
  }
  // Restart the hero and header entrance animations in place.
  replayIntro() {
    if (this._reduce.matches) return;
    const hero = document.querySelector('.hero'), hd = document.querySelector('.top');
    if (!hero || !hd) return;
    hd.classList.remove('intro');
    hero.classList.add('replay');
    void hero.offsetWidth;
    hero.classList.remove('replay');
    hd.classList.add('intro');
    clearTimeout(this._introT);
    this._introT = setTimeout(() => hd.classList.remove('intro'), 1300);
  }
  stopGlide() {
    if (this._glide) cancelAnimationFrame(this._glide);
    this._glide = 0;
    if (this._glideOff) { this._glideOff(); this._glideOff = null; }
  }
  // Split each headline into words that rise in, and reveal a slide once it is a quarter into view.
  initStory() {
    document.querySelectorAll('[data-split]').forEach((h) => {
      const words = h.textContent.trim().split(/\s+/);
      // Words from data-hl onwards share one mint block, which reveals them, instead of rising one by one.
      const from = h.dataset.hl ? Math.min(Number(h.dataset.hl), words.length) : words.length;
      h.textContent = '';
      words.slice(0, from).forEach((w, i) => {
        const o = document.createElement('span'); o.className = 'wd'; o.style.setProperty('--i', i);
        const n = document.createElement('span'); n.textContent = w;
        o.appendChild(n); h.appendChild(o);
        if (i < words.length - 1) h.appendChild(document.createTextNode(' '));
      });
      if (from < words.length) {
        const hl = document.createElement('span'); hl.className = 'hl'; hl.textContent = words.slice(from).join(' ');
        h.appendChild(hl);
      }
    });
    this._slides = Array.from(document.querySelectorAll('.slide'));
    this._themed = Array.from(document.querySelectorAll('[data-theme]'));
    this.initRewind();
    this.initBuild();
    this.initFilm();
    if (this._reduce.matches || !('IntersectionObserver' in window)) {
      this._slides.forEach((s) => s.classList.add('in'));
    } else {
      this._io = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('in'); this._io.unobserve(e.target); }
      }), { rootMargin: '0px 0px -25% 0px' });
      this._slides.forEach((s) => this._io.observe(s));
    }
    this.update();
  }
  // The last digit of About's year rolls from 1 to 0 while the word is still rising, so it never reads as a wrong year. (A half-hidden 2 looks like a 6.) The moving digits are drawn by CSS, so screen readers and search engines only ever get "2020."
  initRewind() {
    const n = document.querySelector('[data-rewind] .wd > span');
    if (!n || this._reduce.matches) return;
    const full = n.textContent, keep = 3;
    const mk = (cls, text) => { const e = document.createElement('span'); if (cls) e.className = cls; if (text) e.dataset.d = text; return e; };
    const roll = mk('roll'), col = mk('roll-in'), show = mk('', full.slice(0, keep));
    for (let y = 0; y < 2; y++) col.appendChild(mk('', String(y)));
    show.setAttribute('aria-hidden', 'true');
    roll.appendChild(col); show.append(roll, mk('', full.slice(4)));
    const real = mk('vh'); real.textContent = full; n.replaceChildren(real, show);
    // Back to plain text once it lands.
    col.addEventListener('transitionend', (e) => { if (e.target === col && n.closest('.slide').classList.contains('in')) n.textContent = full; });
  }
  // The card story. t is how far you have scrolled into the scene, in screens (stretched by PACE). Everything is worked out from t
  // alone, so the scene plays forwards, backwards or in one flick, and always ends up in the same place.
  initFilm() {
    const film = document.querySelector('.film');
    if (!film) return;
    // Scroll distance (in screens) against story time. Between the moves the story slows down, so there is time to read.
    const CUTS = [[-1.3, -1.3], [0.3, 0.3], [0.82, 0.92], [1.12, 1.4], [1.6, 2.12], [2.18, 2.86], [2.66, 3.5], [3.3, 4], [3.88, 4.98], [4.1, 5.3]];
    const END = CUTS[CUTS.length - 1][0];
    const story = (u) => {
      for (let i = 1; i < CUTS.length; i++) { const [a, p] = CUTS[i - 1], [b, q] = CUTS[i]; if (u <= b) return p + (q - p) * (u - a) / (b - a); }
      return CUTS[CUTS.length - 1][1] + (u - END);
    };
    const pin = film.querySelector('.film-pin'), safe = film.querySelector('.film-safe');
    const beats = [1, 2, 3, 4].map((n) => film.querySelector('.beat-' + n));
    const cards = Array.from(film.querySelectorAll('.pc'));
    // Every card has its own shadow, a soft shape under it that slides further away the higher the card is.
    cards.forEach((c) => { const s = document.createElement('i'); s.className = 'pc-s'; c.before(s); });
    const tallQ = window.matchMedia('(max-aspect-ratio:1/1)');

    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
    const ease = (x) => x * x * x * (x * (6 * x - 15) + 10);
    const out = (x) => 1 - Math.pow(1 - x, 3);
    const mix = (a, b, k) => a + (b - a) * k;
    // Follow-through: a swing past the mark, a smaller one back, then rest. It is 0 at both ends, so the resting places never change.
    const swing = (x) => 8 * x * (1 - x) * (1 - x) * Math.sin(2 * Math.PI * x);
    const KEYS = ['x', 'y', 'w', 'rz', 'ry', 'rx', 'tz', 'sh', 'up'];
    // up is how far the card is off the table, which decides where its shadow falls.
    const pose = (o) => Object.assign({ x: 0, y: 0, w: 1, rz: 0, ry: 0, rx: 0, tz: 0, sh: 0, up: 0.06 }, o);
    const blend = (p, q, k) => { if (k <= 0) return p; if (k >= 1) return q; const r = {}; KEYS.forEach((n) => { r[n] = mix(p[n], q[n], k); }); return r; };
    // A card turned by a degrees round a point `piv` widths below its top edge: a wrist far below for a fan, its own foot when it leans.
    const turned = (x, top, w, piv, a, more) => {
      const r = (piv - 0.75) * w, k = a * Math.PI / 180;
      return pose(Object.assign({ x: x + r * Math.sin(k), y: top + piv * w - r * Math.cos(k), w, rz: a }, more));
    };
    const loose = [-1, 0.7, -0.4, 1.1, 0.2];      // nobody squares a pack perfectly
    const JOKER = 4;

    // Resting places, measured from the text and the screen.
    let L = null, PACE = 0.88;
    const measure = () => {
      const W = film.clientWidth, H = safe.offsetHeight, tall = tallQ.matches;
      // A thumb flicks further than a wheel notch, so phones get a little more road.
      PACE = tall ? 0.98 : 0.86; CUTS[7][0] = tall ? 3.22 : 3.3; CUTS[8][0] = tall ? 3.84 : 3.88; film.style.setProperty('--film', (END * PACE).toFixed(3));
      beats.forEach((b) => b.style.removeProperty('--y'));
      const [b1, b2, b3, b4] = beats, left = b1.offsetLeft, cw = b3.offsetWidth, slt = b1.offsetTop, mid = W / 2;
      const gap = clamp(H * 0.045, 12, 72);
      const l = { W, H, P: pin.clientHeight, tall, mid, slt };
      // One hand under a block of text: as big as the width and the space left allow. On tall screens the cards lie on the table whole,
      // because Safari on iPhone cuts anything that holds still in a straight line above its address bar.
      const hand = (b, fw, fh, ct) => {
        const th = b.offsetHeight, w = Math.min(cw / fw, (H - slt - th - gap) / fh), free = Math.max(0, H - slt - th - gap - fh * w);
        b.style.setProperty('--y', (slt + free * 0.45).toFixed(1) + 'px');
        return { w, top: H - (fh - ct) * w, text: slt + free * 0.45, end: slt + free * 0.45 + th };
      };
      // On wide screens the first hand sits beside its words, whole, level with them. On tall ones it stays under them.
      if (tall) l.h1 = hand(b1, 2.12, 2.46, 0.06);
      else {
        const x0 = left + b1.offsetWidth + 0.03 * W, x1 = W - Math.max(0.35 * left, 0.02 * W), w = Math.min((x1 - x0) / 2.68, (H - 0.8 * slt) / 1.95);
        l.h1 = { w, x: (x0 + x1) / 2, top: 0.53 * H - 0.86 * w };
        b1.style.setProperty('--y', Math.max(slt, 0.53 * H - b1.offsetHeight / 2).toFixed(1) + 'px');
      }
      l.h3 = tall ? hand(b3, 2.36, 2.68, 0.06) : hand(b3, 3.92, 1.22, 0.06);
      // Where the pack waits: just its top edge over the bottom of the screen, while the page is still scrolling.
      // Close under the opening words, so the two read as one picture.
      const op = film.querySelector('.opening'), ob = op.offsetTop + op.offsetHeight;
      l.wait = tall ? ob + clamp(H * 0.075, 40, 150) : Math.min(H * 0.62, ob + H * 0.17);
      // The joker, close up.
      if (tall) {
        const th = b2.offsetHeight, m = clamp(H * 0.03, 20, 90), zone = slt + th + m;
        l.wj = Math.min(cw * 0.8, (H - zone) / 1.74); l.jx = left + Math.min(cw / 2, cw - 0.74 * l.wj); l.jtop = zone + 0.06 * l.wj;
      } else {
        const col = (cw - 0.02 * W) / 2.12, right = left + col + 0.02 * W, rw = cw - col - 0.02 * W;
        l.wj = Math.min(rw * 0.88, (H - slt) / 1.12); l.jx = right + Math.min(rw / 2, rw - 0.629 * l.wj) + 0.018 * W; l.jtop = slt + 0.06 * l.wj;
        b2.style.setProperty('--y', Math.max(slt, (H - b2.offsetHeight) / 2).toFixed(1) + 'px');
      }
      // The throw: around the words, never over them. Cards that leave one after the other go to opposite sides, so they don't meet.
      const t4 = b4.offsetHeight, y4 = (H - t4) / 2, e4 = y4 + t4, w5 = tall ? Math.min(W * 0.35, H * 0.175, (H * 0.975 - e4) / 1.98) : Math.min(W * 0.155, H * 0.25, (H * 0.975 - e4) / 1.93);
      b4.style.setProperty('--y', y4.toFixed(1) + 'px');
      const above = (lx, up, rz) => pose({ x: lx * W + w5 / 2, y: y4 - (up + 0.75) * w5, w: w5, rz });
      const below = (lx, dn, rz) => pose({ x: lx * W + w5 / 2, y: e4 + (dn + 0.75) * w5, w: w5, rz });
      l.thrown = tall
        ? [above(0.03, 0.2, -14), below(0.57, 0.34, -12), above(0.62, 0.18, 13), below(0.06, 0.2, 11), above(0.36, 0.95, 9)]
        : [above(0.04, 0.24, -14), below(0.67, 0.26, -12), below(0.13, 0.2, 11), above(0.3, 0.68, 9), above(0.8, 0.2, 13)];
      l.w5 = w5;
      // The shut pack waits where the motto will be, close under the line that asks for it.
      const ask = b4.querySelector('.s-lead'), t0 = y4 + ask.offsetTop + ask.offsetHeight + clamp(H * 0.02, 10, 24);
      l.w4 = Math.min(w5 * 1.35, (H - t0 - 0.03 * H) / 1.6); l.y4 = t0 + 0.77 * l.w4;
      l.big = Math.ceil(l.wj * 1.02); l.small = Math.ceil(Math.max(l.h1.w, l.h3.w) * 1.04);
      L = l;
    };

    // The hand on tall screens cascades across the table instead of fanning out: k counts places from the top.
    const step = (k, n, x, top, w) => { const p = k / (n - 1); return turned(x + (n > 4 ? 0.58 : 0.45) * (2 * p - 1) * w, top + k * 0.25 * w, w, 1.5, -6 + 12 * p); };
    const place = (i, t) => {
      const { W, H, P, tall, mid } = L, jack = i < JOKER, j = loose[i];
      let p, z = 1 + i;
      if (jack) {
        // 1. Under the opening words, the top of a pack, face up and close to you. It scrolls in with the page; when the scene
        //    holds, it carries on at the same speed and glides to a halt, turning to face you and opening into a hand on the way.
        const w = L.h1.w * mix(tall ? 1.3 : 1.7, 1, ease(seg(t, 0, 0.92))), stop = L.h1.top + (tall ? i * 0.25 * L.h1.w : 0);
        const top = tall ? mix(L.wait, stop, ease(seg(t, 0.04 + 0.03 * (3 - i), 0.8 + 0.03 * i)))
          : L.wait + (stop - L.wait) * out(seg(t, 0, Math.max(0.3, 3 * (L.wait - stop) / (H * PACE))));
        const open = ease(seg(t, 0.26 + 0.02 * i, 0.94 + 0.02 * i)), k = i / 3, shut = 1 - open, face = 1 - ease(seg(t, -0.34, 0.74));
        const more = { ry: -34 * face, rx: 5 * open, tz: (i - 3) * 0.02 * w * shut, up: mix(0.025, 0.07 + 0.015 * i, open) };
        const flick = open * (1 + 0.22 * swing(seg(t, 0.72, 1.24))); // The hand opens a touch too far, then settles.
        p = tall ? turned(mid + (-0.45 + 0.9 * k) * open * w, top, w, 1.5, (-6 + 12 * k) * flick, more)
          : turned(mix(mid, L.h1.x, ease(seg(t, 0.06, 0.84))), top, w, 2.6, (-19 + 38 * k) * (1 + 0.06 * seg(t, 1, 1.6)) * mix(open, flick, 0.5), more);
        p.rz += (-9 * face + (i < 3 ? [4.2, -2.6, 1.7][i] : 0)) * shut;
      } else p = pose({ x: mid, y: P + 1.2 * L.wj, w: L.wj, ry: 180 });
      // 3. AI. The joker looms up, turns over and lands on top of the jacks, which close up behind him.
      const sway = mix(-11, 9, seg(t, 1.9, 2.84));
      if (jack) {
        const k = ease(seg(t, 1.42 + 0.02 * i, 1.94 + 0.02 * i));
        if (k > 0) p = blend(p, turned(L.jx, L.jtop, L.wj * 0.985, 1.5, 5 + (tall ? [-7, -3.8, 3.2, 6.6] : [-4.6, -2, 5, 9.5])[i], { ry: sway, rx: 4, sh: 0.16, up: 0.05 }), k);
        if (k > 0) p.w *= 1 - 0.03 * Math.sin(Math.PI * seg(t, 1.92, 2.14)); // The pack gives a little as he lands on it.
      } else if (t > 1.38) {
        const on = turned(L.jx, L.jtop, L.wj, 1.5, 5 - 1.5 * seg(t, 2.1, 2.8), { ry: sway, rx: 4, up: 0.11 });
        // On tall screens he slides in from the side, like a card being dealt.
        const from = tall ? pose({ x: W + 1.1 * L.wj, y: L.jtop + 1.05 * L.wj, w: L.wj * 1.05, rz: 42, ry: 196, up: 0.5 })
          : pose({ x: L.jx + 0.3 * L.wj, y: P + 0.95 * L.wj, w: L.wj * 1.08, rz: 25, ry: 196, up: 0.5 });
        const go = ease(seg(t, 1.4, 2.04)); p = blend(from, on, go);
        if (tall) p.y -= 0.12 * L.wj * Math.sin(Math.PI * go); // A hand deals in a curve, not a straight line.
        p.rz += 2.4 * swing(seg(t, 1.9, 2.24));
        p.ry = mix(196, sway, ease(seg(t, 1.5, 1.94))); z = 9;
      }
      // 4. The hand of five. The jacks leave a gap, the joker drops into it, and the hand closes round him.
      if (t > 2.8) {
        const wide = 1 - ease(seg(t, 3.4, 3.66)), ord = [0, 1, 3, 4, 2][i], breathe = 1 + 0.05 * seg(t, 3.66, 4);
        if (tall) {
          const five = (n) => { const q = step(n, 5, mid, L.h3.top, L.h3.w), b = seg(t, 3.5, 4); q.rz *= 1 + 0.45 * b; q.y -= 0.03 * (4 - n) * q.w * b; return q; };
          if (jack) p = blend(p, five(i), ease(seg(t, 2.82 + 0.03 * i, 3.26 + 0.03 * i)));
          else { const over = five(4); over.y -= 0.3 * over.w; over.rz -= 5; over.w *= 1.05; p = blend(blend(p, over, ease(seg(t, 2.82, 3.3))), five(4), ease(seg(t, 3.28, 3.5))); }
          if (jack) z = 1 + i;
        } else {
          const at = (a, top, w) => turned(mid, top, w, 6, a * breathe);
          const closed = -14 + 7 * ord, open = [-19.5, -12, 0, 12, 19.5][ord];
          if (jack) { p = blend(p, at(mix(closed, open, wide), L.h3.top, L.h3.w), ease(seg(t, 2.82 + 0.02 * i, 3.24 + 0.02 * i))); z = 1 + ord; }
          else {
            const over = at(0, L.h3.top - 0.3 * L.h3.w, L.h3.w * 1.05); over.rz = -4;
            p = blend(blend(p, over, ease(seg(t, 2.82, 3.26))), at(0, L.h3.top, L.h3.w), ease(seg(t, 3.26, 3.5)));
            z = t < 3.27 ? 9 : 3;
          }
        }
      }
      // 5. The hand squares up, the pack turns over as one, and the cards are dealt off the top, one after another. They follow the
      //    rules real cards do: only the top card can leave, it needs air under it before it can spin, and it lands flat.
      if (t > 3.96) {
        const n = (tall ? [0, 1, 2, 3, 4] : [0, 1, 3, 4, 2])[i];   // Place in the hand, from the back. Turned over, the back card is on top.
        const g = ease(seg(t, 3.98, 4.18)), f = ease(seg(t, 4.16, 4.38)), wait = ease(seg(t, 4.3, 4.42));
        const messy = Math.cos(Math.PI * f) ** 2, air = Math.sin(Math.PI * f), wind = seg(t, 4.18, 4.3);
        const shut = pose({ x: W / 2 + (i - 2) * 1.5 * messy, y: L.y4 + ((i - 2) * -1.5) * messy + wait * 0.12 * L.w4, w: L.w4 * (1 + 0.1 * air) * (1 - 0.06 * wait),
          rz: 4 * (1 - wait) + j * 1.6 * messy * wind, ry: 180 * f, tz: (n - 2) * 0.006 * L.w4, up: 0.03 + 0.55 * air });
        p = blend(p, shut, g);
        z = f < 0.5 ? 1 + n : 20 - n;
        // Phones have less room: there the joker goes last, once the cards he lands on are down.
        const s = tall ? 4.42 + [0, 0.09, 0.13, 0.18, 0.42][n] : 4.42 + 0.06 * n, d = seg(t, s, s + (tall ? 0.42 : 0.5));
        if (d > 0) {
          const home = L.thrown[i], e = out(d), h = 4 * d * (1 - d), drift = seg(t, 4.95, 6.3), up = 0.03 + 0.012 * n * e + 0.95 * h;
          const spin = seg(d, tall ? 0.25 : 0.12, tall ? 0.8 : 0.88); // On phones a card turns over once.
          p = pose({
            x: mix(shut.x, home.x, e) + (home.x - W / 2) * 0.05 * drift,
            y: mix(shut.y, home.y, e) + (home.y > H / 2 ? 0 : home.y - H / 2) * 0.07 * drift,
            w: mix(shut.w, L.w5, e) / (1 - 0.95 * h / 4.6), // Higher is closer to you, so it looks bigger.
            rz: mix(shut.rz, home.rz, e) + (tall ? [-34, 30, -28, -24, 60] : [-75, 60, -28, 24, 85])[i] * Math.sin(Math.PI * e) + 2 * drift,
            rx: 7 * h * [1, -1, 1, -1, 1][i], tz: shut.tz * (1 - e), up,
            ry: 180 + (tall ? 180 : [540, 180, 180, 540, 540][i]) * mix(spin, ease(spin), 0.4),
          });
          // Whichever card is higher is drawn on top.
          z = 20 + Math.round(up * 1000);
        }
      }
      p.z = z; return p;
    };

    // Lines of text: when each one comes on, and when its whole block goes.
    const lines = [];
    // The opening words are part of the page, not of the scene: they scroll away as usual while the cards stay.
    film.querySelectorAll('.opening .s-lead,.opening .s-pay').forEach((el, i) => lines.push({ el, on: -0.8 + 0.08 * i, off: 99, is: null }));
    const line = (b, sel, on, off) => { const el = beats[b].querySelector(sel); if (el) lines.push({ el, on, off, is: null }); };
    line(0, '.s-lead', 0.3, 1.56); line(0, '.s-pay', 0.36, 1.56); line(0, '.s-after', 0.82, 1.56);
    line(1, '.s-lead', 1.66, 2.88); line(1, '.s-pay', () => (L.tall ? 1.7 : 1.74), 2.88); line(1, '.s-after', 2.12, 2.88); line(1, '.s-after+.s-after', 2.22, 2.88);
    line(2, '.s-lead', 2.96, 4.06); line(2, '.s-pay', () => (L.tall ? 3.08 : 3.16), 4.06); line(2, '.s-after', () => (L.tall ? 3.24 : 3.44), 4.06);
    line(3, '.s-lead', 4.12, 99); line(3, '.s-pay', () => (L.tall ? 4.84 : 4.66), 99);

    // With a mouse, the card under it lifts and tips toward the pointer. grab holds how far along each card is, and which way it leans.
    const mouse = window.matchMedia('(hover:hover) and (pointer:fine)'), grab = cards.map(() => ({ k: 0, a: 0, b: 0 }));
    let hand = null, under = -1, wants = [0, 0], now = [];
    const touch = (p, i) => {
      now[i] = { x: p.x, y: p.y, w: p.w, rz: p.rz, z: p.z, open: Math.cos(p.ry * Math.PI / 180) > 0.8 && p.up < 0.3 };
      const g = grab[i]; if (g.k < 0.001) return;
      p.rx += -7 * g.b * g.k; p.ry += 9 * g.a * g.k; p.y -= 0.035 * p.w * g.k; p.w *= 1 + 0.03 * g.k; p.up += 0.16 * g.k; p.sh *= 1 - g.k;
    };
    // Which card is under the pointer, and where on it, from -1 to 1 each way.
    const feel = () => {
      under = -1; if (!hand || !mouse.matches) return;
      now.forEach((c, i) => {
        const a = -c.rz * Math.PI / 180, dx = hand[0] - c.x, dy = hand[1] - c.y, x = (dx * Math.cos(a) - dy * Math.sin(a)) / (c.w / 2), y = (dx * Math.sin(a) + dy * Math.cos(a)) / (c.w * 0.75);
        if (Math.abs(x) < 1 && Math.abs(y) < 1 && (under < 0 || c.z > now[under].z)) { under = i; wants = [x, y]; }
      });
      if (under >= 0 && !now[under].open) under = -1;
    };
    const settle = (dt) => {
      const e = 1 - Math.exp(-dt / 110); let busy = false;
      grab.forEach((g, i) => {
        const on = i === under, k = on ? 1 : 0;
        if (on) { g.a += (wants[0] - g.a) * (g.k < 0.02 ? 1 : e); g.b += (wants[1] - g.b) * (g.k < 0.02 ? 1 : e); }
        g.k += (k - g.k) * e; if (Math.abs(k - g.k) < 0.002) g.k = k;
        if (g.k !== k || (on && Math.abs(wants[0] - g.a) + Math.abs(wants[1] - g.b) > 0.004)) busy = true;
      });
      return busy;
    };
    const paint = (els, t) => els.forEach((el, i) => {
      const p = place(i, t), s = el._s || (el._s = {}), shade = el.previousElementSibling;
      if (els === cards) touch(p, i);
      // The card is laid out at one of two sizes, close to how big it is shown, so the engraving stays sharp.
      const base = p.w > L.small ? L.big : L.small;
      if (s.base !== base) { s.base = base; el.style.fontSize = shade.style.fontSize = base + 'px'; }
      const turn = ((p.ry % 360) + 360) % 360, back = turn > 90 && turn < 270, tilt = Math.abs(Math.cos(p.ry * Math.PI / 180));
      if (s.back !== back) { s.back = back; el.classList.toggle('back', back); }
      if (s.z !== p.z) { s.z = p.z; el.style.zIndex = shade.style.zIndex = p.z; }
      const sh = (p.sh + (1 - tilt) * 0.5).toFixed(2);
      if (s.sh !== sh) { s.sh = sh; el.style.setProperty('--sh', sh); }
      const at = (dx, dy, k) => `translate3d(${(p.x + dx - base / 2).toFixed(2)}px,${(p.y + dy - base * 0.75).toFixed(2)}px,0) perspective(${(p.w * 4.6).toFixed(0)}px) rotateZ(${p.rz.toFixed(3)}deg) rotateX(${p.rx.toFixed(3)}deg) rotateY(${p.ry.toFixed(3)}deg) translateZ(${p.tz.toFixed(1)}px) scale(${(p.w / base * k).toFixed(4)})`;
      el.style.transform = at(0, 0, 1);
      shade.style.transform = at(0.22 * p.up * p.w, 0.5 * p.up * p.w, 1 + 0.05 * p.up);
      shade.style.opacity = (0.8 - 0.55 * Math.min(1, p.up)).toFixed(3);
    });
    const draw = (u) => {
      const t = story(u);
      paint(cards, t);
      lines.forEach((l) => { const is = t < (typeof l.on === 'function' ? l.on() : l.on) ? 0 : t < l.off ? 1 : 2; if (l.is === is) return; l.is = is; l.el.classList.toggle('on', is === 1); l.el.classList.toggle('gone', is === 2); });
    };

    let shown = null, goal = 0, raf = 0, last = 0, frames = null;
    const frame = (now) => {
      const dt = Math.min(64, now - last); last = now;
      shown += (goal - shown) * (1 - Math.exp(-dt / 65));
      if (Math.abs(goal - shown) < 0.0004) shown = goal;
      feel(); const busy = settle(dt);
      draw(shown);
      raf = shown === goal && !busy ? 0 : requestAnimationFrame(frame);
    };
    const wake = () => { if (!raf && !frames && shown !== null) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    pin.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const r = pin.getBoundingClientRect(); hand = [e.clientX - r.left, e.clientY - r.top]; wake(); }, { passive: true });
    pin.addEventListener('pointerleave', () => { hand = null; wake(); });
    const follow = this._film = () => {
      if (frames || L.W !== film.clientWidth || L.H !== safe.offsetHeight) return; // Mid-turn: setup() is about to measure again.
      const t = clamp(-film.getBoundingClientRect().top / (L.H * PACE), -1.25, END + 0.4);
      if (shown === null) { shown = goal = t; draw(t); return; }
      if (t === goal) return;
      goal = t;
      wake();
    };
    // Calm motion: the same four moments, still, one under the other.
    const still = () => {
      frames = document.createElement('div');
      film.querySelectorAll('.opening .s-lead,.opening .s-pay').forEach((e) => e.classList.add('on'));
      [1.3, 2.6, 3.85, 5.3].forEach((t, n) => {
        const f = pin.cloneNode(true); f.className = 'film-frame';
        if (n) { const d = f.querySelector('.deck'); d.removeAttribute('role'); d.removeAttribute('aria-label'); d.setAttribute('aria-hidden', 'true'); }
        f.querySelectorAll('.beat').forEach((b, k) => { if (k !== n) b.remove(); else b.querySelectorAll('.s-lead,.s-pay,.s-after').forEach((e) => { e.classList.remove('gone'); e.classList.add('on'); }); });
        frames.appendChild(f); const els = Array.from(f.querySelectorAll('.pc')); els.forEach((e) => { e._s = null; }); paint(els, t);
      });
      film.appendChild(frames);
      film.classList.add('still');
    };
    // Someone who sets their own wider text spacing, or has a very short window, gets the story as plain text (.film.plain), because the words don't fit the held scene.
    let spaced = false;
    const setup = (resized) => {
      // Phones fire resize when the address bar slides away. The scene is measured without it, so there is nothing to redo.
      if (resized === true && L && L.W === film.clientWidth && L.H === safe.offsetHeight) return;
      if (raf) cancelAnimationFrame(raf); raf = 0;
      if (frames) { frames.remove(); frames = null; }
      film.classList.remove('still');
      const plain = spaced || safe.offsetHeight < 300;
      film.classList.toggle('plain', plain);
      if (plain) { this._film = null; L = null; return; }
      this._film = follow;
      // Turning the phone or resizing mid-story keeps your place in it.
      const keep = resized === true && L && !frames && goal > 0 && goal < END ? goal : null;
      measure(); shown = null;
      if (keep !== null && !this._reduce.matches) window.scrollTo(0, film.getBoundingClientRect().top + window.scrollY + keep * L.H * PACE);
      if (this._reduce.matches) still(); else this._film();
    };
    // Space and Page Up/Down jump almost a whole screen, which could skip a headline, so inside the story they stop at each one.
    const STOPS = [0.98, 2.1, 2.98, END];
    window.addEventListener('keydown', (e) => {
      if (!this._film || frames || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || e.target.closest?.('button,input,textarea,a')) return;
      const d = e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey) ? 1 : e.key === 'PageUp' || (e.key === ' ' && e.shiftKey) ? -1 : 0;
      const top = film.getBoundingClientRect().top, u = -top / (L.H * PACE);
      if (!d || u < -0.05 || u > END + 0.05) return;
      const to = d > 0 ? STOPS.find((s) => s > u + 0.05) : STOPS.slice().reverse().find((s) => s < u - 0.05);
      if (to === undefined) return;
      e.preventDefault();
      window.scrollTo({ top: window.scrollY + top + to * L.H * PACE, behavior: 'smooth' });
    });
    this._filmSetup = setup;
    setup();
    // The cards wait for the hero, then load straight away, so they're ready even for a fast flick down the page.
    this.afterLoad(() => film.querySelectorAll('.pc img').forEach((im) => { im.loading = 'eager'; if (im.decode) im.decode().catch(() => {}); }));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setup());
    // Wider text spacing can arrive after the page has loaded, from a browser add-on. The design's own is tighter than normal.
    const probe = beats[0].querySelector('.s-pay');
    if ('ResizeObserver' in window) new ResizeObserver(() => {
      const c = getComputedStyle(probe), on = parseFloat(c.letterSpacing) > 0 || parseFloat(c.lineHeight) > 1.2 * parseFloat(c.fontSize);
      if (on === spaced) return;
      spaced = on; document.documentElement.classList.toggle('spaced', on); setup();
    }).observe(probe);
    this._reduce.addEventListener('change', () => setup());
  }
  // "build anything." is put together letter by letter, like blocks dropping into place. Once the last one lands it's plain text again.
  initBuild() {
    const h = document.querySelector('[data-build]');
    if (!h || this._reduce.matches || !('IntersectionObserver' in window)) return;
    const full = h.textContent, real = document.createElement('span'), show = document.createElement('span'); let i = 0;
    real.className = 'vh'; real.textContent = full; show.setAttribute('aria-hidden', 'true');
    full.split(' ').forEach((w, k) => {
      if (k) show.append(' ');
      const o = document.createElement('span'); o.className = 'bw';
      for (const ch of w) { const n = document.createElement('span'); n.className = 'bl'; n.textContent = ch; n.style.setProperty('--i', i); n.style.setProperty('--r', [-14, 9, -7, 12, -10][i % 5] + 'deg'); o.append(n); i++; }
      show.append(o);
    });
    h.replaceChildren(real, show);
    show.lastChild.lastChild.addEventListener('transitionend', (e) => { if (e.propertyName === 'transform' && h.closest('.slide').classList.contains('in')) h.textContent = full; });
  }
  // Small screens: the Menu button opens a short stack of section links.
  initMenu() {
    const btn = document.querySelector('.menu-btn'), menu = document.getElementById('menu'), hd = document.querySelector('.top');
    if (!btn || !menu) return;
    // Offsets ignore the header's slide-away transform, so this is right even while the bar is hidden.
    const place = () => menu.style.setProperty('--menu-top', btn.offsetTop + btn.offsetHeight + 'px');
    const set = (open) => {
      if (open) place();
      menu.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
      btn.textContent = open ? 'Close' : 'Menu';
      hd.classList.toggle('menu-open', open);
      document.documentElement.classList.toggle('menu-lock', open);
      // Keyboard and screen reader users stay in the menu too, not in the dimmed page behind it.
      document.querySelectorAll('main, .foot').forEach((e) => { e.inert = open; });
      if (open) { menu.removeAttribute('inert'); menu.setAttribute('aria-hidden', 'false'); }
      else { menu.setAttribute('inert', ''); menu.setAttribute('aria-hidden', 'true'); }
      this._menuOpen = open;
    };
    btn.addEventListener('click', () => set(!this._menuOpen));
    // Tapping the dimmed page around the pills closes the menu.
    menu.addEventListener('click', (e) => { if (e.target === menu) set(false); });
    // Close first so the page can scroll, then the document handler glides to the section.
    menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => set(false)));
    this._menuKey = (e) => { if (e.key === 'Escape' && this._menuOpen) { set(false); btn.focus(); } };
    this._menuResize = () => { if (!this._menuOpen) return; if (window.innerWidth > 760) set(false); else place(); };
    document.addEventListener('keydown', this._menuKey);
    window.addEventListener('resize', this._menuResize);
    window.addEventListener('popstate', () => { if (this._menuOpen) set(false); });
  }
  // Sends the email form without leaving the page.
  initSignup() {
    const form = document.querySelector('form[action="/api/subscribe"]');
    if (!form) return;
    const input = form.querySelector('[type=email]'), note = form.querySelector('.sub-status'), box = form.querySelector('.sub-human');
    let busy = false, human = null, widget = null, code = '', waiting = null, timer = 0;
    const say = (state, text) => {
      form.dataset.state = state; note.textContent = text;
      if (state === 'error') input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    };
    // The bot check (Cloudflare Turnstile) loads when someone starts filling in the form, so nobody else ever touches it.
    // Most people never see it. If Cloudflare isn't sure, it shows a box to tick under the email field.
    const got = (c) => { code = c; clearTimeout(timer); if (waiting) { waiting(c); waiting = null; } };
    const loadHuman = () => human || (human = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.onload = ok; s.onerror = no;
      document.head.appendChild(s);
    }).then(() => {
      widget = window.turnstile.render(box, {
        sitekey: form.dataset.sitekey, appearance: 'interaction-only', theme: 'dark', language: 'en', size: box.clientWidth < 300 ? 'compact' : 'flexible', action: 'subscribe',
        callback: got, 'expired-callback': () => { code = ''; }, 'error-callback': () => { got(''); return true; },
        'before-interactive-callback': () => { box.classList.add('on'); if (busy) say('sending', 'Tick the box to show you’re not a bot.'); },
      });
    }).catch(() => { human = null; throw new Error('Turnstile did not load'); }));
    // The script gets 15 seconds to load. Then this waits for the code, for up to a minute, because someone may have to tick the box.
    const inTime = () => Promise.race([loadHuman(), new Promise((_, no) => setTimeout(no, 15000))]);
    const prove = () => inTime().then(() => code || new Promise((ok) => { waiting = ok; timer = setTimeout(() => got(''), 60000); }));
    form.addEventListener('focusin', () => { loadHuman().catch(() => {}); }, { once: true });

    form.noValidate = true; // The messages below replace the browser's own.
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const wrong = (text) => { say('error', text); input.focus(); };
      if (!input.checkValidity()) return wrong(input.validity.valueMissing ? 'Type your email first.' : 'That email doesn’t look right.');
      busy = true; say('sending', 'Sending…');
      let status = 0;
      try {
        const proof = await prove().catch(() => ''); // Blocked or stuck, usually by an ad blocker, gets the message about that.
        if (!proof) status = 422;
        else {
          say('sending', 'Sending…');
          const body = new URLSearchParams(new FormData(form)); body.set('cf-turnstile-response', proof);
          status = (await fetch(form.action, { method: 'POST', body, headers: { Accept: 'application/json' }, signal: AbortSignal.timeout?.(15000) })).status;
        }
      } catch (err) { status = 0; }
      busy = false; code = '';
      if (widget !== null) window.turnstile.reset(widget); // Each code works once.
      if (status === 200) { say('done', 'Almost there. I just emailed you, so open it and press “Confirm my email”. Can’t see it? Check spam. Already on the list? You’re all set.'); input.value = ''; }
      else if (status === 400) wrong('That email doesn’t look right.');
      else if (status === 422) say('failed', 'The check for bots didn’t work. Try again, or turn off your ad blocker for this page.');
      else if (status === 429) say('failed', 'Too many tries. Wait a minute, then try again.');
      else say('failed', 'That didn’t work, so you’re not signed up yet. Try again in a bit.');
    });
    // The message goes away as soon as they start fixing it.
    input.addEventListener('input', () => { if (!busy && form.dataset.state) say('', ''); });
  }
  initFooter() {
    const cr = document.querySelector('.foot-id small');
    if (cr) cr.textContent = cr.textContent.replace(/\d{4}/, new Date().getFullYear());
    // Clicking the address copies it. Without this script, or when the browser won't copy, it opens a new email instead.
    const em = document.querySelector('.foot-email');
    if (em) {
      const live = document.querySelector('.foot-copied'), address = em.textContent.trim();
      em.setAttribute('role', 'button');
      em.setAttribute('aria-label', 'Copy ' + address);
      em.addEventListener('keydown', (e) => { if (e.key === ' ') { e.preventDefault(); em.click(); } });
      em.addEventListener('click', async (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        let ok = false;
        try { await navigator.clipboard.writeText(address); ok = true; } catch (err) { ok = false; }
        if (!ok) {
          // Some browsers block the clipboard API inside frames: fall back to the older copy command.
          const ta = document.createElement('textarea');
          ta.value = address; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:absolute;left:-9999px';
          document.body.appendChild(ta); ta.select();
          try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
          ta.remove(); em.focus({ preventScroll: true });
        }
        if (!ok) { window.location.href = em.href; return; }
        live.textContent = 'Email address copied.';
        em.dataset.state = 'done';
        clearTimeout(this._copyT);
        this._copyT = setTimeout(() => { em.dataset.state = ''; live.textContent = ''; }, 1800);
      });
    }
    // Boris's local time (Hong Kong, GMT+8), so people know when they're likely to hear back.
    const clk = document.querySelector('.foot-clock');
    if (clk) {
      const hm = clk.querySelector('.clock-hm'), sec = clk.querySelector('.clock-s'), day = clk.querySelector('.clock-day');
      const [hH, hM, hS] = ['.hand.h', '.hand.m', '.hand.s'].map((q) => clk.querySelector(q));
      const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'Asia/Hong_Kong' });
      const pad = (n) => String(n).padStart(2, '0');
      // The second hand's angle only ever grows, so 59 to 0 ticks forward instead of spinning back.
      let lastS = -1, turns = 0;
      const tick = () => {
        const now = new Date(), t = new Date(now.getTime() + 8 * 3600e3);
        const h = t.getUTCHours(), m = t.getUTCMinutes(), s = t.getUTCSeconds();
        if (lastS !== -1 && s < lastS) turns++;
        lastS = s;
        hm.textContent = pad(h) + ':' + pad(m);
        sec.textContent = ':' + pad(s);
        day.textContent = dayFmt.format(now).replace(',', '');
        hH.style.setProperty('--a', ((h % 12) * 30 + m * 0.5) + 'deg');
        hM.style.setProperty('--a', (m * 6 + s * 0.1) + 'deg');
        hS.style.setProperty('--a', (turns * 360 + s * 6) + 'deg');
      };
      tick();
      // Start on the next whole second so the seconds change in step with the real clock.
      this._clockT = setTimeout(() => { tick(); this._clock = setInterval(tick, 1000); }, 1000 - (Date.now() % 1000));
    }
  }
  // Mouse wheel and trackpad scrolling eases toward its target; touch, keys and the scrollbar stay native.
  initSmooth() {
    const fine = window.matchMedia('(pointer: fine)');
    let target = window.scrollY || 0, cur = target, raf = 0, last = 0;
    const max = () => document.documentElement.scrollHeight - window.innerHeight;
    const tick = (t) => {
      const dt = last ? Math.min(64, t - last) : 16.7; last = t;
      cur += (target - cur) * (1 - Math.pow(0.9, dt / 16.7));
      if (Math.abs(target - cur) < 0.5) { cur = target; window.scrollTo(0, cur); raf = 0; last = 0; return; }
      window.scrollTo(0, cur);
      raf = requestAnimationFrame(tick);
    };
    const wheel = (e) => {
      if (e.ctrlKey || this._glide || this._menuOpen || this._reduce.matches || !fine.matches || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      if (!raf) { cur = window.scrollY || 0; target = cur; }
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
      target = Math.max(0, Math.min(max(), target + dy));
      if (!raf) raf = requestAnimationFrame(tick);
    };
    // Any other scroll (keys, scrollbar, a jump) takes over from the easing.
    const sync = () => {
      const y = window.scrollY || 0;
      if (raf && Math.abs(y - cur) > 3) { cancelAnimationFrame(raf); raf = 0; last = 0; }
      if (!raf) { cur = target = y; }
    };
    window.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('scroll', sync, { passive: true });
  }
  // Runs on every scroll. Measure first, change things afterwards: mixing the two makes the browser work the page out again in the same frame.
  update() {
    const $ = (q) => document.querySelector(q);
    const e = this._els || (this._els = {
      hd: $('.top'), copy: $('.herocopy'), hero: $('.hero'), about: $('#about'), shot: $('.shot'), motion: $('.motion'), foot: $('.foot'),
      ids: ['about', 'story', 'larpcrew', 'build'].map((id) => document.getElementById(id)).filter(Boolean),
      links: Array.from(document.querySelectorAll('.nav a[href^="#"], .menu nav a[href^="#"]')),
    });
    const y = window.scrollY || 0, vh = window.innerHeight, d = y - (this._lastY || 0);
    const heroH = e.hero ? e.hero.offsetHeight : 0;
    const parts = [...(this._themed || []), e.foot].filter(Boolean).map((el) => { const r = el.getBoundingClientRect(); return { theme: el === e.foot ? 'light' : el.dataset.theme, top: r.top, bottom: r.bottom }; });
    const across = (line) => parts.filter((r) => r.top <= line && r.bottom > line);
    const now = y > (e.hero ? heroH - vh * 0.6 : 120);
    // On the photo the bar has no background, so it must never sit on top of the name.
    const words = !now && y > 8 && e.copy && e.hd ? e.copy.getBoundingClientRect() : null, clash = !!words && words.top < e.hd.offsetHeight && words.bottom > 0;
    let at = 'top';
    if (now) e.ids.forEach((el) => { if (el.getBoundingClientRect().top <= vh * 0.5) at = el.id; });
    const q = e.about && !this._reduce.matches ? Math.min(1, Math.max(0, 1 - e.about.getBoundingClientRect().top / vh)) : 0;

    if (e.hd) {
      e.hd.classList.toggle('scrolled', now);
      if (!this._scrolledOnce && y > 4) {
        this._scrolledOnce = true;
        (this._hintTimers || []).forEach(clearTimeout);
        const h = $('.hint');
        if (h && !h.hidden) { h.classList.add('out'); setTimeout(() => { h.hidden = true; }, 450); }
      }
      // Match the bar to the slide under it, and mark the section being read.
      const under = across(30).pop();
      e.hd.classList.toggle('dark', !!under && under.theme === 'dark');
      if (at !== this._at) {
        this._at = at;
        e.links.forEach((a) => {
          const on = a.getAttribute('href') === '#' + at;
          a.classList.toggle('on', on);
          if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
        });
      }
      if (clash && !e.hd.contains(document.activeElement)) e.hd.classList.add('hide');
      else if (y <= 120 || d < -6) e.hd.classList.remove('hide');
      else if (d > 8 && !e.hd.contains(document.activeElement)) e.hd.classList.add('hide');
      this._lastY = y;
    }
    // The hero photo eases back while About comes up over it. New browsers do it in the stylesheet, so this is for older ones with a mouse.
    if (this._easeBack === undefined) this._easeBack = !(window.CSS && CSS.supports('animation-timeline', 'scroll()')) && window.matchMedia('(hover: hover)').matches;
    if (this._easeBack && e.shot && q !== this._q) e.shot.style.setProperty('--q', q.toFixed(3));
    this._q = q;
    if (e.motion) e.motion.classList.toggle('gone', q > 0.2);
    // Colour the page behind everything like the section across the middle of the screen. Safari paints its own bars with it.
    const over = across(vh / 2)[0], root = document.documentElement.classList;
    root.toggle('on-light', !!over && over.theme === 'light');
    root.toggle('on-dark', !!over && over.theme === 'dark');
    // The cards go last, because they move on every frame.
    if (this._film) this._film();
  }
}

try {
  new Page().start();
  document.documentElement.dataset.ready = '';
} catch (err) {
  document.documentElement.classList.remove('js');
  console.error(err);
}
