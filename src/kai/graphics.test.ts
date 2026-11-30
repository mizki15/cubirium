import { describe, expect, it } from 'vitest';
import { GRAPHICS, GRAPHICS_NAMES, defaultGraphics, loadGraphics, type GraphicsId } from './graphics';

describe('グラフィックの設定', () => {
  it('リアル高・中・低とトゥーン高・低の 5 つで、今の版の画質と描き方を引き継ぐ', () => {
    expect(Object.keys(GRAPHICS)).toEqual(['realHigh', 'realMid', 'realLow', 'toonHigh', 'toonLow']);
    expect(GRAPHICS_NAMES.realHigh).toBe('リアル：高');
    expect(GRAPHICS.realHigh).toMatchObject({ toon: false, toonLite: false, ao: true, dof: true, bloom: true, shadow: 4096, lite: false, maxPixelRatio: 2 });
    expect(GRAPHICS.realMid).toMatchObject({ toon: false, shadow: 2048, maxPixelRatio: 1.25 });
    expect(GRAPHICS.realLow).toMatchObject({ toon: false, ao: false, dof: false, bloom: false, shadow: 1024, lite: true, maxPixelRatio: 1 });
    expect(GRAPHICS.toonHigh).toMatchObject({ toon: true, toonLite: false, ao: false, dof: false, bloom: false, sceneScale: 1 });
    expect(GRAPHICS.toonLow).toMatchObject({ toon: true, toonLite: true, shadow: 1024, sceneScale: 0.75 });
  });

  it('保存した設定を読み、知らない値なら端末に合わせた初期値', () => {
    const st = (v: string | null) => ({ getItem: () => v }) as unknown as Storage;
    expect(loadGraphics(st('toonLow'), false)).toBe('toonLow');
    expect(loadGraphics(st('ultra'), false)).toBe('realHigh');
    expect(loadGraphics(st(null), true)).toBe<GraphicsId>('realMid');
    expect(defaultGraphics(false)).toBe('realHigh');
  });
});
