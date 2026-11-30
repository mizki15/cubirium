/**
 * 建物を置く（設計書 5.3）：タダで、数秒の組み上げ演出で建つ。
 * 足元・組み上げの順は今の版の build/placement.ts・build/construction.ts を使う
 */
import { footprintCols, type Rot } from '../build/placement';
import { buildOrder } from '../build/construction';
import { buildingCharacter, type BuildingCharacter } from '../build/character';
import type { BuildingDesign } from '../build/geoParse';
import { FRAME } from '../world/plots';

/** 組み上げ演出の長さ（ミリ秒） */
export const buildAnimMs = (cubes: number) => Math.min(8000, 3000 + 20 * cubes);

/** 置いてから elapsedMs たった時に見えている直方体の数（下から順） */
export function cubesShown(d: Pick<BuildingDesign, 'cubes'>, elapsedMs: number): number {
  const n = d.cubes.length, ms = buildAnimMs(n);
  if (elapsedMs >= ms) return n;
  return Math.max(0, Math.min(n, Math.floor((n * elapsedMs) / ms)));
}

/** 下から組む順に並べた直方体（見えている数ぶんを先頭から使う） */
export const orderedCubes = (d: BuildingDesign) => buildOrder(d);

export function footprintOf(d: BuildingDesign, x: number, z: number, rot: number): number[] {
  return footprintCols(d, (((rot % 4) + 4) % 4) as Rot, x, z, FRAME);
}

/** 足元の高さの差の上限 */
export const MAX_STEP = 2;

/**
 * 置けるか：足元に水（水面より下）・空が無く、高さの差が MAX_STEP 以下で、ほかの物と重ならない
 */
export function canPlaceBuilding(w: { heights: Int16Array; waterLevel: number }, cols: readonly number[], taken: ReadonlySet<number>): boolean {
  if (!cols.length) return false;
  let lo = Infinity, hi = -Infinity;
  for (const c of cols) {
    const h = w.heights[c];
    if (h <= 0 || h < w.waterLevel || taken.has(c)) return false;
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  return hi - lo <= MAX_STEP;
}

/** 建物の底の高さ：足元でいちばん高い地面（めり込まないように） */
export function baseHeight(heights: Int16Array, cols: readonly number[]): number {
  let hi = 0;
  for (const c of cols) hi = Math.max(hi, heights[c]);
  return hi;
}

const characters = new Map<string, BuildingCharacter>();
/** 建物の性格（形ごとに 1 回だけ計算して覚える） */
export function characterOf(d: BuildingDesign): BuildingCharacter {
  let c = characters.get(d.id);
  if (!c) { c = buildingCharacter(d); characters.set(d.id, c); }
  return c;
}
