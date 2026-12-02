import { describe, expect, it } from 'vitest';
import { DOUBLE_MS, canDrop, isDouble } from './grab';

const world = () => {
  const N = 8;
  const walkable = new Uint8Array(N * N).fill(1);
  return { size: N, walkable };
};

describe('動物を置ける所', () => {
  it('歩ける列なら置ける', () => {
    expect(canDrop(world(), 3, 4)).toBe(true);
  });
  it('歩けない列（水・建物・木・岩）や箱庭の外には置けない', () => {
    const w = world();
    w.walkable[3 + 4 * 8] = 0;
    expect(canDrop(w, 3, 4)).toBe(false);
    expect(canDrop(w, -1, 0)).toBe(false);
    expect(canDrop(w, 8, 0)).toBe(false);
  });
});

describe('右のダブルクリック', () => {
  it('同じ動物を、短い間に 2 回', () => {
    expect(isDouble({ id: 5, t: 1000 }, { id: 5, t: 1000 + DOUBLE_MS - 1 })).toBe(true);
  });
  it('間があきすぎ・別の動物・1 回目が無い時は違う', () => {
    expect(isDouble({ id: 5, t: 1000 }, { id: 5, t: 1000 + DOUBLE_MS + 1 })).toBe(false);
    expect(isDouble({ id: 5, t: 1000 }, { id: 6, t: 1100 })).toBe(false);
    expect(isDouble(null, { id: 5, t: 1100 })).toBe(false);
  });
});
