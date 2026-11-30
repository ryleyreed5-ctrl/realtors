import * as THREE from 'three';
import { BRAND, COLORS, STATUS, FONTS, DIM, QUALITY, getTier, unitBounds, unitSide, floorY } from './core/config.js';
import * as kit from './core/kit.js';
import { createStage } from './core/stage.js';
import { createRig } from './core/camera.js';
import { createBuilding } from './world/building.js';
import { createInteriors } from './world/interiors.js';
import { createStreet } from './world/street.js';
import { createUI } from './ui/ui.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

async function init() {
  const canvas = document.getElementById('stage');
  const units = await fetch('./data/units.json').then((r) => { if (!r.ok) throw new Error('units.json ' + r.status); return r.json(); });
  const byId = new Map(units.map((u) => [u.id, u]));
  // Optional photoreal stills matched to the fixed camera views: { wide: { 'overview-day': url, 'unit-301': url, ... }, tall: { ... } }
  const photos = await fetch('./data/photos.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const tier = getTier();
  const quality = QUALITY[tier];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.dataset.tier = tier;

  const stage = createStage(canvas, quality);
  const rig = createRig(stage.camera, canvas);

  // The context every part receives. See PLAN.md.
  const ctx = { THREE, scene: stage.scene, units, quality, tier, reduce, config: { BRAND, COLORS, STATUS, FONTS, DIM }, kit, unitBounds, unitSide, floorY };

  const building = createBuilding(ctx);
  const interiors = createInteriors(ctx);
  const street = createStreet(ctx);
  const parts = [building, interiors, street];
  parts.forEach((p) => stage.scene.add(p.group));

  // ---- state ----
  const state = { selected: null, hovered: null, mode: 'day', dusk: 0, duskTo: 0 };
  let w = stage.vw(), h = stage.vh(), ui = null;

  // Camera distance that fits a box of needW x needH metres into the part of the screen the panels leave free.
  const insets = () => (ui && ui.getInsets ? ui.getInsets() : { left: 0, right: 0, top: 0, bottom: 0 });
  function fitDistance(needW, needH) {
    const i = insets();
    const fw = clamp((w - i.left - i.right) / w, 0.3, 1), fh = clamp((h - i.top - i.bottom) / h, 0.3, 1);
    const tanV = Math.tan(THREE.MathUtils.degToRad(stage.camera.fov) / 2), tanH = tanV * (w / h);
    return Math.max(needW / (2 * tanH * fw), needH / (2 * tanV * fh));
  }
  const overviewPose = () => ({ target: [0, 7.4, 2], azimuth: 0.5, polar: 0.26, distance: clamp(fitDistance(31, 27), 34, 82) });
  function unitPose(u) {
    const b = unitBounds(u);
    // low angle so the slab above does not hide the bedrooms at the back
    return { target: [b.cx, b.cy - 0.1, b.cz + 1.5], azimuth: b.west ? 0.24 : -0.24, polar: 0.16, distance: clamp(fitDistance(w / h > 1.2 ? 18 : 14.5, 6.4), 17, 40) }; // extra width on wide screens leaves room for the building key
  }
  function applyInsets() {
    const i = insets();
    rig.setShift((i.left - i.right) / (2 * w), (i.top - i.bottom) / (2 * h));
  }

  function select(id) {
    const u = id ? byId.get(id) : null;
    state.selected = u ? u.id : null;
    building.setCutaway(state.selected);
    interiors.setActive(state.selected);
    ui.setSelected(state.selected);
    rig.goTo(u ? unitPose(u) : overviewPose(), reduce ? 0.01 : 1.2); // ui.setSelected ran first, so the insets are already the new layout's
    applyInsets();
  }
  function hover(id, pt) {
    if (id === state.hovered && !pt) return;
    state.hovered = id;
    building.setHover(id);
    ui.setHovered(id, pt);
  }
  function setMode(mode) {
    state.mode = mode === 'dusk' ? 'dusk' : 'day';
    state.duskTo = state.mode === 'dusk' ? 1 : 0;
    ui.setMode(state.mode);
  }

  ui = createUI({
    root: document.getElementById('ui'), brand: BRAND, units, status: STATUS,
    handlers: {
      onSelect: (id) => select(id),
      onHover: (id) => hover(id, null),
      onMode: (mode) => setMode(mode),
      onFilter: (ids) => building.setEmphasis(ids && ids.length < units.length ? ids : null),
      onOverview: () => select(null),
    },
  });

  // ---- picking ----
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, stage.camera);
    const hit = ray.intersectObjects(building.pickTargets, false)[0];
    return hit ? hit.object.userData.unitId : null;
  }
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || e.buttons) return;
    const id = pick(e);
    hover(id, id ? { x: e.clientX, y: e.clientY } : null);
    canvas.style.cursor = id ? 'pointer' : 'grab';
  });
  canvas.addEventListener('pointerleave', () => hover(null, null));
  canvas.addEventListener('click', (e) => {
    if (rig.wasDrag()) return;
    const id = pick(e);
    if (id && id !== state.selected) select(id);
  });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.selected) select(null); });

  // ---- resize ----
  let rz;
  window.addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      const nw = stage.vw(), nh = stage.vh();
      if (nw === w && Math.abs(nh - h) < 140) return; // phone URL bar
      w = nw; h = nh;
      stage.resize();
      rig.goTo(state.selected ? unitPose(byId.get(state.selected)) : overviewPose(), 0.4);
      applyInsets();
    }, 120);
  });

  // ---- adaptive quality ----
  const gov = { acc: 0, n: 0, level: 0, warm: 0 };
  function govern(raw) {
    if (raw > 0.9 || window.__app.lock) return;        // ~1 s gaps are the browser throttling a hidden or covered tab, not slow rendering
    if (gov.warm < 2) { gov.warm += raw; return; }
    gov.acc += raw; gov.n++;
    if (gov.n < 50) return;
    const avg = gov.acc / gov.n; gov.acc = 0; gov.n = 0;
    if (avg < 1 / 40 || gov.level >= 4) return;
    gov.level++;
    if (gov.level === 1) stage.setDpr(Math.max(1, stage.dpr * 0.75));
    else if (gov.level === 2) stage.setPost(false);                 // ambient occlusion and bloom are the first luxuries to go
    else if (gov.level === 3) { stage.renderer.shadowMap.enabled = false; stage.sun.castShadow = false; }
    else stage.setDpr(1);
    document.documentElement.dataset.quality = String(gov.level);
  }

  // ---- real-life view ----
  // When the camera rests on a named view that has a photoreal still, cross-fade to it. Any drag, zoom or change of view
  // returns to live 3D at once. While a still is fully shown the 3D loop idles, which also saves battery on phones.
  const photoEl = document.getElementById('photo'), pill = document.getElementById('photo-pill');
  const photo = { on: true, url: null, shownAt: 0, visible: false, loading: null };
  const hasPhotos = Object.keys(photos.wide || {}).length + Object.keys(photos.tall || {}).length > 0;
  pill.classList.toggle('has', hasPhotos);
  function photoUrl() {
    const set = photos[w / h > 1 ? 'wide' : 'tall'] || {};
    if (state.dusk !== state.duskTo) return null;
    if (state.selected) return state.mode === 'day' ? set['unit-' + state.selected] || null : set['unit-' + state.selected + '-dusk'] || null;
    return set['overview-' + state.mode] || null;
  }
  function setPhoto(url) {
    if (url === photo.url) return;
    photo.url = url;
    if (!url) { photoEl.classList.remove('on'); photo.visible = false; photo.loading = null; return; }
    const img = new Image(); photo.loading = img;
    img.onload = () => { if (photo.loading !== img) return; photoEl.src = url; photoEl.classList.add('on'); photo.visible = true; photo.shownAt = performance.now(); label(); };
    img.onerror = () => { if (photo.loading === img) { photo.url = null; photo.loading = null; } };
    img.src = url;
  }
  function syncPhoto() {
    setPhoto(hasPhotos && photo.on && rig.atPose ? photoUrl() : null);
    label();
  }
  function label() {
    pill.setAttribute('aria-pressed', String(photo.visible));
    pill.lastElementChild.textContent = photo.visible ? 'Real-life view' : 'Live 3D';
    pill.title = photo.visible ? 'Switch to the live 3D model' : 'Show the real-life view';
  }
  pill.addEventListener('click', () => {
    if (photo.visible) { photo.on = false; syncPhoto(); return; }
    photo.on = true;
    rig.goTo(state.selected ? unitPose(byId.get(state.selected)) : overviewPose(), reduce ? 0.01 : 0.7); // re-centre, then the still fades in
  });
  canvas.addEventListener('pointerdown', () => { photo.on = true; });

  // ---- loop ----
  rig.jump(overviewPose());
  applyInsets();
  parts.forEach((p) => p.setDusk(0));
  const clock = new THREE.Clock();
  let t = 0, first = true, insetTick = 0;
  function frame() {
    requestAnimationFrame(frame);
    const raw = clock.getDelta();
    govern(raw);
    const dt = Math.min(raw, 0.1);
    t += dt;
    if (state.dusk !== state.duskTo) {
      const step = reduce ? 1 : dt / 1.4;
      state.dusk = state.duskTo > state.dusk ? Math.min(state.duskTo, state.dusk + step) : Math.max(state.duskTo, state.dusk - step);
      stage.setDusk(state.dusk);
      parts.forEach((p) => p.setDusk(state.dusk));
    }
    if (++insetTick % 12 === 0) applyInsets(); // panels (the phone sheet) can change size without a resize event
    rig.update(dt, w, h);
    if (insetTick % 6 === 0) syncPhoto();
    if (photo.visible && !first && performance.now() - photo.shownAt > 1300) return; // the still covers the canvas: skip the 3D work
    parts.forEach((p) => p.update(t, dt));
    stage.render();
    if (first) { first = false; ui.setReady(); window.__app.ready = true; }
  }
  window.__app = { ready: false, photo, state, units, select, setMode, hover, stage, rig, parts: { building, interiors, street }, ui };
  frame();
}

init().catch((err) => {
  console.error('[brickyard] failed to start:', err);
  const el = document.getElementById('ui');
  if (el && !el.querySelector('.boot-error')) {
    const p = document.createElement('p');
    p.className = 'boot-error';
    p.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;background:#fff;color:#1E2227;padding:12px 16px;border-radius:10px;font:14px sans-serif';
    p.textContent = 'The 3D view could not start on this device. Call ' + BRAND.phone + ' for the current list of homes.';
    el.appendChild(p);
  }
});
