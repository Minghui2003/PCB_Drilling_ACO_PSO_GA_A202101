// The drilling machine. 1 scene unit = 100 mm. Origin: spindle axis at home, top of the granite base.
// Board point (x, y) mm sits under the spindle when carriage = x and table = y, so the two axes share every move.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HOLES, BIT } from './sim.js';
import { LABEL } from './shots.js';
import { canvasTex } from './materials.js';

export const MM = 0.01, CX = 77.5, BOARD_W = 1.75, BOARD_D = 1.95, BOARD_CZ = -0.875;
export const TOP = 0.95; // height of the copper surface
const T_BOARD = 0.016, T_BACK = 0.025, FLOOR = -8;

class Part {
  constructor(name) { this.g = new THREE.Group(); this.g.name = name; this.b = {}; }
  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    geo = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal'].includes(k)) geo.deleteAttribute(k);
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    (this.b[mat] ??= []).push(geo);
    return this;
  }
  box(mat, w, h, d, x, y, z, r = 0.03, rot = [0, 0, 0]) { r = Math.min(r, w / 2.01, h / 2.01, d / 2.01); return this.add(mat, r > 0.002 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d), x, y, z, ...rot); }
  cyl(mat, r1, r2, h, x, y, z, seg = 32, rot = [0, 0, 0]) { return this.add(mat, new THREE.CylinderGeometry(r1, r2, h, seg), x, y, z, ...rot); }
  // socket head cap screw standing on a face
  bolt(x, y, z, s = 0.06, rot = [0, 0, 0]) {
    const p = [[1, 0], [1, 0.92], [0.92, 1], [0.5, 1], [0.5, 0.55], [0, 0.55]].map(([a, b]) => new THREE.Vector2(a * s, b * s));
    return this.add('steel', new THREE.LatheGeometry(p, 14), x, y, z, ...rot);
  }
  tube(mat, pts, r, seg = 40, rs = 10) { return this.add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rs)); }
  done(M) {
    for (const [k, list] of Object.entries(this.b)) {
      const g = mergeGeometries(list), p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
        const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
        uv.set(ay >= ax && ay >= az ? [X, Z] : ax >= az ? [Z, Y] : [X, Y], i * 2);
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      const m = new THREE.Mesh(g, M[k]);
      m.castShadow = m.receiveShadow = true;
      this.g.add(m);
    }
    this.b = {};
    return this.g;
  }
}

// two-flute drill bit, tip at y = 0, sizes in the caller's unit
export function bitGeometry(R, len, turns = 34, lip = 65) {
  const A = 40, H = Math.max(80, Math.round((len / R) * 7)), pos = [], idx = [];
  const web = (a) => { const c = Math.abs(Math.cos(a)); return 0.34 + 0.66 * Math.min(1, Math.max(0, (c - 0.30) / 0.34)) ** 0.6; };
  const tipH = R / Math.tan((lip * Math.PI) / 180);
  for (let j = 0; j <= H; j++) {
    const y = (j / H) * len, tw = (y / R) * Math.tan((turns * Math.PI) / 180);
    for (let i = 0; i < A; i++) {
      const a = (i / A) * Math.PI * 2, r = R * web(a), yy = j === 0 ? tipH * (r / R) : Math.max(y, tipH * (r / R) + 1e-4 * j * R);
      pos.push(Math.cos(a + tw) * r, yy, Math.sin(a + tw) * r);
    }
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < A; i++) { const a = j * A + i, b = j * A + ((i + 1) % A), c = a + A, d = b + A; idx.push(a, c, b, b, c, d); }
  const c0 = pos.length / 3; pos.push(0, 0, 0);
  for (let i = 0; i < A; i++) idx.push(c0, i, (i + 1) % A);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const n = g.toNonIndexed(); n.computeVertexNormals();
  // smooth along the flute, keep the cutting edges crisp
  g.computeVertexNormals();
  return g;
}

function boardLabels() {
  const px = 10, W = 1750, H = 1950, at = (x, y) => [(x + 10) * px, H - (y + 10) * px];
  return canvasTex(W, H, (g) => {
    g.clearRect(0, 0, W, H);
    g.strokeStyle = g.fillStyle = '#1a1009'; g.lineCap = 'round';
    g.lineWidth = 5; g.globalAlpha = 0.5; g.strokeRect(24, 24, W - 48, H - 48); g.globalAlpha = 1;
    g.font = '640 80px "Hanken Grotesk Variable", Arial, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
    for (const [id, [x, y]] of Object.entries(HOLES)) { const [u, v] = at(x, y); const [dx, dy] = LABEL[id] ?? [4, 5.4]; g.fillText(id, u + dx * px, v - dy * px); }
    const [u, v] = at(0, 0);
    g.lineWidth = 7; g.beginPath(); g.moveTo(u - 46, v); g.lineTo(u + 46, v); g.moveTo(u, v - 46); g.lineTo(u, v + 46); g.stroke();
    g.beginPath(); g.arc(u, v, 28, 0, 7); g.stroke();
    g.textAlign = 'left'; g.fillText('H', u + 50, v - 44);
  });
}

export function buildMachine(M) {
  const root = new THREE.Group(), stand = new Part('stand'), br = new Part('bridge'), side = [new Part('rackL'), new Part('rackR')];

  /* ---- stand, granite base and bridge ---- */
  const s = new Part('static');
  s.box('granite', 8, 2.5, 11.4, 0, -1.25, -0.6, 0.06);
  for (const x of [-3.1, 3.1]) for (const z of [-5.2, 4.0]) {
    stand.box('frame', 0.9, 4.3, 0.9, x, -4.95, z, 0.05);
    stand.cyl('steel', 0.13, 0.13, 0.6, x, -7.3, z, 20); stand.cyl('rubber', 0.5, 0.58, 0.22, x, -7.88, z, 32); stand.cyl('steel', 0.3, 0.3, 0.12, x, -7.45, z, 6);
  }
  for (const y of [-3.15, -6.3]) {
    for (const x of [-3.1, 3.1]) stand.box('frame', 0.6, 0.6, 8.4, x, y, -0.6, 0.05);
    for (const z of [-5.2, 4.0]) stand.box('frame', 5.4, 0.6, 0.6, 0, y, z, 0.05);
  }
  stand.box('cover', 4.6, 2.5, 6.6, 0, -4.8, -0.7, 0.08);                 // drive cabinet
  for (let i = 0; i < 9; i++) stand.box('plastic', 1.5, 0.05, 0.03, -1.1, -4.2 - i * 0.13, 2.61, 0.01);
  stand.box('aluDark', 0.12, 0.5, 0.06, 1.9, -4.6, 2.63, 0.02);
  for (const x of [-3.35, 3.35]) {
    br.box('granite', 1.2, 4.3, 2.1, x, 2.15, -2.35, 0.05);
    for (const dx of [-0.35, 0.35]) br.bolt(x + dx, 0.62, -1.3, 0.09, [Math.PI / 2, 0, 0]);
  }
  br.box('granite', 7.9, 1.9, 1.3, 0, 3.4, -1.95, 0.05);
  for (const x of [-3.6, -3.1, 3.1, 3.6]) for (const y of [2.75, 4.05]) br.bolt(x, y, -1.3, 0.085, [Math.PI / 2, 0, 0]);
  // Y axis on the base: two guides, magnet track, encoder tape, bumpers
  for (const x of [-1.75, 1.75]) {
    s.box('rail', 0.24, 0.2, 10, x, 0.1, -0.5, 0.03); s.box('rail', 0.16, 0.06, 10, x, 0.22, -0.5, 0.02);
    for (let z = -5.2; z <= 4.3; z += 0.6) s.bolt(x, 0.235, z, 0.045);
    for (const z of [-5.6, 4.65]) { s.box('aluDark', 0.5, 0.45, 0.2, x, 0.22, z, 0.03); s.cyl('rubber', 0.12, 0.12, 0.22, x, 0.3, z - Math.sign(z) * 0.2, 20, [Math.PI / 2, 0, 0]); }
  }
  s.box('aluDark', 1.1, 0.08, 9.6, 0, 0.04, -0.5, 0.01);
  for (let z = -5.2; z < 4.2; z += 0.24) s.box('nickel', 0.86, 0.05, 0.2, 0, 0.105, z, 0.012, [0, 0.07, 0]);
  s.box('alu', 0.2, 0.12, 9.8, -2.25, 0.06, -0.5, 0.01); s.box('tape', 0.1, 0.006, 9.6, -2.25, 0.123, -0.5, 0);
  s.box('alu', 0.7, 0.06, 6, 2.7, 0.03, -2.2, 0.02);                  // cable chain tray
  // X axis on the bridge face
  for (const y of [2.75, 4.05]) {
    br.box('rail', 7.2, 0.24, 0.16, 0, y, -1.22, 0.03); br.box('rail', 7.2, 0.16, 0.06, 0, y, -1.12, 0.02);
    for (let x = -3.4; x <= 3.41; x += 0.4) br.bolt(x, y, -1.105, 0.045, [Math.PI / 2, 0, 0]);
  }
  br.box('aluDark', 7.0, 0.9, 0.06, 0, 3.4, -1.27, 0.01);
  for (let x = -3.36; x < 3.4; x += 0.24) br.box('nickel', 0.2, 0.7, 0.05, x, 3.4, -1.225, 0.012, [0, 0, 0.07]);
  br.box('tape', 7.0, 0.09, 0.006, 0, 2.52, -1.297, 0);
  for (const x of [-3.55, 3.55]) { br.box('aluDark', 0.16, 1.5, 0.4, x, 3.4, -1.1, 0.03); for (const y of [3.05, 3.75]) br.cyl('rubber', 0.1, 0.1, 0.2, x - Math.sign(x) * 0.17, y, -0.98, 20, [0, 0, Math.PI / 2]); }
  br.box('alu', 5.2, 0.05, 0.62, 0.9, 4.375, -1.95, 0.01);
  br.box('cover', 1.5, 1.0, 1.1, -2.9, 4.85, -2.0, 0.08);              // service box
  br.cyl('aluDark', 0.34, 0.34, 21, -2.9, 15.9, -2.0, 40); for (let y = 8; y < 26; y += 6) br.cyl('alu', 0.38, 0.38, 0.12, -2.9, y, -2.0, 40); br.cyl('alu', 0.4, 0.4, 0.14, -2.9, 5.4, -2.0, 32);
  // board racks beside the base, one before and one after drilling
  for (const sx of [-1, 1]) {
    const x = sx * 5.1, z = 1.125, q = side[sx < 0 ? 0 : 1];
    for (const dx of [-1.02, 1.02]) for (const dz of [-1.12, 1.12]) { q.box('alu', 0.16, 8.4, 0.16, x + dx, -3.8, z + dz, 0.02); q.cyl('rubber', 0.14, 0.16, 0.1, x + dx, -7.95, z + dz, 20); }
    for (const y of [-7.2, -3.1]) { for (const dz of [-1.12, 1.12]) q.box('alu', 1.9, 0.16, 0.16, x, y, z + dz, 0.02); for (const dx of [-1.02, 1.02]) q.box('alu', 0.16, 0.16, 2.1, x + dx, y, z, 0.02); }
    for (const dz of [-0.8, 0.8]) { // roller lane to the table
      q.box('alu', 1.76, 0.1, 0.07, sx * 3.18, TOP - 0.19, z + dz, 0.01);
      for (let i = 0; i < 9; i++) q.cyl('white', 0.05, 0.05, 0.05, sx * (2.42 + i * 0.19), TOP - 0.1, z + dz * 0.93, 16, [Math.PI / 2, 0, 0]);
      q.box('alu', 0.1, 1.2, 0.1, sx * 3.85, 0.2, z + dz, 0.01);
    }
  }
  br.cyl('alu', 0.045, 0.045, 1.5, 3.6, 5.1, -2.0, 16); br.cyl('aluDark', 0.13, 0.13, 0.08, 3.6, 4.38, -2.0, 20);
  root.add(s.done(M), stand.done(M), br.done(M), side[0].done(M), side[1].done(M));
  // signal lamp: red for late, amber for a board change, green for on time
  const lamp = [0, 1, 2].map((i) => { const g = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.26, 24), M[['sigR', 'sigA', 'sigG'][i]]); g.position.set(3.6, 6.4 - i * 0.28, -2.0); g.castShadow = true; br.g.add(g); return g; });

  /* ---- Y table ---- */
  const t = new Part('table');
  for (const x of [-1.75, 1.75]) for (const z of [-2.5, 0.9]) { t.box('steel', 0.62, 0.3, 0.9, x, 0.3, z, 0.04); t.box('plastic', 0.6, 0.27, 0.08, x, 0.3, z + 0.48, 0.02); t.box('plastic', 0.6, 0.27, 0.08, x, 0.3, z - 0.48, 0.02); }
  t.box('aluDark', 0.9, 0.24, 2.2, 0, 0.29, -0.85, 0.03);
  t.box('alu', 4.3, 0.28, 4.7, 0, 0.58, -0.75, 0.035);
  t.box('aluDark', 2.3, 0.19, 2.5, 0, 0.812, BOARD_CZ, 0.025);        // vacuum plate
  t.box('phenolic', BOARD_W, T_BACK, BOARD_D, 0, TOP - T_BOARD - T_BACK / 2 - 0.0005, BOARD_CZ, 0);
  for (const [x, z] of [[-2, -2.9], [2, -2.9], [-2, 1.4], [2, 1.4], [-2, -0.75], [2, -0.75]]) t.bolt(x, 0.715, z, 0.07);
  for (const z of [-1.98, 0.23]) t.cyl('steel', 0.024, 0.024, 0.12, 0, TOP - 0.02, z, 20);  // tooling pins
  for (let i = 0; i < 9; i++) for (const x of [-1.04, 1.04]) t.cyl('plastic', 0.025, 0.025, 0.004, x, 0.9085, -1.95 + i * 0.27, 14);
  // tool cassette: 3.175 mm shanks with colour depth rings
  t.box('plastic', 2.5, 0.2, 0.62, -0.55, 0.81, 1.05, 0.025);
  const ring = ['blue', 'yellow', 'red', 'white'];
  for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) {
    const x = -1.68 + i * 0.15, z = 0.83 + j * 0.147;
    t.cyl('carbide', 0.016, 0.016, 0.2, x, 1.0, z, 10); t.cyl(ring[(i >> 2) % 4], 0.037, 0.037, 0.04, x, 0.965, z, 14);
  }
  t.box('aluDark', 0.5, 0.34, 0.5, 1.35, 0.88, 1.08, 0.04); t.cyl('steel', 0.13, 0.13, 0.05, 1.35, 1.07, 1.08, 28); t.cyl('rubber', 0.06, 0.06, 0.052, 1.35, 1.072, 1.08, 20); // bit length sensor
  t.box('alu', 0.5, 0.16, 0.4, 2.4, 0.5, -2.4, 0.02);
  const table = t.done(M);
  root.add(table);

  // the board itself, so the loader can slide it
  const mkBoard = () => {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.BoxGeometry(BOARD_W, T_BOARD, BOARD_D), [M.fr4, M.fr4, M.copper, M.copper, M.fr4, M.fr4]);
    core.position.set(0, TOP - T_BOARD / 2, BOARD_CZ); core.castShadow = core.receiveShadow = true;
    const uv = core.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * BOARD_W, uv.getY(i) * BOARD_D);
    g.add(core); return g;
  };
  const board = mkBoard(), nextBoard = mkBoard();
  nextBoard.visible = false;
  const marks = new THREE.Mesh(new THREE.PlaneGeometry(BOARD_W, BOARD_D), new THREE.MeshStandardMaterial({ map: boardLabels(), transparent: true, roughness: 0.6, metalness: 0, depthWrite: false }));
  marks.rotation.x = -Math.PI / 2; marks.position.set(0, TOP + 0.0012, BOARD_CZ); marks.renderOrder = 1; marks.receiveShadow = true;
  board.add(marks); const m2 = marks.clone(); nextBoard.add(m2);
  // 0.8 mm holes at true size with a ring marker around each
  const ids = Object.keys(HOLES).map(Number), dummy = new THREE.Object3D();
  const holes = new THREE.InstancedMesh(new THREE.CircleGeometry(BIT.dia / 200, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0b0806 }), 20);
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.021, 0.031, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 20);
  ids.forEach((id, i) => { const [x, y] = HOLES[id]; dummy.position.set((x - CX) * MM, TOP + 0.004, -y * MM); dummy.updateMatrix(); rings.setMatrixAt(i, dummy.matrix); rings.setColorAt(i, new THREE.Color(0x1a1009)); });
  rings.renderOrder = 3; holes.renderOrder = 3; holes.frustumCulled = rings.frustumCulled = false;
  board.add(holes, rings); table.add(board, nextBoard);

  /* ---- X carriage ---- */
  const c = new Part('carriage');
  for (const y of [2.75, 4.05]) for (const x of [-0.55, 0.55]) { c.box('steel', 0.62, 0.52, 0.2, x, y, -1.0, 0.03); }
  c.box('aluDark', 1.5, 0.76, 0.16, 0, 3.4, -1.05, 0.03);
  c.box('alu', 1.9, 1.95, 0.22, 0, 3.4, -0.79, 0.035);
  for (const x of [-0.8, 0.8]) for (const y of [2.6, 3.4, 4.2]) c.bolt(x, y, -0.68, 0.055, [Math.PI / 2, 0, 0]);
  for (const x of [-0.42, 0.42]) c.box('rail', 0.14, 1.9, 0.1, x, 3.4, -0.63, 0.02);
  c.box('nickel', 0.42, 1.6, 0.06, 0, 3.4, -0.65, 0.01);
  c.box('cover', 1.9, 0.5, 0.75, 0, 4.66, -0.95, 0.07);
  c.box('alu', 0.44, 0.06, 0.95, -0.55, 4.94, -1.45, 0.01); c.box('alu', 0.3, 0.24, 0.42, -0.5, 5.03, -1.95, 0.02);
  root.add(c.done(M));
  const carriage = c.g;

  /* ---- Z slide, spindle, bit ---- */
  const z = new Part('zslide');
  z.box('alu', 1.15, 1.7, 0.2, 0, 3.45, -0.46, 0.03);
  z.box('cover', 1.02, 1.34, 0.72, 0, 3.55, -0.08, 0.1);
  z.box('aluDark', 0.92, 0.3, 0.74, 0, 2.72, -0.06, 0.05);
  for (const x of [-0.36, 0.36]) { z.bolt(x, 2.72, 0.31, 0.045, [Math.PI / 2, 0, 0]); z.bolt(x, 4.05, 0.28, 0.04, [Math.PI / 2, 0, 0]); }
  z.cyl('steel', 0.31, 0.31, 1.35, 0, 2.1, 0, 56);                    // 62 mm spindle body
  z.cyl('steel', 0.2, 0.31, 0.12, 0, 1.365, 0, 56);
  z.cyl('aluDark', 0.315, 0.315, 0.05, 0, 2.42, 0, 56); z.cyl('tape', 0.313, 0.313, 0.02, 0, 1.6, 0, 56);
  for (const x of [-0.28, 0.28]) { z.cyl('nickel', 0.07, 0.07, 0.16, x, 4.28, 0.02, 6); }
  const zs = z.done(M);
  carriage.add(zs);
  const sp = new Part('rotor');
  sp.cyl('steel', 0.1, 0.13, 0.1, 0, 1.27, 0, 32);
  // 3.175 mm shank, depth ring, 0.8 mm cutting part; tip sits on y = TOP
  sp.cyl('carbide', 0.0159, 0.0159, 0.16, 0, TOP + 0.21, 0, 20); sp.cyl('blue', 0.037, 0.037, 0.03, 0, TOP + 0.262, 0, 24);
  sp.cyl('carbide', 0.0159, 0.004, 0.02, 0, TOP + 0.12, 0, 20);
  sp.add('carbide', bitGeometry(0.004, 0.11), 0, TOP, 0);
  const rotor = sp.done(M); zs.add(rotor);
  // pressure foot, rides on the slide until it lands on the board
  const f = new Part('foot');
  const cup = [[0.075, 0], [0.2, 0], [0.24, 0.04], [0.24, 0.13], [0.19, 0.2], [0.17, 0.2], [0.165, 0.13], [0.15, 0.06], [0.075, 0.03], [0.075, 0]].map(([a, b]) => new THREE.Vector2(a, b));
  f.add('aluDark', new THREE.LatheGeometry(cup, 56), 0, TOP, 0);
  f.cyl('white', 0.2, 0.2, 0.012, 0, TOP + 0.004, 0, 56);
  for (const x of [-0.4, 0.4]) { f.cyl('steel', 0.028, 0.028, 1.5, x, TOP + 0.9, 0.0, 18); f.cyl('aluDark', 0.06, 0.06, 0.26, x, TOP + 1.6, 0, 20); f.box('aluDark', 0.24, 0.06, 0.12, x * 0.78, TOP + 0.14, 0, 0.02); }
  f.tube('aluDark', [[0, TOP + 0.1, 0.2], [0, TOP + 0.12, 0.34], [0, TOP + 0.26, 0.44]], 0.075, 18, 18);
  f.cyl('alu', 0.1, 0.1, 0.05, 0, TOP + 0.28, 0.44, 24);
  const foot = f.done(M);
  // the white insert has a hole for the bit
  carriage.add(foot);

  /* ---- flexible parts, rebuilt every frame ---- */
  const flex = new Flex(M); root.add(flex.group);

  /* ---- boards in the racks ---- */
  const rackGeo = new THREE.BoxGeometry(BOARD_W, 0.018, BOARD_D), racks = [];
  for (const sx of [-1, 1]) {
    const im = new THREE.InstancedMesh(rackGeo, M.copperRack, 22); im.castShadow = im.receiveShadow = true;
    for (let i = 0; i < 22; i++) { dummy.position.set(sx * 5.1, TOP - 0.03 - (i + 1) * 0.18, 1.125); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); }
    im.computeBoundingSphere(); side[sx < 0 ? 0 : 1].g.add(im); racks.push(im);
  }

  const m = { root, table, carriage, zslide: zs, rotor, foot, board, nextBoard, rings, holes, flex, ids, marks, lamp, parts: { stand: stand.g, base: s.g, bridge: br.g, rackL: side[0].g, rackR: side[1].g }, apart: 0 };
  m.signal = (n) => lamp.forEach((l, i) => (l.material.emissiveIntensity = i === n ? 1.3 : 0.02));
  m.signal(2);
  m.setHoles = (doneSet) => {
    const key = [...doneSet].join();
    if (m._hk === key) return; m._hk = key;
    ids.forEach((id, i) => {
      const [x, y] = HOLES[id], on = doneSet.has(id);
      dummy.position.set((x - CX) * MM, TOP + 0.002, -y * MM); dummy.scale.setScalar(on ? 1 : 1e-4); dummy.updateMatrix(); holes.setMatrixAt(i, dummy.matrix); dummy.scale.setScalar(1);
      rings.setColorAt(i, col.set(on ? '#ffffff' : '#1a1009'));
    });
    holes.instanceMatrix.needsUpdate = rings.instanceColor.needsUpdate = true;
  };
  const col = new THREE.Color(), ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * v * (v * (6 * v - 15) + 10); };
  // pose: board x, y in mm; tip and foot heights in mm; h = 0..1 through handling
  m.pose = (p, spin) => {
    const h = p.kind === 'handling' ? p.u : 0;
    const out = 2 * (ss(0.08, 0.35, h) - ss(0.65, 0.92, h)), sw = ss(0.36, 0.64, h);
    table.position.z = p.y * MM + out;
    board.position.x = -5.1 * sw; nextBoard.position.x = 5.1 * (1 - sw); nextBoard.visible = sw > 0.001 && sw < 0.999; board.visible = sw < 0.999;
    m.swapped = sw >= 0.999;
    if (m.swapped) { board.visible = true; board.position.x = 0; }
    carriage.position.x = (p.x - CX) * MM;
    const lift = h ? 0.25 * (ss(0, 0.08, h) - ss(0.92, 1, h)) : 0;
    zs.position.y = p.tip * MM + lift; foot.position.y = p.foot * MM + lift;
    rotor.rotation.y = spin;
    flex.update(carriage.position.x, zs.position.y, foot.position.y, table.position.z);
    m.lift = lift; m.out = out; m.sw = sw;
    // pulled apart along the lines it is bolted together on
    const k = m.apart, q = m.parts, on = k < 0.004; q.base.position.y = 2.2 * k; q.bridge.position.set(0, 5.6 * k, -3.4 * k); q.rackL.position.x = -13 * k; q.rackR.position.x = 13 * k;
    table.position.y = 4.3 * k; table.position.z += 3.2 * k; board.position.y = 1.9 * k; carriage.position.y = 7 * k; carriage.position.z = 3.2 * k; zs.position.z = 2.6 * k; if (!on) zs.position.y += 0.5 * k; foot.position.z = 2.6 * k; foot.position.y -= 0.9 * k;
    flex.group.visible = on;
  };
  return m;
}

// cable chains and hoses follow the axes
class Flex {
  constructor(M) {
    this.group = new THREE.Group();
    const link = mergeGeometries([new THREE.BoxGeometry(0.17, 0.16, 0.05).translate(0, 0, 0.19), new THREE.BoxGeometry(0.17, 0.16, 0.05).translate(0, 0, -0.19), new THREE.BoxGeometry(0.06, 0.02, 0.36).translate(0, 0.07, 0), new THREE.BoxGeometry(0.06, 0.02, 0.36).translate(0, -0.07, 0)]);
    this.nx = 34; this.ny = 38;
    this.cx = new THREE.InstancedMesh(link, M.plastic, this.nx); this.cy = new THREE.InstancedMesh(link, M.plastic, this.ny);
    this.hose = new THREE.Mesh(new THREE.BufferGeometry(), M.hose); this.tubes = [0, 1].map(() => new THREE.Mesh(new THREE.BufferGeometry(), M.tube));
    for (const o of [this.cx, this.cy, this.hose, ...this.tubes]) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; this.group.add(o); }
    this.o = new THREE.Object3D();
    // hose and tubes keep fixed topology, only the points move
    this.rib = this.sweep(this.hose, 110, 16); this.t2 = this.tubes.map((t) => this.sweep(t, 30, 8));
  }
  sweep(mesh, n, k) {
    const idx = [], g = mesh.geometry;
    for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = i * k + j, b = i * k + ((j + 1) % k); idx.push(a, b, a + k, b, b + k, a + k); }
    g.setIndex(idx);
    for (const s of ['position', 'normal']) g.setAttribute(s, new THREE.BufferAttribute(new Float32Array((n + 1) * k * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((n + 1) * k * 2), 2));
    const P = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), ref = new THREE.Vector3(0.9, 0.1, 0.42).normalize();
    return (curve, r, rib = 0) => {
      const p = g.attributes.position.array, q = g.attributes.normal.array; let o = 0;
      for (let i = 0; i <= n; i++) {
        curve.getPoint(i / n, P); curve.getTangent(i / n, T);
        N.crossVectors(ref, T).normalize(); B.crossVectors(T, N);
        const rr = r + (i % 2 ? rib : 0);
        for (let j = 0; j < k; j++) {
          const a = (j / k) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = N.x * c + B.x * s, y = N.y * c + B.y * s, z = N.z * c + B.z * s;
          p[o] = P.x + x * rr; p[o + 1] = P.y + y * rr; p[o + 2] = P.z + z * rr; q[o] = x; q[o + 1] = y; q[o + 2] = z; o += 3;
        }
      }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    };
  }
  // U-shaped chain: fixed end a on the lower run, moving end b on the upper run
  chain(im, n, a, b, r, put) {
    const total = n * 0.18, flat = (total - Math.PI * r + (a + b)) / 2; // position of the bend
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) * 0.18, l1 = flat - a;
      let u, v, ang;
      if (s < l1) { u = a + s; v = 0; ang = 0; }
      else if (s < l1 + Math.PI * r) { const k = (s - l1) / r; u = flat + Math.sin(k) * r; v = r - Math.cos(k) * r; ang = k; }
      else { u = flat - (s - l1 - Math.PI * r); v = 2 * r; ang = Math.PI; }
      put(this.o, u, v, ang); this.o.updateMatrix(); im.setMatrixAt(i, this.o.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
  }
  update(x, zy, fy, tz) {
    this.chain(this.cx, this.nx, 0.2, x - 0.6, 0.3, (o, u, v, a) => { o.position.set(u, 4.49 + v, -1.95); o.rotation.set(0, 0, a); });
    this.chain(this.cy, this.ny, 1.4, 3.2 - tz, 0.25, (o, u, v, a) => { o.position.set(2.7, 0.15 + v, 0.8 - u); o.rotation.set(0, Math.PI / 2, a, 'YXZ'); });
    const V = (...p) => new THREE.Vector3(...p);
    this.rib(new THREE.CatmullRomCurve3([V(x, TOP + 0.28 + fy, 0.44), V(x - 0.02, TOP + 0.75 + fy, 0.52), V(x - 0.35, 2.9, 0.75), V(x - 0.9, 4.6, 0.5), V((x - 2.9) / 2 - 0.4, 5.85, -0.8), V(-2.75, 6.4, -1.75), V(-2.9, 5.75, -2.0)], false, 'centripetal'), 0.082, 0.013);
    this.t2.forEach((f, i) => { const s = i ? 1 : -1; f(new THREE.CatmullRomCurve3([V(x + s * 0.28, 4.32 + zy, 0.02), V(x + s * 0.28, 4.75 + zy, 0.0), V(x + s * 0.24, 5.1, -0.45), V(x + s * 0.2, 4.85, -0.95)]), 0.035); });
  }
}
export { FLOOR };
