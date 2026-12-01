/**
 * 飛ぶ生き物の軌道を、建物にかからない所に決める。
 * 飛び方（今の版の creatures/visitors.ts）は、すみかを中心に決まった形（輪・8 の字・まわりの点）を、
 * 「真下の高さ＋少し」で飛ぶ。軌道が建物にかかると、高さが屋根まで一気に跳ねて瞬間移動に見えるので、
 * 軌道の範囲がどこも同じくらいの高さ（建物が無い）の所だけをすみかにする
 */
import { FRAME } from '../../world/plots';

/** 種類ごとの、すみかから軌道が届く距離（列）。高さを見る時のまわりの幅（最大 2）も足してある */
export const FLIGHT_REACH: Partial<Record<string, number>> = {
  bee: 2,
  butterfly: 4.5,
  kingfisher: 4.5,
  dragonfly: 6,
  skylark: 6,
  gull: 8.5,
  swallow: 8,
};

/** 建物で上がった高さが、これ以下なら同じくらいの高さ（地面の起伏・橋の床） */
const SAME_HEIGHT = 2.5;

const raised = (fly: Int16Array, ground: Int16Array, c: number) => fly[c] - ground[c] > SAME_HEIGHT;

/** 種類 id の生き物が、home をすみかにして、建物にかからずに飛べるか（軌道を見ない種類はいつも true） */
export function flightClear(id: string, home: number, fly: Int16Array, ground: Int16Array): boolean {
  const r = FLIGHT_REACH[id];
  if (r === undefined) return true;
  const hx = home % FRAME, hz = Math.floor(home / FRAME), R = Math.ceil(r);
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    if (dx * dx + dz * dz > r * r) continue;
    const x = hx + dx, z = hz + dz;
    if (x < 0 || z < 0 || x >= FRAME || z >= FRAME) continue;
    if (raised(fly, ground, x + z * FRAME)) return false;
  }
  return true;
}

/** a から b へまっすぐ飛ぶ道筋（幅 3 列）が、建物を横切らないか */
export function pathClear(a: number, b: number, fly: Int16Array, ground: Int16Array): boolean {
  const ax = a % FRAME + 0.5, az = Math.floor(a / FRAME) + 0.5, bx = b % FRAME + 0.5, bz = Math.floor(b / FRAME) + 0.5;
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) * 2) + 1;
  for (let i = 0; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const cx = Math.floor(x) + dx, cz = Math.floor(z) + dz;
      if (cx < 0 || cz < 0 || cx >= FRAME || cz >= FRAME) continue;
      if (raised(fly, ground, cx + cz * FRAME)) return false;
    }
  }
  return true;
}
