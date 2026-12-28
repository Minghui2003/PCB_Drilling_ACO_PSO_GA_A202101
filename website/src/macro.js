// Close-up of one hole, 1 unit = 1 mm. The stack is cut through the hole axis.
import * as THREE from 'three';
import { BIT, drillPose, STROKE } from './sim.js';
import { bitGeometry } from './machine.js';
import { canvasTex } from './materials.js';

const R = BIT.dia / 2, W = 7, D = 4;

function weave() { // glass bundles in resin as seen on a cut face, 1.53 mm tall
  return canvasTex(2048, 448, (g, w, h) => {
    g.fillStyle = '#a89b4f'; g.fillRect(0, 0, w, h);
    const rows = 7, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = (r + 0.5) * rh, ph = (r % 2) * 64;
      for (let x = -128; x < w + 128; x += 128) {
        const up = ((x / 128) & 1) === 0 ? -1 : 1;
        g.fillStyle = '#beb67c'; g.beginPath(); g.ellipse(x + ph, y + up * rh * 0.1, 50, rh * 0.2, 0, 0, 7); g.fill();
        g.fillStyle = 'rgba(90,82,38,.35)'; for (let k = 0; k < 46; k++) { const a = Math.random() * 7, q = Math.sqrt(Math.random()); g.fillRect(x + ph + Math.cos(a) * q * 46, y + up * rh * 0.1 + Math.sin(a) * q * rh * 0.17, 2, 2); }
      }
      g.strokeStyle = '#cbc48f'; g.lineWidth = rh * 0.15; g.beginPath();
      for (let x = 0; x <= w; x += 8) { const yy = y + Math.cos(((x - ph) / 128) * Math.PI) * rh * 0.3; x ? g.lineTo(x, yy) : g.moveTo(x, yy); }
      g.stroke();
    }
  });
}
const fibre = () => canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#8d5c33'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5200; i++) { g.strokeStyle = ['#a87444', '#6f4524', '#b98a58', '#7d4f2b'][i & 3]; g.globalAlpha = 0.5; g.lineWidth = 1 + Math.random() * 2; const x = Math.random() * w, y = Math.random() * h, l = 10 + Math.random() * 40; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (Math.random() - 0.5) * 8); g.stroke(); } });

export class Macro {
  constructor(M, env, floorMat) {
    this.scene = new THREE.Scene(); this.scene.environment = env; this.scene.background = new THREE.Color(0x9dc4b7);
    this.u = { uDeep: { value: 9 } };
    const cut = (mat) => { // removes the drilled hole from a layer
      mat = mat.clone(); mat.side = THREE.DoubleSide;
      mat.onBeforeCompile = (s) => {
        s.uniforms.uDeep = this.u.uDeep;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uDeep;')
          .replace('#include <clipping_planes_fragment>', `float hr = length( vW.xz ); if ( vW.y > uDeep + hr * 0.4663 && hr < ${(R - 0.001).toFixed(4)} ) discard;`);
      };
      mat.customProgramCacheKey = () => 'cut';
      return mat;
    };
    const S = (o) => new THREE.MeshStandardMaterial(o);
    const w = weave(); w.repeat.set(1, 1);
    const lay = [ // name, top, thickness, material, cut face
      ['entry', BIT.entry, 0.2, S({ color: 0xdfe5e5, roughness: 0.3, metalness: 1 })],
      ['cu1', 0, 0.035, S({ color: 0xf0a07c, roughness: 0.28, metalness: 1 })],
      ['fr4', -0.035, 1.53, S({ map: w, roughness: 0.55 })],
      ['cu2', -1.565, 0.035, S({ color: 0xf0a07c, roughness: 0.28, metalness: 1 })],
      ['backup', -1.6, 2.5, S({ map: fibre(), roughness: 0.8 })],
    ];
    const block = new THREE.Group(); this.scene.add(block);
    for (const [n, top, th, m] of lay) {
      const mat = cut(m), g = new THREE.BoxGeometry(W, th, D), b = new THREE.Mesh(g, mat);
      const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + p.getZ(i)) / W + 0.5, Math.abs(g.attributes.normal.getY(i)) > 0.5 ? p.getZ(i) / D : p.getY(i) / th + 0.5);
      b.position.set(0, top - th / 2, -D / 2); b.castShadow = b.receiveShadow = true; block.add(b);
      // hole wall in this layer
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, th, 48, 1, true, Math.PI / 2, Math.PI), mat.clone());
      wall.material.onBeforeCompile = (s) => {
        s.uniforms.uDeep = this.u.uDeep;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWy;').replace('#include <project_vertex>', '#include <project_vertex>\nvWy = ( modelMatrix * vec4( transformed, 1.0 ) ).y;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWy; uniform float uDeep;').replace('#include <clipping_planes_fragment>', `if ( vWy < uDeep + ${(R * 0.4663).toFixed(4)} ) discard;`);
      };
      wall.material.customProgramCacheKey = () => 'wall';
      wall.position.y = top - th / 2; wall.receiveShadow = true; block.add(wall);
    }
    // cone left by the 130 degree point
    const cone = new THREE.Mesh(new THREE.ConeGeometry(R, R * 0.4663, 48, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI), S({ map: fibre(), roughness: 0.8, side: THREE.DoubleSide }));
    cone.scale.x = -1; this.cone = cone; this.scene.add(cone);
    // bit: 0.8 mm cutting part, taper, 3.175 mm shank
    this.bit = new THREE.Group();
    const steel = S({ color: 0xa9b0b2, roughness: 0.22, metalness: 1 });
    const add = (g, y) => { const m = new THREE.Mesh(g, steel); m.position.y = y; m.castShadow = m.receiveShadow = true; this.bit.add(m); };
    add(bitGeometry(R, 9), 0); add(new THREE.CylinderGeometry(1.5875, R * 0.97, 2.0, 48), 10); add(new THREE.CylinderGeometry(1.5875, 1.5875, 14, 48), 18);
    this.scene.add(this.bit);
    // pressure foot, sectioned so the hole stays in view
    const pf = [[1.9, 0], [5, 0], [5.6, 0.7], [5.6, 3.6], [4.9, 3.6], [4.6, 1.2], [1.9, 0.8], [1.9, 0]].map(([a, b]) => new THREE.Vector2(a, b));
    this.foot = new THREE.Mesh(new THREE.LatheGeometry(pf, 72, Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ color: 0x3a4544, roughness: 0.42, metalness: 0.6, side: THREE.DoubleSide }));
    this.foot.castShadow = this.foot.receiveShadow = true; this.scene.add(this.foot);
    // chips pulled up the flutes and away by the vacuum
    this.n = 150; this.chips = new THREE.InstancedMesh(new THREE.TorusGeometry(0.05, 0.014, 5, 9, 3.6), S({ roughness: 0.4, metalness: 0.4 }), this.n);
    const c = new THREE.Color(), col = ['#e79a75', '#d8d3a4', '#c9bf7f', '#dfe5e5', '#a87444'];
    this.seed = [...Array(this.n)].map((_, i) => { this.chips.setColorAt(i, c.set(col[i % 5])); return [Math.random(), Math.random(), Math.random(), Math.random()]; });
    this.chips.frustumCulled = false; this.scene.add(this.chips); this.o = new THREE.Object3D();
    const key = new THREE.DirectionalLight(0xfff4e8, 2.6); key.position.set(-7, 12, 9); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 0.6; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 34 }); this.scene.add(key);
    this.u.uDeep.value = 9;
  }
  // u = 0..1 through the 0.20 s cycle, spin = display rotation
  set(u, spin, time) {
    const p = drillPose(u), end = p.id === 'retract' || p.id === 'release', low = BIT.gap + BIT.entry - STROKE;
    const deep = end ? low : p.tip; this.u.uDeep.value = deep;
    this.bit.position.y = p.tip; this.bit.rotation.y = spin; this.foot.position.y = BIT.entry + p.foot;
    this.cone.position.y = deep + (R * 0.4663) / 2; this.cone.visible = deep < 0;
    const cut = p.id === 'feed' && p.tip < BIT.entry, o = this.o;
    for (let i = 0; i < this.n; i++) {
      const [a, b, c, d] = this.seed[i], k = (time * (0.5 + a * 0.5) + b) % 1, y0 = Math.max(p.tip, -9);
      const h = y0 + k * (BIT.entry + 2.4 - y0), out = Math.max(0, h - BIT.entry), r = R * 0.75 + out * out * (0.12 + c * 0.35), an = spin * 1.1 + d * 6.28 + k * 7;
      const z = Math.sin(an) * r;
      o.position.set(Math.cos(an) * r, h, z); o.rotation.set(an * 2, an, c * 6); o.scale.setScalar(cut ? 0.45 + a * 0.8 : 0.0001); o.updateMatrix(); this.chips.setMatrixAt(i, o.matrix);
    }
    this.chips.instanceMatrix.needsUpdate = true;
    return p;
  }
}
