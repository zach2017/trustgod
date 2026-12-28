// ─────────────────────────────────────────────────────────────────────────────
// A STATION is one question in the world: its answer platforms and the stairs
// that appear once it is resolved.
//
// A station never decides anything. It only shows what the shared `progress`
// object says: sync(progress) compares the tries recorded there with what is
// on screen, and plays whatever is missing (a platform rising or giving way).
// That is why a player who joins late, or comes back to a finished scene,
// sees exactly the right state.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from "../lib/three.js";
import { CONFIG, LETTER_COLORS } from "../config.js";
import { LETTERS } from "../content/scenes.js";
import { stationReached, whispersLeft } from "../shared/rules.js";
import { Collider } from "../engine/physics.js";
import { makeSign, makeGlow } from "../engine/labels.js";
import { G, mat, basic, part } from "./props.js";
import { clamp, easeInOut, easeOutBack, lerp } from "../engine/util.js";

const RISE_SECONDS = 3.4, SINK_SECONDS = 1.6;

export class Station {
  /** def: the station from scenes.js. geo: positions from level.js. ctx: { root, world, glow, theme } */
  constructor(def, geo, ctx) {
    this.def = def;
    this.index = def.index;
    this.geo = geo;
    this.ctx = ctx;
    this.shown = false;     // platforms are out
    this.resolved = false;  // the right answer has been found
    this.applied = 0;       // how many recorded tries are already on screen
    this.easyMode = false;  // Easy Mode walkable bridges to each answer pod
    this.textScale = 1.15;
    this.platforms = def.choices.map((choice, i) => this.makePlatform(choice, i));
    this.stairs = geo.stairs.map((p) => this.makeStair(p));
  }

  makePlatform(choice, i) {
    const R = CONFIG.layout.platformRadius, color = LETTER_COLORS[i];
    const { rest, dock, bridgeFrom, bridgeTo } = this.geo.platforms[i];
    const group = new THREE.Group();
    const topMat = mat(color, {
      own: true, surface: "stone", repeat: 1, transparent: true,
      roughness: 0.48, metalness: 0.14, emissive: color, emissiveIntensity: 0.28,
    });
    const sideMat = mat(0x5a6278, {
      own: true, surface: "stone", repeat: 1, transparent: true,
      roughness: 0.72, metalness: 0.18,
    });
    const rimMat = mat(color, {
      own: true, transparent: true, roughness: 0.25, metalness: 0.65,
      emissive: color, emissiveIntensity: 0.52,
    });
    const slab = new THREE.Mesh(G.cyl(20, 1, 0.8), [sideMat, topMat, sideMat]);
    slab.scale.set(R, 0.54, R);
    slab.position.y = -0.27;
    slab.castShadow = true;
    slab.receiveShadow = true;

    const rim = part(G.torus(0.055, 32), rimMat, R * 0.96, R * 0.96, R * 0.96, 0, -0.02, 0);
    rim.rotation.x = Math.PI / 2;

    const fill = part(G.disc(), basic(0xffffff, { own: true, transparent: true, opacity: 0, depthWrite: false }), 0.01, 1, 0.01, 0, 0.03, 0);
    const halo = makeGlow(color, R * 3.8, 0.42);
    halo.position.y = -0.5;
    const sign = makeSign(LETTERS[i], choice.short, color);
    const baseSignX = sign.scale.x, baseSignY = sign.scale.y;
    sign.scale.set(baseSignX * this.textScale, baseSignY * this.textScale, 1);
    sign.position.y = 2.75;
    group.add(slab, rim, fill, halo, sign);
    group.position.set(rest.x, rest.y, rest.z);
    group.visible = false;
    this.ctx.root.add(group);
    const collider = this.ctx.world.add(new Collider({ x: rest.x, z: rest.z, r: R * 0.92, top: rest.y, bottom: rest.y - 0.54, enabled: false }));

    // ── Easy Mode walkable ramp bridge from Terrace edge up onto this answer pod ──
    const bridge = this.makePodBridge(bridgeFrom, bridgeTo, color);

    const p = {
      isAnswer: true, station: this, choice, index: i, letter: LETTERS[i], color,
      group, fill, halo, sign, baseSignX, baseSignY, topMat, sideMat, rimMat,
      collider, bridge, rest, dock, state: "hidden", t: 0, sentAt: -9,
    };
    collider.owner = p;
    return p;
  }

  /** Build a sloped golden-stone walkway bridge + stepped colliders up to an answer pod. */
  makePodBridge(from, to, color) {
    const g = new THREE.Group();
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const horiz = Math.hypot(dx, dz);
    const len = Math.hypot(horiz, dy) + 0.5;
    const midX = (from.x + to.x) / 2, midY = (from.y + to.y) / 2, midZ = (from.z + to.z) / 2;

    const plankMat = mat(0xefe1bf, { surface: "stone", roughness: 0.55, metalness: 0.16, emissive: color, emissiveIntensity: 0.24 });
    const railMat = mat(color, { roughness: 0.25, metalness: 0.62, emissive: color, emissiveIntensity: 0.58 });
    const ramp = new THREE.Group();
    ramp.position.set(midX, midY - 0.1, midZ);
    ramp.rotation.order = "YXZ";
    ramp.rotation.y = Math.atan2(-dx, -dz);
    ramp.rotation.x = Math.atan2(dy, horiz);
    ramp.add(part(G.box(), plankMat, 1.9, 0.2, len, 0, 0, 0, true));
    for (const sx of [-0.92, 0.92]) ramp.add(part(G.box(), railMat, 0.08, 0.1, len, sx, 0.12, 0));
    g.add(ramp);
    g.visible = false;
    this.ctx.root.add(g);

    // 5 smooth overlapping step colliders (each step rises only ~0.26 < stepUp 0.5)
    const colliders = [];
    const steps = 5;
    for (let s = 1; s <= steps; s++) {
      const f = s / (steps + 1);
      colliders.push(this.ctx.world.add(new Collider({
        x: from.x + dx * f,
        z: from.z + dz * f,
        r: 1.08,
        top: from.y + dy * f + 0.04,
        bottom: from.y + dy * f - 0.5,
        enabled: false,
      })));
    }
    return { group: g, colliders };
  }

  syncBridge(p) {
    const active = this.easyMode && p.state === "idle";
    p.bridge.group.visible = active;
    for (const c of p.bridge.colliders) c.enabled = active;
  }

  /** Toggle Easy Mode bridges for all pods in this station. */
  setEasyMode(on) {
    this.easyMode = !!on;
    for (const p of this.platforms) this.syncBridge(p);
  }

  /** Scale answer pod 3D signs alongside the UI text size control. */
  setTextScale(factor) {
    this.textScale = factor;
    for (const p of this.platforms) {
      p.sign.scale.set(p.baseSignX * factor, p.baseSignY * factor, 1);
    }
  }

  makeStair(pos) {
    const r = 1.15;
    const m = part(G.cyl(16, 1, 0.82), mat(0xfff1c8, { surface: "stone", roughness: 0.45, metalness: 0.25, emissive: 0xffd978, emissiveIntensity: 0.48 }), r, 0.42, r, pos.x, pos.y - 0.21, pos.z, true);
    m.visible = false;
    this.ctx.root.add(m);
    const collider = this.ctx.world.add(new Collider({ x: pos.x, z: pos.z, r: r * 0.95, top: pos.y, bottom: pos.y - 0.42, enabled: false }));
    return { mesh: m, collider, r, state: "hidden", t: 0 };
  }

  /** May this platform be chosen right now? */
  accepts(p) { return this.shown && !this.resolved && p.state === "idle"; }

  /** Show how long the player has been standing on a platform (0..1). */
  setFill(p, k) {
    const s = Math.max(0.01, CONFIG.layout.platformRadius * 0.8 * clamp(k, 0, 1));
    p.fill.scale.set(s, 1, s);
    p.fill.material.opacity = k > 0 ? 0.3 + 0.45 * k : 0;
  }

  /**
   * Match the screen to `progress`. With instant = true nothing animates
   * (used when a scene is loaded). Returns the tries that were newly shown:
   * [{ rec, choice, platform, first, correct }].
   */
  sync(progress, instant) {
    const news = [];
    const open = stationReached(progress, this.def) && whispersLeft(progress, this.def) === 0;
    if (open && !this.shown) this.show(instant);
    const tries = progress.answers[this.def.id]?.tries || [];
    for (let i = this.applied; i < tries.length; i++) {
      const p = this.platforms.find((q) => q.choice.id === tries[i].c);
      if (!p) continue;
      const correct = !!p.choice.correct;
      if (correct) this.resolve(p, instant); else this.reject(p, instant);
      news.push({ rec: tries[i], choice: p.choice, platform: p, first: i === 0, correct });
    }
    this.applied = tries.length;
    return news;
  }

  show(instant) {
    this.shown = true;
    for (const p of this.platforms) {
      if (p.state !== "hidden") continue;
      p.group.visible = true;
      p.t = 0;
      if (instant) { p.state = "idle"; p.collider.enabled = true; this.syncBridge(p); }
      else { p.state = "appearing"; p.group.scale.setScalar(0.01); }
    }
  }

  reject(p, instant) {
    p.t = 0;
    if (instant) this.remove(p); else { p.state = "sinking"; this.syncBridge(p); }
  }

  resolve(p, instant) {
    this.resolved = true;
    for (const q of this.platforms) {
      if (q === p || q.state === "gone" || q.state === "sinking") continue;
      q.collider.enabled = false;
      q.t = 0;
      if (instant) this.remove(q); else { q.state = "fading"; this.syncBridge(q); }
    }
    p.group.visible = true;
    p.group.scale.setScalar(1);
    p.collider.enabled = true;
    p.t = 0;
    this.setFill(p, 0);
    if (instant) {
      p.state = "docked";
      this.syncBridge(p);
      this.place(p, p.dock.x, p.dock.y, p.dock.z);
      this.dockLook(p);
      for (const s of this.stairs) { s.state = "shown"; s.mesh.visible = true; s.collider.enabled = true; }
    } else {
      p.state = "rising";
      this.syncBridge(p);
    }
  }

  remove(p) { p.state = "gone"; p.group.visible = false; p.collider.enabled = false; this.syncBridge(p); }

  place(p, x, y, z) { p.group.position.set(x, y, z); p.collider.moveTo(x, y, z); }

  dockLook(p) { p.topMat.emissiveIntensity = 0.5; p.sign.visible = false; p.halo.material.opacity = 0.25; }

  setOpacity(p, a) {
    p.topMat.opacity = a; p.sideMat.opacity = a; p.rimMat.opacity = a;
    p.sign.material.opacity = a; p.halo.material.opacity = 0.42 * a;
  }

  update(dt, t) {
    for (const p of this.platforms) {
      switch (p.state) {
        case "appearing": {
          p.t += dt / 0.6;
          const k = Math.min(1, p.t);
          p.group.scale.setScalar(Math.max(0.01, easeOutBack(k)));
          if (k >= 1) { p.state = "idle"; p.collider.enabled = true; this.syncBridge(p); }
          break;
        }
        case "idle":
          p.halo.material.opacity = 0.36 + Math.sin(t * 2 + p.index * 2) * 0.1;
          break;
        case "rising": {
          // Up first, then forward, so the rider arrives level with the next terrace.
          p.t += dt / RISE_SECONDS;
          const k = Math.min(1, p.t);
          const ky = easeInOut(Math.min(1, k * 1.25)), kx = easeInOut(clamp((k - 0.2) / 0.8, 0, 1));
          this.place(p, lerp(p.rest.x, p.dock.x, kx), lerp(p.rest.y, p.dock.y, ky), lerp(p.rest.z, p.dock.z, kx));
          p.topMat.emissiveIntensity = 0.28 + 0.5 * Math.sin(k * Math.PI);
          if (Math.random() < dt * 40) {
            const a = Math.random() * 6.28, r = CONFIG.layout.platformRadius;
            this.ctx.glow.emit({ x: p.group.position.x + Math.cos(a) * r, y: p.group.position.y - 0.3, z: p.group.position.z + Math.sin(a) * r, vy: -1.5, life: 0.9, size: 0.32, color: 0xffe9a6 });
          }
          if (k >= 1) {
            p.state = "docked";
            this.dockLook(p);
            this.stairs.forEach((s, i) => { s.state = "appearing"; s.t = -i * 0.12; });
          }
          break;
        }
        case "sinking": {
          // The platform gives way under whoever trusted it.
          p.t += dt / SINK_SECONDS;
          const k = Math.min(1, p.t);
          this.place(p, p.rest.x + Math.sin(p.t * 40) * 0.04 * (1 - k), p.rest.y - 13 * k * k, p.rest.z);
          this.setOpacity(p, 1 - k);
          if (k >= 1) this.remove(p);
          break;
        }
        case "fading": {
          p.t += dt / 0.5;
          const k = Math.min(1, p.t);
          p.group.scale.setScalar(Math.max(0.01, 1 - k));
          if (k >= 1) this.remove(p);
          break;
        }
      }
    }
    for (const s of this.stairs) {
      if (s.state !== "appearing") continue;
      s.t += dt / 0.35;
      if (s.t < 0) continue;
      const k = Math.min(1, s.t);
      s.mesh.visible = true;
      s.mesh.scale.set(s.r * easeOutBack(k), 0.42, s.r * easeOutBack(k));
      if (k >= 0.5) s.collider.enabled = true;
      if (k >= 1) { s.state = "shown"; s.mesh.scale.set(s.r, 0.42, s.r); }
    }
  }
}
