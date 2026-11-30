import * as THREE from 'three';
import { COLORS, MOTION } from '../config.js';
import { mat, goldMat, glowMat, box, shadows, gableRoofGeometry, makeTree } from './house.js';
import { placeEl } from '../core/project.js';

const { gsap } = window;

// Section 2: one hero home that splits into floors on scroll.
export function createExploded() {
  const group = new THREE.Group();
  const W = 7, D = 5.5, H = 2.4, T = 0.15;
  const wall = mat(COLORS.paper), slate = mat(COLORS.slate600), pale = mat('#DADDD5');
  const glass = new THREE.MeshStandardMaterial({ color: '#DCE6EE', transparent: true, opacity: 0.16, roughness: 0.15, metalness: 0, envMapIntensity: 0.4, depthWrite: false });
  const anchor = (parent, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };

  // Outdoor space
  const yard = new THREE.Group();
  yard.add(box(12, 0.3, 9.5, pale, -0.8, 0.15, 0));
  yard.add(box(3.4, 0.16, 4.2, mat('#DCCBA2'), -5, 0.38, 0.6));            // deck
  yard.add(box(1.6, 0.06, 2.6, new THREE.MeshStandardMaterial({ color: '#BFD3DF', roughness: 0.15, metalness: 0.3 }), -5, 0.47, 0.6)); // pool
  yard.add(box(1.1, 0.5, 0.5, slate, -5, 0.55, 3.2));                       // bench
  [[-5.8, -3.2, 1.9], [-3.6, -3.6, 1.4], [4.6, 3.6, 1.6]].forEach(([x, z, h]) => { const t = makeTree(h); t.position.set(x, 0.3, z); yard.add(t); });
  const aOutdoor = anchor(yard, -5, 1.5, 0.6);

  function shell() {
    const f = new THREE.Group();
    f.add(box(W, T, D, mat(COLORS.slate200), 0, T / 2, 0));
    f.add(box(W, H, T, wall, 0, T + H / 2, -D / 2 + T / 2));
    f.add(box(T, H, D, wall, -W / 2 + T / 2, T + H / 2, 0));
    // The two sides that face the camera are glass so the interior reads.
    const side = box(T, H, D, glass, W / 2 - T / 2, T + H / 2, 0);
    const front = box(W, H, T, glass, 0, T + H / 2, D / 2 - T / 2);
    side.userData.noShadow = front.userData.noShadow = true;
    f.add(side, front);
    return f;
  }

  // Ground floor: living area + kitchen
  const f1 = shell();
  f1.add(box(T, H * 0.9, D * 0.5, wall, 0.6, T + H * 0.45, -D * 0.25));
  f1.add(box(2.8, 0.03, 2, mat(COLORS.gold300), -1.6, T + 0.02, 0.5));       // rug
  f1.add(box(2.3, 0.5, 0.9, slate, -1.6, T + 0.25, -0.2), box(2.3, 0.5, 0.25, slate, -1.6, T + 0.7, -0.55)); // sofa
  f1.add(box(1, 0.35, 0.6, wall, -1.6, T + 0.18, 1.1));                      // coffee table
  f1.add(box(2.4, 0.9, 0.6, mat(COLORS.slate800), 2.1, T + 0.45, -D / 2 + 0.5)); // counter
  f1.add(box(1.5, 0.9, 0.75, wall, 2.1, T + 0.45, 0.3), box(1.6, 0.06, 0.85, goldMat(), 2.1, T + 0.93, 0.3)); // island
  f1.add(box(0.3, 0.3, 0.05, glowMat(1.8), 2.1, T + 1.7, -D / 2 + T + 0.03)); // pendant glow
  const aLiving = anchor(f1, -1.6, 1.5, 0.2), aKitchen = anchor(f1, 2.1, 1.7, 0.2);

  // Upper floor: bedrooms
  const f2 = shell();
  f2.add(box(T, H * 0.9, D * 0.62, wall, 0, T + H * 0.45, -D * 0.19));
  [-1.9, 1.9].forEach((x) => {
    f2.add(box(1.7, 0.4, 2.1, wall, x, T + 0.2, -1.1), box(1.7, 0.9, 0.15, slate, x, T + 0.45, -2.2), box(1.2, 0.14, 0.4, mat(COLORS.gold300), x, T + 0.47, -1.85));
  });
  const aBeds = anchor(f2, 0, 1.6, -0.6);

  // Roof
  const roof = new THREE.Group();
  roof.add(new THREE.Mesh(gableRoofGeometry(W + 0.7, 2.2, D + 0.7), slate));
  roof.add(box(0.6, 1.5, 0.6, wall, 2.1, 1.0, -1));

  const base = { f1: 0.3, f2: 0.3 + H + T, roof: 0.3 + 2 * (H + T) };
  f1.position.y = base.f1; f2.position.y = base.f2; roof.position.y = base.roof;
  group.add(yard, f1, f2, roof);
  shadows(group);
  group.traverse((o) => { if (o.userData.noShadow) o.castShadow = false; });
  group.position.x = 1;

  const anchors = { living: aLiving, kitchen: aKitchen, bedrooms: aBeds, outdoor: aOutdoor };

  // GSAP timeline, scrubbed by scroll: staggered floor separation, then staggered labels.
  function buildTimeline(sectionEl, labelEls, reduce) {
    const inner = labelEls.map((el) => el.firstElementChild);
    gsap.set(inner, { xPercent: -50, yPercent: -130, opacity: 0, y: 14 });
    const parts = [roof.position, f2.position, f1.position];
    const to = [base.roof + 4.6, base.f2 + 2.5, base.f1 + 0.9];
    const tl = gsap.timeline({ scrollTrigger: { trigger: sectionEl, start: 'top 35%', end: 'bottom bottom', scrub: reduce ? true : 0.8 } });
    tl.to(parts, { y: (i) => to[i], duration: 1, ease: MOTION.cameraEase, stagger: 0.18 }, 0)
      .to(yard.position, { y: -0.9, duration: 1, ease: MOTION.cameraEase }, 0.3)
      .to(group.rotation, { y: -0.55, duration: 1.9, ease: 'none' }, 0)
      .to(inner, { opacity: 1, duration: MOTION.fade, stagger: 0.15, ease: 'power2.out' }, 0.75)
      .to(inner, { y: 0, duration: MOTION.rise, stagger: 0.15, ease: 'power2.out' }, 0.75);
    return tl;
  }

  function updateLabels(labelMap, camera, w, h) {
    for (const k in anchors) if (labelMap[k]) placeEl(labelMap[k], anchors[k], camera, w, h);
  }

  return { group, buildTimeline, updateLabels };
}
