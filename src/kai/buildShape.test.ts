import { describe, expect, it } from 'vitest';
import { FRAME } from '../world/plots';
import { parseBuilding } from '../build/geoParse';
import { LIMITS } from '../build/limits';
import { KAI_LIMITS, groundCols, outlineCols } from './buildShape';
import { canPlaceBuilding } from './buildings';
import { kaiPrompt } from './ai/prompt';

/** 4×4 マスの壁と、まわりへ 2 マス張り出した屋根の家 */
const EAVES = (() => {
  const geo = { format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: 'geometry.eaves' }, bones: [
    { name: 'wood', pivot: [0, 0, 0], cubes: [{ origin: [-32, 0, -32], size: [64, 48, 64] }] },
    { name: 'soil_c8403c_roof', pivot: [0, 0, 0], cubes: [{ origin: [-64, 48, -64], size: [128, 8, 128] }] },
  ] }] };
  const r = parseBuilding(JSON.stringify(geo), KAI_LIMITS);
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.design;
})();
const xs = (cs: number[]) => cs.map((c) => c % FRAME);

describe('建物の形（当たり判定）', () => {
  it('地面に着いている部分だけが足元になり、屋根の張り出しは入らない', () => {
    const ground = groundCols(EAVES, 150, 150, 0), outline = outlineCols(EAVES, 150, 150, 0);
    // 原点は列の中心なので、幅 4 の壁は両端が半マスずつかかり 5 列、幅 8 の屋根は 9 列
    expect(ground.length).toBe(25);
    expect(outline.length).toBe(81);
    expect(Math.max(...xs(ground)) - Math.min(...xs(ground))).toBe(4);
  });

  it('屋根の張り出しどうしは重なってよいが、壁の足元どうしは重ならない', () => {
    const heights = new Int16Array(FRAME * FRAME).fill(16);
    const w = { heights, waterLevel: 10 };
    const other = new Set(groundCols(EAVES, 150, 150, 0));
    // となりに 6 マス離して置く：屋根（8 マス）は重なるが、壁（4 マス）は重ならない
    expect(canPlaceBuilding(w, groundCols(EAVES, 156, 150, 0), other)).toBe(true);
    // 3 マス離すと、壁の足元が重なる
    expect(canPlaceBuilding(w, groundCols(EAVES, 153, 150, 0), other)).toBe(false);
  });

  it('改の上限は今の版の 2.5 倍で、今の版では大きすぎる建物も読める', () => {
    expect(KAI_LIMITS.widthUnits).toBe(LIMITS.widthUnits * 2.5);
    expect(KAI_LIMITS.heightUnits).toBe(LIMITS.heightUnits * 2);
    const big = JSON.stringify({ format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: 'geometry.big' }, bones: [{ name: 'stone', pivot: [0, 0, 0], cubes: [{ origin: [-160, 0, -160], size: [320, 64, 320] }] }] }] });
    expect(parseBuilding(big).ok).toBe(false);
    expect(parseBuilding(big, KAI_LIMITS).ok).toBe(true);
  });

  it('AI に頼む文は、改の上限と、大きめに作るようにという頼みを含む', () => {
    const p = kaiPrompt('パン屋');
    expect(p).toContain('パン屋');
    expect(p).toContain(`within ${KAI_LIMITS.widthUnits} units`);
    expect(p).toMatch(/2.?3 times/);
  });
});
