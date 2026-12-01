import { describe, expect, it } from 'vitest';
import { FRAME } from '../world/plots';
import type { WorldData } from '../world/terrain';
import { canPlaceShape, moveShapeChecked, shapeTool } from './placeShapes';
import { newGarden, type GardenState } from './state';
import { footprint } from './terrain/shapes';
import { SAMPLE_HUT } from './sampleHut';
import { footprintOf } from './buildings';

const world = (): WorldData => {
  const heights = new Int16Array(FRAME * FRAME);
  for (let z = 128; z < 192; z++) for (let x = 128; x < 192; x++) heights[x + z * FRAME] = 16;
  return { size: FRAME, height: 64, waterLevel: 10, voxels: new Uint8Array(0), heights, walkable: new Uint8Array(FRAME * FRAME).fill(1), plots: 0 } as unknown as WorldData;
};
const design = (id: string) => (id === SAMPLE_HUT.id ? SAMPLE_HUT : undefined);
const withHouse = (x: number, z: number): GardenState => ({ ...newGarden(1, () => 0.9), buildings: [{ id: 'b', designId: SAMPLE_HUT.id, x, z, rot: 0, placedAt: 0 }] });

describe('地形の形と建物', () => {
  it('池・丘・小川は、建物の足元にかかる所には置けない。森・花畑は置ける', () => {
    const g = withHouse(160, 160), w = world();
    const blocked = new Set(footprintOf(SAMPLE_HUT, 160, 160, 0));
    expect(canPlaceShape({ id: 'p', kind: 'pond', x: 162, z: 160, size: 'm', rot: 0 }, w, blocked)).toBe(false);
    expect(canPlaceShape({ id: 'h', kind: 'hill', x: 140, z: 140, size: 's', rot: 0 }, w, blocked)).toBe(true);
    expect(canPlaceShape({ id: 'f', kind: 'forest', x: 162, z: 160, size: 'm', rot: 0 }, w, blocked)).toBe(true);
    expect(g.buildings.length).toBe(1);
  });

  it('上に家がある形は、家ごと島の外へは動かせない', () => {
    const g: GardenState = { ...withHouse(150, 150), shapes: [{ id: 'h', kind: 'hill', x: 150, z: 150, size: 'm', rot: 0 }] };
    expect(footprint(g.shapes[0]).length).toBeGreaterThan(0);
    expect(moveShapeChecked(g, 'h', 191, 150, world(), design)).toBeNull(); // 家の足元 189〜192 列のうち 192 が島の外（高さ 0）
    const ok = moveShapeChecked(g, 'h', 160, 160, world(), design);
    expect(ok?.buildings[0]).toMatchObject({ x: 160, z: 160 });
  });

  it('形を動かした先で、ほかの建物にかかるなら動かせない', () => {
    const g: GardenState = { ...withHouse(170, 170), shapes: [{ id: 'p', kind: 'pond', x: 140, z: 140, size: 's', rot: 0 }] };
    expect(moveShapeChecked(g, 'p', 168, 170, world(), design)).toBeNull();
    expect(moveShapeChecked(g, 'p', 145, 145, world(), design)).not.toBeNull();
  });
});

describe('地形をなぞって置く', () => {
  it('なぞると、半径くらいの間をあけて続けて置く', () => {
    const t = shapeTool(design), w = world(), tool = { kind: 'shape', shape: 'hill', size: 'm' } as const;
    let g = newGarden(1, () => 0.9);
    g = t.place(tool, 140, 150, 0, g, w, { x: 140, z: 150 }, null)!;
    expect(g.shapes).toHaveLength(1);
    expect(t.place(tool, 143, 150, 0, g, w, { x: 140, z: 150 }, { x: 142, z: 150 })).toBeNull(); // 近すぎる
    g = t.place(tool, 147, 150, 0, g, w, { x: 140, z: 150 }, { x: 146, z: 150 })!;
    expect(g.shapes.map((s) => s.x)).toEqual([140, 147]);
    // 新しいなぞりは、前のなぞりの近くにも置ける
    expect(t.place(tool, 148, 150, 0, g, w, { x: 148, z: 150 }, null)).not.toBeNull();
  });

  it('小川は、なぞった向きにそろえる', () => {
    const t = shapeTool(design), w = world(), tool = { kind: 'shape', shape: 'stream', size: 'm' } as const;
    let g = newGarden(1, () => 0.9);
    g = t.place(tool, 150, 140, 0, g, w, { x: 150, z: 140 }, null)!;
    g = t.place(tool, 150, 148, 0, g, w, { x: 150, z: 140 }, { x: 150, z: 147 })!;
    expect(g.shapes[1].rot % 2).toBe(1); // z の向きになぞった
  });
});

