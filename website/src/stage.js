// Renderer, studio, cameras, reflections and post processing
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { N8AOPass } from 'n8ao';
import { data, ROUTES } from './sim.js';
import { makeMaterials, addMirror, hallFloor } from './materials.js';
import { Hall, U } from './hall.js';
import { Dust } from './extras.js';
import { buildMachine, TOP, FLOOR } from './machine.js';
import { RouteLine } from './overlay.js';
import { Lab } from './lab.js';
import { Pcb } from './pcb.js';
import { SHOTS } from './shots.js';

const DOME = [0x2b2d31, 0x545c68]; // dark hall behind the lamps, low and high
const V = (a) => new THREE.Vector3(...a), KEY0 = V([0, -1, -0.5]), KEYD = V([-10, 23, 11.5]);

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

const LERP = ['f', 'k', 'x', 'y', 'need', 'key', 'lamp', 'blur', 'sh', 'ao', 'spread'];
export class Stage {
  constructor(canvas, { small = false, hide = false } = {}) {
    const gl = (this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }));
    gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.BasicShadowMap;
    gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 420);
    this.M = makeMaterials(gl);
    this.scene.environment = this.studio(); this.hall = new Hall(gl); this.scene.background = this.hall.out.texture; this.small = small;
    this.floorMirror = new Mirror(FLOOR, 512, 9, 0.9); this.topMirror = new Mirror(TOP, 1024, 8, 0.62);
    hallFloor(this.M.floor, this.floorMirror.u); addMirror(this.M.copper, this.topMirror.u);
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(24, 72).rotateX(-Math.PI / 2), this.M.floor); this.ground.position.y = FLOOR; this.ground.receiveShadow = true; this.scene.add(this.ground);
    // the strip behind the text of a method chapter is black, so nothing there needs drawing
    this.cover = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { x: { value: 0 } }, vertexShader: 'uniform float x; void main(){ gl_Position = vec4( position.x < 0. ? -1. : x, position.y, -1., 1. ); }', fragmentShader: 'void main(){ gl_FragColor = vec4( .002, .0024, .003, 1. ); }' })); this.cover.renderOrder = -99; this.cover.frustumCulled = false; this.cover.visible = false; this.scene.add(this.cover);
    const key = (this.key = new THREE.DirectionalLight(0xffdfb8, 6.2)); key.position.set(-10, 22, 11); key.target.position.set(0, -2, -0.5); key.castShadow = true;
    Object.assign(key.shadow.camera, { left: -13, right: 13, top: 15, bottom: -13, near: 4, far: 50 }); key.shadow.radius = 1.0; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012;
    const rim = this.rim = new THREE.DirectionalLight(0x9fc4ee, 1.5); rim.position.set(-14, 7, -11); // dusk from the windows
    this.scene.add(key, key.target, rim);
    this.m = buildMachine(this.M); this.scene.add(this.m.root);
    this.route = new RouteLine(this.m.board);
    const max = gl.capabilities.maxTextureSize; this.pcb = new Pcb(this.M, gl, { px: Math.min(small ? 14 : 23, (max - 4) / 195), hide }); this.scene.add(this.pcb.root);
    this.lab = new Lab(this.M, ROUTES, data.edges); this.scene.add(this.lab.root); this.dust = new Dust(); this.scene.add(this.dust.mesh);
    const h = SHOTS.hero; this.shot = { p: V(h.p), t: V(h.t), f: h.f, k: 0, x: 0, y: 0, need: h.need, key: 1, lamp: 1, blur: 0.4, sh: 2, ao: 0.05, spread: 0 }; this.view = { ...this.shot, p: this.shot.p.clone(), t: this.shot.t.clone() };
    this.follow = [0, 0]; this.set = 'pcb';
    this.on = this.power = 1; this.look = [0, 0]; this.time = 0; this.orbit = [0, 0]; this.orbitNow = [0, 0]; this.level = 0;
    this.max = gl.capabilities.getMaxAnisotropy(); this.build();
  }
  studio() { // softboxes the metal reflects
    const s = new THREE.Scene(), box = (c, i, w, h, p, look = [0, 0, 0]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(...look); s.add(m); };
    const g = new THREE.SphereGeometry(40, 48, 32), col = [], p = g.attributes.position, a = new THREE.Color(DOME[0]), b = new THREE.Color(DOME[1]), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { c.copy(a).lerp(b, THREE.MathUtils.smoothstep(p.getY(i) / 40, -0.6, 0.7)).multiplyScalar(0.8); col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    for (const x of [-26, -9, 9, 26]) box(0xfff0dc, 6.5, 1.6, 46, [x, 24, -6], [x, 0, -6]); // lamp rows
    box(0xffd9ac, 9, 13, 9, [-15, 20, 15]); box(0x8fb4e6, 2.6, 26, 13, [-34, 7, -8]); box(0xffe2c0, 2.6, 26, 11, [10, 11, 28]); box(0xbcd4f2, 2.2, 22, 3, [0, 12, -30]);
    const pm = new THREE.PMREMGenerator(this.gl), t = pm.fromScene(s, 0.012, 0.1, 100).texture; pm.dispose(); return t;
  }
  build() { // one quality for everyone: full sharpness, contact shading, reflections and glow
    this.key.shadow.mapSize.set(2048, 2048);
    const c = (this.composer = new EffectComposer(this.gl, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }))), ao = (this.ao = new N8AOPass(this.scene, this.cam, 4, 4)), k = ao.configuration;
    k.gammaCorrection = false; k.aoRadius = 0.9; k.distanceFalloff = 1; k.intensity = 3.2; k.color = new THREE.Color(0x020305); ao.setQualityMode('Medium');
    c.addPass(ao); this.plain = new RenderPass(this.scene, this.cam); this.plain.enabled = false; c.addPass(this.plain);
    const glow = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.7, 1.5), full = glow.setSize.bind(glow); glow.setSize = (w, h) => full(w * (this.level ? 0.5 : 1), h * (this.level ? 0.5 : 1)); c.addPass(glow);
    this.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uFade: { value: 0 }, uV: { value: 0.55 }, uT: { value: 0 }, toneMappingExposure: { value: this.gl.toneMappingExposure } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: '#include <tonemapping_pars_fragment>\nuniform sampler2D tDiffuse; uniform float uFade,uV,uT; varying vec2 vUv; float n(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+uT)*43758.5453); } void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; float l=dot(c,vec3(.25,.65,.1)); c=mix(c,c*mix(vec3(.86,1.,1.12),vec3(1.05,1.,.93),smoothstep(.02,.5,l)),.7); vec2 d=vUv-.5; c*=1.-uV*smoothstep(.08,.6,dot(d,d)*1.5); c*=1.+(n(gl_FragCoord.xy)-.5)*.05; gl_FragColor=sRGBTransferOETF(vec4(ACESFilmicToneMapping(c*(1.-uFade)),1.)); }' });
    c.addPass(this.grade); c.addPass(new SMAAPass());
    this.topMirror.u.k.value = this.floorMirror.u.k.value = 0;
    this.topMirror.size(this.small ? 512 : 1024); this.floorMirror.size(512);
    this.size();
  }
  // The picture always has at least one drawn pixel for every pixel of the screen, up to a sensible limit. Slow chips save work on
  // things that hardly move (see render), never on sharpness.
  size(w = this.w, h = this.h) {
    this.w = w; this.h = h; if (!w) return; const d = Math.min(window.devicePixelRatio || 1, 2), most = [6.4e6, 3e6, 2.2e6][this.level];
    const r = Math.max(1, Math.min(d * (this.extra ?? 1), Math.sqrt(most / (w * h)))); this.ratio = r;
    this.gl.setPixelRatio(r); this.gl.setSize(w, h, false); this.gl.getDrawingBufferSize(U.uRes.value); this.hall.scale = (this.level ? 0.4 : 0.6) / Math.max(1, r); this.hall.size(U.uRes.value.x, U.uRes.value.y); this.composer.setPixelRatio(r); this.composer.setSize(w, h);
    this.dirty = this.full = true;
  }
  // 0 fast chips, 1 slower ones: no contact shading, smaller reflections and glow, 2 the slowest: no glow either. Sharpness stays the same.
  pace(level, extra = 1) {
    this.level = level; this.extra = extra; const rich = !level; this.ao.enabled = rich; this.plain.enabled = !rich; this.composer.passes[2].enabled = level < 2; this.topMirror.size(this.small || level ? 512 : 1024); this.floorMirror.size(level ? 256 : 512);
    for (const m of Object.values(this.M)) { if (m.map && this.max) { m.map.anisotropy = rich ? this.max : 4; m.map.needsUpdate = true; } }
    this.scene.traverse((o) => { for (const m of [o.material].flat()) if (m?.isMeshStandardMaterial && ('LITE' in m.defines) === rich) { if (rich) delete m.defines.LITE; else m.defines.LITE = ''; m.needsUpdate = true; } }); this.size();
  }
  show(name) { this.set = name; this.full = true; for (const [k, o] of [['pcb', this.pcb.root], ['mach', this.m.root], ['lab', this.lab.root]]) o.visible = k === name; }
  lookFrom(p, t, o) { this.shot.p.copy(p); this.shot.t.copy(t); Object.assign(this.shot, o); }
  frame(dt, snap = false) {
    const v = this.view, s = this.shot, k = snap ? 1 : 1 - Math.exp(-dt * 4.6), e = (a, b) => Math.abs(a - b);
    const before = v.p.distanceToSquared(s.p) + v.t.distanceToSquared(s.t) + LERP.reduce((a, q) => a + e(v[q], s[q]), 0) + e(this.orbit[0] + this.look[0], this.orbitNow[0]) + e(this.orbit[1] + this.look[1], this.orbitNow[1]);
    orbitTo(v, s, k); for (const q of LERP) v[q] += (s[q] - v[q]) * k; for (const i of [0, 1]) this.orbitNow[i] += (this.orbit[i] + this.look[i] - this.orbitNow[i]) * k;
    const cam = this.cam, asp = this.w / this.h, seen = asp * (1 - 2 * Math.abs(v.x)), tight = Math.min(3, Math.max(1, v.need / seen)), sp = new THREE.Spherical().setFromVector3(v.p.clone().sub(v.t));
    sp.theta += this.orbitNow[0]; sp.phi = THREE.MathUtils.clamp(sp.phi + this.orbitNow[1], 0.02, 1.52); sp.radius *= tight; this.dist = sp.radius;
    const c = v.t.clone().add(new THREE.Vector3(v.k * this.follow[0], 0, v.k * this.follow[1])); cam.position.setFromSpherical(sp).add(c); cam.lookAt(c); cam.fov = v.f; cam.aspect = asp;
    cam.setViewOffset(this.w, this.h, -v.x * this.w, -v.y * this.h, this.w, this.h); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    // the shadow map covers only what the picture needs, so close views get fine shadows
    const kc = this.key.shadow.camera, h = v.sh; kc.left = kc.bottom = -h; kc.right = kc.top = h; kc.updateProjectionMatrix(); this.key.shadow.radius = 1 + (13 / h - 1) * 0.22; this.key.shadow.normalBias = 0.0009 * h; this.key.target.position.copy(this.set === 'mach' ? KEY0 : c); this.key.position.copy(this.key.target.position).add(KEYD); this.key.target.updateMatrixWorld();
    const on = this.power; U.uLamp.value = v.lamp; U.uKey.value = v.key * on; U.uOn.value = this.on; this.hall.blur = v.blur;
    this.key.intensity = 6.2 * v.key * on; this.rim.intensity = 1.2 * (0.35 + 0.65 * on) * (0.3 + 0.7 * v.key); this.scene.environmentIntensity = 1.25 * (0.12 + 0.88 * on * (0.35 + 0.65 * v.lamp));
    return before > 1e-7;
  }
  render() {
    const cam = this.cam; this.ao.scene = this.scene; this.ao.camera = cam; this.ao.configuration.aoRadius = this.view.ao;
    // slow graphics chips redraw shadows and reflections on alternate frames, which nobody sees, and keep every pixel sharp
    const all = this.full || !this.level, turn = (this.tick = (this.tick ?? 0) + 1) % (this.level ? 3 : 1), even = turn === 0; this.full = false;
    this.gl.shadowMap.autoUpdate = all || this.tick % 2 === 0; this.topMirror.u.k.value = this.floorMirror.u.k.value = 0;
    this.scene.updateMatrixWorld();
    if (this.set !== 'pcb') { if (all || this.tick % 2) this.topMirror.render(this.gl, this.scene, cam, [this.m.board, this.m.nextBoard, this.cover, this.ground, this.dust.mesh, ...this.lab.at.map((a) => a.board)]); else this.topMirror.u.k.value = 1; }
    if (this.set !== 'lab' || this.view.spread > 0.3) { if (all || turn === 1) this.floorMirror.render(this.gl, this.scene, cam, [this.cover, this.ground, this.dust.mesh]); else this.floorMirror.u.k.value = 1; }
    this.hall.tick(this.time, true); if (all || turn === 2) this.hall.render(cam); this.dust.u.uT.value = this.time; this.dust.u.uH.value = this.gl.getPixelRatio() * this.h; this.grade.uniforms.uT.value = this.time % 7;
    this.composer.render();
  }
  cost() { // milliseconds for one frame, waiting until the graphics chip has finished it
    const g = this.gl.getContext(), t = performance.now(); this.render(); this.gl.setRenderTarget(null); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, this.px ??= new Uint8Array(4)); return performance.now() - t;
  }
  project(p, out = new THREE.Vector3()) { out.copy(p).project(this.cam); return [(out.x * 0.5 + 0.5) * this.w, (-out.y * 0.5 + 0.5) * this.h, out.z]; }
}
