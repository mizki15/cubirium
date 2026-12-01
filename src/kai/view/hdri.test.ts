import { describe, expect, it } from 'vitest';
import { DataUtils } from 'three/webgpu';
import { HDRI_RANGE, decodeRgbm } from './hdri';

describe('部屋の HDRI（WebP 2 枚に詰めたもの）を元の明るさに戻す', () => {
  it('色（ガンマ）×倍率×上限で明るさを戻し、上下を入れ替える（テクスチャは下の行から）', () => {
    // 1×2 の画像：上の行は明るさ 64（倍率 1・色 1）、下の行は暗い（倍率 1/255・色 0.5）
    const rgb = new Uint8ClampedArray([255, 255, 255, 255, 128, 0, 255, 255]);
    const m = new Uint8ClampedArray([255, 255, 255, 255, 1, 1, 1, 255]);
    const out = decodeRgbm(rgb, m, 1, 2);
    const px = (i: number) => [0, 1, 2, 3].map((k) => DataUtils.fromHalfFloat(out[i * 4 + k]));
    // 出力の 1 行目（下）＝入力の下の行
    const dark = px(0), bright = px(1);
    expect(bright[0]).toBeCloseTo(HDRI_RANGE, 0);
    expect(dark[0]).toBeCloseTo((128 / 255) ** 2.2 * (1 / 255) * HDRI_RANGE, 3);
    expect(dark[1]).toBe(0);
    expect(dark[3]).toBe(1);
  });
});
