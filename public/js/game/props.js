// ─────────────────────────────────────────────────────────────────────────────
// PROPS — realistic PBR-textured and organically sculpted 3D world elements.
//
// Uses real photographic surface textures + Sobel-derived normal maps from
// engine/textures.js (grass, soil, cliff rock, bark, golden bark, foliage,
// travertine stone, water) alongside smooth organic geometry and soft shadows.
//
// Geometries and materials are shared and reused. Pass { own: true } to
// mat() when a material will be animated (faded, recoloured) so that it
// does not change every other object that uses the same colour.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from "../lib/three.js";
import { makeGlow } from "../engine/labels.js";
import { getSurface } from "../engine/textures.js";
import { createStreamMaterial } from "../engine/water.js";

const geos = new Map();
const cached = (key, make) => { let g = geos.get(key); if (!g) geos.set(key, (g = make())); return g; };

/** Shared unit-sized geometries. Scale the mesh to size it. */
export const G = {
  box: () => cached("box", () => new THREE.BoxGeometry(1, 1, 1)),
  cyl: (seg = 12, top = 1, bottom = 1) => cached(`cyl${seg}_${top}_${bottom}`, () => new THREE.CylinderGeometry(top, bottom, 1, seg)),
  cone: (seg = 8) => cached("cone" + seg, () => new THREE.ConeGeometry(1, 1, seg)),
  ico: (detail = 1) => cached("ico" + detail, () => new THREE.IcosahedronGeometry(1, detail)),
  sphere: (w = 18, h = 12) => cached(`sph${w}_${h}`, () => new THREE.SphereGeometry(1, w, h)),
  disc: (seg = 36) => cached("disc" + seg, () => new THREE.CircleGeometry(1, seg).rotateX(-Math.PI / 2)),
  ring: (inner = 0.8, seg = 40) => cached(`ring${inner}_${seg}`, () => new THREE.RingGeometry(inner, 1, seg).rotateX(-Math.PI / 2)),
  torus: (tube = 0.08, seg = 36) => cached(`tor${tube}_${seg}`, () => new THREE.TorusGeometry(1, tube, 12, seg)),
  capsule: () => cached("capsule", () => new THREE.CapsuleGeometry(0.4, 0.9, 8, 16)),
  /** Soft curved wing for birds (doves, eagles). */
  wing: () => cached("wing_curved", () => {
    const g = new THREE.BufferGeometry();
    // Two-segment cambered swept wing with gentle arch
    const verts = new Float32Array([
      // Inner wing
      0.0, 0.0, -0.18,   0.0, 0.0, 0.22,    0.42, 0.08, -0.08,
      0.0, 0.0, 0.22,    0.42, 0.04, 0.14,  0.42, 0.08, -0.08,
      // Outer swept tip
      0.42, 0.08, -0.08, 0.42, 0.04, 0.14,  0.92, -0.02, 0.08,
    ]);
    g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    g.computeVertexNormals();
    return g;
  }),
  /** Graceful draped robe silhouette for human figures. */
  robe: () => cached("robe_lathe", () => {
    const pts = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.46, 0.0),
      new THREE.Vector2(0.41, 0.28),
      new THREE.Vector2(0.32, 0.65),
      new THREE.Vector2(0.24, 0.92),
      new THREE.Vector2(0.31, 1.24),
      new THREE.Vector2(0.27, 1.40),
      new THREE.Vector2(0.14, 1.46),
      new THREE.Vector2(0.01, 1.46),
    ];
    return new THREE.LatheGeometry(pts, 18);
  }),
  /** Arched fern frond blade. */
  frond: () => cached("fern_frond", () => {
    const geo = new THREE.PlaneGeometry(0.26, 1.0, 2, 6);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + 0.5; // 0 at base -> 1 at tip
      const taper = Math.sin(Math.pow(y, 0.72) * Math.PI);
      const arch = Math.sin(y * Math.PI * 0.85) * 0.22;
      p.setX(i, p.getX(i) * (0.25 + taper * 1.15));
      p.setY(i, y);
      p.setZ(i, arch - y * y * 0.45);
    }
    geo.computeVertexNormals();
    return geo;
  }),
  /** Soft tapering grass blade for instanced meadow carpets. */
  blade: () => cached("grass_blade", () => {
    const geo = new THREE.PlaneGeometry(0.11, 1.0, 1, 3);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + 0.5;
      p.setX(i, p.getX(i) * (1 - y * 0.85));
      p.setY(i, y);
      p.setZ(i, y * y * 0.16);
    }
    geo.computeVertexNormals();
    return geo;
  }),
};

const mats = new Map();
/**
 * Physically-based material (`MeshStandardMaterial`).
 * Pass `surface: "grass"|"soil"|"rock"|"bark"|"barkGold"|"foliage"|"stone"`
 * to bind a real photographic albedo texture + Sobel normal map.
 */
export function mat(color, o) {
  const opts = o || {};
  const build = () => {
    const { own, surface, repeat, normalScale, ...rest } = opts;
    const cfg = {
      color,
      roughness: rest.roughness ?? 0.82,
      metalness: rest.metalness ?? 0.04,
      flatShading: rest.flatShading ?? false,
      ...rest,
    };
    if (surface) {
      const s = getSurface(surface, repeat);
      cfg.map = s.map;
      cfg.normalMap = s.normalMap;
      const ns = normalScale ?? 0.85;
      cfg.normalScale = new THREE.Vector2(ns, ns);
      if (rest.roughness == null) cfg.roughness = s.roughness;
    }
    const m = new THREE.MeshStandardMaterial(cfg);
    if (own) m.userData.own = true;
    return m;
  };
  if (opts.own) return build();
  const key = "S" + color + (o ? JSON.stringify(o) : "");
  let m = mats.get(key);
  if (!m) mats.set(key, (m = build()));
  return m;
}

/** Unlit material, for things that glow. */
export function basic(color, o) {
  if (o && o.own) {
    const { own, ...rest } = o;
    const m = new THREE.MeshBasicMaterial({ color, ...rest });
    m.userData.own = true;
    return m;
  }
  const key = "B" + color + (o ? JSON.stringify(o) : "");
  let m = mats.get(key);
  if (!m) mats.set(key, (m = new THREE.MeshBasicMaterial({ color, ...(o || {}) })));
  return m;
}

/** A mesh, scaled and placed in one line. */
export function part(geo, material, sx = 1, sy = 1, sz = 1, x = 0, y = 0, z = 0, shadow = false) {
  const m = new THREE.Mesh(geo, material);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  if (shadow) { m.castShadow = true; m.receiveShadow = true; }
  return m;
}

const col = new THREE.Color();
/** A slightly lighter or darker version of a colour, as a hex number. */
export function shade(hex, dl, ds = 0) { return col.set(hex).offsetHSL(0, ds, dl).getHex(); }

// ── land ────────────────────────────────────────────────────────────────────

/**
 * A realistic sculpted floating island: flat grass/earth top of radius `r`,
 * soft overhanging turf rim, stratified craggy cliff ledges underneath, and
 * mossy perimeter boulders.
 */
export function island(r, topMat, sideMat, rand) {
  const g = new THREE.Group();
  const SEG = 36;
  const RINGS = 4;
  const depth = Math.max(3.8, r * 0.42);

  // Sculpted cliff underside (open-ended tapered cylinder with layered craggy rock rings)
  const cliffGeo = new THREE.CylinderGeometry(r * 0.99, r * 0.36, depth, SEG, RINGS, true);
  const cp = cliffGeo.attributes.position;
  const radNoise = Array.from({ length: SEG }, () => 0.90 + rand() * 0.18);
  const ringBulge = [1.0, 1.03, 0.94, 0.86, 0.62];
  for (let i = 0; i < cp.count; i++) {
    const y = cp.getY(i);
    const t = clamp01((depth * 0.5 - y) / depth); // 0 at top lip -> 1 at bottom tip
    if (t < 0.04) continue; // keep top rim cleanly circular
    const a = (Math.atan2(cp.getZ(i), cp.getX(i)) + Math.PI * 2) % (Math.PI * 2);
    const s = Math.round(a / ((Math.PI * 2) / SEG)) % SEG;
    const ri = Math.min(RINGS, Math.round(t * RINGS));
    const crag = 1 + Math.sin(a * 5 + t * 8) * 0.07 * t + (radNoise[s] - 1) * t;
    const scale = ringBulge[ri] * crag;
    cp.setX(i, cp.getX(i) * scale);
    cp.setZ(i, cp.getZ(i) * scale);
    if (t > 0.85) cp.setY(i, y - (radNoise[s] - 0.85) * 2.2);
  }
  cliffGeo.computeVertexNormals();
  cliffGeo.userData.own = true;
  const cliff = new THREE.Mesh(cliffGeo, sideMat);
  cliff.position.y = -depth * 0.5 - 0.04;
  cliff.castShadow = true;
  cliff.receiveShadow = true;
  g.add(cliff);

  // Underside organic rounded craggy rock base (no sharp artificial spikes)
  const capGeo = new THREE.SphereGeometry(r * 0.56, 18, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  capGeo.scale(1, 0.72, 1);
  capGeo.userData.own = true;
  const cap = new THREE.Mesh(capGeo, sideMat);
  cap.position.y = -depth * 0.82;
  g.add(cap);

  // Flat walkable top disc with clean planar world-proportional UVs
  const topGeo = new THREE.CircleGeometry(r, SEG);
  topGeo.rotateX(-Math.PI / 2);
  const tp = topGeo.attributes.position, tuv = topGeo.attributes.uv;
  const uvScale = 0.14;
  for (let i = 0; i < tp.count; i++) {
    tuv.setXY(i, tp.getX(i) * uvScale + 0.5, tp.getZ(i) * uvScale + 0.5);
  }
  topGeo.userData.own = true;
  const top = new THREE.Mesh(topGeo, topMat);
  top.receiveShadow = true;
  g.add(top);

  // Soft beveled earthen/turf lip bridging top surface seamlessly into cliff rock
  const lipGeo = new THREE.CylinderGeometry(r * 1.005, r * 0.992, 0.28, SEG, 1, true);
  lipGeo.userData.own = true;
  const lip = new THREE.Mesh(lipGeo, topMat);
  lip.position.y = -0.14;
  lip.receiveShadow = true;
  g.add(lip);

  // Sculpted natural rock outcrops clustered gently along the underside cliff
  const cragCount = r > 7 ? 7 : 3;
  for (let i = 0; i < cragCount; i++) {
    const a = (i / cragCount) * Math.PI * 2 + rand() * 0.5;
    const d = r * (0.34 + rand() * 0.34);
    const s = r * (0.17 + rand() * 0.1);
    const cr = part(G.ico(1), sideMat, s * 1.1, s * 1.35, s * 1.05, Math.cos(a) * d, -depth * 0.65 - s * 0.25, Math.sin(a) * d);
    cr.rotation.set(rand() * 1.5, rand() * 6, rand() * 1.5);
    g.add(cr);
  }

  // Subtle natural rim stones around the outer edge (non-obstructing)
  if (r >= 8) {
    const rimCount = Math.round(r * 0.9);
    for (let i = 0; i < rimCount; i++) {
      const a = (i / rimCount) * Math.PI * 2 + rand() * 0.25;
      // Keep north (0°) and south (180°) path entries completely clear
      const deg = ((a * 180) / Math.PI + 360) % 360;
      if (deg < 35 || deg > 325 || (deg > 155 && deg < 205)) continue;
      const s = rand.range(0.28, 0.62);
      const st = part(G.ico(1), sideMat, s * 1.3, s * 0.55, s, Math.sin(a) * (r - 0.35), -0.05, -Math.cos(a) * (r - 0.35));
      st.rotation.set(rand() * 1.5, rand() * 6, rand() * 1.5);
      st.receiveShadow = true;
      g.add(st);
    }
  }
  return g;
}

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

export function rock(rand, color = 0xb8bcc2) {
  const g = new THREE.Group();
  const s = rand.range(0.55, 1.1);
  const m = mat(color, { surface: "rock", repeat: 1, roughness: 0.88, normalScale: 0.75 });
  const main = part(G.ico(2), m, s * rand.range(1.0, 1.45), s * rand.range(0.56, 0.86), s * rand.range(0.95, 1.35), 0, s * 0.24, 0, true);
  main.rotation.set(rand.range(-0.35, 0.35), rand() * 6, rand.range(-0.35, 0.35));
  g.add(main);
  if (rand() < 0.65) {
    const sub = part(G.ico(2), m, s * 0.55, s * 0.36, s * 0.5, s * 0.65, s * 0.12, s * 0.32, true);
    sub.rotation.set(rand.range(-0.3, 0.3), rand() * 6, 0);
    g.add(sub);
  }
  return g;
}

// ── plants & nature ─────────────────────────────────────────────────────────

/**
 * A lush realistic tree with flared roots, textured cedar/olive bark trunk,
 * visible spreading branches, multi-layered foliage-textured canopy, and
 * optional glossy fruit.
 */
export function tree(rand, o = {}) {
  const h = o.h ?? rand.range(3.8, 5.4), w = o.w ?? rand.range(1.5, 2.2);
  const leafTint = o.leaf ?? 0xb8e89e;
  const g = new THREE.Group();
  const barkMat = mat(o.trunk ?? 0xc4a482, { surface: "bark", repeat: [1, 2], roughness: 0.92, normalScale: 1.15 });

  // Flared root base gripping the meadow
  const root = part(G.cyl(9, 0.55, 1.18), barkMat, 0.42, 0.65, 0.42, 0, 0.32, 0, true);
  g.add(root);

  // Tapered main trunk with gentle organic lean
  const trunk = part(G.cyl(10, 0.58, 0.95), barkMat, 0.30, h * 0.58, 0.30, 0, h * 0.32, 0, true);
  trunk.rotation.set(rand.range(-0.05, 0.05), rand() * 6, rand.range(-0.05, 0.05));
  g.add(trunk);

  // 3 organic spreading limbs reaching into the crown
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + rand() * 0.6;
    const len = w * rand.range(0.75, 1.05);
    const limb = part(G.cyl(7, 0.45, 0.9), barkMat, 0.13, len, 0.13, Math.cos(a) * len * 0.32, h * 0.54 + i * 0.14, Math.sin(a) * len * 0.32, true);
    limb.rotation.set(Math.sin(a) * 0.68, 0, -Math.cos(a) * 0.68);
    g.add(limb);
  }

  // Rich layered foliage canopy using real photographic leaves texture
  const crown = new THREE.Group();
  const clusters = [
    [0, h * 0.80, 0, 1.02],
    [w * 0.56, h * 0.68, w * 0.24, 0.72],
    [-w * 0.52, h * 0.70, -w * 0.26, 0.74],
    [w * 0.22, h * 0.66, -w * 0.54, 0.68],
    [-w * 0.24, h * 0.64, w * 0.52, 0.66],
    [0.12, h * 1.02, -0.08, 0.64],
    [-0.25, h * 0.92, 0.26, 0.56],
  ];
  clusters.forEach(([x, y, z, s], i) => {
    const tint = shade(leafTint, (i % 3 - 1) * 0.05);
    const fm = mat(tint, { surface: "foliage", repeat: 2, roughness: 0.74, normalScale: 0.9 });
    const b = part(G.ico(2), fm, w * s, w * s * 0.78, w * s, x, y, z, true);
    b.rotation.set(rand() * 3, rand() * 6, rand() * 3);
    crown.add(b);
  });

  // Glossy Eden fruit nestled around the canopy perimeter
  if (o.fruit) {
    const fm = mat(o.fruit, { roughness: 0.22, metalness: 0.05, emissive: o.fruit, emissiveIntensity: 0.08 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rand() * 0.5;
      const rad = w * rand.range(0.76, 1.02);
      const y = h * rand.range(0.56, 0.88);
      crown.add(part(G.sphere(10, 8), fm, 0.14, 0.15, 0.14, Math.cos(a) * rad, y, Math.sin(a) * rad));
    }
  }
  g.add(crown);
  g.userData.trunk = 0.44;
  g.userData.height = h;
  g.userData.canopy = { y: h * 0.8, r: w * 1.3 };
  g.userData.crown = crown;
  return g;
}

export function bush(rand, leaf = 0xaad88e) {
  const g = new THREE.Group();
  const s = rand.range(0.55, 0.92);
  const m1 = mat(shade(leaf, -0.04), { surface: "foliage", repeat: 1, roughness: 0.78, normalScale: 0.85 });
  const m2 = mat(shade(leaf, 0.05), { surface: "foliage", repeat: 1, roughness: 0.74, normalScale: 0.85 });
  g.add(part(G.ico(2), m1, s * 1.05, s * 0.72, s, 0, s * 0.42, 0, true));
  g.add(part(G.ico(2), m2, s * 0.75, s * 0.58, s * 0.75, s * 0.55, s * 0.34, s * 0.22, true));
  g.add(part(G.ico(2), m1, s * 0.65, s * 0.5, s * 0.65, -s * 0.48, s * 0.28, -s * 0.2, true));
  // Tiny sunlit blossoms on Eden shrubs
  const petal = mat(rand.pick([0xfff6dc, 0xffd2e0, 0xffe57a]), { roughness: 0.5, emissive: 0x332810, emissiveIntensity: 0.12 });
  for (let i = 0; i < 4; i++) {
    const a = rand() * 6.28;
    g.add(part(G.sphere(6, 5), petal, 0.08, 0.07, 0.08, Math.cos(a) * s * 0.72, s * rand.range(0.45, 0.82), Math.sin(a) * s * 0.72));
  }
  return g;
}

/** Lush multi-frond botanical fern rosette for Creation Day 3 and Garden of Eden. */
export function fern(rand, color = 0x5ca84c) {
  const g = new THREE.Group();
  const s = rand.range(0.65, 1.15);
  const m = mat(color, { roughness: 0.68, side: THREE.DoubleSide });
  const count = 7;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rand.range(-0.15, 0.15);
    const f = new THREE.Mesh(G.frond(), m);
    f.scale.setScalar(s * rand.range(0.85, 1.15));
    f.rotation.set(rand.range(0.55, 0.92), a, 0, "YXZ");
    f.position.y = 0.04;
    g.add(f);
  }
  return g;
}

/** The tree of life: ancient sacred alabaster-gold bark, luminous crown, crystal fruit & warm point light. */
export function treeOfLife() {
  const g = new THREE.Group();
  const bark = mat(0xfff5dc, { surface: "barkGold", repeat: [1, 2], roughness: 0.45, metalness: 0.18, emissive: 0x8a6a2a, emissiveIntensity: 0.28, normalScale: 1.0 });
  const leafA = mat(0xfff6cf, { surface: "foliage", repeat: 2, roughness: 0.55, emissive: 0xffd26a, emissiveIntensity: 0.42, normalScale: 0.75 });
  const leafB = mat(0xe8f5be, { surface: "foliage", repeat: 2, roughness: 0.58, emissive: 0xffc852, emissiveIntensity: 0.34, normalScale: 0.75 });

  // Sculpted flared sacred roots
  g.add(part(G.cyl(12, 0.62, 1.45), bark, 0.92, 1.25, 0.92, 0, 0.62, 0, true));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const rt = part(G.cyl(8, 0.35, 0.95), bark, 0.36, 1.7, 0.36, Math.cos(a) * 0.85, 0.38, Math.sin(a) * 0.85, true);
    rt.rotation.set(Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15);
    g.add(rt);
  }
  // Majestic main trunk
  g.add(part(G.cyl(12, 0.56, 0.95), bark, 0.72, 5.2, 0.72, 0, 2.9, 0, true));

  // Sweeping graceful limbs
  [[1.9, 4.9, 0.6, 0.88], [-1.8, 5.1, -0.5, -0.84], [0.4, 5.2, -1.8, 0.25], [-0.4, 4.8, 1.7, -0.25]].forEach(([x, y, z, tilt]) => {
    const b = part(G.cyl(8, 0.48, 0.92), bark, 0.26, 3.4, 0.26, x * 0.52, y, z * 0.52, true);
    b.rotation.set(z ? -0.72 * Math.sign(z) : 0, 0, -tilt);
    g.add(b);
  });

  // Layered luminous golden-emerald canopy
  [
    [0, 7.8, 0, 2.9], [2.7, 6.7, 0.7, 2.05], [-2.6, 7.0, -0.6, 2.15],
    [0.5, 6.8, -2.5, 1.95], [-0.4, 6.6, 2.3, 1.85], [0.4, 9.6, 0, 1.8],
    [-1.4, 8.6, 1.2, 1.5], [1.5, 8.4, -1.1, 1.5],
  ].forEach(([x, y, z, s], i) => {
    const c = part(G.ico(2), i % 2 ? leafB : leafA, s, s * 0.78, s, x, y, z, true);
    c.rotation.set(i * 0.7, i * 1.3, 0);
    g.add(c);
  });

  // Radiant pearlescent-gold fruit of life
  const fruitM = mat(0xffffff, { roughness: 0.12, metalness: 0.1, emissive: 0xffe69a, emissiveIntensity: 0.95 });
  for (let i = 0; i < 14; i++) {
    const a = i * 2.39, r = 2.3 + (i % 3) * 0.72, y = 5.6 + (i % 4) * 0.85;
    g.add(part(G.sphere(12, 10), fruitM, 0.17, 0.19, 0.17, Math.cos(a) * r, y, Math.sin(a) * r));
  }

  const halo = makeGlow(0xffe190, 19, 0.48); halo.position.y = 7.4; g.add(halo);
  const lamp = new THREE.PointLight(0xffe296, 18, 22, 1.7);
  lamp.position.set(0, 6.2, 0);
  g.add(lamp);

  g.userData.trunk = 0.85;
  g.userData.canopy = { y: 7.4, r: 4.3 };
  return g;
}

/** The tree of the knowledge of good and evil: ancient gnarled bark, lush shadowed canopy, glossy crimson fruit. */
export function treeOfKnowledge() {
  const g = new THREE.Group();
  const bark = mat(0x7c5f4c, { surface: "bark", repeat: [1, 2], roughness: 0.94, normalScale: 1.35 });

  // Gnarled roots and heavy ancient trunk
  g.add(part(G.cyl(12, 0.64, 1.42), bark, 0.88, 1.15, 0.88, 0, 0.56, 0, true));
  g.add(part(G.cyl(12, 0.58, 0.98), bark, 0.70, 5.0, 0.70, 0, 2.75, 0, true));

  // Sweeping overhanging limb reaching toward the path (where the serpent coils and the fruit hangs)
  const limb = part(G.cyl(9, 0.46, 0.92), bark, 0.24, 3.5, 0.24, 1.25, 3.7, 0.58, true);
  limb.rotation.set(0.18, 0, -1.04);
  g.add(limb);
  const b2 = part(G.cyl(8, 0.45, 0.9), bark, 0.22, 2.8, 0.22, -1.1, 4.4, -0.5, true);
  b2.rotation.set(-0.3, 0, 0.85);
  g.add(b2);

  // Rich deep-emerald canopy with real leaf texture
  [
    [0, 7.1, 0, 2.75], [2.4, 6.1, 0.55, 1.9], [-2.3, 6.3, -0.65, 2.0],
    [0.35, 6.2, -2.3, 1.85], [-0.45, 6.0, 2.2, 1.8], [0.2, 8.8, 0.1, 1.65],
    [-1.2, 7.8, 1.1, 1.45],
  ].forEach(([x, y, z, s], i) => {
    const fm = mat(shade(0x4b8f5c, (i % 3 - 1) * 0.045), { surface: "foliage", repeat: 2, roughness: 0.72, normalScale: 0.95 });
    const c = part(G.ico(2), fm, s, s * 0.80, s, x, y, z, true);
    c.rotation.set(i * 0.9, i * 1.1, 0);
    g.add(c);
  });

  // Glossy crimson-ruby forbidden fruit
  const fruitMat = mat(0xd81f32, { own: true, roughness: 0.18, metalness: 0.08, emissive: 0x7a0b16, emissiveIntensity: 0.48 });
  const fruit = [];
  for (let i = 0; i < 12; i++) {
    const a = i * 2.39, r = 2.35 + (i % 3) * 0.62, y = 4.95 + (i % 4) * 0.78;
    const f = part(G.sphere(12, 10), fruitMat, 0.20, 0.22, 0.20, Math.cos(a) * r, y, Math.sin(a) * r, true);
    fruit.push(f); g.add(f);
  }
  // Low hanging fruit within reach on the near limb
  const near = part(G.sphere(14, 12), fruitMat, 0.26, 0.28, 0.26, 2.52, 3.48, 0.92, true);
  const stem = part(G.cyl(6, 0.5, 1), bark, 0.025, 0.25, 0.025, 2.52, 3.78, 0.92);
  const glow = makeGlow(0xff5242, 2.9, 0.0); glow.position.copy(near.position);
  g.add(near, stem, glow);

  g.userData = { trunk: 0.78, canopy: { y: 6.8, r: 4.1 }, fruitMat, fruit, near, nearGlow: glow, limbTip: new THREE.Vector3(2.2, 4.1, 0.9) };
  return g;
}

export function thorns(rand) {
  const g = new THREE.Group();
  const m = mat(0x4a3d38, { surface: "bark", roughness: 0.95 });
  for (let i = 0; i < 7; i++) {
    const s = rand.range(0.6, 1.25);
    const a = (i / 7) * Math.PI * 2 + rand() * 0.4;
    const stem = part(G.cone(5), m, 0.075, s, 0.075, Math.cos(a) * 0.22, s * 0.42, Math.sin(a) * 0.22, true);
    stem.rotation.set(rand.range(-0.75, 0.75), a, rand.range(-0.75, 0.75));
    g.add(stem);
    // Side barb
    const barb = part(G.cone(4), m, 0.035, 0.24, 0.035, Math.cos(a) * 0.28, s * 0.52, Math.sin(a) * 0.28);
    barb.rotation.set(rand.range(-1.2, 1.2), a, rand.range(-1.2, 1.2));
    g.add(barb);
  }
  return g;
}

/**
 * Animated sunlit waterfall plunging off an island edge into mist below.
 * Returns { group, update(t) }.
 */
export function waterfall(height = 10, width = 2.4) {
  const g = new THREE.Group();
  const streamMat = createStreamMaterial({ color: 0x7fd6f5, flowY: 1.35, alpha: 0.78, foam: true, doubleSide: true });
  // Gently curved sheet arching outward at the lip and plunging downward
  const geo = new THREE.PlaneGeometry(width, height, 6, 16);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = 0.5 - p.getY(i) / height; // 0 at top lip -> 1 at bottom splash
    const out = Math.sqrt(Math.max(0, v)) * 1.45;
    p.setZ(i, out);
  }
  geo.computeVertexNormals();
  geo.userData.own = true;
  const sheet = new THREE.Mesh(geo, streamMat);
  sheet.position.y = -height * 0.5;
  g.add(sheet);

  // Luminous white crest lip and base mist halo
  const crest = makeGlow(0xe8f9ff, width * 1.8, 0.42);
  crest.position.set(0, -0.1, 0.35);
  const splash = makeGlow(0xdbf4ff, width * 2.8, 0.45);
  splash.position.set(0, -height + 0.8, 1.45);
  g.add(crest, splash);

  return {
    group: g,
    update(t) { streamMat.uniforms.uTime.value = t; },
  };
}

/**
 * Soft diagonal volumetric sunbeams ("god rays") for Creation First Light
 * and Golden-Hour Garden of Eden.
 */
export function godRays(color = 0xfff0c4, count = 5, height = 34, spread = 24) {
  const g = new THREE.Group();
  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: 0.11 },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uOpacity; uniform float uTime;
      varying vec2 vUv;
      void main() {
        float edge = sin(vUv.x * 3.14159265);
        float fade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
        float shimmer = 0.82 + 0.18 * sin(uTime * 0.7 + vUv.x * 6.0);
        float a = pow(edge, 1.9) * fade * uOpacity * shimmer;
        gl_FragColor = vec4(uColor, a);
      }`,
  });
  beamMat.userData.own = true;

  const geo = new THREE.PlaneGeometry(5.5, height);
  geo.userData.own = true;
  for (let i = 0; i < count; i++) {
    const f = (i / Math.max(1, count - 1)) - 0.5;
    const m = new THREE.Mesh(geo, beamMat);
    m.position.set(f * spread, height * 0.42, -Math.abs(f) * 8);
    m.rotation.set(0.12, f * 0.35, -0.34);
    m.scale.x = 0.75 + (i % 3) * 0.35;
    g.add(m);
  }
  g.userData = { mat: beamMat };
  return {
    group: g,
    setOpacity(v) { beamMat.uniforms.uOpacity.value = v; },
    update(t) { beamMat.uniforms.uTime.value = t; },
  };
}

/**
 * Many small things in one draw call (grass blades, flowers, pebbles).
 * `place(i)` returns { x, y, z, sx, sy, sz, color, ry, rz } for item i.
 */
export function scatterInstances(geo, count, place, material) {
  const m = new THREE.InstancedMesh(geo, material || mat(0xffffff, { roughness: 0.78, side: THREE.DoubleSide }), count);
  m.receiveShadow = true;
  const o = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const p = place(i);
    o.position.set(p.x, p.y, p.z);
    o.scale.set(p.sx, p.sy, p.sz);
    o.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, col.set(p.color));
  }
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.userData.own = true;
  return m;
}

// ── sky things ──────────────────────────────────────────────────────────────

/** Soft billowy sunlit cloud cluster (translucent multi-puff cumulus). */
export function cloud(rand) {
  const g = new THREE.Group();
  const m = mat(0xfffcf5, { roughness: 1.0, metalness: 0.0, emissive: 0xb8c4d8, emissiveIntensity: 0.35, transparent: true, opacity: 0.88 });
  const n = 5 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const f = (i / (n - 1)) - 0.5;
    const s = (1 - Math.abs(f) * 0.65) * rand.range(2.6, 4.4);
    g.add(part(G.sphere(14, 10), m, s * 1.15, s * 0.52, s * 0.85, f * 9.5, rand.range(-0.35, 0.7), rand.range(-1.2, 1.2)));
  }
  return g;
}

/** A dome of realistic multi-tinted crisp stars. Fade it with `.material.opacity`. */
export function starfield(rand, count = 750) {
  const pos = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const tints = [0xffffff, 0xfff2d6, 0xd4e6ff, 0xffe4b8, 0xbcd4ff];
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2, y = 0.06 + rand() * 0.94, r = Math.sqrt(1 - y * y);
    pos[i * 3] = Math.cos(a) * r * 340;
    pos[i * 3 + 1] = y * 340;
    pos[i * 3 + 2] = Math.sin(a) * r * 340;
    col.set(tints[i % tints.length]);
    const bright = 0.55 + rand() * 0.45;
    colors[i * 3] = col.r * bright;
    colors[i * 3 + 1] = col.g * bright;
    colors[i * 3 + 2] = col.b * bright;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.userData.own = true;
  const m = new THREE.PointsMaterial({ vertexColors: true, size: 2.3, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
  m.userData.own = true;
  const pts = new THREE.Points(geo, m);
  pts.frustumCulled = false;
  return pts;
}

export function orb(color, size, glowSize, glowOpacity = 0.7) {
  const g = new THREE.Group();
  const m = basic(color, { own: true, transparent: true, fog: false });
  g.add(part(G.sphere(20, 14), m, size, size, size));
  const halo = makeGlow(color, glowSize, glowOpacity);
  g.add(halo);
  g.userData = { mat: m, halo };
  return g;
}

// ── creatures (organically sculpted, smooth anatomical silhouettes) ─────────

const ANIMALS = {
  sheep:    { len: 1.05, h: 0.64, w: 0.66, leg: 0.42, legW: 0.11, body: 0xf6f2e8, legs: 0x3b3432, head: 0x3b3432, headS: [0.28, 0.28, 0.38], neck: 0.12, woolly: true },
  lion:     { len: 1.55, h: 0.66, w: 0.58, leg: 0.62, legW: 0.14, body: 0xd6a256, legs: 0xc59044, head: 0xd6a256, headS: [0.36, 0.34, 0.42], neck: 0.16, mane: 0x8a5624, tail: true },
  elephant: { len: 2.35, h: 1.48, w: 1.32, leg: 1.02, legW: 0.34, body: 0x8a909a, legs: 0x7c828c, head: 0x8a909a, headS: [0.76, 0.80, 0.74], neck: 0, trunk: true, ears: true, tusks: true },
  giraffe:  { len: 1.45, h: 0.78, w: 0.56, leg: 1.55, legW: 0.12, body: 0xe6be5c, legs: 0xd4aa4a, head: 0xe6be5c, headS: [0.24, 0.24, 0.44], neck: 1.95, spots: 0x8e5628 },
  deer:     { len: 1.28, h: 0.58, w: 0.44, leg: 0.84, legW: 0.085, body: 0xa67048, legs: 0x8d5b38, head: 0xa67048, headS: [0.22, 0.24, 0.38], neck: 0.56, antlers: true, whiteBelly: true },
};
export const ANIMAL_KINDS = Object.keys(ANIMALS);

/** A smoothly sculpted four-legged animal facing -z. Returns { group, legs, kind }. */
export function animal(kind) {
  const S = ANIMALS[kind];
  const g = new THREE.Group();
  const bodyM = mat(S.body, { roughness: 0.86 });
  const legM = mat(S.legs, { roughness: 0.88 });
  const headM = mat(S.head, { roughness: 0.84 });
  const darkM = mat(0x1b1918, { roughness: 0.35 });
  const bodyY = S.leg + S.h * 0.46;

  // Sculpted rounded torso (chest + barrel + hindquarters)
  g.add(part(G.sphere(16, 12), bodyM, S.w * 0.52, S.h * 0.52, S.len * 0.52, 0, bodyY, 0, true));
  g.add(part(G.sphere(14, 10), bodyM, S.w * 0.48, S.h * 0.50, S.len * 0.32, 0, bodyY + S.h * 0.04, -S.len * 0.24, true));
  g.add(part(G.sphere(14, 10), bodyM, S.w * 0.48, S.h * 0.48, S.len * 0.32, 0, bodyY + S.h * 0.02, S.len * 0.24, true));

  // Fluffy wool puffs for sheep
  if (S.woolly) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.add(part(G.sphere(10, 8), bodyM, 0.25, 0.24, 0.26, Math.cos(a) * 0.24, bodyY + 0.08 + (i % 2) * 0.08, Math.sin(a) * 0.34, true));
    }
  }
  // Subtle giraffe spots
  if (S.spots) {
    const spotM = mat(S.spots, { roughness: 0.88 });
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1;
      g.add(part(G.sphere(8, 6), spotM, 0.09, 0.11, 0.11, side * (S.w * 0.46), bodyY + (i % 3 - 1) * 0.14, (i - 3.5) * 0.14));
    }
  }
  if (S.whiteBelly) {
    g.add(part(G.sphere(12, 8), mat(0xefe4d0, { roughness: 0.88 }), S.w * 0.36, S.h * 0.28, S.len * 0.38, 0, bodyY - S.h * 0.24, 0));
  }

  // Tapered cylindrical legs with hooves/paws
  const legs = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const hip = new THREE.Group();
    hip.position.set(sx * (S.w * 0.38), S.leg, sz * (S.len * 0.34));
    hip.add(part(G.cyl(10, 0.85, 0.62), legM, S.legW * 0.68, S.leg * 0.94, S.legW * 0.68, 0, -S.leg * 0.47, 0, true));
    hip.add(part(G.cyl(8, 0.8, 0.9), darkM, S.legW * 0.56, S.leg * 0.1, S.legW * 0.56, 0, -S.leg * 0.95, 0));
    legs.push(hip); g.add(hip);
  }

  const front = -S.len * 0.46;
  let headY = bodyY + S.h * 0.26, headZ = front - S.headS[2] * 0.32;
  if (S.neck) {
    const neck = part(G.cyl(10, 0.62, 0.95), bodyM, S.w * 0.24, S.neck, S.w * 0.26, 0, bodyY + S.h * 0.26 + S.neck * 0.48, front + 0.12, true);
    neck.rotation.x = -0.24;
    g.add(neck);
    headY = bodyY + S.h * 0.26 + S.neck * 0.92;
    headZ = front - S.neck * 0.22;
  }

  // Sculpted head + snout + eyes + ears
  g.add(part(G.sphere(14, 10), headM, S.headS[0] * 0.62, S.headS[1] * 0.60, S.headS[2] * 0.62, 0, headY, headZ, true));
  const snout = part(G.sphere(10, 8), headM, S.headS[0] * 0.42, S.headS[1] * 0.36, S.headS[2] * 0.55, 0, headY - S.headS[1] * 0.12, headZ - S.headS[2] * 0.48, true);
  g.add(snout);
  for (const s of [-1, 1]) {
    g.add(part(G.sphere(8, 6), darkM, 0.036, 0.036, 0.036, s * S.headS[0] * 0.46, headY + S.headS[1] * 0.14, headZ - S.headS[2] * 0.28));
    if (!S.ears) {
      const ear = part(G.sphere(8, 6), headM, S.headS[0] * 0.16, S.headS[1] * 0.32, S.headS[2] * 0.12, s * S.headS[0] * 0.54, headY + S.headS[1] * 0.42, headZ + S.headS[2] * 0.18);
      ear.rotation.z = -s * 0.55;
      g.add(ear);
    }
  }

  // Full layered lion mane & tufted tail
  if (S.mane) {
    const maneM = mat(S.mane, { roughness: 0.92 });
    g.add(part(G.ico(2), maneM, 0.46, 0.48, 0.34, 0, headY + 0.02, headZ + 0.22, true));
    g.add(part(G.ico(2), maneM, 0.38, 0.42, 0.28, 0, headY - 0.10, headZ + 0.32, true));
  }
  if (S.tail) {
    const tailM = mat(S.body, { roughness: 0.88 });
    const t1 = part(G.cyl(7, 0.6, 0.9), tailM, 0.045, 0.68, 0.045, 0, bodyY - 0.06, S.len * 0.52 + 0.15);
    t1.rotation.x = 0.55; g.add(t1);
    g.add(part(G.sphere(8, 6), mat(S.mane || S.legs), 0.09, 0.12, 0.09, 0, bodyY - 0.32, S.len * 0.52 + 0.38));
  }
  // Curved elephant trunk, flapping ears & ivory tusks
  if (S.trunk) {
    const tr1 = part(G.cyl(10, 0.65, 1.0), legM, 0.16, 0.72, 0.16, 0, headY - 0.42, headZ - 0.46, true);
    tr1.rotation.x = 0.22; g.add(tr1);
    const tr2 = part(G.cyl(10, 0.48, 0.7), legM, 0.13, 0.68, 0.13, 0, headY - 0.96, headZ - 0.52, true);
    tr2.rotation.x = -0.25; g.add(tr2);
  }
  if (S.tusks) {
    const ivory = mat(0xf7f1df, { roughness: 0.32 });
    for (const s of [-1, 1]) {
      const tk = part(G.cone(8), ivory, 0.055, 0.55, 0.055, s * 0.22, headY - 0.26, headZ - 0.52);
      tk.rotation.set(-1.15, 0, s * 0.18);
      g.add(tk);
    }
  }
  if (S.ears) {
    for (const s of [-1, 1]) {
      const e = part(G.sphere(10, 8), legM, 0.08, 0.54, 0.42, s * 0.54, headY + 0.04, headZ + 0.20, true);
      e.rotation.y = s * 0.32;
      g.add(e);
    }
  }
  // Graceful branched antlers for deer
  if (S.antlers) {
    const antM = mat(0xe6d6b8, { roughness: 0.78 });
    for (const s of [-1, 1]) {
      const main = part(G.cyl(6, 0.45, 1), antM, 0.028, 0.52, 0.028, s * 0.12, headY + 0.34, headZ + 0.08);
      main.rotation.z = -s * 0.38; g.add(main);
      const tine = part(G.cyl(5, 0.4, 1), antM, 0.02, 0.26, 0.02, s * 0.22, headY + 0.48, headZ - 0.02);
      tine.rotation.set(-0.45, 0, -s * 0.15); g.add(tine);
    }
  }
  return { group: g, legs, kind };
}

/** Graceful soaring birds (doves & golden birds) circling overhead. Returns { group, update(t) }. */
export function birds(count, color = 0xfaf5eb) {
  const g = new THREE.Group();
  const wingM = mat(color, { roughness: 0.62, emissive: 0x3a3228, emissiveIntensity: 0.2, side: THREE.DoubleSide });
  const bodyM = mat(shade(color, -0.05), { roughness: 0.65 });
  const list = [];
  for (let i = 0; i < count; i++) {
    const b = new THREE.Group();
    const l = new THREE.Mesh(G.wing(), wingM), r = new THREE.Mesh(G.wing(), wingM);
    r.scale.x = -1;
    const torso = part(G.sphere(10, 8), bodyM, 0.10, 0.09, 0.30, 0, 0, 0);
    const tail = part(G.cone(4), wingM, 0.12, 0.24, 0.03, 0, 0, 0.32);
    tail.rotation.x = Math.PI * 0.5;
    b.add(torso, tail, l, r);
    g.add(b);
    list.push({ b, l, r, phase: i * 1.7, lane: 1 + (i % 3) * 0.22, lift: (i % 4) * 0.75 });
  }
  return {
    group: g,
    update(t, radius = 11.5, height = 9.2) {
      for (const o of list) {
        const a = t * 0.32 * (1.15 - o.lane * 0.1) + o.phase;
        o.b.position.set(
          Math.cos(a) * radius * o.lane,
          height + o.lift + Math.sin(t * 0.7 + o.phase) * 0.65,
          Math.sin(a) * radius * o.lane * 0.82,
        );
        o.b.rotation.y = -a + Math.PI;
        const flap = Math.sin(t * 6.2 + o.phase) * 0.62;
        o.l.rotation.z = flap; o.r.rotation.z = -flap;
      }
    },
  };
}

/** Streamlined silver-iridescent fish leaping in arcs out of a sunlit pond. */
export function fish(count, color = 0xbbe6f7) {
  const g = new THREE.Group();
  const bodyM = mat(color, { roughness: 0.18, metalness: 0.42 });
  const finM = mat(0xdcf2ff, { roughness: 0.28, metalness: 0.25, side: THREE.DoubleSide });
  const list = [];
  for (let i = 0; i < count; i++) {
    const f = new THREE.Group();
    f.add(part(G.sphere(12, 8), bodyM, 0.12, 0.18, 0.46, 0, 0, 0));
    const tail = part(G.cone(4), finM, 0.04, 0.28, 0.24, 0, 0, 0.46);
    tail.rotation.x = -Math.PI * 0.5;
    f.add(tail);
    g.add(f);
    list.push({ f, phase: i * 1.37, angle: i * 2.1, span: 1.7 + (i % 3) * 0.5 });
  }
  return {
    group: g,
    update(t, radius = 2.2) {
      for (const o of list) {
        const u = ((t * 0.45 + o.phase) % 2.6) / 0.9;
        o.f.visible = u < 1;
        if (!o.f.visible) continue;
        const c = Math.cos(o.angle), s = Math.sin(o.angle), d = (u - 0.5) * o.span;
        o.f.position.set(c * radius * 0.4 - s * d, Math.sin(u * Math.PI) * 1.65 - 0.1, s * radius * 0.4 + c * d);
        o.f.rotation.set((u - 0.5) * 2.2, -o.angle, 0);
      }
    },
  };
}

// ── people and other beings ─────────────────────────────────────────────────

/**
 * A gracefully sculpted human figure clothed in radiant light in Eden.
 * Call setGlow(0) to remove the light and setRobe(hex) to change garment colour.
 */
export function figure(o = {}) {
  const g = new THREE.Group();
  const s = o.scale ?? 1;
  const robe = mat(0xfff5db, { own: true, roughness: 0.62, emissive: 0xffe096, emissiveIntensity: 0.52 });
  const skinM = mat(o.skin ?? 0xc68a62, { roughness: 0.68 });
  const hairM = mat(o.hair ?? 0x2c1c14, { roughness: 0.85 });

  // Flowing draped garment
  g.add(part(G.robe(), robe, s, s, s, 0, 0, 0, true));
  // Subtle sculpted arms at sides
  for (const side of [-1, 1]) {
    const arm = part(G.cyl(8, 0.75, 0.62), robe, 0.085 * s, 0.58 * s, 0.085 * s, side * 0.30 * s, 1.06 * s, 0.02 * s, true);
    arm.rotation.z = side * 0.16;
    g.add(arm);
    g.add(part(G.sphere(8, 6), skinM, 0.062 * s, 0.07 * s, 0.062 * s, side * 0.35 * s, 0.76 * s, 0.02 * s));
  }
  // Neck & sculpted head
  g.add(part(G.cyl(8, 0.8, 1), skinM, 0.08 * s, 0.14 * s, 0.08 * s, 0, 1.48 * s, 0));
  g.add(part(G.sphere(16, 12), skinM, 0.19 * s, 0.22 * s, 0.20 * s, 0, 1.67 * s, 0, true));
  // Hair crown + flowing length if long
  g.add(part(G.sphere(14, 10), hairM, 0.205 * s, 0.20 * s, 0.21 * s, 0, 1.72 * s, 0.035 * s));
  if (o.long) {
    g.add(part(G.cyl(10, 0.82, 1.1), hairM, 0.20 * s, 0.44 * s, 0.16 * s, 0, 1.48 * s, 0.11 * s));
  }

  const halo = makeGlow(0xffe6a8, 4.4 * s, 0.5); halo.position.y = 1.05 * s; g.add(halo);
  g.userData = {
    robe, halo,
    setGlow(k) { robe.emissiveIntensity = 0.52 * k; halo.material.opacity = 0.5 * k; },
    setRobe(hex) { robe.color.set(hex); },
  };
  return g;
}

/** The serpent: gleaming iridescent emerald-and-gold scaled body coiled gracefully on a branch. */
export function serpent() {
  const g = new THREE.Group();
  const skin = mat(0x289f64, { roughness: 0.22, metalness: 0.35, emissive: 0x0b4c2e, emissiveIntensity: 0.45 });
  const belly = mat(0xdcb84c, { roughness: 0.28, metalness: 0.38, emissive: 0x5c4610, emissiveIntensity: 0.35 });
  const segs = [];
  const n = 28;
  for (let i = 0; i < n; i++) {
    const r = 0.17 - (i / n) * 0.11;
    const s = part(G.sphere(12, 10), i % 3 === 0 ? belly : skin, r, r * 0.92, r * 1.15, 0, 0, 0, true);
    segs.push(s); g.add(s);
  }
  const head = part(G.sphere(14, 10), skin, 0.22, 0.15, 0.34, 0, 0, 0, true);
  for (const sx of [-1, 1]) {
    head.add(part(G.sphere(8, 6), basic(0xffe14a), 0.14, 0.19, 0.12, sx * 0.54, 0.42, -0.52));
  }
  g.add(head);
  const shine = makeGlow(0x7dffb0, 2.5, 0.26); g.add(shine);
  return {
    group: g,
    update(t) {
      for (let i = 0; i < n; i++) {
        const a = i * 0.42 + Math.sin(t * 1.4 + i * 0.35) * 0.12;
        segs[i].position.set(Math.cos(a) * 0.58, -i * 0.085 + Math.sin(t * 2 + i * 0.7) * 0.018, Math.sin(a) * 0.58);
      }
      head.position.set(0.92 + Math.sin(t * 0.9) * 0.18, 0.44 + Math.sin(t * 1.3) * 0.08, 0.74 + Math.cos(t * 0.9) * 0.14);
      head.rotation.y = -0.9 + Math.sin(t * 0.9) * 0.32;
      shine.position.copy(head.position);
    },
  };
}

/** One of the cherubim: a tall radiant guardian of light with swept layered golden wings. */
export function cherub() {
  const g = new THREE.Group();
  const light = mat(0xfff4cf, { roughness: 0.32, metalness: 0.22, emissive: 0xffc860, emissiveIntensity: 0.78 });
  const wingM = mat(0xfff8e2, { roughness: 0.38, metalness: 0.18, emissive: 0xffd67a, emissiveIntensity: 0.65 });
  g.add(part(G.robe(), light, 1.9, 2.4, 1.9, 0, 0, 0));
  g.add(part(G.sphere(16, 12), light, 0.38, 0.42, 0.38, 0, 3.8, 0));
  for (const s of [-1, 1]) {
    // Layered swept upper and lower wings
    const upper = part(G.cone(6), wingM, 0.42, 3.4, 1.35, s * 1.35, 3.35, 0.35);
    upper.rotation.set(0.18, 0, -s * 0.68);
    const lower = part(G.cone(6), wingM, 0.32, 2.6, 1.0, s * 1.05, 2.25, 0.45);
    lower.rotation.set(0.24, 0, -s * 2.55);
    g.add(upper, lower);
  }
  const halo = makeGlow(0xffd27a, 10, 0.58); halo.position.y = 2.8; g.add(halo);
  return g;
}

/** The flaming sword: ornate golden hilt with incandescent flame blade and real firelight. */
export function flamingSword() {
  const g = new THREE.Group();
  const hiltM = mat(0xf2c968, { roughness: 0.25, metalness: 0.85, emissive: 0x7a5014, emissiveIntensity: 0.35 });
  g.add(part(G.cyl(8, 0.8, 1), hiltM, 0.08, 0.65, 0.08, 0, 0.0, 0));
  g.add(part(G.box(), hiltM, 1.15, 0.14, 0.22, 0, 0.34, 0));
  g.add(part(G.cone(4), basic(0xfff7cc), 0.16, 3.6, 0.36, 0, 2.15, 0));
  g.add(part(G.cone(4), basic(0xff9a38, { transparent: true, opacity: 0.55 }), 0.26, 3.8, 0.48, 0, 2.15, 0));
  const halo = makeGlow(0xff8a2a, 7.2, 0.78); halo.position.y = 2.0; g.add(halo);
  const fire = new THREE.PointLight(0xff9436, 22, 18, 1.8);
  fire.position.y = 2.0;
  g.add(fire);
  return g;
}
