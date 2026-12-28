// The big number standing behind the machine, and dust drifting in the light
import * as THREE from 'three';
import { U } from './hall.js';
import { canvasTex } from './materials.js';

const CH = '0123456789.', CW = 200, HH = 320;
export class Sign { // digits come from one picture, so changing the number costs nothing
  constructor() {
    const t = canvasTex(CW * CH.length, HH, (g) => { g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `560 ${HH * 0.98}px "Hanken Grotesk Variable", Arial, sans-serif`; [...CH].forEach((c, i) => g.fillText(c, (i + 0.5) * CW, HH * 0.86)); });
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    this.n = 6; const pos = [], uv = [], id = []; for (let i = 0; i < this.n; i++) { const a = i * 4; pos.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0); uv.push(0, 0, 0, 0, 0, 0, 0, 0); id.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    const g = (this.g = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id);
    this.u = { ...U, t: { value: t }, uA: { value: 0 }, uMir: { value: 0 }, uC: { value: new THREE.Color(1, 1, 1) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, vertexShader: 'varying vec2 vUv; varying float vY; void main(){ vUv = uv; vY = position.y / 8.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform sampler2D t, uBg; uniform vec2 uRes; uniform float uA, uMir; uniform vec3 uC; varying vec2 vUv; varying float vY; void main(){ float a = texture2D(t, vUv).a * uA; if (a < .02 || (uMir > .5 && a < .4)) discard; vec3 c = uC * mix(.35, 1.25, pow(clamp(vY, 0., 1.), .8)); gl_FragColor = vec4(uMir > .5 ? c : mix(texture2D(uBg, gl_FragCoord.xy / uRes).rgb, c, a), 1.); }' }));
    this.mesh.position.set(0, 8.2, -0.6); this.mesh.frustumCulled = false; this.mesh.visible = false; this.late = -1; this.set('114.39', false);
  }
  set(v, late) {
    if (late !== this.late) { this.late = late; this.u.uC.value.setRGB(...(late ? [1.15, 0.2, 0.1] : [1.25, 0.72, 0.46])); }
    if (v === this.v) return; this.v = v; const H = 9, w = (c) => (c === '.' ? 0.32 : 0.6) * H, P = this.g.attributes.position, T = this.g.attributes.uv, tot = [...v].reduce((s, c) => s + w(c), 0); let x = -tot / 2;
    for (let i = 0; i < this.n; i++) { const c = v[i], k = CH.indexOf(c), W = c ? w(c) : 0, q = c === '.' ? 0.25 : 0, fw = (W / H) * (HH / CW) / 2; for (let j = 0; j < 4; j++) { const r = j & 1, up = j >> 1; P.setXYZ(i * 4 + j, x + r * W, c ? (up ? 0.93 : -0.14) * H + 0 : -99, 0); T.setXY(i * 4 + j, (k + 0.5 + (r ? fw : -fw)) / CH.length, up ? 1 : 0); } x += W; }
    P.needsUpdate = T.needsUpdate = true;
  }
  level(a) { this.u.uA.value = a; this.mesh.visible = a > 0.01; }
}

export class Dust {
  constructor(n = 260) {
    const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n * 2); let r = 9; const f = () => ((r = (r * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < n; i++) { p.set([(f() - 0.5) * 34, -8 + f() * 24, (f() - 0.5) * 34], i * 3); s.set([f(), 0.5 + f()], i * 2); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2));
    this.u = { uT: { value: 0 }, uH: { value: 800 }, uKey: U.uKey };
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'uniform float uT, uH; attribute vec2 aS; varying float vA; void main(){ vec3 p = position; float t = uT * .12 * aS.y; p.x += sin(t * 1.7 + aS.x * 40.) * 1.6; p.z += cos(t * 1.3 + aS.x * 70.) * 1.6; p.y = -8. + mod(p.y + 8. - t * 1.6, 24.); vec4 m = modelViewMatrix * vec4(p, 1.); float z = -m.z; gl_PointSize = clamp(uH * .045 * aS.y / z, 1.2, 9.); vA = smoothstep(1.5, 6., z) * (.25 + .75 * aS.x) * exp(-dot(p.xz, p.xz) * .006); gl_Position = projectionMatrix * m; }',
      fragmentShader: 'uniform float uKey; varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .82, .6) * smoothstep(1., 0., d) * vA * .42 * uKey, 1.); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 9;
  }
}
