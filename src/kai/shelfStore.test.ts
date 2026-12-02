import { describe, expect, it } from 'vitest';
import { ShelfStore } from './shelfStore';
import { SHELF_KEY } from './save';
import { LOG_HOUSE, LOG_HOUSE_SOURCE } from './defaults/logHouse';
import { SAMPLE_HUT, SAMPLE_SOURCE } from './sampleHut';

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

describe('棚の最初の建物', () => {
  it('初めては「二階建てログハウス」だけ', () => {
    const s = new ShelfStore(memStore());
    expect(s.items.map((i) => i.name)).toEqual(['二階建てログハウス']);
  });
  it('前の保存にある見本の小屋は外し、ログハウスを足す（ほかの建物は残す）', () => {
    const other = { ...SAMPLE_HUT, id: 'other', name: 'ほか' };
    const store = memStore({ [SHELF_KEY]: JSON.stringify([{ id: SAMPLE_HUT.id, name: '見本の小屋', design: SAMPLE_HUT, source: SAMPLE_SOURCE }, { id: 'other', name: 'ほか', design: other }]) });
    const s = new ShelfStore(store);
    expect(s.items.map((i) => i.name)).toEqual(['二階建てログハウス', 'ほか']);
  });
  it('入れ替えは 1 回だけ（ログハウスを消したら、もう戻さない）', () => {
    const store = memStore();
    const s = new ShelfStore(store);
    s.remove(LOG_HOUSE.id);
    expect(new ShelfStore(store).items.map((i) => i.id)).not.toContain(LOG_HOUSE.id);
    expect(LOG_HOUSE_SOURCE.length).toBeGreaterThan(0);
  });
});
