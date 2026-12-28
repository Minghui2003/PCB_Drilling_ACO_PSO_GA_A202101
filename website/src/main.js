import './style.css';
import * as THREE from 'three';
import { data, Cycle, ROUTES, HOLES, BIT, N, defaults, routeLength, cycleTime, batchTime, drillPose, DRILL_STEPS, excellon, gap } from './sim.js';
import { SHOTS, TIERS } from './shots.js';
import { routeMap, convergence, dots, bars, COL } from './charts.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], root = document.body;
const brief = defaults(), [NN, ACO] = ROUTES, f2 = (v) => v.toFixed(2), calm = matchMedia('(prefers-reduced-motion: reduce)');
const isSmall = () => innerWidth <= 900, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k;
const text = (el, v) => { if (el.textContent !== v) el.textContent = v; };
let msgT; const say = (t) => { const m = $('#msg'); m.textContent = t; m.classList.add('on'); clearTimeout(msgT); msgT = setTimeout(() => m.classList.remove('on'), 2600); };

/* ---- numbers in the copy ---- */
const nnMin = batchTime(NN.tour, brief), acoMin = batchTime(ACO.tour, brief), vals = { nnMin: f2(nnMin), acoMin: f2(acoMin), nnLate: f2(nnMin - brief.deadline), acoEarly: f2(brief.deadline - acoMin) };
$$('[data-v]').forEach((e) => (e.textContent = vals[e.dataset.v]));
{ const n = data.trials.filter((r) => r.len <= 900).length; $('#onTimeN').textContent = { 12: 'twelve' }[n] ?? n; }
$('#orderLine').textContent = ['H', ...ACO.tour, 'H'].join(', ');
{ const p = $('.say'); p.innerHTML = p.textContent.trim().split(/\s+/).map((w) => `<span>${w}</span>`).join(' '); }

/* ---- state ---- */
const run = { route: ACO, picked: ACO, set: brief, cyc: new Cycle(ACO.tour), t: 0, play: true, rate: 1 }, race = ROUTES.map((r) => new Cycle(r.tour)), LAP = Math.max(...race.map((c) => c.total)) + 1.6;
let job = { ...brief }, mode = 'run', section = null, blend = 1, blendFrom = null, shot = 'work', stage = null, tracer = null, tracing = false, scrubT = null, sign = [acoMin, false];
const search = { m: 'ACO', e: 1, play: false }; let picked = data.trials[0], macroU = 0, macroSeen = 0, wake = 3;
const setRoute = (r, s = brief) => {
  if (run.route === r && JSON.stringify(run.set) === JSON.stringify(s)) return;
  const u = run.route === r ? run.t / run.cyc.total : null; run.route = r; run.set = { ...s }; run.cyc = new Cycle(r.tour, s); if (u != null) run.t = u * run.cyc.total; wake = 3;
};
const seg = (box, items, get, set) => {
  box.replaceChildren(...items.map(([v, l]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.onclick = () => { set(v); paint(); }; b.dataset.v = v; return b; }));
  const paint = () => $$('button', box).forEach((b) => b.setAttribute('aria-pressed', String(get()) === b.dataset.v)); paint(); return paint;
};
const fill = (i) => i.style.setProperty('--f', `${((i.value - i.min) / (i.max - i.min)) * 100}%`);
addEventListener('input', (e) => e.target.type === 'range' && fill(e.target), true);

/* ---- race ---- */
const cards = ROUTES.map((r, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'card'; b.style.setProperty('--c', COL[r.id]);
  const m = batchTime(r.tour, brief), d = brief.deadline - m; b.innerHTML = `<span class="box"></span><strong class="h">${r.seed ? `${r.name}<small>, seed ${r.seed}</small>` : r.label}</strong><span class="clock"><span></span><small>s</small></span><span class="mm"><span class="len"></span><span class="hole"></span></span><span class="end">${f2(m)} min for the job, <span class="${d < 0 ? 'late' : ''}">${f2(Math.abs(d))} ${d < 0 ? 'late' : 'early'}</span></span>`;
  b.onclick = () => { run.picked = r; setRoute(r); paintPick(); wake = 3; }; $('#picks').append(b);
  return { b, r, cyc: race[i], draw: routeMap($('.box', b), COL[r.id]), clock: $('.clock span', b), mm: $('.len', b), hole: $('.hole', b) };
});
function paintPick() {
  cards.forEach((c) => c.b.setAttribute('aria-pressed', c.r === run.picked)); const r = run.picked, L = routeLength(r.tour);
  $('#routeText').textContent = r === NN ? 'The machine is running nearest neighbour, the rule the factory uses now. Pick a card to switch.' : `The machine is running ${r.label}. It travels ${f2((1 - L / routeLength(NN.tour)) * 100)}% less than nearest neighbour.`;
}
paintPick();
seg($('#speeds'), [[0.25, '¼ speed'], [1, 'True speed'], [4, '4×']], () => run.rate, (v) => { run.rate = v; play(true); });
seg($('#cams'), [['work', 'Board'], ['close', 'Drill bit'], ['whole', 'Machine']], () => shot, (v) => { shot = v; readScroll(); });
const scrub = $('#scrub'); scrub.oninput = () => { play(false); run.t = (scrub.value / 1000) * LAP; wake = 3; };
function play(v) { run.play = v; for (const b of [$('#play'), $('#playRace')]) b.textContent = v ? 'Pause' : 'Play'; wake = 3; if (v) stopTrace(); }
$('#play').onclick = $('#playRace').onclick = () => play(!run.play);
function paintRace() {
  for (const c of cards) { const t = Math.min(run.t, c.cyc.total), p = c.cyc.at(t); c.draw(c.r.tour, p); text(c.clock, t.toFixed(2)); text(c.mm, `${f2(p.dist)} mm`); text(c.hole, p.kind === 'handling' ? (t < c.cyc.total ? 'Changing board' : 'Board finished') : `Hole ${p.holes} of ${N}`); c.b.classList.toggle('done', t >= c.cyc.total); }
  if (document.activeElement !== scrub || run.play) { scrub.value = (run.t / LAP) * 1000; fill(scrub); }
}

/* ---- machine parts ---- */
const PARTS = [
  ['apart', 'The machine in six pieces', 'Two motors place the hole and a third one drills it. Everything else is there to hold them still.'],
  ['pStone', 'Granite base', 'Solid granite absorbs vibration and hardly changes size when the room warms up, so a hole lands where the program says.'],
  ['pBridge', 'Bridge, the X axis', 'A linear motor pulls the spindle left and right along a row of magnets. No screw or belt sits in between, so nothing can stretch.'],
  ['pTable', 'Table, the Y axis', 'The board slides under the bridge while the spindle moves across. Both axes start and stop together, so every move is one straight line.'],
  ['pSpindle', 'Spindle, the Z axis', 'It turns a 0.8 mm bit at 57,000 rpm. The black collar lands first and presses the board flat while the hose takes the dust away.'],
  ['pBoard', 'Board', 'Glass and resin, 1.6 mm thick, with copper on both sides. A backing board underneath lets the bit go right through without touching the table.'],
  ['pTools', 'Spare bits', 'Each coloured ring sets how deep a bit sits in the holder. This job uses one bit for all twenty holes, so there are no tool changes to plan.'],
], P0 = 0.17, P1 = 0.9;
$('#parts').innerHTML = PARTS.slice(1).map(([, t, d]) => `<button type="button"><b>${t}</b><span><em>${d}</em></span></button>`).join('');
const partAt = (i) => P0 + ((P1 - P0) * (i + 0.5)) / (PARTS.length - 1);
$$('#parts button').forEach((b, i) => (b.onclick = () => { const s = $('#machine'), r = s.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + partAt(i) * (r.height - innerHeight), behavior: calm.matches ? 'auto' : 'smooth' }); }));

/* ---- search ---- */
const ABOUT = {
  ACO: 'Each ant builds a route one hole at a time. It prefers near holes and strong trails. Short routes leave more pheromone, and 10% of it evaporates after every 20 ants. The glowing lines on the board are that trail.',
  PSO: 'Each of the 30 particles holds one number per hole. Sorting the numbers gives the drilling order. A small change in one number can move a hole far along the route, so progress is uneven.',
  GA: 'Fifty routes mix by order crossover, and 20% of the children also get two holes swapped. Only the best fifty survive each round. The group soon looks alike and improves slowly after that.',
};
const drawConv = convergence($('#conv')), evals = $('#evals');
const best = () => { let r = data.search[search.m].steps[0]; for (const s of data.search[search.m].steps) if (s[0] <= search.e) r = s; return r; };
function paintSearch() {
  const e = Math.round(search.e), mean = drawConv(search.m, e), b = best();
  text($('#methodText'), ABOUT[search.m]); evals.value = e; fill(evals); text($('#evalOut'), `${e} of 3000`);
  text($('#searchNow'), `Average of ten runs: ${f2(mean)} mm. On the board: seed ${data.search[search.m].seed}, best so far ${f2(b[1])} mm.`); wake = 3;
}
seg($('#methods'), [['ACO', 'Ant colony'], ['PSO', 'Particle swarm'], ['GA', 'Genetic algorithm']], () => search.m, (m) => { search.m = m; paintSearch(); });
const playS = (v) => { search.play = v; $('#playSearch').textContent = v ? 'Stop' : 'Play the search'; wake = 3; };
evals.oninput = () => { playS(false); search.e = +evals.value; paintSearch(); };
$('#playSearch').onclick = () => { if (!search.play && search.e >= 3000) search.e = 1; playS(!search.play); };
paintSearch();

/* ---- trials ---- */
dots($('#dots'), (r) => {
  picked = r; const b = batchTime(r.tour, brief), d = brief.deadline - b; wake = 3; stopTrace();
  text($('#dotNow'), `${r.method} seed ${r.seed}: ${f2(r.len)} mm, ${f2(b)} min, ${f2(Math.abs(d))} min ${d >= 0 ? 'early' : 'late'}.`);
}).go();
{
  const keys = ['Best (mm)', 'Mean (mm)', 'Sample SD (mm)', 'Mean run time (s)', 'On time (out of 10)'], S = data.summary, M = Object.keys(S);
  const top = keys.map((k, i) => (i === 4 ? Math.max : Math.min)(...M.map((m) => S[m][k])));
  $('#sum').innerHTML = `<thead><tr><th scope="col">Method</th><th scope="col">Best mm</th><th scope="col">Mean mm</th><th scope="col">Sample SD</th><th scope="col">Run time s</th><th scope="col">On time</th></tr></thead><tbody>${M.map((m) => `<tr><td>${m}</td>${keys.map((k, i) => `<td${S[m][k] === top[i] ? ' class="best"' : ''}>${i === 4 ? `${S[m][k]} of 10` : S[m][k].toFixed(i === 3 ? 3 : 2)}</td>`).join('')}</tr>`).join('')}</tbody>`;
}

/* ---- what if ---- */
const KNOBS = [['handling', 'Board change', 2, 10, 0.1, (v) => `${v.toFixed(1)} s`], ['drill', 'Drilling per hole', 0.05, 0.5, 0.01, (v) => `${f2(v)} s`], ['speed', 'Travel speed', 50, 500, 5, (v) => `${v} mm/s`], ['boards', 'Boards', 60, 720, 10, (v) => `${v}`], ['acc', 'Acceleration', 0, 20000, 500, (v) => (v ? `${(v / 1000).toFixed(1)} m/s²` : 'ignored')]];
// the ACO route stays the fastest while every move is long enough to reach full speed
const minGap = Math.min(...Object.keys(HOLES).flatMap((a) => [0, ...Object.keys(HOLES)].filter((b) => a !== b).map((b) => gap(+a, +b))));
const drawBars = bars($('#bars'), ROUTES);
$('#knobs').innerHTML = KNOBS.map(([k, l, a, b, s]) => `<label>${l}<output id="o-${k}"></output><input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}"></label>`).join('');
const PRESET = { brief: {}, six: { handling: 6 }, real: { acc: 5000 } };
function paintJob() {
  $$('[data-preset]').forEach((b) => b.setAttribute('aria-pressed', JSON.stringify({ ...brief, ...PRESET[b.dataset.preset] }) === JSON.stringify(job)));
  for (const [k, , , , , fmt] of KNOBS) { $(`#o-${k}`).textContent = fmt(job[k]); const i = $(`[data-k=${k}]`); i.value = job[k]; fill(i); }
  const t = drawBars(job), a = t[1], per = (job.deadline * 60) / job.boards, exact = !job.acc || job.speed ** 2 / job.acc <= minGap, room = per - cycleTime(ACO.tour, { ...job, handling: 0 });
  $('#shiftText').textContent = `The ACO route finishes in ${f2(a)} minutes, ${f2(Math.abs(job.deadline - a))} ${a <= job.deadline ? 'early' : 'late'}. ` + (room <= 0 ? 'That leaves no time for board changes.' : !exact ? `On this route, a board change can take up to ${f2(Math.floor(room * 100) / 100)} s.` : `With these settings, a board change can take up to ${f2(Math.floor(room * 100) / 100)} s. Beyond that, no drilling order can meet the limit.`);
  if (section?.id === 'shift') { setRoute(ACO, job); sign = [a, a > job.deadline]; } wake = 3; return a;
}
$('#knobs').oninput = (e) => { job[e.target.dataset.k] = +e.target.value; paintJob(); };
$$('[data-preset]').forEach((b) => (b.onclick = () => { job = { ...brief, ...PRESET[b.dataset.preset] }; paintJob(); }));
paintJob();

/* ---- drill file ---- */
$('#dl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([excellon(ACO)], { type: 'text/plain' })); a.download = 'pcb-aco-seed1.drl'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); say('Drill file downloaded'); };
$('#copy').onclick = async () => { try { await navigator.clipboard.writeText(['H', ...ACO.tour, 'H'].join('-')); say('Order copied'); } catch { getSelection().selectAllChildren($('#orderLine')); say('Press Ctrl+C to copy the selected order'); } };

/* ---- one hole ---- */
const STEP = { settle: ['Axes settle', 'The axes settle over the hole.'], clamp: ['Clamp', 'The collar lands and holds the board.'], feed: ['Drill', `The bit feeds down at ${BIT.feed} mm/s.`], retract: ['Pull out', 'The bit pulls out at 423 mm/s.'], release: ['Lift', 'The collar lifts, ready to move.'] };
$('#strip').innerHTML = DRILL_STEPS.map((s) => `<div data-s="${s.id}" style="flex:${s.t * 1000}"><i></i>${s.t > 0.02 ? `<span>${STEP[s.id][0]}, ${(s.t * 1000).toFixed(0)} ms</span>` : ''}</div>`).join('');
function paintMacro(u) {
  let t0 = 0; const t = u * 0.2, now = drillPose(u).id;
  for (const s of DRILL_STEPS) { const e = $(`#strip [data-s=${s.id}]`); $('i', e).style.setProperty('--k', clamp((t - t0) / s.t)); e.classList.toggle('on', s.id === now); t0 += s.t; }
  text($('#mT'), (t * 1000).toFixed(0)); text($('#mNow'), STEP[now][1]); text($('#mZ'), `The tip is ${f2(Math.abs(drillPose(u).tip))} mm ${drillPose(u).tip >= 0 ? 'above' : 'below'} the copper.`);
}
paintMacro(0);

/* ---- scroll drives everything ---- */
const links = $$('nav a'), secs = $$('main > section'), box = new Map(); let stops = [], vh = innerHeight;
const V3 = () => new THREE.Vector3(), A = { p: V3(), t: V3() }, B = { p: V3(), t: V3() }; let orbitTo = null;
// each stop is a stretch of the page with one camera view
function measure() {
  vh = innerHeight; stops = []; const y0 = scrollY;
  for (const s of secs) {
    const r = s.getBoundingClientRect(), top = r.top + y0, h = r.height; box.set(s, { top, h }); const at = (q) => top + q * (h - vh) + vh / 2;
    if (s.id === 'cycle') $$('.cap', s).forEach((c, i) => stops.push({ s, name: c.dataset.shot, a: i ? at(i / 3) : top, b: i < 2 ? at((i + 1) / 3) : top + h }));
    else if (s.id === 'machine') { stops.push({ s, name: 'apart', a: top, b: at(P0) }); for (let i = 1; i < PARTS.length; i++) stops.push({ s, name: PARTS[i][0], a: at(partAt(i - 1.5)), b: at(partAt(i - 0.5)) }); stops.push({ s, name: 'apart', a: at(P1), b: top + h }); }
    else stops.push({ s, name: s.dataset.shot, a: top, b: top + h });
  }
}
const prog = (id) => { const b = box.get($('#' + id)); return b ? clamp((scrollY - b.top) / (b.h - vh)) : 0; };
const show = (el, o, k = 0) => { el.style.setProperty('--o', o.toFixed(3)); el.style.setProperty('--k', k.toFixed(3)); el.classList.toggle('see', o > 0.01); };
const HALF = { x: 0, y: 0, spin: 0, ride: 0, key: 1, lamp: 1, blur: 0.4, apart: 0, sign: 0 };
function pose(stop, f, out) {
  const s = { ...HALF, ...SHOTS[stop.s.id === 'routes' ? shot : stop.name] }, q = clamp((f - stop.a) / (stop.b - stop.a)), id = stop.s.id, panel = stop.s.classList.contains('panel');
  if (isSmall()) { s.x = 0; s.y = id === 'top' || stop.s.classList.contains('hero') ? 0.06 : -0.17; } else if (panel) s.x = stop.s.classList.contains('right') ? -0.25 : 0.25; else if (id === 'routes') { s.x = 0.13; s.y = -0.17; }
  if (id === 'machine') s.apart = ss(0.02, P0 * 0.8, prog('machine')) * (1 - ss(P1 + 0.02, 1, prog('machine')));
  out.p.set(...s.p); out.t.set(...s.t); if (s.go) { const v = out.p.sub(out.t), a = calm.matches ? 0 : s.go[0] * (q - 0.5); v.applyAxisAngle(THREE.Object3D.DEFAULT_UP, a).multiplyScalar(lerp(1, s.go[1], q)); out.p.add(out.t); }
  if (id === 'file') s.lamp = lerp(1, 0.45, ss(0.35, 0.8, q));
  return Object.assign(out, s, { p: out.p, t: out.t });
}
function readScroll() {
  if (!stops.length) return; const f = scrollY + vh / 2; let i = stops.findIndex((s) => f < s.b); if (i < 0) i = stops.length - 1;
  let j = i, k = 0; const me = stops[i], w = (a, b) => Math.min(vh * 0.42, (a.b - a.a) * 0.4, (b.b - b.a) * 0.4);
  if (stops[i + 1] && f > me.b - w(me, stops[i + 1])) { j = i + 1; k = 0.5 * (1 - (me.b - f) / w(me, stops[j])); } else if (i && f < me.a + w(me, stops[i - 1])) { j = i - 1; k = 0.5 * (1 - (f - me.a) / w(me, stops[j])); }
  if (stage) {
    const a = pose(me, f, A), b = pose(stops[j], f, B), e = k * k * (3 - 2 * k); if (e) orbitTo(a, b, e); const m = (q) => lerp(a[q], b[q], e);
    stage.lookFrom(a.p, a.t, { f: m('f'), k: m('spin'), r: m('ride'), x: m('x'), y: m('y'), need: m('need'), key: m('key'), lamp: m('lamp'), blur: m('blur'), apart: m('apart'), sign: m('sign') });
    // the cut into and out of the board goes through black
    const hb = box.get($('#hole')), edge = Math.min(Math.abs(f - hb.top), Math.abs(f - hb.top - hb.h)); stage.fade = 1 - ss(0.02, 0.2, edge / vh);
  }
  if (me.s !== section) { section = me.s; enter(); }
  const id = section.id, y = scrollY;
  { const q = clamp(y / (vh * 0.75)); show($('.hero .pin'), 1 - ss(0.15, 0.85, q), q); }
  if (id === 'brief') { const q = clamp((y - box.get(section).top + vh * 0.35) / (vh * 1.5)), l = $$('.say span'), n = l.length; l.forEach((s, i) => s.style.setProperty('--a', ss(i / n, (i + 5) / n, q * 1.08).toFixed(3))); }
  scrubT = null;
  if (id === 'cycle') {
    const q = prog('cycle') * 3, c = $$('#cycle .cap'), g = $$('.scale div'), cy = run.cyc, L = (a) => clamp((a - 0.06) / 0.88);
    c.forEach((el, i) => { const u = q - i, o = ss(i ? 0.06 : -0.3, i ? 0.24 : -0.1, u) * (i < 2 ? 1 - ss(0.8, 0.96, u) : 1); show(el, o, (1 - o) * (u > 0.5 ? -1 : 1)); });
    g.forEach((el, i) => { $('i', el).style.setProperty('--k', L(q - i)); el.classList.toggle('on', Math.min(2, Math.floor(q)) === i); });
    const a = cy.arrive(4), d = cy.arrive(7); scrubT = q < 1 ? cy.tDone + L(q) * brief.handling * 0.999 : q < 2 ? lerp(a, d + brief.drill, L(q - 1)) : L(q - 2) * cy.tDone;
  }
  if (id === 'machine') { const q = prog('machine'), i = q < P0 || q > P1 ? -1 : Math.min(PARTS.length - 2, Math.floor(((q - P0) / (P1 - P0)) * (PARTS.length - 1))); show($('.whole'), 1 - ss(P0 * 0.55, P0 * 0.95, q)); show($('#parts'), ss(P0 * 0.85, P0 * 1.1, q) * (1 - ss(P1, P1 + 0.05, q))); root.classList.toggle('noscrim', i < 0); $$('#parts button').forEach((b, n) => b.setAttribute('aria-pressed', n === i)); }
  if (id === 'hole') { macroU = clamp((prog('hole') - 0.05) / 0.88); paintMacro(macroU); }
  if (id === 'result') { const q = prog('result'), c = $$('#result .cap'), v = lerp(nnMin, acoMin, ss(0.36, 0.62, q)); show(c[0], ss(0, 0.05, q) * (1 - ss(0.32, 0.42, q)), 1 - ss(0, 0.05, q) - ss(0.32, 0.42, q)); show(c[1], ss(0.56, 0.68, q), 1 - ss(0.56, 0.68, q)); sign = [v, v > brief.deadline]; setRoute(q < 0.5 ? NN : ACO); }
  wake = Math.max(wake, 3);
}
function enter() {
  const id = section.id || 'top', m = section.dataset.mode; root.dataset.sec = id; root.dataset.scrim = section.dataset.scrim ?? ''; if (id !== 'machine') root.classList.remove('noscrim'); links.forEach((a) => (a.hash === '#' + id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  if (m !== mode && stage && m !== 'macro') { blendFrom = [stage.m.table.position.z, stage.m.carriage.position.x]; blend = calm.matches ? 1 : 0; }
  mode = m; if (stage) stage.orbit = [0, 0];
  if (id === 'shift') { setRoute(ACO, job); paintJob(); } else if (id === 'routes') { setRoute(run.picked); run.t = 0; } else if (m === 'run' && id !== 'result') setRoute(ACO);
  if (id !== 'search') playS(false);
}
addEventListener('scroll', () => { stopTrace(); readScroll(); }, { passive: true });
new ResizeObserver(() => { measure(); readScroll(); }).observe($('main')); addEventListener('resize', () => { measure(); readScroll(); });

/* ---- lamp under the pointer, tilting cards, parallax ---- */
const look = [0, 0], shine = $$('.shine'); let litNow = [];
{ const io = new IntersectionObserver((l) => l.forEach((e) => { litNow = litNow.filter((x) => x !== e.target); if (e.isIntersecting) litNow.push(e.target); })); shine.forEach((x) => io.observe(x)); }
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  for (const s of litNow) { const r = s.getBoundingClientRect(); s.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(0)}px`); s.style.setProperty('--my', `${(e.clientY - r.top).toFixed(0)}px`); }
  if (!calm.matches) { look[0] = (e.clientX / innerWidth - 0.5) * -0.09; look[1] = (e.clientY / innerHeight - 0.5) * -0.05; wake = 3; }
}, { passive: true });
for (const { b } of cards) {
  b.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; const r = b.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; for (const [k, v] of [['--px', `${x * 100}%`], ['--py', `${y * 100}%`], ['--g', 1], ['--ry', calm.matches ? '0deg' : `${(x - 0.5) * 9}deg`], ['--rx', calm.matches ? '0deg' : `${(0.5 - y) * 7}deg`]]) b.style.setProperty(k, v); });
  b.addEventListener('pointerleave', () => { for (const [k, v] of [['--g', 0], ['--ry', '0deg'], ['--rx', '0deg']]) b.style.setProperty(k, v); });
}

/* ---- ray tracing on demand ---- */
const traceBtn = $('#trace');
async function startTrace() {
  if (!stage || tracing || intro < 1) return;
  play(false); tracing = true; traceBtn.setAttribute('aria-pressed', true); traceBtn.textContent = 'Preparing…'; root.classList.add('tracing');
  try {
    const { Tracer } = await import('./raytrace.js'); await new Promise((r) => setTimeout(r, 30)); if (!tracing) return;
    tracer ??= new Tracer(); await tracer.start(stage); if (!tracing) { tracer.stop(); return; }
  } catch (e) { console.warn(e); stopTrace(); say('This graphics card cannot run the ray tracer'); }
}
function stopTrace() { if (!tracing) return; tracing = false; tracer?.stop(); traceBtn.setAttribute('aria-pressed', false); traceBtn.textContent = 'Ray trace'; root.classList.remove('tracing'); wake = 3; }
traceBtn.onclick = () => (tracing ? stopTrace() : startTrace());
addEventListener('keydown', (e) => { if (e.key === 'Escape') stopTrace(); });

/* ---- drag to look around ---- */
{
  let d = null;
  addEventListener('pointerdown', (e) => { if (!stage || e.button || e.pointerType === 'touch' || e.target.closest('main *,.top,#dock')) return; d = [e.clientX, e.clientY, ...stage.orbit]; root.classList.add('drag'); stopTrace(); });
  addEventListener('pointermove', (e) => { if (!d) return; stage.orbit = [d[2] - (e.clientX - d[0]) * 0.005, clamp(d[3] - (e.clientY - d[1]) * 0.004, -0.7, 0.4)]; wake = 3; });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { d = null; root.classList.remove('drag'); });
}

/* ---- main loop ---- */
let last = 0, spin = 0, acc = 0, cnt = 0, auto = true, slowHits = 0, intro = calm.matches ? 1 : 0;
const D = ['L', 'T', 'H'].map((k) => $('#d' + k));
function drawStage(p, dt) {
  const m = stage.m; stage.useMacro = mode === 'macro';
  if (stage.useMacro) { const q = drillPose(macroU).id; macroSeen += dt; stage.macro.set(macroU, calm.matches ? macroU * 40 : macroSeen * 5, macroSeen); return q === 'feed' && !calm.matches; }
  const show = mode === 'inspect', id = section?.id; if ((run.play || scrubT != null) && !show) spin += dt * 40;
  if (stage.view.apart > 0.004) m.pose({ kind: 'move', x: 77.5, y: 60, tip: 2.5, foot: 2 }, spin); else m.pose(show ? { kind: 'handling', u: 0.356, x: -85, y: 0, tip: 2.5, foot: 2 } : p, spin);
  if (blend < 1) { blend = Math.min(1, blend + dt / 0.9); const e = blend * blend * (3 - 2 * blend); m.table.position.z += (blendFrom[0] - m.table.position.z) * (1 - e); m.carriage.position.x += (blendFrom[1] - m.carriage.position.x) * (1 - e); m.flex.update(m.carriage.position.x, m.zslide.position.y, m.foot.position.y, m.table.position.z); wake = 3; }
  const sr = id === 'search', L = stage.route, late = id === 'result' || id === 'shift' ? sign[1] : id === 'routes' && run.picked !== ACO && batchTime(run.picked.tour, brief) > brief.deadline; m.signal(p.kind === 'handling' && !show && id !== 'result' && id !== 'shift' ? 1 : late ? 0 : 2);
  stage.sign.set(f2(sign[0]).slice(0, 6), sign[1]);
  stage.pher.mesh.visible = show && sr && search.m === 'ACO';
  if (show) { if (stage.pher.mesh.visible) stage.pher.at(search.e); stage.pher.u.uK.value = 0.12 + 0.75 * Math.min(1, search.e / 400); L.set(sr ? best()[2] : picked.tour); L.u.uAll.value = 1; m.setHoles(new Set()); }
  else { L.set(run.route.tour); L.u.uAll.value = 0; L.u.uDone.value = m.swapped ? 0 : p.dist; m.setHoles(new Set(m.swapped ? [] : run.route.tour.slice(0, p.holes))); }
  return false;
}
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000, dt = Math.min(0.25, raw); last = now; if (document.hidden) return;
  const racing = section?.id === 'routes', lap = racing ? LAP : run.cyc.total;
  if (mode === 'run' && run.play && scrubT == null) { run.t += dt * run.rate; if (run.t >= lap) run.t %= lap; }
  if (search.play) { search.e = Math.min(3000, search.e + dt * 60 * Math.max(1, search.e / 60)); if (search.e >= 3000) playS(false); paintSearch(); }
  if (racing) paintRace();
  const p = run.cyc.at(scrubT ?? Math.min(run.t, run.cyc.total));
  if (section === secs[0]) { text(D[0], `${f2(p.dist)} mm`); text(D[1], `${p.t.toFixed(2)} s`); text(D[2], p.kind === 'handling' ? 'changing board' : `hole ${p.holes} of ${N}`); }
  if (!stage || lost) return;
  if (tracing) { if (tracer?.on) { const n = tracer.step(); text(traceBtn, n >= tracer.max ? 'Ray traced' : `Tracing ${Math.floor((n / tracer.max) * 100)}%`); } return; }
  // the hall wakes up: lamp rows switch on from the far end, then the light over the machine
  if (intro < 1) { intro = Math.min(1, intro + dt / 2.6); if (intro > 0.42) root.classList.replace('wait', 'lit'); stage.on = ss(0, 0.62, intro); stage.power = ss(0.45, 1, intro) * (intro > 0.5 && intro < 0.56 ? 0.4 : 1); stage.full = true; wake = 3; }
  stage.look = look; if (run.play) stage.time += dt;
  const moving = stage.frame(dt), busy = drawStage(p, dt), active = moving || busy || stage.dirty || blend < 1 || run.play; stage.grade.uniforms.uFade.value = stage.fade ?? 0;
  if (!probing(raw) && (active || wake > 0)) { wake--; stage.dirty = false; stage.render(); if (active && raw < 0.5) { acc += raw; cnt++; } }
  if (cnt >= 45) { tune((acc / cnt) * 1000); acc = cnt = 0; }
}
// lowers the resolution first, then the effects, until the page runs smoothly
const ORDER = ['low', 'mid', 'high'];
let limit = 1000 / 60, probe = null;
function tune(ms) {
  if (!auto) return;
  if (ms < limit * 0.7) limit = Math.max(1000 / 60, ms);
  if (ms <= Math.max(21, limit * 1.25)) { slowHits = 0; return; }
  if (++slowHits < 2) return;
  slowHits = 0; probe = { ms, t: [] };
}
// skips drawing for a few frames: if the display is still this slow, drawing is not the cause and the picture keeps its quality
function probing(raw) {
  if (!probe) return false;
  probe.t.push(raw * 1000); if (probe.t.length < 12) return true;
  const idle = probe.t.slice(4).sort((a, b) => a - b)[4], { ms } = probe; probe = null; wake = 3;
  if (idle > ms * 0.8) { limit = idle; return false; }
  limit = Math.max(1000 / 60, idle);
  if (stage.scale > 0.8) stage.size(undefined, undefined, stage.scale - 0.15);
  else { const i = ORDER.indexOf(stage.tier); if (i > 0) { stage.scale = 1; stage.setTier(ORDER[i - 1]); } else if (stage.scale > 0.62) stage.size(undefined, undefined, Math.max(0.6, stage.scale - 0.1)); }
  return false;
}
// times a few finished frames before the picture appears, so slow graphics chips start at a setting they can keep up with
function calibrate(s) {
  for (;;) {
    for (let i = 0; i < 4; i++) s.cost();
    const c = [s.cost(), s.cost(), s.cost(), s.cost()].sort((a, b) => a - b), ms = (c[1] + c[2]) / 2;
    if (ms <= 17 || s.w < 200) return;
    if (ms > 30 && s.tier !== 'low') { s.setTier(ORDER[ORDER.indexOf(s.tier) - 1]); continue; }
    s.size(undefined, undefined, Math.max(0.72, Math.sqrt(Math.max(0, 16 / ms - 0.25) / 0.75))); return;
  }
}
function guess() {
  const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return null;
  const x = gl.getExtension('WEBGL_debug_renderer_info'), n = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; gl.getExtension('WEBGL_lose_context')?.loseContext();
  if (/swiftshader|llvmpipe|basic render/i.test(n)) return 'low';
  if (isSmall() || /mali|adreno|powervr|intel(?!.*arc)|radeon\(tm\) graphics|vega/i.test(n)) return 'mid';
  return 'high';
}
$('#gfx').onchange = (e) => { auto = e.target.value === 'auto'; if (!stage) return; stopTrace(); probe = null; stage.scale = 1; stage.setTier(auto ? guess() : e.target.value); wake = 3; };

let lost = false;
const noGL = () => { $('#stage').style.background = 'linear-gradient(#07080a66,#07080a99),url(poster.jpg) 50% center/cover'; $('#gl').hidden = true; $('#dock').hidden = true; $('.gfx').hidden = true; root.classList.replace('wait', 'lit'); };
async function boot() {
  root.classList.add('wait'); measure(); readScroll(); requestAnimationFrame(loop);
  const want = new URLSearchParams(location.search).get('gfx'), tier = TIERS[want] ? want : guess(); if (TIERS[want]) { auto = false; $('#gfx').value = want; }
  if (!tier) { noGL(); return; }
  try {
    await Promise.race([document.fonts.load('600 20px "Hanken Grotesk Variable"'), new Promise((r) => setTimeout(r, 2500))]);
    const lib = await import('./stage.js'), s = new lib.Stage($('#gl'), tier); orbitTo = lib.orbitTo;
    const fit = () => { const b = $('#stage').getBoundingClientRect(); if (Math.round(b.width) === s.w && Math.round(b.height) === s.h) return; s.size(Math.max(64, Math.round(b.width)), Math.max(64, Math.round(b.height))); stopTrace(); measure(); stage && readScroll(); };
    fit(); stage = s; section = null; readScroll(); s.frame(0, true); blend = 1;
    drawStage(run.cyc.at(0), 0); s.render(); if (auto && tier !== 'low') calibrate(s); if (scrollY > vh) intro = 1; if (intro >= 1) root.classList.replace('wait', 'lit'); $('#gl').classList.add('on');
    new ResizeObserver(fit).observe($('#stage'));
    $('#gl').addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; }); $('#gl').addEventListener('webglcontextrestored', () => location.reload());
    window.__site = { stage, run, search, startTrace, skip: () => { intro = 1; s.on = s.power = 1; s.full = true; root.classList.replace('wait', 'lit'); }, get tracer() { return tracer; }, get mode() { return mode; } };
  } catch (e) { console.error(e); noGL(); }
}
if (calm.matches) play(false);
boot();
