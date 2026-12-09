import * as THREE from 'three';
import type { Flower, FlowerForm, PotStyle } from '../types';
import { growthAt, seededRandom } from './growth';
import type { GardenOptions } from './types';

const TAU = Math.PI * 2;
const GREEN = '#54705a';
const DARK_GREEN = '#344f40';

function material(color: string, roughness = 0.72): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, side: THREE.DoubleSide });
}

function mesh(geometry: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
  const result = new THREE.Mesh(geometry, mat);
  result.castShadow = true;
  result.receiveShadow = true;
  return result;
}

/** A tapered, softly folded petal. Every coordinate is computed here. */
export function petalGeometry(length: number, width: number, lift: number, cup = 0): THREE.BufferGeometry {
  const along = 12;
  const across = 6;
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= along; row++) {
    const t = row / along;
    const contour = Math.pow(Math.sin(Math.PI * t), 0.67);
    for (let column = 0; column <= across; column++) {
      const s = (column / across) * 2 - 1;
      const x = s * width * contour;
      const y = lift * t + cup * t * t + 0.045 * Math.sin(Math.PI * t) * (1 - s * s) + 0.035 * s * s * contour;
      vertices.push(x, y, length * t);
      if (row < along && column < across) {
        const a = row * (across + 1) + column;
        const b = a + across + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function leafGeometry(length: number, width: number): THREE.BufferGeometry {
  return petalGeometry(length, width, length * 0.23, -length * 0.19);
}

function curvedTube(points: THREE.Vector3[], radius: number, mat: THREE.Material): THREE.Mesh {
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 16, radius, 6, false), mat);
}

function ringPetals(group: THREE.Group, count: number, geometry: THREE.BufferGeometry, mat: THREE.Material, offset: number, radius: number, elevation = 0): void {
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * TAU + offset;
    const petal = mesh(geometry, mat);
    petal.rotation.y = theta;
    petal.position.set(Math.sin(theta) * radius, elevation, Math.cos(theta) * radius);
    group.add(petal);
  }
}

function bloomGeometry(form: FlowerForm, color: string, amount: number, variant: number): THREE.Group {
  const group = new THREE.Group();
  const softColor = new THREE.Color(color);
  const outerMat = material(softColor.clone().lerp(new THREE.Color('#fff4df'), 0.12).getStyle());
  const innerMat = material(softColor.clone().multiplyScalar(0.83).getStyle());
  const pollenMat = material('#c8a250');
  const petalOpen = 0.18 + amount * 0.82;

  if (form === 'rose') {
    for (let ring = 0; ring < 3; ring++) {
      const length = (0.28 - ring * 0.062) * petalOpen;
      const width = (0.16 - ring * 0.028) * (0.48 + amount * 0.52);
      ringPetals(group, 9 - ring * 2, petalGeometry(length, width, 0.11 + ring * 0.02, 0.065 - amount * 0.06), ring === 2 ? innerMat : outerMat, ring * 0.62 + variant, 0.025 + ring * 0.003, ring * 0.065);
    }
    const heart = mesh(new THREE.SphereGeometry(0.052, 10, 7), innerMat);
    heart.position.y = 0.21;
    heart.scale.y = 1.3;
    group.add(heart);
  } else if (form === 'cup') {
    const length = 0.13 + amount * 0.18;
    ringPetals(group, 6, petalGeometry(length, 0.145, 0.32 - amount * 0.13, 0.12), outerMat, variant, 0.025);
    ringPetals(group, 3, petalGeometry(length * 0.78, 0.11, 0.32 - amount * 0.10, 0.08), innerMat, variant + 0.5, 0.01);
    const heart = mesh(new THREE.SphereGeometry(0.065, 10, 7), pollenMat);
    heart.position.y = 0.12;
    group.add(heart);
  } else if (form === 'bell') {
    const profile = [new THREE.Vector2(0.02, 0), new THREE.Vector2(0.12, -0.04), new THREE.Vector2(0.12, -0.18), new THREE.Vector2(0.18 * petalOpen, -0.27)];
    group.add(mesh(new THREE.LatheGeometry(profile, 18), outerMat));
    ringPetals(group, 5, petalGeometry(0.11 * petalOpen, 0.07, -0.03), outerMat, variant, 0.1, -0.25);
    const stamen = mesh(new THREE.SphereGeometry(0.04, 8, 6), pollenMat);
    stamen.position.y = -0.24;
    group.add(stamen);
  } else if (form === 'spike') {
    const spine = mesh(new THREE.CylinderGeometry(0.008, 0.018, 0.55, 6), material(GREEN));
    spine.position.y = 0.2;
    group.add(spine);
    const floretGeometry = petalGeometry(0.115 * petalOpen, 0.055, 0.065, -0.02);
    for (let row = 0; row < 6; row++) {
      const florets = new THREE.Group();
      ringPetals(florets, 4, floretGeometry, row % 2 ? outerMat : innerMat, row * 1.8, 0.008);
      florets.position.y = row * 0.075;
      florets.scale.setScalar(1 - row * 0.08);
      group.add(florets);
    }
  } else {
    const count = form === 'star' ? 6 : 14;
    const length = (form === 'star' ? 0.34 : 0.31) * petalOpen;
    ringPetals(group, count, petalGeometry(length, form === 'star' ? 0.10 : 0.063, 0.03 + (1 - amount) * 0.16, -0.035 * amount), outerMat, variant, 0.025);
    if (form === 'daisy') ringPetals(group, 12, petalGeometry(length * 0.88, 0.052, 0.035, 0.01), innerMat, variant + 0.26, 0.018, -0.012);
    const center = mesh(new THREE.SphereGeometry(form === 'star' ? 0.055 : 0.1, 14, 8), pollenMat);
    center.scale.y = 0.55;
    center.position.y = 0.025;
    group.add(center);
    const dotGeometry = new THREE.SphereGeometry(0.009, 4, 3);
    const dots = new THREE.InstancedMesh(dotGeometry, material('#8a633c'), 21);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < 21; i++) {
      const r = Math.sqrt(i / 21) * (form === 'star' ? 0.04 : 0.078);
      matrix.makeTranslation(Math.cos(i * 2.4) * r, 0.065 - r * 0.2, Math.sin(i * 2.4) * r);
      dots.setMatrixAt(i, matrix);
    }
    group.add(dots);
  }
  return group;
}

function addPlant(flower: Flower, index: number, count: number, random: () => number, age: number): THREE.Group {
  const plant = new THREE.Group();
  const growth = growthAt(age);
  const angle = index * 2.3999632297 + 0.2;
  const radius = count === 1 ? 0 : 0.19 + 0.19 * random();
  plant.position.set(Math.sin(angle) * radius, 1.075, Math.cos(angle) * radius);
  const height = (1.35 + random() * 0.85 + (index % 3) * 0.17) * growth.stem;
  const leanX = (Math.sin(angle) * 0.55 + (random() - 0.5) * 0.24) * growth.stem;
  const leanZ = Math.cos(angle) * 0.52 * growth.stem;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.15, height * 0.34, leanZ * 0.35),
    new THREE.Vector3(leanX * 0.8, height * 0.78, leanZ * 0.75),
    new THREE.Vector3(leanX, height, leanZ),
  ]);
  const stemMat = material(DARK_GREEN);
  plant.add(mesh(new THREE.TubeGeometry(curve, 22, 0.013 + growth.stem * 0.005, 6, false), stemMat));
  const leafMat = material(GREEN);
  const youngLeafMat = material('#7c8b61');
  const leafCount = flower.form === 'spike' ? 8 : 6;
  for (let n = 0; n < leafCount; n++) {
    const t = 0.14 + (n / leafCount) * 0.64;
    const point = curve.getPoint(t);
    const theta = angle + n * 2.65;
    const size = (0.31 + random() * 0.17) * growth.leaves * (1 - t * 0.24);
    const leaf = mesh(leafGeometry(size, flower.form === 'cup' ? size * 0.20 : size * 0.34), n < 2 ? youngLeafMat : leafMat);
    leaf.position.copy(point);
    leaf.rotation.y = theta;
    leaf.rotation.x = -0.36 + random() * 0.28;
    plant.add(leaf);
    const vein = curvedTube([point, point.clone().add(new THREE.Vector3(Math.sin(theta) * size * 0.50, size * 0.05, Math.cos(theta) * size * 0.50)), point.clone().add(new THREE.Vector3(Math.sin(theta) * size * 0.93, size * 0.05, Math.cos(theta) * size * 0.93))], 0.0026, stemMat);
    plant.add(vein);
  }
  const tip = curve.getPoint(1);
  if (growth.bud > 0) {
    const head = new THREE.Group();
    head.position.copy(tip);
    head.rotation.set(0.15 + random() * 0.2, angle, -0.16 + random() * 0.32);
    head.scale.setScalar(growth.bud * (0.85 + random() * 0.30));
    if (growth.bloom < 0.055) {
      const bud = mesh(new THREE.SphereGeometry(0.1, 10, 9), material(flower.color));
      bud.scale.set(0.8, 1.3, 0.8);
      bud.position.y = 0.085;
      head.add(bud);
      ringPetals(head, 5, petalGeometry(0.075, 0.04, 0.13), leafMat, angle, 0.01);
    } else {
      head.add(bloomGeometry(flower.form, flower.color, growth.bloom, random() * TAU));
      const calyx = mesh(new THREE.SphereGeometry(0.065, 8, 6), leafMat);
      calyx.scale.y = 0.6;
      calyx.position.y = -0.025;
      head.add(calyx);
    }
    plant.add(head);
  }
  if (growth.stem < 0.3) {
    for (const side of [-1, 1]) {
      const seedLeaf = mesh(leafGeometry(0.20, 0.085), youngLeafMat);
      seedLeaf.position.copy(tip);
      seedLeaf.rotation.y = angle + (side < 0 ? Math.PI : 0);
      plant.add(seedLeaf);
    }
  }
  return plant;
}

const POT_COLORS: Record<PotStyle, string> = { terracotta: '#b87962', celadon: '#8daba0', chalk: '#d9ccae' };

export function makePot(style: PotStyle): THREE.Group {
  const pot = new THREE.Group();
  const mat = material(POT_COLORS[style], style === 'celadon' ? 0.34 : 0.83);
  const points = [new THREE.Vector2(0.44, 0.03), new THREE.Vector2(0.48, 0.1), new THREE.Vector2(0.52, 0.28), new THREE.Vector2(0.58, 0.72), new THREE.Vector2(0.61, 0.99), new THREE.Vector2(0.64, 1.02), new THREE.Vector2(0.64, 1.08), new THREE.Vector2(0.59, 1.1), new THREE.Vector2(0.56, 1.02)];
  const bodyGeometry = new THREE.LatheGeometry(points, 64);
  const positions = bodyGeometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const y = positions.getY(i);
    const flute = 1 + Math.sin(Math.atan2(z, x) * 28) * 0.012 * Math.sin(Math.max(0, Math.min(1, y)) * Math.PI);
    positions.setXYZ(i, x * flute, y, z * flute);
  }
  bodyGeometry.computeVertexNormals();
  pot.add(mesh(bodyGeometry, mat));
  const soil = mesh(new THREE.CylinderGeometry(0.562, 0.56, 0.06, 40), material('#433e31'));
  soil.position.y = 1.025;
  pot.add(soil);
  const saucer = mesh(new THREE.CylinderGeometry(0.65, 0.61, 0.065, 48), mat);
  saucer.position.y = 0.015;
  pot.add(saucer);
  const rim = mesh(new THREE.TorusGeometry(0.605, 0.018, 7, 48), mat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.07;
  pot.add(rim);
  const stoneGeometry = new THREE.SphereGeometry(0.025, 5, 4);
  const stoneMat = material('#817966');
  const stones = new THREE.InstancedMesh(stoneGeometry, stoneMat, 28);
  const random = seededRandom(218);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 28; i++) {
    const radius = 0.5 * Math.sqrt(random());
    const theta = random() * TAU;
    dummy.position.set(Math.cos(theta) * radius, 1.065, Math.sin(theta) * radius);
    dummy.scale.set(1 + random(), 0.35, 0.75);
    dummy.rotation.y = theta;
    dummy.updateMatrix();
    stones.setMatrixAt(i, dummy.matrix);
  }
  pot.add(stones);
  return pot;
}

/** Construction is deterministic for a given input. The renderer owns disposal. */
export function createPlantGroup(options: GardenOptions): THREE.Group {
  const group = new THREE.Group();
  group.name = 'slow-bloom-arrangement';
  group.add(makePot(options.pot));
  const random = seededRandom(options.seed);
  options.flowers.slice(0, 5).forEach((flower, i) => {
    const plantRandom = seededRandom(Math.floor(random() * 4_294_967_296));
    group.add(addPlant(flower, i, options.flowers.length, plantRandom, options.ageDays));
  });
  return group;
}

export function disposeTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      geometries.add(object.geometry);
      (Array.isArray(object.material) ? object.material : [object.material]).forEach((mat) => materials.add(mat));
      if (object instanceof THREE.InstancedMesh) object.dispose();
    }
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((mat) => mat.dispose());
}
