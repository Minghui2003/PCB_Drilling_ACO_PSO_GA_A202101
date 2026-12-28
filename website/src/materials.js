import * as THREE from 'three';
import { GLSL, U } from './hall.js';

// contact-hardening shadows: the blur grows with the distance between caster and receiver
const PCSS = /* glsl */`
#ifndef PCSS_FN
#define PCSS_FN
float pcssNoise( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
vec2 pcssDisk( int i, float n, float phi ) { float r = sqrt( ( float( i ) + 0.5 ) / n ), a = float( i ) * 2.399963 + phi; return vec2( cos( a ), sin( a ) ) * r; }
#ifdef LITE
#define PB 4
#define PF 7
#else
#define PB 10
#define PF 20
#endif
float pcss( sampler2D map, vec4 c, float softness ) {
  float phi = pcssNoise( gl_FragCoord.xy ) * 6.2831853, z = 0.0, n = 0.0;
  for ( int i = 0; i < PB; i ++ ) {
    float d = textureLod( map, c.xy + pcssDisk( i, float( PB ), phi ) * softness * 0.12, 0.0 ).r;
    if ( d < c.z ) { z += d; n += 1.0; }
  }
  if ( n < 0.5 ) return 1.0;
  if ( n > float( PB ) - 0.5 && ( c.z - z / n ) * softness < 0.002 ) return 0.0;
  float r = clamp( ( c.z - z / n ) * softness, 0.0004, softness * 0.12 ), s = 0.0;
  for ( int i = 0; i < PF; i ++ ) s += step( c.z, textureLod( map, c.xy + pcssDisk( i, float( PF ), phi ) * r, 0.0 ).r );
  return s / float( PF );
}
#endif
`;
const key = 'shadowmap_pars_fragment', src = THREE.ShaderChunk[key];
const patched = src
  .replace('#ifdef USE_SHADOWMAP', `#ifdef USE_SHADOWMAP\n${PCSS}`)
  .replace(/float depth = textureLod\( shadowMap, shadowCoord\.xy, 0\.0 \)\.r;[\s\S]*?#endif/, 'shadow = pcss( shadowMap, shadowCoord, shadowRadius );');
export const PCSS_OK = patched.includes('shadow = pcss(');
if (PCSS_OK) THREE.ShaderChunk[key] = patched;

const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function granite() {
  return canvasTex(1024, 1024, (g, w, h) => {
    const r = rnd(7);
    g.fillStyle = '#26282a'; g.fillRect(0, 0, w, h);
    const tones = ['#3a3d3e', '#141516', '#505455', '#2e3132', '#6f7877', '#a7afab'];
    for (let i = 0; i < 26000; i++) {
      const k = r(), c = k < 0.3 ? 0 : k < 0.6 ? 1 : k < 0.78 ? 2 : k < 0.93 ? 3 : k < 0.985 ? 4 : 5;
      g.fillStyle = tones[c]; g.globalAlpha = 0.35 + r() * 0.5;
      const s = c > 3 ? 0.8 + r() * 1.8 : 1.5 + r() * 5;
      g.beginPath(); g.ellipse(r() * w, r() * h, s, s * (0.4 + r() * 0.6), r() * 3.1, 0, 7); g.fill();
    }
  });
}
// grey level goes into roughness (G) and metalness stays from the material
function brushed(seed, base, spread, smudge) {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rnd(seed), lv = (v) => `rgb(255,${v | 0},255)`;
    g.fillStyle = lv(base); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      g.globalAlpha = 0.18; g.fillStyle = lv(base + (r() - 0.5) * spread);
      g.fillRect(r() * w - 60, r() * h, 60 + r() * 420, 0.6 + r() * 1.2);
    }
    for (let i = 0; i < smudge; i++) {
      const x = r() * w, y = r() * h, s = 20 + r() * 70, q = g.createRadialGradient(x, y, 0, x, y, s);
      q.addColorStop(0, lv(base + 45)); q.addColorStop(1, `rgba(255,${base},255,0)`);
      g.globalAlpha = 0.25; g.fillStyle = q; g.fillRect(x - s, y - s, 2 * s, 2 * s);
    }
  }, false);
}
function grain(seed, amp) {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rnd(seed), im = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { const v = 128 + (r() - 0.5) * amp; im.data.set([v, v, v, 255], i * 4); }
    g.putImageData(im, 0, 0);
  }, false);
}

export function makeMaterials(gl) {
  const S = (o) => new THREE.MeshStandardMaterial(o), P = (o) => new THREE.MeshPhysicalMaterial(o);
  const gt = granite(), alu = brushed(3, 95, 70, 5), cop = brushed(11, 92, 46, 14), bump = grain(5, 120);
  gt.repeat.set(0.32, 0.32); bump.repeat.set(3, 3); cop.repeat.set(0.7, 0.7);
  const m = {
    granite: P({ map: gt, color: 0xffffff, roughness: 0.3, metalness: 0, clearcoat: 0.45, clearcoatRoughness: 0.08 }),
    alu: S({ color: 0xc9cfcd, roughness: 0.75, roughnessMap: alu, metalness: 1 }),
    aluDark: S({ color: 0x3d4042, roughness: 0.95, roughnessMap: alu, metalness: 0.85 }),
    steel: S({ color: 0xdfe3e2, roughness: 0.16, metalness: 1 }),
    rail: S({ color: 0xb6bcbb, roughness: 0.24, metalness: 1 }),
    nickel: S({ color: 0xc7c1b2, roughness: 0.3, metalness: 1 }),
    tape: S({ color: 0xd9b45e, roughness: 0.25, metalness: 1 }),
    cover: P({ color: 0xe4ddd2, roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3, bumpMap: bump, bumpScale: 0.06 }),
    frame: P({ color: 0x57534f, roughness: 0.4, metalness: 0.85, clearcoat: 0.3, clearcoatRoughness: 0.35, bumpMap: bump, bumpScale: 0.12 }),
    rubber: S({ color: 0x141616, roughness: 0.82, metalness: 0 }),
    plastic: S({ color: 0x1d2021, roughness: 0.46, metalness: 0 }),
    phenolic: S({ color: 0x9a6a3d, roughness: 0.62, metalness: 0 }),
    fr4: S({ color: 0xb9b266, roughness: 0.5, metalness: 0 }),
    copper: S({ color: 0xffb28a, roughness: 0.95, roughnessMap: cop, metalness: 1 }),
    copperRack: S({ color: 0xffb48c, roughness: 0.46, metalness: 1 }),
    hose: S({ color: 0x3b3f48, roughness: 0.55, metalness: 0 }),
    tube: P({ color: 0xb8683f, roughness: 0.28, metalness: 0.4, clearcoat: 0.5 }),
    carbide: S({ color: 0x8b9193, roughness: 0.28, metalness: 1 }),
    red: S({ color: 0xb03a2a, roughness: 0.4 }), blue: S({ color: 0x2563a8, roughness: 0.4 }), yellow: S({ color: 0xd9a520, roughness: 0.4 }), white: S({ color: 0xd4d9d5, roughness: 0.4 }),
    ...Object.fromEntries([['sigR', 0xff2a12], ['sigA', 0xff9a1f], ['sigG', 0x35ff9a]].map(([k, c]) => [k, S({ color: new THREE.Color(c).multiplyScalar(0.35), emissive: c, emissiveIntensity: 0, roughness: 0.25 })])),
    ic: S({ color: 0x17181a, roughness: 0.62, metalness: 0, bumpMap: bump, bumpScale: 0.25 }), tin: S({ color: 0xd3d5d4, roughness: 0.32, metalness: 1 }), gold: S({ color: 0xf0c06a, roughness: 0.24, metalness: 1 }), crown: S({ color: 0xffc558, roughness: 0.13, metalness: 1, envMapIntensity: 1.5 }), tan: S({ color: 0x9c7a52, roughness: 0.55 }), led: S({ color: 0xfff2d8, emissive: 0xffb469, emissiveIntensity: 1.6, roughness: 0.3 }),
    floor: S({ color: 0x0d0e10, roughness: 0.24, metalness: 0 }),
  };
  for (const [k, v] of Object.entries(m)) { v.name = k; if (v.map) v.map.anisotropy = gl.capabilities.getMaxAnisotropy(); }
  return m;
}

// adds a planar reflection to a material. Where the mirror image is empty the studio light map stays.
export function addMirror(mat, u) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uMirror = u.tex; s.uniforms.uMirrorM = u.matrix; s.uniforms.uMirrorK = u.k;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uMirrorM; varying vec4 vMir;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMir = uMirrorM * modelMatrix * vec4( transformed, 1.0 );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMirror; uniform float uMirrorK; varying vec4 vMir;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        if ( uMirrorK > 0.0 && vMir.w > 0.0 ) {
          vec2 q = vMir.xy / vMir.w;
          float l = roughnessFactor * ${u.blur.toFixed(1)};
          vec4 r = textureLod( uMirror, q, l ) * 0.4 + ( textureLod( uMirror, q + vec2( .004, .002 ) * l, l ) + textureLod( uMirror, q - vec2( .004, .002 ) * l, l ) + textureLod( uMirror, q + vec2( -.002, .004 ) * l, l ) + textureLod( uMirror, q + vec2( .002, -.004 ) * l, l ) ) * 0.15;
          vec2 e = smoothstep( vec2( 0.0 ), vec2( 0.04 ), q ) * smoothstep( vec2( 0.0 ), vec2( 0.04 ), 1.0 - q );
          float f = uMirrorK * ${u.gain.toFixed(2)} * e.x * e.y, a = clamp( r.a, 0.0, 1.0 ) * f;
          radiance = radiance * ( 1.0 - a ) + r.rgb * f;
        }`);
  };
  mat.customProgramCacheKey = () => 'mirror' + u.blur;
}

// the floor under the machine: same epoxy and lamp streaks as the hall, plus real shadows, and it melts into the backdrop at its edge
export function hallFloor(mat, u) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uMirror: u.tex, uMirrorM: u.matrix, uMirrorK: u.k });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uMirrorM; varying vec4 vMir; varying vec3 vWp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wq = modelMatrix * vec4( transformed, 1.0 ); vWp = wq.xyz; vMir = uMirrorM * wq;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uMirror, uBg; uniform vec2 uRes; uniform float uMirrorK; varying vec4 vMir; varying vec3 vWp; float gRough; vec3 gAlb;\n${GLSL}`)
      .replace('#include <color_fragment>', 'gAlb = floorCol( vWp.xz, gRough ); diffuseColor.rgb = gAlb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n{ float pk = pool( vWp ); reflectedLight.directDiffuse *= pk; reflectedLight.directSpecular *= pk; }')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        irradiance = vec3( 0.0 );
        { vec3 vv = normalize( cameraPosition - vWp ); radiance = streak( vWp, reflect( -vv, vec3( 0., 1., 0. ) ), gRough );
          if ( uMirrorK > 0.0 && vMir.w > 0.0 ) { vec2 q = vMir.xy / vMir.w; float l = gRough * 11.;
            vec4 r = textureLod( uMirror, q, l ) * 0.4 + ( textureLod( uMirror, q + vec2( .004, .002 ) * l, l ) + textureLod( uMirror, q - vec2( .004, .002 ) * l, l ) + textureLod( uMirror, q + vec2( -.002, .004 ) * l, l ) + textureLod( uMirror, q + vec2( .002, -.004 ) * l, l ) ) * 0.15;
            vec2 e = smoothstep( vec2( 0.0 ), vec2( 0.04 ), q ) * smoothstep( vec2( 0.0 ), vec2( 0.04 ), 1.0 - q ); float a = clamp( r.a, 0.0, 1.0 ) * e.x * e.y; radiance = radiance * ( 1.0 - a ) + r.rgb * e.x * e.y * 1.6; } }`)
      .replace('#include <opaque_fragment>', `outgoingLight += gAlb * hallLight( vWp, vec3( 0., 1., 0. ) );
        outgoingLight = mix( outgoingLight, texture2D( uBg, gl_FragCoord.xy / uRes ).rgb, smoothstep( 13., 23., length( vWp.xz - vec2( 0., -.5 ) ) ) );\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'hallfloor';
}
export { canvasTex };
