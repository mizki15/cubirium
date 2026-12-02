/**
 * 建てる場所を選んで AI に頼む（領域は長方形・楕円・塗る。複数の領域は 1 つの建物の足場）。
 * ここは計算だけ：選ぶ形の列、つながった領域（足場）、AI に渡す場所の説明（上から見た地図・大きさ・高さ・座標の範囲）、
 * できた建物が場所に合うか。画面の操作は ui/siteSelect.ts
 */
import { FRAME } from '../world/plots';
import { UNITS_PER_VOXEL } from '../build/limits';
import type { BuildingDesign } from '../build/geoParse';
import { KAI_LIMITS, groundCols, outlineCols } from './buildShape';

/** 選んだ場所：列（x + z × FRAME）と、高さ（ブロック） */
export interface Site { cells: number[]; height: number }
type P = { x: number; z: number };

const inFrame = (x: number, z: number) => x >= 0 && z >= 0 && x < FRAME && z < FRAME;

/** 高さ（ブロック）の範囲と初めの値。上限は建物の大きさの上限（KAI_LIMITS） */
export const SITE_HEIGHT = { min: 1, max: KAI_LIMITS.heightUnits / UNITS_PER_VOXEL, start: 6 };
/** 上下のドラッグで高さを変える：画面で上へ 12 ピクセルごとに 1 ブロック高く（dy は下向きが正） */
export function heightFromDrag(h0: number, dyPx: number): number {
  return Math.min(SITE_HEIGHT.max, Math.max(SITE_HEIGHT.min, Math.round(h0 - dyPx / 12)));
}

/** 長方形（角 a から角 b まで） */
export function rectCells(a: P, b: P): number[] {
  const out: number[] = [];
  for (let z = Math.min(a.z, b.z); z <= Math.max(a.z, b.z); z++) for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) if (inFrame(x, z)) out.push(x + z * FRAME);
  return out;
}

/** 楕円（a と b を角とする四角に収まる楕円の中の列） */
export function ellipseCells(a: P, b: P): number[] {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), z0 = Math.min(a.z, b.z), z1 = Math.max(a.z, b.z);
  const cx = (x0 + x1 + 1) / 2, cz = (z0 + z1 + 1) / 2, rx = (x1 - x0 + 1) / 2, rz = (z1 - z0 + 1) / 2;
  const out: number[] = [];
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const dx = (x + 0.5 - cx) / rx, dz = (z + 0.5 - cz) / rz;
    if (dx * dx + dz * dz <= 1 && inFrame(x, z)) out.push(x + z * FRAME);
  }
  return out;
}

/** 塗る：円いブラシ（半径 r 列） */
export function brushCells(c: P, r = 1): number[] {
  const out: number[] = [];
  for (let z = c.z - r; z <= c.z + r; z++) for (let x = c.x - r; x <= c.x + r; x++) if (Math.hypot(x - c.x, z - c.z) <= r + 0.01 && inFrame(x, z)) out.push(x + z * FRAME);
  return out;
}

/** つながった領域（上下左右でつながる列のまとまり）＝足場 */
export function components(cells: readonly number[]): number[][] {
  const set = new Set(cells), seen = new Set<number>(), out: number[][] = [];
  for (const c of set) {
    if (seen.has(c)) continue;
    const part: number[] = [], stack = [c];
    seen.add(c);
    while (stack.length) {
      const k = stack.pop()!;
      part.push(k);
      const x = k % FRAME;
      for (const n of [x > 0 ? k - 1 : -1, x < FRAME - 1 ? k + 1 : -1, k - FRAME, k + FRAME]) if (n >= 0 && set.has(n) && !seen.has(n)) { seen.add(n); stack.push(n); }
    }
    out.push(part);
  }
  return out;
}

/** 選んだ場所の四角・建物の原点（真ん中の列）・地図 */
export function siteInfo(site: Site, w: { heights: Int16Array; waterLevel: number }) {
  const xs = site.cells.map((c) => c % FRAME), zs = site.cells.map((c) => Math.floor(c / FRAME));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const W = x1 - x0 + 1, D = z1 - z0 + 1;
  // 建物の原点は四角の真ん中の列（の真ん中）。棚から置く時もこの列に合わせる
  const ox = x0 + Math.floor(W / 2), oz = z0 + Math.floor(D / 2);
  const sel = new Set(site.cells);
  // 地図：上の行が北（−Z、建物の正面）。建物の座標の x は場面の x と向きが反対（正面から見て +X が右）なので、
  // 地図の左から右へ「建物の x が小さい方から大きい方」になるよう、場面の東（x が大きい方）から並べる
  const map: string[] = [];
  let lo = Infinity, hi = -Infinity;
  for (let z = z0; z <= z1; z++) {
    let row = '';
    for (let x = x1; x >= x0; x--) {
      const c = x + z * FRAME, h = w.heights[c];
      const water = h < w.waterLevel;
      if (sel.has(c) && !water) { row += '#'; lo = Math.min(lo, h); hi = Math.max(hi, h); }
      else row += water ? '~' : '.';
    }
    map.push(row);
  }
  const parts = components(site.cells).map((p) => {
    const px = p.map((c) => x1 - (c % FRAME)), pz = p.map((c) => Math.floor(c / FRAME) - z0);
    return { cols: [Math.min(...px), Math.max(...px)], rows: [Math.min(...pz), Math.max(...pz)], cells: p.length };
  });
  const U = UNITS_PER_VOXEL;
  return {
    x0, z0, w: W, d: D, ox, oz, map, footings: parts.length, parts,
    step: Number.isFinite(lo) ? hi - lo : 0,
    /** 地図の端の座標（建物の座標。単位）。x は場面と向きが反対 */
    units: { x0: -(x1 - ox + 0.5) * U, x1: -(x0 - ox - 0.5) * U, z0: (z0 - oz - 0.5) * U, z1: (z1 - oz + 0.5) * U },
  };
}

/** AI に渡す「建てる場所」の説明（英語。kaiPrompt の仕様に足す） */
export function sitePrompt(site: Site, w: { heights: Int16Array; waterLevel: number }): string {
  const s = siteInfo(site, w), U = UNITS_PER_VOXEL;
  const parts = s.parts.map((p, i) => `  * footing ${String.fromCharCode(65 + i)}: map columns ${p.cols[0]}-${p.cols[1]}, rows ${p.rows[0]}-${p.rows[1]} (${p.cells} cells)`).join('\n');
  return `## Building site (the player selected this place on the map; build to fit it)
* Footprint area: ${s.w} blocks wide (X) and ${s.d} blocks deep (Z). The whole building, including roofs and overhangs, must stay inside it: x from ${s.units.x0} to ${s.units.x1} units, z from ${s.units.z0} to ${s.units.z1} units
* Height: the top of the building should be about ${site.height} blocks (${site.height * U} units) above y = 0, and never higher than that
* Top-down map of the site, one character per block. The first row is the front edge (z = ${s.units.z0}), and X grows from left to right: the first column starts at x = ${s.units.x0} and the last one ends at x = ${s.units.x1}. Each character covers ${U} units in X and Z
  * "#": the building may stand on the ground here
  * ".": no ground contact here (parts must be raised above the ground, at least 1 block up; overhangs, roofs, decks and bridges are fine)
  * "~": water. No ground contact (span over it)
\`\`\`
${s.map.join('\n')}
\`\`\`
* Every cube whose bottom is at y = 0 (touching the ground) must be over "#" cells only
* ${s.footings === 1 ? 'There is 1 footing. Use the "#" area well: the walls and the base should follow its shape' : `There are ${s.footings} separate footings. Make ONE connected structure that stands on all of them (for example a bridge, a gate, an arch or a covered walkway), with supports on every footing and the parts between them raised off the ground`}
${parts}
* The ground under the "#" cells differs in height by ${s.step} blocks${s.step > 0 ? ' (it will be leveled automatically, so build as if it were flat)' : ''}`;
}

/** できた建物が場所に合うか：地面に着く部品の列が選んだ列だけか、外形が四角の中か、高さが上限まで（1 ブロックの余裕） */
export function siteFit(d: BuildingDesign, site: Site) {
  const xs = site.cells.map((c) => c % FRAME), zs = site.cells.map((c) => Math.floor(c / FRAME));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const ox = x0 + Math.floor((x1 - x0 + 1) / 2), oz = z0 + Math.floor((z1 - z0 + 1) / 2);
  const sel = new Set(site.cells);
  const footOutside = groundCols(d, ox, oz, 0).filter((c) => !sel.has(c)).length;
  const outlineOutside = outlineCols(d, ox, oz, 0).filter((c) => { const x = c % FRAME, z = Math.floor(c / FRAME); return x < x0 || x > x1 || z < z0 || z > z1; }).length;
  const tooTall = d.bounds.max[1] > site.height + 1;
  return { ok: footOutside === 0 && outlineOutside === 0 && !tooTall, footOutside, outlineOutside, tooTall, origin: { x: ox, z: oz } };
}
