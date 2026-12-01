/**
 * 地形の形（池・丘・小川・花畑・森）。置いた順に世界へ当てる純粋な関数。
 * 箱庭は「種と形の一覧」から毎回作り直すので、同じ一覧からはいつも同じ地形になる（設計書 5.4）
 */
import { AIR, DIRT, GRASS, SAND, WATER, isWalkableTop } from '../../world/blocks';
import { FRAME, START_PLOT, isOpenCol, plotRect } from '../../world/plots';
import { WATER_LEVEL, type Placement, type World } from '../../world/terrain';

export type ShapeKind = 'pond' | 'hill' | 'stream' | 'flowerField' | 'forest';
export type ShapeSize = 's' | 'm' | 'l';
export interface PlacedShape { id: string; kind: ShapeKind; x: number; z: number; size: ShapeSize; rot: number }
/** ならす列：cols の高さを h にそろえる。landOnly なら水の列（水面より下）は変えない（建物の足元） */
export interface Flat { cols: number[]; h: number; landOnly?: boolean }

/** 形の半径（列） */
export const SHAPE_RADIUS: Record<ShapeSize, number> = { s: 4, m: 7, l: 11 };
/** 丘の高さ */
const HILL_HEIGHT: Record<ShapeSize, number> = { s: 4, m: 6, l: 9 };
/** 形のふちから外へ、元の高さになじませる幅（列） */
export const BLEND = 3;
/** 小川の帯の半分の幅（幅 3） */
const STREAM_HALF = 1.5;

export const SHAPE_NAMES: Record<ShapeKind, string> = { pond: '池', hill: '丘', stream: '小川', flowerField: '花畑', forest: '森' };

export const changesGround = (k: ShapeKind) => k === 'pond' || k === 'hill' || k === 'stream';

/** 形の中心から列 (x, z) までの距離（小川は帯の芯からの距離） */
function distance(s: PlacedShape, x: number, z: number): number {
  const dx = x - s.x, dz = z - s.z;
  if (s.kind !== 'stream') return Math.hypot(dx, dz);
  const R = SHAPE_RADIUS[s.size];
  const along = s.rot % 2 === 0 ? dx : dz, across = s.rot % 2 === 0 ? dz : dx;
  const over = Math.max(0, Math.abs(along) - R);
  return Math.hypot(over, across);
}

/** 形の芯の半径（これより内側が池や小川そのもの） */
const coreRadius = (s: PlacedShape) => (s.kind === 'stream' ? STREAM_HALF : SHAPE_RADIUS[s.size]);
/** 形が届く半径（なじませる幅を含む） */
const reach = (s: PlacedShape) => (changesGround(s.kind) ? coreRadius(s) + BLEND : SHAPE_RADIUS[s.size]);

/** 箱庭の区画の中か */
const inGarden = (x: number, z: number) => {
  const r = plotRect(START_PLOT);
  return x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1;
};

/** 形が触れる列（x + z * FRAME）。区画の外は含めない */
export function footprint(s: PlacedShape): number[] {
  const out: number[] = [];
  const r = reach(s) + (s.kind === 'stream' ? SHAPE_RADIUS[s.size] : 0);
  for (let z = Math.floor(s.z - r); z <= Math.ceil(s.z + r); z++) for (let x = Math.floor(s.x - r); x <= Math.ceil(s.x + r); x++) {
    if (!inGarden(x, z)) continue;
    if (distance(s, x, z) < reach(s)) out.push(x + z * FRAME);
  }
  return out;
}

/** 文字列から決まる乱数（形の id ごと） */
export function seededRand(key: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 列の高さを newH にし、いちばん上を top に。水面より下は水で満たす */
function setColumn(w: World, c: number, newH: number, top: number) {
  const NN = w.size * w.size;
  const old = w.heights[c];
  for (let y = old; y < newH; y++) w.voxels[c + y * NN] = DIRT;
  if (newH > old && old > 0 && w.voxels[c + (old - 1) * NN] === GRASS) w.voxels[c + (old - 1) * NN] = DIRT;
  for (let y = newH; y < w.height; y++) w.voxels[c + y * NN] = y < WATER_LEVEL ? WATER : AIR;
  w.voxels[c + (newH - 1) * NN] = top;
  w.heights[c] = newH;
  w.walkable[c] = isWalkableTop(top) && newH >= WATER_LEVEL ? 1 : 0;
}

function applyGround(w: World, s: PlacedShape) {
  const core = coreRadius(s);
  for (const c of footprint(s)) {
    const x = c % FRAME, z = Math.floor(c / FRAME);
    const h0 = w.heights[c];
    if (h0 === 0 || !isOpenCol(w.plots, x, z)) continue; // 島の外（空）は変えない
    const d = distance(s, x, z);
    if (s.kind === 'hill') {
      const lift = Math.round(HILL_HEIGHT[s.size] * 0.5 * (1 + Math.cos((Math.PI * d) / (core + BLEND))));
      if (lift > 0) setColumn(w, c, Math.min(w.height - 2, h0 + lift), GRASS);
      continue;
    }
    // 池・小川：芯は水の底、まわりは元の高さへなだらかに下ろす
    if (d < core) {
      const bottom = s.kind === 'stream' ? WATER_LEVEL - 1 : WATER_LEVEL - 1 - Math.round(2 * (1 - d / core));
      setColumn(w, c, bottom, SAND);
    } else {
      const target = Math.round(WATER_LEVEL + 1 + (h0 - (WATER_LEVEL + 1)) * smoothstep(core, core + BLEND, d));
      const sandy = d < core + 1;
      if (target < h0) setColumn(w, c, Math.max(WATER_LEVEL + 1, target), sandy ? SAND : GRASS);
      else if (sandy && h0 >= WATER_LEVEL) setColumn(w, c, h0, SAND);
    }
  }
}

function applyPlants(w: World, s: PlacedShape, rand: () => number, out: { trees: Placement[]; flowers: Placement[] }, blocked: ReadonlySet<number>) {
  const NN = w.size * w.size;
  const treeCols = new Set<number>();
  for (const c of footprint(s)) {
    const x = c % FRAME, z = Math.floor(c / FRAME);
    const h = w.heights[c];
    const r1 = rand(), r2 = rand(), r3 = rand(), r4 = rand();
    if (h < WATER_LEVEL || !w.walkable[c] || blocked.has(c) || !isOpenCol(w.plots, x, z) || w.voxels[c + (h - 1) * NN] !== GRASS) continue;
    if (s.kind === 'flowerField') {
      if (r1 < 1 / 3) out.flowers.push({ variant: Math.floor(r2 * 3), x: x + 0.2 + r3 * 0.6, y: h, z: z + 0.2 + r4 * 0.6, rot: r3 * Math.PI * 2, scale: 0.8 + r4 * 0.4 });
    } else if (r1 < 0.28 && ![1, -1, FRAME, -FRAME].some((d) => treeCols.has(c + d))) {
      treeCols.add(c);
      const variant = h >= 20 ? 4 + Math.floor(r2 * 2) : Math.floor(r2 * 4);
      out.trees.push({ variant, x: x + 0.5, y: h, z: z + 0.5, rot: Math.floor(r3 * 4) * (Math.PI / 2), scale: 0.85 + r4 * 0.35 });
      w.walkable[c] = 0;
    }
  }
}

/**
 * 形を置いた順に世界へ当てる（voxels・heights・walkable を書き換える）。
 * 花畑と森は地形を変えず、足す木と花を返す
 */
export function applyShapes(w: World, shapes: readonly PlacedShape[], rand: (key: string) => () => number, blocked: ReadonlySet<number> = new Set()): { trees: Placement[]; flowers: Placement[] } {
  const out = { trees: [] as Placement[], flowers: [] as Placement[] };
  for (const s of shapes) {
    if (changesGround(s.kind)) applyGround(w, s);
    else applyPlants(w, s, rand(s.id), out, blocked);
  }
  return out;
}

/** ならす（整地・建物の足元）。形を当てた後に、並んだ順に当てる */
export function applyFlats(w: World, flats: readonly Flat[]) {
  const NN = w.size * w.size;
  for (const f of flats) {
    const h = Math.max(1, Math.min(w.height - 2, Math.round(f.h)));
    for (const c of f.cols) {
      const x = c % FRAME, z = Math.floor(c / FRAME);
      const h0 = w.heights[c];
      if (h0 === 0 || h0 === h || !isOpenCol(w.plots, x, z)) continue;
      if (f.landOnly && h0 < WATER_LEVEL) continue;
      const top0 = w.voxels[c + (h0 - 1) * NN];
      const top = top0 === SAND && h >= WATER_LEVEL ? SAND : GRASS;
      setColumn(w, c, h, h < WATER_LEVEL ? SAND : top);
    }
  }
}
