// ─────────────────────────────────────────────────────────────────────────────
// ENVIRONMENTS — realistic 3D scenes for Creation, Garden of Eden & The Fall.
//
// The questions and verses are in content/scenes.js. This file dresses each
// stage using real 360° panoramic skies, photographic PBR terrain/foliage,
// animated flowing rivers & waterfalls, volumetric sunbeams, sculpted flora
// and creatures, and story beats where the world transforms around you.
//
// KEEP THE PATH CLEAR: the lane down the middle of each terrace, the northern
// edge where platforms float, and the eastern edge where stairs land. The
// helpers spots() and grove() below already avoid those places.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from "../lib/three.js";
import { CONFIG } from "../config.js";
import { polar } from "./level.js";
import { makeLabel } from "../engine/labels.js";
import { easeOut, easeOutBack } from "../engine/util.js";
import { createStreamMaterial } from "../engine/water.js";
import {
  G, mat, basic, part, shade, rock, tree, bush, fern, treeOfLife, treeOfKnowledge,
  thorns, scatterInstances, waterfall, godRays,
  cloud, orb, animal, birds, fish, figure, serpent, cherub, flamingSword,
} from "./props.js";

// ── skies & atmospheric lighting ────────────────────────────────────────────
// Each atmosphere maps onto a real 360° sky panorama (`sky`), plus colour tint,
// fog, sun angle/strength, ocean deep tint, and starfield opacity.
export const ATMOS = {
  void:       { sky: "void",       skyTint: 0x8a9ac0, skyExposure: 0.72, top: 0x050814, mid: 0x0e1528, bot: 0x03050c, fog: 0x0b1122, near: 18, far: 115, hemi: 0.75, hemiSky: 0x5d72a8, hemiGround: 0x161926, sun: 0.12, sunColor: 0x8ea8e0, sunX: -20, sunY: 50, sunZ: 30, water: 0x050914, stars: 0 },
  firstLight: { sky: "firstLight", skyTint: 0xfff5e0, skyExposure: 1.12, top: 0x7cb0e6, mid: 0xffe6b0, bot: 0xf0cf92, fog: 0xf0d9ad, near: 46, far: 245, hemi: 2.05, hemiSky: 0xfff4d8, hemiGround: 0x9b8b72, sun: 2.25, sunColor: 0xffefc6, sunX: -54, sunY: 48, sunZ: 34, water: 0x265c8c, stars: 0 },
  day:        { sky: "day",        skyTint: 0xffffff, skyExposure: 1.06, top: 0x4592e0, mid: 0xcbe6fc, bot: 0xb2d8f4, fog: 0xc7e0f4, near: 55, far: 260, hemi: 2.05, hemiSky: 0xeaf5ff, hemiGround: 0x7e8f76, sun: 2.35, sunColor: 0xfffaf0, sunX: -36, sunY: 74, sunZ: 44, water: 0x1d629c, stars: 0 },
  dusk:       { sky: "dusk",       skyTint: 0xffe8da, skyExposure: 1.02, top: 0x131b46, mid: 0xe09668, bot: 0x4a3856, fog: 0x5e4d6c, near: 42, far: 235, hemi: 1.35, hemiSky: 0x9aa6e4, hemiGround: 0x645060, sun: 1.45, sunColor: 0xffb276, sunX: -66, sunY: 32, sunZ: 28, water: 0x182b52, stars: 0.95 },
  eden:       { sky: "eden",       skyTint: 0xfff7e2, skyExposure: 1.08, top: 0x6cb8eb, mid: 0xffecc0, bot: 0xf2d69c, fog: 0xf4dfa9, near: 48, far: 240, hemi: 2.10, hemiSky: 0xfff5d8, hemiGround: 0x8ea066, sun: 2.45, sunColor: 0xffecc0, sunX: -54, sunY: 48, sunZ: 36, water: 0x2c82b5, stars: 0 },
  edenGold:   { sky: "eden",       skyTint: 0xffeac0, skyExposure: 1.10, top: 0x74b2e0, mid: 0xffd78c, bot: 0xefc07c, fog: 0xf2cf92, near: 44, far: 225, hemi: 2.05, hemiSky: 0xffecc2, hemiGround: 0x909b62, sun: 2.55, sunColor: 0xffdf9a, sunX: -58, sunY: 42, sunZ: 34, water: 0x2e7daa, stars: 0 },
  uneasy:     { sky: "eden",       skyTint: 0xd4e2be, skyExposure: 0.86, top: 0x5684a4, mid: 0xd4c890, bot: 0xa49c6e, fog: 0xbab686, near: 36, far: 195, hemi: 1.45, hemiSky: 0xdde0b4, hemiGround: 0x5c6844, sun: 1.65, sunColor: 0xebd896, sunX: -48, sunY: 38, sunZ: -38, water: 0x326a82, stars: 0 },
  brink:      { sky: "fall",       skyTint: 0xebd0a8, skyExposure: 0.94, top: 0x3c5878, mid: 0xc99c68, bot: 0x7e664c, fog: 0x9b8262, near: 32, far: 180, hemi: 1.25, hemiSky: 0xcfc09c, hemiGround: 0x4c4a3a, sun: 1.45, sunColor: 0xffbe74, sunX: -62, sunY: 26, sunZ: -44, water: 0x264c64, stars: 0 },
  fallen:     { sky: "fall",       skyTint: 0x98aec8, skyExposure: 0.72, top: 0x161f32, mid: 0x46546e, bot: 0x242c3e, fog: 0x3a465c, near: 26, far: 165, hemi: 0.95, hemiSky: 0x8392b4, hemiGround: 0x2e3240, sun: 0.58, sunColor: 0x9eb2de, sunX: -40, sunY: 44, sunZ: 30, water: 0x152238, stars: 0.2 },
  night:      { sky: "fall",       skyTint: 0x8698be, skyExposure: 0.64, top: 0x0e1528, mid: 0x2e3c5c, bot: 0x182034, fog: 0x26314a, near: 24, far: 160, hemi: 0.90, hemiSky: 0x7d8cb8, hemiGround: 0x282d42, sun: 0.50, sunColor: 0x95aae2, sunX: -36, sunY: 42, sunZ: 34, water: 0x101a30, stars: 0.55 },
  promise:    { sky: "fall",       skyTint: 0xffd2a8, skyExposure: 0.96, top: 0x1b2750, mid: 0xe09e66, bot: 0x52405a, fog: 0x705d72, near: 34, far: 210, hemi: 1.25, hemiSky: 0xb2b6e2, hemiGround: 0x504248, sun: 1.25, sunColor: 0xffc688, sunX: 52, sunY: 20, sunZ: -64, water: 0x1e3054, stars: 0.72 },
};

// ── helpers ─────────────────────────────────────────────────────────────────

// Safe places for tall props, as [from, to] angles clockwise from north.
const SECTORS = [[-150, -46], [84, 106], [138, 156]];
const FRUIT = [0xff9f3d, 0xe84245, 0xffd84a, 0x9e5cd8];

/** Pick `n` well-spaced spots on terrace k, away from the path. */
function spots(e, k, n, o = {}) {
  const t = e.T[k], out = [];
  const sectors = o.sectors || SECTORS;
  const total = sectors.reduce((s, x) => s + (x[1] - x[0]), 0);
  for (let guard = 0; out.length < n && guard < n * 50; guard++) {
    let pickAt = e.rand() * total, s = sectors[0];
    for (const x of sectors) { if (pickAt < x[1] - x[0]) { s = x; break; } pickAt -= x[1] - x[0]; }
    const p = polar(t, e.rand.range(s[0], s[1]), e.rand.range(o.d0 ?? 0.42, o.d1 ?? 0.86) * t.r);
    const far = (q, d) => Math.hypot(q.x - p.x, q.z - p.z) > d;
    if (out.every((q) => far(q, o.gap ?? 2.7)) && (o.avoid || []).every((q) => far(q, q.r))) out.push(p);
  }
  return out;
}

/** Plant `n` trees on terrace k, with subtle natural breeze sway. */
function grove(e, k, n, make, o) {
  const list = spots(e, k, n, o).map((p) => {
    const obj = make();
    obj.rotation.y = e.rand() * 6.28;
    return e.place(obj, p);
  });
  const swayable = list.filter((obj) => obj.userData.crown);
  if (swayable.length) {
    e.tick((t) => swayable.forEach((obj, i) => {
      const c = obj.userData.crown;
      c.rotation.z = Math.sin(t * 0.9 + i * 1.7) * 0.024;
      c.rotation.x = Math.cos(t * 0.75 + i * 2.3) * 0.018;
    }));
  }
  return list;
}

/** Lush arched grass blades, delicate wildflowers, and optional botanical ferns. */
function carpet(e, t, o = {}) {
  const g = new THREE.Group();
  g.position.y = t.y;
  const spot = () => { const a = e.rand() * 6.28, d = Math.sqrt(e.rand()) * t.r * 0.93; return [t.x + Math.cos(a) * d, t.z + Math.sin(a) * d]; };
  const grass = o.grass ?? 160, flowers = o.flowers ?? 60;
  if (grass) g.add(scatterInstances(G.blade(), grass, () => {
    const [x, z] = spot(), s = e.rand.range(0.28, 0.56);
    return {
      x, y: 0.01, z, sx: e.rand.range(0.85, 1.3), sy: s, sz: 1,
      ry: e.rand() * 6.28, rz: e.rand.range(-0.14, 0.14),
      color: shade(o.grassColor ?? 0x56a346, e.rand.range(-0.07, 0.07)),
    };
  }));
  if (flowers) g.add(scatterInstances(G.sphere(6, 5), flowers, () => {
    const [x, z] = spot();
    const s = e.rand.range(0.06, 0.11);
    return {
      x, y: e.rand.range(0.11, 0.20), z, sx: s, sy: s * 0.72, sz: s,
      color: e.rand.pick(o.petals ?? [0xfffef4, 0xffdc56, 0xff9ec2, 0xcab6ff, 0x9cd8ff]),
    };
  }));
  const ferns = o.ferns ?? 0;
  if (ferns) {
    for (const p of spots(e, t.k, ferns, { gap: 1.5, d0: 0.52, d1: 0.90, sectors: [[-160, -35], [75, 162]] })) {
      const f = fern(e.rand, shade(o.grassColor ?? 0x4ea042, e.rand.range(-0.05, 0.05)));
      f.position.set(p.x, 0, p.z);
      g.add(f);
    }
  }
  e.add(g);
  return g;
}

/** Make animals walk in small circles around their home spots. */
function roam(e, herd) {
  e.tick((t) => herd.forEach((an, i) => {
    if (!an.group.visible) return;
    const w = t * 0.4 + i * 2.1, r = an.range ?? 1.4;
    an.group.position.set(an.home.x + Math.cos(w) * r, an.home.y, an.home.z + Math.sin(w) * r);
    an.group.rotation.y = Math.atan2(Math.sin(w), -Math.cos(w));
    an.legs.forEach((leg, j) => { leg.rotation.x = Math.sin(t * 5 + (j === 0 || j === 3 ? 0 : Math.PI)) * 0.42; });
  }));
}

/** Scale something in from nothing with a little bounce. */
function popIn(e, obj, delay = 0, seconds = 0.8) {
  const full = obj.scale.clone();
  obj.visible = true;
  obj.scale.copy(full).multiplyScalar(0.01);
  e.tween(seconds, (k) => obj.scale.copy(full).multiplyScalar(Math.max(0.01, k)), { delay, ease: easeOutBack });
}

/** Attach an animated sunlit waterfall plunging off terrace `t` at `angleDeg`. */
function addWaterfall(e, t, angleDeg, height, width) {
  const wf = waterfall(height, width);
  const edge = polar(t, angleDeg, t.r - 0.15, -0.05);
  wf.group.position.set(edge.x, edge.y, edge.z);
  wf.group.rotation.y = Math.PI - (angleDeg * Math.PI) / 180;
  e.add(wf.group);
  e.tick((time) => wf.update(time));
  // Soft rising mist at the waterfall splash below
  e.soft.addEmitter(5, () => ({
    x: edge.x + Math.sin((angleDeg * Math.PI) / 180) * 1.4 + e.rand.range(-width * 0.5, width * 0.5),
    y: edge.y - height + e.rand.range(0.2, 2.2),
    z: edge.z - Math.cos((angleDeg * Math.PI) / 180) * 1.4 + e.rand.range(-0.8, 0.8),
    vy: e.rand.range(0.35, 0.9), life: 3.4, size: 1.8, endSize: 4.2, color: 0xe6f6ff, alpha: 0.16,
  }));
  return wf;
}

const stand = (obj, p, ry = 0) => { obj.position.set(p.x, p.y, p.z); obj.rotation.y = ry; return obj; };
const SIGN = { size: 0.36, bg: "rgba(11,16,36,0.8)", color: "#fff3c4", maxWidth: 520 };

// ── the nine scenes ─────────────────────────────────────────────────────────
export const ENV = {
  // 1 · LIGHT & SEPARATION ─ primordial dark deep, then first light and parted skies.
  1: {
    theme: { top: 0x8a92a4, side: 0x6c7488, topSurface: "rock", sideSurface: "rock", stone: 0xaab4ca, stoneGlow: 0x6c96ff },
    atmos: "void", music: "void",
    build(e) {
      const [T0, T1] = e.T, R = e.rand;
      for (const k of [0, 1]) for (const p of spots(e, k, 6, { gap: 3.4 })) {
        const r = rock(R, 0x8f98ab);
        r.scale.multiplyScalar(1.65);
        r.position.set(p.x, p.y + 0.15, p.z);
        e.add(r);
      }
      // Volumetric shafts of First Light descending onto Terrace 0
      const rays = godRays(0xfff1c4, 6, 40, 26);
      rays.group.position.set(T0.x - 2, T0.y + 2, T0.z - 6);
      rays.setOpacity(0);
      rays.group.visible = false;
      e.add(rays.group);
      e.tick((t) => { if (rays.group.visible) rays.update(t); });

      // A breath of mist moving over the face of the waters
      e.soft.addEmitter(7, () => ({
        x: R.range(-36, 36), y: CONFIG.layout.waterY + 0.9, z: R.range(-48, 48),
        vx: R.range(-0.55, 0.55), vy: 0.12, life: 7, size: 6.5, endSize: 11, color: 0x9ab0e0, alpha: 0.11,
      }));
      const clouds = [];
      for (let i = 0; i < 9; i++) {
        const c = cloud(R);
        stand(c, polar(T1, i * 42 + 18, T1.r + R.range(6, 22), R.range(-2, 7)), R() * 3);
        c.visible = false;
        e.add(c); clouds.push(c);
      }
      e.tick((t) => clouds.forEach((c, i) => {
        if (c.visible) c.position.y += Math.sin(t * 0.4 + i) * 0.002;
      }));

      e.beat("reach0", (instant) => {
        e.atmos("firstLight", instant ? 0 : 3.2);
        e.music("peace");
        rays.group.visible = true;
        if (instant) { rays.setOpacity(0.14); return; }
        e.sfx("light");
        e.flash("#fff6dc", 1.8);
        e.tween(2.8, (k) => rays.setOpacity(0.16 * k));
        for (let i = 0; i < 4; i++) e.after(i * 0.2, () => e.glow.burst(T0.x, T0.y + 15, T0.z - 8, {
          count: 75, speed: 14 + i * 7, life: 2.5, size: 1.2, color: i % 2 ? 0xfff6da : 0xffd98a, drag: 0.8,
        }));
      });
      e.beat("resolve0", (instant) => {
        e.atmos("day", instant ? 0 : 3.8);
        clouds.forEach((c, i) => (instant ? (c.visible = true) : popIn(e, c, i * 0.22, 1.8)));
        if (instant) { rays.setOpacity(0.08); return; }
        e.tween(3, (k) => rays.setOpacity(0.16 - 0.08 * k));
        // The waters above are lifted from the waters below
        const lift = e.soft.addEmitter(45, () => ({
          x: R.range(-30, 30), y: CONFIG.layout.waterY + 1, z: R.range(-50, 30),
          vy: R.range(3, 6), life: 4.5, size: 3.2, endSize: 7.5, color: 0xffffff, alpha: 0.22,
        }));
        e.after(6, () => { lift.on = false; });
      });
    },
  },

  // 2 · LAND, PLANTS & STARS ─ primordial soil blooms into lush meadow, then cosmos shines.
  2: {
    theme: { top: 0xd8c3a8, side: 0xb6a48e, topSurface: "soil", sideSurface: "rock", stone: 0xd8ccb4, movingStone: true },
    atmos: "day", music: "peace",
    build(e) {
      const [T0, T1] = e.T, R = e.rand;
      // Real photographic meadow grass overlay discs that crossfade seamlessly over primordial soil
      const grassOverlays = [];
      const addGrassOverlay = (t) => {
        const gMat = mat(0xd8f0cb, { own: true, surface: "grass", repeat: 1, roughness: 0.88, normalScale: 0.9, transparent: true, opacity: 0, depthWrite: false });
        const geo = new THREE.CircleGeometry(t.r * 0.995, 36);
        geo.rotateX(-Math.PI / 2);
        const pos = geo.attributes.position, uv = geo.attributes.uv;
        for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 0.14 + 0.5, pos.getZ(i) * 0.14 + 0.5);
        geo.userData.own = true;
        const m = new THREE.Mesh(geo, gMat);
        m.position.set(t.x, t.y + 0.015, t.z);
        m.receiveShadow = true;
        m.visible = false;
        e.add(m);
        grassOverlays.push({ mesh: m, mat: gMat });
      };
      addGrassOverlay(T0); addGrassOverlay(T1); addGrassOverlay(e.pad);

      const sprouts = [], lawns = [];
      for (const k of [0, 1]) {
        lawns.push(carpet(e, e.T[k], { grass: 170, flowers: 65, ferns: k ? 5 : 7 }));
        sprouts.push(...grove(e, k, k ? 6 : 8, () => tree(R, { fruit: R() < 0.55 ? R.pick(FRUIT) : null, leaf: 0xc2ecaa })));
        for (const p of spots(e, k, 5, { gap: 1.8 })) sprouts.push(e.add(stand(bush(R, 0xb8e69e), p)));
      }
      sprouts.forEach((o) => o.scale.setScalar(0.01));
      lawns.forEach((o) => o.scale.set(1, 0.01, 1));
      const sun = orb(0xffdca0, 9.5, 76, 0.85); sun.position.set(-195, 28, -230);
      const moon = orb(0xf2f6ff, 5.2, 28, 0.55); moon.position.set(165, 96, -210);
      for (const o of [sun, moon]) { o.visible = false; e.add(o); }

      e.beat("reach0", (instant) => {
        grassOverlays.forEach((g) => { g.mesh.visible = true; });
        if (instant) {
          grassOverlays.forEach((g) => { g.mat.opacity = 1; });
          sprouts.forEach((o) => o.scale.setScalar(1));
          lawns.forEach((o) => o.scale.set(1, 1, 1));
          return;
        }
        e.sfx("open");
        e.tween(2.6, (k) => grassOverlays.forEach((g) => { g.mat.opacity = k; }));
        lawns.forEach((o) => e.tween(2.2, (k) => o.scale.set(1, Math.max(0.01, k), 1), { delay: 0.5 }));
        sprouts.forEach((o, i) => e.tween(1.15, (k) => o.scale.setScalar(Math.max(0.01, k)), { delay: 0.9 + i * 0.08, ease: easeOutBack }));
      });
      e.beat("resolve0", (instant) => {
        e.atmos("dusk", instant ? 0 : 4.5);
        sun.visible = moon.visible = true;
        if (instant) return;
        e.sfx("open");
        for (const o of [sun, moon]) {
          const { mat: m, halo } = o.userData, a = halo.material.opacity;
          e.tween(4, (k) => { m.opacity = k; halo.material.opacity = a * k; });
        }
      });
    },
  },

  // 3 · CREATURES & HUMANITY ─ sunlit crystal pond with leaping fish, soaring birds, creatures & mankind.
  3: {
    theme: { top: 0xd8efc8, side: 0xc2b29a, topSurface: "grass", sideSurface: "rock", stone: 0xdcd0b8 },
    atmos: "day", music: "peace",
    build(e) {
      const [T0, T1] = e.T, R = e.rand;
      carpet(e, T0, { grass: 170, flowers: 70, ferns: 7 });
      carpet(e, T1, { grass: 140, flowers: 60, ferns: 5 });

      // Crystal Creation Pond with animated water ripples and mossy shore stones
      const pond = polar(T0, -96, 6.2);
      const pondWater = createStreamMaterial({ color: 0x3ba6df, flowX: 0.08, flowY: 0.06, alpha: 0.92, foam: false });
      e.add(part(G.ring(0.84), mat(0xd8ccb0, { surface: "stone", roughness: 0.8 }), 4.0, 1, 4.0, pond.x, pond.y + 0.03, pond.z));
      e.add(part(G.disc(), pondWater, 3.55, 1, 3.55, pond.x, pond.y + 0.05, pond.z));
      e.tick((t) => { pondWater.uniforms.uTime.value = t; });
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.2;
        const st = rock(R, 0xbab6a8);
        st.scale.multiplyScalar(0.55);
        st.position.set(pond.x + Math.cos(a) * 3.85, pond.y, pond.z + Math.sin(a) * 3.85);
        e.add(st);
      }

      grove(e, 0, 5, () => tree(R, { leaf: 0xc2eba8 }), { avoid: [{ ...pond, r: 5.6 }] });
      grove(e, 1, 4, () => tree(R, { fruit: R.pick(FRUIT), leaf: 0xc2eba8 }), { sectors: [[136, 158], [-152, -124]] });
      addWaterfall(e, T1, -120, 13, 2.0);

      const fishes = fish(5); stand(fishes.group, pond); fishes.group.visible = false; e.add(fishes.group);
      const flock = birds(10, 0xfcf8ef); stand(flock.group, polar(T0, 0, 4)); flock.group.visible = false; e.add(flock.group);
      e.tick((t) => { if (flock.group.visible) { flock.update(t); fishes.update(t); } });

      const herd = [["sheep", -100, 5.6], ["sheep", -78, 7.2], ["deer", 95, 5.8], ["lion", -58, 6.6]].map(([kind, a, d]) => {
        const an = animal(kind);
        an.home = polar(T1, a, d); an.range = 1.25;
        an.group.visible = false;
        e.add(an.group);
        return an;
      });
      roam(e, herd);
      const adam = stand(figure({ scale: 1.05 }), polar(T1, -30, 4.6), 2.6);
      const eve = stand(figure({ scale: 0.98, long: true, hair: 0x3a2416 }), polar(T1, -44, 5.2), 2.4);
      for (const f of [adam, eve]) { f.visible = false; e.add(f); }

      e.beat("reach0", (instant) => {
        flock.group.visible = fishes.group.visible = true;
        if (instant) return;
        e.sfx("open");
        e.glow.burst(pond.x, pond.y + 0.4, pond.z, { count: 44, color: 0xcdeeff, speed: 5, up: 4, gravity: 7, size: 0.4 });
      });
      e.beat("resolve0", (instant) => {
        e.atmos("edenGold", instant ? 0 : 4);
        herd.forEach((a) => { a.group.visible = true; });
        if (instant) { adam.visible = eve.visible = true; return; }
        e.sfx("open");
        [adam, eve].forEach((f, i) => {
          popIn(e, f, 3.2 + i * 0.5);
          e.after(3.2 + i * 0.5, () => e.glow.burst(f.position.x, f.position.y + 1.2, f.position.z, { count: 45, color: 0xffe9b0, speed: 4, life: 1.5 }));
        });
      });
    },
  },

  // 4 · THE GARDEN IS PLANTED ─ golden-hour Eden paradise with sunbeams, waterfalls & four parting rivers.
  4: {
    theme: { top: 0xdaf2c8, side: 0xc4b094, topSurface: "grass", sideSurface: "rock", stone: 0xe2d4b8 },
    atmos: "eden", music: "eden",
    build(e) {
      const [T0, T1] = e.T, R = e.rand;
      carpet(e, T0, { grass: 200, flowers: 95, ferns: 9 });
      carpet(e, T1, { grass: 170, flowers: 80, ferns: 7 });
      const forming = polar(T0, -62, 4.8);
      grove(e, 0, 9, () => tree(R, { fruit: R.pick(FRUIT), leaf: 0xc4efa8 }), { avoid: [{ ...forming, r: 3.2 }] });
      grove(e, 1, 6, () => tree(R, { fruit: R.pick(FRUIT), leaf: 0xc4efa8 }));
      for (const k of [0, 1]) for (const p of spots(e, k, 6, { gap: 1.8 })) e.add(stand(bush(R, 0xb8e69a), p));

      // Golden volumetric sunbeams slanting across the Garden of Eden
      const rays = godRays(0xffefc0, 5, 34, 24);
      rays.group.position.set(T0.x - 4, T0.y + 1, T0.z - 8);
      rays.setOpacity(0.11);
      e.add(rays.group);
      e.tick((t) => rays.update(t));

      // Flowing sparkling stream across Terrace 0 with cascading waterfalls off both edges
      const streamMat = createStreamMaterial({ color: 0x4dbbe8, flowX: 0, flowY: -0.52, alpha: 0.88, foam: true });
      const streamGeo = new THREE.PlaneGeometry(1.75, 22.8, 4, 16);
      streamGeo.rotateX(-Math.PI / 2);
      streamGeo.rotateY(Math.PI / 2);
      streamGeo.userData.own = true;
      const stream = new THREE.Mesh(streamGeo, streamMat);
      stream.position.set(T0.x, T0.y + 0.04, T0.z + 3.6);
      e.add(stream);
      e.tick((t) => { streamMat.uniforms.uTime.value = t; });

      // Two cascading waterfalls pouring off the Garden terrace cliffs into sparkling mist
      addWaterfall(e, T0, -108, 9.5, 2.0);
      addWaterfall(e, T0, 108, 9.5, 2.0);
      addWaterfall(e, T1, -135, 14.5, 2.4);

      // Soaring doves high over Eden
      const doves = birds(6, 0xfffcf2);
      stand(doves.group, polar(T0, 0, 2));
      e.add(doves.group);
      e.tick((t) => doves.update(t, 14, 11.5));

      const adam = stand(figure({ scale: 1.05 }), forming, 1.2);
      adam.visible = false; e.add(adam);

      // The crystal spring and the four rivers that leave Eden
      const rivers = new THREE.Group();
      stand(rivers, polar(T1, 0, 0, 0.04));
      const riverMat = createStreamMaterial({ color: 0x58c6f2, flowY: -0.6, alpha: 0.9, foam: true });
      e.tick((t) => { riverMat.uniforms.uTime.value = t; });
      rivers.add(part(G.ring(0.84), mat(0xe2d5b8, { surface: "stone" }), 2.5, 1, 2.5, 0, -0.01, 0));
      rivers.add(part(G.disc(), riverMat, 2.2, 1, 2.2));
      for (const a of [45, 135, 225, 315]) {
        const len = T1.r - 2.0, rad = (a * Math.PI) / 180;
        const rGeo = new THREE.PlaneGeometry(1.3, len, 2, 10);
        rGeo.rotateX(-Math.PI / 2);
        rGeo.userData.own = true;
        const s = new THREE.Mesh(rGeo, riverMat);
        s.position.set(Math.sin(rad) * (1.6 + len / 2), 0, -Math.cos(rad) * (1.6 + len / 2));
        s.rotation.y = Math.PI - rad;
        rivers.add(s);
      }
      rivers.visible = false; e.add(rivers);

      e.glow.addEmitter(8, () => ({ // drifting golden pollen motes in sunbeams
        x: R.range(-15, 15), y: R.range(0.5, 10), z: R.range(T1.z - 9, T0.z + 12),
        vx: R.range(-0.3, 0.3), vy: 0.16, life: 5.2, size: 0.24, color: 0xfff0b0, alpha: 0.78,
      }));

      e.beat("reach0", (instant) => {
        if (instant) { adam.visible = true; return; }
        // Dust gathers, and then there is a man
        const dust = e.soft.addEmitter(60, () => {
          const a = R() * 6.28, d = R.range(0.3, 1.8);
          return { x: forming.x + Math.cos(a) * d, y: forming.y + 0.1, z: forming.z + Math.sin(a) * d, vx: -Math.cos(a) * 0.8, vy: R.range(0.8, 2), vz: -Math.sin(a) * 0.8, life: 1.3, size: 0.35, color: 0xcbb389, alpha: 0.7 };
        });
        e.after(1.7, () => {
          dust.on = false;
          popIn(e, adam);
          e.sfx("open");
          e.glow.burst(forming.x, forming.y + 1.3, forming.z, { count: 55, color: 0xffe9b0, speed: 4.5, life: 1.5 });
        });
      });
      e.beat("resolve0", (instant) => {
        rivers.visible = true;
        if (instant) return;
        rivers.scale.setScalar(0.05);
        e.tween(2.4, (k) => rivers.scale.setScalar(Math.max(0.05, k)), { delay: 2.6, ease: easeOut });
      });
    },
  },

  // 5 · THE ANIMALS & EVE ─ sunlit wildflower meadow in Eden; approach each sculpted animal to hear its name.
  5: {
    theme: { top: 0xdff5cc, side: 0xc4b094, topSurface: "grass", sideSurface: "rock", stone: 0xe2d4b8, movingStone: true },
    atmos: "eden", music: "eden",
    build(e) {
      const [T0, T1] = e.T, R = e.rand;
      carpet(e, T0, { grass: 190, flowers: 105, ferns: 8, grassColor: 0x62b24e });
      carpet(e, T1, { grass: 160, flowers: 95, ferns: 6, grassColor: 0x62b24e });
      const line = [["lion", -128, 7.2], ["sheep", 144, 7.0], ["elephant", -86, 7.6], ["giraffe", 97, 7.2], ["deer", -52, 8.0]];
      const homes = line.map(([, a, d]) => ({ ...polar(T0, a, d), r: 3.4 }));
      grove(e, 0, 5, () => tree(R, { leaf: 0xc8f0ac, fruit: R() < 0.5 ? R.pick(FRUIT) : null }), { avoid: homes, d0: 0.62, d1: 0.9 });
      grove(e, 1, 5, () => tree(R, { fruit: R.pick(FRUIT), leaf: 0xc8f0ac }), { sectors: [[-150, -70], [138, 156]] });

      const rays = godRays(0xfff1c4, 4, 34, 22);
      rays.group.position.set(T0.x - 3, T0.y + 1, T0.z - 6);
      rays.setOpacity(0.10);
      e.add(rays.group);
      e.tick((t) => rays.update(t));
      addWaterfall(e, T0, -142, 9.5, 1.9);

      line.forEach(([kind], i) => {
        const an = animal(kind), home = homes[i];
        stand(an.group, home, home.x < T0.x ? -Math.PI / 2 : Math.PI / 2); // face the path
        e.add(an.group);
        const box = new THREE.Box3().setFromObject(an.group);
        const name = makeLabel(kind, { size: 0.5, bg: "rgba(11,16,36,0.84)", color: "#fff3c4", border: "#f7c95c" });
        name.position.set(home.x, box.max.y + 0.85, home.z);
        name.visible = false;
        e.add(name);
        e.tick((t) => { an.group.position.y = home.y + Math.abs(Math.sin(t * 1.6 + i * 1.3)) * 0.04; });
        // Adam gives the name when you come close
        e.near(home, 5.4, () => {
          popIn(e, name, 0, 0.5);
          e.sfx("step");
          e.glow.burst(home.x, box.max.y + 0.6, home.z, { count: 18, color: 0xffe9a6, speed: 2.5, life: 0.9, size: 0.28 });
          e.tween(0.5, (k) => { an.group.position.y = home.y + Math.sin(k * Math.PI) * 0.45; });
        });
      });

      const adam0 = stand(figure({ scale: 1.05 }), polar(T0, 166, 7.4), 0.4);
      e.add(adam0);
      const adam = stand(figure({ scale: 1.05 }), polar(T1, -32, 4.6), 2.6);
      const eve = stand(figure({ scale: 0.98, long: true, hair: 0x3a2416 }), polar(T1, -47, 5.0), 2.3);
      for (const f of [adam, eve]) { f.visible = false; e.add(f); }

      e.beat("resolve0", (instant) => {
        adam0.visible = false;
        if (instant) { adam.visible = eve.visible = true; return; }
        e.glow.burst(adam0.position.x, adam0.position.y + 1.2, adam0.position.z, { count: 30, color: 0xffe9b0, speed: 3 });
        popIn(e, adam, 3.0); popIn(e, eve, 3.6);
        e.after(3.6, () => { e.sfx("open"); e.glow.burst(eve.position.x, eve.position.y + 1.2, eve.position.z, { count: 50, color: 0xffe9b0, speed: 4.5, life: 1.5 }); });
        const petals = e.soft.addEmitter(16, () => ({ // blossom on the air
          x: T1.x + R.range(-9, 9), y: T1.y + R.range(6, 9), z: T1.z + R.range(-9, 9),
          vx: R.range(-0.5, 0.5), vy: -0.9, vz: R.range(-0.3, 0.3), life: 7, size: 0.26, endSize: 0.26, color: R.pick([0xffd6e4, 0xffffff, 0xffe9b0]), alpha: 0.95,
        }));
        e.after(20, () => { petals.on = false; });
      });
    },
  },

  // 6 · THE TWO TREES ─ sacred heart of Eden: luminous Tree of Life & shadowed Tree of Knowledge.
  6: {
    theme: { top: 0xd8efc4, side: 0xc0aa8c, topSurface: "grass", sideSurface: "rock", stone: 0xe2d4b8 },
    atmos: "edenGold", music: "eden",
    build(e) {
      const [T0, T1, T2] = e.T, R = e.rand;
      carpet(e, T0, { grass: 180, flowers: 85, ferns: 7 });
      carpet(e, T1, { grass: 170, flowers: 85, ferns: 6 });
      carpet(e, T2, { grass: 140, flowers: 65, ferns: 5 });
      grove(e, 0, 8, () => tree(R, { fruit: R.pick(FRUIT), leaf: 0xc0eca4 }));
      grove(e, 2, 4, () => tree(R, { fruit: R.pick(FRUIT), leaf: 0xc0eca4 }));

      const life = e.put(treeOfLife(), 1, -90, 5.0);
      const know = e.put(treeOfKnowledge(), 1, 90, 5.0);
      know.rotation.y = Math.PI; // its low branch reaches toward the path

      // Crystal living water pool shimmering beneath the Tree of Life
      const springMat = createStreamMaterial({ color: 0x72d4f8, flowX: 0.05, flowY: 0.05, alpha: 0.85 });
      e.add(part(G.disc(), springMat, 2.5, 1, 2.5, life.position.x, T1.y + 0.04, life.position.z));
      e.tick((t) => { springMat.uniforms.uTime.value = t; });

      // Volumetric golden light beams pouring down over the Tree of Life
      const rays = godRays(0xffecaa, 5, 36, 18);
      rays.group.position.set(life.position.x, T1.y + 1, life.position.z - 2);
      rays.setOpacity(0.13);
      e.add(rays.group);
      e.tick((t) => rays.update(t));
      addWaterfall(e, T1, -135, 14, 2.2);

      const lifeSign = makeLabel("The tree of life", SIGN);
      lifeSign.position.set(life.position.x + 1.6, T1.y + 3.2, life.position.z + 1.8);
      const knowSign = makeLabel("The tree of the knowledge\nof good and evil", SIGN);
      knowSign.position.set(know.position.x - 1.6, T1.y + 3.2, know.position.z + 1.8);
      e.add(lifeSign); e.add(knowSign);

      e.glow.addEmitter(13, () => { // light rises from the tree of life
        const a = R() * 6.28, d = R.range(0.5, 3.4);
        return { x: life.position.x + Math.cos(a) * d, y: T1.y + R.range(1, 8), z: life.position.z + Math.sin(a) * d, vy: 0.72, life: 3, size: 0.3, color: 0xffe9a6 };
      });
      e.add(stand(figure({ scale: 1.05 }), polar(T1, -128, 6.6), 0.9));
      e.add(stand(figure({ scale: 0.98, long: true, hair: 0x3a2416 }), polar(T1, -140, 7.3), 1.1));

      e.beat("resolve1", (instant) => {
        if (!instant) e.glow.burst(life.position.x, T1.y + 7, life.position.z, { count: 90, color: 0xfff0c0, speed: 8, life: 2.2, size: 0.5 });
      });
    },
  },

  // 7 · THE SERPENT'S QUESTION ─ the light turns uneasy; whispers circle the tree.
  7: {
    theme: { top: 0xc2d8aa, side: 0xa6947c, topSurface: "grass", sideSurface: "rock", stone: 0xcac4b0 },
    atmos: "uneasy", music: "uneasy",
    build(e) {
      const [T0, T1, T2] = e.T, R = e.rand;
      carpet(e, T0, { grass: 140, flowers: 30, ferns: 5, grassColor: 0x4e8e44 });
      carpet(e, T1, { grass: 120, flowers: 25, ferns: 4, grassColor: 0x4e8e44 });
      carpet(e, T2, { grass: 100, flowers: 20, grassColor: 0x4e8e44 });
      const know = e.put(treeOfKnowledge(), 0, -58, 6.4);
      const spot = { x: know.position.x, z: know.position.z, r: 6 };
      grove(e, 0, 5, () => tree(R, { leaf: 0x9ec88c }), { avoid: [spot] });
      grove(e, 1, 5, () => tree(R, { leaf: 0x9ec88c, fruit: R.pick(FRUIT) }));
      grove(e, 2, 3, () => tree(R, { leaf: 0x9ec88c }));

      const snake = serpent();
      snake.group.position.copy(know.position).add(know.userData.limbTip).add(new THREE.Vector3(0, 0.25, 0));
      e.add(snake.group);
      e.tick((t) => snake.update(t));
      e.add(stand(figure({ scale: 0.98, long: true, hair: 0x3a2416 }), { x: know.position.x + 3.4, y: T0.y, z: know.position.z + 2.6 }, 0.9));

      e.glow.addEmitter(6, () => ({ // something is off in the air around the tree
        x: know.position.x + R.range(-5, 5), y: T0.y + R.range(1, 8), z: know.position.z + R.range(-5, 5),
        vy: 0.3, life: 3.5, size: 0.26, color: 0x8dffb5, alpha: 0.6,
      }));
      e.beat("reach0", (instant) => { if (!instant) e.sfx("whisper"); });
      e.beat("resolve0", (instant) => { e.music("tense"); e.atmos("brink", instant ? 0 : 5); });
    },
  },

  // 8 · THE CHOICE AT THE TREE ─ after the choice the garden goes cold.
  8: {
    theme: { top: 0xb8ce9e, side: 0x9c8872, topSurface: "grass", sideSurface: "rock", stone: 0xc2bcb0, movingStone: true },
    atmos: "brink", music: "tense",
    build(e) {
      const [T0, T1] = e.T, R = e.rand;
      carpet(e, T0, { grass: 130, flowers: 25, ferns: 4, grassColor: 0x4c8642 });
      carpet(e, T1, { grass: 110, flowers: 15, grassColor: 0x4c8642 });
      const know = e.put(treeOfKnowledge(), 0, -55, 5.8);
      const U = know.userData;
      grove(e, 0, 5, () => tree(R, { leaf: 0x98be84 }), { avoid: [{ x: know.position.x, z: know.position.z, r: 6.5 }] });
      grove(e, 1, 6, () => tree(R, { leaf: 0x98be84 }));

      const snake = serpent();
      snake.group.position.copy(know.position).add(U.limbTip).add(new THREE.Vector3(0, 0.25, 0));
      e.add(snake.group);
      const eve = stand(figure({ scale: 0.98, long: true, hair: 0x3a2416 }), { x: know.position.x + 2.9, y: T0.y, z: know.position.z + 1.9 }, 0.6);
      const adam = stand(figure({ scale: 1.05 }), { x: know.position.x + 1.4, y: T0.y, z: know.position.z + 4.2 }, 0.3);
      e.add(eve); e.add(adam);

      let fallen = false;
      e.tick((t) => {
        snake.update(t);
        if (!fallen) U.nearGlow.material.opacity = 0.55 + Math.sin(t * 3) * 0.25; // the fruit seems to beckon
      });
      const green = new THREE.Color(0xb8ce9e), grey = new THREE.Color(0x7c8674);
      const tops = [T0.topMat, T1.topMat, e.pad.topMat];

      e.beat("resolve0", (instant) => {
        fallen = true;
        e.music("fallen");
        e.atmos("fallen", instant ? 0 : 6);
        const settle = () => {
          U.near.visible = false; U.nearGlow.visible = false; U.fruitMat.emissiveIntensity = 0.05;
          eve.userData.setGlow(0); adam.userData.setGlow(0);
          snake.group.visible = false;
          tops.forEach((m) => m.color.copy(grey));
        };
        if (instant) return settle();
        e.sfx("fall");
        e.tween(1.2, (k) => { U.near.scale.setScalar(Math.max(0.01, 0.27 * (1 - k))); U.nearGlow.material.opacity = 0.6 * (1 - k); });
        e.tween(4.5, (k) => { // the light they wore goes out
          eve.userData.setGlow(1 - k); adam.userData.setGlow(1 - k);
          U.fruitMat.emissiveIntensity = 0.48 - 0.43 * k;
          tops.forEach((m) => m.color.copy(green).lerp(grey, k));
        }, { delay: 1.2, done: settle });
        e.tween(1.5, (k) => snake.group.scale.setScalar(Math.max(0.01, 1 - k)), { delay: 2.5 });
        const leaves = e.soft.addEmitter(28, () => ({ // leaves begin to fall
          x: T0.x + R.range(-13, 13), y: T0.y + R.range(7, 11), z: T0.z + R.range(-13, 13),
          vx: R.range(-0.7, 0.7), vy: -1.3, vz: R.range(-0.4, 0.4), life: 6.5, size: 0.3, endSize: 0.3, color: R.pick([0x8a6a3a, 0x6d7a45, 0x9a7a3a]), alpha: 0.95,
        }));
        e.after(16, () => { leaves.on = false; });
      });
    },
  },

  // 9 · CONSEQUENCES & PROMISE ─ dusk, hiding, thorns, guarded gate, and a rising morning star.
  9: {
    theme: { top: 0x808e7c, side: 0x746c64, topSurface: "soil", sideSurface: "rock", stone: 0x8e96aa, stoneGlow: 0x5c72ae },
    atmos: "night", music: "fallen",
    build(e) {
      const [T0, T1, T2] = e.T, R = e.rand;
      const dull = 0x6e8c72, skins = 0x826244;
      carpet(e, T0, { grass: 100, flowers: 8, grassColor: 0x456b4c });
      carpet(e, T1, { grass: 50, flowers: 0, grassColor: 0x58624d });

      // The hiding place: a thicket on the west side
      const hide = polar(T0, -100, 7.4);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + 0.3, t = tree(R, { leaf: dull, h: R.range(3.6, 4.6) });
        t.rotation.y = R() * 6;
        e.place(t, { x: hide.x + Math.cos(a) * 2.4, y: T0.y, z: hide.z + Math.sin(a) * 2.4 });
      }
      grove(e, 0, 4, () => tree(R, { leaf: dull }), { sectors: [[84, 106], [138, 156], [-150, -128]], avoid: [{ ...hide, r: 5 }] });
      const hiding = [figure({ scale: 1.05 }), figure({ scale: 0.98, long: true, hair: 0x3a2416 })];
      hiding.forEach((f, i) => { f.userData.setGlow(0); f.userData.setRobe(0x527a3d); stand(f, { x: hide.x - 0.5 + i * 0.9, y: T0.y, z: hide.z + 0.3 }, 1.6); f.scale.y = 0.82; e.add(f); });

      // The LORD God walking in the garden in the cool of the day: a warm Presence of light
      const presence = orb(0xfff4d0, 0.45, 11, 0.78);
      const lamp = new THREE.PointLight(0xffe2a8, 48, 26, 2);
      presence.add(lamp);
      e.add(presence);
      e.tick((t) => {
        const u = (Math.sin(t * 0.22) + 1) / 2;
        presence.position.set(T0.x + 3.4 + Math.sin(t * 0.5) * 1.2, T0.y + 2.5 + Math.sin(t * 0.9) * 0.2, T0.z + 7 - u * 12);
      });

      // Thorns and thistles on the middle terrace, and the two in the garments God made
      for (const p of spots(e, 1, 14, { gap: 1.5, sectors: [[-160, -40], [80, 160]], d0: 0.3, d1: 0.9 })) e.add(stand(thorns(R), p, R() * 6));
      grove(e, 1, 3, () => tree(R, { leaf: 0x6a7a62, h: 3.4 }), { sectors: [[-150, -90]] });
      const clothed = [figure({ scale: 1.05 }), figure({ scale: 0.98, long: true, hair: 0x3a2416 })];
      clothed.forEach((f, i) => { f.userData.setGlow(0); f.userData.setRobe(skins); stand(f, polar(T1, -70 - i * 14, 5.2), 2.2); f.visible = false; e.add(f); });

      // The way out, guarded behind them
      const guards = [stand(cherub(), polar(T2, 140, 8.6), Math.PI), stand(cherub(), polar(T2, -140, 8.6), Math.PI)];
      const sword = stand(flamingSword(), polar(T2, 180, 5.6, 3.2));
      const exiles = [figure({ scale: 1.05 }), figure({ scale: 0.98, long: true, hair: 0x3a2416 })];
      exiles.forEach((f, i) => { f.userData.setGlow(0); f.userData.setRobe(skins); stand(f, polar(T2, -34 - i * 12, 5.4), 3.0); });
      const late = [...guards, sword, ...exiles];
      late.forEach((o) => { o.visible = false; e.add(o); });
      e.tick((t, dt) => {
        if (!sword.visible) return;
        sword.rotation.y = t * 2.4; sword.rotation.z = Math.sin(t * 1.3) * 0.6;
        if (Math.random() < dt * 30) e.glow.emit({ x: sword.position.x + R.range(-0.6, 0.6), y: sword.position.y + R.range(0.5, 3), z: sword.position.z + R.range(-0.6, 0.6), vy: 1.6, life: 0.7, size: 0.4, color: 0xff9a3a });
      });

      // The promise: a morning star rising beyond the garden
      const star = orb(0xfff3cf, 2.5, 50, 0.95);
      star.position.set(70, 8, -250);
      star.visible = false; e.add(star);

      e.beat("resolve0", (instant) => {
        hiding.forEach((f) => { f.visible = false; });
        if (instant) { clothed.forEach((f) => { f.visible = true; }); return; }
        clothed.forEach((f, i) => popIn(e, f, 3 + i * 0.4));
      });
      e.beat("resolve1", (instant) => {
        e.music("hope");
        e.atmos("promise", instant ? 0 : 5);
        star.visible = true;
        clothed.forEach((f) => { f.visible = false; });
        if (instant) { star.position.y = 74; late.forEach((o) => { o.visible = true; }); return; }
        e.sfx("promise");
        e.tween(10, (k) => { star.position.y = 8 + 66 * k; }, { ease: easeOut });
        late.forEach((o, i) => popIn(e, o, 3.7 + i * 0.25, 1));
      });
    },
  },
};
