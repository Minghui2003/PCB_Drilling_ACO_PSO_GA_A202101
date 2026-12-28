// Lays the copper traces of the finished board on a 0.5 mm grid and saves them, so the page only has to draw them.
// Every trace keeps clear of the others, of the 20 holes, of the parts and of the gold route.
import { writeFileSync } from 'node:fs';
import { HOLES, ROUTES } from '../src/sim.js';
import * as L from '../src/layout.js';
const G = 0.5, W = Math.round((L.EDGE.x1 - L.EDGE.x0) / G) + 1, H = Math.round((L.EDGE.y1 - L.EDGE.y0) / G) + 1, busy = new Uint8Array(W * H);
const cx = (x) => Math.round((x - L.EDGE.x0) / G), cy = (y) => Math.round((y - L.EDGE.y0) / G), id = (i, j) => j * W + i, mm = (c) => [L.EDGE.x0 + (c % W) * G, L.EDGE.y0 + ((c / W) | 0) * G];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mark = (f, x0, y0, x1, y1) => { for (let j = Math.max(0, cy(y0)); j <= Math.min(H - 1, cy(y1)); j++) for (let i = Math.max(0, cx(x0)); i <= Math.min(W - 1, cx(x1)); i++) { const [x, y] = mm(id(i, j)); if (f(x, y)) busy[id(i, j)] = 1; } };
const rect = (x, y, w, h) => mark(() => 1, x - w / 2, y - h / 2, x + w / 2, y + h / 2), disc = (x, y, r) => mark((a, b) => Math.hypot(a - x, b - y) <= r, x - r, y - r, x + r, y + r);
const seg = (a, b, r) => mark((x, y) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) <= r; }, Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r);
mark((x, y) => x < L.EDGE.x0 + 1.5 || x > L.EDGE.x1 - 1.5 || y < L.EDGE.y0 + 1.5 || y > L.EDGE.y1 - 1.5, L.EDGE.x0, L.EDGE.y0, L.EDGE.x1, L.EDGE.y1);
const P = [0, ...ROUTES[1].tour, 0].map((h) => (h ? HOLES[h] : [0, 0])); P.slice(1).forEach((b, i) => seg(P[i], b, 1.7));
for (const h in HOLES) { disc(...HOLES[h], 3.2); } disc(0, 0, 5); L.MOUNTS.forEach((m) => disc(...m, 5)); rect(L.NAME.x, L.NAME.y, L.NAME.w, L.NAME.h);
const pins = [];
for (const q of L.QFP) { rect(q.x, q.y, q.s + 3.4, q.s + 3.4); for (let k = 0; k < q.n; k++) for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const o = (k - (q.n - 1) / 2) * 1, r = q.s / 2 + 2; pins.push({ x: q.x + (dx ? dx * r : o), y: q.y + (dy ? dy * r : o), dx, dy, far: 1 }); } }
for (const q of L.SOIC) { rect(q.x, q.y, q.w + 3, q.l + 1); for (let k = 0; k < q.n; k++) for (const s of [-1, 1]) pins.push({ x: q.x + s * (q.w / 2 + 2), y: q.y + (k - (q.n - 1) / 2) * 1.27, dx: s, dy: 0, far: 1 }); }
for (const [x, y, r] of L.CANS) { rect(x, y, r * 2.2, r * 2.2); for (const s of [-1, 1]) pins.push({ x: x + s * (r * 1.1 + 0.5), y, dx: s, dy: 0 }); }
rect(L.XTAL[0], L.XTAL[1], 11, 5); for (const s of [-1, 1]) pins.push({ x: L.XTAL[0] + s * 3, y: L.XTAL[1] - 3, dx: 0, dy: -1 });
rect(L.USB.x, L.USB.y, 9, 11); for (let k = 0; k < 6; k++) pins.push({ x: L.USB.x - 5, y: L.USB.y - 2.5 + k, dx: -1, dy: 0, far: 1 });
rect(L.HEADER.x + ((L.HEADER.n - 1) * L.HEADER.p) / 2, L.HEADER.y, L.HEADER.n * L.HEADER.p, 3); for (let k = 0; k < L.HEADER.n; k++) pins.push({ x: L.HEADER.x + k * L.HEADER.p, y: L.HEADER.y - 2, dx: 0, dy: -1, far: 1 });
rect(L.FINGERS.x + ((L.FINGERS.n - 1) * L.FINGERS.p) / 2, L.EDGE.y0 + 4, L.FINGERS.n * L.FINGERS.p, 8); for (let k = 0; k < L.FINGERS.n; k++) pins.push({ x: L.FINGERS.x + k * L.FINGERS.p, y: L.EDGE.y0 + 8.5, dx: 0, dy: 1, far: 1 });
for (const [x, y] of L.LEDS) { rect(x, y, 2.6, 3.6); pins.push({ x, y: y - 2.3, dx: 0, dy: -1 }); }
for (const [x, y, t] of L.CHIPS) { rect(x, y, t ? 2 : 3.6, t ? 3.6 : 2); for (const s of [-1, 1]) pins.push(t ? { x, y: y + s * 2.4, dx: 0, dy: s } : { x: x + s * 2.4, y, dx: s, dy: 0 }); }
const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], traces = [], vias = [], held = new Map();
pins.forEach((p, i) => { p.c = id(cx(p.x), cy(p.y)); for (const q of [0, 1]) { const c = id(cx(p.x) + p.dx * q, cy(p.y) + p.dy * q); if (!held.has(c)) held.set(c, i); } });
// shortest octagonal path with a price on corners; it ends at a free spot for a via, far enough along the wanted direction
function route(p, n) {
  const start = p.c, N8 = W * H * 8, cost = new Map(), from = new Map(), heap = [], want = p.far ? 9 + rnd() * 24 : 3 + rnd() * 5, side = (rnd() - 0.5) * 1.6, gx = p.x + (p.dx + p.dy * side) * want, gy = p.y + (p.dy + p.dx * side) * want;
  const push = (f, s) => { heap.push([f, s]); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let a = 2 * i + 1; if (a >= heap.length) break; if (a + 1 < heap.length && heap[a + 1][0] < heap[a][0]) a++; if (heap[i][0] <= heap[a][0]) break; [heap[a], heap[i]] = [heap[i], heap[a]]; i = a; } } return t; };
  const est = (c) => { const [x, y] = mm(c); return Math.hypot(x - gx, y - gy) / G; }, d0 = D.findIndex(([a, b]) => a === p.dx && b === p.dy), s0 = start * 8 + d0; cost.set(s0, 0); push(est(start), s0); let end = -1, best = 1e9;
  for (let it = 0; heap.length && it < 26000; it++) {
    const [, s] = pop(), c = (s / 8) | 0, d = s % 8, g = cost.get(s), e = est(c);
    if (g > 5 && e < best && clear(c, 2, n)) { best = e; end = s; if (e < 1.6) break; }
    for (const t of [0, 1, -1]) { const k = (d + t + 8) % 8, [a, b] = D[k], i = (c % W) + a, j = ((c / W) | 0) + b; if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) continue; const q = id(i, j); if (busy[q] || (held.has(q) && held.get(q) !== n)) continue; const v = g + (a && b ? 1.414 : 1) + (t ? 2.2 : 0), z = q * 8 + k; if (v < (cost.get(z) ?? 1e9)) { cost.set(z, v); from.set(z, s); push(v + est(q), z); } }
  }
  if (end < 0) return; const path = []; for (let s = end; s != null; s = from.get(s)) path.push((s / 8) | 0); path.reverse(); const pts = path.map(mm), keep = pts.filter((q, i) => !i || i === pts.length - 1 || Math.abs((q[0] - pts[i - 1][0]) - (pts[i + 1][0] - q[0])) + Math.abs((q[1] - pts[i - 1][1]) - (pts[i + 1][1] - q[1])) > 1e-6);
  for (const c of path) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) busy[c + a + b * W] = 1; const v = pts.at(-1); disc(...v, 1.5); keep[0] = [+(p.x - p.dx * 0.7).toFixed(2), +(p.y - p.dy * 0.7).toFixed(2)]; traces.push(keep.flat()); vias.push(v);
}
const clear = (c, r, n) => { for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const q = c + a + b * W; if (busy[q] || (held.has(q) && held.get(q) !== n)) return false; } return true; };
pins.map((p, i) => [p.far ? rnd() : 1 + rnd(), p, i]).sort((a, b) => a[0] - b[0]).forEach(([, p, i]) => route(p, i));
for (let k = 0; k < 400; k++) { const c = id(4 + ((rnd() * (W - 8)) | 0), 4 + ((rnd() * (H - 8)) | 0)); if (clear(c, 3, -1)) { const v = mm(c); vias.push(v); disc(...v, 3 + rnd() * 5); } } // stitching vias
writeFileSync(new URL('../src/traces.json', import.meta.url), JSON.stringify({ traces, vias }));
console.log(`${traces.length} of ${pins.length} pins routed, ${vias.length} vias`);
