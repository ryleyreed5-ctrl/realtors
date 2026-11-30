import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { lerp } from './kit.js';

// Shared scene, camera and lighting. One instance, created by main.js and passed to every part through ctx.
// Realism comes from four things here: a physical sky, image-based lighting baked from that sky,
// soft sun shadows, and (tablet/desktop) screen-space ambient occlusion plus a little bloom.
const FOG = { day: new THREE.Color('#C7D4DE'), dusk: new THREE.Color('#2B3147') };
const SUN = { day: new THREE.Color('#FFF0DA'), dusk: new THREE.Color('#7C8CC6') };
const SUN_DAY = { el: 40, az: 36 };      // degrees: elevation above the horizon, azimuth from +Z toward +X (lights the front facade)
const SUN_DUSK = { el: -3.5, az: 148 };  // just below the horizon, behind and to the right of the building

function sunDir(el, az, out) {
  return out.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - el), THREE.MathUtils.degToRad(az));
}

export function createStage(canvas, quality) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !quality.post, powerPreference: 'high-performance' });
  let dpr = Math.min(window.devicePixelRatio || 1, quality.dpr);
  const vw = () => canvas.clientWidth || window.innerWidth;
  const vh = () => canvas.clientHeight || window.innerHeight;
  renderer.setPixelRatio(dpr);
  renderer.setSize(vw(), vh(), false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.62;
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG.day.clone(), 90, 260);
  const camera = new THREE.PerspectiveCamera(40, vw() / vh(), 0.5, 2000);

  // ---- physical sky (also the visible background) ----
  const skyParams = (sky) => { const u = sky.material.uniforms; u.turbidity.value = 2.2; u.rayleigh.value = 1.9; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82; };
  const sky = new Sky();
  sky.scale.setScalar(1800);
  skyParams(sky);
  scene.add(sky);

  // ---- image-based lighting baked from the same sky, once for day and once for dusk ----
  const pmrem = new THREE.PMREMGenerator(renderer);
  const v = new THREE.Vector3();
  function bakeEnv(s) {
    const es = new THREE.Scene(), esky = new Sky();
    esky.scale.setScalar(1800); skyParams(esky);
    esky.material.uniforms.sunPosition.value.copy(sunDir(Math.max(s.el, 1.5), s.az, v));
    es.add(esky);
    // a neutral ground so light bounces up from below instead of the sky shader's black lower half
    const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 24), new THREE.MeshBasicMaterial({ color: s === SUN_DAY ? '#8D8A84' : '#1D2029' }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -2; es.add(ground);
    const tex = pmrem.fromScene(es, 0, 0.5, 3000).texture;
    esky.material.dispose(); esky.geometry.dispose(); ground.geometry.dispose(); ground.material.dispose();
    return tex;
  }
  const env = { day: bakeEnv(SUN_DAY), dusk: bakeEnv(SUN_DUSK) };
  scene.environment = env.day;
  scene.environmentIntensity = 0.5;

  // ---- direct light ----
  const hemi = new THREE.HemisphereLight('#FFFFFF', '#8B8478', 0.25);
  const sun = new THREE.DirectionalLight(SUN.day.clone(), 3.4);
  sun.target.position.set(0, 5, 2);
  sun.castShadow = quality.shadows;
  sun.shadow.mapSize.set(quality.shadowMap, quality.shadowMap);
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.05; sun.shadow.radius = 3;
  const sc = sun.shadow.camera;
  sc.left = -42; sc.right = 42; sc.top = 36; sc.bottom = -26; sc.near = 1; sc.far = 150;
  const fill = new THREE.DirectionalLight('#BFD3E6', 0.2);
  fill.position.set(-20, 12, 26);
  scene.add(hemi, sun, sun.target, fill);
  const dirDay = sunDir(SUN_DAY.el, SUN_DAY.az, new THREE.Vector3());
  const dirDusk = new THREE.Vector3(-0.25, 0.75, 0.6).normalize();   // at dusk the "sun" light becomes soft cool sky light from the front

  // ---- post-processing (tablet / desktop) ----
  let composer = null, gtao = null, bloom = null, postOn = quality.post;
  if (quality.post) {
    const w = vw(), h = vh();
    const rt = new THREE.WebGLRenderTarget(w * dpr, h * dpr, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    composer.addPass(new RenderPass(scene, camera));
    gtao = new GTAOPass(scene, camera, w, h);
    gtao.blendIntensity = 0.85;
    gtao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.4, thickness: 1.6, scale: 1.2, samples: 12, screenSpaceRadius: false });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    composer.addPass(gtao);
    bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.1, 0.55, 1.15);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  // dusk: 0 = day, 1 = dusk. main.js tweens it and tells every part through part.setDusk(k).
  let dusk = -1;
  function setDusk(k) {
    dusk = k;
    sky.material.uniforms.sunPosition.value.copy(sunDir(lerp(SUN_DAY.el, SUN_DUSK.el, k), lerp(SUN_DAY.az, SUN_DUSK.az, k), v));
    scene.environment = k < 0.5 ? env.day : env.dusk;
    scene.environmentIntensity = k < 0.5 ? lerp(0.5, 0.22, k * 2) : lerp(0.5, 0.9, (k - 0.5) * 2);
    scene.fog.color.lerpColors(FOG.day, FOG.dusk, k);
    sun.color.lerpColors(SUN.day, SUN.dusk, k);
    sun.intensity = lerp(3.4, 0.3, k);
    sun.position.copy(v.copy(dirDay).lerp(dirDusk, k).normalize().multiplyScalar(70)).add(sun.target.position);
    hemi.intensity = lerp(0.25, 0.16, k);
    fill.intensity = lerp(0.2, 0.08, k);
    renderer.toneMappingExposure = lerp(0.62, 0.9, k);
    if (bloom) bloom.strength = lerp(0.1, 0.5, k);
  }
  setDusk(0);

  function resize() {
    const w = vw(), h = vh();
    renderer.setSize(w, h, false);
    if (composer) composer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.8 ? 52 : camera.aspect < 1.2 ? 46 : 40;
    camera.updateProjectionMatrix();
  }
  resize();

  function setDpr(val) { dpr = val; renderer.setPixelRatio(dpr); if (composer) composer.setPixelRatio(dpr); }
  function setPost(on) { postOn = on && !!composer; }
  function render() { if (composer && postOn) composer.render(); else renderer.render(scene, camera); }

  return { renderer, scene, camera, sun, hemi, fill, sky, setDusk, resize, setDpr, setPost, render, vw, vh, get dusk() { return dusk; }, get dpr() { return dpr; }, get post() { return postOn; } };
}
