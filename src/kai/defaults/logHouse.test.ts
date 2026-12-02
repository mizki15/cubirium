import { describe, expect, it } from 'vitest';
import { LOG_HOUSE, LOG_HOUSE_SOURCE } from './logHouse';
import { parseBuilding } from '../../build/geoParse';
import { KAI_LIMITS } from '../buildShape';
import { invertedRoof } from '../ai/roofCheck';

describe('最初から棚にある「二階建てログハウス」', () => {
  it('改の上限で読め、名前は二階建てログハウス', () => {
    const r = parseBuilding(LOG_HOUSE_SOURCE, KAI_LIMITS);
    expect(r.ok).toBe(true);
    expect(LOG_HOUSE.name).toBe('二階建てログハウス');
    expect(LOG_HOUSE.cubes.length).toBeGreaterThan(300);
  });
  it('屋根は V 字に裏返っていない', () => {
    expect(invertedRoof(LOG_HOUSE)).toBe(false);
  });
});
