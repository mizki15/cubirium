import { describe, expect, it } from 'vitest';
import { buildingDoneFx, gardenFx } from './gardenFx';
import { newGarden, type GardenState } from './state';
import { FRAME, PLOT } from '../world/plots';

const base = () => newGarden(1, () => 0.5);
const deps = { top: () => 3, buildingCols: () => [10 + 20 * FRAME, 11 + 20 * FRAME] };
const ids = (a: GardenState, b: GardenState) => gardenFx(a, b, deps).map((e) => e.id);

describe('箱庭の変化から出すエフェクト', () => {
  it('建物を置くと、建て始めの土ぼこり（足元の真ん中）。完成の紙吹雪はまだ出さない', () => {
    const a = base();
    const b = { ...a, buildings: [{ id: 'b', designId: 'd', x: 10, z: 20, rot: 0, placedAt: 0 }] };
    const fx = gardenFx(a, b, deps);
    expect(fx.map((e) => e.id)).toEqual(['B10']);
    expect(fx[0]).toMatchObject({ x: 11, y: 3, z: 20.5 });
  });
  it('組み上がった時に、完成の紙吹雪（足元の真ん中）', () => {
    expect(buildingDoneFx({ id: 'b', designId: 'd', x: 10, z: 20, rot: 0, placedAt: 0 }, deps)).toMatchObject({ id: 'B12', x: 11, y: 3, z: 20.5 });
  });
  it('建物を片付けると、ほこり', () => {
    const a = { ...base(), buildings: [{ id: 'b', designId: 'd', x: 10, z: 20, rot: 0, placedAt: 0 }] };
    expect(ids(a, { ...a, buildings: [] })).toEqual(['B13']);
  });
  it('建物を動かすと、置いた所にほこり', () => {
    const a = { ...base(), buildings: [{ id: 'b', designId: 'd', x: 10, z: 20, rot: 0, placedAt: 0 }] };
    expect(ids(a, { ...a, buildings: [{ ...a.buildings[0], x: 30 }] })).toEqual(['B07']);
  });
  it('伐採すると、木を切るエフェクト（多くても 8 か所）', () => {
    const a = base();
    const b = { ...a, cleared: Array.from({ length: 20 }, (_, i) => i + 100 * FRAME) };
    const fx = ids(a, b);
    expect(fx.length).toBe(8);
    expect(new Set(fx)).toEqual(new Set(['A05']));
  });
  it('植えた木を消すと木を切る、花なら花を摘む', () => {
    const a = { ...base(), plants: [{ id: 't', kind: 'broadleaf' as const, x: 5, z: 5, rot: 0, scale: 1 }, { id: 'f', kind: 'flower' as const, x: 6, z: 6, rot: 0, scale: 1 }] };
    expect(ids(a, { ...a, plants: [] })).toEqual(['A05', 'A06']);
  });
  it('道を敷く・はがす・整地・区画を開く', () => {
    const a = base();
    expect(ids(a, { ...a, paths: [{ id: 'p', cols: [1, 2] }] })).toEqual(['B08a', 'B08a']);
    const withPath = { ...a, paths: [{ id: 'p', cols: [1] }] };
    expect(ids(withPath, { ...withPath, paths: [] })).toEqual(['B09']);
    expect(ids(a, { ...a, levels: [{ id: 'l', cols: [5], h: 4 }] })).toEqual(['B06']);
    const f = gardenFx(a, { ...a, plots: a.plots | 1 }, deps);
    expect(f.map((e) => e.id)).toEqual(['B14']);
    expect(f[0]).toMatchObject({ x: PLOT / 2, z: PLOT / 2, n: PLOT });
  });
  it('時刻だけの変化では何も出さない', () => {
    const a = base();
    expect(ids(a, { ...a, time: { ...a.time, hour: 3 } })).toEqual([]);
  });
});

import { fxScaleFor, scaleBurst } from './gardenFx';
describe('粒の大きさを、カメラの遠さに合わせる', () => {
  it('遠いほど大きく（1〜5 倍）', () => {
    expect(fxScaleFor(10)).toBe(1);
    expect(fxScaleFor(50)).toBe(2);
    expect(fxScaleFor(1000)).toBe(5);
  });
  it('大きさ・ばらつき・速さ・重さを同じ倍率に', () => {
    const b = scaleBurst({ sprite: 'dust1', at: { x: 1, y: 2, z: 3 }, count: 4, size: [0.1, 0.2], jitter: 0.5, speed: [1, 2], gravity: 4, rise: 0.5 }, 2);
    expect(b).toMatchObject({ size: [0.2, 0.4], jitter: 1, speed: [2, 4], gravity: 8, rise: 1, count: 4, at: { x: 1, y: 2, z: 3 } });
  });
});
