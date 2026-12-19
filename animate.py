# drill-path animation clips for the video (reads results/results.json from main.py)
import json
import shutil
import sys

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.animation import FuncAnimation, FFMpegWriter, PillowWriter

from main import pts, IDS, HOME, SPEED, DRILL, HANDLING, cycle_time, OUT

FPS = 30
CLIP_SEC = 14          # screen length of each clip
BG = "#F7F6F2"
INK = "#141517"
ACCENT = {"Nearest neighbour": "#555555", "ACO": "#E86A33", "PSO": "#2A7FB8", "GA": "#3A9D5D"}
plt.rcParams["font.family"] = "DejaVu Sans"


def timeline(tour):
    # machine-time events: travel at SPEED, then DRILL dwell at each hole
    path = [0] + list(tour) + [0]
    ev, t, d = [], 0.0, 0.0
    for a, b in zip(path[:-1], path[1:]):
        seg = float(np.hypot(*(pts[b] - pts[a])))
        ev.append(("move", a, b, t, t + seg / SPEED, d, d + seg))
        t += seg / SPEED
        d += seg
        if b != 0:
            ev.append(("drill", b, b, t, t + DRILL, d, d))
            t += DRILL
    return ev, t, d


def state(ev, t):
    # position, distance, holes done and current segment at machine time t
    done = 0
    for kind, a, b, t0, t1, d0, d1 in ev:
        if t <= t1:
            f = 0 if t1 == t0 else (t - t0) / (t1 - t0)
            pos = pts[a] + f * (pts[b] - pts[a])
            if kind == "drill":
                return pts[b], d0, done + (1 if f >= 1 else 0), True
            return pos, d0 + f * (d1 - d0), done, False
        if kind == "drill":
            done += 1
    return pts[0], ev[-1][6], done, False


def make_clip(name, seed, tour, length, fname):
    ev, t_end, d_end = timeline(tour)
    hold = 1.5                    # seconds to hold the last frame
    n = int((CLIP_SEC - hold) * FPS)
    times = np.linspace(0, t_end, n)
    times = np.concatenate([times, np.full(int(hold * FPS), t_end)])
    color = ACCENT[name]
    label = name if seed is None else f"{name} | Seed {seed}"

    fig = plt.figure(figsize=(19.2, 10.8), dpi=100, facecolor=BG)
    ax = fig.add_axes([0.05, 0.07, 0.55, 0.80], facecolor="white")
    ax.set_xlim(-10, 165)
    ax.set_ylim(-10, 185)
    ax.set_aspect("equal")
    ax.grid(alpha=0.25)
    ax.set_xlabel("x (mm)", fontsize=14)
    ax.set_ylabel("y (mm)", fontsize=14)
    ax.tick_params(labelsize=12)

    ax.plot(pts[[0] + list(tour) + [0], 0], pts[[0] + list(tour) + [0], 1],
            color=color, lw=1, alpha=0.15, ls="--")
    holes = ax.scatter(pts[1:, 0], pts[1:, 1], s=260, facecolor="white", edgecolor=INK, lw=1.5, zorder=3)
    for h in IDS:
        ax.text(*pts[h], str(h), ha="center", va="center", fontsize=10, zorder=4)
    ax.scatter(*HOME, marker="*", s=700, color="gold", edgecolor=INK, zorder=5)
    ax.text(4, -7, "H (0, 0)", fontsize=12, color=INK)
    trail, = ax.plot([], [], color=color, lw=3, zorder=2)
    head = ax.scatter([], [], s=320, marker="o", facecolor=color, edgecolor=INK, zorder=6)

    # right-hand panel
    fig.text(0.64, 0.88, label, fontsize=34, weight="bold", color=color)
    fig.text(0.64, 0.83, "PCB drilling route simulation", fontsize=16, color="#666")
    pill = fig.text(0.06, 0.93, "", fontsize=16, color=INK, family="DejaVu Sans Mono",
                    bbox=dict(boxstyle="round,pad=0.7", fc="white", ec="#DDD"))
    big = fig.text(0.64, 0.42, "", fontsize=26, color=INK, linespacing=1.7)
    status = fig.text(0.64, 0.30, "", fontsize=18, color=color, weight="bold")
    fig.text(0.64, 0.14, f"Travel {SPEED:.0f} mm/s | Drill {DRILL:.2f} s/hole | Handling {HANDLING:.2f} s/board",
             fontsize=13, color="#666")
    fig.text(0.64, 0.10, f"Final route length {length:.2f} mm | Cycle {cycle_time(length):.2f} s/board",
             fontsize=13, color="#666")

    def update(k):
        t = times[k]
        pos, d, done, drilling = state(ev, t)
        # trail = all completed points + current position
        xs, ys = [pts[0][0]], [pts[0][1]]
        for kind, a, b, t0, t1, d0, d1 in ev:
            if kind == "move" and t >= t1:
                xs.append(pts[b][0]); ys.append(pts[b][1])
        xs.append(pos[0]); ys.append(pos[1])
        trail.set_data(xs, ys)
        head.set_offsets([pos])
        visited = set(tour[:done])
        holes.set_facecolor([color if h in visited else "white" for h in IDS])
        pill.set_text(f"{label} | {d:7.2f} mm | {cycle_time(length):.2f} s/board | Holes: {done}/20")
        big.set_text(f"Distance  {d:7.2f} mm\nMachine clock  {t:5.2f} s\n(travel + drilling)\nHoles drilled  {done} / 20")
        if done == 20 and t >= t_end:
            status.set_text("Back at H (0, 0)  -  board complete")
        elif done == 20:
            status.set_text("Returning to H (0, 0) ...")
        elif drilling:
            status.set_text(f"Drilling hole {tour[done - 1] if done else tour[0]}")
        else:
            status.set_text("Moving to next hole")
        return trail, head, holes, pill, big, status

    anim = FuncAnimation(fig, update, frames=len(times), blit=False)
    if shutil.which("ffmpeg"):
        anim.save(f"{OUT}/{fname}.mp4", writer=FFMpegWriter(fps=FPS, bitrate=6000))
        print(f"  saved {OUT}/{fname}.mp4")
    else:
        anim.save(f"{OUT}/{fname}.gif", writer=PillowWriter(fps=15))
        print(f"  saved {OUT}/{fname}.gif (install ffmpeg for MP4)")
    plt.close(fig)


def main():
    with open(f"{OUT}/results.json") as f:
        res = json.load(f)
    clips = [("Nearest neighbour", None, res["nn"]["tour"], res["nn"]["length"], "anim_1_nn")]
    for i, m in enumerate(["ACO", "PSO", "GA"], start=2):
        b = res["best_per_method"][m]
        clips.append((m, b["seed"], b["tour"], b["length"], f"anim_{i}_{m.lower()}"))
    only = sys.argv[1:]  # e.g. python animate.py ACO
    for name, seed, tour, length, fname in clips:
        if only and not any(o.lower() in fname for o in only):
            continue
        print(f"Rendering {name} {'' if seed is None else 'seed ' + str(seed)}")
        make_clip(name, seed, tour, length, fname)


if __name__ == "__main__":
    main()
