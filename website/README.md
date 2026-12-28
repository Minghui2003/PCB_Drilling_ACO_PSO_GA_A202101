# 3D drilling website

A scroll-through 3D model of a granite PCB drilling machine that runs the real routes from `main.py`.

- `scripts/export_data.py` reruns `main.py`'s methods and writes `src/data.json` (30 trials, convergence, search steps, pheromone). It stops if any trial differs from `results/trials.csv`.
- `src/sim.js` is the timing and motion model. The 3D machine, the readout and the charts all use it.
- `src/machine.js` builds the machine, `src/hall.js` the factory hall behind it, `src/stage.js` lights and renders both, `src/raytrace.js` is the ray tracer for still views.
- `src/shots.js` holds the camera positions. `src/main.js` moves between them as the page scrolls.
- `npm test` checks the numbers: 1938.44 mm order, rejected routes, all 30 trials, batch times, motion limits, and an exact search that no shorter route exists.

```bash
cd website
npm install --legacy-peer-deps
npm run dev      # local preview
npm test
npm run build    # writes the site into ../docs for GitHub Pages
```

What is assumed: the assignment gives 150 mm/s, 0.20 s per hole and 5.00 s handling. The 0.8 mm bit, the split of the 0.20 s, the board loader, the machine layout and the hall are illustrative. Bit speed and feed come from Union Tool's FR-4 table for a 0.8 mm drill.
