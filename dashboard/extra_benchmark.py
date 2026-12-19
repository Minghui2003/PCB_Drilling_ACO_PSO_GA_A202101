import json, math, numpy as np, time
# extra benchmark for the dashboard: SA, tabu, 2-opt, random search + exact optimum
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from main import *

# convergence curves (mean best-so-far, 10 seeds)
curves = {}
for m, fn in METHODS.items():
    H = np.array([fn(s).history for s in SEEDS])
    mean = H.mean(axis=0)
    idx = list(range(0, 3000, 25)) + [2999]
    curves[m] = [round(float(mean[i]), 2) for i in idx]

# extra methods, same budget / seeds
def rand_search(seed):
    rng = np.random.default_rng(seed); c = Counter()
    while c.left() > 0: c.eval([int(h) for h in rng.permutation(IDS)])
    return c

def two_opt_moves(t, rng):
    i, j = sorted(rng.choice(N, 2, replace=False))
    return t[:i] + t[i:j+1][::-1] + t[j+1:]

def hill(seed):
    rng = np.random.default_rng(seed); c = Counter()
    cur = nearest_neighbour(); f = c.eval(cur)
    while c.left() > 0:
        t = two_opt_moves(cur, rng); g = c.eval(t)
        if g < f: cur, f = t, g
    return c

def sa(seed, T0=50.0, Tend=0.5):
    rng = np.random.default_rng(seed); c = Counter()
    cur = [int(h) for h in rng.permutation(IDS)]; f = c.eval(cur)
    k = 0
    while c.left() > 0:
        T = T0 * (Tend / T0) ** (k / 2999); k += 1
        t = two_opt_moves(cur, rng); g = c.eval(t)
        if g < f or rng.random() < math.exp(-(g - f) / T): cur, f = t, g
    return c

def tabu(seed, tenure=15, nb=30):
    rng = np.random.default_rng(seed); c = Counter()
    cur = [int(h) for h in rng.permutation(IDS)]; c.eval(cur); tabu = []
    while c.left() > 0:
        best = None
        for _ in range(min(nb, c.left())):
            i, j = sorted(rng.choice(N, 2, replace=False))
            t = cur[:i] + cur[i:j+1][::-1] + cur[j+1:]
            g = c.eval(t)
            mv = (cur[i], cur[j])
            if (mv in tabu and g >= c.best_len): continue
            if best is None or g < best[0]: best = (g, t, mv)
        if best:
            cur = best[1]; tabu.append(best[2]); tabu = tabu[-tenure:]
    return c

extra = {}
for name, fn in [("Random search", rand_search), ("2-opt hill climb", hill), ("Simulated annealing", sa), ("Tabu search", tabu)]:
    L = []; R = []
    for s in SEEDS:
        t0 = time.perf_counter(); c = fn(s); R.append(time.perf_counter() - t0)
        assert c.n == 3000; L.append(c.best_len)
    L = np.array(L)
    extra[name] = dict(best=round(L.min(), 2), mean=round(L.mean(), 2), sd=round(L.std(ddof=1), 2),
                       on_time=int(sum(batch_time(x) <= 120 for x in L)), runtime=round(float(np.mean(R)), 3),
                       runs=[round(float(x), 2) for x in L])
    print(name, extra[name])

# exact optimum: Held-Karp over 20 holes
t0 = time.time()
n = N; D = dist
FULL = 1 << n
dp = np.full((FULL, n), np.inf)
for j in range(n): dp[1 << j, j] = D[0, j+1]
Dh = D[1:, 1:]
for mask in range(1, FULL):
    row = dp[mask]
    if not np.isfinite(row).any(): continue
    # extend to k not in mask
    ks = [k for k in range(n) if not mask >> k & 1]
    if not ks: continue
    cand = row[:, None] + Dh[:, ks]   # j x k
    best = cand.min(axis=0)
    for k, b in zip(ks, best):
        m2 = mask | (1 << k)
        if b < dp[m2, k]: dp[m2, k] = b
opt = float((dp[FULL-1] + D[1:, 0]).min())
print("optimum", opt, time.time() - t0)
json.dump(dict(curves=curves, extra=extra, optimum=opt, idx=list(range(0,3000,25))+[2999]), open("extra.json", "w"))
