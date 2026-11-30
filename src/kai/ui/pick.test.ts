import { describe, expect, it } from 'vitest';
import { FRAME } from '../../world/plots';
import { rayColumn } from './pick';

describe('画面の点から列を求める', () => {
  const heights = new Int16Array(FRAME * FRAME);
  heights[150 + 150 * FRAME] = 20; // 柱が 1 本
  for (let z = 140; z < 160; z++) for (let x = 140; x < 160; x++) if (!heights[x + z * FRAME]) heights[x + z * FRAME] = 12;

  it('真上から見下ろすと、その真下の列', () => {
    const o = { x: 145.5 - FRAME / 2, y: 100, z: 146.5 - FRAME / 2 };
    expect(rayColumn(o, { x: 0, y: -1, z: 0 }, heights)).toEqual({ x: 145, z: 146 });
  });

  it('斜めに見ると、手前の高い柱に当たる', () => {
    const o = { x: 150.5 - FRAME / 2 - 30, y: 50, z: 150.5 - FRAME / 2 };
    const d = { x: 30, y: -30, z: 0 }; // 45° 下へ
    const n = Math.hypot(d.x, d.y);
    expect(rayColumn(o, { x: d.x / n, y: d.y / n, z: 0 }, heights)).toEqual({ x: 150, z: 150 });
  });

  it('何もない所（空）なら null', () => {
    expect(rayColumn({ x: 0, y: 100, z: 0 }, { x: 0, y: 1, z: 0 }, heights)).toBeNull();
  });
});
