import { describe, expect, it } from 'vitest';
import { FRAME, START_PLOT, plotRect } from '../world/plots';
import type { WorldData } from '../world/terrain';
import { newGarden } from './state';
import { blockTool, levelTool, waterTool } from './level';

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

describe('水場（なぞった所が水になる）', () => {
  it('なぞった所を水面より 1 段低くして水にし、そこの花は消す', () => {
    const w = world();
    const g = { ...newGarden(1, () => 0.9), plants: [{ id: 'f', kind: 'flower' as const, x: CX + 0.5, z: CZ + 0.5, rot: 0, scale: 1 }] };
    const t = waterTool(() => new Set(), () => new Set());
    const next = t.place({ kind: 'water', size: 'm' }, CX, CZ, 0, g, w, { x: CX, z: CZ }, null)!;
    expect(next.levels).toHaveLength(1);
    expect(next.levels[0].h).toBe(w.waterLevel - 1);
    expect(next.levels[0].cols).toContain(col(CX + 2, CZ));
    expect(next.plants).toHaveLength(0);
  });

  it('建物の足元と道の上には水場を作らない', () => {
    const w = world();
    const taken = new Set([col(CX, CZ)]);
    const next = waterTool(() => new Set(), () => taken).place({ kind: 'water', size: 's' }, CX, CZ, 0, newGarden(1, () => 0.9), w, null, null)!;
    expect(next.levels[0].cols).not.toContain(col(CX, CZ));
  });
});

describe('1 ブロックずつ（盛る・掘る）', () => {
  it('その列を 1 段ずつ上げ下げし、なぞりの中では同じ列を 2 度変えない', () => {
    const w = world(), c = col(CX, CZ), h0 = w.heights[c];
    const t = blockTool(() => new Set());
    const up = t.place({ kind: 'block', op: 'up' }, CX, CZ, 0, newGarden(1, () => 0.9), w, { x: CX, z: CZ }, null)!;
    expect(up.levels[up.levels.length - 1]).toMatchObject({ cols: [c], h: h0 + 1 });
    // 同じなぞりで同じ列にもう一度来ても変えない
    expect(t.place({ kind: 'block', op: 'up' }, CX, CZ, 0, up, w, { x: CX, z: CZ }, { x: CX + 1, z: CZ })).toBeNull();
    const down = blockTool(() => new Set()).place({ kind: 'block', op: 'down' }, CX, CZ, 0, newGarden(1, () => 0.9), w, null, null)!;
    expect(down.levels[0]).toMatchObject({ cols: [c], h: h0 - 1 });
  });
});

