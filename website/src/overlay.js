// Route line and pheromone lines lying on the copper
import * as THREE from 'three';
import { HOLES, gap } from './sim.js';
import { MM, CX, TOP } from './machine.js';

const P = (h) => { const [x, y] = h ? HOLES[h] : [0, 0]; return [(x - CX) * MM, -y * MM]; };
const vert = `attribute float aD; attribute float aS; attribute float aE; varying float vD, vS, vE; void main(){ vD=aD; vS=aS; vE=aE; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

function strip(pairs, w) {
  const pos = [], d = [], s = [], e = [], idx = []; let L = 0;
  pairs.forEach(([a, b], n) => {
    const [x0, z0] = P(a), [x1, z1] = P(b), len = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / len, nz = (x1 - x0) / len, D = gap(a, b), i = pos.length / 3;
    for (const [x, z, dd] of [[x0, z0, L], [x1, z1, L + D]]) for (const k of [-1, 1]) { pos.push(x + nx * w * k, 0, z + nz * w * k); d.push(dd); s.push(k); e.push(n); }
    idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); L += D;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(d, 1));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 1)); g.setAttribute('aE', new THREE.Float32BufferAttribute(e, 1)); g.setIndex(idx);
  return g;
}

export class RouteLine {
  constructor(parent) {
    this.u = { uDone: { value: 0 }, uAhead: { value: 0.6 }, uAll: { value: 0 }, uK: { value: 1 } };
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: vert,
      fragmentShader: `uniform float uDone,uAhead,uAll,uK; varying float vD,vS,vE;
        void main(){ float done=max(uAll,step(vD,uDone)); float w=mix(.42,1.,done); float a=1.-smoothstep(w-fwidth(vS)*1.5,w,abs(vS));
        float dash=step(.45,fract(vD/5.)); vec3 c=mix(vec3(.012,.055,.05),vec3(1.25,1.4,1.32),done);
        gl_FragColor=vec4(c,a*mix(uAhead*dash,1.,done)*uK); }`,
    }));
    this.mesh.position.y = TOP + 0.003; this.mesh.renderOrder = 2; this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  set(tour) {
    const k = tour.join();
    if (k === this.key) return; this.key = k;
    const p = [0, ...tour, 0];
    this.mesh.geometry.dispose();
    this.mesh.geometry = strip(p.slice(1).map((b, i) => [p[i], b]), 0.013);
  }
}

export class Pheromone {
  constructor(parent, snaps) {
    this.snaps = snaps; const pairs = [];
    for (let a = 0; a < 21; a++) for (let b = a + 1; b < 21; b++) pairs.push([a, b]);
    this.data = new Float32Array(210 * 4);
    this.tex = new THREE.DataTexture(this.data, 210, 1, THREE.RGBAFormat, THREE.FloatType);
    this.u = { uW: { value: this.tex }, uK: { value: 0 } };
    this.mesh = new THREE.Mesh(strip(pairs, 0.022), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: vert,
      fragmentShader: `uniform sampler2D uW; uniform float uK; varying float vD,vS,vE;
        void main(){ float w=texelFetch(uW,ivec2(int(vE+.5),0),0).r; float h=.1+.75*w; float a=1.-smoothstep(h*.4,h,abs(vS));
        gl_FragColor=vec4(vec3(.01,.16,.14),a*min(1.,.03+w)*uK); }`,
    }));
    this.mesh.position.y = TOP + 0.0025; this.mesh.renderOrder = 1; this.mesh.visible = false; parent.add(this.mesh);
  }
  at(evals) {
    const s = this.snaps; let i = 0; while (i < s.length - 2 && s[i + 1].evals <= evals) i++;
    const k = Math.min(1, Math.max(0, (evals - s[i].evals) / (s[i + 1].evals - s[i].evals)));
    for (let e = 0; e < 210; e++) this.data[e * 4] = s[i].w[e] * (1 - k) + s[i + 1].w[e] * k;
    this.tex.needsUpdate = true;
  }
}
