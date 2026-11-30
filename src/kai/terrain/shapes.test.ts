import { describe, expect, it } from 'vitest';
import { createWorld, WATER_LEVEL, type World } from '../../world/terrain';
import { DIRT, GRASS, SAND, WATER } from '../../world/blocks';
import { FRAME, START_PLOT, plotRect } from '../../world/plots';
import { applyShapes, footprint, seededRand, type PlacedShape } from './shapes';

const R = plotRect(START_PLOT);
const CX = (R.x0 + R.x1) / 2, CZ = (R.z0 + R.z1) / 2;

/** 区画の中だけ、高さ h の平らな草地の世界 */
function flatWorld(h = 16): World {
  const w = createWorld(64);
  w.plots = 1 << START_PLOT;
  const NN = FRAME * FRAME;
  for (let z = R.z0; z < R.z1; z++) for (let x = R.x0; x < R.x1; x++) {
    const c = x + z * FRAME;
    for (let y = 0; y < h; y++) w.voxels[c + y * NN] = y === h - 1 ? GRASS : DIRT;
    w.heights[c] = h;
    w.walkable[c] = 1;
  }
  return w;
}
const col = (x: number, z: number) => x + z * FRAME;
const top = (w: World, x: number, z: number) => w.voxels[col(x, z) + (w.heights[col(x, z)] - 1) * FRAME * FRAME];
const shape = (p: Partial<PlacedShape>): PlacedShape => ({ id: 's1', kind: 'hill', x: CX, z: CZ, size: 'm', rot: 0, ...p });

describe('地形の形', () => {
  it('丘は中心を高くし、ふちの外 3 列でもとの高さにつながる', () => {
    const w = flatWorld();
    applyShapes(w, [shape({ kind: 'hill', size: 'm' })], seededRand);
    expect(w.heights[col(CX, CZ)]).toBe(16 + 6);
    expect(top(w, CX, CZ)).toBe(GRASS);
    // 中くらいの半径は 7。ふちから 4 列外（11 列目）は元のまま
    expect(w.heights[col(CX + 11, CZ)]).toBe(16);
    // 中心から外へ、高さは下がっていく（段差 2 以下でなだらか）
    for (let d = 0; d < 11; d++) {
      const a = w.heights[col(CX + d, CZ)], b = w.heights[col(CX + d + 1, CZ)];
      expect(a).toBeGreaterThanOrEqual(b);
      expect(a - b).toBeLessThanOrEqual(2);
    }
  });

  it('池は中心を水面より下げて水を入れ、ふちを砂にする', () => {
    const w = flatWorld();
    applyShapes(w, [shape({ kind: 'pond', size: 'm' })], seededRand);
    const c = col(CX, CZ), NN = FRAME * FRAME;
    expect(w.heights[c]).toBeLessThan(WATER_LEVEL);
    expect(w.heights[c]).toBeGreaterThanOrEqual(WATER_LEVEL - 3);
    expect(w.voxels[c + (WATER_LEVEL - 1) * NN]).toBe(WATER);
    expect(w.walkable[c]).toBe(0);
    // ふち（半径 7 のすぐ外）は水面より 1 高い砂
    expect(w.heights[col(CX + 7, CZ)]).toBe(WATER_LEVEL + 1);
    expect(top(w, CX + 7, CZ)).toBe(SAND);
    expect(w.walkable[col(CX + 7, CZ)]).toBe(1);
  });

  it('小川は向きに沿った幅 3 の水の帯になる', () => {
    const w = flatWorld();
    applyShapes(w, [shape({ kind: 'stream', size: 'm', rot: 1 })], seededRand); // z の向き
    const NN = FRAME * FRAME;
    expect(w.voxels[col(CX, CZ + 5) + (WATER_LEVEL - 1) * NN]).toBe(WATER);
    expect(w.voxels[col(CX + 5, CZ) + (WATER_LEVEL - 1) * NN]).not.toBe(WATER);
  });

  it('区画の端に置いても、区画の外の列は変えない', () => {
    const w = flatWorld();
    const before = w.heights.slice();
    applyShapes(w, [shape({ kind: 'hill', size: 'l', x: R.x0, z: R.z0 })], seededRand);
    for (let z = R.z0 - 15; z < R.z0 + 15; z++) for (let x = R.x0 - 15; x < R.x0 + 15; x++) {
      if (x >= R.x0 && z >= R.z0) continue;
      expect(w.heights[col(x, z)]).toBe(before[col(x, z)]);
    }
    expect(w.heights[col(R.x0, R.z0)]).toBeGreaterThan(16);
    expect(footprint(shape({ kind: 'hill', size: 'l', x: R.x0, z: R.z0 })).every((c) => c % FRAME >= R.x0 && Math.floor(c / FRAME) >= R.z0)).toBe(true);
  });

  it('同じ種と同じ形の一覧からは、同じ地形と木花になる', () => {
    const shapes = [shape({ id: 'a', kind: 'forest', size: 'l' }), shape({ id: 'b', kind: 'pond', size: 's', x: CX + 15 })];
    const w1 = flatWorld(), w2 = flatWorld();
    const r1 = applyShapes(w1, shapes, seededRand), r2 = applyShapes(w2, shapes, seededRand);
    expect(r1).toEqual(r2);
    expect(Array.from(w1.heights)).toEqual(Array.from(w2.heights));
  });

  it('花畑・森は地形の高さを変えず、木花を足す', () => {
    const w = flatWorld();
    const before = w.heights.slice();
    const forest = applyShapes(w, [shape({ kind: 'forest', size: 'l' })], seededRand);
    const field = applyShapes(w, [shape({ id: 'f', kind: 'flowerField', size: 'm' })], seededRand);
    expect(Array.from(w.heights)).toEqual(Array.from(before));
    expect(forest.trees.length).toBeGreaterThan(5);
    expect(field.flowers.length).toBeGreaterThan(5);
    // 森の木どうしは、となり合わない
    const cols = new Set(forest.trees.map((t) => col(Math.floor(t.x), Math.floor(t.z))));
    for (const c of cols) for (const d of [1, -1, FRAME, -FRAME]) expect(cols.has(c + d)).toBe(false);
  });

  it('形を空の一覧にすると、何も変えない', () => {
    const w = flatWorld();
    const before = w.voxels.slice();
    expect(applyShapes(w, [], seededRand)).toEqual({ trees: [], flowers: [] });
    expect(w.voxels).toEqual(before);
  });

  it('森・花畑は、物のある列（建物・道・植えた木）に木や花を生やさない', () => {
    const w = flatWorld();
    const blocked = new Set<number>();
    for (let z = CZ - 3; z <= CZ + 3; z++) for (let x = CX - 3; x <= CX + 3; x++) blocked.add(col(x, z));
    const r = applyShapes(w, [shape({ kind: 'forest', size: 'l' }), shape({ id: 'f', kind: 'flowerField', size: 'l' })], seededRand, blocked);
    expect(r.trees.length + r.flowers.length).toBeGreaterThan(0);
    for (const p of [...r.trees, ...r.flowers]) expect(blocked.has(col(Math.floor(p.x), Math.floor(p.z)))).toBe(false);
  });
});
