import { describe, expect, it } from 'vitest';
import { FRAME } from '../../world/plots';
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
});
