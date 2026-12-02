import { describe, expect, it } from 'vitest';
import { FRAME } from '../world/plots';
import { lineCols, pathEraseTool, pathTool, widen } from './paths';
import { newGarden, type GardenState } from './state';
import type { WorldData } from '../world/terrain';

const occupiedBy = (g: GardenState) => new Set(g.paths.flatMap((p) => p.cols));

const xz = (c: number) => [c % FRAME, Math.floor(c / FRAME)];

describe('道の線', () => {
  it('lineCols は端の 2 点を含み、すき間なくつながる', () => {
    for (const [a, b] of [[{ x: 150, z: 150 }, { x: 160, z: 153 }], [{ x: 150, z: 150 }, { x: 143, z: 141 }], [{ x: 150, z: 150 }, { x: 150, z: 158 }]]) {
      const cols = lineCols(a, b);
      expect(cols[0]).toBe(a.x + a.z * FRAME);
      expect(cols[cols.length - 1]).toBe(b.x + b.z * FRAME);
      for (let i = 1; i < cols.length; i++) {
        const [x0, z0] = xz(cols[i - 1]), [x1, z1] = xz(cols[i]);
        expect(Math.abs(x1 - x0) + Math.abs(z1 - z0)).toBe(1);
      }
    }
  });

  it('同じ点なら 1 列', () => {
    expect(lineCols({ x: 5, z: 6 }, { x: 5, z: 6 })).toEqual([5 + 6 * FRAME]);
  });

  it('太さ 2・3 の道は、なぞった列を太くする（重ならない）', () => {
    const line = lineCols({ x: 150, z: 150 }, { x: 155, z: 150 });
    expect(widen(line, 1)).toEqual(line);
    const w3 = widen(line, 3);
    expect(w3.length).toBe((line.length + 2) * 3);
    expect(new Set(w3).size).toBe(w3.length);
    expect(w3).toContain(150 + 149 * FRAME);
    expect(w3).toContain(156 + 151 * FRAME);
    expect(widen(line, 2).length).toBe((line.length + 1) * 2);
  });

  it('なぞると 1 本の道に足していき、置けない列は飛ばす', () => {
    const heights = new Int16Array(FRAME * FRAME).fill(16);
    heights[153 + 150 * FRAME] = 8; // 水
    const w = { heights, waterLevel: 10 } as unknown as WorldData;
    const tool = pathTool(occupiedBy);
    const t = { kind: 'path', width: 1, type: 'cobble' } as const;
    let g = newGarden(1, () => 0.9);
    g = tool.place(t, 150, 150, 0, g, w, null, null)!;
    g = tool.place(t, 155, 150, 0, g, w, null, { x: 150, z: 150 })!;
    expect(g.paths).toHaveLength(1);
    expect(g.paths[0].type).toBe('cobble'); // 道の種類（石畳）
    expect(g.paths[0].cols).toHaveLength(5); // 150〜155 の 6 列から、水の 1 列を飛ばす
    expect(tool.place(t, 155, 150, 0, g, w, null, { x: 155, z: 150 })).toBeNull();
    // 新しいなぞりは、別の道
    g = tool.place(t, 150, 160, 0, g, w, null, null)!;
    expect(g.paths).toHaveLength(2);
  });

  it('はがす：なぞった所の道を外し、空になった道は消す', () => {
    const w = { heights: new Int16Array(FRAME * FRAME).fill(16), waterLevel: 10 } as unknown as WorldData;
    const g = { ...newGarden(1, () => 0.9), paths: [{ id: 'a', cols: [150 + 150 * FRAME, 151 + 150 * FRAME, 160 + 150 * FRAME] }, { id: 'b', cols: [150 + 151 * FRAME] }] };
    const t = pathEraseTool();
    const next = t.place({ kind: 'pathErase' }, 150, 150, 0, g, w, null, null)!;
    expect(next.paths.map((p) => p.id)).toEqual(['a']);
    expect(next.paths[0].cols).toEqual([160 + 150 * FRAME]);
    expect(t.place({ kind: 'pathErase' }, 100, 100, 0, next, w, null, null)).toBeNull();
  });
});

