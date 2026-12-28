// The finished board: matte black mask, gold pads, silk print and parts. The gold line is the ACO route at true scale.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { HOLES, ROUTES, gap } from './sim.js';
import { Part } from './machine.js';
import { canvasTex } from './materials.js';
import { LABEL } from './shots.js';
import copper from './traces.json' with { type: 'json' };
import * as L from './layout.js';

const S = 0.01, W = L.EDGE.x1 - L.EDGE.x0, H = L.EDGE.y1 - L.EDGE.y0, MX = (L.EDGE.x0 + L.EDGE.x1) / 2, MY = (L.EDGE.y0 + L.EDGE.y1) / 2, T = 0.016;
const X = (x) => (x - MX) * S, Z = (y) => -(y - MY) * S, FONT = '"Hanken Grotesk Variable", Arial, sans-serif';
const path = [0, ...ROUTES[1].tour, 0], at = (h) => (h ? HOLES[h] : [0, 0]);

// one picture, three layers: red is bare gold, green is copper under the mask, blue is silk print
function layers(px, hide) {
  return canvasTex(Math.round(W * px), Math.round(H * px), (g, w, h) => {
    g.setTransform(px, 0, 0, -px, -L.EDGE.x0 * px, L.EDGE.y1 * px); g.lineCap = g.lineJoin = 'round';
    const line = (p, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); g.stroke(); };
    const disc = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }, rect = (x, y, a, b, c) => { g.fillStyle = c; g.fillRect(x - a / 2, y - b / 2, a, b); };
    const text = (s, x, y, size, c, align = 'center', wt = 600, sp = 0) => { g.save(); g.translate(x, y); g.scale(1, -1); g.font = `${wt} ${size}px ${FONT}`; g.letterSpacing = `${sp}px`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, 0, 0); g.restore(); };
    const CU = '#00ff00', AU = '#ff0000', NO = '#000', INK = '#0000ff';
    // ground copper everywhere, cut back around the edge and around every trace
    g.fillStyle = NO; g.fillRect(-500, -500, 1200, 1200); g.fillStyle = CU; g.beginPath(); g.roundRect(L.EDGE.x0 + 1, L.EDGE.y0 + 1, W - 2, H - 2, 3); g.fill();
    for (const t of copper.traces) line(t, NO, 1.0); for (const [x, y] of copper.vias) disc(x, y, 1.05, NO);
    const flat = path.flatMap(at); line(flat, NO, 2.6);
    for (const q of L.QFP) rect(q.x, q.y, q.s + 4.4, q.s + 4.4, NO);
    for (const t of copper.traces) line(t, CU, 0.42); for (const [x, y] of copper.vias) { disc(x, y, 0.62, CU); disc(x, y, 0.3, '#ff4000'); disc(x, y, 0.15, NO); }
    for (const q of L.QFP) { rect(q.x, q.y, q.s * 0.62, q.s * 0.62, CU); }
    line(flat, AU, 1.15);
    for (const h in HOLES) { disc(...HOLES[h], 2.6, NO); disc(...HOLES[h], 1.75, AU); } disc(0, 0, 3.2, NO); disc(0, 0, 2.2, AU); disc(0, 0, 1.2, NO); disc(0, 0, 0.5, AU);
    for (const m of L.MOUNTS) { disc(...m, 4, NO); disc(...m, 3.3, AU); }
    for (let k = 0; k < L.FINGERS.n; k++) { const x = L.FINGERS.x + k * L.FINGERS.p; rect(x, L.EDGE.y0 + 1 + L.FINGERS.h / 2, L.FINGERS.w + 0.5, L.FINGERS.h + 0.6, NO); rect(x, L.EDGE.y0 + 0.6 + L.FINGERS.h / 2, L.FINGERS.w, L.FINGERS.h, AU); }
    for (const q of L.QFP) for (let k = 0; k < q.n; k++) { const o = k - (q.n - 1) / 2, r = q.s / 2 + 1.1; for (const s of [-1, 1]) { rect(q.x + o, q.y + s * r, 0.55, 1.9, AU); rect(q.x + s * r, q.y + o, 1.9, 0.55, AU); } }
    for (const q of L.SOIC) for (let k = 0; k < q.n; k++) for (const s of [-1, 1]) rect(q.x + s * (q.w / 2 + 0.9), q.y + (k - (q.n - 1) / 2) * 1.27, 1.9, 0.65, AU);
    for (let k = 0; k < L.HEADER.n; k++) { const x = L.HEADER.x + k * L.HEADER.p; disc(x, L.HEADER.y, 1.05, AU); }
    for (const [x, y, t] of L.CHIPS) for (const s of [-1, 1]) t ? rect(x, y + s * 1.45, 1.9, 1.3, AU) : rect(x + s * 1.45, y, 1.3, 1.9, AU);
    /* silk */
    g.globalCompositeOperation = 'lighter';
    const box = (x, y, a, b, r = 0.6) => { g.strokeStyle = INK; g.lineWidth = 0.22; g.beginPath(); g.roundRect(x - a / 2, y - b / 2, a, b, r); g.stroke(); };
    L.QFP.forEach((q, i) => { box(q.x, q.y, q.s + 4.6, q.s + 4.6); disc(q.x - q.s / 2 - 1.6, q.y + q.s / 2 + 1.6, 0.5, INK); text(`U${i + 1}`, q.x - q.s / 2 - 2.2, q.y + q.s / 2 + 3.6, 1.9, INK, 'left'); });
    L.SOIC.forEach((q, i) => { box(q.x, q.y, q.w - 0.4, q.l + 1.4); text(`U${i + 4}`, q.x, q.y + q.l / 2 + 2, 1.7, INK); });
    L.CHIPS.forEach(([x, y, t, k], i) => { t ? box(x, y, 2.5, 5) : box(x, y, 5, 2.5); if (i % 2 === 0) t ? text(`${k ? 'C' : 'R'}${i + 1}`, x, y - 3.5, 1.35, INK) : text(`${k ? 'C' : 'R'}${i + 1}`, x + 3, y, 1.35, INK, 'left'); });
    L.CANS.forEach(([x, y, r], i) => { box(x, y, r * 2.3, r * 2.3, 1); text('+', x - r * 1.4, y + r, 2.4, INK); text(`C${60 + i}`, x, y - r * 1.15 - 1.4, 1.6, INK); });
    for (const h in HOLES) { const [x, y] = HOLES[h], [dx, dy] = LABEL[h] ?? [4, 5]; text(h, x + dx, y + dy, 5.2, INK, 'left', 600); } text('H', 4.4, 3.6, 5.2, INK, 'left', 600);
    // the name plate
    g.globalCompositeOperation = 'source-over'; const { x, y } = L.NAME;
    text('WONG MING HUI', x, y + 6.2, 10.9, AU, 'center', 680, 0.25);
    g.globalCompositeOperation = 'lighter'; const left = x - 43.6;
    if (!hide) text('A202101', left, y - 5, 8.2, INK, 'left', 560, 0.35);
    text('KKMM4843 AI in Manufacturing', x + 41, y - 3.6, 2.9, INK, 'right', 560); text('Universiti Kebangsaan Malaysia', x + 41, y - 7.8, 2.9, INK, 'right', 560);
  }, false);
}

function material(gl, px, hide) {
  const tex = layers(px, hide); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.anisotropy = gl.capabilities.getMaxAnisotropy();
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, clearcoat: 0.26, clearcoatRoughness: 0.24, specularIntensity: 0.5 }); m.name = 'mask';
  m.onBeforeCompile = (s) => {
    s.uniforms.uL = { value: tex }; s.uniforms.uPx = { value: new THREE.Vector2(0.09 / W, 0.09 / H) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvP = vec2( position.x / ${(W * S).toFixed(4)} + .5, .5 - position.z / ${(H * S).toFixed(4)} );`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uL; uniform vec2 uPx; varying vec2 vP; vec3 lay; uniform mat3 normalMatrix;
      float lift( vec2 p ){ vec3 c = texture2D( uL, p ).rgb; return c.g * .55 + c.r * .8 + c.b * .22; }`)
      .replace('#include <color_fragment>', `lay = texture2D( uL, vP ).rgb; float au = lay.r, ink = lay.b * ( 1. - au );
        diffuseColor.rgb = mix( mix( vec3( .0075, .0082, .0092 ), vec3( .0165, .0168, .0172 ), lay.g ), vec3( .80, .78, .73 ), ink ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .95, .58, .20 ), au );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( mix( .56, .7, ink ), .23, au );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = au;')
      .replace('#include <normal_fragment_maps>', `{ float h0 = lift( vP ); vec2 d = vec2( lift( vP + vec2( uPx.x, 0. ) ) - lift( vP - vec2( uPx.x, 0. ) ), lift( vP + vec2( 0., uPx.y ) ) - lift( vP - vec2( 0., uPx.y ) ) );
        float fade = clamp( .16 / max( fwidth( vP.x ) * ${W.toFixed(1)}, 1e-4 ), 0., 1. ); normal = normalize( normal + normalMatrix * vec3( -d.x, 0., d.y ) * .42 * fade ); }`)
      .replace('#include <clearcoat_normal_fragment_maps>', 'clearcoatNormal = normal;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= ( 1. - au ) * ( 1. - .7 * ink );');
  };
  return m;
}

function slab() {
  const s = new THREE.Shape(), a = W * S / 2, b = H * S / 2, r = 0.04;
  s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
  const hole = (x, y, q) => { const p = new THREE.Path(); p.absarc(X(x), -Z(y), q, 0, Math.PI * 2, true); s.holes.push(p); };
  for (const h in HOLES) hole(...HOLES[h], 0.004); L.MOUNTS.forEach((m) => hole(...m, 0.016));
  const g = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false, curveSegments: 14 }); g.rotateX(-Math.PI / 2); g.translate(0, -T, 0); return g;
}

export class Pcb {
  constructor(M, gl, { px = 23, hide = false } = {}) {
    this.root = new THREE.Group(); const top = material(gl, px, hide), g = slab();
    const board = new THREE.Mesh(g, [top, M.fr4]); board.castShadow = board.receiveShadow = true; this.root.add(board);
    const barrel = new THREE.CylinderGeometry(0.0041, 0.0041, T, 16, 1, true).translate(0, -T / 2, 0), inside = M.gold.clone(); inside.side = THREE.DoubleSide;
    const tubes = new THREE.InstancedMesh(barrel, inside, 20), o = new THREE.Object3D(); Object.values(HOLES).forEach(([x, y], i) => { o.position.set(X(x), 0, Z(y)); o.updateMatrix(); tubes.setMatrixAt(i, o.matrix); }); this.root.add(tubes);
    this.root.add(this.parts(M)); this.marks(); this.route();
  }
  parts(M) {
    const p = new Part('parts'), box = (m, x, y, w, h, d, up = 0, r = 0) => p.box(m, w * S, h * S, d * S, X(x), (up + h / 2) * S, Z(y), r * S);
    for (const q of L.QFP) {
      box('ic', q.x, q.y, q.s, 1.5, q.s, 0.12, 0.35);
      for (let k = 0; k < q.n; k++) { const o = k - (q.n - 1) / 2, r = q.s / 2; for (const s of [-1, 1]) {
        box('tin', q.x + o, q.y + s * (r + 0.35), 0.42, 0.16, 0.8, 0.75); box('tin', q.x + o, q.y + s * (r + 0.75), 0.42, 0.85, 0.16, 0.05); box('tin', q.x + o, q.y + s * (r + 1.25), 0.42, 0.16, 1.1, 0.04);
        box('tin', q.x + s * (r + 0.35), q.y + o, 0.8, 0.16, 0.42, 0.75); box('tin', q.x + s * (r + 0.75), q.y + o, 0.16, 0.85, 0.42, 0.05); box('tin', q.x + s * (r + 1.25), q.y + o, 1.1, 0.16, 0.42, 0.04); } }
    }
    for (const q of L.SOIC) { box('ic', q.x, q.y, q.w, 1.4, q.l, 0.1, 0.25); for (let k = 0; k < q.n; k++) for (const s of [-1, 1]) { const y = q.y + (k - (q.n - 1) / 2) * 1.27; box('tin', q.x + s * (q.w / 2 + 0.3), y, 0.7, 0.18, 0.45, 0.6); box('tin', q.x + s * (q.w / 2 + 0.62), y, 0.18, 0.7, 0.45, 0.05); box('tin', q.x + s * (q.w / 2 + 1.05), y, 0.95, 0.18, 0.45, 0.04); } }
    for (const [x, y, t, k] of L.CHIPS) { const a = t ? 1.5 : 1.7, b = t ? 1.7 : 1.5, u = k ? 1.1 : 0.55; box(k ? 'tan' : 'ic', x, y, a, u, b, 0.06, 0.08); for (const s of [-1, 1]) t ? box('tin', x, y + s * 1.15, 1.56, u + 0.05, 0.62, 0.03, 0.1) : box('tin', x + s * 1.15, y, 0.62, u + 0.05, 1.56, 0.03, 0.1); }
    for (const [x, y, r, h] of L.CANS) {
      box('ic', x, y, r * 2.12, 1.1, r * 2.12, 0.05, 0.5); const pts = [[0, h], [r * 0.86, h], [r * 0.96, h - 0.25], [r, h - 0.7], [r, 3], [r * 0.93, 2.6], [r * 0.93, 2.3], [r, 1.9], [r, 1]].map(([a, b]) => new THREE.Vector2(a * S, b * S));
      p.add('alu', new THREE.LatheGeometry(pts.reverse(), 48), X(x), 0, Z(y)); box('tin', x - r * 1.25, y, 1.4, 0.3, 1.2, 0.02); box('tin', x + r * 1.25, y, 1.4, 0.3, 1.2, 0.02);
      const cap = new THREE.CylinderGeometry(r * 0.84 * S, r * 0.84 * S, 0.0006, 40, 1, false, Math.PI, Math.PI * 0.36); p.add('ic', cap, X(x), (h + 0.02) * S, Z(y));
    }
    { const [x, y, a, b] = L.XTAL; box('tin', x, y, a, 3.2, b, 0.1, 1.9); box('tin', x, y, a + 0.9, 0.35, b + 0.9, 0.1, 0.17); }
    { const { x, y } = L.USB; box('tin', x, y, 7.4, 3.2, 9, 0.1, 1.45); box('ic', x + 3.6, y, 0.5, 2.3, 8, 0.55, 1.05); box('tin', x + 3.7, y, 0.4, 0.7, 6.6, 1.35, 0.1); for (const s of [-1, 1]) box('tin', x - 1.5, y + s * 4.6, 1.6, 0.4, 1.2, 0, 0.1); }
    const hd = L.HEADER; for (let k = 0; k < hd.n; k++) { const x = hd.x + k * hd.p; box('ic', x, hd.y, 2.5, 2.4, 2.5, 0.05, 0.3); box('gold', x, hd.y, 0.64, 8.4, 0.64, 0.1, 0.08); }
    for (const [x, y] of L.LEDS) { box('white', x, y, 1.5, 0.5, 2.9, 0.05, 0.1); box('led', x, y, 1.3, 0.55, 1.7, 0.5, 0.2); }
    const g = p.done(M); return g;
  }
  marks() { // laser marking on the three chips
    const f2 = (v) => v.toFixed(2), len = Object.fromEntries(ROUTES.map((r) => [r.id, r.tour]));
    for (const q of L.QFP) {
      const tour = [0, ...len[q.t], 0], mm = tour.slice(1).reduce((s, b, i) => s + gap(tour[i], b), 0), seed = ROUTES.find((r) => r.id === q.t).seed;
      const t = canvasTex(512, 512, (g, w) => { g.fillStyle = '#c9c4ba'; g.textAlign = 'left'; g.font = `640 176px ${FONT}`; g.fillText(q.t, 46, 230); g.font = `520 66px ${FONT}`; g.fillText(`${f2(mm)} mm`, 50, 330); g.fillText(`seed ${seed}`, 50, 412); g.beginPath(); g.arc(w - 76, 76, 20, 0, 7); g.globalAlpha = 0.5; g.fill(); }); t.anisotropy = 16;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(q.s * S * 0.94, q.s * S * 0.94).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.7, depthWrite: false })); m.position.set(X(q.x), 0.0163, Z(q.y)); m.renderOrder = 1; m.receiveShadow = true; this.root.add(m);
    }
  }
  route() { // a light that runs along the gold line in drilling order
    const pos = [], d = [], k = [], idx = [], w = 0.012; let sum = 0;
    path.slice(1).forEach((b, n) => { const a = at(path[n]), c = at(b), l = gap(path[n], b), nx = -(c[1] - a[1]) / l, ny = (c[0] - a[0]) / l, i = pos.length / 3; for (const [q, e] of [[a, 0], [c, l]]) for (const s of [-1, 1]) { pos.push(X(q[0]) + nx * w * s, 0.0012, Z(q[1]) - ny * w * s); d.push(sum + e); k.push(s); } idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); sum += l; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(d, 1)); g.setAttribute('aS', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(idx);
    this.u = { uD: { value: 0 } }; this.len = sum;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute float aD, aS; varying float vD, vS; void main(){ vD = aD; vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float uD; varying float vD, vS; void main(){ float q = uD - vD; float a = q < 0. ? smoothstep(-3., 0., q) : exp(-q * .016); gl_FragColor = vec4(vec3(2.6, 1.35, .5) * a * exp(-vS * vS * 2.6), 1.); }' })); m.renderOrder = 2; this.root.add(m);
  }
  tick(t) { this.u.uD.value = (t * 150) % (this.len + 260); }
}
