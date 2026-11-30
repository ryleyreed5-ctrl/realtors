// Street, cars and street lighting. Owner: sub-agent 3. Interface: PLAN.md section 5.3.
// Everything static is merged into a handful of vertex-coloured meshes, so the whole street costs about 25 draw calls.
import * as THREE from 'three';

const WALL_BAY = 3.2;      // metres per window bay on the neighbour buildings
const WALL_STOREY = 3.4;   // metres per storey on the neighbour buildings
const TEX_COLS = 4, TEX_ROWS = 6;

export function createStreet(ctx) {
  const { DIM, COLORS } = ctx.config;
  const { mat, canvasTexture, seeded, lerp } = ctx.kit;
  const q = ctx.quality;
  const detail = q.detail;
  const rnd = seeded(7);
  const group = new THREE.Group(); group.name = 'street';

  // ---------------------------------------------------------------- geometry helpers
  const tmpColor = new THREE.Color();
  function paint(g, color) {
    if (g.index) { const n = g.toNonIndexed(); g.dispose(); g = n; }
    tmpColor.set(color);
    const n = g.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = tmpColor.r; arr[i * 3 + 1] = tmpColor.g; arr[i * 3 + 2] = tmpColor.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  }
  function addBox(list, w, h, d, x, y, z, color, ry = 0, rx = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    list.push(paint(g, color));
  }
  function addCyl(list, rTop, rBot, h, seg, x, y, z, color) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
    g.translate(x, y, z);
    list.push(paint(g, color));
  }
  function addBlob(list, r, x, y, z, color, sy = 0.85, det = 1) {
    const g = new THREE.IcosahedronGeometry(r, det);
    g.scale(1, sy, 1); g.rotateY(rnd() * 6.28); g.translate(x, y, z);
    list.push(paint(g, color));
  }
  // Flat quad facing up, UVs in world metres / uvScale.
  function addQuad(list, x0, x1, z0, z1, y, color, uvScale = 1, scaleMul = 1) {
    const g = new THREE.BufferGeometry();
    const p = [x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0];
    const uv = [], nrm = [], col = [];
    tmpColor.set(color).multiplyScalar(scaleMul);
    for (let i = 0; i < 6; i++) { uv.push(p[i * 3] / uvScale, p[i * 3 + 2] / uvScale); nrm.push(0, 1, 0); col.push(tmpColor.r, tmpColor.g, tmpColor.b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    list.push(g);
  }
  // Vertical wall quad from (ax, az) to (bx, bz); the outward normal is to the right of that direction seen from above.
  function addWall(list, ax, az, bx, bz, y0, y1, u0, u1, v0, v1, color) {
    const g = new THREE.BufferGeometry();
    const p = [ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az];
    const uv = [u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
    const nrm = [], col = [];
    tmpColor.set(color);
    for (let i = 0; i < 6; i++) { nrm.push(-dz / len, 0, dx / len); col.push(tmpColor.r, tmpColor.g, tmpColor.b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    list.push(g);
  }
  // Merge a list of non-indexed geometries (position, normal, color, optional uv) into one.
  function merge(list, withUV = false) {
    let n = 0;
    for (const g of list) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const uv = withUV ? new Float32Array(n * 2) : null;
    let o = 0;
    for (const g of list) {
      const c = g.attributes.position.count;
      pos.set(g.attributes.position.array.subarray(0, c * 3), o * 3);
      nrm.set(g.attributes.normal.array.subarray(0, c * 3), o * 3);
      col.set(g.attributes.color.array.subarray(0, c * 3), o * 3);
      if (uv && g.attributes.uv) uv.set(g.attributes.uv.array.subarray(0, c * 2), o * 2);
      o += c;
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return out;
  }
  function addMesh(list, material, cast, receive, withUV = false, name = '') {
    if (!list.length) return null;
    const m = new THREE.Mesh(merge(list, withUV), material);
    m.castShadow = cast; m.receiveShadow = receive; m.name = name;
    group.add(m);
    return m;
  }

  // ---------------------------------------------------------------- textures
  const pavingTex = canvasTexture(256, 256, (c, w, h) => {
    const r = seeded(11);
    c.fillStyle = COLORS.concrete; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {           // 2 x 2 slabs, each a slightly different shade
      const s = 0.04 * (r() - 0.5);
      c.fillStyle = s > 0 ? `rgba(255,255,255,${s * 3})` : `rgba(0,0,0,${-s * 3})`;
      c.fillRect(i * w / 2, j * h / 2, w / 2, h / 2);
    }
    for (let i = 0; i < 1400; i++) { c.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(40,36,30,0.07)'; c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
    c.fillStyle = 'rgba(60,56,50,0.55)';
    for (let i = 0; i < 2; i++) { c.fillRect(i * w / 2 - 1, 0, 3, h); c.fillRect(0, i * h / 2 - 1, w, 3); }
    c.fillStyle = 'rgba(255,255,255,0.18)';
    for (let i = 0; i < 2; i++) { c.fillRect(i * w / 2 + 2, 0, 1, h); c.fillRect(0, i * h / 2 + 2, w, 1); }
  });
  const asphaltTex = canvasTexture(256, 256, (c, w, h) => {
    const r = seeded(23);
    c.fillStyle = COLORS.asphalt; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = r();
      c.fillStyle = v > 0.6 ? 'rgba(190,195,200,0.10)' : 'rgba(0,0,0,0.16)';
      c.fillRect(r() * w, r() * h, 1 + r() * 1.6, 1 + r() * 1.6);
    }
    for (let i = 0; i < 7; i++) {                                         // faint patches
      c.fillStyle = r() > 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(200,200,200,0.035)';
      c.beginPath(); c.ellipse(r() * w, r() * h, 20 + r() * 50, 10 + r() * 24, r() * 3, 0, 6.3); c.fill();
    }
  });
  // Neighbour facades: 4 bays x 6 storeys per tile; the bottom row is a shopfront. A second canvas holds the lit windows.
  const cw = 256 / TEX_COLS, ch = 512 / TEX_ROWS;
  function facadeCells(fn) { for (let r = 0; r < TEX_ROWS; r++) for (let c = 0; c < TEX_COLS; c++) fn(c, r, c * cw, 512 - (r + 1) * ch); }
  const wallTex = canvasTexture(256, 512, (c, w, h) => {
    const r = seeded(31);
    c.fillStyle = '#EFEAE1'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) { c.fillStyle = `rgba(90,80,70,${0.03 + r() * 0.04})`; c.fillRect(0, y, w, 1); }
    facadeCells((col, row, x, y) => {
      if (row === 0) {
        c.fillStyle = '#C9C2B6'; c.fillRect(x, y + 3, cw, 13);                       // sign band
        c.fillStyle = '#4A4640'; c.fillRect(x, y + ch - 7, cw, 7);                    // plinth
        c.fillStyle = '#2B3138'; c.fillRect(x + 4, y + 19, cw - 8, ch - 26);          // frame
        const gr = c.createLinearGradient(0, y + 20, 0, y + ch - 8);
        gr.addColorStop(0, '#6F8593'); gr.addColorStop(1, '#3A4651');
        c.fillStyle = gr;
        if (col === 1) { c.fillRect(x + 7, y + 22, 18, ch - 30); c.fillRect(x + 30, y + 22, cw - 37, ch - 30); }  // door + side light
        else c.fillRect(x + 7, y + 22, cw - 14, ch - 34);
      } else {
        c.fillStyle = '#D9D3C7'; c.fillRect(x + 12, y + 14, 40, 52);                  // surround
        c.fillStyle = '#A9A397'; c.fillRect(x + 10, y + 66, 44, 4);                   // sill
        const gr = c.createLinearGradient(0, y + 17, 0, y + 63);
        gr.addColorStop(0, '#62788A'); gr.addColorStop(1, '#333F4A');
        c.fillStyle = gr; c.fillRect(x + 15, y + 17, 34, 46);
        c.fillStyle = '#D9D3C7'; c.fillRect(x + 31, y + 17, 2, 46); c.fillRect(x + 15, y + 39, 34, 2);
      }
    });
  });
  const litTex = canvasTexture(256, 512, (c, w, h) => {
    const r = seeded(47);
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    facadeCells((col, row, x, y) => {
      if (row === 0) {
        c.fillStyle = `rgba(255,236,200,${0.55 + r() * 0.3})`;
        if (col === 1) { c.fillRect(x + 7, y + 22, 18, ch - 30); c.fillRect(x + 30, y + 22, cw - 37, ch - 30); }
        else { c.fillRect(x + 7, y + 22, cw - 14, ch - 34); c.fillStyle = '#000'; c.fillRect(x + cw / 2 - 1, y + 22, 2, ch - 34); }
      } else if (r() < 0.5) {
        c.fillStyle = `rgba(255,232,190,${0.45 + r() * 0.55})`;
        c.fillRect(x + 15, y + 17, 34, r() < 0.3 ? 24 : 46);                          // some with half-drawn blinds
        c.fillStyle = '#000'; c.fillRect(x + 31, y + 17, 2, 46); c.fillRect(x + 15, y + 39, 34, 2);
      }
    });
  });
  const glowTex = canvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.62)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });

  // ---------------------------------------------------------------- materials
  const white = '#ffffff';
  const groundMat = mat('#8E8A81', { roughness: 0.95 });
  const pavingMat = mat(white, { map: pavingTex, vertexColors: true, roughness: 0.92 });
  const asphaltMat = mat(white, { map: asphaltTex, vertexColors: true, roughness: 0.96 });
  const markMat = mat(white, { vertexColors: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const propMat = mat(white, { vertexColors: true, roughness: 0.8 });
  const leafMat = mat(white, { vertexColors: true, roughness: 0.9, flatShading: true });
  const paintMat = mat(white, { vertexColors: true, roughness: 0.22, metalness: 0.55, envMapIntensity: 1.3 }); // car paint: picks up sky reflections
  const wallMat = mat(white, { map: wallTex, vertexColors: true, roughness: 0.9, emissive: COLORS.windowGlow, emissiveMap: litTex, emissiveIntensity: 0, unique: true });
  const lensMat = mat('#E9E2D2', { roughness: 0.4, emissive: COLORS.windowGlow, emissiveIntensity: 0, unique: true });
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex, color: COLORS.windowGlow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const beamMat = new THREE.MeshBasicMaterial({ map: glowTex, color: '#FFE9C4', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const carLightMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

  // ---------------------------------------------------------------- layout numbers
  const [SW0, SW1] = DIM.SIDEWALK_Z, [RD0, RD1] = DIM.ROAD_Z, [FS0, FS1] = DIM.FAR_SIDEWALK_Z;
  const [SX0, SX1] = DIM.STREET_X;
  const ROAD_Y = -0.15;
  const FAR = 130;                       // the street runs on into the fog past the modelled block
  const PARK_Z = RD0 + 2.1;              // parking strip along the near kerb
  const CENTRE_Z = (PARK_Z + RD1) / 2;
  const LANE_NEAR = CENTRE_Z - 1.45;     // drives toward -X (right-hand traffic)
  const LANE_FAR = CENTRE_Z + 1.45;      // drives toward +X
  const hw = DIM.W / 2, hd = DIM.D / 2;
  const CROSS_X = [hw + 1.2, hw + 4.2];  // zebra crossing just past the east end of the building

  const paving = [], asphalt = [], marks = [], props = [], leaves = [], walls = [], lenses = [], pools = [], parked = [];

  // ---------------------------------------------------------------- ground, road, sidewalks
  const ground = new THREE.Mesh(new THREE.CircleGeometry(260, 40), groundMat);   // 120 m of ground plus an apron that fades into the fog
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.2; ground.receiveShadow = true; ground.name = 'ground';
  group.add(ground);

  const PAVE = 2.34;                     // two slabs per tile, so the 3.5 m sidewalk is three slabs deep
  addQuad(paving, -FAR, FAR, SW0, SW1 - 0.2, 0, white, PAVE);
  addQuad(paving, -FAR, FAR, FS0 + 0.2, FS1, 0, white, PAVE);
  addQuad(paving, -FAR, FAR, FS1, 75, 0, '#DAD6CE', PAVE * 2);          // far block
  addQuad(paving, -FAR, SX0 - 1, -75, SW0, 0, '#DAD6CE', PAVE * 2);     // near block, beyond the lots
  addQuad(paving, SX1 + 1, FAR, -75, SW0, 0, '#DAD6CE', PAVE * 2);
  addQuad(paving, SX0 - 1, SX1 + 1, -75, -16, 0, '#DAD6CE', PAVE * 2);

  addQuad(asphalt, -FAR, FAR, RD0, RD1, ROAD_Y, white, 6);
  addQuad(asphalt, SX0 - 1, SX1 + 1, -16, SW0, 0, white, 6, 1.9);       // lot and alley around (and under) the building
  addQuad(asphalt, -14.5, 14.5, FS1 + 1.6, FS1 + 15, 0.02, white, 6, 1.7); // car park across the street

  // kerbs
  addBox(props, FAR * 2, 0.2, 0.22, 0, ROAD_Y + 0.085, SW1 - 0.09, '#CFCBC2');
  addBox(props, FAR * 2, 0.2, 0.22, 0, ROAD_Y + 0.085, FS0 + 0.09, '#CFCBC2');

  // road markings
  const MY = ROAD_Y + 0.012, lineW = 0.12, dash = '#D9BE73', paintW = '#E6E2D8';
  for (let x = -FAR + 1; x < FAR; x += 6) {
    if (x + 3 > CROSS_X[0] - 1.6 && x < CROSS_X[1] + 1.6) continue;
    addQuad(marks, x, x + 3, CENTRE_Z - lineW / 2, CENTRE_Z + lineW / 2, MY, dash);
  }
  for (const seg of [[-FAR, CROSS_X[0] - 0.9], [CROSS_X[1] + 0.9, FAR]]) {
    addQuad(marks, seg[0], seg[1], RD1 - 0.32, RD1 - 0.32 + lineW, MY, paintW);
    addQuad(marks, seg[0], seg[1], PARK_Z - lineW / 2, PARK_Z + lineW / 2, MY, paintW, 1, 0.8);
  }
  for (let z = RD0 + 0.35; z + 0.45 < RD1 - 0.2; z += 0.95) addQuad(marks, CROSS_X[0], CROSS_X[1], z, z + 0.5, MY, paintW);   // zebra
  addQuad(marks, CROSS_X[1] + 1.1, CROSS_X[1] + 1.45, PARK_Z, CENTRE_Z - 0.1, MY, paintW);    // stop lines
  addQuad(marks, CROSS_X[0] - 1.45, CROSS_X[0] - 1.1, CENTRE_Z + 0.1, RD1 - 0.3, MY, paintW);

  // ---------------------------------------------------------------- cars
  const CAR_COLORS = ['#C7C3BA', '#2B2F36', '#8C2F27', '#2F4F6E', '#E9E4D8', '#5F6B76', '#3F5A46', '#C9A45C', '#7A8791', '#40332E'];
  const CAR_TYPES = {
    sedan:  { L: 4.5, W: 1.8, r: 0.33, belt: 0.9, nose: 0.7, roof: 1.4, cab: [1.0, 0.3, -1.0, -1.75] },
    hatch:  { L: 4.0, W: 1.75, r: 0.32, belt: 0.92, nose: 0.74, roof: 1.46, cab: [0.85, 0.3, -1.55, -1.92] },
    suv:    { L: 4.7, W: 1.9, r: 0.38, belt: 1.05, nose: 0.86, roof: 1.7, cab: [1.1, 0.55, -2.05, -2.28] },
    pickup: { L: 5.2, W: 1.9, r: 0.38, belt: 1.05, nose: 0.86, roof: 1.7, cab: [1.3, 0.8, -0.35, -0.5], bed: true },
  };
  const TYPE_NAMES = ['sedan', 'suv', 'hatch', 'sedan', 'pickup', 'suv', 'sedan', 'hatch'];
  const wheelX = (T) => T.L / 2 - 0.85;
  const wheelZ = (T) => T.W / 2 - 0.12;

  // A car facing +X with its wheels' contact points at y = 0. Returns lists of painted geometries.
  function carParts(T, color, withWheels) {
    const body = [], head = [], tail = [];
    const h = T.L / 2, wx = wheelX(T), ra = T.r + 0.07, y0 = T.r;
    const s = new THREE.Shape();
    s.moveTo(-h, y0 + 0.02);
    s.lineTo(-wx - ra, y0); s.absarc(-wx, y0, ra, Math.PI, 0, true);
    s.lineTo(wx - ra, y0); s.absarc(wx, y0, ra, Math.PI, 0, true);
    s.lineTo(h - 0.04, y0 + 0.02); s.lineTo(h, T.nose - 0.12); s.lineTo(h - 0.14, T.nose + 0.06);
    s.lineTo(T.cab[0] - 0.05, T.belt); s.lineTo(-h + 0.08, T.belt); s.lineTo(-h, T.belt - 0.16);
    const lower = new THREE.ExtrudeGeometry(s, { depth: T.W, bevelEnabled: false, curveSegments: 5 });
    lower.translate(0, 0, -T.W / 2);
    body.push(paint(lower, color));
    addBox(body, T.L - 0.5, 0.42, T.W - 0.5, 0, y0 + 0.08, 0, '#17191C');                      // underbody, fills the wheel arches
    const c = new THREE.Shape();                                                               // glasshouse
    c.moveTo(T.cab[3], T.belt - 0.02); c.lineTo(T.cab[0], T.belt - 0.02); c.lineTo(T.cab[1], T.roof); c.lineTo(T.cab[2], T.roof);
    const gw = T.W - 0.26;
    const glass = new THREE.ExtrudeGeometry(c, { depth: gw, bevelEnabled: false });
    glass.translate(0, 0, -gw / 2);
    body.push(paint(glass, '#1F2A33'));
    const roofLen = T.cab[1] - T.cab[2];
    addBox(body, roofLen + 0.12, 0.07, gw + 0.06, (T.cab[1] + T.cab[2]) / 2, T.roof + 0.025, 0, color);          // roof panel
    addBox(body, 0.1, T.roof - T.belt, gw + 0.03, (T.cab[1] + T.cab[2]) / 2 + (T.bed ? 0 : 0.15), (T.roof + T.belt) / 2, 0, color); // B pillar
    if (T.bed) addBox(body, -T.cab[3] + h - 0.75, 0.04, T.W - 0.3, (T.cab[3] - h) / 2 + 0.02, T.belt + 0.005, 0, '#17191C');
    addBox(body, 0.1, 0.18, T.W + 0.02, h - 0.02, y0 + 0.12, 0, '#22262B');                    // bumpers
    addBox(body, 0.1, 0.18, T.W + 0.02, -h + 0.02, y0 + 0.12, 0, '#22262B');
    for (const sz of [-1, 1]) {
      addBox(body, 0.16, 0.1, 0.14, T.cab[0] - 0.15, T.belt + 0.06, sz * (T.W / 2 + 0.05), color);               // mirrors
      addBox(head, 0.08, 0.15, 0.42, h - 0.03, T.nose - 0.08, sz * (T.W / 2 - 0.36), '#FFF3D6');
      addBox(tail, 0.08, 0.14, 0.46, -h + 0.03, T.belt - 0.2, sz * (T.W / 2 - 0.36), '#FF2A1C');
    }
    if (withWheels) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const w = wheelGeo(T.r); w.translate(sx * wx, T.r, sz * wheelZ(T)); body.push(w);
    }
    return { body, head, tail };
  }
  function wheelGeo(r) {
    const list = [];
    const tyre = new THREE.CylinderGeometry(r, r, 0.24, 14); tyre.rotateX(Math.PI / 2); list.push(paint(tyre, '#15171A'));
    const hub = new THREE.CylinderGeometry(r * 0.56, r * 0.56, 0.26, 10); hub.rotateX(Math.PI / 2); list.push(paint(hub, '#9BA1A6'));
    addBox(list, r * 1.02, r * 0.2, 0.275, 0, 0, 0, '#3A3E43');                                // spokes, so the spin reads
    addBox(list, r * 0.2, r * 1.02, 0.275, 0, 0, 0, '#3A3E43');
    return merge(list);
  }
  const mx = new THREE.Matrix4();
  function parkCar(typeName, color, x, y, z, ry) {
    const parts = carParts(CAR_TYPES[typeName], color, true);
    for (const g of parts.head) paint(g, '#D5D2C8');
    for (const g of parts.tail) paint(g, '#7E1E19');
    mx.makeRotationY(ry).setPosition(x, y, z);
    for (const g of [...parts.body, ...parts.head, ...parts.tail]) { g.applyMatrix4(mx); parked.push(g); }
  }
  let carPick = 0;
  const nextCar = () => { carPick++; return [TYPE_NAMES[carPick % TYPE_NAMES.length], CAR_COLORS[(carPick * 3 + 1) % CAR_COLORS.length]]; };

  // parked along the near kerb, facing -X; clear of the entrance (x = 0) and of the crossing
  const kerbSpots = [-8.6, 23.6, -21.5, 8.4, -29.8, 30.2, -37.5, 37.4];
  const kerbCount = Math.round(lerp(3, 6, detail));
  for (let i = 0; i < kerbCount; i++) { const [t, c] = nextCar(); parkCar(t, c, kerbSpots[i] + (rnd() - 0.5) * 0.5, ROAD_Y, RD0 + 1.0, Math.PI); }

  // east lot: a row of bays against the neighbour's wall
  const LOT_X = [hw + 1.5, 30], bayW = 2.75;
  for (let i = 0; i <= 4; i++) addQuad(marks, LOT_X[1] - 5.6, LOT_X[1] - 0.6, -5.4 + i * bayW - 0.05, -5.4 + i * bayW + 0.05, 0.012, paintW);
  const lotFill = detail > 0.6 ? [0, 2, 3] : [1];
  for (const i of lotFill) { const [t, c] = nextCar(); parkCar(t, c, LOT_X[1] - 3.1, 0, -5.4 + (i + 0.5) * bayW, rnd() > 0.5 ? 0 : Math.PI); }

  // car park across the street: two rows, low enough to stay under every camera view
  const CP_Z0 = FS1 + 1.6;
  for (const rowZ of [CP_Z0 + 3.2, CP_Z0 + 10.2]) {
    for (let i = 0; i <= 9; i++) addQuad(marks, -12.6 + i * 2.8 - 0.05, -12.6 + i * 2.8 + 0.05, rowZ - 2.6, rowZ + 2.6, 0.032, paintW);
    for (let i = 0; i < 9; i++) {
      if (rnd() > 0.25 + detail * 0.4) continue;
      const [t, c] = nextCar();
      parkCar(t, c, -12.6 + (i + 0.5) * 2.8, 0.02, rowZ + (rnd() - 0.5) * 0.4, rnd() > 0.5 ? Math.PI / 2 : -Math.PI / 2);
    }
  }
  for (const [a, b] of [[-14.5, -2.5], [2.5, 14.5]]) {                   // hedge between the car park and the far sidewalk
    addBox(props, b - a, 0.35, 0.9, (a + b) / 2, 0.175, FS1 + 0.75, '#A9A49A');
    addBox(leaves, b - a - 0.2, 0.6, 0.7, (a + b) / 2, 0.62, FS1 + 0.75, '#5E7C5A');
  }

  // moving cars
  const SPAN0 = SX0 - 7, SPAN1 = SX1 + 7, SPAN = SPAN1 - SPAN0;           // loop just past both ends of STREET_X so the wrap is off screen
  const cars = [];
  const nCars = Math.max(0, q.cars | 0);
  const beamGeo = new THREE.PlaneGeometry(10, 5.4); beamGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < nCars; i++) {
    const lane = i % 2, dir = lane === 0 ? -1 : 1;
    const typeName = ['sedan', 'suv', 'hatch', 'pickup', 'sedan', 'suv'][i % 6];
    const T = CAR_TYPES[typeName];
    const color = CAR_COLORS[(i * 2 + 2) % CAR_COLORS.length];
    const parts = carParts(T, color, false);
    const g = new THREE.Group(); g.name = 'car-' + i;
    const body = new THREE.Mesh(merge(parts.body), paintMat); body.castShadow = true; body.receiveShadow = false;
    const lamps = new THREE.Mesh(merge([...parts.head, ...parts.tail]), carLightMat);
    const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.set(T.L / 2 + 4.3, 0.04, 0); beam.visible = false; beam.renderOrder = 3;
    g.add(body, lamps, beam);
    g.rotation.y = dir > 0 ? 0 : Math.PI;
    const perLane = Math.ceil(nCars / 2), slot = Math.floor(i / 2);
    const x = SPAN0 + ((slot + 0.25 + lane * 0.37 + rnd() * 0.3) / perLane) * SPAN;
    const base = 6.2 + rnd() * 3.4;
    g.position.set(x, ROAD_Y, lane === 0 ? LANE_NEAR : LANE_FAR);
    group.add(g);
    cars.push({ g, beam, T, lane, dir, x, v: base, base, wx: wheelX(T), wz: wheelZ(T), s: T.r / 0.34 });
  }
  let wheels = null;
  const wm = new THREE.Matrix4(), wv = new THREE.Vector3();
  function placeWheels() {
    if (!wheels) return;
    let k = 0;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i], a = -c.x / c.T.r;
      for (let sx = -1; sx <= 1; sx += 2) for (let sz = -1; sz <= 1; sz += 2) {
        wm.makeRotationZ(a); wv.set(c.s, c.s, 1); wm.scale(wv);
        wm.setPosition(c.x + sx * c.wx, ROAD_Y + c.T.r, c.g.position.z + sz * c.wz);
        wheels.setMatrixAt(k++, wm);
      }
    }
    wheels.instanceMatrix.needsUpdate = true;
  }
  if (cars.length) {
    wheels = new THREE.InstancedMesh(wheelGeo(0.34), propMat, cars.length * 4);
    wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    wheels.frustumCulled = false; wheels.castShadow = true; wheels.name = 'car-wheels';
    group.add(wheels);
    placeWheels();
  }

  // ---------------------------------------------------------------- street lamps
  const lampSpots = [];
  for (const x of [-77, -55, -33, -11, 11, 33, 55, 77]) lampSpots.push({ x, z: SW1 - 0.45, dir: 1 });
  for (const x of [-66, -44, -22, 22, 44, 66]) lampSpots.push({ x, z: FS0 + 0.45, dir: -1 });   // none at x = 0: the home-view camera sits there
  const LAMP_H = 6.1, ARM = 1.55, metal = '#2A2E33';
  const poolGeoSrc = [];
  for (const L of lampSpots) {
    const hz = L.z + L.dir * ARM;
    addCyl(props, 0.15, 0.17, 0.6, 8, L.x, 0.3, L.z, metal);
    addCyl(props, 0.055, 0.085, LAMP_H, 8, L.x, LAMP_H / 2, L.z, metal);
    addBox(props, 0.07, 0.07, ARM + 0.1, L.x, LAMP_H - 0.02, L.z + L.dir * (ARM / 2), metal);
    addBox(props, 0.05, 0.05, 0.9, L.x, LAMP_H - 0.34, L.z + L.dir * 0.3, metal, 0, -L.dir * 0.82);          // brace
    addBox(props, 0.36, 0.05, 0.78, L.x, LAMP_H + 0.02, hz, metal);
    addBox(lenses, 0.3, 0.1, 0.7, L.x, LAMP_H - 0.055, hz, white);
    L.hz = hz;
    const p = new THREE.PlaneGeometry(13, 13); p.rotateX(-Math.PI / 2); p.translate(L.x, 0.045, hz);
    poolGeoSrc.push(paint(p, white));
    const halo = new THREE.PlaneGeometry(2.2, 2.2); halo.translate(L.x, LAMP_H - 0.1, hz + 0.06);   // soft glow round the head, facing the street-side camera
    poolGeoSrc.push(paint(halo, white));
  }
  const lensMesh = addMesh(lenses, lensMat, false, false, false, 'lamp-lenses');
  const poolMesh = new THREE.Mesh(merge(poolGeoSrc, true), poolMat);
  poolMesh.name = 'lamp-pools'; poolMesh.visible = false; poolMesh.renderOrder = 2;
  group.add(poolMesh);

  // real lights: only at the lamps nearest the building, never more than the budget
  const lights = [];
  const nearest = lampSpots.slice().sort((a, b) => (Math.abs(a.x) + (a.dir < 0 ? 4 : 0)) - (Math.abs(b.x) + (b.dir < 0 ? 4 : 0)));
  const nLights = Math.max(0, Math.min(q.maxLights | 0, nearest.length, 6));
  for (let i = 0; i < nLights; i++) {
    const L = nearest[i];
    const p = new THREE.PointLight(COLORS.windowGlow, 0, 30, 2);
    p.position.set(L.x, LAMP_H - 0.5, L.hz); p.castShadow = false;
    group.add(p); lights.push(p);
  }

  // ---------------------------------------------------------------- trees and furniture on the near sidewalk
  const treeZ = SW1 - 0.85;
  const treeSpots = [hw + 5.6, -(hw + 3.6), hw + 11.6, -(hw + 10), -(hw + 16.6)];   // all beside the facade, never in front of it
  const nTrees = detail >= 0.9 ? 5 : detail >= 0.7 ? 4 : 3;
  const blobDet = detail >= 0.7 ? 1 : 0;
  const leafA = new THREE.Color('#58775A'), leafB = new THREE.Color('#88A67E'), leafC = new THREE.Color();
  function tree(x, z, s) {
    addBox(props, 1.45, 0.05, 1.45, x, 0.02, z, '#4B4138');
    addBox(props, 1.2, 0.06, 1.2, x, 0.025, z, '#3A322B');
    const th = 2.9 * s;
    addCyl(props, 0.1 * s, 0.17 * s, th, 6, x, th / 2, z, '#6A5546');
    const top = th + 0.9 * s;
    const mix = () => '#' + leafC.copy(leafA).lerp(leafB, rnd()).lerp(tmpColor.set(COLORS.leaf), 0.45).getHexString();
    addBlob(leaves, 1.35 * s, x, top, z, mix(), 0.85, blobDet);
    const n = 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + rnd() * 0.8, rr = (0.75 + rnd() * 0.35) * s;
      addBlob(leaves, (0.8 + rnd() * 0.3) * s, x + Math.cos(a) * rr, top - 0.35 * s + (rnd() - 0.3) * 0.9 * s, z + Math.sin(a) * rr, mix(), 0.85, blobDet);
    }
  }
  for (let i = 0; i < nTrees; i++) tree(treeSpots[i], treeZ, 0.92 + rnd() * 0.2);

  function planter(x, z, w = 1.3) {
    addBox(props, w, 0.55, 0.55, x, 0.275, z, '#8E7355');
    addBox(props, w + 0.06, 0.06, 0.61, x, 0.56, z, '#6F5941');
    for (let i = 0; i < 3; i++) addBlob(leaves, 0.3 + rnd() * 0.08, x + (i - 1) * w * 0.3, 0.78 + rnd() * 0.08, z, i === 1 ? '#7FA077' : '#5F8160', 0.9, 0);
  }
  const fz = SW1 - 0.8;
  planter(-3.4, fz); planter(3.4, fz);
  // bench facing the building, with a litter bin beside it
  const bx = -6.6, wood = COLORS.wood;
  for (let i = 0; i < 3; i++) addBox(props, 1.7, 0.04, 0.12, bx, 0.46, fz - 0.16 + i * 0.15, wood);
  for (let i = 0; i < 2; i++) addBox(props, 1.7, 0.11, 0.035, bx, 0.66 + i * 0.16, fz + 0.24, wood);
  for (const sx of [-0.72, 0.72]) { addBox(props, 0.06, 0.46, 0.44, bx + sx, 0.23, fz, metal); addBox(props, 0.06, 0.48, 0.05, bx + sx, 0.66, fz + 0.26, metal); }
  addCyl(props, 0.26, 0.22, 0.85, 10, bx + 1.6, 0.425, fz, '#3B4046');
  addCyl(props, 0.28, 0.28, 0.06, 10, bx + 1.6, 0.86, fz, metal);
  // hydrant near the crossing
  const hx = hw - 1.6, red = '#B8463A';
  addCyl(props, 0.16, 0.16, 0.06, 8, hx, 0.03, fz, red); addCyl(props, 0.11, 0.12, 0.55, 8, hx, 0.3, fz, red);
  addCyl(props, 0.13, 0.13, 0.05, 8, hx, 0.56, fz, red); addBlob(props, 0.115, hx, 0.6, fz, red, 0.9, 0);
  addBox(props, 0.38, 0.09, 0.09, hx, 0.4, fz, red); addBox(props, 0.09, 0.09, 0.2, hx, 0.36, fz + 0.1, red);
  // mailbox near the west corner
  const mbx = -(hw + 0.9), blue = '#2F4F6E';
  addBox(props, 0.5, 0.8, 0.5, mbx, 0.62, fz, blue);
  { const g = new THREE.CylinderGeometry(0.25, 0.25, 0.5, 10, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2); g.translate(mbx, 1.02, fz); props.push(paint(g, blue)); }
  for (const sx of [-0.2, 0.2]) for (const sz of [-0.2, 0.2]) addBox(props, 0.05, 0.24, 0.05, mbx + sx, 0.12, fz + sz, metal);
  if (detail > 0.6) {
    // bike rack: three hoops
    for (let i = 0; i < 3; i++) {
      const rx = 6.4 + i * 0.75;
      addBox(props, 0.05, 0.8, 0.05, rx, 0.4, fz - 0.3, '#8D949A'); addBox(props, 0.05, 0.8, 0.05, rx, 0.4, fz + 0.3, '#8D949A');
      addBox(props, 0.05, 0.05, 0.65, rx, 0.8, fz, '#8D949A');
    }
    planter(-(hw + 6.8), SW0 + 0.6, 1.6); planter(hw + 20.5, SW0 + 0.6, 1.6);
    // a bench and planters on the far sidewalk, well to the side of the home-view camera
    planter(-9, FS1 - 0.5, 1.6); planter(9, FS1 - 0.5, 1.6);
  }

  // ---------------------------------------------------------------- neighbouring buildings
  const roofCol = '#5B5E63';
  function building(x0, x1, z0, z1, storeys, color, o = {}) {
    const h = storeys * WALL_STOREY, v1 = storeys / TEX_ROWS;
    const face = (ax, az, bx, bz) => {
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / WALL_BAY));
      const u0 = Math.floor(rnd() * TEX_COLS) / TEX_COLS;
      addWall(walls, ax, az, bx, bz, 0, h, u0, u0 + n / TEX_COLS, 0, v1, color);
    };
    face(x0, z1, x1, z1); face(x1, z1, x1, z0); face(x1, z0, x0, z0); face(x0, z0, x0, z1);
    const dark = '#' + tmpColor.set(color).multiplyScalar(0.78).getHexString();
    const pw = 0.3, ph = 0.55, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    addQuad(props, x0 + pw, x1 - pw, z0 + pw, z1 - pw, h + 0.05, roofCol);
    addBox(props, w + 0.1, ph, pw, cx, h + ph / 2, z1 - pw / 2 + 0.05, dark); addBox(props, w + 0.1, ph, pw, cx, h + ph / 2, z0 + pw / 2 - 0.05, dark);
    addBox(props, pw, ph, d - pw * 2 + 0.1, x0 + pw / 2 - 0.05, h + ph / 2, cz, dark); addBox(props, pw, ph, d - pw * 2 + 0.1, x1 - pw / 2 + 0.05, h + ph / 2, cz, dark);
    const units = o.roofUnits === undefined ? (detail > 0.5 ? 1 + Math.floor(rnd() * 3) : 0) : o.roofUnits;
    for (let i = 0; i < units; i++) {
      const uw = 1.2 + rnd() * 1.6, ud = 1.1 + rnd() * 1.2, uh = 0.7 + rnd() * 0.6;
      addBox(props, uw, uh, ud, x0 + 1.6 + rnd() * Math.max(0.1, w - 3.2), h + 0.05 + uh / 2, z0 + 1.6 + rnd() * Math.max(0.1, d - 3.2), rnd() > 0.5 ? '#9EA3A6' : '#7C8186');
    }
    if (o.awning) addBox(props, w - 1.2, 0.08, 1.15, cx, 2.92, (o.awningSide < 0 ? z0 - 0.5 : z1 + 0.5), o.awning, 0, (o.awningSide < 0 ? -0.28 : 0.28));
  }
  const WALLS = ['#D8CCB6', '#A3ADB3', '#C4B095', '#B7A08A', '#8F7C6E', '#CFC8BC', '#9AA08F', '#B08D78', '#7F8891', '#C9B9A6'];
  const pickWall = () => WALLS[Math.floor(rnd() * WALLS.length)];
  // our block: an alley on the west side, the parking lot on the east side
  building(-(hw + 21), -(hw + 3.2), -9, SW0 - 0.4, 3, '#D3C4A8', { awning: '#3F5A46' });
  building(SX0 - 1, -(hw + 21.6), -8, SW0 - 0.2, 2, '#9FAAB1', { awning: '#7C3E2E' });
  building(LOT_X[1] + 0.5, SX1 + 1, -8, SW0 - 0.4, 2, '#C2AD92', { awning: '#2F4F6E' });
  // across the street: low and set back, never in front of the facade (|x| < 16 is the open car park)
  building(-44, -16.5, FS1 + 3.5, FS1 + 14.5, 1, '#D8CCB6', { awning: '#7C3E2E', awningSide: -1 });
  building(17, 30.5, FS1 + 3.5, FS1 + 13.5, 1, '#B39A84', { awning: '#3F5A46', awningSide: -1 });
  building(31, 45, FS1 + 3.5, FS1 + 14.5, 1, '#A3ADB3', { awning: '#C9A45C', awningSide: -1 });
  // further along the street in both directions, fading into the fog
  for (const side of [-1, 1]) {
    let x = SX1 + 2.5;
    while (x < 112) {
      const w = 11 + rnd() * 9, st = 1 + Math.floor(rnd() * 3.4);
      const a = side > 0 ? x : -(x + w), b = side > 0 ? x + w : -x;
      building(a, b, -8 - rnd() * 3, SW0 - 0.2 - rnd() * 0.5, st, pickWall(), { roofUnits: 1 });
      x += w + (rnd() > 0.7 ? 3 : 0.5);
    }
    x = SX1 + 2;
    while (x < 112) {
      const w = 12 + rnd() * 10, st = 1 + Math.floor(rnd() * 1.6);
      const a = side > 0 ? x : -(x + w), b = side > 0 ? x + w : -x;
      building(a, b, FS1 + 3 + rnd(), FS1 + 13 + rnd() * 3, st, pickWall(), { roofUnits: 1 });
      x += w + (rnd() > 0.6 ? 4 : 0.6);
    }
  }
  // the next street back, so the skyline behind the lofts is not empty
  {
    let x = -96;
    while (x < 96) {
      const w = 12 + rnd() * 9, st = 2 + Math.floor(rnd() * 2.6);
      building(x, x + w, -31 - rnd() * 3, -17.5, st, pickWall(), { roofUnits: 1 });
      x += w + (rnd() > 0.65 ? 3.5 : 0.5);
    }
  }
  // back lot: a fence line and a couple of bins behind the building
  addBox(props, 1.6, 1.2, 1.0, -(hw - 3), 0.6, -(hd + 2.2), '#3F5A46'); addBox(props, 1.6, 1.2, 1.0, -(hw - 5), 0.6, -(hd + 2.2), '#4A5661');

  // ---------------------------------------------------------------- build the merged meshes
  addMesh(paving, pavingMat, false, true, true, 'paving');
  addMesh(asphalt, asphaltMat, false, true, true, 'asphalt');
  addMesh(marks, markMat, false, true, false, 'markings');
  addMesh(props, propMat, true, true, false, 'props');
  addMesh(leaves, leafMat, true, true, false, 'foliage');
  addMesh(walls, wallMat, true, true, true, 'neighbours');
  addMesh(parked, paintMat, true, true, false, 'parked-cars');

  // ---------------------------------------------------------------- animation
  const moving = !ctx.reduce && cars.length > 0;
  function update(t, dt) {
    if (!moving) return;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      let want = c.base;
      for (let j = 0; j < cars.length; j++) {                    // keep a gap to the car ahead in the same lane
        const o = cars[j];
        if (j === i || o.lane !== c.lane) continue;
        let gap = (o.x - c.x) * c.dir;
        if (gap < 0) gap += SPAN;
        if (gap < 16) want = Math.min(want, Math.max(0, o.v + (gap - 9) * 0.7));
      }
      c.v += (want - c.v) * Math.min(1, dt * 2);
      c.x += c.dir * c.v * dt;
      if (c.x > SPAN1) c.x -= SPAN; else if (c.x < SPAN0) c.x += SPAN;
      c.g.position.x = c.x;
    }
    placeWheels();
  }

  function setDusk(k) {
    const e = k * k * (3 - 2 * k);
    lensMat.emissiveIntensity = 3.2 * e;
    if (lensMesh) lensMesh.visible = true;
    poolMat.opacity = 0.34 * e; poolMesh.visible = e > 0.005;
    beamMat.opacity = 0.42 * e;
    for (let i = 0; i < cars.length; i++) cars[i].beam.visible = e > 0.005;
    carLightMat.color.setScalar(lerp(0.42, 1.5, e));
    wallMat.emissiveIntensity = 1.15 * e;
    for (let i = 0; i < lights.length; i++) lights[i].intensity = 70 * e;
  }
  setDusk(0);

  return { group, update, setDusk };
}
