// A glowing stone-and-gold archway that carries the player to another cell of the grid.
import * as THREE from "../lib/three.js";
import { makeLabel, makeGlow, glowTexture } from "../engine/labels.js";
import { G, mat, part } from "./props.js";
import { damp } from "../engine/util.js";

export class Portal {
  /** opts = { pos, label, color, open, target } */
  constructor(root, opts) {
    this.pos = opts.pos;
    this.target = opts.target;
    this.open = !!opts.open;
    this.k = this.open ? 1 : 0; // 0 closed … 1 open, smoothed
    const color = opts.color ?? 0xffe6a3;
    const g = (this.group = new THREE.Group());
    g.position.set(opts.pos.x, opts.pos.y, opts.pos.z);
    g.rotation.y = opts.turn || 0;
    g.scale.setScalar(opts.scale || 1);
    this.strength = opts.strength ?? 1; // how brightly it shines when open

    this.ringMat = mat(color, { own: true, roughness: 0.22, metalness: 0.78, emissive: color, emissiveIntensity: 0.55 });
    this.ring = part(G.torus(0.095, 48), this.ringMat, 1.72, 1.72, 1.72, 0, 2.0, 0, true);
    const outerFrame = part(G.torus(0.045, 48), mat(0xe8d9b8, { surface: "stone", roughness: 0.55, metalness: 0.25 }), 1.92, 1.92, 1.92, 0, 2.0, 0, true);

    this.swirlMat = new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.swirlMat.userData.own = true;
    this.swirl = new THREE.Mesh(new THREE.CircleGeometry(1.72, 36), this.swirlMat);
    this.swirl.geometry.userData.own = true;
    this.swirl.position.y = 2.0;
    this.halo = makeGlow(color, 9.5, 0);
    this.halo.position.y = 2.0;

    const stone = mat(0xd8ccb4, { surface: "stone", repeat: 1, roughness: 0.72, normalScale: 1.05 });
    const gold = mat(0xe5c16a, { roughness: 0.28, metalness: 0.82 });
    g.add(this.ring, outerFrame, this.swirl, this.halo);
    for (const s of [-1, 1]) {
      g.add(part(G.cyl(12, 0.82, 1.05), stone, 0.36, 1.05, 0.36, s * 1.84, 0.52, 0, true));
      g.add(part(G.cyl(12, 1.08, 0.85), gold, 0.38, 0.16, 0.38, s * 1.84, 1.08, 0, true));
    }
    // Carved stone threshold step
    g.add(part(G.box(), stone, 4.1, 0.16, 1.05, 0, 0.08, 0, true));

    this.label = makeLabel(opts.label, { size: 0.42, bg: "rgba(11,16,36,0.8)", color: "#fff3c4", maxWidth: 520 });
    this.label.position.y = 4.65;
    this.lockLabel = makeLabel("Answer to open the way", { size: 0.34, bg: "rgba(11,16,36,0.72)", color: "#aab6d6", maxWidth: 520 });
    this.lockLabel.position.y = 4.65;
    g.add(this.label, this.lockLabel);
    root.add(g);
    this.apply();
  }

  setOpen(v) { this.open = v; }

  apply() {
    const k = this.k;
    this.ringMat.color.setRGB(0.28 + 0.72 * k, 0.30 + 0.60 * k, 0.38 + 0.26 * k);
    this.ringMat.emissiveIntensity = 0.08 + 0.65 * k;
    this.swirlMat.opacity = 0.78 * k * this.strength;
    this.halo.material.opacity = 0.56 * k * this.strength;
    this.label.visible = k > 0.5;
    this.lockLabel.visible = k <= 0.5;
  }

  update(dt, t) {
    this.k = damp(this.k, this.open ? 1 : 0, 3, dt);
    this.apply();
    this.swirl.rotation.z = t * 0.9;
    this.ring.rotation.z = -t * 0.22;
    const pulse = 1 + Math.sin(t * 2.2) * 0.04 * this.k;
    this.swirl.scale.setScalar(pulse);
  }

  /** Is a player at (x, y, z) stepping through an open portal? */
  touches(x, y, z) {
    if (!this.open || this.k < 0.6) return false;
    const dx = x - this.pos.x, dz = z - this.pos.z;
    return dx * dx + dz * dz < 1.5 * 1.5 && Math.abs(y - this.pos.y) < 3;
  }
}
