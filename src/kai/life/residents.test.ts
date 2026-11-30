import { describe, expect, it } from 'vitest';
import { emptyEnv } from '../../eco/environment';
import type { BuildingCharacter } from '../../build/character';
import type { ResidentState } from '../state';
import { MAX_RESIDENTS, housesToMoveInto, onHouseRemoved, pickMoveIn } from './residents';

const house: BuildingCharacter = { areas: { wood: 30 }, glass: 0, totalArea: 30, footprint: 9, height: 4, volume: 30, nature: 4, light: 0, size: 2 };
const site = { water: false, forest: false, meadow: true, wetland: false, high: false };
const r = (id: number, homeId: string | null, species: ResidentState['species'] = 'rabbit'): ResidentState => ({ id, species, name: `n${id}`, x: 1, z: 1, homeId });

describe('住人の引っ越し', () => {
  it('家ができると、住人の種類を 1 つ選ぶ', () => {
    const sp = pickMoveIn({ character: house, site }, [], { ...emptyEnv(), ground: 100, meadow: 30 }, () => 0.5);
    expect(sp).not.toBeNull();
  });

  it('上限に達した時は null を返し、例外を出さない', () => {
    const full = Array.from({ length: MAX_RESIDENTS }, (_, i) => r(i, null, 'fox'));
    expect(pickMoveIn({ character: house, site }, full, { ...emptyEnv(), ground: 100 }, Math.random)).toBeNull();
  });

  it('同じ種類は 4 匹まで', () => {
    const four = Array.from({ length: 4 }, (_, i) => r(i, null, 'rabbit'));
    for (let i = 0; i < 30; i++) expect(pickMoveIn({ character: house, site }, four, { ...emptyEnv(), ground: 100, meadow: 50 }, Math.random)).not.toBe('rabbit');
  });

  it('家を片付けると住人は空き家へ移り、無ければ家なしになる', () => {
    const rs = [r(1, 'a'), r(2, 'b'), r(3, 'a')];
    const moved = onHouseRemoved('a', rs, ['b', 'c']);
    expect(moved.find((x) => x.id === 1)!.homeId).toBe('c'); // b には住人がいるので、空いている c へ
    expect(moved.find((x) => x.id === 3)!.homeId).toBeNull(); // 空き家が無くなったので家なし
    expect(moved.find((x) => x.id === 2)!.homeId).toBe('b');
  });

  it('引っ越しは家ごとに一度だけ（取り消し・やり直しで同じ家が戻っても、住人がいれば来ない）', () => {
    const done = new Set(['a']);
    expect(housesToMoveInto(['a', 'b', 'c'], [r(1, 'b')], done)).toEqual(['c']);
    expect(done.has('c')).toBe(true);
    expect(housesToMoveInto(['c'], [], done)).toEqual([]);
  });
});
