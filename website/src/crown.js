// A polished gold crown for the method with the shortest drilling time, and a frame of light around its board
import * as THREE from 'three';
import { BOARD_CZ } from './machine.js';

const POINTS = 8, R = 0.3, WALL = 0.014, UP = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), w = new THREE.Vector3(), tilt = new THREE.Quaternion();
const out = (u) => 1 - (1 - u) ** 3, reach = (y) => R * (1 + 0.34 * (y / 0.42) ** 1.5);
// height of the rim, with sharp points and round valleys
const rim = (a) => 0.2 + 0.22 * Math.abs(1 - 2 * (((a / (Math.PI * 2)) * POINTS) % 1)) ** 1.7;

function shell() {
  const seg = POINTS * 32, rows = 18, pos = [], idx = [], n = seg, side = (inner) => {
    const base = pos.length / 3; for (let j = 0; j <= rows; j++) for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2, y = rim(a) * (j / rows), r = reach(y) - (inner ? WALL : 0); pos.push(Math.cos(a) * r, y, Math.sin(a) * r); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const p = base + j * n + i, r = base + j * n + ((i + 1) % n), q = [p, p + n, r, r, p + n, r + n]; idx.push(...(inner ? q.reverse() : q)); } return base + rows * n;
  };
  const a = side(false), b = side(true); for (let i = 0; i < seg; i++) { const j = (i + 1) % n; idx.push(a + i, b + i, a + j, a + j, b + i, b + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export class Crown {
  constructor(M, tone) {
    this.root = new THREE.Group(); this.root.visible = false; this.g = new THREE.Group(); this.spin = new THREE.Group(); this.g.add(this.spin); this.root.add(this.g); this.k = this.s = this.hold = 0;
    const gold = M.crown, gem = new THREE.MeshStandardMaterial({ color: tone, roughness: 0.12, metalness: 0.3, emissive: tone, emissiveIntensity: 0.55 }), put = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = false; this.spin.add(m); return m; };
    put(shell(), gold); for (const [y, r] of [[0.004, 0.02], [0.115, 0.012]]) put(new THREE.TorusGeometry(reach(y), r, 14, 96).rotateX(Math.PI / 2), gold, 0, y);
    const ball = new THREE.SphereGeometry(0.03, 24, 16), cut = new THREE.OctahedronGeometry(0.036, 1);
    for (let i = 0; i < POINTS; i++) { const a = (i / POINTS) * Math.PI * 2, r = reach(0.42) - WALL / 2; put(ball, gold, Math.cos(a) * r, 0.44, Math.sin(a) * r); const b = a + Math.PI / POINTS, q = reach(0.06), s = put(cut, gem, Math.cos(b) * q, 0.06, Math.sin(b) * q); s.scale.set(1, 1, 1); }
    // light along the edge of the winning board
    this.light = new THREE.MeshBasicMaterial({ color: 0xffffff }); this.frame = new THREE.Group(); this.root.add(this.frame);
    for (const [x, z, a, b] of [[0, -1.065, 1.93, 0.022], [0, 1.065, 1.93, 0.022], [-0.965, 0, 0.022, 2.13], [0.965, 0, 0.022, 2.13]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(a, 0.02, b), this.light); m.position.set(x, 0.918, BOARD_CZ + z); this.frame.add(m); }
  }
  // place: where it lands, tall: true when it stands upright on a stack; returns true while it is still moving.
  // On a board it lands big, then settles inside the loop of the route so that every line can be read.
  tick(on, dt, time, place, tall, cam, still) {
    const was = this.k; this.k = on ? Math.min(1, still ? 1 : this.k + dt / 1.1) : Math.max(0, still ? 0 : this.k - dt / 0.25); this.root.visible = this.k > 0; if (!this.k) { this.s = this.hold = 0; return was > 0; }
    this.hold = still ? 9 : this.k < 1 ? 0 : this.hold + dt; this.s = tall ? 1 : Math.min(1, Math.max(0, (this.hold - 1.9) / 0.9)); const calmDown = this.s * this.s * (3 - 2 * this.s);
    const k = this.k, drop = on ? (k < 0.55 ? 1 - (k / 0.55) ** 2 : 0.16 * Math.abs(Math.sin(((k - 0.55) / 0.45) * Math.PI)) * (1 - k)) : 0, size = (on ? 0.35 + 0.65 * out(Math.min(1, k / 0.5)) : k) * (tall ? 2.5 : 1.25 - 0.68 * calmDown);
    this.g.scale.setScalar(size); this.spin.rotation.y = time * 0.7 + (1 - out(k)) * 7;
    if (tall) { this.g.position.copy(place); this.g.position.y += drop * 3; this.g.quaternion.identity(); }
    else {
      // seen from above, so it leans back to show its face
      cam.getWorldDirection(v).negate(); w.copy(UP).addScaledVector(v, -UP.dot(v)).normalize(); w.multiplyScalar(0.9).addScaledVector(v, 0.44).normalize(); this.g.quaternion.copy(tilt.setFromUnitVectors(UP, w));
      this.g.position.copy(place).addScaledVector(v, 0.45 + drop * 1.6 + (still ? 0 : Math.sin(time * 1.8) * 0.02)).addScaledVector(w, -0.2 * size); this.g.position.z += 0.4 * calmDown;
    }
    this.frame.visible = !tall; this.frame.position.set(place.x, 0, place.z - BOARD_CZ); const f = 1.5 + 0.5 * Math.sin(time * 3.2) * (still ? 0 : 1) + 2.4 * Math.max(0, 1 - Math.abs(k - 0.62) * 4); this.light.color.setRGB(1.5 * f, 0.98 * f, 0.42 * f).multiplyScalar(k * 0.8);
    return k < 1 || !on || this.s < 1;
  }
}

