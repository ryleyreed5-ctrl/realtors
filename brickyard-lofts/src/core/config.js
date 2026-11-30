// Shared constants. Every module reads sizes, colours and unit positions from here. Do not hard-code them elsewhere.
export const BRAND = {
  name: 'The Brickyard Lofts',
  city: 'Stockton, CA',
  tagline: 'Eight warehouse lofts on one brick block.',
  phone: '(209) 555-0188',
  email: 'hello@brickyardlofts.example',
};

// Colour tokens (also mirrored as CSS variables in src/ui/ui.css).
export const COLORS = {
  brick: '#A4553F', brickDark: '#7C3E2E', charcoal: '#1E2227', cream: '#F3EDE2',
  brass: '#C9A45C', steel: '#5F6B76', glass: '#9FB7C4', concrete: '#B9B4AA',
  asphalt: '#33373D', wood: '#B58A5A', leaf: '#6F8F6A', windowGlow: '#FFD08A',
};

export const STATUS = {
  available: { label: 'Available', color: '#3E9B6E' },
  reserved:  { label: 'Reserved',  color: '#D9A23B' },
  sold:      { label: 'Sold',      color: '#B5493C' },
};

export const FONTS = { display: '"Big Shoulders Display", "Arial Narrow", Impact, sans-serif', body: '"Work Sans", "Helvetica Neue", Arial, sans-serif' };

// World units are metres, Y up. The building is centred on x = 0. Its FRONT faces +Z, toward the street.
export const DIM = {
  W: 24,            // building width  (x from -12 to 12)
  D: 14,            // building depth  (z from -7 to 7)
  STORIES: 4,
  FH: 3.6,          // floor-to-floor height
  SLAB: 0.3,        // floor slab thickness
  WALL: 0.4,        // exterior wall thickness
  BASE_Y: 0.3,      // finished level of floor 1 (the building sits on a 0.3 m plinth above the sidewalk at y = 0)
  FRONT_Z: 7, BACK_Z: -7,
  ROOF_Y: 0.3 + 4 * 3.6,                // 14.7, top of the roof slab
  PARTY_X: 0,                           // wall between the west (x < 0) and east (x > 0) home on each floor
  SIDEWALK_Z: [7, 10.5],                // near sidewalk, y = 0
  ROAD_Z: [10.5, 18.5],                 // two-lane street, y = -0.15 (kerb drop)
  FAR_SIDEWALK_Z: [18.5, 21.5],
  STREET_X: [-45, 45],                  // length of street to model
  GROUND: 120,                          // side of the ground plane
};

export const floorY = (floor) => DIM.BASE_Y + (floor - 1) * DIM.FH;          // finished floor level of a storey (1-based)
export const unitSide = (unit) => (String(unit.id).endsWith('1') ? 'west' : 'east');

// Interior box of a home: furniture and interior walls must stay inside it.
export function unitBounds(unit) {
  const west = unitSide(unit) === 'west';
  const minX = west ? -DIM.W / 2 + DIM.WALL : DIM.PARTY_X + 0.2;
  const maxX = west ? DIM.PARTY_X - 0.2 : DIM.W / 2 - DIM.WALL;
  const minY = floorY(unit.floor);
  const maxY = minY + DIM.FH - DIM.SLAB;
  const minZ = DIM.BACK_Z + DIM.WALL, maxZ = DIM.FRONT_Z - DIM.WALL;
  return { minX, maxX, minY, maxY, minZ, maxZ, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, cz: (minZ + maxZ) / 2, w: maxX - minX, h: maxY - minY, d: maxZ - minZ, west };
}

export const BREAKPOINTS = { md: 768, lg: 1024 };
export function getTier(w = window.innerWidth) { return w < BREAKPOINTS.md ? 'mobile' : w < BREAKPOINTS.lg ? 'tablet' : 'desktop'; }

// post: screen-space ambient occlusion + bloom (off on phones). detail: 0..1 multiplier for optional props. maxLights: budget of real THREE lights for the street module.
export const QUALITY = {
  mobile:  { post: false, dpr: 1.5,  shadows: false, shadowMap: 1024, detail: 0.45, maxLights: 2, cars: 2, allInteriors: false },
  tablet:  { post: true,  dpr: 1.5,  shadows: true,  shadowMap: 2048, detail: 0.75, maxLights: 4, cars: 3, allInteriors: true },
  desktop: { post: true,  dpr: 2,    shadows: true,  shadowMap: 4096, detail: 1,    maxLights: 6, cars: 4, allInteriors: true },
};
