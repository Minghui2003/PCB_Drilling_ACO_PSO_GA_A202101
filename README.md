# PCB Drilling Route Optimisation with ACO, PSO and GA

**KKMM4843 AI in Manufacturing** · Wong Ming Hui · A202101

A CNC drill starts at home **H (0, 0)**, drills 20 holes once each and returns home. This project finds the shortest route with **Ant Colony Optimisation (ACO)**, **Particle Swarm Optimisation (PSO)** and a **Genetic Algorithm (GA)**, and compares them against a nearest neighbour baseline for a 480-board order that must be done in 120 minutes.

<p align="center"><img src="docs/img/3d_drilling_all_methods.gif" width="560" alt="3D drill head running the NN, ACO, PSO and GA routes"></p>

> **Result:** ACO seed 1 gives a **794.85 mm** route (the exact optimum), so 480 boards take **114.39 min**. That is **5.61 min early**. The nearest neighbour route takes 127.69 min and misses the deadline.

**Links:** 3D comparison website: [source and notes](website), built into [`docs/`](docs) for GitHub Pages · [Interactive 3D dashboard](dashboard/index.html) · PDF report (coming soon) · [All 30 trial records](results/trials.csv)

---

## 1. Problem

| Input | Value |
|---|---|
| Holes | 20 (TSPLIB `pcb442` subset, 0.05 mm/unit), 21 straight moves |
| Travel speed | 150 mm/s |
| Drilling | 0.20 s per hole |
| Handling | 5.00 s per board (6.00 s sensitivity check) |
| Order | 480 boards, ≤ 120 min |
| Budget | 3,000 route evaluations per trial, seeds 1–10, 10 trials per method |

```
L       = sum of straight-line distances, H → 20 holes → H   (mm)
T_cycle = L / 150 + 20 × 0.20 + 5.00                          (s/board)
T_batch = 480 × T_cycle / 60  ≤ 120                           (min)  →  any route ≤ 900 mm is on time
```

Model check: the numerical-order route H → 1 → 2 → … → 20 → H is **1,938.44 mm**. Routes with a duplicate or missing hole are rejected.

<p align="center"><img src="docs/img/dashboard_process.png" width="900" alt="How PCB drilling works and the cycle time split"></p>

## 2. Results

### Ten-trial summary (Table 3, laptop run)

| Method | Best (mm) | Mean (mm) | Sample SD (mm) | Mean runtime (s) | On time (/10) |
|---|---:|---:|---:|---:|---:|
| **ACO** | **794.85** | **795.63** | **2.11** | 0.824 | **10** |
| PSO | 804.35 | 1,054.58 | 110.20 | **0.073** | 1 |
| GA | 896.42 | 996.18 | 75.41 | 0.090 | 1 |

### Nearest neighbour vs proposed route (Table 1)

| Measure | Nearest neighbour | Proposed (ACO seed 1) |
|---|---:|---:|
| Travel per board (mm) | 1,044.19 | **794.85** |
| Cycle time (s/board) | 15.961 | **14.299** |
| Batch time (min) | 127.69 | **114.39** |
| Meets 120-min target? | No | **Yes** |

Travel drops by **23.88 %**, but cycle time drops by only **10.41 %**, because 9.00 s of each cycle (drilling plus handling) is fixed. Each batch saves **13.30 min**.

Proposed route: `H-1-3-6-11-14-10-8-5-2-7-12-18-20-16-19-17-15-13-9-4-H`

### Handling-time test (6.00 s/board)

| Route | Cycle (s/board) | Batch (min) | Result |
|---|---:|---:|---|
| Nearest neighbour | 16.961 | 135.69 | misses by 15.69 min |
| ACO seed 1 | 15.299 | 122.39 | misses by 2.39 min |

### Convergence, spread and route comparison

<p align="center"><img src="results/fig1_convergence.png" width="720" alt="Figure 1 convergence"></p>
<p align="center"><img src="results/fig2_spread.png" width="560" alt="Figure 2 spread"> </p>
<p align="center"><img src="results/fig3_route_compare.png" width="900" alt="Figure 3 NN vs proposed route"></p>

## 3. Drill-path animations for every method

| Nearest neighbour (baseline) | ACO · seed 1 |
|---|---|
| ![NN](docs/img/anim_1_nn.gif) | ![ACO](docs/img/anim_2_aco.gif) |
| **PSO · seed 2** | **GA · seed 5** |
| ![PSO](docs/img/anim_3_pso.gif) | ![GA](docs/img/anim_4_ga.gif) |

Full-quality MP4 clips are in [`results/`](results).

### 3D dashboard, each route completed

| Nearest neighbour · 1,044.19 mm | ACO seed 1 · 794.85 mm |
|---|---|
| ![](docs/img/3d_nn.png) | ![](docs/img/3d_aco.png) |
| **PSO seed 2 · 804.35 mm** | **GA seed 5 · 896.42 mm** |
| ![](docs/img/3d_pso.png) | ![](docs/img/3d_ga.png) |

## 4. Comparison with other AI methods

The extra methods use the same 20 holes, the same 3,000-evaluation budget and the same seeds 1–10. They come from [`dashboard/extra_benchmark.py`](dashboard/extra_benchmark.py) and are **not** part of the report tables. The exact optimum was checked by Held-Karp dynamic programming.

| Method | Best (mm) | Mean (mm) | Sample SD (mm) | On time (/10) |
|---|---:|---:|---:|---:|
| **ACO** | **794.85** | **795.63** | **2.11** | **10** |
| Simulated annealing (2-opt moves) | 794.85 | 810.52 | 8.93 | 10 |
| Tabu search (2-opt moves) | 803.26 | 816.77 | 9.47 | 10 |
| 2-opt hill climb from NN | 794.85 | 823.59 | 21.57 | 10 |
| GA | 896.42 | 996.18 | 75.41 | 1 |
| PSO | 804.35 | 1,054.58 | 110.20 | 1 |
| Random search | 1,329.52 | 1,426.09 | 57.07 | 0 |
| *Exact optimum (Held-Karp)* | *794.85* | | | |

<p align="center"><img src="docs/img/dashboard_benchmark.png" width="900" alt="Final distance of every trial by method"></p>

**Comments**
- **ACO** builds each route hole by hole using distance, which suits drilling. It reached the optimum in 8 of 10 trials and has the smallest spread.
- **SA, tabu and 2-opt** use segment reversal, a move made for routing problems. All are on time 10/10, but their means sit 15–28 mm above ACO.
- **GA** keeps every route valid with OX and swap, but 3,000 evaluations is only about 60 generations, so it settles early.
- **PSO** decodes random keys, so a small key change can reshuffle the whole order. That gives the largest SD (110.20 mm).
- **Random search** averages 1,426 mm, which shows the budget alone is not enough. The search method matters.

## 5. Interactive 3D dashboard

<p align="center"><img src="docs/img/dashboard_hero.png" width="900" alt="Dashboard first screen"></p>

Open [`dashboard/index.html`](dashboard/index.html) in Chrome or Edge (you need internet for the 3D library and fonts). You can:
- pick NN, ACO, PSO or GA and watch the drill head run the route in real time (1×, 2×, 4×, top view, drag to rotate)
- see the live pill: method, seed, distance, cycle, holes done, clock
- read the convergence chart, the 10-trial table, the other-method comparison, the clips and all source code

To rebuild after a new run: `template.html` + `data.json` → `index.html`.

## 6. How to run

Python 3.10 or newer (tested on Python 3.12.10, numpy 2.5.4, matplotlib 3.11.2).

```bash
pip install -r requirements.txt
python main.py                        # validation, NN baseline, 30 trials, tables, figures, CSV
python animate.py                     # drill-path clips (needs ffmpeg for MP4, otherwise GIF)
python animate.py aco                 # one clip only
python dashboard/extra_benchmark.py   # optional: SA, tabu, 2-opt, random search, exact optimum
```

Runtimes depend on the computer. Distances are fixed by the seeds and will match.

## 7. Repository layout

```
main.py                  ACO, PSO, GA, NN baseline, validation, tables, figures
animate.py               drill-path animation clips
results/                 trials.csv (30 trials), summary.csv, results.json, figures, MP4 clips
dashboard/               3D interactive dashboard + extra benchmark script
docs/img/                screenshots and GIFs used in this README
```

## References

- Reinelt, G. (1991). TSPLIB: A traveling salesman problem library. *ORSA Journal on Computing*, 3(4), 376–384. Instance `pcb442`.
- KKMM4843 AI in Manufacturing course materials, UKM.
- three.js r128 (MIT licence) for the 3D dashboard.
