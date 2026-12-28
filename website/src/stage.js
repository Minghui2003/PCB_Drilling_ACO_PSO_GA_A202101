// Renderer, studio, cameras, reflections and post processing
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { N8AOPass } from 'n8ao';
import { data } from './sim.js';
import { makeMaterials, addMirror } from './materials.js';
import { buildMachine, TOP, FLOOR } from './machine.js';
import { RouteLine, Pheromone } from './overlay.js';
import { Macro } from './macro.js';
import { SHOTS, TIERS } from './shots.js';

export const DOME = [0x676d78, 0xc6ccd4]; // studio wall behind the softboxes, low and high
const V = (a) => new THREE.Vector3(...a);

class Mirror { // one flat reflecting plane at height y
  constructor(y, size, blur, gain) {
    this.y = y;
    this.rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 });
    this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = false;
    this.u = { tex: { value: this.rt.texture }, matrix: { value: new THREE.Matrix4() }, k: { value: 0 }, blur, gain };
    this.flip = new THREE.Matrix4().makeScale(1, -1, 1); this.flip.elements[13] = 2 * y;
  }
  render(gl, scene, cam, hide) {
    if (cam.position.y <= this.y + 0.05) { this.u.k.value = 0; return; }
    const c = this.cam;
    // mirrored view; the extra x flip keeps triangle winding the right way round
    c.projectionMatrix.copy(cam.projectionMatrix);
    c.projectionMatrix.elements[0] *= -1; c.projectionMatrix.elements[8] *= -1;
    c.matrixWorldInverse.copy(cam.matrixWorldInverse).multiply(this.flip);
    c.matrixWorldInverse.premultiply(new THREE.Matrix4().makeScale(-1, 1, 1));
    c.matrixWorld.copy(c.matrixWorldInverse).invert();
    c.projectionMatrix.elements[8] *= -1; c.projectionMatrix.elements[0] *= -1;
    // near plane moved onto the mirror so nothing below it shows
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.y - 0.002).applyMatrix4(c.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), pm = c.projectionMatrix.elements;
    pm[8] *= -1; // x flip also mirrors the off-centre shift
    const q = new THREE.Vector4((Math.sign(cp.x) + pm[8]) / pm[0], (Math.sign(cp.y) + pm[9]) / pm[5], -1, (1 + pm[10]) / pm[14]);
    cp.multiplyScalar(2 / cp.dot(q)); pm[2] = cp.x; pm[6] = cp.y; pm[10] = cp.z + 1; pm[14] = cp.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.u.matrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const bg = scene.background, vis = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false)); scene.background = null;
    const auto = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false;
    this.u.k.value = 0;
    gl.setRenderTarget(this.rt); gl.setClearColor(0, 0); gl.clear(); gl.render(scene, c); gl.setRenderTarget(null);
    gl.shadowMap.autoUpdate = auto; scene.background = bg; hide.forEach((o, i) => (o.visible = vis[i])); this.u.k.value = 1;
  }
}

export class Stage {
  constructor(canvas, tier = 'mid') {
    const gl = (this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }));
    gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.BasicShadowMap;
    gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.0;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 120);
    this.M = makeMaterials(gl);
    this.scene.environment = this.studio(); this.scene.background = new THREE.Color(0xc9d0d9); this.scene.environmentIntensity = 0.8;
    this.floorMirror = new Mirror(FLOOR, 512, 9, 0.9); this.topMirror = new Mirror(TOP, 1024, 8, 0.62);
    addMirror(this.M.floor, this.floorMirror.u); addMirror(this.M.copper, this.topMirror.u);
    // seamless cyclorama
    const pr = []; for (let i = 0; i <= 14; i++) pr.push(new THREE.Vector2((i / 14) * 30, 0)); for (let i = 1; i <= 16; i++) { const a = (i / 16) * Math.PI / 2; pr.push(new THREE.Vector2(30 + Math.sin(a) * 16, 16 - Math.cos(a) * 16)); } pr.push(new THREE.Vector2(46, 60));
    this.cyc = new THREE.Mesh(new THREE.LatheGeometry(pr, 96), this.M.floor); this.cyc.material.side = THREE.DoubleSide; this.cyc.position.y = FLOOR; this.cyc.receiveShadow = true; this.scene.add(this.cyc);
    const key = (this.key = new THREE.DirectionalLight(0xfff1e2, 3.3)); key.position.set(-11, 21, 12); key.target.position.set(0, -2, -0.5); key.castShadow = true;
    Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 4, far: 50 }); key.shadow.radius = 1.0; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012;
    const rim = this.rim = new THREE.DirectionalLight(0xcfeaff, 0.55); rim.position.set(12, 9, -10);
    this.scene.add(key, key.target, rim);
    this.m = buildMachine(this.M); this.scene.add(this.m.root);
    this.route = new RouteLine(this.m.board); this.pher = new Pheromone(this.m.board, data.tau);
    this.macro = new Macro(this.M, this.scene.environment);
    this.macroCam = new THREE.PerspectiveCamera(24, 1, 0.5, 80);
    const h = SHOTS.hero; this.shot = { p: V(h.p), t: V(h.t), f: h.f, k: 0, r: 0, x: 0, y: 0, need: h.need }; this.view = { ...this.shot, p: this.shot.p.clone(), t: this.shot.t.clone() };
    this.orbit = [0, 0]; this.orbitNow = [0, 0]; this.useMacro = false;
    this.setTier(tier);
  }
  studio() { // softboxes the metal reflects
    this.boxes = []; const s = new THREE.Scene(), box = (c, i, w, h, p, look = [0, 0, 0]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(...look); s.add(m); m.updateMatrixWorld(); const e = m.matrixWorld.elements, k = m.material.color; if (i > 1) this.boxes.push({ c: p, u: [e[0] * w / 2, e[1] * w / 2, e[2] * w / 2], v: [e[4] * h / 2, e[5] * h / 2, e[6] * h / 2], e: [k.r, k.g, k.b] }); };
    const g = new THREE.SphereGeometry(40, 48, 32), col = [], p = g.attributes.position, a = new THREE.Color(DOME[0]), b = new THREE.Color(DOME[1]), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { c.copy(a).lerp(b, THREE.MathUtils.smoothstep(p.getY(i) / 40, -0.6, 0.7)).multiplyScalar(0.8); col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    box(0xffffff, 9, 16, 9, [0, 24, 6]); box(0xfff0dd, 6, 5, 20, [-26, 10, 8]); box(0xffffff, 5, 3, 18, [24, 8, 12]); box(0xe8f6ff, 5, 22, 4, [0, 12, -28]); box(0xffffff, 3.2, 16, 9, [6, 13, 28]); box(0x101a19, 1, 40, 3, [0, 1.5, 32]);
    const pm = new THREE.PMREMGenerator(this.gl), t = pm.fromScene(s, 0.012, 0.1, 100).texture; pm.dispose(); return t;
  }
  setTier(name) {
    this.tier = name; const q = (this.q = TIERS[name]);
    this.key.shadow.mapSize.set(q.shadow, q.shadow); this.key.shadow.map?.dispose(); this.key.shadow.map = null;
    this.composer?.dispose(); const c = (this.composer = new EffectComposer(this.gl, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })));
    const ao = (this.ao = q.ao ? new N8AOPass(this.scene, this.cam, 4, 4) : Object.assign(new RenderPass(this.scene, this.cam), { configuration: {}, setQualityMode() {} })), k = ao.configuration;
    k.gammaCorrection = false; k.aoRadius = 0.9; k.distanceFalloff = 1; k.intensity = 3.2; k.color = new THREE.Color(0x0a0f1f); k.halfRes = q.ao === 1; ao.setQualityMode(q.ao === 2 ? 'Medium' : 'Low');
    c.addPass(ao);
    if (q.bloom) c.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.1, 0.5, 1.6));
    this.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uFade: { value: 0 }, uV: { value: 0.08 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D tDiffuse; uniform float uFade,uV; varying vec2 vUv; void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; vec2 d=vUv-.5; c*=1.-uV*smoothstep(.15,.62,dot(d,d)*1.6); gl_FragColor=vec4(mix(c,vec3(.8),uFade),1.); }' });
    c.addPass(this.grade); c.addPass(new OutputPass()); c.addPass(new SMAAPass());
    this.topMirror.u.k.value = this.floorMirror.u.k.value = 0;
    if (q.mirror) { this.topMirror.rt.setSize(q.mirror, q.mirror); this.floorMirror.rt.setSize(512, 512); }
    this.size();
  }
  size(w = this.w, h = this.h, scale = this.scale ?? 1) {
    this.w = w; this.h = h; this.scale = scale; if (!w) return;
    const r = Math.min(window.devicePixelRatio || 1, this.q.dpr) * scale;
    this.gl.setPixelRatio(r); this.gl.setSize(w, h, false); this.composer.setPixelRatio(r); this.composer.setSize(w, h);
    this.dirty = this.full = true;
  }
  lookFrom(p, t, o) { this.shot.p.copy(p); this.shot.t.copy(t); Object.assign(this.shot, o); }
  frame(dt, snap = false) {
    const v = this.view, s = this.shot, k = snap ? 1 : 1 - Math.exp(-dt * 5.5), e = (a, b) => Math.abs(a - b);
    const before = v.p.distanceToSquared(s.p) + v.t.distanceToSquared(s.t) + e(v.f, s.f) + e(v.k, s.k) + e(v.r, s.r) + e(v.x, s.x) + e(v.y, s.y) + e(v.need, s.need) + e(this.orbit[0], this.orbitNow[0]) + e(this.orbit[1], this.orbitNow[1]);
    v.p.lerp(s.p, k); v.t.lerp(s.t, k); for (const q of ['f', 'k', 'r', 'x', 'y', 'need']) v[q] += (s[q] - v[q]) * k; const fx = v.k * this.m.carriage.position.x, fz = v.r * this.m.table.position.z; for (const i of [0, 1]) this.orbitNow[i] += (this.orbit[i] - this.orbitNow[i]) * k;
    for (const cam of [this.cam, this.macroCam]) {
      const macro = cam === this.macroCam, asp = this.w / this.h, seen = asp * (1 - 2 * Math.abs(v.x)), tight = Math.min(2, Math.max(1, (macro ? 1 : v.need) / seen));
      const sp = new THREE.Spherical().setFromVector3(macro ? new THREE.Vector3(2.6, 3.0, 17) : v.p.clone().sub(v.t));
      sp.theta += this.orbitNow[0]; sp.phi = THREE.MathUtils.clamp(sp.phi + this.orbitNow[1], 0.02, 1.52); sp.radius *= tight; if (!macro) this.dist = sp.radius;
      const t = macro ? new THREE.Vector3(0, 0.1, 0) : v.t; const c = macro ? t : t.clone().add(new THREE.Vector3(fx, 0, fz)); cam.position.setFromSpherical(sp).add(c); cam.lookAt(c);
      cam.fov = macro ? 24 : v.f; cam.aspect = asp;
      cam.setViewOffset(this.w, this.h, -v.x * this.w, -v.y * this.h, this.w, this.h); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    }
    return before > 1e-7;
  }
  render() {
    const cam = this.useMacro ? this.macroCam : this.cam, sc = this.useMacro ? this.macro.scene : this.scene;
    this.ao.scene = sc; this.ao.camera = cam; this.ao.configuration.aoRadius = this.useMacro ? 1.4 : 0.9;
    if (this.useMacro !== this.wasMacro) { this.wasMacro = this.useMacro; this.full = true; }
    // lighter tiers redraw shadows and reflections on alternate frames, which keeps weak graphics chips at full frame rate
    const all = this.full || !this.q.alt, even = (this.tick = (this.tick ?? 0) + 1) % 2 === 0; this.full = false;
    this.gl.shadowMap.autoUpdate = all || even;
    if (!this.useMacro && this.q.mirror && (all || !even)) {
      this.scene.updateMatrixWorld(); const near = this.view.p.distanceTo(this.view.t) < 13;
      this.topMirror.render(this.gl, this.scene, cam, [this.m.board, this.m.nextBoard, this.cyc]);
      if (!near || this.q.dpr > 1) this.floorMirror.render(this.gl, this.scene, cam, [this.cyc]); else this.floorMirror.u.k.value = 0;
    }
    this.composer.render();
  }
  cost() { // milliseconds for one frame, waiting until the graphics chip has finished it
    const g = this.gl.getContext(), t = performance.now(); this.render(); this.gl.setRenderTarget(null); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, this.px ??= new Uint8Array(4)); return performance.now() - t;
  }
  project(p, out = new THREE.Vector3()) { out.copy(p).project(this.cam); return [(out.x * 0.5 + 0.5) * this.w, (-out.y * 0.5 + 0.5) * this.h, out.z]; }
}
