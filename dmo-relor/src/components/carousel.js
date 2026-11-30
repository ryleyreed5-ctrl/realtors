import * as THREE from 'three';
import { COLORS, MOTION } from '../config.js';
import { mat, goldMat, glowMat, box, shadows, makeHouse, makeTree } from './house.js';

const { gsap } = window;
const TAU = Math.PI * 2;

// Section 3: rotating ring of property cards. Each card is a platform holding a mini-scene of the listing.
export function createCarousel(q, listings) {
  const group = new THREE.Group();
  const ring = new THREE.Group();
  group.add(ring);
  const items = listings.slice(0, q.cards);
  const N = items.length;
  const R = N >= 5 ? 7 : 6;
  const cards = [];
  let selected = -1, hovered = -1;

  items.forEach((l, i) => {
    const a = (i / N) * TAU;
    const card = new THREE.Group();
    card.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
    card.rotation.y = a;
    card.userData.cardIndex = i;

    const plateMat = new THREE.MeshStandardMaterial({ color: '#E4E3DD', roughness: 0.75, envMapIntensity: 0.5, emissive: COLORS.gold500, emissiveIntensity: 0 });
    card.add(box(3.6, 0.35, 3.6, plateMat, 0, 0.175, 0));
    card.add(box(3.75, 0.07, 3.75, goldMat(), 0, -0.02, 0));
    card.add(box(1.5, 0.02, 0.5, mat(COLORS.slate200), 0.6, 0.36, 1.4)); // path

    const house = makeHouse({ w: l.w, d: l.d, h: l.h, roof: l.roof, roofColor: i % 2 ? COLORS.slate800 : COLORS.slate600 });
    house.position.set(0, 0.35, -0.2);
    card.add(house);
    [[-1.3, 1.1, 1.1], [1.35, -1.1, 0.9]].forEach(([x, z, h]) => { const t = makeTree(h); t.position.set(x, 0.35, z); card.add(t); });
    shadows(card);

    // Animated markers: price (above the roof), location (on the lot), features (beside the home).
    const mk = (x, y, z) => {
      const m = new THREE.Group();
      m.position.set(x, y, z);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), glowMat(2.4));
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 6), goldMat());
      stem.position.y = -0.36;
      m.add(head, stem);
      m.scale.setScalar(0.001);
      m.userData.baseY = y;
      card.add(m);
      return m;
    };
    const top = l.h + (l.roof === 'flat' ? 1.1 : l.h * 0.75) + 1.1;
    const markers = { price: mk(0, top, -0.2), location: mk(-1.25, 1.25, 1.35), features: mk(1.5, 1.7, 0.2) };
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.27, 32), new THREE.MeshBasicMaterial({ color: COLORS.gold500, transparent: true, opacity: 0, side: THREE.DoubleSide }));
    halo.rotation.x = -Math.PI / 2; halo.position.set(-1.25, 0.37, 1.35);
    card.add(halo);

    ring.add(card);
    cards.push({ card, plateMat, markers, halo, angle: a });
  });

  function setHover(i) {
    if (i === hovered) return;
    const prev = cards[hovered];
    if (prev) {
      gsap.to(prev.card.scale, { x: 1, y: 1, z: 1, duration: MOTION.hover, ease: 'power2.out' });
      gsap.to(prev.plateMat, { emissiveIntensity: 0, duration: MOTION.hover });
    }
    hovered = i;
    const c = cards[i];
    if (c) {
      gsap.to(c.card.scale, { x: 1.06, y: 1.06, z: 1.06, duration: MOTION.hover, ease: 'power2.out' }); // subtle scale
      gsap.to(c.plateMat, { emissiveIntensity: 0.55, duration: MOTION.hover });                         // + glow
    }
  }

  function showMarkers(c, on, delay = 0) {
    const list = Object.values(c.markers).map((m) => m.scale);
    gsap.killTweensOf(list);
    const s = on ? 1 : 0.001;
    gsap.to(list, { x: s, y: s, z: s, duration: on ? 0.6 : 0.25, ease: on ? 'back.out(2.2)' : 'power2.in', stagger: on ? MOTION.stagger : 0, delay });
    gsap.to(c.halo.material, { opacity: on ? 0.9 : 0, duration: 0.3, delay });
  }

  function select(i, duration) {
    if (selected >= 0) showMarkers(cards[selected], false);
    selected = i;
    setHover(-1);
    const cur = ring.rotation.y, target = -cards[i].angle;
    const diff = ((((target - cur + Math.PI) % TAU) + TAU) % TAU) - Math.PI; // shortest way round
    gsap.to(ring.rotation, { y: cur + diff, duration, ease: MOTION.cameraEase, overwrite: true });
    showMarkers(cards[i], true, duration * 0.6);
  }

  function clear() {
    if (selected < 0) return;
    showMarkers(cards[selected], false);
    selected = -1;
  }

  function update(t, dt) {
    if (selected < 0 && hovered < 0) ring.rotation.y += dt * 0.16;
    cards.forEach((c, i) => {
      c.card.position.y = Math.sin(t * 0.9 + i * 1.3) * 0.12;
      if (i === selected) {
        let k = 0;
        for (const key in c.markers) { const m = c.markers[key]; m.position.y = m.userData.baseY + Math.sin(t * 2.2 + k++ * 1.7) * 0.07; }
        const p = (t * 0.8) % 1;
        c.halo.scale.setScalar(1 + p * 2.2);
        if (c.halo.material.opacity > 0.01) c.halo.material.opacity = 0.9 * (1 - p);
      }
    });
  }

  return {
    group, ring, R, count: N, update, setHover, select, clear,
    pickables: cards.map((c) => c.card),
    markersOf: (i) => cards[i].markers,
    get selected() { return selected; },
  };
}
