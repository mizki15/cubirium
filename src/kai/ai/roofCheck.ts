/**
 * AI が作った建物の、屋根の V 字（裏返り）を見つける。
 * 傾いた薄い板（屋根の面）のうち、高い方の端が建物の外側にある（外へ行くほど高い）ものが半分以上なら、
 * 回転の符号を逆にした谷形の屋根とみなす。部品の行列 m は、単位立方体 [0,1]³ を建物の座標（ブロック）へ写す
 */
import type { BuildingDesign } from '../../build/geoParse';

type V = [number, number, number];

/** 板の向き：最も薄い辺が厚み。残り 2 辺のうち、上下に大きく動く方が勾配の向き */
function slope(m: number[]): { high: V; low: V } | null {
  const col = (k: number): V => [m[k], m[4 + k], m[8 + k]];
  const o: V = [m[3], m[7], m[11]];
  const axes = [col(0), col(1), col(2)];
  const len = axes.map((a) => Math.hypot(...a));
  const order = [0, 1, 2].sort((a, b) => len[a] - len[b]);
  const [thin, mid] = order;
  // 板らしいもの（厚みが 2 番目の辺の 1/3 未満）だけ。柱・筋かいのような細い棒は見ない
  if (len[thin] >= len[mid] / 3) return null;
  const nrm = axes[thin].map((v) => v / len[thin]) as V;
  const tilt = Math.acos(Math.min(1, Math.abs(nrm[1])));
  if (tilt < 0.17 || tilt > 1.4) return null; // ほぼ水平・ほぼ垂直は屋根の斜面ではない
  // 勾配の向きの辺（上下に大きく動く方）
  const [a, b] = order.slice(1);
  const dir = Math.abs(axes[a][1]) / len[a] > Math.abs(axes[b][1]) / len[b] ? a : b;
  const other = dir === a ? b : a;
  const at = (s: number): V => [0, 1, 2].map((r) => o[r] + axes[thin][r] * 0.5 + axes[other][r] * 0.5 + axes[dir][r] * s) as V;
  const e0 = at(0), e1 = at(1);
  return e0[1] > e1[1] ? { high: e0, low: e1 } : { high: e1, low: e0 };
}

/** 屋根が V 字に裏返っていそうか */
export function invertedRoof(d: BuildingDesign): boolean {
  const cx = (d.bounds.min[0] + d.bounds.max[0]) / 2, cz = (d.bounds.min[2] + d.bounds.max[2]) / 2;
  let planes = 0, inverted = 0;
  for (const c of d.cubes) {
    const s = slope(c.m);
    if (!s) continue;
    planes++;
    const dist = (p: V) => Math.hypot(p[0] - cx, p[2] - cz);
    if (dist(s.high) > dist(s.low) + 0.05) inverted++;
  }
  return planes >= 1 && inverted * 2 >= planes && inverted > 0;
}

/** 裏返った屋根を AI に直してもらう文（英語。言葉で直す・直す文のコピーに使う） */
export const ROOF_FIX = 'The roof is upside down: it forms a V (a valley) that rises toward the outer walls. Flip the sign of the rotation of each roof plane so that every slope goes DOWN toward its eave and UP toward the ridge. Keep everything else the same. (Planes on the -X side of the ridge use rotation [0, 0, -angle], on the +X side [0, 0, +angle]; planes on the -Z (front) side use [+angle, 0, 0], on the +Z side [-angle, 0, 0].)';
