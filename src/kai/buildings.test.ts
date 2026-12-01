import { describe, expect, it } from 'vitest';
import { FRAME } from '../world/plots';
import { buildAnimMs, cubesShown, footprintOf, planGround } from './buildings';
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

  it('多少の段差は、足元をならして置ける（ならす高さは足元の真ん中くらい）', () => {
    const cols = footprintOf(SAMPLE_HUT, 150, 150, 0);
    expect(planGround(ground(), cols, new Set())).toMatchObject({ ok: true, ground: 16 });
    const step = ground(); step.heights[cols[1]] = 20; // 段差 4 まではならす
    expect(planGround(step, cols, new Set())).toMatchObject({ ok: true, ground: 16 });
    const high = ground(); high.heights[cols[1]] = 21; // 段差 5 は置けない
    expect(planGround(high, cols, new Set()).ok).toBe(false);
    const hill = ground(); for (const c of cols.slice(0, Math.ceil(cols.length * 0.6))) hill.heights[c] = 18;
    expect(planGround(hill, cols, new Set()).ground).toBe(18);
    expect(planGround(ground(), cols, new Set([cols[2]])).ok).toBe(false); // ほかの物と重なる
  });

  it('陸に足が着いていれば、水の上に架けられる。全部が水の上には置けない', () => {
    const cols = footprintOf(ASYM, 150, 150, 0);
    const xs = cols.map((c) => c % FRAME), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    const river = ground(); for (const c of cols) if (Math.abs((c % FRAME) - mid) < 1) river.heights[c] = 8;
    const p = planGround(river, cols, new Set());
    expect(p).toMatchObject({ ok: true, ground: 16 });
    expect(p.water.length).toBeGreaterThan(0);
    expect(p.land.length + p.water.length).toBe(cols.length);
    const sea = ground(9);
    expect(planGround(sea, cols, new Set()).ok).toBe(false);
  });

  it('回すと足元の列も回る', () => {
    const a = footprintOf(ASYM, 150, 150, 0), b = footprintOf(ASYM, 150, 150, 1);
    const size = (cs: number[]) => { const xs = cs.map((c) => c % FRAME), zs = cs.map((c) => Math.floor(c / FRAME)); return [Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)]; };
    expect(a.length).toBe(b.length);
    expect(size(a)[0]).not.toBe(size(a)[1]);
    expect(size(b)).toEqual([...size(a)].reverse());
  });

  it('置けない時は、理由がわかる', () => {
    const cols = footprintOf(SAMPLE_HUT, 150, 150, 0);
    expect(planGround(ground(), cols, new Set()).reason).toBeUndefined();
    const high = ground(); high.heights[cols[1]] = 22;
    expect(planGround(high, cols, new Set())).toMatchObject({ reason: 'steep', step: 6 });
    expect(planGround(ground(9), cols, new Set()).reason).toBe('water');
    expect(planGround(ground(), cols, new Set([cols[0]])).reason).toBe('taken');
    const sky = ground(); sky.heights[cols[0]] = 0;
    expect(planGround(sky, cols, new Set()).reason).toBe('outside');
  });
});

