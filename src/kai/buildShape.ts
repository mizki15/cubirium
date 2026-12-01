/**
 * 改の建物の大きさの上限と、当たり判定の形。
 * 上限は今の版（build/limits.ts）より広い（幅・奥行き 2.5 倍、高さ 2 倍、部品の数 3 倍）。
 * 当たり判定は外形の四角ではなく、地面に着いている部品（壁・柱）が乗る列だけ。屋根の張り出しどうしは重なってよい
 */
import { LIMITS, type Limits } from '../build/limits';
import { cubeBox } from '../build/construction';
import type { BuildingDesign } from '../build/geoParse';
import { FRAME } from '../world/plots';

export const KAI_LIMITS: Limits = {
  ...LIMITS,
  fileBytes: LIMITS.fileBytes * 3,
  cubes: LIMITS.cubes * 3,
  bones: LIMITS.bones * 2,
  widthUnits: LIMITS.widthUnits * 2.5,
  heightUnits: LIMITS.heightUnits * 2,
};

/** 地面に着いているとみなす高さ（ボクセル） */
const GROUND_EPS = 0.25;
const EPS = 1e-6;

/** 建物の原点から見た箱（x・z）を、向き rot（90° 刻み）に回す */
export function rotateBox(min: number[], max: number[], rot: number) {
  const xs: number[] = [], zs: number[] = [];
  for (const x of [min[0], max[0]]) for (const z of [min[2], max[2]]) {
    let px = x, pz = z;
    for (let i = 0; i < rot; i++) [px, pz] = [pz, -px];
    xs.push(px); zs.push(pz);
  }
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

/** 箱がかかる列（原点の列 (x, z) の中心から。枠の外は捨てる） */
export function boxCols(out: Set<number>, b: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) {
  const cx0 = Math.floor(x + 0.5 + b.x0 + EPS), cx1 = Math.ceil(x + 0.5 + b.x1 - EPS) - 1;
  const cz0 = Math.floor(z + 0.5 + b.z0 + EPS), cz1 = Math.ceil(z + 0.5 + b.z1 - EPS) - 1;
  for (let cz = cz0; cz <= Math.max(cz0, cz1); cz++) for (let cx = cx0; cx <= Math.max(cx0, cx1); cx++) {
    if (cx >= 0 && cz >= 0 && cx < FRAME && cz < FRAME) out.add(cx + cz * FRAME);
  }
}

const norm = (rot: number) => ((rot % 4) + 4) % 4;

/** 地面に着いている部品が乗る列（当たり判定・歩けない列・足元の高さに使う） */
export function groundCols(d: BuildingDesign, x: number, z: number, rot: number): number[] {
  const out = new Set<number>();
  for (const c of d.cubes) {
    const b = cubeBox(c);
    if (b.min[1] > GROUND_EPS) continue;
    boxCols(out, rotateBox(b.min, b.max, norm(rot)), x, z);
  }
  // 地面に着く部品が無い形（浮いた飾りなど）は、外形で代わりにする
  return out.size ? [...out] : outlineCols(d, x, z, rot);
}

/** 建物の外形がかかる列（選ぶ時の当たりに使う） */
export function outlineCols(d: BuildingDesign, x: number, z: number, rot: number): number[] {
  const out = new Set<number>();
  boxCols(out, rotateBox(d.bounds.min, d.bounds.max, norm(rot)), x, z);
  return [...out];
}
