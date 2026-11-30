import { describe, expect, it } from 'vitest';
import { FRAME } from '../world/plots';
import { buildAnimMs, canPlaceBuilding, cubesShown, footprintOf } from './buildings';
import { SAMPLE_HUT } from './sampleHut';
import { parseBuilding } from '../build/geoParse';

/** 横 4 マス・奥 2 マスの細長い建物 */
const ASYM = (() => {
  const geo = { format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: 'geometry.long' }, bones: [{ name: 'wood', pivot: [0, 0, 0], cubes: [{ origin: [-32, 0, -16], size: [64, 16, 32] }] }] }] };
  const r = parseBuilding(JSON.stringify(geo));
  if (!r.ok) throw new Error('long');
  return r.design;
})();

/** 高さ 16 の平らな世界の一部 */
function ground(h = 16) {
  const heights = new Int16Array(FRAME * FRAME).fill(h);
  return { heights, waterLevel: 10 };
}

describe('建物', () => {
  it('組み上げは最長 8 秒で、時間に応じて下から増える', () => {
    expect(buildAnimMs(10)).toBe(3200);
    expect(buildAnimMs(512)).toBe(8000);
    const n = SAMPLE_HUT.cubes.length, ms = buildAnimMs(n);
    expect(cubesShown(SAMPLE_HUT, 0)).toBe(0);
    expect(cubesShown(SAMPLE_HUT, ms / 2)).toBeGreaterThan(0);
    expect(cubesShown(SAMPLE_HUT, ms / 2)).toBeLessThan(n);
    expect(cubesShown(SAMPLE_HUT, ms)).toBe(n);
    expect(cubesShown(SAMPLE_HUT, ms * 10)).toBe(n);
  });

  it('水の上・段差 3 以上の上には置けない', () => {
    const w = ground();
    const cols = footprintOf(SAMPLE_HUT, 150, 150, 0);
    expect(canPlaceBuilding(w, cols, new Set())).toBe(true);
    const wet = ground(); wet.heights[cols[0]] = 9; // 水面より下
    expect(canPlaceBuilding(wet, cols, new Set())).toBe(false);
    const step = ground(); step.heights[cols[1]] = 19; // 段差 3
    expect(canPlaceBuilding(step, cols, new Set())).toBe(false);
    const ok2 = ground(); ok2.heights[cols[1]] = 18; // 段差 2 までは置ける
    expect(canPlaceBuilding(ok2, cols, new Set())).toBe(true);
    expect(canPlaceBuilding(w, cols, new Set([cols[2]]))).toBe(false); // ほかの物と重なる
  });

  it('回すと足元の列も回る', () => {
    const a = footprintOf(ASYM, 150, 150, 0), b = footprintOf(ASYM, 150, 150, 1);
    const size = (cs: number[]) => { const xs = cs.map((c) => c % FRAME), zs = cs.map((c) => Math.floor(c / FRAME)); return [Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)]; };
    expect(a.length).toBe(b.length);
    expect(size(a)[0]).not.toBe(size(a)[1]);
    expect(size(b)).toEqual([...size(a)].reverse());
  });
});
