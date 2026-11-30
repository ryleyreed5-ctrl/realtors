// Building shell and floors. Owner: sub-agent 1. Interface: PLAN.md section 5.1.
// Everything static is merged by hand into a few big geometries (brick, flat vertex-coloured trim, timber floor, glass).
// Each home owns one "front section" group (brick + trim/mullions + 3 glass bays + plaque) that the cutaway hides.
import * as THREE from 'three';

// ---------- hand-rolled geometry batch (no BufferGeometryUtils in this project) ----------
const colorCache = new Map();
function rgb(hex) {
  let c = colorCache.get(hex);
  if (!c) { const k = new THREE.Color(hex); c = [k.r, k.g, k.b]; colorCache.set(hex, c); }
  return c;
}

/** Collects boxes (world-scaled UVs: su x sv metres per texture tile) and arbitrary geometries into one BufferGeometry. */
function makeBatch(su = 1, sv = 1) {
  const P = [], N = [], U = [], C = [];
  let col = [1, 1, 1];
  const vert = (x, y, z, nx, ny, nz, u, v) => { P.push(x, y, z); N.push(nx, ny, nz); U.push(u / su, v / sv); C.push(col[0], col[1], col[2]); };
  // a, b, c, d counter-clockwise seen from outside. uv picks the two world axes that lie in the face.
  function quad(a, b, c, d, n, ui, vi) {
    for (const p of [a, b, c, a, c, d]) vert(p[0], p[1], p[2], n[0], n[1], n[2], p[ui], p[vi]);
  }
  const api = {
    get count() { return P.length / 3; },
    color(hex) { col = rgb(hex); return api; },
    box(x0, x1, y0, y1, z0, z1) {
      if (x1 - x0 < 1e-5 || y1 - y0 < 1e-5 || z1 - z0 < 1e-5) return api;
      quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], 2, 1);
      quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], 2, 1);
      quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], 0, 2);
      quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], 0, 2);
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], 0, 1);
      quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], 0, 1);
      return api;
    },
    /** Any geometry, placed with a Matrix4. Keeps its own UVs. */
    add(geo, m) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      if (m) g.applyMatrix4(m);
      const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i));
        U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); C.push(col[0], col[1], col[2]);
      }
      g.dispose(); geo.dispose();
      return api;
    },
    build(dy = 0) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      if (dy) g.translate(0, dy, 0);
      g.computeBoundingSphere(); g.computeBoundingBox();
      return g;
    },
  };
  return api;
}

// A wall runs along x (thickness in z) or along z (thickness in x). put() maps (along, y, through) to a box.
const put = (B, axis, a0, a1, y0, y1, t0, t1) => (axis === 'x' ? B.box(a0, a1, y0, y1, t0, t1) : B.box(t0, t1, y0, y1, a0, a1));

/** Solid wall band with rectangular openings (sorted along the run). */
function wallRun(B, axis, a0, a1, t0, t1, y0, y1, ops) {
  let cur = a0;
  for (const o of ops) {
    put(B, axis, cur, o.a0, y0, y1, t0, t1);
    put(B, axis, o.a0, o.a1, y0, o.y0, t0, t1);
    put(B, axis, o.a0, o.a1, o.y1, y1, t0, t1);
    cur = o.a1;
  }
  put(B, axis, cur, a1, y0, y1, t0, t1);
}

/** Steel factory window: frame, muntin grid, a heavier pivot sash in the middle, and one glass sheet. */
function windowFill(F, G, axis, a0, a1, y0, y1, tc, cols, rows, steel) {
  const fw = 0.07, mw = 0.032, w = a1 - a0, h = y1 - y0;
  F.color(steel);
  put(F, axis, a0, a0 + fw, y0, y1, tc - 0.05, tc + 0.05);
  put(F, axis, a1 - fw, a1, y0, y1, tc - 0.05, tc + 0.05);
  put(F, axis, a0 + fw, a1 - fw, y0, y0 + fw, tc - 0.05, tc + 0.05);
  put(F, axis, a0 + fw, a1 - fw, y1 - fw, y1, tc - 0.05, tc + 0.05);
  for (let i = 1; i < cols; i++) { const a = a0 + (w * i) / cols; put(F, axis, a - mw / 2, a + mw / 2, y0 + fw, y1 - fw, tc - 0.026, tc + 0.026); }
  for (let j = 1; j < rows; j++) { const y = y0 + (h * j) / rows; put(F, axis, a0 + fw, a1 - fw, y - mw / 2, y + mw / 2, tc - 0.022, tc + 0.022); }
  if (cols >= 4 && rows >= 4) { // pivot sash
    const c0 = Math.floor(cols / 2) - 1, c1 = c0 + 2, r0 = 1, r1 = rows - 2, s = 0.06;
    const sa0 = a0 + (w * c0) / cols, sa1 = a0 + (w * c1) / cols, sy0 = y0 + (h * r0) / rows, sy1 = y0 + (h * r1) / rows;
    put(F, axis, sa0 - s / 2, sa0 + s / 2, sy0, sy1, tc - 0.04, tc + 0.04);
    put(F, axis, sa1 - s / 2, sa1 + s / 2, sy0, sy1, tc - 0.04, tc + 0.04);
    put(F, axis, sa0, sa1, sy0 - s / 2, sy0 + s / 2, tc - 0.04, tc + 0.04);
    put(F, axis, sa0, sa1, sy1 - s / 2, sy1 + s / 2, tc - 0.04, tc + 0.04);
  }
  if (G) put(G, axis, a0 + 0.02, a1 - 0.02, y0 + 0.02, y1 - 0.02, tc - 0.008, tc + 0.008);
}

const smooth = (k) => k * k * (3 - 2 * k);

export function createBuilding(ctx) {
  const { BRAND, COLORS, STATUS, FONTS, DIM } = ctx.config;
  const { mat, canvasTexture, seeded, lerp } = ctx.kit;
  const q = ctx.quality || { detail: 1, allInteriors: true };
  const group = new THREE.Group(); group.name = 'building';

  // ---------- dimensions ----------
  const X0 = -DIM.W / 2, X1 = DIM.W / 2, Z0 = DIM.BACK_Z, Z1 = DIM.FRONT_Z, T = DIM.WALL, S = DIM.SLAB;
  const xi0 = X0 + T, xi1 = X1 - T, zi0 = Z0 + T, zi1 = Z1 - T;
  const PX = DIM.PARTY_X, PH = 0.2;                    // party wall half thickness (matches unitBounds)
  const CLEAR = DIM.FH - S;                            // 3.3 clear height
  const floors = []; for (let n = 1; n <= DIM.STORIES; n++) floors.push(n);
  const ROOF = DIM.ROOF_Y, PAR = ROOF + 1.1;           // parapet top
  const ENT = 1.3;                                     // half width of the permanent entrance bay on the lowest floor
  const SILL = 0.65, HEAD = 2.95, SPAN = 0.55;         // front window sill / head / spandrel heights above the floor
  const lowFloor = Math.min(...ctx.units.map((u) => u.floor), 1);

  const STEEL = COLORS.charcoal, STONE = COLORS.cream, CONC = COLORS.concrete, BEAM = '#7A5A3A', ROOFING = '#54575A';

  // ---------- textures ----------
  const BR_W = 0.24, BR_H = 0.08;                      // brick module incl. mortar, metres
  const brickTex = canvasTexture(512, 512, (g, w, h) => {
    const r = seeded(11), cols = 8, rows = 16, bw = w / cols, bh = h / rows, m = 3;
    g.fillStyle = '#A69686'; g.fillRect(0, 0, w, h);
    const base = new THREE.Color(COLORS.brick), dark = new THREE.Color(COLORS.brickDark), warm = new THREE.Color('#B4664A'), burnt = new THREE.Color('#5C3027'), c = new THREE.Color();
    for (let j = 0; j < rows; j++) {
      const off = (j % 2) * bw * 0.5;
      for (let i = 0; i < cols; i++) {
        const k = r();
        c.copy(base);
        if (k < 0.3) c.lerp(dark, 0.25 + r() * 0.55); else if (k < 0.58) c.lerp(warm, 0.2 + r() * 0.6); else if (k > 0.95) c.lerp(burnt, 0.6);
        c.offsetHSL(0, 0, (r() - 0.5) * 0.035);
        g.fillStyle = '#' + c.getHexString(THREE.SRGBColorSpace);
        const x = i * bw + off, y = j * bh;
        g.fillRect(x, y, bw - m, bh - m); if (x + bw > w) g.fillRect(x - w, y, bw - m, bh - m);
        g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(x, y + bh - m - 3, bw - m, 3); if (x + bw > w) g.fillRect(x - w, y + bh - m - 3, bw - m, 3);
      }
    }
    for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,235,215,0.06)'; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); }
  });
  brickTex.anisotropy = 8;
  const BSU = 8 * BR_W, BSV = 16 * BR_H;               // metres covered by one brick tile

  const WSU = 2, WSV = 2;
  const woodTex = canvasTexture(512, 512, (g, w, h) => {
    const r = seeded(23), n = 16, pw = w / n, base = new THREE.Color(COLORS.wood), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      let y = -r() * h * 0.6;
      while (y < h) {
        const len = h * (0.35 + r() * 0.5);
        c.copy(base).offsetHSL((r() - 0.5) * 0.015, (r() - 0.5) * 0.08, (r() - 0.5) * 0.11);
        g.fillStyle = '#' + c.getHexString(THREE.SRGBColorSpace); g.fillRect(i * pw, y, pw, len);
        g.fillStyle = 'rgba(40,22,8,0.35)'; g.fillRect(i * pw, y + len - 1.5, pw, 1.5);
        y += len;
      }
      for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(60,35,15,0.07)'; g.fillRect(i * pw + r() * pw, 0, 1, h); }
      g.fillStyle = 'rgba(40,22,8,0.4)'; g.fillRect(i * pw, 0, 1.5, h);
    }
  });
  woodTex.anisotropy = 8;

  const staveTex = canvasTexture(128, 64, (g, w, h) => {
    const r = seeded(31), n = 8, base = new THREE.Color('#8C6A48'), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      c.copy(base).offsetHSL(0, (r() - 0.5) * 0.08, (r() - 0.5) * 0.12);
      g.fillStyle = '#' + c.getHexString(THREE.SRGBColorSpace); g.fillRect((i * w) / n, 0, w / n, h);
      g.fillStyle = 'rgba(30,18,8,0.5)'; g.fillRect((i * w) / n, 0, 1.5, h);
    }
    const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(20,12,6,0.28)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  });
  staveTex.repeat.set(5, 1);

  const redraws = [];                                  // text textures, redrawn once the display font has loaded
  function textTexture(w, h, draw) {
    const t = canvasTexture(w, h, draw);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8;
    redraws.push(() => { const c = t.image, g = c.getContext('2d'); g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; });
    return t;
  }
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

  // ---------- materials ----------
  const brickMat = mat('#FFFFFF', { map: brickTex, roughness: 0.93, unique: true });
  const flatMat = mat('#FFFFFF', { vertexColors: true, roughness: 0.78, unique: true });
  const woodMat = mat('#FFFFFF', { map: woodTex, roughness: 0.62, unique: true });
  const tankMat = mat('#FFFFFF', { map: staveTex, roughness: 0.9, unique: true });
  const glassBase = new THREE.Color(q.allInteriors ? COLORS.glass : '#6E8794');
  const glassDim = new THREE.Color('#1B1F24');
  const GLASS_DAY = q.allInteriors ? 0.34 : 0.72, GLASS_DUSK = q.allInteriors ? 0.7 : 0.88;
  const glassOpts = { transparent: true, opacity: GLASS_DAY, roughness: 0.12, metalness: 0.15, depthWrite: false, unique: true };
  const commonGlass = mat(COLORS.glass, { ...glassOpts, opacity: 0.5, emissive: COLORS.windowGlow, emissiveIntensity: 0 });
  const outlineMat = new THREE.MeshBasicMaterial({ color: COLORS.brass });
  const brassC = new THREE.Color(COLORS.brass);

  // ---------- permanent shell ----------
  const B = makeBatch(BSU, BSV);       // brick
  const F = makeBatch();               // flat, vertex coloured: stone, concrete, steel, timber beams
  const Wd = makeBatch(WSU, WSV);      // timber floor finish
  const G = makeBatch();               // glass shared by side, back, door and skylight panes

  // Side and back window openings, per floor.
  const sideOps = (fy) => [-3.1, 3.1].map((c) => ({ a0: c - 1.1, a1: c + 1.1, y0: fy + 0.8, y1: fy + 2.9 }));
  const backOps = (fy) => [-8.6, -3.4, 3.4, 8.6].map((c) => ({ a0: c - 1.0, a1: c + 1.0, y0: fy + 0.8, y1: fy + 2.9 }));

  floors.forEach((n) => {
    const fy = ctx.floorY(n), y0 = fy - S, y1 = fy + CLEAR;
    // exterior walls for this storey (inside faces are the exposed interior brick)
    const so = sideOps(fy), bo = backOps(fy);
    wallRun(B, 'z', Z0, Z1, X0, xi0, y0, y1, so);
    wallRun(B, 'z', Z0, Z1, xi1, X1, y0, y1, so);
    wallRun(B, 'x', xi0, xi1, Z0, zi0, y0, y1, bo);
    so.forEach((o) => {
      windowFill(F, G, 'z', o.a0, o.a1, o.y0, o.y1, X0 + T / 2, 3, 4, STEEL);
      windowFill(F, G, 'z', o.a0, o.a1, o.y0, o.y1, X1 - T / 2, 3, 4, STEEL);
      F.color(STONE);
      F.box(X0 - 0.04, X0 + 0.04, o.y1, o.y1 + 0.2, o.a0 - 0.15, o.a1 + 0.15).box(X0 - 0.07, X0 + 0.1, o.y0 - 0.1, o.y0, o.a0 - 0.08, o.a1 + 0.08);
      F.box(X1 - 0.04, X1 + 0.04, o.y1, o.y1 + 0.2, o.a0 - 0.15, o.a1 + 0.15).box(X1 - 0.1, X1 + 0.07, o.y0 - 0.1, o.y0, o.a0 - 0.08, o.a1 + 0.08);
    });
    bo.forEach((o) => {
      windowFill(F, G, 'x', o.a0, o.a1, o.y0, o.y1, Z0 + T / 2, 3, 4, STEEL);
      F.color(STONE).box(o.a0 - 0.15, o.a1 + 0.15, o.y1, o.y1 + 0.2, Z0 - 0.04, Z0 + 0.04).box(o.a0 - 0.08, o.a1 + 0.08, o.y0 - 0.1, o.y0, Z0 - 0.07, Z0 + 0.1);
    });
    // party wall
    B.box(PX - PH, PX + PH, fy, y1, zi0, zi1);
    if (n !== lowFloor) B.box(PX - PH, PX + PH, fy, y1, zi1, Z1);          // its pier on the front facade
    // slab (its underside is the ceiling below) + timber floor finish, top exactly at floorY
    F.color(CONC).box(xi0, xi1, y0, fy - 0.02, zi0, zi1);
    Wd.box(xi0, xi1, fy - 0.04, fy, zi0, zi1);
    // slab edge on the front: a stone belt course (concrete plinth on the lowest floor), plus thin returns on the sides
    if (n === lowFloor) {
      F.color(CONC).box(X0 - 0.06, X1 + 0.06, y0, fy, zi1, Z1 + 0.07);
      F.box(X0 - 0.06, X0, y0, fy, Z0 - 0.06, zi1).box(X1, X1 + 0.06, y0, fy, Z0 - 0.06, zi1).box(X0, X1, y0, fy, Z0 - 0.06, Z0);
    } else {
      F.color(STONE).box(X0 - 0.04, X1 + 0.04, y0, fy, zi1, Z1 + 0.05);
      F.box(X0 - 0.04, X0, y0, fy, Z0, zi1).box(X1, X1 + 0.04, y0, fy, Z0, zi1);
    }
    // exposed timber beams under the ceiling, front to back, on the pier lines
    const bw = (DIM.W / 2 - T - PH - 2 * 0.5 - 2 * 0.9) / 3;
    F.color(BEAM);
    [0.5 + bw + 0.45, 0.5 + 2 * bw + 1.35].forEach((d) => {
      F.box(xi0 + d - 0.1, xi0 + d + 0.1, y1 - 0.24, y1, zi0, zi1);
      F.box(xi1 - d - 0.1, xi1 - d + 0.1, y1 - 0.24, y1, zi0, zi1);
    });
  });

  // roof slab, roofing, belt, parapet, coping
  F.color(CONC).box(xi0, xi1, ROOF - S, ROOF, zi0, zi1);
  F.color(ROOFING).box(xi0, xi1, ROOF, ROOF + 0.02, zi0, zi1);
  F.color(STONE).box(X0 - 0.04, X1 + 0.04, ROOF - S, ROOF, zi1, Z1 + 0.05).box(X0 - 0.04, X0, ROOF - S, ROOF, Z0, zi1).box(X1, X1 + 0.04, ROOF - S, ROOF, Z0, zi1);
  B.box(X0, xi0, ROOF - S, PAR, Z0, Z1).box(xi1, X1, ROOF - S, PAR, Z0, Z1).box(xi0, xi1, ROOF - S, PAR, Z0, zi0).box(xi0, xi1, ROOF, PAR, zi1, Z1);
  B.box(X0, X1, PAR - 0.36, PAR - 0.2, Z1, Z1 + 0.07);                                           // corbel course
  for (let x = X0 + 0.12; x < X1 - 0.2; x += 0.48) B.box(x, x + 0.2, PAR - 0.5, PAR - 0.36, Z1, Z1 + 0.05); // dentils
  const PED = 5.3, PEDTOP = PAR + 1.25;                                                          // raised centre parapet carrying the sign
  B.box(-PED, PED, PAR, PEDTOP, zi1, Z1).box(-PED - 0.5, -PED, PAR, PAR + 0.45, zi1, Z1).box(PED, PED + 0.5, PAR, PAR + 0.45, zi1, Z1);
  F.color(STONE);
  F.box(X0 - 0.06, xi0 + 0.06, PAR, PAR + 0.12, Z0 - 0.06, Z1 + 0.1).box(xi1 - 0.06, X1 + 0.06, PAR, PAR + 0.12, Z0 - 0.06, Z1 + 0.1);
  F.box(xi0, xi1, PAR, PAR + 0.12, Z0 - 0.06, zi0 + 0.06);
  F.box(xi0, -PED - 0.5, PAR, PAR + 0.12, zi1 - 0.06, Z1 + 0.1).box(PED + 0.5, xi1, PAR, PAR + 0.12, zi1 - 0.06, Z1 + 0.1);
  F.box(-PED - 0.56, -PED, PAR + 0.45, PAR + 0.57, zi1 - 0.06, Z1 + 0.1).box(PED, PED + 0.56, PAR + 0.45, PAR + 0.57, zi1 - 0.06, Z1 + 0.1);
  F.box(-PED - 0.06, PED + 0.06, PEDTOP, PEDTOP + 0.14, zi1 - 0.06, Z1 + 0.1);

  // ---------- entrance bay (permanent, on the party wall line of the lowest floor) ----------
  {
    const fy = ctx.floorY(lowFloor), top = fy + CLEAR, dh = 2.55, dz = zi1 + 0.1;
    B.box(-ENT, -1.0, fy, top, zi1, Z1).box(1.0, ENT, fy, top, zi1, Z1).box(-1.0, 1.0, fy + dh, top, zi1, Z1);
    F.color(STONE).box(-1.15, 1.15, fy + dh, fy + dh + 0.22, Z1 - 0.05, Z1 + 0.04);
    F.color('#14171B').box(-1.0, 1.0, fy, fy + dh, zi1, zi1 + 0.03);                              // dark lobby behind the doors
    F.color(STEEL);
    F.box(-1.0, -0.92, fy, fy + dh, dz - 0.05, dz + 0.05).box(0.92, 1.0, fy, fy + dh, dz - 0.05, dz + 0.05).box(-0.92, 0.92, fy + dh - 0.08, fy + dh, dz - 0.05, dz + 0.05);
    F.box(-0.92, 0.92, fy + 2.05, fy + 2.13, dz - 0.05, dz + 0.05).box(-0.04, 0.04, fy, fy + 2.05, dz - 0.05, dz + 0.05);
    F.color('#2B3238').box(-0.92, -0.04, fy + 0.02, fy + 0.85, dz - 0.03, dz + 0.03).box(0.04, 0.92, fy + 0.02, fy + 0.85, dz - 0.03, dz + 0.03);
    F.color(STEEL).box(-0.92, 0.92, fy + 0.85, fy + 0.91, dz - 0.04, dz + 0.04);
    [-0.48, 0.48].forEach((c) => F.box(c - 0.016, c + 0.016, fy + 0.91, fy + 2.05, dz - 0.03, dz + 0.03));
    F.color(COLORS.brass).box(-0.16, -0.11, fy + 0.95, fy + 1.45, dz + 0.04, dz + 0.09).box(0.11, 0.16, fy + 0.95, fy + 1.45, dz + 0.04, dz + 0.09);
    G.box(-0.92, 0.92, fy + 0.91, fy + 2.05, dz - 0.008, dz + 0.008).box(-0.92, 0.92, fy + 2.13, fy + dh - 0.08, dz - 0.008, dz + 0.008);
    // steel canopy with tie rods
    const cy = fy + dh + 0.3, cz1 = Z1 + 1.55;
    F.color(STEEL).box(-1.8, 1.8, cy, cy + 0.07, Z1, cz1).box(-1.8, 1.8, cy - 0.1, cy + 0.14, cz1 - 0.07, cz1).box(-1.8, -1.73, cy - 0.1, cy + 0.14, Z1, cz1).box(1.73, 1.8, cy - 0.1, cy + 0.14, Z1, cz1);
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    [-1.55, 1.55].forEach((x) => {
      a.set(x, cy + 0.1, cz1 - 0.25); b.set(x, top + 0.18, Z1 + 0.05); d.subVectors(b, a);
      const len = d.length(); qt.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
      F.add(new THREE.BoxGeometry(0.035, 0.035, len), m.compose(a.add(b).multiplyScalar(0.5), qt, one));
    });
    // steps down to the sidewalk
    F.color(CONC).box(-1.7, 1.7, 0, fy / 2, Z1 + 0.07, Z1 + 0.8).box(-1.7, 1.7, fy / 2, fy, Z1 + 0.07, Z1 + 0.45);
  }

  // ---------- roof: water tower, skylights, stair bulkhead, mechanical unit ----------
  const RY = ROOF + 0.02;
  let tank = null;
  {
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), e = new THREE.Euler();
    const tx = 7.3, tz = -2.4, leg = 1.05, legTop = RY + 2.3;
    F.color(STEEL);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => F.box(tx + sx * leg - 0.07, tx + sx * leg + 0.07, RY, legTop, tz + sz * leg - 0.07, tz + sz * leg + 0.07));
    const bl = Math.hypot(2 * leg, 2.0);
    const ang = Math.atan2(2.0, 2 * leg);
    [-1, 1].forEach((sgn) => {
      [-1, 1].forEach((dir) => {
        // braces in the planes z = const and x = const
        e.set(0, 0, dir * ang); qt.setFromEuler(e);
        F.add(new THREE.BoxGeometry(bl, 0.045, 0.045), m.compose(p.set(tx, RY + 1.15, tz + sgn * leg), qt, one));
        e.set(dir * ang, Math.PI / 2, 0, 'YXZ'); qt.setFromEuler(e);
        F.add(new THREE.BoxGeometry(bl, 0.045, 0.045), m.compose(p.set(tx + sgn * leg, RY + 1.15, tz), qt, one));
      });
      F.box(tx - leg, tx + leg, RY + 0.12, RY + 0.2, tz + sgn * leg - 0.035, tz + sgn * leg + 0.035);
      F.box(tx + sgn * leg - 0.035, tx + sgn * leg + 0.035, RY + 0.12, RY + 0.2, tz - leg, tz + leg);
    });
    F.color(BEAM).box(tx - 1.5, tx + 1.5, legTop, legTop + 0.16, tz - 1.5, tz + 1.5);
    const tb = legTop + 0.16, th = 2.5, tr = 1.38;
    tank = new THREE.Mesh(new THREE.CylinderGeometry(tr, tr, th, 24), tankMat);
    tank.position.set(tx, tb + th / 2, tz); tank.castShadow = true; tank.receiveShadow = true;
    F.color(STEEL);
    [0.25, 0.9, 1.6, 2.25].forEach((h) => F.add(new THREE.CylinderGeometry(tr + 0.025, tr + 0.025, 0.06, 24, 1, true), m.makeTranslation(tx, tb + h, tz)));
    F.color('#3A3F45').add(new THREE.ConeGeometry(tr + 0.22, 0.95, 24), m.makeTranslation(tx, tb + th + 0.475, tz));
    F.color(STEEL).box(tx - 0.04, tx + 0.04, tb + th + 0.9, tb + th + 1.25, tz - 0.04, tz + 0.04);
    // ladder
    F.box(tx - 0.26, tx - 0.22, RY, tb + th, tz + tr + 0.1, tz + tr + 0.14).box(tx + 0.22, tx + 0.26, RY, tb + th, tz + tr + 0.1, tz + tr + 0.14);
    for (let y = RY + 0.3; y < tb + th; y += 0.36) F.box(tx - 0.22, tx + 0.22, y, y + 0.03, tz + tr + 0.105, tz + tr + 0.135);

    // skylights
    [[-3.4, 1.6], [2.2, 1.6]].forEach(([sx, sz]) => {
      F.color(STEEL);
      F.box(sx - 1.0, sx + 1.0, RY, RY + 0.38, sz - 1.3, sz - 1.22).box(sx - 1.0, sx + 1.0, RY, RY + 0.38, sz + 1.22, sz + 1.3);
      F.box(sx - 1.0, sx - 0.92, RY, RY + 0.38, sz - 1.22, sz + 1.22).box(sx + 0.92, sx + 1.0, RY, RY + 0.38, sz - 1.22, sz + 1.22);
      F.box(sx - 0.02, sx + 0.02, RY + 0.34, RY + 0.4, sz - 1.22, sz + 1.22).box(sx - 0.92, sx + 0.92, RY + 0.34, RY + 0.4, sz - 0.02, sz + 0.02);
      G.box(sx - 0.92, sx + 0.92, RY + 0.34, RY + 0.36, sz - 1.22, sz + 1.22);
    });
    // stair bulkhead
    B.box(-8.6, -5.8, RY, RY + 2.5, -5.9, -3.0);
    F.color(STONE).box(-8.68, -5.72, RY + 2.5, RY + 2.6, -5.98, -2.92);
    F.color('#2B3238').box(-7.7, -6.7, RY, RY + 2.05, -3.0, -2.96);
    // mechanical unit
    F.color(COLORS.steel).box(-1.4, 1.0, RY + 0.12, RY + 1.35, -5.6, -4.0);
    F.color(STEEL).box(-1.3, -1.1, RY, RY + 0.12, -5.5, -4.1).box(0.7, 0.9, RY, RY + 0.12, -5.5, -4.1);
    for (let y = RY + 0.32; y < RY + 1.2; y += 0.16) F.box(-1.2, 0.8, y, y + 0.05, -4.0, -3.97);
  }

  // ---------- sign ----------
  const signText = String(BRAND.name || '').toUpperCase();
  const signTex = textTexture(2048, 224, (g, w, h) => {
    g.fillStyle = COLORS.charcoal; g.fillRect(0, 0, w, h);
    g.strokeStyle = COLORS.brass; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28);
    g.lineWidth = 2; g.strokeRect(26, 26, w - 52, h - 52);
    let size = 150;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    try { g.letterSpacing = '10px'; } catch (e) { /* older browsers */ }
    g.font = `800 ${size}px ${FONTS.display}`;
    const mw = g.measureText(signText).width, max = w - 260;
    if (mw > max) { size = Math.floor((size * max) / mw); g.font = `800 ${size}px ${FONTS.display}`; }
    g.fillStyle = COLORS.cream; g.fillText(signText, w / 2, h / 2 + size * 0.04);
    g.fillStyle = COLORS.brass;
    [70, w - 70].forEach((x) => { g.beginPath(); g.moveTo(x, h / 2 - 22); g.lineTo(x + 22, h / 2); g.lineTo(x, h / 2 + 22); g.lineTo(x - 22, h / 2); g.closePath(); g.fill(); });
  });
  const signMat = mat('#FFFFFF', { map: signTex, emissive: '#FFE2B0', emissiveMap: signTex, emissiveIntensity: 0, roughness: 0.6, unique: true });
  const SW = 9.9, SH = SW * (224 / 2048);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), signMat);
  sign.position.set(0, (PAR + PEDTOP) / 2 + 0.02, Z1 + 0.065);
  F.color(STEEL).box(-SW / 2 - 0.06, SW / 2 + 0.06, sign.position.y - SH / 2 - 0.06, sign.position.y + SH / 2 + 0.06, Z1, Z1 + 0.06);

  // ---------- per-home front sections ----------
  const sections = new THREE.Group(); sections.name = 'fronts';
  const picks = new THREE.Group(); picks.name = 'pickTargets'; picks.visible = false; // never drawn; Raycaster ignores .visible
  const pickTargets = [];
  const pickMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const homes = [], byId = new Map();
  const warmA = new THREE.Color('#FFA64D'), warmB = new THREE.Color('#FFD9A0');

  ctx.units.forEach((unit, ui) => {
    const b = ctx.unitBounds(unit), rnd = seeded(101 + ui * 37);
    let sx0 = b.minX, sx1 = b.maxX;
    if (unit.floor === lowFloor) { if (b.west) sx1 = Math.min(sx1, -ENT); else sx0 = Math.max(sx0, ENT); }
    const fy = b.minY, top = b.maxY, sw = sx1 - sx0;
    const EP = 0.5, MP = 0.9, NB = 3, bw = (sw - 2 * EP - (NB - 1) * MP) / NB;
    const UB = makeBatch(BSU, BSV), UF = makeBatch();
    const sec = new THREE.Group(); sec.name = 'front-' + unit.id; sec.position.y = top;   // pivot on the lintel line, for the shutter-style cutaway

    // piers stand 6 cm proud of the spandrels
    UB.box(sx0, sx0 + EP, fy, top, zi1, Z1).box(sx1 - EP, sx1, fy, top, zi1, Z1);
    const glass = [];
    let plaqueX = 0;
    for (let i = 0; i < NB; i++) {
      const a0 = sx0 + EP + i * (bw + MP), a1 = a0 + bw;
      if (i < NB - 1) UB.box(a1, a1 + MP, fy, top, zi1, Z1);
      UB.box(a0, a1, fy, fy + SPAN, zi1, Z1 - 0.06).box(a0, a1, fy + HEAD, top, zi1, Z1 - 0.06);
      UF.color(STONE).box(a0, a1, fy + SPAN, fy + SILL, zi1 + 0.02, Z1 + 0.02).box(a0, a1, fy + HEAD, fy + HEAD + 0.2, Z1 - 0.1, Z1 - 0.02);
      const GB = makeBatch();
      windowFill(UF, GB, 'x', a0, a1, fy + SILL, fy + HEAD, zi1 + T / 2, 6, 5, STEEL);
      const lit = rnd() > 0.16;                                    // a few windows stay nearly dark at dusk
      const gm = mat(COLORS.glass, { ...glassOpts, emissive: COLORS.windowGlow, emissiveIntensity: 0 });
      gm.color.copy(glassBase);
      const tint = rnd(); gm.emissive.set(COLORS.windowGlow).lerp(tint < 0.6 ? warmA : warmB, 0.25 + Math.abs(tint - 0.6) * 1.1);
      const gmesh = new THREE.Mesh(GB.build(-top), gm); gmesh.renderOrder = 2;
      sec.add(gmesh);
      glass.push({ mat: gm, gain: lit ? 0.62 + rnd() * 0.5 : 0.1 + rnd() * 0.1 });
      if (i === 1) plaqueX = (a0 + a1) / 2;
    }
    const uBrick = brickMat.clone(), uFlat = flatMat.clone();
    const mb = new THREE.Mesh(UB.build(-top), uBrick); mb.castShadow = true; mb.receiveShadow = true;
    const mf = new THREE.Mesh(UF.build(-top), uFlat); mf.receiveShadow = true;
    sec.add(mb, mf);

    // status plaque: coloured disc + home number, on the spandrel under the middle window
    const st = STATUS[unit.status] || { color: COLORS.steel };
    const ptex = textTexture(384, 128, (g, w, h) => {
      g.fillStyle = COLORS.charcoal; rr(g, 2, 2, w - 4, h - 4, 18); g.fill();
      g.strokeStyle = COLORS.brass; g.lineWidth = 4; rr(g, 7, 7, w - 14, h - 14, 14); g.stroke();
      g.fillStyle = st.color; g.beginPath(); g.arc(78, h / 2, 34, 0, Math.PI * 2); g.fill();
      g.strokeStyle = COLORS.cream; g.lineWidth = 4; g.stroke();
      g.fillStyle = COLORS.cream; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `800 96px ${FONTS.display}`;
      g.fillText(String(unit.id), 240, h / 2 + 6, 220);
    });
    const pm = mat('#FFFFFF', { map: ptex, emissive: '#FFFFFF', emissiveMap: ptex, emissiveIntensity: 0.25, roughness: 0.5, unique: true });
    const PW = 1.38, PHH = 0.46;
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(PW, PHH), pm);
    plaque.position.set(plaqueX, fy + SPAN / 2 - top, Z1 - 0.06 + 0.012);
    sec.add(plaque);
    sections.add(sec);

    // brass outline (hover / selected)
    const OB = makeBatch(), o = 0.08, oz0 = Z1 + 0.05, oz1 = Z1 + 0.1;
    OB.box(sx0, sx1, fy, fy + o, oz0, oz1).box(sx0, sx1, top - o, top, oz0, oz1).box(sx0, sx0 + o, fy + o, top - o, oz0, oz1).box(sx1 - o, sx1, fy + o, top - o, oz0, oz1);
    const outline = new THREE.Mesh(OB.build(), outlineMat); outline.visible = false;
    sections.add(outline);

    // pick target: one box over the whole front of the home, never drawn (its parent group is invisible), always raycastable
    const pick = new THREE.Mesh(new THREE.BoxGeometry(sw, DIM.FH, 0.7), pickMat);
    pick.position.set((sx0 + sx1) / 2, fy + CLEAR / 2, Z1 - 0.25);
    pick.userData.unitId = unit.id; pick.name = 'pick-' + unit.id;
    picks.add(pick); pickTargets.push(pick);

    const home = { id: unit.id, sec, brick: uBrick, flat: uFlat, glass, plaque: pm, outline, cut: 0, cutT: 0, hov: 0, hovT: 0, dim: 0, dimT: 0 };
    homes.push(home); byId.set(String(unit.id), home);
  });

  // ---------- assemble ----------
  const brickMesh = new THREE.Mesh(B.build(), brickMat); brickMesh.castShadow = true; brickMesh.receiveShadow = true; brickMesh.name = 'brick';
  const flatMesh = new THREE.Mesh(F.build(), flatMat); flatMesh.castShadow = true; flatMesh.receiveShadow = true; flatMesh.name = 'trim';
  const woodMesh = new THREE.Mesh(Wd.build(), woodMat); woodMesh.receiveShadow = true; woodMesh.name = 'floors';
  const glassMesh = new THREE.Mesh(G.build(), commonGlass); glassMesh.renderOrder = 1; glassMesh.name = 'glass';
  group.add(brickMesh, flatMesh, woodMesh, glassMesh, tank, sign, sections, picks);
  group.updateMatrixWorld(true);

  // Redraw the lettering once the display font is available (it is linked by index.html; this adds no request of its own).
  if (typeof document !== 'undefined' && document.fonts && document.fonts.load) {
    const fam = String(FONTS.display).split(',')[0].trim();
    Promise.resolve().then(() => document.fonts.load(`800 96px ${fam}`)).then((faces) => { if (faces && faces.length) redraws.forEach((fn) => fn()); }).catch(() => {});
  }

  // ---------- state ----------
  let dusk = 0, dirty = true;
  const instant = !!ctx.reduce;

  function apply(h) {
    const open = smooth(h.cut);
    h.sec.visible = h.cut < 0.999;
    h.sec.scale.y = Math.max(0.001, 1 - open);
    h.outline.visible = h.hovT > 0 || h.cutT > 0;
    const shade = lerp(1, 0.4, h.dim);
    h.brick.color.setScalar(shade); h.flat.color.setScalar(shade);
    h.brick.emissive.copy(brassC).multiplyScalar(h.hov * 0.2);
    h.flat.emissive.copy(brassC).multiplyScalar(h.hov * 0.12);
    for (let i = 0; i < h.glass.length; i++) {
      const g = h.glass[i];
      g.mat.color.lerpColors(glassBase, glassDim, h.dim);
      g.mat.opacity = lerp(lerp(GLASS_DAY, GLASS_DUSK, dusk * Math.min(1, g.gain + 0.3)), 0.88, h.dim);
      g.mat.emissiveIntensity = dusk * g.gain * 1.2 * (1 - h.dim * 0.94) + h.hov * 0.06;
    }
    h.plaque.color.setScalar(lerp(1, 0.16, h.dim));
    h.plaque.emissiveIntensity = lerp(0.22, 0.75, dusk) * (1 - h.dim);
  }

  // The cutaway runs on wall-clock time: dt is capped by main.js, which would stretch the reveal on slow devices.
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let last = now();
  function update(t, dt) {
    const n = now(), real = Math.min(0.25, Math.max(dt || 0, (n - last) / 1000)); last = n;
    for (let i = 0; i < homes.length; i++) {
      const h = homes[i];
      let ch = dirty;
      if (h.cut !== h.cutT) { const s = instant ? 1 : real / 0.4; h.cut = h.cutT > h.cut ? Math.min(h.cutT, h.cut + s) : Math.max(h.cutT, h.cut - s); ch = true; }
      if (h.hov !== h.hovT) { const s = instant ? 1 : dt / 0.16; h.hov = h.hovT > h.hov ? Math.min(h.hovT, h.hov + s) : Math.max(h.hovT, h.hov - s); ch = true; }
      if (h.dim !== h.dimT) { const s = instant ? 1 : dt / 0.3; h.dim = h.dimT > h.dim ? Math.min(h.dimT, h.dim + s) : Math.max(h.dimT, h.dim - s); ch = true; }
      if (ch) apply(h);
    }
    if (dirty) {
      commonGlass.emissiveIntensity = dusk * 0.7;
      commonGlass.opacity = lerp(0.5, 0.72, dusk);
      signMat.emissiveIntensity = dusk * 1.15;
      dirty = false;
    }
  }

  function setDusk(k) { k = Math.min(1, Math.max(0, +k || 0)); if (k !== dusk) { dusk = k; dirty = true; } }
  function setCutaway(id) { const key = id == null ? null : String(id); for (let i = 0; i < homes.length; i++) homes[i].cutT = String(homes[i].id) === key ? 1 : 0; dirty = true; }
  function setHover(id) { const key = id == null ? null : String(id); for (let i = 0; i < homes.length; i++) homes[i].hovT = String(homes[i].id) === key ? 1 : 0; dirty = true; }
  function setEmphasis(ids) {
    for (let i = 0; i < homes.length; i++) {
      let on = true;
      if (ids) { on = false; for (let j = 0; j < ids.length; j++) if (String(ids[j]) === String(homes[i].id)) { on = true; break; } }
      homes[i].dimT = on ? 0 : 1;
    }
    dirty = true;
  }

  update(0, 0);
  return { group, update, setDusk, pickTargets, setCutaway, setHover, setEmphasis };
}
