/**
 * 箱庭を作り直すワーカー。要求 { type: 'build', gen, seed, shapes, … } に、
 * { type: 'built', gen, world, chunks, all, trees, flowers, models? } で答える（models は最初の 1 回だけ）。
 * chunks は前の返事から変わった区画のメッシュだけ。all は今ある区画の一覧（ほかは前のメッシュを使い続ける）
 */
import { chunkBuffers, modelBuffers } from '../../world/plotBuild';
import type { DetailModel } from '../../world/plotBuild';
import { buildGarden, buildModels, type GardenBuild } from './build';
import type { Flat, PlacedShape } from './shapes';
import { changedChunks } from './diff';

export interface BuildRequest { type: 'build'; gen: number; seed: number; shapes: PlacedShape[]; blocked: number[]; flats: Flat[]; plots: number; cleared: number[] }
export interface BuildResult extends GardenBuild { type: 'built'; gen: number; all: [number, number][]; ms: number; models?: DetailModel[] }

let sentModels = false;
let prev: Uint8Array | null = null;
self.onmessage = (ev: MessageEvent<BuildRequest>) => {
  const req = ev.data;
  if (req.type !== 'build') return;
  const t0 = performance.now();
  const g = buildGarden(req);
  const all = g.chunks.map((c) => [c.cx, c.cz] as [number, number]);
  const changed = changedChunks(prev, g.world.voxels, g.world.size, g.world.height, all);
  prev = g.world.voxels.slice();
  const chunks = g.chunks.filter((c) => changed.has(`${c.cx},${c.cz}`));
  const models = sentModels ? undefined : buildModels();
  sentModels = true;
  const res: BuildResult = { type: 'built', gen: req.gen, ...g, chunks, all, ms: performance.now() - t0, models };
  const transfer = [...chunks.flatMap(chunkBuffers), ...(models?.flatMap(modelBuffers) ?? []),
    g.world.voxels.buffer, g.world.heights.buffer, g.world.walkable.buffer];
  (self as unknown as Worker).postMessage(res, transfer as Transferable[]);
};
