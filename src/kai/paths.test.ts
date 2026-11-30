import { describe, expect, it } from 'vitest';
import { FRAME } from '../world/plots';
import { lineCols } from './paths';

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
});
