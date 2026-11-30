import * as THREE from 'three';
import { COLORS } from '../config.js';
import { mat, glowMat, box, shadows, makeHouse, makeTree } from './house.js';
import { seeded } from '../core/project.js';

// Section 1: floating low-poly neighbourhood island.
export function createIsland(q) {
  const group = new THREE.Group();
  const land = new THREE.Group();
  group.add(land);
  const rnd = seeded(7);

  const top = new THREE.Mesh(new THREE.CylinderGeometry(9, 8.4, 0.8, 10), mat('#DADDD5'));
  top.receiveShadow = true;
  const rock = new THREE.Mesh(new THREE.ConeGeometry(8.4, 7, 10), mat(COLORS.slate400));
  rock.rotation.x = Math.PI; rock.position.y = -3.9;
  const rock2 = new THREE.Mesh(new THREE.ConeGeometry(4.6, 4, 7), mat(COLORS.slate600));
  rock2.rotation.x = Math.PI; rock2.position.set(1.2, -6.4, -0.6);
  land.add(top, rock, rock2);

  const road = new THREE.Mesh(new THREE.RingGeometry(3.6, 4.5, 40), mat(COLORS.slate200, { flatShading: false }));
  road.rotation.x = -Math.PI / 2; road.position.y = 0.41; road.receiveShadow = true;
  land.add(road, shadows(box(1, 0.02, 4.4, mat(COLORS.slate200), 0, 0.41, 6.4), false, true));

  const spots = [
    { x: 0, z: 0, r: 0.3, o: { w: 2.4, d: 2, h: 1.5, roof: 'gable' } },
    { x: -5.6, z: -2.2, r: 1.1, o: { w: 2, d: 1.7, h: 1.2, roof: 'hip' } },
    { x: 5.4, z: -2.8, r: -0.9, o: { w: 2.3, d: 1.8, h: 1.4, roof: 'flat' } },
    { x: -4.4, z: 4.6, r: 2.3, o: { w: 1.8, d: 1.6, h: 1.1, roof: 'gable', roofColor: COLORS.slate800 } },
    { x: 4.8, z: 4.4, r: -2.2, o: { w: 1.9, d: 1.9, h: 1.2, roof: 'hip', roofColor: COLORS.gold700 } },
  ].slice(0, q.houses);
  spots.forEach((s) => {
    const h = makeHouse(s.o);
    h.position.set(s.x, 0.4, s.z); h.rotation.y = s.r;
    land.add(h);
  });

  for (let i = 0; i < q.trees; i++) {
    const a = rnd() * Math.PI * 2, r = 6.3 + rnd() * 1.9;
    const t = makeTree(1 + rnd() * 1.1);
    t.position.set(Math.sin(a) * r, 0.4, Math.cos(a) * r);
    if (Math.abs(t.position.x) < 1.2 && t.position.z > 3) continue; // keep the entry road clear
    land.add(t);
  }

  // Gold beacon above the centre home (bloom picks this up).
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), glowMat(2.6));
  beacon.position.set(0, 5.2, 0);
  land.add(beacon);

  // Satellite rocks and clouds.
  const floaters = [];
  [[-12, -1.5, -3, 1.3], [12.5, 1, -5, 0.9], [10, -3.5, 5, 0.6]].forEach(([x, y, z, s], i) => {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mat(i % 2 ? COLORS.slate200 : COLORS.slate400));
    m.position.set(x, y, z); m.castShadow = true;
    group.add(m); floaters.push(m);
  });
  const clouds = [];
  const cloudMat = mat('#FFFFFF', { roughness: 1 });
  for (let i = 0; i < q.clouds; i++) {
    const c = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 - k * 0.2, 0), cloudMat);
      puff.position.set(k * 0.95 - 0.9, k === 1 ? 0.3 : 0, 0);
      c.add(puff);
    }
    c.position.set(-16 + rnd() * 32, 5 + rnd() * 5, -8 + rnd() * 14);
    c.userData.speed = 0.25 + rnd() * 0.35;
    group.add(c); clouds.push(c);
  }

  function update(t, dt) {
    land.position.y = Math.sin(t * 0.6) * 0.28;
    land.rotation.z = Math.sin(t * 0.4) * 0.012;
    beacon.rotation.y = t * 0.9;
    beacon.position.y = 5.2 + Math.sin(t * 1.4) * 0.18;
    floaters.forEach((f, i) => { f.position.y += Math.sin(t * 0.7 + i * 2) * 0.004; f.rotation.y += dt * 0.1; });
    clouds.forEach((c) => { c.position.x += c.userData.speed * dt; if (c.position.x > 18) c.position.x = -18; });
  }

  return { group, update };
}
