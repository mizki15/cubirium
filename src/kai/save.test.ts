import { describe, expect, it } from 'vitest';
import { loadGarden, loadShelf, saveGarden, saveShelf, type ShelfItem } from './save';
import { newGarden, type GardenState } from './state';
import { parseBuilding } from '../build/geoParse';
import { KAI_LIMITS } from './buildShape';

/** localStorage の代わり */
function memStore(init: Record<string, string> = {}): Storage {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

const garden = (): GardenState => ({
  ...newGarden(42, () => 0.9),
  shapes: [{ id: 's', kind: 'pond', x: 150, z: 151, size: 'l', rot: 1 }],
  plants: [{ id: 'p', kind: 'conifer', x: 140.5, z: 141.5, rot: 1, scale: 1.1 }],
  paths: [{ id: 'r', cols: [1, 2, 3] }, { id: 'r2', cols: [4], type: 'brick' }],
  buildings: [{ id: 'b', designId: 'd1', x: 160, z: 160, rot: 2, placedAt: 5, ground: 17 }, { id: 'b2', designId: 'd1', x: 170, z: 160, rot: 0, placedAt: 6 }],
  levels: [{ id: 'l', cols: [4, 5], h: 18 }],
  plots: (1 << 12) | (1 << 13),
  cleared: [7, 8],
  time: { hour: 19.5, season: 2, running: false, real: false },
});

const design = { id: 'd1', name: '小屋', cubes: [{ m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], color: '#a07a4e', mat: 'wood' }], bounds: { min: [0, 0, 0], max: [1, 1, 1] } };

describe('保存', () => {
  it('保存して読むと同じ状態に戻る', () => {
    const st = memStore();
    saveGarden(garden(), st);
    expect(loadGarden(st)).toEqual(garden());
  });

  it('壊れた JSON・知らない版は null で、例外を出さない', () => {
    expect(loadGarden(memStore({ 'kai:garden': '{壊れ' }))).toBeNull();
    expect(loadGarden(memStore({ 'kai:garden': JSON.stringify({ v: 99, garden: garden() }) }))).toBeNull();
    expect(loadGarden(memStore())).toBeNull();
  });

  it('形の欠けた項目だけ捨てる', () => {
    const g = garden() as unknown as Record<string, unknown>;
    g.shapes = [{ id: 's', kind: 'volcano', x: 1, z: 1, size: 'm', rot: 0 }, { id: 't', kind: 'hill', x: 150, z: 150, size: 'm', rot: 0 }];
    g.residents = [{ id: 1, species: 'dragon', name: 'x', x: 1, z: 1, homeId: null }, { id: 2, species: 'fox', name: 'y', x: 2, z: 3, homeId: 'b' }];
    g.time = { hour: 'noon' };
    const loaded = loadGarden(memStore({ 'kai:garden': JSON.stringify({ v: 1, garden: g }) }))!;
    expect(loaded.shapes.map((s) => s.id)).toEqual(['t']);
    expect(loaded.residents.map((r) => r.id)).toEqual([2]);
    expect(loaded.time).toEqual({ hour: 8, season: 0, running: true, real: false });
  });

  it('棚の壊れた建物だけ捨てる', () => {
    const st = memStore();
    saveShelf([{ id: 'd1', name: '小屋', design } as unknown as ShelfItem, { id: 'x', name: '壊れ', design: { id: 'x' } } as unknown as ShelfItem], st);
    const shelf = loadShelf(st);
    expect(shelf.map((s) => s.id)).toEqual(['d1']);
    expect(loadShelf(memStore({ 'kai:shelf': 'null' }))).toEqual([]);
  });

  it('今の版のキー（hakoniwa で始まるもの）には触れない', () => {
    const st = memStore({ 'hakoniwa.renderStyle': 'toon' });
    saveGarden(garden(), st);
    saveShelf([], st);
    expect(st.getItem('hakoniwa.renderStyle')).toBe('toon');
    for (let i = 0; i < st.length; i++) { const k = st.key(i)!; expect(k === 'hakoniwa.renderStyle' || k.startsWith('kai:')).toBe(true); }
  });

  it('住人の種類が SPECIES の持ち物の名前（constructor など）や、範囲外の座標・道は捨てる', () => {
    const g = garden() as unknown as Record<string, unknown>;
    g.residents = [{ id: 1, species: 'constructor', name: 'x', x: 1, z: 1, homeId: null }, { id: 2, species: 'toString', name: 'y', x: 1, z: 1, homeId: null }, { id: 3, species: 'fox', name: 'z', x: 1.5, z: 99999, homeId: null }];
    g.paths = [{ id: 'p', cols: [1, -5] }, { id: 'q', cols: [2.5] }, { id: 'ok', cols: [3, 4] }];
    g.shapes = [{ id: 's', kind: 'hill', x: 1e9, z: 1, size: 'm', rot: 0 }];
    const loaded = loadGarden(memStore({ 'kai:garden': JSON.stringify({ v: 1, garden: g }) }))!;
    expect(loaded.residents).toEqual([]);
    expect(loaded.paths.map((p) => p.id)).toEqual(['ok']);
    expect(loaded.shapes).toEqual([]);
  });

  it('部品が 512 を超える大きな建物も、元の JSON から読み直して欠けない', () => {
    const cubes = Array.from({ length: 600 }, (_, i) => ({ origin: [-160 + (i % 20) * 16, 0, -160 + Math.floor(i / 20) * 8], size: [16, 16, 8] }));
    const source = JSON.stringify({ format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: 'geometry.big' }, bones: [{ name: 'stone', pivot: [0, 0, 0], cubes }] }] });
    const r = parseBuilding(source, KAI_LIMITS);
    if (!r.ok) throw new Error('parse');
    const st = memStore();
    saveShelf([{ id: r.design.id, name: '大きな家', design: r.design, source }], st);
    const shelf = loadShelf(st);
    expect(shelf[0].design.cubes.length).toBe(600);
    expect(shelf[0].name).toBe('大きな家');
  });

  it('整地のない前の保存も読める。高さや列のおかしい整地は捨てる', () => {
    const store = memStore();
    const { levels: _l, ...old } = garden();
    store.setItem('kai:garden', JSON.stringify({ v: 1, garden: { ...old } }));
    expect(loadGarden(store)?.levels).toEqual([]);
    store.setItem('kai:garden', JSON.stringify({ v: 1, garden: { ...old, levels: [{ id: 'a', cols: [1], h: 'x' }, { id: 'b', cols: [-1], h: 3 }, { id: 'c', cols: [2], h: 12 }] } }));
    expect(loadGarden(store)?.levels).toEqual([{ id: 'c', cols: [2], h: 12 }]);
  });

  it('区画と伐採のない前の保存は、真ん中の区画だけ・伐採なしで読む', () => {
    const store = memStore();
    const { plots: _p, cleared: _c, ...old } = garden();
    store.setItem('kai:garden', JSON.stringify({ v: 1, garden: old }));
    const g = loadGarden(store)!;
    expect(g.plots).toBe(1 << 12);
    expect(g.cleared).toEqual([]);
    store.setItem('kai:garden', JSON.stringify({ v: 1, garden: { ...old, plots: 1 << 13, cleared: [1, -4, 'x', 1] } }));
    expect(loadGarden(store)).toMatchObject({ plots: (1 << 12) | (1 << 13), cleared: [1] });
  });
});
