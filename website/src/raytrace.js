// A small path tracer for still views: real bounced light, soft shadows and reflections.
// It traces the same triangles the live view draws. The studio lights match stage.js.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { MeshBVH, MeshBVHUniformStruct, FloatVertexAttributeTexture, BVHShaderGLSL, SAH } from 'three-mesh-bvh';
import { DOME } from './stage.js';
import { GLSL, U } from './hall.js';
import { TOP, BOARD_W, BOARD_D, BOARD_CZ, FLOOR } from './machine.js';

const quadVert = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const ROUGH = { alu: 0.37, aluDark: 0.37, copper: 0.36 }; // mean of the roughness maps

const dome = DOME.map((h) => { const c = new THREE.Color(h); return `vec3(${[c.r, c.g, c.b].map((v) => v.toFixed(4))})`; }).join(',');
function frag(boxes, nMat, envK) {
  return /* glsl */`
precision highp float; precision highp int; precision highp isampler2D; precision highp usampler2D;
${BVHShaderGLSL.common_functions}
${BVHShaderGLSL.bvh_struct_definitions}
${BVHShaderGLSL.bvh_ray_functions}
#define NB ${boxes.length}
#define PI 3.14159265
uniform BVH bvh; uniform sampler2D nrm, prev, over; uniform mat4 invProj, camW; uniform vec2 res; uniform int frame; uniform float lens, focus;
uniform vec4 mCol[${nMat}]; uniform vec4 mPar[${nMat}]; uniform vec3 boxC[NB], boxU[NB], boxV[NB], boxE[NB]; uniform vec3 keyDir, keyE, rimDir, rimE; uniform mat4 boardInv; uniform sampler2D uBg;
varying vec2 vUv;
${GLSL.replace('fwidth(x)', '.02')}
uint s0; float rnd(){ s0=s0*747796405u+2891336453u; uint w=((s0>>((s0>>28u)+4u))^s0)*277803737u; w=(w>>22u)^w; return float(w)/4294967296.; }
vec2 rnd2(){ return vec2(rnd(),rnd()); }
void frame3(vec3 n,out vec3 t,out vec3 b){ float s=n.z>=0.?1.:-1.; float a=-1./(s+n.z),c=n.x*n.y*a; t=vec3(1.+s*n.x*n.x*a,s*c,-s*n.x); b=vec3(c,s+n.y*n.y*a,-n.y); }
vec3 dome(vec3 d){ return mix(${dome},smoothstep(-.6,.7,d.y))*.8; }
// the softboxes sit at infinity like the light map of the live view
bool hitBox(int i,vec3 d){ vec3 n=cross(boxU[i],boxV[i]); float k=dot(d,n); if(abs(k)<1e-6) return false; float t=dot(boxC[i],n)/k; if(t<=0.) return false; vec3 q=d*t-boxC[i]; return abs(dot(q,boxU[i]))<=dot(boxU[i],boxU[i])&&abs(dot(q,boxV[i]))<=dot(boxV[i],boxV[i]); }
float boxPdf(int i,vec3 d){ vec3 n=cross(boxU[i],boxV[i]); float A=4.*length(n); n=normalize(n); float k=abs(dot(d,n)); float t=dot(boxC[i],n)/dot(d,n); return t*t/(k*A*float(NB)); }
vec3 env(vec3 d,out float pdf){ pdf=0.; vec3 e=dome(d); for(int i=0;i<NB;i++) if(hitBox(i,d)){ e=boxE[i]; pdf=boxPdf(i,d); break; } return e*${envK.toFixed(3)}; }
float D(float a,float h){ float a2=a*a,d=h*h*(a2-1.)+1.; return a2/(PI*d*d); }
float G1(float a,float c){ return 2.*c/(c+sqrt(a*a+(1.-a*a)*c*c)); }
struct Mat{ vec3 col; float r; float m; float f0; };
vec3 fr(vec3 f0,float c){ return f0+(1.-f0)*pow(clamp(1.-c,0.,1.),5.); }
vec3 brdf(Mat m,vec3 n,vec3 v,vec3 l,out float pdf){ float nl=dot(n,l),nv=dot(n,v); pdf=0.; if(nl<=0.||nv<=0.) return vec3(0.); vec3 h=normalize(v+l); float a=m.r*m.r,nh=dot(n,h),vh=dot(v,h);
  vec3 f0=mix(vec3(m.f0),m.col,m.m),F=fr(f0,vh); float d=D(a,nh),g=G1(a,nv)*G1(a,nl); float ps=mix(.35,1.,m.m);
  pdf=ps*G1(a,nv)*d/(4.*nv)+(1.-ps)*nl/PI; return F*d*g/(4.*nv*nl)+(1.-F)*(1.-m.m)*m.col/PI; }
vec3 pick(Mat m,vec3 n,vec3 v){ vec3 t,b; frame3(n,t,b); if(rnd()<mix(.35,1.,m.m)){ float a=m.r*m.r; vec3 V=normalize(vec3(a*dot(v,t),a*dot(v,b),dot(v,n))); vec3 T1=V.z<.9999?normalize(cross(vec3(0,0,1),V)):vec3(1,0,0),T2=cross(V,T1); vec2 u=rnd2(); float r=sqrt(u.x),p=2.*PI*u.y,t1=r*cos(p),t2=r*sin(p),s=.5*(1.+V.z); t2=(1.-s)*sqrt(1.-t1*t1)+s*t2; vec3 N=t1*T1+t2*T2+sqrt(max(0.,1.-t1*t1-t2*t2))*V; vec3 h=normalize(vec3(a*N.x,a*N.y,max(0.,N.z))); h=t*h.x+b*h.y+n*h.z; return reflect(-v,h); }
  vec2 u=rnd2(); float r=sqrt(u.x),p=2.*PI*u.y; return normalize(t*r*cos(p)+b*r*sin(p)+n*sqrt(max(0.,1.-u.x))); }
bool trace(vec3 o,vec3 d,out vec3 p,out vec3 n,out vec3 gn,out int id){ uvec4 f=uvec4(0u); vec3 bc=vec3(0.); float side=1.,t=0.; if(!bvhIntersectFirstHit(bvh,o,d,f,gn,bc,side,t)) return false; vec4 q=textureSampleBarycoord(nrm,bc,f.xyz); id=int(texelFetch1D(nrm,f.x).w+.5); n=normalize(q.xyz); gn=normalize(gn); if(dot(gn,d)>0.) gn=-gn; if(dot(n,gn)<0.) n=-n; if(dot(n,d)>-.001) n=gn; p=o+d*t; return true; }
bool blocked(vec3 o,vec3 d){ uvec4 f=uvec4(0u); vec3 n,b; float s,t; return bvhIntersectFirstHit(bvh,o,d,f,n,b,s,t); }
float h31(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
vec3 stone(vec3 p){ vec3 c=vec3(.020,.022,.023); for(int i=0;i<2;i++){ float s=i==0?34.:90.; vec3 q=p*s,b=floor(q); float w=1.,k=0.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 g=b+vec3(x,y,z); vec3 r=vec3(h31(g),h31(g+17.),h31(g+31.)); float d=length(g+r-q); if(d<w){ w=d; k=r.x; } } float m=smoothstep(.55,.2,w); c=mix(c,i==0?vec3(.028,.032,.033)*(.3+k*1.5):vec3(.22,.24,.235)*step(.86,k),m*(i==0?.8:step(.86,k)*.8)); } return c; }
vec3 lights(vec3 p,vec3 gn,vec3 n,vec3 v,Mat m){ vec3 L=vec3(0.),o=p+gn*.0006; float pb; vec3 t,b; vec2 u;
  frame3(keyDir,t,b); u=rnd2(); vec3 l=normalize(keyDir+(t*cos(u.y*6.2832)+b*sin(u.y*6.2832))*sqrt(u.x)*.045); float nl=dot(n,l); if(nl>0.&&dot(gn,l)>0.&&!blocked(o,l)) L+=keyE*nl*brdf(m,n,v,l,pb);
  nl=dot(n,rimDir); if(nl>0.&&dot(gn,rimDir)>0.&&!blocked(o,rimDir)) L+=rimE*nl*brdf(m,n,v,rimDir,pb);
  int i=min(int(rnd()*float(NB)),NB-1); u=rnd2()*2.-1.; l=normalize(boxC[i]+boxU[i]*u.x+boxV[i]*u.y); nl=dot(n,l); if(nl>0.&&dot(gn,l)>0.){ float ep; vec3 e=env(l,ep); vec3 f=brdf(m,n,v,l,pb); if(ep>0.&&!blocked(o,l)) L+=e*f*nl/ep*(ep*ep/(ep*ep+pb*pb)); } return L; }
void main(){ ivec2 px=ivec2(gl_FragCoord.xy); s0=uint(px.x)*1973u+uint(px.y)*9277u+uint(frame)*26699u; rnd(); rnd();
  vec2 q=(gl_FragCoord.xy+rnd2()-.5)/res*2.-1.; vec4 c=invProj*vec4(q,1.,1.); vec3 d=normalize(c.xyz/c.w); float ft=focus/-d.z; vec3 fp=d*ft; vec2 u=rnd2(); vec3 lo=vec3(vec2(cos(u.y*6.2832),sin(u.y*6.2832))*sqrt(u.x)*lens,0.);
  vec3 o=(camW*vec4(lo,1.)).xyz; d=normalize(mat3(camW)*(fp-lo)); vec3 L=vec3(0.),T=vec3(1.); float bp=0.,fr0=0.; bool wet=false;
  for(int i=0;i<5;i++){ vec3 p,n,gn; int id=0; Mat m; bool hit=trace(o,d,p,n,gn,id);
    if(!hit){ if(wet){ L+=min(T*streak(o,d,fr0),vec3(6.)); break; } if(d.y>=0.){ if(i==0){ L=texture2D(uBg,vUv).rgb; break; } float ep; vec3 e=env(d,ep); L+=min(T*e*(ep>0.?bp*bp/(bp*bp+ep*ep):1.),vec3(6.)); break; }
      p=o+d*((${FLOOR.toFixed(1)}-o.y)/d.y); n=gn=vec3(0,1,0);
      // epoxy floor: painted colour under a glossy coat, melting into the backdrop far from the machine
      float far=smoothstep(13.,23.,length(p.xz-vec2(0.,-.5))); if(rnd()<far){ L+=T*(i==0?texture2D(uBg,vUv).rgb:floorCol(p.xz,fr0)*hallLight(p,n)); break; }
      vec3 a=floorCol(p.xz,fr0),t,b; L+=T*a*hallLight(p,n); frame3(keyDir,t,b); vec2 k=rnd2(); vec3 l=normalize(keyDir+(t*cos(k.y*6.2832)+b*sin(k.y*6.2832))*sqrt(k.x)*.045); o=p+n*.0006; if(!blocked(o,l)) L+=T*a*keyE*pool(p)*l.y/PI;
      Mat w=Mat(vec3(1.),fr0,1.,.04); l=vec3(0.); for(int z=0;z<3&&l.y<=0.;z++) l=pick(w,n,-d); if(l.y<=0.) break; T*=fr(vec3(.04),dot(n,normalize(l-d))*-dot(d,normalize(l-d)))*1.0; wet=true; bp=1e6; d=l; continue; }
    else { wet=false; vec4 mc=mCol[id],mp=mPar[id]; L+=T*mc.rgb*mp.w; m=Mat(mc.rgb,max(mp.x,.05),mp.y,.04); if(mp.z>1.5){ vec3 b=(boardInv*vec4(p,1.)).xyz; if(abs(gn.y)>.5){ vec2 w=vec2(b.x/${BOARD_W.toFixed(4)}+.5,.5-(b.z-(${BOARD_CZ.toFixed(4)}))/${BOARD_D.toFixed(4)}); vec4 k=texture(over,w); vec3 kc=k.a>0.?k.rgb/k.a:vec3(0.); m.col=mix(m.col,min(kc,vec3(.92)),k.a); m.m*=1.-k.a; m.r=mix(m.r+.05*h31(vec3(floor(b.x*30.),floor(b.z*600.),1.)),.6,k.a); } } else if(mp.z>.5){ m.col=stone(p); m.r=.2; m.f0=.05; } }
    vec3 v=-d; vec3 dl=T*lights(p,gn,n,v,m); L+=i==0?dl:min(dl,vec3(4.));
    vec3 l=pick(m,n,v); if(dot(l,gn)<=0.) break; float pb; vec3 f=brdf(m,n,v,l,pb); if(pb<=0.) break; T*=f*dot(n,l)/pb; bp=pb; if(i>1){ float k=min(.95,max(T.x,max(T.y,T.z))); if(rnd()>k) break; T/=k; } o=p+gn*.0006; d=l; }
  if(any(isnan(L))||any(isinf(L))) L=vec3(0.); vec4 a=texelFetch(prev,px,0); gl_FragColor=vec4(a.rgb+L,a.a+1.); }`;
}

// what each pixel looks at (normal and distance), so the noise filter never smears across an edge
const guideMat = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide,
  vertexShader: 'varying vec3 vN; varying float vD;\n#include <common>\nvoid main(){\n#include <beginnormal_vertex>\n#include <defaultnormal_vertex>\nvN=normalize(transformedNormal);\n#include <begin_vertex>\n#include <project_vertex>\nvD=-mvPosition.z; }',
  fragmentShader: 'varying vec3 vN; varying float vD; void main(){ gl_FragColor=vec4(normalize(gl_FrontFacing?vN:-vN),vD); }' });
// edge-aware blur, run a few times with a growing step; it fades out as real samples arrive
const smoothFrag = `uniform sampler2D t, g; uniform vec2 px; uniform float stp, sig, first; varying vec2 vUv;
vec3 get(vec2 u){ vec4 a=texture2D(t,u); if(first>.5){ vec3 c=a.rgb/max(a.a,1.); return c/(1.+dot(c,vec3(.3,.6,.1))); } return a.rgb; }
void main(){ vec3 c0=get(vUv); vec4 g0=texture2D(g,vUv); vec3 m=vec3(0.); float mw=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 u=vUv+vec2(x,y)*px*stp; vec4 q=texture2D(g,u); float w=step(.9,dot(q.xyz,g0.xyz))*step(abs(q.w-g0.w),.02*g0.w)+1e-4; m+=get(u)*w; mw+=w; } m/=mw;
  vec3 s=vec3(0.); float sw=0.; float l=dot(m,vec3(.3,.6,.1)), k=sig*(l+.04);
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ vec2 u=vUv+vec2(x,y)*px*stp; vec3 c=get(u); vec4 q=texture2D(g,u);
    float w=exp(-float(x*x+y*y)*.35)*pow(max(dot(q.xyz,g0.xyz),0.),48.)*exp(-abs(q.w-g0.w)/(.004*g0.w*stp+.01))*exp(-dot(c-m,c-m)/(k*k))+(x==0&&y==0?1e-3:0.); s+=c*w; sw+=w; }
  gl_FragColor=vec4(s/sw,1.); }`;

export class Tracer {
  constructor() { this.on = false; this.max = 500; this.quad = new FullScreenQuad(); }
  async start(stage) {
    this.stage = stage; const gl = stage.gl; if (!gl.capabilities.isWebGL2 || !gl.getContext().getExtension('EXT_color_buffer_float')) throw new Error('float targets missing');
    this.collect(stage); this.overlay(stage);
    const M = stage.M, names = this.names, cols = names.map((n) => { const c = M[n].color; return new THREE.Vector4(c.r, c.g, c.b, 1); }), par = names.map((n) => new THREE.Vector4(M[n].roughness * (ROUGH[n] ?? 1), M[n].metalness, n === 'granite' ? 1 : n === 'copper' ? 2 : 0, n.startsWith('sig') ? M[n].emissiveIntensity * 2.8 : 0));
    if (!this.mat) {
      const B = stage.boxes, C = (a) => new THREE.Vector3(...a);
      this.mat = new THREE.ShaderMaterial({ vertexShader: quadVert, fragmentShader: frag(B, names.length, stage.scene.environmentIntensity), depthTest: false, depthWrite: false, toneMapped: false, uniforms: Object.fromEntries(Object.entries({
        bvh: new MeshBVHUniformStruct(), nrm: null, prev: null, over: null, invProj: new THREE.Matrix4(), camW: new THREE.Matrix4(), res: new THREE.Vector2(), frame: 0, lens: 0, focus: 10, mCol: cols, mPar: par,
        boxC: B.map((b) => C(b.c)), boxU: B.map((b) => C(b.u)), boxV: B.map((b) => C(b.v)), boxE: B.map((b) => C(b.e)), boardInv: new THREE.Matrix4(),
        keyDir: stage.key.position.clone().sub(stage.key.target.position).normalize(), keyE: C([stage.key.color.r, stage.key.color.g, stage.key.color.b]).multiplyScalar(stage.key.intensity),
        rimDir: stage.rim.position.clone().normalize(), rimE: C([stage.rim.color.r, stage.rim.color.g, stage.rim.color.b]).multiplyScalar(stage.rim.intensity),
      }).map(([k, value]) => [k, { value }])) }); Object.assign(this.mat.uniforms, U);
      this.show = new THREE.ShaderMaterial({ vertexShader: quadVert, depthTest: false, depthWrite: false, uniforms: { t: { value: null }, s: { value: null }, k: { value: 0 } }, fragmentShader: `uniform sampler2D t, s; uniform float k; varying vec2 vUv; void main(){ vec4 a=texture2D(t,vUv); vec3 c=a.rgb/max(a.a,1.); if(k<1.){ vec3 q=texture2D(s,vUv).rgb; q/=max(1.-dot(q,vec3(.3,.6,.1)),.02); c=mix(q,c,k); } float l=dot(c,vec3(.25,.65,.1)); c=mix(c,c*mix(vec3(.86,1.,1.12),vec3(1.05,1.,.93),smoothstep(.02,.5,l)),.7); vec2 d=vUv-.5; c*=1.-.55*smoothstep(.08,.6,dot(d,d)*1.5); gl_FragColor=vec4(c,1.); #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`.replace('gl_FragColor=vec4(c,1.); #', 'gl_FragColor=vec4(c,1.);\n#') });
    }
    this.mat.uniforms.mPar.value = par; const u = this.mat.uniforms, cam = stage.cam, size = gl.getDrawingBufferSize(new THREE.Vector2()), w = size.x, h = size.y;
    u.bvh.value.updateFrom(this.bvh); u.nrm.value = this.nrm; u.over.value = this.ovr.texture; u.invProj.value.copy(cam.projectionMatrixInverse); u.camW.value.copy(cam.matrixWorld); u.res.value.set(w, h);
    stage.m.board.updateWorldMatrix(true, false); u.boardInv.value.copy(stage.m.board.matrixWorld).invert();
    u.focus.value = stage.dist; u.lens.value = u.focus.value * 0.0022;
    if (!this.rt || this.rt[0].width !== w || this.rt[0].height !== h) { this.rt?.forEach((r) => r.dispose()); this.rt = [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false })); this.guide?.dispose(); this.guide = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.sm?.forEach((r) => r.dispose()); this.sm = [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false })); }
    this.smooth ??= new THREE.ShaderMaterial({ vertexShader: quadVert, fragmentShader: smoothFrag, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, g: { value: null }, px: { value: new THREE.Vector2() }, stp: { value: 1 }, sig: { value: 1 }, first: { value: 1 } } });
    { const sc = stage.scene, bg = sc.background, sh = gl.shadowMap.autoUpdate, du = stage.dust.mesh; sc.background = null; du.visible = false; sc.overrideMaterial = this.gm ??= guideMat(); gl.shadowMap.autoUpdate = false; gl.setRenderTarget(this.guide); gl.setClearColor(0, 0); gl.clear(); gl.render(sc, cam); gl.setRenderTarget(null); sc.overrideMaterial = null; sc.background = bg; du.visible = true; gl.shadowMap.autoUpdate = sh; }
    for (const r of this.rt) { gl.setRenderTarget(r); gl.setClearColor(0, 0); gl.clear(); } gl.setRenderTarget(null);
    this.n = 0; this.tile = 0; this.div = 4; this.per = 1; this.max = 500; this.seen = 0; this.on = true;
    this.quad.material = this.mat; await gl.compileAsync?.(new THREE.Scene().add(new THREE.Mesh(this.quad._mesh?.geometry ?? new THREE.PlaneGeometry(2, 2), this.mat)), cam);
    this.t = this.t0 = performance.now();
  }
  collect(stage) {
    stage.scene.updateMatrixWorld(true); const pos = [], nor = [], names = (this.names = Object.keys(stage.M)), v = new THREE.Vector3(), I = new THREE.Matrix4(), W = new THREE.Matrix4(), Nm = new THREE.Matrix3();
    stage.m.root.traverseVisible((o) => {
      if (!o.isMesh) return; const mats = Array.isArray(o.material) ? o.material : [o.material]; if (names.indexOf(mats[0].name) < 0) return;
      const g = o.geometry, P = g.attributes.position, Q = g.attributes.normal, ix = g.index, cnt = ix ? ix.count : P.count, inst = o.isInstancedMesh ? o.count : 1;
      for (let k = 0; k < inst; k++) {
        W.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(k, I); W.multiply(I); } Nm.getNormalMatrix(W);
        const groups = mats.length > 1 ? g.groups : [{ start: 0, count: cnt, materialIndex: 0 }];
        for (const gr of groups) { const id = names.indexOf(mats[gr.materialIndex].name); for (let i = gr.start; i < gr.start + gr.count; i++) { const a = ix ? ix.getX(i) : i; v.fromBufferAttribute(P, a).applyMatrix4(W); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(Q, a).applyMatrix3(Nm).normalize(); nor.push(v.x, v.y, v.z, id); } }
      }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); const at = new THREE.BufferAttribute(new Float32Array(nor), 4);
    this.bvh = new MeshBVH(g, { strategy: SAH, maxLeafSize: 3, indirect: false }); this.nrm?.dispose(); this.nrm = new FloatVertexAttributeTexture(); this.nrm.updateFrom(at); this.tris = pos.length / 9;
  }
  overlay(stage) { // route, rings and numbers drawn flat for the copper
    const m = stage.m, gl = stage.gl, sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-BOARD_W / 2, BOARD_W / 2, BOARD_D / 2, -BOARD_D / 2, 0.01, 2); cam.position.set(0, TOP + 1, BOARD_CZ); cam.rotation.x = -Math.PI / 2;
    this.ovr ??= new THREE.WebGLRenderTarget(1750, 1950, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, type: THREE.HalfFloatType, anisotropy: 8 });
    const keep = m.marks.material; m.marks.material = this.flat ??= new THREE.MeshBasicMaterial({ map: keep.map, transparent: true, depthWrite: false, toneMapped: false });
    const items = [m.marks, m.rings, m.holes, stage.route.mesh, stage.pher.mesh], par = items.map((i) => i.parent), par0 = items.map((i) => i.visible); sc.add(...items);
    gl.setRenderTarget(this.ovr); gl.setClearColor(0, 0); gl.clear(); gl.render(sc, cam); gl.setRenderTarget(null);
    items.forEach((i, k) => { par[k].add(i); i.visible = par0[k]; }); m.marks.material = keep;
  }
  step() {
    if (!this.on) return 0; const gl = this.stage.gl, now = performance.now(), dt = now - this.t; this.t = now;
    if (dt < 70 && this.per < this.div * this.div * 3) this.per++; else if (dt > 160 && this.per > 1) this.per = Math.max(1, this.per >> 1);
    if (this.n < this.max) {
      const u = this.mat.uniforms, w = this.rt[0].width, h = this.rt[0].height, d = this.div, auto = gl.autoClear; gl.autoClear = false;
      for (let k = 0; k < this.per; k++) {
        const [a, b] = this.rt, x = this.tile % d, y = (this.tile / d) | 0; u.prev.value = a.texture; u.frame.value = this.n; const x0 = Math.floor((x * w) / d), y0 = Math.floor((y * h) / d);
        b.scissorTest = true; b.scissor.set(x0, y0, Math.floor(((x + 1) * w) / d) - x0, Math.floor(((y + 1) * h) / d) - y0); gl.setRenderTarget(b); this.quad.material = this.mat; this.quad.render(gl);
        if (++this.tile === d * d) { this.tile = 0; this.n++; this.rt.reverse(); if (this.n >= this.max) break; }
      }
      gl.setRenderTarget(null); gl.autoClear = auto;
    }
    if (this.n >= 6 && this.max === 500) this.max = Math.round(Math.min(499, Math.max(96, (75000 * this.n) / (now - this.t0)))); // about 75 s on slower graphics chips
    if (this.n > 0 && this.n !== this.seen) {
      this.seen = this.n; const s = this.smooth.uniforms, k = (this.show.uniforms.k.value = Math.min(1, this.n / 400));
      if (k < 1) { s.g.value = this.guide.texture; s.px.value.set(1 / this.guide.width, 1 / this.guide.height); s.t.value = this.rt[0].texture; s.first.value = 1;
        for (let i = 0; i < 4; i++) { s.stp.value = 1 << i; s.sig.value = Math.max(0.12, 2.6 / Math.sqrt(this.n)) / (1 + i * 0.6); gl.setRenderTarget(this.sm[0]); this.quad.material = this.smooth; this.quad.render(gl); this.sm.reverse(); s.t.value = this.sm[1].texture; s.first.value = 0; }
        gl.setRenderTarget(null); this.show.uniforms.s.value = this.sm[1].texture; }
    }
    if (this.n > 0) { this.show.uniforms.t.value = this.rt[0].texture; this.quad.material = this.show; this.quad.render(gl); }
    return this.n;
  }
  stop() { this.on = false; }
}
