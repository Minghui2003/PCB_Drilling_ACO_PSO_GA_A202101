import { LABEL } from './shots.js';
import { data, HOLES, routeLength, batchTime } from './sim.js';

export const COL = { NN: '#6b7284', ACO: '#c04a15', PSO: '#1a2ecb', GA: '#6f86dd' };
const NS = 'http://www.w3.org/2000/svg';
export function el(tag, a = {}, parent, text) { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; parent?.append(e); return e; }
const svg = (box, w, h, label) => { box.replaceChildren(); return el('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': label }, box); };

export function routeMap(box) {
  const s = svg(box, 200, 190, 'Plan of the route'), y = (v) => 180 - v, pt = (h) => (h ? HOLES[h] : [0, 0]);
  el('rect', { x: 0, y: 0, width: 176, height: 188, fill: '#e6b597' }, s);
  const g = el('g', { transform: 'translate(6 1)' }, s);
  const base = el('polyline', { fill: 'none', stroke: '#0c1230', 'stroke-width': 0.8, 'stroke-dasharray': '2 2', opacity: 0.55 }, g), done = el('polyline', { fill: 'none', stroke: '#fff', 'stroke-width': 2, 'stroke-linejoin': 'round' }, g);
  const c = {}; for (const h in HOLES) { const [a, b] = HOLES[h]; c[h] = el('circle', { cx: a, cy: y(b), r: 2.6, 'stroke-width': 1, stroke: '#0c1230', fill: '#e2b295' }, g); el('text', { x: a + (LABEL[h] ?? [4, 5.4])[0], y: y(b) - (LABEL[h] ?? [4, 5.4])[1] + 2.4, 'font-size': 7, 'font-weight': 650, fill: '#0c1230' }, g, h); }
  el('rect', { x: -2.5, y: y(0) - 2.5, width: 5, height: 5, fill: '#0c1230' }, g);
  const tip = el('circle', { r: 3.4, fill: '#c04a15', stroke: '#fff', 'stroke-width': 1.2 }, g);
  return (tour, o) => {
    const p = [0, ...tour, 0].map(pt); base.setAttribute('points', p.map(([a, b]) => `${a},${y(b)}`).join(' '));
    // stops passed so far, then the live position
    const n = o.kind === 'handling' ? 21 : o.kind === 'drill' ? tour.indexOf(o.to) + 1 : o.holes;
    done.setAttribute('points', [...p.slice(0, n + 1), [o.x, o.y]].map(([a, b]) => `${a},${y(b)}`).join(' '));
    tour.forEach((h, i) => c[h].setAttribute('fill', i < o.holes ? '#fff' : '#e2b295')); tip.setAttribute('cx', o.x); tip.setAttribute('cy', y(o.y));
  };
}

export function convergence(box) {
  const W = 560, H = 270, L = 48, R = 74, T = 12, B = 34, lo = 700, hi = 2100, X = (e) => L + (e / 3000) * (W - L - R), Y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const s = svg(box, W, H, 'Mean best distance so far against routes tested, for the three methods');
  for (const v of [800, 1200, 1600, 2000]) { el('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: '#0c123022' }, s); el('text', { x: L - 8, y: Y(v) + 5, 'text-anchor': 'end' }, s, v); }
  for (const v of [0, 1000, 2000, 3000]) el('text', { x: X(v), y: H - 12, 'text-anchor': 'middle' }, s, v);
  el('line', { x1: L, x2: W - R, y1: Y(data.nn.len), y2: Y(data.nn.len), stroke: COL.NN, 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }, s);
  const lines = {}, labY = { ACO: 795.6, GA: 960, PSO: 1130 };
  for (const m of ['PSO', 'GA', 'ACO']) {
    lines[m] = el('polyline', { fill: 'none', stroke: COL[m], 'stroke-width': 2.5, 'stroke-linejoin': 'round', points: data.curves[m].map((v, i) => `${X(data.curveX[i]).toFixed(1)},${Y(v).toFixed(1)}`).join(' ') }, s);
    el('text', { x: W - R + 8, y: Y(labY[m]) + 5, class: 'k', style: `fill:${m === 'GA' ? '#4a62c4' : COL[m]}` }, s, m);
  }
  el('text', { x: W - R - 4, y: Y(data.nn.len) - 74, 'text-anchor': 'end' }, s, 'Dashed: nearest neighbour, 1044.19 mm');
  const cur = el('line', { y1: T, y2: H - B, stroke: '#0c1230' }, s), dot = el('circle', { r: 6, stroke: '#fff', 'stroke-width': 2 }, s);
  return (m, e) => {
    let i = data.curveX.findIndex((x) => x >= e); if (i < 1) i = 1; const a = data.curveX[i - 1], b = data.curveX[i], k = Math.max(0, (e - a) / (b - a)), v = data.curves[m][i - 1] * (1 - k) + data.curves[m][i] * k;
    cur.setAttribute('x1', X(e)); cur.setAttribute('x2', X(e)); dot.setAttribute('cx', X(e)); dot.setAttribute('cy', Y(v)); dot.setAttribute('fill', COL[m]);
    for (const q in lines) lines[q].setAttribute('opacity', q === m ? 1 : 0.35); return v;
  };
}

export function dots(box, onPick) {
  const W = 560, H = 262, L = 48, R = 16, X = (v) => L + ((v - 760) / 460) * (W - L - R), rows = { ACO: 66, GA: 148, PSO: 200 };
  const s = svg(box, W, H, 'Final distance of all thirty runs'); s.setAttribute('role', 'group');
  el('rect', { x: X(760), y: 14, width: X(900) - X(760), height: 218, fill: '#e6eaf0' }, s); el('text', { x: X(900) + 6, y: 24 }, s, 'up to 900 mm finishes on time');
  for (const v of [800, 900, 1000, 1100, 1200]) el('text', { x: X(v), y: 254, 'text-anchor': 'middle' }, s, v === 1200 ? '1200 mm' : v);
  const all = [];
  for (const m in rows) {
    el('text', { x: 0, y: rows[m] + 5, class: 'k', style: `fill:${m === 'GA' ? '#4a62c4' : COL[m]}` }, s, m);
    const put = [];
    for (const r of data.trials.filter((t) => t.method === m)) {
      const x = X(r.len); let k = 0; while (put.some(([a, b]) => Math.abs(a - x) < 13 && b === k)) k++; put.push([x, k]);
      const y = rows[m] + (k ? (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 11.5 : 0);
      const c = el('circle', { cx: x, cy: y, r: 6, fill: COL[m], stroke: '#fff', 'stroke-width': 1.5, class: 'dot', tabindex: 0, role: 'button', 'aria-label': `${m} seed ${r.seed}, ${r.len.toFixed(2)} mm` }, s);
      el('title', {}, c, `${m} seed ${r.seed}: ${r.len.toFixed(2)} mm`);
      const go = () => { all.forEach((q) => { q.setAttribute('r', 6); q.setAttribute('stroke', '#fff'); }); c.setAttribute('r', 8); c.setAttribute('stroke', '#0c1230'); onPick(r); };
      c.addEventListener('click', go); c.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); c.go = go; all.push(c);
    }
  }
  return all[0];
}

export function bars(box, routes) {
  return (st) => {
    const W = 560, H = 216, L = 142, R = 86, t = routes.map((r) => batchTime(r.tour, st)), max = Math.max(150, ...t.map((v) => v * 1.02)), X = (v) => L + (v / max) * (W - L - R);
    const s = svg(box, W, H, 'Time to finish the job for each route');
    routes.forEach((r, i) => {
      const y = 16 + i * 44, late = t[i] > st.deadline + 1e-9;
      el('text', { x: 0, y: y + 19, class: 'k' }, s, r.label);
      el('rect', { x: L, y, width: X(Math.min(t[i], st.deadline)) - L, height: 26, fill: COL[r.id] }, s);
      if (late) el('rect', { x: X(st.deadline) + 1, y: y + 1, width: Math.max(0, X(t[i]) - X(st.deadline) - 1), height: 24, fill: '#fff', stroke: '#b3141c', 'stroke-width': 2 }, s);
      el('text', { x: W, y: y + 19, class: 'k', 'text-anchor': 'end', ...(late && { style: 'fill:#b3141c' }) }, s, `${t[i].toFixed(2)} min`);
    });
    el('line', { x1: X(st.deadline), x2: X(st.deadline), y1: 6, y2: 188, stroke: '#0c1230', 'stroke-width': 2 }, s); el('text', { x: X(st.deadline), y: 208, 'text-anchor': 'middle', class: 'k' }, s, `${st.deadline} minute limit`);
    return t;
  };
}
export { routeLength };
