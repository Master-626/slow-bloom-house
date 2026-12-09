import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ageInDays, clampAge, growthAt, seededRandom } from '../src/flora-grow/growth';
import { createPlantGroup, disposeTree, petalGeometry } from '../src/flora-grow/geometry';
import type { Flower, FlowerForm } from '../src/types';

const words = { en: 'Test flower', 'zh-Hans': '测试花', 'zh-Hant': '測試花', ja: 'テストの花' };
const meaning = { text: words, sourceIds: ['test'] };
const fixture: Flower = { id: 'test-flower', scientific: 'Testus flower', names: words, meanings: { chinese: meaning, japanese: meaning, western: meaning }, tags: [], occasions: ['gratitude'], cautions: [], color: '#d79683', form: 'rose' };

describe('eighteen-day growth', () => {
  it('uses elapsed milliseconds and clamps future and mature gifts', () => {
    const sentAt = Date.UTC(2026, 2, 28, 12);
    expect(ageInDays(sentAt, sentAt + 86_400_000 * 7.5)).toBe(7.5);
    expect(ageInDays(sentAt, sentAt - 1)).toBe(0);
    expect(ageInDays(sentAt, sentAt + 86_400_000 * 999)).toBe(18);
  });

  it('maps sprouts, first leaves, buds and full blooms', () => {
    expect(growthAt(0).stage).toBe('sprout');
    expect(growthAt(3).stage).toBe('leaves');
    expect(growthAt(7).stage).toBe('buds');
    expect(growthAt(7).bud).toBeGreaterThan(0.8);
    expect(growthAt(7).bloom).toBe(0);
    expect(growthAt(18)).toMatchObject({ age: 18, stage: 'bloom', stem: 1, leaves: 1, bud: 1, bloom: 1, progress: 1 });
  });

  it('never withers and all growth factors are bounded and monotonic', () => {
    expect(growthAt(1_000)).toEqual(growthAt(18));
    let last = growthAt(0);
    for (let age = 0; age <= 25; age += 0.1) {
      const next = growthAt(age);
      for (const key of ['stem', 'leaves', 'bud', 'bloom', 'progress'] as const) {
        expect(next[key]).toBeGreaterThanOrEqual(last[key]);
        expect(next[key]).toBeLessThanOrEqual(1);
      }
      last = next;
    }
  });

  it('sanitizes non-finite and negative input', () => {
    for (const value of [NaN, Infinity, -Infinity, -20]) expect(clampAge(value)).toBe(0);
    expect(ageInDays(NaN)).toBe(0);
  });
});

describe('original procedural geometry', () => {
  it('is seeded and repeatable without global randomness', () => {
    const first = seededRandom(186);
    const again = seededRandom(186);
    const other = seededRandom(187);
    const values = Array.from({ length: 20 }, () => first());
    expect(values).toEqual(Array.from({ length: 20 }, () => again()));
    expect(values).not.toEqual(Array.from({ length: 20 }, () => other()));
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
  });

  it('generates indexed surfaces with finite positions and normals', () => {
    const geometry = petalGeometry(0.3, 0.1, 0.2, -0.05);
    expect(geometry.index?.count).toBe(12 * 6 * 6);
    expect(Array.from(geometry.getAttribute('position').array).every(Number.isFinite)).toBe(true);
    expect(Array.from(geometry.getAttribute('normal').array).every(Number.isFinite)).toBe(true);
    geometry.dispose();
  });

  it('constructs every species form and pot style with stable finite bounds', () => {
    const forms: FlowerForm[] = ['rose', 'daisy', 'cup', 'bell', 'star', 'spike'];
    for (const form of forms) {
      for (const pot of ['terracotta', 'celadon', 'chalk'] as const) {
        const options = { seed: 1404, flowers: [{ ...fixture, form }], ageDays: 18, pot };
        const first = createPlantGroup(options);
        const repeat = createPlantGroup(options);
        const box = new THREE.Box3().setFromObject(first);
        const size = box.getSize(new THREE.Vector3());
        expect([size.x, size.y, size.z].every(Number.isFinite)).toBe(true);
        expect(size.y).toBeGreaterThan(2.4);
        expect(size.y).toBeLessThan(4.5);
        expect(new THREE.Box3().setFromObject(repeat).equals(box)).toBe(true);
        disposeTree(first);
        disposeTree(repeat);
      }
    }
  });

  it('makes young plants visibly smaller and changes silhouette with seed', () => {
    const options = { seed: 123, flowers: [fixture, { ...fixture, form: 'daisy' as const }], ageDays: 18, pot: 'celadon' as const };
    const grown = createPlantGroup(options);
    const young = createPlantGroup({ ...options, ageDays: 0 });
    const changed = createPlantGroup({ ...options, seed: 456 });
    const grownBox = new THREE.Box3().setFromObject(grown);
    const youngBox = new THREE.Box3().setFromObject(young);
    expect(youngBox.max.y).toBeLessThan(grownBox.max.y * 0.55);
    expect(new THREE.Box3().setFromObject(changed).equals(grownBox)).toBe(false);
    [grown, young, changed].forEach(disposeTree);
  });

  it('keeps each species planted in the same location as buds and petals appear', () => {
    const flowers = [fixture, { ...fixture, form: 'daisy' as const }, { ...fixture, form: 'cup' as const }, { ...fixture, form: 'spike' as const }];
    const arrangements = [0, 7, 12, 18].map((ageDays) => createPlantGroup({ seed: 77, flowers, ageDays, pot: 'chalk' }));
    const positions = arrangements.map((group) => group.children.slice(1).map((plant) => plant.position.toArray()));
    for (const position of positions) expect(position).toEqual(positions[0]);
    arrangements.forEach(disposeTree);
  });
});
