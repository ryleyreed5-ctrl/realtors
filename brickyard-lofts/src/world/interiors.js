// Home interiors (sub-agent 2). One furnished loft per unit, laid out from unit.beds / unit.baths.
// Every home is baked into a handful of merged meshes (vertex-coloured), so a home costs ~6-9 draw calls.
//
// Local frame used by the layout code (mirrored automatically for west homes):
//   X: 0 at the party wall  ->  W at the outer side wall
//   Z: 0 at the back wall   ->  D at the open street front
//   y: 0 at the floor       ->  H at the ceiling
import * as THREE from 'three';

const PI = Math.PI;
const PARTITION_H = 2.2;      // height of the low partition walls
const BACK_ZONE = 5.0;        // depth of the bedroom / bathroom strip at the back

// ---------------------------------------------------------------- merged-geometry builder
const _m = new THREE.Matrix4(), _nm = new THREE.Matrix3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion();
const _s = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _e = new THREE.Euler();
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const BLOB = new THREE.IcosahedronGeometry(1, 0);
const cylCache = new Map();
function cylGeo(rt, rb, segs) {
  const key = rt.toFixed(3) + '|' + rb.toFixed(3) + '|' + segs;
  if (!cylCache.has(key)) cylCache.set(key, new THREE.CylinderGeometry(rt, rb, 1, segs));
  return cylCache.get(key);
}
const colCache = new Map();
function col(hex) {
  if (!colCache.has(hex)) colCache.set(hex, new THREE.Color(hex));
  return colCache.get(hex);
}

function createBuilder(b) {
  const sx = b.west ? -1 : 1, ox = b.west ? b.maxX : b.minX;
  const buckets = new Map();
  const ext = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };

  function bucket(layer, kind) {
    const key = layer + ':' + kind;
    let k = buckets.get(key);
    if (!k) { k = { layer, kind, pos: [], nor: [], uv: [], col: [], idx: [], n: 0 }; buckets.set(key, k); }
    return k;
  }
  // Append geometry `geo` transformed by _m (world space) to a bucket.
  function push(layer, kind, geo, hex) {
    const k = bucket(layer, kind), c = col(hex);
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv;
    _nm.getNormalMatrix(_m);
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(_m);
      _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize();
      k.pos.push(_v.x, _v.y, _v.z); k.nor.push(_n.x, _n.y, _n.z);
      k.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      k.col.push(c.r, c.g, c.b);
      if (_v.x < ext.minX) ext.minX = _v.x; if (_v.x > ext.maxX) ext.maxX = _v.x;
      if (_v.y < ext.minY) ext.minY = _v.y; if (_v.y > ext.maxY) ext.maxY = _v.y;
      if (_v.z < ext.minZ) ext.minZ = _v.z; if (_v.z > ext.maxZ) ext.maxZ = _v.z;
    }
    if (geo.index) { const I = geo.index; for (let i = 0; i < I.count; i++) k.idx.push(k.n + I.getX(i)); }
    else for (let i = 0; i < P.count; i++) k.idx.push(k.n + i);
    k.n += P.count;
  }
  function setM(X, yc, Z, ry, w, h, d) {
    _p.set(ox + sx * X, b.minY + yc, b.minZ + Z);
    _q.setFromEuler(_e.set(0, sx * ry, 0));
    _m.compose(_p, _q, _s.set(w, h, d));
  }
  const api = {
    ext,
    /** Box: w along X, d along Z, sitting on y0. */
    box(layer, kind, hex, w, h, d, X, y0, Z, ry = 0) { setM(X, y0 + h / 2, Z, ry, w, h, d); push(layer, kind, UNIT_BOX, hex); },
    /** Upright cylinder / cone sitting on y0. */
    cyl(layer, kind, hex, rt, rb, h, X, y0, Z, segs = 12) { setM(X, y0 + h / 2, Z, 0, 1, h, 1); push(layer, kind, cylGeo(rt, rb, segs), hex); },
    /** Faceted blob (foliage, globe lamps) centred at yc. */
    blob(layer, kind, hex, r, X, yc, Z, sy = 1, ry = 0) { setM(X, yc, Z, ry, r, r * sy, r); push(layer, kind, BLOB, hex); },
    /** Sub-frame for a piece of furniture: local +z is its front. */
    at(X, Z, ry = 0) {
      const c = Math.cos(ry), s = Math.sin(ry);
      const gx = (lx, lz) => X + lx * c + lz * s, gz = (lx, lz) => Z - lx * s + lz * c;
      return {
        box: (layer, kind, hex, w, h, d, lx, y0, lz, lry = 0) => api.box(layer, kind, hex, w, h, d, gx(lx, lz), y0, gz(lx, lz), ry + lry),
        cyl: (layer, kind, hex, rt, rb, h, lx, y0, lz, segs) => api.cyl(layer, kind, hex, rt, rb, h, gx(lx, lz), y0, gz(lx, lz), segs),
        blob: (layer, kind, hex, r, lx, yc, lz, sy, lry = 0) => api.blob(layer, kind, hex, r, gx(lx, lz), yc, gz(lx, lz), sy, ry + lry),
      };
    },
    /** Bake every bucket into one Mesh. materials = { matte, metal, glow, glass, rug }. */
    build(materials) {
      const out = [];
      buckets.forEach((k) => {
        if (!k.n) return;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(k.pos), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(k.nor), 3));
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(k.uv), 2));
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(k.col), 3));
        g.setIndex(new THREE.BufferAttribute(k.n > 65535 ? new Uint32Array(k.idx) : new Uint16Array(k.idx), 1));
        g.computeBoundingSphere(); g.computeBoundingBox();
        const mesh = new THREE.Mesh(g, materials[k.kind]);
        mesh.name = k.layer + ':' + k.kind;
        mesh.userData.layer = k.layer; mesh.userData.kind = k.kind;
        mesh.matrixAutoUpdate = false;
        out.push(mesh);
      });
      return out;
    },
  };
  return api;
}

// ---------------------------------------------------------------- palettes
const SCHEMES = [
  { sofa: '#5F7061', rug: '#E4D9C3', accent: '#B48A3C', cab: '#2A2F35', duvet: '#D9DDD3' },
  { sofa: '#3F5364', rug: '#D0B078', accent: '#9A5440', cab: '#33445A', duvet: '#E7E1D5' },
  { sofa: '#9A5440', rug: '#CFC8BA', accent: '#5F7061', cab: '#3F5248', duvet: '#E9DFCF' },
  { sofa: '#C4A67C', rug: '#5A5E66', accent: '#3F5364', cab: '#E9E2D4', duvet: '#C9D3D8' },
  { sofa: '#55585E', rug: '#B9704F', accent: '#C4A67C', cab: '#8A6240', duvet: '#EDE7DC' },
  { sofa: '#E3DACB', rug: '#7B90A0', accent: '#A4553F', cab: '#2A2F35', duvet: '#D7CDBF' },
  { sofa: '#B48A3C', rug: '#E4D9C3', accent: '#55585E', cab: '#3F5248', duvet: '#DCE0DA' },
  { sofa: '#6E5A52', rug: '#9A9E78', accent: '#D9B56A', cab: '#33445A', duvet: '#EAE3D6' },
];
const WOODS = ['#B58A5A', '#8A6240', '#CBA77A'];
const POTS = ['#B26B4C', '#2A2F35', '#E9E2D4'];
const LEAVES = ['#6F8F6A', '#58795A', '#86A27A'];
const BOOKS = ['#A4553F', '#3F5364', '#C9A45C', '#5F7061', '#E9E2D4', '#2A2F35'];
const WHITE = '#F4F1EA', STONE = '#ECE7DD', TILE = '#D5DCD8', TILE_ACCENT = '#8FA89C', WATER = '#BCD6DC';
const STAINLESS = '#AEB5BA', DUCT = '#98A1A8', DARK = '#15181C';

// ---------------------------------------------------------------- furniture pieces
function plant(B, c, X, Z, size, rng, layer = 'base') {
  const pot = POTS[Math.floor(rng() * POTS.length)], h = 0.34 * size;
  B.cyl(layer, 'matte', pot, 0.2 * size, 0.15 * size, h, X, 0, Z, 10);
  B.cyl(layer, 'matte', '#5A4636', 0.025, 0.03, 0.5 * size, X, h, Z, 5);
  const n = 3 + Math.floor(rng() * 2);
  for (let i = 0; i < n; i++) {
    const a = rng() * PI * 2, r = 0.12 * size * (i ? 1 : 0), y = h + (0.42 + 0.22 * i) * size;
    B.blob(layer, 'matte', LEAVES[i % LEAVES.length], (0.3 - 0.035 * i) * size, X + Math.cos(a) * r, y, Z + Math.sin(a) * r, 1.15, a);
  }
}
function smallPlant(B, X, y0, Z, rng) {
  B.cyl('prop', 'matte', POTS[Math.floor(rng() * POTS.length)], 0.07, 0.055, 0.1, X, y0, Z, 8);
  B.blob('prop', 'matte', LEAVES[Math.floor(rng() * 3)], 0.12, X, y0 + 0.2, Z, 1.1, rng() * 3);
}
function pendant(B, c, X, Z, bottom, r = 0.17) {
  const H = c.H, top = bottom + 0.2;
  B.box('base', 'matte', c.COLORS.charcoal, 0.014, H - top - 0.03, 0.014, X, top + 0.03, Z);
  B.cyl('base', 'metal', c.COLORS.brass, 0.035, 0.07, 0.05, X, top, Z, 10);
  B.cyl('base', 'glow', '#FFFFFF', 0.07, r, 0.2, X, bottom, Z, 12);
}
function chair(B, c, X, Z, ry, seatCol) {
  const o = B.at(X, Z, ry), leg = c.COLORS.charcoal;
  for (let i = 0; i < 4; i++) o.box('base', 'matte', leg, 0.035, 0.44, 0.035, i % 2 ? 0.18 : -0.18, 0, i < 2 ? 0.18 : -0.18);
  o.box('base', 'matte', seatCol, 0.42, 0.05, 0.42, 0, 0.44, 0);
  o.box('base', 'matte', seatCol, 0.42, 0.36, 0.04, 0, 0.56, -0.19);
}
function stool(B, c, X, Z) {
  B.cyl('base', 'matte', c.COLORS.charcoal, 0.15, 0.17, 0.02, X, 0, Z, 12);
  B.cyl('base', 'metal', c.COLORS.brass, 0.022, 0.022, 0.64, X, 0.02, Z, 6);
  B.cyl('base', 'matte', c.wood, 0.18, 0.17, 0.05, X, 0.66, Z, 14);
}
function sofa(B, c, X, Z, ry, len, chaise) {
  const o = B.at(X, Z, ry), s = c.scheme.sofa;
  o.box('base', 'matte', s, len, 0.3, 0.9, 0, 0.1, 0);
  o.box('base', 'matte', s, len, 0.48, 0.2, 0, 0.4, -0.35);
  o.box('base', 'matte', s, 0.2, 0.5, 0.9, -(len / 2 - 0.1), 0.1, 0);
  o.box('base', 'matte', s, 0.2, 0.5, 0.9, len / 2 - 0.1, 0.1, 0);
  const n = Math.max(2, Math.round((len - 0.4) / 0.8)), cw = (len - 0.4) / n;
  for (let i = 0; i < n; i++) {
    const lx = -(len - 0.4) / 2 + cw * (i + 0.5);
    o.box('base', 'matte', c.sofaLight, cw - 0.03, 0.13, 0.64, lx, 0.4, 0.1);
    o.box('base', 'matte', c.sofaLight, cw - 0.05, 0.32, 0.14, lx, 0.53, -0.19);
  }
  for (let i = 0; i < 4; i++) o.box('base', 'matte', c.COLORS.charcoal, 0.05, 0.1, 0.05, (i % 2 ? 1 : -1) * (len / 2 - 0.08), 0, i < 2 ? 0.38 : -0.38);
  if (chaise) {
    const lx = chaise * (len / 2 - 0.5);
    o.box('base', 'matte', s, 1.0, 0.3, 0.75, lx, 0.1, 0.825);
    o.box('base', 'matte', c.sofaLight, 0.94, 0.13, 0.72, lx, 0.4, 0.82);
  }
  if (c.detail >= 0.7) {
    o.box('prop', 'matte', c.scheme.accent, 0.4, 0.3, 0.12, -(len / 2 - 0.42), 0.53, -0.06, 0.25);
    o.box('prop', 'matte', c.scheme.rug, 0.36, 0.28, 0.12, len / 2 - 0.42, 0.53, -0.06, -0.2);
  }
}
function armchair(B, c, X, Z, ry, hex) {
  const o = B.at(X, Z, ry);
  o.box('base', 'matte', hex, 0.78, 0.26, 0.78, 0, 0.14, 0);
  o.box('base', 'matte', hex, 0.78, 0.44, 0.16, 0, 0.4, -0.31);
  o.box('base', 'matte', hex, 0.13, 0.22, 0.78, -0.325, 0.4, 0);
  o.box('base', 'matte', hex, 0.13, 0.22, 0.78, 0.325, 0.4, 0);
  o.box('base', 'matte', c.sofaLight, 0.5, 0.1, 0.56, 0, 0.4, 0.07);
  for (let i = 0; i < 4; i++) o.box('base', 'matte', c.wood, 0.05, 0.14, 0.05, i % 2 ? 0.32 : -0.32, 0, i < 2 ? 0.32 : -0.32);
}
function floorLamp(B, c, X, Z) {
  B.cyl('base', 'matte', c.COLORS.charcoal, 0.14, 0.16, 0.03, X, 0, Z, 12);
  B.cyl('base', 'metal', c.COLORS.brass, 0.016, 0.016, 1.42, X, 0.03, Z, 6);
  B.cyl('base', 'glow', '#FFFFFF', 0.15, 0.21, 0.3, X, 1.42, Z, 14);
}
function tableLamp(B, c, X, y0, Z) {
  B.cyl('base', 'metal', c.COLORS.brass, 0.03, 0.05, 0.16, X, y0, Z, 8);
  B.cyl('base', 'glow', '#FFFFFF', 0.08, 0.12, 0.16, X, y0 + 0.16, Z, 10);
}
function bed(B, c, X, Z, ry, bw, duvet) {
  const o = B.at(X, Z, ry);   // head at local -z
  o.box('base', 'matte', c.wood, bw, 0.26, 2.06, 0, 0.08, 0);
  o.box('base', 'matte', c.woodDark, bw + 0.1, 1.05, 0.08, 0, 0, -1.07);
  o.box('base', 'matte', WHITE, bw - 0.08, 0.2, 1.98, 0, 0.34, 0);
  o.box('base', 'matte', duvet, bw - 0.02, 0.07, 1.25, 0, 0.53, 0.38);
  o.box('base', 'matte', WHITE, bw / 2 - 0.14, 0.12, 0.4, -bw / 4, 0.54, -0.72);
  o.box('base', 'matte', WHITE, bw / 2 - 0.14, 0.12, 0.4, bw / 4, 0.54, -0.72);
  if (c.detail >= 0.7) o.box('prop', 'matte', c.scheme.accent, bw, 0.03, 0.42, 0, 0.6, 0.72);
  for (const sgn of [-1, 1]) {
    const lx = sgn * (bw / 2 + 0.26);
    o.box('base', 'matte', c.woodDark, 0.4, 0.46, 0.4, lx, 0, -0.8);
    o.cyl('base', 'metal', c.COLORS.brass, 0.03, 0.05, 0.14, lx, 0.46, -0.8, 8);
    o.cyl('base', 'glow', '#FFFFFF', 0.07, 0.11, 0.15, lx, 0.6, -0.8, 10);
  }
}

// Steel-framed ("factory window") glass screen along X at depth Z, between xa and xb.
function screen(B, c, xa, xb, Z, withGlass = true) {
  const steel = c.COLORS.charcoal, w = xb - xa, h = PARTITION_H;
  if (w < 0.2) return;
  B.box('base', 'matte', steel, 0.05, h, 0.05, xa + 0.025, 0, Z);
  B.box('base', 'matte', steel, 0.05, h, 0.05, xb - 0.025, 0, Z);
  B.box('base', 'matte', steel, w, 0.05, 0.05, (xa + xb) / 2, h - 0.05, Z);
  B.box('base', 'matte', steel, w - 0.1, 0.04, 0.04, (xa + xb) / 2, 1.0, Z);
  B.box('base', 'matte', steel, w - 0.1, 0.05, 0.05, (xa + xb) / 2, 0, Z);
  const n = Math.max(1, Math.round(w / 0.7));
  for (let i = 1; i < n; i++) B.box('base', 'matte', steel, 0.03, h - 0.1, 0.03, xa + (w * i) / n, 0.05, Z);
  if (withGlass) B.box('base', 'glass', '#FFFFFF', w - 0.1, h - 0.1, 0.016, (xa + xb) / 2, 0.05, Z);
}

// ---------------------------------------------------------------- rooms
function bedroom(B, c, xa, xb, index, rng) {
  const rw = xb - xa, ZB = BACK_ZONE, bw = rw < 3.1 ? 1.4 : rw > 4 ? 1.8 : 1.6;
  const duvet = index === 0 ? c.scheme.duvet : index === 1 ? c.sofaLight : '#D8D2C6';
  const bx = xa + 0.06 + 1.19, bz = ZB - 1.55;
  bed(B, c, bx, bz, PI / 2, bw, duvet);
  // wardrobe wall at the back
  const ww = Math.min(rw - 0.5, 2.8), wx = (xa + xb) / 2, tone = index % 2 ? c.COLORS.cream : c.wood;
  B.box('base', 'matte', tone, ww, 2.1, 0.6, wx, 0, 0.32);
  const doors = Math.max(2, Math.round(ww / 0.7));
  for (let i = 1; i < doors; i++) B.box('base', 'matte', c.COLORS.charcoal, 0.015, 2.04, 0.012, wx - ww / 2 + (ww * i) / doors, 0.03, 0.625);
  if (c.detail >= 0.7) for (let i = 0; i < doors; i++) B.box('prop', 'metal', c.COLORS.brass, 0.02, 0.22, 0.02, wx - ww / 2 + (ww * (i + 0.5)) / doors + (i % 2 ? -0.24 : 0.24), 1.0, 0.635);
  // rug beside / under the bed
  const rugW = Math.min(2.3, rw - 1.0);
  B.box('base', 'rug', index % 2 ? c.scheme.accent : c.scheme.rug, rugW, 0.015, 2.5, xa + 0.85 + rugW / 2, 0, bz);
  // dresser against the far wall when there is room
  if (rw >= 3.3) {
    const dx = xb - 0.06 - 0.24, dz = 2.6;
    B.box('base', 'matte', c.woodDark, 0.45, 0.78, 1.2, dx, 0, dz);
    B.box('base', 'metal', '#C9D4D9', 0.03, 0.8, 0.6, xb - 0.08, 1.0, dz);
    if (c.detail >= 0.7) {
      smallPlant(B, dx, 0.78, dz - 0.4, rng);
      for (let i = 0; i < 3; i++) B.box('prop', 'metal', c.COLORS.brass, 0.02, 0.02, 0.3, dx - 0.235, 0.2 + i * 0.22, dz);
    }
  }
  if (rw >= 3.9) plant(B, c, xb - 0.55, ZB - 0.75, 0.85, rng);
  pendant(B, c, bx + 0.9, bz, 2.25, 0.2);
  // steel-and-glass screen closing part of the front, header rail across the opening
  const sw = Math.min(1.5, rw * 0.36);
  screen(B, c, xb - 0.06 - sw, xb - 0.06, ZB);
  B.box('base', 'matte', c.COLORS.charcoal, rw - 0.12 - sw, 0.05, 0.05, xa + 0.06 + (rw - 0.12 - sw) / 2, PARTITION_H - 0.05, ZB);
}

function bathroom(B, c, xa, xb, z0, z1, kind, rng) {   // kind: 'tub' | 'shower' | 'half'
  const bw = xb - xa, ia = xa + 0.06, ib = xb - 0.06, cx = (xa + xb) / 2, brass = c.COLORS.brass;
  B.box('base', 'matte', TILE, bw - 0.12, 0.015, z1 - z0 - 0.08, cx, 0, (z0 + z1) / 2);
  B.box('base', 'matte', TILE_ACCENT, bw - 0.12, PARTITION_H, 0.03, cx, 0, z0 + 0.075);
  if (kind === 'tub') {
    const tz = z0 + 0.09 + 0.4;
    B.box('base', 'matte', WHITE, bw - 0.24, 0.56, 0.8, cx, 0, tz);
    B.box('base', 'matte', WATER, bw - 0.42, 0.02, 0.62, cx, 0.55, tz);
    B.box('base', 'metal', brass, 0.03, 0.22, 0.03, ia + 0.2, 0.56, tz);
    B.box('base', 'metal', brass, 0.03, 0.03, 0.16, ia + 0.2, 0.75, tz + 0.065);
  } else if (kind === 'shower') {
    const sxc = ib - 0.48, sz = z0 + 0.09 + 0.48;
    B.box('base', 'matte', WHITE, 0.95, 0.06, 0.95, sxc, 0, sz);
    B.box('base', 'glass', '#FFFFFF', 0.016, 1.95, 0.95, sxc - 0.48, 0.06, sz);
    B.box('base', 'matte', c.COLORS.charcoal, 0.03, 2.0, 0.03, sxc - 0.48, 0, sz + 0.475);
    B.box('base', 'metal', brass, 0.025, 1.0, 0.025, ib - 0.03, 1.0, sz);
    B.cyl('base', 'metal', brass, 0.09, 0.09, 0.02, ib - 0.16, 1.96, sz, 10);
  }
  // vanity + mirror + sconce on the party-side wall, WC behind it
  const vl = kind === 'half' ? 0.6 : 1.0, vz = z1 - 0.3 - vl / 2;
  B.box('base', 'matte', c.wood, 0.48, 0.8, vl, ia + 0.25, 0, vz);
  B.box('base', 'matte', WHITE, 0.52, 0.04, vl + 0.04, ia + 0.27, 0.8, vz);
  B.box('base', 'matte', TILE, 0.3, 0.012, Math.min(0.42, vl - 0.2), ia + 0.28, 0.84, vz);
  B.box('base', 'metal', brass, 0.03, 0.14, 0.03, ia + 0.09, 0.84, vz);
  B.box('base', 'metal', '#C9D4D9', 0.025, 0.75, vl - 0.2, ia + 0.014, 1.05, vz);
  B.box('base', 'glow', '#FFFFFF', 0.05, 0.05, vl - 0.3, ia + 0.03, 1.86, vz);
  const wz = vz - vl / 2 - 0.45;
  B.box('base', 'matte', WHITE, 0.5, 0.4, 0.36, ia + 0.3, 0, wz);
  B.box('base', 'matte', WHITE, 0.17, 0.42, 0.4, ia + 0.09, 0.36, wz);
  if (c.detail >= 0.7) {
    B.box('prop', 'matte', c.scheme.accent, 0.03, 0.5, 0.4, ib - 0.02, 1.0, z1 - 0.5);
    B.box('prop', 'metal', brass, 0.03, 0.02, 0.46, ib - 0.03, 1.5, z1 - 0.5);
  }
  // steel + frosted glass front with a door gap on the outer side
  const gap = Math.min(0.8, bw * 0.45);
  screen(B, c, ia, ib - gap, z1);
  B.box('base', 'matte', c.COLORS.charcoal, gap, 0.05, 0.05, ib - gap / 2, PARTITION_H - 0.05, z1);
}

function den(B, c, xa, rng) {   // free strip at the back, beside the last room: desk, bookshelf, bench
  const W = c.W, ZB = BACK_ZONE, fw = W - xa, ia = xa + 0.06;
  const bw = Math.min(fw - 0.8, 2.4), bx = xa + fw / 2, bh = 2.0;
  B.box('base', 'matte', c.woodDark, bw, bh, 0.04, bx, 0, 0.05);
  B.box('base', 'matte', c.woodDark, 0.04, bh, 0.32, bx - bw / 2 + 0.02, 0, 0.21);
  B.box('base', 'matte', c.woodDark, 0.04, bh, 0.32, bx + bw / 2 - 0.02, 0, 0.21);
  for (let i = 0; i < 6; i++) {
    const y = 0.02 + i * 0.39;
    B.box('base', 'matte', c.wood, bw - 0.08, 0.035, 0.3, bx, y, 0.22);
    if (i < 5 && c.detail >= 0.7) {
      let x = bx - bw / 2 + 0.1;
      while (x < bx + bw / 2 - 0.35) {
        const w = 0.14 + rng() * 0.3, h = 0.2 + rng() * 0.12;
        if (rng() > 0.25) B.box('prop', 'matte', BOOKS[Math.floor(rng() * BOOKS.length)], w, h, 0.2, x + w / 2, y + 0.035, 0.22);
        x += w + 0.03 + (rng() > 0.7 ? 0.2 : 0);
      }
    }
  }
  // desk against the last partition, chair facing it
  const dz = ZB - 1.35;
  B.box('base', 'matte', c.wood, 0.62, 0.04, 1.45, ia + 0.33, 0.72, dz);
  B.box('base', 'matte', c.COLORS.charcoal, 0.5, 0.72, 0.04, ia + 0.33, 0, dz - 0.66);
  B.box('base', 'matte', c.COLORS.charcoal, 0.5, 0.72, 0.04, ia + 0.33, 0, dz + 0.66);
  B.box('base', 'matte', DARK, 0.03, 0.34, 0.56, ia + 0.14, 0.86, dz - 0.1);
  B.box('base', 'matte', c.COLORS.charcoal, 0.12, 0.1, 0.18, ia + 0.14, 0.76, dz - 0.1);
  tableLamp(B, c, ia + 0.2, 0.76, dz + 0.5);
  chair(B, c, ia + 0.98, dz, -PI / 2, c.scheme.accent);
  B.box('base', 'rug', c.scheme.accent, Math.min(2.2, fw - 1.0), 0.015, 1.7, ia + 0.75 + Math.min(2.2, fw - 1.0) / 2, 0, dz);
  // entry bench + coat rail on the outer wall
  if (fw >= 3.6) {
    B.box('base', 'matte', c.wood, 0.4, 0.06, 1.3, W - 0.26, 0.4, 2.2);
    B.box('base', 'matte', c.COLORS.charcoal, 0.34, 0.4, 0.04, W - 0.26, 0, 1.65);
    B.box('base', 'matte', c.COLORS.charcoal, 0.34, 0.4, 0.04, W - 0.26, 0, 2.75);
    B.box('base', 'metal', c.COLORS.brass, 0.03, 0.03, 1.3, W - 0.06, 1.7, 2.2);
    if (c.detail >= 0.7) {
      B.box('prop', 'matte', c.scheme.sofa, 0.1, 0.8, 0.3, W - 0.12, 0.88, 1.9);
      B.box('prop', 'matte', c.scheme.accent, 0.1, 0.7, 0.26, W - 0.12, 0.98, 2.4);
    }
  }
  plant(B, c, W - 0.6, ZB - 0.7, 1.0, rng);
  pendant(B, c, ia + 1.2, dz, 2.2, 0.2);
}

function kitchen(B, c, rng) {
  const { W, H, COLORS } = c, cab = c.scheme.cab, z0 = BACK_ZONE + 0.6, z1 = z0 + 4.4;   // run along the outer side wall
  const steel = COLORS.charcoal, brass = COLORS.brass;
  // fridge
  B.box('base', 'metal', STAINLESS, 0.7, 2.0, 0.8, W - 0.38, 0, z0 + 0.4);
  B.box('base', 'matte', steel, 0.02, 1.2, 0.03, W - 0.74, 0.6, z0 + 0.72);
  B.box('base', 'matte', steel, 0.012, 0.012, 0.8, W - 0.735, 1.25, z0 + 0.4);
  // base cabinets, counter, backsplash
  const bz0 = z0 + 0.8, bl = z1 - bz0, bzc = (bz0 + z1) / 2;
  B.box('base', 'matte', cab, 0.62, 0.86, bl, W - 0.33, 0, bzc);
  B.box('base', 'matte', STONE, 0.67, 0.05, bl + 0.02, W - 0.355, 0.86, bzc);
  B.box('base', 'matte', c.variant ? TILE_ACCENT : '#DCD6C8', 0.02, 0.55, bl, W - 0.03, 0.91, bzc);
  const doors = Math.round(bl / 0.6);
  for (let i = 1; i < doors; i++) B.box('base', 'matte', DARK, 0.012, 0.8, 0.012, W - 0.642, 0.04, bz0 + (bl * i) / doors);
  if (c.detail >= 0.7) for (let i = 0; i < doors; i++) B.box('prop', 'metal', brass, 0.02, 0.02, 0.2, W - 0.652, 0.74, bz0 + (bl * (i + 0.5)) / doors);
  // range + hood
  const rz = bz0 + bl * 0.55;
  B.box('base', 'matte', DARK, 0.66, 0.855, 0.76, W - 0.35, 0, rz);
  B.box('base', 'matte', DARK, 0.52, 0.015, 0.72, W - 0.36, 0.91, rz);
  B.box('base', 'metal', brass, 0.02, 0.02, 0.6, W - 0.69, 0.72, rz);
  if (c.detail >= 0.7) for (let i = 0; i < 4; i++) B.cyl('prop', 'matte', steel, 0.09, 0.09, 0.012, W - 0.36 + (i % 2 ? 0.13 : -0.13), 0.925, rz + (i < 2 ? 0.18 : -0.18), 10);
  B.box('base', 'matte', steel, 0.52, 0.28, 0.84, W - 0.28, 1.72, rz);
  B.box('base', 'metal', brass, 0.535, 0.045, 0.855, W - 0.28, 1.72, rz);
  B.box('base', 'matte', steel, 0.3, H - 2.0 - 0.3, 0.32, W - 0.19, 2.0, rz);
  // sink + brass tap
  const sz = bz0 + bl * 0.2;
  B.box('base', 'metal', STAINLESS, 0.4, 0.012, 0.6, W - 0.36, 0.91, sz);
  B.box('base', 'metal', brass, 0.03, 0.3, 0.03, W - 0.12, 0.91, sz);
  B.box('base', 'metal', brass, 0.2, 0.03, 0.03, W - 0.2, 1.2, sz);
  // open shelves either side of the hood
  const segs = [[bz0 + 0.05, rz - 0.52], [rz + 0.52, z1 - 0.02]];
  segs.forEach(([a, bEnd], si) => {
    const L = bEnd - a;
    if (L < 0.4) return;
    for (let lvl = 0; lvl < 2; lvl++) {
      const y = 1.5 + lvl * 0.4;
      B.box('base', 'matte', c.wood, 0.28, 0.04, L, W - 0.16, y, (a + bEnd) / 2);
      B.box('base', 'metal', brass, 0.02, 0.14, 0.02, W - 0.04, y - 0.14, a + 0.1);
      B.box('base', 'metal', brass, 0.02, 0.14, 0.02, W - 0.04, y - 0.14, bEnd - 0.1);
      if (c.detail >= 0.7) {
        let z = a + 0.12;
        while (z < bEnd - 0.15) {
          const r = 0.045 + rng() * 0.03, h = 0.1 + rng() * 0.14;
          B.cyl('prop', 'matte', [WHITE, c.scheme.accent, '#C9B8A6', TILE_ACCENT][Math.floor(rng() * 4)], r, r, h, W - 0.16, y + 0.04, z, 8);
          z += 0.16 + rng() * 0.2;
        }
      }
    }
    if (si === 0 && c.detail >= 0.7) smallPlant(B, W - 0.2, 0.91, a + 0.1, rng);
  });
  // island with stools and three pendants
  const ix = W - 2.5, iz = z0 + 2.3, il = c.big ? 2.7 : 2.3;
  B.box('base', 'matte', cab, 0.85, 0.86, il, ix, 0, iz);
  B.box('base', 'matte', c.wood, 0.87, 0.86, 0.04, ix, 0, iz - il / 2 - 0.02);
  B.box('base', 'matte', c.wood, 0.87, 0.86, 0.04, ix, 0, iz + il / 2 + 0.02);
  B.box('base', 'matte', c.variant ? c.wood : STONE, 1.02, 0.06, il + 0.2, ix - 0.04, 0.86, iz);
  const nStool = c.big ? 4 : 3;
  for (let i = 0; i < nStool; i++) stool(B, c, ix - 0.78, iz + (i - (nStool - 1) / 2) * 0.66);
  for (let i = 0; i < 3; i++) pendant(B, c, ix, iz + (i - 1) * 0.75, 2.02, 0.16);
  if (c.detail >= 0.7) {
    B.cyl('prop', 'matte', c.wood, 0.17, 0.12, 0.08, ix, 0.92, iz + 0.45, 12);
    for (let i = 0; i < 3; i++) B.blob('prop', 'matte', ['#C9772E', '#B5493C', '#D9A23B'][i], 0.055, ix + (i - 1) * 0.07, 1.02, iz + 0.45 + (i % 2) * 0.06, 1, i);
    B.box('prop', 'matte', c.woodDark, 0.3, 0.025, 0.45, ix + 0.1, 0.92, iz - 0.5, 0.2);
  }
}

function dining(B, c, rng) {
  const L = c.big ? 2.5 : 1.9, X = c.big ? 3.45 : 3.3, Z = BACK_ZONE + 1.62, per = c.big ? 4 : 3;
  B.box('base', 'matte', c.wood, L, 0.05, 0.95, X, 0.72, Z);
  for (const s of [-1, 1]) {
    B.box('base', 'matte', c.COLORS.charcoal, 0.06, 0.72, 0.7, X + s * (L / 2 - 0.28), 0, Z);
    B.box('base', 'matte', c.COLORS.charcoal, 0.3, 0.03, 0.8, X + s * (L / 2 - 0.28), 0, Z);
  }
  const seat = c.variant ? c.COLORS.charcoal : c.woodDark;
  for (let i = 0; i < per; i++) {
    const lx = X + (i - (per - 1) / 2) * 0.58;
    chair(B, c, lx, Z - 0.68, 0, seat);
    chair(B, c, lx, Z + 0.68, PI, seat);
  }
  if (c.variant) {   // two globe pendants
    for (const s of [-1, 1]) {
      const px = X + s * L * 0.22;
      B.box('base', 'matte', c.COLORS.charcoal, 0.014, c.H - 2.3, 0.014, px, 2.3, Z);
      B.cyl('base', 'metal', c.COLORS.brass, 0.04, 0.06, 0.05, px, 2.26, Z, 8);
      B.blob('base', 'glow', '#FFFFFF', 0.17, px, 2.11, Z, 1, s);
    }
  } else {           // linear brass bar
    const bl = L * 0.62;
    for (const s of [-1, 1]) B.box('base', 'matte', c.COLORS.charcoal, 0.014, c.H - 2.1, 0.014, X + s * bl * 0.4, 2.1, Z);
    B.box('base', 'metal', c.COLORS.brass, bl, 0.05, 0.09, X, 2.05, Z);
    B.box('base', 'glow', '#FFFFFF', bl - 0.08, 0.03, 0.06, X, 2.02, Z);
  }
  if (c.detail >= 0.7) {
    B.cyl('prop', 'matte', c.scheme.accent, 0.1, 0.07, 0.2, X, 0.77, Z, 10);
    B.blob('prop', 'matte', LEAVES[1], 0.15, X, 1.07, Z, 1.2, 1);
  }
  // sideboard + art on the party wall
  B.box('base', 'matte', c.woodDark, 0.42, 0.78, 1.7, 0.25, 0, Z);
  B.box('base', 'metal', c.COLORS.brass, 0.012, 0.02, 1.6, 0.465, 0.6, Z);
  B.box('base', 'matte', c.COLORS.charcoal, 0.03, 0.95, 1.25, 0.035, 1.1, Z);
  B.box('base', 'matte', c.scheme.rug, 0.012, 0.83, 1.13, 0.055, 1.16, Z);
  B.box('base', 'matte', c.scheme.accent, 0.012, 0.45, 0.5, 0.062, 1.24, Z - 0.2);
  B.box('base', 'matte', c.scheme.sofa, 0.012, 0.3, 0.42, 0.068, 1.6, Z + 0.22);
  if (c.detail >= 0.7) { tableLamp(B, c, 0.25, 0.78, Z + 0.6); smallPlant(B, 0.25, 0.78, Z - 0.6, rng); }
}

function living(B, c, rng) {
  const { W, COLORS } = c, Z = 9.55, big = c.big;
  B.box('base', 'rug', c.scheme.rug, big ? 4.6 : 4.3, 0.02, big ? 3.2 : 3.0, 3.5, 0, Z);
  // media wall on the party wall
  B.box('base', 'matte', c.wood, 0.42, 0.46, 2.3, 0.25, 0.04, Z);
  B.box('base', 'matte', COLORS.charcoal, 0.36, 0.04, 2.2, 0.25, 0, Z);
  B.box('base', 'matte', DARK, 0.05, 0.82, 1.45, 0.06, 0.82, Z);
  B.box('base', 'matte', '#262B33', 0.012, 0.76, 1.39, 0.088, 0.85, Z);
  if (c.detail >= 0.7) {
    B.box('prop', 'matte', BOOKS[Math.floor(rng() * 6)], 0.24, 0.07, 0.32, 0.26, 0.5, Z + 0.85, 0.15);
    B.cyl('prop', 'metal', COLORS.brass, 0.06, 0.08, 0.2, 0.26, 0.5, Z - 0.9, 8);
  }
  // sofa looking at the media wall, armchair(s), coffee table
  const sl = big ? 2.9 : 2.4;
  sofa(B, c, 5.25, Z, -PI / 2, sl, big ? (c.variant ? 1 : -1) : 0);
  armchair(B, c, 2.45, 8.4, 0.3, c.scheme.accent);
  if (big) armchair(B, c, 2.3, 10.7, PI - 0.35, c.scheme.accent);
  const tx = big ? 3.15 : 3.4;
  if (c.variant) {
    B.cyl('base', 'matte', c.wood, 0.52, 0.52, 0.04, tx, 0.34, Z + 0.05, 20);
    B.cyl('base', 'matte', COLORS.charcoal, 0.05, 0.3, 0.34, tx, 0, Z + 0.05, 10);
  } else {
    B.box('base', 'matte', c.wood, 0.65, 0.05, 1.25, tx, 0.33, Z + 0.05);
    B.box('base', 'matte', c.woodDark, 0.55, 0.03, 1.1, tx, 0.12, Z + 0.05);
    for (let i = 0; i < 4; i++) B.box('base', 'metal', COLORS.brass, 0.03, 0.33, 0.03, tx + (i % 2 ? 0.29 : -0.29), 0, Z + 0.05 + (i < 2 ? 0.58 : -0.58));
  }
  if (c.detail >= 0.7) {
    B.box('prop', 'matte', BOOKS[Math.floor(rng() * 6)], 0.22, 0.04, 0.3, tx + 0.1, 0.38, Z + 0.3, 0.3);
    B.box('prop', 'matte', BOOKS[Math.floor(rng() * 6)], 0.18, 0.03, 0.26, tx + 0.1, 0.42, Z + 0.3, -0.1);
    B.cyl('prop', 'matte', c.scheme.accent, 0.07, 0.05, 0.13, tx - 0.1, 0.38, Z - 0.25, 8);
  }
  floorLamp(B, c, 5.5, Z - sl / 2 - 0.42);
  // side table by the sofa
  const stz = Math.min(11.1, Z + sl / 2 + 0.38);
  B.cyl('base', 'matte', COLORS.charcoal, 0.22, 0.22, 0.03, 5.3, 0.46, stz, 14);
  B.cyl('base', 'metal', COLORS.brass, 0.025, 0.12, 0.46, 5.3, 0, stz, 8);
  if (c.detail >= 0.7) smallPlant(B, 5.3, 0.49, stz, rng);
  // plants: front corner by the party wall and by the end of the kitchen
  plant(B, c, 0.5, 10.95, 0.9, rng);
  if (c.detail >= 0.45) plant(B, c, W - 0.55, 10.65, 1.0, rng);
  if (big) {   // low open bookcase behind the sofa on the larger home
    B.box('base', 'matte', c.woodDark, 0.34, 0.9, 2.2, 6.0, 0, Z + 0.1);
    B.box('base', 'matte', c.wood, 0.38, 0.04, 2.26, 6.0, 0.9, Z + 0.1);
    if (c.detail >= 0.7) { tableLamp(B, c, 6.0, 0.94, Z + 0.9); smallPlant(B, 6.0, 0.94, Z - 0.7, rng); }
  }
}

function structure(B, c) {
  const { W, H, COLORS } = c;
  for (let z = 1.1; z < 10.6; z += 2.2) B.box('base', 'matte', c.beam, W - 0.04, 0.26, 0.2, W / 2, H - 0.26, z);
  B.box('base', 'matte', COLORS.charcoal, 0.16, H - 0.26, 0.16, 6.75, 0, 7.7);
  B.box('base', 'matte', COLORS.charcoal, 0.3, 0.03, 0.3, 6.75, 0, 7.7);
  B.box('base', 'matte', COLORS.charcoal, 0.26, 0.03, 0.26, 6.75, H - 0.29, 7.7);
  // exposed duct along the kitchen side
  B.box('base', 'metal', DUCT, 0.32, 0.3, 10.2, W - 1.45, 2.7, 5.3);
  for (let z = 1.2; z < 10.4; z += 1.8) B.box('base', 'metal', '#7F8990', 0.34, 0.32, 0.04, W - 1.45, 2.69, z);
}

// Lays out one home. Returns the column list (for tests / debugging).
function layoutHome(B, c, unit, rng) {
  const { W } = c, ZB = BACK_ZONE, cream = c.COLORS.cream;
  const beds = Math.max(0, Math.round(unit.beds || 0)), nBed = Math.max(1, beds);
  const baths = Math.max(0, Number(unit.baths) || 0), full = Math.floor(baths), hasHalf = baths - full > 0.01;
  const halfW = hasHalf ? 1.4 : 0;
  let fullW = nBed <= 1 ? 2.3 : 1.9, fullCols = full, stacked = false;
  let bedW = (W - fullCols * fullW - halfW) / nBed;
  if (bedW < 2.9 && full >= 2) { stacked = true; fullCols = Math.ceil(full / 2); fullW = 1.75; bedW = (W - fullCols * fullW - halfW) / nBed; }
  bedW = Math.min(bedW, 4.6);

  // columns from the party wall outward: bed, baths, remaining beds, half bath
  const cols = [{ type: 'bed', w: bedW, i: 0 }];
  for (let i = 0; i < fullCols; i++) cols.push({ type: 'bath', w: fullW, i });
  for (let i = 1; i < nBed; i++) cols.push({ type: 'bed', w: bedW, i });
  if (hasHalf) cols.push({ type: 'half', w: halfW });
  let x = 0, bathsLeft = full;
  cols.forEach((k) => {
    k.xa = x; k.xb = x + k.w; x = k.xb;
    if (k.type === 'bed') bedroom(B, c, k.xa, k.xb, k.i, rng);
    else if (k.type === 'bath') {
      if (stacked && bathsLeft >= 2) {
        bathroom(B, c, k.xa, k.xb, 0, ZB / 2, 'tub', rng);
        bathroom(B, c, k.xa, k.xb, ZB / 2, ZB, 'shower', rng);
        bathsLeft -= 2;
      } else { bathroom(B, c, k.xa, k.xb, 0, ZB, k.i === 0 ? 'tub' : 'shower', rng); bathsLeft -= 1; }
    } else {
      const z0 = ZB - 2.2;
      bathroom(B, c, k.xa, k.xb, z0, ZB, 'half', rng);
      B.box('base', 'matte', cream, k.w - 0.12, PARTITION_H, 0.1, (k.xa + k.xb) / 2, 0, z0 - 0.02);
      // laundry closet behind the half bath
      B.box('base', 'matte', WHITE, 0.6, 0.85, 0.6, k.xa + 0.4, 0, 0.4);
      B.box('base', 'matte', WHITE, 0.6, 0.85, 0.6, k.xa + 1.02, 0, 0.4);
      B.box('base', 'matte', c.wood, k.w - 0.14, 0.04, 0.5, (k.xa + k.xb) / 2, 1.5, 0.3);
    }
  });
  // partitions between columns (and one closing the strip when it stops short of the outer wall)
  const free = W - x;
  cols.forEach((k, i) => {
    const last = i === cols.length - 1;
    if (last && free < 0.3) return;
    B.box('base', 'matte', cream, 0.12, PARTITION_H, ZB, k.xb, 0, ZB / 2);
    B.box('base', 'matte', c.COLORS.charcoal, 0.14, 0.03, ZB, k.xb, PARTITION_H, ZB / 2 + 0.02);
  });
  if (free >= 3) den(B, c, x, rng);
  else if (free >= 0.9) plant(B, c, x + free / 2 + 0.06, ZB - 0.7, 1.0, rng);

  structure(B, c);
  kitchen(B, c, rng);
  dining(B, c, rng);
  living(B, c, rng);
  return cols;
}

// ---------------------------------------------------------------- module
export function createInteriors(ctx) {
  const { kit, quality, units } = ctx;
  const { COLORS } = ctx.config;
  const group = new THREE.Group(); group.name = 'interiors';

  const rugTex = kit.canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(40,36,30,0.30)'; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28);
    g.lineWidth = 2; g.strokeRect(26, 26, w - 52, h - 52);
    g.strokeStyle = 'rgba(40,36,30,0.13)'; g.lineWidth = 3;
    for (let y = 44; y < h - 36; y += 14) { g.beginPath(); g.moveTo(36, y); g.lineTo(w - 36, y); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.0)';
  });
  const materials = {
    matte: kit.mat('#ffffff', { vertexColors: true, roughness: 0.85 }),
    metal: kit.mat('#ffffff', { vertexColors: true, roughness: 0.38, metalness: 0.35 }),
    glass: kit.mat(COLORS.glass, { transparent: true, opacity: 0.24, roughness: 0.2, depthWrite: false }),
    glow: kit.mat('#FFF1DA', { unique: true, emissive: COLORS.windowGlow, emissiveIntensity: 0.25 }),
    rug: kit.mat('#ffffff', { unique: true, vertexColors: true, map: rugTex, roughness: 1 }),
  };

  // one scheme per home, order shuffled by a seed taken from the unit ids
  const seedAll = units.reduce((a, u) => a + (parseInt(u.id, 10) || 0), 7);
  const shift = Math.floor(kit.seeded(seedAll)() * SCHEMES.length);
  const maxBeds = units.reduce((a, u) => Math.max(a, u.beds || 0), 0);

  const homes = new Map();
  const tmpColor = new THREE.Color();
  units.forEach((unit, i) => {
    const b = ctx.unitBounds(unit);
    const rng = kit.seeded((parseInt(unit.id, 10) || i + 1) * 7 + 3);
    const scheme = SCHEMES[(i * 3 + shift) % SCHEMES.length];
    const woodIdx = Math.floor(rng() * WOODS.length);
    const c = {
      W: b.w, H: b.h, D: b.d, COLORS, scheme, detail: quality.detail,
      wood: WOODS[woodIdx], woodDark: woodIdx === 1 ? '#6E4C30' : '#8A6240', beam: woodIdx === 2 ? '#9C7648' : '#7A5536',
      sofaLight: '#' + tmpColor.set(scheme.sofa).lerp(col('#FFFFFF'), 0.16).getHexString(),
      variant: rng() > 0.5 ? 1 : 0,
      big: (unit.beds || 0) >= 3 && (unit.beds || 0) === maxBeds,
    };
    if (i % 2 === 1) c.variant = 1 - (homes.get(units[i - 1].id)?.variant ?? c.variant);   // neighbours on a floor differ
    const B = createBuilder(b);
    const cols = layoutHome(B, c, unit, rng);

    const g = new THREE.Group(); g.name = 'interior-' + unit.id;
    const props = [];
    B.build(materials).forEach((mesh) => {
      const { layer, kind } = mesh.userData;
      mesh.castShadow = layer === 'base' && kind === 'matte';
      mesh.receiveShadow = kind !== 'glow' && kind !== 'glass';
      if (kind === 'glass') mesh.renderOrder = 2;
      if (layer === 'prop') props.push(mesh);
      g.add(mesh);
    });
    g.userData.extent = B.ext; g.userData.columns = cols;
    group.add(g);
    homes.set(unit.id, { unit, bounds: b, group: g, props, variant: c.variant });
  });

  // the single real light: follows the active home, only on at dusk
  const lamp = new THREE.PointLight(COLORS.windowGlow, 0, 15, 1.6);
  lamp.castShadow = false; lamp.visible = false; lamp.name = 'interior-lamp';
  group.add(lamp);

  let active = null, dusk = 0;
  function applyLamp() {
    lamp.intensity = 22 * dusk;
    lamp.visible = !!active && dusk > 0.01;
  }
  function setActive(id) {
    active = id != null && homes.has(id) ? id : null;
    homes.forEach((home, key) => {
      const on = key === active;
      home.group.visible = quality.allInteriors ? true : on;
      for (let i = 0; i < home.props.length; i++) home.props[i].visible = on;
    });
    if (active) {
      const b = homes.get(active).bounds;
      lamp.position.set(b.cx, b.minY + 2.45, b.cz + 1.6);
    }
    applyLamp();
  }
  function setDusk(k) {
    dusk = k;
    materials.glow.emissiveIntensity = 0.25 + 1.9 * k;
    applyLamp();
  }
  setActive(null);

  return { group, update() {}, setDusk, setActive };
}
