import * as THREE from 'three';
import { COLORS } from '../config.js';

// PLACEHOLDER GEOMETRY. Every factory here is meant to be swapped for a glTF model later (see MODELS.md).

export function mat(color, o = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, flatShading: true, envMapIntensity: 0.55, ...o });
}
export const goldMat = () => new THREE.MeshStandardMaterial({ color: COLORS.gold500, roughness: 0.32, metalness: 0.85, envMapIntensity: 1.2 });
export const glowMat = (intensity = 1.6) => new THREE.MeshStandardMaterial({ color: COLORS.gold300, emissive: COLORS.gold500, emissiveIntensity: intensity, roughness: 0.4 });

export function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}

export function shadows(obj, cast = true, receive = true) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; } });
  return obj;
}

export function gableRoofGeometry(w, h, d) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return g;
}

// Simple house: body + roof (gable | hip | flat) + door + glowing windows + chimney. Origin at ground centre.
export function makeHouse({ w = 2, d = 1.7, h = 1.2, roof = 'gable', wall = COLORS.paper, roofColor = COLORS.slate600, detail = true } = {}) {
  const g = new THREE.Group();
  g.add(box(w, h, d, mat(wall), 0, h / 2, 0));
  const roofMat = mat(roofColor);
  if (roof === 'gable') {
    const r = new THREE.Mesh(gableRoofGeometry(w + 0.25, h * 0.7, d + 0.25), roofMat);
    r.position.y = h;
    g.add(r);
  } else if (roof === 'hip') {
    const r = new THREE.Mesh(new THREE.ConeGeometry((w + 0.3) / Math.SQRT2, h * 0.75, 4), roofMat);
    r.rotation.y = Math.PI / 4;
    r.scale.z = (d + 0.3) / (w + 0.3);
    r.position.y = h + h * 0.375;
    g.add(r);
  } else {
    g.add(box(w + 0.3, 0.12, d + 0.3, roofMat, 0, h + 0.06, 0));
    g.add(box(w * 0.5, h * 0.55, d * 0.7, mat(COLORS.slate200), -w * 0.18, h + 0.12 + h * 0.275, 0));
  }
  g.add(box(0.32, 0.6, 0.06, goldMat(), w * 0.22, 0.3, d / 2 + 0.02));
  if (detail) {
    const glow = glowMat(1.4);
    g.add(box(0.42, 0.34, 0.05, glow, -w * 0.22, h * 0.58, d / 2 + 0.02));
    g.add(box(0.05, 0.34, 0.42, glow, w / 2 + 0.02, h * 0.58, 0));
    if (roof !== 'flat') g.add(box(0.22, 0.6, 0.22, mat(COLORS.slate200), -w * 0.28, h + h * 0.45, -d * 0.2));
  }
  return shadows(g);
}

export function makeTree(h = 1.4, color = COLORS.sage) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, h * 0.3, 5), mat(COLORS.slate400));
  trunk.position.y = h * 0.15;
  const crown = new THREE.Mesh(new THREE.ConeGeometry(h * 0.3, h * 0.8, 6), mat(color));
  crown.position.y = h * 0.3 + h * 0.4;
  g.add(trunk, crown);
  return shadows(g);
}
