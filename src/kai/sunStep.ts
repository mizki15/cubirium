/**
 * 影を落とす太陽の向きを、ゲームの中の SUN_STEP 時間ごとに刻む。
 * 1 日 20 分で時間が流れると、太陽の向きが変わり続けて、ブロックの段のギザギザの影が速く這うように動く。
 * 刻みの間は止めておき、次の刻みに入ったら GLIDE_S 秒かけて移る
 */
export const SUN_STEP = 0.25;
const GLIDE_S = 1.5;

/** 前の太陽の時刻 prev（初めは null）を、今の時刻 hour の刻みへ近づける */
export function stepSunHour(prev: number | null, hour: number, dt: number): number {
  const target = Math.floor(hour / SUN_STEP) * SUN_STEP;
  if (prev === null) return target;
  let diff = target - prev;
  if (diff > 12) diff -= 24;
  if (diff < -12) diff += 24;
  // つまみで大きく変えた時は、すぐ合わせる
  if (Math.abs(diff) > 1) return target;
  const move = Math.sign(diff) * Math.min(Math.abs(diff), (SUN_STEP * dt) / GLIDE_S);
  return (((prev + move) % 24) + 24) % 24;
}
