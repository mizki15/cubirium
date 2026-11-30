import { describe, expect, it } from 'vitest';
import { FRAME } from '../world/plots';
import { History, moveShape, newGarden, removeShape, type GardenState } from './state';

const garden = (): GardenState => ({
  ...newGarden(1, () => 0.5),
  shapes: [{ id: 'hill', kind: 'hill', x: 150, z: 150, size: 'm', rot: 0 }],
  plants: [
    { id: 't1', kind: 'broadleaf', x: 151.5, z: 150.5, rot: 0, scale: 1 },
    { id: 't2', kind: 'broadleaf', x: 180.5, z: 180.5, rot: 0, scale: 1 }, // 形の外
  ],
  buildings: [{ id: 'b1', designId: 'd', x: 149, z: 152, rot: 0, placedAt: 0 }],
  paths: [{ id: 'p1', cols: [148 + 150 * FRAME, 149 + 150 * FRAME] }],
});

describe('箱庭の状態', () => {
  it('新しい箱庭には、家なしのうさぎが 1〜2 匹いて、時間は流れている', () => {
    const g = newGarden(5, () => 0.9);
    expect(g.residents.length).toBeGreaterThanOrEqual(1);
    expect(g.residents.length).toBeLessThanOrEqual(2);
    expect(g.residents.every((r) => r.species === 'rabbit' && r.homeId === null)).toBe(true);
    expect(g.time).toEqual({ hour: 8, season: 0, running: true, real: false });
  });

  it('形を動かすと、上の木と建物と道も同じだけ動く', () => {
    const g = moveShape(garden(), 'hill', 155, 147);
    expect(g.shapes[0]).toMatchObject({ x: 155, z: 147 });
    expect(g.plants.find((p) => p.id === 't1')).toMatchObject({ x: 156.5, z: 147.5 });
    expect(g.plants.find((p) => p.id === 't2')).toMatchObject({ x: 180.5, z: 180.5 });
    expect(g.buildings[0]).toMatchObject({ x: 154, z: 149 });
    expect(g.paths[0].cols).toEqual([153 + 147 * FRAME, 154 + 147 * FRAME]);
  });

  it('形を片付けると上の物も消え、undo で全部戻る', () => {
    const h = new History(garden());
    h.push(removeShape(h.current, 'hill'));
    expect(h.current.shapes).toEqual([]);
    expect(h.current.plants.map((p) => p.id)).toEqual(['t2']);
    expect(h.current.buildings).toEqual([]);
    expect(h.current.paths).toEqual([]);
    expect(h.undo()).toBe(true);
    expect(h.current.shapes.length).toBe(1);
    expect(h.current.buildings.length).toBe(1);
    expect(h.current.paths.length).toBe(1);
  });

  it('101 手積むと、いちばん古いものから消える', () => {
    const h = new History(garden());
    for (let i = 0; i < 101; i++) h.push({ ...h.current, seed: i + 100 });
    let n = 0;
    while (h.undo()) n++;
    expect(n).toBe(100);
    expect(h.current.seed).toBe(100);
  });

  it('undo のあとに push すると redo は消える', () => {
    const h = new History(garden());
    h.push({ ...h.current, seed: 2 });
    h.undo();
    h.push({ ...h.current, seed: 3 });
    expect(h.redo()).toBe(false);
    expect(h.current.seed).toBe(3);
  });

  it('住人の動きは積まず、undo しても住人は今のまま', () => {
    const h = new History(garden());
    h.push({ ...h.current, seed: 2 });
    h.replace({ ...h.current, residents: [{ id: 9, species: 'fox', name: 'こむぎ', x: 1, z: 1, homeId: null }] });
    h.undo();
    expect(h.current.seed).toBe(1);
    expect(h.current.residents.map((r) => r.id)).toEqual([9]);
  });

  it('ブラシのなぞりは、なぞる前の状態を積む（途中で時刻が進んでも）', () => {
    const h = new History(garden());
    const base = h.current;
    h.replace({ ...h.current, plants: [...h.current.plants, { id: 'n1', kind: 'flower', x: 140.5, z: 140.5, rot: 0, scale: 1 }] });
    h.replace({ ...h.current, time: { ...h.current.time, hour: 9 } });
    h.replace({ ...h.current, plants: [...h.current.plants, { id: 'n2', kind: 'flower', x: 141.5, z: 140.5, rot: 0, scale: 1 }] });
    h.pushFrom(base, h.current);
    expect(h.current.plants.length).toBe(4);
    expect(h.undo()).toBe(true);
    expect(h.current.plants.map((p) => p.id)).toEqual(['t1', 't2']);
    expect(h.current.time.hour).toBe(9); // 時刻は今のまま
    expect(h.redo()).toBe(true);
    expect(h.current.plants.length).toBe(4);
  });
});
