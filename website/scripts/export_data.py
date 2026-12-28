# Exports everything the website shows from main.py, so no number is typed by hand.
# Run from the repo root: python website/scripts/export_data.py
import csv
import json
import os
import sys

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, ROOT)
import main as m

OUT = os.path.join(ROOT, "website", "src", "data.json")


class LogCounter(m.Counter):
    # same counter, but remembers each improved route
    def eval(self, tour):
        old = self.best_len
        length = super().eval(tour)
        self.all = getattr(self, "all", [])
        self.all.append((length, [int(h) for h in tour]))
        if self.best_len < old:
            self.steps = getattr(self, "steps", [])
            self.steps.append([self.n, self.best_len, [int(h) for h in tour]])
        return length


def pheromone(seed, p=m.ACO):
    # copy of the aco() loop that also stores the pheromone matrix after each colony
    rng = np.random.default_rng(seed)
    cnt = m.Counter()
    eta = np.zeros_like(m.dist)
    eta[m.dist > 0] = 1.0 / m.dist[m.dist > 0]
    tau = np.full(m.dist.shape, p["ants"] / m.route_length(m.nearest_neighbour()))
    snaps = [tau.copy()]
    while cnt.left() > 0:
        tours = []
        for _ in range(min(p["ants"], cnt.left())):
            cur, tour, left = 0, [], list(m.IDS)
            while left:
                c = np.array(left)
                w = tau[cur, c] ** p["alpha"] * eta[cur, c] ** p["beta"]
                nxt = int(rng.choice(c, p=w / w.sum()))
                tour.append(nxt)
                left.remove(nxt)
                cur = nxt
            tours.append((tour, cnt.eval(tour)))
        tau *= 1 - p["rho"]
        for tour, L in tours + [(cnt.best_tour, cnt.best_len / p["elite"])]:
            path = [0] + tour + [0]
            for a, b in zip(path[:-1], path[1:]):
                tau[a, b] += p["q"] / L
                tau[b, a] += p["q"] / L
        snaps.append(tau.copy())
    return cnt, snaps


m.Counter = LogCounter
idx = list(range(0, m.BUDGET, 25)) + [m.BUDGET - 1]
trials, curves, search, fn_all = [], {}, {}, {}
with open(os.path.join(ROOT, "results", "trials.csv")) as f:
    saved = {(r["method"], int(r["seed"])): r for r in csv.DictReader(f)}

for name, fn in m.METHODS.items():
    runs = [fn(s) for s in m.SEEDS]
    for s, c in zip(m.SEEDS, runs):
        assert abs(c.best_len - float(saved[name, s]["best_mm"])) < 1e-9, (name, s)
        trials.append(dict(method=name, seed=s, len=c.best_len, tour=[int(h) for h in c.best_tour]))
    mean = np.mean([c.history for c in runs], axis=0)
    curves[name] = [round(float(mean[i]), 3) for i in idx]
    best = min(range(10), key=lambda i: (round(runs[i].best_len, 9), i))
    search[name] = dict(seed=best + 1, steps=runs[best].steps)
    fn_all[name] = runs[best].all

cnt, snaps = pheromone(1)
assert cnt.best_len == trials[0]["len"]
edges = [(a, b) for a in range(21) for b in range(a + 1, 21)]
colonies = [0, 1, 2, 3, 5, 8, 12, 20, 35, 60, 100, 150]
tau = [dict(evals=c * 20, w=[round(float(snaps[c][a, b] / snaps[c].max()), 4) for a, b in edges])
       for c in colonies]



def shared(group):
    # how many routes in the group use each leg, scaled so the busiest leg is 1
    w = np.zeros((21, 21))
    for _, tour in group:
        path = [0] + tour + [0]
        for a, b in zip(path[:-1], path[1:]):
            w[min(a, b), max(a, b)] += 1
    return [round(float(w[a, b] / w.max()), 3) for a, b in edges]


# PSO: the 30 routes the swarm tests in one round
al = fn_all["PSO"]
swarm = [dict(evals=30 * (k + 1), w=shared(al[30 * k:30 * k + 30])) for k in (0, 1, 3, 6, 10, 15, 22, 32, 45, 56, 75, 99)]
# GA: the 50 routes that survive each round, rebuilt with the same stable (mu + lambda) rule as main.py
al, pop, gens = fn_all["GA"], fn_all["GA"][:50], []
for g in range(60):
    if g:
        pop = pop + al[50 * g:50 * g + 50]
        pop = [pop[i] for i in np.argsort([q[0] for q in pop], kind="stable")[:50]]
    gens.append(pop)
assert abs(gens[-1][0][0] - min(r["len"] for r in trials if r["method"] == "GA")) < 1e-9
herd = [dict(evals=50 * (g + 1), w=shared(gens[g])) for g in (0, 1, 3, 6, 10, 15, 20, 26, 33, 40, 50, 59)]

with open(os.path.join(ROOT, "results", "summary.csv")) as f:
    summary = {r["Method"]: {k: float(v.strip("*")) for k, v in r.items() if k != "Method"}
               for r in csv.DictReader(f)}

nn = m.nearest_neighbour()
json.dump(dict(
    holes={str(k): v for k, v in m.HOLES.items()},
    machine=dict(speed=m.SPEED, drill=m.DRILL, handling=m.HANDLING, boards=m.BOARDS, deadline=m.DEADLINE),
    settings=dict(ACO=m.ACO, PSO=m.PSO, GA=m.GA),
    numerical=m.route_length(m.IDS), nn=dict(tour=nn, len=m.route_length(nn)),
    trials=trials, curveX=[i + 1 for i in idx], curves=curves, search=search, edges=dict(ACO=tau, PSO=swarm, GA=herd),
    summary=summary), open(OUT, "w"), separators=(",", ":"))
print("saved", OUT, os.path.getsize(OUT), {k: len(v["steps"]) for k, v in search.items()})
