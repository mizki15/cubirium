import { describe, expect, it } from 'vitest';
import { isMouseWheel, wheelZoomFactor, zoomAbout } from './cameraInput';

describe('ホイールとトラックパッドの見分け', () => {
  it('マウスのホイール：行単位か、縦だけの大きな整数の量', () => {
    expect(isMouseWheel({ deltaMode: 1, deltaX: 0, deltaY: 3 })).toBe(true);
    expect(isMouseWheel({ deltaMode: 0, deltaX: 0, deltaY: 100 })).toBe(true);
    expect(isMouseWheel({ deltaMode: 0, deltaX: 0, deltaY: -120 })).toBe(true);
  });
  it('トラックパッドの二本指：小さい量や、横の量がある', () => {
    expect(isMouseWheel({ deltaMode: 0, deltaX: 0, deltaY: 4 })).toBe(false);
    expect(isMouseWheel({ deltaMode: 0, deltaX: 6, deltaY: 30 })).toBe(false);
    expect(isMouseWheel({ deltaMode: 0, deltaX: 0, deltaY: 12.5 })).toBe(false);
  });
});

describe('カーソルの下の点へ寄る', () => {
  it('1 回のホイールで寄る割合は、どこで何回寄っても同じ', () => {
    const k = wheelZoomFactor({ deltaMode: 0, deltaY: -100, ctrlKey: false });
    expect(k).toBeLessThan(1);
    let cam = { x: 0, y: 100, z: 100 }, tgt = { x: 0, y: 0, z: 0 };
    const P = { x: 30, y: 0, z: -20 };
    const ratios: number[] = [];
    for (let i = 0; i < 6; i++) {
      const d0 = Math.hypot(cam.x - P.x, cam.y - P.y, cam.z - P.z);
      ({ cam, target: tgt } = zoomAbout(cam, tgt, P, k));
      ratios.push(Math.hypot(cam.x - P.x, cam.y - P.y, cam.z - P.z) / d0);
    }
    for (const r of ratios) expect(r).toBeCloseTo(k, 6);
  });
  it('ピンチ（Ctrl つきの小さな量）でも寄る・引く。向きはホイールと同じ', () => {
    expect(wheelZoomFactor({ deltaMode: 0, deltaY: -5, ctrlKey: true })).toBeLessThan(1);
    expect(wheelZoomFactor({ deltaMode: 0, deltaY: 5, ctrlKey: true })).toBeGreaterThan(1);
  });
});
