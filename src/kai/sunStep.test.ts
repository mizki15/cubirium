import { describe, expect, it } from 'vitest';
import { SUN_STEP, stepSunHour } from './sunStep';

describe('影を落とす太陽の向き（時刻を刻む）', () => {
  it('刻みの間は動かず、次の刻みに入ると、なめらかに移る', () => {
    let s = stepSunHour(null, 15.05, 0);
    expect(s).toBe(15);
    s = stepSunHour(s, 15.2, 1 / 60);
    expect(s).toBe(15);
    s = stepSunHour(s, 15 + SUN_STEP + 0.01, 0.5);
    expect(s).toBeGreaterThan(15);
    expect(s).toBeLessThan(15 + SUN_STEP);
    for (let i = 0; i < 200; i++) s = stepSunHour(s, 15 + SUN_STEP + 0.01, 1 / 60);
    expect(s).toBeCloseTo(15 + SUN_STEP);
  });

  it('つまみで時刻を大きく変えた時と、夜中の 0 時をまたぐ時', () => {
    expect(stepSunHour(15, 7.3, 1 / 60)).toBe(7.25); // すぐ合わせる
    let s = 24 - SUN_STEP;
    s = stepSunHour(s, 0.01, 0.5); // 23.75 → 0（24）へ、短い向きに進む
    expect(s > 23.75 || s < 0.25).toBe(true);
    for (let i = 0; i < 200; i++) s = stepSunHour(s, 0.01, 1 / 60);
    expect(s).toBeCloseTo(0);
  });
});
