// Timing and motion model. The numbers on screen and the 3D machine both read from here.
import data from './data.json' with { type: 'json' };

export { data };
export const HOLES = data.holes;
export const N = 20;
export const M = data.machine;

// what one 0.20 s drilling cycle holds, 0.8 mm bit in FR-4 (Union Tool table: 57,000 rpm,
// 1.71 m/min infeed, 25.4 m/min retract, 0.7 mm into the backup board)
export const BIT = { dia: 0.8, rpm: 57000, feed: 28.5, retract: 25400 / 60, lift: 2.0, gap: 0.3, entry: 0.2, board: 1.6, backup: 0.7 };
export const STROKE = BIT.gap + BIT.entry + BIT.board + BIT.backup;
const feedT = STROKE / BIT.feed, upT = STROKE / BIT.retract;
export const DRILL_STEPS = [
  { id: 'settle', t: 0.03 },
  { id: 'clamp', t: 0.036 },
  { id: 'feed', t: feedT },
  { id: 'retract', t: upT },
  { id: 'release', t: 0.2 - 0.066 - feedT - upT },
];

const pt = (h) => (h === 0 ? [0, 0] : HOLES[h]);
export const gap = (a, b) => Math.hypot(pt(a)[0] - pt(b)[0], pt(a)[1] - pt(b)[1]);

export function checkRoute(tour) {
  const dup = [...new Set(tour.filter((h, i) => tour.indexOf(h) !== i))];
  const missing = Object.keys(HOLES).map(Number).filter((h) => !tour.includes(h));
  if (tour.length !== N || dup.length || missing.length || tour.some((h) => !HOLES[h]))
    throw new Error(`invalid route: duplicate [${dup}], missing [${missing}]`);
}

export function routeLength(tour) {
  checkRoute(tour);
  const p = [0, ...tour, 0];
  let L = 0;
  for (let i = 1; i < p.length; i++) L += gap(p[i - 1], p[i]);
  return L;
}

// acc in mm/s², 0 means the brief's constant speed
export function moveTime(d, speed, acc = 0) {
  if (!acc) return d / speed;
  return d >= (speed * speed) / acc ? d / speed + speed / acc : 2 * Math.sqrt(d / acc);
}
// distance covered after t seconds of a move
export function moveAt(t, d, speed, acc = 0) {
  if (!acc) return [Math.min(d, speed * t), speed];
  const T = moveTime(d, speed, acc);
  t = Math.min(t, T);
  const top = d >= (speed * speed) / acc ? speed : Math.sqrt(d * acc);
  const ta = top / acc;
  if (t < ta) return [0.5 * acc * t * t, acc * t];
  if (t > T - ta) return [d - 0.5 * acc * (T - t) ** 2, acc * (T - t)];
  return [0.5 * acc * ta * ta + top * (t - ta), top];
}

export const defaults = () => ({ speed: M.speed, drill: M.drill, handling: M.handling, boards: M.boards, deadline: M.deadline, acc: 0 });

export function cycleTime(tour, s) {
  const p = [0, ...tour, 0];
  let t = N * s.drill + s.handling;
  if (!s.acc) return t + routeLength(tour) / s.speed;
  for (let i = 1; i < p.length; i++) t += moveTime(gap(p[i - 1], p[i]), s.speed, s.acc);
  return t;
}
export const batchTime = (tour, s) => (s.boards * cycleTime(tour, s)) / 60;

// Z of the bit tip and the pressure foot, in mm above the board surface, u = 0..1 through one drilling cycle
export function drillPose(u) {
  let t = u * 0.2, i = 0;
  while (i < DRILL_STEPS.length - 1 && t > DRILL_STEPS[i].t) t -= DRILL_STEPS[i++].t;
  const { id, t: T } = DRILL_STEPS[i];
  const k = Math.min(1, Math.max(0, t / T)), e = k * k * (3 - 2 * k);
  const top = BIT.gap + BIT.entry; // tip height when the foot touches
  if (id === 'settle') return { id, tip: top + BIT.lift, foot: BIT.lift };
  if (id === 'clamp') return { id, tip: top + BIT.lift * (1 - e), foot: BIT.lift * (1 - e) };
  if (id === 'feed') return { id, tip: top - STROKE * k, foot: 0 };
  if (id === 'retract') return { id, tip: top - STROKE * (1 - k), foot: 0 };
  return { id, tip: top + BIT.lift * e, foot: BIT.lift * e };
}

export class Cycle {
  constructor(tour, s = defaults()) {
    this.tour = tour;
    this.s = { ...s };
    this.path = [0, ...tour, 0];
    this.length = routeLength(tour);
    this.seg = [];
    let t = 0, dist = 0;
    for (let i = 1; i < this.path.length; i++) {
      const a = this.path[i - 1], b = this.path[i], d = gap(a, b), T = moveTime(d, s.speed, s.acc);
      this.seg.push({ kind: 'move', a, b, d, t0: t, T, dist, holes: i - 1 });
      t += T; dist += d;
      if (b) { this.seg.push({ kind: 'drill', a: b, b, d: 0, t0: t, T: s.drill, dist, holes: i - 1 }); t += s.drill; }
    }
    this.tDone = t; // back at home
    this.seg.push({ kind: 'handling', a: 0, b: 0, d: 0, t0: t, T: s.handling, dist, holes: N });
    this.total = t + s.handling;
  }
  at(t) {
    t = Math.min(Math.max(t, 0), this.total);
    let lo = 0, hi = this.seg.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.seg[m].t0 <= t) lo = m; else hi = m - 1; }
    const g = this.seg[lo], [ax, ay] = pt(g.a), [bx, by] = pt(g.b), dt = t - g.t0;
    const top = BIT.gap + BIT.entry + BIT.lift;
    const o = { t, kind: g.kind, from: g.a, to: g.b, x: ax, y: ay, vx: 0, vy: 0, v: 0, dist: g.dist, holes: g.holes, tip: top, foot: BIT.lift, step: g.kind, u: g.T ? dt / g.T : 1 };
    if (g.kind === 'move' && g.d) {
      const [s, v] = moveAt(dt, g.d, this.s.speed, this.s.acc);
      o.x = ax + ((bx - ax) * s) / g.d; o.y = ay + ((by - ay) * s) / g.d;
      o.vx = (v * (bx - ax)) / g.d; o.vy = (v * (by - ay)) / g.d; o.v = v; o.dist = g.dist + s;
    } else if (g.kind === 'drill') {
      const p = drillPose(o.u);
      o.tip = p.tip; o.foot = p.foot; o.step = p.id;
      if (p.id === 'retract' || p.id === 'release') o.holes++;
    }
    return o;
  }
  // time when the drill arrives at stop i of the path
  arrive(i) { return this.seg.filter((g) => g.kind === 'move')[i - 1].t0 + this.seg.filter((g) => g.kind === 'move')[i - 1].T; }
}

export const trial = (m, seed) => data.trials.find((r) => r.method === m && r.seed === seed);
export const ROUTES = [
  { id: 'NN', name: 'Nearest neighbour', label: 'Nearest neighbour', seed: null, tour: data.nn.tour },
  ...['ACO', 'PSO', 'GA'].map((m) => ({ id: m, name: m, seed: data.search[m].seed, label: `${m}, seed ${data.search[m].seed}`, tour: trial(m, data.search[m].seed).tour })),
];

// Excellon drill program in visiting order
export function excellon(r) {
  const f = (v) => v.toFixed(3);
  return ['M48', `; ${r.label}`, `; route ${routeLength(r.tour).toFixed(2)} mm, H = X0 Y0`, 'METRIC,TZ', 'FMAT,2', `T01C${BIT.dia.toFixed(3)}F${(BIT.feed * 0.06).toFixed(2)}S57`, '%', 'G90', 'G05', 'T01',
    ...r.tour.map((h) => `X${f(HOLES[h][0])}Y${f(HOLES[h][1])}`), 'X0.000Y0.000', 'T00', 'M30', ''].join('\n');
}
