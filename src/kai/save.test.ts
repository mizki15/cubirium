import { describe, expect, it } from 'vitest';
import { loadGarden, loadShelf, saveGarden, saveShelf, type ShelfItem } from './save';
import { newGarden, type GardenState } from './state';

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
  paths: [{ id: 'r', cols: [1, 2, 3] }],
  buildings: [{ id: 'b', designId: 'd1', x: 160, z: 160, rot: 2, placedAt: 5 }],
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
});
