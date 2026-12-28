import test from 'node:test';
import assert from 'node:assert/strict';
import { gap, ROUTES, routeLength } from '../src/sim.js';

// Held-Karp dynamic programming over all visiting orders
test('no order is shorter than the ACO route', () => {
  const n = 20, full = 1 << n, dp = new Float64Array(full * n).fill(Infinity);
  const d = [...Array(n)].map((_, i) => Float64Array.from({ length: n }, (_, j) => gap(i + 1, j + 1)));
  for (let j = 0; j < n; j++) dp[(1 << j) * n + j] = gap(0, j + 1);
  for (let m = 1; m < full; m++) for (let j = 0; j < n; j++) {
    const v = dp[m * n + j]; if (v === Infinity) continue;
    for (let k = 0; k < n; k++) if (!((m >> k) & 1)) { const q = (m | (1 << k)) * n + k, c = v + d[j][k]; if (c < dp[q]) dp[q] = c; }
  }
  let best = Infinity; for (let j = 0; j < n; j++) best = Math.min(best, dp[(full - 1) * n + j] + gap(j + 1, 0));
  assert.ok(Math.abs(best - routeLength(ROUTES[1].tour)) < 1e-9, `${best}`);
});
