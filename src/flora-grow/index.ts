import * as THREE from 'three';
import { createPlantGroup, disposeTree } from './geometry';
import { createFallbackGarden } from './fallback';
import { bindGardenInteraction } from './interaction';
import { isNightHour } from './lighting';
import type { GardenHandle, GardenOptions } from './types';
export type { GardenHandle, GardenOptions } from './types';
export { ageInDays, growthAt, BLOOM_DAY } from './growth';

function environment(): { group: THREE.Group; lampLight: THREE.PointLight; lampGlass: THREE.MeshStandardMaterial; butterfly: THREE.Group } {
  const group = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#ded8c8', roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.135;
  floor.receiveShadow = true;
  group.add(floor);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.68, 0.12, 72), new THREE.MeshStandardMaterial({ color: '#e6dcc5', roughness: 0.9 }));
  plinth.position.y = -0.08;
  plinth.receiveShadow = true;
  group.add(plinth);
  const plinthRim = new THREE.Mesh(new THREE.TorusGeometry(1.61, 0.013, 6, 72), new THREE.MeshStandardMaterial({ color: '#b4a27d', roughness: 0.8 }));
  plinthRim.rotation.x = Math.PI / 2;
  plinthRim.position.y = -0.017;
  group.add(plinthRim);
  const frameMat = new THREE.MeshStandardMaterial({ color: '#9fa58c', transparent: true, opacity: 0.22, roughness: 0.9 });
  const archPoints: THREE.Vector3[] = [];
  archPoints.push(new THREE.Vector3(-1.8, -0.1, -1.6), new THREE.Vector3(-1.8, 2.7, -1.6));
  for (let i = 0; i <= 30; i++) {
    const t = (i / 30) * Math.PI;
    archPoints.push(new THREE.Vector3(-Math.cos(t) * 1.8, 2.7 + Math.sin(t) * 1.8, -1.6));
  }
  archPoints.push(new THREE.Vector3(1.8, -0.1, -1.6));
  const arch = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archPoints, false, 'centripetal'), 88, 0.012, 5, false), frameMat);
  group.add(arch);
  for (const x of [-0.9, 0, 0.9]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 4.2, 4), frameMat);
    bar.position.set(x, 2.0, -1.6);
    group.add(bar);
  }
  for (const y of [0.7, 2.7]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 3.6, 4), frameMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, y, -1.6);
    group.add(bar);
  }
  const brass = new THREE.MeshStandardMaterial({ color: '#9e8054', roughness: 0.55, metalness: 0.3 });
  const lamp = new THREE.Group();
  lamp.position.set(-1.25, 0, -0.35);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.045, 20), brass);
  lamp.add(foot);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.7, 10), brass);
  stalk.position.y = 0.35;
  lamp.add(stalk);
  const lampGlass = new THREE.MeshStandardMaterial({ color: '#f4d8a0', emissive: '#edbb6b', emissiveIntensity: 0, roughness: 0.85 });
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.22, 20, 1, true), lampGlass);
  shade.position.y = 0.78;
  lamp.add(shade);
  const lampLight = new THREE.PointLight('#ffd7a0', 0, 5, 2);
  lampLight.position.y = 0.69;
  lamp.add(lampLight);
  group.add(lamp);
  const butterfly = new THREE.Group();
  const wingGeometry = new THREE.SphereGeometry(0.06, 8, 6);
  const wingMat = new THREE.MeshStandardMaterial({ color: '#e4bc81', side: THREE.DoubleSide, roughness: 0.8 });
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeometry, wingMat);
    wing.scale.set(0.8, 0.12, 1.35);
    wing.position.x = side * 0.04;
    butterfly.add(wing);
  }
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.055, 3, 5), brass);
  body.rotation.x = Math.PI / 2;
  butterfly.add(body);
  group.add(butterfly);
  return { group, lampLight, lampGlass, butterfly };
}

/** No network, textures, downloaded models, or global singletons. */
export function createGarden(host: HTMLElement, initial: GardenOptions): GardenHandle {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: false, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  } catch {
    return createFallbackGarden(host, initial);
  }
  let options = { ...initial, reducedMotion: initial.reducedMotion ?? window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false };
  let disposed = false;
  let width = 600;
  let height = 650;
  let turn = 0;
  let lastFrame = -Infinity;
  let fallback: GardenHandle | null = null;
  const canvas = renderer.domElement;
  canvas.className = 'garden-canvas';
  canvas.setAttribute('role', 'img');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y pinch-zoom;';
  host.append(canvas);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e8e4d6');
  scene.fog = new THREE.Fog('#e8e4d6', 9, 22);
  const camera = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.1, 80);
  camera.position.set(5.2, 5.0, 8.3);
  camera.lookAt(0, 1.85, 0);
  const ambient = new THREE.HemisphereLight('#fff7e5', '#8b9273', 2.2);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight('#ffe5b8', 3.6);
  sun.position.set(-3, 6, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -3;
  sun.shadow.camera.right = 3;
  sun.shadow.camera.top = 5;
  sun.shadow.camera.bottom = -2;
  sun.shadow.normalBias = 0.035;
  sun.shadow.bias = -0.00008;
  sun.shadow.radius = 3;
  scene.add(sun);
  const rim = new THREE.DirectionalLight('#d7e8cf', 1.1);
  rim.position.set(3, 4, -3);
  scene.add(rim);
  const room = environment();
  scene.add(room.group);
  let plant = createPlantGroup(options);
  scene.add(plant);

  function updateLight() {
    const hour = options.hour ?? new Date().getHours();
    const night = isNightHour(hour);
    const evening = hour >= 16 && hour < 19;
    const sky = night ? '#7b8579' : evening ? '#e4d7bd' : '#e8e4d6';
    scene.background = new THREE.Color(sky);
    if (scene.fog instanceof THREE.Fog) scene.fog.color.set(sky);
    sun.intensity = night ? 0.75 : evening ? 2.3 : 3.6;
    ambient.intensity = night ? 1.25 : 2.2;
    sun.color.set(evening ? '#ffcf97' : night ? '#b6c9e1' : '#ffe5b8');
    room.lampLight.intensity = night ? 3.5 : evening ? 1.7 : 0;
    room.lampGlass.emissiveIntensity = night ? 2.5 : evening ? 1.0 : 0;
    room.butterfly.visible = options.ageDays > 4 && !night;
  }

  function frame() {
    const aspect = width / height;
    const vertical = Math.max(4.8, 4.4 / aspect);
    camera.left = -vertical * aspect / 2;
    camera.right = vertical * aspect / 2;
    camera.top = vertical / 2;
    camera.bottom = -vertical / 2;
    camera.updateProjectionMatrix();
  }

  const render = () => {
    if (disposed) return;
    if (fallback) { fallback.render(); return; }
    renderer.render(scene, camera);
  };

  const resize = () => {
    if (disposed || fallback) return;
    const rect = host.getBoundingClientRect();
    width = Math.max(1, rect.width || 600);
    height = Math.max(1, rect.height || 650);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height, false);
    frame();
    render();
  };

  const animate = (time: number) => {
    if (disposed || document.hidden || fallback || time - lastFrame < 32) return;
    lastFrame = time;
    const seconds = options.reducedMotion ? 0 : time / 1000;
    room.butterfly.position.set(Math.sin(seconds * 0.32) * 1.2, 2.3 + Math.sin(seconds * 0.7) * 0.32, Math.cos(seconds * 0.32) * 0.8);
    room.butterfly.rotation.y = -seconds * 0.32;
    room.butterfly.children[0].rotation.z = Math.sin(seconds * 14) * 0.7;
    room.butterfly.children[1].rotation.z = -Math.sin(seconds * 14) * 0.7;
    render();
  };

  const setAnimation = () => {
    renderer.setAnimationLoop(options.reducedMotion || document.hidden || fallback ? null : animate);
    animate(0);
    render();
  };
  const visibility = () => { if (!disposed) setAnimation(); };
  const disposeInteraction = bindGardenInteraction(host, canvas, (radians) => {
    turn += radians;
    plant.rotation.y = turn;
    render();
  });
  const contextLost = (event: Event) => {
    event.preventDefault();
    renderer.setAnimationLoop(null);
    if (!fallback && !disposed) {
      disposeInteraction();
      canvas.style.display = 'none';
      fallback = createFallbackGarden(host, options);
    }
  };
  canvas.addEventListener('webglcontextlost', contextLost);
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(host);
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', visibility);
  updateLight();
  resize();
  setAnimation();

  return {
    get canvas() { return fallback?.canvas ?? canvas; },
    get isFallback() { return fallback !== null; },
    update(next) {
      if (disposed) return;
      const rebuild = next.flowers !== undefined || next.seed !== undefined || next.ageDays !== undefined || next.pot !== undefined;
      options = { ...options, ...next };
      if (fallback) { fallback.update(next); return; }
      if (rebuild) {
        scene.remove(plant);
        disposeTree(plant);
        plant = createPlantGroup(options);
        plant.rotation.y = turn;
        scene.add(plant);
      }
      updateLight();
      setAnimation();
    },
    render,
    capture(captureWidth, captureHeight) {
      if (fallback) return fallback.capture(captureWidth, captureHeight);
      const output = document.createElement('canvas');
      output.width = Math.min(4096, Math.max(1, Math.round(captureWidth)));
      output.height = Math.min(4096, Math.max(1, Math.round(captureHeight)));
      const oldWidth = width;
      const oldHeight = height;
      const oldRatio = renderer.getPixelRatio();
      try {
        width = output.width;
        height = output.height;
        renderer.setPixelRatio(1);
        renderer.setSize(width, height, false);
        frame();
        renderer.render(scene, camera);
        output.getContext('2d')?.drawImage(canvas, 0, 0);
      } finally {
        width = oldWidth;
        height = oldHeight;
        renderer.setPixelRatio(oldRatio);
        renderer.setSize(width, height, false);
        frame();
        render();
      }
      return output;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      renderer.setAnimationLoop(null);
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', visibility);
      disposeInteraction();
      canvas.removeEventListener('webglcontextlost', contextLost);
      fallback?.dispose();
      disposeTree(scene);
      sun.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
