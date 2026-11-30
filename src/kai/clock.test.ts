import { describe, expect, it } from 'vitest';
import { DAY_MS, advance } from './clock';
import type { TimeSetting } from './state';

const t = (p: Partial<TimeSetting> = {}): TimeSetting => ({ hour: 8, season: 1, running: true, real: false, ...p });
const at = (h: number, m = 0) => new Date(2026, 11, 1, h, m);

describe('時刻', () => {
  it('流れている時、現実の 20 分で 24 時間進み、0 時に戻る', () => {
    expect(DAY_MS).toBe(20 * 60 * 1000);
    expect(advance(t(), DAY_MS / 4, at(0)).hour).toBeCloseTo(14);
    expect(advance(t({ hour: 23 }), DAY_MS / 12, at(0)).hour).toBeCloseTo(1);
  });

  it('止めている時は進まない', () => {
    expect(advance(t({ running: false }), DAY_MS, at(0)).hour).toBe(8);
  });

  it('現実に合わせる時は now の時刻になる', () => {
    expect(advance(t({ real: true }), 1000, at(21, 30)).hour).toBeCloseTo(21.5);
  });

  it('季節は進まない', () => {
    expect(advance(t({ season: 3 }), DAY_MS * 40, at(0)).season).toBe(3);
  });
});
