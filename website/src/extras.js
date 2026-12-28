// Dust drifting in the light
import * as THREE from 'three';
import { U } from './hall.js';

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
