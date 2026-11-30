import * as THREE from 'three';
import { MOTION } from '../config.js';

const { gsap } = window;

// Camera rig. GSAP tweens a plain state object (position, look-at target, orbit weight, lateral shift)
// and update() applies it every frame, adding the idle hero orbit on top.
export function createRig(camera) {
  const s = { px: 0, py: 7, pz: 22, tx: 0, ty: 1, tz: 0, orbit: 1, shift: 0 };
  const target = new THREE.Vector3(), off = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let angle = 0;

  function goTo(pose, duration) {
    gsap.to(s, { ...pose, duration, ease: MOTION.cameraEase, overwrite: true });
  }
  function jump(pose) { gsap.killTweensOf(s); Object.assign(s, pose); }

  function update(dt, orbiting, w, h) {
    if (orbiting) {
      angle += dt * MOTION.orbitSpeed;
      if (angle > Math.PI) angle -= Math.PI * 2; // seamless wrap at weight 1, so leaving never unwinds whole turns
    }
    target.set(s.tx, s.ty, s.tz);
    off.set(s.px - s.tx, s.py - s.ty, s.pz - s.tz).applyAxisAngle(up, angle * s.orbit);
    camera.position.copy(target).add(off);
    camera.lookAt(target);
    // Slide the picture sideways so the scene sits beside the text panel on wide screens.
    if (Math.abs(s.shift) > 0.0005) camera.setViewOffset(w, h, -s.shift * w, 0, w, h);
    else if (camera.view && camera.view.enabled) camera.clearViewOffset();
    return target;
  }

  return { state: s, goTo, jump, update };
}
