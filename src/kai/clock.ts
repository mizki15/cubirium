/**
 * 箱庭の時刻（設計書 5.7）：選んだ時刻からゆっくり流れる（箱庭の 1 日 ＝ 現実の 20 分）。
 * 止めることも、現実の時刻に合わせることもできる。季節は選んだまま進まない
 */
import type { TimeSetting } from './state';

export const DAY_MS = 20 * 60 * 1000;

export function advance(t: TimeSetting, dtMs: number, now: Date): TimeSetting {
  if (t.real) return { ...t, hour: now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600 };
  if (!t.running) return t;
  return { ...t, hour: (((t.hour + (24 * dtMs) / DAY_MS) % 24) + 24) % 24 };
}
