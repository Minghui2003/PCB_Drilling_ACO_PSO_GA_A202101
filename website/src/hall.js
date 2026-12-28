// The factory hall around the machine: lamps, windows, trusses, ducts and more of the same drilling machines.
// It is drawn on its own at a lower resolution, softened like a camera lens would, and used as the backdrop.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const FLOOR = -8, LAMP_X = [-85, -51, -17, 17, 51, 85], LAMP_Y = 34, WALL = 112, END = -236, BAY = 46;
export const U = { uOn: { value: 1 }, uLamp: { value: 1 }, uKey: { value: 1 }, uBg: { value: null }, uRes: { value: new THREE.Vector2(1, 1) } };

// light in the hall, shared by the backdrop and by the floor under the machine
export const GLSL = /* glsl */`
uniform float uOn, uLamp, uKey;
const float LX[6] = float[6](${LAMP_X.map((v) => v.toFixed(1)).join(',')});
const vec3 LAMP = vec3(1.0, .93, .82), DUSK = vec3(.30, .43, .62), HAZE = vec3(.0105, .0135, .0175);
float rowOn(float z){ return smoothstep(0., .05, uOn * 1.06 - (z - ${END.toFixed(1)}) / 330.); }
float seg(float z, float w){ float q = abs(fract(z / 30.) - .5) * 30.; return smoothstep(11. + w, 11. - w, q); }
vec3 hallLight(vec3 p, vec3 n){
  float e = 0.; for (int i = 0; i < 6; i++){ vec2 d = vec2(LX[i] - p.x, ${LAMP_Y.toFixed(1)} - p.y); e += max(0., dot(n.xy, d)) / dot(d, d); }
  vec3 c = LAMP * e * 2.6 * rowOn(p.z) * uLamp * (.45 + .55 * seg(p.z, 9.));
  float dw = p.x + ${WALL.toFixed(1)}; c += DUSK * (max(0., -n.x) * .8 + .2 * max(0., n.y)) * 26. / (dw + 26.) * .55;
  return c + HAZE * 1.4 * (.6 + .4 * n.y);
}
// long lamp and window streaks on the polished floor
vec3 streak(vec3 p, vec3 r, float rough){
  vec3 c = vec3(0.); if (r.y > .004){ float t = (${LAMP_Y.toFixed(1)} - p.y) / r.y; vec3 h = p + r * t; float w = .9 + t * rough * .22;
    for (int i = 0; i < 6; i++){ float q = (h.x - LX[i]) / w; c += LAMP * exp(-q * q) * (.9 / w); } c *= 11. * uLamp * rowOn(h.z) * seg(h.z, min(9., 2. + w)) * smoothstep(${(END - 30).toFixed(1)}, ${(END + 20).toFixed(1)}, h.z); }
  if (r.x < -.02){ float t = (-${WALL.toFixed(1)} - p.x) / r.x; vec3 h = p + r * t; float w = 2. + t * rough * .2; c += DUSK * 1.3 * smoothstep(-4. - w, -4. + w, h.y) * smoothstep(26. + w, 26. - w, h.y) * (.55 + .45 * smoothstep(w, -w, abs(fract(h.z / 23.) - .5) * 23. - 9.)); }
  return c;
}
float line(float x, float w){ float f = fwidth(x); return smoothstep(w + f, w - f, abs(x)); }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }
// dark epoxy with walkway lines, a painted bay around each machine and expansion joints
vec3 floorCol(vec2 p, out float rough){
  float n = vn(p * .35) * .6 + vn(p * 1.7) * .4; rough = .22 + .09 * n; vec3 c = vec3(.050, .054, .060) * (.8 + .4 * n);
  vec2 q = vec2(p.x - 34. * floor(p.x / 34. + .5), p.y - ${BAY}. * floor(p.y / ${BAY}. + .5)); vec2 b = abs(q) - vec2(11., 14.5);
  float bay = line(max(b.x, b.y), .16); c = mix(c, vec3(.50, .40, .27), bay * .75);
  c *= 1. - .55 * line(q.y - 21., .05); c *= 1. - .55 * line(q.x - 15.4, .05); return c;
}
float pool(vec3 p){ vec2 d = (p.xz - vec2(1., -.5)) / vec2(13., 14.5); return exp(-dot(d, d) * 1.5) * uKey; }
vec3 haze(vec3 c, vec3 p, vec3 cam){ float d = distance(p, cam), f = 1. - exp(-d * .0062); vec3 v = (p - cam) / d;
  vec3 g = HAZE * 1.5 + LAMP * .034 * uLamp * uOn * exp(-abs(v.y - .02) * 7.) * smoothstep(.2, 1., -v.z) + DUSK * .05 * smoothstep(.2, 1., -v.x); return mix(c, g, f); }
`;

const col = (hex) => new THREE.Color(hex);
class Bin { // boxes and pipes with a colour per vertex; the fourth channel makes it glow
  constructor() { this.l = []; }
  put(g, c, glow, x, y, z, rot) {
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); if (rot) g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]); g.translate(x, y, z);
    const n = g.attributes.position.count, a = new Float32Array(n * 4), f = typeof c === 'function' ? c : null, k = f ? null : col(c), p = g.attributes.position;
    for (let i = 0; i < n; i++) { const q = f ? f(p.getX(i), p.getY(i), p.getZ(i)) : k; a.set([q.r, q.g, q.b, glow], i * 4); }
    g.setAttribute('aC', new THREE.BufferAttribute(a, 4)); this.l.push(g); return this;
  }
  box(c, w, h, d, x, y, z, glow = 0, rot) { return this.put(new THREE.BoxGeometry(w, h, d), c, glow, x, y, z, rot); }
  cyl(c, r, h, x, y, z, glow = 0, rot, s = 12) { return this.put(new THREE.CylinderGeometry(r, r, h, s), c, glow, x, y, z, rot); }
  done() { return mergeGeometries(this.l); }
}

const vert = /* glsl */`attribute vec4 aC; varying vec4 vC; varying vec3 vP, vN;
void main(){ vC = aC; mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = m * instanceMatrix;
#endif
  vec4 w = m * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(m) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;

export class Hall {
  constructor(gl) {
    this.gl = gl; this.scene = new THREE.Scene(); this.blur = 0.4; this.scale = 0.5;
    const mat = (this.mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: vert, fragmentShader: GLSL + /* glsl */`varying vec4 vC; varying vec3 vP, vN;
      void main(){ vec3 n = normalize(gl_FrontFacing ? vN : -vN); vec3 c = vC.rgb * hallLight(vP, n); vec3 v = normalize(cameraPosition - vP);
        c += vC.a > 0. ? vC.rgb * vC.a * (vC.a > 5. ? uLamp * rowOn(vP.z) : 1.) : LAMP * .05 * pow(1. - max(0., dot(n, v)), 4.) * uLamp;
        gl_FragColor = vec4(haze(c, vP, cameraPosition), 1.); }` }));
    const add = (g, m = mat) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; this.scene.add(o); return o; };
    /* building */
    const b = new Bin(), dark = '#4a4f57', steel = '#6d747e', wall = '#59606a';
    for (const x of LAMP_X) for (let z = END + 15; z < 90; z += 30) { b.box('#fff4e4', 1.0, 0.25, 22, x, LAMP_Y, z, 16); b.box('#2c3036', 1.7, 0.5, 22.6, x, LAMP_Y + 0.4, z); for (const d of [-8, 8]) b.box('#2c3036', 0.1, 6, 0.1, x, LAMP_Y + 3.4, z + d); }
    for (let z = END + 7; z < 80; z += 23) { // roof trusses
      b.box(steel, 224, 0.8, 0.8, 0, 38, z); b.box(steel, 224, 0.8, 0.8, 0, 44, z);
      for (let x = -108; x < 110; x += 12) { b.box(steel, 0.45, 8.6, 0.45, x + 3, 41, z, 0, [0, 0, 0.78]); b.box(steel, 0.45, 8.6, 0.45, x + 9, 41, z, 0, [0, 0, -0.78]); }
    }
    b.box('#23262b', 226, 0.5, 330, 0, 47, -73);
    for (const x of [-51, 51]) for (let z = END + 7; z < 80; z += 46) { // I-section columns
      b.box(steel, 2.6, 46, 0.4, x, 15, z - 1.3); b.box(steel, 2.6, 46, 0.4, x, 15, z + 1.3); b.box(steel, 0.4, 46, 2.4, x, 15, z); b.box('#c9a24a', 3.2, 3.4, 3.4, x, FLOOR + 1.7, z);
    }
    const dusk = (x, y) => { const k = THREE.MathUtils.clamp((y + 4) / 30, 0, 1); return new THREE.Color(0.62, 0.36, 0.26).lerp(new THREE.Color(0.11, 0.19, 0.34), Math.min(1, k * 1.7)); };
    for (let z = END + 11.5; z < 90; z += 23) { // tall windows on the left
      for (let y = -4; y < 26; y += 5) for (let i = 0; i < 3; i++) b.box(dusk, 0.2, 4.6, 5.6, -WALL, y + 2.5, z - 6 + i * 6, 1.5);
      b.box(wall, 1.6, 56, 4.6, -WALL + 0.4, 19, z + 11.5);
    }
    b.box(wall, 1, 5, 330, -WALL + 0.6, -6, -73); b.box(wall, 1, 21, 330, -WALL + 0.6, 37, -73); b.box(wall, 1, 56, 330, WALL, 19, -73);
    b.box(wall, 226, 56, 1, 0, 19, END); for (let x = -66; x <= 66; x += 12) b.box('#ffd9a6', 11, 9, 0.4, x, 10, END + 0.8, 1.1); b.box('#cfe0ee', 150, 3, 0.4, 0, 30, END + 0.8, 1.6);
    for (const x of [-34, 0, 34]) { // dust extraction ducts and cable trays along the roof
      b.cyl('#8f969e', 1.7, 340, x - 2.9, 27.5, -66, 0, [Math.PI / 2, 0, 0], 16); for (let z = END + 10; z < 100; z += 12) b.cyl('#6f767e', 1.85, 0.5, x - 2.9, 27.5, z, 0, [Math.PI / 2, 0, 0], 16);
      b.box('#3a3f46', 2.4, 0.3, 340, x + 6, 26, -66);
    }
    const r = ((s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646)(11); // storage racks on the right
    for (let z = END + 30; z < 60; z += 18) for (let k = 0; k < 4; k++) { const y = FLOOR + 1 + k * 8; b.box('#8a5a34', 9, 0.5, 16.5, WALL - 8, y, z); for (let i = 0; i < 4; i++) if (r() > 0.2) b.box(['#a7917a', '#6d6f74', '#b06f4e', '#c9c3b8'][(r() * 4) | 0], 7, 3 + r() * 3.4, 3.2, WALL - 8, y + 2.6, z - 6 + i * 4); }
    for (let z = END + 21; z < 70; z += 18) for (const x of [WALL - 12.4, WALL - 3.6]) b.box('#2f4a63', 0.5, 34, 0.5, x, FLOOR + 17, z);
    add(b.done());
    /* floor */
    const fl = new THREE.PlaneGeometry(260, 400).rotateX(-Math.PI / 2).translate(0, FLOOR, -80);
    this.floor = add(fl, new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: GLSL + /* glsl */`varying vec3 vP;
      void main(){ float ro; vec3 a = floorCol(vP.xz, ro), v = normalize(cameraPosition - vP), r = reflect(-v, vec3(0, 1, 0)); float fr = .04 + .96 * pow(1. - v.y, 5.) * (1. - ro * .6);
        vec3 c = a * (hallLight(vP, vec3(0, 1, 0)) + vec3(1., .86, .68) * pool(vP) * 1.1) + streak(vP, r, ro) * fr; gl_FragColor = vec4(haze(c, vP, cameraPosition), 1.); }` }));
    /* the same machine again, in rows, each running its own board */
    const s = new Bin(), gr = '#24272a', fr = '#4a4744', cv = '#d9d3c8';
    s.box(gr, 8, 2.5, 11.4, 0, -1.25, -0.6); for (const x of [-3.1, 3.1]) for (const z of [-5.2, 4]) s.box(fr, 0.9, 5.2, 0.9, x, -5.3, z); for (const y of [-3.15, -6.3]) for (const x of [-3.1, 3.1]) s.box(fr, 0.6, 0.6, 8.4, x, y, -0.6);
    for (const z of [-5.2, 4]) s.box(fr, 5.4, 0.6, 0.6, 0, -6.3, z); s.box(cv, 4.6, 2.5, 6.6, 0, -4.8, -0.7); for (const x of [-3.35, 3.35]) s.box(gr, 1.2, 4.3, 2.1, x, 2.15, -2.35); s.box(gr, 7.9, 1.9, 1.3, 0, 3.4, -1.95);
    s.box('#8d9398', 7, 0.9, 0.1, 0, 3.4, -1.25); s.box(cv, 1.5, 1, 1.1, -2.9, 4.85, -2); s.cyl('#9aa1a8', 0.42, 21, -2.9, 16, -2); s.box('#fff0da', 5.6, 0.1, 0.16, 0, 2.38, -1.4, 2.6);
    for (const sx of [-1, 1]) { for (const dx of [-1.02, 1.02]) for (const dz of [-1.12, 1.12]) s.box('#a7acb2', 0.16, 8.4, 0.16, sx * 5.1 + dx, -3.8, 1.125 + dz); for (let i = 0; i < 16; i++) s.box('#b5714f', 1.75, 0.05, 1.95, sx * 5.1, 0.7 - i * 0.24, 1.125); }
    s.box('#a7acb2', 0.12, 2, 0.12, 3.6, 5.3, -2);
    const t = new Bin(); t.box('#a4a9ae', 4.3, 0.28, 4.7, 0, 0.58, -0.75); t.box('#d08a63', 1.75, 0.06, 1.95, 0, 0.93, -0.875);
    const c = new Bin(); c.box('#a4a9ae', 1.9, 1.95, 0.3, 0, 3.4, -0.8); c.box(cv, 1.02, 1.34, 0.9, 0, 3.55, -0.08); c.cyl('#cfd3d6', 0.31, 1.5, 0, 2.1, 0); c.box(cv, 1.9, 0.5, 0.75, 0, 4.66, -0.95);
    const li = new Bin(); li.cyl('#7dffb0', 0.16, 0.42, 3.6, 6.5, -2, 3.2);
    this.at = []; for (let row = 0; row < 5; row++) for (const k of [-2, -1, 0, 1, 2]) if (row || k) this.at.push([k * 34, -row * BAY, r() * 9, 0.7 + r() * 0.5]);
    const inst = (g) => { const o = new THREE.InstancedMesh(g, mat, this.at.length); o.frustumCulled = false; this.scene.add(o); return o; }, o = (this.o = new THREE.Object3D());
    this.still = [inst(s.done()), inst(li.done())]; this.tables = inst(t.done()); this.heads = inst(c.done()); this.at.forEach(([x, z], i) => { o.position.set(x, 0, z); o.updateMatrix(); this.still.forEach((q) => q.setMatrixAt(i, o.matrix)); });
    /* a cart that brings bare boards */
    const a = new Bin(); a.box('#2a2d32', 5, 1.4, 7, 0, FLOOR + 1.3, 0); a.box('#ffd9b0', 5.1, 0.14, 7.1, 0, FLOOR + 0.9, 0, 3); for (let i = 0; i < 9; i++) a.box('#b5714f', 3.6, 0.1, 4.2, 0, FLOOR + 2.4 + i * 0.32, 0); this.cart = add(a.done());
    /* light hanging in the air */
    const beam = (this.beamMat = new THREE.ShaderMaterial({ uniforms: { ...U, uT: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 aB; varying vec2 vUv; varying vec4 vB; void main(){ vUv = uv; vB = aB; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uLamp, uKey, uT; varying vec2 vUv; varying vec4 vB; void main(){ float x = vUv.x * 2. - 1.; float w = mix(1., vB.w, vUv.y); float a = exp(-x * x / (w * w) * 5.) * smoothstep(0., .25, vUv.y) * smoothstep(1., .75, vUv.y); gl_FragColor = vec4(vB.rgb * a * (vB.w < .5 ? uKey : 1.), 1.); }` }));
    const quad = (w, h, c, k, top) => { const g = new THREE.PlaneGeometry(w, h), n = 4, q = new Float32Array(16); for (let i = 0; i < n; i++) q.set([...c, top], i * 4); g.setAttribute('aB', new THREE.BufferAttribute(q, 4)); return add(g, beam); };
    this.cone = quad(34, 44, [0.05, 0.041, 0.03], 0, 0.22); this.cone.position.set(0, 13, -3); // over the machine
    for (let i = 0; i < 6; i++) { const q = quad(16, 120, [0.012, 0.017, 0.026], 0, 0.9); q.position.set(-66, 6, 5 - i * 46); q.rotation.set(0, 0, -1.12); }
    /* lens softening */
    const opt = { type: THREE.HalfFloatType, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter };
    this.rt = new THREE.WebGLRenderTarget(4, 4, opt); this.out = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); U.uBg.value = this.out.texture;
    this.lens = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: this.rt.texture }, r: { value: 0 }, asp: { value: 1 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'uniform sampler2D t; uniform float r, asp; varying vec2 vUv; void main(){ vec3 s = vec3(0.); float l = max(0., log2(r * float(textureSize(t, 0).y) * .42)), w = 0.; for (int i = 0; i < 22; i++){ float q = sqrt((float(i) + .5) / 22.), a = float(i) * 2.399963; vec3 c = min(textureLod(t, vUv + vec2(cos(a) / asp, sin(a)) * q * r, l).rgb, vec3(9.)); s += c; w += 1.; } gl_FragColor = vec4(s / w, 1.); }' }));
  }
  size(w, h) { this.rt.setSize(Math.max(8, Math.round(w * this.scale)), Math.max(8, Math.round(h * this.scale))); this.out.setSize(this.rt.width, this.rt.height); this.lens.material.uniforms.asp.value = w / h; }
  tick(time, moving = true) {
    if (!moving && this.set) return; this.set = true; const o = this.o;
    this.at.forEach(([x, z, p, v], i) => { const a = time * v + p, hop = (q) => { const n = Math.floor(q), f = Math.min(1, (q - n) * 2.4), k = f * f * (3 - 2 * f), h = (m) => { const s = Math.sin(m * 12.9 + p * 7) * 43758.5; return s - Math.floor(s) - 0.5; }; return h(n) + (h(n + 1) - h(n)) * k; };
      o.position.set(x + hop(a * 2.1) * 1.6, 0, z); o.updateMatrix(); this.heads.setMatrixAt(i, o.matrix); o.position.set(x, 0, z + 0.9 + hop(a * 2.1 + 50) * 1.6); o.updateMatrix(); this.tables.setMatrixAt(i, o.matrix); });
    this.heads.instanceMatrix.needsUpdate = this.tables.instanceMatrix.needsUpdate = true;
    const k = (time * 0.012) % 1; this.cart.position.set(17, 0, k < 0.5 ? -210 + k * 380 : -20 - (k - 0.5) * 380);
  }
  render(cam) {
    const gl = this.gl, sh = gl.shadowMap.autoUpdate, tm = gl.toneMapping; gl.shadowMap.autoUpdate = false; gl.toneMapping = THREE.NoToneMapping;
    this.cone.rotation.y = Math.atan2(cam.position.x, cam.position.z + 3);
    gl.setRenderTarget(this.rt); gl.setClearColor(0x05070a, 1); gl.clear(); gl.render(this.scene, cam);
    this.lens.material.uniforms.r.value = this.blur * 0.045; gl.setRenderTarget(this.out); this.lens.render(gl); gl.setRenderTarget(null); gl.shadowMap.autoUpdate = sh; gl.toneMapping = tm;
  }
}
