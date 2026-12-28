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
  constructor(parent, tone = 0xfff0dc, w = 0.0145) {
    this.w = w; this.u = { uDone: { value: 0 }, uAhead: { value: 0.6 }, uAll: { value: 0 }, uK: { value: 1 }, uTint: { value: 0 }, uW: { value: 0.68 }, uC: { value: new THREE.Color(tone) } };
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: vert,
      fragmentShader: `uniform float uDone,uAhead,uAll,uK,uTint,uW; uniform vec3 uC; varying float vD,vS,vE;
        void main(){ float done=max(uAll,step(vD,uDone)); float w=mix(.42,1.,done)*uW; float s=abs(vS)/uW; float a=1.-smoothstep(w-fwidth(vS)*1.5,w,abs(vS));
        float dash=step(.45,fract(vD/5.)); float core=smoothstep(.62,.3,s); vec3 lit=mix(vec3(.012,.008,.006),mix(uC*1.3,vec3(2.3),mix(.55,0.,uTint)),core); vec3 c=mix(vec3(.02,.01,.006),lit,done);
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
    this.mesh.geometry = strip(p.slice(1).map((b, i) => [p[i], b]), this.w * 2.2);
  }
}

// every leg between two holes, as strong as the search currently rates it: pheromone for ACO, how many routes share the leg for PSO and GA
export class Edges {
  constructor(parent, snaps, tone) {
    this.snaps = snaps; const pairs = [];
    for (let a = 0; a < 21; a++) for (let b = a + 1; b < 21; b++) pairs.push([a, b]);
    this.data = new Float32Array(210 * 4);
    this.tex = new THREE.DataTexture(this.data, 210, 1, THREE.RGBAFormat, THREE.FloatType);
    this.u = { uW: { value: this.tex }, uK: { value: 0 }, uC: { value: new THREE.Color(tone) } };
    this.mesh = new THREE.Mesh(strip(pairs, 0.03), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: vert,
      fragmentShader: `uniform sampler2D uW; uniform float uK; uniform vec3 uC; varying float vD,vS,vE;
        void main(){ float w=texelFetch(uW,ivec2(int(vE+.5),0),0).r; float h=.08+.92*w; float a=1.-smoothstep(h*.45,h,abs(vS));
        gl_FragColor=vec4(uC*.42,a*min(.92,.05+w*1.1)*uK*step(.004,w)); }`,
    }));
    this.mesh.position.y = TOP + 0.0025; this.mesh.renderOrder = 1; this.mesh.visible = false; parent.add(this.mesh);
  }
  at(evals) {
    if (evals === this.e) return; this.e = evals; const s = this.snaps; let i = 0; while (i < s.length - 2 && s[i + 1].evals <= evals) i++;
    const k = Math.min(1, Math.max(0, (evals - s[i].evals) / (s[i + 1].evals - s[i].evals)));
    for (let e = 0; e < 210; e++) this.data[e * 4] = s[i].w[e] * (1 - k) + s[i + 1].w[e] * k;
    this.tex.needsUpdate = true;
  }
}

// nearest neighbour looks around: a circle grows from the bit until it meets the closest hole that is left
export class Reach {
  constructor(parent) {
    this.u = { uR: { value: 0 }, uK: { value: 1 }, uO: { value: new THREE.Vector2() } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform float uR,uK; uniform vec2 uO; varying vec2 vP; void main(){ vec2 b=vP+uO; if(abs(b.x)>.875||b.y>.1||b.y<-1.85) discard; float d=length(vP),f=fwidth(d); float e=smoothstep(.011+f,.011,abs(d-uR)); float a=max(e*.95,step(d,uR)*.16); gl_FragColor=vec4(mix(vec3(.05,.03,.02),vec3(1.9,1.75,1.5),e),a*uK); }',
    }));
    this.mesh.renderOrder = 2; this.mesh.visible = false; parent.add(this.mesh);
  }
  set(h, r, k) { const [x, z] = P(h); this.mesh.position.set(x, TOP + 0.0035, z); this.u.uO.value.set(x, z); this.u.uR.value = r * MM; this.u.uK.value = k; }
}
