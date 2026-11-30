import * as THREE from 'three';

const v = new THREE.Vector3();

// Pins an HTML element to a 3D object's world position.
export function placeEl(el, obj, camera, w, h) {
  obj.getWorldPosition(v);
  v.project(camera);
  const visible = v.z > -1 && v.z < 1;
  el.style.visibility = visible ? 'visible' : 'hidden';
  if (visible) el.style.transform = `translate3d(${((v.x * 0.5 + 0.5) * w).toFixed(1)}px,${((-v.y * 0.5 + 0.5) * h).toFixed(1)}px,0)`;
}

// Small deterministic random so layouts are identical on every load.
export function seeded(seed) {
  let s = seed;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}
