import { describe, expect, it } from 'vitest';
import { createWorld, type World } from '../world/terrain';
import { DIRT, GRASS, WATER } from '../world/blocks';
import { FRAME, START_PLOT, plotRect } from '../world/plots';
import { seededRand } from './terrain/shapes';
import { clearTool, clearUnder, plantOneTool, scatter } from './brush';
import { newGarden } from './state';

const R = plotRect(START_PLOT);
const CX = R.x0 + 32, CZ = R.z0 + 32;
const col = (x: number, z: number) => x + z * FRAME;

function flat(): World {
  const w = createWorld(64);
  w.plots = 1 << START_PLOT;
  const NN = FRAME * FRAME;
  for (let z = R.z0; z < R.z1; z++) for (let x = R.x0; x < R.x1; x++) {
    const c = col(x, z);
    for (let y = 0; y < 16; y++) w.voxels[c + y * NN] = y === 15 ? GRASS : DIRT;
    w.heights[c] = 16;
    w.walkable[c] = 1;
  }
  return w;
}

describe('木と花のブラシ', () => {
  it('ブラシは水・建物の足元・すでに物がある列に置かない', () => {
    const w = flat();
    // 水の列（歩けない）と、物のある列
    w.voxels[col(CX, CZ) + 15 * FRAME * FRAME] = WATER;
    w.walkable[col(CX, CZ)] = 0;
    const taken = new Set([col(CX + 1, CZ), col(CX, CZ + 1)]);
    for (let i = 0; i < 20; i++) {
      const ps = scatter({ x: CX, z: CZ }, 3, 'flower', w, taken, seededRand(`f${i}`));
      for (const p of ps) {
        const c = col(Math.floor(p.x), Math.floor(p.z));
        expect(c).not.toBe(col(CX, CZ));
        expect(taken.has(c)).toBe(false);
      }
    }
  });

  it('木どうしはとなり合わず、半径の中にだけ置く', () => {
    const w = flat();
    const ps = scatter({ x: CX, z: CZ }, 3, 'broadleaf', w, new Set(), seededRand('t'));
    expect(ps.length).toBeGreaterThan(0);
    const cols = ps.map((p) => col(Math.floor(p.x), Math.floor(p.z)));
    expect(new Set(cols).size).toBe(cols.length);
    for (const c of cols) for (const d of [1, -1, FRAME, -FRAME]) expect(cols.includes(c + d)).toBe(false);
    for (const p of ps) expect(Math.hypot(Math.floor(p.x) - CX, Math.floor(p.z) - CZ)).toBeLessThanOrEqual(3);
  });

  it('花は 1 列に 1 つ', () => {
    const ps = scatter({ x: CX, z: CZ }, 3, 'flower', flat(), new Set(), seededRand('g'));
    const cols = ps.map((p) => col(Math.floor(p.x), Math.floor(p.z)));
    expect(new Set(cols).size).toBe(cols.length);
  });

  it('伐採は、植えた木と花を消し、生成の木と花の列を覚える', () => {
    const w = flat();
    const g = { ...newGarden(1, () => 0.9), plants: [{ id: 'a', kind: 'conifer' as const, x: CX + 0.5, z: CZ + 0.5, rot: 0, scale: 1 }, { id: 'b', kind: 'flower' as const, x: CX + 5.5, z: CZ + 0.5, rot: 0, scale: 1 }] };
    const decor = new Set([col(CX + 1, CZ), col(CX + 9, CZ)]);
    const next = clearTool(() => decor).place({ kind: 'clear' }, CX, CZ, 0, g, w, null)!;
    expect(next.plants.map((p) => p.id)).toEqual(['b']);
    expect(next.cleared).toEqual([col(CX + 1, CZ)]);
    expect(clearTool(() => decor).place({ kind: 'clear' }, CX, CZ, 0, next, w, null)).toBeNull();
  });

  it('その列の木と花を消す（植えた物は一覧から、生えている物は伐採した列に）', () => {
    const g = { ...newGarden(1, () => 0.9), plants: [{ id: 'a', kind: 'flower' as const, x: CX + 0.5, z: CZ + 0.5, rot: 0, scale: 1 }, { id: 'b', kind: 'flower' as const, x: CX + 9.5, z: CZ + 0.5, rot: 0, scale: 1 }] };
    const next = clearUnder(g, [col(CX, CZ), col(CX + 1, CZ)], new Set([col(CX + 1, CZ), col(CX + 5, CZ)]));
    expect(next.plants.map((p) => p.id)).toEqual(['b']);
    expect(next.cleared).toEqual([col(CX + 1, CZ)]);
    // 何も無ければ同じ状態のまま
    expect(clearUnder(g, [col(CX + 3, CZ)], new Set())).toBe(g);
  });

  it('ひとつずつ植える：その列に 1 本。物がある列・木のとなりには植えない', () => {
    const w = flat(), t = plantOneTool(() => []);
    let g = newGarden(1, () => 0.9);
    g = t.place({ kind: 'plantOne', plant: 'broadleaf' }, CX, CZ, 0, g, w, null, null)!;
    expect(g.plants).toHaveLength(1);
    expect(Math.floor(g.plants[0].x)).toBe(CX);
    expect(t.place({ kind: 'plantOne', plant: 'conifer' }, CX, CZ, 0, g, w, null, null)).toBeNull(); // 同じ列
    expect(t.place({ kind: 'plantOne', plant: 'conifer' }, CX + 1, CZ, 0, g, w, null, null)).toBeNull(); // 木のとなり
    const f = t.place({ kind: 'plantOne', plant: 'flower' }, CX + 1, CZ, 0, g, w, null, null)!; // 花は木のとなりでもよい
    expect(f.plants).toHaveLength(2);
  });
});

