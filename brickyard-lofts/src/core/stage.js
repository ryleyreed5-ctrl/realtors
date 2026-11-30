import * as THREE from 'three';
import { lerp } from './kit.js';

// Shared scene, camera and lighting. One instance, created by main.js and passed to every part through ctx.
const SKY = { day: new THREE.Color('#CFE0EA'), dusk: new THREE.Color('#1F2638') };
const SUN = { day: new THREE.Color('#FFF1DC'), dusk: new THREE.Color('#6F7FB8') };

export function createStage(canvas, quality) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let dpr = Math.min(window.devicePixelRatio || 1, quality.dpr);
  const vw = () => canvas.clientWidth || window.innerWidth;
  const vh = () => canvas.clientHeight || window.innerHeight;
  renderer.setPixelRatio(dpr);
  renderer.setSize(vw(), vh(), false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = SKY.day.clone();
  scene.fog = new THREE.Fog(SKY.day.clone(), 70, 170);

  const camera = new THREE.PerspectiveCamera(40, vw() / vh(), 0.3, 400);

  const hemi = new THREE.HemisphereLight('#FFFFFF', '#8B8478', 0.9);
  const sun = new THREE.DirectionalLight(SUN.day.clone(), 2.4);
  sun.position.set(22, 34, 30);          // from the street side, so the front facade is lit
  sun.target.position.set(0, 5, 2);
  sun.castShadow = quality.shadows;
  sun.shadow.mapSize.set(quality.shadowMap, quality.shadowMap);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  const sc = sun.shadow.camera;
  sc.left = -40; sc.right = 40; sc.top = 34; sc.bottom = -24; sc.near = 1; sc.far = 120;
  const fill = new THREE.DirectionalLight('#BFD3E6', 0.35);
  fill.position.set(-20, 12, 26);
  scene.add(hemi, sun, sun.target, fill);

  // dusk: 0 = day, 1 = dusk. main.js tweens it and tells every part through part.setDusk(k).
  let dusk = 0;
  function setDusk(k) {
    dusk = k;
    scene.background.lerpColors(SKY.day, SKY.dusk, k);
    scene.fog.color.copy(scene.background);
    sun.color.lerpColors(SUN.day, SUN.dusk, k);
    sun.intensity = lerp(2.4, 0.35, k);
    hemi.intensity = lerp(0.9, 0.32, k);
    fill.intensity = lerp(0.35, 0.12, k);
    renderer.toneMappingExposure = lerp(1.05, 1.15, k);
  }

  function resize() {
    const w = vw(), h = vh();
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.8 ? 52 : camera.aspect < 1.2 ? 46 : 40;
    camera.updateProjectionMatrix();
  }
  resize();

  function setDpr(v) { dpr = v; renderer.setPixelRatio(dpr); }

  return { renderer, scene, camera, sun, hemi, fill, setDusk, resize, setDpr, vw, vh, get dusk() { return dusk; }, get dpr() { return dpr; } };
}
