/**
 * 箱庭を作り直すワーカー。要求 { type: 'build', gen, seed, shapes } に、
 * { type: 'built', gen, world, chunks, trees, flowers, models? }（models は最初の 1 回だけ）で答える
 */
import { chunkBuffers } from '../../world/plotBuild';
import type { DetailModel } from '../../world/plotBuild';
import { buildGarden, buildModels, type GardenBuild } from './build';
import type { Flat, PlacedShape } from './shapes';

export interface BuildRequest { type: 'build'; gen: number; seed: number; shapes: PlacedShape[]; blocked: number[]; flats: Flat[] }
export interface BuildResult extends GardenBuild { type: 'built'; gen: number; models?: DetailModel[] }

let sentModels = false;
self.onmessage = (ev: MessageEvent<BuildRequest>) => {
  const req = ev.data;
  if (req.type !== 'build') return;
  const g = buildGarden(req);
  const models = sentModels ? undefined : buildModels();
  sentModels = true;
  const res: BuildResult = { type: 'built', gen: req.gen, ...g, models };
  const transfer = [...g.chunks.flatMap(chunkBuffers), g.world.voxels.buffer, g.world.heights.buffer, g.world.walkable.buffer];
  (self as unknown as Worker).postMessage(res, transfer as Transferable[]);
};
