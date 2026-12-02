/**
 * 箱庭が変わった時のエフェクト（今の版の Effects の ID を使う。docs/エフェクト一覧.md）。
 * 前と今の箱庭を比べて、建てた・片付けた・動かした・伐採した・道・整地・区画を開いた所に粒を出す。座標はマス（x・z はマスの真ん中）。
 * 完成の紙吹雪は、建物が組み上がった時に buildingDoneFx で出す
 */
import type { FxEvent } from '../render/effects';
import type { Burst } from '../render/fx';
import { FRAME, PLOT, PLOTS_PER_SIDE } from '../world/plots';
import type { GardenState, PlacedBuilding } from './state';

/** 1 回の変化で出す、伐採・道のエフェクトの数の上限（なぞった時に出しすぎない） */
export const MAX_SPOTS = 8;

export interface GardenFxDeps {
  /** 列の地面の高さ */
  top: (x: number, z: number) => number;
  /** 建物の足元の列 */
  buildingCols: (b: PlacedBuilding) => number[];
}

/** 建物の足元の真ん中（マスの座標） */
function centerOf(bd: PlacedBuilding, d: GardenFxDeps) {
  const cs = d.buildingCols(bd);
  if (!cs.length) return { x: bd.x + 0.5, z: bd.z + 0.5 };
  let x = 0, z = 0;
  for (const c of cs) { x += c % FRAME; z += Math.floor(c / FRAME); }
  return { x: x / cs.length + 0.5, z: z / cs.length + 0.5 };
}

/** 建物が組み上がった時の、完成の紙吹雪 */
export function buildingDoneFx(bd: PlacedBuilding, d: GardenFxDeps): FxEvent {
  const c = centerOf(bd, d);
  return { id: 'B12', x: c.x, y: d.top(Math.floor(c.x), Math.floor(c.z)), z: c.z };
}

/** 列の並びから、間引いて最大 MAX_SPOTS 個 */
const spread = (cols: number[]) => {
  if (cols.length <= MAX_SPOTS) return cols;
  const step = cols.length / MAX_SPOTS;
  return Array.from({ length: MAX_SPOTS }, (_, i) => cols[Math.floor(i * step)]);
};

export function gardenFx(a: GardenState, b: GardenState, d: GardenFxDeps): FxEvent[] {
  const out: FxEvent[] = [];
  const at = (id: string, x: number, z: number, extra: Partial<FxEvent> = {}) => out.push({ id, x, y: d.top(Math.floor(x), Math.floor(z)), z, ...extra });
  const atCol = (id: string, c: number) => at(id, (c % FRAME) + 0.5, Math.floor(c / FRAME) + 0.5);
  const center = (bd: PlacedBuilding) => centerOf(bd, d);

  // 建物
  if (a.buildings !== b.buildings) {
    const before = new Map(a.buildings.map((x) => [x.id, x]));
    const now = new Set(b.buildings.map((x) => x.id));
    for (const bd of b.buildings) {
      const old = before.get(bd.id);
      const c = center(bd);
      if (!old) at('B10', c.x, c.z);
      else if (old.x !== bd.x || old.z !== bd.z || old.rot !== bd.rot) at('B07', c.x, c.z);
    }
    for (const bd of a.buildings) if (!now.has(bd.id)) { const c = center(bd); at('B13', c.x, c.z); }
  }
  // 植えた木と花を消した
  if (a.plants !== b.plants) {
    const now = new Set(b.plants.map((p) => p.id));
    for (const p of a.plants) if (!now.has(p.id)) at(p.kind === 'flower' ? 'A06' : 'A05', p.x, p.z);
  }
  // 伐採（生成の木と花）
  if (a.cleared !== b.cleared) {
    const had = new Set(a.cleared);
    for (const c of spread(b.cleared.filter((c) => !had.has(c)))) atCol('A05', c);
  }
  // 道
  if (a.paths !== b.paths) {
    const had = new Set(a.paths.map((p) => p.id)), now = new Set(b.paths.map((p) => p.id));
    for (const c of spread(b.paths.filter((p) => !had.has(p.id)).flatMap((p) => p.cols))) atCol('B08a', c);
    for (const c of spread(a.paths.filter((p) => !now.has(p.id)).flatMap((p) => p.cols))) atCol('B09', c);
  }
  // 整地
  if (a.levels !== b.levels) {
    const had = new Set(a.levels.map((l) => l.id));
    for (const c of spread(b.levels.filter((l) => !had.has(l.id)).flatMap((l) => l.cols))) atCol('B06', c);
  }
  // 区画を開いた
  const opened = b.plots & ~a.plots;
  for (let p = 0; p < PLOTS_PER_SIDE * PLOTS_PER_SIDE; p++) {
    if (!(opened & (1 << p))) continue;
    at('B14', (p % PLOTS_PER_SIDE) * PLOT + PLOT / 2, Math.floor(p / PLOTS_PER_SIDE) * PLOT + PLOT / 2, { n: PLOT });
  }
  return out;
}

/**
 * 粒の倍率：箱庭は島全体を遠くから眺めるので、今の版の大きさのままだと粒が 1 画素ほどになる。
 * カメラの遠さ（注視点まで）に合わせて 1〜5 倍にする
 */
export const fxScaleFor = (dist: number) => Math.min(5, Math.max(1, dist / 25));

/** 粒の出し方を k 倍の大きさに（大きさ・ばらつき・速さ・重さ・昇る速さ。動きの見え方を保つ） */
export function scaleBurst(b: Burst, k: number): Burst {
  const r = (v?: [number, number]) => (v ? [v[0] * k, v[1] * k] as [number, number] : undefined);
  return {
    ...b,
    ...(b.size ? { size: r(b.size) } : {}),
    ...(b.speed ? { speed: r(b.speed) } : {}),
    ...(b.jitter !== undefined ? { jitter: b.jitter * k } : {}),
    ...(b.gravity !== undefined ? { gravity: b.gravity * k } : {}),
    ...(b.rise !== undefined ? { rise: b.rise * k } : {}),
  };
}
