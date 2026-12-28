# 3D drilling website

A scroll-through 3D page that compares four ways to order the same twenty holes: nearest neighbour, ant colony, particle swarm and genetic algorithm. Each method gets a chapter with its search and one board drilled at true speed, then all four run side by side, for one board and for the 480-board job. Every scene plays by itself, and Play all runs the whole page hands-free until somebody scrolls. The method with the shortest drilling time is worked out from the timing model and gets the gold crown.

- `scripts/export_data.py` reruns `main.py`'s methods and writes `src/data.json` (30 trials, convergence, search steps, and the weight of every leg while each search runs). It stops if any trial differs from `results/trials.csv`.
- `src/sim.js` is the timing and motion model. The 3D boards, the clocks and the charts all use it.
- `src/lab.js` builds the four boards on the bench and the stacks, `src/overlay.js` the routes and search lines, `src/pcb.js` the finished circuit board, `src/hall.js` the factory hall, `src/stage.js` lights and renders them.
- `scripts/route_pcb.mjs` routes the thin copper tracks of the finished board into `src/traces.json`.
- `src/shots.js` holds the camera positions. `src/main.js` moves between them as the page scrolls.
- Add `?video` to the address to leave the matric number off the finished board while recording.
- `npm test` checks the numbers: 1938.44 mm order, rejected routes, all 30 trials, batch times, motion limits, and an exact search that no shorter route exists.

```bash
cd website
npm install --legacy-peer-deps
npm run dev      # local preview
npm test
npm run build    # writes the site into ../docs for GitHub Pages
```

What is assumed: the assignment gives 150 mm/s, 0.20 s per hole and 5.00 s handling. The 0.8 mm bit, the split of the 0.20 s, the machine, the hall and the parts on the finished board are illustrative. Bit speed and feed come from Union Tool's FR-4 table for a 0.8 mm drill.
