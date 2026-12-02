import { describe, expect, it } from 'vitest';
import { FRAME, START_PLOT, plotRect } from '../../world/plots';
import { plusSpots } from './landPlus';

describe('土地を広げる「＋」の置き場所', () => {
  it('開いた区画のとなりで、まだ開いていない区画の真ん中（場面の座標）に出す', () => {
    const spots = plusSpots(1 << START_PLOT);
    expect(spots).toHaveLength(4); // 上下左右
    const east = spots.find((s) => s.plot === START_PLOT + 1)!;
    const r = plotRect(START_PLOT + 1);
    expect(east.x).toBe((r.x0 + r.x1) / 2 - FRAME / 2);
    expect(east.z).toBe((r.z0 + r.z1) / 2 - FRAME / 2);
  });

  it('区画を開くと、その先に新しい「＋」が出て、開いた所の「＋」は消える', () => {
    const spots = plusSpots((1 << START_PLOT) | (1 << (START_PLOT + 1)));
    expect(spots.some((s) => s.plot === START_PLOT + 1)).toBe(false);
    expect(spots.some((s) => s.plot === START_PLOT + 2)).toBe(true);
  });
});
