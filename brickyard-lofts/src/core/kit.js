import * as THREE from 'three';

// Small shared helpers so every module builds meshes the same way.
const cache = new Map();
/** Cached MeshStandardMaterial. Same (color, opts) returns the same instance, so do not mutate it; pass { unique: true } for one you will animate. */
export function mat(color, opts = {}) {
  const { unique, ...o } = opts;
  const key = color + JSON.stringify(o);
  if (!unique && cache.has(key)) return cache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });
  if (!unique) cache.set(key, m);
  return m;
}

/** Box mesh centred at (x, y, z). */
export function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}

/** Turn shadows on for every mesh under obj. */
export function shadows(obj, cast = true, receive = true) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; } });
  return obj;
}

/** CanvasTexture drawn by draw(ctx2d, w, h). sRGB, repeat wrapping. */
export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Photo texture from /assets/tex. Repeat wrapping; pass { srgb: false } for bump and roughness maps. */
const loader = new THREE.TextureLoader();
export function loadTexture(url, { srgb = true, anisotropy = 8 } = {}) {
  const t = loader.load(url);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  return t;
}

/** Deterministic random, so the world looks the same on every load. */
export function seeded(seed = 1) {
  let s = seed % 233280;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}

export const lerp = (a, b, k) => a + (b - a) * k;
