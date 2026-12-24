// Makes two seamless paper textures: a lit height map of pulp, tooth and thousands of curved fibres. Every number is ours, no scan or stock.
import { writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const N = +(process.argv[2] || 1200), out = process.argv[3] || '.', K = +(process.argv[4] || 1); let seed = 20261223;
const R = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const G = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.28318 * R());
const M = (v) => ((v % N) + N) % N, F = () => new Float32Array(N * N);
const blur = (a, r) => { // two passes of a wrapping box blur
  for (let p = 0; p < 2; p++) for (const [s, o] of [[1, N], [N, 1]]) { const b = F(), w = 2 * r + 1; for (let l = 0; l < N; l++) { let c = 0; for (let k = -r; k <= r; k++) c += a[l * o + M(k) * s]; for (let i = 0; i < N; i++) { b[l * o + i * s] = c / w; c += a[l * o + M(i + r + 1) * s] - a[l * o + M(i - r) * s]; } } a = b; } return a; };
const unit = (a) => { let m = 0, v = 0; for (const x of a) m += x; m /= a.length; for (const x of a) v += (x - m) ** 2; v = Math.sqrt(v / a.length); return a.map((x) => (x - m) / v); };
const noise = (r) => { let a = F(); for (let i = 0; i < a.length; i++) a[i] = G(); return unit(r ? blur(a, r) : a); };
const fibres = (n, len, wid, amp) => { const a = F(); for (let f = 0; f < n; f++) { let x = R() * N, y = R() * N, d = R() * 6.283, c = G() * .012; const L = len * (.35 + 1.3 * R()), w = wid * (.7 + .7 * R()), h = amp * (.4 + .6 * R()), q = Math.ceil(w * 2);
  for (let t = 0; t < L; t++) { const e = h * Math.min(1, t / 9, (L - t) / 9), X = Math.floor(x), Y = Math.floor(y); for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const D = ((X + i - x) ** 2 + (Y + j - y) ** 2) / (w * w), g = e * Math.exp(-D), k = M(Y + j) * N + M(X + i); if (g > a[k]) a[k] = g; } c += G() * .0016; d += c + G() * .02; x += Math.cos(d); y += Math.sin(d); } } return a; };
const tooth = noise(2), pulp = noise(8), cloud = noise(46), fine = noise(0), fa = fibres(N * N / 150, 60, 1.05, 1), fb = fibres(N * N / 1600, 130, 1.6, 1.4), h = F();
for (let i = 0; i < h.length; i++) h[i] = .5 * tooth[i] + .8 * pulp[i] + .1 * fine[i] + .75 * fa[i] + 1.05 * fb[i];
const H = h.map((v, i) => { const x = i % N, y = (i - x) / N; return .5 * v + .125 * (h[y * N + M(x + 1)] + h[y * N + M(x - 1)] + h[M(y + 1) * N + x] + h[M(y - 1) * N + x]); }); // Light from the top left, like the cards.
let lit = F(); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const g = (dx, dy) => H[M(y + dy) * N + M(x + dx)]; lit[y * N + x] = (g(1, 1) - g(-1, -1)) + .5 * (g(1, 0) - g(-1, 0)) + .7 * (g(0, 1) - g(0, -1)); }
lit = unit(lit); const cav = unit(blur(H, 2).map((v, i) => H[i] - v)), fleck = fibres(N * N / 26000, 34, 1.1, 1);
const make = (name, base, s, c, v, fl, q) => { const b = Buffer.alloc(N * N * 3), m = [0, 0, 0]; let lo = 255, hi = 0, sd = 0;
  for (let i = 0; i < N * N; i++) { let k = 1 + K * (s * Math.max(-2.6, Math.min(2.6, lit[i])) + c * cav[i] + v * cloud[i]) - fl * fleck[i] * K; for (let j = 0; j < 3; j++) { const x = Math.max(0, Math.min(255, base[j] * k + (R() - .5))); b[i * 3 + j] = Math.round(x); m[j] += x; } const g = b[i * 3 + 1]; lo = Math.min(lo, g); hi = Math.max(hi, g); }
  writeFileSync(`${out}/${name}.ppm`, Buffer.concat([Buffer.from(`P6\n${N} ${N}\n255\n`), b])); execFileSync('cwebp', ['-quiet', '-q', String(q), '-m', '6', `${out}/${name}.ppm`, '-o', `${out}/${name}.webp`]);
  console.log(name, 'mean', m.map((x) => (x / N / N).toFixed(1)).join(','), 'green', lo, hi); };
make('paper-off-white', [249, 244, 234], .0165, .006, .004, .09, 80);
make('paper-forest', [17, 44.5, 35.5], .088, .03, .024, -.3, 84);
