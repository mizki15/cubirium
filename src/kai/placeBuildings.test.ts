import { describe, expect, it } from 'vitest';
import { FRAME } from '../world/plots';
import type { WorldData } from '../world/terrain';
import { ShelfStore } from './shelfStore';
import { SAMPLE_HUT } from './sampleHut';
import { newGarden, type GardenState } from './state';
import { buildingFit, placeBuilding } from './placeBuildings';
import { footprintOf } from './buildings';

const memStore = (): Storage => {
  const m = new Map<string, string>();
  return { get length() { return m.size; }, clear: () => m.clear(), getItem: (k) => m.get(k) ?? null, key: (i) => [...m.keys()][i] ?? null, removeItem: (k) => void m.delete(k), setItem: (k, v) => void m.set(k, String(v)) };
};
const world = (): WorldData => {
  const heights = new Int16Array(FRAME * FRAME).fill(16), walkable = new Uint8Array(FRAME * FRAME).fill(1);
  return { size: FRAME, height: 64, waterLevel: 10, heights, walkable, voxels: new Uint8Array(0), plots: 0 } as unknown as WorldData;
};

describe('建物を置く時、足元の木と花は消す', () => {
  it('植えた花の上にも置けて、花は消える。生えている木の列は伐採した列になる', () => {
    const shelf = new ShelfStore(memStore());
    const item = shelf.add(SAMPLE_HUT);
    const cols = footprintOf(item.design, 160, 160, 0);
    const c0 = cols[0];
    const g = { ...newGarden(1, () => 0.9), plants: [{ id: 'f', kind: 'flower' as const, x: (c0 % FRAME) + 0.5, z: Math.floor(c0 / FRAME) + 0.5, rot: 0, scale: 1 }] };
    const w = world();
    const tree = cols[1];
    w.walkable[tree] = 0; // 生えている木
    const next = placeBuilding(shelf, g, w, item.id, 160, 160, 0, () => new Set([tree]))!;
    expect(next).not.toBeNull();
    expect(next.buildings).toHaveLength(1);
    expect(next.plants).toHaveLength(0);
    expect(next.cleared).toContain(tree);
    // 木でない歩けない列（岩）があっても置ける
    expect(placeBuilding(shelf, g, w, item.id, 160, 160, 0)).not.toBeNull();
  });
});

describe('置く前の見本の高さ', () => {
  it('置ける所では、置いた時と同じ底の高さ。置けない所では ok が偽で理由つき', () => {
    const shelf = new ShelfStore(memStore());
    const item = shelf.add(SAMPLE_HUT);
    const g = newGarden(1, () => 0.9), w = world();
    const f = buildingFit(shelf, g, w, { designId: item.id, x: 160, z: 160, rot: 0 });
    expect(f.ok).toBe(true);
    const placed = placeBuilding(shelf, g, w, item.id, 160, 160, 0)!;
    expect(f.ground).toBe(placed.buildings[0].ground);
    // 島の外にはみ出す所だけは置けない
    w.heights.fill(0, 0, 170 * FRAME);
    const bad = buildingFit(shelf, g, w, { designId: item.id, x: 160, z: 160, rot: 0 });
    expect(bad.ok).toBe(false);
    expect(bad.reason).toBeTruthy();
  });
});

describe('建物は何があっても置ける', () => {
  it('岩・道・ほかの建物・大きな段差・水の上でも置ける', () => {
    const shelf = new ShelfStore(memStore());
    const item = shelf.add(SAMPLE_HUT);
    const w = world();
    const cols = footprintOf(item.design, 160, 160, 0);
    w.walkable.fill(0); // 岩
    w.heights[cols[0]] = 40; // 大きな段差
    let g: GardenState = { ...newGarden(1, () => 0.9), paths: [{ id: 'p', cols: [cols[1]], type: 'dirt' }] };
    g = placeBuilding(shelf, g, w, item.id, 160, 160, 0)!;
    expect(g).not.toBeNull();
    // 同じ所にもう 1 つ（ほかの建物と重なっても置ける）
    expect(placeBuilding(shelf, g, w, item.id, 160, 160, 0)).not.toBeNull();
    // 足元がすべて水
    for (const c of cols) w.heights[c] = 5;
    const wet = buildingFit(shelf, newGarden(1, () => 0.9), w, { designId: item.id, x: 160, z: 160, rot: 0 });
    expect(wet.ok).toBe(true);
    expect(wet.ground).toBe(w.waterLevel);
  });
});
