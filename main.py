# KKMM4843 - PCB drilling route: NN baseline vs ACO, PSO and GA
import csv
import json
import math
import os
import platform
import sys
import time

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

# hole coordinates in mm (TSPLIB pcb442 subset, scaled 0.05 mm/unit)
HOLES = {
    1: (10, 65), 2: (10, 160), 3: (15, 90), 4: (20, 25), 5: (20, 120),
    6: (35, 75), 7: (40, 165), 8: (50, 120), 9: (60, 30), 10: (65, 135),
    11: (75, 75), 12: (80, 165), 13: (100, 15), 14: (100, 120), 15: (120, 15),
    16: (130, 100), 17: (135, 65), 18: (135, 165), 19: (150, 65), 20: (150, 170),
}
HOME = (0, 0)
N = len(HOLES)
IDS = list(range(1, N + 1))

# machine settings
SPEED = 150.0       # mm/s
DRILL = 0.20        # s per hole
HANDLING = 5.00     # s per board
HANDLING_TEST = 6.00
BOARDS = 480
DEADLINE = 120.0    # min

BUDGET = 3000
SEEDS = range(1, 11)
OUT = "results"

# node 0 = home, nodes 1..20 = holes
pts = np.array([HOME] + [HOLES[i] for i in IDS], dtype=float)
dist = np.sqrt(((pts[:, None, :] - pts[None, :, :]) ** 2).sum(axis=2))


def check_route(tour):
    dup = sorted({h for h in tour if list(tour).count(h) > 1})
    missing = sorted(set(IDS) - set(tour))
    extra = sorted(set(tour) - set(IDS))
    if dup or missing or extra or len(tour) != N:
        raise ValueError(f"invalid route: duplicate {dup}, missing {missing}, unknown {extra}")


def route_length(tour):
    check_route(tour)
    path = [0] + list(tour) + [0]
    return sum(dist[a, b] for a, b in zip(path[:-1], path[1:]))


def cycle_time(length, handling=HANDLING):
    return length / SPEED + N * DRILL + handling


def batch_time(length, handling=HANDLING):
    return BOARDS * cycle_time(length, handling) / 60.0


class Counter:
    # counts every route evaluation and keeps best-so-far history
    def __init__(self, budget=BUDGET):
        self.budget = budget
        self.n = 0
        self.best_len = math.inf
        self.best_tour = None
        self.history = []

    def left(self):
        return self.budget - self.n

    def eval(self, tour):
        if self.n >= self.budget:
            raise RuntimeError("evaluation budget used up")
        length = route_length(tour)
        self.n += 1
        if length < self.best_len:
            self.best_len = length
            self.best_tour = list(tour)
        self.history.append(self.best_len)
        return length


def nearest_neighbour():
    tour, cur = [], 0
    left = set(IDS)
    while left:
        # min over (distance, id) so ties go to the lowest hole ID
        nxt = min(left, key=lambda h: (dist[cur, h], h))
        tour.append(nxt)
        left.remove(nxt)
        cur = nxt
    return tour


# ---------- ACO ----------
ACO = dict(ants=20, alpha=1.0, beta=3.0, rho=0.10, q=100.0, elite=1.0)


def aco(seed, p=ACO):
    rng = np.random.default_rng(seed)
    cnt = Counter()
    eta = np.zeros_like(dist)
    eta[dist > 0] = 1.0 / dist[dist > 0]
    nn_len = route_length(nearest_neighbour())
    tau = np.full(dist.shape, p["ants"] / nn_len)   # usual tau0 = m / L_nn

    while cnt.left() > 0:
        tours = []
        for _ in range(min(p["ants"], cnt.left())):
            cur, tour = 0, []
            unvisited = list(IDS)
            while unvisited:
                cand = np.array(unvisited)
                w = tau[cur, cand] ** p["alpha"] * eta[cur, cand] ** p["beta"]
                nxt = int(rng.choice(cand, p=w / w.sum()))
                tour.append(nxt)
                unvisited.remove(nxt)
                cur = nxt
            tours.append((tour, cnt.eval(tour)))

        tau *= (1 - p["rho"])  # evaporation
        for tour, length in tours:
            path = [0] + tour + [0]
            for a, b in zip(path[:-1], path[1:]):
                tau[a, b] += p["q"] / length
                tau[b, a] += p["q"] / length
        # extra deposit on best-so-far tour
        path = [0] + cnt.best_tour + [0]
        for a, b in zip(path[:-1], path[1:]):
            tau[a, b] += p["elite"] * p["q"] / cnt.best_len
            tau[b, a] += p["elite"] * p["q"] / cnt.best_len
    return cnt


# ---------- PSO ----------
PSO = dict(particles=30, w=0.72, c1=1.49, c2=1.49, vmax=0.5)


def decode(keys):
    # ascending keys, ties broken by hole ID (lexsort uses last key first)
    order = np.lexsort((np.array(IDS), keys))
    return [IDS[i] for i in order]


def pso(seed, p=PSO):
    rng = np.random.default_rng(seed)
    cnt = Counter()
    m = p["particles"]
    x = rng.random((m, N))
    vel = rng.uniform(-p["vmax"], p["vmax"], (m, N))
    fit = np.array([cnt.eval(decode(k)) for k in x])
    pbest, pbest_fit = x.copy(), fit.copy()
    g = int(np.argmin(pbest_fit))
    gbest, gbest_fit = pbest[g].copy(), pbest_fit[g]

    while cnt.left() > 0:
        for i in range(min(m, cnt.left())):
            r1, r2 = rng.random(N), rng.random(N)
            vel[i] = (p["w"] * vel[i]
                      + p["c1"] * r1 * (pbest[i] - x[i])
                      + p["c2"] * r2 * (gbest - x[i]))
            vel[i] = np.clip(vel[i], -p["vmax"], p["vmax"])
            x[i] = x[i] + vel[i]
            f = cnt.eval(decode(x[i]))
            if f < pbest_fit[i]:
                pbest[i], pbest_fit[i] = x[i].copy(), f
                if f < gbest_fit:
                    gbest, gbest_fit = x[i].copy(), f
    return cnt


# ---------- GA ----------
GA = dict(pop=50, tour_k=3, pc=0.90, pm=0.20)


def order_crossover(p1, p2, rng):
    a, b = sorted(rng.choice(N, 2, replace=False))
    child = [None] * N
    child[a:b + 1] = p1[a:b + 1]
    kept = set(child[a:b + 1])
    fill = [h for h in p2[b + 1:] + p2[:b + 1] if h not in kept]
    pos = list(range(b + 1, N)) + list(range(0, a))
    for i, h in zip(pos, fill):
        child[i] = h
    return child


def swap_mutation(tour, rng):
    i, j = rng.choice(N, 2, replace=False)
    tour[i], tour[j] = tour[j], tour[i]
    return tour


def tournament(pop, fit, k, rng):
    pick = rng.choice(len(pop), k, replace=False)
    return pop[min(pick, key=lambda i: fit[i])]


def ga(seed, p=GA):
    rng = np.random.default_rng(seed)
    cnt = Counter()
    pop = [list(rng.permutation(IDS)) for _ in range(p["pop"])]
    pop = [[int(h) for h in t] for t in pop]
    fit = [cnt.eval(t) for t in pop]

    while cnt.left() > 0:
        kids, kid_fit = [], []
        for _ in range(min(p["pop"], cnt.left())):
            p1 = tournament(pop, fit, p["tour_k"], rng)
            p2 = tournament(pop, fit, p["tour_k"], rng)
            child = order_crossover(p1, p2, rng) if rng.random() < p["pc"] else list(p1)
            if rng.random() < p["pm"]:
                child = swap_mutation(child, rng)
            kids.append(child)
            kid_fit.append(cnt.eval(child))
        # (mu + lambda) survival: keep the best pop from parents + children
        allp, allf = pop + kids, fit + kid_fit
        keep = np.argsort(allf, kind="stable")[:p["pop"]]
        pop = [allp[i] for i in keep]
        fit = [allf[i] for i in keep]
    return cnt


METHODS = {"ACO": aco, "PSO": pso, "GA": ga}
SETTINGS = {"ACO": ACO, "PSO": PSO, "GA": GA}


def fmt_route(tour):
    return "H-" + "-".join(str(h) for h in tour) + "-H"


def validation():
    print("Model check")
    num = route_length(IDS)
    print(f"  Numerical order H-1-2-...-20-H = {num:.2f} mm (expected 1,938.44 mm)")
    assert round(num, 2) == 1938.44
    bad = {
        "duplicate (hole 5 twice, no 6)": [1, 2, 3, 4, 5, 5] + list(range(7, 21)),
        "missing (hole 20 left out)": list(range(1, 20)),
    }
    for name, tour in bad.items():
        try:
            route_length(tour)
            print(f"  {name}: ACCEPTED  <- should not happen")
        except ValueError as e:
            print(f"  {name}: rejected -> {e}")
    return num


def main():
    os.makedirs(OUT, exist_ok=True)
    print("PCB drilling optimisation - KKMM4843")
    print(f"Target: {BOARDS} boards in <= {DEADLINE:.0f} min | travel {SPEED:.0f} mm/s, "
          f"drill {DRILL:.2f} s/hole, handling {HANDLING:.2f} s/board")
    print(f"Budget: {BUDGET} route evaluations per trial | seeds {SEEDS.start}-{SEEDS.stop - 1}")
    for m, s in SETTINGS.items():
        print(f"  {m} settings: {s}")
    print()

    num_len = validation()

    nn = nearest_neighbour()
    nn_len = route_length(nn)
    print("\nNearest neighbour baseline (outside budget)")
    print(f"  {fmt_route(nn)}")
    print(f"  {nn_len:.2f} mm | {cycle_time(nn_len):.2f} s/board | {batch_time(nn_len):.2f} min\n")

    records, curves = [], {}
    print(f"{'Method':<6}{'Seed':>5}{'Evals':>7}{'Best (mm)':>11}{'Cycle (s)':>11}"
          f"{'Batch (min)':>13}{'On time':>9}{'Run (s)':>9}")
    for m, fn in METHODS.items():
        curves[m] = []
        for seed in SEEDS:
            t0 = time.perf_counter()
            cnt = fn(seed)
            run = time.perf_counter() - t0
            assert cnt.n == BUDGET, f"{m} seed {seed} used {cnt.n} evals"
            L = cnt.best_len
            rec = dict(method=m, seed=seed, evals=cnt.n, best_mm=L,
                       cycle_s=cycle_time(L), batch_min=batch_time(L),
                       on_time=batch_time(L) <= DEADLINE, runtime_s=run,
                       route=fmt_route(cnt.best_tour), tour=[int(h) for h in cnt.best_tour])
            records.append(rec)
            curves[m].append(cnt.history)
            print(f"{m:<6}{seed:>5}{cnt.n:>7}{L:>11.2f}{rec['cycle_s']:>11.3f}"
                  f"{rec['batch_min']:>13.2f}{'Yes' if rec['on_time'] else 'No':>9}{run:>9.3f}")

    with open(f"{OUT}/trials.csv", "w", newline="") as f:
        cols = ["method", "seed", "evals", "best_mm", "cycle_s", "batch_min",
                "on_time", "runtime_s", "route"]
        wr = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        wr.writeheader()
        wr.writerows(records)

    # summary per method
    summary = {}
    for m in METHODS:
        d = np.array([r["best_mm"] for r in records if r["method"] == m])
        rt = np.array([r["runtime_s"] for r in records if r["method"] == m])
        ok = sum(r["on_time"] for r in records if r["method"] == m)
        summary[m] = dict(best=d.min(), mean=d.mean(), sd=d.std(ddof=1),
                          runtime=rt.mean(), on_time=ok)

    # proposed route: shortest overall, ties -> lower method mean, then lower seed
    best = min(records, key=lambda r: (round(r["best_mm"], 9), summary[r["method"]]["mean"], r["seed"]))
    win = best["method"]

    print("\nTable 3: Results across ten trials per method (* = best value in column)")
    print(f"{'Method':<8}{'Best (mm)':>12}{'Mean (mm)':>12}{'Sample SD (mm)':>16}"
          f"{'Mean run time (s)':>19}{'On time (/10)':>15}")
    cols = ["best", "mean", "sd", "runtime"]
    star = {c: min(summary, key=lambda m: summary[m][c]) for c in cols}
    star["on_time"] = max(summary, key=lambda m: summary[m]["on_time"])
    rows = []
    for m, s in summary.items():
        cell = [f"{s[c]:.2f}" + ("*" if star[c] == m else "") for c in ["best", "mean", "sd"]]
        cell.append(f"{s['runtime']:.3f}" + ("*" if star["runtime"] == m else ""))
        cell.append(f"{s['on_time']}")
        rows.append([m] + cell)
        print(f"{m:<8}{cell[0]:>12}{cell[1]:>12}{cell[2]:>16}{cell[3]:>19}{cell[4]:>15}")
    with open(f"{OUT}/summary.csv", "w", newline="") as f:
        wr = csv.writer(f)
        wr.writerow(["Method", "Best (mm)", "Mean (mm)", "Sample SD (mm)",
                     "Mean run time (s)", "On time (out of 10)"])
        wr.writerows(rows)

    # production comparison
    L = best["best_mm"]
    save_pct = (L - nn_len) / nn_len * 100
    cyc_pct = (cycle_time(L) - cycle_time(nn_len)) / cycle_time(nn_len) * 100
    saved_min = batch_time(nn_len) - batch_time(L)
    print(f"\nProposed route: {win}, seed {best['seed']}")
    print(f"  {best['route']}")
    print("\nTable 1: Nearest neighbour vs proposed route (5.00 s handling)")
    print(f"{'Measure':<28}{'Nearest neighbour':>20}{'Proposed (' + win + ' s' + str(best['seed']) + ')':>20}")
    print(f"{'Travel per board (mm)':<28}{nn_len:>20.2f}{L:>20.2f}")
    print(f"{'Cycle time (s/board)':<28}{cycle_time(nn_len):>20.3f}{cycle_time(L):>20.3f}")
    print(f"{'Batch time (min)':<28}{batch_time(nn_len):>20.2f}{batch_time(L):>20.2f}")
    yn = lambda v: "Yes" if v <= DEADLINE else "No"
    print(f"{'Meets 120-minute target?':<28}{yn(batch_time(nn_len)):>20}{yn(batch_time(L)):>20}")
    print(f"  Change in travel: {save_pct:+.2f} %   change in cycle time: {cyc_pct:+.2f} %")
    print(f"  Minutes saved per batch: {saved_min:.2f} min")
    print(f"  Proposed route finishes {DEADLINE - batch_time(L):.2f} min "
          f"{'early' if batch_time(L) <= DEADLINE else 'late'}")

    print(f"\nHandling-time test ({HANDLING_TEST:.2f} s/board)")
    for name, length in [("Nearest neighbour", nn_len), (f"Proposed ({win} seed {best['seed']})", L)]:
        b6 = batch_time(length, HANDLING_TEST)
        print(f"  {name:<28} {cycle_time(length, HANDLING_TEST):.3f} s/board  {b6:.2f} min  "
              f"-> {'meets' if b6 <= DEADLINE else 'misses'} 120 min by {abs(DEADLINE - b6):.2f} min")

    # json for the animation script and the report
    best_seed = {}
    for m in METHODS:
        r = min((r for r in records if r["method"] == m), key=lambda r: (r["best_mm"], r["seed"]))
        best_seed[m] = dict(seed=r["seed"], length=r["best_mm"], tour=r["tour"])
    info = dict(numerical_check=num_len, nn=dict(tour=nn, length=nn_len),
                proposed=dict(method=win, seed=best["seed"], length=L, tour=best["tour"]),
                best_per_method=best_seed, summary=summary,
                python=sys.version.split()[0], numpy=np.__version__,
                matplotlib=matplotlib.__version__, machine=platform.platform())
    with open(f"{OUT}/results.json", "w") as f:
        json.dump(info, f, indent=2, default=lambda o: o.item())

    plot_convergence(curves, nn_len)
    plot_boxplot(records, nn_len)
    plot_routes(nn, nn_len, best)
    print(f"\nSaved CSV, JSON and figures in ./{OUT}/")
    print(f"Python {info['python']} | numpy {info['numpy']} | matplotlib {info['matplotlib']}")


COLORS = {"ACO": "#E86A33", "PSO": "#2A7FB8", "GA": "#3A9D5D", "NN": "#555555"}


def plot_convergence(curves, nn_len):
    fig, ax = plt.subplots(figsize=(8, 5))
    x = np.arange(1, BUDGET + 1)
    for m, runs in curves.items():
        mean = np.mean(np.array(runs), axis=0)
        ax.plot(x, mean, color=COLORS[m], lw=2, label=f"{m} (mean of 10 seeds)")
        ax.plot(BUDGET, mean[-1], marker="o", color=COLORS[m])
        dy = -16 if m == "GA" else 6
        ax.annotate(f"{mean[-1]:.2f} mm", (BUDGET, mean[-1]), xytext=(-70, dy),
                    textcoords="offset points", color=COLORS[m], fontsize=9)
    ax.axhline(nn_len, color=COLORS["NN"], ls="--", lw=1.5,
               label=f"Nearest neighbour baseline ({nn_len:.2f} mm)")
    ax.set_xlim(0, BUDGET)
    ax.set_xlabel("Evaluations")
    ax.set_ylabel("Mean best distance so far (mm)")
    ax.set_title("Figure 1: Convergence of ACO, PSO and GA (10 trials each, 3,000 evaluations)")
    ax.grid(alpha=0.3)
    ax.legend()
    fig.tight_layout()
    fig.savefig(f"{OUT}/fig1_convergence.png", dpi=200)
    plt.close(fig)


def plot_boxplot(records, nn_len):
    fig, ax = plt.subplots(figsize=(7, 4.5))
    data = [[r["best_mm"] for r in records if r["method"] == m] for m in METHODS]
    bp = ax.boxplot(data, patch_artist=True)
    ax.set_xticks(range(1, len(METHODS) + 1), list(METHODS))
    for patch, m in zip(bp["boxes"], METHODS):
        patch.set_facecolor(COLORS[m])
        patch.set_alpha(0.35)
    rng = np.random.default_rng(0)
    for i, d in enumerate(data, start=1):
        ax.scatter(i + rng.uniform(-0.08, 0.08, len(d)), d, s=18, color="k", zorder=3)
    ax.axhline(nn_len, color=COLORS["NN"], ls="--", lw=1.5, label=f"Nearest neighbour ({nn_len:.2f} mm)")
    ax.set_ylabel("Final best distance (mm)")
    ax.set_title("Figure 2: Spread of final best distances (seeds 1-10)")
    ax.grid(alpha=0.3, axis="y")
    ax.legend()
    fig.tight_layout()
    fig.savefig(f"{OUT}/fig2_spread.png", dpi=200)
    plt.close(fig)


def draw_route(ax, tour, title, color):
    path = [0] + list(tour) + [0]
    xy = pts[path]
    ax.plot(xy[:, 0], xy[:, 1], "-", color=color, lw=1.6, zorder=1)
    for a, b in zip(path[:-1], path[1:]):
        ax.annotate("", xy=pts[b], xytext=pts[a],
                    arrowprops=dict(arrowstyle="->", color=color, lw=1.2))
    ax.scatter(pts[1:, 0], pts[1:, 1], s=90, facecolor="white", edgecolor="k", zorder=2)
    for h in IDS:
        ax.text(*pts[h], str(h), ha="center", va="center", fontsize=7, zorder=3)
    ax.scatter(*HOME, marker="*", s=260, color="gold", edgecolor="k", zorder=4, label="Home H (0, 0)")
    ax.set_xlim(-10, 165)
    ax.set_ylim(-10, 185)
    ax.set_aspect("equal")
    ax.set_xlabel("x (mm)")
    ax.set_ylabel("y (mm)")
    ax.set_title(title, fontsize=10)
    ax.grid(alpha=0.3)
    ax.legend(loc="upper left", fontsize=8)


def plot_routes(nn, nn_len, best):
    fig, axes = plt.subplots(1, 2, figsize=(12, 6.5), sharex=True, sharey=True)
    draw_route(axes[0], nn, f"(a) Nearest neighbour: {nn_len:.2f} mm, "
               f"{batch_time(nn_len):.2f} min", COLORS["NN"])
    draw_route(axes[1], best["tour"], f"(b) Proposed {best['method']} seed {best['seed']}: "
               f"{best['best_mm']:.2f} mm, {batch_time(best['best_mm']):.2f} min", COLORS[best["method"]])
    fig.suptitle("Figure 3: Nearest neighbour baseline vs proposed route (matching axes)")
    fig.tight_layout()
    fig.savefig(f"{OUT}/fig3_route_compare.png", dpi=200)
    plt.close(fig)


if __name__ == "__main__":
    main()
