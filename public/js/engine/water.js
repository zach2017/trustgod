// ─────────────────────────────────────────────────────────────────────────────
// WATER & SKY SHADERS — photorealistic animated water with sky reflections,
// sun glitter and real caustic textures, plus a cross-fading 360° sky dome.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from "../lib/three.js";
import { getSurface } from "./textures.js";

// ── 360° Cross-Fading Equirectangular Sky Dome ──────────────────────────────
const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const SKY_FRAG = /* glsl */ `
  uniform sampler2D skyA;
  uniform sampler2D skyB;
  uniform float skyMix;
  uniform float skyRot;
  uniform float horizonA;
  uniform float horizonB;
  uniform float exposure;
  uniform float hasTexA;
  uniform float hasTexB;
  uniform vec3 top;
  uniform vec3 mid;
  uniform vec3 bot;
  uniform vec3 tint;
  varying vec3 vDir;

  const float PI = 3.14159265359;

  // Mirrored horizontal wrap guarantees zero visible seam across 360°, while
  // mapping each panorama's exact horizon line right onto elevation 0°.
  vec2 dirToSkyUV(vec3 d, float rot, float horizonY) {
    float lon = atan(d.z, d.x) + rot;
    // Map -PI..+PI onto 0..2 with MirroredRepeatWrapping → seamless 360° wrap
    // with the panorama center aligned due north (-z, lon = -PI/2).
    float u = (lon + PI * 0.5) / PI + 0.5;
    float lat = asin(clamp(d.y, -1.0, 1.0));
    float v = lat >= 0.0
      ? mix(horizonY, 0.992, pow(clamp(lat / (PI * 0.48), 0.0, 1.0), 0.88))
      : mix(horizonY, 0.008, clamp(-lat / (PI * 0.36), 0.0, 1.0));
    return vec2(u, v);
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 grad = h > 0.0
      ? mix(mid, top, smoothstep(0.0, 0.55, h))
      : mix(mid, bot, smoothstep(0.0, 0.28, -h));

    vec2 uvA = dirToSkyUV(d, skyRot, horizonA);
    vec2 uvB = dirToSkyUV(d, skyRot, horizonB);
    vec3 texA = hasTexA > 0.5 ? texture2D(skyA, uvA).rgb : grad;
    vec3 texB = hasTexB > 0.5 ? texture2D(skyB, uvB).rgb : grad;
    vec3 pano = mix(texA, texB, skyMix);

    // Blend gently with the atmosphere tint so dramatic mood shifts read clearly
    // while keeping every real cloud, god-ray, starfield and distant valley crisp.
    vec3 col = pano * mix(vec3(1.0), tint, 0.24) * exposure;
    // Soft horizon mist harmonizes distant fog with the panoramic sky.
    float horizonMist = exp(-abs(h) * 18.0) * 0.22;
    col = mix(col, mid, horizonMist);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function createSkyDome() {
  const mat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      skyA: { value: null },
      skyB: { value: null },
      skyMix: { value: 0 },
      skyRot: { value: 0 },
      horizonA: { value: 0.5 },
      horizonB: { value: 0.5 },
      exposure: { value: 1.0 },
      hasTexA: { value: 0 },
      hasTexB: { value: 0 },
      top: { value: new THREE.Color(0x04050c) },
      mid: { value: new THREE.Color(0x0c1124) },
      bot: { value: new THREE.Color(0x020308) },
      tint: { value: new THREE.Color(0xffffff) },
    },
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(480, 48, 32), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

// ── Realistic Reflective Ocean Water ────────────────────────────────────────
const WATER_VERT = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    // Subtle rolling swells on the open deep.
    float w1 = sin(wp.x * 0.08 + uTime * 0.85) * cos(wp.z * 0.07 + uTime * 0.65) * 0.18;
    float w2 = sin((wp.x - wp.z) * 0.14 - uTime * 1.1) * 0.08;
    wp.y += w1 + w2;
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const WATER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uWaterTex;
  uniform sampler2D uSkyA;
  uniform sampler2D uSkyB;
  uniform float uSkyMix;
  uniform float uHasSkyA;
  uniform float uHasSkyB;
  uniform float uHorizonA;
  uniform float uHorizonB;
  uniform vec3 uDeepColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uSunIntensity;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyTop;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  const float PI = 3.14159265359;

  vec2 dirToSkyUV(vec3 d, float horizonY) {
    float lon = atan(d.z, d.x);
    float u = (lon + PI * 0.5) / PI + 0.5;
    float lat = asin(clamp(d.y, -1.0, 1.0));
    float v = mix(horizonY, 0.992, pow(clamp(max(0.0, lat) / (PI * 0.48), 0.0, 1.0), 0.88));
    return vec2(u, v);
  }

  void main() {
    vec2 p = vWorldPos.xz;
    vec2 uv1 = p * 0.042 + vec2(uTime * 0.018, uTime * 0.012);
    vec2 uv2 = p * 0.071 - vec2(uTime * 0.015, -uTime * 0.021);

    vec3 t1 = texture2D(uWaterTex, uv1).rgb;
    vec3 t2 = texture2D(uWaterTex, uv2).rgb;
    vec3 texBlend = (t1 + t2) * 0.5;

    // Perturb water normal from dual scrolling ripple layers + analytic waves.
    float h1 = dot(t1, vec3(0.3, 0.5, 0.2));
    float h2 = dot(t2, vec3(0.3, 0.5, 0.2));
    float waveX = cos(p.x * 0.08 + uTime * 0.85) * 0.06 + (h1 - h2) * 0.22;
    float waveZ = sin(p.y * 0.07 + uTime * 0.65) * 0.06 + (t1.b - t2.r) * 0.22;
    vec3 N = normalize(vec3(waveX, 1.0, waveZ));

    vec3 V = normalize(cameraPosition - vWorldPos);
    float NoV = max(dot(N, V), 0.001);
    float fresnel = pow(1.0 - NoV, 3.6);
    fresnel = clamp(0.06 + fresnel * 0.88, 0.0, 0.94);

    // Sample the real panoramic sky along the reflected ray.
    vec3 R = reflect(-V, N);
    R.y = abs(R.y) * 0.85 + 0.04;
    vec3 Rn = normalize(R);
    vec3 skyFallback = mix(uSkyMid, uSkyTop, clamp(Rn.y * 1.4, 0.0, 1.0));
    vec3 refA = uHasSkyA > 0.5 ? texture2D(uSkyA, dirToSkyUV(Rn, uHorizonA)).rgb : skyFallback;
    vec3 refB = uHasSkyB > 0.5 ? texture2D(uSkyB, dirToSkyUV(Rn, uHorizonB)).rgb : skyFallback;
    vec3 skyRef = mix(refA, refB, uSkyMix);

    // Subtle sunlit caustics in the deep water body.
    float caustic = smoothstep(0.42, 0.85, (h1 * h2) * 2.2);
    vec3 waterBody = mix(uDeepColor * 0.72, uDeepColor * 1.25 + texBlend * 0.18, 0.55);
    waterBody += uSunColor * caustic * 0.14 * clamp(uSunIntensity, 0.0, 1.5);

    vec3 col = mix(waterBody, skyRef * 1.05, fresnel);

    // Sun specular sparkle across wave crests.
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);
    float specWide = pow(max(dot(N, H), 0.0), 42.0) * 0.28;
    float specTight = pow(max(dot(N, H), 0.0), 260.0) * 1.65;
    col += uSunColor * (specWide + specTight) * clamp(uSunIntensity, 0.0, 1.6);

    // Seamless fog integration into the horizon.
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = smoothstep(uFogNear, uFogFar * 1.35, dist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function createOceanWater(y) {
  const surf = getSurface("water");
  const geo = new THREE.CircleGeometry(470, 72, 0, Math.PI * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uWaterTex: { value: surf.map },
      uSkyA: { value: null },
      uSkyB: { value: null },
      uSkyMix: { value: 0 },
      uHasSkyA: { value: 0 },
      uHasSkyB: { value: 0 },
      uHorizonA: { value: 0.5 },
      uHorizonB: { value: 0.5 },
      uDeepColor: { value: new THREE.Color(0x1e4d7a) },
      uSunColor: { value: new THREE.Color(0xfff0cc) },
      uSunDir: { value: new THREE.Vector3(-0.38, 0.62, 0.55).normalize() },
      uSunIntensity: { value: 1.0 },
      uFogColor: { value: new THREE.Color(0x080c19) },
      uFogNear: { value: 20 },
      uFogFar: { value: 180 },
      uSkyMid: { value: new THREE.Color(0x0c1124) },
      uSkyTop: { value: new THREE.Color(0x04050c) },
    },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y;
  return mesh;
}

// ── Sparkling Flowing River / Pond / Waterfall Material ─────────────────────
const STREAM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const STREAM_FRAG = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uWaterTex;
  uniform vec3 uColor;
  uniform vec2 uFlow;
  uniform float uAlpha;
  uniform float uFoamEdge;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;

  void main() {
    vec2 uv1 = vUv * vec2(2.0, 5.0) + uFlow * uTime;
    vec2 uv2 = vUv * vec2(3.2, 7.0) + uFlow * uTime * 1.35 + vec2(0.37, 0.19);
    vec3 t1 = texture2D(uWaterTex, uv1).rgb;
    vec3 t2 = texture2D(uWaterTex, uv2).rgb;
    float shimmer = smoothstep(0.45, 0.92, (t1.g + t2.b) * 0.62);

    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(normalize(vNormal), V), 0.0), 2.5);
    vec3 col = mix(uColor * 0.85, uColor * 1.35 + vec3(0.28, 0.34, 0.36), shimmer * 0.65);
    col += vec3(0.95, 0.97, 1.0) * fresnel * 0.32;

    if (uFoamEdge > 0.5) {
      float edge = smoothstep(0.34, 0.5, abs(vUv.x - 0.5));
      float foam = edge * (0.45 + 0.55 * shimmer);
      col = mix(col, vec3(0.94, 0.98, 1.0), foam * 0.65);
    }

    gl_FragColor = vec4(col, uAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function createStreamMaterial(opts = {}) {
  const surf = getSurface("water");
  const m = new THREE.ShaderMaterial({
    vertexShader: STREAM_VERT,
    fragmentShader: STREAM_FRAG,
    transparent: true,
    depthWrite: false,
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uWaterTex: { value: surf.map },
      uColor: { value: new THREE.Color(opts.color ?? 0x4db8e8) },
      uFlow: { value: new THREE.Vector2(opts.flowX ?? 0, opts.flowY ?? -0.45) },
      uAlpha: { value: opts.alpha ?? 0.84 },
      uFoamEdge: { value: opts.foam ? 1 : 0 },
    },
  });
  m.userData.own = true;
  return m;
}
