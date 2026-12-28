import { data, HOLES, routeLength, batchTime } from './sim.js';

export const COL = { NN: '#a19b94', ACO: '#e9a277', PSO: '#8fb8dc', GA: '#c3a4d6' };
const NS = 'http://www.w3.org/2000/svg';
export function el(tag, a = {}, parent, text) { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; parent?.append(e); return e; }
const svg = (box, w, h, label) => { box.replaceChildren(); return el('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': label }, box); };

// small plan of one route
export function routeMap(box) {
  const s = svg(box, 176, 190, 'Plan of the chosen route'), y = (v) => 181 - v, g = el('g', { transform: 'translate(9 0)' }, s), line = el('polyline', { fill: 'none', 'stroke-width': 2.6, 'stroke-linejoin': 'round' }, g);
  for (const h in HOLES) el('circle', { cx: HOLES[h][0], cy: y(HOLES[h][1]), r: 3.4, 'stroke-width': 1.4, stroke: '#07080a', fill: '#f5efe8' }, g); el('rect', { x: -4, y: y(0) - 4, width: 8, height: 8, fill: '#f5efe8' }, g);
  return (tour, color) => { line.setAttribute('points', [0, ...tour, 0].map((h) => (h ? HOLES[h] : [0, 0])).map(([a, b]) => `${a},${y(b)}`).join(' ')); line.setAttribute('stroke', color); };
}

export function convergence(box) {
  const W = 560, H = 290, L = 48, R = 62, T = 12, B = 34, lo = 700, hi = 2100, X = (e) => L + (e / 3000) * (W - L - R), Y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const s = svg(box, W, H, 'Mean best distance so far against routes tested, for the three methods');
  for (const v of [800, 1200, 1600, 2000]) { el('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: '#f5efe81f' }, s); el('text', { x: L - 8, y: Y(v) + 5, 'text-anchor': 'end' }, s, v); }
  for (const v of [0, 1000, 2000, 3000]) el('text', { x: X(v), y: H - 12, 'text-anchor': 'middle' }, s, v);
  el('line', { x1: L, x2: W - R, y1: Y(data.nn.len), y2: Y(data.nn.len), stroke: COL.NN, 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }, s);
  const upto = el('rect', { x: L, y: 0, height: H }, el('clipPath', { id: 'upto' }, s)); // the bright part of the curves ends at the cursor
  const labY = { ACO: 795.6, GA: 965, PSO: 1125 }, cur = el('line', { y1: T, y2: H - B, stroke: '#f5efe860' }, s), dot = {};
  for (const m of ['PSO', 'GA', 'ACO']) {
    const a = { fill: 'none', stroke: COL[m], 'stroke-width': 2.8, 'stroke-linejoin': 'round', points: data.curves[m].map((v, i) => `${X(data.curveX[i]).toFixed(1)},${Y(v).toFixed(1)}`).join(' ') }; el('polyline', { ...a, opacity: 0.22 }, s); el('polyline', { ...a, 'clip-path': 'url(#upto)' }, s);
    el('text', { x: W - R + 10, y: Y(labY[m]) + 5, class: 'k', style: `fill:${COL[m]}` }, s, m); dot[m] = el('circle', { r: 5.5, stroke: '#07080a', 'stroke-width': 2, fill: COL[m] }, s);
  }
  el('text', { x: W - R - 4, y: Y(1265), 'text-anchor': 'end' }, s, 'dashed: nearest neighbour, 1044.19 mm');
  return (e) => {
    let i = data.curveX.findIndex((x) => x >= e); if (i < 1) i = 1; const a = data.curveX[i - 1], b = data.curveX[i], k = Math.max(0, (e - a) / (b - a)), out = {}; upto.setAttribute('width', X(e) - L); cur.setAttribute('x1', X(e)); cur.setAttribute('x2', X(e));
    for (const m in dot) { out[m] = data.curves[m][i - 1] * (1 - k) + data.curves[m][i] * k; dot[m].setAttribute('cx', X(e)); dot[m].setAttribute('cy', Y(out[m])); } return out;
  };
}

export function dots(box, onPick) {
  const W = 560, H = 262, L = 48, R = 16, X = (v) => L + ((v - 760) / 460) * (W - L - R), rows = { ACO: 66, GA: 148, PSO: 200 };
  const s = svg(box, W, H, 'Final distance of all thirty runs'); s.setAttribute('role', 'group');
  el('rect', { x: X(760), y: 14, width: X(900) - X(760), height: 218, fill: '#9fe8bd1c' }, s); el('text', { x: X(900) + 6, y: 24 }, s, 'up to 900 mm finishes on time');
  for (const v of [800, 900, 1000, 1100, 1200]) el('text', { x: X(v), y: 254, 'text-anchor': 'middle' }, s, v === 1200 ? '1200 mm' : v);
  const all = [];
  for (const m in rows) {
    el('text', { x: 0, y: rows[m] + 5, class: 'k', style: `fill:${COL[m]}` }, s, m);
    const put = [];
    for (const r of data.trials.filter((t) => t.method === m)) {
      const x = X(r.len); let k = 0; while (put.some(([a, b]) => Math.abs(a - x) < 13 && b === k)) k++; put.push([x, k]);
      const y = rows[m] + (k ? (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 11.5 : 0);
      const c = el('circle', { cx: x, cy: y, r: 6, fill: COL[m], stroke: '#07080a', 'stroke-width': 1.5, class: 'dot', tabindex: 0, role: 'button', 'aria-label': `${m} seed ${r.seed}, ${r.len.toFixed(2)} mm` }, s);
      el('title', {}, c, `${m} seed ${r.seed}: ${r.len.toFixed(2)} mm`);
      const go = () => { all.forEach((q) => { q.setAttribute('r', 6); q.setAttribute('stroke', '#07080a'); }); c.setAttribute('r', 8.5); c.setAttribute('stroke', '#fff'); onPick(r); };
      c.addEventListener('click', go); c.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); c.go = go; all.push(c);
    }
  }
  return all;
}

export function bars(box, routes) {
  return (st) => {
    const W = 560, H = 216, L = 142, R = 86, t = routes.map((r) => batchTime(r.tour, st)), max = Math.max(150, ...t.map((v) => v * 1.02)), X = (v) => L + (v / max) * (W - L - R);
    const s = svg(box, W, H, 'Time to finish the job for each route');
    routes.forEach((r, i) => {
      const y = 16 + i * 44, late = t[i] > st.deadline + 1e-9;
      el('text', { x: 0, y: y + 19, class: 'k' }, s, r.label);
      el('rect', { x: L, y, width: X(Math.min(t[i], st.deadline)) - L, height: 26, rx: 4, fill: COL[r.id] }, s);
      if (late) el('rect', { x: X(st.deadline) + 1, y: y + 1, width: Math.max(0, X(t[i]) - X(st.deadline) - 1), height: 24, rx: 3, fill: '#ff745830', stroke: '#ff7458', 'stroke-width': 1.5 }, s);
      el('text', { x: W, y: y + 19, class: 'k', 'text-anchor': 'end', ...(late && { style: 'fill:#ff7458' }) }, s, `${t[i].toFixed(2)} min`);
    });
    el('line', { x1: X(st.deadline), x2: X(st.deadline), y1: 6, y2: 188, stroke: '#f5efe8', 'stroke-width': 2 }, s); el('text', { x: X(st.deadline), y: 208, 'text-anchor': 'middle', class: 'k' }, s, `${st.deadline} minute limit`);
    return t;
  };
}
export { routeLength };
