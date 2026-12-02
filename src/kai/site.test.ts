import { describe, expect, it } from 'vitest';
import { FRAME } from '../world/plots';
import { parseBuilding } from '../build/geoParse';
import { KAI_LIMITS } from './buildShape';
import { SITE_HEIGHT, components, ellipseCells, heightFromDrag, rectCells, siteFit, siteInfo, sitePrompt } from './site';
import { kaiPrompt } from './ai/prompt';

const col = (x: number, z: number) => x + z * FRAME;
const world = () => {
  const heights = new Int16Array(FRAME * FRAME).fill(16);
  return { heights, waterLevel: 10 };
};
const design = (cubes: { origin: number[]; size: number[] }[]) => {
  const geo = { format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: 'geometry.t' }, bones: [{ name: 'wood', pivot: [0, 0, 0], cubes }] }] };
  const r = parseBuilding(JSON.stringify(geo), KAI_LIMITS);
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.design;
};

describe('選ぶ形', () => {
  it('長方形は角から角まで、楕円は中に収まる列', () => {
    expect(rectCells({ x: 10, z: 10 }, { x: 12, z: 11 })).toHaveLength(6);
    const e = ellipseCells({ x: 10, z: 10 }, { x: 16, z: 14 });
    expect(e).toContain(col(13, 12)); // 真ん中
    expect(e).not.toContain(col(10, 10)); // 角は入らない
    expect(e.length).toBeLessThan(7 * 5);
  });

  it('つながった領域ごとに分ける（足場の数）', () => {
    const cells = [...rectCells({ x: 0, z: 0 }, { x: 2, z: 2 }), ...rectCells({ x: 10, z: 0 }, { x: 12, z: 2 })];
    expect(components(cells)).toHaveLength(2);
  });
});

describe('選んだ場所の情報と、AI に渡す文', () => {
  // 川をはさんだ 2 つの足場（橋）
  const w = world();
  for (let z = 100; z < 104; z++) for (let x = 104; x < 108; x++) w.heights[col(x, z)] = 8; // 川（水面より下）
  const cells = [...rectCells({ x: 100, z: 100 }, { x: 103, z: 103 }), ...rectCells({ x: 108, z: 100 }, { x: 111, z: 103 })];
  const site = { cells, height: 4 };

  it('地図：足を着けてよい所は #、水は ~、選んでいない所は .', () => {
    const info = siteInfo(site, w);
    expect(info.w).toBe(12);
    expect(info.d).toBe(4);
    expect(info.map[0]).toBe('####~~~~####');
    expect(info.footings).toBe(2);
  });

  it('文に、地図・大きさ・足場の数・高さ・単位の範囲が入る', () => {
    const t = sitePrompt(site, w);
    expect(t).toContain('####~~~~####');
    expect(t).toContain('12 blocks');
    expect(t).toContain('2 separate footings');
    expect(t).toContain('4 blocks');
    expect(t).toContain('x from -88 to 104 units');
    expect(t).toContain('z from -40 to 24 units');
  });

  it('AI に頼む文に場所の説明が入り、「大きめに」の目安は外れる', () => {
    const t = kaiPrompt('石の橋', sitePrompt(site, w));
    expect(t).toContain('## Building site');
    expect(t).toContain('####~~~~####');
    expect(t).not.toContain('2-3 times');
    expect(kaiPrompt('石の橋')).toContain('2-3 times');
  });

  it('AI に頼む文には、ありがちなミス（ちらつく重なり・左右の裏返し・屋根の向きなど）を避ける決まりが入る', () => {
    const t = kaiPrompt('赤い屋根の家');
    for (const k of ['No z-fighting', 'No mirroring mistakes', 'Roof direction', 'Roof rotation signs', 'Nothing floats', 'Base or plinth only when needed', 'Checklist before you output']) expect(t).toContain(k);
  });

  it('できた建物が場所に合うか：足が # の上だけ、外形が地図の中、高さが上限まで', () => {
    // 原点は真ん中の列 (106, 102)。両岸に柱を立て、川の上は床だけ（地面に着かない）
    const ok = design([
      // 建物の座標の x は場面の x と向きが反対（正面から見て +X が右）。地図の x は -88〜104、z は -40〜24
      { origin: [40, 0, -40], size: [64, 32, 64] }, // 場面の列 100〜103 の柱
      { origin: [-88, 0, -40], size: [64, 32, 64] }, // 場面の列 108〜111 の柱
      { origin: [-88, 32, -40], size: [192, 16, 64] }, // 上の床
    ]);
    expect(siteFit(ok, site)).toMatchObject({ ok: true, footOutside: 0 });
    // 川の中に足を着けた（列 104〜107 の地面）
    const bad = design([{ origin: [-88, 0, -40], size: [192, 16, 64] }]);
    expect(siteFit(bad, site).ok).toBe(false);
    expect(siteFit(bad, site).footOutside).toBeGreaterThan(0);
    // 高すぎる
    const tall = design([{ origin: [40, 0, -40], size: [64, 160, 64] }]);
    expect(siteFit(tall, site).tooTall).toBe(true);
  });
});

describe('高さを上下のドラッグで決める', () => {
  it('上へ動かすと高く、下へ動かすと低く。上限と下限で止まる', () => {
    expect(heightFromDrag(6, -50)).toBeGreaterThan(6);
    expect(heightFromDrag(6, 50)).toBeLessThan(6);
    expect(heightFromDrag(6, 100000)).toBe(SITE_HEIGHT.min);
    expect(heightFromDrag(6, -100000)).toBe(SITE_HEIGHT.max);
    expect(Number.isInteger(heightFromDrag(6, -33))).toBe(true);
  });
});

