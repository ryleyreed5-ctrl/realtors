import * as THREE from 'three';
import { glowMat } from './house.js';

const { gsap } = window;

// Section 4: glowing wireframe room. Streets, parks and amenities draw themselves as lines.
export function createBlueprint(q) {
  const group = new THREE.Group();
  const S = 28;
  // HDR colours (>1) so the bloom pass makes the lines glow.
  const C = { street: new THREE.Color(1.5, 1.6, 1.8), park: new THREE.Color(2.4, 1.8, 0.7), amenity: new THREE.Color(0.7, 1.05, 1.7), room: new THREE.Color(0.55, 0.66, 0.85) };
  const lineMat = (color, opacity = 1) => new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false });

  const room = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(S, 12, S)), lineMat(C.room, 0.7));
  room.position.y = 6;
  const grid = new THREE.GridHelper(S, 28, 0x52606d, 0x27323d);
  grid.material.transparent = true; grid.material.opacity = 0.45;
  group.add(room, grid);

  const drawn = [];
  // Dense polyline so setDrawRange can reveal it smoothly.
  function polyline(pts, color, closed = false) {
    const src = closed ? [...pts, pts[0]] : pts;
    const out = [];
    for (let i = 0; i < src.length - 1; i++) {
      const [x1, z1] = src[i], [x2, z2] = src[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 0.2));
      for (let k = 0; k < n; k++) out.push(x1 + ((x2 - x1) * k) / n, 0.03, z1 + ((z2 - z1) * k) / n);
    }
    const last = src[src.length - 1];
    out.push(last[0], 0.03, last[1]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    geo.setDrawRange(0, 0);
    const line = new THREE.Line(geo, lineMat(color));
    line.frustumCulled = false;
    group.add(line);
    drawn.push({ geo, count: out.length / 3, state: { n: 0 } });
  }
  const circle = (cx, cz, r, n = 40) => Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2) * r, cz + Math.sin((i / n) * Math.PI * 2) * r]);
  const rrect = (cx, cz, w, d, r = 0.6) => {
    const p = [], hw = w / 2 - r, hd = d / 2 - r;
    [[hw, hd, 0], [-hw, hd, 1], [-hw, -hd, 2], [hw, -hd, 3]].forEach(([x, z, k]) => {
      for (let i = 0; i <= 6; i++) { const a = (k + i / 6) * (Math.PI / 2); p.push([cx + x + Math.cos(a) * r, cz + z + Math.sin(a) * r]); }
    });
    return p;
  };
  const curve = Array.from({ length: 30 }, (_, i) => { const u = i / 29; return [-13 + u * 26, -9.5 + Math.sin(u * Math.PI) * 2.6]; });

  // Streets
  polyline([[-13, -2], [13, -2]], C.street);
  polyline([[-13, 5], [13, 5]], C.street);
  polyline([[-6, -13], [-6, 13]], C.street);
  polyline([[4, -13], [4, 13]], C.street);
  polyline(curve, C.street);
  if (q.mapDetail > 0.6) {
    polyline([[-6, 1.5], [4, 1.5]], C.street);
    polyline([[9, -2], [9, 5]], C.street);
    polyline([[-10, 5], [-10, 13]], C.street);
    polyline([[-1, 5], [-1, 13]], C.street);
  }
  // Parks
  polyline(rrect(-1, -5.2, 8, 4.4), C.park, true);
  polyline(circle(-1, -5.2, 1.1), C.park, true);
  polyline(circle(9, 9.5, 2.4), C.park, true);
  if (q.mapDetail > 0.6) polyline(circle(9, 9.5, 1.2), C.park, true);

  // Amenities: wireframe buildings that rise, plus gold pins.
  const blocks = [[-10, 1.5, 3, 2.6, 2.4], [-3.4, 3.2, 2.4, 1.6, 1.6], [1.4, -0.3, 2.2, 1.4, 3.2], [6.5, 1.5, 2.6, 3, 2], [11, -5.5, 2, 3, 4.2], [-10, -6, 3, 2, 1.4], [-3.5, 9, 3, 4, 2.6], [1.5, 9, 2.6, 4, 1.8], [-10.5, 9.5, 0, 0, 0]]
    .filter((b) => b[2] > 0).slice(0, Math.round(8 * q.mapDetail));
  const buildings = blocks.map(([x, z, w, d, h]) => {
    const geo = new THREE.BoxGeometry(w, h, d); geo.translate(0, h / 2, 0);
    const b = new THREE.LineSegments(new THREE.EdgesGeometry(geo), lineMat(C.amenity, 0.9));
    b.position.set(x, 0.03, z); b.scale.y = 0.001;
    group.add(b);
    return b;
  });
  const pins = [[-1, -5.2], [9, 9.5], [6.5, 1.5], [-10, 1.5]].map(([x, z], i) => {
    const p = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), glowMat(3));
    p.position.set(x, 4.6 + (i % 2) * 0.6, z); p.scale.setScalar(0.001);
    group.add(p);
    return p;
  });

  // GSAP timeline: lines draw in sequence, buildings rise, pins pop.
  const tl = gsap.timeline({ paused: true });
  drawn.forEach((d, i) => {
    tl.to(d.state, { n: d.count, duration: 0.5 + Math.min(1.1, d.count / 160), ease: 'power2.inOut', onUpdate: () => d.geo.setDrawRange(0, Math.floor(d.state.n)) }, 0.25 + i * 0.09);
  });
  tl.to(buildings.map((b) => b.scale), { y: 1, duration: 0.8, ease: 'power3.out', stagger: 0.07 }, 1.1);
  tl.to(pins.map((p) => p.scale), { x: 1, y: 1, z: 1, duration: 0.6, ease: 'back.out(2.4)', stagger: 0.1 }, 1.7);

  function update(t) {
    pins.forEach((p, i) => { p.rotation.y = t * 1.2 + i; p.position.y += Math.sin(t * 1.6 + i * 1.4) * 0.002; });
  }

  return { group, update, play: () => tl.timeScale(1).play(), rewind: () => tl.timeScale(2.5).reverse(), finish: () => tl.progress(1) };
}
