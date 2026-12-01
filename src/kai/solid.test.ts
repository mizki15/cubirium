import { describe, expect, it } from 'vitest';
import { FRAME } from '../world/plots';
import { parseBuilding } from '../build/geoParse';
import { KAI_LIMITS } from './buildShape';
import { deckTops, overlayBuildings, solidOf, solidsCollide } from './solid';
import { groundCols } from './buildShape';

const design = (bones: unknown[]) => {
  const geo = { format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: 'geometry.t' }, bones }] };
  const r = parseBuilding(JSON.stringify(geo), KAI_LIMITS);
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.design;
};
/** 4×4 マス・高さ 3 の壁と、高さ 3〜3.5 にまわりへ 2 マス張り出した屋根 */
const EAVES = design([
  { name: 'wood', pivot: [0, 0, 0], cubes: [{ origin: [-32, 0, -32], size: [64, 48, 64] }] },
  { name: 'soil_c8403c_roof', pivot: [0, 0, 0], cubes: [{ origin: [-64, 48, -64], size: [128, 8, 128] }] },
]);
/** 長さ 9・幅 3 の床（高さ 0〜1）と、両脇の手すり（高さ 1〜2） */
const BRIDGE = design([
  { name: 'wood', pivot: [0, 0, 0], cubes: [{ origin: [-72, 0, -24], size: [144, 16, 48] }] },
  { name: 'wood_rail', pivot: [0, 0, 0], cubes: [{ origin: [-72, 16, -24], size: [144, 16, 8] }, { origin: [-72, 16, 16], size: [144, 16, 8] }] },
]);
const col = (x: number, z: number) => x + z * FRAME;

describe('建物の立体の形', () => {
  it('列ごとに、部品がある高さの範囲を持つ', () => {
    const s = solidOf(EAVES, 150, 150, 0);
    expect(s.get(col(150, 150))).toEqual([[0, 3.5]]); // 壁と屋根はつながる
    expect(s.get(col(153, 150))).toEqual([[3, 3.5]]); // 張り出しだけの列
  });

  it('屋根の張り出しどうしは、同じ高さならぶつかり、高さが違えば重なってよい', () => {
    const a = solidOf(EAVES, 150, 150, 0), b = solidOf(EAVES, 157, 150, 0);
    expect(solidsCollide(a, 20, b, 20)).toBe(true);
    expect(solidsCollide(a, 20, b, 21)).toBe(false);
    expect(solidsCollide(a, 20, solidOf(EAVES, 160, 150, 0), 20)).toBe(false);
  });

  it('橋の床は歩ける高さになり、両脇の手すりは歩けない', () => {
    const tops = deckTops(solidOf(BRIDGE, 150, 150, 0));
    expect(tops.get(col(150, 150))).toBe(1);
    expect(tops.get(col(146, 150))).toBe(1);
    expect(tops.has(col(150, 149))).toBe(false); // 手すり
    expect(tops.has(col(150, 151))).toBe(false);
  });

  it('背の高い家の列は歩けない', () => {
    expect(deckTops(solidOf(EAVES, 150, 150, 0)).size).toBe(0);
  });

  it('生き物の世界に重ねると、橋の床は水の上でも歩け、家の足元は歩けない', () => {
    const heights = new Int16Array(FRAME * FRAME).fill(16), walkable = new Uint8Array(FRAME * FRAME).fill(1);
    heights[col(150, 150)] = 8; walkable[col(150, 150)] = 0; // 川
    const blocked = overlayBuildings(heights, walkable, [
      { solid: solidOf(BRIDGE, 150, 150, 0), base: 16, ground: groundCols(BRIDGE, 150, 150, 0) },
      { solid: solidOf(EAVES, 170, 150, 0), base: 16, ground: groundCols(EAVES, 170, 150, 0) },
    ]);
    expect(heights[col(150, 150)]).toBe(17);
    expect(walkable[col(150, 150)]).toBe(1);
    expect(walkable[col(150, 149)]).toBe(0); // 手すり
    expect(walkable[col(170, 150)]).toBe(0);
    expect(blocked.has(col(170, 150))).toBe(true);
    expect(blocked.has(col(150, 150))).toBe(false);
  });

  it('家のまわり 1 列は歩けない（体が壁にめり込まない）。橋の床の入り口はふさがない', () => {
    const heights = new Int16Array(FRAME * FRAME).fill(16), walkable = new Uint8Array(FRAME * FRAME).fill(1);
    overlayBuildings(heights, walkable, [
      { solid: solidOf(BRIDGE, 150, 150, 0), base: 16, ground: groundCols(BRIDGE, 150, 150, 0) },
      { solid: solidOf(EAVES, 170, 150, 0), base: 16, ground: groundCols(EAVES, 170, 150, 0) },
    ]);
    // 家の壁は x 168〜172。そのとなりの 167 は歩けず、166 は歩ける（屋根の下は高いので通れる）
    expect(walkable[col(167, 150)]).toBe(0);
    expect(walkable[col(167, 147)]).toBe(0); // ななめのとなり
    expect(walkable[col(166, 150)]).toBe(1);
    // 橋：床と、床の端の前の岸は歩ける
    expect(walkable[col(150, 150)]).toBe(1);
    expect(walkable[col(145, 150)]).toBe(1);
  });

  it('地面に着いていなくても、動物の背丈より低い部品の下は歩けない', () => {
    const ARCH = design([
      { name: 'stone', pivot: [0, 0, 0], cubes: [{ origin: [-48, 0, -8], size: [16, 16, 16] }, { origin: [32, 0, -8], size: [16, 16, 16] }, { origin: [-48, 16, -8], size: [96, 32, 16] }] },
    ]);
    const heights = new Int16Array(FRAME * FRAME).fill(16), walkable = new Uint8Array(FRAME * FRAME).fill(1);
    const blocked = overlayBuildings(heights, walkable, [{ solid: solidOf(ARCH, 150, 150, 0), base: 16, ground: groundCols(ARCH, 150, 150, 0) }]);
    expect(walkable[col(150, 150)]).toBe(0);
    expect(blocked.has(col(150, 150))).toBe(true);
  });

  it('台座の上に柱とアーチが乗った門は、アーチの下を通れる。柱のそばは歩けない', () => {
    const GATE = design([
      { name: 'stone_base', pivot: [0, 0, 0], cubes: [{ origin: [-88, 0, -56], size: [176, 4, 112] }] },
      { name: 'stone', pivot: [0, 0, 0], cubes: [
        { origin: [-80, 4, -24], size: [32, 96, 48] }, { origin: [48, 4, -24], size: [32, 96, 48] }, // 柱（x −5〜−3・3〜5）
        { origin: [-80, 64, -24], size: [160, 36, 48] }, // アーチの上（高さ 4〜6.25）
      ] },
    ]);
    const heights = new Int16Array(FRAME * FRAME).fill(16), walkable = new Uint8Array(FRAME * FRAME).fill(1);
    overlayBuildings(heights, walkable, [{ solid: solidOf(GATE, 150, 150, 0), base: 16, ground: groundCols(GATE, 150, 150, 0) }]);
    expect(walkable[col(150, 150)]).toBe(1); // アーチの真下
    expect(walkable[col(149, 150)]).toBe(1);
    expect(heights[col(150, 150)]).toBe(16); // 台座は薄いので、地面の高さで歩く
    expect(walkable[col(146, 150)]).toBe(0); // 柱
    expect(walkable[col(148, 150)]).toBe(0); // 柱のとなり（体がめり込む）
    expect(walkable[col(150, 145)]).toBe(1); // 台座の手前
  });

  it('飛ぶ生き物が見る高さ：壁や柱の列は建物のてっぺん、門の下は地面のまま', () => {
    const heights = new Int16Array(FRAME * FRAME).fill(16), walkable = new Uint8Array(FRAME * FRAME).fill(1);
    const fly = heights.slice();
    overlayBuildings(heights, walkable, [{ solid: solidOf(EAVES, 170, 150, 0), base: 16, ground: groundCols(EAVES, 170, 150, 0) }], fly);
    expect(fly[col(170, 150)]).toBe(20); // 16 + 屋根の上 3.5（切り上げ）
    expect(fly[col(166, 150)]).toBe(16); // 屋根の張り出しの下は高いので、そのまま
    expect(heights[col(170, 150)]).toBe(16); // 歩く高さ・土地の数えは変えない
  });
});

