import './style.css';
import * as THREE from 'three';
import { data, Cycle, ROUTES, HOLES, BIT, N, defaults, routeLength, cycleTime, batchTime, drillPose, DRILL_STEPS, excellon, gap } from './sim.js';
import { SHOTS, TIERS } from './shots.js';
import { routeMap, convergence, dots, bars, COL } from './charts.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const brief = defaults(), [NN, ACO] = ROUTES, f2 = (v) => v.toFixed(2), calm = matchMedia('(prefers-reduced-motion: reduce)');
const isSmall = () => innerWidth <= 1000;
const text = (el, v) => { if (el.textContent !== v) el.textContent = v; };
let msgT; const say = (t) => { const m = $('#msg'); m.textContent = t; m.classList.add('on'); clearTimeout(msgT); msgT = setTimeout(() => m.classList.remove('on'), 2600); };

/* ---- numbers in the copy ---- */
const vals = { acoLen: `${f2(routeLength(ACO.tour))} mm`, acoEarly: f2(brief.deadline - batchTime(ACO.tour, brief)), saved: f2(batchTime(NN.tour, brief) - batchTime(ACO.tour, brief)) };
$$('[data-v]').forEach((e) => (e.textContent = vals[e.dataset.v]));
$('#onTimeN').textContent = { 12: 'twelve' }[data.trials.filter((r) => r.len <= 900).length] ?? data.trials.filter((r) => r.len <= 900).length;
$('#orderLine').textContent = ['H', ...ACO.tour, 'H'].join(', ');

/* ---- state ---- */
const run = { route: ACO, picked: ACO, set: brief, cyc: new Cycle(ACO.tour), t: 0, play: true, rate: 1 };
let job = { ...brief }, mode = 'run', section = null, blend = 1, blendFrom = null, shot = 'work', stage = null, tracer = null, tracing = false;
const search = { m: 'ACO', e: 1, play: false }; let picked = data.trials[0], macroU = 0, macroSeen = 0, wake = 3;
const setRoute = (r, s = brief) => {
  const same = run.route === r; if (same && JSON.stringify(run.set) === JSON.stringify(s)) return;
  const u = same ? run.t / run.cyc.total : 0; run.route = r; run.set = { ...s }; run.cyc = new Cycle(r.tour, s); run.t = u * run.cyc.total; wake = 3;
};

/* ---- routes section ---- */
const seg = (box, items, get, set) => {
  box.replaceChildren(...items.map(([v, l]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.onclick = () => { set(v); paint(); }; b.dataset.v = v; return b; }));
  const paint = () => $$('button', box).forEach((b) => b.setAttribute('aria-pressed', String(get()) === b.dataset.v)); paint(); return paint;
};
$('#picks').replaceChildren(...ROUTES.map((r) => {
  const b = document.createElement('button'); b.type = 'button'; b.style.setProperty('--c', COL[r.id]);
  const m = batchTime(r.tour, brief), d = brief.deadline - m;
  b.innerHTML = `<b>${r.label}</b><span>${f2(routeLength(r.tour))} mm</span><span>${f2(m)} min</span><span class="${d < 0 ? 'late' : ''}">${f2(Math.abs(d))} ${d < 0 ? 'late' : 'early'}</span>`;
  b.onclick = () => { run.picked = r; setRoute(r); run.t = 0; play(true); paintPick(); }; b.r = r; return b;
}));
function paintPick() {
  $$('#picks button').forEach((b) => b.setAttribute('aria-pressed', b.r === run.picked));
  const r = run.picked, L = routeLength(r.tour), L0 = routeLength(NN.tour), b = batchTime(r.tour, brief), d = brief.deadline - b;
  $('#routeText').textContent = `${cycleTime(r.tour, brief).toFixed(3)} s per board, so 480 boards finish ${f2(Math.abs(d))} minutes ${d >= 0 ? 'early' : 'late'}.` + (r === NN ? ' This is the rule the factory uses now.' : ` It travels ${f2((1 - L / L0) * 100)}% less than nearest neighbour.`);
}
paintPick();
seg($('#speeds'), [[0.25, '¼'], [1, 'True speed'], [4, '4×']], () => run.rate, (v) => { run.rate = v; play(true); });
seg($('#cams'), [['work', 'Board'], ['close', 'Bit'], ['hero', 'Machine']], () => shot, (v) => { shot = v; readScroll(); });
const drawMap = routeMap($('#map')), scrub = $('#scrub');
scrub.oninput = () => { play(false); run.t = (scrub.value / 1000) * run.cyc.total; wake = 3; };

function play(v) { run.play = v; $('#play').textContent = v ? 'Pause' : 'Play'; wake = 3; if (v) stopTrace(); }
$('#play').onclick = () => play(!run.play);

/* ---- search section ---- */
const ABOUT = {
  ACO: 'Each ant builds a route one hole at a time. It prefers near holes and strong trails. Short routes leave more pheromone, and 10% of it evaporates after every 20 ants. The blue bands on the board are that trail.',
  PSO: 'Each of the 30 particles holds one number per hole. Sorting the numbers gives the drilling order. A small change in one number can move a hole far along the route, so progress is uneven.',
  GA: 'Fifty routes mix by order crossover, and 20% of the children also get two holes swapped. Only the best fifty survive each round. The group soon looks alike and improves slowly after that.',
};
const drawConv = convergence($('#conv')), evals = $('#evals');
const best = () => { let r = data.search[search.m].steps[0]; for (const s of data.search[search.m].steps) if (s[0] <= search.e) r = s; return r; };
function paintSearch() {
  const e = Math.round(search.e), mean = drawConv(search.m, e), b = best();
  text($('#methodText'), ABOUT[search.m]); evals.value = e; text($('#evalOut'), `${e} of 3000`);
  text($('#searchNow'), `Average of ten runs: ${f2(mean)} mm. On the board: seed ${data.search[search.m].seed}, best so far ${f2(b[1])} mm.`); wake = 3;
}
const paintM = seg($('#methods'), [['ACO', 'Ant colony'], ['PSO', 'Particle swarm'], ['GA', 'Genetic algorithm']], () => search.m, (m) => { search.m = m; paintSearch(); });
const playS = (v) => { search.play = v; $('#playSearch').textContent = v ? 'Stop' : 'Play the search'; wake = 3; };
evals.oninput = () => { playS(false); search.e = +evals.value; paintSearch(); };
$('#playSearch').onclick = () => { if (!search.play && search.e >= 3000) search.e = 1; playS(!search.play); };
paintSearch();

/* ---- trials section ---- */
dots($('#dots'), (r) => {
  picked = r; const b = batchTime(r.tour, brief), d = brief.deadline - b; wake = 3; stopTrace();
  text($('#dotNow'), `${r.method} seed ${r.seed}: ${f2(r.len)} mm, ${f2(b)} min, ${f2(Math.abs(d))} min ${d >= 0 ? 'early' : 'late'}.`);
}).go();
{
  const keys = ['Best (mm)', 'Mean (mm)', 'Sample SD (mm)', 'Mean run time (s)', 'On time (out of 10)'], S = data.summary, M = Object.keys(S);
  const top = keys.map((k, i) => (i === 4 ? Math.max : Math.min)(...M.map((m) => S[m][k])));
  $('#sum').innerHTML = `<thead><tr><th scope="col">Method</th><th scope="col">Best mm</th><th scope="col">Mean mm</th><th scope="col">Sample SD</th><th scope="col">Run time s</th><th scope="col">On time</th></tr></thead><tbody>${M.map((m) => `<tr><td>${m}</td>${keys.map((k, i) => `<td${S[m][k] === top[i] ? ' class="best"' : ''}>${i === 4 ? `${S[m][k]} of 10` : S[m][k].toFixed(i === 3 ? 3 : 2)}</td>`).join('')}</tr>`).join('')}</tbody>`;
}

/* ---- job time section ---- */
const KNOBS = [['handling', 'Handling per board', 2, 10, 0.1, (v) => `${v.toFixed(1)} s`], ['drill', 'Drilling per hole', 0.05, 0.5, 0.01, (v) => `${f2(v)} s`], ['speed', 'Travel speed', 50, 500, 5, (v) => `${v} mm/s`], ['boards', 'Boards', 60, 720, 10, (v) => `${v}`], ['acc', 'Acceleration', 0, 20000, 500, (v) => (v ? `${(v / 1000).toFixed(1)} m/s²` : 'ignored')]];
// the ACO route stays the fastest while every move is long enough to reach full speed
const minGap = Math.min(...Object.keys(HOLES).flatMap((a) => [0, ...Object.keys(HOLES)].filter((b) => a !== b).map((b) => gap(+a, +b))));
const drawBars = bars($('#bars'), ROUTES);
$('#knobs').innerHTML = KNOBS.map(([k, l, a, b, s]) => `<label>${l}<output id="o-${k}"></output><input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}"></label>`).join('');
const PRESET = { brief: {}, six: { handling: 6 }, real: { acc: 5000 } };
function paintJob() {
  $$('[data-preset]').forEach((b) => b.setAttribute('aria-pressed', JSON.stringify({ ...brief, ...PRESET[b.dataset.preset] }) === JSON.stringify(job)));
  for (const [k, , , , , fmt] of KNOBS) { $(`#o-${k}`).textContent = fmt(job[k]); $(`[data-k=${k}]`).value = job[k]; }
  const t = drawBars(job), a = t[1], per = (job.deadline * 60) / job.boards, exact = !job.acc || job.speed ** 2 / job.acc <= minGap, room = per - cycleTime(ACO.tour, { ...job, handling: 0 });
  $('#shiftText').textContent = `The ACO route finishes in ${f2(a)} minutes, ${f2(Math.abs(job.deadline - a))} ${a <= job.deadline ? 'early' : 'late'}. ` + (room <= 0 ? 'That leaves no time for handling.' : !exact ? `On this route, handling can take up to ${f2(Math.floor(room * 100) / 100)} s per board.` : `With these settings, handling can take up to ${f2(Math.floor(room * 100) / 100)} s per board. Beyond that, no drilling order can meet the limit.`);
  if (section?.id === 'shift') setRoute(ACO, job); wake = 3;
}
$('#knobs').oninput = (e) => { job[e.target.dataset.k] = +e.target.value; paintJob(); };
$$('[data-preset]').forEach((b) => (b.onclick = () => { job = { ...brief, ...PRESET[b.dataset.preset] }; paintJob(); }));
paintJob();

/* ---- drill file ---- */
$('#dl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([excellon(ACO)], { type: 'text/plain' })); a.download = 'pcb-aco-seed1.drl'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); say('Drill file downloaded'); };
$('#copy').onclick = async () => { try { await navigator.clipboard.writeText(['H', ...ACO.tour, 'H'].join('-')); say('Order copied'); } catch { getSelection().selectAllChildren($('#orderLine')); say('Press Ctrl+C to copy the selected order'); } };

/* ---- drilling cycle steps ---- */
const STEP_TXT = { settle: 'Axes settle over the hole', clamp: 'Foot lands and holds the board', feed: `Bit feeds down at ${BIT.feed} mm/s`, retract: 'Bit pulls out at 423 mm/s', release: 'Foot lifts, ready to move' };
const CUTS = DRILL_STEPS.map((s) => `<i data-s="${s.id}" style="flex:${s.t * 1000}"></i>`).join('');
$('#strip').innerHTML = CUTS + '<u></u>';
$('#drillSteps').innerHTML = DRILL_STEPS.map((s) => `<li data-s="${s.id}"><span>${STEP_TXT[s.id]}</span><span>${(s.t * 1000).toFixed(0)} ms</span></li>`).join('');
function paintMacro(u) {
  let t0 = 0; const t = u * 0.2, now = drillPose(u).id;
  for (const s of DRILL_STEPS) { const li = $(`#drillSteps [data-s=${s.id}]`); for (const e of [li, $(`#strip [data-s=${s.id}]`)]) { e.style.setProperty('--k', Math.min(1, Math.max(0, (t - t0) / s.t))); e.classList.toggle('on', s.id === now); } t0 += s.t; }
  $('#strip u').style.left = `${u * 100}%`;
  text($('#mT'), `${(t * 1000).toFixed(0)} ms`); text($('#mZ'), `${f2(drillPose(u).tip)} mm`);
  text($('#mR'), `${Math.floor(Math.max(0, Math.min(t - 0.066, DRILL_STEPS[2].t)) * (BIT.rpm / 60))}`);
}
paintMacro(0);

/* ---- scroll drives the camera ---- */
const anchors = $$('[data-shot]').map((el) => ({ el, sec: el.closest('section') })), links = $$('nav a'), lead = $('#lead'), sheet = $('#routes');
const A = { p: new THREE.Vector3(), t: new THREE.Vector3() }, B = { p: new THREE.Vector3(), t: new THREE.Vector3() };
let leadStep = null;
function readScroll() {
  const top = isSmall() ? innerHeight * 0.46 : 0, mid = top + (innerHeight - top) * 0.5;
  let cur = anchors[0], next = null, k = 0;
  for (let i = 0; i < anchors.length; i++) { const r = anchors[i].el.getBoundingClientRect(); if (r.top <= mid) { cur = anchors[i]; next = anchors[i + 1]; const span = Math.min(innerHeight * 0.5, r.height * 0.6); k = Math.max(0, 1 - (r.bottom - mid) / span) * 0.5; if (i) { const q = Math.max(0, 1 - (mid - r.top) / span) * 0.5; if (q > 0) { next = cur; cur = anchors[i - 1]; k = 1 - q; } } } }
  const own = k > 0.5 ? next : cur, name = (a) => (a.sec.id === 'routes' ? shot : a.el.dataset.shot), e = k * k * (3 - 2 * k);
  if (stage) {
    // the sheet covers the left side, so the subject moves to the middle of what is left
    const cover = isSmall() ? 0 : sheet.getBoundingClientRect().width / innerWidth / 2;
    const pose = (a) => { const s = SHOTS[name(a)], on = a.sec.classList.contains('sheet'); return { ...s, x: isSmall() ? 0 : on ? cover : s.x ?? 0, y: isSmall() || on ? 0 : s.y ?? 0 }; };
    const a = pose(cur), b = pose(next ?? cur), mix = (q) => (a[q] ?? 0) + ((b[q] ?? 0) - (a[q] ?? 0)) * e;
    A.p.set(...a.p).lerp(B.p.set(...b.p), e); A.t.set(...a.t).lerp(B.t.set(...b.t), e);
    stage.lookFrom(A.p, A.t, { f: mix('f'), k: mix('spin'), r: mix('ride'), x: mix('x'), y: mix('y'), need: mix('need') });
  }
  if (own.sec !== section) { section = own.sec; enter(); }
  leadStep = !isSmall() && own.el.dataset.at && (k < 0.12 || k > 0.88) ? own.el : null;
  if (section.id === 'hole') { const r = section.getBoundingClientRect(); macroU = Math.min(1, Math.max(0, (top - r.top) / (r.height - (innerHeight - top)))); macroU = Math.min(1, Math.max(0, (macroU - 0.04) / 0.92)); paintMacro(macroU); }
  wake = Math.max(wake, 3);
}
function enter() {
  const id = section.id, m = section.dataset.mode; links.forEach((a) => (a.hash === '#' + id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  if (m !== mode && stage && m !== 'macro') { blendFrom = [stage.m.table.position.z, stage.m.carriage.position.x]; blend = calm.matches ? 1 : 0; }
  mode = m; if (stage) { stage.orbit = [0, 0]; }
  if (id === 'shift') setRoute(ACO, job); else if (id === 'routes') setRoute(run.picked); else if (m === 'run') setRoute(ACO);
  if (id !== 'search') playS(false);
}
addEventListener('scroll', () => { stopTrace(); readScroll(); }, { passive: true });

/* ---- readout ---- */
const D = Object.fromEntries(['Route', 'X', 'Y', 'Z', 'V', 'L', 'H', 'T', 'P'].map((k) => [k, $('#d' + k)]));
const DOING = { move: 'Moving', handling: 'Changing board', settle: 'Settling', clamp: 'Clamping', feed: 'Drilling', retract: 'Pulling out', release: 'Lifting' };
const tape = $('#tape'), bar = $('#tape i'); let tapeKey = '', seekable = false;
function drawTape(tour, done, holes, seek) {
  const key = tour.join(); seekable = seek; tape.classList.toggle('seek', seek);
  if (key !== tapeKey) {
    tapeKey = key; $$('b', tape).forEach((b) => b.remove()); const L = routeLength(tour), p = [0, ...tour, 0]; let d = 0;
    p.forEach((h, i) => { if (i) d += gap(p[i - 1], h); const b = document.createElement('b'); b.textContent = h || 'H'; b.style.left = `${(d / L) * 100}%`; tape.append(b); }); tape.total = L;
  }
  bar.style.width = `${Math.min(100, (done / tape.total) * 100)}%`; $$('b', tape).forEach((b, i) => b.classList.toggle('on', i <= holes));
}
// click the tape to jump to that point of the route
const seek = (e) => { if (!seekable) return; const r = tape.getBoundingClientRect(), d = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * run.cyc.length; let a = 0, b = run.cyc.tDone; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (run.cyc.at(m).dist < d) a = m; else b = m; } stopTrace(); run.t = b; wake = 3; };
tape.onpointerdown = (e) => { tape.setPointerCapture(e.pointerId); seek(e); }; tape.onpointermove = (e) => { if (tape.hasPointerCapture(e.pointerId)) seek(e); };
function readout(p) {
  tape.classList.toggle('off', mode === 'macro');
  if (mode === 'run') drawTape(run.route.tour, p.dist, p.kind === 'handling' ? 21 : p.holes, true);
  else if (mode === 'inspect') { const r = section.id === 'search' ? best()[2] : picked.tour; drawTape(r, 1e9, 21, false); }
  if (mode === 'run') {
    text(D.Route, run.route.label); text(D.X, f2(p.x)); text(D.Y, f2(p.y + (stage?.m.out ?? 0) * 100)); text(D.Z, f2(p.tip)); text(D.V, `${p.v.toFixed(0)} mm/s`);
    text(D.L, `${f2(p.dist)} mm`); text(D.H, `${p.holes} of ${N}`); text(D.T, `${p.t.toFixed(3)} s`); text(D.P, DOING[p.step] ?? '');
  } else if (mode === 'macro') {
    const q = drillPose(macroU); text(D.Route, 'One hole, slowed'); text(D.Z, f2(q.tip)); text(D.V, '0 mm/s'); text(D.T, `${(macroU * 0.2).toFixed(3)} s`); text(D.P, DOING[q.id]); text(D.L, '0.00 mm'); text(D.H, macroU > 0.8 ? '1 of 1' : '0 of 1'); text(D.X, '0.00'); text(D.Y, '0.00');
  } else {
    const s = section.id === 'search', b = s ? best() : [0, picked.len], m = s ? search.m : picked.method, sd = s ? data.search[m].seed : picked.seed;
    text(D.Route, `${m}, seed ${sd}`); text(D.L, `${f2(b[1])} mm`); text(D.H, `${N} of ${N}`); text(D.T, `${(b[1] / brief.speed + 9).toFixed(3)} s`); text(D.P, 'Route on display'); text(D.X, '-85.00'); text(D.Y, '200.00'); text(D.Z, f2(BIT.gap + BIT.entry + BIT.lift)); text(D.V, '0 mm/s');
  }
}

/* ---- ray tracing on demand ---- */
const traceBtn = $('#trace');
async function startTrace() {
  if (!stage || tracing) return; if (mode === 'macro') { say('Ray tracing works on the machine views. Scroll on a little.'); return; }
  play(false); playS(false); tracing = true; traceBtn.setAttribute('aria-pressed', true); traceBtn.textContent = 'Preparing…'; document.body.classList.add('tracing');
  try {
    const { Tracer } = await import('./raytrace.js'); await new Promise((r) => setTimeout(r, 30)); if (!tracing) return;
    tracer ??= new Tracer(); await tracer.start(stage); if (!tracing) { tracer.stop(); return; }
  } catch (e) { console.warn(e); stopTrace(); say('This graphics card cannot run the ray tracer'); }
}
function stopTrace() { if (!tracing) return; tracing = false; tracer?.stop(); traceBtn.setAttribute('aria-pressed', false); traceBtn.textContent = 'Ray trace'; document.body.classList.remove('tracing'); wake = 3; }
traceBtn.onclick = () => (tracing ? stopTrace() : startTrace());
addEventListener('keydown', (e) => { if (e.key === 'Escape') stopTrace(); });

/* ---- drag to look around ---- */
{
  let d = null; const host = window;
  host.addEventListener('pointerdown', (e) => { if (!stage || e.button || e.target.closest('.col,.plate,.top,#dro')) return; if (e.pointerType === 'touch' && !e.target.closest('#stage')) return; d = [e.clientX, e.clientY, ...stage.orbit]; document.body.classList.add('drag'); stopTrace(); });
  host.addEventListener('pointermove', (e) => { if (!d) return; stage.orbit = [d[2] - (e.clientX - d[0]) * 0.005, THREE.MathUtils.clamp(d[3] - (e.clientY - d[1]) * 0.004, -0.7, 0.5)]; wake = 3; });
  for (const t of ['pointerup', 'pointercancel']) host.addEventListener(t, () => { d = null; document.body.classList.remove('drag'); });
  $('#stage').style.touchAction = 'pan-y';
}

/* ---- main loop ---- */
let last = 0, spin = 0, acc = 0, cnt = 0, auto = true, slowHits = 0;
function drawStage(p, dt) {
  const m = stage.m; stage.useMacro = mode === 'macro';
  if (stage.useMacro) { const q = drillPose(macroU).id; macroSeen += dt; stage.macro.set(macroU, calm.matches ? macroU * 40 : macroSeen * 5, macroSeen); return q === 'feed' && !calm.matches; }
  const show = mode === 'inspect'; if (run.play && !show) spin += dt * 40;
  m.pose(show ? { kind: 'handling', u: 0.356, x: -85, y: 0, tip: 2.5, foot: 2 } : p, spin);
  if (blend < 1) { blend = Math.min(1, blend + dt / 0.9); const e = blend * blend * (3 - 2 * blend); m.table.position.z += (blendFrom[0] - m.table.position.z) * (1 - e); m.carriage.position.x += (blendFrom[1] - m.carriage.position.x) * (1 - e); m.flex.update(m.carriage.position.x, m.zslide.position.y, m.foot.position.y, m.table.position.z); wake = 3; }
  const sr = section?.id === 'search', L = stage.route;
  stage.pher.mesh.visible = show && sr && search.m === 'ACO';
  if (show) { if (stage.pher.mesh.visible) stage.pher.at(search.e); stage.pher.u.uK.value = 0.12 + 0.75 * Math.min(1, search.e / 400); L.set(sr ? best()[2] : picked.tour); L.u.uAll.value = 1; m.setHoles(new Set()); }
  else { L.set(run.route.tour); L.u.uAll.value = 0; L.u.uDone.value = m.swapped ? 0 : p.dist; m.setHoles(new Set(m.swapped ? [] : run.route.tour.slice(0, p.holes))); }
  return false;
}
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000, dt = Math.min(0.25, raw); last = now; if (document.hidden) return;
  if (mode === 'run' && run.play) { run.t += dt * run.rate; if (run.t >= run.cyc.total) run.t %= run.cyc.total; }
  if (search.play) { search.e = Math.min(3000, search.e + dt * 60 * Math.max(1, search.e / 60)); if (search.e >= 3000) playS(false); paintSearch(); }
  const p = run.cyc.at(run.t);
  if (section?.id === 'routes') { drawMap(run.route.tour, p); if (document.activeElement !== scrub || run.play) scrub.value = (run.t / run.cyc.total) * 1000; }
  if (stage && !lost) {
    if (tracing) { if (tracer?.on) { const n = tracer.step(); text(traceBtn, n >= tracer.max ? 'Ray traced' : `Tracing ${Math.floor((n / tracer.max) * 100)}%`); } readout(p); return; }
    const moving = stage.frame(dt), busy = drawStage(p, dt), active = moving || busy || stage.dirty || blend < 1 || (mode === 'run' && run.play);
    if (!probing(raw) && (active || wake > 0)) { wake--; stage.dirty = false; stage.render(); if (active && raw < 0.5) { acc += raw; cnt++; } }
    if (cnt >= 45) { tune((acc / cnt) * 1000); acc = cnt = 0; }
    let on = 0; if (leadStep && stage.view.p.distanceTo(stage.shot.p) < 0.8) { const o = { table: stage.m.table, carriage: stage.m.carriage }[leadStep.dataset.on], v = new THREE.Vector3(...leadStep.dataset.at.split(',').map(Number)); if (o) v.add(o.position); const [x, y] = stage.project(v), b = $('.plate', leadStep).getBoundingClientRect(), o0 = $('#stage').getBoundingClientRect().top; on = 1; const l = $('line', lead), c = $('circle', lead); l.setAttribute('x1', Math.min(b.right, Math.max(b.left, x))); l.setAttribute('y1', Math.min(b.bottom, Math.max(b.top, y + o0)) - o0); l.setAttribute('x2', x); l.setAttribute('y2', y); c.setAttribute('cx', x); c.setAttribute('cy', y); }
    lead.style.opacity = on;
  }
  readout(p);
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
  else { const i = ORDER.indexOf(stage.tier); if (i > 0) { stage.scale = 1; stage.setTier(ORDER[i - 1]); } }
  return false;
}
// times a few finished frames before the picture appears, so slow graphics chips start at a setting they can keep up with
function calibrate(s) {
  for (;;) {
    for (let i = 0; i < 4; i++) s.cost();
    const c = [s.cost(), s.cost(), s.cost(), s.cost()].sort((a, b) => a - b), ms = (c[1] + c[2]) / 2;
    if (ms <= 17 || s.w < 200) return;
    if (ms > 30 && s.tier !== 'low') { s.setTier(ORDER[ORDER.indexOf(s.tier) - 1]); if (s.tier !== 'low') continue; return; }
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
const noGL = () => { $('#stage').style.background = 'url(poster.jpg) 60% center/cover'; $('#gl').hidden = true; traceBtn.hidden = true; $('.gfx').hidden = true; };
async function boot() {
  readScroll(); requestAnimationFrame(loop);
  const want = new URLSearchParams(location.search).get('gfx'), tier = TIERS[want] ? want : guess(); if (TIERS[want]) { auto = false; $('#gfx').value = want; }
  if (!tier) { noGL(); return; }
  try {
    await Promise.race([document.fonts.load('700 20px "Sofia Sans Variable"'), new Promise((r) => setTimeout(r, 2500))]);
    const { Stage } = await import('./stage.js'); const s = new Stage($('#gl'), tier);
    const fit = () => { const b = $('#stage').getBoundingClientRect(); s.size(Math.max(64, b.width), Math.max(64, b.height)); stopTrace(); stage && readScroll(); };
    fit(); stage = s; section = null; readScroll(); s.frame(0, true); blend = 1;
    drawStage(run.cyc.at(0), 0); s.render(); if (auto && tier !== 'low') calibrate(s); $('#gl').classList.add('on');
    new ResizeObserver(fit).observe($('#stage'));
    $('#gl').addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; }); $('#gl').addEventListener('webglcontextrestored', () => location.reload());
    window.__site = { stage, run, startTrace, get tracer() { return tracer; }, get mode() { return mode; } };
  } catch (e) { console.error(e); noGL(); }
}
if (calm.matches) play(false);
boot();
