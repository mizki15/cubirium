/**
 * 建物の立体の形（列ごとに、部品がある高さの範囲）。
 * 建物どうしの当たり判定（同じ列で高さが重なる時だけぶつかる）と、
 * 低くて平らな部分（橋の床・縁台）の上を生き物が歩けるようにするのに使う。高さはボクセル（建物の底から）
 */
import { cubeBox } from '../build/construction';
import type { BuildingDesign } from '../build/geoParse';
import { FRAME } from '../world/plots';
import { boxCols, rotateBox } from './buildShape';

export type Solid = Map<number, [number, number][]>;

const EPS = 1e-6;
/** これより低い部分の上は歩ける（橋・縁台）。家の壁や屋根は高いので歩けない */
export const DECK_MAX = 2.5;

const norm = (rot: number) => ((rot % 4) + 4) % 4;

/** 重なる・接する範囲をまとめる */
function merge(list: [number, number][]): [number, number][] {
  list.sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [a, b] of list) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + EPS) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

export function solidOf(d: BuildingDesign, x: number, z: number, rot: number): Solid {
  const raw = new Map<number, [number, number][]>();
  for (const c of d.cubes) {
    const b = cubeBox(c);
    const cols = new Set<number>();
    boxCols(cols, rotateBox(b.min, b.max, norm(rot)), x, z);
    for (const k of cols) {
      let l = raw.get(k);
      if (!l) raw.set(k, (l = []));
      l.push([b.min[1], b.max[1]]);
    }
  }
  const out: Solid = new Map();
  for (const [k, l] of raw) out.set(k, merge(l));
  return out;
}

/** 底の高さ baseA・baseB に置いた 2 つの形が、同じ列の同じ高さでぶつかるか */
export function solidsCollide(a: Solid, baseA: number, b: Solid, baseB: number): boolean {
  const [small, big, bs, bb] = a.size <= b.size ? [a, b, baseA, baseB] : [b, a, baseB, baseA];
  for (const [k, la] of small) {
    const lb = big.get(k);
    if (!lb) continue;
    for (const [a0, a1] of la) for (const [b0, b1] of lb) {
      if (Math.min(a1 + bs, b1 + bb) - Math.max(a0 + bs, b0 + bb) > EPS) return true;
    }
  }
  return false;
}

const topOf = (l: [number, number][]) => l[l.length - 1][1];

/**
 * 上を歩ける列と、その高さ（底から、切り上げ）。
 * 低い（DECK_MAX 以下）列のうち、ふちでとなりの床より 1 以上高いもの（手すり）は除く
 */
export function deckTops(s: Solid): Map<number, number> {
  const low = new Map<number, number>();
  for (const [k, l] of s) { const t = topOf(l); if (t <= DECK_MAX + EPS) low.set(k, t); }
  const out = new Map<number, number>();
  for (const [k, t] of low) {
    const ns = [k + 1, k - 1, k + FRAME, k - FRAME];
    const edge = ns.some((n) => !s.has(n));
    const inner = ns.map((n) => low.get(n)).filter((v): v is number => v !== undefined);
    if (edge && inner.length && t - Math.min(...inner) >= 1 - EPS) continue;
    out.set(k, Math.max(1, Math.ceil(t - 0.05)));
  }
  return out;
}

/** 動物の背丈（ボクセル）。地面からこれより低い所に部品がある列はくぐれない */
export const CREATURE_HEIGHT = 1.2;

/**
 * 生き物が歩く世界に建物を重ねる（heights・walkable を書き換える。地形の配列の写しに使う）。
 * - 低い床（橋・縁台）は床の高さで歩ける
 * - ほかの足元と、動物の背丈より低い所に部品がある列は歩けない（返す一覧）
 * - その外側 1 列（ななめも）も歩けない。動物は列の真ん中で歩けるかを見るので、
 *   これが無いと体の半分が壁にめり込む。ただし床のとなりの列（橋の入り口）はふさがない
 */
export function overlayBuildings(heights: Int16Array, walkable: Uint8Array, list: readonly { solid: Solid; base: number; ground: readonly number[] }[]): Set<number> {
  const blocked = new Set<number>(), decks = new Set<number>();
  const ground0 = (c: number) => heights[c];
  for (const b of list) {
    const tops = deckTops(b.solid);
    for (const c of b.ground) if (!tops.has(c)) blocked.add(c);
    // 地面に着いていない部品：地面から背丈より低ければ、くぐれない
    for (const [c, l] of b.solid) {
      if (tops.has(c) || blocked.has(c)) continue;
      if (b.base + l[0][0] - ground0(c) < CREATURE_HEIGHT) blocked.add(c);
    }
    for (const [c, t] of tops) { heights[c] = Math.max(heights[c], b.base + t); decks.add(c); }
  }
  for (const c of decks) blocked.delete(c);
  const nearDeck = (c: number) => [1, -1, FRAME, -FRAME].some((d) => decks.has(c + d));
  for (const c of blocked) {
    walkable[c] = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const n = c + dx + dz * FRAME;
      if (!blocked.has(n) && !decks.has(n) && !nearDeck(n)) walkable[n] = 0;
    }
  }
  for (const c of decks) walkable[c] = 1;
  return blocked;
}
