import { describe, expect, it } from 'vitest';
import { FRAME, START_PLOT, plotRect } from '../world/plots';
import type { WorldData } from '../world/terrain';
import { newGarden } from './state';
import { levelTool } from './level';

const R = plotRect(START_PLOT);
const CX = R.x0 + 32, CZ = R.z0 + 32;
const col = (x: number, z: number) => x + z * FRAME;

function world(): WorldData {
  const heights = new Int16Array(FRAME * FRAME);
  for (let z = R.z0; z < R.z1; z++) for (let x = R.x0; x < R.x1; x++) heights[col(x, z)] = 16 + ((x + z) % 3);
  return { heights, waterLevel: 12 } as unknown as WorldData;
}
const tool = { kind: 'level' } as const;

describe('整地', () => {
  it('なぞり始めの列の高さに、ブラシの範囲をそろえる', () => {
    const w = world(), g = newGarden(1, () => 0.9);
    const next = levelTool().place(tool, CX, CZ, 0, g, w, { x: CX, z: CZ })!;
    expect(next.levels).toHaveLength(1);
    expect(next.levels[0].h).toBe(w.heights[col(CX, CZ)]);
    expect(next.levels[0].cols).toContain(col(CX + 1, CZ));
  });

  it('同じ高さのなぞりは 1 つにまとめ、増えない時は何もしない', () => {
    const w = world(), g = newGarden(1, () => 0.9), t = levelTool(), start = { x: CX, z: CZ };
    const a = t.place(tool, CX, CZ, 0, g, w, start)!;
    const b = t.place(tool, CX + 3, CZ, 0, a, w, start)!;
    expect(b.levels).toHaveLength(1);
    expect(b.levels[0].cols.length).toBeGreaterThan(a.levels[0].cols.length);
    expect(t.place(tool, CX + 3, CZ, 0, b, w, start)).toBeNull();
  });

  it('水の中から始めると、水面の高さにそろえる（埋め立て）', () => {
    const w = world();
    w.heights[col(CX, CZ)] = 9;
    const next = levelTool().place(tool, CX, CZ, 0, newGarden(1, () => 0.9), w, { x: CX, z: CZ })!;
    expect(next.levels[0].h).toBe(12);
  });
});
