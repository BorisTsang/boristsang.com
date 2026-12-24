// Makes a seamless card-table felt: a dense mat of short, fuzzy wool fibres. Every number is ours, no scan or stock.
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

// Wool: every fibre has its own shade, lies over the ones before it, and curls. Drawn dense enough to hide the ground.
const V = F(), Z = F(); for (let i = 0; i < V.length; i++) V[i] = 0;
const wool = (n, len, wid, spread, cover, lie) => { for (let f = 0; f < n; f++) { let x = R() * N, y = R() * N, d = (R() < lie ? .55 + G() * .55 : R() * 6.283), c = G() * .03; const L = len * (.4 + 1.2 * R()), w = wid * (.7 + .6 * R()), t0 = G() * spread, q = Math.ceil(w * 1.8);
  for (let t = 0; t < L; t += .8) { const e = cover * Math.min(1, t / 5, (L - t) / 5), X = Math.floor(x), Y = Math.floor(y); for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const dx = X + i - x, dy = Y + j - y, D = (dx * dx + dy * dy) / (w * w); if (D > 3) continue; const a = e * Math.exp(-D * 1.4), k = M(Y + j) * N + M(X + i), side = (-dx - dy) / w * .35; V[k] = V[k] * (1 - a) + (t0 + side) * a; } c += G() * .008; c *= .98; d += c; x += Math.cos(d) * .8; y += Math.sin(d) * .8; } } };
wool(N * N / 22, 11, 1.25, 1, .6, .35); wool(N * N / 26, 14, .95, 1.1, .6, .35); wool(N * N / 1500, 26, .7, 1.25, .55, .1);
const fine = noise(0), mott = noise(7), cloud = noise(60), lit = unit(V);
const make = (name, base, a, g, m, c, q) => { const b = Buffer.alloc(N * N * 3), t = [0, 0, 0]; let lo = 255, hi = 0, sum = 0; const k = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) { k[i] = Math.exp(K * (a * Math.max(-2.4, Math.min(2.8, lit[i])) + g * fine[i] + m * mott[i] + c * cloud[i])); sum += k[i]; } sum /= N * N;
  for (let i = 0; i < N * N; i++) { const z = k[i] / sum; for (let j = 0; j < 3; j++) { const x = Math.max(0, Math.min(255, base[j] * (j === 1 ? z : 1 + (z - 1) * 1.05) + R() - .5)); b[i * 3 + j] = Math.round(x); t[j] += x; } lo = Math.min(lo, b[i * 3 + 1]); hi = Math.max(hi, b[i * 3 + 1]); }
  writeFileSync(`${out}/${name}.ppm`, Buffer.concat([Buffer.from(`P6\n${N} ${N}\n255\n`), b])); execFileSync('cwebp', ['-quiet', '-q', String(q), '-m', '6', '-sharp_yuv', `${out}/${name}.ppm`, '-o', `${out}/${name}.webp`]);
  console.log(name, 'mean', t.map((x) => (x / N / N).toFixed(1)).join(','), 'green', lo, hi); };
make('felt-forest', [16, 47, 36], .165, .06, .045, .02, 72);
make('felt-table', [15, 57, 42], .165, .06, .045, .02, 72);
