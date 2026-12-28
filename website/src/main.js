import './style.css';
import * as THREE from 'three';
import { data, Cycle, ROUTES, HOLES, N, defaults, routeLength, cycleTime, batchTime, excellon, gap } from './sim.js';
import { SHOTS } from './shots.js';
import { routeMap, convergence, dots, bars, COL } from './charts.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], root = document.body;
const brief = defaults(), [NN, ACO] = ROUTES, f2 = (v) => v.toFixed(2), calm = matchMedia('(prefers-reduced-motion: reduce)');
const isSmall = () => matchMedia('(max-width:900px) and (max-aspect-ratio:6/5)').matches, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k;
const text = (el, v) => { if (el.textContent !== v) el.textContent = v; };
let msgT; const say = (t) => { const m = $('#msg'); m.textContent = t; m.classList.add('on'); clearTimeout(msgT); msgT = setTimeout(() => m.classList.remove('on'), 2600); };

/* ---- numbers in the copy ---- */
const LEN = ROUTES.map((r) => routeLength(r.tour)), CYC = ROUTES.map((r) => cycleTime(r.tour, brief)), MIN = ROUTES.map((r) => batchTime(r.tour, brief));
const WIN = CYC.indexOf(Math.min(...CYC)), PLACE = CYC.map((c) => ['1st', '2nd', '3rd', '4th'][CYC.filter((x) => x < c).length]); // the shortest drilling time takes the crown
const CROWN = '<svg class="crown" viewBox="0 0 32 26" aria-hidden="true"><use href="#crown"/></svg>', FASTEST = `<span class="win">${CROWN}Fastest to drill</span>`;
const late = (m, limit = brief.deadline) => `${f2(Math.abs(limit - m))} minutes ${m > limit ? 'late' : 'early'}`;
{
  const vals = { acoLen: f2(LEN[1]), acoMin: f2(MIN[1]), acoEarly: f2(brief.deadline - MIN[1]), cut: `${f2((1 - LEN[1] / LEN[0]) * 100)}%`, cyc: `${f2((1 - CYC[1] / CYC[0]) * 100)}%` };
  $$('[data-v]').forEach((e) => (e.textContent = vals[e.dataset.v]));
  const n = data.trials.filter((r) => r.len <= 900).length; $('#onTimeN').textContent = { 12: 'twelve' }[n] ?? n;
  $('#orderLine').textContent = ['H', ...ACO.tour, 'H'].join(', ');
  const p = $('.say'); p.innerHTML = p.textContent.trim().split(/\s+/).map((w) => `<span>${w}</span>`).join(' ');
}

/* ---- state ---- */
const cyc = ROUTES.map((r) => new Cycle(r.tour)), LAP = Math.max(...cyc.map((c) => c.total)) + 4.6, ALL = new Set(Object.keys(HOLES).map(Number)), NONE = new Set();
const run = { t: 0, play: true, rate: 1 }; let job = { ...brief }, scene = 0, own = {}, section = null, stage = null, orbitTo = null, wake = 3, focus = -1, phase = '', piles = [0, 0, 0, 0];
const seg = (box, items, get, set) => {
  box.replaceChildren(...items.map(([v, l]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.onclick = () => { set(v); paint(); }; b.dataset.v = v; return b; }));
  const paint = () => $$('button', box).forEach((b) => b.setAttribute('aria-pressed', String(get()) === b.dataset.v)); paint(); return paint;
};
const fill = (i) => i.style.setProperty('--f', `${((i.value - i.min) / (i.max - i.min)) * 100}%`);
addEventListener('input', (e) => e.target.type === 'range' && fill(e.target), true);
const END = 1e3; // scene time of a scene that has already finished, used when nothing plays by itself
function play(v) { if (v && scene >= END) { scene = 0; run.t = 0; } run.play = v; for (const b of [$('#play'), $('#playRace')]) b.textContent = v ? 'Pause' : 'Play'; wake = 3; }
$('#play').onclick = $('#playRace').onclick = () => play(!run.play);

/* ---- one chapter for each method: first the search, then one board at true speed ---- */
const SPLIT = 0.5, FIND = (ch) => (ch.r === NN ? 11 : 9), steps = { ACO: data.search.ACO.steps, PSO: data.search.PSO.steps, GA: data.search.GA.steps };
const best = (m, e) => { let r = steps[m][0]; for (const s of steps[m]) if (s[0] <= e) r = s; return r; };
const chapters = ROUTES.map((r, i) => {
  const el = $('#' + r.id.toLowerCase()); el.style.setProperty('--c', COL[r.id]); const parts = [['Travel', LEN[i] / brief.speed], ['Drilling', N * brief.drill], ['Board change', brief.handling]];
  $('.split', el).innerHTML = parts.map(([n, t]) => `<div style="--w:${t}"><dt>${n}</dt><dd>${f2(t)} s</dd><i></i></div>`).join('');
  $('.sum', el).innerHTML = `${i === WIN ? FASTEST : ''}One board takes ${f2(CYC[i])} seconds. The whole job takes <b class="${MIN[i] > brief.deadline ? 'late' : 'good'}">${f2(MIN[i])} minutes</b>, ${late(MIN[i])}.`;
  const line = $('.line', el); line.oninput = () => { play(false); scene = 0.6 + (line.value / 1000) * FIND({ r }); wake = 3; };
  return { r, i, el, k: 0, line, find: $('.find', el), drill: $('.drill', el), mm: $('.mm', el), clock: $('.clock', el), a: $('.find .live', el), b: $('.drill .live', el), bars: $$('.split i', el), c: cyc[i] };
});
const near = (k) => { const p = [0, ...NN.tour, 0]; return [p[k], p[k + 1], gap(p[k], p[k + 1])]; };
const DIST = [0]; for (let k = 0; k < 21; k++) DIST.push(DIST[k] + near(k)[2]);
// what the board shows while the search is running, k from 0 to 1
function paintFind(ch, k) {
  ch.k = k; if (document.activeElement !== ch.line || run.play) { ch.line.value = k * 1000; fill(ch.line); }
  if (ch.r === NN) {
    const q = k * 21, n = Math.min(20, Math.floor(q)), u = clamp((q - n) / 0.72), [a, b, d] = near(n), nm = (h) => (h ? `hole ${h}` : 'home'); ch.now = { n: k >= 1 ? 21 : n, u, d, a };
    text(ch.mm, f2(lerp(DIST[n], DIST[n + 1], clamp((q - n - 0.72) / 0.28)))); text(ch.a, n === 20 ? `Only home is left, ${f2(d)} mm away. The long trips pile up at the end.` : `From ${nm(a)}, the closest hole left is ${b}, ${f2(d)} mm away.`); return;
  }
  const e = Math.max(1, Math.round(1 + 2999 * k ** 2.1)), s = best(ch.r.id, e); ch.now = { e, tour: s[2] }; text(ch.mm, f2(s[1])); text(ch.a, `Shortest after ${e} of 3000 routes, seed ${ch.r.seed}`);
}
function paintDrill(ch, t) {
  const p = ch.c.at(t); text(ch.clock, f2(p.t)); text(ch.b, p.kind === 'handling' ? 'All twenty holes done, changing the board' : `${f2(p.dist)} mm, hole ${p.holes} of ${N}`);
  const travel = p.dist / brief.speed, change = Math.max(0, p.t - ch.c.tDone), parts = [[travel, LEN[ch.i] / brief.speed], [p.t - travel - change, N * brief.drill], [change, brief.handling]]; parts.forEach(([a, b], n) => ch.bars[n].style.setProperty('--k', clamp(a / b).toFixed(4))); return p;
}

/* ---- side by side ---- */
const NAMES = { NN: 'Nearest neighbour', ACO: 'Ant colony', PSO: 'Particle swarm', GA: 'Genetic algorithm' };
const lanes = (box, pick) => ROUTES.map((r, i) => {
  const b = document.createElement(pick ? 'button' : 'div'); if (pick) b.type = 'button'; b.className = 'lane'; b.style.cssText = `--c:${COL[r.id]};--i:${i}`;
  b.innerHTML = `<strong><span>${i === WIN ? CROWN : ''}${pick ? NAMES[r.id] : r.id}</span><small>${!pick ? NAMES[r.id] : r.seed ? `${r.id} seed ${r.seed}` : 'baseline'}</small></strong><span class="big"></span><span class="sub"></span>${pick ? '<i></i>' : ''}<span class="end"></span>${pick && i === WIN ? FASTEST : ''}`; b.classList.toggle('first', i === WIN); box.append(b);
  if (pick) b.onclick = () => { focus = focus === i ? -1 : i; paintFocus(); readScroll(); }; return { b, r, i, big: $('.big', b), sub: $('.sub', b), end: $('.end', b), bar: $('i', b) };
});
const L1 = lanes($('#cols'), true), L2 = lanes($('#piles'), false);
function paintFocus() { L1.forEach((l) => { l.b.setAttribute('aria-pressed', l.i === focus); l.b.setAttribute('aria-label', `${NAMES[l.r.id]}, ${focus === l.i ? 'show all four' : 'look closer'}`); }); $('#cols').classList.toggle('one', focus >= 0); $('#four').hidden = focus < 0; wake = 3; }
$('#four').onclick = () => { const b = L1[focus]?.b; focus = -1; paintFocus(); readScroll(); b?.focus(); };
paintFocus();
seg($('#speeds'), [[0.25, '¼ speed'], [1, 'True speed'], [4, '4×']], () => run.rate, (v) => { run.rate = v; play(true); });
const scrub = $('#scrub'); scrub.oninput = () => { play(false); run.t = (scrub.value / 1000) * LAP; wake = 3; };
function paintRace() {
  for (const l of L1) {
    const c = cyc[l.i], t = Math.min(run.t, c.total), p = c.at(t), done = t >= c.total; l.p = p; text(l.big, `${f2(t)} s`);
    text(l.sub, p.kind === 'handling' ? `${f2(p.dist)} mm, ${done ? `${isSmall() ? '' : 'finished '}${PLACE[l.i]}` : isSmall() ? 'next board' : 'changing board'}` : `${f2(p.dist)} mm, hole ${p.holes} of ${N}`); l.bar.style.setProperty('--k', (t / CYC[0]).toFixed(4));
    text(l.end, l.i ? `${f2(CYC[0] - CYC[l.i])} s faster per board` : 'the time to beat'); l.b.classList.toggle('done', done);
  }
  $('#cols').classList.toggle('won', run.t >= CYC[WIN]);
  if (document.activeElement !== scrub || run.play) { scrub.value = (run.t / LAP) * 1000; fill(scrub); }
}

/* ---- where the seconds go ---- */
$('#rows').innerHTML = ROUTES.map((r, i) => `<div class="bar${i === WIN ? ' first' : ''}" style="--c:${COL[r.id]}"><strong>${NAMES[r.id]}${i === WIN ? CROWN : ''}</strong><span class="track"><span class="p1" style="--w:${brief.handling}"><i></i><em>Board change 5.00 s</em></span><span class="p2" style="--w:${N * brief.drill}"><i></i><em>Drilling 4.00 s</em></span><span class="p3" style="--w:${LEN[i] / brief.speed}"><i></i><em>Travel ${f2(LEN[i] / brief.speed)} s</em></span></span><b>${f2(CYC[i])} s</b></div>`).join('');

/* ---- 480 boards ---- */
function paintBatch(t) {
  text($('#bT'), f2(t));
  L2.forEach((l, i) => {
    const n = Math.min(brief.boards, (t * 60) / CYC[i]), fin = t >= MIN[i] - 1e-9, whole = fin ? brief.boards : Math.floor(n + 1e-9); piles[i] = n; text(l.big, `${whole}`); text(l.sub, 'boards');
    text(l.end, fin ? `${f2(MIN[i])} min` : t >= brief.deadline ? `${brief.boards - whole} short` : 'drilling'); l.b.classList.toggle('done', fin); l.b.classList.toggle('late', t > brief.deadline - 1e-6 && MIN[i] > brief.deadline);
  });
  text($('#bNow'), t < brief.deadline ? 'The bright bar marks the full order.' : t < MIN[0] ? 'Time is up. Three stacks are full, nearest neighbour is not.' : `Nearest neighbour finishes ${f2(MIN[0] - brief.deadline)} minutes late.`);
}

/* ---- results ---- */
{
  const S = data.summary, rows = ROUTES.map((r, i) => { const s = S[r.id]; return [r, LEN[i], CYC[i], MIN[i], brief.deadline - MIN[i], s?.['Mean (mm)'], s?.['Sample SD (mm)'], s?.['On time (out of 10)'], s?.['Mean run time (s)']]; });
  const heads = ['Best travel', 'One board', '480 boards', 'Against 120 min', 'Mean travel', 'Sample SD', 'Runs on time', 'Run time'], top = heads.map((_, k) => { const v = rows.map((q) => q[k + 1]).filter((x) => x != null); return [3, 6].includes(k) ? Math.max(...v) : Math.min(...v); });
  const show = [(v) => `${f2(v)} mm`, (v) => `${f2(v)} s`, (v) => `${f2(v)} min`, (v) => `${f2(Math.abs(v))} ${v < 0 ? 'late' : 'early'}`, (v) => `${f2(v)} mm`, (v) => `${f2(v)} mm`, (v) => `${v} of 10`, (v) => `${v.toFixed(3)} s`];
  $('#sum').innerHTML = `<thead><tr><th scope="col">Method</th>${heads.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((q, i) => `<tr class="${i === WIN ? 'first' : ''}" style="--c:${COL[q[0].id]}"><th scope="row">${NAMES[q[0].id]}${i === WIN ? CROWN : ''}<small>${q[0].seed ? `${q[0].id} seed ${q[0].seed}` : 'baseline'}</small></th>${heads.map((_, k) => { const v = q[k + 1]; return `<td class="${v == null ? 'none' : v === top[k] ? 'best' : k === 3 && v < 0 ? 'late' : ''}">${v == null ? 'one route' : show[k](v)}</td>`; }).join('')}</tr>`).join('')}</tbody>`;
}
const drawConv = convergence($('#conv')), evals = $('#evals'); evals.addEventListener('input', () => (own.evals = true));
function paintConv() { const e = +evals.value, v = drawConv(e); text($('#evalOut'), `${e}`); text($('#convNow'), `ACO ${f2(v.ACO)} mm, GA ${f2(v.GA)} mm, PSO ${f2(v.PSO)} mm.`); fill(evals); }
evals.oninput = paintConv; paintConv();
const mini = routeMap($('#mini'));
const RUNS = dots($('#dots'), (r) => { const b = batchTime(r.tour, brief); mini(r.tour, COL[r.method]); text($('#dotNow'), `${r.method} seed ${r.seed}: ${f2(r.len)} mm, ${f2(b)} minutes, ${late(b)}.`); }); RUNS[0].go();
for (const e of ['pointerdown', 'keydown']) $('#dots').addEventListener(e, () => (own.dots = true));

/* ---- what if ---- */
const KNOBS = [['handling', 'Board change', 2, 10, 0.1, (v) => `${v.toFixed(1)} s`], ['drill', 'Drilling per hole', 0.05, 0.5, 0.01, (v) => `${f2(v)} s`], ['speed', 'Travel speed', 50, 500, 5, (v) => `${v} mm/s`], ['boards', 'Boards', 60, 720, 10, (v) => `${v}`], ['acc', 'Acceleration', 0, 20000, 500, (v) => (v ? `${(v / 1000).toFixed(1)} m/s²` : 'ignored')]];
// the ACO route stays the fastest while every move is long enough to reach full speed
const minGap = Math.min(...Object.keys(HOLES).flatMap((a) => [0, ...Object.keys(HOLES)].filter((b) => a !== b).map((b) => gap(+a, +b))));
const drawBars = bars($('#bars'), ROUTES), PRESET = { brief: {}, six: { handling: 6 }, real: { acc: 5000 } }; let jobPiles = [0, 0, 0, 0], jobWin = 1;
$('#knobs').innerHTML = KNOBS.map(([k, l, a, b, s]) => `<label>${l}<output id="o-${k}"></output><input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}"></label>`).join('');
function paintJob() {
  $$('[data-preset]').forEach((b) => b.setAttribute('aria-pressed', JSON.stringify({ ...brief, ...PRESET[b.dataset.preset] }) === JSON.stringify(job)));
  for (const [k, , , , , fmt] of KNOBS) { $(`#o-${k}`).textContent = fmt(job[k]); const i = $(`[data-k=${k}]`); i.value = job[k]; fill(i); }
  const t = drawBars(job), a = t[1]; jobWin = Math.min(...t) <= job.deadline ? t.indexOf(Math.min(...t)) : -1; const per = (job.deadline * 60) / job.boards, exact = !job.acc || job.speed ** 2 / job.acc <= minGap, room = per - cycleTime(ACO.tour, { ...job, handling: 0 }), ok = t.filter((v) => v <= job.deadline).length;
  jobPiles = t.map((v) => 480 * Math.min(1, job.deadline / v));
  $('#shiftText').textContent = `${['No route finishes', 'One route finishes', 'Two routes finish', 'Three routes finish', 'All four routes finish'][ok]} in time. The ACO route takes ${f2(a)} minutes, ${late(a, job.deadline)}. ` + (room <= 0 ? 'That leaves no time for board changes.' : !exact ? `On this route, a board change can take up to ${f2(Math.floor(room * 100) / 100)} s.` : `With these settings, a board change can take up to ${f2(Math.floor(room * 100) / 100)} s. Beyond that, no drilling order can meet the limit.`); wake = 40;
}
$('#knobs').oninput = (e) => { own.job = true; job[e.target.dataset.k] = +e.target.value; paintJob(); };
$$('[data-preset]').forEach((b) => (b.onclick = () => { own.job = true; job = { ...brief, ...PRESET[b.dataset.preset] }; paintJob(); }));
paintJob();

/* ---- drill file ---- */
$('#dl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([excellon(ACO)], { type: 'text/plain' })); a.download = 'pcb-aco-seed1.drl'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); say('Drill file downloaded'); };
$('#copy').onclick = async () => { try { await navigator.clipboard.writeText(['H', ...ACO.tour, 'H'].join('-')); say('Order copied'); } catch { getSelection().selectAllChildren($('#orderLine')); say('Press Ctrl+C to copy the selected order'); } };

/* ---- scroll drives everything ---- */
const links = $$('nav a'), secs = $$('main > section'), box = new Map(); let stops = [], vh = innerHeight;
const V3 = () => new THREE.Vector3(), A = { p: V3(), t: V3() }, B = { p: V3(), t: V3() };
// each stop is a stretch of the page with one camera view
function measure() {
  vh = innerHeight; stops = []; stage?.lab.arrange(isSmall()); const y0 = scrollY;
  for (const s of secs) {
    const r = s.getBoundingClientRect(), top = r.top + y0, h = r.height, id = s.id || 'top'; box.set(s, { top, h }); const at = (q) => top + q * (h - vh) + vh / 2, ch = chapters.find((c) => c.el === s);
    if (ch) stops.push({ s, id, name: 'plan', n: ch.i, a: top, b: at(SPLIT) }, { s, id, name: 'drill', n: ch.i, a: at(SPLIT), b: top + h });
    else if (id === 'file') stops.push({ s, id, name: 'name', a: top, b: top + h * 0.42 }, { s, id, name: 'end', a: top + h * 0.42, b: top + h });
    else stops.push({ s, id, name: { top: 'hero', brief: 'brief', race: 'race', time: 'race', batch: 'batch', results: 'batch', shift: 'job' }[id], a: top, b: top + h });
  }
}
const prog = (el) => { const b = box.get(el); return b ? clamp((scrollY - b.top) / (b.h - vh)) : 0; };
const show = (el, o, k = 0) => { el.style.setProperty('--o', o.toFixed(3)); el.style.setProperty('--k', k.toFixed(3)); el.classList.toggle('see', o > 0.01); };
const HALF = { x: 0, y: 0, follow: 0, key: 1, lamp: 1, blur: 0.4, sh: 13.5, ao: 0.9, spread: 0 };
function pose(stop, f, out) {
  const one = stop.name === 'race' && focus >= 0, def = SHOTS[one ? 'focus' : stop.name], small = isSmall(), s = { ...HALF, ...def, ...(small ? { x: 0, ...def.m } : null) }, q = clamp((f - stop.a) / (stop.b - stop.a));
  out.p.set(...s.p); out.t.set(...s.t); if (s.go) { const v = out.p.sub(out.t), a = calm.matches ? 0 : s.go[0] * (q - 0.5); v.applyAxisAngle(THREE.Object3D.DEFAULT_UP, a).multiplyScalar(lerp(1, s.go[1], q)); out.p.add(out.t); }
  if (small && vh < 740 && stop.name === 'race') s.y -= 0.035;
  const n = stop.n ?? (one ? focus : -1); if (n >= 0 && stage) { const g = stage.lab.home(n); for (const v of [out.p, out.t]) { v.x += g[0]; v.z += g[1]; } }
  return Object.assign(out, { f: s.f, k: s.follow, x: s.x, y: s.y, need: s.need, key: s.key, lamp: s.lamp, blur: s.blur, sh: s.sh, ao: s.ao, spread: s.spread });
}
function readScroll() {
  if (!stops.length) return; const f = scrollY + vh / 2; let i = stops.findIndex((s) => f < s.b); if (i < 0) i = stops.length - 1;
  let j = i, k = 0; const me = stops[i], w = (a, b) => Math.min(vh * 0.42, (a.b - a.a) * 0.4, (b.b - b.a) * 0.4), cut = (a, b) => SHOTS[a.name].set !== SHOTS[b.name].set;
  if (stops[i + 1] && f > me.b - w(me, stops[i + 1])) { j = i + 1; k = 0.5 * (1 - (me.b - f) / w(me, stops[j])); } else if (i && f < me.a + w(me, stops[i - 1])) { j = i - 1; k = 0.5 * (1 - (f - me.a) / w(me, stops[j])); }
  if (stage) {
    // a change of subject goes through black, everything else is one camera move
    let fade = 0; for (const [n, y] of [[i + 1, me.b], [i - 1, me.a]]) if (stops[n] && cut(me, stops[n])) fade = Math.max(fade, 1 - ss(0.03, 0.24, Math.abs(f - y) / vh)); stage.fade = fade;
    const set = SHOTS[me.name].set, jump = stage.set !== set; if (jump) stage.show(set); if (j !== i && cut(me, stops[j])) k = 0;
    const a = pose(me, f, A), b = pose(stops[j], f, B), e = k * k * (3 - 2 * k); if (e) orbitTo(a, b, e); const o = {}; for (const q of ['f', 'k', 'x', 'y', 'need', 'key', 'lamp', 'blur', 'sh', 'ao', 'spread']) o[q] = lerp(a[q], b[q], e);
    stage.lookFrom(a.p, a.t, o); if (jump) stage.frame(0, true);
  }
  if (me.s !== section) { section = me.s; enter(); }
  const id = section.id, y = scrollY;
  { const q = clamp(y / (vh * 0.9)); show($('.hero .pin'), 1 - ss(0.25, 0.95, q), q); }
  const ch = chapters.find((c) => c.el === section); let ph = id;
  if (ch) {
    const q = prog(ch.el), hot = f >= stops.find((s) => s.s === section && s.name === 'drill').a; ph = id + (hot ? '2' : '1'); const o1 = 1 - ss(SPLIT - 0.09, SPLIT - 0.02, q), o2 = ss(SPLIT + 0.03, SPLIT + 0.1, q); show(ch.find, o1, 1 - o1 ? -(1 - o1) : 0); show(ch.drill, o2, 1 - o2);
  }
  if (ph !== phase) { phase = ph; own = {}; scene = run.play ? 0 : END; if (ch || id === 'race') run.t = run.play ? 0 : ch ? ch.c.tDone : LAP; }
  wake = Math.max(wake, 3);
}
function enter() {
  const id = section.id || 'top'; root.dataset.sec = id; root.dataset.scrim = section.dataset.scrim ?? ''; links.forEach((a) => (a.hash === '#' + id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  if (stage) stage.orbit = [0, 0]; if (id !== 'race' && focus >= 0) { focus = -1; paintFocus(); }
}
addEventListener('scroll', readScroll, { passive: true });
new ResizeObserver(() => { measure(); readScroll(); }).observe($('main')); addEventListener('resize', () => { measure(); readScroll(); });

/* ---- every scene plays by itself from the moment it is on screen ---- */
const WORDS = $$('.say span'), ROWS = $$('#rows .bar'), PRESETS = ['brief', 'six', 'real'], BATCH = 19;
function playScene(dt) {
  if (run.play) scene += dt; const id = section?.id, t = scene, ch = chapters.find((c) => c.el === section);
  if (id === 'brief') { const n = WORDS.length, q = Math.max(clamp(t / 7), prog(section)); WORDS.forEach((w, i) => w.style.setProperty('--a', ss(i / n, (i + 5) / n, q * 1.12).toFixed(3))); }
  if (ch) paintFind(ch, clamp((t - 0.6) / FIND(ch)));
  if (id === 'time') { const q = clamp(t / 6); ROWS.forEach((b, n) => { [0.04, 0.16, 0.3 + n * 0.09].forEach((a, m) => $(`.p${m + 1}`, b).style.setProperty('--k', ss(a, a + 0.15, q).toFixed(4))); b.style.setProperty('--t', ss(0.42 + n * 0.09, 0.5 + n * 0.09, q).toFixed(3)); }); $('.verdict').style.setProperty('--o', ss(0.78, 0.88, q).toFixed(3)); $('#rows').classList.toggle('won', q > 0.86); }
  if (id === 'batch') { if (run.play && t >= BATCH) scene = 0; paintBatch(t < 11.5 ? clamp((t - 0.8) / 8) * brief.deadline : lerp(brief.deadline, MIN[0], clamp((t - 11.5) / 1.8))); }
  if (id === 'results' && run.play) {
    if (!own.evals) { const u = (t % 13) / 8, e = Math.round(1 + 2999 * clamp(u) ** 2); if (+evals.value !== e) { evals.value = e; paintConv(); } }
    if (!own.dots) { const n = Math.floor(t / 1.3) % RUNS.length; if (n !== own.run) { own.run = n; RUNS[n].go(); } }
  }
  if (id === 'shift' && run.play && !own.job) { const n = Math.floor(t / 5) % 3; if (n !== own.preset) { own.preset = n; job = { ...brief, ...PRESET[PRESETS[n]] }; paintJob(); } }
  // changing text is only read out once somebody has taken over
  if (id === 'results') $('#dotNow').setAttribute('aria-live', own.dots ? 'polite' : 'off'); if (id === 'shift') $('#shiftText').setAttribute('aria-live', own.job ? 'polite' : 'off');
}

/* ---- moving on by itself: from a search to its drilling, and through the whole page with Play all ---- */
const TOUR = [['top', 0, 6], ['brief', 0.5, 9], ...chapters.flatMap((c) => [[c.el.id, 0.22, FIND(c) + 2.6, '1'], [c.el.id, 0.8, c.c.total + 0.3, '2']]), ['race', 0.5, LAP], ['time', 0.5, 9], ['batch', 0.5, BATCH - 0.5], ['results', 0, 9], ['results', 1, 12], ['shift', 0.22, 15], ['file', 0, 6], ['file', 1, 1]];
let glide = null, hand = -1e9, tour = -1, stay = 0;
const spot = ([id, q]) => { const b = box.get(id === 'top' ? secs[0] : $('#' + id)); return Math.round(b.top + q * Math.max(0, b.h - vh)); };
const go = (y, s) => { glide = { from: scrollY, y, s, u: 0, at: scrollY }; };
function setTour(n) { tour = n; stay = 0; const b = $('#tour'); b.textContent = n < 0 ? 'Play all' : 'Stop'; b.setAttribute('aria-pressed', n >= 0); root.classList.toggle('touring', n >= 0); if (n < 0) glide = null; }
function byHand() { hand = performance.now(); glide = null; if (tour >= 0) setTour(-1); }
$('#tour').onclick = () => { if (tour >= 0) { setTour(-1); return; } if (focus >= 0) { focus = -1; paintFocus(); } let n = TOUR.findIndex(([id, , , p]) => id + (p ?? '') === phase); if (n < 0 || section.id === 'file') n = 0; play(true); setTour(n); scene = 0; run.t = 0; go(spot(TOUR[n]), 1.4); };
addEventListener('wheel', byHand, { passive: true }); addEventListener('touchmove', (e) => e.target.type === 'range' || byHand(), { passive: true });
addEventListener('keydown', (e) => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ', 'Tab'].includes(e.key) && !(e.target.type === 'range' || (e.key === ' ' && e.target.closest('button')))) byHand(); });
document.addEventListener('click', (e) => e.target.closest('a') && byHand());
function moveOn(dt, now) {
  if (glide) {
    if (Math.abs(scrollY - glide.at) > 6) { byHand(); return; } // somebody dragged the scroll bar
    glide.u = Math.min(1, glide.u + dt / glide.s); const u = glide.u, e = u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2; scrollTo({ top: lerp(glide.from, glide.y, e), behavior: 'instant' }); glide.at = scrollY; if (u >= 1) glide = null; return;
  }
  if (!run.play || (intro < 1 && stage)) return;
  if (tour >= 0) { stay += section?.id === 'race' ? dt * run.rate : dt; if (stay < TOUR[tour][2]) return; if (tour + 1 >= TOUR.length) { setTour(-1); return; } const from = scrollY; tour++; stay = 0; go(spot(TOUR[tour]), 1.8 + Math.min(1, Math.abs(spot(TOUR[tour]) - from) / vh / 3)); return; }
  const ch = chapters.find((c) => c.el === section); if (!ch || !phase.endsWith('1') || scene < FIND(ch) + 2.6 || now - hand < 1500 || Math.abs(prog(ch.el) - SPLIT / 2) > SPLIT / 2 - 0.001) return;
  go(spot([ch.el.id, 0.8]), 1.8);
}

/* ---- lamp under the pointer, tilting plates, parallax ---- */
const look = [0, 0]; let litNow = [];
{ const io = new IntersectionObserver((l) => l.forEach((e) => { litNow = litNow.filter((x) => x !== e.target); if (e.isIntersecting) litNow.push(e.target); })); $$('.shine').forEach((x) => io.observe(x)); }
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  for (const s of litNow) { const r = s.getBoundingClientRect(); s.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(0)}px`); s.style.setProperty('--my', `${(e.clientY - r.top).toFixed(0)}px`); }
  if (!calm.matches) { const k = section === secs[0] || section?.id === 'file' ? 4.5 : ['race', 'time', 'batch', 'results'].includes(section?.id) ? 0.12 : 1; look[0] = (e.clientX / innerWidth - 0.5) * -0.09 * k; look[1] = (e.clientY / innerHeight - 0.5) * -0.05 * k; wake = 3; }
}, { passive: true });

/* ---- drag to look around ---- */
{
  let d = null;
  addEventListener('pointerdown', (e) => { if (!stage || e.button || e.pointerType === 'touch' || e.target.closest('main *,.top')) return; d = [e.clientX, e.clientY, ...stage.orbit]; root.classList.add('drag'); });
  addEventListener('pointermove', (e) => { if (!d) return; stage.orbit = [d[2] - (e.clientX - d[0]) * 0.005, clamp(d[3] - (e.clientY - d[1]) * 0.004, -0.7, 0.4)]; wake = 3; });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { d = null; root.classList.remove('drag'); });
}

/* ---- main loop ---- */
let last = 0, spin = 0, intro = calm.matches ? 1 : 0, rest = 0, lost = false, sway = 0; const put = {}, side = [0, 0, 0, 0];
const css = (k, v) => { if (Math.abs((put[k] ?? -1e9) - v) > 0.25) { put[k] = v; root.style.setProperty(k, `${v.toFixed(1)}px`); } };
function drawStage(dt) {
  const id = section?.id, s = stage; if (run.play) spin += dt * 40;
  if (s.set === 'pcb') { if (run.play) sway += dt; const lay = id === 'file' ? 0.96 : 1.12, a = calm.matches ? 0 : Math.sin(sway * 0.42) * 0.13; s.pcb.root.rotation.set(lay, 0, 0); s.pcb.root.rotation.z = -0.1 - a; s.pcb.tick(calm.matches ? 0 : sway); return; }
  if (s.set === 'mach') { const c = cyc[1], p = c.at(run.t % c.total); s.m.pose(p, spin); s.route.set(ACO.tour); s.route.u.uDone.value = s.m.swapped ? 0 : p.dist; s.m.setHoles(new Set(s.m.swapped ? [] : ACO.tour.slice(0, p.holes))); return; }
  const lab = s.lab, ch = chapters.find((c) => c.el === section), hot = phase.endsWith('2'), view = s.view, piled = id === 'batch' || id === 'results' || id === 'shift'; lab.arrange(isSmall()); lab.spread(view.spread);
  const goal = id === 'shift' ? jobPiles : id === 'results' ? [480, 480, 480, 480] : piles; if (piled) goal.forEach((v, i) => (side[i] = calm.matches || id === 'batch' ? v : side[i] + (v - side[i]) * Math.min(1, dt * 6))); lab.stacks(piled, side);
  lab.at.forEach((a, i) => {
    const L = a.line, mine = ch?.i === i; L.set(a.route.tour); L.u.uAll.value = 0; L.u.uTint.value = ch || !i ? 0 : 0.4; L.u.uW.value = ch ? 0.68 : 1; L.u.uK.value = 1; if (a.edges) a.edges.mesh.visible = false; if (a.reach) a.reach.mesh.visible = false; let holes = NONE, on = false, p = null; a.board.position.set(0, 0, 0);
    if (ch && !mine) { L.u.uAll.value = i < ch.i ? 1 : 0; L.u.uK.value = i < ch.i ? 1 : 0; holes = i < ch.i ? ALL : NONE; }
    else if (mine && !hot) {
      const w = ch.now; if (a.reach) { const n = Math.min(w.n, 21); L.u.uAhead.value = 0; L.u.uDone.value = DIST[n]; holes = new Set(NN.tour.slice(0, n)); if (w.n < 21 && w.a != null) { a.reach.mesh.visible = true; a.reach.set(w.a, w.u * w.d, 1); if (w.u >= 1) L.u.uDone.value = DIST[n] + w.d * clamp((ch.k * 21 - n - 0.72) / 0.28); } }
      else { L.set(w.tour); L.u.uAll.value = 1; a.edges.mesh.visible = true; a.edges.at(w.e); a.edges.u.uK.value = 1; }
    } else if (mine) { p = ch.p; L.u.uAhead.value = 0.6; const h = p.kind === 'handling' ? p.u : 0, fresh = lab.change(a, h); L.u.uDone.value = fresh ? 0 : p.dist; holes = new Set(fresh ? [] : a.route.tour.slice(0, p.holes)); on = true; }
    else if (id === 'race' || id === 'time') { p = L1[i].p; L.u.uAhead.value = 0.45; L.u.uDone.value = p.dist; holes = new Set(a.route.tour.slice(0, p.holes)); on = true; }
    lab.pose(a, p ?? cyc[i].at(0), on || (view.spread > 0 && view.spread < 0.7), spin); lab.setHoles(a, holes);
    if (mine && hot) s.follow = [a.nose.position.x, a.nose.position.z + 0.875];
  });
  if (!ch) s.follow = [0, 0];
  // the winner gets its crown when it finishes
  const first = id === 'shift' ? jobWin : WIN, crowned = id === 'race' ? run.t >= CYC[WIN] : id === 'batch' ? piles[WIN] >= brief.boards : id === 'shift' && first >= 0; if (lab.crownOn(Math.max(0, first), crowned && !s.fade, dt, calm.matches ? 0 : s.time, id !== 'race', s.cam, calm.matches)) wake = 3;
}
// the labels stand under their boards
function pinLabels() {
  const lab = stage.lab, low = [], id = section?.id; if (id !== 'race' && id !== 'batch') return;
  const low1 = id === 'race' ? $('#race .ctrls').offsetTop - L1[0].b.offsetHeight - 2 : 1e4; // never under the controls
  lab.at.forEach((a, i) => { const g = a.g.position, [x, y] = stage.project(P3.set(g.x, 0.715, g.z + (id === 'batch' ? 0.2 : isSmall() ? 0.3 : 0.23))); css(`--x${i}`, x); css(`--y${i}`, Math.min(y, low1)); low.push(x); }); css('--gap', Math.abs(low[1] - low[0]));
}
const P3 = new THREE.Vector3();
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000, dt = Math.min(0.1, raw); last = now; if (document.hidden) return;
  const id = section?.id, ch = chapters.find((c) => c.el === section), racing = id === 'race' || id === 'time', lap = racing ? LAP : ch ? ch.c.total : cyc[1].total;
  if (run.play && id !== 'time') { run.t += dt * (id === 'race' ? run.rate : 1); if (run.t >= lap) run.t %= lap; } if (id === 'time') run.t = LAP;
  moveOn(dt, now); playScene(dt); if (racing) paintRace(); if (ch) { ch.p = paintDrill(ch, Math.min(run.t, lap)); }
  if (!stage || lost) return; watch(raw);
  // the hall wakes up: lamp rows switch on from the far end, then the light over the board
  if (intro < 1) { intro = Math.min(1, intro + dt / 2.6); if (intro > 0.42) root.classList.replace('wait', 'lit'); stage.on = ss(0, 0.62, intro); stage.power = ss(0.45, 1, intro) * (intro > 0.5 && intro < 0.56 ? 0.4 : 1); stage.full = true; wake = 3; }
  stage.look = look; if (run.play) stage.time += dt;
  stage.cover.visible = !!ch && !isSmall(); stage.cover.material.uniforms.x.value = -1 + 2 * 0.275; const dim = id === 'results' || id === 'time'; // almost black behind the charts
  const moving = stage.frame(dt); drawStage(dt); stage.grade.uniforms.uFade.value = stage.fade ?? 0; pinLabels();
  if (moving || stage.dirty || (run.play && (!dim || ++rest % 4 === 0)) || wake > 0) { wake--; stage.dirty = false; stage.render(); }
}

// if the page still falls behind while it runs, it drops effects one step at a time, never pixels
let slow = 0, seen = 0; function watch(s) { if (s > 0.25 || intro < 1) { slow = seen = 0; return; } seen++; if (s > 0.027) slow++; if (seen < 150) return; if (slow > 90 && stage.level < 2) stage.pace(stage.level + 1); slow = seen = 0; }

const noGL = () => { root.classList.add('nogl'); $('#stage').style.background = 'linear-gradient(#07080a66,#07080a99),url(poster.jpg) 50% center/cover'; $('#gl').hidden = true; root.classList.replace('wait', 'lit'); };
async function boot() {
  root.classList.add('wait'); measure(); readScroll(); requestAnimationFrame(loop);
  const q = new URLSearchParams(location.search); if (q.has('video')) $$('.matric').forEach((e) => e.remove()); const probe = document.createElement('canvas').getContext('webgl2'); if (!probe) { noGL(); return; } probe.getExtension('WEBGL_lose_context')?.loseContext();
  try {
    await Promise.race([Promise.all(['640 20px "Hanken Grotesk Variable"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]);
    const lib = await import('./stage.js'), s = new lib.Stage($('#gl'), { small: isSmall(), hide: q.has('video') }); orbitTo = lib.orbitTo;
    const fit = () => { const b = $('#stage').getBoundingClientRect(); if (Math.round(b.width) === s.w && Math.round(b.height) === s.h) return; s.size(Math.max(64, Math.round(b.width)), Math.max(64, Math.round(b.height))); measure(); stage && readScroll(); };
    fit(); stage = s; s.lab.arrange(isSmall()); section = null; phase = ''; s.show('pcb'); readScroll(); s.show(s.set); s.frame(0, true); paintRace(); for (const c of chapters) c.p = c.c.at(0); L1.forEach((l, i) => (l.p ??= cyc[i].at(0))); drawStage(0);
    // times a few finished frames so that fast graphics chips can add extra smoothness
    if (!q.has('fast')) { for (let i = 0; i < 3; i++) s.cost(); const c = [s.cost(), s.cost(), s.cost()].sort((a, b) => a - b)[1] / s.ratio ** 2; s.pace(c > 11 ? 1 : 0, c < 4 ? 1.5 : 1); if (s.level) { for (let i = 0; i < 3; i++) s.cost(); let m = 0; for (let i = 0; i < 6; i++) m += s.cost() / 6; if (m > 24) s.pace(2); } } else s.pace(+q.get('fast') || 1);
    if (scrollY > vh) intro = 1; if (intro >= 1) root.classList.replace('wait', 'lit'); s.render(); $('#gl').classList.add('on');
    new ResizeObserver(fit).observe($('#stage'));
    $('#gl').addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; }); $('#gl').addEventListener('webglcontextrestored', () => location.reload());
    window.__site = { stage, run, cyc, skip: () => { intro = 1; s.on = s.power = 1; s.full = true; root.classList.replace('wait', 'lit'); }, get phase() { return phase; }, get scene() { return scene; }, set scene(v) { scene = v; }, get tour() { return tour; }, get piles() { return side; } };
  } catch (e) { console.error(e); noGL(); }
}
if (calm.matches) play(false);
boot();
