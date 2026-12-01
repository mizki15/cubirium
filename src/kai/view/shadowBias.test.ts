import { describe, expect, it } from 'vitest';
import { lightPush, shadowOffset } from './shadowBias';

describe('影を受ける位置の浮かせ方', () => {
  it('日差しを正面から受ける面は少し、かすめる面ほど大きく浮かせる', () => {
    const texel = 117 / 4096; // トゥーン・高で距離 65 から見た時の、影の地図の 1 画素
    const front = shadowOffset(1, texel), side = shadowOffset(0.1, texel);
    expect(front).toBeGreaterThanOrEqual(0.06); // 今の版と同じくらい
    expect(front).toBeLessThan(0.15);
    expect(side).toBeGreaterThan(0.3); // かすめる面は 1 画素の 10 倍くらい
  });

  it('影の地図が粗いほど大きく、かすめ過ぎても上限で止まる', () => {
    expect(shadowOffset(0.5, 0.1)).toBeGreaterThan(shadowOffset(0.5, 0.03));
    expect(shadowOffset(0.001, 0.03)).toBe(shadowOffset(0.05, 0.03));
  });

  it('かすめる面だけ、太陽の方へずらして、となりの段や飾りの細かい影を出さない', () => {
    expect(lightPush(1)).toBe(0); // 正面から日を受ける面は、ずらさない（影はそのまま）
    expect(lightPush(0.6)).toBe(0);
    expect(lightPush(0.1)).toBeGreaterThanOrEqual(2); // かすめる面は 2 ブロックぶん以上
    expect(lightPush(0.3)).toBeGreaterThan(0);
    expect(lightPush(0.3)).toBeLessThan(lightPush(0.1));
  });
});

