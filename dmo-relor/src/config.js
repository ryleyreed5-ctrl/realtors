// Central design + motion tokens. Change the brand, palette, timings and detail tiers here.
export const BRAND = { name: 'DMO Relor', tagline: 'Real Estate Reimagined.' };

// Mirrors tailwind.config.js so 3D materials and the UI share one palette.
export const COLORS = {
  soft: '#F4F3EE',      // soft white (page + sky)
  paper: '#FFFFFF',
  slate200: '#CBD2D9',
  slate400: '#8A96A3',
  slate600: '#52606D',
  slate800: '#27323D',
  slate950: '#0F1722',  // blueprint room
  gold300: '#E3CB8F',
  gold500: '#C8A24A',   // accent gold
  gold700: '#9A7A2E',
  sage: '#B9C4BC',      // muted foliage so gold stays the only accent
};

export const MOTION = {
  fade: 0.6,                 // entrance fade (s)
  rise: 0.4,                 // entrance upward motion (s)
  riseDistance: 24,          // px
  stagger: 0.12,
  hover: 0.3,                // card scale + glow
  camera: { mobile: 1.2, tablet: 1.6, desktop: 1.2 }, // per-section camera transition (s)
  cameraEase: 'power3.inOut', // cubic easing
  orbitSpeed: 0.12,          // rad/s idle orbit on the hero island
};

// Same values as Tailwind's default screens.
export const BREAKPOINTS = { sm: 640, md: 768, lg: 1024, xl: 1280 };

export function getTier(w = window.innerWidth) {
  if (w < BREAKPOINTS.md) return 'mobile';
  if (w < BREAKPOINTS.lg) return 'tablet';
  return 'desktop';
}

// Detail tiers: mobile = short camera travel + simple geometry, tablet = medium, desktop = full.
export const QUALITY = {
  mobile:  { dpr: 1.5,  houses: 3, trees: 5,  clouds: 2, cards: 4, shadows: false, msaa: 2, spacing: 34, mapDetail: 0.5, bloomScale: 0.5 },
  tablet:  { dpr: 1.75, houses: 4, trees: 12, clouds: 4, cards: 5, shadows: true,  msaa: 2, spacing: 46, mapDetail: 0.8, bloomScale: 0.75 },
  desktop: { dpr: 2,    houses: 5, trees: 20, clouds: 6, cards: 5, shadows: true,  msaa: 4, spacing: 60, mapDetail: 1,   bloomScale: 1 },
};

// Optional real HDRI. Drop a .hdr file in /assets and set e.g. './assets/studio_small_08_1k.hdr'.
// When null, a generated studio environment (RoomEnvironment) provides the image-based lighting.
export const HDRI_URL = null;

// Placeholder listings. Replace with real data.
export const LISTINGS = [
  { name: 'The Alder',     price: '$685,000',   location: 'Maple District', features: '3 bd · 2 ba · 1,850 sq ft', roof: 'gable', w: 2.0, d: 1.7, h: 1.2 },
  { name: 'Slate House',   price: '$1,240,000', location: 'North Hills',    features: '4 bd · 3.5 ba · 3,100 sq ft', roof: 'flat',  w: 2.3, d: 1.8, h: 1.5 },
  { name: 'Gold Court',    price: '$529,000',   location: 'Riverside',      features: '2 bd · 2 ba · 1,240 sq ft', roof: 'hip',   w: 1.8, d: 1.8, h: 1.1 },
  { name: 'Linden Row',    price: '$815,000',   location: 'Downtown Core',  features: '3 bd · 2.5 ba · 2,060 sq ft', roof: 'gable', w: 1.5, d: 2.0, h: 1.8 },
  { name: 'Harbor Villa',  price: '$1,675,000', location: 'Lakeshore',      features: '5 bd · 4 ba · 4,300 sq ft', roof: 'flat',  w: 2.5, d: 1.6, h: 1.2 },
];
