/**
 * 種と形の一覧から、箱庭（開いた区画）を作り直す。ワーカーからもテストからも呼ぶ
 */
import { isWalkableTop } from '../../world/blocks';
import { buildMesh, transformMesh } from '../../world/mesher';
import { buildKaiChunk } from './chunk';
import { buildTreeModel } from '../../world/details';
import { FRAME, PLOT_COUNT, START_PLOT, chunksOfPlot, isOpen } from '../../world/plots';
import { DEFAULT_PARAMS, TREE_VARIANTS, createWorld, generatePlot, type Placement, type World, type WorldData } from '../../world/terrain';
import type { ChunkMesh, DetailModel } from '../../world/plotBuild';
import { applyFlats, applyShapes, footprint, seededRand, type Flat, type PlacedShape } from './shapes';

export const GARDEN_HEIGHT = 64;
export const DETAIL = 4;

export interface GardenBuild { world: WorldData; chunks: ChunkMesh[]; trees: Placement[]; flowers: Placement[] }

/**
 * 改の地形は空島ではなく、机の上の木の板に乗った直方体：縁を削らず（islandEdge 0）、
 * どの列も高さ 0 まで詰める（islandDepth を大きく）。区画の端の低い所は砂で埋まり、水が端からこぼれない
 */
export const BOX_PARAMS = { ...DEFAULT_PARAMS, islandEdge: 0, islandDepth: 1000 };

/** 開いた区画（マスク） */
export const openPlots = (mask: number) => Array.from({ length: PLOT_COUNT }, (_, p) => p).filter((p) => isOpen(mask, p));

/**
 * 形のない、生成したままの世界（種と開いた区画ごとに 1 つ覚えて、写して使う）。
 * 島の縁は開いた区画のマスク全体で決まるので、先にマスクを決めてから区画を作る
 */
let base: { seed: number; plots: number; world: World } | null = null;
function baseWorld(seed: number, plots: number): World {
  if (!base || base.seed !== seed || base.plots !== plots) {
    const w = createWorld(GARDEN_HEIGHT);
    w.plots = plots;
    for (const p of openPlots(plots)) generatePlot(w, p, seed, BOX_PARAMS);
    base = { seed, plots, world: w };
  }
  const b = base.world;
  return { ...b, voxels: b.voxels.slice(), heights: b.heights.slice(), walkable: b.walkable.slice(), trees: b.trees.slice(), flowers: b.flowers.slice() };
}

const colOf = (p: Placement) => Math.floor(p.x) + Math.floor(p.z) * FRAME;

/**
 * blocked：物のある列（建物の足元・道）。森・花畑はそこに木や花を生やさない。
 * flats：ならす列（整地と建物の足元）。形の後に当てる
 */
export function buildGarden(req: { seed: number; shapes: PlacedShape[]; blocked?: number[]; flats?: Flat[]; plots?: number; cleared?: number[] }): GardenBuild {
  const plots = req.plots ?? 1 << START_PLOT;
  const w = baseWorld(req.seed, plots);
  // 形の範囲にあった生成の木と花・伐採した列の木と花は消す（消した列は、歩けるかを地面から決め直す）
  const covered = new Set<number>(req.cleared ?? []);
  const cleared = new Set<number>(req.cleared ?? []);
  for (const s of req.shapes) for (const c of footprint(s)) covered.add(c);
  const keep = (p: Placement) => !covered.has(colOf(p));
  const NN = FRAME * FRAME;
  for (const c of covered) {
    const h = w.heights[c];
    w.walkable[c] = h > 0 && isWalkableTop(w.voxels[c + (h - 1) * NN]) && h >= w.waterLevel ? 1 : 0;
  }
  const trees = w.trees.filter(keep), flowers = w.flowers.filter(keep);
  const added = applyShapes(w, req.shapes, seededRand, new Set(req.blocked ?? []));
  applyFlats(w, req.flats ?? []);
  trees.push(...added.trees.filter((p) => !cleared.has(colOf(p))));
  flowers.push(...added.flowers.filter((p) => !cleared.has(colOf(p))));
  // 後から地形が変わった列（池の上に残った花など）は、地面の上に置き直すか捨てる
  const onGround = (p: Placement) => {
    const c = colOf(p), h = w.heights[c];
    if (h < w.waterLevel || !isWalkableTop(w.voxels[c + (h - 1) * NN])) return null;
    return p.y === h ? p : { ...p, y: h };
  };
  const fit = (list: Placement[]) => list.map(onGround).filter((p): p is Placement => p !== null);
  const treesOut = fit(trees), flowersOut = fit(flowers);
  for (const t of treesOut) w.walkable[colOf(t)] = 0;
  const chunks = openPlots(plots).flatMap(chunksOfPlot).map(([cx, cz]) => buildKaiChunk(w.voxels, FRAME, w.height, cx, cz, w.waterLevel));
  const { trees: _t, flowers: _f, ...rest } = w;
  return { world: rest, chunks, trees: treesOut, flowers: flowersOut };
}

/** 木の形（最初に 1 回だけ作る） */
export function buildModels(): DetailModel[] {
  const out: DetailModel[] = [];
  for (let v = 0; v < TREE_VARIANTS; v++) {
    const m = buildTreeModel(v, DETAIL);
    out.push({ kind: 'tree', variant: v, mesh: transformMesh(buildMesh(m.grid), 1 / DETAIL, ...m.offset) });
  }
  return out;
}
