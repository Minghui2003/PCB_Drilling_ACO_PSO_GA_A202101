// Four stations on one granite bench: the same board, drilled in four different orders. Later the bench carries the finished stacks.
import * as THREE from 'three';
import { HOLES, BIT } from './sim.js';
import { Part, boardLabels, bitGeometry, MM, CX, BOARD_W, BOARD_D, BOARD_CZ, TOP, FLOOR } from './machine.js';
import { RouteLine, Edges, Reach } from './overlay.js';
import { Crown } from './crown.js';

export const TONE = { NN: 0xb9b2a8, ACO: 0xf0996a, PSO: 0x79aede, GA: 0xbd96da };
const BASE = 0.93, THICK = 0.016, col = new THREE.Color(), dummy = new THREE.Object3D();
let r = 5; const rnd = () => ((r = (r * 16807) % 2147483647) - 1) / 2147483646;

export class Lab {
  constructor(M, routes, edges) {
    this.root = new THREE.Group(); this.M = M; this.small = null; const labels = boardLabels();
    const core = new THREE.BoxGeometry(BOARD_W, THICK, BOARD_D), uv = core.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * BOARD_W, uv.getY(i) * BOARD_D);
    // one sheet of the finished stacks: glass edges below, copper on top
    const sheet = new THREE.BoxGeometry(BOARD_W, THICK, BOARD_D); sheet.clearGroups(); sheet.addGroup(0, 12, 0); sheet.addGroup(12, 12, 1); sheet.addGroup(24, 12, 0);
    const edge = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62 }), face = M.copperRack;
    this.at = routes.map((route, i) => {
      const g = new THREE.Group(), a = { g, route, id: route.id }; this.root.add(g);
      const f = new Part('fixture'); f.box('aluDark', 1.97, 0.19, 2.17, 0, 0.812, BOARD_CZ, 0.03); f.box('phenolic', BOARD_W, 0.025, BOARD_D, 0, TOP - THICK - 0.013, BOARD_CZ, 0);
      for (const z of [-1.93, 0.18]) f.cyl('steel', 0.024, 0.024, 0.12, 0, TOP - 0.03, z, 20); for (const x of [-0.93, 0.93]) for (const z of [-1.9, 0.15]) f.bolt(x, 0.905, z, 0.03);
      g.add((a.fixture = f.done(M))); a.fixture.traverse((o) => (o.renderOrder = -3));
      a.board = new THREE.Group(); g.add(a.board);
      const c = new THREE.Mesh(core, [M.fr4, M.fr4, M.copper, M.copper, M.fr4, M.fr4]); c.position.set(0, TOP - THICK / 2, BOARD_CZ); c.castShadow = c.receiveShadow = true; c.renderOrder = -4; a.board.add(c); // front things first, so that nothing hidden gets shaded
      const marks = new THREE.Mesh(new THREE.PlaneGeometry(BOARD_W, BOARD_D).rotateX(-Math.PI / 2), (this.ink ??= new THREE.MeshBasicMaterial({ map: labels, transparent: true, depthWrite: false }))); marks.position.set(0, TOP + 0.0012, BOARD_CZ); marks.renderOrder = 1; a.board.add(marks);
      a.holes = new THREE.InstancedMesh(new THREE.CircleGeometry(BIT.dia / 200, 20).rotateX(-Math.PI / 2), (this.dark ??= new THREE.MeshBasicMaterial({ color: 0x0b0806 })), 20);
      a.rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.021, 0.033, 40).rotateX(-Math.PI / 2), (this.ringM ??= new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })), 20);
      a.ids = Object.keys(HOLES).map(Number); a.ids.forEach((id, k) => { const [x, y] = HOLES[id]; dummy.position.set((x - CX) * MM, TOP + 0.004, -y * MM); dummy.scale.setScalar(1); dummy.updateMatrix(); a.rings.setMatrixAt(k, dummy.matrix); a.rings.setColorAt(k, col.set(0x1a1009)); });
      a.rings.renderOrder = a.holes.renderOrder = 3; a.rings.frustumCulled = a.holes.frustumCulled = false; a.board.add(a.holes, a.rings);
      a.line = new RouteLine(a.board, TONE[a.id]); a.edges = edges[a.id] ? new Edges(a.board, edges[a.id], TONE[a.id]) : null; a.reach = a.id === 'NN' ? new Reach(a.board) : null;
      // only the nose of the spindle, so that the board, the bit and the route stay in sight
      const q = new Part('nose'), Y = TOP;
      q.cyl('cover', 0.078, 0.078, 0.3, 0, Y + 0.56, 0, 64); q.cyl('cover', 0.06, 0.078, 0.022, 0, Y + 0.721, 0, 64); q.cyl('ic', 0.045, 0.06, 0.03, 0, Y + 0.747, 0, 48); q.cyl('ic', 0.018, 0.018, 0.09, 0, Y + 0.79, 0, 24);
      q.cyl('gold', 0.0792, 0.0792, 0.016, 0, Y + 0.405, 0, 64); q.cyl('tin', 0.074, 0.078, 0.05, 0, Y + 0.38, 0, 64); q.cyl('tin', 0.036, 0.068, 0.045, 0, Y + 0.332, 0, 64); q.cyl('tin', 0.03, 0.03, 0.05, 0, Y + 0.29, 0, 40); q.cyl('gold', 0.0305, 0.0305, 0.008, 0, Y + 0.283, 0, 40);
      q.cyl('carbide', 0.0159, 0.0159, 0.16, 0, Y + 0.2, 0, 24); q.cyl('carbide', 0.0159, 0.004, 0.02, 0, Y + 0.12, 0, 24); q.add('carbide', bitGeometry(0.004, 0.11), 0, Y, 0);
      a.nose = q.done(M); a.nose.traverse((o) => (o.renderOrder = -5)); g.add(a.nose);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 0.012), new THREE.MeshBasicMaterial({ color: new THREE.Color(TONE[a.id]).multiplyScalar(1.5) })); strip.position.set(0, 0.835, BOARD_CZ + 1.088); g.add(strip); // method colour
      a.stack = new THREE.InstancedMesh(sheet, [edge, face], 480); a.stack.frustumCulled = false; a.stack.renderOrder = -4; a.stack.castShadow = a.stack.receiveShadow = true;
      for (let k = 0; k < 480; k++) { dummy.position.set((rnd() - 0.5) * 0.022, BASE + (k + 0.5) * THICK, BOARD_CZ + (rnd() - 0.5) * 0.022); dummy.rotation.y = (rnd() - 0.5) * 0.012; dummy.updateMatrix(); a.stack.setMatrixAt(k, dummy.matrix); a.stack.setColorAt(k, (k + 1) % 40 < 2 ? col.set(TONE[a.id]) : col.setRGB(0.5, 0.42, 0.25).multiplyScalar(0.72 + rnd() * 0.5)); }
      dummy.rotation.y = 0; a.stack.count = 0; a.stack.visible = false; g.add(a.stack); return a;
    });
    // height of the full order
    this.goal = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 1.2) })); this.goal.position.set(0, BASE + 480 * THICK + 0.05, 1.03); this.goal.visible = false; this.root.add(this.goal);
    this.crown = new Crown(M, TONE.ACO); this.root.add(this.crown.root); this.place = new THREE.Vector3();
    this.bench = null; this.arrange(false);
  }
  // one row on a wide screen, two by two on a phone
  arrange(small) {
    if (small === this.small) return; this.small = small; this.k = -1; const w = small ? 4.9 : 9.1, d = small ? 7 : 3.1;
    this.bench?.traverse((o) => o.geometry?.dispose()); if (this.bench) this.root.remove(this.bench);
    const p = new Part('bench'); p.box('granite', w, 0.62, d, 0, 0.405, 0, 0.05); for (const x of [-1, 1]) for (const z of [-1, 1]) { p.box('frame', 0.42, 7.6, 0.42, x * (w / 2 - 0.5), -3.75, z * (d / 2 - 0.4), 0.04); p.cyl('rubber', 0.3, 0.34, 0.2, x * (w / 2 - 0.5), -7.9, z * (d / 2 - 0.4), 32); }
    for (const z of [-1, 1]) for (const y of [-0.15, -6.4]) p.box('frame', w - 1, 0.3, 0.3, 0, y, z * (d / 2 - 0.4), 0.03); for (const x of [-1, 1]) for (const y of [-0.15, -6.4]) p.box('frame', 0.3, 0.3, d - 0.8, x * (w / 2 - 0.5), y, 0, 0.03);
    this.bench = p.done(this.M); this.bench.traverse((o) => (o.renderOrder = -2)); this.root.add(this.bench);
  }
  home(i) { const s = this.small; return [s ? ((i % 2) - 0.5) * 2.2 : (i - 1.5) * 2.12, s ? ((i >> 1) - 0.5) * 3.8 : 0]; }
  // the row opens up to make room for the finished stacks
  spread(k) {
    if (k === this.k && this.small === this.ks) return; this.k = k; this.ks = this.small; const s = this.small, w = s ? 2.15 : 3.2;
    this.at.forEach((a, i) => { const [x, z] = this.home(i); a.g.position.set(x + ((i - 1.5) * w - x) * k, 0, z * (1 - k) + 0.875); a.lift = k * 9; }); this.bench.scale.set(1 + k * (s ? 0.78 : 0.38), 1, 1 - k * (s ? 0.52 : 0)); this.goal.scale.x = 3 * w + 2.1;
  }
  // the loader pulls the finished board out at the back and brings a bare one in; true once the bare board is on
  change(a, u) { const s = (p, q, v) => { v = Math.min(1, Math.max(0, (v - p) / (q - p))); return v * v * v * (v * (6 * v - 15) + 10); }, d = s(0.06, 0.46, u) - s(0.54, 0.94, u); a.board.position.set(this.small ? Math.sign(a.g.position.x) * 2.6 * d : 0, 0, this.small ? 0 : -2.6 * d); return u > 0.5; }
  setHoles(a, set) {
    const key = [...set].join(); if (a.hk === key) return; a.hk = key;
    a.ids.forEach((id, i) => { const [x, y] = HOLES[id], on = set.has(id); dummy.position.set((x - CX) * MM, TOP + 0.003, -y * MM); dummy.scale.setScalar(on ? 1 : 1e-4); dummy.updateMatrix(); a.holes.setMatrixAt(i, dummy.matrix); a.rings.setColorAt(i, col.set(on ? 0xffffff : 0x1a1009)); });
    dummy.scale.setScalar(1); a.holes.instanceMatrix.needsUpdate = a.rings.instanceColor.needsUpdate = true;
  }
  // the crown lands over the middle of board i, or on top of its stack
  crownOn(i, on, dt, time, tall, cam, still) { const g = this.at[i].g.position; if (on) this.place.set(g.x, tall ? BASE + this.at[i].stack.count * THICK + 0.05 : TOP, g.z + BOARD_CZ); return this.crown.tick(on, dt, time, this.place, tall, cam, still); }
  // p is a point of the timing model
  pose(a, p, on, spin = 0) { a.nose.visible = on; a.nose.position.set((p.x - CX) * MM, p.tip * MM + (a.lift ?? 0), -p.y * MM); a.nose.rotation.y = spin; }
  stacks(on, counts) { this.goal.visible = on; this.at.forEach((a, i) => { a.stack.visible = on; a.board.visible = !on; if (on) a.stack.count = Math.round(counts[i]); }); }
}
export { FLOOR };
