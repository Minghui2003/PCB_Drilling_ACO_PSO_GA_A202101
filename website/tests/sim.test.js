import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { data, routeLength, batchTime, cycleTime, defaults, Cycle, ROUTES, DRILL_STEPS, drillPose, moveAt, moveTime, excellon, trial, N } from '../src/sim.js';

const s = defaults(), near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
const csv = readFileSync(new URL('../../results/trials.csv', import.meta.url), 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split(','));

test('numerical route is 1938.44 mm, bad routes rejected', () => {
  assert.equal(routeLength([...Array(20)].map((_, i) => i + 1)).toFixed(2), '1938.44');
  assert.throws(() => routeLength([1, 2, 3, 4, 5, 5, ...[...Array(14)].map((_, i) => i + 7)]));
  assert.throws(() => routeLength([...Array(19)].map((_, i) => i + 1)));
});
test('all 30 trials match results/trials.csv', () => {
  assert.equal(csv.length, 30);
  for (const [m, seed, , best, cyc, batch, ok, , route] of csv) {
    const r = trial(m, +seed);
    assert.equal(`H-${r.tour.join('-')}-H`, route);
    near(routeLength(r.tour), +best); near(cycleTime(r.tour, s), +cyc); near(batchTime(r.tour, s), +batch, 1e-8);
    assert.equal(batchTime(r.tour, s) <= 120, ok === 'True');
  }
});
test('headline numbers', () => {
  const [nn, aco] = ROUTES.map((r) => r.tour);
  assert.equal(batchTime(nn, s).toFixed(2), '127.69'); assert.equal(batchTime(aco, s).toFixed(2), '114.39');
  assert.equal(batchTime(aco, { ...s, handling: 6 }).toFixed(2), '122.39');
  assert.equal(batchTime(nn, { ...s, handling: 6 }).toFixed(2), '135.69');
});
test('animation clock and odometer agree with the formulas', () => {
  for (const r of data.trials) for (const acc of [0, 5000]) {
    const p = { ...s, acc }, c = new Cycle(r.tour, p);
    near(c.total, cycleTime(r.tour, p), 1e-9); near(c.at(c.total).dist, routeLength(r.tour), 1e-9);
    assert.equal(c.at(c.tDone + 1e-6).holes, N);
  }
});
test('position is continuous and never faster than 150 mm/s', () => {
  for (const acc of [0, 3000, 30000]) {
    const c = new Cycle(ROUTES[1].tour, { ...s, acc }); let a = c.at(0);
    for (let t = 0.001; t < c.total; t += 0.001) {
      const b = c.at(t); assert.ok(Math.hypot(b.x - a.x, b.y - a.y) <= 0.1501); assert.ok(b.dist >= a.dist - 1e-9);
      if (b.kind === 'drill') near(Math.hypot(b.vx, b.vy), 0);
      a = b;
    }
  }
});
test('short moves with low acceleration', () => { for (const d of [0.5, 5, 80]) near(moveAt(moveTime(d, 150, 3000), d, 150, 3000)[0], d); });
test('drill cycle adds up to 0.20 s and is continuous', () => {
  near(DRILL_STEPS.reduce((a, b) => a + b.t, 0), 0.2); assert.ok(DRILL_STEPS.every((d) => d.t > 0));
  let a = drillPose(0).tip, low = 9;
  for (let u = 0; u <= 1; u += 1e-4) { const b = drillPose(u).tip; assert.ok(Math.abs(b - a) < 0.01); a = b; low = Math.min(low, b); }
  near(low, -2.3, 0.01); near(drillPose(1).tip, drillPose(0).tip);
});
test('drill file lists 20 holes in order', () => {
  const l = excellon(ROUTES[1]).split('\n').filter((x) => x[0] === 'X'); assert.equal(l.length, 21); assert.equal(l[0], 'X10.000Y65.000');
});
