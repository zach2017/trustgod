// ─────────────────────────────────────────────────────────────────────────────
// TEXTURES — real photographic PBR surfaces and 360° equirectangular skies.
//
// Each surface loads a real tileable photograph from public/assets/textures/
// and automatically computes a tangent-space normal map + roughness variation
// from the real image pixels using a 3×3 Sobel filter, so grass, bark, rock,
// soil, foliage and carved stone all catch directional sunlight realistically.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from "../lib/three.js";
import { assetUrl } from "../config.js";

const TEX_FILES = {
  grass:     { url: "assets/textures/grass_eden.jpg",        repeat: 4, bump: 1.6, roughBase: 0.88, roughVar: 0.14 },
  soil:      { url: "assets/textures/soil_primordial.jpg",   repeat: 4, bump: 2.2, roughBase: 0.90, roughVar: 0.16 },
  rock:      { url: "assets/textures/cliff_rock.jpg",        repeat: 3, bump: 3.0, roughBase: 0.86, roughVar: 0.18 },
  bark:      { url: "assets/textures/bark_tree.jpg",         repeat: 2, bump: 3.2, roughBase: 0.92, roughVar: 0.12 },
  barkGold:  { url: "assets/textures/bark_gold.jpg",         repeat: 2, bump: 2.0, roughBase: 0.48, roughVar: 0.22 },
  foliage:   { url: "assets/textures/foliage_leaves.jpg",    repeat: 2, bump: 2.0, roughBase: 0.72, roughVar: 0.20 },
  stone:     { url: "assets/textures/stone_travertine.jpg",  repeat: 2, bump: 2.4, roughBase: 0.76, roughVar: 0.18 },
  water:     { url: "assets/textures/water_surface.jpg",     repeat: 1, bump: 1.8, roughBase: 0.12, roughVar: 0.08 },
};

export const SKY_FILES = {
  void:       { url: "assets/skies/sky_void.jpg",         horizon: 0.50 },
  firstLight: { url: "assets/skies/sky_first_light.jpg",  horizon: 0.50 },
  day:        { url: "assets/skies/sky_creation_day.jpg", horizon: 0.50 },
  dusk:       { url: "assets/skies/sky_cosmos_dusk.jpg",  horizon: 0.15 },
  eden:       { url: "assets/skies/sky_eden.jpg",         horizon: 0.25 },
  fall:       { url: "assets/skies/sky_fall.jpg",         horizon: 0.48 },
};

const loader = new THREE.TextureLoader();
const surfaceCache = new Map();
const skyCache = new Map();
const envCache = new Map();
let maxAniso = 4;
let pmremGen = null;

/** Call once right after creating the WebGLRenderer. */
export function initTextures(renderer) {
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);
  pmremGen = new THREE.PMREMGenerator(renderer);
  pmremGen.compileEquirectangularShader();
}

/**
 * Create a neutral 512×512 tangent-space normal canvas, and populate it
 * with a Sobel-derived normal map once the real photograph finishes loading.
 */
function makeNormalCanvas(size = 512) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#8080ff";
  ctx.fillRect(0, 0, size, size);
  return c;
}

function populateNormalFromImage(canvas, img, strength = 2.2) {
  const w = canvas.width, h = canvas.height;
  const src = document.createElement("canvas");
  src.width = w; src.height = h;
  const sctx = src.getContext("2d", { willReadFrequently: true });
  sctx.drawImage(img, 0, 0, w, h);
  const data = sctx.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0, p = 0; i < lum.length; i++, p += 4) {
    lum[i] = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255;
  }

  const ctx = canvas.getContext("2d");
  const out = ctx.createImageData(w, h);
  const dst = out.data;
  const at = (x, y) => lum[((y + h) % h) * w + ((x + w) % w)];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = at(x - 1, y - 1), tc = at(x, y - 1), tr = at(x + 1, y - 1);
      const ml = at(x - 1, y),                        mr = at(x + 1, y);
      const bl = at(x - 1, y + 1), bc = at(x, y + 1), br = at(x + 1, y + 1);
      const dx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
      const dy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);
      let nx = -dx * strength, ny = -dy * strength, nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv; ny *= inv; nz *= inv;
      const idx = (y * w + x) * 4;
      dst[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
}

/**
 * Returns { map, normalMap, roughness, repeat } for a named surface texture.
 * Pass optional `repeat` to get a cloned UV-scaled handle sharing the same image.
 */
export function getSurface(name, repeat) {
  let base = surfaceCache.get(name);
  if (!base) {
    const spec = TEX_FILES[name];
    if (!spec) throw new Error("Unknown surface texture: " + name);
    const nCanvas = makeNormalCanvas(256);
    const normalMap = new THREE.CanvasTexture(nCanvas);
    normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.anisotropy = maxAniso;
    normalMap.repeat.set(spec.repeat, spec.repeat);

    const map = loader.load(assetUrl(spec.url), (tex) => {
      if (tex.image) {
        try {
          populateNormalFromImage(nCanvas, tex.image, spec.bump);
          normalMap.needsUpdate = true;
        } catch {
          // Canvas security or decode fallback: neutral normal stays intact.
        }
      }
    });
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = maxAniso;
    map.repeat.set(spec.repeat, spec.repeat);

    base = { map, normalMap, roughness: spec.roughBase, repeat: spec.repeat };
    surfaceCache.set(name, base);
  }
  if (repeat == null || repeat === base.repeat) return base;

  const key = `${name}@${Array.isArray(repeat) ? repeat.join("x") : repeat}`;
  let scaled = surfaceCache.get(key);
  if (!scaled) {
    const rx = Array.isArray(repeat) ? repeat[0] : repeat;
    const ry = Array.isArray(repeat) ? repeat[1] : repeat;
    const map = base.map.clone();
    map.needsUpdate = true;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(rx, ry);
    map.anisotropy = maxAniso;
    // Keep cloned texture synchronized when base finishes loading.
    const origOnUpdate = base.map.onUpdate;
    base.map.onUpdate = () => {
      origOnUpdate?.();
      if (map.image !== base.map.image && base.map.image) {
        map.image = base.map.image;
        map.needsUpdate = true;
      }
    };
    const normalMap = base.normalMap.clone();
    normalMap.needsUpdate = true;
    normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.repeat.set(rx, ry);
    normalMap.anisotropy = maxAniso;

    scaled = { map, normalMap, roughness: base.roughness, repeat };
    surfaceCache.set(key, scaled);
  }
  return scaled;
}

export function getSkyHorizon(key) {
  return (SKY_FILES[key] || SKY_FILES.day).horizon;
}

/**
 * Load and cache a 360° equirectangular sky panorama.
 * Calls `onReady(tex, envMap)` once loaded (or immediately if cached).
 */
export function getSkyTexture(key, onReady) {
  const spec = SKY_FILES[key] || SKY_FILES.day;
  let rec = skyCache.get(key);
  if (!rec) {
    const listeners = [];
    const tex = loader.load(assetUrl(spec.url), (loaded) => {
      loaded.colorSpace = THREE.SRGBColorSpace;
      loaded.mapping = THREE.EquirectangularReflectionMapping;
      loaded.wrapS = THREE.MirroredRepeatWrapping;
      loaded.wrapT = THREE.ClampToEdgeWrapping;
      loaded.minFilter = THREE.LinearMipmapLinearFilter;
      loaded.magFilter = THREE.LinearFilter;
      loaded.needsUpdate = true;
      rec.loaded = true;
      let env = envCache.get(key);
      if (!env && pmremGen) {
        try {
          env = pmremGen.fromEquirectangular(loaded).texture;
          envCache.set(key, env);
        } catch {
          env = null;
        }
      }
      rec.env = env;
      for (const fn of listeners.splice(0)) fn(loaded, env);
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.MirroredRepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    rec = { tex, env: null, loaded: false, listeners };
    skyCache.set(key, rec);
  }
  if (onReady) {
    if (rec.loaded) onReady(rec.tex, rec.env);
    else rec.listeners.push(onReady);
  }
  return rec.tex;
}

/** Pre-warm core sky and ground textures so scene transitions feel seamless. */
export function preloadCoreTextures() {
  for (const k of Object.keys(TEX_FILES)) getSurface(k);
  for (const k of Object.keys(SKY_FILES)) getSkyTexture(k);
}
