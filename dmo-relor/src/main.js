import * as THREE from 'three';
import { BRAND, COLORS, MOTION, QUALITY, LISTINGS, getTier } from './config.js';
import { createStage } from './core/stage.js';
import { placeEl } from './core/project.js';
import { createIsland } from './components/island.js';
import { createExploded } from './components/exploded.js';
import { createCarousel } from './components/carousel.js';
import { createBlueprint } from './components/blueprint.js';
import { createRig } from './motion/camera.js';
import { enter, wireEntrances } from './motion/ui.js';

const { gsap, ScrollTrigger } = window;
gsap.registerPlugin(ScrollTrigger);
// Always start at the top: a restored scroll position lands after ScrollTrigger measures and throws every trigger off.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
ScrollTrigger.clearScrollMemory('manual');
ScrollTrigger.config({ ignoreMobileResize: true }); // the phone URL bar showing/hiding must not re-measure everything

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function init() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tier = getTier();
  const q = QUALITY[tier];
  const camDur = reduce ? 0.01 : MOTION.camera[tier];
  document.documentElement.dataset.tier = tier;
  $$('[data-brand]').forEach((el) => { el.textContent = BRAND.name; });

  const stage = createStage($('#stage'), q);
  const { scene, camera } = stage;
  const sections = $$('main > section');

  // Four set pieces stacked vertically; the camera descends through them. Mobile uses a shorter spacing.
  const origins = [0, 1, 2, 3].map((i) => new THREE.Vector3(0, -i * q.spacing, 0));
  const island = createIsland(q);
  const exploded = createExploded();
  const carousel = createCarousel(q, LISTINGS);
  const blueprint = createBlueprint(q);
  const groups = [island.group, exploded.group, carousel.group, blueprint.group];
  groups.forEach((g, i) => { g.position.add(origins[i]); scene.add(g); });

  // Camera poses, relative to each section origin.
  const BASE = [
    { p: [0, 7, 22], t: [0, 1.2, 0], orbit: 1, shift: 0.16, lift: 3.2, fit: 1.5 },
    { p: [17, 11, 22], t: [0, 5.6, 0], orbit: 0, shift: 0.17, lift: 3.6, fit: 1.15 },
    { p: [0, 6.5, 21], t: [0, 0.8, 0], orbit: 0, shift: 0.2, lift: 3.4, fit: 1.5 },
    { p: [0, 5.5, 13], t: [0, 1.4, -1], orbit: 0, shift: 0, lift: 2.6, fit: 1.3 },
  ];
  const zoomBase = () => ({ p: [2.6, 3.4, carousel.R + 7.5], t: [0, 1.4, carousel.R], orbit: 0, shift: 0.15, lift: 2.8, fit: 1.9 });
  function pose(base, origin) {
    const aspect = stage.vw() / stage.vh();
    const fit = clamp(1.2 / aspect, 1, base.fit);            // pull back on narrow screens so the subject still fits
    const lift = aspect < 1 ? base.lift : 0;             // raise the subject above the stacked text on phones
    const t = [origin.x + base.t[0], origin.y + base.t[1] - lift, origin.z + base.t[2]];
    return {
      tx: t[0], ty: t[1], tz: t[2],
      px: t[0] + (base.p[0] - base.t[0]) * fit, py: t[1] + lift + (base.p[1] - base.t[1]) * fit, pz: t[2] + (base.p[2] - base.t[2]) * fit,
      orbit: base.orbit, shift: aspect > 1.25 ? base.shift : 0,
    };
  }
  const rig = createRig(camera);
  rig.jump(pose(BASE[0], origins[0]));

  // Per-section atmosphere.
  const BG = [COLORS.soft, '#EEF0F2', COLORS.soft, COLORS.slate950].map((c) => new THREE.Color(c));
  const BLOOM = [0.22, 0.2, 0.3, 0.85];
  const dots = $$('#dots button');
  let active = -1, hideCall = null;

  function currentPose() {
    return active === 2 && carousel.selected >= 0 ? pose(zoomBase(), origins[2]) : pose(BASE[Math.max(0, active)], origins[Math.max(0, active)]);
  }

  function setActive(i) {
    if (i === active) return;
    if (active === 2 && carousel.selected >= 0) deselect(true);
    const prevActive = active;
    active = i;
    rig.goTo(pose(BASE[i], origins[i]), camDur);                       // scroll-linked camera: cubic ease, 1.2s per section
    gsap.to(scene.background, { r: BG[i].r, g: BG[i].g, b: BG[i].b, duration: camDur, ease: MOTION.cameraEase, onUpdate: () => scene.fog.color.copy(scene.background) });
    gsap.to(stage.bloom, { strength: BLOOM[i], duration: camDur });
    // Show the section we are leaving and the one we are entering during the flight, then keep only the active one.
    // (Fewer draw calls at rest, and no neighbouring set piece peeking into frame on tall phone screens.)
    const from = prevActive;
    groups.forEach((g, k) => { g.visible = k === i || k === from; });
    if (hideCall) hideCall.kill();
    hideCall = gsap.delayedCall(camDur + 0.15, () => groups.forEach((g, k) => { g.visible = k === active; }));
    dots.forEach((d, k) => d.setAttribute('aria-current', k === i ? 'true' : 'false'));
    document.body.classList.toggle('is-dark', i === 3);
    $('#tags-exploded').style.display = i === 1 ? '' : 'none';
    if (i === 3) { reduce ? blueprint.finish() : blueprint.play(); } else blueprint.rewind();
    if (i !== 2) carousel.setHover(-1);
  }

  sections.forEach((sec, i) => {
    ScrollTrigger.create({ trigger: sec, start: 'top 50%', end: 'bottom 50%', onToggle: (self) => { if (self.isActive) setActive(i); } });
  });
  setActive(0);
  // In-page links smooth-scroll from JS (see the note in styles.css).
  $$('a[href^="#s"]').forEach((a) => a.addEventListener('click', (e) => {
    const el = $(a.getAttribute('href'));
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  }));
  dots.forEach((d, i) => d.addEventListener('click', () => sections[i].scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' })));

  // Section 2: exploded view timeline + labels.
  const tagMap = { living: $('#tag-living'), kitchen: $('#tag-kitchen'), bedrooms: $('#tag-bedrooms'), outdoor: $('#tag-outdoor') };
  const explodeTl = exploded.buildTimeline(sections[1], Object.values(tagMap), reduce);

  // Section 3: selector.
  const chips = { price: $('#chip-price'), location: $('#chip-location'), features: $('#chip-features') };
  const chipInner = Object.values(chips).map((c) => c.firstElementChild);
  gsap.set(chipInner, { xPercent: -50, yPercent: -135, opacity: 0 });
  const list = $('#listing-list'), detail = $('#listing-detail'), selectorPanel = list.closest('.panel');
  const items = LISTINGS.slice(0, carousel.count);
  list.innerHTML = items.map((l, i) => `<button type="button" data-i="${i}" aria-pressed="false" class="listing-btn"><span class="font-display font-semibold">${l.name}</span><span class="text-slate-500 text-sm">${l.price}</span></button>`).join('');
  const listBtns = $$('button', list);

  function select(i) {
    const l = items[i];
    carousel.select(i, camDur);
    rig.goTo(pose(zoomBase(), origins[2]), camDur);
    listBtns.forEach((b, k) => b.setAttribute('aria-pressed', k === i ? 'true' : 'false'));
    $('#d-name').textContent = l.name; $('#d-price').textContent = l.price; $('#d-location').textContent = l.location; $('#d-features').textContent = l.features;
    chipInner[0].lastElementChild.textContent = l.price; chipInner[1].lastElementChild.textContent = l.location; chipInner[2].lastElementChild.textContent = l.features;
    detail.hidden = false;
    selectorPanel.classList.add('has-selection');
    enter([detail]);
    gsap.killTweensOf(chipInner);
    gsap.fromTo(chipInner, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: MOTION.fade, stagger: MOTION.stagger, delay: camDur * 0.7, ease: 'power2.out' });
    canvas.style.cursor = '';
  }
  function deselect(silent) {
    carousel.clear();
    listBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    gsap.killTweensOf(chipInner);
    gsap.to(chipInner, { opacity: 0, duration: 0.2 });
    detail.hidden = true;
    selectorPanel.classList.remove('has-selection');
    if (!silent) rig.goTo(pose(BASE[2], origins[2]), camDur);
  }
  list.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) select(+b.dataset.i); });
  $('#d-back').addEventListener('click', () => deselect(false));

  const canvas = stage.renderer.domElement;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(e) {
    if (active !== 2 || carousel.selected >= 0) return -1;
    ndc.set((e.clientX / w) * 2 - 1, -(e.clientY / h) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(carousel.pickables, true)[0];
    if (!hit) return -1;
    let o = hit.object;
    while (o && o.userData.cardIndex === undefined) o = o.parent;
    return o ? o.userData.cardIndex : -1;
  }
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const i = pick(e);
    carousel.setHover(i);
    canvas.style.cursor = i >= 0 ? 'pointer' : '';
  });
  canvas.addEventListener('pointerleave', () => carousel.setHover(-1));
  canvas.addEventListener('click', (e) => { const i = pick(e); if (i >= 0) select(i); });

  // DOM motion.
  wireEntrances(sections);

  // Re-measure scroll positions whenever the layout settles or changes (fonts, Tailwind CDN, images).
  const remeasure = () => ScrollTrigger.refresh();
  window.addEventListener('load', remeasure);
  [400, 1500, 3500].forEach((ms) => setTimeout(remeasure, ms)); // belt and braces for late layout or late scroll restoration
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
  if ('ResizeObserver' in window) { let ro; new ResizeObserver(() => { clearTimeout(ro); ro = setTimeout(remeasure, 150); }).observe($('main')); }

  // Resize: keep framing right for the new aspect ratio.
  let w = stage.vw(), h = stage.vh(), rz;
  window.addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      const nw = stage.vw(), nh = stage.vh();
      if (nw === w && Math.abs(nh - h) < 160) return; // ignore URL-bar height jitter on phones
      w = nw; h = nh;
      stage.resize();
      rig.goTo(currentPose(), 0.4);
      ScrollTrigger.refresh();
    }, 120);
  });

  // Render loop.
  // Adaptive quality: if frames run slow, step down resolution, then bloom, then shadows. Never steps back up.
  const gov = { acc: 0, n: 0, level: 0, warm: 0 };
  function govern(raw) {
    if (raw > 0.25) return;                      // tab was hidden or the page stalled; not a rendering cost
    if (gov.warm < 1.5) { gov.warm += raw; return; } // skip shader-compile frames at start-up
    gov.acc += raw; gov.n++;
    if (gov.n < 45) return;
    const avg = gov.acc / gov.n;
    gov.acc = 0; gov.n = 0;
    if (avg < 1 / 42 || gov.level >= 4) return;
    gov.level++;
    if (gov.level === 1) stage.setDpr(Math.max(1, stage.dpr * 0.75));
    else if (gov.level === 2) stage.bloom.enabled = false;
    else if (gov.level === 3) stage.setDpr(1);
    else { stage.renderer.shadowMap.enabled = false; stage.sun.castShadow = false; }
    document.documentElement.dataset.quality = String(gov.level);
  }

  // Watchdog: a host page (or the browser) can restore an old scroll position after ScrollTrigger has measured,
  // which leaves every trigger offset. offsetTop does not depend on scroll, so use it to detect and repair that.
  const guard = { n: 0, tries: 0 };
  function checkTriggers() {
    if (++guard.n % 20 || guard.tries > 12) return;
    const st = explodeTl.scrollTrigger;
    const expected = sections[1].offsetTop - 0.35 * window.innerHeight;
    if (Math.abs(st.start - expected) > 40) {
      guard.tries++;
      ScrollTrigger.clearScrollMemory();
      ScrollTrigger.refresh();
    }
  }

  const clock = new THREE.Clock();
  let t = 0, first = true;
  function frame() {
    if (window.__phonePreview) { stage.renderer.dispose(); stage.renderer.forceContextLoss(); return; } // desktop scene hands the GPU to the preview frame
    requestAnimationFrame(frame);
    const raw = clock.getDelta();
    govern(raw);
    checkTriggers();
    const dt = Math.min(raw, 0.05);
    t += dt;
    const orbiting = !reduce && active === 0 && window.scrollY < 4; // orbit until scroll begins
    const target = rig.update(dt, orbiting, w, h);
    stage.followSun(target);
    if (groups[0].visible) island.update(t, dt);
    if (groups[2].visible) carousel.update(t, dt);
    if (groups[3].visible) blueprint.update(t);
    camera.updateMatrixWorld();
    if (active === 1) exploded.updateLabels(tagMap, camera, w, h);
    if (carousel.selected >= 0) {
      const m = carousel.markersOf(carousel.selected);
      for (const k in chips) placeEl(chips[k], m[k], camera, w, h);
    }
    stage.composer.render();
    if (first) { first = false; document.body.classList.add('is-ready'); }
  }
  frame();

  window.__dmo = { stage, rig, carousel, select, deselect, get active() { return active; } };
}

try {
  if (!window.__phonePreview && !window.__skipInit) init();
} catch (err) {
  console.error('[DMO] 3D scene failed to start:', err);
  document.body.classList.add('is-ready', 'no-webgl');
}
