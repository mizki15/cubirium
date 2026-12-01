import { describe, expect, it } from 'vitest';
import { FRAME, PLOTS_PER_SIDE, START_PLOT, plotRect } from '../../world/plots';
import { buildGarden } from './build';
import type { PlacedShape } from './shapes';

const col = (x: number, z: number) => Math.floor(x) + Math.floor(z) * FRAME;

describe('地形を作り直す', () => {
  it('池の範囲にあった生成の木は消える', () => {
    const base = buildGarden({ seed: 7, shapes: [] });
    const t = base.trees[Math.floor(base.trees.length / 2)];
    expect(t).toBeDefined();
    const pond: PlacedShape = { id: 'p', kind: 'pond', x: Math.floor(t.x), z: Math.floor(t.z), size: 'm', rot: 0 };
    const g = buildGarden({ seed: 7, shapes: [pond] });
    expect(g.trees.some((u) => col(u.x, u.z) === col(t.x, t.z))).toBe(false);
    expect(g.chunks.length).toBeGreaterThan(0);
  });

  it('形を変えずに作り直すと、同じ地形になる', () => {
    const shapes: PlacedShape[] = [{ id: 'h', kind: 'hill', x: 160, z: 160, size: 'l', rot: 0 }];
    const a = buildGarden({ seed: 3, shapes }), b = buildGarden({ seed: 3, shapes });
    expect(Array.from(a.world.heights)).toEqual(Array.from(b.world.heights));
    expect(a.trees).toEqual(b.trees);
  });

  it('木のある列は歩けない', () => {
    const g = buildGarden({ seed: 7, shapes: [] });
    for (const t of g.trees) expect(g.world.walkable[col(t.x, t.z)]).toBe(0);
  });

  it('ならした列は同じ高さになり、歩ける。陸だけの指定なら水の列は変えない', () => {
    const base = buildGarden({ seed: 7, shapes: [] });
    const land: number[] = [];
    for (let x = 150; x < 156; x++) land.push(col(x, 150));
    const g = buildGarden({ seed: 7, shapes: [], flats: [{ cols: land, h: 20 }] });
    for (const c of land) { expect(g.world.heights[c]).toBe(20); expect(g.world.walkable[c]).toBe(1); }
    // 池の芯（水の列）は、陸だけの指定ではならさない
    const pond: PlacedShape = { id: 'p', kind: 'pond', x: 160, z: 160, size: 'm', rot: 0 };
    const wet = buildGarden({ seed: 7, shapes: [pond] });
    const center = col(160, 160);
    expect(wet.world.heights[center]).toBeLessThan(wet.world.waterLevel);
    const g2 = buildGarden({ seed: 7, shapes: [pond], flats: [{ cols: [center], h: 20, landOnly: true }] });
    expect(g2.world.heights[center]).toBe(wet.world.heights[center]);
    expect(base.world.heights[land[0]]).not.toBe(undefined);
  });

  it('区画を開くと、その区画にも地面ができる', () => {
    const east = START_PLOT + 1, r = plotRect(east);
    const c = col(r.x0 + 32, r.z0 + 32);
    expect(buildGarden({ seed: 7, shapes: [] }).world.heights[c]).toBe(0);
    const g = buildGarden({ seed: 7, shapes: [], plots: (1 << START_PLOT) | (1 << east) });
    expect(g.world.heights[c]).toBeGreaterThan(0);
    expect(g.chunks.length).toBe(2);
    expect(PLOTS_PER_SIDE).toBe(5);
  });

  it('伐採した列には、生成の木と花も形の木も生えない', () => {
    const forest: PlacedShape = { id: 'f', kind: 'forest', x: 160, z: 160, size: 'l', rot: 0 };
    const g = buildGarden({ seed: 7, shapes: [forest] });
    const t = g.trees[0], f = g.flowers[0];
    const cleared = [col(t.x, t.z), col(f.x, f.z)];
    const h = buildGarden({ seed: 7, shapes: [forest], cleared });
    expect(h.trees.some((u) => col(u.x, u.z) === cleared[0])).toBe(false);
    expect(h.flowers.some((u) => col(u.x, u.z) === cleared[1])).toBe(false);
    expect(h.world.walkable[cleared[0]]).toBe(1);
  });

  it('島は空島ではなく、区画いっぱいの直方体（どの列も地面から高さ 0 まで詰まっている）', () => {
    const g = buildGarden({ seed: 7, shapes: [] });
    const r = plotRect(START_PLOT), NN = FRAME * FRAME;
    for (let z = r.z0; z < r.z1; z++) for (let x = r.x0; x < r.x1; x++) {
      const c = col(x, z);
      expect(g.world.heights[c]).toBeGreaterThan(0);
      expect(g.world.voxels[c]).not.toBe(0); // いちばん下（高さ 0）も詰まっている
      expect(g.world.voxels[c + NN * Math.floor(g.world.heights[c] / 2)]).not.toBe(0);
    }
  });
});

