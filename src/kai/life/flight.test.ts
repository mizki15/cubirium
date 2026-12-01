import { describe, expect, it } from 'vitest';
import { FRAME } from '../../world/plots';
import { FLIGHT_REACH, flightClear, pathClear } from './flight';

const col = (x: number, z: number) => x + z * FRAME;
/** 高さ 16 の地面に、(150,150) から 3×3 の建物（飛ぶ高さだけ 26） */
function heights() {
  const ground = new Int16Array(FRAME * FRAME).fill(16), fly = ground.slice();
  for (let z = 149; z <= 151; z++) for (let x = 149; x <= 151; x++) fly[col(x, z)] = 26;
  return { ground, fly };
}

describe('飛ぶ生き物の軌道', () => {
  it('軌道の範囲に建物があれば、そこはすみかにしない（同じ高さで一周できる所だけ）', () => {
    const { ground, fly } = heights();
    expect(flightClear('swallow', col(155, 150), fly, ground)).toBe(false); // 8 の字が建物にかかる
    expect(flightClear('swallow', col(170, 150), fly, ground)).toBe(true);
    expect(flightClear('butterfly', col(157, 150), fly, ground)).toBe(true); // チョウは狭い所を飛ぶ（ツバメには近すぎる所でも）
    expect(flightClear('swallow', col(157, 150), fly, ground)).toBe(false);
    expect(flightClear('butterfly', col(152, 150), fly, ground)).toBe(false);
  });

  it('地面の起伏や橋の床くらいの差は、同じ高さとみなす', () => {
    const { ground, fly } = heights();
    fly[col(170, 152)] = 17;
    expect(flightClear('swallow', col(170, 150), fly, ground)).toBe(true);
  });

  it('飛ぶ道筋（ムササビの滑空）が建物を横切るか', () => {
    const { ground, fly } = heights();
    expect(pathClear(col(140, 150), col(160, 150), fly, ground)).toBe(false);
    expect(pathClear(col(140, 140), col(160, 140), fly, ground)).toBe(true);
  });

  it('決まった高さを飛ぶワシ・地面や木の生き物は、軌道を見ない', () => {
    const { ground, fly } = heights();
    expect(FLIGHT_REACH.eagle).toBeUndefined();
    expect(flightClear('eagle', col(150, 150), fly, ground)).toBe(true);
    expect(flightClear('sparrow', col(150, 150), fly, ground)).toBe(true);
  });
});
