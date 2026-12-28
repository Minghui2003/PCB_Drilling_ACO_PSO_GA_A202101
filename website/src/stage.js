// Renderer, studio, cameras, reflections and post processing
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { N8AOPass } from 'n8ao';
import { data } from './sim.js';
import { makeMaterials, addMirror, hallFloor } from './materials.js';
import { Hall, U } from './hall.js';
import { Sign, Dust } from './extras.js';
import { buildMachine, TOP, FLOOR } from './machine.js';
import { RouteLine, Pheromone } from './overlay.js';
import { Macro } from './macro.js';
import { SHOTS, TIERS } from './shots.js';

export const DOME = [0x2b2d31, 0x545c68]; // dark hall behind the lamps, low and high
const V = (a) => new THREE.Vector3(...a);

// caps the small sun-bright glints on polished steel, which would otherwise blur into a glare on the copper
const CAP = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { t: { value: null } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ vec4 c = texture2D( t, v ); gl_FragColor = vec4( min( c.rgb, vec3( 2.5 ) ), c.a ); }' }));

class Mirror { // one flat reflecting plane at height y
  constructor(y, size, blur, gain) {
    this.y = y;
    this.rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 });
    this.raw = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType }); this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = false;
    this.u = { tex: { value: this.rt.texture }, matrix: { value: new THREE.Matrix4() }, k: { value: 0 }, blur, gain };
    this.flip = new THREE.Matrix4().makeScale(1, -1, 1); this.flip.elements[13] = 2 * y;
  }
  size(n) { this.rt.setSize(n, n); this.raw.setSize(n, n); }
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
    gl.setRenderTarget(this.raw); gl.setClearColor(0, 0); gl.clear(); gl.render(scene, c); CAP.material.uniforms.t.value = this.raw.texture; gl.setRenderTarget(this.rt); CAP.render(gl); gl.setRenderTarget(null);
    gl.shadowMap.autoUpdate = auto; scene.background = bg; hide.forEach((o, i) => (o.visible = vis[i])); this.u.k.value = 1;
  }
}

// moves on an arc around the subject, never straight through it
const S1 = new THREE.Spherical(), S2 = new THREE.Spherical(), D3 = new THREE.Vector3();
export function orbitTo(a, b, k) {
  S1.setFromVector3(D3.copy(a.p).sub(a.t)); S2.setFromVector3(D3.copy(b.p).sub(b.t)); let d = S2.theta - S1.theta; if (S2.phi < 0.02 || S1.phi < 0.02) d = 0; d -= Math.PI * 2 * Math.round(d / (Math.PI * 2));
  S1.theta += d * k; S1.phi += (S2.phi - S1.phi) * k; S1.radius *= (S2.radius / S1.radius) ** k; a.t.lerp(b.t, k); a.p.setFromSpherical(S1).add(a.t);
}

export class Stage {
  constructor(canvas, tier = 'mid') {
    const gl = (this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }));
    gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.BasicShadowMap;
    gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 420);
    this.M = makeMaterials(gl);
    this.scene.environment = this.studio(); this.hall = new Hall(gl); this.scene.background = this.hall.out.texture;
    this.floorMirror = new Mirror(FLOOR, 512, 9, 0.9); this.topMirror = new Mirror(TOP, 1024, 8, 0.62);
    hallFloor(this.M.floor, this.floorMirror.u); addMirror(this.M.copper, this.topMirror.u);
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(24, 72).rotateX(-Math.PI / 2), this.M.floor); this.ground.position.y = FLOOR; this.ground.receiveShadow = true; this.scene.add(this.ground);
    const key = (this.key = new THREE.DirectionalLight(0xffdfb8, 6.2)); key.position.set(-10, 22, 11); key.target.position.set(0, -2, -0.5); key.castShadow = true;
    Object.assign(key.shadow.camera, { left: -13, right: 13, top: 15, bottom: -13, near: 4, far: 50 }); key.shadow.radius = 1.0; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012;
    const rim = this.rim = new THREE.DirectionalLight(0x9fc4ee, 1.5); rim.position.set(-14, 7, -11); // dusk from the windows
    this.scene.add(key, key.target, rim);
    this.m = buildMachine(this.M); this.scene.add(this.m.root);
    this.route = new RouteLine(this.m.board); this.pher = new Pheromone(this.m.board, data.tau);
    this.macro = new Macro(this.M, this.scene.environment); this.macro.scene.background = this.hall.out.texture;
    this.sign = new Sign(); this.dust = new Dust(); this.scene.add(this.sign.mesh, this.dust.mesh);
    this.macroCam = new THREE.PerspectiveCamera(24, 1, 0.5, 80);
    const h = SHOTS.hero; this.shot = { p: V(h.p), t: V(h.t), f: h.f, k: 0, r: 0, x: 0, y: 0, need: h.need, key: 1, lamp: 1, blur: 0.4, apart: 0, sign: 0 }; this.view = { ...this.shot, p: this.shot.p.clone(), t: this.shot.t.clone() };
    this.on = this.power = 1; this.look = [0, 0]; this.time = 0; this.orbit = [0, 0]; this.orbitNow = [0, 0]; this.useMacro = false;
    this.setTier(tier);
  }
  studio() { // softboxes the metal reflects
    this.boxes = []; const s = new THREE.Scene(), box = (c, i, w, h, p, look = [0, 0, 0]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(...look); s.add(m); m.updateMatrixWorld(); const e = m.matrixWorld.elements, k = m.material.color; if (i > 1) this.boxes.push({ c: p, u: [e[0] * w / 2, e[1] * w / 2, e[2] * w / 2], v: [e[4] * h / 2, e[5] * h / 2, e[6] * h / 2], e: [k.r, k.g, k.b] }); };
    const g = new THREE.SphereGeometry(40, 48, 32), col = [], p = g.attributes.position, a = new THREE.Color(DOME[0]), b = new THREE.Color(DOME[1]), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { c.copy(a).lerp(b, THREE.MathUtils.smoothstep(p.getY(i) / 40, -0.6, 0.7)).multiplyScalar(0.8); col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    for (const x of [-26, -9, 9, 26]) box(0xfff0dc, 6.5, 1.6, 46, [x, 24, -6], [x, 0, -6]); // lamp rows
    box(0xffd9ac, 9, 13, 9, [-15, 20, 15]); box(0x8fb4e6, 2.6, 26, 13, [-34, 7, -8]); box(0xffe2c0, 2.6, 26, 11, [10, 11, 28]); box(0xbcd4f2, 2.2, 22, 3, [0, 12, -30]);
    const pm = new THREE.PMREMGenerator(this.gl), t = pm.fromScene(s, 0.012, 0.1, 100).texture; pm.dispose(); return t;
  }
  setTier(name) {
    this.tier = name; const q = (this.q = TIERS[name]);
    this.key.shadow.mapSize.set(q.shadow, q.shadow); this.key.shadow.map?.dispose(); this.key.shadow.map = null;
    this.composer?.dispose(); const c = (this.composer = new EffectComposer(this.gl, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })));
    const ao = (this.ao = q.ao ? new N8AOPass(this.scene, this.cam, 4, 4) : Object.assign(new RenderPass(this.scene, this.cam), { configuration: {}, setQualityMode() {} })), k = ao.configuration;
    k.gammaCorrection = false; k.aoRadius = 0.9; k.distanceFalloff = 1; k.intensity = 3.2; k.color = new THREE.Color(0x020305); k.halfRes = q.ao === 1; ao.setQualityMode(q.ao === 2 ? 'Medium' : 'Low');
    c.addPass(ao);
    if (q.bloom) c.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.7, 1.5));
    this.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uFade: { value: 0 }, uV: { value: 0.55 }, uT: { value: 0 }, uA: { value: 1 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D tDiffuse; uniform float uFade,uV,uT; varying vec2 vUv; float n(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+uT)*43758.5453); } void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; float l=dot(c,vec3(.25,.65,.1)); c=mix(c,c*mix(vec3(.86,1.,1.12),vec3(1.05,1.,.93),smoothstep(.02,.5,l)),.7); vec2 d=vUv-.5; c*=1.-uV*smoothstep(.08,.6,dot(d,d)*1.5); c*=1.+(n(gl_FragCoord.xy)-.5)*.05; gl_FragColor=vec4(c*(1.-uFade),1.); }' });
    c.addPass(this.grade); c.addPass(new OutputPass()); c.addPass(new SMAAPass());
    this.topMirror.u.k.value = this.floorMirror.u.k.value = 0;
    if (q.mirror) { this.topMirror.size(q.mirror); this.floorMirror.size(512); }
    this.size();
  }
  size(w = this.w, h = this.h, scale = this.scale ?? 1) {
    this.w = w; this.h = h; this.scale = scale; if (!w) return;
    const r = Math.min(window.devicePixelRatio || 1, this.q.dpr) * scale;
    this.gl.setPixelRatio(r); this.gl.setSize(w, h, false); this.gl.getDrawingBufferSize(U.uRes.value); this.hall.scale = this.q.hall; this.hall.size(U.uRes.value.x, U.uRes.value.y); this.composer.setPixelRatio(r); this.composer.setSize(w, h);
    this.dirty = this.full = true;
  }
  lookFrom(p, t, o) { this.shot.p.copy(p); this.shot.t.copy(t); Object.assign(this.shot, o); }
  frame(dt, snap = false) {
    const v = this.view, s = this.shot, k = snap ? 1 : 1 - Math.exp(-dt * 4.6), e = (a, b) => Math.abs(a - b);
    const before = v.p.distanceToSquared(s.p) + v.t.distanceToSquared(s.t) + e(v.f, s.f) + e(v.k, s.k) + e(v.r, s.r) + e(v.x, s.x) + e(v.y, s.y) + e(v.need, s.need) + e(v.key, s.key) + e(v.lamp, s.lamp) + e(v.blur, s.blur) + e(v.apart, s.apart) + e(v.sign, s.sign) + e(this.orbit[0] + this.look[0], this.orbitNow[0]) + e(this.orbit[1] + this.look[1], this.orbitNow[1]);
    orbitTo(v, s, k); for (const q of ['f', 'k', 'r', 'x', 'y', 'need', 'key', 'lamp', 'blur', 'apart', 'sign']) v[q] += (s[q] - v[q]) * k; const fx = v.k * this.m.carriage.position.x, fz = v.r * this.m.table.position.z; for (const i of [0, 1]) this.orbitNow[i] += (this.orbit[i] + this.look[i] - this.orbitNow[i]) * k;
    for (const cam of [this.cam, this.macroCam]) {
      const macro = cam === this.macroCam, asp = this.w / this.h, seen = asp * (1 - 2 * Math.abs(v.x)), tight = Math.min(2, Math.max(1, (macro ? 1 : v.need) / seen));
      const sp = new THREE.Spherical().setFromVector3(macro ? new THREE.Vector3(2.6, 3.0, 17) : v.p.clone().sub(v.t));
      sp.theta += this.orbitNow[0]; sp.phi = THREE.MathUtils.clamp(sp.phi + this.orbitNow[1], 0.02, 1.52); sp.radius *= tight; if (!macro) this.dist = sp.radius;
      const t = macro ? new THREE.Vector3(0, 0.1, 0) : v.t; const c = macro ? t : t.clone().add(new THREE.Vector3(fx, 0, fz)); cam.position.setFromSpherical(sp).add(c); cam.lookAt(c);
      cam.fov = macro ? 24 : v.f; cam.aspect = asp;
      cam.setViewOffset(this.w, this.h, -v.x * this.w, -v.y * this.h, this.w, this.h); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    }
    const on = this.power; this.m.apart = v.apart; U.uLamp.value = v.lamp; U.uKey.value = v.key * on; U.uOn.value = this.on; this.hall.blur = this.useMacro ? 1.6 : v.blur;
    this.key.intensity = 6.2 * v.key * on; this.rim.intensity = 1.2 * (0.35 + 0.65 * on) * (0.3 + 0.7 * v.key); this.scene.environmentIntensity = 1.25 * (0.12 + 0.88 * on * (0.35 + 0.65 * v.lamp)); this.sign.level(v.sign);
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
      this.topMirror.render(this.gl, this.scene, cam, [this.m.board, this.m.nextBoard, this.ground, this.sign.mesh, this.dust.mesh]);
      if (!near || this.q.dpr > 1) { this.sign.u.uMir.value = 1; this.floorMirror.render(this.gl, this.scene, cam, [this.ground, this.dust.mesh]); this.sign.u.uMir.value = 0; } else this.floorMirror.u.k.value = 0;
    }
    this.hall.tick(this.time, !this.useMacro); if (all || !even || this.q.mirror) this.hall.render(cam); this.dust.u.uT.value = this.time; this.dust.u.uH.value = this.gl.getPixelRatio() * this.h; this.grade.uniforms.uT.value = this.time % 7;
    this.composer.render();
  }
  cost() { // milliseconds for one frame, waiting until the graphics chip has finished it
    const g = this.gl.getContext(), t = performance.now(); this.render(); this.gl.setRenderTarget(null); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, this.px ??= new Uint8Array(4)); return performance.now() - t;
  }
  project(p, out = new THREE.Vector3()) { out.copy(p).project(this.cam); return [(out.x * 0.5 + 0.5) * this.w, (-out.y * 0.5 + 0.5) * this.h, out.z]; }
}
