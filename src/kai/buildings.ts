/**
 * 建物を置く（設計書 5.3）：タダで、数秒の組み上げ演出で建つ。
 * 足元・組み上げの順は今の版の build/placement.ts・build/construction.ts を使う
 */
import { buildOrder } from '../build/construction';
import { buildingCharacter, type BuildingCharacter } from '../build/character';
import type { BuildingDesign } from '../build/geoParse';
import { groundCols } from './buildShape';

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

/** 建物の足元（地面に着いている部品が乗る列。当たり判定・歩けない列・足元の高さ） */
export function footprintOf(d: BuildingDesign, x: number, z: number, rot: number): number[] {
  return groundCols(d, x, z, rot);
}

/** 足元の高さの差の上限（これまでは足元をならして置く） */
export const MAX_STEP = 4;

/** 置く時の足元の計画：陸の列は ground の高さにならし、水の列（橋の下）はそのまま */
export interface GroundPlan {
  ok: boolean; ground: number; land: number[]; water: number[];
  /** 置けない理由：島の外・物と重なる・水の上ばかり・段差が大きい。step は陸の高さの差 */
  reason?: 'outside' | 'taken' | 'water' | 'steep'; step?: number;
}

/**
 * 置けるか、置くならどの高さにならすか。
 * 足元に空・ほかの物が無く、陸の列が足元の 1/4 以上（水の上に架けるのは一部だけ）で、陸の高さの差が MAX_STEP 以下。
 * ならす高さは陸の列の高さの真ん中（半分より上をけずり、下を盛る）
 */
export function planGround(w: { heights: Int16Array; waterLevel: number }, cols: readonly number[], taken: ReadonlySet<number>): GroundPlan {
  const land: number[] = [], water: number[] = [];
  const no = (reason: GroundPlan['reason'], step?: number): GroundPlan => ({ ok: false, ground: 0, land, water, reason, step });
  if (!cols.length) return no('outside');
  for (const c of cols) {
    const h = w.heights[c];
    if (h <= 0) return no('outside');
    if (taken.has(c)) return no('taken');
    (h < w.waterLevel ? water : land).push(c);
  }
  if (land.length * 4 < cols.length) return no('water');
  const hs = land.map((c) => w.heights[c]).sort((a, b) => a - b);
  const step = hs[hs.length - 1] - hs[0];
  if (step > MAX_STEP) return no('steep', step);
  return { ok: true, ground: hs[Math.floor(hs.length / 2)], land, water };
}

/** 置いた建物の底の高さ：ならした高さ（前の保存で無ければ、足元でいちばん高い地面） */
export function buildingBase(b: { ground?: number; x: number; z: number; rot: number }, d: BuildingDesign, heights: Int16Array): number {
  return b.ground ?? baseHeight(heights, footprintOf(d, b.x, b.z, b.rot));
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
