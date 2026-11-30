import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { COLORS, HDRI_URL } from '../config.js';

// Renderer, scene, image-based lighting, sun light and the bloom pipeline.
export function createStage(canvas, q) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }) // AA comes from the MSAA render target below;
  let dpr = Math.min(window.devicePixelRatio || 1, q.dpr);
  const vw = () => canvas.clientWidth || window.innerWidth, vh = () => canvas.clientHeight || window.innerHeight;
  renderer.setPixelRatio(dpr);
  renderer.setSize(vw(), vh(), false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping; // keeps the soft-white background true to the token
  renderer.shadowMap.enabled = q.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.soft);
  scene.fog = new THREE.Fog(COLORS.soft, 45, 115);

  const camera = new THREE.PerspectiveCamera(42, vw() / vh(), 0.1, 300);

  // Image-based lighting. Generated studio environment by default, real HDRI when HDRI_URL is set.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  if (HDRI_URL) {
    new RGBELoader().load(HDRI_URL, (tex) => {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = pmrem.fromEquirectangular(tex).texture;
      tex.dispose();
    });
  }

  const sun = new THREE.DirectionalLight(0xfff4e0, 1.0);
  sun.castShadow = q.shadows;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const sc = sun.shadow.camera;
  sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 70;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd2d9, 0.18));

  // Post: render -> subtle bloom -> output (sRGB).
  const size = new THREE.Vector2(vw(), vh());
  const rt = new THREE.WebGLRenderTarget(size.x * dpr, size.y * dpr, { type: THREE.HalfFloatType, samples: q.msaa });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(dpr);
  composer.setSize(size.x, size.y);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(size.clone().multiplyScalar(q.bloomScale), 0.22, 0.6, 1.0);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const sunOffset = new THREE.Vector3(9, 16, 8);
  function followSun(target) {
    sun.target.position.copy(target);
    sun.position.copy(target).add(sunOffset);
  }

  function resize() {
    const w = vw(), h = vh();
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.8 ? 58 : camera.aspect < 1.2 ? 50 : 42;
    camera.updateProjectionMatrix();
  }
  resize();

  // Used by the adaptive-quality governor in main.js.
  function setDpr(v) {
    dpr = v;
    renderer.setPixelRatio(dpr);
    composer.setPixelRatio(dpr);
  }

  return { renderer, scene, camera, composer, bloom, sun, followSun, resize, setDpr, get dpr() { return dpr; }, vw, vh };
}
